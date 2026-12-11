// Admin: rulebooks (per firm → model → size) and the members' payout log (Payout Wall approvals).
import {useState} from 'preact/hooks';
import {collection, doc, setDoc, addDoc, updateDoc, deleteDoc, serverTimestamp} from 'firebase/firestore';
import {db} from '../shared/firebase.js';
import {Topbar, Stat, Chip, Empty, Skeleton, Icon, FirmLogo, Drawer, Field, Segmented, toast, fail, confirm} from '../shared/ui.jsx';
import {trustScore, statusOf, WATCH_STATUS, PAYOUT_SPEED} from '../shared/trust.js';
import {date, dateTime, ago, money, size as sizeLabel, isoDay, toCsv, download} from '../shared/format.js';
import {DataTable} from './table.jsx';
import {BarChart} from './charts.jsx';
import {catalog, rulebooks, memberPayouts, purchases, me, adminEvent, MODELS, rulebookIds, firmStats, ruleLog, payoutWall, people, tickets} from './store.js';

const loading = () => <div class="view"><Skeleton rows={4} /></div>;
const modelLabel = id => (MODELS.find(m => m[0] === id) || [, id])[1];

// Structured rule fields from the client spec ("Automating the rulebooks", step 3).
export const RULE_FIELDS = [
 ['profitTarget', 'Profit target', 'e.g. Phase 1: 8% · Phase 2: 5%'],
 ['dailyDrawdown', 'Daily drawdown', 'e.g. 4%'],
 ['maxDrawdown', 'Max drawdown', 'e.g. 8%'],
 ['drawdownType', 'How drawdown is measured', 'e.g. Balance-based, resets at 00:00 server time; trailing on equity'],
 ['consistency', 'Consistency rule', 'e.g. No single day above 40% of total profit'],
 ['minDays', 'Minimum trading days', 'e.g. 3 days per phase'],
 ['newsRule', 'News trading', 'e.g. No trades 2 minutes before/after high-impact news'],
 ['weekendRule', 'Weekend holding', 'e.g. Allowed / close all trades by Friday close'],
 ['bannedStrategies', 'Banned strategies', 'e.g. Tick scalping, copy trading between accounts, HFT, arbitrage'],
 ['payoutSteps', 'How to request a payout', 'Step by step, as the firm’s dashboard shows it'],
 ['payoutTiming', 'Payout timing', 'e.g. First after 14 days, then bi-weekly; paid in 1–3 business days'],
 ['denialReasons', 'Common reasons payouts get denied', 'What members should avoid, from real cases'],
 ['notes', 'Other notes', 'Anything else worth knowing']
];
const blankBook = () => Object.fromEntries([...RULE_FIELDS.map(([k]) => [k, '']), ['sourceUrl', ''], ['lastChecked', isoDay(new Date())]]);

// =============== RULEBOOKS ===============
export function Rulebooks() {
 const [firmId, setFirmId] = useState('');
 const [editing, setEditing] = useState(null); // {id, firm, model, size}
 const list = catalog.value, books = rulebooks.value;
 if (!list || !books) return loading();
 const firms = [...list].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
 const byId = Object.fromEntries(books.map(b => [b.id, b]));
 const firm = firms.find(f => f.id === firmId) || firms.find(f => !f.hidden) || firms[0];
 // Every combination the catalog sells, plus a model-wide "all sizes" book, plus any book already written.
 const slots = firm ? (firm.types || []).flatMap(model => [
  {id: `${firm.id}_${model}_all`, model, size: 'all'},
  ...((firm.sizes || {})[model] || []).map(sz => ({id: `${firm.id}_${model}_${sz}`, model, size: String(sz)}))
 ]) : [];
 books.filter(b => b.firmId === firm?.id && !slots.some(s => s.id === b.id)).forEach(b => slots.push({id: b.id, model: b.model, size: b.size}));
 const holders = id => (purchases.value || []).filter(p => p.status === 'verified' && rulebookIds(p).includes(id)).length;
 const stale = b => b?.lastChecked && Date.now() - Date.parse(b.lastChecked) > 30 * 86400000;
 return (
  <div class="view">
   <Topbar eyebrow="RULEBOOKS" title="Payout rulebooks" subtitle="Rules per firm, model and size. Members see a rulebook once their purchase with our code is verified." />
   <div class="stats">
    <Stat icon="file" label="Rulebooks written" value={books.length} hint={`${books.filter(stale).length} not checked in 30+ days`} />
    <Stat icon="shield" tone="green" label="Verified accounts" value={(purchases.value || []).filter(p => p.status === 'verified').length} hint="Each unlocks its rulebook" />
   </div>
   <div class="toolbar"><select class="input" style={{maxWidth: 320}} value={firm?.id || ''} onChange={e => setFirmId(e.currentTarget.value)} aria-label="Firm">
    {firms.map(f => <option key={f.id} value={f.id}>{f.name}{f.hidden ? ' (hidden)' : ''}</option>)}
   </select></div>
   {!firm ? <Empty icon="catalog" title="No firms yet" text="Add firms first." /> : !slots.length
    ? <Empty icon="layers" title={`No models set for ${firm.name}`} text="Tick the models this firm sells, and their sizes, in Firms & listings."><a class="btn btn-primary" href="#catalog">Open Firms & listings</a></Empty>
    : <div class="list">{slots.map(s => { const b = byId[s.id]; return (
      <div key={s.id} class="code-card" style={{padding: 16}}>
       <FirmLogo id={firm.id} name={firm.name} />
       <div class="grow"><strong>{modelLabel(s.model)} · {s.size === 'all' ? 'all sizes' : sizeLabel(Number(s.size))}</strong>
        <small>{b ? `Last checked ${date(b.lastChecked)}${stale(b) ? ' · check again' : ''} · ${holders(s.id)} verified ${holders(s.id) === 1 ? 'member' : 'members'}` : 'Not written yet'}</small></div>
       {b ? <Chip status={stale(b) ? 'pending' : 'verified'}>{stale(b) ? 'Check again' : 'Live'}</Chip> : <Chip status="plain">Missing</Chip>}
       <button class="btn btn-ghost btn-sm" onClick={() => setEditing({...s, firm})}><Icon name={b ? 'edit' : 'plus'} />{b ? 'Edit' : 'Write'}</button>
      </div>
     ); })}</div>}
   <p class="fine" style={{marginTop: 14}}>A member with a verified $50K 1-step account sees the “$50K” book if it exists, and the “all sizes” book for that model.</p>
   {editing && <RulebookEditor slot={editing} book={byId[editing.id]} onClose={() => setEditing(null)} />}
  </div>
 );
}

function RulebookEditor({slot, book, onClose}) {
 const [r, setR] = useState({...blankBook(), ...(book || {})});
 const [busy, setBusy] = useState(false);
 const set = (k, v) => setR(x => ({...x, [k]: v}));
 const save = async checkedOnly => {
  if (r.sourceUrl && !/^https:\/\//.test(r.sourceUrl)) return toast('Source link must start with https://', 'error');
  if (!checkedOnly && !RULE_FIELDS.some(([k]) => (r[k] || '').trim())) return toast('Fill in at least one rule.', 'error');
  setBusy(true);
  const next = {...Object.fromEntries([...RULE_FIELDS.map(([k]) => [k, (r[k] || '').trim().slice(0, 2000)])]), sourceUrl: (r.sourceUrl || '').trim(),
   lastChecked: checkedOnly ? isoDay(new Date()) : (r.lastChecked || isoDay(new Date())), firmId: slot.firm.id, firmName: slot.firm.name, model: slot.model, size: slot.size,
   updatedAt: serverTimestamp(), updatedBy: me.value?.id || ''};
  const changes = RULE_FIELDS.filter(([k]) => (book?.[k] || '') !== next[k]).map(([k, l]) => ({field: k, label: l, before: book?.[k] || '', after: next[k]}));
  try {
   await setDoc(doc(db, 'rulebooks', slot.id), next);
   await addDoc(collection(db, 'rulebookLog'), {rulebookId: slot.id, firmName: slot.firm.name, changes, checkedOnly: !!checkedOnly, by: me.value?.id || '', at: serverTimestamp()});
   toast(checkedOnly ? 'Marked as checked today.' : changes.length ? `Saved: ${changes.length} ${changes.length === 1 ? 'rule' : 'rules'} changed.` : 'Saved.');
   onClose();
  } catch (e) { fail(e); }
  setBusy(false);
 };
 // Members whose verified purchase unlocks this rulebook: exported for a WhatsApp/email broadcast
 // (sending is automatic once the project is on the paid plan).
 const affected = (purchases.value || []).filter(p => p.status === 'verified' && rulebookIds(p).includes(slot.id));
 const notify = () => {
  if (!affected.length) return toast('No verified members have this account yet.');
  const byUid = Object.fromEntries((people.value || []).filter(x => x.uid).map(x => [x.uid, x]));
  const last = log[0];
  download(`rule-change-${slot.id}-${isoDay(new Date())}.csv`, toCsv(affected, [
   {label: 'Name', value: p => byUid[p.uid]?.name || p.userName}, {label: 'Email', value: p => p.userEmail}, {label: 'WhatsApp', value: p => byUid[p.uid]?.whatsapp || ''},
   {label: 'Opted in to messages', value: p => (byUid[p.uid]?.consent ? 'yes' : 'no')}, {label: 'Account', value: p => `${p.firmName} ${modelLabel(p.model)} ${p.accountSize ? sizeLabel(p.accountSize) : ''}`.trim()},
   {label: 'What changed', value: () => (last?.changes || []).map(c => `${c.label}: ${c.before || '—'} → ${c.after || '—'}`).join(' | ')}]));
 };
 const log = (ruleLog.value || []).filter(l => l.rulebookId === slot.id);
 const remove = async () => {
  if (!await confirm('Delete this rulebook? Members lose access to it.', {danger: true, confirmText: 'Delete'})) return;
  try { await deleteDoc(doc(db, 'rulebooks', slot.id)); toast('Deleted.'); onClose(); } catch (e) { fail(e); }
 };
 return (
  <Drawer open wide title={`${slot.firm.name} · ${modelLabel(slot.model)} · ${slot.size === 'all' ? 'all sizes' : sizeLabel(Number(slot.size))}`}
   subtitle={book ? `Last checked ${date(book.lastChecked)} · updated ${ago(book.updatedAt)} by ${book.updatedBy || '—'}` : 'New rulebook'} onClose={onClose}
   footer={<>{book && <button class="btn btn-ghost" style={{marginRight: 'auto'}} disabled={busy} onClick={remove}><Icon name="trash" />Delete</button>}
    {book && <button class="btn btn-ghost" onClick={notify}><Icon name="download" />Notify affected ({affected.length})</button>}
    {book && <button class="btn btn-ghost" disabled={busy} onClick={() => save(true)}><Icon name="check" />Checked today, no change</button>}
    <button class="btn btn-primary" disabled={busy} onClick={() => save(false)}><Icon name="check" />Publish</button></>}>
   <p class="note" style={{marginBottom: 16}}><Icon name="alert" /> Members rely on this to get paid. Copy rules from the firm’s own rules page, and only publish what you have checked.</p>
   <div class="form-grid">
    <Field label="Firm’s rules page" hint="https link you checked" id="rb-src" span><input class="input" id="rb-src" type="url" value={r.sourceUrl} onInput={e => set('sourceUrl', e.currentTarget.value)} /></Field>
    <Field label="Last checked" id="rb-lc"><input class="input" id="rb-lc" type="date" value={r.lastChecked} onInput={e => set('lastChecked', e.currentTarget.value)} /></Field>
    {RULE_FIELDS.map(([k, l, ph]) => <Field key={k} label={l} span={['payoutSteps', 'denialReasons', 'bannedStrategies', 'notes', 'drawdownType'].includes(k)} id={'rb-' + k}>
     <textarea class="input" id={'rb-' + k} rows={['payoutSteps', 'denialReasons', 'notes'].includes(k) ? 4 : 2} maxLength={2000} placeholder={ph} value={r[k]} onInput={e => set(k, e.currentTarget.value)} />
    </Field>)}
   </div>
   {log.length > 0 && <div style={{marginTop: 22}}>
    <div class="form-section">CHANGE LOG (LAST 180 DAYS)</div>
    {log.map(l => <div key={l.id} class="card" style={{padding: 14, marginTop: 10}}>
     <p class="fine" style={{margin: '0 0 8px'}}><strong>{dateTime(l.at)}</strong> · {l.by || '—'} · {l.checkedOnly ? 'checked, no change' : `${(l.changes || []).length} ${(l.changes || []).length === 1 ? 'change' : 'changes'}`}</p>
     {(l.changes || []).map(c => <div key={c.field} class="diff-row"><span class="fine">{c.label}</span><div class="diff-old">{c.before || <em>empty</em>}</div><div class="diff-new">{c.after || <em>empty</em>}</div></div>)}
    </div>)}
   </div>}
  </Drawer>
 );
}

// =============== MEMBER PAYOUTS + PAYOUT WALL ===============
// config/payoutWall is public: founder posts (pinned) + approved member payouts with consent,
// reduced to first name, firm, amount and date (what members agreed to show).
const wallItem = p => ({id: p.id, name: (p.userName || '').trim().split(/\s+/)[0].slice(0, 30) || 'A Fauj member', firm: p.firmName, firmId: p.firmId,
 amount: p.amount, currency: p.currency, date: isoDay(p.paidAt)});
export async function rebuildWall({list = memberPayouts.value || [], founder = payoutWall.value?.founder || []} = {}) {
 const items = list.filter(p => p.status === 'approved' && p.wallConsent).sort((a, b) => (b.paidAt?.toMillis?.() || 0) - (a.paidAt?.toMillis?.() || 0)).slice(0, 60).map(wallItem);
 await setDoc(doc(db, 'config', 'payoutWall'), {founder, items, updatedAt: serverTimestamp(), updatedBy: me.value?.id || ''});
}
export function MemberPayouts() {
 const [status, setStatus] = useState('pending');
 const [founderOpen, setFounderOpen] = useState(false);
 const list = memberPayouts.value;
 if (!list) return loading();
 const rows = list.filter(p => status === 'all' || p.status === status);
 const usd = list.filter(p => p.status !== 'rejected' && p.currency === 'USD').reduce((s, p) => s + p.amount, 0);
 const act = async (p, next) => {
  try {
   await updateDoc(doc(db, 'payouts', p.id), {status: next, adminNote: '', updatedAt: serverTimestamp()});
   await rebuildWall({list: (memberPayouts.value || []).map(x => (x.id === p.id ? {...x, status: next} : x))});
   adminEvent(p.uid, next === 'approved' ? 'payout_approved' : 'payout_rejected', `${p.firmName} payout ${money(p.amount, p.currency)} ${next}`, p.id);
   toast(next === 'approved' ? (p.wallConsent ? 'Approved for the Payout Wall.' : 'Approved (member did not agree to show it publicly).') : 'Rejected.');
  } catch (e) { fail(e); }
 };
 return (
  <div class="view">
   <Topbar eyebrow="PAYOUTS" title="Member payouts" subtitle="Payouts members logged. Approve real ones; those with consent go on the Payout Wall.">
    <a class="btn btn-ghost" href="/#payout-wall" target="_blank" rel="noopener"><Icon name="eye" />View wall</a>
    <button class="btn btn-primary" onClick={() => setFounderOpen(true)}><Icon name="plus" />Founder payout</button>
   </Topbar>
   <FounderPosts />
   {founderOpen && <FounderEditor onClose={() => setFounderOpen(false)} />}
   <div class="stats">
    <Stat icon="wallet" tone="green" label="Payouts logged" value={list.length} hint={`${list.filter(p => p.status === 'pending').length} to review`} />
    <Stat icon="trend" tone="amber" label="Total (USD)" value={money(usd, 'USD')} hint="Approved and pending" />
    <Stat icon="eye" label="OK to show publicly" value={list.filter(p => p.wallConsent).length} hint="Member consent" />
   </div>
   <div class="toolbar"><Segmented label="Status" value={status} onChange={setStatus} options={[['pending', 'To review'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['all', 'All']]} /></div>
   <DataTable rows={rows} initialSort={{key: 'logged', dir: 'desc'}} empty={<Empty icon="wallet" title="Nothing here" text="Payouts members log in their dashboard appear here." />}
    columns={[
     {key: 'member', label: 'Member', render: r => <><a class="cell-strong" href={'#users/' + r.uid}>{r.userName || '—'}</a><span class="cell-sub">{r.userEmail}</span></>},
     {key: 'firm', label: 'Firm', sort: r => r.firmName, render: r => <div style={{display: 'flex', gap: 10, alignItems: 'center'}}><FirmLogo id={r.firmId} name={r.firmName} /><span class="cell-strong">{r.firmName}</span></div>},
     {key: 'amount', label: 'Amount', sort: r => r.amount, render: r => <span class="cell-strong">{money(r.amount, r.currency)}</span>},
     {key: 'paid', label: 'Paid on', sort: r => r.paidAt?.toMillis?.() || 0, render: r => date(r.paidAt)},
     {key: 'proof', label: 'Proof', render: r => r.proofUrl ? <a href={r.proofUrl} target="_blank" rel="noopener noreferrer">Open link ↗</a> : <span class="fine">none</span>},
     {key: 'wall', label: 'Public', render: r => r.wallConsent ? <Chip status="verified">Agreed</Chip> : <Chip status="plain">Private</Chip>},
     {key: 'logged', label: 'Logged', sort: r => r.createdAt?.toMillis?.() || 0, render: r => <><span class="cell-strong">{date(r.createdAt)}</span><span class="cell-sub">{ago(r.createdAt)}</span></>},
     {key: 'act', label: '', align: 'right', render: r => <div style={{display: 'flex', gap: 6, justifyContent: 'flex-end'}}>
      {r.status !== 'approved' && <button class="btn btn-primary btn-sm" onClick={() => act(r, 'approved')}>Approve</button>}
      {r.status !== 'rejected' && <button class="btn btn-ghost btn-sm" onClick={() => act(r, 'rejected')}>Reject</button>}
     </div>}
    ]} />
   <p class="fine" style={{marginTop: 12}}>Proof links open the member’s own file host. Never upload or share a member’s screenshot without their consent.</p>
  </div>
 );
}

// Shown on the user detail page.
export const TRADING_LABELS = [
 ['buySoon', 'Planning to buy'], ['problem', 'Biggest problem'], ['funded', 'Funded right now'], ['payouts', 'Payouts so far'], ['firms', 'Firms bought from'],
 ['accountTypes', 'Preferred account type'], ['size', 'Usual size'], ['markets', 'Markets'], ['styles', 'Trading style'], ['platforms', 'Platform'], ['pay', 'Pays with'],
 ['experience', 'Experience'], ['city', 'State / city'], ['discord', 'Discord']
];
export function TradingProfileCard({profile}) {
 const t = profile?.trading;
 const firmName = id => (catalog.value || []).find(f => f.id === id)?.name || id;
 return (
  <section class="card"><div class="card-head"><h2>Trading profile</h2>{t?.updatedAt && <span class="fine">updated {ago(t.updatedAt)}</span>}</div>
   {!t ? <p class="fine">Not filled in yet.</p> : <div class="kv">{TRADING_LABELS.filter(([k]) => t[k] && (!Array.isArray(t[k]) || t[k].length)).map(([k, l]) =>
    <div key={k}><span>{l}</span><strong>{Array.isArray(t[k]) ? t[k].map(v => (k === 'firms' ? firmName(v) : v)).join(', ') : t[k]}</strong></div>)}</div>}
   {profile?.source && (profile.source.utm_source || profile.source.referrer) && <p class="fine" style={{marginTop: 10}}>Found us via {profile.source.utm_source || ''}{profile.source.utm_campaign ? ` / ${profile.source.utm_campaign}` : ''}{profile.source.referrer ? ` (${profile.source.referrer.replace(/^https?:\/\//, '').split('/')[0]})` : ''}</p>}
  </section>
 );
}

// =============== DASHBOARD: marketing stats (sign-ups by source, code clicks, verified sales per firm) ===============
const sourceOf = u => {
 const s = u.source || {};
 if (s.utm_source) return s.utm_source.toLowerCase();
 if (s.referrer) { try { return new URL(s.referrer).hostname.replace(/^www\./, ''); } catch { return 'other site'; } }
 return u.source ? 'direct' : 'unknown (before tracking)';
};
export function MarketingStats({users, from}) {
 const firms = catalog.value || [];
 const name = id => firms.find(f => f.id === id)?.name || id;
 const bySource = Object.entries((users || []).filter(u => (u.createdAt?.toMillis?.() || 0) >= from).reduce((a, u) => { const k = sourceOf(u); a[k] = (a[k] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
 const stats = Object.entries(firmStats.value || {}).map(([id, s]) => [name(id), s.copies || 0, s.clicks || 0, s.views || 0]).filter(r => r[1] + r[2] + r[3] > 0).sort((a, b) => (b[1] + b[2]) - (a[1] + a[2])).slice(0, 8);
 const sales = Object.entries((purchases.value || []).filter(p => p.status === 'verified').reduce((a, p) => { a[p.firmName] = (a[p.firmName] || 0) + (p.quantity || 1); return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
 const empty = text => <p class="fine">{text}</p>;
 return (
  <div class="grid grid-even-3" style={{marginBottom: 18}}>
   <section class="card"><div class="card-head"><h2>Sign-ups by source</h2><span class="fine">in range</span></div>
    {bySource.length ? <BarChart horizontal labels={bySource.map(x => x[0])} series={[{label: 'Sign-ups', data: bySource.map(x => x[1]), color: '#22E58B'}]} height={220} /> : empty('No sign-ups in this range. Add ?utm_source=instagram&utm_campaign=… to links you share.')}</section>
   <section class="card"><div class="card-head"><h2>Code copies & link clicks</h2><a href="#catalog">Firms</a></div>
    {stats.length ? <BarChart horizontal stacked labels={stats.map(x => x[0])} series={[{label: 'Code copies', data: stats.map(x => x[1]), color: '#E0B84C'}, {label: 'Link clicks', data: stats.map(x => x[2]), color: '#22E58B'}]} height={220} /> : empty('No clicks yet. Counted anonymously on the homepage, all time.')}</section>
   <section class="card"><div class="card-head"><h2>Verified sales per firm</h2><a href="#purchases">Review</a></div>
    {sales.length ? <BarChart horizontal labels={sales.map(x => x[0])} series={[{label: 'Accounts', data: sales.map(x => x[1]), color: '#F1EAD6'}]} height={220} /> : empty('No verified purchases yet.')}</section>
  </div>
 );
}

// =============== FIRM WATCH (status, Trust Score inputs, delisting) ===============
const DAY90 = 90 * 86400000;
const autoRuleChanges = firmId => (ruleLog.value || []).filter(l => l.rulebookId?.startsWith(firmId + '_') && !l.checkedOnly && (l.changes || []).length && (l.at?.toMillis?.() || 0) >= Date.now() - DAY90).length;
const reportCount = firmId => (tickets.value || []).filter(t => t.firmWatch && t.firmId === firmId && (t.createdAt?.toMillis?.() || 0) >= Date.now() - DAY90).length;
export function FirmWatch() {
 const [editing, setEditing] = useState(null);
 const list = catalog.value;
 if (!list || !ruleLog.value || !tickets.value) return loading();
 const firms = [...list].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
 const count = s => firms.filter(f => statusOf(f) === s).length;
 return (
  <div class="view">
   <Topbar eyebrow="FIRM WATCH" title="Firm Watch" subtitle="Trust Score inputs, firms under review and delisted firms. Everything here is public on /firm-watch." >
    <a class="btn btn-ghost" href="/firm-watch" target="_blank" rel="noopener"><Icon name="eye" />View public page</a>
   </Topbar>
   <div class="stats">
    <Stat icon="shield" tone="green" label="Active" value={count('active')} hint={`${firms.filter(f => trustScore(f)).length} with a Trust Score`} />
    <Stat icon="alert" tone="amber" label="Under review" value={count('review')} hint="Warning shown on the firm" />
    <Stat icon="x" tone="red" label="Delisted" value={count('delisted')} hint="Removed from rankings" />
   </div>
   <div class="list">{firms.map(f => { const t = trustScore(f), st = statusOf(f), reports = reportCount(f.id); return (
    <div key={f.id} class="code-card fw-row" style={{padding: 16}}>
     <FirmLogo id={f.id} name={f.name} />
     <div class="grow"><strong>{f.name}{f.hidden ? ' (hidden)' : ''}</strong>
      <small>{t ? `Trust ${t.score} · ` : 'No score yet (set payout speed) · '}{reports} verified {reports === 1 ? 'report' : 'reports'} · {autoRuleChanges(f.id)} rule changes in 90 days{f.watch?.reason ? ' · ' + f.watch.reason : ''}</small></div>
     <Chip status={st === 'active' ? 'verified' : st === 'review' ? 'pending' : 'rejected'}>{WATCH_STATUS[st]}</Chip>
     <button class="btn btn-ghost btn-sm" onClick={() => setEditing(f)}><Icon name="edit" />Edit</button>
    </div>); })}</div>
   <p class="fine" style={{marginTop: 14}}>Scoring weights are a draft for the client to confirm. Payout denials come from tickets you marked “count for Firm Watch”; rule changes come from the Rulebooks change log.</p>
   {editing && <WatchEditor firm={editing} firms={firms} onClose={() => setEditing(null)} />}
  </div>
 );
}

function WatchEditor({firm, firms, onClose}) {
 const auto = {denials: reportCount(firm.id), ruleChanges: autoRuleChanges(firm.id)};
 const [w, setW] = useState({status: 'active', reason: '', since: '', payoutSpeed: '', denials: auto.denials, ...(firm.watch || {}), ruleChanges: auto.ruleChanges});
 const [busy, setBusy] = useState(false);
 const set = (k, v) => setW(x => ({...x, [k]: v}));
 const preview = trustScore({...firm, watch: w});
 const save = async () => {
  if (w.status !== 'active' && w.reason.trim().length < 5) return toast('Give a short public reason for the review or delisting.', 'error');
  if (w.status === 'delisted' && statusOf(firm) !== 'delisted' && !await confirm(`Delist ${firm.name}? It disappears from the rankings and the quiz, and shows on the public Delisted list with your reason.`, {danger: true, confirmText: 'Delist'})) return;
  setBusy(true);
  const watch = {status: w.status, reason: w.reason.trim().slice(0, 200), since: w.status === statusOf(firm) && firm.watch?.since ? firm.watch.since : (w.status === 'active' ? '' : isoDay(new Date())),
   payoutSpeed: w.payoutSpeed || '', denials: Math.max(0, Math.floor(Number(w.denials) || 0)), ruleChanges: auto.ruleChanges, updatedAt: isoDay(new Date()), updatedBy: me.value?.id || ''};
  try {
   await setDoc(doc(db, 'config', 'catalog'), {firms: firms.map(f => (f.id === firm.id ? {...f, watch} : f)), updatedAt: serverTimestamp(), updatedBy: me.value?.id || ''});
   toast('Saved. Live on the site now.');
   onClose();
  } catch (e) { fail(e); }
  setBusy(false);
 };
 return (
  <Drawer open title={`Firm Watch: ${firm.name}`} subtitle="Public: the status, reason and Trust Score show on the site." onClose={onClose}
   footer={<><button class="btn btn-ghost" onClick={onClose}>Cancel</button><button class="btn btn-primary" disabled={busy} onClick={save}><Icon name="check" />Save</button></>}>
   <div class="form-grid">
    <Field label="Status" span><Segmented label="Status" value={w.status} onChange={v => set('status', v)} options={Object.entries(WATCH_STATUS)} /></Field>
    {w.status !== 'active' && <Field label="Public reason" hint="Shown on the firm and on /firm-watch" span id="fw-r"><input class="input" id="fw-r" maxLength={200} value={w.reason} placeholder="e.g. 4 verified payout denials in 30 days" onInput={e => set('reason', e.currentTarget.value)} /></Field>}
    <Field label="Payout speed" hint="From members’ payouts and your own" id="fw-s"><select class="input" id="fw-s" value={w.payoutSpeed} onChange={e => set('payoutSpeed', e.currentTarget.value)}><option value="">Not enough data (no score)</option>{Object.entries(PAYOUT_SPEED).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
    <Field label="Verified payout denials (90 days)" hint={`${auto.denials} from tickets marked for Firm Watch`} id="fw-d"><input class="input" id="fw-d" type="number" min="0" max="50" value={w.denials} onInput={e => set('denials', e.currentTarget.value)} /></Field>
    <Field label="Rule changes (90 days)" hint="Counted from the Rulebooks change log" id="fw-c"><input class="input" id="fw-c" value={auto.ruleChanges} disabled /></Field>
    <Field label="Indian payments" hint="From the firm’s payment methods in Firms & listings" id="fw-p"><input class="input" id="fw-p" value={(firm.payments || []).join(', ') || 'none set'} disabled /></Field>
   </div>
   <div class="card" style={{padding: 16, marginTop: 16}}>
    {preview ? <><div class="card-head"><h2>Trust {preview.score}</h2><Chip status={preview.band === 'good' ? 'verified' : preview.band === 'fair' ? 'pending' : 'rejected'}>{preview.band}</Chip></div>
     <div class="kv">{preview.parts.map(p => <div key={p.label}><span>{p.label}</span><strong>{p.points || '✓'}</strong></div>)}</div></>
     : <p class="fine">No Trust Score is shown until you set a payout speed.</p>}
   </div>
  </Drawer>
 );
}

function FounderPosts() {
 const list = payoutWall.value?.founder || [];
 if (!list.length) return null;
 const remove = async i => {
  if (!await confirm('Remove this founder payout from the wall?', {danger: true, confirmText: 'Remove'})) return;
  try { await rebuildWall({founder: list.filter((_, j) => j !== i)}); toast('Removed.'); } catch (e) { fail(e); }
 };
 return (
  <section class="card" style={{marginBottom: 16}}><div class="card-head"><h2>Pinned founder payouts</h2><span class="fine">Always first on the wall</span></div>
   <div class="list">{list.map((x, i) => <div key={i} class="code-card" style={{padding: 12}}>
    <div class="grow"><strong>{money(x.amount, x.currency)} · {x.firm}</strong><small>{x.name} · {date(x.date)}{x.link ? ' · proof link' : ''}</small></div>
    <button class="icon-btn" aria-label="Remove founder payout" onClick={() => remove(i)}><Icon name="trash" /></button></div>)}</div>
  </section>
 );
}
function FounderEditor({onClose}) {
 const firms = [...(catalog.value || [])].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
 const [f, setF] = useState({name: 'Vaibhav', firmId: '', amount: '', currency: 'USD', date: isoDay(new Date()), link: ''});
 const [busy, setBusy] = useState(false);
 const set = (k, v) => setF(x => ({...x, [k]: v}));
 const save = async () => {
  const firm = firms.find(x => x.id === f.firmId);
  if (!firm) return toast('Choose the firm.', 'error');
  if (!(Number(f.amount) > 0)) return toast('Enter the amount.', 'error');
  if (f.link && !/^https:\/\/\S+$/.test(f.link.trim())) return toast('Proof link must start with https://', 'error');
  setBusy(true);
  try {
   const item = {name: f.name.trim().slice(0, 30) || 'Vaibhav', firm: firm.name, firmId: firm.id, amount: Math.round(Number(f.amount)), currency: f.currency, date: f.date, link: f.link.trim()};
   await rebuildWall({founder: [item, ...(payoutWall.value?.founder || [])].slice(0, 12)});
   toast('Pinned on the Payout Wall.');
   onClose();
  } catch (e) { fail(e); }
  setBusy(false);
 };
 return (
  <Drawer open title="Add a founder payout" subtitle="Pinned at the top of the public Payout Wall." onClose={onClose}
   footer={<><button class="btn btn-ghost" onClick={onClose}>Cancel</button><button class="btn btn-primary" disabled={busy} onClick={save}><Icon name="check" />Pin on wall</button></>}>
   <div class="form-grid">
    <Field label="Name shown" id="fp-n"><input class="input" id="fp-n" maxLength={30} value={f.name} onInput={e => set('name', e.currentTarget.value)} /></Field>
    <Field label="Firm" id="fp-f"><select class="input" id="fp-f" value={f.firmId} onChange={e => set('firmId', e.currentTarget.value)}><option value="">Choose…</option>{firms.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
    <Field label="Amount" id="fp-a"><div style={{display: 'flex', gap: 8}}><input class="input" id="fp-a" type="number" min="1" value={f.amount} onInput={e => set('amount', e.currentTarget.value)} /><select class="input" style={{width: 96}} aria-label="Currency" value={f.currency} onChange={e => set('currency', e.currentTarget.value)}><option>USD</option><option>INR</option></select></div></Field>
    <Field label="Date paid" id="fp-d"><input class="input" id="fp-d" type="date" max={isoDay(new Date())} value={f.date} onInput={e => set('date', e.currentTarget.value)} /></Field>
    <Field label="Proof link" hint="Optional: Instagram reel, YouTube video or screenshot (https)" span id="fp-l"><input class="input" id="fp-l" type="url" value={f.link} onInput={e => set('link', e.currentTarget.value)} /></Field>
   </div>
  </Drawer>
 );
}
