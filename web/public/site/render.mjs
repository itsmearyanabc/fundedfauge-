// Shared HTML renderers for the public site. Used in the browser (home.js) and at build time
// (vite.config.js pre-renders the firm list into index.html so search engines see firm names and codes).
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);

export const TYPES = {instant: 'Instant', '1-step': '1-step', '2-step': '2-step', futures: 'Futures'};
export const PAYMENTS = {upi: 'UPI', card: 'Card', usdt: 'USDT', crypto: 'Crypto'};
// Logos we have permission-free copies of (see /img/SOURCES.md). Light logos sit on a cream tile.
export const LOGOS = {squad: '/img/squad.svg', ftm: '/img/ftm.svg', instant: '/img/instant.svg', fxify: '/img/fxify.svg', fundednext: '/img/fundednext.png'};
const LIGHT = new Set(['instant']);

export const safeUrl = url => (/^https:\/\//.test(url || '') ? url : '');
export const offerActive = f => {
 if (!f.expires) return true;
 const end = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(f.expires) ? f.expires + 'T23:59:59+05:30' : f.expires);
 return Number.isNaN(end) || end >= Date.now();
};
// A firm is listed only when it is not hidden, not delisted by Firm Watch, and has a link to send buyers to.
export const listed = f => f && !f.hidden && f.watch?.status !== 'delisted' && safeUrl(f.offerUrl || f.url);
export const ranked = firms => (firms || []).filter(listed).sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name));

const initials = name => String(name || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase();
export const firmLogo = f => {
 const src = LOGOS[f.id];
 return src
  ? `<span class="firm-logo${LIGHT.has(f.id) ? ' light' : ''}"><img src="${src}" alt="${esc(f.name)} logo" width="30" height="30" loading="lazy"></span>`
  : `<span class="firm-logo" role="img" aria-label="${esc(f.name)} logo">${esc(f.mark || initials(f.name))}</span>`;
};

// opts.trust: optional trustScore(f) from /site/trust.js (the browser passes it; the build-time pre-render doesn't).
const trustChip = t => (t ? `<span class="trust ${t.band}" title="FundedFauj Trust Score">Trust ${t.score}</span>` : '');
export function firmRow(f, rank, opts = {}) {
 const trust = opts.trust?.(f);
 const active = offerActive(f);
 const code = active ? (f.code || '').trim() : '';
 const types = (f.types || []).map(t => TYPES[t]).filter(Boolean);
 const pays = (f.payments || []).map(p => PAYMENTS[p]).filter(Boolean);
 const sub = [types.join(' · '), pays.length ? pays.join(' · ') : ''].filter(Boolean).join(' — ');
 return `<article class="firm-row" data-firm="${esc(f.id)}">
 <span class="rank">${String(rank).padStart(2, '0')}</span>
 <div class="firm-id">${firmLogo(f)}<div style="min-width:0"><strong>${esc(f.name)}</strong><small>${esc(f.why || sub || f.description || '')}</small>${f.rbiAlert ? '<span class="rbi">⚠ On RBI Alert List — read our risk note</span>' : ''}</div></div>
 <div class="offer-cell">${code ? `<button class="code-chip" type="button" data-copy="${esc(code)}" aria-label="Copy code ${esc(code)}">${esc(code)}<span class="copy">Copy</span></button>` : '<span class="status review">Link offer</span>'}${active && f.discount ? `<small>${esc(f.discount)}</small>` : ''}</div>
 <div class="status-cell">${f.watch?.status === 'review' ? '<span class="status review">Under review</span>' : f.featured ? '<span class="badge">★ Top pick</span>' : '<span class="status ok">Partner</span>'}${trustChip(trust)}</div>
 <button class="btn btn-secondary btn-sm" type="button" data-detail="${esc(f.id)}">Explore</button>
</article>`;
}

export const firmRows = (firms, opts) => ranked(firms).map((f, i) => firmRow(f, i + 1, opts)).join('\n');

// Public Payout Wall (config/payoutWall): pinned founder posts first, then the newest approved
// member payouts. Members agreed to show only first name, firm, amount and date.
const money = (n, c) => (c === 'INR' ? '₹' : '$') + Number(n || 0).toLocaleString(c === 'INR' ? 'en-IN' : 'en-US', {maximumFractionDigits: 0});
const wallDate = d => { const t = Date.parse(d || ''); return t ? new Date(t).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'}) : ''; };
export function payoutWallItems(wall, max = 12) {
 const all = [...(wall?.founder || []).map(x => ({...x, pinned: true})), ...(wall?.items || [])].filter(x => x && x.firm && Number(x.amount) > 0);
 return all.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.date).localeCompare(String(a.date))).slice(0, max);
}
export const payoutWallHtml = items => items.map(x => `<li class="payout-card${x.pinned ? ' pinned' : ''}">
 <strong class="amount">${esc(money(x.amount, x.currency))}</strong>
 <span class="who">${esc(x.name || 'A Fauj member')} · ${esc(x.firm)}</span>
 <small>${x.pinned ? '★ Founder · ' : ''}${esc(wallDate(x.date))}${safeUrl(x.link) ? ` · <a href="${esc(x.link)}" target="_blank" rel="noopener">Proof ↗</a>` : ''}</small>
</li>`).join('');
