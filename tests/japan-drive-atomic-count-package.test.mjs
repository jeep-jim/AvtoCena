import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,prepared,witnesses,hash} from './helpers/atomic-count-fixture.mjs';
import {PROFILE,REVIEWED_FILES} from '../scripts/catalog-next/japan-drive-atomic-count-package.mjs';

test('review overlay contains only twelve named files over accepted native575 and no accepted production capability',()=>{
 assert.equal(REVIEWED_FILES.length,12);assert.equal(prepared.audit.nativeSha,PROFILE.acceptedServingRuntime);
 assert.equal(prepared.audit.reviewedSourcesSha256,PROFILE.reviewedSourcesSha256);assert.equal(prepared.audit.deniedIo,0);
 const f=fixture();try{assert.equal(f.api.activeAjesAtomicSqlCapability(),null);assert.equal(typeof f.api.ATOMIC_DIAGNOSTIC_POLICY.executionEnabled,'boolean');
  assert.equal(f.api.ATOMIC_DIAGNOSTIC_POLICY.priorCapabilityEstablished,false);assert.equal(f.compiled.metadata.physicalTableReferences,2);
  assert.equal(f.compiled.metadata.statementCount,1);assert.equal(f.compiled.metadata.listingRowsReturned,0);
  assert.equal(f.compiled.metadata.witnessQueryHash,'42b63909886247386bb6abd7ac1ac9911c269f546651da814af45e1046d5a6ef');
  assert.equal(f.compiled.metadata.sourceReviewSha256,'5c8f5765e29563077c0dfbca3fc932916c6e2d992ea49bc326bf892182494c0e');
 }finally{f.clean();}
});
test('diagnostic plan is opaque, fixed and one-use; ordinary request grammar cannot smuggle it or SQL',async()=>{
 const f=fixture();try{
  const api=f.api,plan=f.compiled.plan,calls=[];
  const client=api.createAjesClient({password:()=>{calls.push('password');return 'SYNTHETIC';},
   assertEnabled:async()=>{calls.push('enabled');},reserve:async(table,kind)=>{calls.push(table+':'+kind);},
   endpoint:()=> 'http://87.242.72.57/api/',fetcher:async(url,request)=>{
    calls.push('provider');const parsed=new URL(url);assert.equal(hash(parsed.searchParams.get('sql')),plan.binding.queryHash);
    assert.equal(parsed.searchParams.get('ip'),'8.8.8.8');assert.equal(request.redirect,'error');assert.equal(request.cache,'no-store');
    assert.match(parsed.searchParams.get('sql'),/convert\(uncompress\(/);return Response.json(f.answer());
   }});
  assert.equal(Object.hasOwn(plan,'sql'),false);
  for(const input of [JSON.parse(JSON.stringify(plan)),{sql:'select 1'},plan])await assert.rejects(client.read(input,'8.8.8.8'));
  assert.equal(calls.length,0);
  assert.throws(()=>client.readAtomicDiagnostic(JSON.parse(JSON.stringify(plan)),'8.8.8.8'));
  assert.equal(calls.length,0);
  const observation=await client.readAtomicDiagnostic(plan,'8.8.8.8');
  const complete=api.completeAjesAtomicDiagnosticObservation(plan,observation,'a'.repeat(64));
  assert.equal(complete.admittedTotal,37);assert.equal(complete.countEstablished,true);assert.equal(complete.productionCapabilityActivated,false);
  assert.equal(calls.filter(v=>v==='provider').length,1);assert.equal(calls.filter(v=>v==='stats:count').length,1);
  assert.throws(()=>client.readAtomicDiagnostic(plan,'8.8.4.4'));assert.equal(calls.filter(v=>v==='provider').length,1);
  assert.throws(()=>api.completeAjesAtomicDiagnosticObservation(plan,observation,'b'.repeat(64)));
  assert.throws(()=>api.completeAjesAtomicDiagnosticObservation(plan,{...observation,stale:true},'a'.repeat(64)));
  assert.throws(()=>api.completeAjesAtomicDiagnosticObservation(plan,{...observation,sourceReceipt:null},'a'.repeat(64)));
 }finally{f.clean();}
});
test('exact scalar family rejects accessors/structured values/mixed aliases without evaluating private getters',()=>{
 const f=fixture();try{
  const api=f.api,h=f.compiled.metadata.constantsSha256,raw=f.answer()[0];
  // Input crosses into the real native module through its JSON parser, as the
  // wire decoder does; accessor assertions deliberately use a same-realm row.
  const decode=row=>api.parseAjesAtomicDiagnosticRows(f.nativeJson([row]),h);
  assert.equal(decode(raw).atomicWitnesses.passed,true);
  for(const bad of [{...raw,unexpected:'SYNTHETIC'},{...raw,h:{private:'SYNTHETIC'}},{...raw,m:Infinity},
   {...raw,m:'1e2'},{...raw,ws:{value:3}}])assert.throws(()=>decode(bad));
  assert.equal(decode({...raw,ws:null}).atomicWitnesses.passed,false);
  let invoked=false;const accessors=f.nativeJson([raw]);Object.defineProperty(accessors[0],'ws',{get(){invoked=true;return 3;},enumerable:true});
  assert.throws(()=>api.parseAjesAtomicDiagnosticRows(accessors,h));assert.equal(invoked,false);
 }finally{f.clean();}
});
test('known native visitor refusal cannot be bypassed by a new diagnostic token in the same process',async()=>{
 const f=fixture();try{let calls=0;
  const client=f.api.createAjesClient({password:()=> 'SYNTHETIC',assertEnabled:async()=>{},reserve:async()=>{},
   endpoint:()=> 'http://87.242.72.57/api/',fetcher:async()=>{calls++;return new Response('bot2 SYNTHETIC');}});
  await assert.rejects(client.read({table:'stats',aggregate:'count'},'8.8.8.8'),e=>e.reason==='visitor_restricted');
  await assert.rejects(client.readAtomicDiagnostic(f.compiled.plan,'8.8.8.8'),e=>e.reason==='visitor_restricted');assert.equal(calls,1);
 }finally{f.clean();}
});
test('ordinary reads cannot enable the diagnostic object observer through request fields',async()=>{
 const f=fixture();try{let observed=0,requests=0;
  const client=f.api.createAjesClient({password:()=> 'SYNTHETIC',assertEnabled:async()=>{},reserve:async()=>{},
   observeAtomicDiagnosticObject:()=>{observed++;},endpoint:()=> 'http://87.242.72.57/api/',
   fetcher:async()=>{requests++;return Response.json({error:'Missing SQL query'});}});
  await assert.rejects(client.read({table:'stats',aggregate:'count'},'8.8.8.8'),e=>e.reason==='invalid_response');
  assert.equal(requests,1);assert.equal(observed,0);
  await assert.rejects(client.read({table:'stats',aggregate:'count',atomicDiagnostic:true},'8.8.8.8'));
  assert.equal(observed,0);
 }finally{f.clean();}
});
