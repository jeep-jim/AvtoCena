// Mandatory accepted-runtime integration. No live source or FX request.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {gunzipSync} from 'node:zlib';
import {prepareGeorgiaSavedGeneration,discoverGeorgiaModelYears,GEORGIA_PRICING_RUNTIME_SHA,GEORGIA_PRICING_RUNTIME_TREE}
 from '../scripts/catalog-next/georgia-prepare.mjs';
import {openGeorgiaPricingContext,sealGeorgiaPricingContext} from '../scripts/catalog-next/georgia-pricing-context.mjs';
import {beginGeorgiaRuntimeContext,createGeorgiaBundledReader,captureGeorgiaPricingFx} from '../scripts/catalog-next/georgia-runtime-context.mjs';
import {collectGeorgiaSavedSource,georgiaSavedSourceRoot} from '../scripts/catalog-next/georgia-saved-source.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {myAutoJson,myAutoRow} from './helpers/georgia-myauto-source-fixture.mjs';
import {collectCompleteGeorgiaSavedSource} from '../scripts/catalog-next/georgia-complete-source.mjs';
import {assembleGeorgiaProviderPreservingSource} from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {preservingFixture} from './helpers/georgia-preserving-source-fixture.mjs';
import {georgiaInputFixture,georgiaInputAt,georgiaSourceAt,hash,json,syntheticCbrXml,sourceId,georgiaTestSources,georgiaTestEncyclopedia}
 from './helpers/georgia-pricing-input-fixture.mjs';

const runtimeRoot=process.env.GEORGIA_TEST_RUNTIME_ROOT;
assert.ok(runtimeRoot&&path.isAbsolute(runtimeRoot),'GEORGIA_TEST_RUNTIME_ROOT is mandatory');
const id=n=>sourceId(georgiaTestSources[0],String(n));
async function fixture(t){
 const f=await georgiaInputFixture(t,{offers:[],includeManual:false}),identity={runId:'911',attempt:'1',revision:'a'.repeat(40)};
 const root=georgiaSavedSourceRoot(identity),objects=new Map();let sourceCalls=0,sourceWrites=0,fxCalls=0,tick=Date.parse(georgiaSourceAt);
 const storage={root,assertPrivateBucket:async()=>({verified:true}),read:async key=>objects.get(key)??null,
  create:async(key,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);sourceWrites++;objects.set(key,Buffer.from(bytes));}};
 const rows=(id,year,price)=>({id:String(id),year,price,extra:'1.6 l petrol 122 hp'});
 const pages=[autoPapaHtml({page:1,rows:[rows(100001,2015,12345),rows(100002,2014,500),rows(100003,null,null)]}),
  autoPapaHtml({page:2,rows:[rows(100001,2015,12000),rows(100004,2020,null),rows(100005,2019,null)],jsonRows:[{
   '@type':['Car','Product'],url:'https://autopapa.ge/en/usd/toyota/camry/100005',brand:{name:'Toyota'},model:'Camry',vehicleModelDate:'2019',
   offers:{'@type':'Offer',price:'10000.25',priceCurrency:'GEL'}}]})
   .replace('<img src="https://autopapa.ge/photos/100004.jpg">','')];
 const source=await collectGeorgiaSavedSource({identity,storage,assertAuthority:async()=>true,pause:async()=>{},now:()=>new Date(tick++).toISOString(),
  request:async()=>{const page=pages[sourceCalls++];assert.ok(page);return new Response(page,{headers:{'content-type':'text/html'}});}});
 tick=Date.parse(georgiaInputAt);
 return {...f,source,objects,sourceCalls:()=>sourceCalls,sourceWrites:()=>sourceWrites,fxCalls:()=>fxCalls,
  input:{sourceIdentity:identity,sourceStorage:storage,sourceCollectionSha:source.collection.sha256,sourceMode:'provider',
   runtimeRoot,runtimeSha:GEORGIA_PRICING_RUNTIME_SHA,runtimeTree:GEORGIA_PRICING_RUNTIME_TREE,
   encyclopedia:georgiaTestEncyclopedia,outputDirectory:path.join(f.parent,'prepared'),generationId:'gen_georgia_912_1',
   readObject:f.readObject,bundledInputs:f.bundled,now:()=>new Date(tick++).toISOString(),pricingBatchSize:2,
   requestFx:async(url,options)=>{fxCalls++;assert.equal(url,'https://www.cbr.ru/scripts/XML_daily.asp');assert.equal(options.method,'GET');
    return new Response(syntheticCbrXml,{headers:{'content-type':'application/xml'}});},assertAuthority:async()=>true}};
}

test('saved raw pages -> pure normalization -> sealed actual1d pricing batches -> independent Georgia generation',async t=>{
 const f=await fixture(t),before={calls:f.sourceCalls(),writes:f.sourceWrites(),objects:[...f.objects].map(([key,value])=>[key,hash(value)])},progress=[];
 const result=await prepareGeorgiaSavedGeneration({...f.input,onProgress:async value=>progress.push(value)});
 assert.equal(result.source.sourceObservedAt,f.source.sourceObservedAt);assert.equal(result.source.captureComplete,true);
 assert.equal(result.source.marketCoverageComplete,false);assert.equal(result.source.providers[1].sourceCount,null);
 assert.equal(result.normalizedSnapshot.sourceCount,5);assert.equal(result.normalization.rows,5);
 assert.equal(result.normalizedSnapshot.items.find(row=>row.id===id(100001)).sourcePrice,12000,'latest canonical source appearance wins');
 const gel=result.normalizedSnapshot.items.find(row=>row.id===id(100005));assert.equal(gel.sourcePrice,10000.25);assert.equal(gel.sourceCurrency,'GEL');
 assert.equal(result.fxBatch.receipt.rates.GEL.effectiveRate,320.01/10);assert.equal(result.context.receipt.pricingMarket,'georgia');
 assert.equal(result.generation.manifest.rows,3);assert.equal(result.generation.manifest.sourceRows,5);assert.equal(result.generation.reconciliation.sourceRawRows,6);
 assert.equal(result.generation.reconciliation.before2015Rows,1);assert.equal(result.generation.reconciliation.unknownYearRows,1);
 assert.equal(result.generation.manifest.minimumYear,2015);assert.equal(result.generation.manifest.activationAuthorized,false);
 assert.equal(result.sourceRequests,0);assert.equal(result.officialFxRequests,1);assert.equal(result.storageWrites,0);assert.equal(result.published,false);
 assert.equal(f.fxCalls(),1);assert.deepEqual({calls:f.sourceCalls(),writes:f.sourceWrites(),objects:[...f.objects].map(([key,value])=>[key,hash(value)])},before);
 assert.deepEqual(progress.filter(row=>row.phase==='georgia_prices_batch_prepared').map(row=>row.processedRows),[2,4,5]);
 const contextDirectory=result.paths.pricingContext;
 assert.equal(await fs.readFile(path.join(contextDirectory,'evidence/fx/cbr.xml.bin'),'utf8'),syntheticCbrXml);
 assert.equal(JSON.parse(await fs.readFile(path.join(contextDirectory,'evidence/baseline/current.json'))).sourceCount,0);
 const ledger=(await fs.readFile(path.join(contextDirectory,'NORMALIZATION.ndjson'),'utf8')).trim().split('\n').map(JSON.parse);
 assert.equal(ledger.length,5);assert.equal(ledger.find(row=>row.id===id(100001)).rawRef.pageNumber,2);
 assert.ok(ledger.every(row=>row.rawRef.collectionSha256===f.source.collection.sha256));
 const normalizedContext=JSON.parse(await fs.readFile(path.join(contextDirectory,'NORMALIZATION_CONTEXT.json')));
 assert.ok(normalizedContext.normalizationInputs.some(pin=>pin.file.endsWith('georgia-autopapa-html.mjs')));
 assert.equal(normalizedContext.normalizedSnapshotSha256,hash(json(result.normalizedSnapshot)));
 const models=JSON.parse(await fs.readFile(path.join(contextDirectory,'data/catalog/georgia/semantic-models.json')));
 assert.equal(models[0].model,'Camry');assert.deepEqual(models[0].aliases,['Camry XV']);
 const db=new DatabaseSync(result.generation.paths.details,{readOnly:true});
 try{
  assert.equal(db.prepare('SELECT COUNT(*) n FROM offers').get().n,5);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM offers WHERE admitted=0').get().n,2);
  const missing=JSON.parse(db.prepare('SELECT full_json FROM offers WHERE id=?').get(id(100004)).full_json);
  assert.equal(missing.sourcePrice,null);assert.deepEqual(missing.images,[]);
  const prices=n=>JSON.parse(gunzipSync(db.prepare('SELECT prices_gzip FROM city_ledgers WHERE id=?').get(id(n)).prices_gzip));
  assert.ok(prices(100001).baseRub>0);assert.equal(prices(100004).baseRub,null);assert.ok(prices(100005).baseRub>0);
 }finally{db.close();}
 const inventory=JSON.parse(await fs.readFile(path.join(contextDirectory,'GEORGIA_BUNDLED_KNOWLEDGE.json')));
 assert.equal(result.context.receipt.georgiaBundledKnowledgeReceiptSha256,inventory.receiptSha256);
 assert.equal(result.generation.manifest.georgiaBundledKnowledgeReceiptSha256,inventory.receiptSha256);
 await openGeorgiaPricingContext({directory:contextDirectory,runtimeRoot,expectedReceiptSha256:result.context.receiptSha256});
 await fs.writeFile(path.join(contextDirectory,'data/catalog/vehicle-knowledge/models.json'),'[]');
 await assert.rejects(openGeorgiaPricingContext({directory:contextDirectory,runtimeRoot,expectedReceiptSha256:result.context.receiptSha256}),/inputs_changed/);
});

test('a changed retained source and a missing required manual input fail before any new FX or generation',async t=>{
 const changed=await fixture(t);changed.objects.set(changed.input.sourceStorage.root+'raw/autopapa-list/1.bin',Buffer.from('changed'));
 await assert.rejects(prepareGeorgiaSavedGeneration(changed.input),/georgia_saved_source_/);assert.equal(changed.fxCalls(),0);
 const manual=await fixture(t),offerId=id(100001);
 manual.values['offer-calculation-previews/current.json'].entries[offerId]={market:'georgia',sourceId:georgiaTestSources[0],sourceOfferId:'100001'};
 await assert.rejects(prepareGeorgiaSavedGeneration(manual.input),/required_object_missing/);assert.equal(manual.fxCalls(),0);
 await assert.rejects(fs.stat(path.join(manual.input.outputDirectory,'generation','GENERATION.json')),{code:'ENOENT'});
});

test('complete production provider adapters reach actual1d preparation with exactly two verified saved-object passes',async t=>{
 const f=await georgiaInputFixture(t,{offers:[],includeManual:false}),identity={runId:'913',attempt:'1',revision:'a'.repeat(40)},
  objects=new Map(),reads=new Map(),stores=new Map(),sourcePages=new Map(georgiaTestSources.map(id=>[id,0]));
 const storage=root=>({root,assertPrivateBucket:async()=>({verified:true}),
  read:async key=>{assert.ok(key.startsWith(root));reads.set(key,(reads.get(key)??0)+1);return objects.get(key)??null;},
  create:async(key,bytes,condition)=>{assert.ok(key.startsWith(root));assert.deepEqual(condition,{ifNoneMatch:'*'});
   assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}});
 const aggregate=storage(georgiaSavedSourceRoot(identity));let tick=Date.parse(georgiaSourceAt),fxCalls=0;
 const source=await collectCompleteGeorgiaSavedSource({identity,storage:aggregate,
  createProviderStorage:async({sourceId,sourceRoot})=>{const child=storage(sourceRoot);stores.set(sourceId,child);return child;},
  request:async source=>{const page=sourcePages.get(source)+1;sourcePages.set(source,page);
   return new Response(source===georgiaTestSources[0]?autoPapaHtml({page,last:2,
    rows:[{id:String(100000+page),year:page===1?2015:2014,price:12000,extra:'1.6 l petrol 122 hp'}]}):
    myAutoJson({page,rows:[myAutoRow({car_id:71352619,prod_year:2020,price_usd:page===1?9900:12000})]}),
    {headers:{'content-type':source===georgiaTestSources[0]?'text/html':'application/json'}});},
  assertAuthority:async()=>true,now:()=>new Date(tick++).toISOString(),pause:async ms=>{tick+=ms;}});
 const before=[...objects].map(([key,bytes])=>[key,hash(bytes)]);reads.clear();tick=Date.parse(georgiaInputAt);
 const result=await prepareGeorgiaSavedGeneration({sourceIdentity:identity,sourceStorage:aggregate,sourceCollectionSha:source.collection.sha256,
  sourceMode:'complete',openProviderStorage:async ref=>stores.get(ref.sourceId),runtimeRoot,
  runtimeSha:GEORGIA_PRICING_RUNTIME_SHA,runtimeTree:GEORGIA_PRICING_RUNTIME_TREE,encyclopedia:georgiaTestEncyclopedia,
  outputDirectory:path.join(f.parent,'complete-prepared'),generationId:'gen_georgia_914_1',readObject:f.readObject,bundledInputs:f.bundled,
  now:()=>new Date(tick++).toISOString(),pricingBatchSize:2,assertAuthority:async()=>true,
  requestFx:async()=>{fxCalls++;return new Response(syntheticCbrXml,{headers:{'content-type':'application/xml'}});}});
 assert.equal(result.source.marketCoverageComplete,true);assert.equal(result.normalizedSnapshot.sourceCount,3);
 assert.equal(result.generation.manifest.rows,2);assert.equal(result.generation.manifest.sourceRows,3);
 assert.equal(result.generation.reconciliation.sourceRawRows,4);assert.equal(result.generation.reconciliation.before2015Rows,1);
 assert.equal(result.normalizedSnapshot.items.find(row=>row.sourceId===georgiaTestSources[1]).sourcePrice,12000);
 assert.equal(result.normalization.rows,3);assert.equal(fxCalls,1);assert.equal(result.sourceRequests,0);
 for(const key of objects.keys())if(/\/(?:raw|response-receipts)\//.test(key))assert.equal(reads.get(key),2,key);
 assert.deepEqual([...objects].map(([key,bytes])=>[key,hash(bytes)]),before);
 assert.deepEqual([...sourcePages.values()],[2,2]);
 for(const name of ['georgia-myauto-json.mjs','georgia-myauto-enums.mjs'])
  assert.ok(result.normalizationInputs.some(pin=>pin.file.endsWith('/'+name)));
});

test('retained published MyAuto and a fresh complete AutoPapa reach the sealed actual1d pricing runtime as separate coverage',async t=>{
 const inputs=await georgiaInputFixture(t,{offers:[],includeManual:false}),f=await preservingFixture({observedAt:georgiaSourceAt});
 const source=await assembleGeorgiaProviderPreservingSource(f.args);let fxCalls=0,tick=Date.parse(georgiaInputAt);
 const before=[...f.storage.objects,...f.provider.objects].map(([key,bytes])=>[key,hash(bytes)]);
 const result=await prepareGeorgiaSavedGeneration({sourceIdentity:f.owner,sourceStorage:f.storage,sourceCollectionSha:source.collection.sha256,
  sourceMode:'preserving',openProviderStorage:f.args.openProviderStorage,runtimeRoot,runtimeSha:GEORGIA_PRICING_RUNTIME_SHA,
  runtimeTree:GEORGIA_PRICING_RUNTIME_TREE,encyclopedia:georgiaTestEncyclopedia,
  outputDirectory:path.join(inputs.parent,'preserving-prepared'),generationId:'gen_georgia_915_1',
  readObject:inputs.readObject,bundledInputs:inputs.bundled,now:()=>new Date(tick++).toISOString(),pricingBatchSize:2,assertAuthority:async()=>true,
  requestFx:async()=>{fxCalls++;return new Response(syntheticCbrXml,{headers:{'content-type':'application/xml'}});}});
 assert.equal(result.source.version,2);assert.equal(result.source.assemblyComplete,true);assert.equal(result.source.captureComplete,false);
 assert.equal(result.source.marketCoverageComplete,false);assert.equal(result.normalizedSnapshot.sourceCount,2);
 assert.deepEqual(result.normalizedSnapshot.items.find(row=>row.sourceId==='myauto_georgia_list'),f.original);
 assert.equal(result.generation.manifest.source.providers[1].sourceObservedAt,f.original.operational.savedSourceObservedAt);
 assert.equal(result.generation.reconciliation.sourceRawRows,1);assert.equal(result.generation.reconciliation.retainedInputRows,1);
 assert.equal(result.generation.reconciliation.allInputRowsAccountedFor,true);assert.equal(fxCalls,1);assert.equal(result.sourceRequests,0);
 assert.deepEqual([...f.storage.objects,...f.provider.objects].map(([key,bytes])=>[key,hash(bytes)]),before);
 for(const name of ['georgia-provider-preserving-source.mjs','georgia-provider-preserving-schema.mjs','georgia-retained-provider.mjs'])
  assert.ok(result.normalizationInputs.some(pin=>pin.file.endsWith('/'+name)));
 await openGeorgiaPricingContext({directory:result.paths.pricingContext,runtimeRoot,expectedReceiptSha256:result.context.receiptSha256});
});

test('actual exact1d Git knowledge, including all legacy model chunks, materializes and seals without missing-data fallbacks',async t=>{
 const f=await georgiaInputFixture(t,{offers:[],includeManual:false});
 const bundled=await createGeorgiaBundledReader({runtimeRoot,runtimeSha:GEORGIA_PRICING_RUNTIME_SHA,runtimeTree:GEORGIA_PRICING_RUNTIME_TREE});
 const capture=await beginGeorgiaRuntimeContext({...f.start,bundled});
 const fxBatch=await captureGeorgiaPricingFx({directory:f.directory,sourceObservedAt:georgiaSourceAt,requiredCurrencies:capture.requiredCurrencies,
  now:()=>georgiaInputAt,request:async()=>new Response(syntheticCbrXml)});
 const discovery=await discoverGeorgiaModelYears({directory:f.directory,runtimeRoot,runtimeSha:GEORGIA_PRICING_RUNTIME_SHA,runtimeTree:GEORGIA_PRICING_RUNTIME_TREE,
  offers:[],files:capture.discoveryFiles,absentPaths:capture.discoveryAbsentPaths,pricingAsOf:fxBatch.receipt.pricingAsOf});
 assert.ok(discovery.semanticModels.length>0);assert.deepEqual(discovery.modelYears,[]);
 const materialization=await capture.finish({...f.finish,fxBatch,semanticModels:discovery.semanticModels});
 const inventory=JSON.parse(await fs.readFile(path.join(f.directory,'GEORGIA_BUNDLED_KNOWLEDGE.json')));
 assert.equal(inventory.receipt.files.length,250);assert.equal(inventory.receipt.files.filter(row=>row.path.startsWith('data/catalog/vehicle-knowledge/')).length,107);
 assert.equal(inventory.receiptSha256,'699df62a692e320d39a9527c461a375f2e59ee012e2ce921d6d9b999f4189b0d');
 assert.equal(materialization.receipt.bundledObjects.length,250);
 const context=await sealGeorgiaPricingContext({directory:f.directory,runtimeRoot,runtimeSha:GEORGIA_PRICING_RUNTIME_SHA,runtimeTree:GEORGIA_PRICING_RUNTIME_TREE,
  sourceObservedAt:georgiaSourceAt,fxBatch,verifiedNormalizedSnapshot:f.snapshot,sourceCollectionSha:f.sourceDescriptor.sourceCollectionSha,
  sourceDescriptor:f.sourceDescriptor,semanticModels:discovery.semanticModels,georgiaBundledKnowledgeReceiptSha256:inventory.receiptSha256});
 assert.equal(context.receipt.georgiaBundledKnowledgeReceiptSha256,inventory.receiptSha256);
 assert.ok(context.receipt.counts.legacyModels>0);assert.ok(context.receipt.counts.legacyVariants>0);
 assert.ok(context.receipt.counts.bridgeVariants>0);assert.equal(context.receipt.semanticModelsSha256,hash(json(discovery.semanticModels)));
 await openGeorgiaPricingContext({directory:f.directory,runtimeRoot,expectedReceiptSha256:context.receiptSha256});
});
