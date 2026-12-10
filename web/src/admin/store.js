import {signal, computed} from '@preact/signals';
import {collection, doc, onSnapshot, query, orderBy, addDoc, serverTimestamp} from 'firebase/firestore';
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
  onSnapshot(collection(db, 'admins'), s => { admins.value = rows(s); }, fail)
 );
}

export const userById = computed(() => Object.fromEntries((users.value || []).map(u => [u.id, u])));
export const unreadTickets = computed(() => (tickets.value || []).filter(t => t.adminUnread).length);
export const pendingPurchases = computed(() => (purchases.value || []).filter(p => p.status === 'pending').length);

export const adminEvent = (uid, type, label, ref = null) =>
 addDoc(collection(db, 'events'), {uid, type, actor: 'admin', label, ref, at: serverTimestamp()}).catch(() => {});
