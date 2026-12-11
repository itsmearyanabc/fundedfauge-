// Shared page chrome for every public page: mobile menu, modal, toast, copy, and the signed-in "Dashboard" link.
let toastTimer;
export function toast(text) {
 const el = document.querySelector('#toast');
 if (!el) return;
 el.textContent = text;
 el.classList.add('show');
 clearTimeout(toastTimer);
 toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

export async function copyText(text) {
 try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

const modal = () => document.querySelector('#modal');
export function openModal(html) {
 const m = modal();
 if (!m) return null;
 m.querySelector('#modal-body').innerHTML = html;
 if (!m.open) m.showModal();
 m.querySelector('#modal-body').querySelector('input:not([type=checkbox]):not([readonly]),button:not(.link-btn)')?.focus({preventScroll: true});
 return m.querySelector('#modal-body');
}
export function closeModal() { modal()?.open && modal().close(); }
export const modalOpen = () => Boolean(modal()?.open);

export function initChrome() {
 const nav = document.querySelector('#site-nav');
 const menu = document.querySelector('.menu-btn');
 const close = () => { nav?.classList.remove('open'); menu?.setAttribute('aria-expanded', 'false'); };
 menu?.addEventListener('click', () => { const on = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', String(on)); });
 nav?.querySelectorAll('a').forEach(a => a.addEventListener('click', close));
 document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
 document.addEventListener('click', e => { if (!e.target.closest('.site-header')) close(); });

 const m = modal();
 if (m) {
  m.querySelector('.modal-close').addEventListener('click', () => m.close());
  m.addEventListener('click', e => {
   if (e.target.closest('[data-close]')) return m.close();
   if (e.target === m) { const r = m.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) m.close(); }
  });
 }
 // Pages without the quiz send "Find my account" to the homepage.
 if (!document.querySelector('#firm-list')) document.querySelectorAll('[data-quiz]').forEach(b => b.addEventListener('click', () => { location.href = '/#rankings'; }));

 // Signed-in traders (flag set by the trader app) see "Dashboard" instead of "Sign in".
 if (window.FF?.member?.()) document.querySelectorAll('[data-account-link]').forEach(a => {
  a.href = '/app';
  a.lastElementChild && a.dataset.accountLink === 'cta' ? (a.lastElementChild.textContent = 'Open your dashboard') : (a.textContent = 'Dashboard');
 });
}
