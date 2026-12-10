import {initializeApp} from 'firebase/app';
import {getAuth, connectAuthEmulator, GoogleAuthProvider} from 'firebase/auth';
import {initializeFirestore, connectFirestoreEmulator, persistentLocalCache, persistentMultipleTabManager} from 'firebase/firestore';

const env = import.meta.env;
export const firebaseApp = initializeApp({
 apiKey: env.VITE_FIREBASE_API_KEY,
 authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
 projectId: env.VITE_FIREBASE_PROJECT_ID,
 appId: env.VITE_FIREBASE_APP_ID
});

export const auth = getAuth(firebaseApp);
// Offline cache makes repeat visits instant and keeps the app usable on flaky mobile data.
export const db = initializeFirestore(firebaseApp, {localCache: persistentLocalCache({tabManager: persistentMultipleTabManager()})});
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({prompt: 'select_account'});

if (env.VITE_FIRESTORE_EMULATOR) {
 const [host, port] = env.VITE_FIRESTORE_EMULATOR.split(':');
 connectFirestoreEmulator(db, host, Number(port));
 connectAuthEmulator(auth, 'http://' + (env.VITE_AUTH_EMULATOR || '127.0.0.1:9099'), {disableWarnings: true});
}
