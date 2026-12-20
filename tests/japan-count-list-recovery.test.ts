import {trackJapanProjection,waitForJapanProjection} from '../apps/web/lib/catalog/japan-projection-ready';
import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {createFilteredDriveObservation} from '../apps/web/lib/catalog/japan-awd-filtered';
import {createNationalDriveObservation} from '../apps/web/lib/catalog/japan-awd-observation';
import {createJapanAwdRenewal} from '../apps/web/lib/catalog/japan-awd-renewal';
import {createJapanAwdCoverage} from '../apps/web/lib/catalog/japan-awd-local-count';
import {createJapanAwdTail} from '../apps/web/lib/catalog/japan-awd-tail';
import {AjesUnavailable,assertAjesJapanMarket} from '../apps/web/lib/catalog/ajes-access-policy';
import {AjesCursorRefreshRequired,ajesCatalogQuery,ajesQuery} from '../apps/web/lib/catalog/ajes-query';
import {readFilteredAjesPage,readPowerOrderedAjesPage,ajesPowerEvidenceEpoch,assertAjesPowerCursorEpoch} from '../apps/web/lib/catalog/ajes-filtered-page';
import {normalizeJapanCatalogParams,japanCatalogSearchParams} from '../apps/web/lib/catalog/catalog-filter-query';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {exactAjesCount} from '../apps/web/lib/catalog/ajes-count-display';
import {readAjesScalarCount,unavailableAjesCountResult} from '../apps/web/lib/catalog/ajes-count-unavailable';
import {DetailReadCache} from '../apps/web/lib/catalog/detail-read-cache';
import * as census from '../apps/web/lib/catalog/ajes-census';
import * as sourceCounts from '../apps/web/lib/catalog/ajes-source-count';
import * as errors from '../apps/web/lib/catalog/ajes-error-response';

const minute=60_000,base={market:'japan',drive:'awd',city:'Новокузнецк'};
const triple={...base,powerTo:'160',hideSanctioned:'1'};
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));
function sourceFunction(file:string,start:string,end:string|undefined,bindings:Record<string,unknown>,name:string){
 const source=readFileSync(new URL('../'+file,import.meta.url),'utf8'),from=source.indexOf(start),to=end?source.indexOf(end,from):source.length;
 assert(from>=0&&to>from);
 const body=stripTypeScriptTypes(source.slice(from,to),{mode:'transform'}).replace(/^export /gm,'');
 return new Function(...Object.keys(bindings),body+'\nreturn '+name+';')(...Object.values(bindings));
}

/** Actual API -> actual page/count readers -> actual summary coordinator and
 * native observation/renewal factories. Only source, storage, clock and Next
 * request context are controlled; no copied dispatch or supplier network. */
function fixture(){
 const origin=Date.now();
 const state={time:origin,revision:'recovery-1',ip:'192.0.2.44',scopeComplete:true,sourceCurrent:true,
  omitId:false,stale:false,partial:false,oldPage:false,refused:false,changeEpoch:false,sparse:false,
  saved:null as any,holdSave:null as Promise<void>|null,hold:null as Promise<void>|null,groupFailure:null as unknown};
 const calls={list:0,group:0,national:0,scalar:0,writes:0,settings:0,ips:[] as string[],groups:[] as any[]};
 let timerId=0;
 const timers=new Map<number,{at:number;run:()=>void}>();
 const now=()=>state.time;
 const renewal=createJapanAwdRenewal({now,timer:(run,delay)=>{
  const id=++timerId;timers.set(id,{at:now()+delay,run});return()=>{timers.delete(id);};
 }});
 const snapshot=()=>({editorial:{revision:state.revision,entries:{}},calculationIndex:{digest:'a'.repeat(64)}});
 const epoch=()=>ajesPowerEvidenceEpoch({runtimeSha:'b'.repeat(40),editorialRevision:state.revision,calculationDigest:'a'.repeat(64)});
 const observation=(at:number)=>({total:96,sourceTotal:state.sparse?960:192,pages:1,groupCount:2,
  coverageHash:'c'.repeat(64),queryHash:'d'.repeat(64),sourceObservedAt:new Date(at).toISOString(),sourceCompletedAt:new Date(at).toISOString(),
  bins:[{hp:150,visible:true,visiblePowered:true,clear:true,clearPowered:true,weight:60},
   {hp:200,visible:true,visiblePowered:true,clear:false,clearPowered:false,weight:36}]});
 const filtered=createFilteredDriveObservation({now,renewal,source:()=>undefined,
  persistence:{read:async()=>state.saved,save:async(_e,_s,_q,value)=>{calls.writes++;if(state.holdSave)await state.holdSave;state.saved=value;}},
  observe:async(e,s,ip,q,p,automatic)=>{
   calls.group++;calls.ips.push(ip);calls.groups.push({epoch:e,query:q,params:p,automatic,snapshot:s});
   await state.hold;if(state.groupFailure)throw state.groupFailure;return observation(now());
  },
 });
 const national=createNationalDriveObservation({now,renewal,source:()=>undefined,
  normalize:census.ajesRequestedCountQuery,requestedHash:census.ajesRequestedCountQueryHash,
  observe:async()=>{calls.national++;return null;},
 });
 const coordinator=sourceFunction('apps/web/lib/catalog/japan-awd-summary.ts','export function getJapanAwdSummary',undefined,{
  national,filtered,renewal,currentEpoch:async()=>epoch(),ajesCatalogQuery,ajesRequestedCountQuery:census.ajesRequestedCountQuery,
 },'{getJapanAwdSummary,restoreJapanAwdSummary,scheduleJapanAwdSummary}');
 const client={localAwd:createJapanAwdCoverage(()=>undefined),peekScalar:()=>undefined,
  read:async()=>{calls.scalar++;if(state.refused)throw new AjesUnavailable('visitor_restricted');throw Error('unexpected scalar');}};
 const common={trackJapanProjection,waitForJapanProjection,...census,...sourceCounts,...errors,...coordinator,normalizeJapanCatalogParams,assertAjesJapanMarket,
  ajesResultFilter,ajesCatalogQuery,ajesQuery,ajesPowerEvidenceEpoch,AjesCursorRefreshRequired,AjesUnavailable,
  process:{env:{AVTOCENA_RELEASE_SHA:'b'.repeat(40)}},
  readAjesPublicEvidenceSnapshot:async()=>snapshot(),headers:async()=>new Map([['x-real-ip',state.ip]]),
  resolvedCatalogQuery:async(key:string)=>({query:ajesCatalogQuery(JSON.parse(key)),modelDirectoryUnavailable:false,makeDirectoryUnavailable:false}),
  cappedAjesQuery:async(query:unknown)=>query,
  assertCollectionEnabled:async()=>{},ajesClient:client,
 };
 const count=sourceFunction('apps/web/lib/catalog/ajes-catalog.ts','type AjesAvailableCountSummary=','export const readAjesCount=',{
  ...common,DetailReadCache,createHash,cache:(fn:unknown)=>fn,readAjesScalarCount,
 },'readAjesCountSummary');
 const page=sourceFunction('apps/web/lib/catalog/ajes-catalog.ts','export async function readAjesCatalogPage(','/** Add once to totals',{
  ...common,createJapanAwdTail,assertAjesPowerCursorEpoch,readFilteredAjesPage,readPowerOrderedAjesPage,
  readAjesCountSummary:count,parseCatalogSort:(sort:string)=>sort?sort.split(','):[],
  readAjesSourceSelection:async(query:unknown)=>({query,selectionIncomplete:false,sourceScopeComplete:state.scopeComplete}),
  japanLocalPowerHp:(row:any)=>row.powerHp,japanSupplierPower:()=>undefined,japanUnknownPower:(row:any)=>row.powerHp==null,
  safePublicPricing:(row:unknown)=>row,hasEncyclopediaCalculationEvidence:()=>false,japanPreviewParameters:()=>({}),
  applyAjesAdmittedPricingBatch:async(rows:unknown[])=>rows,
  withCatalogEditorialSnapshot:async(_s:unknown,work:()=>Promise<unknown>)=>work(),publicOffer:(row:unknown)=>row,
  japanPowerFilterSummary:(rows:unknown[])=>({shown:rows.length}),
  readAjesPublic:async(q:any,options:any)=>{
   calls.list++;if(state.refused)throw new AjesUnavailable('visitor_restricted');
   const rows=Array.from({length:q.pageSize},(_,i)=>({id:`ajes-stats-${q.page}-${i}`,sourceOfferId:`${q.page}-${i}`,market:'japan',
    drive:state.sparse&&i>=(q.page<=2?2:1)?'fwd':'awd',powerHp:150}));
   const ids=rows.map(row=>row.sourceOfferId);
   options.onListIds?.(state.omitId?ids.slice(1):ids,()=>state.sourceCurrent);
   if(state.changeEpoch)state.revision='recovery-2';
   return {items:rows,received:rows.length,page:q.page,pageSize:q.pageSize,
    observedAt:new Date(now()-(state.oldPage?31*minute:0)).toISOString(),stale:state.stale,partial:state.partial,
    sourceReceipt:{kind:'list',outcome:state.stale?'retained':'fresh',page:q.page,pageSize:q.pageSize}};
  },
 },'readAjesCatalogPage');
 const route=sourceFunction('apps/web/app/(public)/api/catalog/search/route.ts','export async function GET(',undefined,{
  ...errors,japanCatalogSearchParams,unavailableAjesCountResult,exactAjesCount,ajesRequestedCountQueryHash:census.ajesRequestedCountQueryHash,
  selectedCatalogMarkets:(market:string)=>[market],usesAjesMarket:async(market:string)=>market==='japan',
  readAjesCountSummary:count,readAjesCatalogPage:page,
  withAjesPageSettings:async(work:()=>Promise<unknown>)=>{calls.settings++;return work();},
  NextResponse:{json:(body:unknown,init?:ResponseInit)=>Response.json(body,init)},
 },'GET');
 return {state,calls,timers,renewal,epoch,observation,page,coordinator,
  seed(){state.saved=observation(origin);},
  async read(params:Record<string,string>=triple,countOnly=false){
   const response=await route(new Request('https://fixture.test/api/catalog/search?'+new URLSearchParams({...params,...(countOnly?{countOnly:'1'}:{})})));
   return {response,value:await response.json()};
  },
  async advance(time:number){
   state.time=time;
   const due=[...timers].filter(([,row])=>row.at<=time);
   for(const [id,row] of due){timers.delete(id);row.run();await renewal.settled();}
  },
 };
}

test('cold COUNT restores original proof without work; ordinary first triple LIST rearms it and renewal survives expiry',async t=>{
 const f=fixture(),o=f.state.time;t.mock.method(Date,'now',()=>f.state.time);f.seed();
 const restored=await f.read(triple,true);
 assert.equal(restored.value.total,60);assert.equal(restored.value.countSummary.observedAt,new Date(o).toISOString());
 assert.equal(restored.value.requestedQueryHash,census.ajesRequestedCountQueryHash(triple));
 assert.deepEqual([f.calls.list,f.calls.group,f.calls.scalar,f.calls.writes,f.timers.size],[0,0,0,0,0]);
 f.state.time=o+10*minute;
 const first=await f.read();await tick();
 assert.equal(first.response.status,200);assert.equal(first.value.items.length,24);assert.equal(first.value.total,60);
 assert.equal(Object.hasOwn(first.value,'pendingDrive'),false);assert.equal(Object.hasOwn(first.value,'driveProof'),false);
 assert.equal(f.calls.group,0,'young restored bins rearm from their date without another supplier pass');
 assert.equal(f.timers.size,1);assert.equal([...f.timers.values()][0].at,o+15*minute);
 assert.deepEqual([f.calls.list,f.calls.scalar,f.calls.national],[1,0,0]);
 await f.advance(o+15*minute);await tick();
 assert.equal(f.calls.group,1);assert.deepEqual(f.calls.ips,[f.state.ip]);
 assert.equal(f.calls.groups[0].automatic,true);assert.deepEqual(f.calls.groups[0].params,{market:'japan',drive:'awd'});
 const renewed=await f.read(triple,true);
 assert.equal(renewed.value.total,60);assert.equal(renewed.value.countSummary.observedAt,new Date(o+15*minute).toISOString());
 await f.advance(o+30*minute);await tick();
 const afterOriginalExpiry=await f.read(triple,true);
 assert.equal(afterOriginalExpiry.value.total,60);assert.equal(afterOriginalExpiry.value.countSummary.observedAt,new Date(o+30*minute).toISOString());
 assert.equal(f.calls.group,2);assert.equal(f.calls.list,1);assert.equal(f.calls.scalar,0);
});

test('missing triple proof starts one real coordinator task, returns cards without a Promise, and COUNT remains local',async()=>{
 const f=fixture();let finish!:()=>void;f.state.hold=new Promise<void>(resolve=>{finish=resolve;});
 const first=await f.read();await tick();
 assert.equal(first.response.status,200);assert.equal(first.value.items.length,24);assert.equal(first.value.total,null);
 assert.equal(Object.hasOwn(first.value,'pendingDrive'),false);assert.equal(f.calls.group,1);
 await f.read();await tick();assert.equal(f.calls.group,1,'native pending identity deduplicates the same scope');
 const pending=await f.read(triple,true);assert.equal(pending.value.total,null);assert.equal(pending.value.countIncomplete,true);
 assert.equal(f.calls.group,1);assert.equal(f.calls.scalar,0);assert.equal(f.calls.list,2);
 finish();await tick();
 const ready=await f.read(triple,true);assert.equal(ready.value.total,60);assert.deepEqual(f.calls.ips,[f.state.ip]);
 assert.doesNotMatch(JSON.stringify(ready.value),/192\.0\.2|driveProof|queryHash|sourceTotal/);
});

test('a normal eight-read ten-card triple page rearms without treating scan exhaustion as a source failure',async t=>{
 const f=fixture(),o=f.state.time;t.mock.method(Date,'now',()=>f.state.time);f.state.sparse=true;f.seed();
 const original=await f.read(triple,true);assert.equal(original.value.total,60);assert.equal(f.timers.size,0);
 f.state.time=o+10*minute;
 const page=await f.read();await tick();
 assert.equal(page.response.status,200);assert.equal(page.value.items.length,10);assert.equal(page.value.reads,8);
 assert.equal(page.value.scanLimited,true);assert.equal(page.value.hasMore,true);assert.match(page.value.nextCursor,/^j2\./);
 assert.equal(page.value.partial,false);assert.equal(page.value.stale,false);assert.equal(page.value.interrupted,false);
 assert.equal(page.value.sourceScopeComplete,true);assert.equal(page.value.total,60);
 assert.equal(page.value.countSummary.observedAt,original.value.countSummary.observedAt);
 assert.equal(Object.hasOwn(page.value,'pendingDrive'),false);
 assert.deepEqual([f.calls.list,f.calls.group,f.calls.scalar,f.timers.size],[8,0,0,1]);
 await f.advance(o+15*minute);await tick();
 const renewed=await f.read(triple,true);
 assert.equal(renewed.value.total,60);assert.equal(renewed.value.countSummary.observedAt,new Date(o+15*minute).toISOString());
 assert.deepEqual([f.calls.list,f.calls.group,f.calls.scalar],[8,1,0]);
});

test('the new LIST option preserves continuation and non-AWD behavior and cannot be set by a public query flag',async()=>{
 const f=fixture();
 const initial=await f.page(triple,undefined,{includeCount:false});
 assert.equal(f.calls.group,0);assert.ok(initial.nextCursor);
 const next=await f.read({...triple,page:'2',after:initial.nextCursor,scheduleDriveSummary:'1'});await tick();
 assert.equal(next.response.status,200);assert.equal(next.value.items.length,24);assert.equal(f.calls.group,0);
 await f.read({...triple,drive:'fwd',scheduleDriveSummary:'1'});await tick();assert.equal(f.calls.group,0);
 await assert.rejects(f.page({...triple,market:'korea'},undefined,{includeCount:false,scheduleDriveSummary:true}));
 assert.equal(f.calls.group,0);assert.equal(f.calls.scalar,0);
});

test('refusal, incomplete or superseded LIST evidence never initiates the recovery aggregate',async()=>{
 for(const [key,value] of [['refused',true],['partial',true],['stale',true],['oldPage',true],['omitId',true],
  ['sourceCurrent',false],['scopeComplete',false],['changeEpoch',true]] as const){
  const f=fixture();f.state[key]=value;
  const result=await f.read();await tick();
  assert.equal(f.calls.group,0,key);assert.equal(f.calls.national,0,key);assert.equal(f.timers.size,0,key);
  if(key==='refused'||key==='changeEpoch')assert.equal(result.value.ok,false,key);
  if(key==='refused')assert.equal(result.value.reason,'visitor_restricted');
  const count=await f.read(triple,true);assert.equal(count.value.total,null,key);assert.equal(f.calls.scalar,0,key);
 }
});

test('a failed grouped recovery retains the native cooldown and never invents a new exact count',async()=>{
 const f=fixture();f.state.groupFailure=new Error('controlled grouped failure');
 await f.read();await tick();assert.equal(f.calls.group,1);
 await f.read();await tick();assert.equal(f.calls.group,1,'the existing five-minute scope block is still authoritative');
 const count=await f.read(triple,true);assert.equal(count.value.total,null);assert.equal(count.value.countSummary,null);
 assert.equal(f.calls.writes,0);assert.equal(f.timers.size,0);assert.equal(f.calls.scalar,0);
});

test('each exact non-AWD power and sanctions selection rearms after a cold COUNT restore and survives its original expiry',async t=>{
 const cases=[
  ['power only',{market:'japan',city:'Новокузнецк',powerTo:'160'}],
  ['sanctions only',{market:'japan',city:'Новокузнецк',hideSanctioned:'1'}],
  ['power and sanctions',{market:'japan',city:'Новокузнецк',powerTo:'160',hideSanctioned:'1'}],
 ] as const;
 for(const [name,params] of cases)await t.test(name,async t=>{
  const f=fixture(),o=f.state.time;t.mock.method(Date,'now',()=>f.state.time);f.seed();
  const cold=await f.read(params,true);
  assert.equal(cold.response.status,200);assert.equal(cold.value.total,60);
  assert.equal(cold.value.countSummary.observedAt,new Date(o).toISOString());
  assert.deepEqual([f.calls.list,f.calls.group,f.calls.scalar,f.calls.writes,f.timers.size],[0,0,0,0,0]);
  f.state.time=o+10*minute;
  const first=await f.read(params);await tick();
  assert.equal(first.response.status,200);assert.equal(first.value.items.length,24);
  assert.equal(Object.hasOwn(first.value,'pendingDrive'),false);
  assert.equal(f.calls.group,0,'a young restored proof only rearms its original source deadline');
  assert.equal(f.calls.scalar,0);assert.equal(f.calls.national,0);
  assert.equal(f.timers.size,1,'the ordinary first LIST must restore the missing renewal timer');
  assert.equal([...f.timers.values()][0].at,o+15*minute);
  await f.advance(o+15*minute);await tick();
  const renewed=await f.read(params,true);
  assert.equal(renewed.value.total,60);assert.equal(renewed.value.countSummary.observedAt,new Date(o+15*minute).toISOString());
  assert.equal(f.calls.group,1);assert.deepEqual(f.calls.ips,[f.state.ip]);
  assert.deepEqual(f.calls.groups[0].params,{market:'japan'});
  await f.advance(o+30*minute);await tick();
  const afterOriginalExpiry=await f.read(params,true);
  assert.equal(afterOriginalExpiry.value.total,60);
  assert.equal(afterOriginalExpiry.value.countSummary.observedAt,new Date(o+30*minute).toISOString());
  assert.equal(f.calls.group,2);assert.equal(f.calls.scalar,0);
 });
});

test('derived-only renewal COUNT preserves the canonical selection and cannot reach the non-AWD scalar fallback',async t=>{
 const cases=[
  ['power only',{market:'japan',city:'Новокузнецк',powerTo:'160'}],
  ['sanctions only',{market:'japan',city:'Новокузнецк',hideSanctioned:'1'}],
  ['power and sanctions',{market:'japan',city:'Новокузнецк',powerTo:'160',hideSanctioned:'1'}],
 ] as const;
 for(const [name,params] of cases)await t.test(name,async t=>{
  const f=fixture(),o=f.state.time;t.mock.method(Date,'now',()=>f.state.time);
  const controlled={...params,derivedOnly:'1'};
  const absent=await f.read(controlled,true);
  assert.equal(absent.response.status,200);assert.equal(absent.value.ok,true);
  assert.equal(absent.value.total,null);assert.equal(absent.value.countSummary,null);assert.equal(absent.value.countIncomplete,true);
  assert.equal(absent.value.requestedQueryHash,census.ajesRequestedCountQueryHash(params));
  assert.deepEqual([f.calls.scalar,f.calls.list,f.calls.group,f.calls.writes,f.timers.size],[0,0,0,0,0]);
  await f.read(params,true);
  assert.equal(f.calls.scalar,1,'ordinary COUNT without the mode retains its existing scalar fallback');
  f.seed();
  const restored=await f.read(controlled,true);
  assert.equal(restored.value.total,60);assert.equal(restored.value.countSummary.observedAt,new Date(o).toISOString());
  assert.equal(restored.value.requestedQueryHash,absent.value.requestedQueryHash);
  f.state.time=o+31*minute;
  const expired=await f.read(controlled,true);
  assert.equal(expired.response.status,200);assert.equal(expired.value.total,null);assert.equal(expired.value.countSummary,null);
  assert.equal(expired.value.countIncomplete,true);assert.equal(expired.value.requestedQueryHash,absent.value.requestedQueryHash);
  assert.deepEqual([f.calls.scalar,f.calls.list,f.calls.group,f.calls.writes,f.timers.size],[1,0,0,0,0]);
 });
});

test('clean COUNT exposes one opaque serving-instance hint while restoring the original proof and source-free policy',async t=>{
 const property='__acJapanCountInstanceV1';
 const previous=Object.getOwnPropertyDescriptor(globalThis,property);
 t.after(()=>{if(previous)Object.defineProperty(globalThis,property,previous);else delete (globalThis as any)[property];});
 delete (globalThis as any)[property];
 const o=Date.now();t.mock.method(Date,'now',()=>o);
 const params={market:'japan',city:'Новокузнецк',powerTo:'160',hideSanctioned:'1',derivedOnly:'1'};
 const first=fixture();first.seed();
 const a=await first.read(params,true),again=await first.read(params,true);
 const aInstance=a.response.headers.get('X-Japan-Count-Instance');
 assert.match(aInstance!,/^[a-f0-9]{32}$/);assert.equal(again.response.headers.get('X-Japan-Count-Instance'),aInstance);
 assert.equal(a.value.total,60);assert.equal(a.value.countSummary.observedAt,new Date(o).toISOString());
 assert.deepEqual([first.calls.list,first.calls.group,first.calls.scalar,first.calls.writes,first.timers.size],[0,0,0,0,0]);
 // A fresh process context and coordinator read only the same durable bins.
 delete (globalThis as any)[property];
 const restarted=fixture();restarted.state.saved=first.state.saved;
 const b=await restarted.read(params,true),bInstance=b.response.headers.get('X-Japan-Count-Instance');
 assert.match(bInstance!,/^[a-f0-9]{32}$/);assert.notEqual(bInstance,aInstance);
 assert.equal(b.value.total,a.value.total);assert.equal(b.value.countSummary.observedAt,a.value.countSummary.observedAt);
 assert.equal(b.value.requestedQueryHash,a.value.requestedQueryHash);
 assert.deepEqual([restarted.calls.list,restarted.calls.group,restarted.calls.scalar,restarted.calls.writes,restarted.timers.size],[0,0,0,0,0]);
 const absent=fixture(),miss=await absent.read(params,true);
 assert.equal(miss.value.total,null);assert.equal(miss.value.countIncomplete,true);
 assert.equal(miss.response.headers.get('X-Japan-Count-Instance'),bInstance);
 assert.equal(miss.value.requestedQueryHash,a.value.requestedQueryHash);
 assert.deepEqual([absent.calls.list,absent.calls.group,absent.calls.scalar,absent.calls.writes,absent.timers.size],[0,0,0,0,0]);
 const list=await restarted.read(params);
 assert.equal(list.response.status,200);assert.equal(list.response.headers.get('X-Japan-Count-Instance'),null);
 assert.equal(list.value.items.length,24);
 const refused=fixture();refused.state.refused=true;
 const noCount=await refused.read({market:'japan',city:'Новокузнецк',powerTo:'160'},true);
 assert.equal(noCount.value.ok,false);assert.equal(noCount.value.reason,'visitor_restricted');
 assert.equal(noCount.response.headers.get('X-Japan-Count-Instance'),null);assert.equal(refused.calls.scalar,1);
 assert.deepEqual([refused.calls.list,refused.calls.group,refused.calls.writes,refused.timers.size],[0,0,0,0]);
});

test('derived COUNT already in flight consumes the matching LIST projection without another supplier request',async()=>{
 const f=fixture();
 let finish!:()=>void;
 f.state.hold=new Promise<void>(resolve=>{finish=resolve;});
 const first=await f.read();await tick();
 assert.equal(first.response.status,200);
 assert.equal(first.value.items.length,24);
 assert.equal(first.value.total,null);
 const pending=f.read({...triple,derivedOnly:'1'},true);
 try{
  await tick();
  assert.deepEqual([f.calls.list,f.calls.group,f.calls.scalar],[1,1,0]);
 }finally{finish();}
 const ready=await pending;
 assert.equal(ready.response.status,200);
 assert.equal(ready.value.total,60);
 assert.equal(ready.value.requestedQueryHash,census.ajesRequestedCountQueryHash(triple));
 assert.deepEqual([f.calls.list,f.calls.group,f.calls.scalar],[1,1,0]);
});

test('LIST wakes a waiting derived COUNT before slow persistence and rechecks evidence',async()=>{
 const f=fixture();
 let finish!:()=>void,save!:()=>void;
 f.state.hold=new Promise<void>(resolve=>{finish=resolve;});
 f.state.holdSave=new Promise<void>(resolve=>{save=resolve;});
 const first=await f.read();await tick();
 assert.equal(first.value.total,null);
 const pending=f.read({...triple,derivedOnly:'1'},true);
 try{
  await tick();
  finish();await tick();
  assert.equal(f.calls.writes,1);
  assert.equal(f.state.saved,null);
  const result=await Promise.race([pending,tick().then(()=>null)]);
  assert.ok(result,'verified COUNT still blocked on cache storage');
  assert.equal(result.value.total,60);
  assert.equal(result.value.requestedQueryHash,census.ajesRequestedCountQueryHash(triple));
  const zero=await f.read({...triple,powerTo:'100',derivedOnly:'1'},true);
  assert.equal(zero.value.total,0);
  f.state.revision='recovery-2';
  const changed=await f.read({...triple,derivedOnly:'1'},true);
  assert.equal(changed.value.total,null);
  assert.deepEqual([f.calls.list,f.calls.group,f.calls.scalar],[1,1,0]);
 }finally{finish();save();await pending;await tick();}
});

test('streamed first page verifies the filtered count without waiting for a cache write',async()=>{
 const f=fixture();
 let save!:()=>void;
 f.state.holdSave=new Promise<void>(resolve=>{save=resolve;});
 try{
  const first=await f.page(triple,undefined,{includeCount:false,streamDriveSummary:true});
  assert.equal(first.items.length,24);
  assert.ok(first.pendingDrive);
  const ready=await Promise.race([first.pendingDrive,tick().then(()=>null)]);
  assert.equal(ready?.summary?.total,60);
  assert.equal(f.state.saved,null);
  assert.deepEqual([f.calls.list,f.calls.group,f.calls.scalar,f.calls.writes],[1,1,0,1]);
 }finally{save();await tick();}
});
