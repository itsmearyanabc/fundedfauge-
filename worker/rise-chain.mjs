const riseRpcUrl = 'https://arbitrum.gateway.tenderly.co';
const riseToken = '0xace876e867ecf2c3d1b8097b160a666adce04cd0';
const risePaymentEvent = '0xcde4def7d89994a29a8c4855da85eb4b4bcd6840e65470ff4b61667f9771d71b';
const riseExecuted = '0x' + '3'.padStart(64, '0');
const riseBucketSeconds = 900;
const riseDay = 86400;
const riseCoverageStart = Date.parse('2026-11-01T00:00:00Z') / 1000;
const riseFirms = [
 {id:'tradeify-futures', name:'Tradeify Futures', markets:['futures'], address:'0x6f7a634a9d5f47a9da491a095f1c8375dc9495c1'},
 {id:'fundednext', name:'FundedNext', markets:['forex'], address:'0x3a19638e995791676f8b4c5bc4e6f7a74d87f10e'}
];

async function riseRpc(method, params) {
 const response = await fetch(riseRpcUrl, {
  method:'POST', headers:{'Content-Type':'application/json'}, signal:AbortSignal.timeout(25000),
  body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})
 });
 if (!response.ok) throw new Error('Arbitrum RPC HTTP ' + response.status);
 const {result,error} = await response.json();
 if (error || result == null) throw new Error('Arbitrum RPC: ' + (error?.message || 'missing result'));
 return result;
}
const riseHex = number => '0x' + number.toString(16);
const riseBlock = number => riseRpc('eth_getBlockByNumber',[riseHex(number),false]);

async function riseFirstBlock(timestamp, low, high) {
 while (low < high) {
  const middle = Math.floor((low + high) / 2);
  const block = await riseBlock(middle);
  if (Number(block.timestamp) < timestamp) low = middle + 1;
  else high = middle;
 }
 return low;
}

const riseEmpty = () => ({count:0,total:0,largest:0,latest:null});
function riseMerge(left, right) {
 const total = left.total + right.total;
 if (!Number.isSafeInteger(total)) throw new Error('Rise total exceeds numeric bounds');
 return {
  count:left.count + right.count, total, largest:Math.max(left.largest,right.largest),
  latest:(right.latest && (!left.latest || right.latest.at >= left.latest.at)) ? right.latest : left.latest
 };
}

export async function indexRisePayouts(previous) {
 const finalized = await riseRpc('eth_getBlockByNumber',['finalized',false]);
 const head = Number(finalized.number);
 const timestamp = Number(finalized.timestamp);
 if (!Number.isSafeInteger(head) || !Number.isSafeInteger(timestamp)) throw new Error('Invalid finalized Arbitrum block');
 const asOf = Math.floor(timestamp / riseBucketSeconds) * riseBucketSeconds;
 if (previous && asOf <= previous.asOf) return previous;
 const first = previous ? previous.block + 1 : await riseFirstBlock(riseCoverageStart, 500000000, head);
 const end = await riseFirstBlock(asOf, first, head) - 1;
 const firms = Object.fromEntries(riseFirms.map(({id}) => [id, {
  all:previous?.firms[id]?.all || riseEmpty(), buckets:new Map(previous?.firms[id]?.buckets || [])
 }]));
 const addresses = Object.fromEntries(riseFirms.map(firm => [firm.address,firm.id]));
 for (let from = first; from <= end; from += 750000) {
  const to = Math.min(end,from + 749999);
  const logs = await riseRpc('eth_getLogs',[{
   address:Object.keys(addresses), topics:[risePaymentEvent,null,riseExecuted],fromBlock:riseHex(from),toBlock:riseHex(to)
  }]);
  if (!Array.isArray(logs)) throw new Error('Invalid Rise log response');
  const seen = new Set();
  logs.sort((a,b) => Number(a.blockNumber) - Number(b.blockNumber) || Number(a.logIndex) - Number(b.logIndex));
  for (const log of logs) {
   const id = addresses[log.address?.toLowerCase()];
   if (!id || log.removed || log.topics?.[0] !== risePaymentEvent || log.topics?.[2] !== riseExecuted ||
    !/^0x[0-9a-f]{576}$/i.test(log.data) || !/^0x[0-9a-f]{64}$/i.test(log.transactionHash) ||
    !/^0x[0-9a-f]+$/i.test(log.logIndex) || !(Number(log.blockNumber) >= from && Number(log.blockNumber) <= to)) {
    throw new Error('Unexpected Rise payment log');
   }
   const word = index => log.data.slice(2 + index * 64, 2 + (index + 1) * 64);
   if ('0x' + word(5).slice(24).toLowerCase() !== riseToken) continue;
   const key = log.transactionHash + ':' + log.logIndex;
   if (seen.has(key)) continue;
   seen.add(key);
   const at = Number(log.blockTimestamp);
   const amount = Number('0x' + word(7));
   if (!Number.isSafeInteger(at) || at < riseCoverageStart || at >= asOf ||
    !Number.isSafeInteger(amount) || amount <= 0) throw new Error('Invalid Rise payment value');
   const bucket = Math.floor(at / riseBucketSeconds) * riseBucketSeconds;
   const entry = {count:1,total:amount,largest:amount,latest:{at,amount}};
   const firm = firms[id];
   firm.all = riseMerge(firm.all,entry);
   if (bucket >= asOf - 30 * riseDay) firm.buckets.set(bucket,riseMerge(firm.buckets.get(bucket) || riseEmpty(),entry));
  }
 }
 return {block:end,asOf,firms:Object.fromEntries(Object.entries(firms).map(([id,firm]) => [id,{
  all:firm.all,buckets:[...firm.buckets].filter(([bucket]) => bucket >= asOf - 30 * riseDay)
 }]))};
}

export function riseSnapshot(state) {
 const windows = {};
 for (const [period,duration] of Object.entries({'24h':riseDay,'7d':7*riseDay,'30d':30*riseDay,all:Infinity})) {
  windows[period] = riseFirms.flatMap(({id,name,markets}) => {
   const firm = state.firms[id];
   const summary = period === 'all' ? firm.all : firm.buckets.reduce(
    (acc,[bucket,value]) => bucket >= state.asOf - duration ? riseMerge(acc,value) : acc,riseEmpty()
   );
   if (!summary.count) return [];
   return [{
    id,name,markets,onChainProgram:false,count:summary.count,total:summary.total/1e6,largest:summary.largest/1e6,
    latest:{at:new Date(summary.latest.at*1000).toISOString(),amount:summary.latest.amount/1e6},
    evidence:'Rise settlements on Arbitrum · may include non-trader payments',trackedSince:'1 Nov 2026',
    asOf:new Date(state.asOf*1000).toISOString()
   }];
  });
 }
 return {asOf:new Date(state.asOf*1000).toISOString(),windows};
}

const riseStateKey = 'rise-arbitrum-index-v1';
const riseSnapshotKey = 'rise-arbitrum-snapshot-v1';
export async function refreshRisePayouts(env, seed) {
 const row = await env.DB.prepare('SELECT payload FROM catalog WHERE id = ?').bind(riseStateKey).first();
 const state = await indexRisePayouts(row ? JSON.parse(row.payload) : seed);
 const snapshot = riseSnapshot(state);
 const upsert = 'INSERT INTO catalog (id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at WHERE excluded.updated_at >= catalog.updated_at';
 await env.DB.batch([
  env.DB.prepare(upsert).bind(riseStateKey,JSON.stringify(state),snapshot.asOf),
  env.DB.prepare(upsert).bind(riseSnapshotKey,JSON.stringify(snapshot),snapshot.asOf)
 ]);
}

export async function readRisePayouts(env, seedSnapshot) {
 const row = await env.DB.prepare('SELECT payload FROM catalog WHERE id = ?').bind(riseSnapshotKey).first();
 return row ? JSON.parse(row.payload) : seedSnapshot;
}
