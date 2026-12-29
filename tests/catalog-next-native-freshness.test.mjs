import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema.ts';
import {europeObservationSwitches,aleadoObservationSwitches,createNativeFreshnessReader,createNativeFreshnessReadGuard,NATIVE_MARKETS,HEALTH_STORAGE} from '../scripts/catalog-next/native-freshness-readonly.mjs';
import {assessNativeFreshness,assessAleadoFreshness,assessJapanDetailFreshness,nativeFreshnessReport,nativeFreshnessSummary,NATIVE_HEALTH_WORKFLOWS} from '../scripts/catalog-next/native-freshness.mjs';
import {observeNativeFreshness,readNativeWorkflowHealth,verifyNativeFreshnessInvocation,verifyNativeFreshnessCheckout,
  HEALTH_SCHEDULE,HEALTH_MARKER,HEALTH_OPERATION} from '../scripts/catalog-next/native-freshness-entry.mjs';
import {DETAIL_REFRESH,parseDetailRefreshCheckpoint} from '../scripts/catalog-next/japan-cached-detail-refresh.mjs';
import {PARSER_GENERATION_FILES} from '../scripts/catalog-next/parser-market-scope.mjs';
import {georgiaSourceDescriptor} from '../scripts/catalog-next/georgia-generation.mjs';

const NOW=Date.parse('2026-12-14T14:00:00.000Z'),HOUR=3600000,DAY=24*HOUR,SHA='a'.repeat(40);
const iso=value=>new Date(value).toISOString(),hash=value=>createHash('sha256').update(value).digest('hex');
const ordered=value=>Array.isArray(value)?value.map(ordered):value&&typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
const bytes=value=>Buffer.from(JSON.stringify(ordered(value)));
const absent=()=>({found:false,etag:null,sha256:null,value:null});
const observation=value=>({found:true,etag:'"'+hash(bytes(value))+'"',sha256:hash(bytes(value)),value});
const owner={runId:'101',attempt:'1',revision:SHA};
function controls(){const value=defaultCollectionControls();
  for(const id of ['encar_feed','ajes_japan_feed','aleado_japan_feed','mobilede_feed'])value.sources[id]={enabled:true,enabledAt:null,disabledAt:null,changedBy:null};
  return value;
}
function workflow(market,extra={}){return {path:'.github/workflows/'+NATIVE_HEALTH_WORKFLOWS[market].file,state:'active',
  lastScheduledAt:iso(NOW-10*60000),latestRun:{id:'123',status:'completed',conclusion:'success',event:'schedule',startedAt:iso(NOW-10*60000)},activeRuns:[],...extra};}
function snapshot(market,observed=NOW-HOUR){
  const current={generationId:`gen_${market}_101_1`,manifestSha256:'b'.repeat(64),sourceObservedAt:iso(observed),pricingAsOf:iso(NOW-60000),
    sourceRoot:`catalog/market-rebuild/v1/${market}/runs/101/1/source/`};
  return {accepted:observation({version:1,kind:market+'-accepted-v1',market,revision:1,acceptedAt:iso(NOW-60000),
    publicationNonce:'c'.repeat(32),current,rollback:null}),intent:absent(),lease:absent()};
}
function chinaSnapshot(observed=NOW-HOUR){
  const nonce='c'.repeat(32),acceptedAt=iso(NOW-60000);
  const current={market:'china',generationId:'gen_china_101_1',owner,receiptSha256:'b'.repeat(64),sourceDescriptorSha256:'d'.repeat(64),
    generationManifestSha256:'e'.repeat(64),sourceCursor:100,sourceObservedAt:iso(observed),runtimeSha:SHA,
    pricingRuntimeSha:'f'.repeat(40),imageId:'sha256:'+'1'.repeat(64)};
  const receipt={version:1,kind:'china-host-acceptance-v1',release:current.runtimeSha,pricingRuntimeSha:current.pricingRuntimeSha,
    generationId:current.generationId,generationManifestSha256:current.generationManifestSha256,privateGenerationReceiptSha256:current.receiptSha256,
    sourceDescriptorSha256:current.sourceDescriptorSha256,imageId:current.imageId,sourceCursor:current.sourceCursor,
    sourceObservedAt:current.sourceObservedAt,nonce,acceptedAt,retainedContainerId:'2'.repeat(64),
    browser:{release:current.runtimeSha,nonce,passed:true,functionalPassed:true,speedPassed:true,reportSha256:'3'.repeat(64),
      speedReportSha256:'4'.repeat(64),detailsReportSha256:'5'.repeat(64)}};
  const raw=Buffer.from(JSON.stringify(receipt));
  current.proof={kind:'china-accepted-proof-v1',hostReceiptBase64:raw.toString('base64'),hostReceiptSha256:hash(raw)};
  return {accepted:observation({version:1,kind:'china-accepted-state-v1',market:'china',revision:1,current,rollback:null,pending:null,
    commit:{nonce,intentSha256:'6'.repeat(64),previousETag:null,previousStateSha256:null,acceptedAt}}),intent:absent(),lease:absent()};
}
function assess(market='korea',options={}){return assessNativeFreshness({market,snapshot:snapshot(market),controls:controls(),policy:{},
  workflow:workflow(market),georgiaMode:'provider-preserving',now:NOW,...options});}
function checkpoint(extra={}){return {version:1,kind:DETAIL_REFRESH.kind,policyHash:hash(JSON.stringify(DETAIL_REFRESH)),
  initializedAt:iso(NOW-DAY),cycleStartedAt:iso(NOW-HOUR),cycleCompletedAt:iso(NOW-30*60000),nextCursor:null,listingDone:true,pending:[],
  cycleCounts:Object.fromEntries(['listed','examined','invalid','missing','expired','fresh','notDue','due','freshReadback','unconfirmed'].map(key=>[key,0])),
  oldestMissedObservedAt:null,holder:null,daily:{date:iso(NOW).slice(0,10),siteAttempts:0},...extra};}

test('native elapsed cadence uses source time; a new acceptance or repricing cannot freshen old data',()=>{
  const old=snapshot('korea',NOW-50*HOUR),result=assess('korea',{snapshot:old});
  assert.equal(result.status,'overdue');assert.equal(result.failure,true);
  assert.equal(result.source.dueAt,iso(NOW-2*HOUR));assert.equal(result.accepted.acceptedAt,iso(NOW-60000));
  for(const market of ['korea','uae','europe','green','georgia']){
    const age=market==='green'?71:market==='europe'?23:47;
    const result=assess(market,{snapshot:snapshot(market,NOW-age*HOUR),coverage:market==='georgia'?{marketCoverageComplete:true,providers:[]}:undefined});
    assert.equal(result.status,'not_due',market);assert.equal(result.failure,false);
  }
});
test('Europe monitors the daily photo window independently, including failed and active runs',()=>{
  const within=assess('europe',{snapshot:snapshot('europe',NOW-23*HOUR)});
  assert.deepEqual(within.gallery,{due:false,reason:'not_due',dueAt:iso(NOW+HOUR),overdueMs:0});
  const due=snapshot('europe',NOW-DAY-60000),open=assess('europe',{snapshot:due});
  assert.equal(open.reason,'awaiting_europe_gallery_cycle');
  assert.equal(open.status,'due');assert.equal(open.failure,false);
  const failed=workflow('europe',{latestRun:{status:'completed',conclusion:'failure',startedAt:iso(NOW-30000)}});
  const overdue=assess('europe',{snapshot:due,workflow:failed});
  assert.equal(overdue.reason,'europe_gallery_past_due');assert.equal(overdue.failure,true);
  assert.equal(overdue.source.due,false);assert.equal(overdue.source.dueAt,iso(NOW+DAY-60000));
  assert.equal(overdue.gallery.dueAt,iso(NOW-60000));
  const late=snapshot('europe',NOW-47*HOUR);
  assert.equal(assess('europe',{snapshot:late}).reason,'europe_gallery_past_due');
  late.lease=observation({status:'held',expiresAt:iso(NOW+60000)});
  const busy=assess('europe',{snapshot:late});
  assert.equal(busy.status,'busy');assert.equal(busy.gallery.due,true);assert.equal(busy.failure,false);
  const both=assess('europe',{snapshot:snapshot('europe',NOW-50*HOUR)});
  assert.equal(both.reason,'accepted_source_past_due');
  assert.match(nativeFreshnessSummary(nativeFreshnessReport([overdue],{checkedAt:iso(NOW)})),/Europe photo snapshot window: due/);
});

test('the existing trigger interval permits a normal due cycle to start',()=>{
  const result=assess('korea',{snapshot:snapshot('korea',NOW-48*HOUR-60000)});
  assert.equal(result.status,'due');assert.equal(result.failure,false);
});
test('China follows the native 21:00 Krasnoyarsk window, not a replacement 24-hour age rule',()=>{
  const source=NOW-DAY+5*60000,state={webHealthy:true,generationId:'gen_china_101_1',sourceObservedAt:iso(source),runtimeSha:SHA,manifestSha256:'e'.repeat(64),rows:10,dueAtMs:NOW};
  assert.equal(assess('china',{snapshot:chinaSnapshot()}).status,'unknown');
  const result=assess('china',{snapshot:state});
  assert.equal(result.status,'due');assert.equal(result.source.dueAt,iso(NOW));
  assert.ok(result.source.ageMs<DAY);
  assert.equal(assess('china',{snapshot:state,now:NOW-30000}).status,'not_due');
  const unavailable=assess('china',{snapshot:{...state,webHealthy:false}});
  assert.equal(unavailable.reason,'web_health_unconfirmed');
  assert.equal(unavailable.accepted.generationId,state.generationId);
  const late=assess('china',{snapshot:state,now:NOW-30000,workflow:workflow('china',{lastScheduledAt:iso(NOW-7*HOUR)})});
  assert.equal(late.status,'schedule_missing');
  assert.match(nativeFreshnessSummary(nativeFreshnessReport([late],{checkedAt:iso(NOW)})),/china .*within_interval .*schedule_missing/);
});
test('a failed ordinary run after due is actionable; an older failure is not a fresh failure',()=>{
  const failed=workflow('korea',{latestRun:{id:'123',status:'completed',conclusion:'failure',event:'schedule',startedAt:iso(NOW-30000)}});
  assert.equal(assess('korea',{snapshot:snapshot('korea',NOW-48*HOUR-60000),workflow:failed}).status,'overdue');
  assert.equal(assess('korea',{workflow:failed}).status,'not_due');
});
test('owner switches and explicit workflow pauses stay paused without pretending data is current',()=>{
  const value=controls();value.sources.encar_feed.enabled=false;
  const result=assess('korea',{snapshot:snapshot('korea',NOW-10*DAY),controls:value});
  assert.equal(result.status,'paused');assert.equal(result.failure,false);
  assert.equal(assess('korea',{policy:{pausedMarkets:{korea:true}}}).status,'paused');
  assert.equal(assess('korea',{workflow:workflow('korea',{state:'disabled_manually'})}).status,'paused');
  assert.equal(assess('korea',{workflow:workflow('korea',{state:'disabled_inactivity'})}).status,'blocked');
  assert.equal(assess('green',{policy:{pausedMarkets:{japan:true}}}).status,'not_due');
  const independent=controls();
  independent.markets.japan.enabled=false;
  assert.equal(assess('green',{controls:independent}).status,'not_due');
  independent.markets.japan.enabled=true;
  independent.markets.green.enabled=false;
  assert.equal(assess('green',{controls:independent}).status,'paused');
});
test('a stable prepared intent with no live lease is reconciliation pending; a held lease only proves a busy lane',()=>{
  const state=snapshot('korea');state.intent=observation({status:'prepared',preparedAt:iso(NOW-60000)});
  assert.equal(assess('korea',{snapshot:state}).status,'reconciliation_pending');
  state.lease=observation({status:'held',expiresAt:iso(NOW+5*60000)});
  const busy=assess('korea',{snapshot:state});assert.equal(busy.status,'busy');assert.equal(busy.failure,false);
  state.lease.value.expiresAt=iso(NOW-1);assert.equal(assess('korea',{snapshot:state}).failure,true);
});
test('a continuously held lease cannot hide data or a publication older than the native work window',()=>{
  const state=snapshot('korea',NOW-3*DAY);state.lease=observation({status:'held',expiresAt:iso(NOW+5*60000)});
  assert.equal(assess('korea',{snapshot:state}).status,'overdue');
  state.intent=observation({status:'prepared',preparedAt:iso(NOW-8*HOUR)});
  assert.equal(assess('korea',{snapshot:state}).status,'reconciliation_pending');
});
test('missing schedule, missing accepted state, unknown read and future source time remain distinct',()=>{
  assert.equal(assess('korea',{workflow:workflow('korea',{lastScheduledAt:iso(NOW-3*HOUR)})}).status,'schedule_missing');
  assert.equal(assess('korea',{snapshot:{accepted:absent(),intent:absent(),lease:absent()}}).status,'uninitialized');
  assert.equal(assess('korea',{snapshot:undefined}).status,'unknown');
  assert.equal(assess('korea',{snapshot:snapshot('korea',NOW+1)}).status,'unknown');
  const result=assess('korea',{workflow:null});assert.equal(result.observationComplete,false);
  assert.equal(nativeFreshnessReport([result],{}).exitCode,2);
});
test('Georgia coverage preserves the old or unknown MyAuto clock separately from fresh AutoPapa',()=>{
  const coverage={mode:'provider_preserving',marketCoverageComplete:false,providers:[
    {sourceId:'autopapa_georgia_open',status:'captured_complete',sourceObservedAt:iso(NOW-HOUR),sourceCount:3},
    {sourceId:'myauto_georgia_list',status:'retained_previous',sourceObservedAt:null,sourceCount:5}]};
  const result=assess('georgia',{coverage});assert.equal(result.status,'not_due');
  assert.equal(result.sourceCoverage.providers[1].sourceObservedAt,null);assert.equal(result.sourceCoverage.marketCoverageComplete,false);
  assert.equal(result.sourceCoverage.providers[1].freshness,'unknown');assert.equal(result.observationComplete,false);
  const summary=nativeFreshnessSummary(nativeFreshnessReport([result],{checkedAt:iso(NOW)}));
  assert.match(summary,/\| partial \|/);assert.equal(assess('georgia').status,'unknown');
  assert.match(summary,/myauto_georgia_list.*unknown/);
  coverage.providers[1].sourceObservedAt=iso(NOW-10*DAY);
  assert.equal(assess('georgia',{coverage}).reason,'individual_source_coverage_past_due');
  const paused=controls();paused.sources.myauto_georgia_list.enabled=false;
  const pausedResult=assess('georgia',{coverage,controls:paused});
  assert.equal(pausedResult.failure,false);assert.equal(pausedResult.sourceCoverage.providers[1].freshness,'paused');
});
test('Japan checkpoint status never establishes LIST or COUNT freshness',()=>{
  const input={controls:controls(),workflow:workflow('japan'),now:NOW};
  const complete=assessJapanDetailFreshness({...input,checkpoint:checkpoint()});
  assert.equal(complete.status,'not_due');assert.equal(complete.listCountFreshness,'not_observed');
  assert.equal(complete.currentDetailFreshness,'not_observed');assert.equal(complete.fullCatalogCoverageClaimed,false);
  assert.equal(assessJapanDetailFreshness({...input,checkpoint:null}).status,'uninitialized');
  assert.equal(assessJapanDetailFreshness({...input,checkpoint:undefined}).status,'unknown');
  const overdue=checkpoint({cycleStartedAt:iso(NOW-2*DAY),cycleCompletedAt:null,listingDone:false});
  assert.equal(assessJapanDetailFreshness({...input,checkpoint:overdue}).status,'overdue');
});
test('a completed Japan sweep keeps archive and unconfirmed history without claiming current detail freshness',()=>{
  for(const history of [{expired:1},{due:1,unconfirmed:1},{expired:1,due:1,unconfirmed:1},{invalid:1}]){
    const saved=checkpoint();Object.assign(saved.cycleCounts,{listed:2,examined:2},history);
    saved.oldestMissedObservedAt=history.expired?iso(NOW-8*DAY):history.unconfirmed?iso(NOW-6.5*DAY):null;
    const canonical=parseDetailRefreshCheckpoint(bytes(saved));
    const result=assessJapanDetailFreshness({checkpoint:canonical,controls:controls(),workflow:workflow('japan'),now:NOW});
    assert.equal(result.status,'not_due');assert.equal(result.reason,'daily_sweep_completed');assert.equal(result.failure,false);
    assert.deepEqual(result.sweep.history.counts,saved.cycleCounts);
    assert.equal(result.sweep.history.oldestMissedObservedAt,saved.oldestMissedObservedAt);
    assert.equal(result.sweep.history.oldestMissedAgeMs,saved.oldestMissedObservedAt===null?null:NOW-Date.parse(saved.oldestMissedObservedAt));
    assert.equal(result.sweep.oldestMissedObservedAt,undefined);assert.equal(result.sweep.coverageComplete,false);
    assert.equal(result.currentDetailFreshness,'not_observed');assert.equal(result.listCountFreshness,'not_observed');
    assert.equal(result.fullCatalogCoverageClaimed,false);assert.equal(result.source,undefined);
    assert.deepEqual(canonical,saved);
    const summary=nativeFreshnessSummary(nativeFreshnessReport([result],{checkedAt:iso(NOW)}));
    assert.match(summary,new RegExp(`${saved.cycleCounts.expired} expired archive records; ${saved.cycleCounts.unconfirmed} unconfirmed attempts`));
    assert.match(summary,/cumulative observations, not current detail readbacks/);
    assert.match(summary,/Current detail freshness is not observed/);
  }
});
test('Japan archive history cannot hide missing schedules, unfinished sweeps or unknown pending ages',()=>{
  const saved=checkpoint({cycleStartedAt:iso(NOW-2*DAY),cycleCompletedAt:null,listingDone:false,
    pending:[DETAIL_REFRESH.detailPrefix+'pending.json'],oldestMissedObservedAt:iso(NOW-8*DAY)});
  Object.assign(saved.cycleCounts,{listed:3,examined:2,expired:1,due:1,unconfirmed:1});
  const input={checkpoint:parseDetailRefreshCheckpoint(bytes(saved)),controls:controls(),workflow:workflow('japan'),now:NOW};
  const unfinished=assessJapanDetailFreshness(input);
  assert.equal(unfinished.status,'overdue');assert.equal(unfinished.reason,'daily_sweep_unfinished');assert.equal(unfinished.failure,true);
  assert.equal(unfinished.sweep.pendingInCurrentPage,1);assert.equal(unfinished.sweep.moreInventoryPages,true);
  assert.equal(unfinished.sweep.unreadBacklogAge,'unknown');assert.equal(unfinished.sweep.coverageComplete,false);
  const missing=assessJapanDetailFreshness({...input,workflow:workflow('japan',{lastScheduledAt:iso(NOW-3*HOUR)})});
  assert.equal(missing.status,'schedule_missing');assert.equal(missing.failure,true);
  assert.equal(missing.scheduleMissing,true);
  assert.equal(missing.sweep.overdue,true);
  const summary=nativeFreshnessSummary(nativeFreshnessReport([missing],{checkedAt:iso(NOW)}));
  assert.match(summary,/Missing scheduled triggers: japan/);
  assert.match(summary,/Japan detail sweep overdue: yes/);
  const bounded=assessJapanDetailFreshness({...input,checkpoint:{...input.checkpoint,cycleStartedAt:iso(NOW-HOUR)}});
  assert.equal(bounded.scheduleMissing,false);
  assert.equal(bounded.sweep.overdue,false);
  assert.equal(bounded.status,'due');assert.equal(bounded.sweep.unreadBacklogAge,'unknown');
  const oldComplete=assessJapanDetailFreshness({...input,checkpoint:checkpoint({cycleStartedAt:iso(NOW-2*DAY),cycleCompletedAt:iso(NOW-26*HOUR)})});
  assert.equal(oldComplete.reason,'daily_sweep_missing');assert.equal(oldComplete.failure,true);
});
test('a failed Japan run remains actionable until a later successful run, independently of cumulative attempts',()=>{
  const failed=workflow('japan',{latestRun:{id:'123',status:'completed',conclusion:'failure',event:'schedule',startedAt:iso(NOW-60000)}});
  const saved=checkpoint({cycleCompletedAt:null,listingDone:false,pending:[DETAIL_REFRESH.detailPrefix+'pending.json']});
  const input={checkpoint:parseDetailRefreshCheckpoint(bytes(saved)),controls:controls(),workflow:failed,now:NOW};
  const result=assessJapanDetailFreshness(input);
  assert.equal(result.status,'blocked');assert.equal(result.reason,'last_detail_sweep_failed');assert.equal(result.failure,true);
  const retry=assessJapanDetailFreshness({...input,checkpoint:{...input.checkpoint,holder:{runId:'456',until:iso(NOW+60000)}}});
  assert.equal(retry.status,'busy');assert.equal(retry.failure,false);
  const completed=checkpoint({oldestMissedObservedAt:iso(NOW-6.5*DAY)});Object.assign(completed.cycleCounts,{due:1,unconfirmed:1});
  assert.equal(assessJapanDetailFreshness({...input,checkpoint:completed}).reason,'last_detail_sweep_failed');
  const oldFailure=workflow('japan',{latestRun:{...failed.latestRun,startedAt:iso(NOW-HOUR)}});
  assert.equal(assessJapanDetailFreshness({...input,checkpoint:completed,workflow:oldFailure}).failure,true);
  const recovered=assessJapanDetailFreshness({...input,checkpoint:completed,workflow:workflow('japan')});
  assert.equal(recovered.status,'not_due');assert.equal(recovered.failure,false);assert.equal(recovered.sweep.history.counts.unconfirmed,1);
  assert.equal(recovered.currentDetailFreshness,'not_observed');assert.equal(recovered.sweep.coverageComplete,false);
});

const environment={YC_OBJECT_STORAGE_ENDPOINT:HEALTH_STORAGE.origin,YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:HEALTH_STORAGE.bucket,YC_OBJECT_STORAGE_PREFIX:HEALTH_STORAGE.prefix,
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret'};
const acl='<AccessControlPolicy><Owner><ID>test-owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>test-owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
function transport(objects=new Map()){
  const calls=[];
  return {calls,objects,fetcher:async(input,options)=>{
    calls.push({url:String(input),method:options.method});assert.equal(options.method,'GET');
    assert.equal(options.redirect,'error');assert.equal(options.body,undefined);
    const url=new URL(input),key=url.pathname.slice(('/'+HEALTH_STORAGE.bucket+'/'+HEALTH_STORAGE.prefix).length);
    if(url.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    if(url.searchParams.has('acl'))return new Response(acl,{status:url.pathname==='/'+HEALTH_STORAGE.bucket||objects.has(key)?200:404});
    const data=objects.get(key);return new Response(data??'',{status:data?200:404,headers:data?{etag:'"'+hash(data)+'"'}:{}});
  }};
}
function objectFixture(){const objects=new Map([[HEALTH_STORAGE.controls,bytes(controls())],[DETAIL_REFRESH.checkpointKey,bytes(checkpoint())]]);
  objects.set('catalog/market-rebuild/v1/china/accepted.json',bytes(chinaSnapshot().accepted.value));
  for(const market of NATIVE_MARKETS.filter(market=>market!=='china'))objects.set(`catalog/market-rebuild/v1/${market}/accepted.json`,bytes(snapshot(market).accepted.value));
  return objects;
}
test('real private readers observe canonical native states with only exact GETs and leave every object unchanged',async()=>{
  const fake=transport(objectFixture()),before=[...fake.objects].map(([key,data])=>[key,hash(data)]);
  const reader=createNativeFreshnessReader({environment,fetcher:fake.fetcher,clock:()=>NOW});
  const report=await observeNativeFreshness({identity:{controllerSha:SHA,runId:'111'},reader,policy:{},georgiaMode:'provider-preserving',clock:()=>NOW,
    readChina:async()=>({webHealthy:true,generationId:'gen_china_102_1',sourceObservedAt:iso(NOW),runtimeSha:SHA,manifestSha256:'e'.repeat(64),rows:10,dueAtMs:NOW+DAY}),
    readAleado:async()=>aleadoObservation(NOW),
    readWorkflow:async market=>workflow(market)});
  assert.equal(report.markets.find(row=>row.market==='korea').status,'not_due');
  assert.equal(report.markets.find(row=>row.market==='china').status,'not_due');
  assert.ok(!fake.calls.some(row=>row.url.includes('/china/')||row.url.includes(DETAIL_REFRESH.checkpointKey)));
  assert.equal(report.markets.find(row=>row.market==='georgia').status,'unknown');
  assert.equal(report.markets.find(row=>row.market==='japan').sections.sold.status,'accepted');
  assert.ok(fake.calls.length>=30);assert.ok(fake.calls.every(row=>row.method==='GET'&&new URL(row.url).origin===HEALTH_STORAGE.origin));
  assert.deepEqual([...fake.objects].map(([key,data])=>[key,hash(data)]),before);
  assert.deepEqual(report.mutations,{storageWrites:0,providerRequests:0,hostRequests:0,workflowDispatches:0});
  assert.doesNotMatch(JSON.stringify(report),/synthetic-secret|publicationNonce|test-owner|sourceRoot|etag|holder/);
});
test('method and key fencing rejects mutations, lists, source downloads and public website requests before network',async()=>{
  const calls=[],guard=createNativeFreshnessReadGuard({clock:()=>NOW,fetcher:async(...args)=>{calls.push(args);return new Response('');}});
  const allowed=HEALTH_STORAGE.origin+'/'+HEALTH_STORAGE.bucket+'?acl=';
  for(const method of ['PUT','POST','DELETE','HEAD'])await assert.rejects(guard.fetch(allowed,{method,redirect:'error',signal:AbortSignal.timeout(1000)}),/request_forbidden/);
  for(const url of [allowed.replace('?acl=','?list-type=2'),HEALTH_STORAGE.origin+'/'+HEALTH_STORAGE.bucket+'/'+HEALTH_STORAGE.prefix+'catalog/manifest.json',
    'https://avtocena.com/api/catalog/search?market=japan','https://auto-api.com/'])
    await assert.rejects(guard.fetch(url,{method:'GET',redirect:'error',signal:AbortSignal.timeout(1000)}),/request_forbidden/);
  assert.equal(calls.length,0);assert.equal(guard.stats().storageWrites,0);
});
test('malformed native state and loss of private ACL produce unknown observations, never a healthy default',async()=>{
  const objects=objectFixture();objects.set('catalog/market-rebuild/v1/korea/accepted.json',Buffer.from('{"version":1}'));
  const fake=transport(objects),reader=createNativeFreshnessReader({environment,fetcher:fake.fetcher,clock:()=>NOW});
  await assert.rejects(reader.state('korea'));
  const report=await observeNativeFreshness({identity:{controllerSha:SHA,runId:'111'},reader,policy:{},georgiaMode:'provider-preserving',clock:()=>NOW,readWorkflow:async market=>workflow(market)});
  assert.equal(report.markets.find(row=>row.market==='china').status,'unknown');
  assert.equal(report.markets.find(row=>row.market==='korea').status,'unknown');assert.ok(report.unknowns.includes('korea'));
  const denied=createNativeFreshnessReader({environment,clock:()=>NOW,fetcher:async()=>new Response('<foreign-owner/>')});
  await assert.rejects(denied.state('uae'));
});
test('a publication changing between reads is reported as an unknown snapshot instead of a false state conflict',async()=>{
  const objects=objectFixture(),fake=transport(objects),key='catalog/market-rebuild/v1/korea/accepted.json';let reads=0;
  const original=JSON.parse(objects.get(key));
  const reader=createNativeFreshnessReader({environment,clock:()=>NOW,fetcher:async(url,options)=>{
    if(url.endsWith('/korea/accepted.json'))objects.set(key,bytes({...original,revision:++reads}));
    return fake.fetcher(url,options);
  }});
  await assert.rejects(reader.state('korea'),/native_freshness_state_changed/);
  assert.equal(reads,4);assert.equal(reader.stats().storageWrites,0);
});

function georgiaFixture(){
  const objects=objectFixture(),root='catalog/market-rebuild/v1/georgia/runs/101/1/source/',AUTO='autopapa_georgia_open',MY='myauto_georgia_list';
  const reference={sourceId:AUTO,identity:owner,sourceRoot:root+'providers/'+AUTO+'/',collectionSha256:'1'.repeat(64)};
  const proof={version:1,kind:'autopapa-observed-next-chain-proof-v1',scopeSha256:'2'.repeat(64),pageCount:1,rawRows:1,uniqueSourceIds:1,
    duplicateRows:0,firstPage:1,terminalPage:1,terminalReceiptSha256:'3'.repeat(64),fixedRequestScope:true,continuousObservedNext:true,
    terminalPagerProven:true,allCanonicalRowsAccountedFor:true,canonicalSelection:'latest_source_observation',upstreamAtomicSnapshot:false};
  const fresh={sourceId:AUTO,status:'captured_complete',sourceCount:1,rawRows:1,pageCount:1,providerReference:reference,paginationProof:proof,
    sourceStartedAt:iso(NOW-2*HOUR),sourceObservedAt:iso(NOW-HOUR),sourceFinishedAt:iso(NOW-30*60000)};
  const baseline={version:1,kind:'georgia-retained-published-provider-v1',sourceId:MY,rowCount:1,snapshotUpdatedAt:iso(NOW-10*DAY),
    sourceObservedAt:null,availability:'published_provider_available',publishedManifestSha256:'4'.repeat(64),publishedMarketEntrySha256:'5'.repeat(64),
    retainedRowsSha256:'6'.repeat(64),objectInventorySha256:'7'.repeat(64),objectCount:1,verifiedAt:iso(NOW-20*60000),
    upstreamComplete:false,storageReadbackVerified:true};
  const baselineSha=hash(JSON.stringify(baseline));
  const retained={sourceId:MY,status:'retained_previous',sourceCount:1,rawRows:null,pageCount:null,paginationProof:null,
    sourceObservedAt:null,snapshotUpdatedAt:baseline.snapshotUpdatedAt,baselineSha256:baselineSha};
  const source=georgiaSourceDescriptor({version:2,kind:'georgia-provider-preserving-source-v2',market:'georgia',sourceIdentity:owner,
    sourceRoot:root,collection:{key:root+'collection.json',bytes:10,sha256:'8'.repeat(64)},sourceCollectionSha:'8'.repeat(64),
    sourceStartedAt:fresh.sourceStartedAt,sourceObservedAt:fresh.sourceObservedAt,sourceFinishedAt:fresh.sourceFinishedAt,
    sourceCount:2,totalPageCount:1,assemblyComplete:true,captureComplete:false,marketCoverageComplete:false,freshSourceIds:[AUTO],requiredSourceIds:[AUTO,MY],
    providerReferences:[reference],providers:[fresh,retained],retainedBaseline:baseline,
    paginationProof:{version:2,kind:'georgia-provider-preserving-proof-v2',freshProviderProofSha256:hash(JSON.stringify(proof)),
      retainedBaselineSha256:baselineSha,sourceCount:2},publicationAuthority:false,withdrawalAuthority:false});
  const generationRoot=root.replace('/source/','/generation'),rawSource=Buffer.from(JSON.stringify(source)),manifest=Buffer.from('{}');
  const files=PARSER_GENERATION_FILES.map(name=>{
    const data=name==='SOURCE.json'?rawSource:name==='GENERATION.json'?manifest:Buffer.from('fixture'),digest=hash(data);
    const key=generationRoot+'/files/'+name+'/0-'+digest;objects.set(key,data);
    return {name,bytes:data.length,sha256:digest,parts:[{key,encoding:'identity',bytes:data.length,rawBytes:data.length,sha256:digest,rawSha256:digest}]};
  });
  const receipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner,root:generationRoot,
    binding:{market:'georgia',generationId:'gen_georgia_101_1',runtimeSha:SHA,sourceDescriptorSha256:hash(rawSource),generationManifestSha256:hash(manifest)},
    files,totalBytes:files.reduce((sum,file)=>sum+file.bytes,0),storedBytes:files.reduce((sum,file)=>sum+file.bytes,0),
    published:false,liveCatalogWrites:0,deletions:0};
  const rawReceipt=Buffer.from(JSON.stringify(receipt));objects.set(generationRoot+'/complete.json',rawReceipt);
  const current={...snapshot('georgia').accepted.value.current,owner,runtimeSha:SHA,manifestSha256:hash(manifest),
    receiptSha256:hash(rawReceipt),sourceReceiptSha256:source.sourceCollectionSha};
  objects.set('catalog/market-rebuild/v1/georgia/accepted.json',bytes({...snapshot('georgia').accepted.value,current}));
  return {objects,current};
}
test('Georgia reads the accepted immutable SOURCE descriptor through the real strict restore without reading data files',async()=>{
  const fixture=georgiaFixture(),fake=transport(fixture.objects),reader=createNativeFreshnessReader({environment,fetcher:fake.fetcher,clock:()=>NOW});
  const observed=await reader.state('georgia'),coverage=await reader.georgiaCoverage(observed.accepted.value.current);
  assert.equal(coverage.marketCoverageComplete,false);assert.equal(coverage.mode,'provider_preserving');
  assert.equal(coverage.providers[0].sourceObservedAt,iso(NOW-HOUR));assert.equal(coverage.providers[1].sourceObservedAt,null);
  assert.ok(fake.calls.some(row=>row.url.includes('/files/SOURCE.json/')));
  assert.ok(fake.calls.every(row=>!row.url.includes('/files/')||row.url.includes('/files/SOURCE.json/')));
  assert.equal(reader.stats().storageWrites,0);
  const raw=fake.objects.get('catalog/market-rebuild/v1/georgia/runs/101/1/generation/complete.json');
  fake.objects.set('catalog/market-rebuild/v1/georgia/runs/101/1/generation/complete.json',Buffer.concat([raw,Buffer.from(' ')]));
  await assert.rejects(reader.georgiaCoverage(fixture.current));
});
test('GitHub observation has three fixed GET endpoints and exports no repository or arbitrary message payload',async()=>{
  const profile=NATIVE_HEALTH_WORKFLOWS.korea,run={id:123,path:'.github/workflows/'+profile.file,head_sha:SHA,run_attempt:1,
    head_branch:'main',head_repository:{id:1289722938},status:'completed',conclusion:'failure',event:'schedule',
    created_at:iso(NOW-HOUR),run_started_at:iso(NOW-HOUR),privateText:'must not leave reader'};
  const calls=[];
  const result=await readNativeWorkflowHealth('korea',{token:'synthetic-token',fetcher:async(url,options)=>{
    calls.push(url);assert.equal(options.method,'GET');assert.equal(options.body,undefined);
    return Response.json(url.includes('/runs?')?{workflow_runs:[run]}:{path:run.path,state:'active'});
  }});
  assert.equal(calls.length,3);assert.equal(result.latestRun.conclusion,'failure');
  assert.doesNotMatch(JSON.stringify(result),/privateText|synthetic-token|head_repository/);
});
test('workflow_run accepts current native market completion and rejects a different repository or retired workflow',()=>{
  const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',
    GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/catalog-next-native-freshness.yml@refs/heads/main',GITHUB_JOB:'observe',
    GITHUB_SHA:SHA,GITHUB_RUN_ID:'111',GITHUB_EVENT_NAME:'workflow_run'};
  const event={workflow_run:{status:'completed',name:NATIVE_HEALTH_WORKFLOWS.uae.name,path:'.github/workflows/'+NATIVE_HEALTH_WORKFLOWS.uae.file,
    head_branch:'main',head_repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'},conclusion:'failure'}};
  assert.equal(verifyNativeFreshnessInvocation({environment:env,event,headSha:SHA}).runId,'111');
  assert.throws(()=>verifyNativeFreshnessInvocation({environment:env,event:{workflow_run:{...event.workflow_run,path:'.github/workflows/catalog-refresh-uae.yml'}},headSha:SHA}));
  assert.throws(()=>verifyNativeFreshnessInvocation({environment:env,event:{workflow_run:{...event.workflow_run,head_repository:{id:1}}},headSha:SHA}));
  assert.equal(verifyNativeFreshnessInvocation({environment:{...env,GITHUB_EVENT_NAME:'schedule'},event:{schedule:HEALTH_SCHEDULE},headSha:SHA}).controllerSha,SHA);
  assert.equal(verifyNativeFreshnessInvocation({environment:{...env,GITHUB_EVENT_NAME:'workflow_dispatch'},event:{},headSha:SHA}).controllerSha,SHA);
  const push={after:SHA,ref:'refs/heads/main',deleted:false,forced:false,repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'}};
  const pushEnv={...env,GITHUB_EVENT_NAME:'push'};
  assert.equal(verifyNativeFreshnessInvocation({environment:pushEnv,event:push,headSha:SHA}).controllerSha,SHA);
  for(const changes of [{forced:true},{deleted:true},{after:'b'.repeat(40)},{repository:{id:1,full_name:'other/repository'}}])
    assert.throws(()=>verifyNativeFreshnessInvocation({environment:pushEnv,event:{...push,...changes},headSha:SHA}));
});
async function markerFixture(run,{existing=false}={}){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'native-freshness-marker-'));
  const root=path.join(directory,'repo'),eventPath=path.join(directory,'event.json');
  const git=args=>execFileSync('git',['-c','user.name=Observer test','-c','user.email=observer@example.invalid',...args],
    {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  try{
    await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});
    await fs.mkdir(path.join(root,'scripts/catalog-next'),{recursive:true});
    await fs.writeFile(path.join(root,'scripts/catalog-next/native-freshness-entry.mjs'),'// approved observer\n');
    if(existing)await fs.writeFile(path.join(root,HEALTH_MARKER),JSON.stringify({version:1,operation:HEALTH_OPERATION,approvedSourceSha:SHA}));
    git(['init','-q','--initial-branch=main']);
    const commit=()=>{git(['add','--all']);git(['commit','-qm','synthetic observer invocation']);return git(['rev-parse','HEAD']);};
    const approved=commit(),environment={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
      GITHUB_REF:'refs/heads/main',GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/catalog-next-native-freshness.yml@refs/heads/main',
      GITHUB_JOB:'observe',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ID:'111',GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_PATH:eventPath};
    const push=async({marker={version:1,operation:HEALTH_OPERATION,approvedSourceSha:approved},extra=false}={})=>{
      await fs.writeFile(path.join(root,HEALTH_MARKER),typeof marker==='string'?marker:JSON.stringify(marker));
      if(extra)await fs.appendFile(path.join(root,'scripts/catalog-next/native-freshness-entry.mjs'),'// bundled change\n');
      const after=commit();environment.GITHUB_SHA=after;
      const event={before:approved,after,ref:'refs/heads/main',created:false,deleted:false,forced:false,
        repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'}};
      await fs.writeFile(eventPath,JSON.stringify(event));return event;
    };
    const verify=()=>verifyNativeFreshnessCheckout({root,environment});
    await run({directory,root,git,approved,environment,push,verify,commit,eventPath});
  }finally{await fs.rm(directory,{recursive:true,force:true});}
}
test('a real A or M observer marker verifies its exact parent without changing the checkout or granting writes',async()=>{
  for(const existing of [false,true])await markerFixture(async({directory,root,push,verify,environment,git})=>{
    await push();const before=git(['status','--porcelain']);
    assert.deepEqual(await verify(),{controllerSha:environment.GITHUB_SHA,runId:'111'});
    assert.equal(git(['status','--porcelain']),before);
    const shallow=path.join(directory,'shallow');
    git(['clone','--quiet','--depth=2',pathToFileURL(root).href,shallow]);
    assert.equal((await verifyNativeFreshnessCheckout({root:shallow,environment})).controllerSha,environment.GITHUB_SHA);
  },{existing});
});
test('bad marker data, a wrong parent and marker plus observer code all fail through the actual shared verifier',async t=>{
  for(const mode of ['json','operation','field','parent','multipath'])await t.test(mode,()=>markerFixture(async({approved,push,verify})=>{
    const marker={version:1,operation:HEALTH_OPERATION,approvedSourceSha:approved};
    if(mode==='operation')marker.operation='another-operation';
    if(mode==='field')marker.extra=true;
    if(mode==='parent')marker.approvedSourceSha='b'.repeat(40);
    await push({marker:mode==='json'?'{':marker,extra:mode==='multipath'});
    await assert.rejects(verify(),mode==='parent'?/readonly_invocation_approved_parent/
      :mode==='multipath'?/readonly_invocation_marker_only_diff/:/readonly_invocation_marker_(?:json|contract)/);
  }));
});
test('observer marker replay, a bundled pre-push controller and a later stale marker are rejected',async()=>markerFixture(async({push,verify,environment,approved,eventPath,root,commit})=>{
  const event=await push();environment.GITHUB_RUN_ATTEMPT='2';
  await assert.rejects(verify(),/readonly_invocation_ref_or_attempt/);environment.GITHUB_RUN_ATTEMPT='1';
  await fs.writeFile(eventPath,JSON.stringify({...event,before:'b'.repeat(40)}));
  await assert.rejects(verify(),/readonly_invocation_push_transition/);
  await fs.appendFile(path.join(root,HEALTH_MARKER),'\n');environment.GITHUB_SHA=commit();
  await fs.writeFile(eventPath,JSON.stringify({...event,before:event.after,after:environment.GITHUB_SHA}));
  await assert.rejects(verify(),/readonly_invocation_approved_parent/);
  assert.notEqual(environment.GITHUB_SHA,approved);
}));
test('an unchanged old marker preserves an ordinary trusted observer code push and all existing event guards',async()=>markerFixture(async({push,verify,environment,root,commit,eventPath})=>{
  const first=await push();await verify();
  await fs.appendFile(path.join(root,'scripts/catalog-next/native-freshness-entry.mjs'),'// reviewed observer change\n');
  await fs.writeFile(path.join(root,'other-market-controller.txt'),'independently reviewed bundled source\n');
  environment.GITHUB_SHA=commit();const event={...first,before:first.after,after:environment.GITHUB_SHA};
  await fs.writeFile(eventPath,JSON.stringify(event));assert.equal((await verify()).controllerSha,environment.GITHUB_SHA);
  for(const changes of [{forced:true},{deleted:true},{after:'b'.repeat(40)},{repository:{id:1,full_name:'other/repository'}}]){
    await fs.writeFile(eventPath,JSON.stringify({...event,...changes}));await assert.rejects(verify(),/native_freshness_push_event/);
  }
}));
test('observer workflow has its own lane and a fixed China observation and no release, provider or Actions write capability',async()=>{
  const workflow=await fs.readFile(new URL('../.github/workflows/catalog-next-native-freshness.yml',import.meta.url),'utf8');
  assert.match(workflow,/actions: read/);assert.match(workflow,/group: catalog-next-native-freshness-observer/);
  assert.match(workflow,/timeout 90 bash scripts\/operations\/observe-reg-catalog\.sh china /);
  assert.equal(workflow.match(/secrets.REGCLOUD_SSH_KEY/g).length,1);
  assert.doesNotMatch(workflow,/python3 .* publish|AUTO_API|actions: write|contents: write|workflow_dispatches|needs:/);
  for(const value of Object.values(NATIVE_HEALTH_WORKFLOWS))assert.ok(workflow.includes('- '+value.name));
  assert.doesNotMatch(workflow,/Refresh existing Japan detail cache/);
  const aleado=workflow.split('\n').filter(line=>line.includes('observe-reg-catalog.sh aleado '));
  assert.equal(aleado.length,1);
  assert.match(aleado[0],/timeout 90 bash .*observe-reg-catalog\.sh aleado .*aleado-active\.json\.tmp/);
  assert.ok(workflow.includes('- '+HEALTH_MARKER));assert.match(workflow,/fetch-depth: 2/);
  assert.ok(workflow.indexOf('--test tests/catalog-next-native-freshness.test.mjs')<workflow.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
});

test('one malformed market switch cannot hide healthy neighbours or allow its own collection',async()=>{
  for(const damaged of [...NATIVE_MARKETS,'japan']){
    const value=controls(),objects=objectFixture();
    value.markets[damaged].enabled='invalid';
    objects.set(HEALTH_STORAGE.controls,bytes(value));
    const fake=transport(objects),reader=createNativeFreshnessReader({environment,fetcher:fake.fetcher,clock:()=>NOW});
    const result=await reader.controls();
    assert.equal(result.markets[damaged],undefined);
    for(const other of [...NATIVE_MARKETS,'japan'].filter(m=>m!==damaged))
      assert.deepEqual(result.markets[other],value.markets[other]);
  }
});
test('Green and Georgia collection permissions fail closed locally and ignore unrelated corrupt switches',async()=>{
  const {assertGreenCollectionEnabled}=await import('../scripts/catalog-next/green-cycle-entry.mjs');
  const {assertGeorgiaCollectionEnabled}=await import('../scripts/catalog-next/georgia-cycle-entry.mjs');
  const value=controls(),store={readControls:async()=>value};
  value.markets.korea.enabled='invalid';
  value.markets.japan.enabled=false;
  await assertGreenCollectionEnabled(store);
  await assertGeorgiaCollectionEnabled(store);
  value.markets.green.enabled=false;
  await assert.rejects(assertGreenCollectionEnabled(store),/collection_disabled/);
  await assertGeorgiaCollectionEnabled(store);
  delete value.markets.green;
  await assert.rejects(assertGreenCollectionEnabled(store),/collection_disabled/);
  value.markets.japan.enabled=true;
  await assertGreenCollectionEnabled(store);
  delete value.sources.akebono_green;
  await assert.rejects(assertGreenCollectionEnabled(store),/invalid_collection_controls/);
  value.markets.georgia.enabled=null;
  await assert.rejects(assertGeorgiaCollectionEnabled(store),/invalid_collection_controls/);
});

test('missing triggers stay visible independently of source age and unknown workflow state',()=>{
  const missing=workflow('korea',{lastScheduledAt:iso(NOW-3*HOUR)});
  const fresh=assess('korea',{workflow:missing});
  assert.equal(fresh.scheduleMissing,true);
  assert.equal(fresh.source.due,false);
  const late=assess('korea',{workflow:missing,snapshot:snapshot('korea',NOW-3*DAY)});
  assert.equal(late.status,'overdue');
  assert.equal(late.scheduleMissing,true);
  assert.equal(late.source.due,true);
  assert.equal(assess('korea',{workflow:null}).scheduleMissing,null);
});

test('Europe observation reads actual paid feed controls and never infers a missing flag',()=>{
  const v={version:1,markets:{europe:{enabled:true}},sources:{mobilede_feed:{enabled:false}}};
  assert.equal(europeObservationSwitches(v).sources.mobilede_feed.enabled,false);
  v.sources.mobilede_feed.enabled=true;
  assert.equal(europeObservationSwitches(v).sources.mobilede_feed.enabled,true);
  delete v.sources.mobilede_feed;
  assert.throws(()=>europeObservationSwitches(v),/controls_unknown/);
});

test('China mount observation bounds connection retry and preserves host authentication', async () => {
  const workflow = await fs.readFile(new URL('../.github/workflows/catalog-next-native-freshness.yml', import.meta.url), 'utf8');
  const helper = await fs.readFile(new URL('../scripts/operations/observe-reg-catalog.sh', import.meta.url), 'utf8');
  const commands = workflow.split('\n').filter(line => line.includes('timeout 90 bash scripts/operations/observe-reg-catalog.sh china '));
  assert.equal(commands.length, 1);
  assert.match(commands[0], /"\$GITHUB_WORKSPACE\/docs\/operations\/regcloud-staging-known-hosts"/);
  assert.match(helper, /-o BatchMode=yes -o ConnectTimeout=15 -o ConnectionAttempts=3/);
  assert.match(helper, /-o StrictHostKeyChecking=yes -o "UserKnownHostsFile=\$known_hosts"/);
  assert.match(helper, /china\) program=scripts\/catalog-next\/china-live\.py; command='timeout 75 python3 -I - observe'/);
  assert.match(helper, /aleado\) program=scripts\/catalog-next\/aleado-live-observe\.py; command='timeout 75 python3 -I -'/);
  assert.doesNotMatch(helper, /python3 .* publish|workflow_dispatch|curl|actions: write/);
});


function aleadoObservation(now, {trades=now,sold=now}={}) {
  return {kind:'aleado-live-observation-v1',status:'observed',provider:'aleado',releaseSha:SHA,
    sections:{
      trades:{publishedAt:trades===null?null:Math.floor(trades/1000),rows:2681},
      sold:{publishedAt:sold===null?null:Math.floor(sold/1000),rows:630747},
    }};
}

test('Aleado reads both public sections independently and ignores the old source switch',()=>{
  const now=Date.parse('2026-12-27T14:56:00Z'),owner=controls();
  owner.sources.ajes_japan_feed.enabled=false;
  const observation=aleadoObservation(now,{sold:Date.parse('2026-12-25T12:00:00Z')});
  const input={observation,controls:owner,workflow:workflow('japan',{lastScheduledAt:iso(now-HOUR)}),now};
  const result=assessAleadoFreshness(input);
  assert.equal(result.status,'not_due');
  assert.equal(result.sections.trades.rows,2681);
  assert.equal(result.sections.sold.rows,630747);
  assert.equal(result.sections.sold.status,'accepted');
  assert.match(nativeFreshnessSummary(nativeFreshnessReport([result],{checkedAt:iso(now)})),/Japan Aleado public sections/);
  owner.sources.aleado_japan_feed.enabled=false;
  assert.equal(assessAleadoFreshness(input).status,'paused');
});

test('Aleado protects the reserved daily slots and never treats absent receipts as fresh',()=>{
  const now=Date.parse('2026-12-27T08:42:00Z');
  const scheduled=workflow('japan',{lastScheduledAt:iso(now-HOUR)});
  const older=aleadoObservation(now,{trades:Date.parse('2026-12-26T20:00:00Z')});
  const input={observation:older,controls:controls(),workflow:scheduled,now};
  assert.equal(assessAleadoFreshness(input).sections.trades.status,'awaiting_slot');
  assert.equal(assessAleadoFreshness({...input,now:now+60000}).sections.trades.status,'overdue');
  assert.equal(assessAleadoFreshness({...input,observation:aleadoObservation(now,{sold:null})}).reason,'aleado_section_receipt_unavailable');
  assert.equal(assessAleadoFreshness({...input,observation:{...older,provider:'aj'}}).observationComplete,false);
  assert.equal(assessAleadoFreshness({...input,observation:{kind:older.kind,status:'busy'}}).reason,'aleado_import_lock_held');
});

test('Aleado reports verified empty trades separately from freshness and keeps sold observable',()=>{
  const now=Date.parse('2026-12-27T09:00:00Z');
  const observation=aleadoObservation(now);
  observation.sections.trades.rows=0;
  const input={observation,controls:controls(),workflow:workflow('japan',{lastScheduledAt:iso(now-HOUR)}),now};
  const result=assessAleadoFreshness(input);
  assert.equal(result.status,'empty');
  assert.equal(result.reason,'aleado_trades_empty');
  assert.equal(result.observationComplete,true);
  assert.equal(result.sections.trades.rows,0);
  assert.equal(result.sections.trades.status,'accepted');
  assert.equal(result.sections.sold.rows,630747);
  assert.equal(nativeFreshnessReport([result],{checkedAt:iso(now)}).exitCode,0);
  observation.sections.trades.publishedAt=Math.floor((now-DAY)/1000);
  assert.equal(assessAleadoFreshness(input).status,'overdue');
  observation.sections.trades.publishedAt=null;
  assert.equal(assessAleadoFreshness(input).reason,'aleado_section_receipt_unavailable');
  observation.sections.sold.rows=0;
  assert.equal(assessAleadoFreshness(input).observationComplete,false);
});

test('Aleado sold section uses Krasnoyarsk month rollover and its own duration',()=>{
  const now=Date.parse('2026-12-31T22:00:00Z');
  const input={controls:controls(),workflow:workflow('japan',{lastScheduledAt:iso(now-HOUR)}),now};
  const sold=Date.parse('2026-12-27T10:00:00Z');
  const stale=assessAleadoFreshness({...input,observation:aleadoObservation(now,{sold})});
  assert.equal(stale.sections.trades.status,'accepted');
  assert.equal(stale.sections.sold.status,'overdue');
  assert.equal(stale.failure,true);
});


test('Aleado observation projects only the installed source switch and never falls back to the controller schema',()=>{
  const saved={version:1,markets:{japan:{enabled:true}},sources:{
    aleado_japan_feed:{enabled:true},ajes_japan_feed:{enabled:'invalid'},
  }};
  assert.deepEqual(aleadoObservationSwitches(saved),{
    markets:{japan:{enabled:true}},sources:{aleado_japan_feed:{enabled:true}},
  });
  saved.sources.aleado_japan_feed.enabled=false;
  assert.equal(aleadoObservationSwitches(saved).sources.aleado_japan_feed.enabled,false);
  delete saved.sources.aleado_japan_feed;
  assert.throws(()=>aleadoObservationSwitches(saved),/controls_unknown/);
});

test('hourly schedule gaps stay visible and escalate at the deadline or full run window',()=>{
  const check=(gap,age)=>assess('korea',{snapshot:snapshot('korea',NOW-age*HOUR),
    workflow:workflow('korea',{lastScheduledAt:iso(NOW-gap*HOUR)})});
  const early=check(3,12);
  assert.equal(early.scheduleMissing,true);
  assert.equal(early.failure,false);
  assert.equal(check(6,12).failure,true);
  assert.equal(check(3,47).failure,true);
  assert.equal(check(3,49).status,'overdue');
});

test('only verified zero MyAuto carry-over in AutoPapa-only mode has no age to check',()=>{
 const coverage={mode:'provider_preserving',marketCoverageComplete:false,providers:[
  {sourceId:'autopapa_georgia_open',status:'captured_complete',sourceObservedAt:iso(NOW-HOUR),sourceCount:100},
  {sourceId:'myauto_georgia_list',status:'retained_previous',sourceObservedAt:null,sourceCount:0}]};
 const read=()=>assess('georgia',{georgiaMode:'provider-preserving',coverage});
 assert.equal(read().sourceCoverage.providers[1].freshness,'empty_retained');
 assert.equal(read().sourceCoverage.marketCoverageComplete,false);
 assert.equal(read().observationComplete,true);
 assert.equal(assess('georgia',{coverage,georgiaMode:'complete'}).observationComplete,false);
 coverage.providers[1].sourceCount=1;
 assert.equal(read().observationComplete,false);
});
