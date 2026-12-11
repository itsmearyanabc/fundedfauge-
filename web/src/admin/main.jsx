import '../styles/app.css';
import {render} from 'preact';
import {useEffect, useMemo, useRef, useState} from 'preact/hooks';
import {authUser, signOut, adminRole, signInAdmin, isAdminSession, isTraderSession, adminIdOf} from '../shared/session.js';
import {Shell, Icon, Avatar, Chip, fail, useRoute} from '../shared/ui.jsx';
import {label} from '../shared/format.js';
import {startStore, me, users, purchases, tickets, unreadTickets, pendingPurchases, pendingPayouts} from './store.js';
import {Dashboard, Users, UserDetail, Purchases, FundedAccounts, Tickets} from './pages.jsx';
import {Popups, Promos, Catalog, Members, Settings, Team} from './content.jsx';
import {Rulebooks, MemberPayouts, FirmWatch} from './members-area.jsx';
import {Giveaway} from './giveaway.jsx';

function Gate() {
 const user = authUser.value;
 const [role, setRole] = useState(undefined);
 useEffect(() => {
  if (!user) { setRole(user === null ? null : undefined); return; }
  adminRole(user).then(r => {
   setRole(r);
   if (r) { me.value = {email: user.email, id: adminIdOf(user.email), role: r, name: user.displayName || adminIdOf(user.email)}; startStore(); }
  });
 }, [user]);
 if (user === undefined || (user && role === undefined)) return <div class="page-loading"><span class="spinner" /></div>;
 if (user && role) return <AdminApp user={user} />;
 // Admin ID removed from the team while signed in.
 if (user && isAdminSession(user)) return (
  <div class="admin-denied"><div class="card">
   <h2 style={{margin: '0 0 8px'}}>Access removed</h2>
   <p class="fine">The admin ID “{adminIdOf(user.email)}” is no longer on the team.</p>
   <button class="btn btn-ghost" style={{marginTop: 18}} onClick={signOut}>Sign out</button>
  </div></div>
 );
 return <AdminLogin trader={user && isTraderSession(user) ? user : null} />;
}

// Client-side lockout on top of Firebase Auth's own server-side throttling of failed sign-ins.
const LOCK_KEY = 'ff-admin-lock';
const readLock = () => { try { return JSON.parse(localStorage.getItem(LOCK_KEY)) || {fails: 0, until: 0}; } catch { return {fails: 0, until: 0}; } };
const writeLock = v => { try { localStorage.setItem(LOCK_KEY, JSON.stringify(v)); } catch {} };

function AdminLogin({trader}) {
 const [id, setId] = useState('');
 const [password, setPassword] = useState('');
 const [show, setShow] = useState(false);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState('');
 const [now, setNow] = useState(Date.now());
 const lock = readLock();
 const locked = lock.until > now;
 useEffect(() => { if (!locked) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [locked]);
 const submit = async event => {
  event.preventDefault();
  if (locked || busy) return;
  if (!id.trim() || !password) return setError('Enter your admin ID and password.');
  setBusy(true); setError('');
  try {
   if (trader) await signOut();
   await signInAdmin(id, password);
   writeLock({fails: 0, until: 0});
  } catch (e) {
   const fails = readLock().fails + 1;
   // 5 wrong tries → wait 1 min, then 2, 4, 8… up to 30 min.
   const until = fails >= 5 ? Date.now() + Math.min(30, 2 ** (fails - 5)) * 60000 : 0;
   writeLock({fails, until});
   setNow(Date.now());
   setPassword('');
   setError(e.code === 'auth/too-many-requests' ? 'Too many attempts. Sign-in is temporarily blocked — try again later.'
    : e.code === 'auth/network-request-failed' ? 'No connection. Check your internet and try again.'
    : until ? 'Wrong admin ID or password.' : `Wrong admin ID or password. ${5 - fails} ${5 - fails === 1 ? 'try' : 'tries'} left before a pause.`);
  }
  setBusy(false);
 };
 const wait = Math.max(0, Math.ceil((lock.until - now) / 1000));
 return (
  <div class="admin-denied"><form class="card admin-login" onSubmit={submit} noValidate>
   <span class="ff-lockup" style={{marginBottom: 16}} aria-label="FundedFauj"><img src="/img/fauj-icon.svg" alt="" width="34" height="34" /><span>FUNDED<b>FAUJ</b></span></span>
   <h2 style={{marginBottom: 6}}>Admin panel</h2>
   <p class="fine" style={{marginBottom: 20}}>Sign in with your admin ID and password.</p>
   {trader && <p class="note" style={{marginBottom: 16, textAlign: 'left'}}>You’re signed in as trader {trader.email}. Signing in here will sign that account out.</p>}
   <label class="field" style={{textAlign: 'left'}}><span>Admin ID</span>
    <input class="input" aria-label="Admin ID" name="username" autoComplete="username" autoCapitalize="none" spellcheck={false} maxLength={40} value={id} onInput={e => setId(e.currentTarget.value)} disabled={locked} autoFocus />
   </label>
   <label class="field" style={{textAlign: 'left', marginTop: 12}}><span>Password</span>
    <div style={{position: 'relative'}}>
     <input class="input" type={show ? 'text' : 'password'} name="password" aria-label="Password" autoComplete="current-password" maxLength={128} value={password} onInput={e => setPassword(e.currentTarget.value)} disabled={locked} style={{paddingRight: 64}} />
     <button type="button" class="link" onClick={() => setShow(v => !v)} style={{position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)'}}>{show ? 'Hide' : 'Show'}</button>
    </div>
   </label>
   {error && <p role="alert" class="form-error" style={{marginTop: 12, color: '#ff9aa8', textAlign: 'left', fontSize: 14}}>{error}</p>}
   {locked && <p role="status" class="fine" style={{marginTop: 12}}>Too many wrong attempts. Try again in {wait >= 60 ? Math.ceil(wait / 60) + ' min' : wait + ' s'}.</p>}
   <button class="btn btn-primary btn-block" style={{marginTop: 18}} disabled={busy || locked}>{busy ? <span class="spinner" /> : <Icon name="shield" />}Sign in</button>
   <p class="fine" style={{marginTop: 16}}><a href="/">← Back to FundedFauj</a></p>
  </form></div>
 );
}

function AdminApp({user}) {
 const route = useRoute('dashboard');
 const [palette, setPalette] = useState(false);
 useEffect(() => {
  const onKey = e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(p => !p); } };
  addEventListener('keydown', onKey);
  return () => removeEventListener('keydown', onKey);
 }, []);
 useEffect(() => { document.title = (titles[route[0]] || 'Admin') + ' | FundedFauj admin'; }, [route[0]]);
 const nav = [
  {section: 'ANALYTICS'},
  {id: 'dashboard', label: 'Dashboard', icon: 'dashboard'},
  {id: 'accounts', label: 'Funded accounts', icon: 'layers'},
  {section: 'PEOPLE'},
  {id: 'members', label: 'Members', icon: 'users'},
  {id: 'users', label: 'Google accounts', icon: 'user', badge: null},
  {id: 'purchases', label: 'Purchases', icon: 'wallet', badge: pendingPurchases.value || null},
  {id: 'tickets', label: 'Tickets', icon: 'inbox', badge: unreadTickets.value || null},
  {section: 'MEMBERS AREA'},
  {id: 'rulebooks', label: 'Rulebooks', icon: 'file'},
  {id: 'payouts', label: 'Member payouts', icon: 'trend', badge: pendingPayouts.value || null},
  {section: 'MARKETING'},
  {id: 'giveaway', label: 'Giveaway', icon: 'spark'},
  {id: 'firmwatch', label: 'Firm Watch', icon: 'shield'},
  {id: 'popups', label: 'Pop-ups', icon: 'megaphone'},
  {id: 'promos', label: 'Promo codes', icon: 'tag'},
  {id: 'catalog', label: 'Firms & listings', icon: 'catalog'},
  {section: 'SETTINGS'},
  {id: 'settings', label: 'Site settings', icon: 'settings'},
  {id: 'team', label: 'Team', icon: 'shield'}
 ];
 const [page, param] = route;
 const view = {
  dashboard: <Dashboard />, accounts: <FundedAccounts />, users: param && param !== 'bought' ? <UserDetail id={param} /> : <Users param={param} />,
  purchases: <Purchases param={param} />, tickets: <Tickets param={param} />, members: <Members />, leads: <Members />, settings: <Settings />, rulebooks: <Rulebooks />, payouts: <MemberPayouts />, giveaway: <Giveaway />, firmwatch: <FirmWatch />, popups: <Popups />, promos: <Promos />, catalog: <Catalog />, team: <Team />
 }[page] || <Dashboard />;
 return (
  <Shell brandTag="ADMIN" nav={nav} active={page} user={{displayName: me.value?.name, email: `${label(me.value?.role)} · ID ${me.value?.id}`}} onSignOut={async () => { await signOut(); location.href = '/'; }}
   extraTop={<button class="search-trigger" onClick={() => setPalette(true)}><Icon name="search" />Search<kbd>Ctrl K</kbd></button>}
   extraFoot={<a class="btn btn-ghost btn-sm btn-block" href="/" target="_blank" rel="noopener"><Icon name="arrow" />View website</a>}>
   {view}
   {palette && <Palette onClose={() => setPalette(false)} nav={nav.filter(n => n.id)} />}
  </Shell>
 );
}
const titles = {dashboard: 'Dashboard', accounts: 'Funded accounts', users: 'Users', purchases: 'Purchases', tickets: 'Tickets', members: 'Members', leads: 'Members', rulebooks: 'Rulebooks', payouts: 'Member payouts', giveaway: 'Giveaway', firmwatch: 'Firm Watch', settings: 'Site settings', popups: 'Pop-ups', promos: 'Promo codes', catalog: 'Firms & listings', team: 'Team'};

// Ctrl/⌘+K: jump to any page, user, order or ticket.
function Palette({onClose, nav}) {
 const [q, setQ] = useState('');
 const [index, setIndex] = useState(0);
 const input = useRef();
 useEffect(() => input.current?.focus(), []);
 const results = useMemo(() => {
  const s = q.trim().toLowerCase();
  const pages = nav.filter(n => !s || n.label.toLowerCase().includes(s)).map(n => ({href: '#' + n.id, icon: n.icon, text: n.label, hint: 'Page'}));
  if (!s) return pages;
  const match = (...v) => v.some(x => (x || '').toLowerCase().includes(s));
  return [
   ...pages,
   ...(users.value || []).filter(u => match(u.name, u.email, u.phone)).slice(0, 6).map(u => ({href: '#users/' + u.id, icon: 'user', text: u.name || u.email, hint: u.email})),
   ...(purchases.value || []).filter(p => match(p.orderId, p.buyerEmail, p.userName, p.promoCode)).slice(0, 5).map(p => ({href: '#purchases/' + p.id, icon: 'wallet', text: `${p.firmName} ×${p.quantity} — ${p.userName || p.userEmail}`, hint: p.orderId ? '#' + p.orderId : label(p.status)})),
   ...(tickets.value || []).filter(t => match(t.subject, t.userName, t.userEmail)).slice(0, 5).map(t => ({href: '#tickets/' + t.id, icon: 'support', text: t.subject, hint: t.userName || t.userEmail}))
  ];
 }, [q]);
 useEffect(() => setIndex(0), [q]);
 const go = r => { if (r) { location.hash = r.href; onClose(); } };
 return (
  <div class="palette-wrap" onKeyDown={e => {
   if (e.key === 'Escape') onClose();
   if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(i => Math.min(results.length - 1, i + 1)); }
   if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(i => Math.max(0, i - 1)); }
   if (e.key === 'Enter') go(results[index]);
  }}>
   <div class="scrim show" onClick={onClose} />
   <div class="palette" role="dialog" aria-label="Search">
    <input ref={input} value={q} onInput={e => setQ(e.currentTarget.value)} placeholder="Search users, orders, tickets or pages…" aria-label="Search" />
    <ul role="listbox">{results.length ? results.map((r, i) => <li key={r.href}><a href={r.href} aria-selected={i === index} onClick={e => { e.preventDefault(); go(r); }}><Icon name={r.icon} />{r.text}<small>{r.hint}</small></a></li>) : <li class="fine" style={{padding: 14}}>No matches.</li>}</ul>
    <div class="hint-row">↑↓ to move · Enter to open · Esc to close</div>
   </div>
  </div>
 );
}

render(<Gate />, document.getElementById('root'));
