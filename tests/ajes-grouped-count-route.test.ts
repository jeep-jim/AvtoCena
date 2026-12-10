import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes,createRequire} from 'node:module';
import {createAjesClient,AjesUnavailable} from '../apps/web/lib/catalog/ajes-client';
import {assertAjesJapanMarket} from '../apps/web/lib/catalog/ajes-access-policy';
import {createAjesGroupedCountReader} from '../apps/web/lib/catalog/ajes-grouped-count';
import {ajesGroupedCountSelection} from '../apps/web/lib/catalog/ajes-grouped-count-proof';
import {readAjesScalarCount,unavailableAjesCountResult} from '../apps/web/lib/catalog/ajes-count-unavailable';
import {DetailReadCache} from '../apps/web/lib/catalog/detail-read-cache';
import {AJES_CENSUS_REQUIRED_FIELDS,AjesCursorRefreshRequired,ajesCatalogQuery,ajesQuery} from '../apps/web/lib/catalog/ajes-query';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {normalizeJapanCatalogParams,japanCatalogSearchParams} from '../apps/web/lib/catalog/catalog-filter-query';
import {catalogRouteParams} from '../apps/web/lib/catalog/catalog-routes';
import {ajesPowerEvidenceEpoch} from '../apps/web/lib/catalog/ajes-filtered-page';
import * as census from '../apps/web/lib/catalog/ajes-census';
import * as sourceCounts from '../apps/web/lib/catalog/ajes-source-count';
import * as errors from '../apps/web/lib/catalog/ajes-error-response';
import {exactAjesCount,ajesVisibleCount} from '../apps/web/lib/catalog/ajes-count-display';
import {readJapanCountSummary,japanCountQueryKey} from '../apps/web/components/catalog/japan-count-request';

const started=Date.parse('2026-12-10T08:00:00Z');
const fields=['ID','FINISH','AUCTION_TYPE',...AJES_CENSUS_REQUIRED_FIELDS,'BODY_TYPE','VEHICLE_CATEGORY','FUEL'];
const groupedRows=[
 {membership:'K',weight:1000,admitted:83,canonical_ids:1000,distinct_ids:1000,valid_finishes:1000,key_bytes:1,sort_bytes:1024},
 {membership:null,weight:1000,admitted:83,canonical_ids:1000,distinct_ids:1000,valid_finishes:1000,key_bytes:1,sort_bytes:1024},
];
function sourceFunction(file:string,start:string,end:string|undefined,bindings:Record<string,unknown>,name:string){
 const source=readFileSync(new URL('../'+file,import.meta.url),'utf8'),from=source.indexOf(start),to=end?source.indexOf(end,from):source.length;
 assert(from>=0&&to>from);
 let body=stripTypeScriptTypes(source.slice(from,to),{mode:'transform'}).replace(/^export /gm,'');
 if(name==='readAjesCountSummary'){
  // Preserve the actual branch/reader/API functions. Only the server-only
  // runtime module boundary is injected, alongside framework/storage IO.
  const moduleImport="await import('./ajes-grouped-count-runtime')";
  assert.ok(body.includes(moduleImport));body=body.replace(moduleImport,'groupedRuntime');
 }
 return new Function(...Object.keys(bindings),body+'\nreturn '+name+';')(...Object.values(bindings));
}
function fixture(){
 const state={accepted:true,enabled:true,body:groupedRows as unknown};
 const calls={supplier:[] as any[],scalar:0,list:0,schema:0,writes:0};
 const snapshot={calculationIndex:{version:1,digest:createHash('sha256').update('{}').digest('hex'),manifestDigest:'fixture',createdAt:'fixture',models:{}},editorial:{revision:'fixture',entries:{}}} as any;
 const enabled=async()=>{if(!state.enabled)throw Error('source_disabled');};
 const client=createAjesClient({calculationIndex:()=>snapshot.calculationIndex,password:()=> 'private-route-fixture',assertEnabled:enabled,
  reserve:async()=>{},endpoint:()=> 'https://supplier.invalid/api/',
  readQuery:async sql=>{
   if(!sql.startsWith('select * from stats where '))return null;
   const size=Number(/limit 0,(24|48)$/.exec(sql)?.[1]);assert.ok(size);calls.schema++;
   return {schemaVersion:2,items:[],page:1,pageSize:size,observedAt:new Date().toISOString(),sourceFields:fields};
  },
  saveQuery:async()=>{calls.writes++;},saveAggregateEvidence:async()=>{calls.writes++;},
  fetcher:async(url,options)=>{
   calls.supplier.push({url:new URL(String(url)),options});
   const body=options?.method==='POST'?state.body:[{TOTAL:1000}];
   return new Response(typeof body==='string'?body:JSON.stringify(body));
  },
 });
 const grouped=createAjesGroupedCountReader({client,enabled:()=>state.accepted,assertEnabled:enabled,rate:async()=>null});
 const read=sourceFunction('apps/web/lib/catalog/ajes-catalog.ts','type AjesAvailableCountSummary=','export const readAjesCount=',{
  ...census,...sourceCounts,normalizeJapanCatalogParams,assertAjesJapanMarket,assertCollectionEnabled:enabled,ajesResultFilter,
  ajesGroupedCountEnabled:()=>state.accepted,ajesGroupedCountSelection,groupedRuntime:{readAjesGroupedCountSummary:grouped},
  DetailReadCache,createHash,cache:(fn:unknown)=>fn,process:{env:{AVTOCENA_RELEASE_SHA:'a'.repeat(40)}},
  resolvedCatalogQuery:async(key:string)=>({query:ajesCatalogQuery(JSON.parse(key)),modelDirectoryUnavailable:false,makeDirectoryUnavailable:false}),
  readAjesPublicEvidenceSnapshot:async()=>snapshot,ajesQuery,ajesPowerEvidenceEpoch,AjesCursorRefreshRequired,AjesUnavailable,readAjesScalarCount,
  headers:async()=>new Map([['x-real-ip','192.0.2.9']]),cappedAjesQuery:async(q:unknown)=>q,
  ajesClient:{read:async(q:unknown,ip:string)=>{calls.scalar++;return client.read(q,ip);}},
 },'readAjesCountSummary');
 const route=sourceFunction('apps/web/app/(public)/api/catalog/search/route.ts','export async function GET(',undefined,{
  ...errors,japanCatalogSearchParams,unavailableAjesCountResult,exactAjesCount,
  selectedCatalogMarkets:()=>['japan'],usesAjesMarket:async()=>true,readAjesCountSummary:read,
  readAjesCatalogPage:async()=>{calls.list++;return {items:[{id:'fixture-visible-awd'}],total:null,countSummary:null};},
  NextResponse:{json:(body:unknown,init?:ResponseInit)=>Response.json(body,init)},
 },'GET');
 return {state,calls,route,read};
}
const pageParams=(href:string)=>{const url=new URL(href);return {...Object.fromEntries(url.searchParams),...catalogRouteParams(url.pathname)};};

test('the real Japan AWD URL and independent counter use one complete count, independent of page/view/sort',async t=>{
 t.mock.timers.enable({apis:['Date'],now:started});
 const f=fixture(),href='https://avtocena.com/cars/japan?drive=awd&city=Новокузнецк';
 const params=pageParams(href),key=japanCountQueryKey(params),browserRequests:string[]=[];
 assert.deepEqual(params,{drive:'awd',city:'Новокузнецк',market:'japan'});
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  browserRequests.push(String(url));assert.equal(options?.cache,'no-store');
  return f.route(new Request(new URL(String(url),'https://avtocena.com')));
 });
 const summary=await readJapanCountSummary(params);
 assert.equal(exactAjesCount(summary),83);assert.equal(summary.countProof?.kind,'japan-admitted-grouped');
 assert.equal(summary.countProof?.requestedQueryHash,createHash('sha256').update(key).digest('hex'));
 assert.deepEqual(ajesVisibleCount(summary,24),{text:'83',total:83,loadedCount:24,status:'exact'});
 assert.equal(f.calls.supplier.length,1);assert.equal(f.calls.supplier[0].options.method,'POST');
 assert.equal(f.calls.scalar,0);assert.equal(f.calls.list,0);assert.equal(f.calls.schema,2);assert.equal(f.calls.writes,0);
 const sent=new URL(browserRequests[0],'https://avtocena.com');
 assert.equal(sent.pathname,'/api/catalog/search');
 assert.deepEqual(Object.fromEntries(sent.searchParams),{city:'Новокузнецк',drive:'awd',market:'japan',countOnly:'1'});
 for(const display of [{page:'2',pageSize:'24',view:'list',sort:'year'},
  {page:'3',pageSize:'48',view:'tile',sort:'mileage',after:'opaque-page-cursor',marketPage:'1',source:'ajes'}]){
  const changed={...params,...display};
  assert.equal(japanCountQueryKey(changed),key);
  assert.equal(await readJapanCountSummary(changed),summary,'browser display changes preserve the full selection cache');
  // Exercise the real HTTP branch too: direct clients may retain these keys.
  const response=await f.route(new Request('https://avtocena.com/api/catalog/search?'+new URLSearchParams({...changed,countOnly:'1'})));
  const body=await response.json();assert.equal(response.status,200);assert.equal(body.total,83);assert.equal(body.countIncomplete,false);
  assert.deepEqual(body.countSummary,summary);assert.deepEqual(body.items,[]);
 }
 assert.equal(browserRequests.length,1);assert.equal(f.calls.supplier.length,1);assert.equal(f.calls.scalar,0);assert.equal(f.calls.list,0);
 const appended=await (await f.route(new Request('https://avtocena.com/api/catalog/search?'+new URLSearchParams({...params,page:'2'})))).json();
 assert.equal(appended.items[0].id,'fixture-visible-awd');assert.equal(f.calls.list,1);assert.equal(f.calls.supplier.length,1);
 assert.doesNotMatch(JSON.stringify(summary),/private-route-fixture|192\.0\.2\.9|membership|canonical_ids|select /i);

 const {build}=await import('esbuild'),require=createRequire(import.meta.url);
 const built=await build({entryPoints:['apps/web/components/catalog/JapanCatalogCount.tsx'],bundle:true,platform:'node',format:'cjs',write:false,jsx:'automatic',packages:'external',tsconfig:'apps/web/tsconfig.json'});
 const mod={exports:{} as any};new Function('require','module','exports',built.outputFiles[0].text)(require,mod,mod.exports);
 const {createElement}=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const markup=renderToStaticMarkup(createElement(mod.exports.JapanCatalogCount,{queryKey:key,request:params,summary,initialCount:24}));
 assert.equal(markup.replace(/<[^>]*>/g,''),'83');assert.match(markup,/data-catalog-market-count="83"/);
 assert.match(markup,/data-japan-count-proof="japan-admitted-grouped"/);assert.match(markup,/data-japan-count-status="exact"/);
});

test('the production count branch stays inactive until acceptance and never labels hide-sanctioned AWD as exact',async t=>{
 t.mock.timers.enable({apis:['Date'],now:started});
 const params=pageParams('https://avtocena.com/cars/japan?drive=awd&city=Новокузнецк');
 for(const extra of [{},{hideSanctioned:'1'}]){
  const f=fixture();f.state.accepted=Object.hasOwn(extra,'hideSanctioned');
  const response=await f.route(new Request('https://avtocena.com/api/catalog/search?'+new URLSearchParams({...params,...extra,countOnly:'1'})));
  const body=await response.json();assert.equal(response.status,200);assert.equal(body.total,null);assert.equal(body.countSummary,null);assert.equal(body.countIncomplete,true);
  assert.equal(f.calls.scalar,1);assert.equal(f.calls.supplier.length,1);assert.notEqual(f.calls.supplier[0].options?.method,'POST');
  assert.equal(f.calls.schema,0);assert.equal(f.calls.list,0);assert.doesNotMatch(JSON.stringify(body),/1000|japan-admitted-grouped/);
 }
});

test('group refusal and incomplete coverage cannot fall back to a second scalar request or acquire a false total',async t=>{
 t.mock.timers.enable({apis:['Date'],now:started});
 const params=pageParams('https://avtocena.com/cars/japan?drive=awd&city=Новокузнецк');
 for(const source of ['bot private-route-fixture',groupedRows.slice(0,1)]){
  const f=fixture();f.state.body=source;
  for(let attempt=0;attempt<2;attempt++){
   const response=await f.route(new Request('https://avtocena.com/api/catalog/search?'+new URLSearchParams({...params,countOnly:'1'})));
   const body=await response.json();assert.equal(response.status,503);assert.equal(body.ok,false);
   assert.equal(Object.hasOwn(body,'total'),false);assert.equal(Object.hasOwn(body,'countSummary'),false);
   assert.doesNotMatch(JSON.stringify(body),/private-route-fixture|192\.0\.2\.9|membership|select /i);
  }
  assert.equal(f.calls.supplier.length,1);assert.equal(f.calls.scalar,0);assert.equal(f.calls.list,0);assert.equal(f.calls.writes,0);
 }
});
