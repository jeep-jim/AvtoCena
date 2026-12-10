import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {koreaModelDiscoveryAliases} from '../apps/web/lib/catalog/korea-model-discovery';
import {loadModelSuggestions} from '../apps/web/lib/catalog/model-suggestion-loader';
import {catalogRouteParams,canonicalCatalogHref} from '../apps/web/lib/catalog/catalog-routes';
import {matchingCatalogModelPairs} from '../apps/web/lib/catalog/model-discovery-query';
import {createKoreaQuerySemantics,openKoreaQuerySemantics,koreaModelTerm} from '../scripts/catalog-next/korea-query-semantics.mjs';
import {initializeLocalKoreaReader,searchLocalKorea,readLocalKoreaOffer,localKoreaFacets,resetLocalKoreaReaderForTests} from '../apps/web/lib/catalog/korea-local-reader';
import {koreaFixture,koreaRow,pricingAsOf} from './helpers/korea-local-reader-fixture.mjs';

test('Rio/Pride discovery is limited to exact Kia family names in the modern Korean catalog',()=>{
  for(const name of ['Rio','Рио','Pride','Прайд'])assert.deepEqual(koreaModelDiscoveryAliases('korea','Kia',name),['Rio','Рио','Pride','Прайд']);
  for(const market of ['','any','china','japan','europe','uae','georgia','korea|china'])
    assert.deepEqual(koreaModelDiscoveryAliases(market,'Kia','Pride'),[]);
  for(const name of ['Rio X-Line','Rio X','Pride GT','K2','K3','K5','Niro'])
    assert.deepEqual(koreaModelDiscoveryAliases('korea','Kia',name),[]);
  assert.deepEqual(koreaModelDiscoveryAliases('korea','Hyundai','Pride'),[]);
  const pairs=[{make:'Kia',model:'Pride'},{make:'Kia',model:'Rio'}];
  assert.deepEqual(matchingCatalogModelPairs(pairs,[],'Rio',['Kia']),[pairs[1]],'the shared matcher does not merge another market or historical Pride');
});

test('current Korean inventory suggestions find Pride by Rio without changing global fallbacks or saved names',async t=>{
  const raw=await fs.readFile(new URL('./fixtures/korea-kia-models-20261210.json',import.meta.url),'utf8');
  const payload=JSON.parse(raw),requests:string[]=[];
  assert(!payload.models.some((row:any[])=>row[1]==='Rio'));
  t.mock.method(globalThis,'fetch',async (input:any)=>{
    const url=String(input);requests.push(url);
    assert(!url.includes('source-models'),'no Japanese or supplier directory');
    return Response.json(url.startsWith('/api/catalog/models?')?payload:{version:1,brands:[],models:[['Kia','Rio',[],1]]});
  });
  const korean=await loadModelSuggestions(true,undefined,'Kia','korea');
  for(const query of ['Rio','Рио','Pride','Прайд'])assert.equal(korean(query,'Kia')[0]?.model,'Pride',query);
  for(const market of ['china','europe']){
    const search=await loadModelSuggestions(true,undefined,'Kia',market);
    assert.deepEqual(search('Rio','Kia'),[],market);
  }
  const global=await loadModelSuggestions();
  assert.equal(global('Rio','Kia')[0]?.model,'Rio','the global dictionary fallback remains available');
  assert.equal(requests.length,4);
  assert.equal(JSON.stringify(payload),JSON.stringify(JSON.parse(raw)),'the captured source directory is not rewritten');
});

test('Rio URL and Russian input read the same saved Pride rows, city prices and pagination',async t=>{
  const previousRoot=process.env.CATALOG_KOREA_LOCAL_ROOT;
  await resetLocalKoreaReaderForTests();
  t.after(async()=>{
    await resetLocalKoreaReaderForTests();
    if(previousRoot===undefined)delete process.env.CATALOG_KOREA_LOCAL_ROOT;else process.env.CATALOG_KOREA_LOCAL_ROOT=previousRoot;
  });
  const offers=[
    koreaRow('95000001',{make:'Kia',model:'Pride',year:2015}),
    koreaRow('95000002',{make:'Kia',model:'Pride',year:2016}),
    koreaRow('95000003',{make:'Kia',model:'Pride',year:2017}),
    koreaRow('95000004',{make:'Kia',model:'K5',year:2020}),
    koreaRow('95000005',{make:'Kia',model:'K2',year:2020}),
  ];
  const fixture=await koreaFixture(t,{offers});process.env.CATALOG_KOREA_LOCAL_ROOT=fixture.root;
  let requests=0;t.mock.method(globalThis,'fetch',async()=>{requests++;throw Error('supplier_and_fx_forbidden');});
  const files=['GENERATION.json','FILTER_SEMANTICS.json','query.sqlite','details.sqlite'];
  const digests=()=>Promise.all(files.map(async name=>createHash('sha256').update(await fs.readFile(path.join(fixture.directory,name))).digest('hex')));
  const before=await digests();
  const url=new URL('https://avtocena.com/cars/korea/Kia/Rio?city=Новокузнецк&pageSize=2');
  const params={...Object.fromEntries(url.searchParams),...catalogRouteParams(url.pathname),pageSize:2};
  const state=(await initializeLocalKoreaReader())!;
  assert.deepEqual(state.query.facets({...state.semantics.compileRequest(params),modelTerms:[]}).models,[],
    'a cached empty SQL selection remains a different key from the resolved Pride terms');
  const baseline=(await searchLocalKorea({...params,model:'Pride'}))!;
  for(const model of ['Rio','Рио','Pride','Прайд']){
    const result=(await searchLocalKorea({...params,model}))!;
    assert.equal(result.total,3,model);assert.deepEqual(result.items,baseline.items,model);
    assert(result.items.every(row=>row.model==='Pride'&&row.deliveryCity==='Новокузнецк'));
  }
  const first=(await searchLocalKorea({...params,page:1}))!,second=(await searchLocalKorea({...params,page:2}))!;
  assert.deepEqual([first.items.length,second.items.length],[2,1]);
  assert.equal(new Set([...first.items,...second.items].map(row=>row.id)).size,3);
  assert.equal((await searchLocalKorea(params,{countOnly:true}))!.total,3);
  assert.deepEqual((await localKoreaFacets(params))!.models,[{make:'Kia',model:'Pride'}]);
  const detail=(await readLocalKoreaOffer(first.items[0].id,'Новокузнецк'))!.offer;
  assert.equal(detail.totalRub,first.items[0].totalRub);assert.equal(detail.model,'Pride');
  for(const model of ['Rio X-Line','Rio X','Niro'])assert.equal((await searchLocalKorea({...params,model}))!.total,0,model);
  assert.equal((await searchLocalKorea({...params,make:'Hyundai'}))!.total,0);
  assert.equal((await searchLocalKorea({...params,yearTo:2014}))!.total,0,'the 2015+ admission boundary remains');
  assert.equal((await searchLocalKorea({...params,model:'K5'}))!.total,1);
  assert.equal((await searchLocalKorea({...params,model:'K2'}))!.total,1,'K2 is not a Rio/Pride alias');
  assert.equal(canonicalCatalogHref('/cars?market=korea&make=Kia&model=Rio&city=Новокузнецк&page=2'),
    '/cars/korea/Kia/Rio?city=%D0%9D%D0%BE%D0%B2%D0%BE%D0%BA%D1%83%D0%B7%D0%BD%D0%B5%D1%86%D0%BA&page=2');
  assert.deepEqual(await digests(),before,'accepted generation/index/detail bytes remain unchanged');assert.equal(requests,0);
});

test('a saved Rio spelling is also discoverable as Pride without changing the captured receipt',()=>{
  const api=createKoreaQuerySemantics({models:[],modelPairs:[{make:'Kia',model:'Rio'},{make:'Kia',model:'K2'},{make:'Kia',model:'Rio X-Line'}],pricingAsOf});
  const original=JSON.stringify(api.receipt),opened=openKoreaQuerySemantics(api.receipt,api.receiptSha256);
  assert.deepEqual(opened.compileRequest({market:'korea',make:'Kia',model:'Pride'}).modelTerms,[koreaModelTerm('Kia','Rio')]);
  assert.deepEqual(opened.compileRequest({market:'korea',make:'Kia',model:'Rio X-Line'}).modelTerms,[koreaModelTerm('Kia','Rio X-Line')]);
  assert.equal(JSON.stringify(opened.receipt),original);assert.equal(opened.receiptSha256,api.receiptSha256);
});

test('the common catalog adds the same Korean alias results even when the other saved segment is empty',async t=>{
  const {searchOffers,countCatalogOffers,resetCatalogReadCachesForTests}=await import('../apps/web/lib/catalog/storage');
  const {getJsonStorage}=await import('../apps/web/lib/data');
  const previousRoot=process.env.CATALOG_KOREA_LOCAL_ROOT;
  await resetLocalKoreaReaderForTests();resetCatalogReadCachesForTests();
  t.after(async()=>{
    await resetLocalKoreaReaderForTests();resetCatalogReadCachesForTests();
    if(previousRoot===undefined)delete process.env.CATALOG_KOREA_LOCAL_ROOT;else process.env.CATALOG_KOREA_LOCAL_ROOT=previousRoot;
  });
  const fixture=await koreaFixture(t,{offers:[koreaRow('96000001',{make:'Kia',model:'Pride'}),koreaRow('96000002',{make:'Kia',model:'K5'})]});
  process.env.CATALOG_KOREA_LOCAL_ROOT=fixture.root;
  const generationId='korea_alias_empty_neighbor',values:Record<string,unknown>={
    'catalog/manifest.json':{version:2,generationId,updatedAt:pricingAsOf,markets:{}},
    'catalog-editorial/current.json':{revision:'empty',entries:{}},
    'catalog/public/projection/all.json':{generationId,items:[]},
  };
  const storage=getJsonStorage();
  t.mock.method(storage,'readJson',async(key:string,fallback:any)=>values[key]??fallback);
  t.mock.method(storage,'readJsonWithMeta',async(key:string,fallback:any)=>({value:values[key]??fallback,found:Object.hasOwn(values,key)}));
  let requests=0;t.mock.method(globalThis,'fetch',async()=>{requests++;throw Error('provider_and_fx_forbidden');});
  for(const model of ['Rio','Рио','Rio']){
    const params={make:'Kia',model,city:'Новокузнецк',pageSize:24};
    const result=await searchOffers(params),count=await countCatalogOffers(params);
    assert.equal(result.total,1,model);assert.equal(count.total,1,model);
    assert.deepEqual(result.items.map(row=>[row.market,row.make,row.model]),[['korea','Kia','Pride']]);
    assert.equal(result.koreaGenerationId,fixture.manifest.generationId);
  }
  assert.equal(requests,0);
});
