// Firestore security-rules tests. Run: npm run test:rules (starts the emulator).
import {test, before, after, beforeEach} from 'node:test';
import fs from 'node:fs';
import {initializeTestEnvironment, assertSucceeds, assertFails} from '@firebase/rules-unit-testing';
import {doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, getDocs, writeBatch, serverTimestamp, Timestamp, increment} from 'firebase/firestore';

let env;
const OWNER = 'owner@admin.fundedfauj.invalid';
const google = {sign_in_provider: 'google.com'};
const password = {sign_in_provider: 'password'};
const trader = (uid = 'alice', email = uid + '@example.com') => env.authenticatedContext(uid, {email, email_verified: true, firebase: google}).firestore();
const adminAs = (uid, email) => env.authenticatedContext(uid, {email, email_verified: false, firebase: password}).firestore();
const admin = () => adminAs('admin-uid', OWNER);
const anon = () => env.unauthenticatedContext().firestore();
const seed = fn => env.withSecurityRulesDisabled(ctx => fn(ctx.firestore()));

const profile = (email, extra = {}) => ({name: 'Alice', email, photo: null, phone: '', country: '', status: 'active', onboarded: false, createdAt: serverTimestamp(), lastSeenAt: serverTimestamp(), ...extra});
const purchase = (uid, extra = {}) => ({uid, firmId: 'squad', firmName: 'FundedSquad', plan: '', accountType: 'instant', accountSize: 100000, quantity: 3,
 buyerName: 'Alice', buyerEmail: 'alice@example.com', orderId: 'FS-1', loginId: '', promoCode: 'WEBHUB', price: 549, currency: 'USD',
 purchasedAt: Timestamp.fromDate(new Date(Date.now() - 86400000)), notes: '', status: 'pending', adminNote: '', userName: 'Alice', userEmail: 'alice@example.com',
 createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra});
const ticket = (uid, extra = {}) => ({uid, userName: 'Alice', userEmail: 'alice@example.com', purchaseId: null, purchaseLabel: '', category: 'payout', subject: 'Payout late',
 status: 'open', priority: 'normal', assignee: '', lastReplyBy: 'trader', userUnread: false, adminUnread: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra});

before(async () => {
 env = await initializeTestEnvironment({projectId: 'demo-fundedfauj', firestore: {rules: fs.readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080}});
});
after(() => env?.cleanup());
beforeEach(async () => {
 await env.clearFirestore();
 await seed(async db => {
  await setDoc(doc(db, 'admins', OWNER), {role: 'owner', name: 'Owner', addedBy: 'setup', addedAt: new Date()});
  await setDoc(doc(db, 'users', 'alice'), {...profile('alice@example.com'), createdAt: new Date(), lastSeenAt: new Date()});
  await setDoc(doc(db, 'users', 'bob'), {...profile('bob@example.com', {name: 'Bob'}), createdAt: new Date(), lastSeenAt: new Date()});
 });
});

test('traders create only their own profile, with safe defaults', async () => {
 const db = trader('carol');
 await assertSucceeds(setDoc(doc(db, 'users', 'carol'), profile('carol@example.com')));
 await assertFails(setDoc(doc(trader('dave'), 'users', 'dave'), profile('dave@example.com', {status: 'blocked'})));
 await assertFails(setDoc(doc(trader('erin'), 'users', 'erin'), profile('someone-else@example.com')));
 await assertFails(setDoc(doc(trader('frank'), 'users', 'carol2'), profile('frank@example.com')));
 const unverified = env.authenticatedContext('gil', {email: 'gil@example.com', email_verified: false, firebase: google}).firestore();
 await assertFails(setDoc(doc(adminAs('pw', 'pw@example.com'), 'users', 'pw'), profile('pw@example.com')));
 await assertFails(setDoc(doc(unverified, 'users', 'gil'), profile('gil@example.com')));
});

test('traders can edit their profile but never status or email', async () => {
 const db = trader();
 await assertSucceeds(updateDoc(doc(db, 'users', 'alice'), {phone: '+91 98765 43210', country: 'India', onboarded: true}));
 await assertFails(updateDoc(doc(db, 'users', 'alice'), {status: 'active', email: 'x@example.com'}));
 await assertFails(updateDoc(doc(db, 'users', 'alice'), {phone: 'call me'}));
 await assertFails(updateDoc(doc(db, 'users', 'bob'), {name: 'hacked'}));
 await assertFails(getDoc(doc(db, 'users', 'bob')));
 await assertFails(getDocs(collection(db, 'users')));
});

test('admins see everyone and can suspend; suspended traders are locked out', async () => {
 await assertSucceeds(getDocs(collection(admin(), 'users')));
 await assertSucceeds(updateDoc(doc(admin(), 'users', 'alice'), {status: 'blocked', adminNote: 'fraud check'}));
 await assertFails(addDoc(collection(trader(), 'purchases'), purchase('alice')));
 await assertFails(updateDoc(doc(trader(), 'users', 'alice'), {name: 'back again'}));
 const notAdmin = adminAs('x', 'random@admin.fundedfauj.invalid');
 await assertFails(getDocs(collection(notAdmin, 'users')));
 // The admin's address via Google (or any non-password sign-in) is never an admin.
 const viaGoogle = env.authenticatedContext('y', {email: OWNER, email_verified: true, firebase: google}).firestore();
 await assertFails(getDocs(collection(viaGoogle, 'users')));
 // A real email listed by mistake still can't be used: only internal admin IDs count.
 await seed(db => setDoc(doc(db, 'admins', 'alice@example.com'), {role: 'owner', name: '', addedBy: 'x', addedAt: new Date()}));
 await assertFails(getDocs(collection(adminAs('z', 'alice@example.com'), 'users')));
});

test('purchases: validated create, owner isolation, pending-only edits', async () => {
 const db = trader();
 const ref = doc(collection(db, 'purchases'));
 await assertSucceeds(setDoc(ref, purchase('alice')));
 await assertFails(addDoc(collection(db, 'purchases'), purchase('bob')));
 await assertFails(addDoc(collection(db, 'purchases'), purchase('alice', {status: 'verified'})));
 await assertFails(addDoc(collection(db, 'purchases'), purchase('alice', {quantity: 0})));
 await assertFails(addDoc(collection(db, 'purchases'), purchase('alice', {quantity: 1001})));
 await assertFails(addDoc(collection(db, 'purchases'), purchase('alice', {buyerEmail: 'not-an-email'})));
 await assertFails(addDoc(collection(db, 'purchases'), purchase('alice', {purchasedAt: Timestamp.fromDate(new Date(Date.now() + 5 * 86400000))})));
 await assertFails(addDoc(collection(db, 'purchases'), purchase('alice', {password: 'secret'})));
 await assertSucceeds(getDocs(query(collection(db, 'purchases'), where('uid', '==', 'alice'))));
 await assertFails(getDocs(collection(db, 'purchases')));
 await assertFails(getDoc(doc(trader('bob'), 'purchases', ref.id)));
 await assertSucceeds(updateDoc(ref, {quantity: 4, updatedAt: serverTimestamp()}));
 await assertFails(updateDoc(ref, {status: 'verified', updatedAt: serverTimestamp()}));
 // Admin verifies → trader can no longer edit or delete.
 await assertSucceeds(updateDoc(doc(admin(), 'purchases', ref.id), {status: 'verified', adminNote: 'Matched affiliate report', updatedAt: serverTimestamp(), reviewedBy: OWNER}));
 await assertFails(updateDoc(ref, {quantity: 5, updatedAt: serverTimestamp()}));
 await assertFails(deleteDoc(ref));
 await assertFails(updateDoc(doc(admin(), 'purchases', ref.id), {quantity: 99, updatedAt: serverTimestamp()}));
});

test('tickets and messages: owner and admin only, replies flow both ways', async () => {
 const db = trader();
 const batch = writeBatch(db);
 const ref = doc(collection(db, 'tickets'));
 batch.set(ref, ticket('alice'));
 batch.set(doc(collection(db, 'tickets', ref.id, 'messages')), {author: 'trader', authorName: 'Alice', body: 'Help please', createdAt: serverTimestamp()});
 await assertSucceeds(batch.commit());
 await assertFails(addDoc(collection(db, 'tickets'), ticket('alice', {status: 'resolved'})));
 await assertFails(addDoc(collection(db, 'tickets'), ticket('alice', {category: 'spam'})));
 await assertFails(getDocs(collection(trader('bob'), 'tickets', ref.id, 'messages')));
 await assertFails(addDoc(collection(trader('bob'), 'tickets', ref.id, 'messages'), {author: 'trader', authorName: 'Bob', body: 'hi', createdAt: serverTimestamp()}));
 await assertFails(addDoc(collection(db, 'tickets', ref.id, 'messages'), {author: 'admin', authorName: 'Fake', body: 'resolved!', createdAt: serverTimestamp()}));
 await assertSucceeds(addDoc(collection(admin(), 'tickets', ref.id, 'messages'), {author: 'admin', authorName: 'Support', body: 'On it', createdAt: serverTimestamp()}));
 await assertSucceeds(updateDoc(doc(admin(), 'tickets', ref.id), {status: 'awaiting_trader', priority: 'high', userUnread: true, adminUnread: false, lastReplyBy: 'admin', updatedAt: serverTimestamp()}));
 await assertSucceeds(updateDoc(ref, {userUnread: false}));
 await assertFails(updateDoc(ref, {priority: 'urgent'}));
 await assertFails(updateDoc(ref, {status: 'resolved'}));
 await assertSucceeds(updateDoc(ref, {status: 'closed', updatedAt: serverTimestamp()}));
});

test('activity events: own trader events only, admins write admin events', async () => {
 const ev = (uid, type, actor) => ({uid, type, actor, label: 'x', ref: null, at: serverTimestamp()});
 await assertSucceeds(addDoc(collection(trader(), 'events'), ev('alice', 'purchase_logged', 'trader')));
 await assertFails(addDoc(collection(trader(), 'events'), ev('bob', 'purchase_logged', 'trader')));
 await assertFails(addDoc(collection(trader(), 'events'), ev('alice', 'purchase_verified', 'trader')));
 await assertFails(addDoc(collection(trader(), 'events'), ev('alice', 'purchase_verified', 'admin')));
 await assertSucceeds(addDoc(collection(admin(), 'events'), ev('alice', 'purchase_verified', 'admin')));
 await assertSucceeds(getDocs(query(collection(trader(), 'events'), where('uid', '==', 'alice'))));
 await assertFails(getDocs(collection(trader(), 'events')));
});

test('public content: anyone reads, only admins write', async () => {
 await assertSucceeds(getDoc(doc(anon(), 'config', 'catalog')));
 await assertSucceeds(getDocs(collection(anon(), 'popups')));
 await assertFails(setDoc(doc(anon(), 'config', 'catalog'), {firms: []}));
 await assertFails(setDoc(doc(trader(), 'popups', 'p1'), {title: 'x'}));
 await assertSucceeds(setDoc(doc(admin(), 'config', 'catalog'), {firms: [{id: 'squad', name: 'FundedSquad', code: 'WEBHUB'}]}));
 await assertSucceeds(setDoc(doc(admin(), 'popups', 'p1'), {title: 'Hi', active: true}));
 await assertSucceeds(getDoc(doc(anon(), 'publicPayouts', 'latest')));
 await assertFails(setDoc(doc(anon(), 'publicPayouts', 'latest'), {snapshot: {}}));
 await assertFails(getDoc(doc(anon(), 'payoutIndex', 'rise')));
 await assertFails(getDoc(doc(admin(), 'payoutIndex', 'rise')));
});

test('leads and pop-up stats: tightly validated anonymous writes', async () => {
 const lead = extra => ({name: 'Visitor', email: 'v@example.com', consent: true, popupId: 'p1', createdAt: serverTimestamp(), ...extra});
 await assertSucceeds(addDoc(collection(anon(), 'leads'), lead()));
 await assertFails(addDoc(collection(anon(), 'leads'), lead({consent: false})));
 await assertFails(addDoc(collection(anon(), 'leads'), lead({email: 'nope'})));
 await assertFails(addDoc(collection(anon(), 'leads'), lead({admin: true})));
 await assertFails(getDocs(collection(anon(), 'leads')));
 await assertSucceeds(getDocs(collection(admin(), 'leads')));
 const stats = doc(anon(), 'popupStats', 'p1');
 await assertSucceeds(setDoc(stats, {views: increment(1)}));
 await assertSucceeds(updateDoc(stats, {views: increment(1)}));
 await assertSucceeds(updateDoc(stats, {clicks: increment(1)}));
 await assertFails(updateDoc(stats, {views: 1000}));
 await assertFails(updateDoc(stats, {views: increment(5)}));
 await assertFails(getDoc(stats));
});

test('team: only owners manage admins, and cannot remove themselves', async () => {
 const HELPER = 'helper@admin.fundedfauj.invalid';
 await assertSucceeds(setDoc(doc(admin(), 'admins', HELPER), {role: 'support', name: '', addedBy: OWNER, addedAt: serverTimestamp()}));
 await assertFails(setDoc(doc(admin(), 'admins', 'someone@gmail.com'), {role: 'owner', name: '', addedBy: OWNER, addedAt: serverTimestamp()}));
 const helper = adminAs('h', HELPER);
 await assertSucceeds(getDocs(collection(helper, 'users')));
 await assertFails(setDoc(doc(helper, 'admins', 'friend@admin.fundedfauj.invalid'), {role: 'owner', name: '', addedBy: 'helper', addedAt: serverTimestamp()}));
 await assertFails(deleteDoc(doc(admin(), 'admins', OWNER)));
 await assertSucceeds(deleteDoc(doc(admin(), 'admins', HELPER)));
 await assertFails(getDocs(collection(trader(), 'admins')));
 await assertSucceeds(getDoc(doc(adminAs('h2', 'nobody@admin.fundedfauj.invalid'), 'admins', 'nobody@admin.fundedfauj.invalid')));
});

// ---------- weekly giveaway ----------
import {createHash} from 'node:crypto';
const sha = v => createHash('sha256').update(v).digest('hex');
const WEEK = 604800000, OFFSET = 325800000;
const weekStart = (now = Date.now()) => Math.floor((now - OFFSET) / WEEK) * WEEK + OFFSET;
function enter(db, {email = 'asha@example.com', whatsapp = '+919876543210', start = weekStart(), entryId, phoneId, extra = {}} = {}) {
 const at = Timestamp.fromMillis(start);
 const batch = writeBatch(db);
 batch.set(doc(db, 'giveawayEntries', entryId || `${start}_${sha(email)}`), {name: 'Asha', email, whatsapp, country: 'IN', consent: true, weekStart: at, source: 'popup', popupId: '', createdAt: serverTimestamp(), ...extra});
 batch.set(doc(db, 'giveawayPhones', phoneId || `${start}_${sha(whatsapp)}`), {weekStart: at, createdAt: serverTimestamp()});
 return batch.commit();
}

test('giveaway: one entry per email and per WhatsApp number each week', async () => {
 const db = anon();
 await assertSucceeds(enter(db));
 await assertFails(enter(db));                                              // same email + number again
 await assertFails(enter(db, {email: 'other@example.com'}));                 // same number, new email
 await assertFails(enter(db, {whatsapp: '+919876500000'}));                  // same email, new number
 await assertSucceeds(enter(db, {email: 'ravi@example.com', whatsapp: '+919811111111'}));
});

test('giveaway: entries must match their hashes, this week and valid fields', async () => {
 const db = anon();
 await assertFails(enter(db, {entryId: `${weekStart()}_${sha('someone@example.com')}`}));  // ID not from this email
 await assertFails(enter(db, {start: weekStart() + WEEK}));                                 // next week
 await assertFails(enter(db, {start: weekStart() - WEEK}));                                 // last week
 await assertFails(enter(db, {start: weekStart() + 3600000}));                              // not a Monday 00:00 IST
 await assertFails(enter(db, {email: 'Asha@Example.com'}));                                 // must be lower-case
 await assertFails(enter(db, {whatsapp: '98765 43210'}));                                   // not E.164
 await assertFails(enter(db, {extra: {consent: false}}));
 await assertFails(enter(db, {extra: {status: 'winner'}}));
 // the entry alone (without claiming the phone in the same write) is refused
 const start = weekStart();
 await assertFails(setDoc(doc(db, 'giveawayEntries', `${start}_${sha('solo@example.com')}`), {name: 'Solo', email: 'solo@example.com', whatsapp: '+919800000001', country: 'IN', consent: true, weekStart: Timestamp.fromMillis(start), source: 'popup', popupId: '', createdAt: serverTimestamp()}));
});

test('giveaway and members: private to admins', async () => {
 await assertSucceeds(enter(anon()));
 const email = 'asha@example.com';
 const member = {name: 'Asha', email, whatsapp: '+919876543210', country: 'IN', consent: true, source: 'popup', createdAt: serverTimestamp()};
 await assertSucceeds(setDoc(doc(anon(), 'members', sha(email)), member));
 await assertFails(setDoc(doc(anon(), 'members', sha(email)), member));             // created once only
 await assertFails(setDoc(doc(anon(), 'members', sha('x@example.com')), member));   // ID must be the email hash
 await assertFails(getDoc(doc(anon(), 'members', sha(email))));
 await assertFails(getDocs(collection(trader(), 'giveawayEntries')));
 await assertFails(getDocs(collection(trader(), 'members')));
 await assertSucceeds(getDocs(collection(admin(), 'giveawayEntries')));
 await assertSucceeds(getDocs(collection(admin(), 'members')));
});

test('traders can record WhatsApp consent on their profile', async () => {
 await assertSucceeds(updateDoc(doc(trader(), 'users', 'alice'), {phone: '+919876543210', consent: true, onboarded: true}));
 await assertFails(updateDoc(doc(trader(), 'users', 'alice'), {consent: 'yes'}));
});

// ---------- Phase 2: members area ----------
test('rulebooks unlock only after an admin verifies a matching purchase', async () => {
 const book = {firmId: 'squad', model: 'instant', size: '50000', profitTarget: 'None', lastChecked: '2026-12-12'};
 await assertSucceeds(setDoc(doc(admin(), 'rulebooks', 'squad_instant_50000'), book));
 await assertFails(setDoc(doc(trader(), 'rulebooks', 'squad_instant_50000'), book));
 await assertFails(getDoc(doc(trader(), 'rulebooks', 'squad_instant_50000')));
 await assertFails(setDoc(doc(trader(), 'users', 'alice', 'unlocks', 'squad_instant_50000'), {at: new Date()}));
 await assertSucceeds(setDoc(doc(admin(), 'users', 'alice', 'unlocks', 'squad_instant_50000'), {purchaseId: 'p1', at: serverTimestamp()}));
 await assertSucceeds(getDoc(doc(trader(), 'rulebooks', 'squad_instant_50000')));
 await assertFails(getDoc(doc(trader('bob'), 'rulebooks', 'squad_instant_50000')));
 await assertFails(getDocs(collection(trader(), 'rulebooks')));
 await assertFails(getDoc(doc(anon(), 'rulebooks', 'squad_instant_50000')));
 await assertSucceeds(getDocs(collection(trader(), 'users', 'alice', 'unlocks')));
 await assertFails(getDocs(collection(trader('bob'), 'users', 'alice', 'unlocks')));
});

const payout = (uid, extra = {}) => ({uid, userName: 'Alice', userEmail: 'alice@example.com', firmId: 'squad', firmName: 'FundedSquad', amount: 1250, currency: 'USD',
 paidAt: Timestamp.fromDate(new Date(Date.now() - 86400000)), proofUrl: 'https://example.com/proof.png', wallConsent: true, status: 'pending', adminNote: '',
 createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra});
test('payout log: own entries only, admins approve for the Payout Wall', async () => {
 await assertSucceeds(setDoc(doc(trader(), 'payouts', 'p1'), payout('alice')));
 await assertFails(setDoc(doc(trader(), 'payouts', 'p2'), payout('alice', {proofUrl: 'http://insecure.example.com/x.png'})));
 await assertFails(setDoc(doc(trader(), 'payouts', 'p3'), payout('alice', {status: 'approved'})));
 await assertFails(setDoc(doc(trader(), 'payouts', 'p4'), payout('alice', {amount: -5})));
 await assertFails(setDoc(doc(trader(), 'payouts', 'p5'), payout('bob')));
 await assertFails(getDoc(doc(trader('bob'), 'payouts', 'p1')));
 await assertFails(updateDoc(doc(trader(), 'payouts', 'p1'), {status: 'approved'}));
 await assertSucceeds(updateDoc(doc(admin(), 'payouts', 'p1'), {status: 'approved', adminNote: '', updatedAt: serverTimestamp(), pinned: false}));
 await assertFails(updateDoc(doc(trader(), 'payouts', 'p1'), {amount: 99999, updatedAt: serverTimestamp()}));
 await assertSucceeds(deleteDoc(doc(trader(), 'payouts', 'p1')));
});

test('trading profile and sign-up source are validated', async () => {
 const t = {buySoon: 'This month', problem: 'Getting paid out', firms: ['squad'], accountTypes: ['1-step'], markets: ['Forex', 'Gold'], pay: ['UPI'], city: 'Pune', discord: 'asha#1', updatedAt: serverTimestamp()};
 await assertSucceeds(updateDoc(doc(trader(), 'users', 'alice'), {trading: t}));
 await assertFails(updateDoc(doc(trader(), 'users', 'alice'), {trading: {...t, isVip: true}}));
 await assertFails(updateDoc(doc(trader(), 'users', 'alice'), {trading: {...t, pay: ['UPI', 'Card', 'USDT', 'Crypto']}}));
 await assertSucceeds(setDoc(doc(trader('carol'), 'users', 'carol'), profile('carol@example.com', {source: {utm_source: 'instagram', referrer: 'https://instagram.com/', landing: '/'}})));
 await assertFails(setDoc(doc(trader('dave'), 'users', 'dave'), profile('dave@example.com', {source: {utm_source: 'x', admin: true}})));
});

test('tickets: three topics plus firm reports; admins can flag for Firm Watch', async () => {
 await assertSucceeds(setDoc(doc(trader(), 'tickets', 't1'), ticket('alice', {category: 'purchase'})));
 await assertFails(setDoc(doc(trader(), 'tickets', 't2'), ticket('alice', {category: 'refund'})));
 await assertFails(setDoc(doc(trader(), 'tickets', 't3'), ticket('alice', {category: 'firm-report'})));
 await assertSucceeds(setDoc(doc(trader(), 'tickets', 't4'), ticket('alice', {category: 'firm-report', firmId: 'squad', firmName: 'FundedSquad'})));
 await assertFails(updateDoc(doc(trader(), 'tickets', 't4'), {firmWatch: true}));
 await assertSucceeds(updateDoc(doc(admin(), 'tickets', 't4'), {firmWatch: true}));
});

test('firm counters: anonymous +1 only, admin read', async () => {
 await assertSucceeds(setDoc(doc(anon(), 'firmStats', 'squad'), {copies: 1}));
 await assertSucceeds(updateDoc(doc(anon(), 'firmStats', 'squad'), {copies: increment(1)}));
 await assertFails(updateDoc(doc(anon(), 'firmStats', 'squad'), {copies: 500}));
 await assertFails(setDoc(doc(anon(), 'firmStats', 'Bad ID!'), {views: 1}));
 await assertFails(getDoc(doc(anon(), 'firmStats', 'squad')));
 await assertSucceeds(getDoc(doc(admin(), 'firmStats', 'squad')));
});

const traderDb = uid => trader(uid);
test('phase 3: giveaway draws are admin-only, audited and never deleted', async () => {
 const admin = adminAs('admin-uid', OWNER), trader = traderDb('alice'), anon = env.unauthenticatedContext().firestore();
 const hex = c => c.repeat(64);
 const draw = {poolHash: hex('a'), seed: hex('b'), poolSize: 3, poolIds: ['x', 'y', 'z'], index: 1, history: [], drawnAt: serverTimestamp(), drawnBy: 'localtest'};
 await assertSucceeds(setDoc(doc(admin, 'giveawayDraws', '1765132200000'), draw));
 await assertFails(getDoc(doc(trader, 'giveawayDraws', '1765132200000')));
 await assertFails(getDoc(doc(anon, 'giveawayDraws', '1765132200000')));
 await assertFails(setDoc(doc(trader, 'giveawayDraws', '1765737000000'), draw));
 await assertFails(setDoc(doc(admin, 'giveawayDraws', 'not-a-week'), draw));
 // A re-draw can change the seed but must keep the pool and grow the history.
 await assertSucceeds(updateDoc(doc(admin, 'giveawayDraws', '1765132200000'), {seed: hex('c'), index: 2, history: [{seed: hex('b'), index: 1, reason: 'no response'}]}));
 await assertFails(updateDoc(doc(admin, 'giveawayDraws', '1765132200000'), {poolSize: 2}));
 await assertFails(updateDoc(doc(admin, 'giveawayDraws', '1765132200000'), {history: []}));
 await assertFails(deleteDoc(doc(admin, 'giveawayDraws', '1765132200000')));
 // The public Payout Wall lives in config (public read, admin write).
 await assertSucceeds(setDoc(doc(admin, 'config', 'payoutWall'), {items: [], founder: []}));
 await assertSucceeds(getDoc(doc(anon, 'config', 'payoutWall')));
 await assertFails(setDoc(doc(trader, 'config', 'payoutWall'), {items: []}));
});
