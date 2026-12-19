import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {createAjesClient,AjesUnavailable} from '../apps/web/lib/catalog/ajes-client';
import {assertAjesJapanMarket} from '../apps/web/lib/catalog/ajes-access-policy';
import {readAjesScalarCount,unavailableAjesCountResult} from '../apps/web/lib/catalog/ajes-count-unavailable';
import {DetailReadCache} from '../apps/web/lib/catalog/detail-read-cache';
import {AjesInputError,AjesFilterUnavailable,AjesCursorRefreshRequired,ajesCatalogQuery,ajesQuery} from '../apps/web/lib/catalog/ajes-query';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {normalizeJapanCatalogParams,japanCatalogSearchParams} from '../apps/web/lib/catalog/catalog-filter-query';
import {ajesPowerEvidenceEpoch} from '../apps/web/lib/catalog/ajes-filtered-page';
import * as census from '../apps/web/lib/catalog/ajes-census';
import * as sourceCounts from '../apps/web/lib/catalog/ajes-source-count';
import {exactAjesCount,ajesVisibleCount} from '../apps/web/lib/catalog/ajes-count-display';
import * as errors from '../apps/web/lib/catalog/ajes-error-response';
import {CollectionDisabledError} from '../apps/web/lib/catalog/collection-controls';
import {finishAjesReadReceipt,startAjesReadTrace} from '../apps/web/lib/catalog/ajes-read-receipt';
import {cachedJapanCountSummary,japanCountQueryKey,readJapanCountSummary,rememberJapanCountSummary} from '../apps/web/components/catalog/japan-count-request';

const selection={market:'japan',make:'Honda',model:'STEP WAGON',chassis:'RP7',auctionGrade:'3.5|4|5|4.5',city:'Владивосток'};
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
function sourceFunction(file:string,start:string,end:string|undefined,bindings:Record<string,unknown>,name:string){
 const source=readFileSync(new URL('../'+file,import.meta.url),'utf8'),from=source.indexOf(start),to=end?source.indexOf(end,from):source.length;
 assert(from>=0&&to>from);
 const body=stripTypeScriptTypes(source.slice(from,to),{mode:'transform'}).replace(/^export /gm,'');
 return new Function(...Object.keys(bindings),body+'\nreturn '+name+';')(...Object.values(bindings));
}

/** Real supplier parser -> real scalar reader/cache -> real API function.
 * Only transport, storage, framework context and directory IO are local. */
function fixture(){
 const calls={supplier:0,scalar:0,list:0,snapshots:0,writes:[] as any[],diagnostics:[] as any[],supplierIps:[] as string[]};
 const state={body:[] as unknown,status:200,saved:null as any,enabled:true,password:'fixture-private-password',ip:'203.0.113.10',
  resolutionError:null as unknown,snapshotError:null as unknown,cappedError:null as unknown,listFromSource:false,drive:null as any,calculationDigest:null as string|null};
 const enabled=async()=>{if(!state.enabled)throw new CollectionDisabledError('ajes_japan_feed');};
 const client=createAjesClient({password:()=>state.password,assertEnabled:enabled,reserve:async()=>{},
  endpoint:()=> 'https://fixture-private-provider.invalid/api',readQuery:async()=>state.saved,
  saveQuery:async(sql,value)=>{calls.writes.push({sql,value});},saveRequestFailure:async value=>{calls.diagnostics.push(value);},
  fetcher:async url=>{calls.supplier++;calls.supplierIps.push(new URL(String(url)).searchParams.get('ip')!);return typeof state.body==='string'?new Response(state.body,{status:state.status}):Response.json(state.body,{status:state.status});}});
 const read=sourceFunction('apps/web/lib/catalog/ajes-catalog.ts','type AjesAvailableCountSummary=','export const readAjesCount=',{
  restoreJapanAwdSummary:async()=>{},getJapanAwdSummary:()=>state.drive,scheduleJapanAwdSummary:()=>{},
  ...census,...sourceCounts,normalizeJapanCatalogParams,assertAjesJapanMarket,assertCollectionEnabled:enabled,ajesResultFilter,
  DetailReadCache,createHash,cache:(fn:unknown)=>fn,process:{env:{AVTOCENA_RELEASE_SHA:'a'.repeat(40)}},
  resolvedCatalogQuery:async(key:string)=>{if(state.resolutionError)throw state.resolutionError;return {query:ajesCatalogQuery(JSON.parse(key)),modelDirectoryUnavailable:false,makeDirectoryUnavailable:false};},
  readAjesPublicEvidenceSnapshot:async()=>{calls.snapshots++;if(state.snapshotError)throw state.snapshotError;return {editorial:{revision:'fixture',entries:{}},calculationIndex:state.calculationDigest?{digest:state.calculationDigest}:null};},
  ajesQuery,ajesCatalogQuery,ajesPowerEvidenceEpoch,AjesCursorRefreshRequired,AjesUnavailable,readAjesScalarCount,
  headers:async()=>new Map([['x-real-ip',state.ip]]),
  cappedAjesQuery:async(q:unknown)=>{if(state.cappedError)throw state.cappedError;return q;},
  ajesClient:{localAwd:client.localAwd,peekScalar:client.peekScalar,read:async(q:unknown,ip:string)=>{calls.scalar++;return client.read(q,ip);}},
 },'readAjesCountSummary');
 const route=sourceFunction('apps/web/app/(public)/api/catalog/search/route.ts','export async function GET(',undefined,{
  ...errors,withAjesPageSettings:(run:()=>unknown)=>run(),japanCatalogSearchParams,unavailableAjesCountResult,exactAjesCount,ajesRequestedCountQueryHash:census.ajesRequestedCountQueryHash,
  selectedCatalogMarkets:()=>['japan'],usesAjesMarket:async()=>true,readAjesCountSummary:read,
  readAjesCatalogPage:async(params:Record<string,unknown>)=>{calls.list++;if(state.listFromSource)return client.read(ajesCatalogQuery(params),state.ip);return {items:[{id:'unchanged-list-car'}],total:null,countSummary:null};},
  NextResponse:{json:(body:unknown,init?:ResponseInit)=>Response.json(body,init)},
 },'GET');
 return {state,calls,client,read:(params:Record<string,unknown>=selection)=>read(JSON.stringify(params)),
  response:(params:Record<string,string>=selection,countOnly=true)=>route(new Request('https://fixture.test/api/catalog/search?'+new URLSearchParams({...params,...(countOnly?{countOnly:'1'}:{})}))),route};
}

test('legacy and canonical shared links keep HTTP 200 empty scalar rejected but return uncached unknown without a LIST or invented date',async t=>{
 let now=Date.now();t.mock.method(Date,'now',()=>now);
 const canonical={...selection,mileageTo:'60000',engineTo:'1500',sort:'totalRub'};
 const legacy={...canonical,auctionGrade:'3.5%7C4%7C5%7C4.5'};
 assert.match(new URLSearchParams(legacy).toString(),/auctionGrade=3\.5%257C4%257C5%257C4\.5/);
 const f=fixture(),response=await f.response(legacy),result=await response.json();await tick();
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
 assert.deepEqual({ok:result.ok,total:result.total,countSummary:result.countSummary,countIncomplete:result.countIncomplete,items:result.items},
  {ok:true,total:null,countSummary:null,countIncomplete:true,items:[]});
 assert.equal(result.reason,'invalid_response');assert.equal(result.sourceReceipt.kind,'count');
 assert.equal(result.sourceReceipt.outcome,'unavailable');assert.equal(result.sourceReceipt.supplierAttempted,true);
 assert.equal(result.sourceReceipt.queryHash,digest(ajesQuery({...ajesCatalogQuery(canonical),page:undefined,pageSize:undefined,sort:undefined,aggregate:'count'}).sql));
 for(const key of ['observedAt','stale','countProof','sourceCountProof','loadedCount','error'])assert.equal(Object.hasOwn(result,key),false,key);
 assert.equal(Object.hasOwn(result.sourceReceipt,'observedAt'),false);
 assert.equal(f.calls.supplier,1);assert.equal(f.calls.scalar,1);assert.equal(f.calls.list,0);assert.equal(f.calls.writes.length,0);
 assert.equal(f.calls.diagnostics.length,1);assert.equal(f.calls.diagnostics[0].responseValidation.phase,'aggregate_shape');
 assert.equal(f.calls.diagnostics[0].responseValidation.code,'count_row_count');
 assert.doesNotMatch(JSON.stringify(result),/fixture-private|203\.0\.113|select |responseValidation|count_row_count/);
 const canonicalResponse=await f.response(canonical),cooldown=await canonicalResponse.json();
 assert.equal(canonicalResponse.status,200);assert.equal(canonicalResponse.headers.get('cache-control'),'no-store');
 assert.equal(cooldown.sourceReceipt.queryHash,result.sourceReceipt.queryHash,'legacy and canonical counts retain the exact same supplier selection');
 assert.equal(cooldown.countIncomplete,true);assert.deepEqual(cooldown.items,[]);
 assert.equal(cooldown.total,null);assert.equal(cooldown.sourceReceipt.stage,'cooldown');assert.equal(cooldown.sourceReceipt.supplierAttempted,false);
 assert.equal(f.calls.supplier,1,'the fallback does not retry or bypass the existing source cooldown');assert.equal(f.calls.scalar,2);
 assert.equal(f.calls.list,0);assert.equal(f.calls.writes.length,0);
 const page=await (await f.response(selection,false)).json();assert.equal(page.items[0].id,'unchanged-list-car');assert.equal(f.calls.list,1);assert.equal(f.calls.scalar,2);
 now+=31_000;f.state.body=[{TOTAL:'48'}];
 const recovered=await (await f.response(canonical)).json();
 assert.equal(recovered.countSummary.total,48);assert.equal(recovered.total,null);assert.equal(recovered.countIncomplete,true);
 assert.equal(recovered.countSummary.upperBound,true);assert.equal(recovered.countSummary.stale,false);
 assert.equal(f.calls.supplier,2,'unknown was never put into the scalar success cache');
 const warm=await (await f.response({...canonical,page:'2',sort:'year'})).json();
 assert.deepEqual(warm.countSummary,recovered.countSummary);assert.equal(f.calls.scalar,3);assert.equal(f.calls.supplier,2);
});

test('AWD count misses stay local without a scalar, a directory request or a LIST',async()=>{
 const f=fixture();f.state.body=[{TOTAL:'654060'}];
 const response=await f.response({...selection,drive:'awd'}),result=await response.json();
 assert.equal(response.status,200);
 assert.deepEqual({ok:result.ok,total:result.total,countSummary:result.countSummary,countIncomplete:result.countIncomplete,items:result.items},
  {ok:true,total:null,countSummary:null,countIncomplete:true,items:[]});
 assert.doesNotMatch(JSON.stringify(result),/654060/);
 assert.equal(f.calls.scalar,0);assert.equal(f.calls.supplier,0);assert.equal(f.calls.list,0);
});

test('a fresh proven zero and a retained source count preserve their own observation/proof instead of becoming unknown',async()=>{
 const zero=fixture();zero.state.body=[{TOTAL:'0'}];const empty=await (await zero.response()).json();
 assert.equal(empty.total,0);assert.equal(empty.countIncomplete,false);assert.equal(empty.countSummary.countProof.complete,true);
 assert.equal(empty.countSummary.upperBound,false);assert.equal(zero.calls.list,0);
 const f=fixture(),observedAt=new Date(Date.now()-3_600_000).toISOString();
 f.state.saved={items:[],total:72,page:1,pageSize:1,received:1,observedAt,stale:false};
 const response=await f.response(),retained=await response.json();
 assert.equal(response.status,200);assert.equal(retained.total,null);assert.equal(retained.countIncomplete,true);
 assert.equal(retained.countSummary.total,72);assert.equal(retained.countSummary.stale,true);assert.equal(retained.countSummary.observedAt,observedAt);
 assert.equal(retained.countSummary.sourceCountProof.sourceObservedAt,observedAt);assert.equal(f.calls.list,0);assert.equal(f.calls.supplier,1);
 const next=await (await f.response()).json();assert.deepEqual(next.countSummary,retained.countSummary);
 assert.equal(f.calls.scalar,2,'retained summaries do not enter the fresh scalar cache');assert.equal(f.calls.supplier,1);
});

test('scalar unavailability does not soften invalid input, access, owner disable, resolution or evidence failures',async()=>{
 for(const [key,setup,status,reason] of [
  ['disabled',(f:any)=>{f.state.enabled=false;},503,'source_disabled'],
  ['ip',(f:any)=>{f.state.ip='';},503,'client_ip_missing'],
  ['configuration',(f:any)=>{f.state.password='';},503,'not_configured'],
  ['query',(f:any)=>{f.state.resolutionError=new AjesInputError();},400,undefined],
  ['filter',(f:any)=>{f.state.resolutionError=new AjesFilterUnavailable();},400,undefined],
  ['epoch',(f:any)=>{f.state.snapshotError=new AjesCursorRefreshRequired();},409,undefined],
  ['storage',(f:any)=>{f.state.snapshotError=Error('object_storage_not_configured');},503,'operation_failed'],
  ['programmer',(f:any)=>{f.state.snapshotError=new TypeError('fixture-private bug');},503,'operation_failed'],
 ] as const){
  const f=fixture();setup(f);const response=await f.response(),body=await response.json();
  assert.equal(response.status,status,key);assert.equal(body.ok,false,key);assert.equal(body.reason,reason,key);
  assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(Object.hasOwn(body,'total'),false);
  assert.equal(f.calls.supplier,0);assert.equal(f.calls.list,0);
 }
 const invalid=fixture();assert.equal((await invalid.response({...selection,engineTo:'garbage'})).status,400);assert.equal(invalid.calls.scalar,0);
 for(const status of [400,401,403,429,500,503]){
  const f=fixture();f.state.status=status;f.state.body='access denied fixture-private-password';
  const response=await f.response(),body=await response.json();assert.equal(response.status,503);assert.equal(body.ok,false);assert.equal(body.reason,`http_${status}`);
  assert.equal(f.calls.supplier,1);assert.equal(f.calls.list,0);assert.equal(Object.hasOwn(body,'total'),false);
 }
});

test('a real bot refusal leaves only the optional count unknown while the 300000 ms visitor cooldown and every access/LIST guard remain enforced',async t=>{
 const started=Date.now();let now=started;t.mock.method(Date,'now',()=>now);
 const canonical={...selection,mileageTo:'60000',engineTo:'1500',sort:'totalRub'},legacy={...canonical,auctionGrade:'3.5%7C4%7C5%7C4.5'};
 const f=fixture();f.state.body='bot fixture-private-password';
 const unknown=async(params:Record<string,string>)=>{
  const response=await f.response(params),body=await response.json();
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual({ok:body.ok,total:body.total,countSummary:body.countSummary,countIncomplete:body.countIncomplete,items:body.items},
   {ok:true,total:null,countSummary:null,countIncomplete:true,items:[]});
  assert.equal(body.reason,'visitor_restricted');assert.equal(body.sourceReceipt.kind,'count');assert.equal(body.sourceReceipt.outcome,'unavailable');
  for(const key of ['observedAt','stale','countProof','sourceCountProof'])assert.equal(Object.hasOwn(body,key),false,key);
  assert.equal(Object.hasOwn(body.sourceReceipt,'observedAt'),false);
  assert.doesNotMatch(JSON.stringify(body),/fixture-private|203\.0\.113|select |providerCode/);
  return body;
 };
 const first=await unknown(legacy);await tick();
 assert.equal(first.sourceReceipt.stage,'supplier');assert.equal(first.sourceReceipt.supplierAttempted,true);
 assert.equal(first.sourceReceipt.queryHash,digest(ajesQuery({...ajesCatalogQuery(canonical),page:undefined,pageSize:undefined,sort:undefined,aggregate:'count'}).sql));
 assert.equal(f.calls.supplier,1);assert.equal(f.calls.list,0);assert.equal(f.calls.writes.length,0);
 assert.equal(f.calls.diagnostics[0].providerCode,'bot');assert.equal(f.calls.diagnostics[0].outcome,'visitor_restricted');
 const second=await unknown(canonical);
 assert.equal(second.sourceReceipt.queryHash,first.sourceReceipt.queryHash);assert.equal(second.sourceReceipt.stage,'cooldown');assert.equal(second.sourceReceipt.supplierAttempted,false);
 await assert.rejects(f.read(canonical),error=>error instanceof AjesUnavailable&&error.reason==='visitor_restricted',
  'the scalar reader still rejects; only the count-only HTTP envelope is optional');
 const scalarQuery={...ajesCatalogQuery(canonical),page:undefined,pageSize:undefined,sort:undefined,aggregate:'count' as const};
 await assert.rejects(f.client.read(scalarQuery,f.state.ip),error=>{
  assert(error instanceof AjesUnavailable);assert.equal(error.reason,'visitor_restricted');
  assert.equal(unavailableAjesCountResult(error),null,'the source client does not manufacture an optional-count success');return true;
 });
 f.state.listFromSource=true;
 const list=await f.response(canonical,false),listBody=await list.json();
 assert.equal(list.status,503);assert.equal(listBody.ok,false);assert.equal(listBody.reason,'visitor_restricted');
 assert.equal(listBody.sourceReceipt.kind,'list');assert.equal(Object.hasOwn(listBody,'total'),false);
 assert.equal(f.calls.supplier,1,'the LIST does not bypass the same visitor cooldown');assert.equal(f.calls.list,1);
 for(const [key,value,reason] of [['enabled',false,'source_disabled'],['ip','','client_ip_missing'],['password','','not_configured']] as const){
  const prior=f.state[key];(f.state as any)[key]=value;
  const response=await f.response(canonical),body=await response.json();
  assert.equal(response.status,503);assert.equal(body.ok,false);assert.equal(body.reason,reason);
  assert.equal(Object.hasOwn(body,'total'),false);assert.equal(f.calls.supplier,1);
  (f.state as any)[key]=prior;
 }
 f.state.body=[{TOTAL:'48'}];
 for(const elapsed of [31_000,150_000,299_999]){
  now=started+elapsed;const waiting=await unknown(canonical);
  assert.equal(waiting.sourceReceipt.stage,'cooldown');assert.equal(waiting.sourceReceipt.supplierAttempted,false);
  assert.equal(f.calls.supplier,1,'the visitor refusal is not shortened to a normal 30-second failure cooldown');
 }
 assert.equal(f.calls.writes.length,0);assert.deepEqual(f.calls.supplierIps,['203.0.113.10']);
 now=started+300_000;
 const response=await f.response(canonical),recovered=await response.json();
 assert.equal(response.status,200);assert.equal(recovered.countSummary.total,48);assert.equal(recovered.countSummary.stale,false);
 assert.equal(recovered.total,null);assert.equal(recovered.countIncomplete,true);
 assert.equal(f.calls.supplier,2,'an explicit request can retry at the original deadline; cooldown reads did not renew it');
 assert.deepEqual(f.calls.supplierIps,['203.0.113.10','203.0.113.10'],'no replacement visitor identity');
 await tick();await tick();assert.equal(f.calls.supplier,2,'there is no automatic retry or supplier recovery loop');
});

function sourceFailure(reason='invalid_response',patch:Record<string,unknown>={}){
 const receipt=finishAjesReadReceipt({...startAjesReadTrace(),stage:'supplier',supplierAttempted:true,reason,
  query:{queryHash:'a'.repeat(64),table:'stats',kind:'count',page:1,pageSize:1}})!;
 return Object.assign(new AjesUnavailable(reason),{sourceReceipt:{...receipt,...patch}});
}
const countBinding={queryHash:'a'.repeat(64),table:'stats' as const};
test('only the exact scalar boundary marks known source failures; another count-like failure remains an error',async()=>{
 for(const reason of ['invalid_response','empty_response','request_failed','request_timeout','connect_timeout','quota_exhausted','quota_busy','local_busy','visitor_restricted']){
  const error=sourceFailure(reason),before=Object.keys(error);let wrapped:unknown;
  await assert.rejects(readAjesScalarCount(async()=>{throw error;},countBinding),value=>{wrapped=value;return value instanceof AjesUnavailable&&value.reason===reason;});
  assert.equal(unavailableAjesCountResult(wrapped)?.reason,reason);assert.equal((wrapped as any).cause,error);
  assert.deepEqual(Object.keys(error),before,'the source error/diagnostic is not mutated');assert.equal(unavailableAjesCountResult(error),null);
 }
 for(const patch of [{kind:'models'},{kind:'list'},{kind:'chassis'},{stage:'access'},{stage:'query'},{stage:'empty_verification'},
  {queryHash:'b'.repeat(64)},{table:'main'},{outcome:'stale'},{page:2},{pageSize:24},{reason:'empty_response'},
  {observedAt:new Date().toISOString()},{queryHash:'invalid'}]){
  const error=sourceFailure('invalid_response',patch);
  await assert.rejects(readAjesScalarCount(async()=>{throw error;},countBinding),value=>value===error);
 }
 for(const reason of ['not_configured','client_ip_missing','market_not_supported','quota_invalid','identity_mismatch','query_too_large','response_too_large','directory_unavailable','census_source_count_unavailable','http_429','http_503']){
  const error=sourceFailure(reason);await assert.rejects(readAjesScalarCount(async()=>{throw error;},countBinding),value=>value===error);
 }
 for(const error of [new AjesUnavailable('invalid_response'),new AjesUnavailable('visitor_restricted'),sourceFailure('visitor_restricted',{stage:'access'}),new TypeError('private source failure'),new CollectionDisabledError('ajes_japan_feed')])
  await assert.rejects(readAjesScalarCount(async()=>{throw error;},countBinding),value=>value===error);
 let getterCalls=0;const hostile=Object.defineProperty(new AjesUnavailable('invalid_response'),'sourceReceipt',{get(){getterCalls++;throw Error('private getter');}});
 await assert.rejects(readAjesScalarCount(async()=>{throw hostile;},countBinding),value=>value===hostile);assert.equal(getterCalls,0);
 for(const stage of ['cooldown','storage','queue']){
  const error=sourceFailure(stage==='queue'?'local_busy':'invalid_response',{stage,supplierAttempted:false});let wrapped:unknown;
  await assert.rejects(readAjesScalarCount(async()=>{throw error;},countBinding),value=>{wrapped=value;return true;});
  assert.equal(unavailableAjesCountResult(wrapped)?.total,null,'a coalesced/cooldown scalar failure remains unknown');
 }
 const directory=fixture(),failure=sourceFailure();directory.state.resolutionError=failure;
 const rejected=await directory.response();assert.equal(rejected.status,503);assert.equal(directory.calls.scalar,0);
 const capped=fixture();capped.state.cappedError=failure;assert.equal((await capped.response()).status,503);assert.equal(capped.calls.scalar,0);
});

test('a scalar caller still rejects and an explicit unknown response does not renew client counts or trigger automatic work',async t=>{
 const f=fixture();await assert.rejects(f.read(),error=>error instanceof AjesUnavailable&&error.reason==='invalid_response');
 const cold={market:'japan',city:'cold-count-only-fixture'},key=japanCountQueryKey(cold);let reads=0;
 t.mock.method(globalThis,'fetch',async()=>{reads++;return Response.json({ok:true,total:null,countSummary:null,countIncomplete:true,items:[]});});
 await assert.rejects(readJapanCountSummary(cold),/japan_count_unavailable/);assert.equal(cachedJapanCountSummary(key),null);
 assert.equal(ajesVisibleCount(null,24).total,undefined);assert.equal(ajesVisibleCount(null,24).status,'partial');
 const warm={market:'japan',city:'retained-count-only-fixture'},warmKey=japanCountQueryKey(warm),observedAt=new Date(Date.now()-3_600_000).toISOString();
 const retained=sourceCounts.createAjesSourceCountSummary({total:96,stale:true,observedAt},
  {requestedQueryHash:digest(warmKey),sourceQueryHash:'b'.repeat(64),evidenceEpoch:'c'.repeat(64),sourceScopeComplete:true,directoryComplete:true});
 rememberJapanCountSummary(warmKey,retained);
 await assert.rejects(readJapanCountSummary(warm),/japan_count_unavailable/);
 assert.deepEqual(cachedJapanCountSummary(warmKey),retained);assert.equal(ajesVisibleCount(retained,24).status,'stale');
 await tick();await tick();assert.equal(reads,2,'unknown does not create recursive refreshes or list requests');
 t.mock.method(Date,'now',()=>Date.parse(observedAt)+7*24*3_600_000);
 assert.equal(cachedJapanCountSummary(warmKey),null);assert.equal(ajesVisibleCount(null,24).total,undefined);
});

test('count-only recovers a ready exact grouped result for power, sanctions and drive combinations through a public query binding',async t=>{
 const now=Date.now(),observedAt=new Date(now-20_000).toISOString();t.mock.method(Date,'now',()=>now);
 let current:ReturnType<typeof fixture>,publicResult:any,requests=0;
 t.mock.method(globalThis,'fetch',async input=>{
  requests++;const url=new URL(String(input),'https://avtocena.com');
  assert.equal(url.pathname,'/api/catalog/search');assert.equal(url.searchParams.get('countOnly'),'1');
  const response=await current.response(Object.fromEntries(url.searchParams));
  publicResult=await response.clone().json();return response;
 });
 const selections=[{powerTo:'160'},{hideSanctioned:'1'},{powerTo:'160',hideSanctioned:'1'},
  {drive:'awd'},{drive:'awd',powerTo:'160'},{drive:'awd',hideSanctioned:'1'},{drive:'awd',powerTo:'160',hideSanctioned:'1'}];
 for(const [index,filters] of selections.entries()){
  current=fixture();current.state.calculationDigest='d'.repeat(64);
  const params={market:'japan',city:'grouped-count-recovery-'+index,...filters};
  const requestedQueryHash=census.ajesRequestedCountQueryHash(params);
  current.state.drive={total:127,observedAt,stale:false,upperBound:false,driveProof:{complete:true,requestedQueryHash,
   evidenceEpoch:ajesPowerEvidenceEpoch({runtimeSha:'a'.repeat(40),editorialRevision:'fixture',calculationDigest:current.state.calculationDigest}),
   coverageHash:'private-coverage-proof',sourceTotal:900}};
  const recovered=await readJapanCountSummary({...params,page:'2',sort:'totalRubDesc'});
  assert.deepEqual(recovered,{total:127,observedAt,stale:false,upperBound:false});
  assert.equal(publicResult.requestedQueryHash,requestedQueryHash);assert.equal(publicResult.total,127);
  assert.equal(publicResult.countIncomplete,false);assert.equal(JSON.stringify(publicResult).includes('private-coverage-proof'),false);
  assert.equal('driveProof' in publicResult.countSummary,false);assert.equal('countProof' in publicResult.countSummary,false);
  assert.equal(ajesVisibleCount(recovered,10).total,127);assert.equal(ajesVisibleCount(recovered,34).total,127);
  assert.equal(current.calls.supplier,0);assert.equal(current.calls.scalar,0);assert.equal(current.calls.list,0);
 }
 assert.equal(requests,selections.length,'one recovery per selection; no supplier request or recursive refresh');
});

test('a public query binding never accepts a wrong selection, contradictory proof, missing total or incomplete exact projection',async t=>{
 const now=Date.now();t.mock.method(Date,'now',()=>now);
 const observedAt=new Date(now-20_000).toISOString();let body:any;
 t.mock.method(globalThis,'fetch',async()=>Response.json(body));
 const variants=['missing-hash','wrong-hash','missing-total','wrong-total','incomplete','stale','source-bound','wrong-proof'];
 for(const kind of variants){
  const params={market:'japan',city:'grouped-count-reject-'+kind,drive:'awd',powerTo:'160',hideSanctioned:'1'};
  const key=japanCountQueryKey(params),requestedQueryHash=census.ajesRequestedCountQueryHash(params);
  body={ok:true,total:127,countIncomplete:false,requestedQueryHash,countSummary:{total:127,observedAt,stale:false,upperBound:false},items:[]};
  if(kind==='missing-hash')delete body.requestedQueryHash;
  if(kind==='wrong-hash')body.requestedQueryHash='f'.repeat(64);
  if(kind==='missing-total')delete body.total;
  if(kind==='wrong-total')body.total=24;
  if(kind==='incomplete')body.countIncomplete=true;
  if(kind==='stale')body.countSummary.observedAt=new Date(now-31*60_000).toISOString();
  if(kind==='source-bound')body.countSummary=sourceCounts.createAjesSourceCountSummary({total:127,stale:false,observedAt},
   {requestedQueryHash,sourceQueryHash:'b'.repeat(64),evidenceEpoch:'c'.repeat(64),sourceScopeComplete:true,directoryComplete:true});
  if(kind==='wrong-proof')body.countSummary.countProof={version:1,kind:'japan-admitted-census',complete:true,
   admittedTotal:127,sourceTotal:127,sourceDistinctTotal:127,groupedTotal:127,knownTotal:127,unknownTotal:0,requestedQueryHash:'f'.repeat(64)};
  await assert.rejects(readJapanCountSummary(params),/japan_count_(query_mismatch|unavailable)/,kind);
  assert.equal(cachedJapanCountSummary(key),null,kind);
 }
});

test('local AWD includes rejected positions for coverage without exposing rejected identities or reloading the scalar',async()=>{
 const f=fixture(),ip=f.state.ip;
 const query={table:'stats' as const,drive:'awd',page:1,pageSize:48};
 const scalar={table:'stats' as const,aggregate:'count' as const};
 f.state.body=[{TOTAL:'2'}];
 await f.client.read(scalar,ip);
 const source=ajesQuery(scalar).sql;
 assert.equal(f.client.peekScalar(source)?.total,2);
 const offer={ID:'one',MARKA_NAME:'HONDA',MODEL_NAME:'CR-V',YEAR:2022,STATUS:'Sold',AUCTION_TYPE:2,FINISH:1000000,PRIV:'4WD'};
 f.state.body=[offer,{...offer,ID:'excluded',YEAR:1990}];
 const key='a'.repeat(64),epoch='b'.repeat(64);
 let live=()=>false,ids:string[]=[];
 const page=await f.client.read(query,ip,(raw,current)=>{ids=raw;live=current;});
 assert.equal(page.items.length,1);
 assert.deepEqual(ids,['one','excluded']);assert.equal(live(),true);
 assert.equal(JSON.stringify(page).includes('excluded'),false);
 f.client.localAwd.observe(key,epoch,source,ajesQuery(query).sql,{ids,current:live,page:1,received:page.received,
  matches:[{id:'one',unknownPower:true}],observedAt:page.observedAt});
 assert.equal(f.client.localAwd.get(key,epoch,key)?.total,1);
 assert.equal(f.calls.supplier,2,'one fixture count and one fixture list only');
});
