// Google sign-in for traders: OAuth 2.0 authorization code flow with PKCE, handled server-side.
const userCookieName = '__Host-fauj-user';
const oauthCookieName = '__Host-fauj-oauth';
const userSessionSeconds = 30 * 86400;
const googleIssuers = ['https://accounts.google.com', 'accounts.google.com'];
const googleConfigured = env => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
// Lax so the cookie survives the top-level redirect back from Google; every write still checks Origin.
const laxCookie = (name, value, maxAge) => `${name}=${value}; Max-Age=${maxAge}; Path=/; Secure; HttpOnly; SameSite=Lax`;
const userTokenHash = async token => 'u-' + hex(await digest(token));

function authMessagePage(title, message, status = 400, headers = {}) {
 const body = `<main class="auth-message"><a href="/" class="auth-logo"><img src="/assets/brand.svg" alt="FundedFauj"></a><h1>${escapeText(title)}</h1><p>${escapeText(message)}</p><div class="auth-actions"><a class="btn btn-primary" href="/signin">Try again</a><a class="btn btn-ghost" href="/">Back to FundedFauj</a></div></main>`;
 return new Response(pageShell(title, body), {status, headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY', ...headers}});
}
const escapeText = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function decodeJwtPayload(token) {
 const part = typeof token === 'string' ? token.split('.')[1] : null;
 if (!part) return null;
 try {
  const text = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(text, c => c.charCodeAt(0))));
 } catch { return null; }
}

async function googleStart(req, env, u) {
 if (!googleConfigured(env)) return authMessagePage('Google sign-in is not ready yet', 'The site owner still needs to finish setting up Google sign-in. Please check back soon.', 503);
 if (await currentUser(req, env)) return Response.redirect(u.origin + '/dashboard', 303);
 const state = randomToken(), nonce = randomToken(), verifier = randomToken(48);
 const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
 const params = new URLSearchParams({
  client_id: env.GOOGLE_CLIENT_ID, redirect_uri: u.origin + '/auth/google/callback', response_type: 'code',
  scope: 'openid email profile', state, nonce, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account'
 });
 return new Response(null, {status: 302, headers: {
  Location: 'https://accounts.google.com/o/oauth2/v2/auth?' + params,
  'Set-Cookie': laxCookie(oauthCookieName, [state, nonce, verifier].join('.'), 600),
  'Cache-Control': 'no-store'
 }});
}

async function googleCallback(req, env, u) {
 const clear = {'Set-Cookie': laxCookie(oauthCookieName, '', 0)};
 const fail = (message, status = 400) => authMessagePage('Sign-in did not complete', message, status, clear);
 if (!googleConfigured(env)) return fail('Google sign-in has not been set up yet.', 503);
 if (u.searchParams.get('error')) return fail('Google sign-in was cancelled. You can try again whenever you are ready.');
 const [state, nonce, verifier] = (readCookie(req, oauthCookieName) || '').split('.');
 const code = u.searchParams.get('code');
 if (!state || !nonce || !verifier || !code || code.length > 2048 || u.searchParams.get('state') !== state) {
  return fail('Your sign-in link expired or was opened in a different browser. Please start again.');
 }
 let tokens;
 try {
  const response = await fetch('https://oauth2.googleapis.com/token', {
   method: 'POST', signal: AbortSignal.timeout(8000),
   body: new URLSearchParams({code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
    redirect_uri: u.origin + '/auth/google/callback', grant_type: 'authorization_code', code_verifier: verifier})
  });
  if (!response.ok) throw new Error('Token exchange failed');
  tokens = await response.json();
 } catch {
  return fail('Google could not confirm your sign-in. Please try again.', 502);
 }
 // The ID token comes straight from Google's token endpoint over TLS, so its claims are checked rather than its signature.
 const claims = decodeJwtPayload(tokens?.id_token);
 if (!claims || !googleIssuers.includes(claims.iss) || claims.aud !== env.GOOGLE_CLIENT_ID || claims.nonce !== nonce ||
  !(claims.exp * 1000 > Date.now()) || typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 255) {
  return fail('Google returned an unexpected response. Please try again.');
 }
 if (claims.email_verified !== true || typeof claims.email !== 'string' || !emailPattern.test(claims.email)) {
  return fail('Please use a Google account with a verified email address.');
 }
 await ensureSchema(env);
 const now = nowIso();
 const name = typeof claims.name === 'string' ? claims.name.trim().slice(0, 100) : '';
 const avatar = typeof claims.picture === 'string' && /^https:\/\/lh3\.googleusercontent\.com\/[\w\-./=?&%]+$/.test(claims.picture) ? claims.picture.slice(0, 500) : '';
 const user = await env.DB.prepare(`INSERT INTO users (id,google_sub,email,name,avatar_url,created_at,last_login_at) VALUES (?,?,?,?,?,?,?)
  ON CONFLICT(google_sub) DO UPDATE SET email=excluded.email, avatar_url=excluded.avatar_url, last_login_at=excluded.last_login_at,
  name=CASE WHEN users.name='' THEN excluded.name ELSE users.name END RETURNING id,status`)
  .bind(crypto.randomUUID(), claims.sub, claims.email.toLowerCase(), name, avatar, now, now).first();
 if (user.status !== 'active') return fail('This account has been suspended. Please contact FundedFauj support.', 403);
 const token = randomToken(32);
 await env.DB.batch([
  env.DB.prepare('DELETE FROM user_sessions WHERE expires_at <= ?').bind(now),
  env.DB.prepare('INSERT INTO user_sessions (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)')
   .bind(await userTokenHash(token), user.id, new Date(Date.now() + userSessionSeconds * 1000).toISOString(), now)
 ]);
 const headers = new Headers({Location: '/dashboard', 'Cache-Control': 'no-store'});
 headers.append('Set-Cookie', clear['Set-Cookie']);
 headers.append('Set-Cookie', laxCookie(userCookieName, token, userSessionSeconds));
 return new Response(null, {status: 303, headers});
}

// Returns the signed-in, active trader or null.
async function currentUser(req, env) {
 const token = readCookie(req, userCookieName);
 if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token) || !env.DB) return null;
 await ensureSchema(env);
 const user = await env.DB.prepare(`SELECT users.* FROM user_sessions JOIN users ON users.id = user_sessions.user_id
  WHERE user_sessions.token_hash = ? AND user_sessions.expires_at > ?`).bind(await userTokenHash(token), nowIso()).first();
 return user && user.status === 'active' ? user : null;
}

async function userLogout(req, env, u) {
 if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);
 if (!sameOrigin(req, u)) return json({error: 'Invalid origin'}, 403);
 const token = readCookie(req, userCookieName);
 if (token && /^[A-Za-z0-9_-]{43}$/.test(token) && env.DB) {
  await ensureSchema(env);
  await env.DB.prepare('DELETE FROM user_sessions WHERE token_hash = ?').bind(await userTokenHash(token)).run();
 }
 return new Response(null, {status: 303, headers: {Location: '/', 'Set-Cookie': laxCookie(userCookieName, '', 0), 'Cache-Control': 'no-store'}});
}
