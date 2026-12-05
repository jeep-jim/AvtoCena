import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {auditHash,auditDigest,UAE_AUDIT_PIN as pin,UAE_AUDIT_FILES,UAE_AUDIT_IDENTITY,UAE_AUDIT_GENERATION_ROOT,
  validateUaeAuditIntent,selectedGenerationKeys,auditUaeSavedPricingInputs,SPEC_FIELDS} from '../scripts/catalog-next/uae-pricing-audit.mjs';
import {createUaePricingAuditTransport,runUaeAuditChild} from '../scripts/catalog-next/uae-pricing-audit-entry.mjs';

const candidate=()=>({generationId:pin.generationId,manifestSha256:pin.manifestSha256,runtimeSha:pin.runtimeSha,
  owner:{...pin.owner},sourceRoot:'catalog/market-rebuild/v1/uae/runs/47459875082/1/source/',
  receiptSha256:'b'.repeat(64),sourceReceiptSha256:'c'.repeat(64),sourceObservedAt:'2026-12-05T01:36:44.979Z'});
const intent=()=>({found:true,value:{kind:'uae-intent-v1',status:'prepared',transition:'publish',owner:{...pin.owner},
  previous:{found:false},candidate:candidate()}});
test('the audit accepts only the exact still-prepared first generation and original owner',()=>{
  assert.deepEqual(validateUaeAuditIntent(intent()),candidate());
  for(const mutate of [x=>x.value.status='committed',x=>x.value.owner.revision='d'.repeat(40),
    x=>x.value.candidate.generationId='gen_uae_123_1',x=>x.value.candidate.manifestSha256='d'.repeat(64),
    x=>x.value.candidate.runtimeSha='d'.repeat(40),x=>x.value.candidate.sourceRoot=x.value.candidate.sourceRoot.replace('47459875082','123'),
    x=>x.value.previous.found=true,x=>x.value.candidate.receiptSha256=null]){
    const value=intent();mutate(value);assert.throws(()=>validateUaeAuditIntent(value),/intent_pin/);
  }
});

function generationReceipt(){
  return {version:1,kind:'uae-private-generation-v1',market:'uae',root:UAE_AUDIT_GENERATION_ROOT.slice(0,-1),owner:{...pin.owner},
    binding:{runtimeSha:pin.runtimeSha,generationId:pin.generationId,generationManifestSha256:pin.manifestSha256},
    published:false,liveCatalogWrites:0,deletions:0,files:[...UAE_AUDIT_FILES,'details.sqlite','query.sqlite'].map(name=>({
      name,bytes:1,sha256:'e'.repeat(64),parts:[{sha256:'f'.repeat(64),key:`${UAE_AUDIT_GENERATION_ROOT}files/${name}/0-${'f'.repeat(64)}`}]}))};
}
test('selected immutable parts are receipt-bound and never authorize SQLite',()=>{
  const receipt=generationReceipt(),bytes=Buffer.from(JSON.stringify(receipt));
  const c={...candidate(),receiptSha256:auditHash(bytes)},value=selectedGenerationKeys(bytes,c);
  assert.equal(value.keys.length,UAE_AUDIT_FILES.length);assert.equal(value.keys.some(k=>k.includes('.sqlite')),false);
  assert.throws(()=>selectedGenerationKeys(Buffer.from('{}'),c),/generation_receipt_hash/);
  const bad=generationReceipt();bad.files[0].parts[0].key='catalog/market-rebuild/v1/korea/accepted.json';
  const badBytes=Buffer.from(JSON.stringify(bad));assert.throws(()=>selectedGenerationKeys(badBytes,{...c,receiptSha256:auditHash(badBytes)}),/selected_part/);
});

const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret'};
const acl='<AccessControlPolicy><Owner><ID>fixture</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>fixture</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
test('transport permits private GETs and refuses lease, accepted, unbound parts, writes and other generations before fetch',async()=>{
  const calls=[];const transport=createUaePricingAuditTransport({environment,deadlineAt:Date.now()+60000,
    fetcher:async(input,options)=>{calls.push({url:new URL(input),method:options.method});
      if(new URL(input).searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
      if(new URL(input).searchParams.has('acl'))return new Response(acl);
      return new Response('{}',{headers:{etag:'"private-fixture"'}});
    }});
  assert.deepEqual(await transport.assertPrivateBucket(),{verified:true});
  await transport.read('catalog/market-rebuild/v1/uae/intent.json');assert.equal(calls.length,4);
  for(const key of ['catalog/market-rebuild/v1/uae/lease.json','catalog/market-rebuild/v1/uae/accepted.json',
    `${UAE_AUDIT_GENERATION_ROOT}files/details.sqlite/0-${'f'.repeat(64)}`,
    `${UAE_AUDIT_GENERATION_ROOT}files/SOURCE.json/0-${'f'.repeat(64)}`,
    'catalog/market-rebuild/v1/uae/runs/123/1/generation/complete.json',
    'catalog/market-rebuild/v1/uae/runs/47459875082/1/source/packed/0.gz']){
    await assert.rejects(()=>transport.read(key));assert.equal(calls.length,4,'rejected key must never reach fetch');
  }
  await assert.rejects(()=>transport.write(),/write_forbidden/);assert.equal(calls.length,4);
  assert.ok(calls.every(c=>c.method==='GET'));assert.equal(transport.list,undefined);assert.equal(transport.remove,undefined);
});

const raw=(i)=>({inner_id:String(i),data:{inner_id:String(i),url:`https://www.dubicars.com/private-fixture-${i}.html`,
  mark:'Fixture',model:'PrivateModel',configuration:'1.6 Named',year:2022,currency:'AED',price:i<=23101?50000:0,
  engine_type:'Petrol',body_type:'Sedan',transmission_type:'Automatic',drive_type:'FWD',vin:'DO-NOT-EXPORT-PRIVATE-VIN'}});
function preparedFixture({corrupt=false}={}){
  const dispositions=new Map();
  for(let i=1;i<=pin.sourceRows;i++){
    const row=raw(i),id=auditHash('dubicars_uae_exact:'+i).slice(0,24),excluded=i>pin.rows;
    dispositions.set(id,[{id,sourceOfferId:String(i),sourceSha256:corrupt&&i===10?'0'.repeat(64):auditDigest(row),
      decision:excluded?'excluded':'admitted',...(excluded?{reason:'editorial_hidden'}:{detailSha256:'a'.repeat(64),projectionSha256:'b'.repeat(64)})}]);
  }
  return {source:{identity:UAE_AUDIT_IDENTITY,complete:{pages:pin.pages,count:pin.sourceRows},sourceObservedAt:'2026-12-05T01:36:44.979Z',
    rows:async function*(){for(let i=1;i<=pin.sourceRows;i++)yield raw(i);},assertComplete:async()=>{}},dispositions,
    editorial:{revision:'synthetic',entries:{}},encyclopedia:{models:{'fixture:privatemodel':[{year:2022,trims:['16named']}]}},
    reconciliation:{sourceRows:pin.sourceRows,admittedRows:pin.rows,excludedRows:2,identicalDuplicateRows:0,pricedRows:9,sellerOnlyRows:23092,unpricedRows:5496},
    adapter:{inspect(row){const complete=Number(row.inner_id)<=9,id=auditHash('dubicars_uae_exact:'+row.inner_id).slice(0,24);
      const normalized={id,year:2022,sourcePrice:Number(row.data.price)||undefined,fuel:'petrol',powertrainKind:'combustion'};
      const enriched={...normalized,...(complete?{engineCc:1591,powerHp:150,operational:{encyclopediaCalculation:{
        values:{engineCc:1591,powerHp:150},provenance:{engineCc:[{kind:'manual'}],powerHp:[{kind:'manual'}]},matchMethod:'exact_trim'}}}:{})};
      return {normalized,enriched,modelKey:'fixture:privatemodel',trimToken:'16named',boundBefore:false,boundAfter:complete,boundAfterManualGuard:complete,
        complete,completeAfterManualGuard:complete,unprovenEnginePrecision:false,specifications:SPEC_FIELDS.map(field=>({
          state:field==='certifiedPower'?'not_applicable':!complete&&['engineCc','powerHp'].includes(field)?'missing':'exact',
          reason:field==='engineCc'&&!complete?'engine_cc_missing':field==='powerHp'&&!complete?'peak_power_missing':'usable_peak_power'}))};}},
    deadlineAt:Date.now()+60000};
}
test('all synthetic source/disposition rows reconcile with fixed safe histograms and no private values',async()=>{
  const result=await auditUaeSavedPricingInputs(preparedFixture());
  assert.equal(result.rows,28599);assert.equal(result.admittedRows,28597);assert.equal(result.excludedRows,2);
  assert.equal(result.positivePriceAndCompleteSpecifications,9);assert.equal(result.proof.manual_provenance_rows,9);
  assert.equal(result.specifications.engineCc.states.missing,28588);assert.equal(result.specifications.powerHp.states.missing,28588);
  assert.equal(result.comparison.sameAggregateCount,true);assert.equal(result.comparison.perOfferPriceComparisonPerformed,false);
  assert.equal(result.comparison.aggregateEqualityDoesNotProveSameOffers,true);
  const output=JSON.stringify(result);for(const forbidden of ['PrivateModel','DO-NOT-EXPORT','https://','private-fixture','sourceOfferId','sourceSha256'])assert.equal(output.includes(forbidden),false);
});
test('corrupt saved source/disposition binding stops the audit instead of counting a partial set',async()=>{
  await assert.rejects(()=>auditUaeSavedPricingInputs(preparedFixture({corrupt:true})),/disposition_binding/);
});

test('worker deadline kills a stuck child and waits for close before rejecting',async()=>{
  const child=new EventEmitter(),signals=[];
  child.kill=signal=>{signals.push(signal);if(signal==='SIGKILL')setImmediate(()=>child.emit('close',null));return true;};
  await assert.rejects(()=>runUaeAuditChild({args:[],options:{},deadlineAt:Date.now()+20,killGraceMs:10,spawnImpl:()=>child}),/worker_deadline/);
  assert.deepEqual(signals,['SIGTERM','SIGKILL']);
});
