import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {createRecommendationsHandler} from '../apps/web/app/api/catalog/recommendations/handler';
import {writeGeorgiaFixtureGeneration,acceptGeorgiaFixture,georgiaFixtureId} from './helpers/georgia-local-reader-fixture.mjs';
import {uaeRow} from './helpers/uae-local-reader-fixture.mjs';
import {searchLocalGeorgia,readLocalGeorgiaOffer,resetLocalGeorgiaReaderForTests} from '../apps/web/lib/catalog/georgia-local-reader';
import {selectSavedGeorgiaRecommendations,loadPreparedGeorgiaRecommendations} from '../apps/web/lib/catalog/georgia-saved-recommendations';
import {publicOffer,resetCatalogReadCachesForTests} from '../apps/web/lib/catalog/storage';
import {getJsonStorage} from '../apps/web/lib/data';
import {offerCardPath} from '../apps/web/lib/catalog/offer-url';

const request=(query:Record<string,string>)=>new Request('https://avtocena.com/api/catalog/recommendations?'+new URLSearchParams(query));
const json=(value:any)=>JSON.parse(JSON.stringify(value));

async function setup(t:any){
  const f=await writeGeorgiaFixtureGeneration(t,{count:40});await acceptGeorgiaFixture(f.root,f);
  const previous=process.env.CATALOG_GEORGIA_LOCAL_ROOT;process.env.CATALOG_GEORGIA_LOCAL_ROOT=f.root;
  t.after(async()=>{await resetLocalGeorgiaReaderForTests();resetCatalogReadCachesForTests();if(previous===undefined)delete process.env.CATALOG_GEORGIA_LOCAL_ROOT;else process.env.CATALOG_GEORGIA_LOCAL_ROOT=previous;});
  let mutable=0,network=0;
  t.mock.method(getJsonStorage(),'readJson',async()=>{mutable++;throw Error('mutable_input_forbidden');});
  t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('network_forbidden');});
  return {...f,reads:()=>({mutable,network})};
}

async function api(t:any){
  const require=createRequire(import.meta.url);require('react').cache=(fn:any)=>fn;require('next/cache').unstable_cache=(fn:any)=>fn;
  await fs.mkdir(path.join(process.cwd(),'artifacts'),{recursive:true});
  const directory=await fs.mkdtemp(path.join(process.cwd(),'artifacts/georgia-recommendations-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const outfile=path.join(directory,'route.cjs');
  await build({entryPoints:['apps/web/app/api/catalog/recommendations/route.ts'],outfile,platform:'node',format:'cjs',bundle:true,packages:'external',tsconfig:'apps/web/tsconfig.json',logLevel:'silent',plugins:[{name:'request-headers-fixture',setup(b){
    b.onResolve({filter:/^next\/headers$/},()=>({path:'headers',namespace:'request-fixture'}));
    b.onLoad({filter:/.*/,namespace:'request-fixture'},()=>({contents:'export const headers=async()=>new Headers(),cookies=async()=>({get:()=>undefined});'}));
  }}]});
  return require(outfile);
}

test('recommendation validation admits existing saved market cuts and preserves their exact city while rejecting malformed cuts',async()=>{
  const seen:any[]=[];const load=async(query:any)=>{seen.push(query);return {kind:'related'};};
  const get=createRecommendationsHandler({related:load,alternatives:load});
  const id='a'.repeat(24),city='Владивосток';
  for(const market of ['korea','uae','georgia']){
    const preparedCut=`gen_${market}_32_1`;
    const response=await get(request({id,city,preparedCut,markets:'georgia,korea',totalRub:'1',sourceId:'private'}));
    assert.equal(response.status,200,market);
    assert.deepEqual(seen.at(-1),{id,city,preparedCut,markets:['georgia','korea']});
    assert.equal(response.headers.get('Cache-Control'),'private, no-store');
  }
  for(const preparedCut of ['gen_georgia_0_1','gen_georgia_32_0','gen_georgia_32_1/../private','gen_georgia_32_1\n','gen_georgia_32_1_extra','gen_admin_32_1','gen_japan_32_1','gen_china_32_1']){
    assert.equal((await get(request({id,city,preparedCut}))).status,400,JSON.stringify(preparedCut));
  }
  // The separate Green entry is unchanged by this Georgian correction.
  assert.equal((await get(request({id,city,preparedCut:'gen_green_32_1'}))).status,400);
  assert.equal(seen.length,3);
});

test('Georgia related endpoint returns its saved model and market cards with the exact city, cut and prices and no private fields',async t=>{
  const f=await setup(t),{GET}=await api(t),city='Владивосток',id=georgiaFixtureId(4);
  const response=await GET(request({kind:'related',id,city,preparedCut:f.manifest.generationId,markets:''}));
  assert.equal(response.status,200);
  const body=await response.json(),saved=(await searchLocalGeorgia({market:'georgia',city,pageSize:48}))!;
  const byId=new Map(saved.items.map((offer:any)=>[offer.id,json(publicOffer(offer))]));
  assert.equal(body.kind,'related');assert.deepEqual(body.current,{id,market:'georgia'});
  assert.equal(body.partial,false);assert.equal(body.marketTotal,saved.total);
  assert.equal(body.sameModel.length,4);assert.equal(body.marketRows.length,4);
  assert.deepEqual(body.crossMarketGroups,[]);
  const rows=[...body.sameModel,...body.marketRows];
  assert.equal(new Set(rows.map(row=>row.id)).size,8);assert(!rows.some(row=>row.id===id));
  for(const row of rows){
    assert.deepEqual(row,byId.get(row.id));
    assert.equal(row.preparedGeorgiaSelection.generationId,f.manifest.generationId);
    assert.equal(row.preparedGeorgiaSelection.city,city);
    const href=new URL(offerCardPath(row),'https://avtocena.com');
    assert.equal(href.searchParams.get('city'),city);assert.equal(href.searchParams.get('preparedCut'),f.manifest.generationId);
    for(const field of ['operational','vin','frameNumber','sourceId'])assert.equal(row[field],undefined,field);
  }
  assert(!JSON.stringify(body).includes('PRIVATE-'));
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia recommendations keep a retained cut and reject it after retirement rather than mixing current prices',async t=>{
  const f=await setup(t),{GET}=await api(t),city='Москва',id=georgiaFixtureId(4);
  const query={id,city,preparedCut:f.manifest.generationId,markets:''};
  const before=await GET(request(query));assert.equal(before.status,200);const original=await before.json();
  const next=await writeGeorgiaFixtureGeneration(t,{count:40,root:f.root,generationId:'gen_georgia_33_1',fractionalRub:1000.4});
  await acceptGeorgiaFixture(f.root,next,f);
  const retained=await GET(request(query));assert.equal(retained.status,200);assert.deepEqual(await retained.json(),original);
  const current=await GET(request({...query,preparedCut:next.manifest.generationId}));assert.equal(current.status,200);
  assert.notDeepEqual((await current.json()).sameModel,original.sameModel);
  await acceptGeorgiaFixture(f.root,next,null);
  const retired=await GET(request(query));assert.equal(retired.status,503);assert.deepEqual(await retired.json(),{error:'recommendations_unavailable'});
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia saved recommendations retain own rails and a successful neighbor when another fails, without changing either stored quote',async t=>{
  const f=await setup(t),city='Москва',current=(await readLocalGeorgiaOffer(georgiaFixtureId(4),city))!.offer!;
  const neighbors=Array.from({length:4},(_,i)=>({...uaeRow(String(42197000+i)),id:'europe-'+i,market:'europe',sourceId:'saved_europe_fixture',make:'Fixture',model:'Hatch',year:2024,
    totalRub:4_000_000+i,publicVisibleRub:4_000_000+i,deliveryCity:city,updatedAt:'2026-11-30T12:00:00.000Z',firstSeenAt:'2026-11-29T12:00:00.000Z',
    operational:{raw:{private:'PRIVATE-CONTENT'}},vin:'PRIVATE-VIN',frameNumber:'PRIVATE-FRAME'}));
  const before=structuredClone(neighbors),calls:any[]=[];
  const result=await selectSavedGeorgiaRecommendations(current,['china','europe'],{
    own:async query=>(await searchLocalGeorgia({market:'georgia',...query,pageSize:48}))!,
    neighbor:async query=>{calls.push(query);if(query.market==='china')throw Error('saved_neighbor_unavailable');return {items:neighbors,total:4};},
  });
  assert.equal(result.partial,true);assert.equal(result.sameModel.length,4);assert.equal(result.marketRows.length,4);
  assert.equal(result.crossMarketGroups.length,1);assert.equal(result.crossMarketGroups[0].market,'europe');
  assert.deepEqual(json(result.crossMarketGroups[0].items),json(neighbors.map(publicOffer)));
  assert.deepEqual(neighbors,before);assert.deepEqual(calls.map(row=>row.city),[city,city]);
  for(const [index,row] of result.crossMarketGroups[0].items.entries()){
    assert.equal(row.totalRub,before[index].totalRub);assert.equal(row.updatedAt,before[index].updatedAt);
    assert.equal((row as any).preparedGeorgiaSelection,undefined);
    assert.equal(new URL(offerCardPath(row),'https://avtocena.com').searchParams.get('preparedCut'),null);
  }
  assert(!JSON.stringify(result).includes('PRIVATE-'));
  const ownOnly=await loadPreparedGeorgiaRecommendations(current,[]);
  assert.equal(ownOnly.partial,false);assert.equal(ownOnly.sameModel.length,4);
  assert.deepEqual(f.reads(),{mutable:0,network:0});
});
