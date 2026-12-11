import {useEffect, useMemo, useState} from 'preact/hooks';
import {collection, doc, query, where, orderBy, limit, onSnapshot, updateDoc, writeBatch, serverTimestamp} from 'firebase/firestore';
import {db} from '../shared/firebase.js';
import {Topbar, Stat, Chip, Empty, Skeleton, Icon, Avatar, FirmLogo, Drawer, Field, Segmented, SearchField, toast, fail, confirm, useLive, useDebounced} from '../shared/ui.jsx';
import {date, dateTime, ago, money, size, label, pct, ms, isoDay, compact, toCsv, download, ticketStatuses, priorities, ticketCategories} from '../shared/format.js';
import {LineChart, BarChart, DonutChart, palette} from './charts.jsx';
import {DataTable} from './table.jsx';
import {TradingProfileCard, MarketingStats} from './members-area.jsx';
import {AffiliateMatch} from './affiliate.jsx';
import {users, purchases, tickets, catalog, leads, people, userById, me, adminEvent, rulebookIds, modelOf, MODELS} from './store.js';

const DAY = 86400000;
const loading = () => <div class="view"><Skeleton rows={4} /></div>;
const live = (q, set, err) => onSnapshot(q, snap => set(snap.docs.map(d => ({id: d.id, ...d.data()}))), err);
const notRejected = p => p.status !== 'rejected';
const sumQty = list => list.reduce((s, p) => s + (p.quantity || 0), 0);
const spendText = list => {
 const by = list.filter(p => p.price != null).reduce((a, p) => ({...a, [p.currency]: (a[p.currency] || 0) + p.price}), {});
 return Object.keys(by).length ? Object.entries(by).map(([c, v]) => money(v, c)).join(' + ') : money(0);
};
const delta = (now, before) => (before ? Math.round(((now - before) / before) * 100) : now ? 100 : 0);

// Buckets rows by day (≤ 90 days) or by week for longer ranges.
function series(rows, field, from, to) {
 const span = to - from;
 const step = span > 92 * DAY ? 7 * DAY : DAY;
 const buckets = [];
 for (let t = from; t <= to; t += step) buckets.push({t, n: 0});
 rows.forEach(r => {
  const t = ms(r[field]);
  if (t < from || t > to + DAY) return;
  const i = Math.min(buckets.length - 1, Math.floor((t - from) / step));
  if (i >= 0) buckets[i].n += typeof r.__weight === 'number' ? r.__weight : 1;
 });
 const fmt = new Intl.DateTimeFormat('en-IN', {day: 'numeric', month: 'short'});
 return {labels: buckets.map(b => fmt.format(b.t)), data: buckets.map(b => b.n)};
}

// =============== DASHBOARD ===============
export function Dashboard() {
 const [range, setRange] = useState('30');
 const u = users.value, p = purchases.value, t = tickets.value;
 if (!u || !p || !t) return loading();
 const now = Date.now();
 const days = range === 'all' ? Math.max(30, Math.ceil((now - Math.min(now, ...u.map(x => ms(x.createdAt) || now))) / DAY) + 1) : Number(range);
 const from = new Date(new Date(now - (days - 1) * DAY).toDateString()).getTime();
 const prevFrom = from - days * DAY;
 const inRange = (x, f) => ms(x[f]) >= from;
 const inPrev = (x, f) => ms(x[f]) >= prevFrom && ms(x[f]) < from;
 const newUsers = u.filter(x => inRange(x, 'createdAt'));
 const buyers = new Set(p.filter(notRejected).map(x => x.uid));
 const rangePurchases = p.filter(x => inRange(x, 'createdAt'));
 const prevPurchases = p.filter(x => inPrev(x, 'createdAt'));
 const verifiedAccounts = sumQty(p.filter(x => x.status === 'verified'));
 const openTickets = t.filter(x => !['resolved', 'closed'].includes(x.status));
 const conversion = pct(buyers.size, u.length);
 const onboarded = u.filter(x => x.onboarded).length;

 const signupSeries = series(u, 'createdAt', from, now);
 const statusSeries = ['verified', 'pending', 'rejected'].map((s, i) => ({label: label(s), color: ['#22E58B', '#E0B84C', '#FF5A5A'][i], data: series(p.filter(x => x.status === s).map(x => ({...x, __weight: x.quantity})), 'createdAt', from, now).data}));
 const firmTotals = Object.entries(p.filter(notRejected).reduce((a, x) => ({...a, [x.firmName]: (a[x.firmName] || 0) + x.quantity}), {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
 const typeTotals = Object.entries(p.filter(notRejected).reduce((a, x) => ({...a, [label(x.accountType)]: (a[label(x.accountType)] || 0) + x.quantity}), {}));
 const codes = Object.entries(p.filter(x => notRejected(x) && x.promoCode).reduce((a, x) => ({...a, [x.promoCode]: (a[x.promoCode] || 0) + x.quantity}), {})).sort((a, b) => b[1] - a[1]).slice(0, 6);
 const funnel = [['Signed up', u.length], ['Finished onboarding', onboarded], ['Logged a purchase', new Set(p.map(x => x.uid)).size], ['Verified buyer', new Set(p.filter(x => x.status === 'verified').map(x => x.uid)).size]];
 const feed = [
  ...u.slice(0, 12).map(x => ({at: x.createdAt, icon: 'user', tone: '', text: <><strong>{x.name || x.email}</strong> signed up</>, href: '#users/' + x.id})),
  ...p.slice(0, 12).map(x => ({at: x.createdAt, icon: 'wallet', tone: 'violet', text: <><strong>{x.userName || x.userEmail}</strong> logged {x.firmName} ×{x.quantity}</>, href: '#purchases/' + x.id})),
  ...t.slice(0, 12).map(x => ({at: x.updatedAt, icon: 'support', tone: 'amber', text: <><strong>{x.userName || x.userEmail}</strong> · {x.subject}</>, href: '#tickets/' + x.id}))
 ].sort((a, b) => ms(b.at) - ms(a.at)).slice(0, 10);

 return (
  <div class="view">
   <Topbar eyebrow="BUSINESS OVERVIEW" title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}${me.value?.name ? ', ' + me.value.name.split(' ')[0] : ''}`} subtitle="Sign-ups, purchases, funded accounts and support — live.">
    <Segmented value={range} onChange={setRange} label="Date range" options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['365', '12 months'], ['all', 'All time']]} />
   </Topbar>
   <div class="stats">
    <Stat icon="users" label="Total users" value={compact(u.length)} delta={delta(newUsers.length, u.filter(x => inPrev(x, 'createdAt')).length)} hint={`+${newUsers.length} in range`} onClick={() => (location.hash = '#users')} />
    <Stat icon="wallet" tone="violet" label="Buyers" value={compact(buyers.size)} hint={`${conversion}% of users bought`} onClick={() => (location.hash = '#users/bought')} />
    <Stat icon="layers" tone="amber" label="Accounts logged" value={compact(sumQty(rangePurchases.filter(notRejected)))} delta={delta(sumQty(rangePurchases.filter(notRejected)), sumQty(prevPurchases.filter(notRejected)))} hint="in range" onClick={() => (location.hash = '#accounts')} />
    <Stat icon="shield" tone="blue" label="Verified accounts" value={compact(verifiedAccounts)} hint={`${p.filter(x => x.status === 'pending').length} entries to review`} onClick={() => (location.hash = '#purchases')} />
   </div>
   <div class="stats">
    <Stat icon="chart" label="Trader spend (range)" value={<span style={{fontSize: 22}}>{spendText(rangePurchases.filter(notRejected))}</span>} hint="Self-reported prices" />
    <Stat icon="support" tone="violet" label="Open tickets" value={openTickets.length} hint={`${t.filter(x => x.adminUnread).length} need a reply`} onClick={() => (location.hash = '#tickets')} />
    <Stat icon="users" tone="amber" label="Members" value={compact((people.value || []).length)} hint={`+${(people.value || []).filter(x => x.joinedAt && x.joinedAt >= from).length} in range · ${(people.value || []).filter(x => x.whatsapp).length} with WhatsApp`} onClick={() => (location.hash = '#members')} />
    <Stat icon="trend" tone="blue" label="Avg. accounts / buyer" value={buyers.size ? (sumQty(p.filter(notRejected)) / buyers.size).toFixed(1) : '0'} hint="All time" />
   </div>
   <div class="grid grid-3" style={{marginBottom: 18}}>
    <section class="card"><div class="card-head"><h2>New users</h2><span class="fine">{signupSeries.data.reduce((a, b) => a + b, 0)} in range</span></div><LineChart labels={signupSeries.labels} series={[{label: 'Sign-ups', data: signupSeries.data, color: '#22E58B'}]} /></section>
    <section class="card"><div class="card-head"><h2>Conversion funnel</h2></div>
     <div class="funnel">{funnel.map(([name, n]) => <div key={name} class="funnel-step"><span>{name}</span><div class="bar"><span style={{width: pct(n, funnel[0][1] || 1) + '%'}} /></div><div><strong>{n}</strong><small>{pct(n, funnel[0][1] || 1)}%</small></div></div>)}</div>
    </section>
   </div>
   <div class="grid grid-3" style={{marginBottom: 18}}>
    <section class="card"><div class="card-head"><h2>Accounts purchased over time</h2><a href="#purchases">Review queue</a></div><BarChart labels={signupSeries.labels} series={statusSeries} stacked /></section>
    <section class="card"><div class="card-head"><h2>Account type</h2></div>{typeTotals.length ? <DonutChart labels={typeTotals.map(x => x[0])} data={typeTotals.map(x => x[1])} /> : <p class="fine">No purchases yet.</p>}</section>
   </div>
   <MarketingStats users={u} from={from} />
   <div class="grid grid-even-3">
    <section class="card"><div class="card-head"><h2>Top funded accounts</h2><a href="#accounts">Details</a></div>{firmTotals.length ? <BarChart labels={firmTotals.map(x => x[0])} series={[{label: 'Accounts', data: firmTotals.map(x => x[1]), color: '#22E58B'}]} horizontal height={Math.max(160, firmTotals.length * 38)} /> : <p class="fine">No purchases yet.</p>}</section>
    <section class="card"><div class="card-head"><h2>Top promo codes</h2><a href="#promos">Manage</a></div>
     {codes.length ? <div class="bar-list">{codes.map(([c, n]) => <div key={c} class="bar-row"><div><span class="code">{c}</span><strong>{n}</strong></div><div class="bar"><span style={{width: (n / codes[0][1]) * 100 + '%'}} /></div></div>)}</div> : <p class="fine">No codes recorded yet.</p>}
    </section>
    <section class="card"><div class="card-head"><h2>Live activity</h2><span class="fine"><span class="live-dot" /> Live</span></div>
     {feed.length ? <div class="timeline">{feed.map((f, i) => <a key={i} href={f.href} class="timeline-item" style={{textDecoration: 'none'}}><span class={'ico ' + f.tone}><Icon name={f.icon} /></span><div><p>{f.text}</p><small>{ago(f.at)}</small></div></a>)}</div> : <p class="fine">Activity appears as traders sign up.</p>}
    </section>
   </div>
  </div>
 );
}

// =============== USERS ===============
export function Users({param}) {
 const [q, setQ] = useState('');
 const [status, setStatus] = useState('all');
 const [bought, setBought] = useState(param === 'bought' ? 'yes' : 'all');
 const [firm, setFirm] = useState('');
 const [joined, setJoined] = useState('all');
 const query = useDebounced(q).toLowerCase();
 const u = users.value, p = purchases.value, t = tickets.value;
 const stats = useMemo(() => {
  const map = {};
  (p || []).forEach(x => {
   const s = (map[x.uid] ||= {entries: 0, accounts: 0, firms: new Set(), spend: {}, last: 0});
   s.entries++; if (notRejected(x)) { s.accounts += x.quantity; if (x.price != null) s.spend[x.currency] = (s.spend[x.currency] || 0) + x.price; }
   s.firms.add(x.firmName); s.last = Math.max(s.last, ms(x.createdAt));
  });
  (t || []).forEach(x => { const s = (map[x.uid] ||= {entries: 0, accounts: 0, firms: new Set(), spend: {}, last: 0}); s.tickets = (s.tickets || 0) + (['resolved', 'closed'].includes(x.status) ? 0 : 1); });
  return map;
 }, [p, t]);
 if (!u || !p) return loading();
 const firms = [...new Set(p.map(x => x.firmName))].sort();
 const rows = u.filter(x => {
  const s = stats[x.id];
  if (status !== 'all' && x.status !== status) return false;
  if (bought === 'yes' && !s?.accounts) return false;
  if (bought === 'no' && s?.accounts) return false;
  if (firm && !s?.firms.has(firm)) return false;
  if (joined !== 'all' && ms(x.createdAt) < Date.now() - Number(joined) * DAY) return false;
  return !query || [x.name, x.email, x.phone, x.country].some(v => (v || '').toLowerCase().includes(query));
 });
 const exportCsv = () => download(`fundedfauj-users-${isoDay(new Date())}.csv`, toCsv(rows, [
  {label: 'Joined', value: r => date(r.createdAt)}, {label: 'Name', value: r => r.name}, {label: 'Email', value: r => r.email}, {label: 'Phone', value: r => r.phone},
  {label: 'Country', value: r => r.country}, {label: 'Status', value: r => r.status}, {label: 'Accounts', value: r => stats[r.id]?.accounts || 0},
  {label: 'Entries', value: r => stats[r.id]?.entries || 0}, {label: 'Firms', value: r => [...(stats[r.id]?.firms || [])].join(' | ')}, {label: 'Last seen', value: r => dateTime(r.lastSeenAt)}
 ]));
 return (
  <div class="view">
   <Topbar eyebrow="USERS" title="All registered users" subtitle={`${u.length} users · ${Object.values(stats).filter(s => s.accounts).length} bought at least one account. Click anyone for their full history.`}>
    <button class="btn btn-ghost" onClick={exportCsv}><Icon name="download" />Export CSV</button>
   </Topbar>
   <div class="toolbar">
    <SearchField value={q} onInput={setQ} placeholder="Search name, email, phone, country" />
    <div class="filters">
     <select class="input" value={bought} onChange={e => setBought(e.currentTarget.value)} aria-label="Purchases"><option value="all">Everyone</option><option value="yes">Bought an account</option><option value="no">Not bought yet</option></select>
     <select class="input" value={firm} onChange={e => setFirm(e.currentTarget.value)} aria-label="Firm"><option value="">Any firm</option>{firms.map(f => <option key={f}>{f}</option>)}</select>
     <select class="input" value={joined} onChange={e => setJoined(e.currentTarget.value)} aria-label="Joined"><option value="all">Joined any time</option><option value="1">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select>
     <select class="input" value={status} onChange={e => setStatus(e.currentTarget.value)} aria-label="Status"><option value="all">Any status</option><option value="active">Active</option><option value="blocked">Suspended</option></select>
    </div>
   </div>
   <DataTable rows={rows} onRow={r => (location.hash = '#users/' + r.id)} initialSort={{key: 'joined', dir: 'desc'}}
    empty={<Empty icon="users" title="No users match" text={u.length ? 'Try clearing the filters.' : 'Users appear here after they sign in with Google.'} />}
    columns={[
     {key: 'name', label: 'User', sort: r => (r.name || r.email).toLowerCase(), render: r => <div style={{display: 'flex', gap: 10, alignItems: 'center'}}><Avatar url={r.photo} name={r.name || r.email} size={34} /><div><span class="cell-strong">{r.name || '—'}</span><span class="cell-sub">{r.email}</span></div></div>},
     {key: 'contact', label: 'Contact', render: r => <><span class="cell-strong">{r.phone || '—'}</span><span class="cell-sub">{r.country || ''}</span></>},
     {key: 'accounts', label: 'Accounts', sort: r => stats[r.id]?.accounts || 0, render: r => <><span class="cell-strong">{stats[r.id]?.accounts || 0}</span><span class="cell-sub">{[...(stats[r.id]?.firms || [])].slice(0, 2).join(', ') || 'none yet'}</span></>},
     {key: 'tickets', label: 'Open tickets', sort: r => stats[r.id]?.tickets || 0, render: r => stats[r.id]?.tickets || 0},
     {key: 'joined', label: 'Joined', sort: r => ms(r.createdAt), render: r => <><span class="cell-strong">{date(r.createdAt)}</span><span class="cell-sub">{ago(r.createdAt)}</span></>},
     {key: 'seen', label: 'Last seen', sort: r => ms(r.lastSeenAt), render: r => ago(r.lastSeenAt)},
     {key: 'status', label: 'Status', sort: r => r.status, render: r => <Chip status={r.status} />}
    ]} />
  </div>
 );
}

export function UserDetail({id}) {
 const user = userById.value[id];
 const events = useLive((set, err) => live(query(collection(db, 'events'), where('uid', '==', id), orderBy('at', 'desc'), limit(100)), set, err), [id]);
 const [tab, setTab] = useState('timeline');
 const [note, setNote] = useState(null);
 if (users.value === undefined) return loading();
 if (!user) return <div class="view"><Empty icon="users" title="User not found"><a class="btn btn-ghost" href="#users">All users</a></Empty></div>;
 const list = (purchases.value || []).filter(x => x.uid === id);
 const tix = (tickets.value || []).filter(x => x.uid === id);
 const accounts = sumQty(list.filter(notRejected));
 const toggleStatus = async () => {
  const next = user.status === 'active' ? 'blocked' : 'active';
  if (!await confirm(next === 'blocked' ? `Suspend ${user.name || user.email}? They won’t be able to add accounts or tickets.` : `Restore access for ${user.name || user.email}?`, {confirmText: next === 'blocked' ? 'Suspend' : 'Restore', danger: next === 'blocked'})) return;
  try { await updateDoc(doc(db, 'users', id), {status: next}); adminEvent(id, next === 'blocked' ? 'user_suspended' : 'user_restored', next === 'blocked' ? 'Account suspended by admin' : 'Access restored by admin'); toast(next === 'blocked' ? 'User suspended.' : 'Access restored.'); } catch (e) { fail(e); }
 };
 const saveNote = async () => {
  try { await updateDoc(doc(db, 'users', id), {adminNote: note.slice(0, 2000)}); toast('Note saved.'); setNote(null); } catch (e) { fail(e); }
 };
 const wa = user.phone ? 'https://wa.me/' + user.phone.replace(/[^0-9]/g, '') : '';
 const icon = type => ({signed_up: ['spark', ''], onboarded: ['check', ''], profile_updated: ['user', ''], purchase_logged: ['wallet', 'violet'], purchase_edited: ['edit', 'violet'], purchase_deleted: ['trash', 'red'], purchase_verified: ['shield', ''], purchase_rejected: ['alert', 'red'], purchase_reopened: ['clock', 'amber'], ticket_opened: ['support', 'amber'], ticket_replied: ['support', 'amber'], ticket_closed: ['check', ''], ticket_status: ['ticket', 'amber'], user_suspended: ['alert', 'red'], user_restored: ['check', '']})[type] || ['clock', ''];
 return (
  <div class="view">
   <a class="btn btn-ghost btn-sm" href="#users" style={{marginBottom: 18}}><Icon name="back" />All users</a>
   <div class="profile-head">
    <Avatar url={user.photo} name={user.name || user.email} size={76} />
    <div><h1>{user.name || user.email}</h1><div class="meta"><Chip status={user.status} /><span>{user.email}</span>{user.phone && <span>· {user.phone}</span>}{user.country && <span>· {user.country}</span>}</div></div>
    <div class="profile-actions">
     {wa && <a class="btn btn-ghost" href={wa} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" />WhatsApp</a>}
     <a class="btn btn-ghost" href={'mailto:' + user.email}><Icon name="mail" />Email</a>
     <button class={'btn ' + (user.status === 'active' ? 'btn-danger' : 'btn-primary')} onClick={toggleStatus}>{user.status === 'active' ? 'Suspend' : 'Restore access'}</button>
    </div>
   </div>
   <div class="stats">
    <Stat icon="wallet" label="Accounts bought" value={accounts} hint={`${list.length} entries`} />
    <Stat icon="shield" tone="violet" label="Verified" value={sumQty(list.filter(x => x.status === 'verified'))} hint={`${list.filter(x => x.status === 'pending').length} pending`} />
    <Stat icon="chart" tone="amber" label="Spend" value={<span style={{fontSize: 22}}>{spendText(list.filter(notRejected))}</span>} hint="Self-reported" />
    <Stat icon="support" tone="blue" label="Tickets" value={tix.length} hint={`${tix.filter(x => !['resolved', 'closed'].includes(x.status)).length} open`} />
   </div>
   <div class="grid grid-3">
    <section class="card">
     <div class="tabs" role="tablist">{[['timeline', 'History'], ['purchases', `Purchases (${list.length})`], ['tickets', `Tickets (${tix.length})`]].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
     {tab === 'timeline' && (events === undefined ? <Skeleton rows={3} height={40} /> : events.length ? <div class="timeline rail">{events.map(e => { const [i, tone] = icon(e.type); return <div key={e.id} class="timeline-item"><span class={'ico ' + tone}><Icon name={i} /></span><div><p>{e.label}{e.actor === 'admin' && <span class="chip plain closed" style={{marginLeft: 8, height: 20}}>admin</span>}</p><small>{dateTime(e.at)} · {ago(e.at)}</small></div></div>; })}</div> : <p class="fine">No activity recorded yet.</p>)}
     {tab === 'purchases' && (list.length ? <div class="list">{list.map(x => <a key={x.id} href={'#purchases/' + x.id} class="code-card" style={{textDecoration: 'none'}}><FirmLogo id={x.firmId} name={x.firmName} /><div class="grow"><strong>{x.firmName}{x.accountSize != null ? ' · ' + size(x.accountSize) : ''} ×{x.quantity}</strong><small>{date(x.purchasedAt)} · {money(x.price, x.currency)}{x.promoCode ? ' · ' + x.promoCode : ''}{x.orderId ? ' · #' + x.orderId : ''}</small></div><Chip status={x.status} /></a>)}</div> : <p class="fine">No purchases logged.</p>)}
     {tab === 'tickets' && (tix.length ? <div class="list">{tix.map(x => <a key={x.id} class="ticket-row" href={'#tickets/' + x.id}><span class={'dot ' + (x.adminUnread ? '' : 'read')} /><div class="body"><h3>{x.subject}</h3><div class="meta"><span>{label(x.category)}</span><span>{ago(x.updatedAt)}</span></div></div><Chip status={x.status} /></a>)}</div> : <p class="fine">No tickets.</p>)}
    </section>
    <div class="grid" style={{alignContent: 'start'}}>
     <section class="card"><div class="card-head"><h2>Details</h2></div><div class="kv">
      <div><span>Joined</span><strong>{dateTime(user.createdAt)}</strong></div>
      <div><span>Last seen</span><strong>{ago(user.lastSeenAt)}</strong></div>
      <div><span>Onboarding</span><strong>{user.onboarded ? 'Completed' : 'Not finished'}</strong></div>
      <div><span>Firms</span><strong>{[...new Set(list.map(x => x.firmName))].join(', ') || '—'}</strong></div>
      <div><span>Codes used</span><strong>{[...new Set(list.map(x => x.promoCode).filter(Boolean))].join(', ') || '—'}</strong></div>
      <div><span>User ID</span><strong class="code">{id.slice(0, 10)}…</strong></div>
     </div></section>
     <TradingProfileCard profile={user} />
     <section class="card"><div class="card-head"><h2>Private note</h2>{note === null && <button class="link" onClick={() => setNote(user.adminNote || '')}>Edit</button>}</div>
      {note === null ? <p class="fine" style={{whiteSpace: 'pre-wrap'}}>{user.adminNote || 'Only admins can see this. Add context like “VIP – bought 100 accounts”.'}</p>
       : <><textarea class="input" rows={4} maxLength={2000} value={note} onInput={e => setNote(e.currentTarget.value)} /><div style={{display: 'flex', gap: 8, marginTop: 10}}><button class="btn btn-primary btn-sm" onClick={saveNote}>Save</button><button class="btn btn-ghost btn-sm" onClick={() => setNote(null)}>Cancel</button></div></>}
     </section>
    </div>
   </div>
  </div>
 );
}

// =============== PURCHASES ===============
async function review(list, status, note = '') {
 const batch = writeBatch(db);
 const all = purchases.value || [];
 list.forEach(x => {
  // Verified → unlock the matching rulebooks; otherwise remove unlocks no other verified purchase still needs.
  rulebookIds(x).forEach(id => {
   const ref = doc(db, 'users', x.uid, 'unlocks', id);
   if (status === 'verified') batch.set(ref, {purchaseId: x.id, firmId: x.firmId, at: serverTimestamp()});
   else if (!all.some(o => o.id !== x.id && o.uid === x.uid && o.status === 'verified' && !list.includes(o) && rulebookIds(o).includes(id))) batch.delete(ref);
  });
  batch.update(doc(db, 'purchases', x.id), {status, adminNote: note.slice(0, 1000), updatedAt: serverTimestamp(), reviewedBy: me.value?.id || ''});
  batch.set(doc(collection(db, 'events')), {uid: x.uid, type: status === 'verified' ? 'purchase_verified' : status === 'rejected' ? 'purchase_rejected' : 'purchase_reopened', actor: 'admin',
   label: `${x.firmName} ×${x.quantity} ${status === 'pending' ? 'moved back to review' : status}${note ? ': ' + note.slice(0, 120) : ''}`.slice(0, 200), ref: x.id, at: serverTimestamp()});
 });
 await batch.commit();
}
export function Purchases({param}) {
 const [status, setStatus] = useState('pending');
 const [matching, setMatching] = useState(false);
 const [q, setQ] = useState('');
 const [firm, setFirm] = useState('');
 const [selected, setSelected] = useState(new Set());
 const [open, setOpen] = useState(param || null);
 useEffect(() => setOpen(param || null), [param]);
 const query = useDebounced(q).toLowerCase();
 const p = purchases.value;
 if (!p) return loading();
 const firms = [...new Set(p.map(x => x.firmName))].sort();
 const rows = p.filter(x => (status === 'all' || x.status === status) && (!firm || x.firmName === firm)
  && (!query || [x.userName, x.userEmail, x.buyerName, x.buyerEmail, x.orderId, x.promoCode, x.firmName].some(v => (v || '').toLowerCase().includes(query))));
 const chosen = rows.filter(x => selected.has(x.id));
 const bulk = async next => {
  if (!await confirm(`Mark ${chosen.length} ${chosen.length === 1 ? 'entry' : 'entries'} as ${next}?`, {confirmText: next === 'verified' ? 'Verify' : 'Reject', danger: next === 'rejected'})) return;
  try { await review(chosen, next); setSelected(new Set()); toast(`${chosen.length} updated.`); } catch (e) { fail(e); }
 };
 const exportCsv = () => download(`fundedfauj-purchases-${isoDay(new Date())}.csv`, toCsv(rows, [
  {label: 'Logged', value: r => dateTime(r.createdAt)}, {label: 'Trader', value: r => r.userName}, {label: 'Trader email', value: r => r.userEmail}, {label: 'Firm', value: r => r.firmName},
  {label: 'Type', value: r => r.accountType}, {label: 'Plan', value: r => r.plan}, {label: 'Size', value: r => r.accountSize}, {label: 'Quantity', value: r => r.quantity},
  {label: 'Checkout name', value: r => r.buyerName}, {label: 'Checkout email', value: r => r.buyerEmail}, {label: 'Order ID', value: r => r.orderId}, {label: 'Promo code', value: r => r.promoCode},
  {label: 'Price', value: r => r.price}, {label: 'Currency', value: r => r.currency}, {label: 'Purchase date', value: r => isoDay(r.purchasedAt)}, {label: 'Status', value: r => r.status}, {label: 'Admin note', value: r => r.adminNote}
 ]));
 const current = open && p.find(x => x.id === open);
 return (
  <div class="view">
   <Topbar eyebrow="PURCHASES" title="Purchase review" subtitle="Match order ID, checkout email and promo code against each firm’s affiliate report, then verify.">
    <button class="btn btn-primary" onClick={() => setMatching(true)}><Icon name="upload" />Match affiliate report</button>
    <button class="btn btn-ghost" onClick={exportCsv}><Icon name="download" />Export CSV</button>
   </Topbar>
   {matching && <AffiliateMatch purchases={p} onClose={() => setMatching(false)} onApply={(list, note) => review(list, 'verified', note)} />}
   <div class="toolbar">
    <Segmented value={status} onChange={s => { setStatus(s); setSelected(new Set()); }} label="Status" options={[['pending', `Pending (${p.filter(x => x.status === 'pending').length})`], ['verified', 'Verified'], ['rejected', 'Rejected'], ['all', 'All']]} />
    <SearchField value={q} onInput={setQ} placeholder="Trader, email, order ID, code" />
    <div class="filters"><select class="input" value={firm} onChange={e => setFirm(e.currentTarget.value)} aria-label="Firm"><option value="">All firms</option>{firms.map(f => <option key={f}>{f}</option>)}</select></div>
   </div>
   {chosen.length > 0 && <div class="bulkbar"><strong>{chosen.length} selected</strong><button class="btn btn-primary btn-sm" onClick={() => bulk('verified')}><Icon name="check" />Verify</button><button class="btn btn-danger btn-sm" onClick={() => bulk('rejected')}>Reject</button><button class="btn btn-ghost btn-sm" onClick={() => setSelected(new Set())}>Clear</button></div>}
   <DataTable rows={rows} selectable selected={selected} onSelect={setSelected} onRow={r => (location.hash = '#purchases/' + r.id)} initialSort={{key: 'logged', dir: 'desc'}}
    empty={<Empty icon="check" title={status === 'pending' ? 'Review queue is empty' : 'Nothing found'} text={status === 'pending' ? 'New purchases from traders will show up here.' : 'Try another filter.'} />}
    columns={[
     {key: 'trader', label: 'Trader', sort: r => (r.userName || '').toLowerCase(), render: r => <><span class="cell-strong">{r.userName || '—'}</span><span class="cell-sub">{r.userEmail}</span></>},
     {key: 'firm', label: 'Account', sort: r => r.firmName, render: r => <div style={{display: 'flex', gap: 10, alignItems: 'center'}}><FirmLogo id={r.firmId} name={r.firmName} /><div><span class="cell-strong">{r.firmName} ×{r.quantity}</span><span class="cell-sub">{label(r.accountType)}{r.accountSize != null ? ' · ' + size(r.accountSize) : ''}</span></div></div>},
     {key: 'order', label: 'Order / code', render: r => <><span class="cell-strong code">{r.orderId || '—'}</span><span class="cell-sub">{r.promoCode || 'no code'}</span></>},
     {key: 'price', label: 'Price', sort: r => r.price ?? -1, render: r => money(r.price, r.currency)},
     {key: 'logged', label: 'Logged', sort: r => ms(r.createdAt), render: r => <><span class="cell-strong">{date(r.createdAt)}</span><span class="cell-sub">bought {date(r.purchasedAt)}</span></>},
     {key: 'status', label: 'Status', sort: r => r.status, render: r => <Chip status={r.status} />}
    ]} />
   <PurchaseDrawer purchase={current} onClose={() => { setOpen(null); if (location.hash.startsWith('#purchases/')) history.replaceState(null, '', '#purchases'); }} />
  </div>
 );
}
const REASONS = ['Different code used', 'Order ID not found in the firm’s report', 'Checkout email doesn’t match', 'Duplicate entry', 'Bought before joining'];
function PurchaseDrawer({purchase: x, onClose}) {
 const [note, setNote] = useState('');
 const [busy, setBusy] = useState(false);
 useEffect(() => setNote(x?.adminNote || ''), [x?.id]);
 if (!x) return null;
 const others = (purchases.value || []).filter(o => o.id !== x.id && ((x.orderId && o.orderId === x.orderId && o.firmId === x.firmId)));
 const act = async status => {
  setBusy(true);
  try { await review([x], status, note.trim()); toast(status === 'verified' ? 'Verified.' : status === 'rejected' ? 'Rejected.' : 'Moved back to pending.'); onClose(); } catch (e) { fail(e); }
  setBusy(false);
 };
 return (
  <Drawer open title={`${x.firmName} ×${x.quantity}`} subtitle={`Logged ${dateTime(x.createdAt)} by ${x.userName || x.userEmail}`} onClose={onClose}
   footer={<><button class="btn btn-ghost" disabled={busy || x.status === 'pending'} onClick={() => act('pending')}>Back to pending</button><button class="btn btn-danger" disabled={busy} onClick={() => act('rejected')}>Reject</button><button class="btn btn-primary" disabled={busy} onClick={() => act('verified')}><Icon name="check" />Verify</button></>}>
   {others.length > 0 && <p class="note" style={{marginBottom: 14, borderColor: '#ff9aa855'}}><Icon name="alert" /> Possible duplicate: order ID {x.orderId} also appears in {others.length} other {others.length === 1 ? 'entry' : 'entries'}.</p>}
   <div class="kv" style={{marginBottom: 18}}>
    <div><span>Status</span><strong><Chip status={x.status} /></strong></div>
    <div><span>Trader</span><strong><a href={'#users/' + x.uid}>{x.userName || '—'}</a> · {x.userEmail}</strong></div>
    <div><span>Firm</span><strong>{x.firmName}</strong></div>
    <div><span>Model · plan</span><strong>{(MODELS.find(m => m[0] === modelOf(x)) || [, label(x.accountType)])[1]}{x.plan ? ' · ' + x.plan : ''}</strong></div>
    <div><span>Size × quantity</span><strong>{x.accountSize != null ? size(x.accountSize) : '—'} × {x.quantity}</strong></div>
    <div><span>Checkout name</span><strong>{x.buyerName}</strong></div>
    <div><span>Checkout email</span><strong>{x.buyerEmail}</strong></div>
    <div><span>Order ID</span><strong class="code">{x.orderId || '—'}</strong></div>
    <div><span>Promo code</span><strong class="code">{x.promoCode || '—'}</strong></div>
    <div><span>Price</span><strong>{money(x.price, x.currency)}</strong></div>
    <div><span>Purchase date</span><strong>{date(x.purchasedAt)}</strong></div>
    {x.loginId && <div><span>Login ID</span><strong class="code">{x.loginId}</strong></div>}
    {x.notes && <div><span>Trader notes</span><strong style={{whiteSpace: 'pre-wrap'}}>{x.notes}</strong></div>}
    {x.reviewedBy && <div><span>Last reviewed by</span><strong>{x.reviewedBy}</strong></div>}
   </div>
   <div style={{display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10}}>{REASONS.map(r => <button key={r} type="button" class="btn btn-ghost btn-sm" onClick={() => setNote(r)}>{r}</button>)}</div>
   <Field label="Note to the trader" hint="Shown on their account card. Pick a reason above or write your own." id="pd-note"><textarea class="input" id="pd-note" rows={3} maxLength={1000} value={note} onInput={e => setNote(e.currentTarget.value)} /></Field>
  </Drawer>
 );
}

// =============== FUNDED ACCOUNTS ANALYTICS ===============
export function FundedAccounts() {
 const [groupBy, setGroupBy] = useState('firm');
 const p = purchases.value;
 if (!p) return loading();
 const valid = p.filter(notRejected);
 const key = x => groupBy === 'firm' ? x.firmName : groupBy === 'size' ? (x.accountSize != null ? size(x.accountSize) : 'Unknown size') : groupBy === 'type' ? label(x.accountType) : (x.promoCode || 'No code');
 const groups = Object.values(valid.reduce((a, x) => {
  const k = key(x);
  const g = (a[k] ||= {name: k, accounts: 0, entries: 0, verified: 0, buyers: new Set(), spend: {}, firmId: x.firmId});
  g.accounts += x.quantity; g.entries++; if (x.status === 'verified') g.verified += x.quantity; g.buyers.add(x.uid);
  if (x.price != null) g.spend[x.currency] = (g.spend[x.currency] || 0) + x.price;
  return a;
 }, {})).sort((a, b) => b.accounts - a.accounts);
 const top = groups.slice(0, 10);
 return (
  <div class="view">
   <Topbar eyebrow="FUNDED ACCOUNTS" title="What traders are buying" subtitle="Accounts logged by traders (rejected entries excluded).">
    <Segmented value={groupBy} onChange={setGroupBy} label="Group by" options={[['firm', 'By firm'], ['size', 'By size'], ['type', 'By type'], ['code', 'By promo code']]} />
   </Topbar>
   <div class="stats">
    <Stat icon="layers" label="Accounts" value={sumQty(valid)} hint={`${valid.length} entries`} />
    <Stat icon="shield" tone="violet" label="Verified" value={sumQty(valid.filter(x => x.status === 'verified'))} hint={`${pct(sumQty(valid.filter(x => x.status === 'verified')), sumQty(valid))}% of logged`} />
    <Stat icon="users" tone="amber" label="Buyers" value={new Set(valid.map(x => x.uid)).size} hint="Unique traders" />
    <Stat icon="chart" tone="blue" label="Spend" value={<span style={{fontSize: 22}}>{spendText(valid)}</span>} hint="Self-reported" />
   </div>
   {groups.length ? <>
    <section class="card" style={{marginBottom: 18}}><div class="card-head"><h2>Accounts {groupBy === 'code' ? 'by promo code' : 'by ' + groupBy}</h2></div>
     <BarChart labels={top.map(g => g.name)} series={[{label: 'Verified', data: top.map(g => g.verified), color: '#22E58B'}, {label: 'Pending', data: top.map(g => g.accounts - g.verified), color: '#E0B84C'}]} stacked height={Math.max(220, top.length * 34)} horizontal />
    </section>
    <DataTable rows={groups} rowKey={g => g.name} initialSort={{key: 'accounts', dir: 'desc'}} columns={[
     {key: 'name', label: groupBy === 'code' ? 'Promo code' : groupBy[0].toUpperCase() + groupBy.slice(1), sort: g => g.name, render: g => <div style={{display: 'flex', gap: 10, alignItems: 'center'}}>{groupBy === 'firm' && <FirmLogo id={g.firmId} name={g.name} />}<span class="cell-strong">{g.name}</span></div>},
     {key: 'accounts', label: 'Accounts', sort: g => g.accounts, render: g => <span class="cell-strong">{g.accounts}</span>},
     {key: 'verified', label: 'Verified', sort: g => g.verified, render: g => `${g.verified} (${pct(g.verified, g.accounts)}%)`},
     {key: 'buyers', label: 'Buyers', sort: g => g.buyers.size, render: g => g.buyers.size},
     {key: 'entries', label: 'Entries', sort: g => g.entries},
     {key: 'spend', label: 'Spend', render: g => Object.entries(g.spend).map(([c, v]) => money(v, c)).join(' + ') || '—'}
    ]} />
   </> : <Empty icon="layers" title="No purchases yet" text="Once traders log accounts, you’ll see which funded accounts sell best." />}
  </div>
 );
}

// =============== TICKETS ===============
export function Tickets({param}) {
 const [filter, setFilter] = useState('active');
 const [q, setQ] = useState('');
 const query = useDebounced(q).toLowerCase();
 const t = tickets.value;
 if (!t) return loading();
 const rows = t.filter(x => (filter === 'all' ? true : filter === 'active' ? !['resolved', 'closed'].includes(x.status) : x.status === filter)
  && (!query || [x.subject, x.userName, x.userEmail, x.purchaseLabel].some(v => (v || '').toLowerCase().includes(query))))
  .sort((a, b) => (b.adminUnread - a.adminUnread) || (priorities.indexOf(b.priority) - priorities.indexOf(a.priority)) || ms(b.updatedAt) - ms(a.updatedAt));
 const current = param && t.find(x => x.id === param);
 return (
  <div class="view">
   <Topbar eyebrow="SUPPORT" title="Tickets" subtitle="New replies and urgent tickets are listed first." />
   <div class="toolbar">
    <Segmented value={filter} onChange={setFilter} label="Status" options={[['active', 'Active'], ['open', 'Open'], ['in_progress', 'In progress'], ['awaiting_trader', 'Awaiting trader'], ['resolved', 'Resolved'], ['all', 'All']]} />
    <SearchField value={q} onInput={setQ} placeholder="Search subject or trader" />
   </div>
   <div class={current ? 'ticket-layout inbox' : ''} style={current ? {gridTemplateColumns: 'minmax(260px,360px) 1fr'} : {}}>
    <div class="list">{rows.length ? rows.map(x => (
     <a key={x.id} class="ticket-row" href={'#tickets/' + x.id} style={current?.id === x.id ? {borderColor: '#9bf4b866'} : {}}>
      <span class={'dot ' + (x.adminUnread ? '' : 'read')} />
      <div class="body"><h3>{x.subject}</h3><div class="meta"><span>{x.userName || x.userEmail}</span><span>{label(x.category)}</span><span>{ago(x.updatedAt)}</span></div></div>
      {!current && <>{x.priority !== 'normal' && <Chip status={x.priority} />}<Chip status={x.status} /></>}
     </a>
    )) : <Empty icon="inbox" title="Inbox zero" text="No tickets match this filter." />}</div>
    {current && <TicketPanel key={current.id} ticket={current} />}
   </div>
  </div>
 );
}
const canned = ['Thanks for reaching out — we’re looking into this with the firm and will update you within 24 hours.', 'Could you share the order ID and the email used at checkout?', 'We’ve escalated this to the firm’s support team. We’ll follow up as soon as we hear back.', 'This is now resolved. Let us know if anything else comes up!'];
function TicketPanel({ticket}) {
 const messages = useLive((set, err) => live(query(collection(db, 'tickets', ticket.id, 'messages'), orderBy('createdAt', 'asc')), set, err), [ticket.id]);
 const [body, setBody] = useState('');
 const [next, setNext] = useState('awaiting_trader');
 const [busy, setBusy] = useState(false);
 useEffect(() => { if (ticket.adminUnread) updateDoc(doc(db, 'tickets', ticket.id), {adminUnread: false}).catch(() => {}); }, [ticket.adminUnread]);
 const send = async event => {
  event.preventDefault();
  if (!body.trim()) return;
  setBusy(true);
  try {
   const batch = writeBatch(db);
   batch.set(doc(collection(db, 'tickets', ticket.id, 'messages')), {author: 'admin', authorName: me.value?.name || 'FundedFauj', body: body.trim().slice(0, 4000), createdAt: serverTimestamp()});
   batch.update(doc(db, 'tickets', ticket.id), {status: next, lastReplyBy: 'admin', userUnread: true, adminUnread: false, updatedAt: serverTimestamp()});
   batch.set(doc(collection(db, 'events')), {uid: ticket.uid, type: 'ticket_replied', actor: 'admin', label: `Support replied on: ${ticket.subject.slice(0, 120)}`, ref: ticket.id, at: serverTimestamp()});
   await batch.commit();
   setBody('');
   toast('Reply sent.');
  } catch (e) { fail(e); }
  setBusy(false);
 };
 const setField = async (field, value) => {
  try { await updateDoc(doc(db, 'tickets', ticket.id), {[field]: value, updatedAt: serverTimestamp()}); if (field === 'status') adminEvent(ticket.uid, 'ticket_status', `Ticket “${ticket.subject.slice(0, 100)}” marked ${label(value)}`, ticket.id); } catch (e) { fail(e); }
 };
 return (
  <div>
   <div class="card" style={{marginBottom: 14}}>
    <div class="card-head" style={{flexWrap: 'wrap'}}><div><h2>{ticket.subject}</h2><p class="fine" style={{margin: '4px 0 0'}}><a href={'#users/' + ticket.uid}>{ticket.userName || ticket.userEmail}</a> · {label(ticket.category)}{ticket.firmName ? ' · ' + ticket.firmName : ''}{ticket.purchaseLabel ? ' · ' + ticket.purchaseLabel : ''}</p></div><a class="btn btn-ghost btn-sm" href="#tickets"><Icon name="x" />Close</a></div>
    <div class="filters">
     <label class="fine">Status <select class="input" value={ticket.status} onChange={e => setField('status', e.currentTarget.value)}>{ticketStatuses.map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label>
     <label class="fine">Priority <select class="input" value={ticket.priority} onChange={e => setField('priority', e.currentTarget.value)}>{priorities.map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label>
     <label class="fine">Assignee <input class="input" value={ticket.assignee} placeholder="Unassigned" onChange={e => setField('assignee', e.currentTarget.value.slice(0, 80))} /></label>
     {(ticket.category === 'firm-report' || ticket.category === 'payout') && <button class={'btn btn-sm ' + (ticket.firmWatch ? 'btn-danger' : 'btn-ghost')} onClick={() => { setField('firmWatch', !ticket.firmWatch); if (!ticket.firmWatch) adminEvent(ticket.uid, 'firm_watch', `Report on ${ticket.firmName || 'a firm'} counted for Firm Watch`, ticket.id); }}>
      <Icon name="alert" />{ticket.firmWatch ? 'Counted for Firm Watch (undo)' : 'Verified: count for Firm Watch'}</button>}
    </div>
   </div>
   <div class="thread">{messages === undefined ? <Skeleton rows={2} /> : messages.map(m => <div key={m.id} class={'bubble ' + (m.author === 'admin' ? 'mine' : 'theirs')}><div class="who">{m.author === 'admin' ? `✦ ${m.authorName || 'FundedFauj'}` : m.authorName || 'Trader'} · {dateTime(m.createdAt)}</div>{m.body}</div>)}</div>
   <form class="composer" onSubmit={send}>
    <div class="pill-select">{canned.map((c, i) => <button key={i} type="button" class="btn btn-ghost btn-sm" onClick={() => setBody(c)} title={c}>{['Acknowledge', 'Ask for order ID', 'Escalated', 'Resolved'][i]}</button>)}</div>
    <textarea class="input" rows={4} maxLength={4000} placeholder="Write a reply to the trader…" value={body} onInput={e => setBody(e.currentTarget.value)} onKeyDown={e => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && send(e)} />
    <div class="composer-row"><label class="fine">After sending: <select class="input" style={{width: 'auto', display: 'inline-block', minHeight: 34}} value={next} onChange={e => setNext(e.currentTarget.value)}>{ticketStatuses.map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label><button class="btn btn-primary" disabled={busy || !body.trim()}><Icon name="arrow" />Send reply</button></div>
   </form>
  </div>
 );
}
