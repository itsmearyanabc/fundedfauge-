import {signal} from '@preact/signals';
import {onAuthStateChanged, signInWithPopup, signInWithRedirect, getRedirectResult, signInWithEmailAndPassword, signOut as fbSignOut} from 'firebase/auth';
import {doc, getDoc, setDoc, updateDoc, addDoc, collection, serverTimestamp, onSnapshot} from 'firebase/firestore';
import {auth, db, googleProvider} from './firebase.js';

// undefined = still loading, null = signed out, object = Firebase user
export const authUser = signal(undefined);
onAuthStateChanged(auth, user => {
 authUser.value = user;
 // Homepage shows "Dashboard" only for trader (Google) sessions.
 try { user?.providerData?.[0]?.providerId === 'google.com' ? localStorage.setItem('ff-member', '1') : localStorage.removeItem('ff-member'); } catch {}
});
getRedirectResult(auth).catch(() => {});

export async function signInWithGoogle() {
 try {
  await signInWithPopup(auth, googleProvider);
 } catch (error) {
  // Popups are often blocked inside in-app browsers (Instagram, WhatsApp); fall back to a redirect.
  if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(error.code)) {
   await signInWithRedirect(auth, googleProvider);
   return;
  }
  if (error.code === 'auth/popup-closed-by-user') return;
  throw error;
 }
}
export const signOut = () => fbSignOut(auth);

export const logEvent = (uid, type, label, ref = null, actor = 'trader') =>
 addDoc(collection(db, 'events'), {uid, type, actor, label, ref, at: serverTimestamp()}).catch(() => {});

// Creates the trader profile on first sign-in; afterwards only refreshes "last seen".
// "How did you find us": first-touch UTM/referrer the homepage stored in localStorage.
const firstTouch = () => {
 try {
  const raw = JSON.parse(localStorage.getItem('ff-src') || 'null');
  if (!raw || typeof raw !== 'object') return {};
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  return {source: {utm_source: str(raw.utm_source, 100), utm_medium: str(raw.utm_medium, 100), utm_campaign: str(raw.utm_campaign, 100), referrer: str(raw.referrer, 300), landing: str(raw.landing, 300), at: str(raw.at, 40)}};
 } catch { return {}; }
};
export async function ensureProfile(user) {
 // Lets the homepage giveaway form skip the email field for signed-in members.
 try { localStorage.setItem('ff-member-email', (user.email || '').toLowerCase()); } catch {}
 const ref = doc(db, 'users', user.uid);
 const snap = await getDoc(ref);
 if (!snap.exists()) {
  await setDoc(ref, {
   name: (user.displayName || '').slice(0, 100), email: user.email, photo: user.photoURL || null,
   phone: '', country: '', status: 'active', onboarded: false, createdAt: serverTimestamp(), lastSeenAt: serverTimestamp(), ...firstTouch()
  });
  await logEvent(user.uid, 'signed_up', 'Signed up with Google');
 } else if (snap.data().status === 'active') {
  updateDoc(ref, {lastSeenAt: serverTimestamp()}).catch(() => {});
 }
 return ref;
}

export const watchDoc = (path, callback, onError) => onSnapshot(doc(db, ...path), snap => callback(snap.exists() ? {id: snap.id, ...snap.data()} : null), onError);

// ---------- admins: admin ID + password (never Google) ----------
export const ADMIN_DOMAIN = 'admin.fundedfauj.invalid';
export const adminIdPattern = /^[a-z0-9._-]{3,40}$/;
export const adminEmail = id => `${String(id).trim().toLowerCase()}@${ADMIN_DOMAIN}`;
export const adminIdOf = email => String(email || '').replace('@' + ADMIN_DOMAIN, '');
export const providerOf = user => user?.providerData?.[0]?.providerId || null;
export const isAdminSession = user => providerOf(user) === 'password' && String(user?.email || '').endsWith('@' + ADMIN_DOMAIN);
export const isTraderSession = user => providerOf(user) === 'google.com';

export async function signInAdmin(id, password) {
 const clean = String(id).trim().toLowerCase();
 if (!adminIdPattern.test(clean)) { const e = new Error('Invalid admin ID'); e.code = 'auth/invalid-credential'; throw e; }
 return signInWithEmailAndPassword(auth, adminEmail(clean), password);
}

export async function adminRole(user) {
 if (!isAdminSession(user)) return null;
 try {
  const snap = await getDoc(doc(db, 'admins', user.email));
  return snap.exists() ? snap.data().role || 'editor' : null;
 } catch {
  return null;
 }
}
