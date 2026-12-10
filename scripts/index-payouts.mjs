// Refreshes the on-chain payouts table. Runs every 15 minutes in GitHub Actions (.github/workflows/payouts.yml).
// Index state lives in payoutIndex/* (no client access); the public table is publicPayouts/latest.
import fs from 'node:fs';
import {getDoc, setDoc} from './firestore-admin.mjs';
import {indexProprPayouts, proprSnapshot} from '../worker/propr-chain.mjs';
import {indexRisePayouts, riseSnapshot} from '../worker/rise-chain.mjs';

const proprSeed = JSON.parse(fs.readFileSync(new URL('../worker/propr-seed.json', import.meta.url), 'utf8'));
const riseSeed = JSON.parse(fs.readFileSync(new URL('../worker/rise-seed.json', import.meta.url), 'utf8'));

// State is stored as a JSON string: it is large and deeply nested, and only this script reads it.
const load = async (id, seed) => { const doc = await getDoc('payoutIndex/' + id); return doc?.json ? JSON.parse(doc.json) : seed; };
const save = (id, state) => setDoc('payoutIndex/' + id, {json: JSON.stringify(state), updatedAt: new Date()});

const [propr, rise] = await Promise.allSettled([
 load('propr', proprSeed).then(indexProprPayouts).then(async state => { await save('propr', state); return state; }),
 load('rise', riseSeed.state).then(indexRisePayouts).then(async state => { await save('rise', state); return state; })
]);
for (const [name, result] of [['propr', propr], ['rise', rise]]) {
 if (result.status === 'rejected') console.error(`${name} indexing failed:`, result.reason?.message || result.reason);
}
// If one chain's RPC fails this run, keep publishing the last saved state for it.
const proprState = propr.status === 'fulfilled' ? propr.value : await load('propr', proprSeed);
const riseState = rise.status === 'fulfilled' ? rise.value : await load('rise', riseSeed.state);
const p = proprSnapshot(proprState), r = riseSnapshot(riseState);
const snapshot = {
 asOf: [p.asOf, r.asOf].sort()[0],
 coverage: 'Tracked Ethereum trader payouts and Arbitrum Rise settlements',
 windows: Object.fromEntries(Object.entries(p.windows).map(([period, rows]) => [period,
  [...rows.map(row => ({...row, evidence: 'Ethereum USDC trader payouts', trackedSince: 'contract deployment', asOf: p.asOf})), ...r.windows[period]]
   .sort((a, b) => b.total - a.total)]))
};
await setDoc('publicPayouts/latest', {snapshot, updatedAt: new Date()});
console.log(`✓ payouts published (as of ${snapshot.asOf})`);
if (propr.status === 'rejected' && rise.status === 'rejected') process.exit(1);
