import {signal} from '@preact/signals';
import {onAuthStateChanged, signInWithPopup, signInWithRedirect, getRedirectResult, signOut as fbSignOut} from 'firebase/auth';
import {doc, getDoc, setDoc, updateDoc, addDoc, collection, serverTimestamp, onSnapshot} from 'firebase/firestore';
import {auth, db, googleProvider} from './firebase.js';

// undefined = still loading, null = signed out, object = Firebase user
export const authUser = signal(undefined);
onAuthStateChanged(auth, user => {
 authUser.value = user;
 try { user ? localStorage.setItem('ff-member', '1') : localStorage.removeItem('ff-member'); } catch {}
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
export async function ensureProfile(user) {
 const ref = doc(db, 'users', user.uid);
 const snap = await getDoc(ref);
 if (!snap.exists()) {
  await setDoc(ref, {
   name: (user.displayName || '').slice(0, 100), email: user.email, photo: user.photoURL || null,
   phone: '', country: '', status: 'active', onboarded: false, createdAt: serverTimestamp(), lastSeenAt: serverTimestamp()
  });
  await logEvent(user.uid, 'signed_up', 'Signed up with Google');
 } else if (snap.data().status === 'active') {
  updateDoc(ref, {lastSeenAt: serverTimestamp()}).catch(() => {});
 }
 return ref;
}

export const watchDoc = (path, callback, onError) => onSnapshot(doc(db, ...path), snap => callback(snap.exists() ? {id: snap.id, ...snap.data()} : null), onError);

export async function adminRole(user) {
 if (!user?.email || !user.emailVerified) return null;
 try {
  const snap = await getDoc(doc(db, 'admins', user.email));
  return snap.exists() ? snap.data().role || 'editor' : null;
 } catch {
  return null;
 }
}
