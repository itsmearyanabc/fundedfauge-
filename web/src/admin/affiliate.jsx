// Match a firm's affiliate report (CSV export from the firm's partner dashboard) against pending
// purchases. Parsed in the browser: the file never leaves the admin's computer.
import {useState} from 'preact/hooks';
import {Drawer, Field, Icon, Chip, Empty, toast, fail, confirm} from '../shared/ui.jsx';
import {date, size} from '../shared/format.js';
import {catalog} from './store.js';

// RFC 4180-ish CSV: quoted fields, escaped quotes, commas/newlines inside quotes, ; or tab separators.
export function parseCsv(text) {
 const src = String(text || '').replace(/^﻿/, '');
 const first = src.split(/\r?\n/, 1)[0] || '';
 const sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
 const rows = []; let row = [], cell = '', quoted = false;
 for (let i = 0; i < src.length; i++) {
  const c = src[i];
  if (quoted) {
   if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
  } else if (c === '"') quoted = true;
  else if (c === sep) { row.push(cell); cell = ''; }
  else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
  else cell += c;
 }
 if (cell || row.length) { row.push(cell); rows.push(row); }
 const clean = rows.filter(r => r.some(v => v.trim()));
 const header = (clean.shift() || []).map(h => h.trim());
 return {header, rows: clean.map(r => Object.fromEntries(header.map((h, i) => [h, (r[i] || '').trim()])))};
}

const guess = (header, re) => header.find(h => re.test(h)) || '';
const norm = v => String(v || '').trim().toLowerCase().replace(/^#/, '');

export function AffiliateMatch({purchases, onClose, onApply}) {
 const firms = [...new Map((purchases || []).filter(p => p.status === 'pending').map(p => [p.firmId, p.firmName])).entries()];
 const [firmId, setFirmId] = useState(firms[0]?.[0] || '');
 const [csv, setCsv] = useState(null);
 const [cols, setCols] = useState({order: '', email: '', code: ''});
 const [busy, setBusy] = useState(false);
 const read = async file => {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) return toast('That file is over 5 MB. Export a shorter date range.', 'error');
  const parsed = parseCsv(await file.text());
  if (!parsed.header.length || !parsed.rows.length) return toast('No rows found in that file.', 'error');
  setCsv({...parsed, name: file.name});
  setCols({order: guess(parsed.header, /order|transaction|invoice|purchase.?id|^id$/i), email: guess(parsed.header, /e-?mail/i), code: guess(parsed.header, /coupon|code|promo|discount/i)});
 };
 const pending = (purchases || []).filter(p => p.status === 'pending' && p.firmId === firmId);
 const orders = new Map(), emails = new Map();
 if (csv) for (const r of csv.rows) {
  if (cols.order && r[cols.order]) orders.set(norm(r[cols.order]), r);
  if (cols.email && r[cols.email]) emails.set(norm(r[cols.email]), r);
 }
 const ourCode = norm(catalog.value?.find(f => f.id === firmId)?.code);
 const results = pending.map(p => {
  const byOrder = p.orderId && orders.get(norm(p.orderId));
  const byEmail = !byOrder && emails.get(norm(p.buyerEmail));
  const row = byOrder || byEmail;
  const code = row && cols.code ? norm(row[cols.code]) : '';
  return {p, row, how: byOrder ? 'Order ID' : byEmail ? 'Checkout email' : '', codeMismatch: !!(row && code && ourCode && code !== ourCode)};
 });
 const matched = results.filter(r => r.row && !r.codeMismatch);
 const apply = async () => {
  if (!matched.length) return;
  if (!await confirm(`Verify ${matched.length} ${matched.length === 1 ? 'purchase' : 'purchases'} found in ${csv.name}? Their rulebooks unlock straight away.`, {confirmText: 'Verify'})) return;
  setBusy(true);
  try { await onApply(matched.map(r => r.p), `Matched in ${firms.find(f => f[0] === firmId)?.[1] || 'firm'} affiliate report (${matched[0].how.toLowerCase()})`); toast(`${matched.length} verified.`); onClose(); } catch (e) { fail(e); }
  setBusy(false);
 };
 const colSelect = (k, label) => <Field label={label} id={'am-' + k}><select class="input" id={'am-' + k} value={cols[k]} onChange={e => { const v = e.currentTarget.value; setCols(c => ({...c, [k]: v})); }}>
  <option value="">Not in this file</option>{csv.header.map(h => <option key={h} value={h}>{h}</option>)}</select></Field>;
 return (
  <Drawer open wide title="Match an affiliate report" subtitle="Upload the CSV from the firm’s partner dashboard. It is read in your browser and not uploaded anywhere." onClose={onClose}
   footer={<><button class="btn btn-ghost" onClick={onClose}>Cancel</button><button class="btn btn-primary" disabled={busy || !matched.length} onClick={apply}><Icon name="check" />Verify {matched.length || ''} matched</button></>}>
   {!firms.length ? <Empty icon="check" title="Nothing pending" text="There are no purchases waiting for review." /> : <>
    <div class="form-grid">
     <Field label="Firm" id="am-firm"><select class="input" id="am-firm" value={firmId} onChange={e => setFirmId(e.currentTarget.value)}>{firms.map(([id, name]) => <option key={id} value={id}>{name} ({(purchases || []).filter(p => p.status === 'pending' && p.firmId === id).length} pending)</option>)}</select></Field>
     <Field label="Affiliate report (CSV)" id="am-file"><input class="input" id="am-file" type="file" accept=".csv,text/csv,text/plain" onChange={e => read(e.currentTarget.files?.[0])} /></Field>
     {csv && <>{colSelect('order', 'Order ID column')}{colSelect('email', 'Customer email column')}{colSelect('code', 'Coupon / code column')}
      <p class="fine span-2" style={{margin: 0}}>{csv.rows.length} rows in {csv.name}. We match on order ID first, then checkout email. Rows whose code isn’t ours ({ourCode ? ourCode.toUpperCase() : 'no code set'}) are held back.</p></>}
    </div>
    {csv && <div class="list" style={{marginTop: 16}}>
     {results.map(({p, row, how, codeMismatch}) => <div key={p.id} class="code-card" style={{padding: 14}}>
      <div class="grow"><strong>{p.buyerName || p.userName} · {p.firmName}{p.accountSize ? ' ' + size(p.accountSize) : ''} ×{p.quantity}</strong>
       <small>Order {p.orderId || '—'} · {p.buyerEmail} · logged {date(p.createdAt)}</small></div>
      {!row ? <Chip status="plain">Not in report</Chip> : codeMismatch ? <Chip status="rejected">Code {row[cols.code]}</Chip> : <Chip status="verified">Matched by {how}</Chip>}
     </div>)}
    </div>}
   </>}
  </Drawer>
 );
}
