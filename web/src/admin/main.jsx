import '../styles/app.css';
import {render} from 'preact';
import {useEffect, useMemo, useRef, useState} from 'preact/hooks';
import {authUser, signInWithGoogle, signOut, adminRole} from '../shared/session.js';
import {Shell, Icon, Avatar, Chip, fail, useRoute} from '../shared/ui.jsx';
import {label} from '../shared/format.js';
import {startStore, me, users, purchases, tickets, unreadTickets, pendingPurchases} from './store.js';
import {Dashboard, Users, UserDetail, Purchases, FundedAccounts, Tickets} from './pages.jsx';
import {Popups, Promos, Catalog, Leads, Team} from './content.jsx';

function Gate() {
 const user = authUser.value;
 const [role, setRole] = useState(undefined);
 useEffect(() => {
  if (!user) { setRole(user === null ? null : undefined); return; }
  adminRole(user).then(r => {
   setRole(r);
   if (r) { me.value = {email: user.email, role: r, name: user.displayName || ''}; startStore(); }
  });
 }, [user]);
 if (user === undefined || (user && role === undefined)) return <div class="page-loading"><span class="spinner" /></div>;
 if (!user) return (
  <div class="admin-denied"><div class="card">
   <img src="/img/brand.svg" alt="FundedFauj" height="34" style={{marginBottom: 16}} />
   <h2 style={{marginBottom: 8}}>Admin panel</h2>
   <p class="fine" style={{marginBottom: 20}}>Sign in with the Google account your team owner approved.</p>
   <button class="btn btn-google btn-block" onClick={() => signInWithGoogle().catch(fail)}><Icon name="google" />Continue with Google</button>
   <p class="fine" style={{marginTop: 16}}><a href="/">← Back to FundedFauj</a></p>
  </div></div>
 );
 if (!role) return (
  <div class="admin-denied"><div class="card">
   <Avatar url={user.photoURL} name={user.displayName} size={56} />
   <h2 style={{margin: '14px 0 8px'}}>No admin access</h2>
   <p class="fine">{user.email} isn’t on the admin team. Ask the owner to add you under Team.</p>
   <div style={{display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18}}><a class="btn btn-ghost" href="/app">Open trader dashboard</a><button class="btn btn-ghost" onClick={signOut}>Use another account</button></div>
  </div></div>
 );
 return <AdminApp user={user} />;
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
  {id: 'users', label: 'Users', icon: 'users', badge: null},
  {id: 'purchases', label: 'Purchases', icon: 'wallet', badge: pendingPurchases.value || null},
  {id: 'tickets', label: 'Tickets', icon: 'inbox', badge: unreadTickets.value || null},
  {id: 'leads', label: 'Email leads', icon: 'mail'},
  {section: 'MARKETING'},
  {id: 'popups', label: 'Pop-ups', icon: 'megaphone'},
  {id: 'promos', label: 'Promo codes', icon: 'tag'},
  {id: 'catalog', label: 'Best picks', icon: 'catalog'},
  {section: 'SETTINGS'},
  {id: 'team', label: 'Team', icon: 'shield'}
 ];
 const [page, param] = route;
 const view = {
  dashboard: <Dashboard />, accounts: <FundedAccounts />, users: param && param !== 'bought' ? <UserDetail id={param} /> : <Users param={param} />,
  purchases: <Purchases param={param} />, tickets: <Tickets param={param} />, leads: <Leads />, popups: <Popups />, promos: <Promos />, catalog: <Catalog />, team: <Team />
 }[page] || <Dashboard />;
 return (
  <Shell brandTag="ADMIN" nav={nav} active={page} user={user} onSignOut={async () => { await signOut(); location.href = '/'; }}
   extraTop={<button class="search-trigger" onClick={() => setPalette(true)}><Icon name="search" />Search<kbd>Ctrl K</kbd></button>}
   extraFoot={<a class="btn btn-ghost btn-sm btn-block" href="/" target="_blank" rel="noopener"><Icon name="arrow" />View website</a>}>
   {view}
   {palette && <Palette onClose={() => setPalette(false)} nav={nav.filter(n => n.id)} />}
  </Shell>
 );
}
const titles = {dashboard: 'Dashboard', accounts: 'Funded accounts', users: 'Users', purchases: 'Purchases', tickets: 'Tickets', leads: 'Leads', popups: 'Pop-ups', promos: 'Promo codes', catalog: 'Best picks', team: 'Team'};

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
