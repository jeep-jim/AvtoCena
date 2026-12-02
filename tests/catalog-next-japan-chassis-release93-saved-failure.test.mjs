import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {BASE_SHA,HELPER_SHA,EXPECTED_SQL_SHA,EXPECTED_CACHE_SHA,WINDOW,PATHS,LIMIT,OBJECTS,verifyInvocation,sanitize,requestUrl,diagnose}
 from '../scripts/catalog-next/japan-chassis-release93-saved-failure-20261202.mjs';
const env={REGCLOUD_S3_ACCESS_KEY_ID:'UNITTESTKEY',REGCLOUD_S3_SECRET_ACCESS_KEY:'PRIVATE_CREDENTIAL_SENTINEL'};
const clock=()=>Date.parse('2026-12-02T13:25:00.000Z'),at='2026-12-02T13:18:35.500Z';
const failure={table:'stats',kind:'chassis',page:1,pageSize:500,startedAt:at,finishedAt:at,outcome:'invalid_response',httpStatus:200,providerCode:null,
 sql:'PRIVATE_SQL',clientIp:'203.0.113.17',endpoint:'https://private.invalid/source',body:'PRIVATE_BODY',
 responseValidation:{version:1,phase:'aggregate_shape',code:'total_invalid',rootKind:'array',rowCount:34,wireBytes:512,decodedBytes:512}};
const aggregate={observedAt:at,array:true,length:34,fields:['KUZOV','TAG1'],numeric:{TAG1:1}};
const cache={hash:EXPECTED_CACHE_SHA,value:{page:1,pageSize:500,received:1,rejected:0,stale:false,observedAt:at,chassis:[{code:'PRIVATE_CODE',total:1}]}};
const objectFor=input=>{const url=new URL(input);assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(url.search,'');return OBJECTS.find(row=>url.pathname==='/avtocena-staging-8120751/'+row.key);};
const payload=object=>object.type==='failure'?failure:object.type==='aggregate'?aggregate:cache;
const answer=object=>new Response(JSON.stringify(payload(object)));

test('exact four signed fixed GETs with max2 concurrency and no other reads/writes',async()=>{
 const calls=[];let active=0,peak=0;
 const report=await diagnose({env,now:clock,keys:['private/CRM.json'],fetcher:async(input,options)=>{
  const object=objectFor(input);assert(object);calls.push(object.slot);active++;peak=Math.max(peak,active);
  assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert(options.signal instanceof AbortSignal);
  assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=UNITTESTKEY\//);
  await new Promise(resolve=>setImmediate(resolve));active--;return answer(object);
 }});
 assert.equal(report.status,'complete');assert.equal(report.requests,4);assert.equal(report.peakConcurrency,2);assert.equal(peak,2);
 assert.deepEqual(calls,OBJECTS.map(row=>row.slot));assert.equal(report.records.length,4);
 for(const key of ['supplierRequests','publicRequests','writes','objectListings','versionReads','detailReads'])assert.equal(report[key],0);
 assert.equal(report.records[0].responseValidationPhase,'aggregate_shape');assert.equal(report.records[0].inIncidentWindow,true);
 assert.equal(report.records[0].matchesExpectedFitQuery,false);assert.equal(report.records[3].matchesExpectedFitCache,true);
 for(const secret of ['PRIVATE_SQL','PRIVATE_BODY','PRIVATE_CODE','203.0.113.17','private.invalid','PRIVATE_CREDENTIAL_SENTINEL','UNITTESTKEY'])assert(!JSON.stringify(report).includes(secret));
 assert.equal(report.attribution,'saved_time_and_query_hash_only_not_visitor_identity');
});

test('general stats failure preserves actual stage kind; unsafe optional fields never escape',()=>{
 const result=sanitize(OBJECTS[1],{...failure,kind:'models',responseValidation:{...failure.responseValidation,secret:'PRIVATE_SECRET'}});
 assert.equal(result.kind,'models');assert.equal(result.responseValidation,null);assert.equal(result.responseValidationPhase,null);
 assert.throws(()=>sanitize(OBJECTS[0],{...failure,kind:'models'}),/failure_scope_invalid/);
 assert.throws(()=>sanitize(OBJECTS[1],{...failure,table:'main'}),/failure_scope_invalid/);
 assert(!JSON.stringify(result).includes('PRIVATE_SECRET'));
});

test('new exact observer interval overrides the old diagnostic window and never establishes visitor identity',()=>{
 assert.equal(WINDOW.from,'2026-12-02T13:18:34.710Z');assert.equal(WINDOW.to,'2026-12-02T13:18:36.679Z');
 for(const observedAt of ['2026-12-02T11:19:03.775Z','2026-12-02T13:18:34.709Z','2026-12-02T13:18:36.680Z'])
  assert.equal(sanitize(OBJECTS[2],{...aggregate,observedAt}).inIncidentWindow,false);
 assert.equal(sanitize(OBJECTS[2],aggregate).inIncidentWindow,true);
 assert.equal(sanitize(OBJECTS[2],aggregate).queryBinding,'not_recorded');
 const unrelated=sanitize(OBJECTS[3],{...cache,hash:'f'.repeat(64)});assert.equal(unrelated.matchesExpectedFitCache,false);
 assert.equal(unrelated.rawCodesExported,false);assert.equal(unrelated.selectionAttribution,'hash_comparison_only');
 assert.equal(EXPECTED_SQL_SHA,'8bee111dc492490aed2b0b41236341d28e8eefc5a9c6230b41cac365ebea0996');
 assert.equal(parseInt(EXPECTED_CACHE_SHA.slice(0,8),16)%16,0);
});

test('only the four fixed object descriptors can become request URLs',()=>{
 assert.equal(new Set(OBJECTS.map(row=>requestUrl(row).href)).size,4);
 for(const object of [{...OBJECTS[0],key:'private/CRM.json'},{...OBJECTS[0],method:'PUT'},{...OBJECTS[0],key:OBJECTS[0].key+'?versionId=x'},
  {...OBJECTS[3],key:OBJECTS[3].key.replace('chassis-0','chassis-1')}])assert.throws(()=>requestUrl(object),/request_scope/);
});

test('missing credentials fail before the first network call',async()=>{
 let count=0;const report=await diagnose({env:{},now:clock,fetcher:async()=>{count++;throw Error('UNEXPECTED');}});
 assert.equal(count,0);assert.equal(report.errorCode,'credentials_missing');assert.equal(report.status,'diagnostic_failed');
});

test('missing objects remain distinct from storage failures without retries',async()=>{
 let calls=0;const report=await diagnose({env,now:clock,fetcher:async()=>{calls++;return new Response(null,{status:calls===1?403:404});}});
 assert.equal(calls,4);assert.equal(report.status,'completed_with_read_errors');
 assert.equal(report.records[0].readStatus,'storage_http_failed');assert.equal(report.records[0].httpStatus,403);
 assert(report.records.slice(1).every(row=>row.readStatus==='missing'));
});

test('oversized declaration is cancelled before reading a private body',async()=>{
 let cancelled=0;const report=await diagnose({env,now:clock,fetcher:async input=>{
  const object=objectFor(input);return object===OBJECTS[0]?{status:200,headers:new Headers({'content-length':String(LIMIT.objectBytes+1)}),
   body:{cancel:async()=>{cancelled++;},getReader(){throw Error('MUST_NOT_READ');}}}:answer(object);
 }});
 assert.equal(cancelled,1);assert.equal(report.records[0].readStatus,'byte_limit');assert.equal(report.status,'completed_with_read_errors');
});

test('stream overflow, compression, redirected destination and malformed JSON are closed and sanitized',async()=>{
 const bad=[()=>new Response('x'.repeat(LIMIT.objectBytes+1)),()=>new Response('{}',{headers:{'content-encoding':'gzip'}}),
  ()=>({status:200,redirected:true,url:'https://private.invalid/',headers:new Headers(),body:{cancel:async()=>{}}}),()=>new Response('PRIVATE_INVALID_JSON')];
 const report=await diagnose({env,now:clock,fetcher:async input=>bad[OBJECTS.indexOf(objectFor(input))]()});
 assert.deepEqual(report.records.map(row=>row.readStatus),['byte_limit','response_encoding','response_destination','record_invalid']);
 assert(!JSON.stringify(report).includes('PRIVATE'));assert(!JSON.stringify(report).includes('private.invalid'));
});

test('transport exceptions export only a fixed error category',async()=>{
 const report=await diagnose({env,now:clock,fetcher:async()=>{throw Error('PRIVATE_NETWORK_SECRET');}});
 assert(report.records.every(row=>row.readStatus==='storage_read_failed'));assert.equal(report.requests,4);assert(!JSON.stringify(report).includes('PRIVATE_NETWORK_SECRET'));
});

test('shared deadline prevents later requests and cannot report complete',async()=>{
 let current=clock(),calls=0;const report=await diagnose({env,now:()=>current,fetcher:async()=>{calls++;current+=LIMIT.totalMs;return new Response(null,{status:404});}});
 assert.equal(calls,1);assert.equal(report.status,'diagnostic_failed');assert.equal(report.errorCode,'deadline');assert(report.records.every(row=>row.readStatus==='deadline'));
});

test('last body crossing deadline before its timer callback still fails closed',async()=>{
 let current=clock();const report=await diagnose({env,now:()=>current,fetcher:async input=>{
  const object=objectFor(input);if(object!==OBJECTS[3])return answer(object);
  const body=Buffer.from(JSON.stringify(cache));let reads=0;
  return {status:200,headers:new Headers(),body:{getReader(){return {async read(){if(reads++===0)return {done:false,value:body};current+=LIMIT.totalMs;return {done:true};},async cancel(){}};}}};
 }});
 assert.equal(report.requests,4);assert.equal(report.records[3].readStatus,'deadline');assert.equal(report.status,'diagnostic_failed');assert.equal(report.errorCode,'deadline');
});

const invocationEnv={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',
 GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'inspect',GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/'+PATHS[0]+'@refs/heads/main',GITHUB_RUN_ID:'1234',GITHUB_SHA:'b'.repeat(40)};
const git=args=>args[0]==='rev-parse'?invocationEnv.GITHUB_SHA:args[0]==='show'?BASE_SHA:args[0]==='diff'?'':PATHS.map(name=>'A\t'+name).join('\n');
test('invocation permits only exact f108 parent + three additions + frozen sanitizer and clean tracked files',()=>{
 assert.equal(verifyInvocation({env:invocationEnv,git}).sourceParent,'f108686ed5884e7d5687c5531d4c80d383e43761');
 for(const [key,value] of Object.entries({GITHUB_REPOSITORY_ID:'1',GITHUB_REF:'refs/heads/dev',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'2',GITHUB_JOB:'other',GITHUB_WORKFLOW_REF:'other'}))
  assert.throws(()=>verifyInvocation({env:{...invocationEnv,[key]:value},git}),/invocation_rejected/);
 assert.throws(()=>verifyInvocation({env:invocationEnv,git:args=>args[0]==='show'?BASE_SHA+' '+'c'.repeat(40):git(args)}),/source_parent_mismatch/);
 assert.throws(()=>verifyInvocation({env:invocationEnv,git:args=>args[0]==='diff'?'changed.ts':git(args)}),/source_worktree_mismatch/);
 assert.throws(()=>verifyInvocation({env:invocationEnv,git:args=>args[0]==='diff-tree'?git(args)+'\nM\tAGENTS.md':git(args)}),/source_delta_mismatch/);
 assert.throws(()=>verifyInvocation({env:invocationEnv,git,readHelper:()=>Buffer.from('changed')}),/frozen_sanitizer_mismatch/);
});

test('workflow is push-only attempt1 with tests and exact admission before secrets; phase1 unchanged',async()=>{
 const workflow=await readFile(new URL('../'+PATHS[0],import.meta.url),'utf8');
 assert(!/workflow_dispatch:|schedule:|npm |npx |curl |wget /.test(workflow));assert(workflow.includes('fetch-depth: 2'));assert(workflow.includes('persist-credentials: false'));
 assert(workflow.indexOf('node --test')<workflow.indexOf('REGCLOUD_S3_ACCESS_KEY_ID:'));assert(workflow.indexOf(' --verify')<workflow.indexOf('REGCLOUD_S3_ACCESS_KEY_ID:'));
 const bytes=await readFile(new URL('../scripts/catalog-next/japan-chassis-saved-audit-20261202.mjs',import.meta.url));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),HELPER_SHA);
});
