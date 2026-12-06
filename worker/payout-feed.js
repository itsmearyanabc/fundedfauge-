const payoutPeriods = { '24h': 86400000, '7d': 604800000, '30d': 2592000000, all: Infinity };
const payoutMarkets = ['futures', 'forex', 'crypto'];
const payoutCacheKey = 'payout-feed-v1';

function normalizePayoutFeed(input, now = Date.now()) {
 const asOf = Date.parse(input?.asOf);
 if (!Number.isFinite(asOf) || asOf > now + 60000 || now - asOf > 86400000) {
  throw new Error('Invalid or stale payout timestamp');
 }
 const windows = {};
 for (const [period, duration] of Object.entries(payoutPeriods)) {
  const rows = input.windows?.[period];
  if (!Array.isArray(rows) || rows.length > 100) throw new Error('Invalid payout window');
  const ids = new Set();
  windows[period] = rows.map(row => {
   const latest = Date.parse(row?.latest?.at);
   const validMoney = value => Number.isFinite(value) && value > 0 && value <= Number.MAX_SAFE_INTEGER;
   if (!row || !/^[a-z0-9-]{1,64}$/.test(row.id || '') || ids.has(row.id) ||
    typeof row.name !== 'string' || !row.name.trim() || row.name.length > 120 ||
    !Array.isArray(row.markets) || !row.markets.length || !row.markets.every(market => payoutMarkets.includes(market)) ||
    typeof row.onChainProgram !== 'boolean' ||
    !Number.isSafeInteger(row.count) || row.count < 1 ||
    !validMoney(row.total) || !validMoney(row.largest) || !validMoney(row.latest?.amount) ||
    row.latest.amount > row.largest || row.largest > row.total ||
    !Number.isFinite(latest) || latest > asOf || latest < asOf - duration) {
    throw new Error('Invalid payout row');
   }
   ids.add(row.id);
   return {
    id: row.id, name: row.name, markets: row.markets, onChainProgram: row.onChainProgram,
    count: row.count, total: row.total, largest: row.largest,
    latest: {at: new Date(latest).toISOString(), amount: row.latest.amount}
   };
  }).sort((a,b) => b.total - a.total || a.id.localeCompare(b.id));
 }
 return {asOf: new Date(asOf).toISOString(), windows};
}

async function refreshPayoutFeed(env) {
 if (!env.PAYOUT_FEED_URL) return;
 const url = new URL(env.PAYOUT_FEED_URL);
 if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Payout feed must use HTTPS');
 const headers = {Accept: 'application/json'};
 if (env.PAYOUT_FEED_TOKEN) headers.Authorization = 'Bearer ' + env.PAYOUT_FEED_TOKEN;
 const response = await fetch(url, {headers, redirect:'error', signal:AbortSignal.timeout(10000)});
 if (!response.ok) throw new Error('Payout feed returned an error');
 const snapshot = normalizePayoutFeed(await response.json());
 await env.DB.prepare('INSERT INTO catalog (id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at WHERE excluded.updated_at >= catalog.updated_at')
  .bind(payoutCacheKey, JSON.stringify(snapshot), snapshot.asOf).run();
}

async function readPayoutFeed(env) {
 const row = await env.DB.prepare('SELECT payload FROM catalog WHERE id = ?').bind(payoutCacheKey).first();
 return row ? JSON.parse(row.payload) : null;
}
