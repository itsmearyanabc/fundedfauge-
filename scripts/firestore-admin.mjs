// Minimal server-side Firestore REST client (no extra dependencies).
// Auth: FIRESTORE_EMULATOR_HOST → emulator "owner" token; otherwise a service-account JSON
// from FIREBASE_SERVICE_ACCOUNT (the JSON text) or GOOGLE_APPLICATION_CREDENTIALS (a file path).
import fs from 'node:fs';
import {createSign} from 'node:crypto';

const emulator = process.env.FIRESTORE_EMULATOR_HOST;
// GOOGLE_OAUTH_ACCESS_TOKEN: a short-lived token of a project owner (e.g. from the Firebase CLI login), for one-off scripts.
const userToken = process.env.GOOGLE_OAUTH_ACCESS_TOKEN;
let account = null;
if (!emulator && !userToken) {
 const raw = process.env.FIREBASE_SERVICE_ACCOUNT || (process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
 if (!raw) throw new Error('Set FIREBASE_SERVICE_ACCOUNT, GOOGLE_APPLICATION_CREDENTIALS or FIRESTORE_EMULATOR_HOST.');
 account = JSON.parse(raw);
}
export const projectId = process.env.FIREBASE_PROJECT_ID || account?.project_id || (userToken ? undefined : 'demo-fundedfauj');
if (!projectId) throw new Error('Set FIREBASE_PROJECT_ID.');
const base = (emulator ? `http://${emulator}` : 'https://firestore.googleapis.com') + `/v1/projects/${projectId}/databases/(default)/documents`;

let cached = null;
async function token() {
 if (emulator) return 'owner';
 if (userToken) return userToken;
 if (cached && cached.expires > Date.now() + 60000) return cached.value;
 const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
 const now = Math.floor(Date.now() / 1000);
 const unsigned = b64({alg: 'RS256', typ: 'JWT'}) + '.' + b64({iss: account.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600});
 const signature = createSign('RSA-SHA256').update(unsigned).sign(account.private_key, 'base64url');
 const response = await fetch('https://oauth2.googleapis.com/token', {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'},
  body: new URLSearchParams({grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + signature})});
 if (!response.ok) throw new Error('Service account token failed: ' + response.status);
 const json = await response.json();
 cached = {value: json.access_token, expires: Date.now() + json.expires_in * 1000};
 return cached.value;
}

export const encode = value => {
 if (value === null || value === undefined) return {nullValue: null};
 if (value instanceof Date) return {timestampValue: value.toISOString()};
 if (typeof value === 'boolean') return {booleanValue: value};
 if (typeof value === 'number') return Number.isInteger(value) ? {integerValue: String(value)} : {doubleValue: value};
 if (Array.isArray(value)) return {arrayValue: {values: value.map(encode)}};
 if (typeof value === 'object') return {mapValue: {fields: Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).map(([k, v]) => [k, encode(v)]))}};
 return {stringValue: String(value)};
};
export const decode = value => {
 if (!value) return null;
 if ('stringValue' in value) return value.stringValue;
 if ('integerValue' in value) return Number(value.integerValue);
 if ('doubleValue' in value) return value.doubleValue;
 if ('booleanValue' in value) return value.booleanValue;
 if ('timestampValue' in value) return value.timestampValue;
 if ('arrayValue' in value) return (value.arrayValue.values || []).map(decode);
 if ('mapValue' in value) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([k, v]) => [k, decode(v)]));
 return null;
};

export async function getDoc(path) {
 const response = await fetch(`${base}/${path}`, {headers: {Authorization: 'Bearer ' + await token()}});
 if (response.status === 404) return null;
 if (!response.ok) throw new Error(`GET ${path}: ${response.status} ${await response.text()}`);
 return decode({mapValue: {fields: (await response.json()).fields}});
}
export async function setDoc(path, data) {
 const response = await fetch(`${base}/${path}`, {method: 'PATCH', headers: {Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json'},
  body: JSON.stringify({fields: encode(data).mapValue.fields})});
 if (!response.ok) throw new Error(`SET ${path}: ${response.status} ${await response.text()}`);
}

// Firebase Auth admin REST (Identity Toolkit), used by create-admin.mjs.
export const authBase = emulator ? `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099'}/identitytoolkit.googleapis.com` : 'https://identitytoolkit.googleapis.com';
export const authHeaders = async () => ({Authorization: 'Bearer ' + await token(), ...(userToken ? {'x-goog-user-project': projectId} : {})});
