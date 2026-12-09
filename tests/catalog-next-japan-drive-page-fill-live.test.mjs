import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF as exact,JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN as retained,
 JAPAN_DRIVE_PAGE_FILL_CODE_PATHS as paths} from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';
import {JAPAN_DRIVE_LIVE_FLAGS as flags,japanDriveCatalogUrl,japanDriveUnfilteredCatalogUrl,japanDriveLiveCity,
 japanDriveLiveAcceptancePassed} from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {japanDriveApiUrl,japanDriveFilterUrlMatches,checkedJapanDriveSearch,japanDriveVisitorRestricted,
 readJapanDriveLiveJson,runJapanDriveLive} from '../scripts/catalog-next/japan-drive-live.mjs';
const runtimeSha=exact.runtimeSha,binding={runtimeSha,nonce:'a'.repeat(32),generationManifestSha256:'b'.repeat(64),oracleSha256:'c'.repeat(64)};
const plan={...retained,...binding,retainedRuntime:exact.retainedRuntime,runtimeTree:exact.runtimeTree,runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:[...paths]};
const city='Новокузнецк';
const receipt=()=>({version:1,requestId:'11111111-1111-4111-8111-111111111111',queryHash:'d'.repeat(64),table:'stats',kind:'list',page:1,pageSize:48,
 startedAt:'2026-12-09T00:00:00.000Z',finishedAt:'2026-12-09T00:00:00.100Z',stage:'storage',supplierAttempted:false,outcome:'fresh'});
const search=(drive='awd')=>({ok:true,page:1,pageSize:24,items:Array.from({length:24},(_,i)=>({id:`ajes-stats-${i+1}`,market:'japan',drive})),
 total:null,countSummary:null,sourceScopeComplete:true,hasMore:true,nextCursor:'bound-cursor',reads:1,
 partial:false,stale:false,interrupted:false,scanLimited:false,sourceReceipts:[receipt()]});
// Synthetic validator examples, never acceptance observations.
function live(){
 const report={version:1,kind:'japan-drive-live-v1',release:runtimeSha,nonce:binding.nonce,generationManifestSha256:binding.generationManifestSha256,
  oracleSha256:binding.oracleSha256,city,viewports:[390,1280],passed:true,...Object.fromEntries(flags.map(k=>[k,true])),
  driveCountIconPassed:true,driveContinuationPassed:true,ownerScenarioPassed:true,imagesBlocked:true,
  queries:['awd','fwd'].map((drive,i)=>({drive,url:japanDriveCatalogUrl(drive,runtimeSha),passed:true,rows:24,idsSha256:['d','e'][i].repeat(64),
   total:null,countSummary:null,hasMore:true,sourceState:'local_drive_selection',sourceScopeComplete:true,sourcePageSize:48,sourceReads:8,sourceFresh:true})),
  browserObservations:['awd','fwd','back'].flatMap(label=>[390,1280].map(width=>({label,width,drive:label==='fwd'?'fwd':'awd',rows:24,
   idsSha256:(label==='fwd'?'e':'d').repeat(64),countStatus:'partial',countLabel:'',sourceTotal:null,marketTotal:null,iconRows:24}))),
  continuation:{drive:'awd',width:1280,clicked:true,firstRows:24,rows:48,uniqueIds:48,firstIdsSha256:'d'.repeat(64),idsSha256:'f'.repeat(64),
   apiIdsSha256:'1'.repeat(64),retainedPrefix:true,apiPage:2,apiRows:24,nextPage:3,queryPreserved:true,cursorMatched:true,total:null,
   sourceScopeComplete:true,countLabel:'',sourceTotal:null,marketTotal:null,iconRows:48},
  productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:5,siteRequests:180,elapsedMs:12000,checkedAt:'2026-12-09T00:01:00.000Z'};
 report.interactionTimings=[
  {label:'initial',method:'goto-to-linked-cards',width:1280,url:japanDriveUnfilteredCatalogUrl(runtimeSha),elapsedMs:800,rows:24},
  ...[['awd','filter-click-to-correct-visible-cards','awd','d'],['fwd','goto-to-correct-visible-cards','fwd','e'],
   ['back','history-back-to-correct-visible-cards','awd','d'],['append','show-more-click-to-correct-visible-cards','awd','f']]
   .map(([label,method,drive,id])=>({label,method,width:1280,url:japanDriveCatalogUrl(drive,runtimeSha),elapsedMs:600,
    rows:label==='append'?48:24,idsSha256:id.repeat(64)}))];
 return report;
}
function hostReports(reports){
 const script=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);print(json.dumps([bool(m.japan_drive_live_passed(row,v['plan'],v['oracle'])) for row in v['reports']]))`;
 const result=spawnSync('python3',['-I','-B','-c',script,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
  {encoding:'utf8',timeout:20000,input:JSON.stringify({plan,oracle:binding.oracleSha256,reports})});
 assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);
}

test('successor uses the exact owner city without sorting and leaves accepted CODE131 URLs unchanged',()=>{
 assert.equal(japanDriveLiveCity(runtimeSha),city);assert.equal(japanDriveLiveCity(retained.runtimeSha),'Владивосток');
 assert.deepEqual(Object.fromEntries(new URL(japanDriveUnfilteredCatalogUrl(runtimeSha)).searchParams),{city});
 for(const drive of ['awd','fwd']){
  const api=new URL(japanDriveApiUrl(drive,runtimeSha),'https://avtocena.com');
  assert.deepEqual(Object.fromEntries(api.searchParams),{drive,city,market:'japan',pageSize:'24',page:'1'});
  const target=japanDriveCatalogUrl(drive,runtimeSha);assert.equal(japanDriveFilterUrlMatches(target,drive,{runtimeSha}),true);
  assert.equal(japanDriveFilterUrlMatches(japanDriveCatalogUrl(drive),drive,{runtimeSha:retained.runtimeSha}),true);
  assert.equal(japanDriveFilterUrlMatches(japanDriveCatalogUrl(drive),drive,{runtimeSha}),false);
  for(const [key,value]of [['sort','totalRub'],['city','Владивосток'],['chassis','RP7'],['drive','rwd'],['page','2'],['make','Subaru']]){
   const bad=new URL(target);bad.searchParams.set(key,value);assert.equal(japanDriveFilterUrlMatches(bad,drive,{runtimeSha}),false,key);
  }
  const more=new URL(target);more.searchParams.set('page','2');more.searchParams.set('after','bound-cursor');
  assert.equal(japanDriveFilterUrlMatches(more,drive,{runtimeSha,page:2}),true);
 }
});

test('source48 freshness and full visible24 are required while unknown inventory count stays null',()=>{
 const good=search();assert.equal(checkedJapanDriveSearch(good,'awd',{runtimeSha}),good);
 const bad=[{items:good.items.slice(1)},{reads:0},{reads:9},{reads:true},{sourceReceipts:[]},{sourceReceiptsLimited:true},
  {sourceReceipts:[{...receipt(),pageSize:24}]},{sourceReceipts:[{...receipt(),outcome:'stale'}]},
  {hasMore:false,nextCursor:null},...['partial','stale','interrupted','scanLimited'].map(k=>({[k]:true})),
  {total:24},{total:600000},{countSummary:{total:600000,upperBound:true}},{sourceScopeComplete:false}];
 for(const patch of bad)assert.throws(()=>checkedJapanDriveSearch({...good,...patch},'awd',{runtimeSha}),/page_fill|count_scope/);
 const refusal={...good,sourceReceipts:[{...receipt(),stage:'access',outcome:'stale',reason:'visitor_restricted'}]};
 assert.equal(japanDriveVisitorRestricted(refusal),true);assert.throws(()=>checkedJapanDriveSearch(refusal,'awd',{runtimeSha}),/visitor_restricted/);
 assert.equal(japanDriveVisitorRestricted({reason:'visitor_restricted'}),true);
 assert.equal(japanDriveVisitorRestricted({reason:'PRIVATE_FREE_TEXT'}),false);
});

test('JS and host require five truthful timing methods, owner route, complete grids, icons and the unchanged budgets',()=>{
 const good=live(),bad=[],change=fn=>{const v=structuredClone(good);fn(v);bad.push(v);};
 for(const patch of [{ownerScenarioPassed:false},{imagesBlocked:false},{city:'Владивосток'},{interactionTimings:[]},
  {apiRequests:21},{siteRequests:241},{elapsedMs:180001},{productionMutations:1},{driveCountIconPassed:false}])change(v=>Object.assign(v,patch));
 for(const patch of [{rows:19},{hasMore:false},{sourcePageSize:24},{sourceReads:0},{sourceReads:9},{sourceReads:true},{sourceFresh:false},
  {total:24},{total:600000},{countSummary:{total:600000,upperBound:true}},{url:japanDriveCatalogUrl('awd')}])change(v=>Object.assign(v.queries[0],patch));
 for(const patch of [{width:390},{method:'goto-to-correct-visible-cards'},{elapsedMs:-1},{elapsedMs:12001},{rows:23},{extra:true}])
  change(v=>Object.assign(v.interactionTimings[1],patch));
 change(v=>{v.interactionTimings[2].method='filter-click-to-correct-visible-cards';});
 change(v=>{v.interactionTimings[4].idsSha256='0'.repeat(64);});change(v=>{v.interactionTimings[0].rows=0;});
 change(v=>{v.browserObservations[0].countLabel='24';});change(v=>{v.browserObservations[5].iconRows=23;});
 change(v=>{v.continuation.uniqueIds=47;});change(v=>{v.continuation.cursorMatched=false;});change(v=>{v.continuation.countLabel='48';});
 const measuredSlow=structuredClone(good);measuredSlow.elapsedMs=170000;measuredSlow.interactionTimings[1].elapsedMs=120000;
 const reports=[good,measuredSlow,...bad],expected=[true,true,...bad.map(()=>false)];
 assert.deepEqual(reports.map(v=>japanDriveLiveAcceptancePassed(v,binding)),expected);assert.deepEqual(hostReports(reports),expected);
 const nonfinite=structuredClone(good);nonfinite.interactionTimings[0].elapsedMs=Infinity;
 assert.equal(japanDriveLiveAcceptancePassed(nonfinite,binding),false);
});

test('first actual visitor restriction stops before FWD/browser, preserves the bounded receipt and never retries',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'japan-page-fill-refusal-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const oraclePath=path.join(directory,'oracle.json'),output=path.join(directory,'report.json');
 await fs.writeFile(oraclePath,JSON.stringify({runtimeSha,generationManifestSha256:binding.generationManifestSha256}));
 const calls=[],privateText='PRIVATE_SOURCE_BODY';
 const value={...search(),sourceReceipts:[{...receipt(),outcome:'stale',stage:'access',reason:'visitor_restricted'}],privateText};
 const fetcher=async(url,options)=>{calls.push(url.href);assert.equal(options.method,'GET');assert.equal(options.headers,undefined);
  assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.body,undefined);
  const body=calls.length===1?{ok:true,releaseSha:runtimeSha,calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'}:value;
  return new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}});};
 await assert.rejects(runJapanDriveLive({fetcher,environment:{EXPECTED_RELEASE_SHA:runtimeSha,VERIFICATION_NONCE:binding.nonce,
  ORACLE_PATH:oraclePath,OUTPUT:output,PLAYWRIGHT_MODULE:'/must-not-import-browser.mjs'}}),/visitor_restricted/);
 assert.deepEqual(calls,['https://avtocena.com/api/health','https://avtocena.com'+japanDriveApiUrl('awd',runtimeSha)]);
 const report=JSON.parse(await fs.readFile(output));assert.equal(report.passed,false);assert.equal(report.apiRequests,2);
 assert.equal(report.failureDiagnostic.errorCode,'japan_drive_live_visitor_restricted');assert.equal(report.failureDiagnostic.phase,'awd_api');
 assert.equal(report.failureDiagnostic.request.responseEvidence.pageReadEvidence.receipts[0].reason,'visitor_restricted');
 assert.equal(JSON.stringify(report).includes(privateText),false);assert.deepEqual(report.interactionTimings,[]);
 let requests=0;
 await assert.rejects(readJapanDriveLiveJson(japanDriveApiUrl('awd',runtimeSha),{runtimeSha,deadline:Date.now()+90000,requestOrdinal:2,
  fetcher:async()=>{requests++;return new Response(JSON.stringify({reason:'visitor_restricted'}),{headers:{'content-type':'application/json'}});}}),/visitor_restricted/);
 assert.equal(requests,1);
});
