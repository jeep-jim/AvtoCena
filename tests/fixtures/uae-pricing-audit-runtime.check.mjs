import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {verifyUaeAuditRuntime} from '../../scripts/catalog-next/uae-pricing-audit-entry.mjs';
import {createUaeAuditRuntimeAdapter,runUaeAuditWorker} from '../../scripts/catalog-next/uae-pricing-audit-worker.mjs';
import {createUaeSourceDiskCapture} from '../../scripts/catalog-next/uae-source-disk.mjs';
import {collectUaeSource} from '../../scripts/catalog-next/uae-intake.mjs';
import {auditHash,auditDigest,UAE_AUDIT_PIN,UAE_AUDIT_IDENTITY} from '../../scripts/catalog-next/uae-pricing-audit.mjs';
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

test('actual audit worker opens a complete saved 1430-page source and diagnoses all 28599 synthetic rows',async t=>{
  assert.ok(runtimeRoot);verifyUaeAuditRuntime(runtimeRoot);
  let network=0;t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('full worker fixture forbids live network');});
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'uae-audit-worker-boundary-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const generationDirectory=path.join(directory,'generation');await fs.mkdir(generationDirectory,{mode:0o700});
  const makeRow=i=>{const row=raw(i);row.data.model=i<=10?'PrivateModel':'UnprovedModel';
    row.data.price=i<=23101?50000:0;row.data.privateCanary='NEVER_EXPORT_PRIVATE_ROW';return row;};
  const capture=await createUaeSourceDiskCapture({identity:UAE_AUDIT_IDENTITY,directory:path.join(directory,'source')});
  const sourceAt=new Date().toISOString();let requests=0;
  const summary=await collectUaeSource({identity:UAE_AUDIT_IDENTITY,storage:capture.storage,
    now:()=>sourceAt,deadlineAt:new Date(Date.now()+120000).toISOString(),assertEnabled:async()=>true,
    request:async({params})=>{
      requests++;assert.equal(params.page,requests);assert.ok(params.page<=UAE_AUDIT_PIN.pages);
      const first=(params.page-1)*20+1,last=Math.min(params.page*20,UAE_AUDIT_PIN.sourceRows);
      return {result:Array.from({length:last-first+1},(_,i)=>makeRow(first+i)),
        meta:{page:params.page,next_page:params.page===UAE_AUDIT_PIN.pages?null:params.page+1}};
    }});
  assert.equal(summary.sourceComplete,true);assert.equal(requests,UAE_AUDIT_PIN.pages);
  const local=await capture.seal(summary);
  const {compileModelFacts,modelKey,checksum}=await import(pathToFileURL(path.join(runtimeRoot,'apps/web/lib/encyclopedia/calculation-index.ts')).href);
  const values={fuel:'petrol',powertrainKind:'combustion',engineCc:1591,powerHp:150,powerKw:150/1.35962,icePowerKw:150/1.35962};
  const facts=compileModelFacts({id:'synthetic-worker-model',make:'Fixture',model:'PrivateModel',revision:'synthetic',variants:[{
    id:'synthetic-worker-year',year:2022,trim:'1.6 Named',status:'observed',markets:['europe'],...values,
    canonicalFacts:Object.fromEntries(Object.entries(values).map(([field,value])=>[field,{value,status:'verified',source:{
      kind:'manual',batchId:'synthetic-worker-only',evidenceUrl:'https://example.invalid/fixture',observedAt:sourceAt}}]))}]});
  const models={[modelKey('Fixture','PrivateModel')]:facts};
  const jsonFiles={'editorial.json':{revision:'synthetic',entries:{}},
    'encyclopedia.json':{version:1,models,digest:checksum(models),manifestDigest:'synthetic',createdAt:sourceAt},
    'RECONCILIATION.json':{generationId:UAE_AUDIT_PIN.generationId,sourceRows:UAE_AUDIT_PIN.sourceRows,
      admittedRows:UAE_AUDIT_PIN.rows,excludedRows:2,identicalDuplicateRows:0,pricedRows:9,sellerOnlyRows:23092,unpricedRows:5496}};
  for(const [name,value] of Object.entries(jsonFiles))await fs.writeFile(path.join(generationDirectory,name),JSON.stringify(value),{flag:'wx',mode:0o600});
  const ledger=await fs.open(path.join(generationDirectory,'DISPOSITIONS.ndjson'),'wx',0o600);
  try{let batch='';for(let i=1;i<=UAE_AUDIT_PIN.sourceRows;i++){
    const row=makeRow(i),id=auditHash('dubicars_uae_exact:'+i).slice(0,24),excluded=i>UAE_AUDIT_PIN.rows;
    batch+=JSON.stringify({id,sourceOfferId:String(i),sourceSha256:auditDigest(row),decision:excluded?'excluded':'admitted',
      ...(excluded?{reason:'editorial_hidden'}:{detailSha256:'a'.repeat(64),projectionSha256:'b'.repeat(64)})})+'\n';
    if(i%256===0){await ledger.writeFile(batch);batch='';}
  }if(batch)await ledger.writeFile(batch);}finally{await ledger.close();}
  const metrics=await runUaeAuditWorker({version:1,runtimeRoot,runtimeSha:UAE_AUDIT_PIN.runtimeSha,generationDirectory,
    sourceInput:local.filename,sourceInputSha256:local.sha256,deadlineAt:Date.now()+120000});
  assert.equal(metrics.rows,28599);assert.equal(metrics.dispositionMatches,28599);assert.equal(metrics.admittedRows,28597);
  assert.equal(metrics.excludedRows,2);assert.equal(metrics.positivePriceAndCompleteSpecifications,10);
  assert.equal(metrics.specifications.engineCc.states.missing,28587);assert.equal(metrics.specifications.powerHp.states.missing,28587);
  assert.equal(metrics.proof.bound_after_enrichment,10);assert.equal(metrics.manualGuardInvalidatedProof,0);
  assert.equal(metrics.comparison.preparedFullPrices,9);assert.equal(metrics.comparison.needsSavedLedgerAudit,true);
  assert.equal(metrics.comparison.perOfferPriceComparisonPerformed,false);assert.equal(network,0);
  const output=JSON.stringify(metrics);for(const forbidden of ['NEVER_EXPORT','PrivateModel','UnprovedModel','https://','sourceOfferId'])assert.equal(output.includes(forbidden),false);
});
