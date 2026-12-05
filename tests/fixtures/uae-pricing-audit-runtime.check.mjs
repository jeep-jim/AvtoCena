import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyUaeAuditRuntime} from '../../scripts/catalog-next/uae-pricing-audit-entry.mjs';
import {createUaeAuditRuntimeAdapter} from '../../scripts/catalog-next/uae-pricing-audit-worker.mjs';
const raw=i=>({inner_id:String(i),data:{inner_id:String(i),url:`https://www.dubicars.com/synthetic-${i}.html`,
 mark:'Fixture',model:'PrivateModel',configuration:'1.6 Named',year:2022,currency:'AED',price:50000,
 engine_type:'Petrol',body_type:'Sedan',transmission_type:'Automatic',drive_type:'FWD'}});
const runtimeRoot=process.env.UAE_AUDIT_TEST_RUNTIME_ROOT;
test('mandatory exact runtime policy retains only proved specifications and identifies actual missing reasons',async t=>{
  assert.ok(runtimeRoot,'UAE_AUDIT_TEST_RUNTIME_ROOT is mandatory; no silent skip');verifyUaeAuditRuntime(runtimeRoot);
  let fetches=0;t.mock.method(globalThis,'fetch',async()=>{fetches++;throw Error('audit test forbids live fetch');});
  const adapter=await createUaeAuditRuntimeAdapter(runtimeRoot);
  const {compileModelFacts,modelKey,checksum}=await import(pathToFileURL(path.join(runtimeRoot,'apps/web/lib/encyclopedia/calculation-index.ts')).href);
  const row=raw(1),editorial={revision:'synthetic',entries:{}},empty={version:1,models:{},digest:checksum({}),manifestDigest:'synthetic',createdAt:'2026-12-05T00:00:00.000Z'};
  const missing=adapter.inspect(row,{observedAt:'2026-12-05T01:36:44.979Z',editorial,encyclopedia:empty});
  assert.equal(missing.complete,false);assert.equal(missing.enriched.engineCc,undefined);assert.equal(missing.boundAfter,false);
  assert.equal(missing.specifications[2].reason,'engine_cc_missing');assert.equal(missing.specifications[3].reason,'peak_power_missing');
  const values={fuel:'petrol',powertrainKind:'combustion',engineCc:1591,powerHp:150,powerKw:150/1.35962,icePowerKw:150/1.35962};
  const record={id:'synthetic-audit-model',make:'Fixture',model:'PrivateModel',revision:'synthetic',variants:[{
    id:'synthetic-2022',year:2022,trim:'1.6 Named',status:'observed',markets:['europe'],...values,
    canonicalFacts:Object.fromEntries(Object.entries(values).map(([field,value])=>[field,{value,status:'verified',source:{
      kind:'manual',batchId:'synthetic-audit-only',evidenceUrl:'https://example.invalid/fixture',observedAt:'2026-12-05T00:00:00.000Z'}}]))}]};
  const facts=compileModelFacts(record);assert.ok(facts.length);
  const models={[modelKey('Fixture','PrivateModel')]:facts},index={...empty,models,digest:checksum(models)};
  const proved=adapter.inspect(row,{observedAt:'2026-12-05T01:36:44.979Z',editorial,encyclopedia:index});
  assert.equal(proved.boundAfter,true);assert.equal(proved.complete,true);assert.equal(proved.completeAfterManualGuard,true);
  assert.equal(proved.enriched.engineCc,1591);assert.equal(proved.enriched.powerHp,150);assert.equal(fetches,0);
});
