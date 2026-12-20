import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {japanDriveDeliveryPassed,japanDriveLiveAcceptancePassed,japanDriveScalarCountApiUrl,JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH,
 JAPAN_COMBINED_QUERY,JAPAN_COMBINED_QUERY_HASH,japanCombinedCountApiUrl,japanCombinedListApiUrl} from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {JAPAN_CANDIDATE_WARMUP_POLICY,JAPAN_CANDIDATE_PROJECTION_WINDOW_MS,JAPAN_CANDIDATE_WARMUP_BUDGET_MS,
 JAPAN_CANDIDATE_WARMUP_POLL_MS,JAPAN_CANDIDATE_WARMUP_MAX_POLLS,
 checkedJapanCandidateWarmupReply,checkedJapanCandidateWarmupProof,japanCandidateWarmupProofSha256,
 runJapanCandidateWarmup} from '../scripts/catalog-next/japan-candidate-warmup.mjs';
import * as successor from '../scripts/catalog-next/japan-national-successor-scope.mjs';
import {driveLive} from './helpers/japan-drive-page-fill-europe-fixture.mjs';

// Offline protocol fixtures only. No provider, site, host, publication or live evidence.
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const checkedAt='2026-12-14T09:30:00.000Z',observedAt='2026-12-14T09:20:00.000Z';
const idleDelivery=()=>({polls:0,pending:0,transientFailures:0,heldMs:0,ready:false,statusReads:[]});
const summary=total=>({total,observedAt,stale:false,upperBound:false});
const transport={httpStatus:200,mimeCategory:'json',bodySha256:sha('offline-native-response')};
const count=(combined=false)=>({url:combined?japanCombinedCountApiUrl():japanDriveScalarCountApiUrl(),...transport,
 checkedAt,total:combined?71:98,countIncomplete:false,itemRows:0,countSummary:summary(combined?71:98),probes:1,
 ...(combined?{requestedQueryHash:JAPAN_COMBINED_QUERY_HASH}:{})});
const binding={runtimeSha:successor.JAPAN_NATIONAL_RUNTIME,nonce:'a'.repeat(32),generationManifestSha256:'b'.repeat(64),
 oracleSha256:'c'.repeat(64),startedAt:'2026-12-14T09:00:00.000Z',finishedAt:checkedAt};
const plan={...successor.JAPAN_NATIONAL_RETAINED_SERVING_PLAN,...binding,
 ...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,successor.JAPAN_NATIONAL_EXACT_SOURCE_PROOF[key]])),
 runtimeFiles:successor.JAPAN_NATIONAL_CODE_PATHS,pricingToServingFiles:successor.JAPAN_NATIONAL_PRICING_FILES,
 pricingToServingDiffSha256:successor.JAPAN_NATIONAL_PRICING_DIFF,codeScope:'catalog-japan-stability-v1',acceptancePolicy:'japan-functional-observed-timing-v1'};
function warmLiveReport(){
 const value=driveLive(),total=98,lastPage=5,lastCursorSha256='9'.repeat(64);
 const dom=rows=>({countStatus:'exact',countLabel:'98',sourceTotal:null,marketTotal:'98',countProof:null,
  countQueryHash:null,countObservedAt:observedAt,countLoadedRows:rows,iconRows:rows,lastPage,lastCursorSha256});
 Object.assign(value,{release:binding.runtimeSha,checkedAt,elapsedMs:180000,apiRequests:15,
  nationalCount:count(),nationalDelivery:{...idleDelivery(),warmExact:true,warmListMs:200},
  lastPageCheck:{visited:true,noMore:true,rows:2,uniqueRows:2,disjoint:true,idsSha256:'8'.repeat(64),...dom(2)}});
 Object.assign(value.queries[0],{total,countSummary:summary(total),lastCursorSha256});
 for(const row of value.browserObservations)if(row.drive==='awd')Object.assign(row,dom(24));
 Object.assign(value.continuation,{total,countSummary:summary(total),...dom(48)});
 const first={url:japanCombinedListApiUrl(),rows:10,idsSha256:'b'.repeat(64),total:71,countSummary:summary(71),hasMore:true,
  nextCursorSha256:'c'.repeat(64),queryPreserved:true,classificationPassed:true};
 const combinedDom=rows=>({countStatus:'exact',countLabel:'71',sourceTotal:null,marketTotal:'71',countProof:null,
  countQueryHash:null,countObservedAt:observedAt,countLoadedRows:rows});
 value.combined={version:1,kind:'japan-combined-count-live-v1',passed:true,query:{...JAPAN_COMBINED_QUERY},queryHash:JAPAN_COMBINED_QUERY_HASH,
  count:count(true),first,browser:[390,1280].map(width=>({width,rows:10,idsSha256:first.idsSha256,queryPreserved:true,
   filterStatePassed:true,noSanctions:true,knownPowerRows:8,unknownPowerRows:2,...combinedDom(10)})),
  continuation:{required:true,clicked:true,firstRows:10,apiPage:2,apiRows:17,rows:27,uniqueIds:27,firstIdsSha256:first.idsSha256,
   apiIdsSha256:'d'.repeat(64),idsSha256:'e'.repeat(64),queryPreserved:true,cursorMatched:true,total:71,countSummary:summary(71),...combinedDom(27)},
  delivery:idleDelivery(),checkedAt};
 return value;
}
function hostAcceptance(reports){
 const source=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin)
print(json.dumps([bool(m.japan_drive_live_passed(x,v['plan'],v['oracle'])) for x in v['reports']]))`;
 const result=spawnSync('python3',['-I','-B','-c',source,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
  {encoding:'utf8',input:JSON.stringify({reports,plan,oracle:binding.oracleSha256}),timeout:20000,maxBuffer:16384});
 assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);
}

test('prewarmed exact counts need no status polls while the entire existing C5 browser and tail acceptance remains binding',()=>{
 const good=warmLiveReport(),cases=[good];
 assert.equal(japanDriveDeliveryPassed(good.nationalDelivery),true);
 assert.equal(japanDriveDeliveryPassed(good.combined.delivery),true);
 assert.equal(japanDriveLiveAcceptancePassed(good,binding),true);
 for(const mutate of [v=>v.nationalDelivery.ready=true,v=>v.nationalDelivery.pending=1,
  v=>v.nationalDelivery.statusReads.push({ms:1,status:200}),v=>v.combined.delivery.ready=true,
  v=>delete v.lastPageCheck,v=>v.lastPageCheck.lastCursorSha256='f'.repeat(64),
  v=>v.combined.count.requestedQueryHash='f'.repeat(64),v=>v.combined.browser[0].filterStatePassed=false,
  v=>v.combined.continuation.clicked=false,v=>v.nationalCount.countSummary.stale=true]){
  const bad=structuredClone(good);mutate(bad);cases.push(bad);
  assert.equal(japanDriveLiveAcceptancePassed(bad,binding),false);
 }
 assert.deepEqual(hostAcceptance(cases),cases.map((_,i)=>i===0));
});

const warmPlan={...plan,mode:'code-update',controllerSha:'d'.repeat(40),imageId:'sha256:'+'e'.repeat(64),
 japanCandidateWarmupPolicy:JAPAN_CANDIDATE_WARMUP_POLICY};

test('private candidate deadline covers the native projection window without adding a second source start',()=>{
 assert.equal(JAPAN_CANDIDATE_PROJECTION_WINDOW_MS,30*60*1000);
 assert.equal(JAPAN_CANDIDATE_WARMUP_BUDGET_MS,33*60*1000);
 assert.equal(JAPAN_CANDIDATE_WARMUP_BUDGET_MS-JAPAN_CANDIDATE_PROJECTION_WINDOW_MS,3*60*1000);
});
const warmBinding={version:1,policy:JAPAN_CANDIDATE_WARMUP_POLICY,runtimeSha:warmPlan.runtimeSha,
 controllerSha:warmPlan.controllerSha,imageId:warmPlan.imageId,nonceSha256:sha(warmPlan.nonce),candidateSha256:'f'.repeat(64)};
const warmQuery=lane=>lane==='base'?JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH:JAPAN_COMBINED_QUERY_HASH;
const ssr=()=>({httpStatus:200,mimeCategory:'html',bodySha256:sha('offline-SSR-document'),bytes:1234});
function projectedList(lane){
 return {queryHash:warmQuery(lane),rows:lane==='base'?24:10,idsSha256:sha('offline-'+lane+'-ids'),
  total:lane==='base'?98:71,countSummary:summary(lane==='base'?98:71),hasMore:true,nextCursorSha256:sha('offline-'+lane+'-next'),
  pageCount:lane==='base'?5:null,lastCursorSha256:lane==='base'?sha('offline-base-tail'):null,
  classificationPassed:true,sourceScopeComplete:true,reads:2,complete:true};
}
function warmProof(){
 return {...warmBinding,kind:'japan-candidate-warmup-v1',startedAt:checkedAt,checkedAt,elapsedMs:0,passed:true,
  ...Object.fromEntries(['combined','base'].map(lane=>[lane,{queryHash:warmQuery(lane),ssr:ssr(),count:count(lane==='combined'),list:projectedList(lane)}])),
  ingressSwitched:false,postSwitchAcceptanceRequired:true};
}
function reply(step,state,result){
 return {...warmBinding,kind:'japan-candidate-step-v1',step,state,checkedAt,elapsedMs:0,result};
}
function harness({pendingCombined=1,pendingBase=0,mutate,failGuardAt=0}={}){
 let time=Date.parse(checkedAt),guards=0;
 const started=time,calls=[],events=[],progress=[],pauses=[],observed={};
 const pending={combined:pendingCombined,base:pendingBase};
 const options={plan:warmPlan,now:()=>time,pause:async ms=>{pauses.push(ms);time+=ms;},
  assertAuthority:async()=>{events.push('authority');if(++guards===failGuardAt)throw Error('offline_authority_changed');},
  onProgress:value=>{progress.push(value);},session:{call:async(method,args)=>{
   assert.equal(method,'japan_candidate');assert.deepEqual(Object.keys(args),['step']);
   const {step}=args;calls.push(step);events.push(step);
   const at=new Date(time).toISOString(),lane=step.endsWith('_base')?'base':'combined';
   let value;
   if(step.startsWith('start_')){
    observed[lane]={queryHash:warmQuery(lane),ssr:ssr()};value=reply(step,'started',observed[lane].ssr);
   }else if(step.startsWith('read_')){
    if(pending[lane]>0){pending[lane]--;value=reply(step,'pending',{requestedQueryHash:warmQuery(lane),count:null});}
    else{
     observed[lane].count={...count(lane==='combined'),checkedAt:at};
     value=reply(step,'ready',{requestedQueryHash:warmQuery(lane),count:observed[lane].count});
    }
   }else if(step.startsWith('list_')){
    observed[lane].list=projectedList(lane);value=reply(step,'ready',observed[lane].list);
   }else{
    assert.equal(step,'seal');
    value=reply(step,'sealed',{...warmProof(),...structuredClone(observed),startedAt:new Date(started).toISOString(),checkedAt:at,elapsedMs:time-started});
   }
   value={...structuredClone(value),checkedAt:at,elapsedMs:time-started};
   mutate?.(value,{step,calls,observed});return value;
  }}};
 return {options,calls,events,progress,pauses,guards:()=>guards};
}

test('candidate reply binds the exact runtime/image/controller/nonce and full base or combined query before accepting pending or exact',()=>{
 const now=Date.parse(checkedAt);
 for(const lane of ['combined','base']){
  const step='read_'+lane,exact=reply(step,'ready',{requestedQueryHash:warmQuery(lane),count:count(lane==='combined')});
  assert.equal(checkedJapanCandidateWarmupReply(exact,{plan:warmPlan,step,now}),exact);
  const waiting=reply(step,'pending',{requestedQueryHash:warmQuery(lane),count:null});
  assert.equal(checkedJapanCandidateWarmupReply(waiting,{plan:warmPlan,step,now}),waiting);
  for(const mutate of [v=>v.runtimeSha='0'.repeat(40),v=>v.controllerSha='0'.repeat(40),v=>v.imageId='sha256:'+'0'.repeat(64),
   v=>v.nonceSha256='0'.repeat(64),v=>v.candidateSha256='invalid',v=>v.result.requestedQueryHash='0'.repeat(64),
   v=>v.result.count.total=24,v=>v.result.count.countIncomplete=true,v=>v.result.count.countSummary.stale=true,
   v=>v.result.count.countSummary.upperBound=true,v=>v.result.count.countSummary.observedAt='2026-12-14T09:00:00.000Z',
   v=>v.result.count.countSummary.driveProof={},v=>v.result.rawSupplierBody='must-never-export',v=>v.private='must-never-export']){
   const bad=structuredClone(exact);mutate(bad);
   assert.throws(()=>checkedJapanCandidateWarmupReply(bad,{plan:warmPlan,step,now}),/china_japan_candidate_/);
  }
  for(const bad of [reply(step,'pending',{requestedQueryHash:warmQuery(lane),count:count(lane==='combined')}),
   reply(step,'ready',{requestedQueryHash:warmQuery(lane),count:null}),
   reply(step,'pending',{requestedQueryHash:'0'.repeat(64),count:null})])
   assert.throws(()=>checkedJapanCandidateWarmupReply(bad,{plan:warmPlan,step,now}),/china_japan_candidate_/);
 }
});

test('candidate seal retains source timestamps and requires both independent lists plus the actual base last-page proof',()=>{
 const good=warmProof(),now=Date.parse(checkedAt);
 assert.equal(checkedJapanCandidateWarmupProof(good,warmPlan,now),good);
 for(const mutate of [v=>v.passed=false,v=>v.ingressSwitched=true,v=>v.postSwitchAcceptanceRequired=false,
  v=>v.base.list.complete=false,v=>v.base.list.sourceScopeComplete=false,v=>v.base.list.rows=23,
  v=>v.base.list.reads=0,v=>v.base.list.reads=9,v=>v.base.list.pageCount=4,v=>v.base.list.lastCursorSha256=null,
  v=>v.base.list.nextCursorSha256=null,v=>v.base.list.countSummary.observedAt=checkedAt,
  v=>v.combined.list.classificationPassed=false,v=>v.combined.list.pageCount=3,
  v=>v.combined.queryHash=JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH,v=>v.combined.ssr.mimeCategory='json',
  v=>v.combined.ssr.bytes=20*1024*1024+1,v=>v.combined.count.checkedAt='2026-12-14T09:29:59.000Z',
  v=>v.combined.list.ticket='do-not-export',v=>v.base.list.rows=98]){
  const bad=structuredClone(good);mutate(bad);
  assert.throws(()=>checkedJapanCandidateWarmupProof(bad,warmPlan,now),/china_japan_candidate_/);
 }
 assert.throws(()=>checkedJapanCandidateWarmupProof(good,warmPlan,Date.parse(observedAt)+1800000),/count_freshness/);
 const reordered=Object.fromEntries(Object.entries(good).reverse());
 reordered.base=Object.fromEntries(Object.entries(good.base).reverse());
 assert.equal(japanCandidateWarmupProofSha256(good),japanCandidateWarmupProofSha256(reordered));
 assert.notEqual(japanCandidateWarmupProofSha256(good),japanCandidateWarmupProofSha256({...good,passed:false}));
});

test('candidate warmup is sequential, repeats only pending count-only reads and keeps fresh authority around every RPC',async()=>{
 const h=harness(),proof=await runJapanCandidateWarmup(h.options);
 assert.deepEqual(h.calls,['start_combined','read_combined','read_combined','list_combined','start_base','read_base','list_base','seal']);
 assert.equal(h.guards(),2*h.calls.length);
 assert.deepEqual(h.events,h.calls.flatMap(step=>['authority',step,'authority']));
 assert.deepEqual(h.pauses,[JAPAN_CANDIDATE_WARMUP_POLL_MS]);
 assert.equal(proof.passed,true);assert.equal(proof.ingressSwitched,false);assert.equal(proof.postSwitchAcceptanceRequired,true);
 assert.equal(proof.base.count.countSummary.observedAt,observedAt);assert.equal(proof.combined.count.countSummary.observedAt,observedAt);
 for(const value of h.progress)assert.deepEqual(Object.keys(value).sort(),['elapsedMs','phase','state']);
 assert.equal(JSON.stringify(h.progress).includes(warmPlan.nonce),false);
});

test('missing tail, changed candidate, lost authority and inconsistent seal stop before switch without LIST retries',async()=>{
 for(const {at,mutate,code} of [
  {at:'list_base',mutate:v=>v.result.lastCursorSha256=null,code:/base_navigation/},
  {at:'read_combined',mutate:v=>v.candidateSha256='0'.repeat(64),code:/candidate_changed/},
  {at:'seal',mutate:v=>v.result.base.list.idsSha256='0'.repeat(64),code:/seal_observations/},
 ]){
  const h=harness({pendingCombined:0,mutate:(value,{step})=>{if(step===at)mutate(value);}});
  await assert.rejects(runJapanCandidateWarmup(h.options),code);
  assert.equal(h.calls.at(-1),at);assert.equal(h.calls.filter(x=>x==='list_base').length,at==='read_combined'?0:1);
 }
 for(const failGuardAt of [1,2]){
  const h=harness({failGuardAt});await assert.rejects(runJapanCandidateWarmup(h.options),/offline_authority_changed/);
  assert.equal(h.calls.length,failGuardAt===1?0:1);assert.equal(h.progress.length,0);
 }
});

test('a never-ready count has one finite deadline and poll cap, with no second SSR, LIST, source request or seal',async()=>{
 const h=harness({pendingCombined:Infinity});
 await assert.rejects(runJapanCandidateWarmup(h.options),/china_japan_candidate_(?:deadline|poll_limit)$/);
 assert.equal(h.calls.filter(x=>x==='start_combined').length,1);
 assert.equal(h.calls.filter(x=>x==='read_combined').length,JAPAN_CANDIDATE_WARMUP_BUDGET_MS/JAPAN_CANDIDATE_WARMUP_POLL_MS);
 assert.equal(h.calls.some(x=>x.startsWith('list_')||x.endsWith('_base')||x==='seal'),false);
 assert.equal(h.pauses.reduce((sum,n)=>sum+n,0),JAPAN_CANDIDATE_WARMUP_BUDGET_MS);
 const expired=harness({pendingCombined:Infinity}),pause=expired.options.pause;
 expired.options.pause=async()=>pause(JAPAN_CANDIDATE_WARMUP_BUDGET_MS);
 await assert.rejects(runJapanCandidateWarmup(expired.options),/china_japan_candidate_deadline$/);
 assert.deepEqual(expired.calls,['start_combined','read_combined']);
});

function nativeCount(lane,{pending=false}={}){
 const total=lane==='base'?98:71;
 return {ok:true,total:pending?null:total,countSummary:pending?null:summary(total),countIncomplete:pending,items:[],requestedQueryHash:warmQuery(lane)};
}
function nativeList(lane){
 const rows=lane==='base'?24:10,total=lane==='base'?98:71;
 const nextCursor='j1.2.0.2.'+'a'.repeat(64)+'.-';
 return {ok:true,page:1,pageSize:24,total,countSummary:summary(total),hasMore:true,nextCursor,
  partial:false,stale:false,interrupted:false,scanLimited:lane==='combined',sourceScopeComplete:true,reads:2,
  observedAt,items:Array.from({length:rows},(_,i)=>({id:'ajes-stats-'+i,market:'japan',drive:'awd',title:'offline card'})),
  sourceReceipts:[1,2].map(page=>({version:1,requestId:`11111111-1111-4111-8111-${String(page).padStart(12,'0')}`,
   queryHash:'b'.repeat(64),table:'stats',kind:'list',page,pageSize:48,startedAt:observedAt,finishedAt:observedAt,
   stage:'storage',supplierAttempted:false,outcome:'fresh'})),
  ...(lane==='base'?{japanNavigation:{total,pageCount:5,cursors:{2:nextCursor,5:'j5.7.0.5.'+'a'.repeat(64)+'.-.'+'f'.repeat(64)}}}:{})};
}
function hostNativeProjection(operation,cases){
 const source=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);out=[]
for row in v['cases']:
 try:
  if v['operation']=='count':value=m.japan_candidate_count(row['value'],v['transport'],row['lane'],v['checkedAt'])
  else:value=m.japan_candidate_list(row['value'],row['lane'],row['count'],v['checkedAt'])
  out.append({'accepted':True,'value':value})
 except (m.ReleaseError,KeyError,ValueError,TypeError,AttributeError):out.append({'accepted':False})
print(json.dumps(out))`;
 const result=spawnSync('python3',['-I','-B','-c',source,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
  {encoding:'utf8',input:JSON.stringify({operation,cases,checkedAt,transport}),timeout:20000,maxBuffer:64*1024});
 assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);
}

test('host count projection distinguishes exact readiness from strictly bound pending and rejects failures or private extras',()=>{
 const cases=[];
 for(const lane of ['combined','base']){
  const exact=nativeCount(lane),pending=nativeCount(lane,{pending:true});
  cases.push({lane,value:exact,accepted:true},{lane,value:pending,accepted:true,pending:true});
  for(const mutate of [v=>v.requestedQueryHash=warmQuery(lane==='base'?'combined':'base'),v=>v.ok=false,
   v=>v.items.push({id:'loaded-count-is-not-total'}),v=>v.countIncomplete=true,v=>v.total=true,v=>v.total=0,
   v=>v.countSummary.stale=true,v=>v.countSummary.upperBound=true,
   v=>v.countSummary.observedAt='2026-12-14T09:00:00.000Z',v=>v.countSummary.observedAt='2026-12-14T09:30:00.001Z',
   v=>v.countSummary.driveProof={},v=>v.sourceReceipt={},v=>v.reason='visitor_restricted',v=>v.rawSupplierBody='PRIVATE_SENTINEL']){
   const value=structuredClone(exact);mutate(value);cases.push({lane,value,accepted:false});
  }
  for(const mutate of [v=>v.countIncomplete=false,v=>v.countSummary=summary(71),v=>v.error='operation_failed',
   v=>v.reason='visitor_restricted',v=>v.requestedQueryHash='0'.repeat(64)]){
   const value=structuredClone(pending);mutate(value);cases.push({lane,value,accepted:false});
  }
 }
 const result=hostNativeProjection('count',cases);
 assert.deepEqual(result.map(row=>row.accepted),cases.map(row=>row.accepted));
 for(let i=0;i<cases.length;i++)if(cases[i].accepted){
  if(cases[i].pending)assert.equal(result[i].value,null);
  else assert.deepEqual(result[i].value,count(cases[i].lane==='combined'));
 }
 assert.equal(JSON.stringify(result).includes('PRIVATE_SENTINEL'),false);
});

test('host raw LIST projection requires fresh base source receipts and real navigation while allowing the combined scan-limited page',()=>{
 const cases=[];
 for(const lane of ['base','combined']){
  const good=nativeList(lane),scalar=count(lane==='combined');
  cases.push({lane,value:good,count:scalar,accepted:true});
  for(const mutate of [v=>v.ok=false,v=>v.partial=true,v=>v.stale=true,v=>v.interrupted=true,
   v=>v.page=2,v=>v.pageSize=48,v=>v.total=24,v=>v.countSummary.observedAt=checkedAt,
   v=>v.items[0].drive='fwd',v=>v.items[1].id=v.items[0].id,v=>v.items=[],
   v=>v.nextCursor=null,v=>v.reason='visitor_restricted',v=>v.error='visitor_restricted']){
   const value=structuredClone(good);mutate(value);cases.push({lane,value,count:scalar,accepted:false});
  }
  if(lane==='base')for(const mutate of [v=>v.scanLimited=true,v=>v.sourceScopeComplete=false,v=>v.items.pop(),
   v=>v.reads=0,v=>v.reads=9,v=>v.sourceReceipts.pop(),v=>v.sourceReceiptsLimited=true,
   v=>v.sourceReceipts[0].outcome='unavailable',v=>v.sourceReceipts[0].reason='visitor_restricted',
   v=>v.sourceReceipts[0].kind='count',v=>v.sourceReceipts[0].table='main',v=>v.sourceReceipts[0].pageSize=24,
   v=>v.sourceReceipts[0].page=0,v=>v.sourceReceipts[0].finishedAt='2026-12-14T09:19:59.000Z',
   v=>v.sourceReceipts[0].rawBody='PRIVATE_SENTINEL',v=>v.sourceReceipts[1].requestId=v.sourceReceipts[0].requestId,
   v=>delete v.japanNavigation,v=>v.japanNavigation.total=99,v=>v.japanNavigation.pageCount=4,
   v=>v.japanNavigation.cursors[2]='other',v=>v.japanNavigation.cursors[5]='j1.7.0.5.'+'a'.repeat(64)+'.-',
   v=>v.japanNavigation.cursors[5]=v.japanNavigation.cursors[5].replace('.0.5.','.0.4.')]){
   const value=structuredClone(good);mutate(value);cases.push({lane,value,count:scalar,accepted:false});
  }
 }
 const result=hostNativeProjection('list',cases);
 assert.deepEqual(result.map(row=>row.accepted),cases.map(row=>row.accepted));
 for(let i=0;i<cases.length;i++)if(cases[i].accepted){
  const projected=result[i].value;
  assert.equal(projected.rows,cases[i].lane==='base'?24:10);assert.equal(projected.complete,true);
  assert.equal(projected.queryHash,warmQuery(cases[i].lane));
  assert.equal(projected.pageCount,cases[i].lane==='base'?5:null);
  assert.equal(Object.hasOwn(projected,'items'),false);assert.equal(Object.hasOwn(projected,'sourceReceipts'),false);
 }
 assert.equal(JSON.stringify(result).includes('PRIVATE_SENTINEL'),false);
});

test('frozen or backward wall clocks cannot evade the finite count-only poll cap',async()=>{
 for(const backward of [false,true]){
  const h=harness({pendingCombined:Infinity});let ticks=0;
  h.options.pause=async ms=>{h.pauses.push(ms);};
  h.options.now=()=>Date.parse(checkedAt)-(backward?ticks++:0);
  await assert.rejects(runJapanCandidateWarmup(h.options),/china_japan_candidate_poll_limit$/);
  assert.equal(h.calls.filter(step=>step==='read_combined').length,JAPAN_CANDIDATE_WARMUP_MAX_POLLS);
  assert.equal(h.calls.filter(step=>step==='start_combined').length,1);
  assert.equal(h.calls.some(step=>step.startsWith('list_')||step.endsWith('_base')||step==='seal'),false);
 }
});

test('host and controller both reject incomplete sealed lists, absent tails, invalid SSR and wrong queries',()=>{
 const cases=[warmProof()];
 for(const mutate of [v=>v.base.list.complete=false,v=>v.base.list.lastCursorSha256=null,
  v=>v.base.list.pageCount=4,v=>v.base.list.sourceScopeComplete=false,v=>v.base.list.reads=9,
  v=>v.combined.list.classificationPassed=false,v=>v.combined.list.queryHash=JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH,
  v=>v.combined.queryHash=JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH,v=>v.combined.ssr.mimeCategory='json',
  v=>v.combined.ssr.httpStatus=503,v=>v.combined.ssr.rawBody='PRIVATE_SENTINEL',
  v=>v.combined.count.countSummary.stale=true,v=>v.postSwitchAcceptanceRequired=false]){
  const value=warmProof();mutate(value);cases.push(value);
 }
 const accepted=cases.map(value=>{
  try{return checkedJapanCandidateWarmupProof(value,warmPlan,Date.parse(checkedAt))===value;}catch{return false;}
 });
 assert.deepEqual(accepted,cases.map((_,i)=>i===0));
 const source=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin)
print(json.dumps([bool(m.japan_candidate_proof_fresh(row,v['plan'],v['candidateSha256'],v['checkedAt'])) for row in v['cases']]))`;
 const result=spawnSync('python3',['-I','-B','-c',source,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
  {encoding:'utf8',input:JSON.stringify({cases,plan:warmPlan,candidateSha256:warmBinding.candidateSha256,checkedAt}),timeout:20000,maxBuffer:16384});
 assert.equal(result.status,0,result.stderr||result.stdout);assert.deepEqual(JSON.parse(result.stdout),accepted);
});
