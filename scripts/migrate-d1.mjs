// One-time move of the old Cloudflare D1 content into Firestore.
// 1) Export:  npx wrangler d1 execute fundedfauj-production --remote --json \
//      --command "SELECT id, payload, updated_at FROM catalog WHERE id IN ('main','popup') OR id LIKE 'lead-%'" > d1-content.json
// 2) Import:  node scripts/migrate-d1.mjs d1-content.json  [--owner you@gmail.com]
import fs from 'node:fs';
import {setDoc, getDoc, projectId} from './firestore-admin.mjs';

const [file, ...flags] = process.argv.slice(2);
if (!file) throw new Error('Usage: node scripts/migrate-d1.mjs d1-content.json [--owner email]');
const ownerIndex = flags.indexOf('--owner');
const owner = ownerIndex >= 0 ? flags[ownerIndex + 1]?.toLowerCase() : null;
const rows = JSON.parse(fs.readFileSync(file, 'utf8'))[0].results;
console.log(`Importing into project ${projectId}`);

for (const row of rows) {
 const payload = JSON.parse(row.payload);
 const updated = new Date(String(row.updated_at).replace(' ', 'T') + (String(row.updated_at).endsWith('Z') ? '' : 'Z'));
 if (row.id === 'main') {
  if (await getDoc('config/catalog')) { console.log('- catalog already exists, skipped'); continue; }
  await setDoc('config/catalog', {firms: payload, updatedAt: updated, updatedBy: 'migration'});
  console.log(`✓ catalog: ${payload.length} firms`);
 } else if (row.id === 'popup') {
  await setDoc('popups/legacy', {
   title: payload.title, message: payload.message, eyebrow: 'JOIN THE FAUJ', type: payload.type || 'signup', buttonText: payload.buttonText || '', url: payload.url || '', imageUrl: '',
   trigger: 'time', delay: payload.delay ?? 6, scroll: payload.scroll ?? 25, pages: ['home'], devices: payload.devices || 'all',
   audience: payload.hideForMembers === false ? 'all' : 'visitors', frequency: payload.frequency || 'once', days: payload.days || 7,
   startAt: '', endAt: '', priority: 10, active: payload.enabled === true, version: payload.version || 1, createdAt: updated, updatedAt: updated, updatedBy: 'migration'
  });
  console.log(`✓ pop-up “${payload.title}” (${payload.enabled ? 'live' : 'paused'})`);
 } else if (row.id.startsWith('lead-')) {
  await setDoc('leads/' + row.id.slice(5, 25), {name: payload.name, email: payload.email, consent: true, popupId: 'legacy', createdAt: updated});
  console.log(`✓ lead ${payload.email}`);
 }
}
if (owner) {
 await setDoc('admins/' + owner, {role: 'owner', name: '', addedBy: 'setup', addedAt: new Date()});
 console.log(`✓ ${owner} is now the admin owner`);
}
