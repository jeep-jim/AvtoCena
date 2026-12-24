import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {JAPAN_COMBINED_QUERY,JAPAN_COMBINED_QUERY_HASH,japanCombinedCatalogUrl,japanCombinedCountApiUrl,japanCombinedListApiUrl,
 japanCombinedCountPassed,japanCombinedHeadingPassed,japanCombinedReportPassed,japanCombinedLive,japanDriveLiveLimits,
 japanDriveScalarCountApiUrl,japanDriveLiveAcceptancePassed} from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {japanCombinedUrlMatches,checkJapanCombinedCount,checkedJapanCombinedSearch,createJapanCombinedDelivery} from '../scripts/catalog-next/japan-drive-live.mjs';
import * as successor from '../scripts/catalog-next/japan-national-successor-scope.mjs';
import {driveLive} from './helpers/japan-drive-page-fill-europe-fixture.mjs';

// Synthetic protocol examples only. Never contact a host or produce live evidence.
const checkedAt='2026-12-14T02:30:00.000Z',observedAt='2026-12-14T02:29:00.000Z';
const summary={total:127,observedAt,stale:false,upperBound:false};
const transport={httpStatus:200,mimeCategory:'json',bodySha256:'a'.repeat(64)};
const count=()=>({url:japanCombinedCountApiUrl(),...transport,checkedAt,total:127,countIncomplete:false,itemRows:0,
 countSummary:{...summary},probes:1,requestedQueryHash:JAPAN_COMBINED_QUERY_HASH});
const heading=rows=>({countStatus:'exact',countLabel:'127',sourceTotal:null,marketTotal:'127',countProof:null,countQueryHash:null,
 countObservedAt:observedAt,countLoadedRows:rows});
function fixture(){
 const first={url:japanCombinedListApiUrl(),rows:10,idsSha256:'b'.repeat(64),total:127,countSummary:{...summary},hasMore:true,
  nextCursorSha256:'c'.repeat(64),queryPreserved:true,classificationPassed:true};
 return {version:1,kind:'japan-combined-count-live-v1',passed:true,query:{...JAPAN_COMBINED_QUERY},queryHash:JAPAN_COMBINED_QUERY_HASH,count:count(),first,
  browser:[390,1280].map(width=>({width,rows:10,idsSha256:first.idsSha256,queryPreserved:true,filterStatePassed:true,noSanctions:true,
   knownPowerRows:8,unknownPowerRows:2,...heading(10)})),
  continuation:{required:true,clicked:true,firstRows:10,apiPage:2,apiRows:17,rows:27,uniqueIds:27,firstIdsSha256:first.idsSha256,
   apiIdsSha256:'d'.repeat(64),idsSha256:'e'.repeat(64),queryPreserved:true,cursorMatched:true,total:127,countSummary:{...summary},...heading(27)},
  delivery:{polls:2,pending:1,transientFailures:0,heldMs:0,ready:true,statusReads:[{ms:1,status:202},{ms:2,status:200}]},checkedAt};
}
const report={nationalCount:{total:104293},checkedAt},binding={startedAt:'2026-12-14T02:00:00.000Z'};
const currentBinding={runtimeSha:successor.JAPAN_NATIONAL_RUNTIME,nonce:'a'.repeat(32),generationManifestSha256:'b'.repeat(64),
 oracleSha256:'c'.repeat(64),startedAt:binding.startedAt,finishedAt:checkedAt};
const currentPlan={...successor.JAPAN_NATIONAL_RETAINED_SERVING_PLAN,...currentBinding,
 ...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,successor.JAPAN_NATIONAL_EXACT_SOURCE_PROOF[key]])),
 runtimeFiles:successor.JAPAN_NATIONAL_CODE_PATHS,pricingToServingFiles:successor.JAPAN_NATIONAL_PRICING_FILES,
 pricingToServingDiffSha256:successor.JAPAN_NATIONAL_PRICING_DIFF,codeScope:'catalog-japan-stability-v1',acceptancePolicy:'japan-functional-observed-timing-v1'};
function currentFixture(){
 const value=driveLive(),total=104293,lastPage=4346,lastCursorSha256='9'.repeat(64);
 const summary={total,observedAt,stale:false,upperBound:false};
 const dom=rows=>({countStatus:'exact',countLabel:'104 293',sourceTotal:null,marketTotal:String(total),countProof:null,
  countQueryHash:null,countObservedAt:observedAt,countLoadedRows:rows,iconRows:rows,lastPage,lastCursorSha256});
 Object.assign(value,{release:currentBinding.runtimeSha,checkedAt,elapsedMs:180000,apiRequests:15,combined:fixture(),
  nationalCount:{url:japanDriveScalarCountApiUrl(),...transport,checkedAt,total,countIncomplete:false,itemRows:0,countSummary:summary,probes:1},
  nationalDelivery:{polls:3,pending:1,transientFailures:1,heldMs:0,ready:true,statusReads:[{ms:1,status:202},{ms:120000,status:504},{ms:1,status:200}]},
  lastPageCheck:{visited:true,noMore:true,rows:13,uniqueRows:13,disjoint:true,idsSha256:'8'.repeat(64),...dom(13)}});
 Object.assign(value.queries[0],{total,countSummary:{...summary},lastCursorSha256});
 for(const row of value.browserObservations)if(row.drive==='awd')Object.assign(row,dom(24));
 Object.assign(value.continuation,{total,countSummary:{...summary},...dom(48)});
 return value;
}
function hostPredicates(counts,proofs=[],reports=[]){
 const source=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin)
print(json.dumps({'counts':[bool(m.japan_combined_count_passed(x)) for x in v['counts']],
 'proofs':[bool(m.japan_combined_report_passed(x,v['report'])) for x in v['proofs']],
 'reports':[bool(m.japan_drive_live_passed(x,v['plan'],v['oracle'])) for x in v['reports']]}))`;
 const result=spawnSync('python3',['-I','-B','-c',source,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
  {encoding:'utf8',input:JSON.stringify({counts,proofs,reports,report,plan:currentPlan,oracle:currentBinding.oracleSha256}),timeout:20000,maxBuffer:16384});
 assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);
}
test('combined URL is the exact user selection, preserving all filters and city on continuation',()=>{
 assert.equal(japanCombinedUrlMatches(japanCombinedCatalogUrl()),true);
 assert.equal(japanCombinedUrlMatches(japanCombinedCatalogUrl()+'&page=2&after=cursor',{page:2,after:'cursor'}),true);
 for(const url of [japanCombinedCatalogUrl().replace('powerTo=160','powerTo=161'),japanCombinedCatalogUrl().replace('hideSanctioned=1','hideSanctioned=0'),
  japanCombinedCatalogUrl().replace('drive=awd','drive=fwd'),japanCombinedCatalogUrl()+'&powerTo=160',japanCombinedCatalogUrl()+'&page=2',
  japanCombinedCatalogUrl()+'&after=cursor',japanCombinedCatalogUrl()+'&make=BMW',japanCombinedCatalogUrl()+'#x',japanCombinedCatalogUrl().replace('avtocena.com','invalid.example')])
  assert.equal(japanCombinedUrlMatches(url),false,url);
});
test('exact same-query count rejects pending, wrong-query, stale, upper-bound and loaded-card substitutes',()=>{
 const cases=[count()];
 assert.equal(japanCombinedCountPassed(count()),true);
 for(const change of [v=>v.total=null,v=>v.total=0,v=>v.total=10,v=>v.countIncomplete=true,v=>v.itemRows=10,v=>v.probes=2,
  v=>v.requestedQueryHash='f'.repeat(64),v=>v.countSummary.stale=true,v=>v.countSummary.upperBound=true,
  v=>v.countSummary.observedAt='2026-12-14T01:59:59.000Z',v=>v.countSummary.observedAt='2026-12-14T02:31:00.000Z',
  v=>v.countSummary.driveProof={},v=>v.private='forbidden',v=>v.url=v.url.replace('hideSanctioned=1','hideSanctioned=0')]){
  const bad=count();change(bad);cases.push(bad);assert.equal(japanCombinedCountPassed(bad),false);
 }
 assert.deepEqual(hostPredicates(cases).counts,cases.map((_,i)=>i===0));
 assert.equal(japanCombinedHeadingPassed(heading(10),count(),10),true);
 assert.equal(japanCombinedHeadingPassed({...heading(10),marketTotal:'10'},count(),10),false);
});
test('short pages need an independent exact total and real disjoint continuation; every required observation is binding',()=>{
 const cases=[fixture()];
 assert.equal(japanCombinedReportPassed(fixture(),report,binding),true);
 const mutations=[v=>delete v.count,v=>v.count.requestedQueryHash='f'.repeat(64),v=>v.query.powerTo='161',v=>v.queryHash='f'.repeat(64),
  v=>v.first.total=null,v=>v.first.idsSha256='',v=>v.first.classificationPassed=false,v=>v.first.queryPreserved=false,
  v=>v.first.hasMore=false,v=>v.browser.pop(),v=>v.browser[0].noSanctions=false,v=>v.browser[1].filterStatePassed=false,
  v=>v.browser[0].unknownPowerRows++,v=>v.browser[1].idsSha256='f'.repeat(64),v=>v.browser[0].countStatus='partial',
  v=>v.browser[0].countObservedAt=checkedAt,v=>delete v.continuation,v=>v.continuation.clicked=false,
  v=>v.continuation.uniqueIds--,v=>v.continuation.firstIdsSha256='f'.repeat(64),v=>v.continuation.cursorMatched=false,
  v=>v.continuation.total=null,v=>v.continuation.queryPreserved=false,v=>v.delivery.ready=false,v=>v.delivery.polls=11,
  v=>v.delivery.statusReads[0].status=200,v=>v.delivery.statusReads[1].status=202,v=>v.checkedAt='2026-12-14T02:28:00.000Z'];
 for(const mutate of mutations){const bad=fixture();mutate(bad);cases.push(bad);assert.equal(japanCombinedReportPassed(bad,report,binding),false);}
 assert.equal(japanCombinedReportPassed(null,report,binding),false);
 const small=fixture();small.count.total=small.count.countSummary.total=small.first.total=small.first.countSummary.total=10;
 small.first.hasMore=false;small.first.nextCursorSha256=null;small.continuation={required:false,reason:'complete-first-page'};
 for(const row of small.browser){row.marketTotal=row.countLabel='10';}
 assert.equal(japanCombinedReportPassed(small,report,binding),true);
 cases.push(null,small);assert.deepEqual(hostPredicates([],cases).proofs,cases.map((_,i)=>i===0||i===cases.length-1));
});
test('COUNT is read once after real heading readiness and filtered LIST cannot replace it',async()=>{
 let reads=0;const current=new Date().toISOString(),value={ok:true,items:[],total:127,countIncomplete:false,
  countSummary:{...summary,observedAt:current},requestedQueryHash:JAPAN_COMBINED_QUERY_HASH};
 const accepted=await checkJapanCombinedCount(async(url,verify)=>{reads++;assert.equal(url,japanCombinedCountApiUrl());return verify(value,transport);},
  {total:'127',observedAt:current});assert.equal(reads,1);assert.equal(accepted.total,127);
 await assert.rejects(checkJapanCombinedCount(async(url,verify)=>{reads++;return verify({...value,total:null,countIncomplete:true,countSummary:null},transport);},
  {total:'127',observedAt:current}),/combined_api/);assert.equal(reads,2);
 const list={ok:true,page:1,pageSize:24,total:127,countSummary:{...summary},hasMore:true,nextCursor:'j2-bound',partial:false,stale:false,interrupted:false,scanLimited:true,
  items:Array.from({length:10},(_,i)=>({id:'ajes-stats-'+i,market:'japan',drive:'awd'}))};
 assert.equal(checkedJapanCombinedSearch(list,count()),list);
 for(const mutate of [v=>v.total=null,v=>v.countSummary=null,v=>v.items[0].drive='fwd',v=>v.items[1].id=v.items[0].id,v=>v.nextCursor=null,v=>v.stale=true]){
  const bad=structuredClone(list);mutate(bad);assert.throws(()=>checkedJapanCombinedSearch(bad,count()),/combined_/);
 }
});
test('transient recovery keeps host/controller parity and cannot replace any count, DOM or continuation proof',()=>{
 const recovered=fixture();
 recovered.delivery={polls:3,pending:1,transientFailures:1,heldMs:0,ready:true,
  statusReads:[{ms:1,status:202},{ms:120000,status:504},{ms:1,status:200}]};
 assert.equal(japanCombinedReportPassed(recovered,report,binding),true);
 const cases=[recovered];
 for(const mutate of [v=>v.delivery.transientFailures=0,v=>v.delivery.pending=2,v=>v.delivery.ready=false,
  v=>v.delivery.statusReads[2].status=504,v=>v.delivery.statusReads[1].status=404,v=>v.delivery.statusReads[1].ms=450000,
  v=>v.delivery.heldMs=450001,v=>delete v.delivery.transientFailures,
  v=>v.count.total=null,v=>v.count.countSummary.stale=true,v=>v.query.powerTo='161',v=>v.browser[0].countStatus='pending',
  v=>v.browser[1].marketTotal='10',v=>v.continuation.clicked=false,v=>v.continuation.cursorMatched=false]){
  const bad=structuredClone(recovered);mutate(bad);cases.push(bad);assert.equal(japanCombinedReportPassed(bad,report,binding),false);
 }
 assert.deepEqual(hostPredicates([],cases).proofs,cases.map((_,i)=>i===0));
});
test('current c878 whole-report acceptance binds recovered national delivery to the nonce, exact heading, tail and combined proof',()=>{
 const good=currentFixture(),cases=[good];
 assert.equal(japanDriveLiveAcceptancePassed(good,currentBinding),true);
 for(const mutate of [v=>delete v.nationalDelivery,v=>delete v.nationalDelivery.transientFailures,
  v=>v.nationalDelivery.ready=false,v=>v.nationalDelivery.statusReads[2].status=504,v=>v.nationalDelivery.transientFailures=0,
  v=>v.nonce='f'.repeat(32),v=>v.generationManifestSha256='f'.repeat(64),v=>v.oracleSha256='f'.repeat(64),
  v=>v.queries[0].url=v.queries[0].url.replace('awd','fwd'),v=>v.browserObservations[0].marketTotal='24',
  v=>v.lastPageCheck.visited=false,v=>v.continuation.cursorMatched=false,v=>v.combined.count.requestedQueryHash='f'.repeat(64),
  v=>v.combined.continuation.clicked=false,v=>v.combined.delivery.statusReads[1].status=504]){
  const bad=structuredClone(good);mutate(bad);cases.push(bad);
 }
 const expected=cases.map((_,i)=>i===0);
 assert.deepEqual(cases.map(value=>japanDriveLiveAcceptancePassed(value,currentBinding)),expected);
 assert.deepEqual(hostPredicates([],[],cases).reports,expected);
});
test('historic e0f national keeps its limits and cannot use the new combined ticket capability',()=>{
 const previous='e0f2adac391f7ef09c0fb468a051154cfaf75671';
 assert.equal(japanCombinedLive(previous),false);assert.deepEqual(japanDriveLiveLimits(previous),{api:20,site:240,elapsedMs:580000});
 assert.throws(()=>createJapanCombinedDelivery({runtimeSha:previous}),/combined_runtime/);
});

import {combinedNextResponse} from '../scripts/catalog-next/japan-drive-live.mjs';
test('combined continuation retries one real client timeout only, preserving the cursor and all HTTP failures',async()=>{
 async function run({delay=90000,allowed=true,reply=null,changed=false,again=false}={}){
  let clock=0,clicks=0;
  const href=japanCombinedCatalogUrl()+'&page=2&after=cursor';
  const more={click:()=>{clicks++;},getAttribute:key=>key==='aria-busy'?'false':href};
  const page={locator:()=>({first:()=>({waitFor:async()=>{}})}),waitForRequest:async match=>{
   const index=clicks;const req={url:()=>new URL(japanCombinedListApiUrl().replace('page=1','page=2')+'&after=cursor'+(changed&&index?'&other=1':''),'https://avtocena.com').href,
    method:()=>'GET',redirectedFrom:()=>null,failure:()=>({errorText:'net::ERR_ABORTED'}),
    response:async()=>{clock+=delay;return clicks===1||again?reply:'ok';}};
   assert.ok(match(req));return req;
  }};
  try{return [await combinedNextResponse({page,more,cursor:'cursor',deadline:300000,canRetry:()=>allowed,now:()=>clock}),clicks];}
  catch(error){return [error.message,clicks];}
 }
 assert.deepEqual(await run(),['ok',2]);
 for(const reply of [403,429,503,200])assert.deepEqual(await run({reply}),[reply,1]);
 for(const input of [{allowed:false},{delay:2000}])assert.deepEqual(await run(input),['japan_drive_live_combined_continuation_transport',1]);
 assert.deepEqual(await run({again:true}),['japan_drive_live_combined_continuation_transport',2]);
 assert.deepEqual(await run({changed:true}),['japan_drive_live_combined_continuation_request',2]);
});
