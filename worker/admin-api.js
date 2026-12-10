// Admin API for traders, purchased accounts and the support queue. Guarded by the admin session.
const ticketPriorities = ['low', 'normal', 'high', 'urgent'];
const csvCell = value => {
 let text = value == null ? '' : String(value);
 // Stop spreadsheet apps from executing cell contents as formulas.
 if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
 return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
};
const likeTerm = value => '%' + String(value).slice(0, 100).replace(/[\\%_]/g, c => '\\' + c) + '%';

function purchaseFilters(u) {
 const where = [], args = [];
 const status = u.searchParams.get('status');
 if (status && purchaseStatuses.includes(status)) { where.push('purchases.status = ?'); args.push(status); }
 const firm = u.searchParams.get('firm');
 if (firm) { where.push('purchases.firm_name = ?'); args.push(firm.slice(0, 100)); }
 const q = u.searchParams.get('q')?.trim();
 if (q) {
  where.push("(purchases.buyer_email LIKE ? ESCAPE '\\' OR purchases.buyer_name LIKE ? ESCAPE '\\' OR purchases.order_id LIKE ? ESCAPE '\\' OR purchases.promo_code LIKE ? ESCAPE '\\' OR users.email LIKE ? ESCAPE '\\' OR users.name LIKE ? ESCAPE '\\')");
  args.push(...Array(6).fill(likeTerm(q)));
 }
 return {sql: where.length ? 'WHERE ' + where.join(' AND ') : '', args};
}

async function handleAdminApi(req, env, u) {
 if (!await authorized(req, env)) return json({error: 'Administrator sign-in required'}, 401);
 if (req.method !== 'GET' && !sameOrigin(req, u)) return json({error: 'Invalid origin'}, 403);
 await ensureSchema(env);
 const path = u.pathname.slice('/api/admin'.length);
 const now = nowIso();
 let match;

 if (path === '/overview' && req.method === 'GET') {
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const [traders, newTraders, byStatus, tickets, unread, firms, codes, recent] = await Promise.all([
   env.DB.prepare('SELECT COUNT(*) AS n FROM users').first(),
   env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE created_at >= ?').bind(weekAgo).first(),
   env.DB.prepare('SELECT status, COUNT(*) AS entries, SUM(quantity) AS accounts FROM purchases GROUP BY status').all(),
   env.DB.prepare("SELECT COUNT(*) AS n FROM tickets WHERE status NOT IN ('resolved','closed')").first(),
   env.DB.prepare('SELECT COUNT(*) AS n FROM tickets WHERE admin_unread = 1').first(),
   env.DB.prepare("SELECT firm_name, SUM(quantity) AS accounts, COUNT(DISTINCT user_id) AS traders FROM purchases WHERE status != 'rejected' GROUP BY firm_name ORDER BY accounts DESC LIMIT 8").all(),
   env.DB.prepare("SELECT promo_code, SUM(quantity) AS accounts FROM purchases WHERE status != 'rejected' AND promo_code != '' GROUP BY promo_code ORDER BY accounts DESC LIMIT 8").all(),
   env.DB.prepare('SELECT purchases.id, purchases.firm_name, purchases.quantity, purchases.status, purchases.created_at, users.name AS trader_name, users.email AS trader_email FROM purchases JOIN users ON users.id = purchases.user_id ORDER BY purchases.created_at DESC LIMIT 6').all()
  ]);
  return json({traders: traders.n, newTraders: newTraders.n, purchases: byStatus.results, openTickets: tickets.n,
   unreadTickets: unread.n, firms: firms.results, codes: codes.results, recent: recent.results});
 }

 if (path === '/traders' && req.method === 'GET') {
  const q = u.searchParams.get('q')?.trim();
  const rows = await env.DB.prepare(`SELECT users.id, users.email, users.name, users.avatar_url, users.phone, users.country, users.status, users.created_at, users.last_login_at,
   (SELECT COUNT(*) FROM purchases WHERE purchases.user_id = users.id) AS entries,
   (SELECT COALESCE(SUM(quantity),0) FROM purchases WHERE purchases.user_id = users.id AND status != 'rejected') AS accounts,
   (SELECT COUNT(*) FROM tickets WHERE tickets.user_id = users.id AND status NOT IN ('resolved','closed')) AS open_tickets
   FROM users ${q ? "WHERE users.email LIKE ? ESCAPE '\\' OR users.name LIKE ? ESCAPE '\\' OR users.phone LIKE ? ESCAPE '\\'" : ''} ORDER BY users.created_at DESC LIMIT 1000`)
   .bind(...(q ? Array(3).fill(likeTerm(q)) : [])).all();
  return json({traders: rows.results});
 }
 if ((match = path.match(/^\/traders\/([0-9a-f-]{36})$/)) && req.method === 'PATCH') {
  const input = await readJson(req, 1024);
  const status = oneOf(input?.status, 'status', ['active', 'blocked']);
  const result = await env.DB.prepare('UPDATE users SET status = ? WHERE id = ?').bind(status, match[1]).run();
  if (!result.meta?.changes) return json({error: 'Trader not found.'}, 404);
  if (status === 'blocked') await env.DB.prepare('DELETE FROM user_sessions WHERE user_id = ?').bind(match[1]).run();
  return json({ok: true});
 }

 if ((path === '/purchases' || path === '/purchases.csv') && req.method === 'GET') {
  const {sql, args} = purchaseFilters(u);
  const rows = (await env.DB.prepare(`SELECT purchases.*, users.email AS trader_email, users.name AS trader_name, users.phone AS trader_phone
   FROM purchases JOIN users ON users.id = purchases.user_id ${sql} ORDER BY purchases.created_at DESC LIMIT 5000`).bind(...args).all()).results;
  if (path === '/purchases') return json({purchases: rows.map(({receipt_key, ...row}) => ({...row, has_receipt: Boolean(receipt_key)}))});
  const columns = ['created_at','status','trader_name','trader_email','trader_phone','firm_name','plan_name','account_type','account_size','quantity','buyer_name','buyer_email','order_id','account_login','promo_code','price','currency','purchased_at','notes','admin_note'];
  const csv = [columns.join(','), ...rows.map(row => columns.map(column => csvCell(row[column])).join(','))].join('\r\n');
  return new Response('﻿' + csv, {headers: {'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store',
   'Content-Disposition': `attachment; filename="fundedfauj-accounts-${now.slice(0, 10)}.csv"`}});
 }
 if ((match = path.match(/^\/purchases\/([0-9a-f-]{36})(\/receipt)?$/))) {
  const row = await env.DB.prepare('SELECT * FROM purchases WHERE id = ?').bind(match[1]).first();
  if (!row) return json({error: 'Account entry not found.'}, 404);
  if (match[2]) return req.method === 'GET' ? receiptResponse(env, row) : json({error: 'Method not allowed'}, 405);
  if (req.method !== 'PATCH') return json({error: 'Method not allowed'}, 405);
  const input = await readJson(req, 4096);
  if (!isRecord(input)) throw new RequestError('Send the review as an object.');
  const status = oneOf(input.status, 'status', purchaseStatuses, row.status);
  const note = 'admin_note' in input ? textField(input.admin_note, 'Note', 1000) : row.admin_note;
  await env.DB.prepare('UPDATE purchases SET status=?, admin_note=?, updated_at=? WHERE id=?').bind(status, note, now, row.id).run();
  return json({ok: true, status, admin_note: note});
 }

 if (path === '/tickets' && req.method === 'GET') {
  const status = u.searchParams.get('status');
  const filter = status === 'active' ? "WHERE tickets.status NOT IN ('resolved','closed')" : ticketStatuses.includes(status) ? 'WHERE tickets.status = ?' : '';
  const rows = await env.DB.prepare(`SELECT tickets.id, tickets.category, tickets.subject, tickets.status, tickets.priority, tickets.admin_unread, tickets.last_reply_by, tickets.created_at, tickets.updated_at,
   users.name AS trader_name, users.email AS trader_email, purchases.firm_name AS purchase_firm
   FROM tickets JOIN users ON users.id = tickets.user_id LEFT JOIN purchases ON purchases.id = tickets.purchase_id ${filter}
   ORDER BY tickets.admin_unread DESC, CASE tickets.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END, tickets.updated_at DESC LIMIT 1000`)
   .bind(...(ticketStatuses.includes(status) ? [status] : [])).all();
  return json({tickets: rows.results});
 }
 if ((match = path.match(/^\/tickets\/([0-9a-f-]{36})(\/messages)?$/))) {
  const ticket = await env.DB.prepare(`SELECT tickets.*, users.name AS trader_name, users.email AS trader_email, users.phone AS trader_phone,
   purchases.firm_name AS purchase_firm, purchases.plan_name AS purchase_plan, purchases.order_id AS purchase_order, purchases.status AS purchase_status
   FROM tickets JOIN users ON users.id = tickets.user_id LEFT JOIN purchases ON purchases.id = tickets.purchase_id WHERE tickets.id = ?`).bind(match[1]).first();
  if (!ticket) return json({error: 'Ticket not found.'}, 404);
  if (match[2]) {
   if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);
   const input = await readJson(req, 16384);
   const body = textField(input?.body, 'Reply', 5000, {required: true});
   const status = oneOf(input?.status, 'status', ticketStatuses, 'awaiting_trader');
   await env.DB.batch([
    env.DB.prepare('INSERT INTO ticket_messages (id,ticket_id,author_type,body,created_at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(), ticket.id, 'admin', body, now),
    env.DB.prepare("UPDATE tickets SET status=?, last_reply_by='admin', user_unread=1, admin_unread=0, updated_at=? WHERE id=?").bind(status, now, ticket.id)
   ]);
   return json({ok: true, status}, 201);
  }
  if (req.method === 'GET') {
   if (ticket.admin_unread) await env.DB.prepare('UPDATE tickets SET admin_unread = 0 WHERE id = ?').bind(ticket.id).run();
   const unread = await env.DB.prepare('SELECT COUNT(*) AS n FROM tickets WHERE admin_unread = 1').first();
   return json({ticket: {...ticket, admin_unread: 0}, messages: await ticketWithMessages(env, ticket.id), unreadTickets: unread.n});
  }
  if (req.method !== 'PATCH') return json({error: 'Method not allowed'}, 405);
  const input = await readJson(req, 1024);
  if (!isRecord(input)) throw new RequestError('Send the update as an object.');
  const status = oneOf(input.status, 'status', ticketStatuses, ticket.status);
  const priority = oneOf(input.priority, 'priority', ticketPriorities, ticket.priority);
  await env.DB.prepare('UPDATE tickets SET status=?, priority=?, user_unread=CASE WHEN ? != status THEN 1 ELSE user_unread END, updated_at=? WHERE id=?')
   .bind(status, priority, status, now, ticket.id).run();
  return json({ok: true, status, priority});
 }
 return json({error: 'Not found'}, 404);
}
