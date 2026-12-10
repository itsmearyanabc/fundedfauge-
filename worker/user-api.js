// Trader API: profile, purchased accounts (with optional receipts in R2) and support tickets.
const accountTypes = ['instant', 'evaluation', 'other'];
const currencies = ['USD', 'INR'];
const ticketCategories = ['payout', 'account-access', 'promo-code', 'refund', 'rules', 'other'];
const ticketStatuses = ['open', 'in_progress', 'awaiting_trader', 'resolved', 'closed'];
const purchaseStatuses = ['pending', 'verified', 'rejected'];
const receiptLimit = 5 * 1024 * 1024;
const phonePattern = /^[+0-9 ()-]{6,30}$/;

function publicUser(user) {
 return {id: user.id, email: user.email, name: user.name, avatar: user.avatar_url, phone: user.phone,
  country: user.country, onboarded: Boolean(user.onboarded), createdAt: user.created_at};
}
function publicPurchase(row) {
 const {receipt_key, user_id, ...rest} = row;
 return {...rest, has_receipt: Boolean(receipt_key)};
}
function moneyField(value, label, max) {
 if (value == null || value === '') return null;
 const number = typeof value === 'string' ? Number(value.replace(/[,\s]/g, '')) : value;
 if (typeof number !== 'number' || !Number.isFinite(number) || number < 0 || number > max) throw new RequestError(`${label} must be a number from 0 to ${max.toLocaleString('en-US')}.`);
 return Math.round(number * 100) / 100;
}

async function catalogFirms(env) {
 const row = await env.DB.prepare('SELECT payload FROM catalog WHERE id = ?').bind('main').first();
 try { return row ? JSON.parse(row.payload) : []; } catch { return []; }
}

async function cleanPurchase(input, env) {
 if (!isRecord(input)) throw new RequestError('Send the account details as an object.');
 const firmId = textField(input.firm_id, 'Firm', 60, {required: true, pattern: /^[a-z0-9-]+$/});
 const firm = firmId === 'other' ? null : (await catalogFirms(env)).find(entry => entry.id === firmId);
 if (firmId !== 'other' && !firm) throw new RequestError('Choose a firm from the list, or pick Other.');
 const firmName = firm ? firm.name : textField(input.firm_name, 'Firm name', 100, {required: true});
 const quantity = typeof input.quantity === 'string' ? Number(input.quantity) : input.quantity ?? 1;
 if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) throw new RequestError('Number of accounts must be a whole number from 1 to 1,000.');
 const purchasedAt = textField(input.purchased_at, 'Purchase date', 10, {required: true});
 if (!isDay(purchasedAt) || purchasedAt < '2020-01-01' || Date.parse(purchasedAt) > Date.now() + 86400000) throw new RequestError('Enter the purchase date (not in the future).');
 const buyerEmail = textField(input.buyer_email, 'Checkout email', 254, {required: true});
 if (!emailPattern.test(buyerEmail)) throw new RequestError('Enter the email address used at checkout.');
 return {
  firm_id: firmId, firm_name: firmName,
  plan_name: textField(input.plan_name, 'Plan name', 100),
  account_type: oneOf(input.account_type, 'account type', accountTypes, 'instant'),
  account_size: moneyField(input.account_size, 'Account size', 10000000),
  quantity,
  buyer_name: textField(input.buyer_name, 'Name used at checkout', 100, {required: true}),
  buyer_email: buyerEmail.toLowerCase(),
  order_id: textField(input.order_id, 'Order ID', 100),
  account_login: textField(input.account_login, 'Account login ID', 100),
  promo_code: textField(input.promo_code, 'Promo code', 80).toUpperCase(),
  price: moneyField(input.price, 'Price paid', 10000000),
  currency: oneOf(input.currency, 'currency', currencies, 'USD'),
  purchased_at: purchasedAt,
  notes: textField(input.notes, 'Notes', 1000)
 };
}

// Identify a receipt by its first bytes rather than trusting the declared type.
function sniffReceipt(bytes) {
 const starts = (...values) => values.every((value, index) => bytes[index] === value);
 if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
 if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
 if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
 if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return 'application/pdf';
 return null;
}
async function readUpload(req) {
 if (Number(req.headers.get('Content-Length')) > receiptLimit) throw new RequestError('Receipts must be 5 MB or smaller.', 413);
 const bytes = new Uint8Array(await req.arrayBuffer());
 if (!bytes.length) throw new RequestError('Choose a receipt file to upload.');
 if (bytes.length > receiptLimit) throw new RequestError('Receipts must be 5 MB or smaller.', 413);
 const type = sniffReceipt(bytes);
 if (!type) throw new RequestError('Upload a PNG, JPEG, WebP or PDF receipt.', 415);
 return {bytes, type};
}
async function receiptResponse(env, row) {
 if (!env.RECEIPTS || !row?.receipt_key) return json({error: 'No receipt has been uploaded.'}, 404);
 const object = await env.RECEIPTS.get(row.receipt_key);
 if (!object) return json({error: 'No receipt has been uploaded.'}, 404);
 const type = row.receipt_type || 'application/octet-stream';
 const extension = {'image/png':'png','image/jpeg':'jpg','image/webp':'webp','application/pdf':'pdf'}[type] || 'bin';
 return new Response(object.body, {headers: {
  'Content-Type': type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
  'Content-Disposition': `${type === 'application/pdf' ? 'attachment' : 'inline'}; filename="receipt-${row.id.slice(0, 8)}.${extension}"`
 }});
}

async function ticketWithMessages(env, ticketId) {
 const messages = await env.DB.prepare('SELECT id,author_type,body,created_at FROM ticket_messages WHERE ticket_id = ? ORDER BY created_at ASC, rowid ASC LIMIT 500').bind(ticketId).all();
 return messages.results;
}

async function handleUserApi(req, env, u) {
 const user = await currentUser(req, env);
 if (!user) return json({error: 'Please sign in to continue.'}, 401);
 const write = req.method !== 'GET' && req.method !== 'HEAD';
 if (write) {
  if (!sameOrigin(req, u)) return json({error: 'Invalid origin'}, 403);
  await limitWrites(env, 'trader:' + user.id);
 }
 const path = u.pathname.slice('/api/user'.length);
 const now = nowIso();
 let match;

 if (path === '/profile') {
  if (req.method === 'GET') return json({user: publicUser(user), receipts: Boolean(env.RECEIPTS)});
  if (req.method !== 'PATCH') return json({error: 'Method not allowed'}, 405);
  const input = await readJson(req, 4096);
  if (!isRecord(input)) throw new RequestError('Send profile details as an object.');
  const next = {
   name: 'name' in input ? textField(input.name, 'Name', 100, {required: true}) : user.name,
   phone: 'phone' in input ? textField(input.phone, 'Phone / WhatsApp', 30, {pattern: phonePattern}) : user.phone,
   country: 'country' in input ? textField(input.country, 'Country', 60) : user.country,
   onboarded: 'onboarded' in input ? (input.onboarded === true ? 1 : 0) : user.onboarded
  };
  await env.DB.prepare('UPDATE users SET name=?, phone=?, country=?, onboarded=? WHERE id=?').bind(next.name, next.phone, next.country, next.onboarded, user.id).run();
  return json({user: publicUser({...user, ...next})});
 }

 if (path === '/purchases') {
  if (req.method === 'GET') {
   const rows = await env.DB.prepare('SELECT * FROM purchases WHERE user_id = ? ORDER BY purchased_at DESC, created_at DESC LIMIT 1000').bind(user.id).all();
   return json({purchases: rows.results.map(publicPurchase)});
  }
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM purchases WHERE user_id = ?').bind(user.id).first();
  if (count.n >= 1000) throw new RequestError('You have reached the limit of 1,000 entries. Contact support to add more.');
  const p = await cleanPurchase(await readJson(req, 16384), env);
  const id = crypto.randomUUID();
  await env.DB.prepare(`INSERT INTO purchases (id,user_id,firm_id,firm_name,plan_name,account_type,account_size,quantity,buyer_name,buyer_email,order_id,account_login,promo_code,price,currency,purchased_at,notes,created_at,updated_at)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id, user.id, p.firm_id, p.firm_name, p.plan_name, p.account_type, p.account_size, p.quantity,
   p.buyer_name, p.buyer_email, p.order_id, p.account_login, p.promo_code, p.price, p.currency, p.purchased_at, p.notes, now, now).run();
  const row = await env.DB.prepare('SELECT * FROM purchases WHERE id = ?').bind(id).first();
  return json({purchase: publicPurchase(row)}, 201);
 }

 if ((match = path.match(/^\/purchases\/([0-9a-f-]{36})(\/receipt)?$/))) {
  const row = await env.DB.prepare('SELECT * FROM purchases WHERE id = ? AND user_id = ?').bind(match[1], user.id).first();
  if (!row) return json({error: 'Account entry not found.'}, 404);
  if (match[2]) {
   if (req.method === 'GET') return receiptResponse(env, row);
   if (req.method !== 'PUT') return json({error: 'Method not allowed'}, 405);
   if (!env.RECEIPTS) throw new RequestError('Receipt uploads are not available yet.', 503);
   if (row.status === 'verified') throw new RequestError('This account is already verified, so its receipt is locked.', 409);
   const {bytes, type} = await readUpload(req);
   const key = `receipts/${user.id}/${row.id}/${randomToken(12)}`;
   await env.RECEIPTS.put(key, bytes, {httpMetadata: {contentType: type}});
   await env.DB.prepare('UPDATE purchases SET receipt_key=?, receipt_type=?, updated_at=? WHERE id=?').bind(key, type, now, row.id).run();
   if (row.receipt_key) await env.RECEIPTS.delete(row.receipt_key);
   return json({purchase: publicPurchase({...row, receipt_key: key, receipt_type: type, updated_at: now})});
  }
  if (req.method === 'GET') return json({purchase: publicPurchase(row)});
  if (row.status !== 'pending') throw new RequestError('Verified or rejected entries can no longer be changed. Raise a ticket if something is wrong.', 409);
  if (req.method === 'DELETE') {
   await env.DB.prepare('DELETE FROM purchases WHERE id = ?').bind(row.id).run();
   if (row.receipt_key && env.RECEIPTS) await env.RECEIPTS.delete(row.receipt_key);
   return json({ok: true});
  }
  if (req.method !== 'PATCH') return json({error: 'Method not allowed'}, 405);
  const p = await cleanPurchase(await readJson(req, 16384), env);
  await env.DB.prepare(`UPDATE purchases SET firm_id=?,firm_name=?,plan_name=?,account_type=?,account_size=?,quantity=?,buyer_name=?,buyer_email=?,order_id=?,account_login=?,promo_code=?,price=?,currency=?,purchased_at=?,notes=?,updated_at=? WHERE id=?`)
   .bind(p.firm_id, p.firm_name, p.plan_name, p.account_type, p.account_size, p.quantity, p.buyer_name, p.buyer_email, p.order_id, p.account_login, p.promo_code, p.price, p.currency, p.purchased_at, p.notes, now, row.id).run();
  return json({purchase: publicPurchase({...row, ...p, updated_at: now})});
 }

 if (path === '/tickets') {
  if (req.method === 'GET') {
   const rows = await env.DB.prepare(`SELECT tickets.id,tickets.category,tickets.subject,tickets.status,tickets.priority,tickets.user_unread,tickets.last_reply_by,tickets.created_at,tickets.updated_at,tickets.purchase_id,purchases.firm_name AS purchase_firm
    FROM tickets LEFT JOIN purchases ON purchases.id = tickets.purchase_id WHERE tickets.user_id = ? ORDER BY tickets.updated_at DESC LIMIT 500`).bind(user.id).all();
   return json({tickets: rows.results});
  }
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);
  const input = await readJson(req, 16384);
  if (!isRecord(input)) throw new RequestError('Send the ticket as an object.');
  const category = oneOf(input.category, 'category', ticketCategories);
  const subject = textField(input.subject, 'Subject', 150, {required: true});
  const message = textField(input.message, 'Message', 5000, {required: true});
  let purchaseId = null;
  if (input.purchase_id) {
   const purchase = await env.DB.prepare('SELECT id FROM purchases WHERE id = ? AND user_id = ?').bind(String(input.purchase_id), user.id).first();
   if (!purchase) throw new RequestError('Choose one of your own accounts, or leave it blank.');
   purchaseId = purchase.id;
  }
  const open = await env.DB.prepare("SELECT COUNT(*) AS n FROM tickets WHERE user_id = ? AND status NOT IN ('resolved','closed')").bind(user.id).first();
  if (open.n >= 20) throw new RequestError('You have 20 open tickets. Please wait for replies before opening more.');
  const id = crypto.randomUUID();
  await env.DB.batch([
   env.DB.prepare('INSERT INTO tickets (id,user_id,purchase_id,category,subject,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').bind(id, user.id, purchaseId, category, subject, now, now),
   env.DB.prepare('INSERT INTO ticket_messages (id,ticket_id,author_type,body,created_at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(), id, 'trader', message, now)
  ]);
  return json({ticket: {id}}, 201);
 }

 if ((match = path.match(/^\/tickets\/([0-9a-f-]{36})(\/messages|\/close)?$/))) {
  const ticket = await env.DB.prepare(`SELECT tickets.*, purchases.firm_name AS purchase_firm, purchases.plan_name AS purchase_plan FROM tickets
   LEFT JOIN purchases ON purchases.id = tickets.purchase_id WHERE tickets.id = ? AND tickets.user_id = ?`).bind(match[1], user.id).first();
  if (!ticket) return json({error: 'Ticket not found.'}, 404);
  if (!match[2]) {
   if (req.method !== 'GET') return json({error: 'Method not allowed'}, 405);
   if (ticket.user_unread) await env.DB.prepare('UPDATE tickets SET user_unread = 0 WHERE id = ?').bind(ticket.id).run();
   const {user_id, admin_unread, ...rest} = ticket;
   return json({ticket: {...rest, user_unread: 0}, messages: await ticketWithMessages(env, ticket.id)});
  }
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);
  if (match[2] === '/close') {
   await env.DB.prepare("UPDATE tickets SET status='closed', updated_at=? WHERE id=?").bind(now, ticket.id).run();
   return json({ok: true});
  }
  const input = await readJson(req, 16384);
  const body = textField(input?.body, 'Message', 5000, {required: true});
  const status = ['resolved', 'closed', 'awaiting_trader'].includes(ticket.status) ? 'open' : ticket.status;
  await env.DB.batch([
   env.DB.prepare('INSERT INTO ticket_messages (id,ticket_id,author_type,body,created_at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(), ticket.id, 'trader', body, now),
   env.DB.prepare("UPDATE tickets SET status=?, last_reply_by='trader', admin_unread=1, updated_at=? WHERE id=?").bind(status, now, ticket.id)
  ]);
  return json({ok: true, status}, 201);
 }
 return json({error: 'Not found'}, 404);
}
