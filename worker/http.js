// Shared request/response helpers used by every Worker module (concatenated by build.mjs).
const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
class RequestError extends Error {
 constructor(message, status = 400) { super(message); this.status = status; }
}
// Parse a bounded JSON body; malformed input is a client error, not a 500.
async function readJson(req, limit) {
 if (!req.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) throw new RequestError('Send the data as JSON.', 415);
 if (Number(req.headers.get('Content-Length')) > limit) throw new RequestError('The submission is too large.', 413);
 const text = await req.text();
 if (text.length > limit) throw new RequestError('The submission is too large.', 413);
 try { return JSON.parse(text); } catch { throw new RequestError('The submission is not valid JSON.'); }
}
const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const httpsUrl = value => {
 if (typeof value !== 'string' || value.length > 2048) return false;
 try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; } catch { return false; }
};
const isDay = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(value + 'T00:00:00Z').toISOString().startsWith(value);
const controlChars = /[\u0000-\u001f\u007f]/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const sameOrigin = (req, u) => req.headers.get('Origin') === u.origin;
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomToken = (size = 32) => b64url(crypto.getRandomValues(new Uint8Array(size)));
function readCookie(req, name) {
 for (const part of (req.headers.get('Cookie') || '').split(/;\s*/)) {
  const index = part.indexOf('=');
  if (index > 0 && part.slice(0, index) === name) return part.slice(index + 1);
 }
 return null;
}
const nowIso = () => new Date().toISOString();
// Optional trimmed string field: '' when absent, RequestError when the wrong type or too long.
function textField(value, label, max, {required = false, pattern} = {}) {
 if (value == null || value === '') {
  if (required) throw new RequestError(`${label} is required.`);
  return '';
 }
 if (typeof value !== 'string') throw new RequestError(`${label} must be text.`);
 const text = value.trim();
 if (required && !text) throw new RequestError(`${label} is required.`);
 if (text.length > max) throw new RequestError(`${label} must be ${max} characters or fewer.`);
 if (controlChars.test(text.replace(/[\n\r\t]/g, ' '))) throw new RequestError(`${label} contains unsupported characters.`);
 if (text && pattern && !pattern.test(text)) throw new RequestError(`${label} is not in a valid format.`);
 return text;
}
function oneOf(value, label, options, fallback) {
 if ((value == null || value === '') && fallback !== undefined) return fallback;
 if (!options.includes(value)) throw new RequestError(`Choose a valid ${label}.`);
 return value;
}
async function limitWrites(env, key) {
 if (!env.USER_WRITE_LIMIT) return;
 const {success} = await env.USER_WRITE_LIMIT.limit({key});
 if (!success) throw new RequestError('Too many changes in a short time. Please wait a minute and try again.', 429);
}
const pageShell = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | FundedFauj</title><link rel="stylesheet" href="/dashboard.css"></head><body class="auth-body">${body}</body></html>`;
