import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {ADDED_PATHS,BASE_SHA,LIMIT,WINDOW,OBJECTS,verifyInvocation,requestUrl,parseXml,parseVersions,
 sanitizeFailure,sanitizeAggregate,sanitizeCache,sanitizeValidation,diagnose} from '../scripts/catalog-next/japan-chassis-saved-audit-20261202.mjs';

const env={REGCLOUD_S3_ACCESS_KEY_ID:'UNITTESTKEY',REGCLOUD_S3_SECRET_ACCESS_KEY:'PRIVATE_CREDENTIAL_SENTINEL'};
const stamp='2026-12-02T11:20:00.000Z',clock=()=>Date.parse('2026-12-02T11:40:00.000Z');
const hash=value=>createHash('sha256').update(value).digest('hex');
const failure={table:'stats',kind:'chassis',page:1,pageSize:500,startedAt:stamp,finishedAt:stamp,httpStatus:200,
 providerCode:null,outcome:'invalid_response',clientIp:'203.0.113.17',endpoint:'https://private.invalid/secret',
 sql:"select kuzov, count(*) from stats where marka_name='HONDA' and (model_name='FIT' or model_name like 'FIT %') PRIVATE_SQL",
 body:'PRIVATE_BODY',responseValidation:{version:1,phase:'aggregate_shape',code:'total_invalid',rootKind:'array',rowCount:12,wireBytes:400,decodedBytes:400}};
const aggregate={observedAt:stamp,array:true,length:12,fields:['KUZOV','COUNT(*)'],numeric:{'COUNT(*)':'7'}};
const cache={hash:'a'.repeat(64),value:{items:[],chassis:[{code:'GS6',total:7},{code:'',total:2}],page:1,pageSize:500,
 received:2,rejected:0,stale:false,observedAt:stamp}};
const asJson=value=>new Response(JSON.stringify(value),{status:200});
const config=status=>new Response('<VersioningConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/">'+(status?'<Status>'+status+'</Status>':'')+'</VersioningConfiguration>',{status:200});
function noHistoryFetcher(input,options){
 const url=new URL(input);assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
 assert(options.signal instanceof AbortSignal);assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=UNITTESTKEY\//);
 if(url.searchParams.has('versioning'))return Promise.resolve(config(null));
 const object=OBJECTS.find(row=>url.pathname==='/avtocena-staging-8120751/'+row.key);assert(object);assert.equal(url.search,'');
 return Promise.resolve(asJson(object.type==='failure'?failure:object.type==='aggregate'?aggregate:cache));
}
function listing(key,versions=[],{truncated=false,overrideKey=null}={}){
 return '<ListVersionsResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>avtocena-staging-8120751</Name><Prefix>'+encodeURIComponent(key)
  +'</Prefix><EncodingType>url</EncodingType><MaxKeys>64</MaxKeys><IsTruncated>'+truncated+'</IsTruncated>'
  +versions.map(v=>'<Version><Key>'+encodeURIComponent(overrideKey??key)+'</Key><VersionId>'+v.id+'</VersionId><LastModified>'+v.at+'</LastModified><Size>'+v.body.length+'</Size></Version>').join('')+'</ListVersionsResult>';
}

test('exact 18 fixed current GETs then versioning, bounded concurrency, no supplier or unrequested objects',async()=>{
 const calls=[];let active=0,peak=0;
 const report=await diagnose({env,now:clock,keys:['private/CRM.json'],fetcher:async(input,options)=>{
  calls.push(new URL(input));active++;peak=Math.max(peak,active);await new Promise(resolve=>setImmediate(resolve));
  try{return await noHistoryFetcher(input,options);}finally{active--;}
 }});
 assert.equal(report.status,'complete');assert.equal(report.requests,19);assert.equal(calls.length,19);
 assert.deepEqual(calls.slice(0,18).map(url=>url.pathname),OBJECTS.map(row=>'/avtocena-staging-8120751/'+row.key));
 assert.equal(report.peakConcurrency,4);assert.equal(peak,4);assert.equal(report.history.versioning,'never_enabled');
 assert.equal(report.history.boundedHistoryComplete,false);assert.equal(report.history.versionReads,0);
 assert.equal(report.supplierRequests,0);assert.equal(report.writes,0);assert.equal(report.vehicleCacheReads,0);assert.equal(report.detailReads,0);
 assert.equal(report.coverage.fullModelCoverageEstablished,false);assert.equal(report.coverage.inventoryCoverage,'not_measured');
 assert.equal(report.coverage.slotsPresent,16);assert.equal(report.coverage.savedCodeGroups,32);
 assert.equal(report.current[0].outcome,'invalid_response');assert.equal(report.current[0].responseValidation.phase,'aggregate_shape');
 assert.equal(report.current[0].selectionHints.fitLiteral,true);assert.equal(report.current[2].containsGs6,true);
 for(const secret of ['203.0.113.17','private.invalid','PRIVATE_SQL','PRIVATE_BODY',env.REGCLOUD_S3_SECRET_ACCESS_KEY,env.REGCLOUD_S3_ACCESS_KEY_ID])assert(!JSON.stringify(report).includes(secret));
 assert(Buffer.byteLength(JSON.stringify(report))<LIMIT.outputBytes);
});

test('credentials absent causes zero network calls and does not print configuration',async()=>{
 let calls=0;const report=await diagnose({env:{},fetcher:async()=>{calls++;throw Error('UNEXPECTED');},now:clock});
 assert.equal(calls,0);assert.equal(report.errorCode,'credentials_missing');assert.equal(report.status,'diagnostic_failed');
});

test('only exact fixed requests are constructible; method/origin/path overrides are refused',()=>{
 const bad=[{operation:'current',key:'../private'},{operation:'current',key:OBJECTS[0].key,method:'POST'},
  {operation:'versions',key:OBJECTS[2].key},{operation:'versions',key:'migration-staging/full-20261011/'},
  {operation:'versioning',endpoint:'https://evil.invalid'},
  {operation:'version',key:OBJECTS[0].key,versionId:'x\ny'},{operation:'delete',key:OBJECTS[0].key}];
 for(const request of bad)assert.throws(()=>requestUrl(request),/request_scope/);
 const encoded=requestUrl({operation:'version',key:OBJECTS[0].key,versionId:'a+&?/%'});
 assert.equal(encoded.origin,'https://s3.regru.cloud');assert.deepEqual([...encoded.searchParams.keys()],['versionId']);
 assert.equal(encoded.searchParams.get('versionId'),'a+&?/%');
});

test('current refusal is not attributed to the owner; provider suffix and arbitrary validation fields are removed',()=>{
 const value=sanitizeFailure({...failure,startedAt:'2026-12-02T11:26:00.000Z',providerCode:'bot1234567',outcome:'visitor_restricted',
  responseValidation:{...failure.responseValidation,private:'SECRET'}});
 assert.equal(value.providerCategory,'bot');assert.equal(value.inIncidentWindow,false);assert.equal(value.responseValidation,null);
 assert(!JSON.stringify(value).includes('1234567'));assert(!Object.hasOwn(value,'clientIp'));assert(!Object.hasOwn(value,'sql'));
 assert.equal(value.sqlSha256,hash(failure.sql));assert.throws(()=>sanitizeFailure({...failure,kind:'list'}),/record_scope_mismatch/);
});

test('validation preserves only truthful enumerated fields and rejects inconsistent HTTP/body facts',()=>{
 const good={version:1,phase:'http_status',code:'non_success_status',httpBody:{inspectedBytes:20,truncated:false,stop:'complete',gzip:false,
  sqlSyntax:false,unknownColumn:false,unsupportedQuery:false,accessRefusal:true,credentialError:false,shortBotOrBan:true}};
 assert.deepEqual(sanitizeValidation(good,{httpStatus:503,outcome:'http_503'}),good);
 for(const bad of [{...good,secret:'x'},{...good,httpBody:{...good.httpBody,stop:'no_body'}},
  {...good,httpBody:{...good.httpBody,gzip:true}}, {...good,httpBody:{...good.httpBody,inspectedBytes:4097}},
  {...good,httpBody:{...good.httpBody,accessRefusal:false}}])assert.equal(sanitizeValidation(bad,{httpStatus:503,outcome:'http_503'}),null);
 assert.equal(sanitizeValidation(good,{httpStatus:200,outcome:'invalid_response'}),null);
 assert.equal(sanitizeValidation({...failure.responseValidation,rootKind:'object'},failure),null);
 assert.equal(sanitizeValidation({...failure.responseValidation,wireBytes:-1},failure),null);
 assert.equal(sanitizeValidation({...failure.responseValidation,originCode:'PRIVATE'},failure),null);
 assert.deepEqual(sanitizeValidation({version:1,phase:'empty_confirmation',code:'count_unavailable',originCode:'request_timeout'},failure),
  {version:1,phase:'empty_confirmation',code:'count_unavailable',originCode:'request_timeout'});
});

test('aggregate snapshot is first-row shape without query attribution, never arbitrary names or raw values',()=>{
 const value=sanitizeAggregate({...aggregate,fields:['KUZOV','PRIVATE_SECRET','TAG1'],numeric:{TAG1:'3',PRIVATE_FIELD:'123',tag0:'SECRET'}});
 assert.deepEqual(value.recognizedFields,['kuzov','tag1']);assert.equal(value.unrecognizedFieldCount,1);
 assert.deepEqual(value.numeric,{tag1:3});assert.equal(value.invalidNumericFields,2);assert.equal(value.queryBinding,'not_recorded');
 assert(!JSON.stringify(value).includes('PRIVATE'));assert(!JSON.stringify(value).includes('SECRET'));
});

test('saved cache counts expose malformed and duplicate groups without inventing model membership or full inventory',()=>{
 const valid=sanitizeCache(cache);assert.equal(valid.structurallyValid,true);assert.equal(valid.sourceCount,9);assert.equal(valid.unknownCodeGroups,1);
 const invalid=sanitizeCache({...cache,value:{...cache.value,chassis:[{code:'',total:1},{code:'',total:2},{code:"GS6'private",total:-1}],received:3}});
 assert.equal(invalid.structurallyValid,false);assert.equal(invalid.invalidCodeGroups,1);assert.equal(invalid.invalidCountGroups,1);
 assert.equal(invalid.duplicateCodeGroups,1);assert.equal(invalid.sourceCount,null);assert(!JSON.stringify(invalid).includes('private'));
 assert.throws(()=>sanitizeCache({hash:'bad',value:{}}),/cache_shape_invalid/);
 assert.throws(()=>sanitizeCache({...cache,value:{...cache.value,chassis:Array(501).fill({code:'GS6',total:1})}}),/cache_shape_invalid/);
});

test('exact-key bounded histories read at most four versions; IDs and raw source stay private',async()=>{
 const bodies=[Buffer.from(JSON.stringify(failure)),Buffer.from(JSON.stringify(aggregate))],calls=[];
 const versions=OBJECTS.slice(0,2).map((object,index)=>Array.from({length:5},(_,n)=>({id:'PRIVATE_VERSION_'+index+'_'+n,at:stamp,body:bodies[index]})));
 const report=await diagnose({env,now:clock,fetcher:async(input,options)=>{
  const url=new URL(input);calls.push(url);
  if(url.searchParams.has('versioning'))return config('Enabled');
  if(url.searchParams.has('versions')){
   assert.deepEqual([...url.searchParams.keys()].sort(),['encoding-type','max-keys','prefix','versions']);
   const index=OBJECTS.findIndex(row=>row.key===url.searchParams.get('prefix'));assert(index===0||index===1);
   return new Response(listing(OBJECTS[index].key,versions[index]),{status:200});
  }
  if(url.searchParams.has('versionId')){
   const id=url.searchParams.get('versionId'),index=OBJECTS.findIndex(row=>url.pathname.endsWith('/'+row.key));
   const version=versions[index].find(value=>value.id===id);assert(version);
   return new Response(version.body,{status:200,headers:{'x-amz-version-id':id,'content-length':String(version.body.length)}});
  }
  return noHistoryFetcher(input,options);
 }});
 assert.equal(calls.length,25);assert.equal(report.requests,25);assert.equal(report.history.versionReads,4);
 assert.equal(report.history.readStatus,'bounded_history_incomplete');assert.equal(report.history.boundedHistoryComplete,false);
 assert.deepEqual(report.history.records.map(row=>row.slot),[OBJECTS[0].slot,OBJECTS[1].slot,OBJECTS[0].slot,OBJECTS[1].slot]);
 assert(report.history.records.every(row=>row.readStatus==='ok'&&row.objectLastModified===stamp));
 assert(!JSON.stringify(report).includes('PRIVATE_VERSION'));assert(!JSON.stringify(report).includes('PRIVATE_SQL'));
 assert.equal(report.attribution,'saved_time_and_sql_only_not_visitor');assert.equal(report.status,'complete');
});

test('history rejects a neighboring key, invalid XML, duplicate versions and out-of-window records without reading them',()=>{
 const version={id:'private-id',at:stamp,body:Buffer.from('{}')},key=OBJECTS[0].key;
 assert.throws(()=>parseVersions(listing(key,[version],{overrideKey:key+'-neighbor'}),key),/listing_scope/);
 assert.throws(()=>parseVersions(listing(key,[version,version]),key),/xml_invalid/);
 assert.equal(parseVersions(listing(key,[{...version,at:'2026-12-02T11:26:00.000Z'}]),key).selected.length,0);
 assert.equal(parseVersions(listing(key,[{...version,at:'2026-12-02T11:14:59.999Z'}]),key).selected.length,0);
 assert.equal(parseVersions(listing(key,[{...version,at:WINDOW.to}]),key).selected.length,1);
 for(const text of ['<!DOCTYPE x [<!ENTITY p SYSTEM "file:///secret">]><x>&p;</x>','<x><![CDATA[secret]]></x>','<x>&unknown;</x>','<x><y></x>'])assert.throws(()=>parseXml(text),/xml_invalid/);
});

test('history response must bind exact listed version ID and size',async()=>{
 let oldReads=0;const body=Buffer.from(JSON.stringify(failure));
 const report=await diagnose({env,now:clock,fetcher:async(input,options)=>{
  const url=new URL(input);if(url.searchParams.has('versioning'))return config('Enabled');
  if(url.searchParams.has('versions')){const key=url.searchParams.get('prefix');return new Response(listing(key,key===OBJECTS[0].key?[{id:'PRIVATE_VERSION',at:stamp,body}]:[]));}
  if(url.searchParams.has('versionId')){oldReads++;return new Response(body,{headers:{'x-amz-version-id':'WRONG_PRIVATE_ID'}});}
  return noHistoryFetcher(input,options);
 }});
 assert.equal(oldReads,1);assert.equal(report.status,'completed_with_read_errors');assert.equal(report.history.records[0].readStatus,'version_binding');
 assert.equal(report.history.boundedHistoryComplete,false);assert(!JSON.stringify(report).includes('PRIVATE_VERSION'));assert(!JSON.stringify(report).includes('WRONG_PRIVATE_ID'));
});

test('oversized in-window versions are not fetched and cannot establish complete bounded history',async()=>{
 let oldReads=0;
 const report=await diagnose({env,now:clock,fetcher:async(input,options)=>{
  const url=new URL(input);if(url.searchParams.has('versioning'))return config('Enabled');
  if(url.searchParams.has('versions')){
   const key=url.searchParams.get('prefix');return new Response(listing(key,[{id:'private-oversized',at:stamp,body:Buffer.alloc(LIMIT.diagnosticBytes+1)}]));
  }
  if(url.searchParams.has('versionId')){oldReads++;throw Error('MUST_NOT_FETCH_OVERSIZED');}
  return noHistoryFetcher(input,options);
 }});
 assert.equal(oldReads,0);assert.equal(report.history.boundedHistoryComplete,false);assert.equal(report.history.readStatus,'bounded_history_incomplete');
 assert(report.history.listings.every(row=>row.windowVersions===1&&row.skippedWindowVersions===1));
});

test('oversized declaration is cancelled before any body read; missing is explicitly different',async()=>{
 let cancelled=0;
 const report=await diagnose({env,now:clock,fetcher:async input=>{
  const url=new URL(input);if(url.searchParams.has('versioning'))return config(null);
  if(url.pathname.endsWith('/'+OBJECTS[0].key))return {status:200,headers:new Headers({'content-length':'65537'}),body:{cancel:async()=>{cancelled++;},getReader(){throw Error('MUST_NOT_READ');}}};
  return new Response(null,{status:404});
 }});
 assert.equal(cancelled,1);assert.equal(report.current[0].readStatus,'byte_limit');assert(report.current.slice(1).every(row=>row.readStatus==='missing'));
 assert.equal(report.status,'completed_with_read_errors');assert.equal(report.requests,19);
});

test('stream overrun, compression, redirected destination and invalid JSON are closed and do not leak errors',async()=>{
 const bad=[()=>new Response('x'.repeat(LIMIT.diagnosticBytes+1)),()=>new Response('{}',{headers:{'content-encoding':'gzip'}}),
  ()=>({status:200,redirected:true,url:'https://private.invalid',headers:new Headers(),body:{cancel:async()=>{}}}),
  ()=>new Response('PRIVATE_INVALID_JSON')];
 for(let index=0;index<bad.length;index++){
  const report=await diagnose({env,now:clock,fetcher:async(input,options)=>new URL(input).pathname.endsWith('/'+OBJECTS[0].key)?bad[index]():noHistoryFetcher(input,options)});
  assert.equal(report.current[0].readStatus,['byte_limit','response_encoding','response_destination','record_invalid'][index]);
  assert(!JSON.stringify(report).includes('PRIVATE_INVALID_JSON'));assert(!JSON.stringify(report).includes('private.invalid'));
 }
});

test('shared elapsed deadline stops all remaining network calls without retries',async()=>{
 let now=Date.parse('2026-12-02T11:40:00.000Z'),calls=0;
 const report=await diagnose({env,now:()=>now,fetcher:async(input,options)=>{calls++;now+=LIMIT.totalMs+1;return noHistoryFetcher(input,options);}});
 assert.equal(calls,1);assert(report.current.some(row=>row.readStatus==='deadline'));assert.equal(report.status,'completed_with_read_errors');
});

test('unexpected network exception text is sanitized and no retry occurs',async()=>{
 let count=0;const report=await diagnose({env,now:clock,fetcher:async input=>{
  if(new URL(input).searchParams.has('versioning'))return config(null);count++;throw Error('PRIVATE_CREDENTIAL_SENTINEL 203.0.113.17');
 }});
 assert.equal(count,18);assert(report.current.every(row=>row.readStatus==='storage_read_failed'));assert(!JSON.stringify(report).includes('PRIVATE_CREDENTIAL'));
});

const invocationEnv={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',
 GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'inspect',GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/'+ADDED_PATHS[0]+'@refs/heads/main',
 GITHUB_RUN_ID:'1234',GITHUB_SHA:'b'.repeat(40)};
const git=args=>args[0]==='rev-parse'?invocationEnv.GITHUB_SHA:args[0]==='show'?BASE_SHA:args[0]==='diff'?'':ADDED_PATHS.map(name=>'A\t'+name).join('\n');
test('admission requires exact parent and exactly three additions on push/main/attempt1',()=>{
 assert.deepEqual(verifyInvocation({env:invocationEnv,git}),{sourceSha:invocationEnv.GITHUB_SHA,sourceParent:BASE_SHA,runId:'1234',attempt:1});
 for(const [key,value] of Object.entries({GITHUB_REPOSITORY:'other/repo',GITHUB_REPOSITORY_ID:'1',GITHUB_REF:'refs/heads/dev',GITHUB_EVENT_NAME:'workflow_dispatch',
  GITHUB_RUN_ATTEMPT:'2',GITHUB_JOB:'other',GITHUB_WORKFLOW_REF:'different',GITHUB_RUN_ID:'0',GITHUB_SHA:'no'}))assert.throws(()=>verifyInvocation({env:{...invocationEnv,[key]:value},git}),/invocation_rejected/);
 assert.throws(()=>verifyInvocation({env:invocationEnv,git:args=>args[0]==='show'?BASE_SHA+' '+'c'.repeat(40):git(args)}),/source_parent_mismatch/);
 assert.throws(()=>verifyInvocation({env:invocationEnv,git:args=>args[0]==='diff'?'scripts/catalog-next/changed.mjs':git(args)}),/source_worktree_mismatch/);
 for(const extra of ['\nM\tapps/web/private.ts','\nA\tdocs/markets/current.md'])assert.throws(()=>verifyInvocation({env:invocationEnv,git:args=>args[0]==='diff-tree'?git(args)+extra:git(args)}),/source_delta_mismatch/);
 assert.throws(()=>verifyInvocation({env:invocationEnv,git:args=>args[0]==='diff-tree'?git(args).replace(/^A/,'M'):git(args)}),/source_delta_mismatch/);
});

test('workflow is once-only additive push, tests and admission precede secrets; script has built-ins only',async()=>{
 const workflow=await readFile(new URL('../'+ADDED_PATHS[0],import.meta.url),'utf8');
 assert(!/workflow_dispatch:|schedule:|npm |npx |curl |wget |permissions:\s*write/m.test(workflow));
 assert(workflow.includes('fetch-depth: 2'));assert(workflow.includes('persist-credentials: false'));assert(workflow.includes("github.run_attempt == '1'"));
 assert(workflow.indexOf('node --test')<workflow.indexOf('REGCLOUD_S3_ACCESS_KEY_ID:'));assert(workflow.indexOf(' --verify')<workflow.indexOf('REGCLOUD_S3_ACCESS_KEY_ID:'));
 const source=await readFile(new URL('../'+ADDED_PATHS[1],import.meta.url),'utf8');
 for(const match of source.matchAll(/^import .*? from ['"]([^'"]+)['"]/gm))assert(match[1].startsWith('node:'));
 assert(!/\b(?:writeFile|writeJson|appendFile|mkdir|unlink|rename)\s*\(|method:'(?:POST|PUT|DELETE)'/.test(source));
});
