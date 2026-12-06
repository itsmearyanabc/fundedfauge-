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
const payoutUsd = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', maximumFractionDigits:0});
const payoutCount = new Intl.NumberFormat('en-US');

function renderPayouts(container, query) {
 const {period, market, coverage} = payoutFilters;
 const supported = period === '30d' && coverage === 'all';
 const rows = supported ? payoutSnapshot.rows.filter(row =>
  (market === 'all' || row.markets.includes(market)) && row.name.toLowerCase().includes(query)
 ) : [];
 const select = (key, label, options) => `<label>${label}<select data-payout-filter="${key}">${options.map(
  ([value, text]) => `<option value="${value}"${value === payoutFilters[key] ? ' selected' : ''}>${text}</option>`
 ).join('')}</select></label>`;
 const money = value => value == null ? '—' : payoutUsd.format(value);
 container.innerHTML = `
  <div class="payout-filters">
   ${select('period','Period',[['24h','Last 24 hours'],['7d','Last 7 days'],['30d','Last 30 days'],['all','All time']])}
   ${select('market','Market',[['all','All markets'],['futures','Futures'],['forex','Forex'],['crypto','Crypto / Perps']])}
   ${select('coverage','Firm coverage',[['all','All firms in snapshot'],['on-chain','On-chain programs']])}
  </div>
  <p class="preview-note">Selected firms · 30-day snapshot as of ${payoutSnapshot.asOf}</p>
  <div data-payout-results></div>`;
 const results = container.querySelector('[data-payout-results]');
 if (!rows.length) {
  const message = supported ? 'Try another firm name or market.' : 'Choose Last 30 days and All firms in snapshot to view the available figures.';
  results.innerHTML = `<div class="empty-state"><h3>${supported ? 'No matching firms' : 'No snapshot for these filters'}</h3><p>${message}</p></div>`;
 } else {
  results.innerHTML = `<div class="payout-table" role="region" aria-label="Payout ranking table" tabindex="0"><table>
   <thead><tr><th scope="col">Firm</th><th scope="col">Verified on-chain payouts</th><th scope="col">Verified payout count</th><th scope="col">Largest</th><th scope="col">Average</th><th scope="col">Latest payout</th></tr></thead>
   <tbody>${rows.map(row => `<tr>
    <th scope="row"><div class="payout-firm"><img src="/assets/${row.logo}" alt="" width="84" height="32" loading="lazy"><span>${row.name}</span></div></th>
    <td>${money(row.total)}</td><td>${payoutCount.format(row.count)}</td><td>${money(row.largest)}</td>
    <td>${money(row.total / row.count)}</td><td>${row.latest ?? '—'}</td>
   </tr>`).join('')}</tbody></table></div>
   <p class="fine">Figures cover tracked on-chain payments. Averages are rounded. A dash marks a field unavailable in this snapshot.</p>`;
 }
 container.querySelectorAll('[data-payout-filter]').forEach(control => control.addEventListener('change', () => {
  const key = control.dataset.payoutFilter;
  payoutFilters[key] = control.value;
  renderPayouts(container, query);
  container.querySelector(`[data-payout-filter="${key}"]`).focus({preventScroll:true});
 }));
}
