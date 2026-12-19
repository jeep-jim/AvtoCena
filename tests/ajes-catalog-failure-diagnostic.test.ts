import {trackJapanProjection} from '../apps/web/lib/catalog/japan-projection-ready';
import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import * as errors from '../apps/web/lib/catalog/ajes-error-response';
import {unavailableAjesCountResult} from '../apps/web/lib/catalog/ajes-count-unavailable';
import {AjesUnavailable} from '../apps/web/lib/catalog/ajes-client';
import {AjesInputError,AjesFilterUnavailable,AjesCursorRefreshRequired,ajesCatalogQuery,ajesQuery} from '../apps/web/lib/catalog/ajes-query';
import {readFilteredAjesPage,readPowerOrderedAjesPage,ajesPowerEvidenceEpoch,assertAjesPowerCursorEpoch} from '../apps/web/lib/catalog/ajes-filtered-page';
import {finishAjesReadReceipt,startAjesReadTrace} from '../apps/web/lib/catalog/ajes-read-receipt';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {normalizeJapanCatalogParams,japanCatalogSearchParams} from '../apps/web/lib/catalog/catalog-filter-query';
import {japanLocalPowerHp,japanSupplierPower,japanUnknownPower} from '../apps/web/lib/catalog/japan-source-power';
import {enrichJapanDrive} from '../apps/web/lib/catalog/japan-drive';
import {createJapanAwdCoverage} from '../apps/web/lib/catalog/japan-awd-local-count';
import {ajesRequestedCountQueryHash,ajesSourceScopeSupportsExactCount} from '../apps/web/lib/catalog/ajes-census';

const params={market:'japan',page:'1',pageSize:'24',city:'Новокузнецк'};
const diagnostic=(stage:string,category='unexpected')=>({version:1,kind:'japan-pipeline-failure-v1',stage,category});
const nextTurn=()=>new Promise<void>(resolve=>setImmediate(resolve));
function loadFunction(file:string,start:string,end:string|undefined,bindings:Record<string,unknown>,name:string){
 const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
 const from=source.indexOf(start),to=end?source.indexOf(end,from):source.length;
 assert(from>=0&&to>from);
 const body=stripTypeScriptTypes(source.slice(from,to).replace(/^export /,''),{mode:'transform'});
 return new Function(...Object.keys(bindings),body+'\nreturn '+name+';')(...Object.values(bindings));
}

// Execute the real catalog, public enrichment and route functions with bounded
// local adapters. Their control flow is not copied; no supplier or storage IO.
function fixture(sourceScopeSupportsExactCount:(query:any)=>boolean=()=>true){
 const localAwd=createJapanAwdCoverage(()=>hooks.scalar);
 const calls={snapshot:0,source:0,conversion:0,admission:0,pricing:0,projection:0,count:0};
 const editorial={revision:'fixture',entries:{}};
 const offer={id:'ajes-stats-fixture',market:'japan',powerHp:150};
 const hooks={
  scalar:undefined as {total:number;observedAt:string}|undefined,
  snapshot:async():Promise<any>=>editorial,
  query:async(key:string)=>({query:ajesCatalogQuery(JSON.parse(key)),modelDirectoryUnavailable:false,makeDirectoryUnavailable:false}),
  selection:async(query:any)=>({query,selectionIncomplete:false,sourceScopeComplete:true}),
  source:async(_query:any):Promise<any>=>({items:[{ID:'fixture',finalPriceJpy:100000,currency:'JPY'}],received:1,observedAt:new Date().toISOString(),stale:false}),
  conversion:async():Promise<any>=>({totalRub:1000}),
  admission:(_lot:any):any=>offer,
  pricing:async(items:any[])=>items,
  projection:(row:any)=>row,
  json:(body:unknown,init?:ResponseInit)=>Response.json(body,init),
  count:async():Promise<any>=>assert.fail('ordinary page cannot request count'),
 };
 const snapshot=async()=>{calls.snapshot++;return {editorial:await hooks.snapshot(),calculationIndex:null};};
 const readPublic=loadFunction('apps/web/lib/catalog/ajes-public.ts','export async function readAjesPublic(', 'export async function getAjesOffer(',{
  ...errors,AjesUnavailable,cappedAjesQuery:async(q:any)=>q,headers:async()=>new Map([['x-real-ip','203.0.113.10']]),
  ajesClient:{read:async(q:any,_ip:string,onList?:(ids:string[],current:()=>boolean)=>void)=>{
   calls.source++;const result=await hooks.source(q);
   if(result.pageSize===48)onList?.(result.items.map((lot:any)=>lot.id),()=>true);
   return result;
  }},
  convertToRub:async()=>{calls.conversion++;return hooks.conversion();},
  readCatalogEditorial:async()=>editorial,readCalculationIndex:()=>null,
  applyAjesLotAdmission:(lot:any)=>{calls.admission++;return hooks.admission(lot);},
 },'readAjesPublic');
 const readPage=loadFunction('apps/web/lib/catalog/ajes-catalog.ts','export async function readAjesCatalogPage(', '/** Add once to totals',{
  trackJapanProjection,restoreJapanAwdSummary:async()=>{},getJapanAwdSummary:()=>null,scheduleJapanAwdSummary:()=>{},headers:async()=>new Map(),
  normalizeJapanCatalogParams,ajesRequestedCountQueryHash,ajesQuery,ajesClient:{localAwd},
  ...errors,assertAjesJapanMarket:(value:unknown)=>assert.equal(value,'japan'),
  ajesResultFilter,
  parseCatalogSort:()=>[],readAjesPublicEvidenceSnapshot:snapshot,
  captureAjesCountPricingContext:async()=>assert.fail('plain page has no price-filter context'),
  process:{env:{AVTOCENA_RELEASE_SHA:'a'.repeat(40)}},ajesPowerEvidenceEpoch,assertAjesPowerCursorEpoch,ajesCatalogQuery,AjesCursorRefreshRequired,
  resolvedCatalogQuery:(key:string)=>hooks.query(key),readAjesSourceSelection:(q:any)=>hooks.selection(q),ajesSourceScopeSupportsExactCount:sourceScopeSupportsExactCount,
  readAjesCountSummary:async()=>{calls.count++;throw Error('unexpected optional count');},readAjesPublic:readPublic,
  safePublicPricing:(row:any)=>row,japanLocalPowerHp,japanSupplierPower,japanUnknownPower,
  hasEncyclopediaCalculationEvidence:()=>true,japanPreviewParameters:()=>({powerHp:150}),
  applyAjesAdmittedPricingBatch:async(items:any[])=>{calls.pricing++;return hooks.pricing(items);},
  readFilteredAjesPage,readPowerOrderedAjesPage,
  withCatalogEditorialSnapshot:async(_snapshot:unknown,work:()=>Promise<any>)=>work(),
  publicOffer:(row:any)=>{calls.projection++;return hooks.projection(row);},japanPowerFilterSummary:()=>({}),
 },'readAjesCatalogPage');
 const route=loadFunction('apps/web/app/(public)/api/catalog/search/route.ts','export async function GET(',undefined,{
  japanCatalogSearchParams,unavailableAjesCountResult,
  selectedCatalogMarkets:()=>['japan'],usesAjesMarket:async()=>true,readAjesCatalogPage:readPage,
  withAjesPageSettings:async(work:()=>Promise<unknown>)=>work(),
  readAjesCountSummary:()=>hooks.count(),exactAjesCount:(summary:any)=>summary.total,
  ...errors,NextResponse:{json:(body:unknown,init?:ResponseInit)=>hooks.json(body,init)},
 },'GET');
 return {calls,hooks,readPage,readPublic,route};
}

test('actual Japan API retains repeated grades and legacy separators before the real catalog parser',async()=>{
 const f=fixture();let captured:any;
 f.hooks.query=async(key:string)=>{captured=JSON.parse(key);return {query:ajesCatalogQuery(captured),modelDirectoryUnavailable:false,makeDirectoryUnavailable:false};};
 const request=new Request('https://example.test/api/catalog/search?market=japan&make=Honda&model=STEP+WAGON&chassis=RP7&auctionGrade=3.5&auctionGrade=4%257C5%257C4.5&city='+encodeURIComponent('Владивосток'));
 const response=await f.route(request);
 assert.equal(response.status,200);
 assert.equal(captured.auctionGrade,'3.5|4|5|4.5');
 assert.equal(captured.make,'Honda');assert.equal(captured.model,'STEP WAGON');assert.equal(captured.chassis,'RP7');
 assert.equal(captured.city,'Владивосток');
 assert.equal(f.calls.source,1);assert.equal(f.calls.count,0);
});

test('generic pre-source failure preserves identity and 503 operation_failed while identifying evidence_snapshot',async()=>{
 const f=fixture(),failure=new Error('object_storage_GET_unreachable:private-key:path=secret/path');
 f.hooks.snapshot=async()=>{throw failure;};
 let observed:any;
 await assert.rejects(f.readPage(params,undefined,{includeCount:false,onFailure:(value:any)=>{observed=value;}}),error=>error===failure);
 assert.deepEqual(observed,diagnostic('evidence_snapshot','object_storage_unavailable'));
 assert.equal(f.calls.source,0);assert.equal(f.calls.count,0);
 const response=await f.route(new Request('https://example.test/api/catalog/search?'+new URLSearchParams(params)));
 assert.equal(response.status,503);assert.equal(response.headers.get('cache-control'),'no-store');
 assert.deepEqual(await response.json(),{ok:false,error:'japan_search_unavailable',reason:'operation_failed',pipelineFailureDiagnostic:observed});
 assert.deepEqual(Object.keys(failure),[],'the original Error is not mutated');
});

test('generic post-source conversion failure preserves identity and source work while exposing admission_conversion',async()=>{
 const f=fixture(),failure=new Error('private body credential=secret https://supplier.invalid/');
 f.hooks.conversion=async()=>{throw failure;};
 let observed:any;
 await assert.rejects(f.readPage(params,undefined,{includeCount:false,onFailure:(value:any)=>{observed=value;}}),error=>error===failure);
 assert.deepEqual(observed,diagnostic('admission_conversion'));
 assert.equal(f.calls.source,1);assert.equal(f.calls.conversion,1);assert.equal(f.calls.count,0);
 const response=await f.route(new Request('https://example.test/api/catalog/search?'+new URLSearchParams(params)));
 assert.equal(response.status,503);
 assert.deepEqual(await response.json(),{ok:false,error:'japan_search_unavailable',reason:'operation_failed',pipelineFailureDiagnostic:observed});
 assert.equal(f.calls.source,2,'one source read per invocation, no diagnostic retry');
 assert.equal(JSON.stringify(observed).includes('secret'),false);
 assert.deepEqual(Object.keys(failure),[]);
});

test('the real sequential reader identifies each fault boundary without retrying source or optional counts',async()=>{
 for(const [hook,stage,sourceCalls] of [
  ['query','query_resolution',0],['selection','source_selection',0],['source','source_read',1],
  ['admission','admission_conversion',1],['pricing','pricing',1],['projection','projection',1],
 ] as const){
  const f=fixture(),failure=new Error('private failure '+hook);let observed:any;
  (f.hooks as any)[hook]=()=>{throw failure;};
  await assert.rejects(f.readPage(params,undefined,{includeCount:false,onFailure:(value:any)=>{observed=value;}}),error=>error===failure);
  assert.deepEqual(observed,diagnostic(stage),hook);assert.equal(f.calls.source,sourceCalls,hook);assert.equal(f.calls.count,0);
 }
 for(const failureAt of [2,3]){
  const f=fixture(),failure=new Error('object_storage_read_deadline:path=private');let observed:any;
  f.hooks.snapshot=async()=>{if(f.calls.snapshot===failureAt)throw failure;return {revision:'fixture',entries:{}};};
  await assert.rejects(f.readPage(params,undefined,{includeCount:false,onFailure:(value:any)=>{observed=value;}}),error=>error===failure);
  assert.deepEqual(observed,diagnostic('evidence_check','object_storage_read_timeout'));
  assert.equal(f.calls.source,failureAt===2?0:1);assert.equal(f.calls.count,0);
 }
});

test('missing conversion rate remains a 503 and receives the fixed currency category after one source read',async()=>{
 const f=fixture();f.hooks.conversion=async()=>null;
 const response=await f.route(new Request('https://example.test/api/catalog/search?'+new URLSearchParams(params)));
 assert.equal(response.status,503);assert.equal(f.calls.source,1);
 assert.deepEqual(await response.json(),{ok:false,error:'japan_search_unavailable',reason:'operation_failed',pipelineFailureDiagnostic:diagnostic('admission_conversion','currency_unavailable')});
});

test('a final projection failure is not attributed to an earlier recovered continuation refusal',async()=>{
 const f=fixture(),failure=Error('private projection failure'),source=f.hooks.source;let observed:any;
 f.hooks.source=async query=>{if(query.page===2)throw new AjesUnavailable('http_503');return {...await source(query),received:24};};
 f.hooks.projection=()=>{throw failure;};
 await assert.rejects(f.readPage(params,undefined,{includeCount:false,onFailure:(value:any)=>{observed=value;}}),error=>error===failure);
 assert.deepEqual(observed,diagnostic('projection'));assert.equal(f.calls.source,2);assert.equal(f.calls.projection,1);assert.equal(f.calls.count,0);
});

test('existing typed source refusal retains its exact receipt, public reason and original Error',async()=>{
 const f=fixture(),sourceReceipt=finishAjesReadReceipt({...startAjesReadTrace(),stage:'supplier',supplierAttempted:true,reason:'http_503',
  query:{queryHash:'a'.repeat(64),table:'stats',kind:'list',page:1,pageSize:24}});
 const failure=Object.assign(new AjesUnavailable('http_503'),{sourceReceipt});
 f.hooks.source=async()=>{throw failure;};let observed:any;
 await assert.rejects(f.readPage(params,undefined,{includeCount:false,onFailure:(value:any)=>{observed=value;}}),error=>error===failure);
 const before=errors.ajesErrorResponse(failure),after=errors.ajesErrorResponse(failure,observed);
 assert.deepEqual(after,{status:503,body:{...before.body,pipelineFailureDiagnostic:diagnostic('source_read')}});
 assert.deepEqual(after.body.sourceReceipt,sourceReceipt);assert.equal(after.body.reason,'http_503');assert.equal(f.calls.source,1);
 assert.deepEqual(Object.keys(failure),['reason','sourceReceipt']);
});

test('400 invalid/filter responses stay unchanged and cursor responses retain 409 with bounded stage only',()=>{
 for(const failure of [new AjesInputError(),new AjesFilterUnavailable()]){
  assert.deepEqual(errors.ajesErrorResponse(failure,diagnostic('evidence_check')),errors.ajesErrorResponse(failure));
  assert.equal(errors.ajesErrorResponse(failure).status,400);
 }
 const cursor=new AjesCursorRefreshRequired();
 assert.deepEqual(errors.ajesErrorResponse(cursor),{status:409,body:{ok:false,error:'japan_cursor_refresh_required'}});
 assert.deepEqual(errors.ajesErrorResponse(cursor,diagnostic('evidence_check')),{status:409,body:{ok:false,error:'japan_cursor_refresh_required',pipelineFailureDiagnostic:diagnostic('evidence_check')}});
 assert.deepEqual(errors.ajesErrorResponse(Error('private')),{status:503,body:{ok:false,error:'japan_search_unavailable',reason:'operation_failed'}});
});

test('first-page power changes after pricing remain rejected and expose the actual guarded stage without another read',async()=>{
 const f=fixture();f.hooks.pricing=async rows=>rows.map(row=>({...row,powerHp:170}));
 const response=await f.route(new Request('https://example.test/api/catalog/search?'+new URLSearchParams({...params,make:'Audi',powerTo:'160'})));
 assert.equal(response.status,409);assert.equal(response.headers.get('cache-control'),'no-store');
 assert.deepEqual(await response.json(),{ok:false,error:'japan_cursor_refresh_required',pipelineFailureDiagnostic:diagnostic('admission_conversion')});
 assert.equal(f.calls.source,1);assert.equal(f.calls.pricing,1);assert.equal(f.calls.projection,0);assert.equal(f.calls.count,0);
});

test('first-page epoch and final power projection failures retain distinct validated stages',async()=>{
 for(const boundary of ['epoch','projection'] as const){
  const f=fixture();
  if(boundary==='epoch')f.hooks.snapshot=async()=>({revision:f.calls.snapshot>1?'changed':'fixture',entries:{}});
  else f.hooks.projection=row=>({...row,powerHp:170});
  const response=await f.route(new Request('https://example.test/api/catalog/search?'+new URLSearchParams({...params,make:'Audi',powerTo:'160'})));
  assert.equal(response.status,409);
  assert.deepEqual(await response.json(),{ok:false,error:'japan_cursor_refresh_required',pipelineFailureDiagnostic:diagnostic(boundary==='epoch'?'evidence_check':'projection')});
  assert.equal(f.calls.source,boundary==='epoch'?0:2);assert.equal(f.calls.count,0);
 }
});

test('route response projection failures are observed after a successful page while failed count reads stay unattributed',async()=>{
 const f=fixture(),failure=Error('private serialization failure');let thrown=0;
 f.hooks.json=(body:any,init?:ResponseInit)=>{if(body.ok){thrown++;throw failure;}return Response.json(body,init);};
 const response=await f.route(new Request('https://example.test/api/catalog/search?'+new URLSearchParams(params)));
 assert.equal(response.status,503);assert.equal(thrown,1);assert.equal(f.calls.source,1);assert.equal(f.calls.projection,1);
 assert.deepEqual(await response.json(),{ok:false,error:'japan_search_unavailable',reason:'operation_failed',pipelineFailureDiagnostic:diagnostic('projection')});
 assert.deepEqual(Object.keys(failure),[]);
 const count=fixture();count.hooks.count=async()=>{throw failure;};
 const failedCount=await count.route(new Request('https://example.test/api/catalog/search?'+new URLSearchParams({...params,countOnly:'1'})));
 assert.equal(failedCount.status,503);assert.deepEqual(await failedCount.json(),{ok:false,error:'japan_search_unavailable',reason:'operation_failed'});
 assert.equal(count.calls.source,0);assert.equal(count.calls.snapshot,0);
});

test('a shared rejected Promise and Error cannot cross-attribute two concurrent invocation stages',async()=>{
 const f=fixture(),failure=Error('shared private failure');let rejectShared!:(error:Error)=>void,entered!:(value?:unknown)=>void;
 const shared=new Promise<never>((_resolve,reject)=>{rejectShared=reject;}),atConversion=new Promise(resolve=>{entered=resolve;});
 f.hooks.snapshot=async()=>f.calls.snapshot===1?shared:{revision:'fixture',entries:{}};
 f.hooks.conversion=async()=>{entered();return shared;};
 let first:any,second:any;
 const before=assert.rejects(f.readPage(params,undefined,{includeCount:false,onFailure:(value:any)=>{first=value;}}),error=>error===failure);
 const after=assert.rejects(f.readPage(params,undefined,{includeCount:false,onFailure:(value:any)=>{second=value;}}),error=>error===failure);
 await atConversion;rejectShared(failure);await Promise.all([before,after]);
 assert.deepEqual(first,diagnostic('evidence_snapshot'));assert.deepEqual(second,diagnostic('admission_conversion'));
 assert.notEqual(first,second);assert.equal(f.calls.source,1);assert.equal(f.calls.conversion,1);assert.equal(f.calls.count,0);
 assert.deepEqual(Object.keys(failure),[]);
});

test('throwing, rejecting and hostile-thenable observers never alter results or leak unhandled rejections',async()=>{
 const unhandled:unknown[]=[];const listen=(error:unknown)=>{unhandled.push(error);};process.on('unhandledRejection',listen);
 try{
  const callbacks=[()=>{throw Error('private observer');},async()=>{throw Error('private observer');},()=>({get then(){throw Error('private observer');}})];
  for(const observer of callbacks){
   const f=fixture(),failure=Error('original failure');f.hooks.conversion=async()=>{throw failure;};
   await assert.rejects(f.readPage(params,undefined,{includeCount:false,onFailure:observer}),error=>error===failure);
   assert.equal(f.calls.source,1);
   const success=fixture();const result=await success.readPublic({table:'stats'},{onStage:observer});
   assert.equal(result.items.length,1);assert.equal(success.calls.source,1);assert.equal(success.calls.conversion,1);
  }
  const f=fixture(),failure=Error('original getter failure');f.hooks.snapshot=async()=>{throw failure;};
  await assert.rejects(f.readPage(params,undefined,{includeCount:false,get onFailure(){throw Error('observer getter');}}),error=>error===failure);
  const success=fixture();assert.equal((await success.readPublic({table:'stats'},{get onStage(){throw Error('observer getter');}})).items.length,1);
  await nextTurn();assert.deepEqual(unhandled,[]);
 }finally{process.off('unhandledRejection',listen);}
});

test('success keeps the existing body and cache policy without failure evidence or extra reads',async()=>{
 const f=fixture();let failures=0;
 const result=await f.readPage(params,undefined,{includeCount:false,onFailure:()=>{failures++;}});
 assert.equal(failures,0);assert.equal(result.items.length,1);assert.equal('pipelineFailureDiagnostic' in result,false);
 assert.equal(f.calls.source,1);assert.equal(f.calls.count,0);
 const response=await f.route(new Request('https://example.test/api/catalog/search?'+new URLSearchParams(params)));
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, max-age=15, stale-while-revalidate=30');
 assert.equal('pipelineFailureDiagnostic' in await response.json(),false);assert.equal(f.calls.source,2);assert.equal(f.calls.count,0);
});

test('classification accepts only bounded local code patterns and never reads message/cause accessors or proxy hooks',()=>{
 for(const [message,category] of [
  ['object_storage_response_timeout','object_storage_read_timeout'],['object_storage_read_deadline:path=private','object_storage_read_timeout'],
  ['object_storage_GET_unreachable:object_storage_response_timeout:path=private','object_storage_read_timeout'],
  ['object_storage_GET_unreachable:private https://secret.invalid','object_storage_unavailable'],
  ['object_storage_HEAD_503:private','object_storage_unavailable'],['object_storage_read_503','object_storage_unavailable'],
  ['ajes_configuration_unavailable','configuration_unavailable'],['object_storage_not_configured','configuration_unavailable'],
  ['encryption_unavailable','configuration_unavailable'],['ajes_currency_unavailable','currency_unavailable'],
  ['detail_cache_queue_timeout','cache_queue'],['detail_cache_queue_full','cache_queue'],
  ['private object_storage_read_deadline','unexpected'],['object_storage_PUT_503:private','unexpected'],
  ['object_storage_GET_unreachable:'+('private'.repeat(500)),'unexpected'],['ajes_currency_unavailable:private','unexpected'],
 ] as const){
  const result=errors.createAjesPipelineFailureDiagnostic('source_read',Error(message));
  assert.deepEqual(result,diagnostic('source_read',category));assert.equal(Object.isFrozen(result),true);
  assert.doesNotMatch(JSON.stringify(result),/private|secret\.invalid/);
 }
 let touched=0;const hooks={get(){touched++;throw Error('private');},getOwnPropertyDescriptor(){touched++;throw Error('private');},getPrototypeOf(){touched++;throw Error('private');}};
 const accessor={get message(){touched++;throw Error('private');},get cause(){touched++;throw Error('private');}};
 const inherited=Object.create({message:'object_storage_read_deadline'}),proxy=new Proxy(Error('object_storage_read_deadline'),hooks);
 const revoked=Proxy.revocable(Error('object_storage_read_deadline'),{});revoked.revoke();
 for(const value of [accessor,inherited,proxy,revoked.proxy,null,'object_storage_read_deadline'])assert.deepEqual(errors.createAjesPipelineFailureDiagnostic('source_read',value),diagnostic('source_read'));
 assert.equal(touched,0);
});

test('public diagnostic validation is exact, bounded and hook-free, with a fresh frozen scalar clone',()=>{
 const valid=diagnostic('source_read'),clone=errors.publicAjesPipelineFailureDiagnostic(valid);
 assert.deepEqual(clone,valid);assert.notEqual(clone,valid);assert.equal(Object.isFrozen(clone),true);
 assert.deepEqual(errors.publicAjesPipelineFailureDiagnostic(Object.assign(Object.create(null),valid)),valid);
 let touched=0;
 const hidden=Object.defineProperty({...valid},'secret',{value:'private'});
 const hiddenField=Object.defineProperty({...valid},'stage',{value:'source_read',enumerable:false});
 const proxy=new Proxy(valid,{ownKeys(){touched++;throw Error('private');},getPrototypeOf(){touched++;throw Error('private');}});
 for(const value of [null,[],{...valid,version:2},{...valid,kind:'private'},{...valid,stage:'private'},{...valid,category:'x'.repeat(500)},
  {...valid,secret:'private'},hidden,hiddenField,Object.create(valid),{...valid,[Symbol('private')]:'private'},
  {...valid,toJSON(){touched++;throw Error('private');}},{...valid,get stage(){touched++;throw Error('private');}},proxy]){
  assert.equal(errors.publicAjesPipelineFailureDiagnostic(value),undefined);
  assert.equal('pipelineFailureDiagnostic' in errors.ajesErrorResponse(Error('original'),value).body,false);
  assert.deepEqual(errors.ajesErrorResponse(new AjesCursorRefreshRequired(),value),{status:409,body:{ok:false,error:'japan_cursor_refresh_required'}});
 }
 assert.equal(touched,0);
 for(const stage of ['query_resolution','evidence_snapshot','source_selection','source_read','admission_conversion','pricing','evidence_check','projection']){
  for(const category of ['object_storage_read_timeout','object_storage_unavailable','configuration_unavailable','currency_unavailable','cache_queue','unexpected']){
   const result=errors.publicAjesPipelineFailureDiagnostic(diagnostic(stage,category));assert(result);assert(Buffer.byteLength(JSON.stringify(result))<=256);
  }
 }
});

test('one complete ordinary Japan response is locally classified before pricing and counted after drive filtering',async()=>{
 const f=fixture(ajesSourceScopeSupportsExactCount);
 const rows=[
  {ID:'chassis-awd',chassisCode:'RE4'},
  {ID:'chassis-fwd',chassisCode:'RE3'},
  {ID:'unknown',chassisCode:'UNKNOWN'},
  {ID:'negative',chassisCode:'RE4',info:'NOT AWD'},
  {ID:'two-wheel',chassisCode:'RE4',sourceDrive:'2WD'},
  {ID:'manual-fwd',chassisCode:'RE4',sourceDrive:'4WD',drive:'fwd'},
  {ID:'manual-awd',chassisCode:'RE3',sourceDrive:'FF',drive:'awd'},
 ].map(row=>({make:'HONDA',model:'CR-V',year:2013,finalPriceJpy:100000,currency:'JPY',...row}));
 let requested:any;const priced:string[][]=[];
 f.hooks.source=async query=>{requested=query;return {items:rows,received:rows.length,observedAt:new Date().toISOString(),stale:false};};
 f.hooks.admission=lot=>enrichJapanDrive({...lot,id:'ajes-stats-'+lot.ID,market:'japan',powerHp:150});
 f.hooks.pricing=async items=>{priced.push(items.map(row=>row.id));return items;};
 const result=await f.readPage({...params,drive:'awd'},undefined,{includeCount:false});
 const expected=['ajes-stats-chassis-awd','ajes-stats-manual-awd'];
 assert.equal(requested.drive,'awd','the requested drive remains available to local membership and cursor identity');
 assert.deepEqual(result.items.map((row:any)=>row.id),expected);
 assert.deepEqual(priced,[expected],'unknown, explicit negatives, 2WD and manual FWD never enter delivered-price pricing');
 assert.equal(f.calls.source,1);assert.equal(f.calls.admission,rows.length);assert.equal(f.calls.pricing,1);assert.equal(f.calls.count,0);
 assert.equal(result.received,rows.length,'continuation uses the raw source window, not the filtered count');
 assert.equal(result.reads,1);assert.equal(result.hasMore,false);
 assert.equal(result.sourceScopeComplete,true);assert.equal(result.total,expected.length);
 assert.equal(result.countSummary.total,expected.length);assert.equal(result.countSummary.upperBound,false);
});

test('Japan AWD counts a fully covered local selection before slicing, preserving the cursor and the same cached result',async()=>{
 const f=fixture(),at=new Date().toISOString();
 const records=Array.from({length:64},(_,i)=>({id:'r'+i,finalPriceJpy:100000,currency:'JPY',
  drive:i%2===0?'awd':'fwd'}));
 f.hooks.scalar={total:64,observedAt:at};
 f.hooks.source=async q=>{
  const page=q.page||1,items=records.slice((page-1)*48,page*48);
  return {items,received:items.length,page,pageSize:48,stale:false,observedAt:at,sourceReceipt:{outcome:'fresh'}};
 };
 f.hooks.admission=row=>({id:'ajes-stats-'+row.id,sourceOfferId:row.id,drive:row.drive,market:'japan',powerHp:150});
 const selected={...params,drive:'awd'};
 const get=(q:Record<string,string>)=>f.readPage(q,undefined,{includeCount:false});
 const first=await get(selected);
 assert.equal(first.items.length,24);assert.equal(first.total,null);assert.equal(f.calls.source,1);
 const second=await get({...selected,page:'2',after:first.nextCursor});
 assert.equal(second.items.length,8);assert.equal(second.total,32);
 assert.equal(second.countSummary.countProof.sourceDistinctTotal,64);
 const warm=await get(selected);
 assert.equal(warm.total,32);assert.equal(warm.countSummary.upperBound,false);
 assert.equal(warm.nextCursor,first.nextCursor);assert.equal(f.calls.count,0);
 assert.equal(f.calls.source,3,'each page consumed only the ordinary list batch');
 assert.equal((await get({...selected,yearFrom:'2021'})).total,null);
});

test('Japan links jump straight to the real filtered tail and back without replaying earlier pages',async()=>{
 for(const [awd,hasSavedCount] of [[true,true],[true,false],[false,true],[false,false]]){
  const f=fixture(),at=new Date().toISOString();
  const records=Array.from({length:245},(_,i)=>({id:'lot'+i,finalPriceJpy:100000,currency:'JPY',
   drive:i%3===0?'fwd':'awd'}));
  const expected=records.filter(row=>!awd||row.drive==='awd').map(row=>'ajes-stats-'+row.id);
  const reads:number[]=[];
  if(hasSavedCount)f.hooks.scalar={total:records.length,observedAt:at};
  f.hooks.source=async q=>{
   const page=q.page||1,items=records.slice((page-1)*48,page*48);
   reads.push(page);
   return {items,received:items.length,page,pageSize:48,stale:false,observedAt:at,sourceReceipt:{outcome:'fresh'}};
  };
  f.hooks.admission=row=>({id:'ajes-stats-'+row.id,sourceOfferId:row.id,drive:row.drive,market:'japan',powerHp:150});
  const selected=awd?{...params,drive:'awd'}:params;
  const open=(page=1,after?:string)=>f.readPage({...selected,page:String(page),...(after?{after}:{})},undefined,
   {includeCount:false,shareDriveWindow:!awd});
  const first=await open();
  assert.equal(first.total,null);assert.equal(first.japanNavigation,undefined);
  const all=[...first.items];
  let active=first;
  const pages=Math.ceil(expected.length/24);
  for(let i=2;i<=pages;i++){
   active=await open(i,active.nextCursor);all.push(...active.items);
  }
  assert.deepEqual(all.map(row=>row.id),expected);
  assert.equal(active.hasMore,false);
  const warm=await open();
  assert.equal(warm.total,expected.length);
  const nav=warm.japanNavigation;
  assert.equal(nav.pageCount,pages);assert.equal(nav.cursors[2],warm.nextCursor);
  assert.match(nav.cursors[pages],awd?/^j1\./:/^j4\./);
  assert.deepEqual(Object.keys(nav.cursors),['2',String(pages)]);
  reads.length=0;
  const tail=await open(pages,nav.cursors[pages]);
  assert.deepEqual(tail.items.map((row:any)=>row.id),expected.slice((pages-1)*24));
  assert.equal(tail.total,expected.length);assert.equal(tail.hasMore,false);assert.equal(tail.nextCursor,null);
  assert.ok(reads.length<=2&&reads.every(p=>p>=5),'jump must not read the skipped pages');
  const previous=await open(pages-1,tail.japanNavigation.cursors[pages-1]);
  assert.equal(previous.nextCursor,nav.cursors[pages]);
  assert.deepEqual(previous.items.map((row:any)=>row.id),expected.slice((pages-2)*24,(pages-1)*24));
  assert.equal(f.calls.count,0);
 }
});
