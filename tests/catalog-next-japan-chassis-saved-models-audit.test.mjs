import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {ADDED_PATHS,BASE_SHA,REFERENCE_RUNTIME_SHA,LIMIT,OBJECTS,FROZEN_CONTRACTS,loadFrozenContracts,
 verifyInvocation,requestUrl,createCoverage,diagnose} from '../scripts/catalog-next/japan-chassis-saved-models-audit-20261202.mjs';

const env={REGCLOUD_S3_ACCESS_KEY_ID:'UNITTESTKEY',REGCLOUD_S3_SECRET_ACCESS_KEY:'PRIVATE_CREDENTIAL_SENTINEL'};
const at='2026-12-02T11:20:00.000Z',capture='2026-12-02T11:40:00.000Z',clock=()=>Date.parse(capture);
const contracts=await loadFrozenContracts(),hash=value=>createHash('sha256').update(value).digest('hex');
const queryHash=(slot,letter='a')=>slot.toString(16).padStart(8,'0')+letter.repeat(56);
const card=(id='PRIVATE_RECORD_ID',make='Honda',model='Fit',chassisCode='GS6')=>({table:'stats',id,make,model,chassisCode,
 title:'PRIVATE_TITLE',finalPriceJpy:123456789,images:[{url:'https://private.invalid/photo'}],frameNumber:'PRIVATE_FRAME'});
const list=(slot,items=[card()],timestamp=at,letter='a')=>({hash:queryHash(slot,letter),value:{schemaVersion:2,observedAt:timestamp,items,
 page:1,pageSize:48,received:items.length,rejected:0,stale:false,sourceFields:['PRIVATE_INTERNAL'],quota:{counter:123}}});
const directory=(slot,models=[{make:'HONDA',model:'FIT',total:9}])=>({hash:queryHash(slot,'b'),value:{models,items:[],observedAt:at,
 page:1,pageSize:500,received:models.length,rejected:0,stale:false}});
const newCoverage=(extra={})=>createCoverage(contracts,{observedAt:capture,now:clock(),...extra});
function objectFor(input){
 const url=new URL(input);assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(url.search,'');assert.equal(url.hash,'');
 const object=OBJECTS.find(row=>url.pathname==='/avtocena-staging-8120751/'+row.key);assert(object);return object;
}
const response=value=>new Response(JSON.stringify(value),{status:200});

test('embedded contracts are exact cf1a bytes and execute the shared parser and picker unchanged',()=>{
 assert.equal(REFERENCE_RUNTIME_SHA,'cf1a2c03a1b36a46e7784aed801223fd161279fb');
 assert.deepEqual(FROZEN_CONTRACTS.map(row=>[row.path,row.sha256]),[
  ['apps/web/lib/catalog/ajes-chassis-protocol.ts','42c59cdf4454620ade2a96381ab97915c058039bf3a8af24634346cd9f7afae0'],
  ['apps/web/lib/catalog/japan-chassis-options.ts','1dd49d67e11bd695dcd10f4247d43eb94963dda8b3771d117ef29155a30b0f73']]);
 assert(FROZEN_CONTRACTS.every(row=>hash(row.source)===row.sha256));
 assert.deepEqual(contracts.parseAjesChassisCodes([{KUZOV:'GS6',TAG1:3}]),[{code:'GS6',total:3}]);
 assert.throws(()=>contracts.parseAjesChassisCodes([{KUZOV:null,TAG1:1},{KUZOV:'',TAG1:2}]),/invalid_chassis_directory/);
 assert.equal(contracts.checkedJapanChassisOptions({version:1,codes:['GS6'],observedAt:at,stale:true,complete:false}).codes[0],'GS6');
});

test('exact 256 fixed signed GETs, max4 concurrency, no listing, source, version, detail or writes',async()=>{
 const calls=[];let active=0,peak=0;
 const report=await diagnose({env,now:clock,keys:['private/CRM.json'],fetcher:async(input,options)=>{
  const object=objectFor(input);calls.push(object);active++;peak=Math.max(peak,active);
  assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert(options.signal instanceof AbortSignal);
  assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=UNITTESTKEY\//);
  await new Promise(resolve=>setImmediate(resolve));active--;
  if(object.pool==='list'&&object.slot===0)return response(list(0));
  if(object.pool==='models'&&object.slot===0)return response(directory(0));
  return new Response(null,{status:404});
 }});
 assert.equal(report.status,'complete');assert.equal(report.requests,256);assert.equal(calls.length,256);assert.equal(peak,4);assert.equal(report.peakConcurrency,4);
 assert.deepEqual(calls,OBJECTS);assert.equal(report.supplierRequests,0);assert.equal(report.writes,0);assert.equal(report.detailReads,0);
 assert.equal(report.objectListings,0);assert.equal(report.historyReads,0);assert.equal(report.coverage.scope.allRequestedSlotsRead,true);
 assert.equal(report.coverage.summary.allSavedKnownCodesPassBaseline,true);assert.equal(report.coverage.summary.knownModels,1);
 assert.equal(report.coverage.summary.denominatorCompleteForCurrentSource,false);assert.equal(report.coverage.contract.candidateTested,false);
 assert.equal(report.coverage.contract.liveSiteAcceptanceEstablished,false);assert.equal(report.coverage.contract.originalSupplierGroupsRecovered,false);
 for(const secret of ['PRIVATE_RECORD_ID','PRIVATE_TITLE','123456789','private.invalid','PRIVATE_FRAME','PRIVATE_INTERNAL','PRIVATE_CREDENTIAL_SENTINEL','UNITTESTKEY'])assert(!JSON.stringify(report).includes(secret));
 assert.deepEqual(report.coverage.models[0].codes,['GS6']);assert.equal(report.coverage.models[0].savedCodeCoverage,'pass');
});

test('denominator includes saved names without cards as unknown, and cards absent from names are disclosed',()=>{
 const coverage=newCoverage();coverage.accept(OBJECTS[0],list(0,[card(),card('SECOND','Toyota','Aqua','NHP10')]));
 coverage.accept(OBJECTS[128],directory(0,[{make:'HONDA',model:'FIT',total:9},{make:'HONDA',model:'N BOX',total:20}]));
 const result=coverage.finish({allSlotsRead:true});
 assert.equal(result.summary.knownModels,3);assert.equal(result.summary.directoryKnownModels,2);assert.equal(result.summary.cardObservedModels,2);
 assert.equal(result.summary.directoryModelsWithoutSavedCards,1);assert.equal(result.summary.cardModelsAbsentFromSavedDirectories,1);
 assert.deepEqual(result.summary.modelChecks,{pass:2,fail:0,unknown:1});
 assert.equal(result.models.find(row=>row.model==='N BOX').baselineParserCheck,'unknown');
 assert.equal(result.summary.denominatorCompleteForCurrentSource,false);
});

test('all retained pages are inspected while duplicates are counted internally without exporting identities',()=>{
 const coverage=newCoverage(),saved=list(0);
 saved.previous=[list(0,[card('OLDER_RECORD','Honda','Fit','GK5')],'2026-12-01T11:00:00.000Z','c'),
  list(0,[card()],'2026-12-02T11:10:00.000Z','d'),list(0,[card('ANOTHER','Honda','Fit','')],at,'e')];
 coverage.accept(OBJECTS[0],saved);const result=coverage.finish({allSlotsRead:true});
 assert.equal(result.observations.listEntries,4);assert.equal(result.observations.storedRowObservations,4);assert.equal(result.observations.latestUniqueRecords,3);
 assert.equal(result.observations.duplicateRecordObservations,1);assert.equal(result.observations.unknownCodeRows,1);
 assert.deepEqual(result.models[0].codes,['GK5','GS6']);assert.equal(result.models[0].savedCodeCoverage,'unknown');
 assert.equal(result.summary.allSavedKnownCodesPassBaseline,true);assert.equal(result.summary.unknownCodesRemain,true);
 assert(!JSON.stringify(result).includes('OLDER_RECORD'));assert(!JSON.stringify(result).includes('PRIVATE_RECORD_ID'));
 assert.deepEqual(coverage.finish({allSlotsRead:true}),result);
});

test('equal-timestamp conflicting observations stay ambiguous independent of arrival order',()=>{
 const a=list(0,[card('SAME_PRIVATE_ID','Honda','Fit','GS6')]),b=list(1,[card('SAME_PRIVATE_ID','Toyota','Aqua','NHP10')]);
 const first=newCoverage(),second=newCoverage();first.accept(OBJECTS[0],a);first.accept(OBJECTS[1],b);second.accept(OBJECTS[1],b);second.accept(OBJECTS[0],a);
 const one=first.finish({allSlotsRead:true}),two=second.finish({allSlotsRead:true});assert.deepEqual(one,two);
 assert.equal(one.observations.latestUniqueRecords,1);assert.equal(one.observations.ambiguousLatestRecords,1);assert.equal(one.observations.recordsWithConflictingObservations,1);
 assert(one.models.every(row=>row.latestUniqueRecords===0));assert(!JSON.stringify(one).includes('SAME_PRIVATE_ID'));
});

test('differently dated results with the same query hash are both inspected',()=>{
 const coverage=newCoverage();coverage.accept(OBJECTS[0],{...directory(0),hash:queryHash(0,'b')});
 coverage.accept(OBJECTS[128],directory(0,[{make:'HONDA',model:'FIT',total:1},{make:'HONDA',model:'N BOX',total:2}]));
 const result=coverage.finish({allSlotsRead:true});assert.equal(result.summary.directoryKnownModels,2);assert.equal(result.observations.repeatedQueryEntries,1);
 assert.equal(result.observations.directoryRows,3);
});

test('unknown and malformed codes remain explicit without exposing malformed strings',()=>{
 const coverage=newCoverage();coverage.accept(OBJECTS[0],list(0,[card('A','Honda','Fit','GS6'),card('B','Honda','Fit',''),
  card('C','Honda','Fit',' GS6 '),card('D','Honda','Fit','https://private.invalid/token'),card('E','Honda','Fit',123),
  card('F','Honda','Fit','X'.repeat(81))]));
 const result=coverage.finish({allSlotsRead:true});assert.equal(result.observations.unknownCodeRows,1);assert.equal(result.observations.invalidCodeRows,4);
 assert.equal(result.models[0].savedCodeCoverage,'fail');assert.equal(result.summary.allSavedKnownCodesPassBaseline,false);
 assert.deepEqual(result.models[0].invalidCategories,{needs_trim:1,forbidden_characters:1,not_string:1,too_long:1});
 assert(!JSON.stringify(result).includes('private.invalid'));assert(!JSON.stringify(result).includes(' GS6 '));assert(!JSON.stringify(result).includes('X'.repeat(81)));
});

test('invalid names and retired MAIN records are counted without false model coverage',()=>{
 const coverage=newCoverage();coverage.accept(OBJECTS[0],list(0,[card('A','Honda','Fit','GS6'),card('B','Honda','PRIVATE_MODEL_WITH_UNDERSCORES','GS6'),
  {...card('C'),table:'main'},null]));
 coverage.accept(OBJECTS[128],directory(0,[{make:'Honda',model:'Fit',total:1},{make:'',model:'Missing',total:2},{make:'Toyota',model:'Aqua',total:-1}]));
 const result=coverage.finish({allSlotsRead:true});assert.equal(result.observations.excludedMainRows,1);assert.equal(result.observations.invalidRows,1);
 assert.equal(result.observations.invalidModelIdentities,1);assert.equal(result.observations.invalidDirectoryIdentities,1);assert.equal(result.observations.directoryTotalInvalidRows,1);
 assert.equal(result.summary.allSavedKnownCodesPassBaseline,false);assert(!JSON.stringify(result).includes('PRIVATE_MODEL_WITH_UNDERSCORES'));
});

test('bounded cache envelope/page validation refuses mismatched slots and oversized histories',()=>{
 const coverage=newCoverage();
 for(const saved of [{...list(0),hash:queryHash(1)}, {...list(0),previous:Array(4).fill(list(0))},
  {...list(0),value:{...list(0).value,items:Array(49).fill(card())}}, {...list(0),value:{...list(0).value,observedAt:'2026-12-03T00:00:00.000Z'}}])assert.throws(()=>coverage.accept(OBJECTS[0],saved));
 assert.throws(()=>newCoverage().accept(OBJECTS[128],{...directory(0),previous:[directory(0)]}),/cache_history_invalid/);
 assert.throws(()=>newCoverage().accept(OBJECTS[128],directory(0,Array(501).fill({make:'Honda',model:'Fit',total:1}))),/model_page_invalid/);
});

test('a successful saved page written after audit start is accepted at its actual object-read time',()=>{
 const later='2026-12-02T11:41:00.000Z',coverage=newCoverage({clock:()=>Date.parse(later)});
 coverage.accept(OBJECTS[0],list(0,[card()],later));const result=coverage.finish({allSlotsRead:true});
 assert.equal(result.observations.latestObservation,later);assert.equal(result.observations.observationsWithin30Minutes,1);
 assert.equal(result.observations.freshnessBasis,'age_at_each_object_read');
});

test('request scope rejects arbitrary keys, query parameters, more slots and method overrides',()=>{
 for(const object of [{...OBJECTS[0],key:OBJECTS[0].key+'?versionId=x'}, {...OBJECTS[0],slot:128},
  {...OBJECTS[0],key:'private/CRM.json'},{...OBJECTS[0],method:'POST'}, {...OBJECTS[0],pool:'detail'}])assert.throws(()=>requestUrl(object),/request_scope/);
 assert.equal(new Set(OBJECTS.map(row=>requestUrl(row).href)).size,256);
 assert.equal(LIMIT.totalBytes,256*LIMIT.objectBytes);assert.equal(LIMIT.totalMs,180000);assert.equal(LIMIT.concurrency,4);
});

test('missing credentials cause zero reads',async()=>{
 let count=0;const report=await diagnose({env:{},now:clock,fetcher:async()=>{count++;throw Error('UNEXPECTED');}});
 assert.equal(count,0);assert.equal(report.status,'diagnostic_failed');assert.equal(report.errorCode,'credentials_missing');
});

test('byte limits cancel before parsing; every failed slot invalidates all-slots coverage',async()=>{
 let cancelled=0;
 const report=await diagnose({env,now:clock,fetcher:async input=>{
  const object=objectFor(input);
  if(object.pool==='list'&&object.slot===0)return {status:200,headers:new Headers({'content-length':String(LIMIT.objectBytes+1)}),body:{cancel:async()=>{cancelled++;},getReader(){throw Error('MUST_NOT_READ');}}};
  return new Response(null,{status:404});
 }});
 assert.equal(cancelled,1);assert.equal(report.requests,256);assert.equal(report.records[0].readStatus,'byte_limit');
 assert.equal(report.status,'completed_with_read_errors');assert.equal(report.coverage.scope.allRequestedSlotsRead,false);assert.equal(report.coverage.summary.allSavedKnownCodesPassBaseline,false);
});

test('stream oversize, gzip, redirects, invalid JSON and private exceptions do not leak',async()=>{
 const cases=[()=>new Response('x'.repeat(LIMIT.objectBytes+1)),()=>new Response('{}',{headers:{'content-encoding':'gzip'}}),
  ()=>({status:200,redirected:true,url:'https://private.invalid/',headers:new Headers(),body:{cancel:async()=>{}}}),
  ()=>new Response('PRIVATE_INVALID_JSON'),()=>{throw Error('PRIVATE_EXCEPTION_WITH_SECRET');}];
 const report=await diagnose({env,now:clock,fetcher:async input=>{
  const object=objectFor(input);return object.pool==='list'&&object.slot<cases.length?cases[object.slot]():new Response(null,{status:404});
 }});
 assert.deepEqual(report.records.slice(0,5).map(row=>row.readStatus),['byte_limit','response_encoding','response_destination','record_invalid','storage_read_failed']);
 assert(!JSON.stringify(report).includes('PRIVATE_'));assert(!JSON.stringify(report).includes('private.invalid'));
 assert.equal(report.requests,256);assert.equal(report.readErrors.length,5);
});

test('180-second shared watchdog prevents later calls, without retries or outputting transport secrets',async()=>{
 let current=clock(),calls=0;
 const report=await diagnose({env,now:()=>current,fetcher:async()=>{calls++;current+=LIMIT.totalMs+1;return new Response(null,{status:404});}});
 assert.equal(calls,1);assert.equal(report.requests,1);assert.equal(report.records.length,256);
 assert.equal(report.status,'diagnostic_failed');assert.equal(report.errorCode,'deadline');assert(report.records.every(row=>row.readStatus==='deadline'));
 assert.equal(report.coverage,null);
});

test('last body read crossing the shared deadline cannot return complete before the timer callback runs',async()=>{
 let current=clock();
 const report=await diagnose({env,now:()=>current,fetcher:async input=>{
  const object=objectFor(input);
  if(object.pool!=='models'||object.slot!==127)return new Response(null,{status:404});
  const body=Buffer.from(JSON.stringify(directory(127)));let read=0;
  return {status:200,headers:new Headers({'content-length':String(body.length)}),body:{getReader(){return {
   async read(){if(read++===0)return {done:false,value:body};current+=LIMIT.totalMs;return {done:true};},async cancel(){},
  };}}};
 }});
 assert.equal(report.requests,256);assert.equal(report.records.at(-1).readStatus,'deadline');
 assert.equal(report.status,'diagnostic_failed');assert.equal(report.errorCode,'deadline');assert.equal(report.coverage,null);
});

test('synchronous finalization crossing the deadline cannot publish a successful coverage verdict',async t=>{
 let current=clock();const Original=globalThis.URLSearchParams;
 t.mock.method(globalThis,'URLSearchParams',function(...args){current+=LIMIT.totalMs;return new Original(...args);});
 const report=await diagnose({env,now:()=>current,fetcher:async input=>{
  const object=objectFor(input);return object.pool==='list'&&object.slot===0?response(list(0)):new Response(null,{status:404});
 }});
 assert.equal(report.requests,256);assert.equal(report.records[0].readStatus,'ok');
 assert.equal(report.status,'diagnostic_failed');assert.equal(report.errorCode,'deadline');assert.equal(report.coverage,null);
});

const invocationEnv={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',
 GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'inspect',GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/'+ADDED_PATHS[0]+'@refs/heads/main',
 GITHUB_RUN_ID:'1234',GITHUB_SHA:'b'.repeat(40)};
const git=args=>args[0]==='rev-parse'?invocationEnv.GITHUB_SHA:args[0]==='show'?BASE_SHA:args[0]==='diff'?'':ADDED_PATHS.map(name=>'A\t'+name).join('\n');
test('admission permits exactly three new paths in one child of f71e on main push attempt1',()=>{
 assert.equal(verifyInvocation({env:invocationEnv,git}).sourceParent,'f71e337a4483cecb6f95d50bc7fa3a2fd72b3858');
 for(const [key,value] of Object.entries({GITHUB_REPOSITORY:'other/repo',GITHUB_REPOSITORY_ID:'1',GITHUB_REF:'refs/heads/dev',GITHUB_EVENT_NAME:'workflow_dispatch',
  GITHUB_RUN_ATTEMPT:'2',GITHUB_JOB:'other',GITHUB_WORKFLOW_REF:'different',GITHUB_RUN_ID:'0',GITHUB_SHA:'bad'}))assert.throws(()=>verifyInvocation({env:{...invocationEnv,[key]:value},git}),/invocation_rejected/);
 assert.throws(()=>verifyInvocation({env:invocationEnv,git:args=>args[0]==='show'?BASE_SHA+' '+'c'.repeat(40):git(args)}),/source_parent_mismatch/);
 assert.throws(()=>verifyInvocation({env:invocationEnv,git:args=>args[0]==='diff'?'scripts/other.mjs':git(args)}),/source_worktree_mismatch/);
 for(const extra of ['\nM\tscripts/catalog-next/china-code-release.mjs','\nA\tdocs/markets/current.md'])assert.throws(()=>verifyInvocation({env:invocationEnv,git:args=>args[0]==='diff-tree'?git(args)+extra:git(args)}),/source_delta_mismatch/);
});

test('phase1 bytes remain frozen; phase2 workflow checks tests before its separate secret step',async()=>{
 const prior=[['scripts/catalog-next/japan-chassis-saved-audit-20261202.mjs','a90d1322911e47f2621dc20e717bc2515a616e4547cef0ab612beb9c2129dbeb'],
  ['tests/catalog-next-japan-chassis-saved-audit.test.mjs','1134938f481a618a0df6b383562214da24d9f1c892d26f1a316f20d094c625e2'],
  ['.github/workflows/japan-chassis-saved-audit-20261202.yml','993e0cd2ee9965716959c32a02e914d780adff0b8913dbda2e11f28cc5ad754d']];
 for(const [name,expected] of prior)assert.equal(hash(await readFile(new URL('../'+name,import.meta.url))),expected);
 const workflow=await readFile(new URL('../'+ADDED_PATHS[0],import.meta.url),'utf8');
 assert(!/workflow_dispatch:|schedule:|npm |npx |curl |wget /m.test(workflow));assert(workflow.includes('timeout-minutes: 5'));
 assert(workflow.includes('fetch-depth: 2'));assert(workflow.includes('persist-credentials: false'));assert(workflow.includes("github.run_attempt == '1'"));
 assert(workflow.indexOf('node --test')<workflow.indexOf('REGCLOUD_S3_ACCESS_KEY_ID:'));assert(workflow.indexOf(' --verify')<workflow.indexOf('REGCLOUD_S3_ACCESS_KEY_ID:'));
});
