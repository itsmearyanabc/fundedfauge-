// Trader portal: Google sign-in, sessions, purchases, receipts, tickets and the admin desk, against real SQL.
import assert from 'node:assert/strict';
import {createD1, createR2} from './d1-shim.mjs';
import {loadWorker} from './worker-module.mjs';

const app = await loadWorker();
const origin = 'https://fauj.test';
const env = {DB: createD1(), RECEIPTS: createR2(), GOOGLE_CLIENT_ID: 'client-123.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'test-secret',
 ADMIN_USER: 'admin', ADMIN_PASSWORD: 'b'.repeat(16), ADMIN_LOGIN_LIMIT: {limit: async () => ({success: true})}};
const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const idToken = claims => [b64({alg: 'RS256'}), b64(claims), 'signature'].join('.');
const cookieValue = (response, name) => response.headers.getSetCookie().map(c => c.split(';')[0]).find(c => c.startsWith(name + '='));
const call = (path, {method = 'GET', cookie, body, raw, type, originHeader = origin, environment = env} = {}) => app.fetch(new Request(origin + path, {
 method, redirect: 'manual',
 headers: {...(cookie ? {Cookie: cookie} : {}), ...(method !== 'GET' && originHeader ? {Origin: originHeader} : {}), ...(body !== undefined ? {'Content-Type': 'application/json'} : type ? {'Content-Type': type} : {})},
 ...(body !== undefined ? {body: JSON.stringify(body)} : raw ? {body: raw} : {})
}), environment);

async function googleSignIn({sub, email, name, claims = {}}) {
 const start = await call('/auth/google');
 assert.equal(start.status, 302);
 const location = new URL(start.headers.get('Location'));
 assert.equal(location.host, 'accounts.google.com');
 assert.equal(location.searchParams.get('code_challenge_method'), 'S256');
 const oauth = cookieValue(start, '__Host-fauj-oauth');
 const [state, nonce] = oauth.split('=')[1].split('.');
 const original = globalThis.fetch;
 globalThis.fetch = async (url, init) => {
  assert.equal(String(url), 'https://oauth2.googleapis.com/token');
  assert.equal(new URLSearchParams(init.body).get('code_verifier').length, 64);
  return Response.json({id_token: idToken({iss: 'https://accounts.google.com', aud: env.GOOGLE_CLIENT_ID, exp: Date.now() / 1000 + 300, nonce, sub, email, email_verified: true, name, ...claims})});
 };
 try { return await call(`/auth/google/callback?state=${state}&code=abc`, {cookie: oauth}); }
 finally { globalThis.fetch = original; }
}

// Fails closed without Google credentials.
assert.equal((await call('/auth/google', {environment: {...env, GOOGLE_CLIENT_SECRET: ''}})).status, 503);
// State mismatch, wrong audience, wrong nonce and unverified email are all rejected.
const start = await call('/auth/google');
const oauth = cookieValue(start, '__Host-fauj-oauth');
assert.equal((await call('/auth/google/callback?state=wrong&code=abc', {cookie: oauth})).status, 400);
for (const claims of [{aud: 'someone-else'}, {nonce: 'replayed'}, {email_verified: false}, {iss: 'https://evil.example'}]) {
 const response = await googleSignIn({sub: 'x', email: 'x@example.com', name: 'X', claims});
 assert.equal(response.status, 400, JSON.stringify(claims));
}
assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'users'").first()).n, 0, 'rejected sign-ins create nothing');

// Successful sign-in creates the trader and a session.
const signedIn = await googleSignIn({sub: 'google-a', email: 'Asha@Example.com', name: 'Asha Rao'});
assert.equal(signedIn.status, 303);
assert.equal(signedIn.headers.get('Location'), '/dashboard');
const asha = cookieValue(signedIn, '__Host-fauj-user');
assert.match(signedIn.headers.getSetCookie().join('\n'), /__Host-fauj-user=[\w-]{43}; Max-Age=2592000; Path=\/; Secure; HttpOnly; SameSite=Lax/);
assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM user_sessions').first()).n, 1);
assert.notEqual((await env.DB.prepare('SELECT token_hash FROM user_sessions').first()).token_hash, asha.split('=')[1], 'only a hash is stored');
assert.equal((await call('/dashboard')).headers.get('Location'), '/signin');
assert.match(await (await call('/dashboard', {cookie: asha})).text(), /Trader dashboard/);
assert.match((await call('/dashboard', {cookie: asha})).headers.get('Content-Security-Policy'), /script-src 'self'/);
assert.equal((await call('/signin', {cookie: asha})).headers.get('Location'), '/dashboard');
assert.deepEqual((await (await call('/api/me', {cookie: asha})).json()).user, {name: 'Asha Rao', email: 'asha@example.com', avatar: ''});
// Signing in again keeps one user and a name the trader edited.
await call('/api/user/profile', {method: 'PATCH', cookie: asha, body: {name: 'Asha R.', phone: '+91 98765 43210', country: 'India'}});
const again = cookieValue(await googleSignIn({sub: 'google-a', email: 'asha@example.com', name: 'Asha Rao'}), '__Host-fauj-user');
assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first()).n, 1);
assert.equal((await (await call('/api/user/profile', {cookie: again})).json()).user.name, 'Asha R.');
assert.equal((await call('/api/user/profile', {method: 'PATCH', cookie: asha, body: {phone: 'call me'}})).status, 400);
console.log('PASS: Google sign-in (state, PKCE, audience, nonce, issuer, verified email), hashed sessions, page gating, profile');

// Purchases.
await env.DB.prepare('INSERT INTO catalog (id,payload,updated_at) VALUES (?,?,?)').bind('main', JSON.stringify([{id: 'squad', name: 'FundedSquad', order: 1, code: 'WEBHUB'}]), new Date().toISOString()).run();
const purchase = {firm_id: 'squad', account_type: 'instant', account_size: '100000', quantity: 3, buyer_name: 'Asha Rao', buyer_email: 'asha@example.com', order_id: '=HYPERLINK("x")', promo_code: 'webhub', price: '549.5', currency: 'USD', purchased_at: '2026-12-01'};
assert.equal((await call('/api/user/purchases', {method: 'POST', body: purchase})).status, 401);
assert.equal((await call('/api/user/purchases', {method: 'POST', cookie: asha, body: purchase, originHeader: 'https://evil.example'})).status, 403);
assert.match((await (await call('/api/user/purchases', {method: 'POST', cookie: asha, body: {...purchase, buyer_email: 'nope'}})).json()).error, /email/);
assert.equal((await call('/api/user/purchases', {method: 'POST', cookie: asha, body: {...purchase, purchased_at: '2099-01-01'}})).status, 400);
assert.equal((await call('/api/user/purchases', {method: 'POST', cookie: asha, body: {...purchase, firm_id: 'unknown'}})).status, 400);
const created = await call('/api/user/purchases', {method: 'POST', cookie: asha, body: purchase});
assert.equal(created.status, 201);
const entry = (await created.json()).purchase;
assert.equal(entry.firm_name, 'FundedSquad');
assert.equal(entry.promo_code, 'WEBHUB');
assert.equal(entry.account_size, 100000);
assert.equal(entry.status, 'pending');
assert.equal('receipt_key' in entry, false);
const other = await call('/api/user/purchases', {method: 'POST', cookie: asha, body: {...purchase, firm_id: 'other', firm_name: 'Some Firm', quantity: '1'}});
assert.equal((await other.json()).purchase.firm_name, 'Some Firm');

// Receipts are sniffed by content and only served to their owner or an admin.
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
assert.equal((await call(`/api/user/purchases/${entry.id}/receipt`, {method: 'PUT', cookie: asha, raw: new TextEncoder().encode('<script>'), type: 'image/png'})).status, 415);
assert.equal((await call(`/api/user/purchases/${entry.id}/receipt`, {method: 'PUT', cookie: asha, raw: new Uint8Array(5 * 1024 * 1024 + 1), type: 'image/png'})).status, 413);
const uploaded = await call(`/api/user/purchases/${entry.id}/receipt`, {method: 'PUT', cookie: asha, raw: png, type: 'image/png'});
assert.equal((await uploaded.json()).purchase.has_receipt, true);
const receipt = await call(`/api/user/purchases/${entry.id}/receipt`, {cookie: asha});
assert.equal(receipt.headers.get('Content-Type'), 'image/png');
assert.match(receipt.headers.get('Content-Security-Policy'), /sandbox/);
assert.deepEqual(new Uint8Array(await receipt.arrayBuffer()), png);
await call(`/api/user/purchases/${entry.id}/receipt`, {method: 'PUT', cookie: asha, raw: png, type: 'image/png'});
assert.equal(env.RECEIPTS.objects.size, 1, 'replacing a receipt removes the old file');

// A second trader cannot see or touch the first trader's data.
const ravi = cookieValue(await googleSignIn({sub: 'google-b', email: 'ravi@example.com', name: 'Ravi'}), '__Host-fauj-user');
assert.deepEqual((await (await call('/api/user/purchases', {cookie: ravi})).json()).purchases, []);
assert.equal((await call(`/api/user/purchases/${entry.id}`, {cookie: ravi})).status, 404);
assert.equal((await call(`/api/user/purchases/${entry.id}/receipt`, {cookie: ravi})).status, 404);
assert.equal((await call(`/api/user/purchases/${entry.id}`, {method: 'DELETE', cookie: ravi})).status, 404);
console.log('PASS: purchase validation, catalog firm names, receipts (type sniffing, size limit, replacement), per-trader isolation');

// Tickets.
const ticketResponse = await call('/api/user/tickets', {method: 'POST', cookie: asha, body: {category: 'payout', subject: 'Payout pending', message: 'It has been 10 days.', purchase_id: entry.id}});
assert.equal(ticketResponse.status, 201);
const ticketId = (await ticketResponse.json()).ticket.id;
assert.equal((await call('/api/user/tickets', {method: 'POST', cookie: ravi, body: {category: 'payout', subject: 'x', message: 'y', purchase_id: entry.id}})).status, 400);
assert.equal((await call('/api/user/tickets', {method: 'POST', cookie: asha, body: {category: 'hack', subject: 'x', message: 'y'}})).status, 400);
assert.equal((await call('/api/user/tickets/' + ticketId, {cookie: ravi})).status, 404);

// Admin desk.
const adminLogin = await app.fetch(new Request(origin + '/admin/login', {method: 'POST', headers: {Origin: origin}, body: new URLSearchParams({id: 'admin', password: env.ADMIN_PASSWORD})}), env);
const admin = adminLogin.headers.get('Set-Cookie').split(';')[0];
assert.equal((await call('/api/admin/overview', {cookie: asha})).status, 401);
const overview = await (await call('/api/admin/overview', {cookie: admin})).json();
assert.equal(overview.traders, 2);
assert.equal(overview.unreadTickets, 1);
assert.equal(overview.firms[0].accounts, 3);
assert.equal(overview.codes[0].promo_code, 'WEBHUB');
const queue = (await (await call('/api/admin/tickets?status=active', {cookie: admin})).json()).tickets;
assert.equal(queue[0].trader_email, 'asha@example.com');
assert.equal((await call(`/api/admin/tickets/${ticketId}/messages`, {method: 'POST', cookie: admin, body: {body: 'Escalated with the firm.'}, originHeader: 'https://evil.example'})).status, 403);
assert.equal((await call(`/api/admin/tickets/${ticketId}/messages`, {method: 'POST', cookie: admin, body: {body: 'Escalated with the firm.'}})).status, 201);
let mine = (await (await call('/api/user/tickets', {cookie: asha})).json()).tickets[0];
assert.equal(mine.user_unread, 1);
assert.equal(mine.status, 'awaiting_trader');
const thread = await (await call('/api/user/tickets/' + ticketId, {cookie: asha})).json();
assert.deepEqual(thread.messages.map(m => m.author_type), ['trader', 'admin']);
assert.equal('admin_unread' in thread.ticket, false);
assert.equal((await (await call('/api/user/tickets', {cookie: asha})).json()).tickets[0].user_unread, 0);
await call(`/api/user/tickets/${ticketId}/close`, {method: 'POST', cookie: asha});
assert.equal((await (await call(`/api/user/tickets/${ticketId}/messages`, {method: 'POST', cookie: asha, body: {body: 'Still not paid.'}})).json()).status, 'open');
assert.equal((await call('/api/admin/tickets/' + ticketId, {method: 'PATCH', cookie: admin, body: {priority: 'urgent', status: 'in_progress'}})).status, 200);
console.log('PASS: tickets (ownership, categories, replies, unread flags, close and reopen), admin queue and overview');

// Verification locks the entry; CSV is safe to open in a spreadsheet.
assert.equal((await call(`/api/admin/purchases/${entry.id}`, {method: 'PATCH', cookie: admin, body: {status: 'verified', admin_note: 'Matched partner report'}})).status, 200);
assert.equal((await call(`/api/user/purchases/${entry.id}`, {method: 'PATCH', cookie: asha, body: purchase})).status, 409);
assert.equal((await call(`/api/user/purchases/${entry.id}`, {method: 'DELETE', cookie: asha})).status, 409);
assert.equal((await call(`/api/user/purchases/${entry.id}/receipt`, {method: 'PUT', cookie: asha, raw: png, type: 'image/png'})).status, 409);
assert.equal((await (await call(`/api/user/purchases/${entry.id}`, {cookie: asha})).json()).purchase.admin_note, 'Matched partner report');
assert.equal((await call(`/api/admin/purchases/${entry.id}/receipt`, {cookie: admin})).status, 200);
const pending = (await (await call('/api/admin/purchases?status=pending', {cookie: admin})).json()).purchases;
assert.deepEqual(pending.map(p => p.firm_name), ['Some Firm']);
assert.equal((await (await call('/api/admin/purchases?q=asha', {cookie: admin})).json()).purchases.length, 2);
assert.equal((await (await call('/api/admin/purchases?q=' + encodeURIComponent('%'), {cookie: admin})).json()).purchases.length, 0);
const csvBytes = new Uint8Array(await (await call('/api/admin/purchases.csv', {cookie: admin})).arrayBuffer());
assert.deepEqual([...csvBytes.slice(0, 3)], [0xef, 0xbb, 0xbf], 'BOM so Excel reads UTF-8');
const csv = new TextDecoder().decode(csvBytes);
assert.match(csv, /^created_at,status,trader_name/);
assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
console.log('PASS: admin verification locks entries, trader sees notes, filters and LIKE escaping, CSV formula guard');

// Suspending a trader ends their sessions; sign-out deletes the session.
assert.equal((await call('/api/admin/traders/' + (await env.DB.prepare("SELECT id FROM users WHERE email='ravi@example.com'").first()).id, {method: 'PATCH', cookie: admin, body: {status: 'blocked'}})).status, 200);
assert.equal((await call('/api/user/profile', {cookie: ravi})).status, 401);
assert.equal((await googleSignIn({sub: 'google-b', email: 'ravi@example.com', name: 'Ravi'})).status, 403);
const out = await call('/auth/logout', {method: 'POST', cookie: again});
assert.equal(out.status, 303);
assert.match(out.headers.get('Set-Cookie'), /Max-Age=0/);
assert.equal((await call('/api/user/profile', {cookie: again})).status, 401);
assert.equal((await call('/api/user/profile', {cookie: asha})).status, 200, 'other sessions stay signed in');
console.log('PASS: suspension revokes sessions and blocks sign-in, sign-out');

// Admin insights: funnel, trader profile, exports and promo usage.
const insights = await (await call('/api/admin/overview', {cookie: admin})).json();
assert.equal(insights.buyers, 1);
assert.equal(insights.signups.reduce((sum, day) => sum + day.n, 0), 2);
assert.deepEqual(insights.spend, [{currency: 'USD', total: 1099}]);
const ashaId = (await env.DB.prepare("SELECT id FROM users WHERE email='asha@example.com'").first()).id;
const profile = await (await call('/api/admin/traders/' + ashaId, {cookie: admin})).json();
assert.equal(profile.trader.phone, '+91 98765 43210');
assert.equal(profile.purchases.length, 2);
assert.equal(profile.tickets.length, 1);
assert.equal(profile.activeSessions, 1);
assert.equal('receipt_key' in profile.purchases[0], false);
assert.equal((await call('/api/admin/traders/' + ashaId, {cookie: asha})).status, 401);
const tradersCsv = new TextDecoder().decode(await (await call('/api/admin/traders.csv', {cookie: admin})).arrayBuffer());
assert.match(tradersCsv, /^created_at,name,email,phone,country,status,last_login_at,entries,accounts,tickets\r\n/);
assert.match(tradersCsv, /asha@example\.com,'\+91 98765 43210,India,active/);
const usage = (await (await call('/api/admin/promo-usage', {cookie: admin})).json()).usage;
assert.deepEqual(usage.find(u => u.firm_id === 'squad'), {firm_id: 'squad', promo_code: 'WEBHUB', accounts: 3, traders: 1});
console.log('PASS: admin funnel (sign-ups, buyers, spend), trader profile, traders CSV, promo usage per platform');

// Pop-up rules are validated and versioned.
const rules = {enabled: true, type: 'register', title: 'Bought with a Fauj code?', message: 'Register your accounts.', delay: 10, scroll: 40, frequency: 'days', days: 3, devices: 'mobile', hideForMembers: true, buttonText: 'Register now'};
assert.equal((await call('/api/popup', {method: 'PUT', cookie: admin, body: rules})).status, 200);
let saved = await (await call('/api/popup')).json();
assert.deepEqual({...saved, version: undefined}, {...rules, url: '', version: undefined});
assert.equal(saved.version, 1);
await call('/api/popup', {method: 'PUT', cookie: admin, body: {...rules, delay: '0'}});
saved = await (await call('/api/popup')).json();
assert.equal(saved.version, 2, 'each save re-arms the pop-up for visitors');
assert.equal(saved.delay, 0);
for (const bad of [{delay: 500}, {scroll: -1}, {frequency: 'hourly'}, {days: 0}, {devices: 'tv'}, {buttonText: 'x'.repeat(41)}, {type: 'spam'}]) {
 assert.equal((await call('/api/popup', {method: 'PUT', cookie: admin, body: {...rules, ...bad}})).status, 400, JSON.stringify(bad));
}
const legacy = await (await call('/api/popup', {method: 'PUT', cookie: admin, body: {enabled: true, type: 'signup', title: 'Join', message: 'Updates'}})).json();
assert.equal(legacy.ok, true);
saved = await (await call('/api/popup')).json();
assert.deepEqual([saved.delay, saved.scroll, saved.frequency, saved.devices, saved.hideForMembers], [6, 25, 'once', 'all', true]);
console.log('PASS: pop-up rules (type, delay, scroll, frequency, devices, members) validated with defaults and versioning');
