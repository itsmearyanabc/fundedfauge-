import {signal, computed} from '@preact/signals';
import {collection, doc, onSnapshot, query, orderBy, limit, where, addDoc, serverTimestamp, Timestamp} from 'firebase/firestore';
import {db} from '../shared/firebase.js';
import {fail} from '../shared/ui.jsx';

// Live admin data. Whole collections are streamed: fine up to a few thousand traders on the free tier.
// When it grows, swap users/purchases for paginated queries + aggregate docs (see MEMORY.md).
export const users = signal(undefined);
export const purchases = signal(undefined);
export const tickets = signal(undefined);
export const catalog = signal(undefined);
export const popups = signal(undefined);
export const popupStats = signal({});
export const leads = signal(undefined);
export const admins = signal(undefined);
export const members = signal(undefined);        // giveaway / pop-up sign-ups (members collection)
export const entries = signal(undefined);        // giveaway entries, newest first
export const siteConfig = signal(undefined);     // config/site: community links, contact, about
export const giveawayConfig = signal(undefined); // config/giveaway: first draw date, recent winners
export const rulebooks = signal(undefined);      // rulebooks/{firm}_{model}_{size}
export const memberPayouts = signal(undefined);  // payouts/{id}: payout log entries from members
export const firmStats = signal({});             // firmStats/{firmId}: copies, clicks, views
export const draws = signal(undefined);          // giveawayDraws/{weekStartMs}: audited weekly draws
export const ruleLog = signal(undefined);        // rulebookLog in the last 180 days (Firm Watch + rule diffs)
export const payoutWall = signal(undefined);     // config/payoutWall: public wall (founder posts + approved member payouts)
export const me = signal(null); // {email, role, name}

const rows = snap => snap.docs.map(d => ({id: d.id, ...d.data()}));
const subs = [];
export function startStore() {
 subs.push(
  onSnapshot(query(collection(db, 'users'), orderBy('createdAt', 'desc')), s => { users.value = rows(s); }, fail),
  onSnapshot(query(collection(db, 'purchases'), orderBy('createdAt', 'desc')), s => { purchases.value = rows(s); }, fail),
  onSnapshot(query(collection(db, 'tickets'), orderBy('updatedAt', 'desc')), s => { tickets.value = rows(s); }, fail),
  onSnapshot(doc(db, 'config', 'catalog'), s => { catalog.value = s.exists() ? s.data().firms || [] : []; }, fail),
  onSnapshot(collection(db, 'popups'), s => { popups.value = rows(s).sort((a, b) => (a.priority ?? 10) - (b.priority ?? 10)); }, fail),
  onSnapshot(collection(db, 'popupStats'), s => { popupStats.value = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); }, () => {}),
  onSnapshot(query(collection(db, 'leads'), orderBy('createdAt', 'desc')), s => { leads.value = rows(s); }, fail),
  onSnapshot(collection(db, 'admins'), s => { admins.value = rows(s); }, fail),
  onSnapshot(query(collection(db, 'members'), orderBy('createdAt', 'desc')), s => { members.value = rows(s); }, fail),
  onSnapshot(query(collection(db, 'giveawayEntries'), orderBy('createdAt', 'desc'), limit(5000)), s => { entries.value = rows(s); }, fail),
  onSnapshot(doc(db, 'config', 'site'), s => { siteConfig.value = s.exists() ? s.data() : {}; }, fail),
  onSnapshot(doc(db, 'config', 'giveaway'), s => { giveawayConfig.value = s.exists() ? s.data() : {}; }, fail),
  onSnapshot(collection(db, 'rulebooks'), s => { rulebooks.value = rows(s); }, fail),
  onSnapshot(query(collection(db, 'payouts'), orderBy('createdAt', 'desc')), s => { memberPayouts.value = rows(s); }, fail),
  onSnapshot(collection(db, 'firmStats'), s => { firmStats.value = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); }, () => {}),
  onSnapshot(collection(db, 'giveawayDraws'), s => { draws.value = rows(s).sort((a, b) => Number(b.id) - Number(a.id)); }, fail),
  onSnapshot(query(collection(db, 'rulebookLog'), where('at', '>=', Timestamp.fromMillis(Date.now() - 180 * 86400000))), s => { ruleLog.value = rows(s).sort((a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0)); }, fail),
  onSnapshot(doc(db, 'config', 'payoutWall'), s => { payoutWall.value = s.exists() ? s.data() : {items: [], founder: []}; }, fail)
 );
}

export const userById = computed(() => Object.fromEntries((users.value || []).map(u => [u.id, u])));
export const unreadTickets = computed(() => (tickets.value || []).filter(t => t.adminUnread).length);
export const pendingPurchases = computed(() => (purchases.value || []).filter(p => p.status === 'pending').length);
export const pendingPayouts = computed(() => (memberPayouts.value || []).filter(p => p.status === 'pending').length);

// Rulebook IDs a verified purchase unlocks: the exact size, and the model-wide book.
export const MODELS = [['instant', 'Instant'], ['1-step', '1-step'], ['2-step', '2-step'], ['futures', 'Futures eval'], ['other', 'Other']];
export const modelOf = p => p.model || (p.accountType === 'instant' ? 'instant' : 'other');
export const rulebookIds = p => [...new Set([`${p.firmId}_${modelOf(p)}_${p.accountSize ? String(p.accountSize) : 'all'}`, `${p.firmId}_${modelOf(p)}_all`])];

export const adminEvent = (uid, type, label, ref = null) =>
 addDoc(collection(db, 'events'), {uid, type, actor: 'admin', label, ref, at: serverTimestamp()}).catch(() => {});

// One list of everyone we can reach: Google sign-ins, giveaway entrants and old email leads, merged by email.
export const people = computed(() => {
 if (!users.value || !members.value || !leads.value || !entries.value) return undefined;
 const map = new Map();
 const add = (email, data) => {
  const key = (email || '').trim().toLowerCase();
  if (!key) return;
  const cur = map.get(key) || {email: key, sources: [], entries: 0, accounts: 0};
  const joined = [cur.joinedAt, data.joinedAt].filter(Boolean);
  map.set(key, {...cur, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== '' && v != null)),
   joinedAt: joined.length ? Math.min(...joined) : 0, sources: [...new Set([...cur.sources, ...(data.source ? [data.source] : [])])]});
 };
 const time = v => (v?.toMillis ? v.toMillis() : v ? Date.parse(v) : 0);
 for (const l of leads.value) add(l.email, {name: l.name, joinedAt: time(l.createdAt), source: 'email lead', consent: l.consent});
 for (const m of members.value) add(m.email, {name: m.name, whatsapp: m.whatsapp, country: m.country, joinedAt: time(m.createdAt), source: 'giveaway', consent: m.consent});
 for (const u of users.value) add(u.email, {name: u.name, uid: u.id, whatsapp: u.phone || undefined, countryName: u.country, joinedAt: time(u.createdAt), source: 'google', status: u.status, consent: u.consent, trading: u.trading, found: u.source});
 for (const e of entries.value) { const p = map.get(e.email); if (p) { p.entries += 1; p.lastEntry = Math.max(p.lastEntry || 0, time(e.createdAt)); if (!p.whatsapp) p.whatsapp = e.whatsapp; } }
 const byUid = {};
 for (const x of purchases.value || []) if (x.status !== 'rejected') byUid[x.uid] = (byUid[x.uid] || 0) + (x.quantity || 1);
 const paid = {};
 for (const x of memberPayouts.value || []) if (x.status !== 'rejected') paid[x.uid] = (paid[x.uid] || 0) + 1;
 for (const p of map.values()) if (p.uid) { p.accounts = byUid[p.uid] || 0; p.payouts = paid[p.uid] || 0; }
 return [...map.values()].sort((a, b) => b.joinedAt - a.joinedAt);
});
