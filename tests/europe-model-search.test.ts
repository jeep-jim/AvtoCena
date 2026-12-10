import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {europeFixture,europeRow,prepareFixtureOffer,acceptEuropeFixture,hash,jsonHash,pricingAsOf} from './helpers/europe-local-reader-fixture.mjs';
import {createEuropeQuerySemantics,openEuropeQuerySemantics,buildRowKeys,europeModelTerm} from '../scripts/catalog-next/europe-query-semantics.mjs';
import {buildEuropeQueryIndex} from '../scripts/catalog-next/europe-query-index.mjs';
import {searchLocalEurope,localEuropeFacets,readLocalEuropeOffer,resetLocalEuropeReaderForTests} from '../apps/web/lib/catalog/europe-local-reader';
import {getJsonStorage} from '../apps/web/lib/data';

// Synthetic inventory uses the real immutable SQLite writer/reader and public
// route handlers. No response is mocked and no supplier/storage request is allowed.
const coreNames = [
  ['Toyota','Yaris Cross'], ['Toyota','Yaris'], ['Toyota','Corolla Cross'],
  ['Volkswagen','T-Cross'], ['Citroen','C3 Aircross'], ['Opel','Crossland'],
  ['DS','DS 3 Crossback'], ['Aixam','Cross'], ['Fixture Make','InventoryOnly Cross'],
  ['Hyundai','Avante'], ['Audi','A2'], ['Audi','A20'], ['BMW','X5'],
  ['BMW','X50'], ['BMW','X5M'], ['Toyota','Yaris Cross Hybrid'], ['Toyota','Ярис Кросс'],
];
const directory = [
  {make:'Aixam',model:'Cross',aliases:[],makeAliases:[]},
  {make:'Toyota',model:'Yaris Cross',aliases:['ヤリスクロス'],makeAliases:[]},
  {make:'Hyundai',model:'Avante',aliases:['Elantra','Аванте'],makeAliases:[]},
];
const coreOffers = () => coreNames.map(([make,model],i)=>europeRow(String(89100000+i),{
  make,model,year:2024,
  ...(i===7?{year:0,totalRub:null,publicVisibleRub:null,sellerPriceRub:null,
    sourcePrice:null,calculationStatus:'needs_data',calculationSnapshot:null,engineCc:null,powerHp:null,powerKw:null}:{}),
  ...(i===8?{year:1900,powerHp:900,utilizationPowerKw:900/1.35962}:{}),
}));
const crossPositions = [0,2,3,4,5,6,7,8,15,16];
const yarisCrossPositions = [0,15,16];
const OLD_CORE_RECEIPT_SHA256 = '03380fe0e3ae6bc25a6fb66026e17db16c066bd1a3d72795d50d3ac221d5bd74';

async function fixture(t:any, offers=coreOffers(), models=directory) {
  await resetLocalEuropeReaderForTests();
  const f=await europeFixture(t,{offers});
  // The existing helper captures a small Hyundai/Kia directory. Replace only
  // this private fixture's query/semantics with an explicitly captured directory,
  // using the production writer again; saved details and city prices stay intact.
  const semantics=createEuropeQuerySemantics({models,modelPairs:offers,pricingAsOf});
  assert.deepEqual(semantics.cities,f.semantics.cities);
  const rows=offers.map((offer:any,canonicalOrdinal:number)=>{
    const {full,projection,cityPatches}=prepareFixtureOffer(offer,semantics.cities);
    return {projection,keys:semantics.buildRowKeys(projection),canonicalOrdinal,
      detailLocator:{version:1,file:'details.sqlite',id:full.id,sha256:hash(JSON.stringify(full))},
      frozenPrice:{totalRub:full.totalRub,ledgerSha256:full.totalRub===null?null:jsonHash(full.calculationSnapshot)},
      cityPrices:Object.fromEntries(semantics.cityKeys.map((key:string)=>[key,{totalRub:cityPatches[key].offer.totalRub,
        ledgerSha256:cityPatches[key].offer.totalRub===null?null:jsonHash(cityPatches[key])}]))};
  });
  const filename=path.join(f.directory,'query.sqlite');
  await fs.unlink(filename);
  const queryIndex=await buildEuropeQueryIndex({filename,
    binding:{...f.manifest.queryIndex.binding,filterSemanticsSha256:semantics.receiptSha256},
    rows,expectedRows:rows.length,cityKeys:semantics.cityKeys});
  const semanticsPath=path.join(f.directory,'FILTER_SEMANTICS.json');
  const semanticsBytes=JSON.stringify(semantics.receipt);
  await fs.chmod(semanticsPath,0o600);await fs.writeFile(semanticsPath,semanticsBytes);await fs.chmod(semanticsPath,0o400);
  const manifest={...f.manifest,filterSemanticsSha256:semantics.receiptSha256,queryIndex,
    files:{...f.manifest.files,semantics:{name:'FILTER_SEMANTICS.json',bytes:Buffer.byteLength(semanticsBytes),sha256:hash(semanticsBytes)}}};
  const manifestPath=path.join(f.directory,'GENERATION.json'),manifestBytes=JSON.stringify(manifest);
  await fs.chmod(manifestPath,0o600);await fs.writeFile(manifestPath,manifestBytes);await fs.chmod(manifestPath,0o400);
  const prepared={...f,manifest,manifestSha256:hash(manifestBytes),semantics,
    reference:{generationId:manifest.generationId,manifestSha256:hash(manifestBytes)}};
  await acceptEuropeFixture(f.root,prepared);
  const previous=process.env.CATALOG_EUROPE_LOCAL_ROOT;process.env.CATALOG_EUROPE_LOCAL_ROOT=f.root;
  t.after(async()=>{await resetLocalEuropeReaderForTests();if(previous===undefined)delete process.env.CATALOG_EUROPE_LOCAL_ROOT;else process.env.CATALOG_EUROPE_LOCAL_ROOT=previous;});
  let storageReads=0,networkRequests=0;
  t.mock.method(getJsonStorage(),'readJson',async()=>{storageReads++;throw Error('mutable_storage_forbidden');});
  t.mock.method(globalThis,'fetch',async()=>{networkRequests++;throw Error('network_forbidden');});
  return {...prepared,counters:()=>({storageReads,networkRequests})};
}

let routePromise:Promise<{search:any;models:any}>|undefined;
async function routes(t:any) {
  if(!routePromise)routePromise=(async()=>{
    const require=createRequire(import.meta.url);
    require('react').cache=(fn:any)=>fn;require('next/cache').unstable_cache=(fn:any)=>fn;
    const root=path.join(process.cwd(),'artifacts');await fs.mkdir(root,{recursive:true});
    const output=await fs.mkdtemp(path.join(root,'europe-model-search-'));
    t.after(()=>fs.rm(output,{recursive:true,force:true}));
    const entries={search:'apps/web/app/(public)/api/catalog/search/route.ts',models:'apps/web/app/api/catalog/models/route.ts'};
    const result:any={};
    for(const [name,entry] of Object.entries(entries)){
      const outfile=path.join(output,name+'.cjs');
      await build({entryPoints:[entry],outfile,platform:'node',format:'cjs',bundle:true,
        packages:'external',tsconfig:'apps/web/tsconfig.json',logLevel:'silent'});
      result[name]=require(outfile).GET;
    }
    return result;
  })();
  return routePromise;
}
const sortedIds=(rows:any[])=>rows.map(row=>row.id).sort();
const expectedIds=(offers:any[],positions:number[])=>positions.map(index=>offers[index].id).sort();
async function queryApi(handler:any,params:Record<string,string>) {
  const url=new URL('https://avtocena.com/api/catalog/search');
  for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
  const response=await handler(new Request(url));assert.equal(response.status,200);
  return {response,body:await response.json()};
}

test('old d507 semantics receipt and exact stored terms serve Russian and Latin model discovery without rebuilding data',async t=>{
  const f=await fixture(t),files=['query.sqlite','details.sqlite','FILTER_SEMANTICS.json','GENERATION.json','FX_RECEIPT.json'];
  const before=await Promise.all(files.map(async name=>hash(await fs.readFile(path.join(f.directory,name)))));
  assert.equal(f.semantics.receiptSha256,OLD_CORE_RECEIPT_SHA256);
  const receipt=JSON.parse(await fs.readFile(path.join(f.directory,'FILTER_SEMANTICS.json'),'utf8'));
  const reopened=openEuropeQuerySemantics(receipt,OLD_CORE_RECEIPT_SHA256);
  assert.equal(reopened.receiptSha256,OLD_CORE_RECEIPT_SHA256);
  for(const row of f.offers){
    assert.deepEqual(buildRowKeys(row).modelTerms,[europeModelTerm(row.make,row.model)]);
    assert.equal((await readLocalEuropeOffer(row.id))!.offer!.model,row.model);
  }
  for(const model of ['ярис кросс','Yaris Cross','YARIS CROSS','  Ярис   Кросс  ','Cross Yaris']){
    const result=(await searchLocalEurope({market:'europe',model}))!;
    assert.deepEqual(sortedIds(result.items),expectedIds(f.offers,yarisCrossPositions),model);
    assert.deepEqual(reopened.compileRequest({market:'europe',model}),f.semantics.compileRequest({market:'europe',model}));
  }
  const after=await Promise.all(files.map(async name=>hash(await fs.readFile(path.join(f.directory,name)))));
  assert.deepEqual(after,before);assert.deepEqual(f.counters(),{storageReads:0,networkRequests:0});
});

test('real Europe search and inventory APIs keep all matching model names including intra-word fragments and an exact Cross',async t=>{
  const f=await fixture(t),api=await routes(t);
  const inventory=await api.models(new Request('https://avtocena.com/api/catalog/models?scope=inventory&market=europe'));
  assert.equal(inventory.status,200);const names=await inventory.json();
  assert.equal(names.models.length,coreNames.length);
  assert.deepEqual(new Set(names.models.map((row:any)=>row.slice(0,2).join(':'))),new Set(coreNames.map(row=>row.join(':'))));
  for(const model of ['кросс','Cross','CROSS','КрОсС']){
    const {response,body}=await queryApi(api.search,{market:'europe',model,pageSize:'48'});
    assert.equal(body.total,crossPositions.length,model);
    assert.deepEqual(sortedIds(body.items),expectedIds(f.offers,crossPositions),model);
    assert.equal(response.headers.get('x-avtocena-europe-generation'),f.manifest.generationId);
    assert.equal(body.preparedEurope.manifestSha256,f.manifestSha256);
    const suggestions=await api.models(new Request('https://avtocena.com/api/catalog/models?market=europe&q='+encodeURIComponent(model)));
    assert.equal(suggestions.status,200);
    assert.deepEqual(new Set((await suggestions.json()).items.map((row:any)=>row.make+':'+row.model)),new Set(crossPositions.map(i=>coreNames[i].join(':'))));
  }
  for(const model of ['InventoryOnly Cross','инвенторионли кросс']){
    const found=(await searchLocalEurope({market:'europe',model}))!;
    assert.deepEqual(sortedIds(found.items),[f.offers[8].id]);
  }
  assert.deepEqual(f.counters(),{storageReads:0,networkRequests:0});
});

test('explicit aliases, selected makes and multiple model queries retain their inventory boundaries',async t=>{
  const f=await fixture(t);
  for(const model of ['Elantra','Элантра','ELANTRA']){
    assert.deepEqual(sortedIds((await searchLocalEurope({market:'europe',model}))!.items),[f.offers[9].id]);
    assert.equal((await searchLocalEurope({market:'europe',make:'Toyota',model}))!.total,0);
  }
  assert.deepEqual(sortedIds((await searchLocalEurope({market:'europe',model:'ヤリスクロス'}))!.items),expectedIds(f.offers,yarisCrossPositions));
  const cases=[
    {make:'Toyota',model:'кросс',positions:[0,2,15,16]},
    {make:'Aixam',model:'Cross',positions:[7]},
    {make:'Toyota,Volkswagen',model:'кросс',positions:[0,2,3,15,16]},
    {make:'Toyota,Hyundai',model:'ярис кросс|Элантра',positions:[0,9,15,16]},
    {make:'Toyota,Hyundai',model:'  ярис кросс | Элантра | ярис кросс ',positions:[0,9,15,16]},
  ];
  for(const {positions,...params} of cases)assert.deepEqual(sortedIds((await searchLocalEurope({market:'europe',...params}))!.items),expectedIds(f.offers,positions),JSON.stringify(params));
  assert.equal((await searchLocalEurope({market:'europe',model:'Corolla Z'}))!.total,0,'related/typo suggestions must not rewrite applied filters');
  assert.equal((await searchLocalEurope({market:'europe',model:'Elantxa'}))!.total,0,'no fuzzy aliases');
  assert.deepEqual(f.counters(),{storageReads:0,networkRequests:0});
});

test('numeric identities stay distinct while letter badges and alphabetic fragments remain discoverable',async t=>{
  const f=await fixture(t);
  for(const [model,positions] of [['A2',[10]],['a 2',[10]],['A20',[11]],['X5',[12,14]],['х5',[12,14]],['X50',[13]],['X5M',[14]]] as const){
    assert.deepEqual(sortedIds((await searchLocalEurope({market:'europe',model}))!.items),expectedIds(f.offers,[...positions]),model);
  }
  assert.deepEqual(sortedIds((await searchLocalEurope({market:'europe',model:'aircross'}))!.items),[f.offers[4].id]);
  assert.deepEqual(sortedIds((await searchLocalEurope({market:'europe',model:'crossb'}))!.items),[f.offers[6].id]);
  assert.deepEqual(f.counters(),{storageReads:0,networkRequests:0});
});

test('model discovery does not discard unknown-year, unpriced or old high-power source rows',async t=>{
  const f=await fixture(t),all=(await searchLocalEurope({market:'europe',model:'кросс'}))!;
  const unknown=all.items.find(row=>row.id===f.offers[7].id)!;
  assert(unknown);assert.equal(unknown.year,0);assert.equal(unknown.totalRub,null);
  assert.equal(all.items.find(row=>row.id===f.offers[8].id)!.year,1900);
  const facets=(await localEuropeFacets({model:'кросс'}))!;
  assert(facets.models.some(row=>row.make==='Aixam'&&row.model==='Cross'));
  assert(facets.models.some(row=>row.make==='Fixture Make'&&row.model==='InventoryOnly Cross'));
  assert.equal((await searchLocalEurope({market:'europe',model:'кросс',yearFrom:2022}))!.total,crossPositions.length-2);
  assert.deepEqual(f.counters(),{storageReads:0,networkRequests:0});
});

test('more than 999 matching inventory pairs use the existing JSON SQL parameter with no directory cap',async t=>{
  const models=Array.from({length:1001},(_,i)=>({make:'Fixture Make',model:'Model'+String(i).padStart(4,'0')+' Cross',aliases:[],makeAliases:[]}));
  const offers=models.map((row,i)=>europeRow(String(89200000+i),{make:row.make,model:row.model}));
  const f=await fixture(t,offers,models),api=await routes(t);
  assert.equal(f.semantics.compileRequest({model:'кросс'}).modelTerms.length,1001);
  for(const model of ['Cross','кросс']){
    const result=(await searchLocalEurope({market:'europe',model},{countOnly:true}))!;
    assert.equal(result.total,1001);assert.equal(result.items.length,0);
    const {body}=await queryApi(api.search,{market:'europe',model,page:'21',pageSize:'48'});
    assert.equal(body.total,1001);assert.equal(body.items.length,41);
    assert.deepEqual(sortedIds(body.items),sortedIds(offers.slice(960)));
  }
  const names=await api.models(new Request('https://avtocena.com/api/catalog/models?scope=inventory&market=europe'));
  assert.equal((await names.json()).models.length,1001);
  assert.deepEqual(f.counters(),{storageReads:0,networkRequests:0});
});
