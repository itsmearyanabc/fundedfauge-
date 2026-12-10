// Visitor pop-up engine. Every rule comes from the admin panel (Pop-ups section).
// Supports several pop-ups: the first eligible one by priority is shown, at most one per page view.
(async () => {
 if (!window.FF?.ready) return;
 const all = await FF.popups().catch(() => []);
 const now = Date.now();
 const mobile = matchMedia('(max-width: 760px)').matches;
 const member = FF.member();
 const page = location.pathname === '/' ? 'home' : location.pathname.replace(/^\/|\/$/g, '');
 const storageKey = id => 'ff-popup-' + id;
 const seen = popup => {
  const store = popup.frequency === 'session' ? sessionStorage : localStorage;
  try { return JSON.parse(store.getItem(storageKey(popup.id)) || 'null'); } catch { return null; }
 };
 const remember = popup => {
  const store = popup.frequency === 'session' ? sessionStorage : localStorage;
  try { store.setItem(storageKey(popup.id), JSON.stringify({v: popup.version || 0, at: Date.now()})); } catch {}
 };
 const eligible = popup => {
  if (!popup.active) return false;
  if (popup.startAt && Date.parse(popup.startAt) > now) return false;
  if (popup.endAt && Date.parse(popup.endAt) < now) return false;
  const pages = popup.pages?.length ? popup.pages : ['home'];
  if (!pages.includes('all') && !pages.includes(page)) return false;
  if ((popup.devices === 'desktop' && mobile) || (popup.devices === 'mobile' && !mobile)) return false;
  if ((popup.audience === 'visitors' || popup.type === 'register') && member) return false;
  if (popup.audience === 'members' && !member) return false;
  const last = seen(popup);
  if (last && last.v === (popup.version || 0)) {
   if (popup.frequency === 'once' || popup.frequency === 'session' || !popup.frequency) return false;
   if (popup.frequency === 'days' && Date.now() - last.at < (popup.days || 7) * 86400000) return false;
  }
  return true;
 };
 const popup = all.filter(eligible).sort((a, b) => (a.priority ?? 10) - (b.priority ?? 10))[0];
 if (!popup) return;

 const safeUrl = url => (/^https:\/\//.test(url || '') ? url : '');
 const button = fallback => escapeHTML(popup.buttonText || fallback);
 function show() {
  if (shown || document.querySelector('#modal')?.open) return;
  shown = true;
  cleanup();
  remember(popup);
  FF.bump(popup.id, 'views');
  const image = safeUrl(popup.imageUrl) ? `<img class="popup-image" src="${escapeHTML(popup.imageUrl)}" alt="" loading="lazy">` : '';
  const link = safeUrl(popup.url);
  const action = popup.type === 'signup'
   ? `<form class="signup-form" data-popup-form><label>Name<input name="name" required maxlength="100" autocomplete="given-name"></label><label>Email<input name="email" type="email" required maxlength="254" autocomplete="email"></label><label class="consent"><input name="consent" type="checkbox" required> I agree to receive FundedFauj updates by email.</label><button class="button dark">${button('Sign me up')}</button><p role="status" data-popup-status></p></form>`
   : popup.type === 'register'
    ? `<a class="button dark popup-cta" href="/signin" data-popup-click>${button('Continue with Google')}</a>`
    : link ? `<a class="button dark popup-cta" href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer" data-popup-click>${button(popup.type === 'community' ? 'Join our community' : 'Learn more')}</a>` : '';
  open(`${image}${popup.eyebrow ? `<div class="eyebrow">${escapeHTML(popup.eyebrow)}</div>` : ''}<h2 class="modal-title">${escapeHTML(popup.title)}</h2><p class="modal-copy">${escapeHTML(popup.message)}</p>${action}`);
  const body = document.querySelector('#modal-body');
  body.querySelector('[data-popup-click]')?.addEventListener('click', () => { FF.bump(popup.id, 'clicks'); FF.bump(popup.id, 'conversions'); });
  const form = body.querySelector('[data-popup-form]');
  form?.addEventListener('submit', async event => {
   event.preventDefault();
   const status = form.querySelector('[data-popup-status]');
   const submit = form.querySelector('button');
   submit.disabled = true;
   FF.bump(popup.id, 'clicks');
   try {
    await FF.lead({name: form.elements.name.value.trim(), email: form.elements.email.value.trim(), popupId: popup.id});
    FF.bump(popup.id, 'conversions');
    status.textContent = 'You’re on the list. Thank you!';
   } catch (error) {
    status.textContent = error.message;
    submit.disabled = false;
   }
  });
 }

 let shown = false;
 const start = Date.now();
 const delay = (popup.delay ?? 6) * 1000;
 const depth = (popup.scroll ?? 0) / 100;
 const ready = () => {
  const distance = document.documentElement.scrollHeight - innerHeight;
  return Date.now() - start >= delay && (depth <= 0 || scrollY >= distance * depth);
 };
 const check = () => { if (popup.trigger !== 'exit' && ready()) show(); };
 const exit = event => { if (event.clientY <= 0 && Date.now() - start >= Math.min(delay, 3000)) show(); };
 const timer = setInterval(check, 400);
 const cleanup = () => { clearInterval(timer); removeEventListener('scroll', check); document.removeEventListener('mouseout', exit); };
 addEventListener('scroll', check, {passive: true});
 // Exit intent: desktop pointer leaves through the top; on phones fall back to delay + scroll.
 if (popup.trigger === 'exit') {
  if (mobile) popup.trigger = 'time';
  else document.addEventListener('mouseout', exit);
 }
 check();
})();
