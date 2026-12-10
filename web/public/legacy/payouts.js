const payoutSnapshot = {
 asOf: '5 Dec 2026, 13:52 UTC',
 rows: [
  {name:'Tradeify Futures', logo:'tradeify.svg', markets:['futures'], total:50808885, count:34289},
  {name:'FundedNext', logo:'fundednext.png', markets:['forex'], total:23620876, count:21570},
  {name:'MyFundedFutures', logo:'mff.svg', markets:['futures'], total:22227696, count:20180},
  {name:'Breakout', logo:'breakout.png', markets:['crypto'], total:14288259, count:8166},
  {name:'Alpha Funded', logo:'alpha.svg', markets:['forex'], total:5614331, count:1984},
  {name:'Funded Trader Markets', logo:'ftm.svg', markets:['forex'], total:2429137, count:2636}
 ]
};
const payoutFilters = {period:'30d', market:'all', coverage:'all'};
const payoutUsd = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', minimumFractionDigits:0, maximumFractionDigits:2});
const payoutCount = new Intl.NumberFormat('en-US');
const payoutDate = new Intl.DateTimeFormat('en-GB', {dateStyle:'medium', timeStyle:'short', timeZone:'UTC'});
const payoutLogos = {'tradeify':'tradeify.svg','tradeify-futures':'tradeify.svg','fundednext':'fundednext.png',
 'myfundedfutures':'mff.svg','breakout':'breakout.png','alpha-funded':'alpha.svg','funded-trader-markets':'ftm.svg'};
let payoutFeed = null;
let payoutFeedPending = true;
(window.FF?.ready ? FF.payouts() : Promise.reject()).then(snapshot => { payoutFeed = snapshot; }).catch(() => {}).finally(() => {
 payoutFeedPending = false;
 // app.js (which defines escapeHTML) may not have run yet on fast connections: wait for the page.
 const render = () => {
  if (!document.querySelector('[data-sort="payouts"]')?.classList.contains('active')) return;
  const query = document.querySelector('#search').value.trim().toLowerCase();
  renderPayouts(document.querySelector('#firm-list'), query, document.activeElement?.dataset.payoutFilter);
 };
 document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', render, {once: true}) : render();
});

function renderPayouts(container, query, focusKey) {
 const {period, market, coverage} = payoutFilters;
 const feedRows = payoutFeed?.windows[period];
 const supported = Boolean(feedRows) || (period === '30d' && coverage === 'all');
 const rows = (feedRows || (supported ? payoutSnapshot.rows : [])).filter(row =>
  (coverage === 'all' || row.onChainProgram) &&
  (market === 'all' || row.markets.includes(market)) && row.name.toLowerCase().includes(query)
 );
 const buttons = (key, label, options) => `<fieldset class="payout-filter-group"><legend>${label}</legend><div class="payout-filter-options">${options.map(
  ([value, text]) => `<button type="button" data-payout-filter="${key}" data-value="${value}" aria-pressed="${value === payoutFilters[key]}">${text}</button>`
 ).join('')}</div></fieldset>`;
 const money = value => value == null ? '—' : payoutUsd.format(value);
 const asOf = payoutFeed
  ? `Feed coverage through at least ${payoutDate.format(new Date(payoutFeed.asOf))} UTC${Date.now() - Date.parse(payoutFeed.asOf) > 3600000 ? ' · Delayed' : ''}`
  : `Selected firms · 30-day snapshot as of ${payoutSnapshot.asOf}`;
 container.innerHTML = `
  <div class="payout-filters">
   ${buttons('period','Period',[['24h','Last 24 hours'],['7d','Last 7 days'],['30d','Last 30 days'],['all','All time']])}
   ${buttons('market','Market',[['all','All markets'],['futures','Futures'],['forex','Forex'],['crypto','Crypto / Perps']])}
   ${buttons('coverage','Firm coverage',[['all','All tracked firms'],['on-chain','On-chain programs']])}
  </div>
  <p class="preview-note">${asOf}</p>
  ${payoutFeed?.coverage ? `<p class="fine payout-coverage">${escapeHTML(payoutFeed.coverage)}. All time covers each firm’s tracked history.</p>` : ''}
  <div data-payout-results></div>`;
 const results = container.querySelector('[data-payout-results]');
 if (!rows.length) {
  const message = supported ? 'Try another firm name, market, or coverage option.' : 'The available snapshot covers the last 30 days and all tracked firms.';
  const title = payoutFeedPending ? 'Checking payout data…' : supported ? 'No matching firms' : 'No payout data for these filters';
  results.innerHTML = `<div class="empty-state"><h3>${title}</h3><p>${message}</p></div>`;
 } else {
  results.innerHTML = `<div class="payout-table" role="region" aria-label="Payout ranking table" tabindex="0"><table>
   <thead><tr><th scope="col">Firm</th><th scope="col">Verified on-chain ${payoutFeed?.coverage ? 'payments' : 'payouts'}</th><th scope="col">Count</th><th scope="col">Largest</th><th scope="col">Average</th><th scope="col">Latest ${payoutFeed?.coverage ? 'payment' : 'payout'}</th></tr></thead>
   <tbody>${rows.map(row => {
    const logo = row.logo || Object.hasOwn(payoutLogos,row.id) && payoutLogos[row.id];
    return `<tr>
    <th scope="row"><div class="payout-firm">${logo ? `<img src="/img/${logo}" alt="" width="84" height="32" loading="lazy">` : ''}<span>${escapeHTML(row.name)}${row.evidence ? `<small class="payout-evidence">${escapeHTML(row.evidence)}</small>` : ''}${period === 'all' && row.trackedSince ? `<small class="payout-evidence">Tracked since ${escapeHTML(row.trackedSince)}</small>` : ''}</span></div></th>
    <td>${money(row.total)}</td><td>${payoutCount.format(row.count)}</td><td>${money(row.largest)}</td>
    <td>${money(row.total / row.count)}</td><td>${row.latest ? `<strong>${money(row.latest.amount)}</strong><br><time datetime="${row.latest.at}">${payoutDate.format(new Date(row.latest.at))} UTC</time>` : '—'}</td>
   </tr>`;
   }).join('')}</tbody></table></div>
   <p class="fine">Figures cover tracked on-chain payments.${payoutFeed?.coverage ? ' USDC and RiseUSD are shown at USD face value.' : ''}${payoutFeed ? '' : ' Largest and latest are unavailable in the dated snapshot.'}</p>`;
 }
 container.querySelectorAll('[data-payout-filter]').forEach(control => control.addEventListener('click', () => {
  const {payoutFilter, value} = control.dataset;
  if (payoutFilters[payoutFilter] === value) return;
  payoutFilters[payoutFilter] = value;
  renderPayouts(container, query, payoutFilter);
 }));
 if (focusKey) container.querySelector(`[data-payout-filter="${focusKey}"][aria-pressed="true"]`)?.focus({preventScroll:true});
}
