import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {beginGeorgiaRuntimeContext,captureGeorgiaPricingFx,createGeorgiaRuntimeReader,georgiaRuntimeObjectLimit}
 from '../scripts/catalog-next/georgia-runtime-context.mjs';
import {inspectGeorgiaPricingInputs} from '../scripts/catalog-next/georgia-pricing-context.mjs';
import {georgiaInputFixture,georgiaInputAt,georgiaSourceAt,hash,json,syntheticCbrXml,georgiaTestSources}
 from './helpers/georgia-pricing-input-fixture.mjs';

test('captures both owned baseline chunks separately, manual dependencies and exact bundled knowledge before sealing',async t=>{
 const f=await georgiaInputFixture(t),capture=await beginGeorgiaRuntimeContext(f.start);
 assert.equal(capture.baselineSources.length,2);assert.equal(JSON.parse(capture.baseline.bytes).sourceCount,2);
 assert.equal(JSON.parse(capture.baseline.bytes).updatedAt,'2026-12-01T00:00:00.000Z');
 assert.equal(hash(capture.baseline.bytes),capture.baseline.expectedSha256);
 assert.deepEqual(capture.requiredCurrencies,['EUR','GEL','RUB','USD']);
 const result=await capture.finish(f.finish),inputs=await inspectGeorgiaPricingInputs(f.directory);
 assert.equal(inputs.counts.sourceOffers,2);assert.equal(inputs.counts.savedCalculations,1);assert.equal(inputs.counts.savedDonorScenarios,1);
 assert.equal(inputs.counts.legacyModels,1);assert.equal(result.receipt.sourceSnapshotSha256,hash(json(f.snapshot)));
 assert.equal(result.receipt.globalAtomicSnapshot,false);assert.equal(result.receipt.hostFilesystemEqualityClaim,false);
 assert.equal(result.receipt.effectiveInputsRechecked,true);assert.equal(result.receipt.storageWrites,0);
 const data=async key=>JSON.parse(await fs.readFile(path.join(f.directory,'data',key)));
 assert.deepEqual((await data('markets/markets.json')).map(row=>row.id),['georgia']);
 assert.deepEqual((await data('catalog-editorial/current.json')).entries,{});
 assert.deepEqual(await data('catalog/georgia/current.json'),f.snapshot);
 const donor='offer-calculation-scenarios/'+hash(f.donor.offerId)+'/'+f.donor.version+'.json';
 assert.equal(await data(donor),null,'confirmed missing optional legacy donor is explicit, never a missing required calculation');
 for(const entry of result.receipt.objects)assert.equal(f.calls.filter(call=>call.key===entry.key).length,4);
 for(const source of georgiaTestSources)assert.ok(result.receipt.objects.some(row=>row.key.startsWith('catalog/internal/offers/'+source+'/')));
 assert.ok(f.bundledCalls.includes('catalog/vehicle-knowledge/models.json'));assert.equal(result.receipt.bundledObjects.length,13);
 assert.equal(result.receipt.georgiaBundledKnowledgeReceiptSha256,capture.georgiaBundledKnowledgeReceiptSha256);
 assert.ok(capture.discoveryAbsentPaths.includes('catalog/vehicle-knowledge/models-index.json'));
 await assert.rejects(capture.finish(f.finish),/already_finished/);
});

test('baseline missing manifest is explicit while a storage error never becomes empty inventory',async t=>{
 const f=await georgiaInputFixture(t,{values:{'catalog/internal/manifest.json':undefined}}),capture=await beginGeorgiaRuntimeContext(f.start);
 assert.equal(capture.baseline,null);assert.equal(capture.baselinePin,null);
 const saved=await capture.finish(f.finish),observation=saved.receipt.objects.find(row=>row.key==='catalog/internal/manifest.json');
 assert.equal(observation.first,null);assert.equal(observation.rechecked,null);
 assert.ok(!capture.discoveryAbsentPaths.includes('catalog/internal/manifest.json'));
 const broken=await georgiaInputFixture(t);broken.setHook(input=>input.key==='catalog/internal/manifest.json'?Error('synthetic_transport_failure'):input.value);
 await assert.rejects(beginGeorgiaRuntimeContext(broken.start),/read_failed/);
});

test('baseline can omit one source, but a declared existing chunk cannot disappear or contain foreign/duplicate identities',async t=>{
 const absent=await georgiaInputFixture(t);delete absent.values['catalog/internal/manifest.json'].sources[georgiaTestSources[1]];
 const capture=await beginGeorgiaRuntimeContext(absent.start);
 assert.equal(capture.baselineSources[1].status,'absent');assert.equal(JSON.parse(capture.baseline.bytes).sourceCount,1);
 assert.ok(!absent.calls.some(call=>call.key.startsWith('catalog/internal/offers/'+georgiaTestSources[1]+'/')));
 const mutations=[
  f=>{f.values['catalog/internal/offers/'+georgiaTestSources[0]+'/saved-generation-0001.json']=undefined;},
  f=>{f.values['catalog/internal/manifest.json'].sources[georgiaTestSources[0]].count++;},
  f=>{const rows=f.values['catalog/internal/offers/'+georgiaTestSources[0]+'/saved-generation-0001.json'];rows.push(rows[0]);},
  f=>{f.values['catalog/internal/offers/'+georgiaTestSources[0]+'/saved-generation-0001.json'][0].market='japan';},
  f=>{f.values['catalog/internal/manifest.json'].sources[georgiaTestSources[0]].chunks=['catalog/internal/offers/other/secret.json'];},
 ];
 for(const mutate of mutations){const f=await georgiaInputFixture(t);mutate(f);await assert.rejects(beginGeorgiaRuntimeContext(f.start),
  /required_object_missing|baseline_count|baseline_identity|baseline_chunk_scope/);}
});

test('a saved preview requires its actual calculation blob and exact identity',async t=>{
 for(const mode of ['missing','wrong']){
  const f=await georgiaInputFixture(t),key='offer-calculations/'+hash(f.offers[0].id)+'.json';
  if(mode==='missing')delete f.values[key];else f.values[key].identity='a'.repeat(64);
  await assert.rejects(beginGeorgiaRuntimeContext(f.start),/required_object_missing|saved_record/);
 }
});

test('finish rejects relevant edits, immutable chunk changes and inconsistent first metadata, but permits unrelated market edits',async t=>{
 const first=await georgiaInputFixture(t);first.setHook(row=>row.key==='markets/markets.json'&&row.method==='GET'
  ?[{id:'georgia',versions:[]}]:row.value);await assert.rejects(beginGeorgiaRuntimeContext(first.start),/object_changed_during_read/);
 for(const change of [
  f=>{f.values['markets/markets.json'][0].versions[0].logisticsRub++;},
  f=>{f.values['catalog/internal/offers/'+georgiaTestSources[0]+'/saved-generation-0001.json'][0].sourcePrice++;},
  f=>{f.values['catalog/internal/manifest.json'].sources[georgiaTestSources[0]].updatedAt='2026-12-02T00:00:00.000Z';},
 ]){const f=await georgiaInputFixture(t),capture=await beginGeorgiaRuntimeContext(f.start);change(f);await assert.rejects(capture.finish(f.finish),/inputs_changed/);}
 const allowed=await georgiaInputFixture(t),capture=await beginGeorgiaRuntimeContext(allowed.start);
 allowed.values['markets/markets.json'][1].versions.push({unrelated:true});
 allowed.values['catalog/internal/manifest.json'].sources.unrelated={count:100,chunks:['not-read'],updatedAt:georgiaInputAt};
 const result=await capture.finish(allowed.finish);
 assert.equal(result.receipt.objects.find(row=>row.key==='markets/markets.json').sharedObjectChanged,true);
 assert.equal(result.receipt.objects.find(row=>row.key==='catalog/internal/manifest.json').sharedObjectChanged,true);
});

test('references prefer captured REG and use accepted Git seed only after two verified missing objects',async t=>{
 const base='catalog/power-reference/30-minute-power',seed=[{synthetic:'git-seed'}];
 const f=await georgiaInputFixture(t,{values:{[base+'.json']:undefined},seedValues:{[base+'.json']:seed}}),capture=await beginGeorgiaRuntimeContext(f.start);
 assert.deepEqual(JSON.parse(await fs.readFile(path.join(f.directory,'data',base+'.json'))),seed);
 const result=await capture.finish(f.finish);
 assert.equal(result.receipt.bundledObjects.find(row=>row.key===base+'.json').use,'seed-after-confirmed-object-absence');
 assert.ok(result.receipt.objects.filter(row=>[base+'.json',base+'-index.json'].includes(row.key)).every(row=>row.first===null&&row.rechecked===null));
 const precedence=await georgiaInputFixture(t,{values:{[base+'.json']:[{synthetic:'reg'}]},seedValues:{[base+'.json']:seed}});
 const p=await beginGeorgiaRuntimeContext(precedence.start);assert.deepEqual(JSON.parse(await fs.readFile(path.join(precedence.directory,'data',base+'.json'))),[{synthetic:'reg'}]);
 assert.equal((await p.finish(precedence.finish)).receipt.bundledObjects.find(row=>row.key===base+'.json').use,'not-used-reg-precedence');
 const changed=await georgiaInputFixture(t,{values:{[base+'.json']:undefined}}),c=await beginGeorgiaRuntimeContext(changed.start);
 changed.values[base+'.json']=[];await assert.rejects(c.finish(changed.finish),/inputs_changed/);
});

test('reference errors and declared incomplete knowledge chunks do not fall back to empty data',async t=>{
 const f=await georgiaInputFixture(t);f.setHook(row=>row.key==='catalog/power-knowledge/vehicles-index.json'?Error('timeout'):row.value);
 await assert.rejects(beginGeorgiaRuntimeContext(f.start),/read_failed/);
 const incomplete=await georgiaInputFixture(t);
 incomplete.values['catalog/vehicle-encyclopedia-v2/manifest.json'].collections.model.records=1;
 await assert.rejects(beginGeorgiaRuntimeContext(incomplete.start),/identity_count/);
 const extra=await georgiaInputFixture(t,{values:{'catalog/vehicle-encyclopedia-v2/chunks/models-0002.json':{schemaVersion:2,entityType:'model',records:[]}}});
 await assert.rejects(beginGeorgiaRuntimeContext(extra.start),/bundled_files_incomplete/);
});

test('one official CBR response retains raw bytes, actual date and nominal arithmetic for Georgia currencies',async t=>{
 const f=await georgiaInputFixture(t);await fs.mkdir(f.directory);let calls=0,tick=Date.parse(georgiaInputAt);
 const fx=await captureGeorgiaPricingFx({directory:f.directory,sourceObservedAt:georgiaSourceAt,requiredCurrencies:['USD','EUR','GEL','RUB'],
  now:()=>new Date(tick++).toISOString(),request:async(url,options)=>{calls++;assert.equal(url,'https://www.cbr.ru/scripts/XML_daily.asp');
   assert.equal(options.method,'GET');assert.equal(options.redirect,'error');return new Response(syntheticCbrXml);}});
 assert.equal(calls,1);assert.equal(fx.receipt.market,'georgia');assert.equal(fx.receipt.rates.GEL.effectiveRate,320.01/10);
 assert.equal(fx.receipt.rates.GEL.rateDate,'2026-12-05');assert.equal(fx.receipt.rates.RUB.effectiveRate,1);
 assert.equal(fx.evidence.storedFallbackUsed,false);assert.equal(fx.receiptSha256,hash(json(fx.receipt)));
 assert.equal(await fs.readFile(path.join(f.directory,'evidence/fx/cbr.xml.bin'),'utf8'),syntheticCbrXml);
});

test('a refused, stale or incomplete currency response is retained and aborts without retry',async t=>{
 for(const kind of ['refused','stale','missing']){
  const f=await georgiaInputFixture(t);await fs.mkdir(f.directory);let calls=0;
  const body=kind==='refused'?'unavailable':kind==='stale'?syntheticCbrXml.replace('05.12.2026','01.01.2026'):syntheticCbrXml;
  await assert.rejects(captureGeorgiaPricingFx({directory:f.directory,sourceObservedAt:georgiaSourceAt,
   requiredCurrencies:['USD','EUR','RUB',...(kind==='missing'?['ABC']:[])],now:()=>georgiaInputAt,
   request:async()=>{calls++;return new Response(body,{status:kind==='refused'?503:200});}}),/fx_http|fx_stale_date|fx_currency_missing/);
  assert.equal(calls,1);assert.equal(await fs.readFile(path.join(f.directory,'evidence/fx/cbr.xml.bin'),'utf8'),body);
 }
});

test('REG reader permits only fixed readonly paths and never redirects or exposes transport errors',async()=>{
 const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',
  YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'SYNTHETIC',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret'};
 let calls=0;const reader=createGeorgiaRuntimeReader({environment,fetcher:async(url,options)=>{calls++;
  assert.ok(url.startsWith('https://s3.regru.cloud/avtocena-staging-8120751/migration-staging/full-20261011/'));
  assert.equal(options.redirect,'error');assert.equal(options.method,'GET');return new Response(null,{status:404});}});
 assert.equal(await reader({method:'GET',key:'catalog/internal/manifest.json',maxBytes:georgiaRuntimeObjectLimit('catalog/internal/manifest.json')}),null);
 for(const key of ['crm/all.json','catalog/internal/offers/other/a.json','catalog/vehicle-knowledge/models.json'])
  await assert.rejects(reader({method:'GET',key,maxBytes:64*1024**2}),/read_scope/);
 await assert.rejects(reader({method:'PUT',key:'markets/markets.json',maxBytes:georgiaRuntimeObjectLimit('markets/markets.json')}),/read_scope/);
 assert.equal(calls,1);
 const broken=createGeorgiaRuntimeReader({environment,fetcher:async()=>{throw Error('synthetic-secret');}});
 await assert.rejects(broken({method:'GET',key:'markets/markets.json',maxBytes:georgiaRuntimeObjectLimit('markets/markets.json')}),
  error=>error.message==='georgia_runtime_context_transport_failed');
});
