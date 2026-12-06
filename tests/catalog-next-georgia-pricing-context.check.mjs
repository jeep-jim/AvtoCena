// Mandatory integration with the clean accepted runtime, never an optional skip.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
import {sealGeorgiaPricingContext,openGeorgiaPricingContext,runGeorgiaPricingContextBatch,georgiaPricingStoredRates}
 from '../scripts/catalog-next/georgia-pricing-context.mjs';
import {georgiaSourceDescriptor,buildGeorgiaGeneration} from '../scripts/catalog-next/georgia-generation.mjs';
import {openGeorgiaQueryIndex} from '../scripts/catalog-next/georgia-query-index.mjs';
import {openGeorgiaPricingSession} from '../scripts/catalog-next/georgia-pricing-session.mjs';

const runtimeRoot=process.env.GEORGIA_TEST_RUNTIME_ROOT;
assert.ok(runtimeRoot&&path.isAbsolute(runtimeRoot),'GEORGIA_TEST_RUNTIME_ROOT is mandatory');
const runtimeSha='1d5bb7455c162a65bf06e1b20f392122badfad66',runtimeTree='7cd6380a11f4daf812974b06b44cc3aa0cb81248';
const at='2026-12-05T18:00:00.000Z',sourceObservedAt='2026-12-05T17:00:00.000Z';
const sha=value=>createHash('sha256').update(value).digest('hex'),digest=value=>sha(JSON.stringify(value)),run=promisify(execFile);
const sourceId=n=>n%2?'autopapa_georgia_open':'myauto_georgia_list',id=n=>sha(sourceId(n)+':'+n).slice(0,24);
async function runtime(code,cwd){
 const loader=createRequire(path.join(runtimeRoot,'package.json')).resolve('tsx');
 const result=await run(process.execPath,['--import',pathToFileURL(loader).href,'--input-type=module','-e',
  `import fs from 'node:fs/promises';import path from 'node:path';import {pathToFileURL} from 'node:url';
   const NativeDate=Date;globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[${JSON.stringify(at)}]));}static now(){return NativeDate.parse(${JSON.stringify(at)});}};
   globalThis.fetch=async()=>{throw Error('test_network_forbidden');};
   const load=n=>import(pathToFileURL(path.join(${JSON.stringify(runtimeRoot)},n)).href);
   const rates=await load('apps/web/lib/catalog/rates.ts'),wire=JSON.parse(await fs.readFile('fx.json','utf8'));
   const batch=rates.importCatalogFxBatch(wire,wire.receiptSha256);
   await rates.withCatalogFxBatch(batch,async()=>{${code}});`],
  {cwd,env:{PATH:path.dirname(process.execPath)+':/usr/local/bin:/usr/bin:/bin',JSON_STORAGE_DRIVER:'local',CATALOG_LIVE_RATE_DISABLED:'1',NODE_ENV:'production',TZ:'UTC'},
   timeout:120000,maxBuffer:24*1024**2});
 return JSON.parse(result.stdout);
}
async function fixture(t,{empty=false}={}){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-pricing-real-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const offers=(empty?[]:[1,2,3,4,5,6,7,8]).map(n=>({id:id(n),sourceId:sourceId(n),sourceOfferId:String(n),market:'georgia',offerType:'fixed',status:'active',
  make:'Synthetic',model:n===4?'Managed':'Known',trim:'1.6',year:n===6?2014:n===7?null:2020,
  sourcePrice:n===5?null:10000.25,sourceCurrency:n===5?'UNSUPPORTED':'USD',catalogPricingMode:'seller',totalRub:null,
  fuel:n===8?undefined:'petrol',powertrainKind:n===8?undefined:'combustion',engineCc:1598,powerHp:[4,7].includes(n)?undefined:122,
  powerDataConfidence:'source_exact',powerDataSource:'synthetic_source_exact',bodyType:'sedan',transmission:'automatic',drive:'fwd',
  images:n===5?[]:[{id:'photo'+n,url:'https://example.invalid/synthetic.jpg'}],firstSeenAt:sourceObservedAt,updatedAt:sourceObservedAt,
  operational:{sourceUrl:'https://example.invalid/private',semanticEvidence:{
   ...(n===8?{}:{fuel:{status:'exact',source:'synthetic_source'},powertrainKind:{status:'exact',source:'synthetic_source'}}),
   engineCc:{status:'exact',source:'synthetic_source',...(n===2?{rawValues:['1.6 l']}:{})}}}}));
 const normalizedSnapshot={version:1,updatedAt:sourceObservedAt,sourceCount:offers.length,items:offers},semanticModels=[];
 const providers=['autopapa_georgia_open','myauto_georgia_list'].map(source=>{
  const count=offers.filter(row=>row.sourceId===source).length,proof={version:1,kind:'synthetic-provider-proof-v1',scopeSha256:'c'.repeat(64),
   pageCount:1,rawRows:count,uniqueSourceIds:count,duplicateRows:0,allCanonicalRowsAccountedFor:true,upstreamAtomicSnapshot:false};
  return {sourceId:source,status:'captured_complete',sourceCount:count,pageCount:1,rawRows:count,paginationProof:proof};
 });
 const providerReferences=providers.map((provider,index)=>({sourceId:provider.sourceId,
  identity:{runId:String(41+index),attempt:'1',revision:'d'.repeat(40)},
  sourceRoot:'catalog/market-rebuild/v1/georgia/runs/'+(41+index)+'/1/source/',collectionSha256:String(index+6).repeat(64)}));
 providers.forEach((provider,index)=>Object.assign(provider,{providerReference:providerReferences[index],
  sourceStartedAt:sourceObservedAt,sourceObservedAt,sourceFinishedAt:sourceObservedAt}));
 const source={identity:{runId:'45',attempt:'1',revision:'d'.repeat(40)},sourceRoot:'catalog/market-rebuild/v1/georgia/runs/45/1/source/',
  collection:{key:'collection.json',bytes:1234,sha256:'a'.repeat(64)},sourceStartedAt:sourceObservedAt,sourceObservedAt,sourceFinishedAt:sourceObservedAt,sourceCount:offers.length,
  providerReferences,
  captureComplete:true,marketCoverageComplete:true,requiredSourceIds:providers.map(row=>row.sourceId),providers,
  paginationProof:{version:1,kind:'georgia-provider-pagination-proof-v1',scopeSha256:'e'.repeat(64),rawRows:offers.length,uniqueSourceIds:offers.length,providers}};
 const descriptor=georgiaSourceDescriptor(source),savedId=id(3),savedIdentity=digest([savedId,'georgia',sourceId(3),'3']);
 const saved={offerId:savedId,identity:savedIdentity,version:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',savedAt:'2026-12-01T00:00:00.000Z',savedBy:'synthetic',
  draft:{year:'2020',fuel:'petrol',engineCc:'1598',powerHp:'200',deliveryCity:''},calculation:{totalRub:1,breakdown:[]}};
 const values={
  'markets/markets.json':[{id:'georgia',versions:[{id:'fixture-georgia',version:1,status:'active',active:true,effectiveFrom:'2020-01-01T00:00:00.000Z',
   currency:'USD',serviceBundleVersion:1,securityDepositRub:160000,topAvtoCommissionRub:90000,logisticsRub:130000,
   brokerRub:35000,svhRub:35000,laboratoryRub:50000,sbktsRub:0,eptsRub:0,rfDeliveryRub:120000,otherFixedExpensesRub:0,
   percentExpenses:[{id:'synthetic-percent',title:'Synthetic percent',percent:1.5}],exchangeRateReservePercent:2,bankTransferPercent:1}]}],
  'catalog-editorial/current.json':{revision:'fixture',entries:{}},
  'catalog/georgia/current.json':normalizedSnapshot,'catalog/georgia/semantic-models.json':semanticModels,
  'catalog/georgia/source-descriptor.json':descriptor,
  'offer-calculation-previews/current.json':{version:1,entries:empty?{}:{[savedId]:{market:'georgia',sourceId:sourceId(3),sourceOfferId:'3',identity:savedIdentity,savedAt:saved.savedAt,preview:{totalRub:1}}}},
  ...(!empty?{['offer-calculations/'+sha(savedId)+'.json']:saved}:{}),
  'knowledge/management-vehicle-parameters/v1/current.json':{version:1,revision:'fixture-memory',models:empty?{}:{'synthetic:managed':{
   'encyclopedia:synthetic:managed':{offerId:'encyclopedia:synthetic:managed',key:'synthetic:managed',year:2020,version:'fixture-management',
    savedAt:'2026-12-02T00:00:00.000Z',savedBy:'fixture',calculationFieldsVersion:2,values:{engineCc:1598,fuel:'petrol',powerHp:125}}}}},
  'knowledge/encyclopedia/calculation-v1.json':{version:1,models:{},digest:digest({}),manifestDigest:'synthetic',createdAt:sourceObservedAt},
  'catalog/vehicle-encyclopedia-v2/manifest.json':{schemaVersion:2,workspace:'vehicle-encyclopedia-v2',collections:{brand:{records:0},model:{records:0},variant:{records:0}}},
  'catalog/vehicle-encyclopedia-v2/chunks/brands-0001.json':{schemaVersion:2,entityType:'brand',records:[]},
  'catalog/vehicle-encyclopedia-v2/chunks/models-0001.json':{schemaVersion:2,entityType:'model',records:[]},
  'catalog/vehicle-encyclopedia-v2/chunks/variants-0001.json':{schemaVersion:2,entityType:'variant',records:[]},
  'catalog/knowledge-core/manifest.json':{schemaVersion:1,status:'ready',runtimeContract:{power30Min:'never infer'},counts:{compiledCanonicalModels:0,compiledSourceVariants:0}},
  'catalog/knowledge-core/chunks/models-0001.json':{schemaVersion:1,entityType:'compiled_model',records:[]},
  'catalog/knowledge-core/chunks/variants-0001.json':{schemaVersion:1,entityType:'compiled_variant',records:[]},
  'catalog/power-reference/30-minute-power.json':[],'catalog/power-knowledge/vehicles.json':[],
  'catalog/vehicle-knowledge/models.json':[],'catalog/vehicle-knowledge/variants.json':[],
  'catalog/vehicle-knowledge/v2-bridge-models.json':[],'catalog/vehicle-knowledge/v2-bridge-variants.json':[],
 };
 const receipt={version:1,market:'georgia',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf:at,observedAt:at,
  rates:Object.fromEntries(Object.entries({USD:[90.01,1],EUR:[95.23,1],RUB:[1,1]}).map(([currency,[cbrRate,nominal]])=>
   [currency,{currency,cbrRate,nominal,effectiveRate:cbrRate/nominal,rateDate:'2026-12-05',rateSource:'cbr',fetchedAt:at}]))};
 const fxBatch={receipt,receiptSha256:digest(receipt)};values['fees/exchange-rates.json']=georgiaPricingStoredRates(fxBatch);
 for(const [name,value] of Object.entries(values)){const filename=path.join(directory,'data',name);await fs.mkdir(path.dirname(filename),{recursive:true});await fs.writeFile(filename,JSON.stringify(value));}
 await fs.writeFile(path.join(directory,'fx.json'),JSON.stringify(fxBatch));
 const args={directory,runtimeRoot,runtimeSha,runtimeTree,sourceObservedAt,fxBatch,verifiedNormalizedSnapshot:normalizedSnapshot,
  sourceCollectionSha:'a'.repeat(64),sourceDescriptor:descriptor,semanticModels};
 const context=await sealGeorgiaPricingContext(args);return {directory,context,offers,source,normalizedSnapshot,semanticModels,args};
}

test('actual1d Georgia preparation retains both sources, all raw rows, manual priority and exact city ledgers',async t=>{
 const f=await fixture(t),prepared=await runGeorgiaPricingContextBatch({directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256,offers:f.offers});
 assert.equal(prepared.offers.length,8);assert.deepEqual(prepared.offers.map(row=>row.id),f.offers.map(row=>row.id));
 assert.equal(prepared.calculations[id(1)].path,'active_business');assert.equal(prepared.calculations[id(2)].path,'seller_preview');
 assert.equal(prepared.calculations[id(3)].path,'saved_scenario');assert.equal(prepared.calculations[id(3)].parameters.powerHp,200);
 assert.equal(prepared.offers.find(row=>row.id===id(3)).powerHp,200);assert.equal(f.offers.find(row=>row.id===id(3)).powerHp,122);
 assert.equal(prepared.offers.find(row=>row.id===id(3)).totalRub,prepared.calculations[id(3)].calculation.totalRub);
 assert.equal(prepared.offers.find(row=>row.id===id(3)).powerDataSource,'manager_saved');
 assert.equal(prepared.calculations[id(4)].path,'management_scenario');
 assert.equal(prepared.dispositions.find(row=>row.id===id(6)).reason,'before_2015');assert.equal(prepared.dispositions.find(row=>row.id===id(7)).reason,'unknown_year');
 for(const n of [5,7,8])assert.equal(prepared.cityPrices[id(n)].baseRub,null);
 assert.equal(prepared.offers.find(row=>row.id===id(8)).fuel,undefined,'Georgia never inherits Japan petrol policy');
 assert.equal(prepared.offers.find(row=>row.id===id(5)).sourceCurrency,'UNSUPPORTED');assert.deepEqual(prepared.offers.find(row=>row.id===id(5)).images,[]);
 assert.equal(prepared.networkAttempts,0);assert.equal(prepared.storageWrites,0);assert.equal(prepared.unsealedReads,0);
 const built=await buildGeorgiaGeneration({context:f.context,normalizedSnapshot:f.normalizedSnapshot,source:f.source,semanticModels:f.semanticModels,
  generationId:'gen_georgia_99_1',outputDirectory:path.join(f.directory,'generation'),preparedBatch:prepared});
 assert.equal(built.manifest.sourceRows,8);assert.equal(built.manifest.rows,6);assert.equal(built.manifest.source.marketCoverageComplete,true);
 const query=await openGeorgiaQueryIndex({filename:built.paths.query,manifest:built.queryIndex});t.after(()=>query.close());
 assert.equal(query.get(id(6)),null);assert.equal(query.get(id(7)),null);
 for(const city of prepared.deliveryCities)assert.equal(query.get(id(1),city).queryRub,prepared.cityPrices[id(1)].values[city]);
 assert.deepEqual(query.query({powerFrom:190,powerTo:210}).items.map(row=>row.id),[id(3)]);
 await fs.writeFile(path.join(f.directory,'prepared-order.json'),JSON.stringify(prepared.offers.filter(row=>
  prepared.dispositions.find(disposition=>disposition.id===row.id).admitted).map(row=>({...row,sourceGroup:row.sourceId}))));
 const order=await runtime(`
  const storage=await load('apps/web/lib/catalog/storage.ts'),display=await load('apps/web/lib/catalog/display-order.ts');
  const rows=JSON.parse(await fs.readFile('prepared-order.json','utf8')),out={};
  for(const [key,city,onlyPriced] of [['all',undefined,false],['city','Москва',false],['priced',undefined,true]]){
    const selected=rows.filter(row=>!onlyPriced||row.totalRub||row.savedCalculationPreview||row.deliveredCalculationPreview);
    storage.catalogSearchProjectionSort(selected,'updatedAt',city);storage.catalogSearchProjectionBalanceSources(selected);
    selected.sort(display.catalogDisplayOrderComparator());out[key]=selected.map(row=>row.id);
  }
  process.stdout.write(JSON.stringify(out));`,f.directory);
 assert.deepEqual(query.query().items.map(row=>row.id),order.all);
 assert.deepEqual(query.query({cityKey:'Москва'}).items.map(row=>row.id),order.city);
 assert.deepEqual(query.query({hasPrice:'yes'}).items.map(row=>row.id),order.priced);
 const replay=await runtime(`
  const source=JSON.parse(await fs.readFile('data/catalog/georgia/current.json','utf8'));
  const customs=await load('apps/web/lib/catalog/customs-pricing.ts'),business=await load('apps/web/lib/catalog/live-business-pricing.ts');
  const full=await customs.calculateOfferWithVerifiedSpecifications({...source.items[0],catalogPricingMode:undefined});
  const [priced]=await business.applyActiveBusinessPriceBatch([full],{readOnly:true,retainFullSnapshot:true});
  const {priceCardForCity}=await load('apps/web/lib/catalog/card-city-delivery.ts');
  const {DELIVERY_CITIES}=await load('apps/web/lib/catalog/city-delivery.ts');
  process.stdout.write(JSON.stringify({base:priced.totalRub,customs:priced.calculationSnapshot.customs,prices:Object.fromEntries([...DELIVERY_CITIES,'__unquoted__'].map(city=>[city,priceCardForCity(priced,city).offer.totalRub]))}));`,f.directory);
 assert.equal(prepared.cityPrices[id(1)].baseRub,replay.base);assert.deepEqual(prepared.calculations[id(1)].calculation.customs,replay.customs);
 assert.deepEqual(prepared.cityPrices[id(1)].values,replay.prices);
 assert.deepEqual(await runGeorgiaPricingContextBatch({directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256,offers:f.offers}),prepared);
});

test('foreign identities, changed normalized prices, missing linked records and empty nonempty-source batches are rejected',async t=>{
 const f=await fixture(t),args={directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256};
 await assert.rejects(runGeorgiaPricingContextBatch({...args,offers:[{...f.offers[0],market:'japan'}]}),/offer_scope/);
 await assert.rejects(runGeorgiaPricingContextBatch({...args,offers:[{...f.offers[0],sourcePrice:1}]}),/offer_source_binding/);
 await assert.rejects(runGeorgiaPricingContextBatch({...args,offers:[]}),/empty_batch_scope/);
 await fs.writeFile(path.join(f.directory,'data/offer-calculations/'+sha(id(3))+'.json'),'null');
 await assert.rejects(openGeorgiaPricingContext(args),/saved_record_binding/);
});

test('genuine complete-empty Georgia context returns actual delivery metadata and remains buildable',async t=>{
 const f=await fixture(t,{empty:true}),prepared=await runGeorgiaPricingContextBatch({directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256,offers:[]});
 assert.deepEqual(prepared.offers,[]);assert.ok(prepared.deliveryCities.length>0);assert.equal(prepared.networkAttempts,0);
 const built=await buildGeorgiaGeneration({context:f.context,normalizedSnapshot:f.normalizedSnapshot,source:f.source,semanticModels:f.semanticModels,
  generationId:'gen_georgia_100_1',outputDirectory:path.join(f.directory,'empty-generation'),preparedBatch:prepared});
 assert.equal(built.manifest.rows,0);assert.equal(built.manifest.sourceRows,0);
});

test('one sealed actual1d worker keeps exact batch and city results across batches with four full context opens for the entire session',async t=>{
 const f=await fixture(t),args={directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256};
 const session=await openGeorgiaPricingSession(args);t.after(()=>session.close());const pid=session.workerPid;
 for(const offers of [f.offers.slice(0,3),f.offers.slice(3,6),f.offers.slice(6)]){
  const ordinary=await runGeorgiaPricingContextBatch({...args,offers});
  assert.deepEqual(await session.batch(offers),ordinary);assert.equal(session.workerPid,pid);
 }
 const finish=await session.finish();assert.deepEqual(finish,{completed:true,contextReceiptSha256:f.context.receiptSha256,
  workerProcesses:1,batches:3,parentContextOpens:2,workerContextOpens:2});
 assert.equal(session.closed,true);assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});
});

test('captured-input edits, restoredmtime edits, symlink replacement and new entries between batches stop the persistent worker',async t=>{
 for(const kind of ['content','restoredmtime','symlink','new_entry'])await t.test(kind,async t=>{
  const f=await fixture(t),session=await openGeorgiaPricingSession({directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256});
  t.after(()=>session.close());await session.batch(f.offers.slice(0,2));
  const filename=path.join(f.directory,'data/markets/markets.json');
  if(kind==='new_entry')await fs.writeFile(path.join(f.directory,'data/new-unsealed.json'),'{}');
  else if(kind==='symlink'){await fs.rename(filename,filename+'.prior');await fs.symlink(filename+'.prior',filename);}
  else{const prior=await fs.stat(filename),bytes=await fs.readFile(filename,'utf8');await fs.writeFile(filename,bytes.replace('90000','90001'));
   if(kind==='restoredmtime')await fs.utimes(filename,prior.atime,prior.mtime);}
  await assert.rejects(session.batch(f.offers.slice(2,4)),/georgia_context_files_changed/);
  assert.equal(session.closed,true);assert.throws(()=>process.kill(session.workerPid,0),{code:'ESRCH'});
 });
});

test('a controlled runtime edit between batches is detected even when its pricing module is already cached',async t=>{
 const f=await fixture(t),clone=path.join(os.tmpdir(),'georgia-pricing-runtime-tamper-'+path.basename(f.directory));
 await run('/usr/bin/git',['worktree','add','--quiet','--no-checkout','--detach',clone,runtimeSha],{cwd:runtimeRoot});
 t.after(()=>run('/usr/bin/git',['worktree','remove','--force',clone],{cwd:runtimeRoot}));
 // Keep the real checked/imported boundary while avoiding a second copy of
 // unrelated historical research reports in a constrained test filesystem.
 await run('/usr/bin/git',['sparse-checkout','set','--no-cone','/apps/web/lib/','/packages/','/scripts/',
  '/package.json','/package-lock.json','/apps/web/package.json','/apps/web/tsconfig.json',
  '/data/catalog/refresh-policy-v1.json','/data/catalog/power-reference/reported-power30-precedents.json',
  '/data/catalog/research/public-quote-quarantine-20260916.json'],{cwd:clone});
 await run('/usr/bin/git',['reset','--hard','--quiet','HEAD'],{cwd:clone});
 await fs.symlink(path.join(runtimeRoot,'node_modules'),path.join(clone,'node_modules'),'dir');
 const session=await openGeorgiaPricingSession({directory:f.directory,runtimeRoot:clone,expectedReceiptSha256:f.context.receiptSha256});
 t.after(()=>session.close());await session.batch(f.offers.slice(0,2));
 await fs.appendFile(path.join(clone,'apps/web/lib/catalog/city-delivery.ts'),'\n// between-batch tamper fixture\n');
 await assert.rejects(session.batch(f.offers.slice(2,4)),/georgia_context_files_changed/);
 assert.equal(session.closed,true);assert.throws(()=>process.kill(session.workerPid,0),{code:'ESRCH'});
});

test('fresh authority before send and after result closes a revoked worker without accepting another batch',async t=>{
 for(const revokeAt of ['before','after'])await t.test(revokeAt,async t=>{
  const f=await fixture(t);let enabled=true,reads=0,failAt=Infinity;
  const session=await openGeorgiaPricingSession({directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256,
   assertAuthority:async()=>{reads++;if(!enabled||reads===failAt)throw Error('owner_disabled');}});
  t.after(()=>session.close());await session.batch(f.offers.slice(0,2));
  if(revokeAt==='before')enabled=false;else failAt=reads+2;
  await assert.rejects(session.batch(f.offers.slice(2,4)),/owner_disabled/);
  assert.equal(session.diagnostics().batches,1);assert.equal(session.closed,true);
  assert.throws(()=>process.kill(session.workerPid,0),{code:'ESRCH'});
 });
});

test('the final seal rejects a change after the last accepted batch and reaps the worker',async t=>{
 const f=await fixture(t),session=await openGeorgiaPricingSession({directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256});
 t.after(()=>session.close());await session.batch(f.offers);
 const filename=path.join(f.directory,'data/catalog/georgia/current.json');
 await fs.appendFile(filename,' ');
 await assert.rejects(session.finish(),/georgia_context_files_changed/);
 assert.equal(session.diagnostics().finished,false);assert.equal(session.closed,true);
 assert.throws(()=>process.kill(session.workerPid,0),{code:'ESRCH'});
});
