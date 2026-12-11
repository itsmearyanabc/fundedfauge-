// FundedFauj homepage: rankings, firm details, quiz, giveaway strip and community links.
// Data comes from Firestore (config/catalog, config/site, config/giveaway) through window.FF (legacy/data.js).
import {esc, firmRow, firmLogo, ranked, offerActive, safeUrl, TYPES, PAYMENTS, payoutWallItems, payoutWallHtml} from './render.mjs';
import {trustScore, WATCH_STATUS} from './trust.js';
import {initChrome, toast, openModal, closeModal, copyText} from './chrome.js';

window.escapeHTML = esc; // used by legacy/payouts.js
initChrome();

const list = document.querySelector('#firm-list');
const search = document.querySelector('#search');
let firms = null;          // null until Firestore answers; the build already rendered rows from content/firms.json
let view = 'picks';
let type = 'all';

// ---------- rankings ----------
function renderPicks() {
 if (!firms) return; // keep the pre-rendered rows
 const q = search.value.trim().toLowerCase();
 const all = ranked(firms);
 const shown = all.filter(f => (type === 'all' || (f.types || []).includes(type)) && (!q || f.name.toLowerCase().includes(q)));
 list.innerHTML = shown.length
  ? shown.map(f => firmRow(f, all.indexOf(f) + 1, {trust: trustScore})).join('')
  : `<div class="empty"><h3>No firms match</h3><p>${type !== 'all' ? `We haven't confirmed ${esc(TYPES[type])} accounts for a partner yet. ` : ''}Try another filter.</p><p style="margin-top:14px"><button class="btn btn-secondary btn-sm" type="button" data-reset>Show all firms</button></p></div>`;
}
function render() {
 document.querySelectorAll('[data-picks-only]').forEach(el => { el.hidden = view !== 'picks'; });
 document.querySelectorAll('[data-payouts-only]').forEach(el => { el.hidden = view !== 'payouts'; });
 if (view === 'payouts') {
  if (typeof window.renderPayouts === 'function') window.renderPayouts(list, '', null);
  else list.innerHTML = '<div class="empty"><h3>Loading payout data…</h3></div>';
 } else renderPicks();
}
function setView(next, scroll) {
 view = next;
 document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === next)));
 if (next === 'picks') { type = 'all'; search.value = ''; syncType(); }
 render();
 if (scroll) document.querySelector('#rankings').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
}
function syncType() { document.querySelectorAll('[data-type]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.type === type))); }
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
document.querySelectorAll('[data-type]').forEach(b => b.addEventListener('click', () => { type = b.dataset.type; syncType(); renderPicks(); }));
search.addEventListener('input', renderPicks);
window.addEventListener('fauj:payouts', () => { if (view === 'payouts') render(); });

// ---------- firm details ----------
function detail(id) {
 const f = (firms || window.FF_FIRMS || []).find(x => x.id === id);
 if (!f) return;
 window.FF?.firmBump?.(f.id, 'views');
 const active = offerActive(f);
 const code = active ? (f.code || '').trim() : '';
 const link = safeUrl((active && f.offerUrl) || f.url);
 const types = (f.types || []).map(t => TYPES[t]).filter(Boolean).join(' · ');
 const pays = (f.payments || []).map(p => PAYMENTS[p]).filter(Boolean).join(' · ');
 openModal(`
  <div style="display:flex;gap:14px;align-items:center">${firmLogo(f)}<div><div class="eyebrow">${f.featured ? '★ Top pick' : 'Partner firm'}</div></div></div>
  <h2 id="modal-title">${esc(f.name)}</h2>
  ${f.why ? `<p style="color:var(--ff-cream);font-weight:600">${esc(f.why)}</p>` : ''}
  ${f.description ? `<p>${esc(f.description)}</p>` : ''}
  ${f.priceUsd || f.priceInr ? `<p style="margin-top:10px"><strong style="color:var(--ff-cream)">Accounts from:</strong> ${[f.priceUsd ? '$' + Number(f.priceUsd).toLocaleString('en-US') : '', f.priceInr ? '₹' + Number(f.priceInr).toLocaleString('en-IN') : ''].filter(Boolean).join(' · ')}</p>` : ''}
  ${f.indiaNote ? `<p class="fine" style="margin-top:6px">🇮🇳 ${esc(f.indiaNote)}</p>` : ''}
  ${types || pays ? `<p style="margin-top:10px">${types ? `<strong style="color:var(--ff-cream)">Accounts:</strong> ${esc(types)}<br>` : ''}${pays ? `<strong style="color:var(--ff-cream)">Payments:</strong> ${esc(pays)}` : ''}</p>` : ''}
  ${code ? `<div class="promo"><strong style="color:var(--ff-cream)">Use code ${esc(code)}${active && f.discount ? ` · ${esc(f.discount)}` : ''}</strong>
   <div class="promo-row"><input readonly value="${esc(code)}" aria-label="Discount code"><button class="btn btn-gold btn-sm" type="button" data-copy="${esc(code)}" data-firm="${esc(f.id)}">Copy code</button></div>
   ${f.offer ? `<p class="fine" style="margin-top:10px">${esc(f.offer)}</p>` : ''}</div>`
  : `<div class="promo"><strong style="color:var(--ff-cream)">No code needed.</strong> <span>Buy through our link so your purchase is tracked to FundedFauj.</span></div>`}
  ${f.rbiAlert ? '<p class="fine" style="margin-top:14px;color:var(--ff-gold)">⚠ This firm appears on the RBI Alert List. <a href="/risk">Read our risk note</a> before you buy.</p>' : ''}
  ${f.watch?.status === 'review' ? `<p class="fine" style="margin-top:14px;color:var(--ff-gold)">⚠ ${WATCH_STATUS.review} by Firm Watch${f.watch.reason ? `: ${esc(f.watch.reason)}` : ''}. <a href="/firm-watch">See why</a>.</p>` : ''}
  ${(() => { const t = trustScore(f); return t ? `<div class="trust-box"><span class="trust ${t.band}">Trust ${t.score}</span><ul>${t.parts.map(p => `<li><span>${esc(p.label)}</span><strong>${p.points ? p.points : '✓'}</strong></li>`).join('')}</ul><a href="/firm-watch">How the Trust Score works</a></div>` : ''; })()}
  <ul class="modal-list"><li>Check the total price and any activation fee at checkout.</li><li>Read the daily loss, drawdown and payout rules.</li><li>After buying, add the account in your dashboard for support.</li></ul>
  <div class="modal-actions">${link ? `<a class="btn btn-primary" href="${esc(link)}" target="_blank" rel="noopener sponsored" data-out="${esc(f.id)}">Go to ${esc(f.name)}</a>` : ''}<button class="btn btn-secondary" type="button" data-close>Keep comparing</button></div>`);
}

// ---------- quiz: market + budget + payment → 2–3 partner firms ----------
const QUESTIONS = [
 {key: 'market', q: 'What do you want to trade?', options: [['forex', 'Forex & gold'], ['indices', 'Indices'], ['futures', 'Futures (CME)'], ['crypto', 'Crypto'], ['any', 'Still exploring']]},
 {key: 'speed', q: 'How do you want to get funded?', options: [['instant', 'Instant account, no challenge'], ['challenge', 'Pass a challenge (cheaper)'], ['any', 'Not sure yet']]},
 {key: 'budget', q: 'What is your budget for one account?', options: [['low', 'Under ₹5,000'], ['mid', '₹5,000 – ₹15,000'], ['high', '₹15,000+']]}
];
function match(answers) {
 const pool = ranked(firms || window.FF_FIRMS || []);
 const score = f => {
  const t = f.types || [];
  let s = 100 - (f.order ?? 50);
  if (answers.market === 'futures') s += t.includes('futures') ? 60 : -80;
  else if (answers.market !== 'any' && t.includes('futures')) s -= 60;
  if (answers.speed === 'instant') s += t.includes('instant') ? 40 : 0;
  if (answers.speed === 'challenge') s += t.some(x => x === '1-step' || x === '2-step') ? 30 : t.includes('instant') ? -20 : 0;
  if (answers.budget === 'low' && f.code && f.discount) s += 20; // deepest discounts first for small budgets
  if (f.code) s += 10;
  return s;
 };
 return pool.map(f => ({f, s: score(f)})).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3).map(x => x.f);
}
function quiz(step = 0, answers = {}) {
 if (step >= QUESTIONS.length) {
  const picks = match(answers);
  openModal(`<div class="eyebrow">Your shortlist</div><h2 id="modal-title">Firms that fit you</h2>
   ${picks.length ? picks.map(f => `<div class="match">${firmLogo(f)}<div class="grow"><strong>${esc(f.name)}</strong><br><small>${esc((f.types || []).map(t => TYPES[t]).join(' · ') || f.description || '')}</small></div>${f.code ? `<button class="code-chip" type="button" data-copy="${esc(f.code)}">${esc(f.code)}</button>` : ''}<button class="btn btn-secondary btn-sm" type="button" data-detail="${esc(f.id)}">View</button></div>`).join('')
    : '<p>We don\'t have a partner for that mix yet. Browse all firms or join the community for new partners.</p>'}
   <p class="fine" style="margin-top:14px">Based on account type and our codes. Always check the rules before buying.</p>
   <div class="modal-actions"><button class="btn btn-primary" type="button" data-shortlist>See all Fauj picks</button><button class="btn btn-secondary" type="button" data-quiz>Start again</button></div>`);
  return;
 }
 const item = QUESTIONS[step];
 openModal(`<div class="eyebrow">Find my account · ${step + 1} of ${QUESTIONS.length}</div><div class="quiz-progress"><span style="width:${(step + 1) / QUESTIONS.length * 100}%"></span></div>
  <h2 id="modal-title">${esc(item.q)}</h2><div class="quiz-options">${item.options.map(([v, l]) => `<button type="button" data-answer="${v}">${esc(l)}</button>`).join('')}</div>
  ${step ? '<div class="modal-actions"><button class="link-btn" type="button" data-back>← Back</button></div>' : ''}`);
 const body = document.querySelector('#modal-body');
 body.querySelectorAll('[data-answer]').forEach(b => b.addEventListener('click', () => quiz(step + 1, {...answers, [item.key]: b.dataset.answer})));
 body.querySelector('[data-back]')?.addEventListener('click', () => quiz(step - 1, answers));
}

const disclosure = () => openModal(`<div class="eyebrow">Partnerships</div><h2 id="modal-title">How we earn</h2>
 <p>FundedFauj earns a commission from partner prop firms when you buy through our codes or links. It never costs you more, and codes usually save you money.</p>
 <p style="margin-top:12px">Fauj picks are our editorial order. Partnerships can influence it, and featured firms are labelled. The payout data tab is independent on-chain data and includes firms we don't partner with.</p>
 <div class="modal-actions"><a class="btn btn-secondary" href="/disclosure">Full affiliate disclosure</a></div>`);

// ---------- global clicks ----------
document.addEventListener('click', e => {
 const t = e.target;
 const copy = t.closest('[data-copy]');
 if (copy) { window.FF?.firmBump?.(copy.dataset.firm || copy.closest('[data-firm]')?.dataset.firm, 'copies'); copyText(copy.dataset.copy).then(ok => toast(ok ? `Code ${copy.dataset.copy} copied` : `Code: ${copy.dataset.copy}`)); return; }
 const out = t.closest('a[data-out]'); if (out) window.FF?.firmBump?.(out.dataset.out, 'clicks');
 const d = t.closest('[data-detail]'); if (d) return detail(d.dataset.detail);
 if (t.closest('[data-quiz]')) return quiz();
 if (t.closest('[data-disclosure]')) return disclosure();
 if (t.closest('[data-reset]')) { type = 'all'; search.value = ''; syncType(); return renderPicks(); }
 if (t.closest('[data-shortlist]')) { closeModal(); return setView('picks', true); }
});

// ---------- giveaway strip + community ----------
function countdown(target) {
 const box = document.querySelector('#countdown');
 const end = Date.parse(target);
 if (!box || Number.isNaN(end) || end < Date.now()) return;
 box.hidden = false;
 const tick = () => {
  let s = Math.max(0, Math.floor((end - Date.now()) / 1000));
  const parts = [['days', 86400], ['hours', 3600], ['mins', 60], ['secs', 1]].map(([l, n]) => { const v = Math.floor(s / n); s -= v * n; return [l, v]; });
  box.innerHTML = '<span class="sr-only">First winner announced in</span>' + parts.map(([l, v]) => `<div><strong>${String(v).padStart(2, '0')}</strong><span>${l}</span></div>`).join('');
 };
 tick(); setInterval(tick, 1000);
}
function giveawayInfo(g) {
 if (!g) return;
 const niceDate = d => { const t = Date.parse(d || ''); return t ? new Date(t).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'}) : ''; };
 const winners = (g.winners || []).filter(w => w && w.name).slice(0, 6);
 if (winners.length) {
  document.querySelector('#winners').innerHTML = winners.map(w => `<li><span><strong>${esc(w.name)}</strong>${w.city ? `, ${esc(w.city)}` : ''}<br><small>${esc(w.firm || '$50K account')}</small></span><small>${esc(niceDate(w.date))}</small></li>`).join('');
 } else if (g.firstDrawAt) countdown(g.firstDrawAt);
}
function community(site) {
 if (!site) return;
 const links = [
  ['whatsapp', 'WhatsApp channel', 'Offers, codes and winners first'],
  ['instagram', 'Instagram', site.instagramFollowers ? `${site.instagramFollowers} followers` : 'Payout proofs and live draws'],
  ['youtube', 'YouTube', 'Payout videos and guides'],
  ['discord', 'Discord', 'Chat, help and payout wall']
 ].filter(([k]) => safeUrl(site[k]));
 if (links.length) {
  document.querySelector('#proof').innerHTML = links.map(([k, label, sub]) => `<a class="card" href="${esc(site[k])}" target="_blank" rel="noopener"><strong>${esc(label)}</strong>${esc(sub)}</a>`).join('');
  document.querySelector('#community').hidden = false;
  const social = document.querySelector('[data-social]');
  social?.insertAdjacentHTML('beforeend', links.map(([k, label]) => `<li><a href="${esc(site[k])}" target="_blank" rel="noopener">${esc(label)}</a></li>`).join(''));
 }
 if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(site.email || '')) document.querySelector('[data-social]')?.insertAdjacentHTML('beforeend', `<li><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></li>`);
}

// ---------- load ----------
if (window.FF?.ready) {
 FF.catalog().then(data => { if (Array.isArray(data)) { firms = data; window.FF_FIRMS = data; if (view === 'picks') renderPicks(); } }).catch(() => {});
 FF.doc('config/giveaway').then(giveawayInfo).catch(() => {});
 FF.doc('config/site').then(community).catch(() => {});
 FF.doc('config/payoutWall').then(wall => {
  const items = payoutWallItems(wall);
  if (!items.length) return;
  document.querySelector('#payout-wall-list').innerHTML = payoutWallHtml(items);
  document.querySelector('#payout-wall').hidden = false;
 }).catch(() => {});
}
// Pre-rendered firm data (from the build) lets details and the quiz work before Firestore answers.
try { window.FF_FIRMS = JSON.parse(document.querySelector('#firm-data')?.textContent || '[]'); } catch { window.FF_FIRMS = []; }
render();
