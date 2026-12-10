const sessionAge = 7200;
const cookieName = '__Host-fauj-admin';
const configured = env => Boolean(env.ADMIN_USER && env.ADMIN_PASSWORD?.length >= 12);
const sessionToken = req => req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-fauj-admin=([a-f0-9]{64})(?:;|$)/)?.[1];
const sessionKey = async (token, env) => 'session-' + hex(await digest(JSON.stringify([token, env.ADMIN_USER, env.ADMIN_PASSWORD])));
const sessionCookie = (token, maxAge) => `${cookieName}=${token}; Max-Age=${maxAge}; Path=/; Secure; HttpOnly; SameSite=Strict`;
async function authorized(req, env) {
 const token = sessionToken(req);
 if (!token || !configured(env) || !env.DB) return false;
 const row = await env.DB.prepare('SELECT updated_at FROM catalog WHERE id = ?').bind(await sessionKey(token, env)).first();
 return Boolean(row && Date.parse(row.updated_at) > Date.now());
}
const adminHeaders = {
 'Cache-Control': 'no-store',
 'Content-Type': 'text/html; charset=utf-8',
 'X-Content-Type-Options': 'nosniff',
 'X-Frame-Options': 'DENY',
 'X-Robots-Tag': 'noindex',
 // Native form POSTs need the same-origin Origin header, including sign-out.
 'Referrer-Policy': 'same-origin'
};
const turnstileConfigured = env => /^[A-Za-z0-9_-]+$/.test(env.TURNSTILE_SITE_KEY || '') && Boolean(env.TURNSTILE_SECRET);
function loginPage(env, message = '', status = 200, headers = {}) {
 const enabled = turnstileConfigured(env);
 const challenge = 'https://challenges.cloudflare.com';
 const widget = enabled ? `<div class="cf-turnstile" data-sitekey="${env.TURNSTILE_SITE_KEY}" data-action="admin-login" data-theme="dark" data-size="flexible"></div>` : '';
 const script = enabled ? `<script src="${challenge}/turnstile/v0/api.js" async defer></script>` : '';
 const policy = "default-src 'none'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
  + (enabled ? `; script-src ${challenge}; frame-src ${challenge}` : '');
 return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Admin sign-in | FundedFauj</title><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/polish.css">${script}</head><body class="admin-login"><main class="admin-login-card"><a href="/" class="logo"><img src="/assets/brand.svg" alt="FundedFauj"></a><h1>Admin sign-in</h1><form method="post" action="/admin/login"><label>Admin ID<input name="id" autocomplete="username" required maxlength="256"></label><label>Password<input type="password" name="password" autocomplete="current-password" required maxlength="512"></label>${widget}${message ? `<p role="alert" class="login-error">${message}</p>` : ''}<button class="button dark" type="submit">Sign in</button></form><a class="text-link" href="/">Back to FundedFauj</a></main></body></html>`, {
  status, headers: {...adminHeaders, 'Content-Security-Policy': policy, ...headers}
 });
}
const adminRedirect = cookie => new Response(null, {status: 303, headers: {Location: '/admin', 'Set-Cookie': cookie, 'Cache-Control': 'no-store'}});
async function signIn(req, env, origin) {
 const respond = (message, status, headers) => loginPage(env, message, status, headers);
 if (req.headers.get('Origin') !== origin) return respond('Reload the admin page before signing in.', 403);
 if (!env.ADMIN_LOGIN_LIMIT) return respond('Admin sign-in protection is temporarily unavailable.', 503);
 const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
 const {success} = await env.ADMIN_LOGIN_LIMIT.limit({key: 'fundedfauj-login:' + ip});
 if (!success) return respond('Too many attempts. Please wait a minute, then try again.', 429, {'Retry-After': '60'});
 if (!configured(env) || !env.DB) return respond('Admin sign-in has not been configured. Contact the site owner.', 503);
 if ((env.TURNSTILE_SITE_KEY || env.TURNSTILE_SECRET) && !turnstileConfigured(env)) {
  return respond('Admin verification is temporarily unavailable.', 503);
 }
 if (!req.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')) return respond('Please use the sign-in form.', 400);
 const reader = req.body?.getReader();
 if (!reader) return respond('Please use the sign-in form.', 400);
 const decoder = new TextDecoder();
 let length = 0;
 let encoded = '';
 for (;;) {
  const {value, done} = await reader.read();
  if (done) break;
  length += value.byteLength;
  if (length > 8192) {
   await reader.cancel();
   return respond('The sign-in submission is too large.', 413);
  }
  encoded += decoder.decode(value, {stream: true});
 }
 const form = new URLSearchParams(encoded + decoder.decode());
 if (turnstileConfigured(env)) {
  const token = form.get('cf-turnstile-response');
  if (!token || token.length > 2048) return respond('Complete the security check, then try again.', 400);
  let verification;
  try {
   const payload = new URLSearchParams({secret:env.TURNSTILE_SECRET,response:token});
   if (ip !== 'unknown') payload.set('remoteip',ip);
   const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method:'POST', body:payload, signal:AbortSignal.timeout(5000)
   });
   if (!result.ok) throw new Error('Turnstile unavailable');
   verification = await result.json();
  } catch {
   return respond('The security check is temporarily unavailable. Please try again.', 503);
  }
  if (verification?.success !== true || verification.action !== 'admin-login' || verification.hostname !== new URL(origin).hostname) {
   return respond('The security check expired or failed. Please try again.', 400);
  }
 }
 const actual = await digest(JSON.stringify([form.get('id'), form.get('password')]));
 const expected = await digest(JSON.stringify([env.ADMIN_USER, env.ADMIN_PASSWORD]));
 let mismatch = 0;
 for (let i = 0; i < actual.length; i++) mismatch |= actual[i] ^ expected[i];
 if (mismatch) return respond('Admin ID or password is incorrect.', 401);
 const token = hex(crypto.getRandomValues(new Uint8Array(32)));
 const expires = new Date(Date.now() + sessionAge * 1000).toISOString();
 const previous = sessionToken(req);
 if (previous) await env.DB.prepare('DELETE FROM catalog WHERE id = ?').bind(await sessionKey(previous, env)).run();
 await env.DB.prepare("DELETE FROM catalog WHERE id GLOB 'session-*' AND updated_at <= ?").bind(new Date().toISOString()).run();
 await env.DB.prepare('INSERT INTO catalog (id,payload,updated_at) VALUES (?,?,?)').bind(await sessionKey(token, env), '{}', expires).run();
 return adminRedirect(sessionCookie(token, sessionAge));
}
const login=()=>json({error:'Administrator sign-in required'},401);
const firmFields = ['id','name','mark','order','featured','url','description','offer','code','offerUrl','expires'];
// Whitelist and validate one catalog entry; unknown fields are dropped.
function cleanFirm(f, ids) {
 if (!isRecord(f)) throw new RequestError('Invalid firm fields');
 const label = typeof f.name === 'string' && f.name.trim() ? f.name.trim().slice(0, 100) : 'A firm';
 const fail = message => { throw new RequestError(`${label}: ${message}`); };
 if (typeof f.id !== 'string' || !/^[a-z0-9-]{1,60}$/.test(f.id) || ids.has(f.id)) fail('invalid or duplicate ID.');
 if (typeof f.name !== 'string' || !f.name.trim() || f.name.length > 100) fail('enter a name of up to 100 characters.');
 if (typeof (f.description ?? '') !== 'string' || (f.description ?? '').length > 2000) fail('description must be 2,000 characters or fewer.');
 if (!Number.isInteger(f.order) || f.order < 1 || f.order > 999) fail('editorial rank must be a whole number from 1 to 999.');
 for (const field of ['url','offerUrl']) if (f[field] && !httpsUrl(f[field])) fail('use HTTPS partner links.');
 for (const [field, max] of [['code',80],['offer',300],['mark',8]]) {
  if (f[field] != null && (typeof f[field] !== 'string' || f[field].length > max)) fail(`${field} must be ${max} characters or fewer.`);
 }
 if (f.expires && (typeof f.expires !== 'string' || !isDay(f.expires))) fail('offer expiry must be a date in YYYY-MM-DD format.');
 if (f.featured != null && typeof f.featured !== 'boolean') fail('featured must be true or false.');
 ids.add(f.id);
 const clean = {};
 for (const field of firmFields) if (f[field] !== undefined) clean[field] = typeof f[field] === 'string' && field !== 'description' ? f[field].trim() : f[field];
 return clean;
}
// Trader pages get a strict policy: own scripts only, Google profile photos, Google Fonts.
const appPageHeaders = {
 'Content-Type': 'text/html; charset=utf-8',
 'Cache-Control': 'no-cache',
 'X-Content-Type-Options': 'nosniff',
 'X-Frame-Options': 'DENY',
 'Referrer-Policy': 'same-origin',
 'X-Robots-Tag': 'noindex',
 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https://lh3.googleusercontent.com; connect-src 'self'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
};
const assetCache = new Map();
const assetBytes = key => {
 if (!assetCache.has(key)) assetCache.set(key, Uint8Array.from(atob(assets[key].data), c => c.charCodeAt(0)));
 return assetCache.get(key);
};
export default {
async scheduled(_event, env) {
 if (env.PAYOUT_FEED_URL) await refreshPayoutFeed(env);
 else {
  const results = await Promise.allSettled([refreshProprPayouts(env, proprSeed), refreshRisePayouts(env, riseSeed.state)]);
  const failures = results.filter(result => result.status === 'rejected');
  if (failures.length) throw new AggregateError(failures.map(result => result.reason), 'On-chain refresh incomplete');
 }
},
async fetch(req,env){const u=new URL(req.url);try{
if (u.pathname === '/api/payouts') {
 if (req.method !== 'GET') return json({error:'Method not allowed'},405);
 let snapshot;
 if (env.PAYOUT_FEED_URL) {
  snapshot = await readPayoutFeed(env);
 } else {
  const [propr, rise] = await Promise.all([readProprPayouts(env, proprSeed), readRisePayouts(env, riseSeed.snapshot)]);
  snapshot = {
   asOf: [propr.asOf, rise.asOf].sort()[0],
   coverage: 'Tracked Ethereum trader payouts and Arbitrum Rise settlements',
   windows: Object.fromEntries(Object.entries(propr.windows).map(([period, rows]) => [period,
    [...rows.map(row => ({...row,evidence:'Ethereum USDC trader payouts',trackedSince:'contract deployment',asOf:propr.asOf})),
     ...rise.windows[period]].sort((a,b) => b.total - a.total)
   ]))
  };
 }
 return json({snapshot});
}
if (u.pathname === '/admin/login') {
 if (req.method === 'POST') return await signIn(req, env, u.origin);
 return new Response(null, {status: 303, headers:{Location:'/admin','Cache-Control':'no-store'}});
}
if (u.pathname === '/admin/logout') {
 if (req.method !== 'POST') return json({error:'Method not allowed'},405);
 if (req.headers.get('Origin') !== u.origin) return json({error:'Invalid origin'},403);
 const token = sessionToken(req);
 if (token && configured(env) && env.DB) await env.DB.prepare('DELETE FROM catalog WHERE id = ?').bind(await sessionKey(token, env)).run();
 return adminRedirect(sessionCookie('', 0));
}
if (u.pathname === '/api/popup') {
 if (req.method === 'GET') {
  const r = await env.DB.prepare('SELECT payload FROM catalog WHERE id = ?').bind('popup').first();
  return json(r ? JSON.parse(r.payload) : {enabled:false});
 }
 if (req.method !== 'PUT') return json({error:'Method not allowed'},405);
 if (!await authorized(req,env)) return login();
 if (req.headers.get('Origin') !== u.origin) return json({error:'Invalid origin'},403);
 const p = await readJson(req, 8192);
 if (!isRecord(p) || !['community','signup','register'].includes(p.type) ||
  typeof p.title !== 'string' || !p.title.trim() || p.title.length > 120 ||
  typeof p.message !== 'string' || p.message.length > 500) return json({error:'Enter a pop-up type, a title of up to 120 characters and a message of up to 500.'},400);
 if (p.type === 'community' && !httpsUrl(p.url)) return json({error:'Use an HTTPS community URL'},400);
 const whole = (value, label, min, max, fallback) => {
  if (value == null || value === '') return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) throw new RequestError(`${label} must be a whole number from ${min} to ${max}.`);
  return number;
 };
 const previous = await env.DB.prepare('SELECT payload FROM catalog WHERE id = ?').bind('popup').first();
 // Visitor rules: show after delay seconds AND scroll percent, on chosen devices, at most as often as frequency allows.
 const clean = {enabled:p.enabled === true, type:p.type, title:p.title.trim(), message:p.message.trim(), url:p.type === 'community' ? p.url : '',
  buttonText: textField(p.buttonText, 'Button text', 40),
  delay: whole(p.delay, 'Delay', 0, 120, 6), scroll: whole(p.scroll, 'Scroll depth', 0, 100, 25),
  frequency: oneOf(p.frequency, 'frequency', ['once','session','days','always'], 'once'), days: whole(p.days, 'Days between shows', 1, 90, 7),
  devices: oneOf(p.devices, 'devices', ['all','desktop','mobile'], 'all'), hideForMembers: p.hideForMembers !== false,
  version: (previous ? (JSON.parse(previous.payload).version || 0) : 0) + 1};
 await env.DB.prepare('INSERT INTO catalog (id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at').bind('popup',JSON.stringify(clean),new Date().toISOString()).run();
 return json({ok:true});
}
if (u.pathname === '/api/leads') {
 if (req.method === 'GET') {
  if (!await authorized(req,env)) return login();
  const r = await env.DB.prepare('SELECT payload,updated_at FROM catalog WHERE id LIKE ? ORDER BY updated_at DESC LIMIT 500').bind('lead-%').all();
  return json(r.results);
 }
 if (req.method !== 'POST') return json({error:'Method not allowed'},405);
 if (req.headers.get('Origin') !== u.origin) return json({error:'Invalid origin'},403);
 const p = await readJson(req, 4096);
 const name = typeof p?.name === 'string' ? p.name.trim() : '';
 const email = typeof p?.email === 'string' ? p.email.trim() : '';
 if (!name || name.length > 100 || controlChars.test(name) || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || p.consent !== true || p.website) {
  return json({error:'Check your details and consent'},400);
 }
 // Only accept signups while the signup pop-up is live, so the endpoint cannot be used as an open mailing list.
 const popupRow = await env.DB.prepare('SELECT payload FROM catalog WHERE id = ?').bind('popup').first();
 const popup = popupRow ? JSON.parse(popupRow.payload) : null;
 if (!popup?.enabled || popup.type !== 'signup') return json({error:'Signups are currently closed.'},403);
 if (env.ADMIN_LOGIN_LIMIT) {
  const {success} = await env.ADMIN_LOGIN_LIMIT.limit({key:'fundedfauj-lead:' + (req.headers.get('CF-Connecting-IP') || 'unknown')});
  if (!success) return json({error:'Too many attempts. Please wait a minute, then try again.'},429);
 }
 const hash = hex(await digest(email.toLowerCase()));
 await env.DB.prepare('INSERT INTO catalog (id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING').bind('lead-'+hash,JSON.stringify({name,email,consent:true}),new Date().toISOString()).run();
 return json({ok:true});
}
if (u.pathname === '/api/catalog') {
 if (req.method === 'GET') {
  const row = await env.DB.prepare('SELECT payload FROM catalog WHERE id = ?').bind('main').first();
  return json(row ? JSON.parse(row.payload) : []);
 }
 if (req.method !== 'PUT') return json({error:'Method not allowed'},405);
 if (!await authorized(req,env)) return json({error:'Administrator access required'},403);
 if (req.headers.get('Origin') !== u.origin) return json({error:'Invalid origin'},403);
 const data = await readJson(req, 262144);
 if (!Array.isArray(data) || data.length > 100) return json({error:'Invalid catalog'},400);
 const ids = new Set();
 const clean = data.map(f => cleanFirm(f, ids));
 await env.DB.prepare('INSERT INTO catalog (id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at').bind('main',JSON.stringify(clean),new Date().toISOString()).run();
 return json({ok:true});
}
if (u.pathname === '/api/me') {
 const [admin, user] = await Promise.all([authorized(req,env), currentUser(req,env)]);
 return json({admin, user: user ? {name:user.name, email:user.email, avatar:user.avatar_url} : null});
}
if (u.pathname === '/auth/google') return await googleStart(req, env, u);
if (u.pathname === '/auth/google/callback') return await googleCallback(req, env, u);
if (u.pathname === '/auth/logout') return await userLogout(req, env, u);
if (u.pathname.startsWith('/api/user/')) return await handleUserApi(req, env, u);
if (u.pathname.startsWith('/api/admin/')) return await handleAdminApi(req, env, u);
if (u.pathname.startsWith('/api/')) return json({error:'Not found'},404);
if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD'}});
const isAdmin = u.pathname === '/admin' || u.pathname === '/admin/' || u.pathname === '/admin/index.html';
if (isAdmin && !await authorized(req,env)) return loginPage(env);
const isDashboard = u.pathname === '/dashboard' || u.pathname === '/dashboard/';
const isSignin = u.pathname === '/signin' || u.pathname === '/signin/';
if (isDashboard || isSignin) {
 const user = await currentUser(req, env);
 if (isDashboard && !user) return new Response(null,{status:302,headers:{Location:'/signin','Cache-Control':'no-store'}});
 if (isSignin && user) return new Response(null,{status:302,headers:{Location:'/dashboard','Cache-Control':'no-store'}});
 const page = assets[isDashboard ? '/dashboard/index.html' : '/signin/index.html'];
 return new Response(req.method === 'HEAD' ? null : assetBytes(isDashboard ? '/dashboard/index.html' : '/signin/index.html'), {headers:{
  ...appPageHeaders, ...(isSignin ? {} : {'Cache-Control':'no-store'}), ...(page.etag ? {ETag:page.etag} : {})
 }});
}
const key = isAdmin ? '/admin/index.html' : u.pathname === '/' ? '/index.html' : u.pathname;
const a = Object.hasOwn(assets,key) ? assets[key] : null;
if (!a) return new Response('Not found',{status:404,headers:{'Content-Type':'text/plain; charset=utf-8'}});
const html = a.type === 'text/html';
const headers = isAdmin ? adminHeaders : {
 'Content-Type': html ? 'text/html; charset=utf-8' : a.type,
 'X-Content-Type-Options':'nosniff',
 'Referrer-Policy':'strict-origin-when-cross-origin',
 // Asset URLs are not fingerprinted, so HTML, scripts and styles revalidate by ETag; only images are cached outright.
 'Cache-Control': a.type.startsWith('image/') ? 'public, max-age=86400' : 'no-cache',
 ...(a.etag ? {ETag:a.etag} : {}),
 ...(html ? {'X-Frame-Options':'DENY'} : {})
};
if (!isAdmin && a.etag && req.headers.get('If-None-Match') === a.etag) return new Response(null,{status:304,headers});
return new Response(req.method === 'HEAD' ? null : assetBytes(key),{headers});
}catch(e){
 if (e instanceof RequestError) return json({error:e.message},e.status);
 return json({error:'Unable to complete request. Check your data or retry.'},500);
}}};
