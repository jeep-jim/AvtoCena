import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {isAjesGroupedCountSummary,AJES_GROUPED_COUNT_PREDICATE_VERSION,AJES_GROUPED_COUNT_SCHEMA_SHA256,type AjesGroupedCountSummary} from '../apps/web/lib/catalog/ajes-grouped-count-proof';
import {ajesVisibleCount,latestAjesCountSummary,ajesCountForSelection} from '../apps/web/lib/catalog/ajes-count-display';
import {DetailReadCache} from '../apps/web/lib/catalog/detail-read-cache';
import {normalizeJapanCatalogParams} from '../apps/web/lib/catalog/catalog-filter-query';
import {ajesCatalogQuery,ajesQuery,AjesCursorRefreshRequired} from '../apps/web/lib/catalog/ajes-query';
import {ajesRequestedCountQuery,ajesRequestedCountQueryHash,ajesSourceScopeSupportsExactCount,AJES_CENSUS_PREDICATE_VERSION} from '../apps/web/lib/catalog/ajes-census';
import {createAjesSourceCountSummary,isAjesSourceCountSummary,AJES_SOURCE_COUNT_PREDICATE_VERSION} from '../apps/web/lib/catalog/ajes-source-count';
import {AjesUnavailable} from '../apps/web/lib/catalog/ajes-access-policy';
import {readAjesScalarCount} from '../apps/web/lib/catalog/ajes-count-unavailable';
import {readJapanCountSummary,japanCountQueryKey,cachedJapanCountSummary} from '../apps/web/components/catalog/japan-count-request';

const at='2026-12-11T03:00:00.000Z',time=Date.parse(at),now=time+60_000;
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const params={market:'japan',drive:'awd',city:'Новокузнецк'};
function summary(input=params,epoch=hash('local'),observedAt=at):AjesGroupedCountSummary {
 return {total:60,stale:false,observedAt,upperBound:false,countProof:{
  version:1,kind:'japan-admitted-grouped',predicateVersion:AJES_GROUPED_COUNT_PREDICATE_VERSION,complete:true,
  requestedQueryHash:ajesRequestedCountQueryHash(input),queryHash:hash('grouped SQL'),evidenceEpoch:epoch,schemaContractSha256:AJES_GROUPED_COUNT_SCHEMA_SHA256,
  sourceObservedAt:observedAt,sourceTotal:100,groupedTotal:100,groupCount:4,admittedTotal:60,sqlAdmittedTotal:50,nativeAdmittedTotal:10,
  groupingWitness:'binary-extrema',maxUnknownKeyBytes:240,
  coverage:'complete-single-group-response',sourceGroupLimit:500,observedGroups:4,
 }};
}

test('a complete grouped proof displays an exact admitted count while retaining loaded-card metadata',t=>{
 t.mock.method(Date,'now',()=>now);
 const count=summary();
 assert.equal(isAjesGroupedCountSummary(count),true);
 for(const loaded of [0,24,48,60]){
  const visible=ajesVisibleCount(count,loaded);
  assert.equal(visible.status,'exact');assert.equal(visible.total,60);assert.equal(visible.loadedCount,loaded);
 }
 assert.equal(ajesVisibleCount(count,61).total,undefined,'a later count cannot hide already visible rows');
 assert.equal(ajesCountForSelection(count,params),count);
 assert.equal(latestAjesCountSummary(null,count),count);
 const zero={...count,total:0,countProof:{...count.countProof,sourceTotal:100,groupedTotal:100,groupCount:1,observedGroups:1,admittedTotal:0,sqlAdmittedTotal:0,nativeAdmittedTotal:0,maxUnknownKeyBytes:0}};
 assert.equal(isAjesGroupedCountSummary(zero),true);assert.equal(ajesVisibleCount(zero,0).total,0);
});

test('grouped proof rejects missing coverage, unsafe totals, grouping truncation and mixed source provenance',t=>{
 t.mock.method(Date,'now',()=>now);
 const value=summary();
 for(const patch of [
  {version:2},{kind:'japan-admitted-census'},{predicateVersion:'old'},{complete:false},{requestedQueryHash:'invalid'},
  {queryHash:''},{evidenceEpoch:''},{schemaContractSha256:''},{schemaContractSha256:'d'.repeat(64)},{sourceObservedAt:'2026-12-11T03:01:00.000Z'},
  {sourceTotal:99},{groupedTotal:101},{groupCount:500},{groupCount:0},{admittedTotal:59},{sqlAdmittedTotal:60},
  {nativeAdmittedTotal:11},{nativeAdmittedTotal:-1},{groupingWitness:'prefix'},{maxUnknownKeyBytes:512*1024+1},
  {sourceTotal:Number.MAX_SAFE_INTEGER+1},{groupCount:1.5},
  {coverage:undefined},{coverage:'rollup'},{sourceGroupLimit:499},{observedGroups:3},{observedGroups:5},{observedGroups:1.5},
 ]){
  const candidate={...value,countProof:{...value.countProof,...patch}};
  assert.equal(isAjesGroupedCountSummary(candidate),false,JSON.stringify(patch));
  assert.equal(ajesVisibleCount(candidate as any,24).total,undefined);
 }
 for(const patch of [{total:'60'},{total:-1},{total:59},{upperBound:true},{prototype:true},{selectionScope:'source-candidates'},{sourceCountProof:{}}])
  assert.equal(isAjesGroupedCountSummary({...value,...patch}),false,JSON.stringify(patch));
 for(const key of ['requestedQueryHash','queryHash','evidenceEpoch','schemaContractSha256'] as const)
  assert.equal(isAjesGroupedCountSummary(value,{[key]:'e'.repeat(64)}),false,key);
});

test('grouped display expires from its source date and never treats retained metadata as a fresh exact count',t=>{
 let clock=now;t.mock.method(Date,'now',()=>clock);
 const value=summary();
 clock=time+30*60_000-1;assert.equal(ajesVisibleCount(value,24).total,60);
 clock++;assert.equal(isAjesGroupedCountSummary(value),false);
 const aged=latestAjesCountSummary(value)!;
 assert.equal(aged.stale,true);assert.equal(aged.observedAt,at);
 assert.equal(ajesVisibleCount(aged,24).status,'stale');assert.equal(ajesVisibleCount(aged,24).total,undefined);
 clock=time+7*86400_000;assert.equal(latestAjesCountSummary(aged),null);
 clock=time-1;assert.equal(isAjesGroupedCountSummary(value),false);
});

// Execute the actual count entry point with controlled transport adapters.
// The grouped module is supplied by the native-reader work and is not needed
// by this isolated proof/cache test. No source or storage request is made.
const text=readFileSync(new URL('../apps/web/lib/catalog/ajes-catalog.ts',import.meta.url),'utf8');
const body=text.slice(text.indexOf('type AjesAvailableCountSummary='),text.indexOf('export const readAjesCount='));
const executable=stripTypeScriptTypes(body,{mode:'transform'}).replace(/\bexport\s+/g,'');
function fixture(){
 const state={grouped:[] as Array<{params:any;query:any;epoch:string;ip:string}>,scalars:[] as any[],enabled:true,revision:'one',ip:'203.0.113.11',
  outcome:'fresh' as 'fresh'|'null'|'invalid'|'error',observedAt:at,wait:null as Promise<void>|null,onRead:null as (()=>void)|null};
 const dependencies={
  DetailReadCache,createHash,cache:(fn:any)=>fn,normalizeJapanCatalogParams,
  isAjesGroupedCountSummary,AJES_GROUPED_COUNT_PREDICATE_VERSION,
  createAjesSourceCountSummary,isAjesSourceCountSummary,AJES_SOURCE_COUNT_PREDICATE_VERSION,AJES_CENSUS_PREDICATE_VERSION,
  ajesRequestedCountQuery,ajesRequestedCountQueryHash,ajesSourceScopeSupportsExactCount,ajesQuery,AjesUnavailable,AjesCursorRefreshRequired,readAjesScalarCount,
  process:{env:{AVTOCENA_RELEASE_SHA:'f'.repeat(40)}},
  assertAjesJapanMarket:(market:string)=>assert.equal(market,'japan'),
  assertCollectionEnabled:async()=>{if(!state.enabled)throw new AjesUnavailable('source_disabled');},
  ajesResultFilter:()=>({}),
  resolvedCatalogQuery:async(key:string)=>({query:ajesCatalogQuery(JSON.parse(key)),makeDirectoryUnavailable:false,modelDirectoryUnavailable:false}),
  readAjesPublicEvidenceSnapshot:async()=>({editorial:{revision:state.revision,entries:{}},calculationIndex:null}),
  ajesPowerEvidenceEpoch:hash,headers:async()=>new Map([['x-real-ip',state.ip]]),cappedAjesQuery:async(q:any)=>q,
  ajesClient:{read:async(q:any)=>{state.scalars.push(q);return {total:100,stale:false,observedAt:state.observedAt};}},
  readAjesCensusCount:async()=>assert.fail('a positive source scalar must not start a census'),
  readJapanDriveGroupedCount:async(p:any,q:any,_snapshot:any,epoch:string,ip:string,assertCurrent:()=>Promise<void>)=>{
   state.grouped.push({params:p,query:q,epoch,ip});await state.wait;state.onRead?.();await assertCurrent();
   if(state.outcome==='null')return null;
   if(state.outcome==='error')throw new AjesUnavailable('visitor_restricted');
   const result=summary(p,epoch,state.observedAt);
   return state.outcome==='invalid'?{...result,countProof:{...result.countProof,admittedTotal:59}}:result;
  },
 };
 const read=new Function(...Object.keys(dependencies),executable+'\nreturn readAjesCountSummary;')(...Object.values(dependencies));
 return {state,read:(p:Record<string,unknown>=params)=>read(JSON.stringify(p))};
}

test('broad AWD uses one grouped read and reuses its original positive proof for pagination, view and sort',async t=>{
 let clock=now;t.mock.method(Date,'now',()=>clock);
 const {state,read}=fixture();
 const first=await read();
 assert.equal(first.total,60);assert.equal(state.grouped.length,1);assert.equal(state.scalars.length,0);
 assert.deepEqual(state.grouped[0].params,ajesRequestedCountQuery(params));
 assert.deepEqual(state.grouped[0].query,{table:'stats',drive:'awd'});
 assert.equal(state.grouped[0].ip,state.ip);
 for(const extra of [{page:'2',after:'cursor'},{pageSize:'48',marketPage:'2'},{sort:'totalRubDesc',view:'list'},{countOnly:'1',source:'ajes'}])
  assert.equal(await read({...params,...extra}),first);
 clock=time+30*60_000-1;assert.equal(await read(),first);
 assert.equal(state.grouped.length,1);
 clock++;state.observedAt=new Date(clock).toISOString();
 const renewed=await read();assert.notEqual(renewed,first);assert.equal(renewed.observedAt,state.observedAt);
 assert.equal(state.grouped.length,2);assert.equal(state.scalars.length,0);
});

test('same visitor concurrent consumers share one grouped read, and a different city receives a new public binding',async t=>{
 t.mock.method(Date,'now',()=>now);
 const {state,read}=fixture();let release!:()=>void;state.wait=new Promise(resolve=>{release=resolve;});
 const first=read(),second=read({...params,page:'3',sort:'year'});
 await new Promise(resolve=>setImmediate(resolve));assert.equal(state.grouped.length,1);
 release();const [a,b]=await Promise.all([first,second]);assert.equal(a,b);
 const other=await read({...params,city:'Омск'});
 assert.equal(state.grouped.length,2);assert.equal(state.scalars.length,0);
 assert.notEqual(a.countProof.requestedQueryHash,other.countProof.requestedQueryHash);
 assert.equal(a.countProof.queryHash,other.countProof.queryHash);
 state.enabled=false;
 await assert.rejects(read(),/source_disabled/);
 assert.equal(state.grouped.length,2,'owner disable remains authoritative on cached results');
});

test('unsupported grouped results and failures do not fall through to an unrelated scalar count',async t=>{
 t.mock.method(Date,'now',()=>now);
 for(const outcome of ['null','invalid','error'] as const){
  const {state,read}=fixture();state.outcome=outcome;
  for(let attempt=0;attempt<2;attempt++){
   if(outcome==='null')assert.equal(await read(),null);
   else await assert.rejects(read(),outcome==='invalid'?/grouped_count_proof_invalid/:/visitor_restricted/);
  }
  assert.equal(state.grouped.length,2,'no failure or unknown result enters the successful cache');
  assert.equal(state.scalars.length,0);
 }
 const changed=fixture();changed.state.onRead=()=>{changed.state.revision='two';};
 await assert.rejects(changed.read(),AjesCursorRefreshRequired);assert.equal(changed.state.scalars.length,0);
});

test('other real filters keep their existing counter path and cannot receive the broad AWD proof',async t=>{
 t.mock.method(Date,'now',()=>now);
 for(const extra of [{fuel:'petrol'},{powerTo:'160'},{hasPrice:'yes'},{hideSanctioned:'1'},{make:'Honda'},{bodyType:'suv'},
  {yearFrom:'2020'},{chassis:'RP7'},{salePeriod:'week'},{drive:'fwd'},{drive:'awd|fwd'},{stock:'green'}]){
  const {state,read}=fixture();
  await read({...params,...extra});
  assert.equal(state.grouped.length,0,JSON.stringify(extra));assert.equal(state.scalars.length,1);
 }
});

test('the existing browser count reader accepts grouped proof with the exact city/filter hash and shares its pending request',async t=>{
 t.mock.method(Date,'now',()=>now);
 const selected={...params,city:'Grouped browser fixture'},key=japanCountQueryKey(selected);
 let requests=0;let release!:(value:Response)=>void;
 t.mock.method(globalThis,'fetch',async(input,options)=>{
  requests++;assert.equal(options?.cache,'no-store');
  const url=new URL(String(input),'https://fixture.invalid');
  assert.equal(url.searchParams.get('countOnly'),'1');assert.equal(url.searchParams.get('drive'),'awd');
  return new Promise<Response>(resolve=>{release=resolve;});
 });
 const first=readJapanCountSummary(selected),same=readJapanCountSummary({...selected,page:'2'});
 assert.equal(first,same);assert.equal(requests,1);
 const proof=summary(selected);
 release(Response.json({ok:true,total:60,countSummary:proof}));
 assert.deepEqual(await first,proof);
 assert.equal(cachedJapanCountSummary(key)?.total,60);
 assert.equal((await readJapanCountSummary({...selected,sort:'year'})).total,60);assert.equal(requests,1);
 const different={...selected,city:'Wrong binding fixture'};
 const wrong=readJapanCountSummary(different);release(Response.json({ok:true,total:60,countSummary:proof}));
 await assert.rejects(wrong,/japan_count_query_mismatch/);
 assert.equal(cachedJapanCountSummary(japanCountQueryKey(different)),null);
});
