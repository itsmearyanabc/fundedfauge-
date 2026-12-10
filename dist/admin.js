// Admin desk: overview, purchase verification, traders, support queue, catalog and pop-up.
(() => {
 const {esc, icons, api, toast, drawer, chip, label, date, ago, money, size, firmLogo, avatar, empty, skeleton, formData} = UI;
 const view = document.querySelector('#view');
 const nav = [
  ['overview', 'Overview', 'chart'],
  ['purchases', 'Purchases', 'wallet'],
  ['traders', 'Traders', 'users'],
  ['tickets', 'Tickets', 'support'],
  ['promos', 'Promo codes', 'tag'],
  ['catalog', 'Catalog', 'catalog'],
  ['popup', 'Pop-up', 'megaphone']
 ];
 const filters = {purchases: {status: 'pending', q: ''}, traders: {q: ''}, tickets: {status: 'active'}};
 let unreadTickets = 0;

 function handleError(error) {
  if (error.status === 401) { location.reload(); return; }
  toast(error.message, 'error');
 }
 function renderChrome(route) {
  const link = ([id, text, icon], cls) => `<a class="${cls}${route === id ? ' active' : ''}" href="#${id}">${icons[icon]}<span>${text}</span>${id === 'tickets' && unreadTickets ? `<span class="nav-badge">${unreadTickets}</span>` : ''}</a>`;
  document.querySelector('#side-nav').innerHTML = '<div class="nav-label">WORKSPACE</div>' + nav.map(item => link(item, 'nav-link')).join('');
  document.querySelector('#tab-nav').innerHTML = nav.map(item => link(item, '')).join('');
 }
 const topbar = (eyebrow, title, text, actions = '') => `<div class="topbar"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1>${text ? `<p>${esc(text)}</p>` : ''}</div>${actions ? `<div class="topbar-actions">${actions}</div>` : ''}</div>`;
 const loading = () => { view.innerHTML = `<div class="view">${skeleton(1, 70)}<div style="height:18px"></div>${skeleton(4, 64)}</div>`; };
 const segmented = (key, options, current) => `<div class="segmented" role="group">${options.map(([value, text]) => `<button data-filter="${key}" data-value="${value}" aria-pressed="${current === value}">${text}</button>`).join('')}</div>`;
 const searchBox = (key, value, placeholder) => `<label class="search-field">${icons.search}<span class="sr-only">Search</span><input class="input" type="search" data-search="${key}" value="${esc(value)}" placeholder="${esc(placeholder)}"></label>`;

 // ---------- Overview ----------
 async function overview() {
  loading();
  const data = await api('/api/admin/overview');
  unreadTickets = data.unreadTickets; renderChrome('overview');
  const by = status => data.purchases.find(row => row.status === status) || {entries: 0, accounts: 0};
  const maxFirm = Math.max(1, ...data.firms.map(f => f.accounts));
  const maxCode = Math.max(1, ...data.codes.map(c => c.accounts));
  const conversion = data.traders ? Math.round(data.buyers / data.traders * 100) : 0;
  const spend = data.spend.length ? data.spend.map(s => money(s.total, s.currency)).join(' + ') : money(0);
  const days = Array.from({length: 14}, (_, i) => new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10));
  const perDay = Object.fromEntries(data.signups.map(s => [s.day, s.n]));
  const maxDay = Math.max(1, ...days.map(d => perDay[d] || 0));
  view.innerHTML = `<div class="view">
   ${topbar('EDITORIAL DESK', 'Overview', 'Who signed up, who bought, which codes work and what needs your attention.', `<a class="btn btn-ghost" href="/api/admin/traders.csv">${icons.download}Traders CSV</a><a class="btn btn-primary" href="#purchases">${icons.check}Review purchases</a>`)}
   <div class="stats">
    <div class="stat"><div class="label">${icons.users}Signed up</div><div class="value">${data.traders}</div><div class="hint">+${data.newTraders} in the last 7 days</div></div>
    <div class="stat violet"><div class="label">${icons.wallet}Bought an account</div><div class="value">${data.buyers}</div><div class="hint">${conversion}% of sign-ups</div></div>
    <div class="stat amber"><div class="label">${icons.clock}Awaiting review</div><div class="value">${by('pending').entries}</div><div class="hint">${by('pending').accounts || 0} accounts</div></div>
    <div class="stat blue"><div class="label">${icons.support}Open tickets</div><div class="value">${data.openTickets}</div><div class="hint">${data.unreadTickets} need a reply</div></div>
   </div>
   <div class="stats">
    <div class="stat"><div class="label">${icons.shield}Verified accounts</div><div class="value">${by('verified').accounts || 0}</div><div class="hint">${by('verified').entries} entries</div></div>
    <div class="stat violet"><div class="label">${icons.chart}Accounts logged</div><div class="value">${(by('pending').accounts || 0) + (by('verified').accounts || 0)}</div><div class="hint">${by('rejected').entries} rejected entries</div></div>
    <div class="stat amber"><div class="label">${icons.tag}Trader spend</div><div class="value" style="font-size:22px">${spend}</div><div class="hint">Excludes rejected entries</div></div>
    <div class="stat blue"><div class="label">${icons.mail}Email signups</div><div class="value">${data.leads}</div><div class="hint">From the visitor pop-up</div></div>
   </div>
   <section class="card" style="margin-bottom:18px"><div class="card-head"><h2>Sign-ups, last 14 days</h2><a href="#traders">All traders</a></div>
    <div class="spark-bars" role="img" aria-label="Daily sign-ups for the last 14 days">${days.map(d => `<div title="${date(d)}: ${perDay[d] || 0}"><span style="height:${Math.max(4, (perDay[d] || 0) / maxDay * 100)}%"></span><small>${d.slice(8)}</small></div>`).join('')}</div>
   </section>
   <div class="grid grid-2">
    <section class="card"><div class="card-head"><h2>Latest purchases</h2><a href="#purchases">All purchases</a></div>
     ${data.recent.length ? `<div class="timeline">${data.recent.map(p => `<div class="timeline-item"><span class="ico">${icons.wallet}</span><div style="flex:1"><p><strong>${esc(p.trader_name || p.trader_email)}</strong> logged ${esc(p.firm_name)} ×${p.quantity}</p><small>${ago(p.created_at)}</small></div>${chip(p.status)}</div>`).join('')}</div>` : '<p class="fine">No purchases logged yet.</p>'}
    </section>
    <section class="card"><div class="card-head"><h2>Accounts by platform</h2><a href="#promos">Promo codes</a></div>
     ${data.firms.length ? `<div class="bar-list">${data.firms.map(f => `<div class="bar-row"><div><span>${esc(f.firm_name)}</span><strong>${f.accounts} · ${f.traders} ${f.traders === 1 ? 'trader' : 'traders'}</strong></div><div class="bar"><span style="width:${f.accounts / maxFirm * 100}%"></span></div></div>`).join('')}</div>` : '<p class="fine">Data appears once traders log accounts.</p>'}
     <div class="card-head" style="margin:24px 0 14px"><h2>Top promo codes</h2></div>
     ${data.codes.length ? `<div class="bar-list">${data.codes.map(c => `<div class="bar-row"><div><span class="code">${esc(c.promo_code)}</span><strong>${c.accounts}</strong></div><div class="bar"><span style="width:${c.accounts / maxCode * 100}%"></span></div></div>`).join('')}</div>` : '<p class="fine">No promo codes recorded yet.</p>'}
    </section>
   </div></div>`;
 }

 // ---------- Purchases ----------
 const purchaseQuery = () => new URLSearchParams(Object.entries(filters.purchases).filter(([key, value]) => value && !(key === 'status' && value === 'all'))).toString();
 async function purchases() {
  loading();
  const {purchases: rows} = await api('/api/admin/purchases?' + purchaseQuery());
  const f = filters.purchases;
  view.innerHTML = `<div class="view">
   ${topbar('PURCHASES', 'Logged accounts', 'Verify each entry against the partner firm’s affiliate report.', `<a class="btn btn-ghost" href="/api/admin/purchases.csv?${purchaseQuery()}">${icons.download}Export CSV</a>`)}
   <div class="toolbar">${segmented('purchases.status', [['pending', 'Pending'], ['verified', 'Verified'], ['rejected', 'Rejected'], ['all', 'All']], f.status)}${searchBox('purchases', f.q, 'Search trader, email, order ID or code')}</div>
   ${rows.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Trader</th><th>Account</th><th>Checkout</th><th>Paid</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>
    ${rows.map(p => `<tr class="clickable" data-purchase="${p.id}">
     <td><span class="cell-strong">${esc(p.trader_name || '—')}</span><span class="cell-sub">${esc(p.trader_email)}</span></td>
     <td><span class="cell-strong">${esc(p.firm_name)}${p.account_size != null ? ' · ' + size(p.account_size) : ''} ×${p.quantity}</span><span class="cell-sub">${esc(label(p.account_type))}${p.plan_name ? ' · ' + esc(p.plan_name) : ''}</span></td>
     <td><span class="cell-strong">${esc(p.order_id || 'No order ID')}</span><span class="cell-sub">${esc(p.buyer_email)}${p.promo_code ? ' · <span class="code">' + esc(p.promo_code) + '</span>' : ''}</span></td>
     <td><span class="cell-strong">${money(p.price, p.currency)}</span><span class="cell-sub">${date(p.purchased_at)}</span></td>
     <td>${chip(p.status)}${p.has_receipt ? `<span class="cell-sub">${icons.file.replace('<svg', '<svg width="12" height="12"')} receipt</span>` : ''}</td>
     <td>${icons.arrow.replace('<svg', '<svg width="18" height="18"')}</td></tr>`).join('')}
   </tbody></table></div>`
   : empty('wallet', 'No purchases here', f.status === 'pending' ? 'Nothing is waiting for review.' : 'Try another filter or search.')}
  </div>`;
  view.querySelectorAll('[data-purchase]').forEach(row => row.addEventListener('click', () => openPurchase(rows.find(p => p.id === row.dataset.purchase))));
 }
 function openPurchase(p) {
  const fact = (k, v) => v ? `<div><span>${k}</span><strong>${v}</strong></div>` : '';
  const panel = drawer({
   title: `${p.firm_name}${p.account_size != null ? ' · ' + size(p.account_size) : ''}`, subtitle: `Logged ${ago(p.created_at)} by ${p.trader_name || p.trader_email}`,
   content: `<div class="facts">
     ${fact('Status', chip(p.status))}
     ${fact('Trader', esc(p.trader_name) + '<br><span class="cell-sub">' + esc(p.trader_email) + '</span>')}
     ${fact('Trader phone', esc(p.trader_phone))}
     ${fact('Type', esc(label(p.account_type)))}${fact('Plan', esc(p.plan_name))}${fact('Accounts', String(p.quantity))}
     ${fact('Checkout name', esc(p.buyer_name))}${fact('Checkout email', esc(p.buyer_email))}
     ${fact('Order ID', esc(p.order_id))}${fact('Promo code', p.promo_code ? `<span class="code">${esc(p.promo_code)}</span>` : '')}
     ${fact('Price', money(p.price, p.currency))}${fact('Purchase date', date(p.purchased_at))}
     ${fact('Account login', esc(p.account_login))}${fact('Trader notes', esc(p.notes))}
    </div>
    ${p.has_receipt ? `<a class="btn btn-ghost btn-block" style="margin-top:18px" href="/api/admin/purchases/${p.id}/receipt" target="_blank" rel="noopener">${icons.file}Open receipt</a>` : '<p class="fine" style="margin-top:18px">No receipt uploaded.</p>'}
    <div class="field" style="margin-top:20px"><label for="ap-note">Note to trader <span class="hint">(visible on their dashboard)</span></label><textarea class="input" id="ap-note" maxlength="1000" placeholder="e.g. Matched with FundedSquad report, 12 Dec">${esc(p.admin_note)}</textarea></div>`,
   footer: `<span class="form-error" role="alert"></span><button class="btn btn-danger" data-status="rejected">${icons.x}Reject</button><button class="btn btn-ghost" data-status="pending">Mark pending</button><button class="btn btn-primary" data-status="verified">${icons.check}Verify</button>`
  });
  panel.root.querySelectorAll('[data-status]').forEach(button => button.addEventListener('click', async () => {
   button.disabled = true;
   try {
    await api('/api/admin/purchases/' + p.id, {method: 'PATCH', body: {status: button.dataset.status, admin_note: panel.root.querySelector('#ap-note').value}});
    panel.close(); toast(`Marked ${label(button.dataset.status).toLowerCase()}.`); purchases().catch(handleError);
   } catch (error) { panel.root.querySelector('.form-error').textContent = error.message; button.disabled = false; }
  }));
 }

 // ---------- Traders ----------
 async function traders() {
  loading();
  const q = filters.traders.q;
  const {traders: rows} = await api('/api/admin/traders' + (q ? '?q=' + encodeURIComponent(q) : ''));
  view.innerHTML = `<div class="view">
   ${topbar('TRADERS', 'Registered traders', `${rows.length} ${rows.length === 1 ? 'trader' : 'traders'} · ${rows.filter(t => t.accounts > 0).length} bought at least one account. Click a trader to see everything they did.`, `<a class="btn btn-ghost" href="/api/admin/traders.csv">${icons.download}Export CSV</a>`)}
   <div class="toolbar">${searchBox('traders', q, 'Search name, email or phone')}</div>
   ${rows.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Trader</th><th>Contact</th><th>Accounts</th><th>Open tickets</th><th>Joined</th><th>Status</th></tr></thead><tbody>
    ${rows.map(t => `<tr class="clickable" data-trader-row="${t.id}"><td><div style="display:flex;gap:10px;align-items:center">${avatar(t.avatar_url, t.name, 32)}<div><span class="cell-strong">${esc(t.name || '—')}</span><span class="cell-sub">${esc(t.email)}</span></div></div></td>
     <td><span class="cell-strong">${esc(t.phone || '—')}</span><span class="cell-sub">${esc(t.country)}</span></td>
     <td><span class="cell-strong">${t.accounts}</span><span class="cell-sub">${t.entries} entries</span></td><td>${t.open_tickets}</td>
     <td><span class="cell-strong">${date(t.created_at)}</span><span class="cell-sub">Last seen ${ago(t.last_login_at)}</span></td>
     <td>${chip(t.status)}</td></tr>`).join('')}
   </tbody></table></div>` : empty('users', 'No traders yet', q ? 'No one matches that search.' : 'Traders appear here after they sign in with Google.')}
  </div>`;
  view.querySelectorAll('[data-trader-row]').forEach(row => row.addEventListener('click', () => openTrader(row.dataset.traderRow)));
 }
 async function openTrader(id) {
  let data;
  try { data = await api('/api/admin/traders/' + id); } catch (error) { return handleError(error); }
  const {trader: t, purchases: entries, tickets: tix, activeSessions} = data;
  const accounts = entries.filter(p => p.status !== 'rejected').reduce((sum, p) => sum + p.quantity, 0);
  const panel = drawer({
   title: t.name || t.email, subtitle: `${t.email} · joined ${date(t.created_at)}`,
   content: `<div style="display:flex;gap:14px;align-items:center;margin-bottom:18px">${avatar(t.avatar_url, t.name, 56)}<div>${chip(t.status)} <span class="chip plain closed">${activeSessions} active ${activeSessions === 1 ? 'session' : 'sessions'}</span><div class="fine" style="margin-top:6px">Last seen ${ago(t.last_login_at)} · ${t.onboarded ? 'finished onboarding' : 'has not finished onboarding'}</div></div></div>
    <div class="facts">
     <div><span>Phone / WhatsApp</span><strong>${esc(t.phone || '—')}</strong></div>
     <div><span>Country</span><strong>${esc(t.country || '—')}</strong></div>
     <div><span>Accounts bought</span><strong>${accounts} across ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}</strong></div>
    </div>
    <h3 style="font-size:15px;margin:24px 0 12px">Purchases</h3>
    ${entries.length ? `<div class="list">${entries.map(p => `<div class="code-card">${firmLogo(p.firm_id, p.firm_name)}<div class="grow"><strong>${esc(p.firm_name)}${p.account_size != null ? ' · ' + size(p.account_size) : ''} ×${p.quantity}</strong><small>${date(p.purchased_at)} · ${money(p.price, p.currency)}${p.promo_code ? ' · code ' + esc(p.promo_code) : ''}${p.order_id ? ' · order ' + esc(p.order_id) : ''}</small></div>${chip(p.status)}</div>`).join('')}</div>` : '<p class="fine">No purchases logged.</p>'}
    <h3 style="font-size:15px;margin:24px 0 12px">Tickets</h3>
    ${tix.length ? `<div class="list">${tix.map(x => `<a class="ticket-row" href="#tickets/${x.id}" data-close><span class="dot ${x.admin_unread ? '' : 'read'}"></span><div class="body"><h3>${esc(x.subject)}</h3><div class="meta"><span>${esc(label(x.category))}</span><span>${ago(x.updated_at)}</span></div></div>${chip(x.status)}</a>`).join('')}</div>` : '<p class="fine">No tickets.</p>'}`,
   footer: `<span class="form-error" role="alert"></span><a class="btn btn-ghost" href="mailto:${esc(t.email)}">${icons.mail}Email</a><button class="btn ${t.status === 'active' ? 'btn-danger' : 'btn-primary'}" data-trader="${t.id}" data-next="${t.status === 'active' ? 'blocked' : 'active'}">${t.status === 'active' ? 'Suspend trader' : 'Restore access'}</button>`
  });
  panel.root.querySelector('[data-trader]').addEventListener('click', () => setTimeout(panel.close, 50));
 }

 // ---------- Promo codes ----------
 async function promos() {
  loading();
  const [catalogData, {usage}] = await Promise.all([api('/api/catalog'), api('/api/admin/promo-usage')]);
  firms = catalogData;
  const used = (firm, code) => usage.filter(u => u.firm_id === firm.id && (!code || u.promo_code === code)).reduce((sum, u) => sum + u.accounts, 0);
  const sorted = firms.map((f, i) => ({f, i})).sort((a, b) => a.f.order - b.f.order);
  view.innerHTML = `<div class="view">
   ${topbar('PROMO CODES', 'Which code for which platform', 'Set the code, offer and auto-apply link for each prop firm. Traders see these on the homepage, in their dashboard and pre-filled when they log a purchase.', `<button class="btn btn-primary" id="save-promos">${icons.check}Save codes</button>`)}
   ${sorted.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Platform</th><th>Promo code</th><th>Offer shown to traders</th><th>Auto-apply / package URL</th><th>Expires</th><th>Accounts logged</th></tr></thead><tbody>
    ${sorted.map(({f, i}) => `<tr data-promo="${i}"><td><div style="display:flex;gap:10px;align-items:center">${firmLogo(f.id, f.name)}<span class="cell-strong">${esc(f.name)}</span></div></td>
     <td><input class="input" data-field="code" maxlength="80" value="${esc(f.code || '')}" placeholder="No code" style="min-width:120px;text-transform:uppercase"></td>
     <td><input class="input" data-field="offer" maxlength="300" value="${esc(f.offer || '')}" placeholder="e.g. 20% off all challenges" style="min-width:220px"></td>
     <td><input class="input" data-field="offerUrl" type="url" value="${esc(f.offerUrl || '')}" placeholder="https://…" style="min-width:200px"></td>
     <td><input class="input" data-field="expires" type="date" value="${esc(f.expires || '')}"></td>
     <td><span class="cell-strong">${used(f)}</span><span class="cell-sub">${f.code ? used(f, f.code.toUpperCase()) + ' with ' + esc(f.code.toUpperCase()) : 'no code set'}</span></td></tr>`).join('')}
   </tbody></table></div><p class="fine" style="margin-top:12px">Add or remove platforms on the Catalog page. A code alone cannot force a discount on a partner’s site; use the partner’s auto-apply URL when they provide one.</p>`
   : empty('tag', 'No platforms yet', 'Add prop firms on the Catalog page first.', '<a class="btn btn-primary" href="#catalog">Open catalog</a>')}
  </div>`;
  view.querySelector('#save-promos')?.addEventListener('click', async event => {
   view.querySelectorAll('[data-promo]').forEach(row => {
    const firm = firms[Number(row.dataset.promo)];
    row.querySelectorAll('[data-field]').forEach(input => { firm[input.dataset.field] = input.dataset.field === 'code' ? input.value.trim().toUpperCase() : input.value.trim(); });
   });
   event.currentTarget.disabled = true;
   try { await api('/api/catalog', {method: 'PUT', body: firms}); toast('Promo codes saved.'); promos().catch(handleError); }
   catch (error) { handleError(error); event.currentTarget.disabled = false; }
  });
 }

 // ---------- Tickets ----------
 async function tickets() {
  loading();
  const status = filters.tickets.status;
  const {tickets: rows} = await api('/api/admin/tickets' + (status !== 'all' ? '?status=' + status : ''));
  if (status === 'active' || status === 'all') { unreadTickets = rows.filter(t => t.admin_unread).length; renderChrome('tickets'); }
  view.innerHTML = `<div class="view">
   ${topbar('SUPPORT QUEUE', 'Tickets', 'New replies float to the top, then by priority.')}
   <div class="toolbar">${segmented('tickets.status', [['active', 'Active'], ['open', 'Open'], ['awaiting_trader', 'Awaiting trader'], ['resolved', 'Resolved'], ['all', 'All']], status)}</div>
   ${rows.length ? `<div class="list">${rows.map(t => `<a class="ticket-row" href="#tickets/${t.id}"><span class="dot ${t.admin_unread ? '' : 'read'}"></span><div class="body"><h3>${esc(t.subject)}</h3><div class="meta"><span>${icons.user}${esc(t.trader_name || t.trader_email)}</span><span>${esc(label(t.category))}</span>${t.purchase_firm ? `<span>${icons.wallet}${esc(t.purchase_firm)}</span>` : ''}<span>${icons.clock}${ago(t.updated_at)}</span></div></div>${t.priority !== 'normal' ? chip(t.priority) : ''}${chip(t.status)}</a>`).join('')}</div>`
   : empty('support', 'Inbox zero', 'No tickets match this filter.')}
  </div>`;
 }
 async function ticket(id) {
  loading();
  const {ticket: t, messages, unreadTickets: unread} = await api('/api/admin/tickets/' + id);
  unreadTickets = unread; renderChrome('tickets');
  const statuses = ['open', 'in_progress', 'awaiting_trader', 'resolved', 'closed'];
  view.innerHTML = `<div class="view">
   <a class="btn btn-ghost btn-sm" href="#tickets" style="margin-bottom:18px">${icons.back}Queue</a>
   ${topbar(label(t.category).toUpperCase(), t.subject, `${t.trader_name || ''} · ${t.trader_email}`, chip(t.status))}
   <div class="ticket-layout">
    <section>
     <div class="thread">${messages.map(m => `<div class="bubble ${m.author_type === 'admin' ? 'mine' : 'theirs'}"><div class="who">${m.author_type === 'admin' ? '✳ FundedFauj (you)' : esc(t.trader_name || 'Trader')} · ${ago(m.created_at)}</div>${esc(m.body)}</div>`).join('')}</div>
     <form class="composer" id="reply-form"><label class="sr-only" for="reply-body">Reply</label><textarea class="input" id="reply-body" name="body" maxlength="5000" required placeholder="Write a reply to the trader…"></textarea>
      <div class="composer-row"><label class="fine" style="display:flex;gap:8px;align-items:center">After sending, set status <select class="input" name="status" style="width:auto;min-height:36px">${statuses.map(s => `<option value="${s}" ${s === 'awaiting_trader' ? 'selected' : ''}>${label(s)}</option>`).join('')}</select></label><button class="btn btn-primary" type="submit">${icons.arrow}Send reply</button></div></form>
    </section>
    <aside class="card"><h2 style="font-size:16px;margin-bottom:14px">Details</h2><div class="facts">
     <div><span>Trader</span><strong>${esc(t.trader_name || '—')}</strong></div>
     <div><span>Email</span><strong>${esc(t.trader_email)}</strong></div>
     ${t.trader_phone ? `<div><span>Phone</span><strong>${esc(t.trader_phone)}</strong></div>` : ''}
     ${t.purchase_firm ? `<div><span>Account</span><strong>${esc(t.purchase_firm)}${t.purchase_plan ? ' · ' + esc(t.purchase_plan) : ''}</strong></div><div><span>Order</span><strong>${esc(t.purchase_order || '—')}</strong></div><div><span>Verification</span><strong>${chip(t.purchase_status)}</strong></div>` : ''}
     <div><span>Opened</span><strong>${date(t.created_at)}</strong></div>
    </div>
    <form id="ticket-meta" class="form-grid" style="grid-template-columns:1fr;margin-top:18px">
     <div class="field"><label for="tm-status">Status</label><select class="input" id="tm-status" name="status">${statuses.map(s => `<option value="${s}" ${t.status === s ? 'selected' : ''}>${label(s)}</option>`).join('')}</select></div>
     <div class="field"><label for="tm-priority">Priority</label><select class="input" id="tm-priority" name="priority">${['low', 'normal', 'high', 'urgent'].map(s => `<option value="${s}" ${t.priority === s ? 'selected' : ''}>${label(s)}</option>`).join('')}</select></div>
     <button class="btn btn-ghost" type="submit">Update ticket</button>
    </form></aside>
   </div></div>`;
  view.querySelector('#reply-form').addEventListener('submit', async event => {
   event.preventDefault();
   const form = event.currentTarget, button = form.querySelector('button');
   if (!form.reportValidity()) return;
   button.disabled = true;
   try { await api(`/api/admin/tickets/${id}/messages`, {method: 'POST', body: formData(form)}); toast('Reply sent.'); ticket(id).catch(handleError); }
   catch (error) { handleError(error); button.disabled = false; }
  });
  view.querySelector('#ticket-meta').addEventListener('submit', async event => {
   event.preventDefault();
   try { await api('/api/admin/tickets/' + id, {method: 'PATCH', body: formData(event.currentTarget)}); toast('Ticket updated.'); ticket(id).catch(handleError); }
   catch (error) { handleError(error); }
  });
 }

 // ---------- Catalog (best picks) ----------
 let firms = [];
 const catalogFields = [['name', 'Firm name', 'text'], ['url', 'Official HTTPS URL', 'url'], ['offer', 'Offer headline', 'text'], ['code', 'Promo code', 'text'],
  ['offerUrl', 'Partner package / auto-promo URL', 'url'], ['expires', 'Offer expiry', 'date'], ['order', 'Editorial rank', 'number']];
 async function catalog() {
  loading();
  firms = await api('/api/catalog');
  renderCatalog();
 }
 function renderCatalog() {
  view.innerHTML = `<div class="view">
   ${topbar('CATALOG', 'Best picks & promo codes', 'Firms, offers and codes shown on the homepage and in trader dashboards.', `<button class="btn btn-ghost" id="add-firm">${icons.plus}Add firm</button><button class="btn btn-primary" id="save-catalog">${icons.check}Save catalog</button>`)}
   ${firms.length ? `<div class="list">${firms.map((f, i) => `<fieldset class="card firm-editor" data-index="${i}" style="margin:0">
    <div class="card-head"><div style="display:flex;gap:12px;align-items:center">${firmLogo(f.id, f.name)}<h2>${esc(f.name || 'New firm')}</h2>${f.featured ? '<span class="chip verified">Featured</span>' : ''}</div><button type="button" class="btn btn-danger btn-sm" data-remove-firm="${i}">${icons.trash}Remove</button></div>
    <div class="form-grid">${catalogFields.map(([key, text, type]) => `<div class="field"><label>${text}</label><input class="input" data-field="${key}" type="${type}" ${type === 'number' ? 'min="1" max="999"' : ''} value="${esc(f[key] ?? '')}"></div>`).join('')}
     <div class="field"><label class="label">Placement</label><label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" data-field="featured" ${f.featured ? 'checked' : ''}> Featured pick</label></div>
     <div class="field span-2"><label>Description</label><textarea class="input" data-field="description" maxlength="2000">${esc(f.description || '')}</textarea></div></div>
   </fieldset>`).join('')}</div>` : empty('catalog', 'No firms yet', 'Add the prop firms you promote.')}
  </div>`;
  view.querySelector('#add-firm').addEventListener('click', () => { capture(); firms.push({id: crypto.randomUUID(), name: 'New firm', mark: 'NF', description: '', url: '', order: firms.length + 1, featured: false}); renderCatalog(); view.querySelector('.firm-editor:last-child')?.scrollIntoView({behavior: 'smooth'}); });
  view.querySelectorAll('[data-remove-firm]').forEach(button => button.addEventListener('click', () => {
   capture();
   const firm = firms[Number(button.dataset.removeFirm)];
   if (!confirm(`Remove ${firm.name} from the catalog? Click Save catalog to apply.`)) return;
   firms.splice(Number(button.dataset.removeFirm), 1); renderCatalog();
  }));
  view.querySelector('#save-catalog').addEventListener('click', async event => {
   capture();
   if (firms.some(f => !Number.isInteger(f.order))) { toast('Every firm needs an editorial rank from 1 to 999.', 'error'); return; }
   event.currentTarget.disabled = true;
   try { await api('/api/catalog', {method: 'PUT', body: firms}); toast('Catalog saved.'); renderCatalog(); }
   catch (error) { handleError(error); event.currentTarget.disabled = false; }
  });
 }
 function capture() {
  view.querySelectorAll('.firm-editor[data-index]').forEach(editor => {
   const firm = firms[Number(editor.dataset.index)];
   editor.querySelectorAll('[data-field]').forEach(input => {
    const key = input.dataset.field;
    firm[key] = input.type === 'checkbox' ? input.checked : key === 'order' ? (input.value.trim() === '' ? NaN : Number(input.value)) : input.value.trim();
   });
   firm.mark = (firm.name || '').slice(0, 2).toUpperCase();
  });
 }

 // ---------- Pop-up + signups ----------
 async function popup() {
  loading();
  const [settings, leads] = await Promise.all([api('/api/popup'), api('/api/leads')]);
  const s = {type: 'register', delay: 6, scroll: 25, frequency: 'once', days: 7, devices: 'all', hideForMembers: true, ...settings};
  const option = (value, current, text) => `<option value="${value}" ${String(current) === String(value) ? 'selected' : ''}>${text}</option>`;
  view.innerHTML = `<div class="view">
   ${topbar('VISITOR POP-UP', 'Pop-up rules & email signups', 'Choose what the pop-up says, when it appears and how often each visitor sees it.')}
   <div class="grid grid-2">
    <section class="card"><form id="popup-form" class="form-grid">
     <div class="field span-2"><label style="display:flex;gap:10px;align-items:center;font-size:15px"><input type="checkbox" name="enabled" ${s.enabled ? 'checked' : ''}> Pop-up is live on the homepage</label></div>
     <div class="form-section">CONTENT</div>
     <div class="field span-2"><label for="pp-type">Pop-up type</label><select class="input" id="pp-type" name="type">${option('register', s.type, 'Register with Google (sends to sign-in)')}${option('signup', s.type, 'Name + email signup form')}${option('community', s.type, 'Community invite (Telegram, WhatsApp, Discord…)')}</select></div>
     <div class="field span-2"><label for="pp-title">Title</label><input class="input" id="pp-title" name="title" maxlength="120" required value="${esc(s.title || '')}" placeholder="Bought with a Fauj code?"></div>
     <div class="field span-2"><label for="pp-msg">Message</label><textarea class="input" id="pp-msg" name="message" maxlength="500" required placeholder="Register your accounts and get priority support.">${esc(s.message || '')}</textarea></div>
     <div class="field"><label for="pp-btn">Button text <span class="hint">(optional)</span></label><input class="input" id="pp-btn" name="buttonText" maxlength="40" value="${esc(s.buttonText || '')}" placeholder="Default for the type"></div>
     <div class="field" id="pp-url-field"><label for="pp-url">Community HTTPS URL</label><input class="input" id="pp-url" name="url" type="url" value="${esc(s.url || '')}" placeholder="https://t.me/…"></div>
     <div class="form-section">WHEN IT APPEARS</div>
     <div class="field"><label for="pp-delay">After (seconds on page)</label><input class="input" id="pp-delay" name="delay" type="number" min="0" max="120" value="${s.delay}"></div>
     <div class="field"><label for="pp-scroll">And after scrolling (% of page)</label><input class="input" id="pp-scroll" name="scroll" type="number" min="0" max="100" value="${s.scroll}"><span class="hint">0 = no scroll needed</span></div>
     <div class="field"><label for="pp-devices">Devices</label><select class="input" id="pp-devices" name="devices">${option('all', s.devices, 'Desktop and mobile')}${option('desktop', s.devices, 'Desktop only')}${option('mobile', s.devices, 'Mobile only')}</select></div>
     <div class="field"><label for="pp-freq">How often per visitor</label><select class="input" id="pp-freq" name="frequency">${option('once', s.frequency, 'Once (until you change the pop-up)')}${option('days', s.frequency, 'Once every few days')}${option('session', s.frequency, 'Once per visit')}${option('always', s.frequency, 'Every page load')}</select></div>
     <div class="field" id="pp-days-field"><label for="pp-days">Days between shows</label><input class="input" id="pp-days" name="days" type="number" min="1" max="90" value="${s.days}"></div>
     <div class="field span-2"><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="hideForMembers" ${s.hideForMembers !== false ? 'checked' : ''}> Don’t show to traders who are already signed in</label></div>
     <p class="fine span-2">Saving a change counts as a new pop-up, so visitors who dismissed the old one can see it again.</p>
     <div class="span-2"><button class="btn btn-primary" type="submit">${icons.check}Save pop-up</button></div>
    </form></section>
    <div class="grid" style="align-content:start">
     <section class="card"><div class="card-head"><h2>Preview</h2><span class="chip ${s.enabled ? 'verified' : 'closed'}" id="pp-live">${s.enabled ? 'Live' : 'Off'}</span></div><div class="popup-preview" id="pp-preview"></div><p class="fine" id="pp-rule" style="margin-top:12px"></p></section>
     <section class="card"><div class="card-head"><h2>Email signups</h2><span class="chip plain closed">${leads.length}</span></div>
      ${leads.length ? `<div class="list">${leads.map(row => { const p = JSON.parse(row.payload); return `<div class="code-card"><span class="avatar">${esc((p.name || '?').charAt(0).toUpperCase())}</span><div class="grow"><strong>${esc(p.name)}</strong><small>${esc(p.email)} · ${ago(row.updated_at)}</small></div></div>`; }).join('')}</div>` : '<p class="fine">No signups yet. They come from the “Name + email signup form” pop-up type.</p>'}
     </section>
    </div>
   </div></div>`;
  const form = view.querySelector('#popup-form');
  const sync = () => {
   const v = formData(form);
   view.querySelector('#pp-url-field').hidden = v.type !== 'community';
   view.querySelector('#pp-days-field').hidden = v.frequency !== 'days';
   const defaults = {register: 'Continue with Google', signup: 'Sign me up', community: 'Join our community'};
   view.querySelector('#pp-preview').innerHTML = `<div class="eyebrow" style="font-size:11px;letter-spacing:.14em;color:var(--mint);font-weight:700">JOIN THE FAUJ</div><h3>${esc(v.title || 'Your title')}</h3><p>${esc(v.message || 'Your message')}</p>${v.type === 'signup' ? '<div class="pv-fields"><span>Name</span><span>Email</span></div>' : ''}<span class="btn btn-primary btn-sm">${esc(v.buttonText || defaults[v.type])}</span>`;
   const often = {once: 'once per visitor', days: `at most every ${v.days || 7} days`, session: 'once per visit', always: 'on every page load'}[v.frequency];
   view.querySelector('#pp-rule').textContent = `Shows ${often}, after ${v.delay || 0}s${Number(v.scroll) ? ` and ${v.scroll}% scroll` : ''}, on ${({all: 'all devices', desktop: 'desktop only', mobile: 'mobile only'})[v.devices]}${form.hideForMembers.checked ? ', hidden for signed-in traders' : ''}.`;
  };
  form.addEventListener('input', sync); sync();
  form.addEventListener('submit', async event => {
   event.preventDefault();
   if (!form.reportValidity()) return;
   const body = formData(form);
   body.enabled = form.enabled.checked; body.hideForMembers = form.hideForMembers.checked;
   for (const key of ['delay', 'scroll', 'days']) body[key] = Number(body[key]);
   try { await api('/api/popup', {method: 'PUT', body}); toast('Pop-up saved.'); view.querySelector('#pp-live').className = 'chip ' + (body.enabled ? 'verified' : 'closed'); view.querySelector('#pp-live').textContent = body.enabled ? 'Live' : 'Off'; }
   catch (error) { handleError(error); }
  });
 }

 // ---------- Router ----------
 const pages = {overview, purchases, traders, tickets, promos, catalog, popup};
 function route() {
  const [page, id] = (location.hash.slice(1) || 'overview').split('/');
  const current = pages[page] ? page : 'overview';
  renderChrome(current);
  (current === 'tickets' && id ? ticket(id) : pages[current]()).catch(handleError);
  scrollTo({top: 0});
 }
 document.addEventListener('click', async event => {
  const target = event.target.closest('button');
  if (!target) return;
  if (target.dataset.filter) {
   const [section, key] = target.dataset.filter.split('.');
   filters[section][key] = target.dataset.value;
   pages[section]().catch(handleError);
  } else if (target.dataset.trader) {
   const next = target.dataset.next;
   if (next === 'blocked' && !confirm('Suspend this trader? They will be signed out and cannot sign in until restored.')) return;
   try { await api('/api/admin/traders/' + target.dataset.trader, {method: 'PATCH', body: {status: next}}); toast(next === 'blocked' ? 'Trader suspended.' : 'Access restored.'); traders().catch(handleError); }
   catch (error) { handleError(error); }
  }
 });
 let searchTimer;
 document.addEventListener('input', event => {
  const key = event.target.dataset?.search;
  if (!key) return;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
   filters[key].q = event.target.value.trim();
   const caret = event.target.selectionStart;
   await pages[key]().catch(handleError);
   const box = view.querySelector(`[data-search="${key}"]`);
   box?.focus(); box?.setSelectionRange(caret, caret);
  }, 350);
 });
 addEventListener('hashchange', route);
 route();
})();
