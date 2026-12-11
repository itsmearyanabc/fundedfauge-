// /firm-watch: firms under review, delisted firms and Trust Scores, from the public catalog.
import {esc, firmLogo} from './render.mjs';
import {trustScore, WATCH_STATUS} from './trust.js';

const niceDate = d => { const t = Date.parse(d || ''); return t ? new Date(t).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'}) : ''; };
const row = (f, extra) => `<div class="watch-row">${firmLogo(f)}<div><strong>${esc(f.name)}</strong>${extra}</div><div class="meta">${(() => { const t = trustScore(f); return t ? `<span class="trust ${t.band}">Trust ${t.score}</span>` : ''; })()}</div></div>`;

if (window.FF?.ready) FF.catalog().then(firms => {
 if (!Array.isArray(firms)) return;
 const visible = firms.filter(f => !f.hidden || f.watch?.status === 'delisted');
 const by = s => visible.filter(f => f.watch?.status === s);
 const reason = f => `<small>${f.watch?.reason ? esc(f.watch.reason) : WATCH_STATUS[f.watch.status]}${f.watch?.since ? ` · since ${esc(niceDate(f.watch.since))}` : ''}</small>`;
 const review = by('review'), delisted = by('delisted');
 if (review.length) document.querySelector('#watch-review').innerHTML = review.map(f => row(f, reason(f))).join('');
 if (delisted.length) document.querySelector('#watch-delisted').innerHTML = delisted.map(f => row(f, reason(f))).join('');
 const scored = visible.filter(f => f.watch?.status !== 'delisted' && trustScore(f)).sort((a, b) => trustScore(b).score - trustScore(a).score);
 if (scored.length) document.querySelector('#watch-scores').innerHTML = scored.map(f => row(f, `<small>${trustScore(f).parts.map(p => esc(p.label)).join(' · ')}</small>`)).join('');
}).catch(() => {});
