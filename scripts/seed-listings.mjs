// One-off: load the client's Listings tab (content/firms.json) into config/catalog.
// Firms already in the catalog keep any field the seed leaves empty; firms not in the seed are kept as they are.
// Usage: node scripts/seed-listings.mjs [--dry]
import {readFileSync} from 'node:fs';
import {getDoc, setDoc} from './firestore-admin.mjs';

const dry = process.argv.includes('--dry');
const seed = JSON.parse(readFileSync(new URL('../content/firms.json', import.meta.url), 'utf8')).firms;
const current = (await getDoc('config/catalog'))?.firms || [];
const byId = new Map(current.map(f => [f.id, f]));
const blank = v => v === '' || v == null || (Array.isArray(v) && !v.length);

const merged = seed.map(s => {
 const old = byId.get(s.id) || {};
 const out = {mark: '', offerUrl: '', expires: '', featured: false, hidden: false, rbiAlert: false, types: [], payments: [], discount: '', why: '', ...old};
 for (const [k, v] of Object.entries(s)) if (!blank(v) || !(k in old)) out[k] = v;
 // A firm's own website is its affiliate link from the sheet; drop a stale auto-apply link that points elsewhere.
 if (s.url && out.offerUrl && new URL(out.offerUrl).host !== new URL(s.url).host) out.offerUrl = '';
 return out;
});
const extra = current.filter(f => !seed.some(s => s.id === f.id));
const firms = [...merged, ...extra.map((f, i) => ({...f, order: merged.length + i + 1}))];

for (const f of firms) console.log(`${String(f.order).padStart(2)} ${f.hidden ? 'hidden' : 'LIVE  '} ${f.name.padEnd(24)} code=${f.code || '-'} ${f.url || '(no link)'}`);
if (dry) { console.log('\nDry run: nothing written.'); process.exit(0); }
await setDoc('config/catalog', {firms, updatedAt: new Date(), updatedBy: 'seed-listings'});
console.log(`\n✓ config/catalog updated: ${firms.filter(f => !f.hidden).length} live, ${firms.filter(f => f.hidden).length} hidden.`);
