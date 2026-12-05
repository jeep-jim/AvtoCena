// Mandatory real accepted-runtime integration. This file is invoked explicitly
// with a pristine1d checkout; it never skips or substitutes mock pricing code.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {gunzipSync} from 'node:zlib';
import {collectGreenSavedSource,greenSavedSourceRoot} from '../scripts/catalog-next/green-saved-source.mjs';
import {prepareGreenSavedGeneration,GREEN_PRICING_RUNTIME_SHA,GREEN_PRICING_RUNTIME_TREE} from '../scripts/catalog-next/green-prepare.mjs';
import {openGreenPricingContext} from '../scripts/catalog-next/green-pricing-context.mjs';

const runtimeRoot=process.env.GREEN_TEST_RUNTIME_ROOT;
assert.ok(runtimeRoot&&path.isAbsolute(runtimeRoot),'GREEN_TEST_RUNTIME_ROOT is mandatory');
const hash=value=>createHash('sha256').update(value).digest('hex'),json=value=>Buffer.from(JSON.stringify(value));
const blobHash=body=>createHash('sha1').update('blob '+body.length+'\0').update(body).digest('hex');
const order=value=>Array.isArray(value)?value.map(order):value!==null&&typeof value==='object'
 ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,order(value[key])])):value;
const sourceIdentity={runId:'97531',attempt:'1',revision:'f'.repeat(40)};
const encyclopedia={bindingReleaseSha:'b'.repeat(40),expectedIndexDigest:hash('{}')};
const lot=(id,changes={})=>({id,isSold:false,location:'japan',subgroup:'auto',company:'Fixture',model:'Known',year:2020,
 priceInJapan:920000,priceInJapanCurrency:'JPY',horsepower:122,engineVolumeNum:1600,fuel:'petrol',mileageNum:89,
 media:['https://img.akebono.world/synthetic-'+id+'.JPG'],...changes});
async function fixture(t,rows) {
 const parent=await fs.mkdtemp(path.join(os.tmpdir(),'green-full-prepare-'));t.after(()=>fs.rm(parent,{recursive:true,force:true}));
 const objects=new Map(),sourceRoot=greenSavedSourceRoot(sourceIdentity);let sourceRequests=0,writes=0,tick=Date.parse('2026-12-05T14:00:00.000Z');
 const sourceStorage={root:sourceRoot,async assertPrivateBucket(){},
  async read(key){return objects.has(key)?Buffer.from(objects.get(key)):null;},
  async create(key,bytes,condition){assert.deepEqual(condition,{ifNoneMatch:'*'});assert.ok(!objects.has(key));writes++;objects.set(key,Buffer.from(bytes));}};
 const source=await collectGreenSavedSource({identity:sourceIdentity,storage:sourceStorage,assertAuthority:async()=>true,pause:async()=>{},now:()=>new Date(tick++).toISOString(),
  request:async(url,options)=>{sourceRequests++;const query=JSON.parse(options.body);
   const value=url.includes('/auto/calculator')?{data:{params:{nodes:[{parameter:'automobile_freight',constant:'74000',paramGroupConditions:[]}]}}}
    :url.includes('/exchange-rate/')?{data:{exchangeRate:{sell:'56.7',nominal:'100'}}}
    :{data:{lotsPaginatedList:{totalCount:rows.length,items:rows.slice(query.variables.offset,query.variables.offset+50)}}};
   return new Response(JSON.stringify(value),{headers:{'content-type':'application/json'}});}});
 const values={
  'markets/markets.json':[{id:'japan',versions:[{id:'fixture-japan-settings',version:1,status:'active',active:true,
   effectiveFrom:'2020-01-01T00:00:00.000Z',currency:'JPY',serviceBundleVersion:1,exchangeRateReservePercent:2,
   securityDepositRub:160000,topAvtoCommissionRub:90000,logisticsRub:130000,brokerRub:35000,svhRub:35000,
   laboratoryRub:50000,sbktsRub:0,eptsRub:0,rfDeliveryRub:120000,otherFixedExpensesRub:0,
   percentExpenses:[{id:'fixture-percent',title:'Synthetic percent',percent:1.5}]}]}],
  'catalog-editorial/current.json':{revision:'fixture-actual-empty',entries:{}},
  'offer-calculation-previews/current.json':{version:1,entries:{}},
  'catalog/green-corner/current.json':{version:1,updatedAt:'2026-12-04T00:00:00.000Z',sourceCount:0,items:[]},
  'knowledge/management-vehicle-parameters/v1/current.json':{version:1,revision:'fixture-actual-empty',models:{}},
  ['knowledge/encyclopedia/calculation-releases/'+encyclopedia.bindingReleaseSha+'.json']:{version:1,release:encyclopedia.bindingReleaseSha,
   digest:encyclopedia.expectedIndexDigest,key:'knowledge/encyclopedia/calculation-indexes/'+encyclopedia.expectedIndexDigest+'.json'},
  ['knowledge/encyclopedia/calculation-indexes/'+encyclopedia.expectedIndexDigest+'.json']:{version:1,models:{},digest:encyclopedia.expectedIndexDigest},
  'catalog/vehicle-encyclopedia-v2/manifest.json':{schemaVersion:2,workspace:'vehicle-encyclopedia-v2',collections:{brand:{chunks:1,records:0},model:{chunks:1,records:0},variant:{chunks:1,records:0}}},
  'catalog/vehicle-encyclopedia-v2/chunks/brands-0001.json':{schemaVersion:2,entityType:'brand',records:[]},
  'catalog/vehicle-encyclopedia-v2/chunks/models-0001.json':{schemaVersion:2,entityType:'model',records:[]},
  'catalog/vehicle-encyclopedia-v2/chunks/variants-0001.json':{schemaVersion:2,entityType:'variant',records:[]},
  'catalog/knowledge-core/manifest.json':{schemaVersion:1,status:'ready',runtimeContract:{power30Min:'saved'},
   counts:{compiledCanonicalModels:0,compiledSourceVariants:0},files:{models:['chunks/models-0001.json'],variants:['chunks/variants-0001.json']}},
  'catalog/knowledge-core/chunks/models-0001.json':{schemaVersion:1,entityType:'compiled_model',records:[]},
  'catalog/knowledge-core/chunks/variants-0001.json':{schemaVersion:1,entityType:'compiled_variant',records:[]},
  'catalog/power-reference/30-minute-power.json':[], 'catalog/power-knowledge/vehicles.json':[],
 };
 const readCalls=[];let fxRequests=0,prepTick=Date.parse('2026-12-05T15:00:00.000Z');
 const xml='<ValCurs Date="05.12.2026">'+Object.entries({JPY:[100,'66,0000'],EUR:[1,'95,0000'],USD:[1,'90,0000']})
  .map(([currency,[nominal,value]])=>'<Valute><CharCode>'+currency+'</CharCode><Nominal>'+nominal+'</Nominal><Value>'+value+'</Value></Valute>').join('')+'</ValCurs>';
 const input={sourceIdentity,sourceStorage,sourceCollectionSha:source.collection.sha256,runtimeRoot,runtimeSha:GREEN_PRICING_RUNTIME_SHA,
  runtimeTree:GREEN_PRICING_RUNTIME_TREE,encyclopedia,outputDirectory:path.join(parent,'prepared'),generationId:'gen_green_97532_1',
  // Fixture data is explicit; the pricing implementation remains the real
  // accepted1d checkout. Native preparation creates its own exact Git reader.
  bundledInputs:{runtimeSha:GREEN_PRICING_RUNTIME_SHA,runtimeTree:GREEN_PRICING_RUNTIME_TREE,
   keys:Object.keys(values).filter(key=>/^catalog\/(?:vehicle-encyclopedia-v2|knowledge-core)\//.test(key)
    ||['catalog/power-reference/30-minute-power.json','catalog/power-knowledge/vehicles.json'].includes(key)).sort(),
   async inventory() {
    const files=this.keys.map(key=>{const body=json(values[key]);
     return {path:'data/'+key,gitBlobSha1:blobHash(body),bytes:body.length,sha256:hash(body)};});
    const receipt={version:1,kind:'green-bundled-knowledge-v1',runtimeSha:this.runtimeSha,runtimeTree:this.runtimeTree,files};
    return {receipt,receiptSha256:hash(json(order(receipt)))};
   },
   async verify(){},async read({key}) {
    assert.ok(Object.hasOwn(values,key));const body=json(values[key]);return {body,provenance:{source:'accepted-runtime-git',
     runtimeSha:GREEN_PRICING_RUNTIME_SHA,runtimeTree:GREEN_PRICING_RUNTIME_TREE,path:'data/'+key,
     gitBlobSha1:blobHash(body),bytes:body.length,sha256:hash(body)}};
   }},
  readObject:async input=>{readCalls.push(input);assert.ok(!/^catalog\/(?:vehicle-encyclopedia-v2|knowledge-core)\//.test(input.key));
   if(!Object.hasOwn(values,input.key))return null;const body=json(values[input.key]);
   const meta={etag:'"'+hash(body)+'"',bytes:body.length,encoding:'identity'};return input.method==='HEAD'?meta:{...meta,body};},
  requestFx:async(url,options)=>{fxRequests++;assert.equal(url,'https://www.cbr.ru/scripts/XML_daily.asp');assert.equal(options.method,'GET');
   return new Response(xml,{headers:{'content-type':'application/xml'}});},
  now:()=>new Date(prepTick++).toISOString(),assertAuthority:async()=>true};
 return {input,source,values,objects,sourceRequests:()=>sourceRequests,sourceWrites:()=>writes,fxRequests:()=>fxRequests,readCalls};
}

test('saved raw -> actual materialized inputs -> additive normalizer -> unchanged1d prices -> complete independent generation',async t=>{
 const rows=[lot(94001),lot(94002,{year:1929}),lot(94003,{year:null,priceInJapan:null,priceInJapanCurrency:'UNKNOWN',company:null,model:null,media:[],fuel:null})];
 const f=await fixture(t,rows),before={sourceRequests:f.sourceRequests(),sourceWrites:f.sourceWrites(),objects:f.objects.size},progress=[];
 const result=await prepareGreenSavedGeneration({...f.input,onProgress:async value=>progress.push(value)});
 assert.equal(result.source.sourceObservedAt,f.source.sourceObservedAt);assert.equal(result.normalizedSnapshot.updatedAt,f.source.sourceObservedAt);
 assert.equal(result.normalizedSnapshot.items.length,3);assert.equal(result.normalizedSnapshot.items[1].year,1929);
 assert.equal(result.normalizedSnapshot.items[2].year,null);assert.equal(result.normalizedSnapshot.items[2].sourcePrice,null);
 assert.equal(result.normalizedSnapshot.items[2].fuel,undefined);assert.equal(result.normalizedSnapshot.items[2].operational.fuelDefaultBlocked,undefined);
 assert.equal(result.normalization.rows,3);assert.equal(result.generation.reconciliation.sourceRows,3);
 assert.equal(result.generation.reconciliation.processedRows,3);assert.equal(result.generation.manifest.pricingRuntimeSha,GREEN_PRICING_RUNTIME_SHA);
 assert.equal(result.sourceRequests,0);assert.equal(result.officialFxRequests,1);assert.equal(result.storageWrites,0);assert.equal(result.published,false);
 assert.equal(f.fxRequests(),1);assert.deepEqual({sourceRequests:f.sourceRequests(),sourceWrites:f.sourceWrites(),objects:f.objects.size},before);
 assert.equal(result.context.receipt.sourceBinding.sourceCollectionSha,f.source.collection.sha256);
 const captured=JSON.parse(await fs.readFile(path.join(result.paths.pricingContext,'data/catalog/green-corner/current.json')));
 assert.deepEqual(captured,JSON.parse(JSON.stringify(result.normalizedSnapshot)));
 assert.equal(JSON.parse(await fs.readFile(path.join(result.paths.pricingContext,'evidence/baseline/current.json'))).updatedAt,'2026-12-04T00:00:00.000Z');
 assert.ok((await fs.readFile(path.join(result.paths.pricingContext,'evidence/fx/cbr.xml.bin'))).length>0);
 const ledger=(await fs.readFile(path.join(result.paths.pricingContext,'NORMALIZATION.ndjson'),'utf8')).trim().split('\n').map(JSON.parse);
 assert.equal(ledger.length,3);assert.equal(ledger[2].disposition,'unpriced');assert.equal(ledger[2].needsSpecs,true);
 const db=new DatabaseSync(result.generation.paths.details,{readOnly:true});
 try {assert.equal(db.prepare('SELECT COUNT(*) n FROM offers').get().n,3);
  const incomplete=JSON.parse(db.prepare('SELECT full_json FROM offers WHERE id=?').get('green-94003').full_json);
  assert.equal(incomplete.year,null);assert.equal(incomplete.fuel,'petrol');assert.equal(incomplete.sourcePrice,null);
  assert.deepEqual(incomplete.operational.fuelDefault,{value:'petrol',source:'owner_policy',policyDate:'2026-10-25'});
  const cityPrices=id=>JSON.parse(gunzipSync(db.prepare('SELECT prices_gzip FROM city_ledgers WHERE id=?').get(id).prices_gzip));
  const ordinary=cityPrices('green-94001'),retro=cityPrices('green-94002'),unknown=cityPrices('green-94003');
  assert.ok(ordinary.baseRub>0);assert.equal(unknown.baseRub,null);
  assert.equal(retro.baseRub,null);assert.ok(Object.values(retro.values).every(value=>value===null));
 }finally{db.close();}
 assert.ok(progress.some(row=>row.phase==='green_generation_prepared'));
 const inventory=JSON.parse(await fs.readFile(path.join(result.paths.pricingContext,'GREEN_BUNDLED_KNOWLEDGE.json')));
 assert.equal(result.context.receipt.greenBundledKnowledgeReceiptSha256,inventory.receiptSha256);
 assert.equal(result.generation.manifest.greenBundledKnowledgeReceiptSha256,inventory.receiptSha256);
 assert.equal(inventory.receiptSha256,hash(json(order(inventory.receipt))));assert.equal(inventory.receipt.files.length,9);
 const seed='catalog/power-reference/30-minute-power.json',raw=path.join(result.paths.pricingContext,'evidence/bundled',hash(seed)+'.bin');
 assert.deepEqual(JSON.parse(await fs.readFile(raw)),[]);
 await fs.writeFile(raw,'[{"changed":true}]');
 await assert.rejects(openGreenPricingContext({directory:result.paths.pricingContext,runtimeRoot,
  expectedReceiptSha256:result.context.receiptSha256}),/bundled_evidence_changed/);
});

test('a genuine complete empty source prepares an empty generation with actual runtime city metadata',async t=>{
 const f=await fixture(t,[]),result=await prepareGreenSavedGeneration(f.input);
 assert.equal(result.normalization.rows,0);assert.equal(result.generation.manifest.rows,0);assert.equal(result.generation.manifest.sourceRows,0);
 assert.ok(result.generation.manifest.cityKeys.length>0);assert.equal(result.generation.reconciliation.allInputRowsAccountedFor,true);
 assert.equal(f.fxRequests(),1);assert.equal(result.sourceRequests,0);
 assert.match(result.generation.manifest.greenBundledKnowledgeReceiptSha256,/^[a-f0-9]{64}$/);
});
