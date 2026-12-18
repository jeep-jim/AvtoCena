import assert from 'node:assert/strict';
import {test} from 'node:test';
import {acquirePublicationLease} from '../scripts/catalog-next/publication-lease.mjs';

const free={value:{status:'released'}};
const busy={value:{status:'held',owner:{runId:'2'},nonce:'b',expiresAt:new Date(60000).toISOString()}};
function fixture(rows){
  let clock=0;
  const writes=[], waits=[];
  const state={read:async name=>{assert.equal(name,'lease');return rows.shift()??busy;},
    acquireLease:async input=>{writes.push(input);return input;}};
  return {writes,waits,state,run:(opts={})=>acquirePublicationLease({state,owner:{runId:'1'},nonce:'a',
    now:()=>clock,leaseMs:900000,waitMs:30000,sleep:async ms=>{waits.push(ms);clock+=ms;},...opts})};
}
test('queued writer claims fresh observation after release and never writes while busy',async()=>{
  const f=fixture([busy,free]);
  const claim=await f.run();
  assert.equal(claim.previous,free);
  assert.equal(Date.parse(claim.expiresAt),915000);
  assert.deepEqual(f.waits,[15000]);
  assert.equal(f.writes.length,1);
});
test('wait budget expires without takeover and private workers remain immediate',async()=>{
  for(const waitMs of [0,16000]){
    const f=fixture([]);
    assert.equal(await f.run({waitMs}),null);
    assert.equal(f.writes.length,0);
    assert.deepEqual(f.waits,waitMs?[15000,1000]:[]);
  }
});
test('simultaneous claim requires a verified competing holder before waiting',async()=>{
  const f=fixture([free,busy,free]);
  const claim=f.state.acquireLease;
  f.state.acquireLease=async()=>{f.state.acquireLease=claim;throw Error('china_state_conflict');};
  assert.equal((await f.run()).previous,free);
  assert.deepEqual(f.waits,[15000]);
});
test('unknown, self and ambiguous outcomes stop immediately',async()=>{
  for(const row of [free,{value:{...busy.value,nonce:'a'}},{value:{...busy.value,owner:{runId:'1'}}}]){
    const f=fixture([free,row]);
    f.state.acquireLease=async()=>{throw Error('china_state_conflict');};
    await assert.rejects(f.run(),/china_state_conflict/);
    assert.deepEqual(f.waits,[]);
  }
  const f=fixture([free,busy]);
  f.state.acquireLease=async()=>{throw Error('china_state_write_not_committed');};
  await assert.rejects(f.run(),/write_not_committed/);
  assert.deepEqual(f.waits,[]);
});
