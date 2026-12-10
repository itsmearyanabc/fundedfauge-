const rpcUrl = 'https://mainnet.gateway.tenderly.co';
const contract = '0x6e810d5c33a4355ce1b4107f5722787bfd7acf24';
const deploymentBlock = 25043281;
const payoutTopic = '0x1adedce83ef089c73bed3c3c8f8d0645e65fecd86c642dfb1564bf5a4465e93d';
const traderReason = '0x' + '1'.padStart(64, '0');
const usdc = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const day = 86400;
const indexKey = 'propr-ethereum-payout-index-v1';

async function ethereum(method, params) {
 const response = await fetch(rpcUrl, {
  method: 'POST', headers: {'Content-Type':'application/json'}, signal:AbortSignal.timeout(20000),
  body: JSON.stringify({jsonrpc:'2.0', id:1, method, params})
 });
 if (!response.ok) throw new Error('Ethereum RPC returned HTTP ' + response.status);
 const {result, error} = await response.json();
 if (error || result == null) throw new Error('Ethereum RPC failed: ' + (error?.message ?? 'missing result'));
 return result;
}

function addPayout(summary, amount, timestamp) {
 summary.total += amount;
 summary.count++;
 summary.largest = Math.max(summary.largest, amount);
 summary.latest = { amount, timestamp };
}

export async function indexProprPayouts(previous) {
 const finalized = await ethereum('eth_getBlockByNumber', ['finalized', false]);
 const head = Number(finalized.number);
 const asOf = Number(finalized.timestamp);
 if (!Number.isSafeInteger(head) || !Number.isSafeInteger(asOf) || head < deploymentBlock) {
  throw new Error('Invalid finalized Ethereum block');
 }
 if (previous && head <= previous.block) return previous;
 const first = previous ? previous.block + 1 : deploymentBlock;
 const recent = previous ? previous.recent.slice() : [];
 const all = previous ? {...previous.all} : {total:0, count:0, largest:0};
 const hexBlock = block => '0x' + block.toString(16);
 for (let from = first; from <= head; from += 100000) {
  const to = Math.min(head, from + 99999);
  const logs = await ethereum('eth_getLogs', [{
   address:contract, topics:[payoutTopic,traderReason], fromBlock:hexBlock(from), toBlock:hexBlock(to)
  }]);
  if (!Array.isArray(logs)) throw new Error('Invalid Ethereum log response');
  const seen = new Set();
  logs.sort((a,b) => Number(a.blockNumber) - Number(b.blockNumber) || Number(a.logIndex) - Number(b.logIndex));
  for (const log of logs) {
   if (log.removed || log.address?.toLowerCase() !== contract ||
    log.topics?.[0] !== payoutTopic || log.topics?.[1] !== traderReason ||
    !/^0x[0-9a-f]{384}$/i.test(log.data) ||
    !/^0x[0-9a-f]{64}$/i.test(log.transactionHash) ||
    !/^0x[0-9a-f]+$/i.test(log.logIndex) || Number(log.blockNumber) < from || Number(log.blockNumber) > to) {
    throw new Error('Unexpected log in payout contract response');
   }
   if ('0x' + log.data.slice(90,130).toLowerCase() !== usdc) continue;
   const key = log.transactionHash + ':' + log.logIndex;
   if (seen.has(key)) continue;
   seen.add(key);
   const timestamp = Number(log.blockTimestamp);
   const amount = Number('0x' + log.data.slice(130,194));
   if (!Number.isSafeInteger(timestamp) || timestamp <= 0 || timestamp > asOf ||
    !Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(all.total + amount)) {
    throw new Error('Invalid on-chain payout amount or timestamp');
   }
   addPayout(all, amount, timestamp);
   if (timestamp >= asOf - 30 * day) recent.push([timestamp, amount]);
  }
 }
 return {block:head, asOf, all, recent:recent.filter(([timestamp]) => timestamp >= asOf - 30 * day)};
}

export function proprSnapshot(state) {
 const windows = {};
 for (const [period, duration] of Object.entries({'24h':day,'7d':7*day,'30d':30*day,all:Infinity})) {
  const summary = period === 'all' ? state.all : {total:0,count:0,largest:0};
  if (period !== 'all') {
   for (const [timestamp, amount] of state.recent) {
    if (timestamp >= state.asOf - duration) addPayout(summary,amount,timestamp);
   }
  }
  windows[period] = summary.count ? [{
   id:'propr', name:'Propr', markets:['crypto'], onChainProgram:true, count:summary.count,
   total:summary.total / 1e6, largest:summary.largest / 1e6,
   latest:{amount:summary.latest.amount / 1e6, at:new Date(summary.latest.timestamp * 1000).toISOString()}
  }] : [];
 }
 return {
  asOf:new Date(state.asOf * 1000).toISOString(),
  coverage:'Propr · finalized Ethereum USDC trader payouts · tracked contract history',
  windows
 };
}

export async function refreshProprPayouts(env, seed) {
 const row = await env.DB.prepare('SELECT payload FROM catalog WHERE id = ?').bind(indexKey).first();
 const previous = row ? JSON.parse(row.payload) : seed;
 const state = await indexProprPayouts(previous);
 await env.DB.prepare('INSERT INTO catalog (id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at WHERE excluded.updated_at >= catalog.updated_at')
  .bind(indexKey, JSON.stringify(state), new Date(state.asOf * 1000).toISOString()).run();
}

export async function readProprPayouts(env, seed) {
 const row = await env.DB.prepare('SELECT payload FROM catalog WHERE id = ?').bind(indexKey).first();
 return proprSnapshot(row ? JSON.parse(row.payload) : seed);
}
