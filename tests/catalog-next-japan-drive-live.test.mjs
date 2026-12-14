import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {japanDriveApiUrl,checkedJapanDriveSearch,japanDriveFilterUrlMatches,japanDriveFailureDiagnostic,
 japanDriveRequestTimeoutMs,readJapanDriveLiveJson,runJapanDriveLive}
 from '../scripts/catalog-next/japan-drive-live.mjs';
import {JAPAN_DRIVE_CITY as city,JAPAN_DRIVE_LIVE_FLAGS as flags,japanDriveCatalogUrl,japanDriveLiveAcceptancePassed}
 from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF as exact,JAPAN_DRIVE_RETAINED_SERVING_PLAN as retained,JAPAN_DRIVE_CODE_PATHS,
 japanDriveBindingReady} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
const runtime=exact.runtimeSha||'f'.repeat(40),binding={runtimeSha:runtime,nonce:'a'.repeat(32),generationManifestSha256:'b'.repeat(64),
 oracleSha256:'c'.repeat(64),startedAt:'2026-12-08T00:00:00.000Z',finishedAt:'2026-12-08T00:03:00.000Z'};
const search=drive=>({ok:true,page:1,pageSize:24,items:[{id:'ajes-stats-1',market:'japan',drive}],
 hasMore:true,nextCursor:'bound-cursor',total:null,sourceScopeComplete:false});
const live=()=>({version:1,kind:'japan-drive-live-v1',release:runtime,nonce:binding.nonce,
 generationManifestSha256:binding.generationManifestSha256,oracleSha256:binding.oracleSha256,city,viewports:[390,1280],passed:true,
 ...Object.fromEntries(flags.map(k=>[k,true])),queries:['awd','fwd'].map((drive,i)=>({drive,url:japanDriveCatalogUrl(drive),passed:true,
  rows:24,idsSha256:['d','e'][i].repeat(64),total:null,hasMore:true,sourceState:'source_incomplete',sourceScopeComplete:false})),
 browserObservations:['awd','fwd','back'].flatMap(label=>[390,1280].map(width=>({label,width,drive:label==='fwd'?'fwd':'awd',
  rows:24,idsSha256:(label==='fwd'?'e':'d').repeat(64),countStatus:'partial'}))),
 productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:4,siteRequests:180,elapsedMs:12000,
 checkedAt:'2026-12-08T00:01:00.000Z'});

test('drive live URL stays global, explicitly Japanese and bounded to the requested first page',()=>{
 for(const drive of ['awd','fwd']){
  const url=new URL(japanDriveApiUrl(drive),'https://avtocena.com');assert.equal(url.pathname,'/api/catalog/search');
  assert.deepEqual(Object.fromEntries(url.searchParams),{drive,sort:'totalRub',city,market:'japan',pageSize:'24',page:'1'});
  assert.equal(japanDriveFilterUrlMatches(japanDriveCatalogUrl(drive),drive),true);
  const more=new URL(japanDriveCatalogUrl(drive));more.searchParams.set('page','2');more.searchParams.set('after','bound-cursor');
  assert.equal(japanDriveFilterUrlMatches(more,drive,{page:2}),true);
  for(const [key,value]of [['market','korea'],['make','Honda'],['model','STEP WAGON'],['chassis','RP7'],['drive','rwd'],['city','Москва'],['sort','year'],['page','3']]){
   const bad=new URL(more);bad.searchParams.set(key,value);assert.equal(japanDriveFilterUrlMatches(bad,drive,{page:2}),false,key);
  }
  for(const [key,value]of [['powerTo','160'],['auctionGrade','5'],['fuel','hybrid'],['yearFrom','2020']]){
   const bad=new URL(more);bad.searchParams.set(key,value);assert.equal(japanDriveFilterUrlMatches(bad,drive,{page:2}),false,'narrowing '+key);
  }
  for(const key of ['city','drive','sort','page']){const bad=new URL(more);bad.searchParams.append(key,bad.searchParams.get(key));
   assert.equal(japanDriveFilterUrlMatches(bad,drive,{page:2}),false,'duplicate '+key);}
  const hidden=new URL(more);hidden.searchParams.append('chassis','');hidden.searchParams.append('chassis','RP7');
  assert.equal(japanDriveFilterUrlMatches(hidden,drive,{page:2}),false);
 }
 for(const url of ['https://foreign.example/cars/japan','https://user@avtocena.com/cars/japan','https://avtocena.com/cars/japan#private'])
  assert.equal(japanDriveFilterUrlMatches(url,'awd'),false);
 assert.throws(()=>japanDriveApiUrl('rwd'),/drive/);
});

test('unknown, ambiguous, two-wheel, foreign or duplicate cars cannot pass AWD API acceptance',()=>{
 const good=search('awd');assert.equal(checkedJapanDriveSearch(good,'awd'),good);
 assert.equal(checkedJapanDriveSearch({...search('fwd'),hasMore:false,nextCursor:null},'fwd').total,null);
 for(const drive of [undefined,null,'fwd','rwd','4WD','unknown','awd|fwd'])
  assert.throws(()=>checkedJapanDriveSearch({...good,items:[{...good.items[0],drive}]},'awd'),/classification/);
 for(const change of [{market:'korea'},{id:'kcar-1'},{id:undefined}])
  assert.throws(()=>checkedJapanDriveSearch({...good,items:[{...good.items[0],...change}]},'awd'),/classification/);
 for(const change of [{ok:false},{items:[]},{items:[good.items[0],good.items[0]]},{page:2},{pageSize:100},{hasMore:'true'},
  {nextCursor:null}])assert.throws(()=>checkedJapanDriveSearch({...good,...change},'awd'),/search/);
 for(const change of [{total:-1},{total:'1'},{total:true},{total:1},{total:10000},{sourceScopeComplete:true},{sourceScopeComplete:undefined},
  {countSummary:{total:10000,upperBound:false}}])assert.throws(()=>checkedJapanDriveSearch({...good,...change},'awd'),/count_scope/);
 // A bounded partial source is honest unknown, not an invented zero or market total.
 assert.equal(checkedJapanDriveSearch(good,'awd').total,null);
 assert.equal(checkedJapanDriveSearch({...good,countSummary:{total:10000,upperBound:true}},'awd').total,null);
});

test('live proof binds both drive queries, all six viewport observations, city and unchanged hard budgets',()=>{
 const good=live();assert.equal(japanDriveLiveAcceptancePassed(good,binding),true);
 const bad=[{...good,version:true},{...good,release:retained.runtimeSha},{...good,nonce:'f'.repeat(32)},
  {...good,oracleSha256:'f'.repeat(64)},{...good,city:'Москва'},{...good,viewports:[390]},
  ...flags.map(k=>({...good,[k]:false})),{...good,apiRequests:21},{...good,siteRequests:241},{...good,elapsedMs:180001},
  {...good,apiRequests:3},{...good,siteRequests:3},{...good,productionMutations:1},{...good,directSupplierApiRequests:1},
  {...good,unexpectedRequests:1},{...good,browserObservations:good.browserObservations.slice(1)},
  {...good,browserObservations:good.browserObservations.map((row,i)=>i===5?{...row,width:390}:row)},
  {...good,browserObservations:good.browserObservations.map((row,i)=>i===4?{...row,idsSha256:'f'.repeat(64)}:row)},
  {...good,browserObservations:good.browserObservations.map((row,i)=>i===0?{...row,countStatus:'exact'}:row)},
  {...good,queries:good.queries.map((row,i)=>i===0?{...row,sourceState:'complete'}:row)},
  {...good,queries:good.queries.map((row,i)=>i===0?{...row,total:10000}:row)},
  {...good,queries:good.queries.map((row,i)=>i===0?{...row,sourceScopeComplete:true}:row)},
  {...good,queries:good.queries.map((row,i)=>i===0?{...row,rows:0}:row)},
  {...good,queries:good.queries.map((row,i)=>i===0?{...row,drive:'fwd'}:row)},
  {...good,queries:good.queries.map((row,i)=>i===0?{...row,url:row.url+'&chassis=RP7'}:row)},
  {...good,queries:good.queries.map(row=>({...row,rows:1})),browserObservations:good.browserObservations.map(row=>({...row,rows:true}))}];
 assert.deepEqual(bad.map(value=>japanDriveLiveAcceptancePassed(value,binding)),bad.map(()=>false));
 for(const checkedAt of ['invalid','2026-12-07T23:59:59.000Z','2026-12-08T00:03:00.001Z'])
  assert.equal(japanDriveLiveAcceptancePassed({...good,checkedAt},binding),false);
 if(japanDriveBindingReady()){
  const plan={...retained,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,runtimeDiffSha256:exact.runtimeDiffSha256,
   retainedRuntime:exact.retainedRuntime,runtimeFiles:[...JAPAN_DRIVE_CODE_PATHS],nonce:binding.nonce,generationManifestSha256:binding.generationManifestSha256};
  const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);print(json.dumps([bool(m.japan_drive_live_passed(row,v['plan'],v['oracle'])) for row in v['reports']]))`;
  const result=spawnSync('python3',['-I','-B','-c',python,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
   {encoding:'utf8',timeout:20000,input:JSON.stringify({plan,oracle:binding.oracleSha256,reports:[good,...bad]})});
  assert.equal(result.status,0,result.stderr||result.stdout);assert.deepEqual(JSON.parse(result.stdout),[true,...bad.map(()=>false)]);
 }
});

test('drive failure diagnostics preserve explicit budget cause without reading arbitrary exception fields',()=>{
 const state={phase:'fwd_browser',viewport:1280};
 assert.deepEqual(japanDriveFailureDiagnostic(Error('japan_drive_live_classification'),state),{...state,errorCode:'japan_drive_live_classification'});
 assert.deepEqual(japanDriveFailureDiagnostic(Error('PRIVATE_HTTP_TOKEN'),{...state,budgetExceeded:true}),{...state,errorCode:'japan_drive_live_budget'});
 let reads=0;const object=Object.defineProperty({},'message',{get(){reads++;throw Error('PRIVATE');}});
 const proxy=new Proxy({},{getOwnPropertyDescriptor(){reads++;throw Error('PRIVATE');}});
 for(const error of [object,proxy,'PRIVATE',null])assert.deepEqual(japanDriveFailureDiagnostic(error,state),{...state,errorCode:'japan_drive_live_operation_failed'});
 assert.equal(reads,0);
});

test('browser timeout is a finite category without exporting message, stack or reading name accessors',()=>{
 const state={phase:'owner_unfiltered_navigation',viewport:1280};
 const timeout=Object.assign(Error('PRIVATE_URL_AND_RECEIPT'),{name:'TimeoutError',request:'PRIVATE_HEADERS'});
 assert.deepEqual(japanDriveFailureDiagnostic(timeout,state),{...state,errorCode:'japan_drive_live_browser_timeout'});
 assert.deepEqual(japanDriveFailureDiagnostic(timeout,{...state,budgetExceeded:true}),{...state,errorCode:'japan_drive_live_budget'});
 const explicit=Object.assign(Error('japan_drive_live_visitor_restricted'),{name:'TimeoutError'});
 assert.deepEqual(japanDriveFailureDiagnostic(explicit,state),{...state,errorCode:'japan_drive_live_visitor_restricted'});
 let reads=0;
 const getter=()=>{reads++;throw Error('PRIVATE');};
 const accessor=Object.defineProperty(Error('PRIVATE'),'name',{get:getter});
 const inherited=Object.create(Object.defineProperty({},'name',{get:getter}));
 const proxy=new Proxy(timeout,{getOwnPropertyDescriptor:getter,get:getter});
 for(const error of [accessor,inherited,proxy,Object.assign(Error('PRIVATE'),{name:'PRIVATE_UNKNOWN_NAME'})])
  assert.deepEqual(japanDriveFailureDiagnostic(error,state),{...state,errorCode:'japan_drive_live_operation_failed'});
 assert.equal(reads,0);
});

const failedState={phase:'awd_api',viewport:null};
const privateMarker='PRIVATE_RESPONSE_CREDENTIAL_OR_URL';
const jsonResponse=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
async function captureFailure(operation){let original;await assert.rejects(operation,error=>{original=error;return true;});return original;}
const requestOptions=fetcher=>({fetcher,deadline:181000,requestOrdinal:2,now:()=>1000});
const sourceFailure=()=>({version:1,requestId:'11111111-1111-4111-8111-111111111111',queryHash:'d'.repeat(64),table:'stats',kind:'list',page:1,pageSize:24,
 startedAt:'2026-12-08T13:34:41.000Z',finishedAt:'2026-12-08T13:34:42.000Z',stage:'supplier',supplierAttempted:true,outcome:'unavailable',reason:'http_500',
 httpFailure:{httpStatus:500,responseValidation:{version:1,phase:'http_status',code:'non_success_status',httpBody:{inspectedBytes:0,truncated:false,
  stop:'no_body',gzip:false,sqlSyntax:false,unknownColumn:false,unsupportedQuery:false,accessRefusal:false,credentialError:false,shortBotOrBan:false}}}});

test('catalog requests use 90 seconds, health 30, both capped by the unchanged remaining total budget',async t=>{
 assert.equal(japanDriveRequestTimeoutMs('catalog_search',{deadline:181000,now:1000}),90000);
 assert.equal(japanDriveRequestTimeoutMs('health',{deadline:181000,now:1000}),30000);
 for(const kind of ['catalog_search','health']){
  assert.equal(japanDriveRequestTimeoutMs(kind,{deadline:1250,now:1000}),250);
  for(const deadline of [1000,999,Infinity,NaN])assert.throws(()=>japanDriveRequestTimeoutMs(kind,{deadline,now:1000}),/japan_drive_live_budget/);
 }
 const nativeTimeout=AbortSignal.timeout.bind(AbortSignal),observed=[];
 t.mock.method(AbortSignal,'timeout',ms=>{observed.push(ms);return nativeTimeout(ms);});
 let requests=0;
 const fetcher=async(url,options)=>{requests++;assert.equal(url.origin,'https://avtocena.com');
  assert.equal(options.method,'GET');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');
  assert.equal(options.body,undefined);assert.equal(options.headers,undefined);assert.ok(options.signal instanceof AbortSignal);
  return jsonResponse({ok:true});};
 for(const relative of ['/api/health',japanDriveApiUrl('awd'),japanDriveApiUrl('fwd')])
  assert.deepEqual(await readJapanDriveLiveJson(relative,requestOptions(fetcher)),{ok:true});
 assert.deepEqual(observed,[30000,90000,90000]);assert.equal(requests,3);
 await assert.rejects(()=>readJapanDriveLiveJson(japanDriveApiUrl('awd'),{...requestOptions(fetcher),deadline:1000}),/japan_drive_live_budget/);
 assert.equal(requests,3);
});

test('transport and stream failures retain the original exception without copying private exception fields',async()=>{
 for(const stage of ['fetch','body']){
  const original=Object.assign(new DOMException(privateMarker,'TimeoutError'),{request:{httpStatus:200,headers:privateMarker}});
  const fetcher=async()=>{if(stage==='fetch')throw original;
   return {status:200,headers:new Headers({'content-type':'application/json'}),body:(async function*(){yield Buffer.from('{');throw original;})()};};
  const caught=await captureFailure(()=>readJapanDriveLiveJson(japanDriveApiUrl('awd'),requestOptions(fetcher)));
  assert.equal(caught,original);const diagnostic=japanDriveFailureDiagnostic(caught,failedState);
  assert.equal(diagnostic.errorCode,'japan_drive_live_'+(stage==='fetch'?'transport':'response_body'));
  assert.deepEqual(diagnostic.request,{kind:'catalog_search',drive:'awd',requestOrdinal:2,stage,httpStatus:stage==='fetch'?null:200,
   mimeCategory:stage==='fetch'?null:'json',elapsedMs:0,timeoutMs:90000,ownAbort:false});
  assert.equal(JSON.stringify(diagnostic).includes(privateMarker),false);
 }
});

test('a timeout is reported only from the request owned signal, never an exception name',async()=>{
 let original,clock=1000;
 const fetcher=async(_url,{signal})=>{await new Promise(resolve=>setTimeout(resolve,5));clock+=5;
  assert.equal(signal.aborted,true);original=signal.reason;throw original;};
 const caught=await captureFailure(()=>readJapanDriveLiveJson(japanDriveApiUrl('awd'),{
  fetcher,deadline:1001,requestOrdinal:2,now:()=>clock}));
 assert.equal(caught,original);const diagnostic=japanDriveFailureDiagnostic(caught,failedState);
 assert.equal(diagnostic.errorCode,'japan_drive_live_request_timeout');assert.equal(diagnostic.request.stage,'fetch');
 assert.equal(diagnostic.request.ownAbort,true);assert.equal(diagnostic.request.timeoutMs,1);assert.equal(diagnostic.request.elapsedMs,5);
 assert.equal(japanDriveFailureDiagnostic(caught,{...failedState,budgetExceeded:true}).errorCode,'japan_drive_live_budget');
});

test('malformed JSON and oversized success bodies remain failures with bounded diagnostics',async()=>{
 const raw='{'+privateMarker;
 const error=await captureFailure(()=>readJapanDriveLiveJson(japanDriveApiUrl('awd'),requestOptions(async()=>
  new Response(raw,{headers:{'content-type':'application/json'}}))));
 assert.ok(error instanceof SyntaxError);const diagnostic=japanDriveFailureDiagnostic(error,failedState);
 assert.equal(diagnostic.errorCode,'japan_drive_live_bad_json');assert.equal(diagnostic.request.stage,'json');
 assert.equal(diagnostic.request.httpStatus,200);assert.equal(diagnostic.request.ownAbort,false);
 assert.equal(JSON.stringify(diagnostic).includes(privateMarker),false);
 const oversized=await captureFailure(()=>readJapanDriveLiveJson(japanDriveApiUrl('awd'),requestOptions(async()=>
  new Response(Buffer.alloc(4*1024**2+1),{headers:{'content-type':'application/json'}}))));
 const bounded=japanDriveFailureDiagnostic(oversized,failedState);
 assert.equal(bounded.errorCode,'japan_drive_live_response_size');assert.equal(bounded.request.stage,'body');
 assert.equal(bounded.request.responseEvidence,undefined);
});

test('HTTP 503 keeps its failure while projecting only the same response finite receipt and pipeline fields',async()=>{
 const receipt=sourceFailure(),pipeline={version:1,kind:'japan-pipeline-failure-v1',stage:'source_read',category:'unexpected'};
 const payload={ok:false,error:'japan_search_unavailable',reason:'http_500',sourceReceipt:receipt,pipelineFailureDiagnostic:pipeline,
  privateMessage:privateMarker,headers:{authorization:privateMarker},sourceUrl:privateMarker};
 let requests=0,checks=0;
 const error=await captureFailure(()=>readJapanDriveLiveJson(japanDriveApiUrl('awd'),{
  ...requestOptions(async()=>{requests++;return jsonResponse(payload,503);}),check:()=>{checks++;return search('awd');}}));
 assert.equal(error.message,'japan_drive_live_http');assert.equal(requests,1);assert.equal(checks,0);
 const diagnostic=japanDriveFailureDiagnostic(error,failedState),evidence=diagnostic.request.responseEvidence;
 assert.equal(diagnostic.errorCode,'japan_drive_live_http');assert.equal(diagnostic.request.httpStatus,503);assert.equal(diagnostic.request.stage,'json');
 assert.deepEqual(evidence.pageReadEvidence.receipts,[receipt]);assert.deepEqual(evidence.pipelineFailureDiagnostic,pipeline);
 assert.equal(evidence.pageReadEvidence.reason,'http_500');assert.equal(diagnostic.request.bodyFailure,undefined);
 assert.equal(JSON.stringify(diagnostic).includes(privateMarker),false);
 const invalid=await captureFailure(()=>readJapanDriveLiveJson(japanDriveApiUrl('awd'),requestOptions(async()=>jsonResponse({
  ...payload,reason:privateMarker,sourceReceipt:{...receipt,reason:privateMarker},pipelineFailureDiagnostic:{...pipeline,category:privateMarker}},503))));
 const sanitized=japanDriveFailureDiagnostic(invalid,failedState);
 assert.deepEqual(sanitized.request.responseEvidence.pageReadEvidence.receipts,[]);
 assert.equal(sanitized.request.responseEvidence.pipelineFailureDiagnostic,undefined);assert.equal(JSON.stringify(sanitized).includes(privateMarker),false);
});

test('an unreadable HTTP error body cannot replace HTTP failure, and non JSON bodies are not inspected',async()=>{
 const malformed=await captureFailure(()=>readJapanDriveLiveJson(japanDriveApiUrl('awd'),requestOptions(async()=>
  new Response('{'+privateMarker,{status:503,headers:{'content-type':'application/json'}}))));
 assert.equal(malformed.message,'japan_drive_live_http');const diagnostic=japanDriveFailureDiagnostic(malformed,failedState);
 assert.equal(diagnostic.errorCode,'japan_drive_live_http');assert.equal(diagnostic.request.httpStatus,503);
 assert.equal(diagnostic.request.bodyFailure,'bad_json');assert.equal(diagnostic.request.responseEvidence,undefined);
 assert.equal(JSON.stringify(diagnostic).includes(privateMarker),false);
 let reads=0;const nonJson={status:503,headers:new Headers({'content-type':'text/plain; private='+privateMarker}),
  get body(){reads++;throw Error(privateMarker);}};
 const rejected=await captureFailure(()=>readJapanDriveLiveJson(japanDriveApiUrl('awd'),requestOptions(async()=>nonJson)));
 assert.equal(reads,0);const withoutBody=japanDriveFailureDiagnostic(rejected,failedState);
 assert.equal(withoutBody.errorCode,'japan_drive_live_http');assert.equal(withoutBody.request.stage,'fetch');
 assert.equal(withoutBody.request.mimeCategory,'non_json');assert.equal(JSON.stringify(withoutBody).includes(privateMarker),false);
});

test('successful HTTP cannot hide failed classification; receipt observation never relaxes acceptance',async()=>{
 let original;const payload={...search('fwd'),sourceReceipt:sourceFailure()};
 const error=await captureFailure(()=>readJapanDriveLiveJson(japanDriveApiUrl('awd'),{
  ...requestOptions(async()=>jsonResponse(payload)),check:value=>{try{return checkedJapanDriveSearch(value,'awd');}catch(error){original=error;throw error;}}}));
 assert.equal(error,original);const diagnostic=japanDriveFailureDiagnostic(error,failedState);
 assert.equal(diagnostic.errorCode,'japan_drive_live_classification');assert.equal(diagnostic.request.httpStatus,200);
 assert.equal(diagnostic.request.responseEvidence.pageReadEvidence.receipts.length,1);
});

test('a failed real runner path writes passed false after two injected GETs and never reaches browser acceptance',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'avtocena-drive-live-unit-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const oracle=path.join(directory,'oracle.json'),output=path.join(directory,'report.json');
 await fs.writeFile(oracle,JSON.stringify({runtimeSha:runtime,generationManifestSha256:binding.generationManifestSha256}));
 let requests=0;
 const fetcher=async(url)=>{requests++;if(requests===1){assert.equal(url.pathname,'/api/health');
   return jsonResponse({ok:true,releaseSha:runtime,calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'});}
  assert.equal(requests,2);assert.equal(url.pathname,'/api/catalog/search');assert.equal(url.searchParams.get('drive'),'awd');
  return jsonResponse({ok:false,reason:'http_500',sourceReceipt:sourceFailure()},503);};
 await assert.rejects(()=>runJapanDriveLive({fetcher,environment:{EXPECTED_RELEASE_SHA:runtime,VERIFICATION_NONCE:binding.nonce,
  ORACLE_PATH:oracle,OUTPUT:output,PLAYWRIGHT_MODULE:'must-not-be-imported'}}),/japan_drive_live_http/);
 const report=JSON.parse(await fs.readFile(output,'utf8'));
 assert.equal(requests,2);assert.equal(report.apiRequests,2);assert.equal(report.siteRequests,2);assert.equal(report.passed,false);
 assert.equal(flags.every(key=>report[key]===false),true);assert.deepEqual(report.queries,[]);assert.deepEqual(report.browserObservations,[]);
 assert.equal(report.failureDiagnostic.phase,'awd_api');assert.equal(report.failureDiagnostic.request.timeoutMs,90000);
 assert.equal(report.failureDiagnostic.request.httpStatus,503);assert.equal(japanDriveLiveAcceptancePassed(report,binding),false);
});
