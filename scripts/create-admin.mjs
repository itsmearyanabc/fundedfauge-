// Creates an admin ID + password (first owner, or recovery if every owner is locked out).
// Usage: node scripts/create-admin.mjs <admin-id> [--role owner|editor|support] [--name "Display name"] [--reset]
// The password is typed at a hidden prompt (or ADMIN_PASSWORD for automated local tests only).
import readline from 'node:readline';
import {setDoc, projectId, authHeaders, authBase} from './firestore-admin.mjs';

const args = process.argv.slice(2);
const id = String(args[0] || '').trim().toLowerCase();
const flag = name => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : undefined; };
const role = flag('role') || 'owner';
const name = flag('name') || '';
const reset = args.includes('--reset');
if (!/^[a-z0-9._-]{3,40}$/.test(id)) throw new Error('Admin ID: 3–40 characters, letters, numbers, dot, dash or underscore.');
if (!['owner', 'editor', 'support'].includes(role)) throw new Error('Role must be owner, editor or support.');
const email = `${id}@admin.fundedfauj.invalid`;

function askHidden(question) {
 return new Promise(resolve => {
  const rl = readline.createInterface({input: process.stdin, output: process.stdout, terminal: true});
  rl._writeToOutput = text => { if (text.startsWith(question)) process.stdout.write(question); };
  rl.question(question, answer => { rl.close(); process.stdout.write('\n'); resolve(answer); });
 });
}

let password = process.env.ADMIN_PASSWORD;
if (!password) {
 password = await askHidden(`Password for admin ID "${id}" (typing is hidden): `);
 const again = await askHidden('Type it again: ');
 if (password !== again) throw new Error('Passwords do not match. Nothing was changed.');
}
if (password.length < 12 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) throw new Error('Use at least 12 characters with letters and numbers. Nothing was changed.');

const api = async (path, body) => {
 const response = await fetch(`${authBase}/v1/projects/${projectId}/${path}`, {method: 'POST', headers: {...await authHeaders(), 'Content-Type': 'application/json'}, body: JSON.stringify(body)});
 const json = await response.json();
 if (!response.ok) throw Object.assign(new Error(json.error?.message || response.status), {code: json.error?.message});
 return json;
};

try {
 await api('accounts', {email, password, displayName: name || id});
 console.log(`✓ sign-in created for admin ID "${id}"`);
} catch (e) {
 if (!String(e.code).startsWith('EMAIL_EXISTS')) throw e;
 if (!reset) throw new Error(`Admin ID "${id}" already exists. Add --reset to set a new password for it.`);
 const found = await api('accounts:lookup', {email: [email]});
 await api('accounts:update', {localId: found.users[0].localId, password});
 console.log(`✓ password reset for admin ID "${id}"`);
}
await setDoc('admins/' + email, {role, name, addedBy: 'setup', addedAt: new Date()});
console.log(`✓ "${id}" is an admin (${role}). Sign in at /admin.`);
