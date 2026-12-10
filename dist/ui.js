// Shared helpers for the trader dashboard and the admin desk.
const UI = (() => {
 const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const path = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
 const icons = {
  home: path('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  wallet: path('<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/><path d="M6 6V5a2 2 0 0 1 2-2h9"/>'),
  support: path('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>'),
  user: path('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>'),
  users: path('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.4 2.9-6 6.5-6s6.5 2.6 6.5 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.4c1.8.8 3 2.6 3 5.6"/>'),
  plus: path('<path d="M12 5v14M5 12h14"/>'),
  check: path('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  x: path('<path d="M6 6l12 12M18 6 6 18"/>'),
  clock: path('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  ticket: path('<path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2.5 2.5 0 0 0 0-5z"/><path d="M14 5v14" stroke-dasharray="2 2.5"/>'),
  chart: path('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  tag: path('<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
  upload: path('<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'),
  file: path('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
  copy: path('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
  search: path('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  logout: path('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4M6 12h10"/>'),
  edit: path('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
  trash: path('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  alert: path('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>'),
  shield: path('<path d="M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
  spark: path('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>'),
  download: path('<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 20h16"/>'),
  catalog: path('<rect x="3" y="4" width="7" height="7" rx="2"/><rect x="14" y="4" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>'),
  megaphone: path('<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>'),
  arrow: path('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  back: path('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  mail: path('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  phone: path('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
  calendar: path('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  google: '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>'
 };
 const firmLogos = {squad: 'squad.svg', ftm: 'ftm.svg', instant: 'instant.svg', fxify: 'fxify.svg', 'tradeify-futures': 'tradeify.svg', tradeify: 'tradeify.svg', fundednext: 'fundednext.png', mff: 'mff.svg', myfundedfutures: 'mff.svg', breakout: 'breakout.png', alpha: 'alpha.svg', 'alpha-funded': 'alpha.svg'};
 const firmLogo = (id, name) => {
  const file = firmLogos[id];
  return `<span class="firm-logo">${file ? `<img src="/assets/${file}" alt="" loading="lazy">` : esc((name || '?').replace(/[^A-Za-z0-9 ]/g, '').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?')}</span>`;
 };
 const avatar = (url, name, size = 38) => url
  ? `<img class="avatar" src="${esc(url)}" alt="" width="${size}" height="${size}" referrerpolicy="no-referrer">`
  : `<span class="avatar" style="width:${size}px;height:${size}px">${esc((name || '?').trim().charAt(0).toUpperCase() || '?')}</span>`;

 const dateFmt = new Intl.DateTimeFormat('en-IN', {day: 'numeric', month: 'short', year: 'numeric'});
 const date = value => value ? dateFmt.format(new Date(value.length === 10 ? value + 'T00:00:00' : value)) : '—';
 const ago = value => {
  const seconds = (Date.now() - Date.parse(value)) / 1000;
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 60) return 'just now';
  const units = [[31536000, 'y'], [2592000, 'mo'], [604800, 'w'], [86400, 'd'], [3600, 'h'], [60, 'm']];
  for (const [size, label] of units) if (seconds >= size) return Math.floor(seconds / size) + label + ' ago';
  return '';
 };
 const money = (value, currency = 'USD') => value == null ? '—' : new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {style: 'currency', currency, maximumFractionDigits: value % 1 ? 2 : 0}).format(value);
 const size = value => value == null ? '' : value >= 1000 ? '$' + (value / 1000).toLocaleString('en-US', {maximumFractionDigits: 1}) + 'K' : '$' + value;
 const labels = {pending: 'Pending review', verified: 'Verified', rejected: 'Rejected', open: 'Open', in_progress: 'In progress', awaiting_trader: 'Awaiting reply', resolved: 'Resolved', closed: 'Closed',
  payout: 'Payout issue', 'account-access': 'Account access', 'promo-code': 'Promo / discount', refund: 'Refund', rules: 'Rules question', other: 'Other',
  instant: 'Instant funding', evaluation: 'Evaluation', low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent', active: 'Active', blocked: 'Blocked'};
 const label = value => labels[value] || value;
 const chip = value => `<span class="chip ${esc(value)}">${esc(label(value))}</span>`;

 let stack;
 function toast(message, type = '') {
  if (!stack) { stack = document.createElement('div'); stack.className = 'toast-stack'; stack.setAttribute('role', 'status'); document.body.append(stack); }
  const node = document.createElement('div');
  node.className = 'toast ' + type;
  node.textContent = message;
  stack.append(node);
  setTimeout(() => node.remove(), 3200);
 }

 class ApiError extends Error { constructor(message, status) { super(message); this.status = status; } }
 async function api(url, {method = 'GET', body, raw} = {}) {
  const options = {method, headers: {}};
  if (raw) { options.body = raw; options.headers['Content-Type'] = raw.type || 'application/octet-stream'; }
  else if (body !== undefined) { options.body = JSON.stringify(body); options.headers['Content-Type'] = 'application/json'; }
  let response;
  try { response = await fetch(url, options); } catch { throw new ApiError('You appear to be offline. Check your connection and try again.', 0); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(data.error || 'Something went wrong. Please try again.', response.status);
  return data;
 }

 // Slide-over panel; returns {root, body, close}.
 function drawer({title, subtitle = '', content, footer = ''}) {
  const previous = document.activeElement;
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  const panel = document.createElement('aside');
  panel.className = 'drawer';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', title);
  panel.innerHTML = `<div class="drawer-head"><div><h2>${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div><button class="icon-btn" data-close aria-label="Close">${icons.x}</button></div><div class="drawer-body">${content}</div>${footer ? `<div class="drawer-foot">${footer}</div>` : ''}`;
  document.body.append(scrim, panel);
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => { scrim.classList.add('show'); panel.classList.add('show'); panel.querySelector('input,select,textarea,button')?.focus(); });
  const onKey = event => {
   if (event.key === 'Escape') close();
   if (event.key === 'Tab') {
    const focusable = [...panel.querySelectorAll('button,a[href],input,select,textarea')].filter(el => !el.disabled && el.offsetParent);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
   }
  };
  function close() {
   scrim.classList.remove('show'); panel.classList.remove('show');
   document.removeEventListener('keydown', onKey);
   document.body.style.overflow = '';
   setTimeout(() => { scrim.remove(); panel.remove(); }, 350);
   previous?.focus?.();
  }
  document.addEventListener('keydown', onKey);
  scrim.addEventListener('click', close);
  panel.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', close));
  return {root: panel, body: panel.querySelector('.drawer-body'), close};
 }

 const empty = (icon, title, text, action = '') => `<div class="empty"><div class="art">${icons[icon]}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
 const skeleton = (count = 3, height = 84) => `<div class="list">${Array.from({length: count}, () => `<div class="skeleton" style="height:${height}px"></div>`).join('')}</div>`;
 const formData = form => Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]));
 async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied ' + text); }
  catch { toast('Copy failed. Select the code and copy it manually.', 'error'); }
 }
 const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
 return {esc, icons, firmLogo, avatar, date, ago, money, size, label, chip, toast, api, ApiError, drawer, empty, skeleton, formData, copy, today};
})();
// Static markup can ask for an icon with data-icon="name" (no inline scripts under the page CSP).
const hydrateIcons = (root = document) => root.querySelectorAll('[data-icon]').forEach(el => {
 if (!el.dataset.iconDone) { el.insertAdjacentHTML('afterbegin', UI.icons[el.dataset.icon] || ''); el.dataset.iconDone = '1'; }
});
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => hydrateIcons());
else hydrateIcons();
