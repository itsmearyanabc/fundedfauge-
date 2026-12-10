import {useEffect, useState} from 'preact/hooks';
import {collection, doc, setDoc, deleteDoc, addDoc, serverTimestamp} from 'firebase/firestore';
import {initializeApp, deleteApp} from 'firebase/app';
import {getAuth, connectAuthEmulator, createUserWithEmailAndPassword, updateProfile, updatePassword, reauthenticateWithCredential, EmailAuthProvider, signOut as signOutOf} from 'firebase/auth';
import {db, auth, firebaseApp} from '../shared/firebase.js';
import {adminEmail, adminIdOf, adminIdPattern} from '../shared/session.js';
import {Topbar, Stat, Chip, Empty, Skeleton, Icon, FirmLogo, Drawer, Field, SearchField, toast, fail, confirm, useDebounced} from '../shared/ui.jsx';
import {date, dateTime, ago, label, pct, isoDay, toCsv, download} from '../shared/format.js';
import {DataTable} from './table.jsx';
import {catalog, popups, popupStats, leads, admins, purchases, me} from './store.js';

const loading = () => <div class="view"><Skeleton rows={4} /></div>;
const saveCatalog = firms => setDoc(doc(db, 'config', 'catalog'), {firms, updatedAt: serverTimestamp(), updatedBy: me.value?.id || ''});

// =============== POP-UPS ===============
const blankPopup = () => ({title: 'Bought with a Fauj code?', message: 'Register your funded accounts and get priority support if anything goes wrong.', eyebrow: 'JOIN THE FAUJ',
 type: 'register', buttonText: '', url: '', imageUrl: '', trigger: 'time', delay: 6, scroll: 25, pages: ['home'], devices: 'all', audience: 'visitors',
 frequency: 'once', days: 7, startAt: '', endAt: '', priority: 10, active: false, version: 1});

export function Popups() {
 const [editing, setEditing] = useState(null);
 const list = popups.value;
 if (!list) return loading();
 const stats = popupStats.value;
 const toggle = async p => { try { await setDoc(doc(db, 'popups', p.id), {active: !p.active, updatedAt: serverTimestamp()}, {merge: true}); toast(p.active ? 'Pop-up paused.' : 'Pop-up is live.'); } catch (e) { fail(e); } };
 const remove = async p => { if (await confirm(`Delete “${p.title}”?`, {confirmText: 'Delete', danger: true})) { try { await deleteDoc(doc(db, 'popups', p.id)); toast('Deleted.'); } catch (e) { fail(e); } } };
 const totals = list.reduce((a, p) => { const s = stats[p.id] || {}; return {views: a.views + (s.views || 0), clicks: a.clicks + (s.clicks || 0), conversions: a.conversions + (s.conversions || 0)}; }, {views: 0, clicks: 0, conversions: 0});
 return (
  <div class="view">
   <Topbar eyebrow="POP-UPS" title="Pop-up campaigns" subtitle="Create pop-ups, choose when and to whom they show, and track how they perform.">
    <button class="btn btn-primary" onClick={() => setEditing({...blankPopup()})}><Icon name="plus" />New pop-up</button>
   </Topbar>
   <div class="stats">
    <Stat icon="megaphone" label="Live pop-ups" value={list.filter(p => p.active).length} hint={`${list.length} total`} />
    <Stat icon="eye" tone="violet" label="Views" value={totals.views} hint="All pop-ups" />
    <Stat icon="arrow" tone="amber" label="Clicks" value={totals.clicks} hint={`${pct(totals.clicks, totals.views)}% click rate`} />
    <Stat icon="check" tone="blue" label="Conversions" value={totals.conversions} hint={`${(leads.value || []).length} email leads`} />
   </div>
   {list.length ? <div class="popup-list">{list.map(p => { const s = stats[p.id] || {}; return (
    <div key={p.id} class="popup-row">
     <label class="switch" title={p.active ? 'Live' : 'Paused'}><input type="checkbox" checked={p.active} onChange={() => toggle(p)} aria-label={'Toggle ' + p.title} /><span /></label>
     <div style={{minWidth: 0}}><strong>{p.title}</strong><div class="fine">{label(p.type)} · {p.trigger === 'exit' ? 'exit intent' : `after ${p.delay}s${p.scroll ? ` + ${p.scroll}% scroll` : ''}`} · {({all: 'all devices', desktop: 'desktop', mobile: 'mobile'})[p.devices]} · {({visitors: 'visitors only', members: 'signed-in traders', all: 'everyone'})[p.audience]}{p.endAt ? ' · ends ' + date(p.endAt) : ''}</div></div>
     <div class="metrics"><span><strong>{s.views || 0}</strong>views</span><span><strong>{s.clicks || 0}</strong>clicks</span><span><strong>{pct(s.conversions || 0, s.views || 0)}%</strong>conv.</span></div>
     <div style={{display: 'flex', gap: 6}}><button class="icon-btn" onClick={() => setEditing({...blankPopup(), ...p})} aria-label="Edit"><Icon name="edit" /></button><button class="icon-btn" onClick={() => remove(p)} aria-label="Delete"><Icon name="trash" /></button></div>
    </div>
   ); })}</div> : <Empty icon="megaphone" title="No pop-ups yet" text="Create a pop-up to invite visitors to register, join your community or collect emails."><button class="btn btn-primary" onClick={() => setEditing(blankPopup())}><Icon name="plus" />New pop-up</button></Empty>}
   {editing && <PopupBuilder initial={editing} onClose={() => setEditing(null)} />}
  </div>
 );
}

function PopupBuilder({initial, onClose}) {
 const [p, setP] = useState(initial);
 const [busy, setBusy] = useState(false);
 const set = (k, v) => setP(x => ({...x, [k]: v}));
 const togglePage = page => set('pages', p.pages.includes(page) ? p.pages.filter(x => x !== page) : [...p.pages.filter(x => x !== 'all'), page]);
 const save = async () => {
  if (!p.title.trim() || !p.message.trim()) return toast('Add a title and message.', 'error');
  if ((p.type === 'community' || (p.type === 'announcement' && p.url)) && !/^https:\/\//.test(p.url)) return toast('Link must start with https://', 'error');
  if (p.imageUrl && !/^https:\/\//.test(p.imageUrl)) return toast('Image URL must start with https://', 'error');
  setBusy(true);
  const {id, ...data} = p;
  const clean = {...data, title: p.title.trim().slice(0, 120), message: p.message.trim().slice(0, 500), delay: Math.max(0, Math.min(120, Number(p.delay) || 0)),
   scroll: Math.max(0, Math.min(100, Number(p.scroll) || 0)), days: Math.max(1, Math.min(90, Number(p.days) || 7)), priority: Number(p.priority) || 10,
   pages: p.pages.length ? p.pages : ['home'], version: (initial.version || 0) + (id ? 1 : 0), updatedAt: serverTimestamp(), updatedBy: me.value?.id || ''};
  try {
   if (id) await setDoc(doc(db, 'popups', id), clean);
   else await addDoc(collection(db, 'popups'), {...clean, createdAt: serverTimestamp()});
   toast('Pop-up saved.');
   onClose();
  } catch (e) { fail(e); }
  setBusy(false);
 };
 const cta = p.buttonText || {register: 'Continue with Google', signup: 'Sign me up', community: 'Join our community', announcement: 'Learn more'}[p.type];
 const summary = `Shows ${({once: 'once per visitor', days: `at most every ${p.days} days`, session: 'once per visit', always: 'on every page view'})[p.frequency]}, ${p.trigger === 'exit' ? 'when the visitor is about to leave (desktop)' : `after ${p.delay || 0}s${Number(p.scroll) ? ` and ${p.scroll}% scroll` : ''}`}, on ${({all: 'all devices', desktop: 'desktop', mobile: 'mobile'})[p.devices]}, to ${({visitors: 'visitors who aren’t signed in', members: 'signed-in traders', all: 'everyone'})[p.audience]}.`;
 return (
  <Drawer open wide title={initial.id ? 'Edit pop-up' : 'New pop-up'} subtitle={summary} onClose={onClose}
   footer={<><label class="check-row" style={{marginRight: 'auto'}}><span class="switch"><input type="checkbox" checked={p.active} onChange={e => set('active', e.currentTarget.checked)} /><span /></span>{p.active ? 'Live after saving' : 'Saved as paused'}</label><button class="btn btn-ghost" onClick={onClose}>Cancel</button><button class="btn btn-primary" disabled={busy} onClick={save}><Icon name="check" />Save pop-up</button></>}>
   <div class="builder">
    <div class="form-grid">
     <div class="form-section span-2">CONTENT</div>
     <Field label="Type" span><div class="pill-select">{['register', 'signup', 'community', 'announcement'].map(t => <label key={t}><input type="radio" checked={p.type === t} onChange={() => set('type', t)} />{label(t)}</label>)}</div></Field>
     <Field label="Small heading" id="pb-e"><input class="input" id="pb-e" maxLength={40} value={p.eyebrow} onInput={e => set('eyebrow', e.currentTarget.value)} /></Field>
     <Field label="Button text" hint="Leave empty for the default" id="pb-b"><input class="input" id="pb-b" maxLength={40} value={p.buttonText} placeholder={cta} onInput={e => set('buttonText', e.currentTarget.value)} /></Field>
     <Field label="Title" span id="pb-t"><input class="input" id="pb-t" maxLength={120} value={p.title} onInput={e => set('title', e.currentTarget.value)} /></Field>
     <Field label="Message" span id="pb-m"><textarea class="input" id="pb-m" rows={3} maxLength={500} value={p.message} onInput={e => set('message', e.currentTarget.value)} /></Field>
     {(p.type === 'community' || p.type === 'announcement') && <Field label="Link (https)" span id="pb-u"><input class="input" id="pb-u" type="url" value={p.url} placeholder="https://t.me/…" onInput={e => set('url', e.currentTarget.value)} /></Field>}
     <Field label="Image URL" hint="Optional, https only" span id="pb-i"><input class="input" id="pb-i" type="url" value={p.imageUrl} onInput={e => set('imageUrl', e.currentTarget.value)} /></Field>
     <div class="form-section span-2">WHEN IT SHOWS</div>
     <Field label="Trigger" span><div class="pill-select"><label><input type="radio" checked={p.trigger === 'time'} onChange={() => set('trigger', 'time')} />Time + scroll</label><label><input type="radio" checked={p.trigger === 'exit'} onChange={() => set('trigger', 'exit')} />Exit intent</label></div></Field>
     <Field label="After seconds on page" id="pb-d"><input class="input" id="pb-d" type="number" min="0" max="120" value={p.delay} onInput={e => set('delay', e.currentTarget.value)} /></Field>
     <Field label="And after scrolling (%)" hint="0 = no scroll needed" id="pb-s"><input class="input" id="pb-s" type="number" min="0" max="100" value={p.scroll} onInput={e => set('scroll', e.currentTarget.value)} /></Field>
     <Field label="Pages" span><div class="pill-select">{[['home', 'Homepage'], ['signin', 'Sign-in page'], ['all', 'All pages']].map(([k, l]) => <label key={k}><input type="checkbox" checked={p.pages.includes(k)} onChange={() => (k === 'all' ? set('pages', ['all']) : togglePage(k))} />{l}</label>)}</div></Field>
     <Field label="Devices" id="pb-dev"><select class="input" id="pb-dev" value={p.devices} onChange={e => set('devices', e.currentTarget.value)}><option value="all">Desktop and mobile</option><option value="desktop">Desktop only</option><option value="mobile">Mobile only</option></select></Field>
     <Field label="Audience" id="pb-aud"><select class="input" id="pb-aud" value={p.audience} onChange={e => set('audience', e.currentTarget.value)}><option value="visitors">Visitors not signed in</option><option value="members">Signed-in traders</option><option value="all">Everyone</option></select></Field>
     <Field label="How often" id="pb-f"><select class="input" id="pb-f" value={p.frequency} onChange={e => set('frequency', e.currentTarget.value)}><option value="once">Once per visitor</option><option value="days">Once every few days</option><option value="session">Once per visit</option><option value="always">Every page view</option></select></Field>
     {p.frequency === 'days' && <Field label="Days between" id="pb-days"><input class="input" id="pb-days" type="number" min="1" max="90" value={p.days} onInput={e => set('days', e.currentTarget.value)} /></Field>}
     <Field label="Start date" hint="Optional" id="pb-st"><input class="input" id="pb-st" type="date" value={p.startAt} onInput={e => set('startAt', e.currentTarget.value)} /></Field>
     <Field label="End date" hint="Optional" id="pb-en"><input class="input" id="pb-en" type="date" value={p.endAt} onInput={e => set('endAt', e.currentTarget.value)} /></Field>
     <Field label="Priority" hint="Lower shows first when several match" id="pb-pr"><input class="input" id="pb-pr" type="number" min="1" max="99" value={p.priority} onInput={e => set('priority', e.currentTarget.value)} /></Field>
    </div>
    <div class="sticky">
     <div class="phone-frame"><div class="popup-card">
      {/^https:\/\//.test(p.imageUrl) && <img src={p.imageUrl} alt="" />}
      {p.eyebrow && <div class="eyebrow">{p.eyebrow}</div>}
      <h3>{p.title || 'Your title'}</h3><p>{p.message || 'Your message'}</p>
      {p.type === 'signup' && <div class="pv-fields"><span>Name</span><span>Email</span></div>}
      <span class="btn btn-primary btn-sm">{cta}</span>
     </div></div>
     <p class="fine">Saving changes counts as a new version, so visitors who closed the old one can see it once more.</p>
    </div>
   </div>
  </Drawer>
 );
}

// =============== PROMO CODES ===============
export function Promos() {
 const [rows, setRows] = useState(null);
 const [busy, setBusy] = useState(false);
 useEffect(() => { if (catalog.value && !rows) setRows(catalog.value.map(f => ({...f}))); }, [catalog.value]);
 if (!rows) return loading();
 const usage = (firmId, code) => (purchases.value || []).filter(x => x.status !== 'rejected' && x.firmId === firmId && (!code || x.promoCode === code)).reduce((s, x) => s + x.quantity, 0);
 const set = (i, k, v) => setRows(r => r.map((f, j) => (j === i ? {...f, [k]: v} : f)));
 const save = async () => {
  if (rows.some(f => f.offerUrl && !/^https:\/\//.test(f.offerUrl))) return toast('Auto-apply links must start with https://', 'error');
  setBusy(true);
  try { await saveCatalog(rows.map(f => ({...f, code: (f.code || '').trim().toUpperCase(), offer: (f.offer || '').trim()}))); toast('Promo codes saved — live on the site now.'); } catch (e) { fail(e); }
  setBusy(false);
 };
 const order = rows.map((f, i) => ({f, i})).sort((a, b) => (a.f.order ?? 99) - (b.f.order ?? 99));
 return (
  <div class="view">
   <Topbar eyebrow="PROMO CODES" title="Which code for which platform" subtitle="Changes appear on the homepage, in trader dashboards and pre-fill the purchase form.">
    <button class="btn btn-primary" disabled={busy} onClick={save}><Icon name="check" />Save codes</button>
   </Topbar>
   {rows.length ? <div class="table-wrap"><table class="data"><thead><tr><th>Platform</th><th>Promo code</th><th>Offer shown</th><th>Auto-apply link</th><th>Expires</th><th>Accounts</th></tr></thead><tbody>
    {order.map(({f, i}) => <tr key={f.id}>
     <td><div style={{display: 'flex', gap: 10, alignItems: 'center'}}><FirmLogo id={f.id} name={f.name} /><span class="cell-strong">{f.name}</span></div></td>
     <td><input class="input" style={{minWidth: 120, textTransform: 'uppercase'}} maxLength={40} value={f.code || ''} placeholder="No code" onInput={e => set(i, 'code', e.currentTarget.value)} aria-label={f.name + ' code'} /></td>
     <td><input class="input" style={{minWidth: 200}} maxLength={300} value={f.offer || ''} placeholder="e.g. 20% off all challenges" onInput={e => set(i, 'offer', e.currentTarget.value)} aria-label={f.name + ' offer'} /></td>
     <td><input class="input" style={{minWidth: 200}} type="url" value={f.offerUrl || ''} placeholder="https://…" onInput={e => set(i, 'offerUrl', e.currentTarget.value)} aria-label={f.name + ' link'} /></td>
     <td><input class="input" type="date" value={f.expires || ''} onInput={e => set(i, 'expires', e.currentTarget.value)} aria-label={f.name + ' expiry'} /></td>
     <td><span class="cell-strong">{usage(f.id)}</span><span class="cell-sub">{f.code ? `${usage(f.id, (f.code || '').toUpperCase())} with ${(f.code || '').toUpperCase()}` : 'no code set'}</span></td>
    </tr>)}
   </tbody></table></div> : <Empty icon="tag" title="No platforms yet" text="Add prop firms on the Catalog page first."><a class="btn btn-primary" href="#catalog">Open catalog</a></Empty>}
  </div>
 );
}

// =============== CATALOG (best picks) ===============
const blankFirm = order => ({id: '', name: '', mark: '', description: '', url: 'https://', order, featured: false, code: '', offer: '', offerUrl: '', expires: ''});
export function Catalog() {
 const [editing, setEditing] = useState(null);
 const list = catalog.value;
 if (!list) return loading();
 const sorted = [...list].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
 const move = async (firm, dir) => {
  const i = sorted.indexOf(firm), j = i + dir;
  if (j < 0 || j >= sorted.length) return;
  const next = sorted.map(f => ({...f}));
  [next[i].order, next[j].order] = [next[j].order ?? j + 1, next[i].order ?? i + 1];
  try { await saveCatalog(next); } catch (e) { fail(e); }
 };
 const remove = async firm => { if (await confirm(`Remove ${firm.name} from best picks?`, {confirmText: 'Remove', danger: true})) { try { await saveCatalog(list.filter(f => f.id !== firm.id)); toast('Removed.'); } catch (e) { fail(e); } } };
 return (
  <div class="view">
   <Topbar eyebrow="CATALOG" title="Best picks" subtitle="The prop firms shown on the homepage, in this order.">
    <button class="btn btn-primary" onClick={() => setEditing(blankFirm(sorted.length + 1))}><Icon name="plus" />Add firm</button>
   </Topbar>
   {sorted.length ? <div class="list">{sorted.map((f, i) => (
    <div key={f.id} class="code-card" style={{padding: 16}}>
     <span class="cell-strong" style={{width: 24, textAlign: 'center'}}>{i + 1}</span><FirmLogo id={f.id} name={f.name} />
     <div class="grow"><strong>{f.name}{f.featured && <span class="chip verified" style={{marginLeft: 8, height: 22}}>Featured</span>}</strong><small>{f.description?.slice(0, 90)}</small></div>
     <div style={{display: 'flex', gap: 6}}>
      <button class="icon-btn" disabled={i === 0} onClick={() => move(f, -1)} aria-label="Move up">↑</button>
      <button class="icon-btn" disabled={i === sorted.length - 1} onClick={() => move(f, 1)} aria-label="Move down">↓</button>
      <button class="icon-btn" onClick={() => setEditing({...f})} aria-label="Edit"><Icon name="edit" /></button>
      <button class="icon-btn" onClick={() => remove(f)} aria-label="Remove"><Icon name="trash" /></button>
     </div>
    </div>
   ))}</div> : <Empty icon="catalog" title="No firms yet" text="Add the prop firms you recommend."><button class="btn btn-primary" onClick={() => setEditing(blankFirm(1))}>Add firm</button></Empty>}
   {editing && <FirmEditor firm={editing} list={list} onClose={() => setEditing(null)} />}
  </div>
 );
}
function FirmEditor({firm, list, onClose}) {
 const [f, setF] = useState(firm);
 const isNew = !list.some(x => x.id === firm.id) || !firm.id;
 const set = (k, v) => setF(x => ({...x, [k]: v}));
 const save = async () => {
  const id = (f.id || f.name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  if (!f.name.trim() || !id) return toast('Add a name.', 'error');
  if (!/^https:\/\//.test(f.url)) return toast('Website must start with https://', 'error');
  if (isNew && list.some(x => x.id === id)) return toast('A firm with this ID already exists.', 'error');
  const clean = {...f, id, name: f.name.trim(), code: f.code.trim().toUpperCase(), order: Number(f.order) || list.length + 1};
  try { await saveCatalog(isNew ? [...list, clean] : list.map(x => (x.id === firm.id ? clean : x))); toast('Saved.'); onClose(); } catch (e) { fail(e); }
 };
 return (
  <Drawer open title={isNew ? 'Add firm' : 'Edit ' + firm.name} onClose={onClose} footer={<><button class="btn btn-ghost" onClick={onClose}>Cancel</button><button class="btn btn-primary" onClick={save}><Icon name="check" />Save</button></>}>
   <div class="form-grid">
    <Field label="Name" id="fe-n"><input class="input" id="fe-n" maxLength={80} value={f.name} onInput={e => set('name', e.currentTarget.value)} /></Field>
    <Field label="ID" hint={isNew ? 'Auto from name' : 'Can’t be changed'} id="fe-id"><input class="input" id="fe-id" maxLength={40} value={f.id} disabled={!isNew} onInput={e => set('id', e.currentTarget.value)} /></Field>
    <Field label="Description" span id="fe-d"><textarea class="input" id="fe-d" rows={3} maxLength={400} value={f.description} onInput={e => set('description', e.currentTarget.value)} /></Field>
    <Field label="Official website" span id="fe-u"><input class="input" id="fe-u" type="url" value={f.url} onInput={e => set('url', e.currentTarget.value)} /></Field>
    <Field label="Promo code" id="fe-c"><input class="input" id="fe-c" maxLength={40} style={{textTransform: 'uppercase'}} value={f.code} onInput={e => set('code', e.currentTarget.value)} /></Field>
    <Field label="Offer" id="fe-o"><input class="input" id="fe-o" maxLength={300} value={f.offer} onInput={e => set('offer', e.currentTarget.value)} /></Field>
    <Field label="Auto-apply link" id="fe-ou"><input class="input" id="fe-ou" type="url" value={f.offerUrl} onInput={e => set('offerUrl', e.currentTarget.value)} /></Field>
    <Field label="Offer expires" id="fe-x"><input class="input" id="fe-x" type="date" value={f.expires} onInput={e => set('expires', e.currentTarget.value)} /></Field>
    <Field label="Rank" id="fe-r"><input class="input" id="fe-r" type="number" min="1" value={f.order} onInput={e => set('order', e.currentTarget.value)} /></Field>
    <Field label="Short mark" hint="2–4 letters if there’s no logo" id="fe-m"><input class="input" id="fe-m" maxLength={4} value={f.mark} onInput={e => set('mark', e.currentTarget.value)} /></Field>
    <label class="check-row span-2"><input type="checkbox" checked={f.featured} onChange={e => set('featured', e.currentTarget.checked)} />Featured partner (labelled on the site)</label>
   </div>
  </Drawer>
 );
}

// =============== LEADS ===============
export function Leads() {
 const [q, setQ] = useState('');
 const query = useDebounced(q).toLowerCase();
 const list = leads.value;
 if (!list) return loading();
 const rows = list.filter(l => !query || [l.name, l.email].some(v => (v || '').toLowerCase().includes(query)));
 const titles = Object.fromEntries((popups.value || []).map(p => [p.id, p.title]));
 return (
  <div class="view">
   <Topbar eyebrow="LEADS" title="Email signups" subtitle="Collected by “Email signup form” pop-ups, with consent.">
    <button class="btn btn-ghost" onClick={() => download(`fundedfauj-leads-${isoDay(new Date())}.csv`, toCsv(rows, [{label: 'Date', value: r => dateTime(r.createdAt)}, {label: 'Name', value: r => r.name}, {label: 'Email', value: r => r.email}, {label: 'Pop-up', value: r => titles[r.popupId] || r.popupId}]))}><Icon name="download" />Export CSV</button>
   </Topbar>
   <div class="toolbar"><SearchField value={q} onInput={setQ} placeholder="Search name or email" /></div>
   <DataTable rows={rows} initialSort={{key: 'date', dir: 'desc'}} empty={<Empty icon="mail" title="No leads yet" text="Create a pop-up of type “Email signup form” to start collecting." />}
    columns={[{key: 'name', label: 'Name', sort: r => r.name.toLowerCase(), render: r => <span class="cell-strong">{r.name}</span>}, {key: 'email', label: 'Email', render: r => <a href={'mailto:' + r.email}>{r.email}</a>},
     {key: 'popup', label: 'Source', render: r => titles[r.popupId] || '—'}, {key: 'date', label: 'Date', sort: r => r.createdAt?.toMillis?.() || 0, render: r => <><span class="cell-strong">{date(r.createdAt)}</span><span class="cell-sub">{ago(r.createdAt)}</span></>},
     {key: 'x', label: '', align: 'right', render: r => <button class="icon-btn" aria-label="Delete lead" onClick={async e => { e.stopPropagation(); if (await confirm(`Delete ${r.email}?`, {danger: true, confirmText: 'Delete'})) deleteDoc(doc(db, 'leads', r.id)).catch(fail); }}><Icon name="trash" /></button>}]} />
  </div>
 );
}

// =============== TEAM ===============
const MIN_PASSWORD = 12;
const passwordProblem = p => p.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : !/[A-Za-z]/.test(p) || !/[0-9]/.test(p) ? 'Mix letters and numbers.' : '';

// Creates the sign-in for a new admin ID on a throwaway Firebase app, so the owner stays signed in.
async function createAdminLogin(id, password, name) {
 const temp = initializeApp(firebaseApp.options, 'create-admin-' + Date.now());
 try {
  const tempAuth = getAuth(temp);
  if (import.meta.env.VITE_FIRESTORE_EMULATOR) connectAuthEmulator(tempAuth, 'http://' + (import.meta.env.VITE_AUTH_EMULATOR || '127.0.0.1:9099'), {disableWarnings: true});
  const cred = await createUserWithEmailAndPassword(tempAuth, adminEmail(id), password);
  if (name) await updateProfile(cred.user, {displayName: name});
  await signOutOf(tempAuth);
 } finally {
  await deleteApp(temp).catch(() => {});
 }
}

export function Team() {
 const [form, setForm] = useState({id: '', name: '', password: '', role: 'editor'});
 const [busy, setBusy] = useState(false);
 const list = admins.value;
 if (!list) return loading();
 const owner = me.value?.role === 'owner';
 const set = (k, v) => setForm(f => ({...f, [k]: v}));
 const add = async event => {
  event.preventDefault();
  const id = form.id.trim().toLowerCase();
  if (!adminIdPattern.test(id)) return toast('Admin ID: 3–40 characters, letters, numbers, dot, dash or underscore.', 'error');
  const problem = passwordProblem(form.password);
  if (problem) return toast(problem, 'error');
  if (list.some(a => a.id === adminEmail(id))) return toast('That admin ID already exists.', 'error');
  setBusy(true);
  try {
   await createAdminLogin(id, form.password, form.name.trim());
   await setDoc(doc(db, 'admins', adminEmail(id)), {role: form.role, name: form.name.trim().slice(0, 80), addedBy: me.value.id, addedAt: serverTimestamp()});
   setForm({id: '', name: '', password: '', role: 'editor'});
   toast(`Admin ID “${id}” created. Share the password privately.`);
  } catch (e) {
   toast(e.code === 'auth/email-already-in-use' ? 'That admin ID is taken. Choose another.' : e.code === 'auth/weak-password' ? 'Password is too weak.' : 'Could not create the admin ID.', 'error');
  }
  setBusy(false);
 };
 return (
  <div class="view">
   <Topbar eyebrow="TEAM" title="Admin access" subtitle="The admin panel opens only with an admin ID and password. Google sign-in is for traders only." />
   {owner ? <form class="card form-grid" style={{marginBottom: 18, maxWidth: 820}} onSubmit={add} autoComplete="off">
    <div class="form-section span-2">ADD AN ADMIN</div>
    <Field label="Admin ID" hint="Used to sign in, e.g. rahul.support" id="tm-id"><input class="input" id="tm-id" autoCapitalize="none" spellcheck={false} maxLength={40} value={form.id} onInput={e => set('id', e.currentTarget.value)} /></Field>
    <Field label="Name" hint="Shown on replies" id="tm-n"><input class="input" id="tm-n" maxLength={80} value={form.name} onInput={e => set('name', e.currentTarget.value)} /></Field>
    <Field label="Password" hint={`At least ${MIN_PASSWORD} characters, letters and numbers`} id="tm-p"><input class="input" id="tm-p" type="password" autoComplete="new-password" maxLength={128} value={form.password} onInput={e => set('password', e.currentTarget.value)} /></Field>
    <Field label="Role" id="tm-r"><select class="input" id="tm-r" value={form.role} onChange={e => set('role', e.currentTarget.value)}><option value="editor">Editor — everything except team</option><option value="support">Support — same access, for ticket handling</option><option value="owner">Owner — can manage the team</option></select></Field>
    <div class="span-2"><button class="btn btn-primary" disabled={busy}><Icon name="plus" />Create admin ID</button></div>
   </form> : <p class="note" style={{marginBottom: 18}}>Only owners can add or remove admins.</p>}
   <div class="list" style={{marginBottom: 18}}>{list.map(a => (
    <div key={a.id} class="code-card"><span class="avatar">{adminIdOf(a.id).charAt(0).toUpperCase()}</span><div class="grow"><strong>{a.name || adminIdOf(a.id)}{a.id === me.value?.email && ' (you)'}</strong><small>ID {adminIdOf(a.id)} · {label(a.role)} · added {a.addedAt ? ago(a.addedAt) : 'at setup'}</small></div><Chip status={a.role === 'owner' ? 'verified' : 'closed'}>{a.role}</Chip>
     {owner && a.id !== me.value?.email && <button class="icon-btn" aria-label={'Remove ' + adminIdOf(a.id)} onClick={async () => { if (await confirm(`Remove admin ID “${adminIdOf(a.id)}”? They lose access immediately.`, {danger: true, confirmText: 'Remove'})) deleteDoc(doc(db, 'admins', a.id)).then(() => toast('Removed.')).catch(fail); }}><Icon name="trash" /></button>}
    </div>
   ))}</div>
   <ChangePassword />
  </div>
 );
}

function ChangePassword() {
 const [f, setF] = useState({current: '', next: '', confirm: ''});
 const [busy, setBusy] = useState(false);
 const set = (k, v) => setF(x => ({...x, [k]: v}));
 const save = async event => {
  event.preventDefault();
  const problem = passwordProblem(f.next);
  if (problem) return toast(problem, 'error');
  if (f.next !== f.confirm) return toast('New passwords don’t match.', 'error');
  setBusy(true);
  try {
   const user = auth.currentUser;
   await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, f.current));
   await updatePassword(user, f.next);
   setF({current: '', next: '', confirm: ''});
   toast('Password changed.');
  } catch (e) {
   toast(e.code === 'auth/too-many-requests' ? 'Too many attempts. Try again later.' : ['auth/wrong-password', 'auth/invalid-credential'].includes(e.code) ? 'Current password is wrong.' : 'Could not change the password.', 'error');
  }
  setBusy(false);
 };
 return (
  <form class="card form-grid" style={{maxWidth: 820}} onSubmit={save}>
   <div class="form-section span-2">CHANGE MY PASSWORD</div>
   <Field label="Current password" span id="cp-c"><input class="input" id="cp-c" type="password" autoComplete="current-password" value={f.current} onInput={e => set('current', e.currentTarget.value)} /></Field>
   <Field label="New password" id="cp-n"><input class="input" id="cp-n" type="password" autoComplete="new-password" maxLength={128} value={f.next} onInput={e => set('next', e.currentTarget.value)} /></Field>
   <Field label="Repeat new password" id="cp-r"><input class="input" id="cp-r" type="password" autoComplete="new-password" maxLength={128} value={f.confirm} onInput={e => set('confirm', e.currentTarget.value)} /></Field>
   <div class="span-2"><button class="btn btn-ghost" disabled={busy || !f.current || !f.next}>Change password</button></div>
  </form>
 );
}
