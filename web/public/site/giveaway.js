// Weekly $50K giveaway pop-up (build spec, Dec 11 2026).
// Opens 8 s after arriving or on exit intent (desktop: pointer to the tab bar; phone: fast scroll up), whichever is first.
// Closed → hidden for 3 days and a slim sticky bar stays. Copy, timing and on/off come from the admin Pop-ups page
// (a pop-up of type "giveaway"); without one, the giveaway is still reachable from every "Enter" button.
import {esc, safeUrl} from './render.mjs';
import {openModal, modalOpen} from './chrome.js';
import {COUNTRIES, byCode} from './countries.js';

const DEFAULTS = {
 id: 'giveaway', type: 'giveaway', eyebrow: '', title: 'Win a FREE $50K Funded Account 🎁',
 message: 'Every week, one FundedFauj member wins a $50K challenge. Free to enter. Winner announced live on Instagram and in our WhatsApp channel.',
 buttonText: "Enter this week's giveaway →", trustLine: 'Built by traders, for traders. 70,000+ traders already follow Vaibhav.',
 delay: 8, trigger: 'either', days: 3, devices: 'all', audience: 'all'
};
const FF = window.FF;
const store = {
 get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
 set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const mobile = matchMedia('(max-width: 760px)').matches;
let popup = {...DEFAULTS};
let site = {};
const enteredThisWeek = () => FF && store.get('ff-gw-entered') === FF.weekStart();
const closedRecently = () => { const at = store.get('ff-gw-closed'); return at && Date.now() - at < (popup.days || 3) * 86400000; };
const bump = counter => FF?.bump(popup.id || 'giveaway', counter);

// ---------- sticky bar ----------
const bar = document.querySelector('#giveaway-bar');
function showBar() {
 if (!bar || enteredThisWeek()) return;
 try { if (sessionStorage.getItem('ff-gw-bar-off')) return; } catch {}
 bar.classList.add('on');
}
bar?.querySelector('[data-bar-close]')?.addEventListener('click', () => { bar.classList.remove('on'); try { sessionStorage.setItem('ff-gw-bar-off', '1'); } catch {} });

// ---------- form ----------
function channelButtons() {
 const wa = safeUrl(site.whatsapp), dc = safeUrl(site.discord);
 return `<div class="actions">
  ${wa ? `<a class="btn btn-primary btn-block" href="${esc(wa)}" target="_blank" rel="noopener">Join our WhatsApp channel</a>` : ''}
  ${dc ? `<a class="btn btn-secondary btn-block" href="${esc(dc)}" target="_blank" rel="noopener">Join Discord for support &amp; community</a>` : ''}
 </div>
 ${wa || dc ? '<p class="fine">Winners, new codes and firm alerts are posted here first.</p>' : ''}
 <p style="margin-top:16px"><a href="/signin?next=/app">Add your account and get its payout rulebook →</a></p>`;
}
function success(duplicate) {
 openModal(`<div class="gw-success"><div class="eyebrow" style="justify-content:center">★ Weekly giveaway</div>
  <h2 id="modal-title">${duplicate ? "You're already in this week's giveaway ✅" : "You're in! ✅"}</h2>
  <p>${duplicate ? 'One entry per person per week. Come back next week for a new entry.' : "Your entry for this week's $50K giveaway is confirmed."}</p>
  ${channelButtons()}</div>`);
}

function form(auto) {
 const memberEmail = (() => { try { return localStorage.getItem('ff-member-email') || ''; } catch { return ''; } })();
 let country = byCode('IN');
 const body = openModal(`<div class="eyebrow">★ Weekly giveaway</div>
  <h2 id="modal-title">${esc(popup.title)}</h2><p>${esc(popup.message)}</p>
  <form class="gw-form" novalidate>
   <div><label for="gw-name">Full name</label><input class="gw-input" id="gw-name" name="name" autocomplete="name" maxlength="100" required></div>
   ${memberEmail ? `<p class="fine">Entering as <strong style="color:var(--ff-cream)">${esc(memberEmail)}</strong> (your Google account).</p><input type="hidden" name="email" value="${esc(memberEmail)}">`
    : `<div><label for="gw-email">Email</label><input class="gw-input" id="gw-email" name="email" type="email" autocomplete="email" maxlength="254" required aria-describedby="gw-email-help"><span class="gw-help" id="gw-email-help">⚠️ Double-check your email. If we can't reach the winner, they lose the $50K account and we pick someone else.</span></div>`}
   <div><label for="gw-phone">WhatsApp number</label>
    <div class="gw-phone" style="margin-top:6px"><button class="gw-input" type="button" data-cc aria-haspopup="listbox" aria-expanded="false" aria-label="Country code">${country.flag} +${country.dial}</button><input class="gw-input" id="gw-phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="18" required></div>
    <div data-cc-panel hidden><input class="gw-input" style="margin-top:8px" type="search" placeholder="Search country or code" aria-label="Search country" data-cc-search><div class="cc-list" role="listbox" data-cc-list></div></div>
    <span class="gw-help" style="display:block;margin-top:6px">⚠️ Enter your real WhatsApp number. Winners are contacted here first, and a wrong number means you lose the $50K account.</span></div>
   <label class="gw-consent"><input type="checkbox" name="consent" required><span>I agree to receive giveaway results, firm alerts and offers from FundedFauj on WhatsApp and email. I can opt out anytime. See our <a href="/privacy" target="_blank">privacy policy</a>.</span></label>
   <p class="gw-error" role="alert" data-error></p>
   <button class="btn btn-primary btn-block" type="submit">${esc(popup.buttonText || DEFAULTS.buttonText)}</button>
   <p class="gw-trust">${esc(popup.trustLine || DEFAULTS.trustLine)}</p>
   <p class="fine" style="text-align:center">Free entry, no purchase needed. <a href="/giveaway-terms" target="_blank">Giveaway terms</a></p>
  </form>`);
 if (!body) return;
 bump('views');
 const f = body.querySelector('form');
 const err = body.querySelector('[data-error]');
 const ccBtn = body.querySelector('[data-cc]'), panel = body.querySelector('[data-cc-panel]'), list = body.querySelector('[data-cc-list]'), find = body.querySelector('[data-cc-search]');
 const fill = q => {
  const s = q.trim().toLowerCase().replace(/^\+/, '');
  list.innerHTML = COUNTRIES.filter(c => !s || c.name.toLowerCase().includes(s) || c.dial.startsWith(s) || c.code.toLowerCase() === s).slice(0, 60)
   .map(c => `<button type="button" role="option" data-code="${c.code}">${c.flag} ${esc(c.name)} <span style="margin-left:auto;color:var(--ff-muted)">+${c.dial}</span></button>`).join('') || '<p class="fine" style="padding:10px">No match</p>';
 };
 ccBtn.addEventListener('click', () => { const open = panel.hidden; panel.hidden = !open; ccBtn.setAttribute('aria-expanded', String(open)); if (open) { fill(''); find.value = ''; find.focus(); } });
 find.addEventListener('input', () => fill(find.value));
 list.addEventListener('click', e => { const b = e.target.closest('[data-code]'); if (!b) return; country = byCode(b.dataset.code); ccBtn.textContent = `${country.flag} +${country.dial}`; panel.hidden = true; ccBtn.setAttribute('aria-expanded', 'false'); f.elements.phone.focus(); });

 f.addEventListener('submit', async e => {
  e.preventDefault();
  const name = f.elements.name.value.trim().replace(/\s+/g, ' ');
  const email = f.elements.email.value.trim().toLowerCase();
  const digits = f.elements.phone.value.replace(/\D/g, '').replace(/^0+/, '');
  const [min, max] = country.length;
  const bad = (el, message) => { err.textContent = message; if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); } return false; };
  f.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
  if (name.length < 2) return bad(f.elements.name, 'Enter your full name.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) return bad(f.elements.email.type === 'hidden' ? null : f.elements.email, 'Enter a valid email address.');
  if (digits.length < min || digits.length > max) return bad(f.elements.phone, country.code === 'IN' ? 'Enter your 10-digit WhatsApp number.' : `Enter a valid ${country.name} WhatsApp number (${min === max ? min : `${min}–${max}`} digits).`);
  if (!f.elements.consent.checked) return bad(f.elements.consent, 'Please tick the box to agree to receive the results and offers.');
  err.textContent = '';
  const submit = f.querySelector('[type=submit]');
  submit.disabled = true; submit.textContent = 'Saving your entry…';
  bump('clicks');
  try {
   const result = await FF.enterGiveaway({name: name.slice(0, 100), email, whatsapp: `+${country.dial}${digits}`, country: country.code, popupId: popup.id, source: memberEmail ? 'google' : 'popup'});
   store.set('ff-gw-entered', FF.weekStart());
   bar?.classList.remove('on');
   if (!result.duplicate) bump('conversions');
   success(result.duplicate);
  } catch (error) {
   err.textContent = error.message;
   submit.disabled = false; submit.textContent = popup.buttonText || DEFAULTS.buttonText;
  }
 });
}

function open(auto) {
 if (!FF?.ready) return;
 if (enteredThisWeek()) return success(true);
 form(auto);
}
document.addEventListener('click', e => { if (e.target.closest('[data-giveaway]')) { e.preventDefault(); open(false); } });
document.querySelector('#modal')?.addEventListener('close', () => {
 if (!enteredThisWeek() && document.querySelector('#modal-body .gw-form')) { store.set('ff-gw-closed', Date.now()); showBar(); }
});

// ---------- automatic trigger ----------
async function auto() {
 if (!FF?.ready) return;
 const [list, cfg] = await Promise.all([FF.popups().catch(() => []), FF.doc('config/site').catch(() => null)]);
 site = cfg || {};
 const live = p => p.active && (!p.startAt || Date.parse(p.startAt) <= Date.now()) && (!p.endAt || Date.parse(p.endAt) + 86400000 > Date.now())
  && !((p.devices === 'desktop' && mobile) || (p.devices === 'mobile' && !mobile));
 const ordered = list.filter(live).sort((a, b) => (a.priority ?? 10) - (b.priority ?? 10));
 const active = ordered.find(p => p.type === 'giveaway' || p.type === 'signup');
 if (!active) return other(ordered.find(p => p.type !== 'giveaway' && p.type !== 'signup')); // giveaway pop-up off: buttons still work
 popup = {...DEFAULTS, ...Object.fromEntries(Object.entries(active).filter(([, v]) => v !== '' && v != null))};
 if ((popup.devices === 'desktop' && mobile) || (popup.devices === 'mobile' && !mobile)) return;
 if (enteredThisWeek()) return;
 if (closedRecently()) return showBar();
 let fired = false;
 const fire = () => {
  if (fired) return;
  if (modalOpen()) return; // never cover another dialog (quiz, firm details); try again shortly
  fired = true; cleanup(); open(true);
 };
 const start = Date.now();
 const timer = popup.trigger === 'exit' ? null : setInterval(() => { if (Date.now() - start >= (popup.delay ?? 8) * 1000) fire(); }, 500);
 const onLeave = e => { if (!e.relatedTarget && e.clientY <= 0) fire(); };
 let lastY = scrollY, lastT = performance.now();
 const onScroll = () => {
  const now = performance.now(), dy = scrollY - lastY, dt = now - lastT;
  if (scrollY > 600 && dy < -120 && dt < 250) fire(); // fast flick back up on phones
  lastY = scrollY; lastT = now;
 };
 const cleanup = () => { clearInterval(timer); document.removeEventListener('mouseout', onLeave); removeEventListener('scroll', onScroll); };
 if (popup.trigger !== 'time') { document.addEventListener('mouseout', onLeave); addEventListener('scroll', onScroll, {passive: true}); }
}
// Other pop-up types from the admin builder (register, community, announcement): shown once per visitor,
// or every N days, after their delay.
function other(p) {
 if (!p) return;
 const member = FF.member?.();
 if ((p.audience === 'visitors' || p.type === 'register') && member) return;
 if (p.audience === 'members' && !member) return;
 const key = 'ff-popup-' + p.id, last = store.get(key);
 if (last && last.v === (p.version || 0) && (p.frequency !== 'days' || Date.now() - last.at < (p.days || 7) * 86400000) && p.frequency !== 'always') return;
 setTimeout(() => {
  if (modalOpen()) return;
  store.set(key, {v: p.version || 0, at: Date.now()});
  FF.bump(p.id, 'views');
  const url = p.type === 'register' ? '/signin' : safeUrl(p.url);
  const body = openModal(`${safeUrl(p.imageUrl) ? `<img src="${esc(p.imageUrl)}" alt="" style="border-radius:10px;margin-bottom:16px">` : ''}${p.eyebrow ? `<div class="eyebrow">${esc(p.eyebrow)}</div>` : ''}
   <h2 id="modal-title">${esc(p.title)}</h2><p>${esc(p.message)}</p>
   ${url ? `<div class="modal-actions"><a class="btn btn-primary" href="${esc(url)}" ${p.type === 'register' ? '' : 'target="_blank" rel="noopener"'} data-pop-cta>${esc(p.buttonText || (p.type === 'register' ? 'Continue with Google' : p.type === 'community' ? 'Join our community' : 'Learn more'))}</a></div>` : ''}`);
  body?.querySelector('[data-pop-cta]')?.addEventListener('click', () => { FF.bump(p.id, 'clicks'); FF.bump(p.id, 'conversions'); });
 }, (p.delay ?? 6) * 1000);
}

FF?.ready && FF.doc('config/site').then(cfg => { site = cfg || {}; }).catch(() => {});
auto();
