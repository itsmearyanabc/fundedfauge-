// Trader dashboard: overview, purchased accounts, support tickets and profile.
(() => {
 const {esc, icons, api, toast, drawer, chip, label, date, ago, money, size, firmLogo, avatar, empty, skeleton, formData, copy, today} = UI;
 const view = document.querySelector('#view');
 const state = {user: null, receipts: false, catalog: [], purchases: [], tickets: [], accountFilter: 'all', ticketFilter: 'active'};
 const nav = [
  ['overview', 'Overview', 'home'],
  ['accounts', 'My accounts', 'wallet'],
  ['support', 'Support', 'support'],
  ['profile', 'Profile', 'user']
 ];
 const offerActive = firm => {
  if (!firm.expires) return true;
  const end = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(firm.expires) ? firm.expires + 'T23:59:59Z' : firm.expires);
  return Number.isNaN(end) || end >= Date.now();
 };
 const firmById = id => state.catalog.find(firm => firm.id === id);
 const unread = () => state.tickets.filter(ticket => ticket.user_unread).length;
 const firstName = () => (state.user?.name || 'trader').split(' ')[0];

 function handleError(error) {
  if (error.status === 401) { location.href = '/signin'; return; }
  toast(error.message, 'error');
 }

 function renderChrome(route) {
  const badge = unread();
  const link = ([id, text, icon], cls) => `<a class="${cls}${route === id ? ' active' : ''}" href="#${id}" ${route === id ? 'aria-current="page"' : ''}>${icons[icon]}<span>${text}</span>${id === 'support' && badge ? `<span class="nav-badge">${badge}</span>` : ''}</a>`;
  document.querySelector('#side-nav').innerHTML = '<div class="nav-label">MENU</div>' + nav.map(item => link(item, 'nav-link')).join('');
  document.querySelector('#tab-nav').innerHTML = nav.map(item => link(item, '')).join('');
  const user = state.user;
  document.querySelector('#user-chip').innerHTML = `${avatar(user.avatar, user.name)}<div><strong>${esc(user.name || 'Trader')}</strong><small>${esc(user.email)}</small></div>`;
  document.querySelector('#mobile-avatar').innerHTML = avatar(user.avatar, user.name, 34);
 }

 const topbar = (eyebrow, title, text, actions = '') => `<div class="topbar"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1>${text ? `<p>${esc(text)}</p>` : ''}</div>${actions ? `<div class="topbar-actions">${actions}</div>` : ''}</div>`;
 const addButton = (text = 'Add account') => `<button class="btn btn-primary" data-add-account>${icons.plus}${esc(text)}</button>`;

 // ---------- Overview ----------
 function overview() {
  const live = state.purchases.filter(p => p.status !== 'rejected');
  const accounts = live.reduce((sum, p) => sum + p.quantity, 0);
  const verified = state.purchases.filter(p => p.status === 'verified').reduce((sum, p) => sum + p.quantity, 0);
  const spend = currency => live.filter(p => p.currency === currency && p.price != null).reduce((sum, p) => sum + p.price, 0);
  const usd = spend('USD'), inr = spend('INR');
  const openTickets = state.tickets.filter(t => !['resolved', 'closed'].includes(t.status)).length;
  const activity = [
   ...state.purchases.map(p => ({at: p.updated_at, icon: p.status === 'verified' ? 'check' : 'wallet', text: p.status === 'verified' ? `<strong>${esc(p.firm_name)}</strong> was verified by FundedFauj` : p.status === 'rejected' ? `<strong>${esc(p.firm_name)}</strong> could not be verified` : `You logged <strong>${esc(p.firm_name)}</strong> ×${p.quantity}`, href: '#accounts'})),
   ...state.tickets.map(t => ({at: t.updated_at, icon: 'support', text: t.last_reply_by === 'admin' ? `Support replied on <strong>${esc(t.subject)}</strong>` : `You updated <strong>${esc(t.subject)}</strong>`, href: '#support/' + t.id}))
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
  const codes = state.catalog.filter(firm => firm.code && offerActive(firm)).sort((a, b) => a.order - b.order);
  view.innerHTML = `<div class="view">
   ${topbar('DASHBOARD', `Hi ${firstName()} 👋`, 'Your funded accounts, verification status and support in one place.', addButton())}
   ${state.purchases.length ? '' : `<div class="welcome"><span class="spark">✳</span><div><h2>Log the accounts you bought with a FundedFauj code</h2><p>Add each purchase with its order ID and receipt. Once verified, we can step in quickly if you ever have a payout or account problem.</p></div><button class="btn btn-violet" data-add-account>${icons.plus}Add your first account</button></div>`}
   <div class="stats">
    <div class="stat"><div class="label">${icons.wallet}Accounts logged</div><div class="value">${accounts}</div><div class="hint">${state.purchases.length} purchase ${state.purchases.length === 1 ? 'entry' : 'entries'}</div></div>
    <div class="stat violet"><div class="label">${icons.shield}Verified</div><div class="value">${verified}</div><div class="hint">${accounts - verified > 0 ? `${accounts - verified} awaiting review` : 'All caught up'}</div></div>
    <div class="stat amber"><div class="label">${icons.chart}Total spend</div><div class="value">${usd || !inr ? money(usd, 'USD') : money(inr, 'INR')}</div><div class="hint">${usd && inr ? '+ ' + money(inr, 'INR') : 'Across logged accounts'}</div></div>
    <div class="stat blue"><div class="label">${icons.support}Open tickets</div><div class="value">${openTickets}</div><div class="hint">${unread() ? `${unread()} new ${unread() === 1 ? 'reply' : 'replies'}` : 'No new replies'}</div></div>
   </div>
   <div class="grid grid-2">
    <section class="card"><div class="card-head"><h2>Recent activity</h2><a href="#accounts">View accounts</a></div>
     ${activity.length ? `<div class="timeline">${activity.map(item => `<a class="timeline-item" href="${item.href}" style="text-decoration:none"><span class="ico">${icons[item.icon]}</span><div><p>${item.text}</p><small>${ago(item.at)}</small></div></a>`).join('')}</div>`
      : `<p class="fine">Nothing yet. Your purchases and support replies will appear here.</p>`}
    </section>
    <section class="card"><div class="card-head"><h2>FundedFauj promo codes</h2><a href="/#rankings">Best picks</a></div>
     ${codes.length ? `<div class="list">${codes.map(firm => `<div class="code-card">${firmLogo(firm.id, firm.name)}<div class="grow"><strong>${esc(firm.name)}</strong><small>${esc(firm.offer || 'Use at checkout')}</small></div><button class="code" data-copy="${esc(firm.code)}" title="Copy code">${esc(firm.code)}</button></div>`).join('')}</div>`
      : `<p class="fine">No active codes right now. Check the best picks for current offers.</p>`}
     <div style="margin-top:16px"><button class="btn btn-ghost btn-block" data-new-ticket>${icons.support}Need help? Raise a ticket</button></div>
    </section>
   </div></div>`;
 }

 // ---------- Accounts ----------
 function purchaseCard(p) {
  const pending = p.status === 'pending';
  const meta = [
   [icons.tag, label(p.account_type)],
   p.plan_name && [icons.file, esc(p.plan_name)],
   [icons.calendar, date(p.purchased_at)],
   p.price != null && [icons.wallet, money(p.price, p.currency)],
   p.order_id && [icons.ticket, 'Order ' + esc(p.order_id)],
   p.promo_code && [icons.spark, 'Code ' + esc(p.promo_code)]
  ].filter(Boolean);
  return `<article class="account-card">
   ${firmLogo(p.firm_id, p.firm_name)}
   <div><h3>${esc(p.firm_name)}${p.account_size != null ? ' · ' + size(p.account_size) : ''}<span class="chip plain closed">×${p.quantity}</span>${chip(p.status)}</h3>
    <div class="meta">${meta.map(([icon, text]) => `<span>${icon}${text}</span>`).join('')}</div>
    <div class="meta"><span>${icons.user}${esc(p.buyer_name)} · ${esc(p.buyer_email)}</span>${p.account_login ? `<span>${icons.shield}Login ${esc(p.account_login)}</span>` : ''}</div>
    ${p.admin_note ? `<div class="note"><strong>FundedFauj:</strong> ${esc(p.admin_note)}</div>` : ''}
   </div>
   <div class="account-actions">
    ${p.has_receipt ? `<a class="btn btn-ghost btn-sm" href="/api/user/purchases/${p.id}/receipt" target="_blank" rel="noopener">${icons.file}Receipt</a>` : state.receipts && p.status !== 'verified' ? `<button class="btn btn-ghost btn-sm" data-upload="${p.id}">${icons.upload}Receipt</button>` : ''}
    <button class="icon-btn" data-help="${p.id}" title="Get help with this account" aria-label="Get help with this account">${icons.support}</button>
    ${pending ? `<button class="icon-btn" data-edit="${p.id}" title="Edit" aria-label="Edit">${icons.edit}</button><button class="icon-btn" data-delete="${p.id}" title="Delete" aria-label="Delete">${icons.trash}</button>` : ''}
   </div></article>`;
 }
 function accounts() {
  const filters = [['all', 'All'], ['pending', 'Pending'], ['verified', 'Verified'], ['rejected', 'Rejected']];
  const rows = state.purchases.filter(p => state.accountFilter === 'all' || p.status === state.accountFilter);
  view.innerHTML = `<div class="view">
   ${topbar('MY ACCOUNTS', 'Funded accounts you bought', 'Add every account you buy through FundedFauj. Our team verifies each entry against partner records.', addButton())}
   <div class="toolbar"><div class="segmented" role="group" aria-label="Filter accounts">${filters.map(([value, text]) => `<button data-account-filter="${value}" aria-pressed="${state.accountFilter === value}">${text}${value === 'all' ? '' : ` · ${state.purchases.filter(p => p.status === value).length}`}</button>`).join('')}</div></div>
   ${rows.length ? `<div class="list">${rows.map(purchaseCard).join('')}</div>`
    : state.purchases.length ? empty('wallet', 'Nothing in this view', 'Try another filter.')
    : empty('wallet', 'No accounts yet', 'Bought a funded account or challenge with a FundedFauj code? Add it here with the order details.', `<button class="btn btn-primary" data-add-account>${icons.plus}Add account</button>`)}
  </div>`;
 }

 function purchaseForm(existing = {}, presetFirm = '') {
  const firmId = existing.firm_id || presetFirm;
  const preset = firmById(firmId);
  const value = key => esc(existing[key] ?? '');
  const firms = [...state.catalog].sort((a, b) => a.order - b.order);
  return `<form id="purchase-form" class="form-grid" novalidate>
   <div class="form-section">THE ACCOUNT</div>
   <div class="field span-2"><label for="pf-firm">Prop firm</label><select class="input" id="pf-firm" name="firm_id" required>
    <option value="">Choose a firm…</option>${firms.map(f => `<option value="${esc(f.id)}" ${f.id === firmId ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}<option value="other" ${firmId === 'other' ? 'selected' : ''}>Other firm</option></select></div>
   <div class="field span-2" id="pf-other" ${firmId === 'other' ? '' : 'hidden'}><label for="pf-firm-name">Firm name</label><input class="input" id="pf-firm-name" name="firm_name" maxlength="100" value="${firmId === 'other' ? value('firm_name') : ''}"></div>
   <div class="field"><label for="pf-type">Account type</label><select class="input" id="pf-type" name="account_type">${['instant', 'evaluation', 'other'].map(t => `<option value="${t}" ${existing.account_type === t ? 'selected' : ''}>${label(t)}</option>`).join('')}</select></div>
   <div class="field"><label for="pf-plan">Plan name</label><input class="input" id="pf-plan" name="plan_name" maxlength="100" placeholder="e.g. Instant Pro" value="${value('plan_name')}"></div>
   <div class="field"><label for="pf-size">Account size (USD)</label><input class="input" id="pf-size" name="account_size" inputmode="decimal" placeholder="100000" value="${value('account_size')}"></div>
   <div class="field"><label for="pf-qty">Number of accounts</label><input class="input" id="pf-qty" name="quantity" type="number" min="1" max="1000" value="${existing.quantity || 1}" required></div>
   <div class="form-section">CHECKOUT DETAILS</div>
   <div class="field"><label for="pf-buyer">Name used at checkout</label><input class="input" id="pf-buyer" name="buyer_name" maxlength="100" required value="${existing.buyer_name ? value('buyer_name') : esc(state.user.name)}"></div>
   <div class="field"><label for="pf-email">Email used at checkout</label><input class="input" id="pf-email" name="buyer_email" type="email" maxlength="254" required value="${existing.buyer_email ? value('buyer_email') : esc(state.user.email)}"></div>
   <div class="field"><label for="pf-order">Order / invoice ID</label><input class="input" id="pf-order" name="order_id" maxlength="100" placeholder="From the confirmation email" value="${value('order_id')}"></div>
   <div class="field"><label for="pf-code">Promo code used</label><input class="input" id="pf-code" name="promo_code" maxlength="80" value="${existing.promo_code ? value('promo_code') : esc(preset?.code || '')}"></div>
   <div class="field"><label for="pf-price">Price paid</label><div class="input-group"><input class="input" id="pf-price" name="price" inputmode="decimal" placeholder="0.00" value="${value('price')}"><select class="input" name="currency" aria-label="Currency">${['USD', 'INR'].map(c => `<option ${existing.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div>
   <div class="field"><label for="pf-date">Purchase date</label><input class="input" id="pf-date" name="purchased_at" type="date" max="${today()}" required value="${existing.purchased_at ? value('purchased_at') : today()}"></div>
   <div class="field span-2"><label for="pf-login">Trading account login ID <span class="hint">(optional)</span></label><input class="input" id="pf-login" name="account_login" maxlength="100" autocomplete="off" value="${value('account_login')}">
    <span class="warn-line">${icons.alert}Never enter your trading account password. FundedFauj will never ask for it.</span></div>
   <div class="field span-2"><label for="pf-notes">Notes <span class="hint">(optional)</span></label><textarea class="input" id="pf-notes" name="notes" maxlength="1000" placeholder="Anything we should know">${value('notes')}</textarea></div>
   ${state.receipts && !existing.has_receipt ? `<div class="field span-2"><span class="label">Receipt <span class="hint">(optional, speeds up verification)</span></span>${dropzone()}</div>` : ''}
  </form>`;
 }
 const dropzone = () => `<label class="dropzone" data-dropzone>${icons.upload}<strong>Drop your receipt here or browse</strong><span class="hint">PNG, JPEG, WebP or PDF · up to 5 MB</span><input type="file" name="receipt" accept="image/png,image/jpeg,image/webp,application/pdf" class="sr-only"><span data-file-name class="hint"></span></label>`;
 function wireDropzone(root) {
  const zone = root.querySelector('[data-dropzone]');
  if (!zone) return;
  const input = zone.querySelector('input');
  const show = () => { zone.querySelector('[data-file-name]').textContent = input.files[0] ? `Selected: ${input.files[0].name}` : ''; };
  input.addEventListener('change', show);
  zone.addEventListener('dragover', event => { event.preventDefault(); zone.classList.add('drag'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag'));
  zone.addEventListener('drop', event => { event.preventDefault(); zone.classList.remove('drag'); if (event.dataTransfer.files[0]) { input.files = event.dataTransfer.files; show(); } });
 }
 async function uploadReceipt(id, file) {
  if (file.size > 5 * 1024 * 1024) throw new UI.ApiError('Receipts must be 5 MB or smaller.', 413);
  return api(`/api/user/purchases/${id}/receipt`, {method: 'PUT', raw: file});
 }

 function openPurchase(existing = null, presetFirm = '') {
  const panel = drawer({
   title: existing ? 'Edit account' : 'Add a purchased account',
   subtitle: existing ? 'You can edit entries until they are reviewed.' : 'Tell us what you bought so we can verify it and support you later.',
   content: purchaseForm(existing || {}, presetFirm),
   footer: `<span class="form-error" role="alert"></span><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-save>${icons.check}${existing ? 'Save changes' : 'Add account'}</button>`
  });
  const form = panel.root.querySelector('form');
  const errorBox = panel.root.querySelector('.form-error');
  wireDropzone(panel.root);
  form.firm_id.addEventListener('change', () => {
   panel.root.querySelector('#pf-other').hidden = form.firm_id.value !== 'other';
   const firm = firmById(form.firm_id.value);
   if (firm?.code && (!form.promo_code.value || state.catalog.some(f => f.code === form.promo_code.value))) form.promo_code.value = firm.code;
  });
  const save = panel.root.querySelector('[data-save]');
  const submit = async () => {
   if (!form.reportValidity()) return;
   errorBox.textContent = '';
   save.disabled = true;
   const data = formData(form);
   const file = form.receipt?.files?.[0];
   delete data.receipt;
   data.quantity = Number(data.quantity);
   try {
    const result = existing ? await api(`/api/user/purchases/${existing.id}`, {method: 'PATCH', body: data}) : await api('/api/user/purchases', {method: 'POST', body: data});
    let purchase = result.purchase;
    if (file) {
     try { purchase = (await uploadReceipt(purchase.id, file)).purchase; }
     catch (error) { toast('Account saved, but the receipt upload failed: ' + error.message, 'error'); }
    }
    state.purchases = existing ? state.purchases.map(p => p.id === purchase.id ? purchase : p) : [purchase, ...state.purchases];
    if (!state.user.onboarded) markOnboarded();
    panel.close();
    toast(existing ? 'Account updated.' : 'Account added. We will review it shortly.');
    if (location.hash !== '#accounts') location.hash = '#accounts'; else route();
   } catch (error) {
    if (error.status === 401) return handleError(error);
    errorBox.textContent = error.message;
   } finally { save.disabled = false; }
  };
  save.addEventListener('click', submit);
  form.addEventListener('submit', event => { event.preventDefault(); submit(); });
 }

 function openUpload(id) {
  const panel = drawer({title: 'Upload receipt', subtitle: 'A receipt or order confirmation screenshot helps us verify faster.', content: dropzone(),
   footer: `<span class="form-error" role="alert"></span><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-save>${icons.upload}Upload</button>`});
  wireDropzone(panel.root);
  panel.root.querySelector('[data-save]').addEventListener('click', async event => {
   const file = panel.root.querySelector('input[type=file]').files[0];
   const errorBox = panel.root.querySelector('.form-error');
   if (!file) { errorBox.textContent = 'Choose a file first.'; return; }
   event.currentTarget.disabled = true;
   try {
    const {purchase} = await uploadReceipt(id, file);
    state.purchases = state.purchases.map(p => p.id === id ? purchase : p);
    panel.close(); toast('Receipt uploaded.'); route();
   } catch (error) { errorBox.textContent = error.message; event.currentTarget.disabled = false; }
  });
 }

 async function deletePurchase(id) {
  const p = state.purchases.find(entry => entry.id === id);
  if (!p || !confirm(`Delete the ${p.firm_name} entry? This cannot be undone.`)) return;
  try {
   await api(`/api/user/purchases/${id}`, {method: 'DELETE'});
   state.purchases = state.purchases.filter(entry => entry.id !== id);
   toast('Entry deleted.'); route();
  } catch (error) { handleError(error); }
 }

 // ---------- Support ----------
 function support() {
  const filters = [['active', 'Active'], ['all', 'All']];
  const rows = state.tickets.filter(t => state.ticketFilter === 'all' || !['resolved', 'closed'].includes(t.status));
  view.innerHTML = `<div class="view">
   ${topbar('SUPPORT', 'Help & complaints', 'Raise a ticket about payouts, account access, discounts or refunds. We reply here.', `<button class="btn btn-primary" data-new-ticket>${icons.plus}New ticket</button>`)}
   <div class="toolbar"><div class="segmented" role="group" aria-label="Filter tickets">${filters.map(([value, text]) => `<button data-ticket-filter="${value}" aria-pressed="${state.ticketFilter === value}">${text}</button>`).join('')}</div></div>
   ${rows.length ? `<div class="list">${rows.map(t => `<a class="ticket-row" href="#support/${t.id}"><span class="dot ${t.user_unread ? '' : 'read'}" aria-label="${t.user_unread ? 'New reply' : ''}"></span><div class="body"><h3>${esc(t.subject)}</h3><div class="meta"><span>${esc(label(t.category))}</span>${t.purchase_firm ? `<span>${icons.wallet}${esc(t.purchase_firm)}</span>` : ''}<span>${icons.clock}Updated ${ago(t.updated_at)}</span></div></div>${chip(t.status)}</a>`).join('')}</div>`
    : empty('support', state.tickets.length ? 'No active tickets' : 'No tickets yet', state.tickets.length ? 'Everything is resolved. Switch to All to see past tickets.' : 'If something goes wrong with an account you bought, open a ticket and our team will help.', `<button class="btn btn-primary" data-new-ticket>${icons.plus}New ticket</button>`)}
  </div>`;
 }

 function openTicketForm(purchaseId = '') {
  const categories = ['payout', 'account-access', 'promo-code', 'refund', 'rules', 'other'];
  const panel = drawer({
   title: 'New support ticket', subtitle: 'Describe the problem and our team will get back to you here.',
   content: `<form class="form-grid" novalidate>
    <div class="field"><label for="tf-cat">Topic</label><select class="input" id="tf-cat" name="category" required>${categories.map(c => `<option value="${c}">${label(c)}</option>`).join('')}</select></div>
    <div class="field"><label for="tf-acc">Related account</label><select class="input" id="tf-acc" name="purchase_id"><option value="">Not about a specific account</option>${state.purchases.map(p => `<option value="${p.id}" ${p.id === purchaseId ? 'selected' : ''}>${esc(p.firm_name)}${p.account_size != null ? ' · ' + size(p.account_size) : ''} · ${date(p.purchased_at)}</option>`).join('')}</select></div>
    <div class="field span-2"><label for="tf-subject">Subject</label><input class="input" id="tf-subject" name="subject" maxlength="150" required placeholder="e.g. Payout pending for 10 days"></div>
    <div class="field span-2"><label for="tf-msg">What happened?</label><textarea class="input" id="tf-msg" name="message" maxlength="5000" required placeholder="Include dates, amounts and anything the firm told you."></textarea></div>
   </form>`,
   footer: `<span class="form-error" role="alert"></span><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-save>${icons.arrow}Submit ticket</button>`
  });
  const form = panel.root.querySelector('form');
  const save = panel.root.querySelector('[data-save]');
  save.addEventListener('click', async () => {
   if (!form.reportValidity()) return;
   save.disabled = true;
   try {
    const {ticket} = await api('/api/user/tickets', {method: 'POST', body: formData(form)});
    state.tickets = (await api('/api/user/tickets')).tickets;
    panel.close(); toast('Ticket submitted. We will reply here.');
    location.hash = '#support/' + ticket.id;
   } catch (error) {
    if (error.status === 401) return handleError(error);
    panel.root.querySelector('.form-error').textContent = error.message; save.disabled = false;
   }
  });
 }

 async function ticketView(id) {
  view.innerHTML = `<div class="view">${skeleton(1, 60)}<div style="height:16px"></div>${skeleton(3, 90)}</div>`;
  let data;
  try { data = await api('/api/user/tickets/' + id); }
  catch (error) {
   if (error.status === 401) return handleError(error);
   view.innerHTML = empty('support', 'Ticket not found', 'It may have been removed.', '<a class="btn btn-ghost" href="#support">Back to support</a>');
   return;
  }
  const {ticket, messages} = data;
  state.tickets = state.tickets.map(t => t.id === id ? {...t, user_unread: 0} : t);
  renderChrome('support');
  const done = ['resolved', 'closed'].includes(ticket.status);
  view.innerHTML = `<div class="view">
   <a class="btn btn-ghost btn-sm" href="#support" style="margin-bottom:18px">${icons.back}All tickets</a>
   ${topbar(label(ticket.category).toUpperCase(), ticket.subject, '', chip(ticket.status))}
   <div class="ticket-layout">
    <section>
     <div class="thread">${messages.map(m => `<div class="bubble ${m.author_type === 'trader' ? 'mine' : 'theirs'}"><div class="who">${m.author_type === 'trader' ? 'You' : '✳ FundedFauj support'} · ${ago(m.created_at)}</div>${esc(m.body)}</div>`).join('')}</div>
     <form class="composer" id="reply-form"><label class="sr-only" for="reply-body">Your reply</label><textarea class="input" id="reply-body" name="body" maxlength="5000" required placeholder="${done ? 'Reply to reopen this ticket…' : 'Write a reply…'}"></textarea>
      <div class="composer-row"><span class="fine">${done ? 'This ticket is ' + label(ticket.status).toLowerCase() + '. Replying reopens it.' : 'Our team usually replies within one business day.'}</span><button class="btn btn-primary" type="submit">${icons.arrow}Send reply</button></div></form>
    </section>
    <aside class="card"><h2 style="font-size:16px;margin-bottom:14px">Ticket details</h2><div class="facts">
     <div><span>Status</span><strong>${esc(label(ticket.status))}</strong></div>
     <div><span>Topic</span><strong>${esc(label(ticket.category))}</strong></div>
     ${ticket.purchase_firm ? `<div><span>Account</span><strong>${esc(ticket.purchase_firm)}${ticket.purchase_plan ? ' · ' + esc(ticket.purchase_plan) : ''}</strong></div>` : ''}
     <div><span>Opened</span><strong>${date(ticket.created_at)}</strong></div>
     <div><span>Last update</span><strong>${ago(ticket.updated_at)}</strong></div>
    </div>${done ? '' : `<button class="btn btn-ghost btn-block" id="close-ticket" style="margin-top:18px">${icons.check}Mark as resolved</button>`}</aside>
   </div></div>`;
  view.querySelector('#reply-form').addEventListener('submit', async event => {
   event.preventDefault();
   const form = event.currentTarget, button = form.querySelector('button');
   if (!form.reportValidity()) return;
   button.disabled = true;
   try {
    await api(`/api/user/tickets/${id}/messages`, {method: 'POST', body: {body: form.body.value}});
    state.tickets = (await api('/api/user/tickets')).tickets;
    toast('Reply sent.'); ticketView(id);
   } catch (error) { handleError(error); button.disabled = false; }
  });
  view.querySelector('#close-ticket')?.addEventListener('click', async () => {
   try {
    await api(`/api/user/tickets/${id}/close`, {method: 'POST'});
    state.tickets = (await api('/api/user/tickets')).tickets;
    toast('Ticket closed. Reply any time to reopen it.'); ticketView(id);
   } catch (error) { handleError(error); }
  });
  view.querySelector('.thread .bubble:last-child')?.scrollIntoView({block: 'nearest'});
 }

 // ---------- Profile ----------
 function profile() {
  const user = state.user;
  view.innerHTML = `<div class="view">
   ${topbar('PROFILE', 'Your details', 'We use these to contact you about verification and support.')}
   <div class="grid grid-2">
    <section class="card"><form id="profile-form" class="form-grid">
     <div class="field span-2" style="display:flex;align-items:center;gap:14px;grid-template-columns:none">${avatar(user.avatar, user.name, 56)}<div><strong>${esc(user.email)}</strong><div class="fine">Signed in with Google · member since ${date(user.createdAt)}</div></div></div>
     <div class="field span-2"><label for="pr-name">Full name</label><input class="input" id="pr-name" name="name" maxlength="100" required value="${esc(user.name)}"></div>
     <div class="field"><label for="pr-phone">WhatsApp / phone</label><input class="input" id="pr-phone" name="phone" maxlength="30" inputmode="tel" placeholder="+91 98765 43210" value="${esc(user.phone)}"></div>
     <div class="field"><label for="pr-country">Country</label><input class="input" id="pr-country" name="country" maxlength="60" placeholder="India" value="${esc(user.country)}"></div>
     <div class="span-2"><button class="btn btn-primary" type="submit">${icons.check}Save profile</button></div>
    </form></section>
    <section class="card"><div class="card-head"><h2>Privacy & security</h2></div>
     <div class="facts"><div><span>Sign-in</span><strong>Google</strong></div><div><span>Accounts logged</span><strong>${state.purchases.length}</strong></div><div><span>Tickets</span><strong>${state.tickets.length}</strong></div></div>
     <p class="fine" style="margin-top:16px">FundedFauj never asks for your trading account passwords. We store the purchase details you add so we can verify them with partner firms and help you with support.</p>
     <form method="post" action="/auth/logout" style="margin-top:16px"><button class="btn btn-danger btn-block" type="submit">${icons.logout}Sign out</button></form>
    </section>
   </div></div>`;
  view.querySelector('#profile-form').addEventListener('submit', async event => {
   event.preventDefault();
   const form = event.currentTarget, button = form.querySelector('button');
   if (!form.reportValidity()) return;
   button.disabled = true;
   try { state.user = (await api('/api/user/profile', {method: 'PATCH', body: formData(form)})).user; renderChrome('profile'); toast('Profile saved.'); }
   catch (error) { handleError(error); }
   finally { button.disabled = false; }
  });
 }

 // ---------- Onboarding ----------
 let onboardingPick = '';
 function welcome() {
  const firms = [...state.catalog].sort((a, b) => a.order - b.order);
  view.innerHTML = `<div class="view onboard">
   <span class="step-pill">✳ WELCOME, ${esc(firstName().toUpperCase())}</span>
   <h1>Which firm did you buy from?</h1>
   <p>Pick the prop firm you bought a funded account or challenge from with a FundedFauj code. You can add more later.</p>
   <div class="firm-picker">${firms.map(f => `<button class="firm-option" data-pick="${esc(f.id)}" aria-pressed="${onboardingPick === f.id}">${firmLogo(f.id, f.name)}<span>${esc(f.name)}</span></button>`).join('')}<button class="firm-option" data-pick="other" aria-pressed="${onboardingPick === 'other'}"><span class="firm-logo">+</span><span>Another firm</span></button></div>
   <div class="auth-actions"><button class="btn btn-primary" data-onboard-continue ${onboardingPick ? '' : 'disabled'}>${icons.arrow}Add the account details</button><button class="btn btn-ghost" data-onboard-skip>I'll do this later</button></div>
  </div>`;
 }
 async function markOnboarded() {
  state.user.onboarded = true;
  try { await api('/api/user/profile', {method: 'PATCH', body: {onboarded: true}}); } catch {}
 }

 // ---------- Router + events ----------
 function route() {
  const [page, id] = (location.hash.slice(1) || 'overview').split('/');
  const known = nav.some(([key]) => key === page) || page === 'welcome';
  const current = known ? page : 'overview';
  renderChrome(current);
  if (current === 'support' && id) return ticketView(id);
  ({overview, accounts, support, profile, welcome})[current]();
  view.focus({preventScroll: true});
  if (!id) scrollTo({top: 0});
 }

 document.addEventListener('click', event => {
  const target = event.target.closest('button,a');
  if (!target) return;
  const data = target.dataset;
  if ('addAccount' in data) openPurchase();
  else if ('newTicket' in data) openTicketForm();
  else if (data.help) openTicketForm(data.help);
  else if (data.edit) openPurchase(state.purchases.find(p => p.id === data.edit));
  else if (data.delete) deletePurchase(data.delete);
  else if (data.upload) openUpload(data.upload);
  else if (data.copy) copy(data.copy);
  else if (data.accountFilter) { state.accountFilter = data.accountFilter; accounts(); }
  else if (data.ticketFilter) { state.ticketFilter = data.ticketFilter; support(); }
  else if (data.pick) {
   onboardingPick = data.pick;
   document.querySelectorAll('[data-pick]').forEach(button => button.setAttribute('aria-pressed', button.dataset.pick === data.pick));
   document.querySelector('[data-onboard-continue]').disabled = false;
  }
  else if ('onboardContinue' in data) openPurchase(null, onboardingPick);
  else if ('onboardSkip' in data) { markOnboarded(); location.hash = '#overview'; }
 });
 addEventListener('hashchange', route);

 (async () => {
  view.innerHTML = `<div class="view">${skeleton(1, 70)}<div style="height:18px"></div><div class="stats">${Array.from({length: 4}, () => '<div class="skeleton" style="height:118px"></div>').join('')}</div>${skeleton(2, 180)}</div>`;
  try {
   const [profileData, purchases, tickets, catalog] = await Promise.all([
    api('/api/user/profile'), api('/api/user/purchases'), api('/api/user/tickets'), api('/api/catalog').catch(() => [])
   ]);
   Object.assign(state, {user: profileData.user, receipts: profileData.receipts, purchases: purchases.purchases, tickets: tickets.tickets, catalog: Array.isArray(catalog) ? catalog : []});
  } catch (error) {
   if (error.status === 401) { location.href = '/signin'; return; }
   view.innerHTML = empty('alert', 'We could not load your dashboard', error.message, '<a class="btn btn-primary" href="/dashboard">Try again</a>');
   return;
  }
  if (!state.user.onboarded && !state.purchases.length && !location.hash) location.hash = '#welcome';
  else route();
 })();
})();
