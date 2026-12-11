import '../styles/app.css';
import {render} from 'preact';
import {useEffect, useMemo, useState} from 'preact/hooks';
import {collection, doc, query, where, orderBy, limit, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, Timestamp} from 'firebase/firestore';
import {db} from '../shared/firebase.js';
import {authUser, ensureProfile, signOut, logEvent, watchDoc, isTraderSession} from '../shared/session.js';
import {Shell, Topbar, Stat, Chip, Empty, Skeleton, Icon, FirmLogo, Drawer, Field, Segmented, toast, fail, confirm, useRoute, useLive} from '../shared/ui.jsx';
import {date, ago, dateTime, money, size, label, pct, ms, isoDay, ticketCategories} from '../shared/format.js';

const live = (q, set, err) => onSnapshot(q, snap => set(snap.docs.map(d => ({id: d.id, ...d.data()}))), err);

function App() {
 const user = authUser.value;
 const [ready, setReady] = useState(false);
 const trader = user && isTraderSession(user);
 useEffect(() => {
  if (user === null) location.replace('/signin?next=' + encodeURIComponent('/app' + location.hash));
  if (trader) ensureProfile(user).then(() => setReady(true)).catch(error => { fail(error); setReady(true); });
 }, [user]);
 // An admin ID session is not a trader account.
 if (user && !trader) return (
  <div class="admin-denied"><div class="card"><h2 style={{margin: '0 0 8px'}}>You’re signed in as an admin</h2><p class="fine">The trader dashboard needs a Google account.</p>
   <div style={{display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18}}><a class="btn btn-ghost" href="/admin">Open admin panel</a><button class="btn btn-primary" onClick={async () => { await signOut(); location.replace('/signin'); }}>Sign in with Google</button></div></div></div>
 );
 if (!user || !ready) return <div class="page-loading"><span class="spinner" /></div>;
 return <TraderApp user={user} />;
}

function TraderApp({user}) {
 const uid = user.uid;
 const profile = useLive((set, err) => watchDoc(['users', uid], set, err), [uid]);
 const catalog = useLive((set, err) => watchDoc(['config', 'catalog'], doc => set(doc?.firms || []), err), []);
 const purchases = useLive((set, err) => live(query(collection(db, 'purchases'), where('uid', '==', uid), orderBy('createdAt', 'desc')), set, err), [uid]);
 const tickets = useLive((set, err) => live(query(collection(db, 'tickets'), where('uid', '==', uid), orderBy('updatedAt', 'desc')), set, err), [uid]);
 const events = useLive((set, err) => live(query(collection(db, 'events'), where('uid', '==', uid), orderBy('at', 'desc'), limit(15)), set, err), [uid]);
 const route = useRoute(profile && !profile.onboarded ? 'welcome' : 'overview');
 const [editor, setEditor] = useState(null); // {purchase?, firmId?}

 if (profile === undefined) return <div class="page-loading"><span class="spinner" /></div>;
 if (profile?.status === 'blocked') return (
  <div class="admin-denied"><div class="card"><Icon name="alert" /><h2 style={{margin: '10px 0'}}>Your account is suspended</h2><p class="fine">Please contact FundedFauj support if you think this is a mistake.</p><button class="btn btn-ghost" style={{marginTop: 16}} onClick={signOut}>Sign out</button></div></div>
 );

 const unread = (tickets || []).filter(t => t.userUnread).length;
 const nav = [
  {section: 'MENU'},
  {id: 'overview', label: 'Overview', icon: 'home'},
  {id: 'accounts', label: 'My accounts', icon: 'wallet', badge: (purchases || []).length || null},
  {id: 'support', label: 'Support', icon: 'support', badge: unread || null},
  {id: 'profile', label: 'Profile', icon: 'user'}
 ];
 const ctx = {user, uid, profile, catalog: catalog || [], purchases, tickets, events, openEditor: setEditor};
 const page = route[0];
 const Page = {overview: Overview, accounts: Accounts, support: route[1] ? Thread : Support, profile: Profile, welcome: Welcome}[page] || Overview;
 return (
  <Shell brandTag="TRADER" nav={nav} active={page === 'welcome' ? 'overview' : page} user={user} onSignOut={async () => { await signOut(); location.href = '/'; }}
   mobileNav={nav.filter(n => n.id)} extraFoot={<a class="btn btn-ghost btn-sm btn-block" href="/#rankings"><Icon name="tag" />Browse best picks</a>}>
   <Page {...ctx} id={route[1]} />
   <PurchaseEditor {...ctx} state={editor} onClose={() => setEditor(null)} />
  </Shell>
 );
}

// ---------- onboarding: 1) WhatsApp + consent, 2) which firm did you buy from ----------
const sha256 = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
function Welcome({profile, catalog, openEditor}) {
 const [step, setStep] = useState(profile.consent && /^\+\d{7,18}$/.test(profile.phone || '') ? 2 : 1);
 const [pick, setPick] = useState('');
 const firms = [...catalog].filter(f => !f.hidden).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
 const finish = async () => {
  await updateDoc(doc(db, 'users', profile.id), {onboarded: true}).catch(() => {});
  location.hash = '#accounts';
 };
 const first = (profile.name || 'TRADER').split(' ')[0].toUpperCase();
 if (step === 1) return <WhatsAppStep profile={profile} first={first} onDone={() => setStep(2)} />;
 return (
  <div class="view onboard">
   <div class="eyebrow" style={{color: 'var(--mint)', fontWeight: 700, letterSpacing: '.16em', fontSize: 11}}>STEP 2 OF 2 · WELCOME, {first}</div>
   <h1 style={{fontSize: 'clamp(28px,4vw,40px)', margin: '10px 0'}}>Which firm did you buy from?</h1>
   <p class="fine" style={{fontSize: 15, marginBottom: 22}}>Pick the prop firm you bought an account from with a FundedFauj code. We’ll fill in the code for you and check it against the firm’s report.</p>
   <div class="firm-picker">
    {firms.map(f => (
     <button key={f.id} type="button" class="firm-option" aria-pressed={pick === f.id} onClick={() => setPick(f.id)}>
      <FirmLogo id={f.id} name={f.name} /><span><strong>{f.name}</strong><small>{f.code ? 'Code ' + f.code : f.discount || 'Partner link'}</small></span>
     </button>
    ))}
    <button type="button" class="firm-option" aria-pressed={pick === 'other'} onClick={() => setPick('other')}><span class="firm-logo">+</span><span><strong>Another firm</strong><small>Not in the list</small></span></button>
   </div>
   <div style={{display: 'flex', gap: 10, marginTop: 24, flexWrap: 'wrap'}}>
    <button class="btn btn-primary" disabled={!pick} onClick={async () => { await finish(); openEditor({firmId: pick}); }}><Icon name="arrow" />Continue</button>
    <button class="btn btn-ghost" onClick={async () => { await finish(); location.hash = '#overview'; }}>I haven’t bought one yet</button>
   </div>
  </div>
 );
}

function WhatsAppStep({profile, first, onDone}) {
 const [countries, setCountries] = useState(null);
 const [cc, setCc] = useState('IN');
 const [num, setNum] = useState('');
 const [consent, setConsent] = useState(false);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState('');
 // Same country list as the homepage giveaway form (served as a plain module from /site/).
 useEffect(() => { import(/* @vite-ignore */ '/site/countries.js').then(m => setCountries(m.COUNTRIES)).catch(() => setCountries([{code: 'IN', dial: '91', name: 'India', flag: '🇮🇳', length: [10, 10]}])); }, []);
 const country = countries?.find(c => c.code === cc);
 const save = async e => {
  e.preventDefault();
  const digits = num.replace(/\D/g, '').replace(/^0+/, '');
  const [min, max] = country?.length || [6, 14];
  if (digits.length < min || digits.length > max) return setError(min === max ? `Enter a ${min}-digit ${country.name} number.` : `Enter ${min} to ${max} digits for ${country.name}.`);
  if (!consent) return setError('Tick the box to agree to WhatsApp and email messages, or skip this step.');
  setBusy(true); setError('');
  const whatsapp = '+' + country.dial + digits;
  try {
   await updateDoc(doc(db, 'users', profile.id), {phone: whatsapp, country: country.name, consent: true});
   const email = (profile.email || '').trim().toLowerCase();
   // members/{sha256(email)} is create-only: if this email already joined through the giveaway, keep that record.
   await setDoc(doc(db, 'members', await sha256(email)), {name: (profile.name || '').trim().length >= 2 ? profile.name.trim().slice(0, 100) : 'Trader', email, whatsapp, country: country.code, consent: true, source: 'google', createdAt: serverTimestamp()}).catch(() => {});
   logEvent(profile.id, 'profile_updated', 'Added WhatsApp number');
   onDone();
  } catch (err) { fail(err); }
  setBusy(false);
 };
 return (
  <div class="view onboard">
   <div class="eyebrow" style={{color: 'var(--mint)', fontWeight: 700, letterSpacing: '.16em', fontSize: 11}}>STEP 1 OF 2 · WELCOME, {first}</div>
   <h1 style={{fontSize: 'clamp(28px,4vw,40px)', margin: '10px 0'}}>Where should we reach you?</h1>
   <p class="fine" style={{fontSize: 15, marginBottom: 22}}>We send giveaway results, firm alerts and payout warnings on WhatsApp. If you win the weekly $50K giveaway, this is how we contact you.</p>
   <form class="card" style={{padding: 20, maxWidth: 520}} onSubmit={save} noValidate>
    <Field label="WhatsApp number" hint="Double-check this. Winners are contacted on WhatsApp first." id="ob-wa">
     <div style={{display: 'grid', gridTemplateColumns: '150px 1fr', gap: 8}}>
      <select class="input" aria-label="Country code" value={cc} onChange={e => setCc(e.currentTarget.value)} disabled={!countries}>
       {(countries || []).map(c => <option key={c.code} value={c.code}>{c.flag} +{c.dial} {c.name}</option>)}
      </select>
      <input class="input" id="ob-wa" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder={cc === 'IN' ? '98765 43210' : 'Phone number'} value={num} onInput={e => setNum(e.currentTarget.value)} />
     </div>
    </Field>
    <label class="check-row" style={{marginTop: 14, alignItems: 'flex-start'}}><input type="checkbox" checked={consent} onChange={e => setConsent(e.currentTarget.checked)} /><span>I agree to receive giveaway results, firm alerts and offers from FundedFauj on WhatsApp and email. I can opt out anytime. <a href="/privacy" target="_blank">Privacy policy</a></span></label>
    {error && <p class="form-error" role="alert" style={{marginTop: 10}}>{error}</p>}
    <div style={{display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap'}}>
     <button class="btn btn-primary" type="submit" disabled={busy || !countries}><Icon name="check" />Save and continue</button>
     <button class="btn btn-ghost" type="button" onClick={onDone}>Skip for now</button>
    </div>
   </form>
  </div>
 );
}

// ---------- overview ----------
function Overview({profile, purchases, tickets, events, catalog, openEditor}) {
 if (purchases === undefined || tickets === undefined) return <div class="view"><Skeleton rows={4} /></div>;
 const valid = purchases.filter(p => p.status !== 'rejected');
 const accounts = valid.reduce((s, p) => s + p.quantity, 0);
 const verified = purchases.filter(p => p.status === 'verified').reduce((s, p) => s + p.quantity, 0);
 const spend = valid.filter(p => p.price != null).reduce((acc, p) => ({...acc, [p.currency]: (acc[p.currency] || 0) + p.price}), {});
 const open = tickets.filter(t => !['resolved', 'closed'].includes(t.status)).length;
 const byFirm = Object.entries(valid.reduce((acc, p) => ({...acc, [p.firmName]: (acc[p.firmName] || 0) + p.quantity}), {})).sort((a, b) => b[1] - a[1]);
 const max = Math.max(1, ...byFirm.map(f => f[1]));
 const codes = catalog.filter(f => f.code).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
 const iconFor = type => ({signed_up: ['spark', ''], purchase_logged: ['wallet', ''], purchase_verified: ['shield', ''], purchase_rejected: ['alert', 'red'], ticket_opened: ['support', 'violet'], ticket_replied: ['support', 'violet'], ticket_closed: ['check', '']})[type] || ['clock', 'amber'];
 return (
  <div class="view">
   <Topbar eyebrow="DASHBOARD" title={`Hi ${(profile.name || 'there').split(' ')[0]} 👋`} subtitle="Your funded accounts, verification status and support in one place.">
    <button class="btn btn-primary" onClick={() => openEditor({})}><Icon name="plus" />Add account</button>
   </Topbar>
   {!purchases.length && (
    <div class="card welcome" style={{marginBottom: 18}}>
     <h2>Log the accounts you bought with a FundedFauj code</h2>
     <p class="fine">Add each purchase with its order ID. Once we verify it, we can step in quickly if you ever have a payout or account problem.</p>
     <button class="btn btn-violet" style={{marginTop: 14}} onClick={() => openEditor({})}><Icon name="plus" />Add your first account</button>
    </div>
   )}
   <div class="stats">
    <Stat icon="wallet" label="Accounts logged" value={accounts} hint={`${purchases.length} purchase ${purchases.length === 1 ? 'entry' : 'entries'}`} onClick={() => (location.hash = '#accounts')} />
    <Stat icon="shield" tone="violet" label="Verified" value={verified} hint={purchases.some(p => p.status === 'pending') ? 'Some entries awaiting review' : 'All caught up'} />
    <Stat icon="chart" tone="amber" label="Total spend" value={Object.keys(spend).length ? Object.entries(spend).map(([c, v]) => money(v, c)).join(' + ') : '—'} hint="Across logged accounts" />
    <Stat icon="support" tone="blue" label="Open tickets" value={open} hint={unreadText(tickets)} onClick={() => (location.hash = '#support')} />
   </div>
   <div class="grid grid-2">
    <section class="card"><div class="card-head"><h2>Recent activity</h2><span class="fine"><span class="live-dot" /> Live</span></div>
     {events?.length ? <div class="timeline rail">{events.slice(0, 7).map(e => { const [icon, tone] = iconFor(e.type); return <div key={e.id} class="timeline-item"><span class={'ico ' + tone}><Icon name={icon} /></span><div><p>{e.label}</p><small>{ago(e.at)}</small></div></div>; })}</div> : <p class="fine">Your activity will appear here.</p>}
    </section>
    <div class="grid" style={{alignContent: 'start'}}>
     <section class="card"><div class="card-head"><h2>Your accounts by firm</h2><a href="#accounts">View all</a></div>
      {byFirm.length ? <div class="bar-list">{byFirm.map(([name, n]) => <div key={name} class="bar-row"><div><span>{name}</span><strong>{n}</strong></div><div class="bar"><span style={{width: (n / max) * 100 + '%'}} /></div></div>)}</div> : <p class="fine">Nothing logged yet.</p>}
     </section>
     <section class="card"><div class="card-head"><h2>FundedFauj promo codes</h2><a href="/#rankings">Best picks</a></div>
      {codes.length ? <div class="list">{codes.map(f => <CodeRow key={f.id} firm={f} />)}</div> : <p class="fine">No active codes right now.</p>}
     </section>
    </div>
   </div>
  </div>
 );
}
const unreadText = tickets => { const n = tickets.filter(t => t.userUnread).length; return n ? `${n} new ${n === 1 ? 'reply' : 'replies'}` : 'No new replies'; };
function CodeRow({firm}) {
 const copy = async () => { try { await navigator.clipboard.writeText(firm.code); toast(`Copied ${firm.code}`); } catch { toast('Copy failed — select the code manually.', 'error'); } };
 return <div class="code-card"><FirmLogo id={firm.id} name={firm.name} /><div class="grow"><strong>{firm.name}</strong><small>{firm.offer || 'Use at checkout'}</small></div><button class="btn btn-ghost btn-sm" onClick={copy}><Icon name="copy" /><span class="code">{firm.code}</span></button></div>;
}

// ---------- accounts ----------
function Accounts({purchases, openEditor, uid, profile}) {
 const [filter, setFilter] = useState('all');
 if (purchases === undefined) return <div class="view"><Skeleton rows={3} height={120} /></div>;
 const rows = purchases.filter(p => filter === 'all' || p.status === filter);
 const remove = async p => {
  if (!await confirm(`Delete the ${p.firmName} entry? This can’t be undone.`, {confirmText: 'Delete', danger: true})) return;
  try { await deleteDoc(doc(db, 'purchases', p.id)); logEvent(uid, 'purchase_deleted', `Deleted ${p.firmName} entry`, p.id); toast('Entry deleted.'); } catch (e) { fail(e); }
 };
 return (
  <div class="view">
   <Topbar eyebrow="MY ACCOUNTS" title="Funded accounts you bought" subtitle="Each entry is checked by the FundedFauj team against the firm’s records.">
    <button class="btn btn-primary" onClick={() => openEditor({})}><Icon name="plus" />Add account</button>
   </Topbar>
   <div class="toolbar"><Segmented value={filter} onChange={setFilter} label="Filter by status" options={[['all', 'All'], ['pending', 'Pending'], ['verified', 'Verified'], ['rejected', 'Rejected']]} /></div>
   {!rows.length ? <Empty icon="wallet" title={purchases.length ? 'Nothing here' : 'No accounts yet'} text={purchases.length ? 'No entries with this status.' : 'Add the funded accounts you bought with a FundedFauj code.'}>{!purchases.length && <button class="btn btn-primary" onClick={() => openEditor({})}><Icon name="plus" />Add account</button>}</Empty> : (
    <div class="grid grid-2">{rows.map(p => (
     <article key={p.id} class="purchase-card card">
      <div class="card-head" style={{marginBottom: 10}}><div style={{display: 'flex', gap: 12, alignItems: 'center'}}><FirmLogo id={p.firmId} name={p.firmName} /><div><h2>{p.firmName}{p.accountSize != null ? ' · ' + size(p.accountSize) : ''}</h2><small class="fine">{label(p.accountType)}{p.plan ? ' · ' + p.plan : ''} · ×{p.quantity}</small></div></div><Chip status={p.status} /></div>
      <div class="kv">
       <div><span>Bought on</span><strong>{date(p.purchasedAt)}</strong></div>
       <div><span>Checkout email</span><strong>{p.buyerEmail}</strong></div>
       {p.orderId && <div><span>Order ID</span><strong class="code">{p.orderId}</strong></div>}
       {p.promoCode && <div><span>Promo code</span><strong class="code">{p.promoCode}</strong></div>}
       <div><span>Price paid</span><strong>{money(p.price, p.currency)}</strong></div>
      </div>
      {p.adminNote && <p class="note" style={{marginTop: 12}}><Icon name="shield" /> {p.adminNote}</p>}
      <div class="account-actions" style={{marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap'}}>
       {p.status === 'pending' && <button class="btn btn-ghost btn-sm" onClick={() => openEditor({purchase: p})}><Icon name="edit" />Edit</button>}
       {p.status === 'pending' && <button class="btn btn-ghost btn-sm" onClick={() => remove(p)}><Icon name="trash" />Delete</button>}
       <a class="btn btn-ghost btn-sm" href={'#support/new/' + p.id}><Icon name="support" />Get help</a>
      </div>
     </article>
    ))}</div>
   )}
  </div>
 );
}

// ---------- add / edit purchase (3 steps) ----------
const emptyForm = (profile, user) => ({firmId: '', firmName: '', accountType: 'instant', plan: '', accountSize: '', quantity: 1, buyerName: profile?.name || user.displayName || '', buyerEmail: user.email, orderId: '', promoCode: '', price: '', currency: 'USD', purchasedAt: isoDay(new Date()), loginId: '', notes: ''});
function PurchaseEditor({state, onClose, catalog, profile, user, uid}) {
 const [form, setForm] = useState(null);
 const [step, setStep] = useState(0);
 const [error, setError] = useState('');
 const [busy, setBusy] = useState(false);
 useEffect(() => {
  if (!state) return;
  setStep(0); setError('');
  if (state.purchase) {
   const p = state.purchase;
   setForm({...emptyForm(profile, user), ...p, accountSize: p.accountSize ?? '', price: p.price ?? '', purchasedAt: isoDay(p.purchasedAt), firmId: catalog.some(f => f.id === p.firmId) ? p.firmId : 'other'});
  } else {
   const firm = catalog.find(f => f.id === state.firmId);
   setForm({...emptyForm(profile, user), firmId: state.firmId || '', promoCode: firm?.code || ''});
  }
 }, [state]);
 if (!state || !form) return null;
 const set = (key, value) => setForm(f => {
  const next = {...f, [key]: value};
  if (key === 'firmId') { const firm = catalog.find(c => c.id === value); if (firm?.code && (!f.promoCode || catalog.some(c => c.code === f.promoCode))) next.promoCode = firm.code; }
  return next;
 });
 const firms = [...catalog].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
 const checks = [
  () => (!form.firmId ? 'Choose the prop firm.' : form.firmId === 'other' && !form.firmName.trim() ? 'Enter the firm name.' : !(form.quantity >= 1 && form.quantity <= 1000 && Number.isInteger(Number(form.quantity))) ? 'Number of accounts must be 1–1000.' : ''),
  () => (!form.buyerName.trim() ? 'Enter the name used at checkout.' : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.buyerEmail) ? 'Enter a valid checkout email.' : !form.purchasedAt ? 'Enter the purchase date.' : form.purchasedAt > isoDay(new Date()) ? 'Purchase date can’t be in the future.' : ''),
  () => ''
 ];
 const next = () => { const message = checks[step](); setError(message); if (!message) setStep(step + 1); };
 const save = async () => {
  const message = checks[0]() || checks[1]();
  if (message) { setError(message); return; }
  setBusy(true);
  const firm = catalog.find(f => f.id === form.firmId);
  const num = v => (v === '' || v == null ? null : Number(v));
  const data = {
   firmId: form.firmId, firmName: (firm?.name || form.firmName).trim().slice(0, 120), plan: form.plan.trim(), accountType: form.accountType,
   accountSize: num(form.accountSize), quantity: Number(form.quantity), buyerName: form.buyerName.trim(), buyerEmail: form.buyerEmail.trim(),
   orderId: form.orderId.trim(), loginId: form.loginId.trim(), promoCode: form.promoCode.trim().toUpperCase(), price: num(form.price), currency: form.currency,
   purchasedAt: Timestamp.fromDate(new Date(form.purchasedAt + 'T12:00:00')), notes: form.notes.trim(), userName: (profile?.name || '').slice(0, 100), userEmail: user.email,
   updatedAt: serverTimestamp()
  };
  try {
   const batch = writeBatch(db);
   if (state.purchase) {
    batch.update(doc(db, 'purchases', state.purchase.id), data);
   } else {
    const ref = doc(collection(db, 'purchases'));
    batch.set(ref, {...data, uid, status: 'pending', adminNote: '', createdAt: serverTimestamp()});
    batch.set(doc(collection(db, 'events')), {uid, type: 'purchase_logged', actor: 'trader', label: `Logged ${data.firmName} ×${data.quantity}`, ref: ref.id, at: serverTimestamp()});
   }
   if (!profile.onboarded) batch.update(doc(db, 'users', uid), {onboarded: true});
   await batch.commit();
   toast(state.purchase ? 'Changes saved.' : 'Account added — we’ll review it soon.');
   onClose();
   if (!state.purchase) location.hash = '#accounts';
  } catch (e) { setError(e.code?.includes('permission') ? 'Some details look invalid. Please check the fields.' : e.message); }
  setBusy(false);
 };
 const id = k => 'pf-' + k;
 return (
  <Drawer open title={state.purchase ? 'Edit account' : 'Add a purchased account'} subtitle={['The account', 'Checkout details', 'Extra details & review'][step]} onClose={onClose}
   footer={<><span class="form-error" role="alert">{error}</span>{step > 0 && <button class="btn btn-ghost" onClick={() => { setError(''); setStep(step - 1); }}>Back</button>}{step < 2 ? <button class="btn btn-primary" onClick={next}>Next<Icon name="arrow" /></button> : <button class="btn btn-primary" disabled={busy} onClick={save}><Icon name="check" />{state.purchase ? 'Save changes' : 'Add account'}</button>}</>}>
   <div class="steps" aria-hidden="true">{[0, 1, 2].map(i => <span key={i} class={i <= step ? 'done' : ''} />)}</div>
   {step === 0 && <div class="form-grid">
    <Field label="Prop firm" span id={id('firm')}><select class="input" id={id('firm')} value={form.firmId} onChange={e => set('firmId', e.currentTarget.value)}><option value="">Choose a firm…</option>{firms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}<option value="other">Other firm</option></select></Field>
    {form.firmId === 'other' && <Field label="Firm name" span id={id('fname')}><input class="input" id={id('fname')} maxLength={120} value={form.firmName} onInput={e => set('firmName', e.currentTarget.value)} /></Field>}
    <Field label="Account type" id={id('type')}><select class="input" id={id('type')} value={form.accountType} onChange={e => set('accountType', e.currentTarget.value)}><option value="instant">Instant funding</option><option value="evaluation">Evaluation / challenge</option><option value="other">Other</option></select></Field>
    <Field label="Plan name" hint="Optional" id={id('plan')}><input class="input" id={id('plan')} maxLength={120} placeholder="e.g. Instant Pro" value={form.plan} onInput={e => set('plan', e.currentTarget.value)} /></Field>
    <Field label="Account size (USD)" hint="Optional" id={id('size')}><input class="input" id={id('size')} type="number" min="0" step="1000" placeholder="100000" value={form.accountSize} onInput={e => set('accountSize', e.currentTarget.value)} /></Field>
    <Field label="Number of accounts" hint="Bought 100 at once? Enter 100." id={id('qty')}><input class="input" id={id('qty')} type="number" min="1" max="1000" value={form.quantity} onInput={e => set('quantity', e.currentTarget.value)} /></Field>
   </div>}
   {step === 1 && <div class="form-grid">
    <Field label="Name used at checkout" id={id('bn')}><input class="input" id={id('bn')} maxLength={120} value={form.buyerName} onInput={e => set('buyerName', e.currentTarget.value)} /></Field>
    <Field label="Email used at checkout" id={id('be')}><input class="input" id={id('be')} type="email" maxLength={254} value={form.buyerEmail} onInput={e => set('buyerEmail', e.currentTarget.value)} /></Field>
    <Field label="Order ID" hint="From the firm’s confirmation email" id={id('oid')}><input class="input" id={id('oid')} maxLength={120} value={form.orderId} onInput={e => set('orderId', e.currentTarget.value)} /></Field>
    <Field label="Promo code used" id={id('code')}><input class="input" id={id('code')} maxLength={40} style={{textTransform: 'uppercase'}} value={form.promoCode} onInput={e => set('promoCode', e.currentTarget.value)} /></Field>
    <Field label="Price paid" hint="Optional" id={id('price')}><div class="input-group" style={{display: 'flex', gap: 8}}><input class="input" id={id('price')} type="number" min="0" step="0.01" value={form.price} onInput={e => set('price', e.currentTarget.value)} /><select class="input" style={{width: 96}} value={form.currency} onChange={e => set('currency', e.currentTarget.value)} aria-label="Currency"><option>USD</option><option>INR</option></select></div></Field>
    <Field label="Purchase date" id={id('date')}><input class="input" id={id('date')} type="date" max={isoDay(new Date())} min="2020-01-01" value={form.purchasedAt} onInput={e => set('purchasedAt', e.currentTarget.value)} /></Field>
   </div>}
   {step === 2 && <div class="form-grid">
    <Field label="Trading account login ID" hint="Optional. Never enter your trading password." span id={id('login')}><input class="input" id={id('login')} maxLength={120} autocomplete="off" value={form.loginId} onInput={e => set('loginId', e.currentTarget.value)} /></Field>
    <Field label="Notes" hint="Optional" span id={id('notes')}><textarea class="input" id={id('notes')} maxLength={1000} rows={3} value={form.notes} onInput={e => set('notes', e.currentTarget.value)} /></Field>
    <div class="span-2 card" style={{padding: 16}}>
     <div class="kv">
      <div><span>Firm</span><strong>{catalog.find(f => f.id === form.firmId)?.name || form.firmName}</strong></div>
      <div><span>Account</span><strong>{label(form.accountType)}{form.accountSize ? ' · ' + size(Number(form.accountSize)) : ''} × {form.quantity}</strong></div>
      <div><span>Checkout</span><strong>{form.buyerName} · {form.buyerEmail}</strong></div>
      <div><span>Code · Price</span><strong>{form.promoCode.toUpperCase() || '—'} · {money(form.price === '' ? null : Number(form.price), form.currency)}</strong></div>
      <div><span>Date</span><strong>{date(form.purchasedAt)}</strong></div>
     </div>
    </div>
   </div>}
  </Drawer>
 );
}

// ---------- support ----------
function Support({tickets}) {
 const [filter, setFilter] = useState('active');
 if (tickets === undefined) return <div class="view"><Skeleton rows={4} height={64} /></div>;
 const rows = tickets.filter(t => filter === 'all' || (filter === 'active' ? !['resolved', 'closed'].includes(t.status) : ['resolved', 'closed'].includes(t.status)));
 return (
  <div class="view">
   <Topbar eyebrow="SUPPORT" title="Your tickets" subtitle="Payout delays, account access, discounts — we follow up with the firm for you.">
    <a class="btn btn-primary" href="#support/new"><Icon name="plus" />New ticket</a>
   </Topbar>
   <div class="toolbar"><Segmented value={filter} onChange={setFilter} options={[['active', 'Active'], ['done', 'Resolved'], ['all', 'All']]} label="Filter tickets" /></div>
   {rows.length ? <div class="list">{rows.map(t => (
    <a key={t.id} class="ticket-row" href={'#support/' + t.id}><span class={'dot ' + (t.userUnread ? '' : 'read')} /><div class="body"><h3>{t.subject}</h3><div class="meta"><span>{label(t.category)}</span>{t.purchaseLabel && <span>{t.purchaseLabel}</span>}<span>Updated {ago(t.updatedAt)}</span></div></div><Chip status={t.status} /></a>
   ))}</div> : <Empty icon="support" title="No tickets here" text="If something goes wrong with an account you bought through us, open a ticket and we’ll take it up with the firm."><a class="btn btn-primary" href="#support/new">Open a ticket</a></Empty>}
  </div>
 );
}

function NewTicket({purchases, uid, profile, user, presetPurchase}) {
 const [form, setForm] = useState({category: presetPurchase ? 'payout' : '', purchaseId: presetPurchase || '', subject: '', body: ''});
 const [error, setError] = useState('');
 const [busy, setBusy] = useState(false);
 const set = (k, v) => setForm(f => ({...f, [k]: v}));
 const submit = async event => {
  event.preventDefault();
  if (!form.category) return setError('Choose a category.');
  if (form.subject.trim().length < 3) return setError('Add a short subject.');
  if (!form.body.trim()) return setError('Describe the problem.');
  setBusy(true);
  const purchase = purchases?.find(p => p.id === form.purchaseId);
  try {
   const batch = writeBatch(db);
   const ref = doc(collection(db, 'tickets'));
   batch.set(ref, {uid, userName: (profile.name || '').slice(0, 100), userEmail: user.email, purchaseId: purchase?.id || null,
    purchaseLabel: purchase ? `${purchase.firmName} ×${purchase.quantity}`.slice(0, 160) : '', category: form.category, subject: form.subject.trim().slice(0, 140),
    status: 'open', priority: 'normal', assignee: '', lastReplyBy: 'trader', userUnread: false, adminUnread: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp()});
   batch.set(doc(collection(db, 'tickets', ref.id, 'messages')), {author: 'trader', authorName: (profile.name || '').slice(0, 100), body: form.body.trim().slice(0, 4000), createdAt: serverTimestamp()});
   batch.set(doc(collection(db, 'events')), {uid, type: 'ticket_opened', actor: 'trader', label: `Opened ticket: ${form.subject.trim().slice(0, 120)}`, ref: ref.id, at: serverTimestamp()});
   await batch.commit();
   toast('Ticket sent. We’ll reply here.');
   location.hash = '#support/' + ref.id;
  } catch (e) { setError(e.message); setBusy(false); }
 };
 return (
  <div class="view">
   <Topbar eyebrow="SUPPORT" title="Open a ticket" subtitle="The more detail you share (order ID, dates, screenshots described in words), the faster we can help."><a class="btn btn-ghost" href="#support"><Icon name="back" />Back</a></Topbar>
   <form class="card form-grid" onSubmit={submit} style={{maxWidth: 760}}>
    <Field label="What is it about?" span><div class="pill-select">{ticketCategories.map(c => <label key={c}><input type="radio" name="cat" checked={form.category === c} onChange={() => set('category', c)} />{label(c)}</label>)}</div></Field>
    <Field label="Which account?" hint="Optional" span id="nt-p"><select class="input" id="nt-p" value={form.purchaseId} onChange={e => set('purchaseId', e.currentTarget.value)}><option value="">Not about a specific account</option>{(purchases || []).map(p => <option key={p.id} value={p.id}>{p.firmName}{p.accountSize ? ' · ' + size(p.accountSize) : ''} ×{p.quantity} — {date(p.purchasedAt)}</option>)}</select></Field>
    <Field label="Subject" span id="nt-s"><input class="input" id="nt-s" maxLength={140} value={form.subject} onInput={e => set('subject', e.currentTarget.value)} placeholder="e.g. Payout pending for 10 days" /></Field>
    <Field label="Message" span id="nt-b"><textarea class="input" id="nt-b" rows={6} maxLength={4000} value={form.body} onInput={e => set('body', e.currentTarget.value)} /></Field>
    <div class="span-2" style={{display: 'flex', gap: 12, alignItems: 'center'}}><button class="btn btn-primary" disabled={busy}><Icon name="arrow" />Send ticket</button><span class="form-error" role="alert">{error}</span></div>
   </form>
  </div>
 );
}

function Thread(props) {
 const route = useRoute('support');
 return props.id === 'new' ? <NewTicket {...props} presetPurchase={route[2]} /> : <TicketView key={props.id} {...props} />;
}

function TicketView({id, tickets, uid, profile}) {
 const ticket = tickets?.find(t => t.id === id);
 const messages = useLive((set, err) => live(query(collection(db, 'tickets', id, 'messages'), orderBy('createdAt', 'asc')), set, err), [id]);
 const [body, setBody] = useState('');
 const [busy, setBusy] = useState(false);
 useEffect(() => { if (ticket?.userUnread) updateDoc(doc(db, 'tickets', id), {userUnread: false}).catch(() => {}); }, [ticket?.userUnread]);
 if (tickets === undefined) return <div class="view"><Skeleton rows={3} /></div>;
 if (!ticket) return <div class="view"><Empty icon="support" title="Ticket not found"><a class="btn btn-ghost" href="#support">Back to support</a></Empty></div>;
 const reply = async event => {
  event.preventDefault();
  if (!body.trim()) return;
  setBusy(true);
  try {
   const batch = writeBatch(db);
   batch.set(doc(collection(db, 'tickets', id, 'messages')), {author: 'trader', authorName: (profile.name || '').slice(0, 100), body: body.trim().slice(0, 4000), createdAt: serverTimestamp()});
   batch.update(doc(db, 'tickets', id), {status: ['resolved', 'closed', 'awaiting_trader'].includes(ticket.status) ? 'open' : ticket.status, lastReplyBy: 'trader', adminUnread: true, userUnread: false, updatedAt: serverTimestamp()});
   batch.set(doc(collection(db, 'events')), {uid, type: 'ticket_replied', actor: 'trader', label: `Replied on: ${ticket.subject.slice(0, 120)}`, ref: id, at: serverTimestamp()});
   await batch.commit();
   setBody('');
  } catch (e) { fail(e); }
  setBusy(false);
 };
 const close = async () => {
  if (!await confirm('Close this ticket? You can reopen it by replying.', {confirmText: 'Close ticket'})) return;
  try { await updateDoc(doc(db, 'tickets', id), {status: 'closed', updatedAt: serverTimestamp()}); logEvent(uid, 'ticket_closed', `Closed ticket: ${ticket.subject.slice(0, 120)}`, id); toast('Ticket closed.'); } catch (e) { fail(e); }
 };
 return (
  <div class="view">
   <Topbar eyebrow={label(ticket.category).toUpperCase()} title={ticket.subject} subtitle={ticket.purchaseLabel || 'General question'}>
    <a class="btn btn-ghost" href="#support"><Icon name="back" />All tickets</a>
    {!['closed'].includes(ticket.status) && <button class="btn btn-ghost" onClick={close}><Icon name="check" />Close</button>}
   </Topbar>
   <div class="ticket-layout">
    <div>
     <div class="thread">{messages === undefined ? <Skeleton rows={2} /> : messages.map(m => (
      <div key={m.id} class={'bubble ' + (m.author === 'trader' ? 'mine' : 'theirs')}><div class="who">{m.author === 'trader' ? 'You' : '✦ FundedFauj support'} · {dateTime(m.createdAt)}</div>{m.body}</div>
     ))}</div>
     <form class="composer" onSubmit={reply}>
      <textarea class="input" rows={3} maxLength={4000} placeholder={ticket.status === 'closed' ? 'Reply to reopen this ticket…' : 'Write a reply…'} value={body} onInput={e => setBody(e.currentTarget.value)} />
      <div class="composer-row"><span class="fine"><span class="live-dot" /> Replies appear instantly</span><button class="btn btn-primary" disabled={busy || !body.trim()}><Icon name="arrow" />Send</button></div>
     </form>
    </div>
    <aside class="card"><div class="kv">
     <div><span>Status</span><strong><Chip status={ticket.status} /></strong></div>
     <div><span>Opened</span><strong>{date(ticket.createdAt)}</strong></div>
     <div><span>Last update</span><strong>{ago(ticket.updatedAt)}</strong></div>
     <div><span>Ticket ID</span><strong class="code">{id.slice(0, 8)}</strong></div>
    </div></aside>
   </div>
  </div>
 );
}

// ---------- profile ----------
function Profile({profile, user, uid}) {
 const [form, setForm] = useState({name: profile.name || '', phone: profile.phone || '', country: profile.country || ''});
 const [busy, setBusy] = useState(false);
 const save = async event => {
  event.preventDefault();
  if (form.phone && !/^[+0-9 ()-]{6,30}$/.test(form.phone)) return toast('Enter a valid phone number.', 'error');
  setBusy(true);
  try { await updateDoc(doc(db, 'users', uid), {name: form.name.trim().slice(0, 100), phone: form.phone.trim(), country: form.country.trim().slice(0, 60)}); logEvent(uid, 'profile_updated', 'Updated profile'); toast('Profile saved.'); } catch (e) { fail(e); }
  setBusy(false);
 };
 return (
  <div class="view">
   <Topbar eyebrow="PROFILE" title="Your details" subtitle="Helps our team reach you quickly about your accounts." />
   <form class="card form-grid" style={{maxWidth: 720}} onSubmit={save}>
    <Field label="Full name" id="pr-n"><input class="input" id="pr-n" maxLength={100} value={form.name} onInput={e => setForm({...form, name: e.currentTarget.value})} /></Field>
    <Field label="Google email" id="pr-e"><input class="input" id="pr-e" value={user.email} disabled /></Field>
    <Field label="WhatsApp / phone" hint="Include country code, e.g. +91 98765 43210" id="pr-p"><input class="input" id="pr-p" maxLength={30} value={form.phone} onInput={e => setForm({...form, phone: e.currentTarget.value})} /></Field>
    <Field label="Country" id="pr-c"><input class="input" id="pr-c" maxLength={60} value={form.country} onInput={e => setForm({...form, country: e.currentTarget.value})} placeholder="India" /></Field>
    <div class="span-2" style={{display: 'flex', gap: 10, flexWrap: 'wrap'}}><button class="btn btn-primary" disabled={busy}><Icon name="check" />Save</button><button type="button" class="btn btn-ghost" onClick={async () => { await signOut(); location.href = '/'; }}><Icon name="logout" />Sign out</button></div>
    <p class="fine span-2">Member since {date(profile.createdAt)}. We never ask for trading passwords.</p>
   </form>
  </div>
 );
}

render(<App />, document.getElementById('root'));
