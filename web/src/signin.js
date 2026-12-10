import './styles/app.css';
import {onAuthStateChanged} from 'firebase/auth';
import {auth} from './shared/firebase.js';
import {signInWithGoogle, isTraderSession} from './shared/session.js';
import {icons} from './shared/icons.js';

// Static sign-in page: hydrate icons, then hand off to Firebase Auth.
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icons[el.dataset.icon] || ''; });
const button = document.querySelector('#google-signin');
const error = document.querySelector('#signin-error');
const next = () => {
 const target = new URLSearchParams(location.search).get('next');
 return target && /^\/app(\/|$|#)/.test(target) ? target : '/app';
};
onAuthStateChanged(auth, user => {
 if (user && isTraderSession(user)) location.replace(next());
 else button.disabled = false;
});
button.addEventListener('click', async () => {
 button.disabled = true;
 error.textContent = '';
 try {
  if (auth.currentUser && !isTraderSession(auth.currentUser)) await auth.signOut();
  await signInWithGoogle();
 } catch (e) {
  error.textContent = e.code === 'auth/unauthorized-domain'
   ? 'This website address is not yet allowed for Google sign-in. Please contact FundedFauj.'
   : 'Google sign-in failed. Please try again.';
  button.disabled = false;
 }
});
