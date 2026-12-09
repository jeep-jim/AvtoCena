import test from 'node:test';
import assert from 'node:assert/strict';
import {createEuropeCollectionGuard} from '../scripts/catalog-next/europe-collection-guard.mjs';
const enabled=()=>({markets:{europe:{enabled:true}},sources:{mobilede_feed:{enabled:true}}});

test('successful owner read is shared for five seconds while each provider gate checks fresh authority',async()=>{
  let now=10000,reads=0,leases=0;
  const gate=createEuropeCollectionGuard({clock:()=>now,policy:{},assertAuthority:async()=>{leases++;},readControls:async()=>{reads++;return enabled();}});
  await gate.assertEnabled();await gate.checkOwner();await gate.assertEnabled();
  assert.equal(reads,1);assert.equal(leases,2);
  now=14999;await gate.checkOwner();assert.equal(reads,1);
  now=15000;await gate.assertEnabled();assert.equal(reads,2);assert.equal(leases,3);
  await gate.assertEnabled(true);assert.equal(reads,3);assert.equal(leases,4);
});

test('an observed owner stop prevents every later request including cached and forced checks',async()=>{
  let reads=0,leases=0,now=10000,controls=enabled();const failures=[];
  const gate=createEuropeCollectionGuard({clock:()=>now,policy:{},assertAuthority:async()=>{leases++;},readControls:async()=>{reads++;return controls;},onFailure:x=>failures.push(x)});
  await gate.assertEnabled();controls.markets.europe.enabled=false;now+=5000;
  await assert.rejects(gate.assertEnabled(),/disabled/);
  controls=enabled();await assert.rejects(gate.checkOwner(),/disabled/);await assert.rejects(gate.assertEnabled(true),/disabled/);
  assert.equal(reads,2);assert.equal(leases,2);assert.equal(failures[0].stage,'owner_switch');
});

test('control read failure is never replaced by the preceding successful snapshot',async()=>{
  let now=10000,reads=0;
  const failure=Object.assign(Error('europe_storage_controls'),{storageDiagnostic:{method:'GET',area:'controls',attempts:3,httpStatus:503}});
  const gate=createEuropeCollectionGuard({clock:()=>now,policy:{},assertAuthority:async()=>{},readControls:async()=>{if(++reads===1)return enabled();throw failure;}});
  await gate.assertEnabled();now+=5000;await assert.rejects(gate.checkOwner(),error=>error===failure);
  await assert.rejects(gate.assertEnabled(),error=>error===failure);assert.equal(reads,2);
  assert.deepEqual(failure.europePreparation.storageDiagnostic,{method:'GET',area:'controls',attempts:3,httpStatus:503});
});

test('a lost lease stops provider work even while owner controls are fresh',async()=>{
  let leases=0,reads=0;
  const gate=createEuropeCollectionGuard({policy:{},assertAuthority:async()=>{if(++leases===2)throw Error('europe_state_lease_lost');},readControls:async()=>{reads++;return enabled();}});
  await gate.assertEnabled();await assert.rejects(gate.assertEnabled(),/lease_lost/);
  await assert.rejects(gate.checkOwner(),/lease_lost/);assert.equal(reads,1);assert.equal(leases,2);
});

test('a non-Error thrown by an authority adapter still permanently stops the run',async()=>{
  let leases=0,reads=0;
  const gate=createEuropeCollectionGuard({policy:{},assertAuthority:async()=>{leases++;throw undefined;},readControls:async()=>{reads++;return enabled();}});
  await assert.rejects(gate.assertEnabled(),/guard_failed/);await assert.rejects(gate.checkOwner(),/guard_failed/);
  assert.equal(leases,1);assert.equal(reads,0);
});

test('a controls read already in flight cannot authorize work after concurrent lease loss',async()=>{
  let resolveControls;const failures=[];
  const gate=createEuropeCollectionGuard({policy:{},assertAuthority:async()=>{throw Error('europe_state_lease_lost');},
    readControls:()=>new Promise(resolve=>{resolveControls=resolve;}),onFailure:detail=>failures.push(detail)});
  const pending=gate.checkOwner();await assert.rejects(gate.assertEnabled(),/lease_lost/);
  resolveControls(enabled());await assert.rejects(pending,/lease_lost/);await assert.rejects(gate.checkOwner(),/lease_lost/);
  assert.equal(failures.length,1);assert.equal(failures[0].stage,'lease');
});
