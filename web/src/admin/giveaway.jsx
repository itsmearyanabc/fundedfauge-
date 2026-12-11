// Weekly giveaway: entries, duplicate check, an auditable random draw, winner contact and re-draw,
// and publishing the winner to the homepage.
//
// How the draw can be checked later: the pool is the sorted list of sha256(email) of every eligible
// entrant. Its hash, the 256-bit random seed and the pool itself are saved before anyone sees the
// winner. winner = eligible[seed mod eligible.length], where eligible = pool minus earlier winners
// of the same week. Draw docs can't be deleted (security rules), and a re-draw keeps every earlier
// seed, winner and reason in `history`.
import {useState} from 'preact/hooks';
import {doc, setDoc, updateDoc, serverTimestamp} from 'firebase/firestore';
import {db} from '../shared/firebase.js';
import {Topbar, Stat, Chip, Empty, Skeleton, Icon, Field, Drawer, toast, fail, confirm} from '../shared/ui.jsx';
import {date, dateTime, ago, isoDay} from '../shared/format.js';
import {entries, people, draws, catalog, giveawayConfig, me} from './store.js';
import {weekStartMs} from './content.jsx';

const WEEK = 604800000;
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async text => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
const randomSeed = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const pickIndex = (seed, n) => Number(BigInt('0x' + seed) % BigInt(n));
const normPhone = v => String(v || '').replace(/\D/g, '');
const weekLabel = ms => `${new Date(ms).toLocaleDateString('en-IN', {day: 'numeric', month: 'short'})} – ${new Date(ms + WEEK - 1).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'})}`;
const CONTACT = [['pending', 'Not contacted yet'], ['contacted', 'Contacted, waiting'], ['claimed', 'Claimed ✅'], ['no_response', 'No response in 48 h']];
const PRIZE = '$50K funded account';

// Everyone eligible for a week: that week's entries, plus (optionally) every member who gave WhatsApp
// and consent. Deduplicated by email, then by WhatsApp number.
async function buildPool(week, includeMembers) {
 const list = [];
 for (const e of entries.value || []) if (e.weekStart?.toMillis?.() === week) list.push({email: e.email, name: e.name, whatsapp: e.whatsapp, via: 'entry'});
 if (includeMembers) for (const p of people.value || []) if (p.consent && p.whatsapp && p.status !== 'blocked') list.push({email: p.email, name: p.name, whatsapp: p.whatsapp, via: 'member'});
 const seenEmail = new Set(), seenPhone = new Set(), pool = [];
 let dupEmail = 0, dupPhone = 0;
 for (const x of list) {
  const email = String(x.email || '').trim().toLowerCase(), phone = normPhone(x.whatsapp);
  if (!email) continue;
  if (seenEmail.has(email)) { if (x.via === 'entry') dupEmail++; continue; }
  if (phone && seenPhone.has(phone)) { dupPhone++; continue; }
  seenEmail.add(email); if (phone) seenPhone.add(phone);
  pool.push({...x, email, id: await sha256(email)});
 }
 pool.sort((a, b) => a.id.localeCompare(b.id));
 return {pool, dupEmail, dupPhone, fromEntries: pool.filter(x => x.via === 'entry').length};
}

export function Giveaway() {
 const thisWeek = weekStartMs();
 const [week, setWeek] = useState(thisWeek);
 const [form, setForm] = useState({sponsorFirmId: '', prize: PRIZE, includeMembers: true});
 const [pool, setPool] = useState(null);
 const [busy, setBusy] = useState(false);
 const [publishing, setPublishing] = useState(null);
 if (!entries.value || !people.value || !draws.value || !catalog.value) return <div class="view"><Skeleton rows={4} /></div>;
 const weeks = [...new Set([thisWeek, ...entries.value.map(e => e.weekStart?.toMillis?.()).filter(Boolean), ...draws.value.map(d => Number(d.id))])].sort((a, b) => b - a);
 const draw = draws.value.find(d => Number(d.id) === week);
 const weekEntries = entries.value.filter(e => e.weekStart?.toMillis?.() === week);
 const firms = [...catalog.value].filter(f => !f.hidden).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
 const ended = Date.now() >= week + WEEK;
 const check = async (w = week, inc = form.includeMembers) => setPool({week: w, inc, ...(await buildPool(w, inc))});
 const current = pool && pool.week === week && pool.inc === form.includeMembers ? pool : null;

 const runDraw = async () => {
  if (!form.sponsorFirmId) return toast('Choose this week’s sponsor firm first.', 'error');
  const built = await buildPool(week, form.includeMembers);
  if (!built.pool.length) return toast('Nobody is eligible for this week yet.', 'error');
  // A Firestore doc holds about 14,000 pool hashes; past that the pool has to be stored in chunks.
  if (built.pool.length > 12000) return toast('Pool is over 12,000 people; ask the developer to switch to chunked pools.', 'error');
  if (!ended && !await confirm('This week isn’t over yet (it ends Sunday 23:59 IST). Draw anyway?', {confirmText: 'Draw now'})) return;
  if (!await confirm(`Draw one winner from ${built.pool.length} eligible ${built.pool.length === 1 ? 'person' : 'people'}? The result is saved permanently.`, {confirmText: 'Draw winner'})) return;
  setBusy(true);
  try {
   const ids = built.pool.map(x => x.id);
   const seed = randomSeed(), index = pickIndex(seed, ids.length), w = built.pool[index];
   const sponsor = firms.find(f => f.id === form.sponsorFirmId);
   await setDoc(doc(db, 'giveawayDraws', String(week)), {
    week, sponsorFirmId: sponsor.id, sponsorFirm: sponsor.name, prize: form.prize.trim().slice(0, 80) || PRIZE, includeMembers: form.includeMembers,
    poolSize: ids.length, poolIds: ids, poolHash: await sha256(ids.join('\n')), seed, index,
    winner: {id: w.id, name: w.name || '', email: w.email, whatsapp: w.whatsapp || ''},
    contact: 'pending', contactNote: '', deadline: Date.now() + 48 * 3600000, history: [], published: false,
    drawnAt: serverTimestamp(), drawnBy: me.value?.id || ''
   });
   toast(`Winner drawn: ${w.name || w.email}. Contact them within 48 hours.`);
  } catch (e) { fail(e); }
  setBusy(false);
 };

 return (
  <div class="view">
   <Topbar eyebrow="GIVEAWAY" title="Weekly $50K giveaway" subtitle="Entries, duplicate check, a random draw anyone can re-check, winner contact and publishing.">
    <select class="input" style={{width: 300, maxWidth: '100%'}} aria-label="Giveaway week" value={week} onChange={e => { setWeek(Number(e.currentTarget.value)); setPool(null); }}>
     {weeks.map(w => <option key={w} value={w}>{weekLabel(w)}{w === thisWeek ? ' · now' : ''}{draws.value.some(d => Number(d.id) === w) ? ' · drawn' : ''}</option>)}
    </select>
   </Topbar>
   <div class="stats">
    <Stat icon="spark" tone="amber" label="Entries this week" value={weekEntries.length} hint={ended ? 'Week closed' : 'Closes Sunday 23:59 IST'} />
    <Stat icon="users" label="Members auto-entered" value={(people.value || []).filter(p => p.consent && p.whatsapp && p.status !== 'blocked').length} hint="Gave WhatsApp + consent" />
    <Stat icon="shield" tone="green" label="Draws on record" value={draws.value.length} hint="Can’t be deleted" />
   </div>

   {draw ? <DrawCard draw={draw} onPublish={() => setPublishing(draw)} /> : <section class="card" style={{padding: 20}}>
    <div class="card-head"><h2>Draw this week’s winner</h2></div>
    <div class="form-grid">
     <Field label="Sponsor firm" hint="The firm giving this week’s account" id="gv-s"><select class="input" id="gv-s" value={form.sponsorFirmId} onChange={e => { const v = e.currentTarget.value; setForm(f => ({...f, sponsorFirmId: v})); }}><option value="">Choose…</option>{firms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Field>
     <Field label="Prize" id="gv-p"><input class="input" id="gv-p" maxLength={80} value={form.prize} onInput={e => { const v = e.currentTarget.value; setForm(f => ({...f, prize: v})); }} /></Field>
     <label class="check-row span-2"><input type="checkbox" checked={form.includeMembers} onChange={e => { const v = e.currentTarget.checked; setForm(f => ({...f, includeMembers: v})); }} />Auto-enter every member who gave WhatsApp and consent (giveaway terms: members are entered each week)</label>
    </div>
    <div style={{display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16}}>
     <button class="btn btn-ghost" onClick={() => check()}><Icon name="search" />Run duplicate check</button>
     <button class="btn btn-primary" disabled={busy} onClick={runDraw}><Icon name="spark" />Draw winner</button>
    </div>
    {current && <p class="note" style={{marginTop: 14}}><Icon name="shield" /> {current.pool.length} eligible ({current.fromEntries} from this week’s entries{form.includeMembers ? `, ${current.pool.length - current.fromEntries} auto-entered members` : ''}). Duplicates removed: {current.dupEmail} by email, {current.dupPhone} by WhatsApp number.</p>}
   </section>}

   <section class="card" style={{marginTop: 16}}>
    <div class="card-head"><h2>This week’s entries</h2><span class="fine">{weekEntries.length}</span></div>
    {weekEntries.length ? <div class="list">{weekEntries.slice(0, 200).map(e => <div key={e.id} class="code-card" style={{padding: 12}}>
     <div class="grow"><strong>{e.name}</strong><small>{e.email} · {e.whatsapp} · {dateTime(e.createdAt)}</small></div><Chip status="plain">{e.source === 'google' ? 'Member' : 'Pop-up'}</Chip></div>)}</div>
     : <Empty icon="spark" title="No entries yet" text="Entries from the giveaway pop-up appear here as they come in." />}
   </section>

   {draws.value.filter(d => Number(d.id) !== week).length > 0 && <section class="card" style={{marginTop: 16}}>
    <div class="card-head"><h2>Earlier draws</h2></div>
    <div class="list">{draws.value.filter(d => Number(d.id) !== week).map(d => <button key={d.id} class="code-card" style={{padding: 12, textAlign: 'left'}} onClick={() => setWeek(Number(d.id))}>
     <div class="grow"><strong>{weekLabel(Number(d.id))} · {d.sponsorFirm}</strong><small>{d.winner?.name} · {d.poolSize} in pool · {(CONTACT.find(c => c[0] === d.contact) || [, d.contact])[1]}{d.published ? ' · published' : ''}</small></div></button>)}</div>
   </section>}
   {publishing && <PublishWinner draw={publishing} onClose={() => setPublishing(null)} />}
  </div>
 );
}

function DrawCard({draw: d, onPublish}) {
 const [note, setNote] = useState(d.contactNote || '');
 const [check, setCheck] = useState(null);
 const [busy, setBusy] = useState(false);
 const overdue = d.contact !== 'claimed' && Date.now() > (d.deadline || 0);
 const excluded = new Set((d.history || []).map(h => h.winner?.id));
 const eligible = (d.poolIds || []).filter(id => !excluded.has(id));
 const verify = async () => {
  const hashOk = (await sha256((d.poolIds || []).join('\n'))) === d.poolHash;
  const idx = pickIndex(d.seed, eligible.length);
  setCheck({hashOk, idx, ok: hashOk && idx === d.index && eligible[idx] === d.winner?.id});
 };
 const setContact = async contact => {
  try { await updateDoc(doc(db, 'giveawayDraws', d.id), {contact, contactNote: note.slice(0, 500), updatedAt: serverTimestamp()}); toast('Saved.'); } catch (e) { fail(e); }
 };
 const redraw = async () => {
  if (eligible.length < 2) return toast('Nobody else is left in this week’s pool.', 'error');
  if (!overdue && d.contact !== 'no_response' && !await confirm('The 48-hour window hasn’t passed and the winner isn’t marked “No response”. Re-draw anyway?', {danger: true, confirmText: 'Continue'})) return;
  const reason = window.prompt('Reason for the re-draw (kept in the audit log):', d.contact === 'no_response' ? 'No response within 48 hours' : '');
  if (!reason || !reason.trim()) return;
  setBusy(true);
  try {
   // Re-build the people lookup for the new winner from the stored pool: only hashes are stored, so match against current data.
   const next = eligible.filter(id => id !== d.winner.id);
   const seed = randomSeed(), index = pickIndex(seed, next.length), id = next[index];
   const person = await findByHash(id);
   await updateDoc(doc(db, 'giveawayDraws', d.id), {
    history: [...(d.history || []), {seed: d.seed, index: d.index, winner: {id: d.winner.id, name: d.winner.name}, contact: d.contact, reason: reason.trim().slice(0, 300), at: Date.now(), by: me.value?.id || ''}],
    seed, index, winner: {id, name: person?.name || '', email: person?.email || '', whatsapp: person?.whatsapp || ''},
    contact: 'pending', contactNote: '', deadline: Date.now() + 48 * 3600000, published: false, updatedAt: serverTimestamp()
   });
   setCheck(null);
   toast(person ? `New winner: ${person.name || person.email}.` : 'New winner drawn, but their details are no longer on file. Check Members.');
  } catch (e) { fail(e); }
  setBusy(false);
 };
 return (
  <section class="card" style={{padding: 20}}>
   <div class="card-head"><div><h2>Winner: {d.winner?.name || '—'}</h2><p class="fine" style={{margin: '4px 0 0'}}>{d.sponsorFirm} · {d.prize} · drawn {dateTime(d.drawnAt)} by {d.drawnBy} from {d.poolSize} people</p></div>
    <Chip status={d.contact === 'claimed' ? 'verified' : d.contact === 'no_response' ? 'rejected' : 'pending'}>{(CONTACT.find(c => c[0] === d.contact) || [, d.contact])[1]}</Chip></div>
   <div class="kv">
    <div><span>Email</span><strong>{d.winner?.email || '—'}</strong></div>
    <div><span>WhatsApp</span><strong>{d.winner?.whatsapp ? <a href={'https://wa.me/' + normPhone(d.winner.whatsapp)} target="_blank" rel="noopener">{d.winner.whatsapp}</a> : '—'}</strong></div>
    <div><span>Reply deadline</span><strong>{dateTime(d.deadline)}{d.contact === 'claimed' ? '' : overdue ? ' (passed)' : ` (${Math.max(1, Math.round((d.deadline - Date.now()) / 3600000))} h left)`}</strong></div>
    <div><span>Homepage</span><strong>{d.published ? 'Published' : 'Not published'}</strong></div>
   </div>
   <Field label="Contact note" id="gv-note"><input class="input" id="gv-note" maxLength={500} value={note} placeholder="e.g. Messaged on WhatsApp 7 pm, waiting for KYC" onInput={e => setNote(e.currentTarget.value)} /></Field>
   <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12}}>
    {CONTACT.map(([k, l]) => <button key={k} class={'btn btn-sm ' + (d.contact === k ? 'btn-primary' : 'btn-ghost')} onClick={() => setContact(k)}>{l}</button>)}
   </div>
   <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16}}>
    <button class="btn btn-primary" disabled={d.contact !== 'claimed' || d.published} onClick={onPublish}><Icon name="megaphone" />{d.published ? 'Published on homepage' : 'Publish winner'}</button>
    <button class="btn btn-ghost" disabled={busy} onClick={redraw}><Icon name="spark" />Re-draw</button>
    <button class="btn btn-ghost" onClick={verify}><Icon name="shield" />Verify draw</button>
   </div>
   {d.contact !== 'claimed' && !d.published && <p class="fine" style={{marginTop: 8}}>Publish unlocks once the winner has claimed the prize.</p>}
   {check && <p class="note" style={{marginTop: 12}}><Icon name={check.ok ? 'check' : 'alert'} /> {check.ok ? `Verified: the saved pool matches its hash, and seed mod ${eligible.length} = ${check.idx} picks this winner.` : `Check failed: ${check.hashOk ? 'the seed does not point at this winner' : 'the pool does not match its saved hash'}.`}</p>}
   <details style={{marginTop: 14}}><summary class="fine">Audit details</summary>
    <div class="kv" style={{marginTop: 8}}>
     <div><span>Pool hash (sha256)</span><strong class="code" style={{wordBreak: 'break-all'}}>{d.poolHash}</strong></div>
     <div><span>Seed</span><strong class="code" style={{wordBreak: 'break-all'}}>{d.seed}</strong></div>
     <div><span>Index</span><strong>{d.index} of {eligible.length} eligible</strong></div>
     <div><span>Auto-entered members</span><strong>{d.includeMembers ? 'Yes' : 'No'}</strong></div>
    </div>
    {(d.history || []).length > 0 && <><p class="fine" style={{marginTop: 10}}><strong>Earlier winners this week</strong></p>
     {(d.history || []).map((h, i) => <p key={i} class="fine">{h.winner?.name || h.winner?.id?.slice(0, 8)} · {h.reason} · {dateTime(h.at)} by {h.by}</p>)}</>}
   </details>
  </section>
 );
}

// The pool stores only sha256(email); find the current contact details for a hash.
async function findByHash(id) {
 const candidates = [...(entries.value || []).map(e => ({email: e.email, name: e.name, whatsapp: e.whatsapp})), ...(people.value || [])];
 for (const c of candidates) if (c.email && (await sha256(String(c.email).trim().toLowerCase())) === id) return c;
 return null;
}

function PublishWinner({draw: d, onClose}) {
 const [f, setF] = useState({name: (d.winner?.name || '').split(/\s+/)[0] || '', city: ''});
 const [busy, setBusy] = useState(false);
 const save = async () => {
  if (f.name.trim().length < 2) return toast('Enter the winner’s first name.', 'error');
  setBusy(true);
  try {
   const g = giveawayConfig.value || {};
   const winners = [{name: f.name.trim().slice(0, 60), city: f.city.trim().slice(0, 60), firm: `${d.sponsorFirm} ${d.prize}`.slice(0, 60), date: isoDay(new Date(d.drawnAt?.toMillis?.() || Date.now()))}, ...(g.winners || [])].slice(0, 20);
   await setDoc(doc(db, 'config', 'giveaway'), {...g, winners, updatedAt: serverTimestamp(), updatedBy: me.value?.id || ''});
   await updateDoc(doc(db, 'giveawayDraws', d.id), {published: true, updatedAt: serverTimestamp()});
   toast('Winner is on the homepage.');
   onClose();
  } catch (e) { fail(e); }
  setBusy(false);
 };
 return (
  <Drawer open title="Publish the winner" subtitle="Only the first name and city are shown, as the giveaway terms say." onClose={onClose}
   footer={<><button class="btn btn-ghost" onClick={onClose}>Cancel</button><button class="btn btn-primary" disabled={busy} onClick={save}><Icon name="check" />Publish</button></>}>
   <div class="form-grid">
    <Field label="First name" id="pw-n"><input class="input" id="pw-n" maxLength={60} value={f.name} onInput={e => { const v = e.currentTarget.value; setF(x => ({...x, name: v})); }} /></Field>
    <Field label="City" hint="Optional, ask the winner" id="pw-c"><input class="input" id="pw-c" maxLength={60} value={f.city} onInput={e => { const v = e.currentTarget.value; setF(x => ({...x, city: v})); }} /></Field>
   </div>
   <p class="fine" style={{marginTop: 12}}>Shows as “{f.name || '…'}{f.city ? ', ' + f.city : ''} · {d.sponsorFirm} {d.prize}” in Recent winners. You can edit or remove it later in Site settings.</p>
  </Drawer>
 );
}
