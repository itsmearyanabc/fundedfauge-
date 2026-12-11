// Admin: rulebooks (per firm → model → size) and the members' payout log (Payout Wall approvals).
import {useState} from 'preact/hooks';
import {collection, doc, setDoc, addDoc, updateDoc, deleteDoc, serverTimestamp} from 'firebase/firestore';
import {db} from '../shared/firebase.js';
import {Topbar, Stat, Chip, Empty, Skeleton, Icon, FirmLogo, Drawer, Field, Segmented, toast, fail, confirm} from '../shared/ui.jsx';
import {date, dateTime, ago, money, size as sizeLabel, isoDay} from '../shared/format.js';
import {DataTable} from './table.jsx';
import {catalog, rulebooks, memberPayouts, purchases, me, adminEvent, MODELS, rulebookIds} from './store.js';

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
 const remove = async () => {
  if (!await confirm('Delete this rulebook? Members lose access to it.', {danger: true, confirmText: 'Delete'})) return;
  try { await deleteDoc(doc(db, 'rulebooks', slot.id)); toast('Deleted.'); onClose(); } catch (e) { fail(e); }
 };
 return (
  <Drawer open wide title={`${slot.firm.name} · ${modelLabel(slot.model)} · ${slot.size === 'all' ? 'all sizes' : sizeLabel(Number(slot.size))}`}
   subtitle={book ? `Last checked ${date(book.lastChecked)} · updated ${ago(book.updatedAt)} by ${book.updatedBy || '—'}` : 'New rulebook'} onClose={onClose}
   footer={<>{book && <button class="btn btn-ghost" style={{marginRight: 'auto'}} disabled={busy} onClick={remove}><Icon name="trash" />Delete</button>}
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
  </Drawer>
 );
}

// =============== MEMBER PAYOUTS (Payout Wall approvals) ===============
export function MemberPayouts() {
 const [status, setStatus] = useState('pending');
 const list = memberPayouts.value;
 if (!list) return loading();
 const rows = list.filter(p => status === 'all' || p.status === status);
 const usd = list.filter(p => p.status !== 'rejected' && p.currency === 'USD').reduce((s, p) => s + p.amount, 0);
 const act = async (p, next) => {
  try {
   await updateDoc(doc(db, 'payouts', p.id), {status: next, adminNote: '', updatedAt: serverTimestamp()});
   adminEvent(p.uid, next === 'approved' ? 'payout_approved' : 'payout_rejected', `${p.firmName} payout ${money(p.amount, p.currency)} ${next}`, p.id);
   toast(next === 'approved' ? (p.wallConsent ? 'Approved for the Payout Wall.' : 'Approved (member did not agree to show it publicly).') : 'Rejected.');
  } catch (e) { fail(e); }
 };
 return (
  <div class="view">
   <Topbar eyebrow="PAYOUTS" title="Member payouts" subtitle="Payouts members logged. Approve real ones; those with consent go on the Payout Wall." />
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
