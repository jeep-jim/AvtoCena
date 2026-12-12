import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {TARGET,PROVIDER,ROOT_KEY,PAGES,KEYS,SCOPE,HEADERS,MARKER,OPERATION,WORKFLOW,projectTail,createTailFence,
 inspectTail,verifyTailInvocation} from '../scripts/catalog-next/inspect-georgia-tail-48971479104.mjs';
import {AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {autoPapaSourceUrl,AUTOPAPA_HEADERS,parseAutoPapaSavedPage} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
 YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
 YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret-never-print'};
const BASE='https://s3.regru.cloud/avtocena-staging-8120751',PHYSICAL='/avtocena-staging-8120751/migration-staging/full-20261011/';
const CANARY='private-canary token=secret user@example.invalid 192.0.2.19 https://private.invalid/?session=hidden';
const json=value=>Buffer.from(JSON.stringify(value)+'\n'),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const firstAt=Date.parse('2026-12-12T14:45:50.000Z'),clock=()=>firstAt+1200000,iso=offset=>new Date(firstAt+offset).toISOString();
const acl=owner=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const publicAcl=acl('owner').replace('</AccessControlList>',
 '<Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="Group"><URI>http://acs.amazonaws.com/groups/global/AllUsers</URI></Grantee><Permission>READ</Permission></Grant></AccessControlList>');

function receipts(){
 const make=n=>({version:2,kind:'georgia-provider-source-response-v2',market:'georgia',sourceId:PROVIDER,identity:{...TARGET},
  scopeSha256:SCOPE,sequence:n,sourcePageNumber:n,attemptNumber:1,invocationSha256:'a'.repeat(64),previousReceiptSha256:'b'.repeat(64),
  request:{method:'GET',url:autoPapaSourceUrl(n),headersSha256:HEADERS},requestedAt:iso(n===1449?0:1000),
  receivedAt:iso(n===1449?500:1500),parsedAt:iso(n===1449?700:1700),response:{httpStatus:200,contentType:'text/html',redirected:false},
  raw:{key:ROOT_KEY+'raw/autopapa-list/'+n+'.bin',bytes:300,sha256:'c'.repeat(64)},failure:null,analysis:null,
  retry:{allowed:false,delayMs:null,reason:'page_complete'}});
 const a=make(1449),b=make(1450);
 const fixture=autoPapaHtml({page:1449,last:1450,rows:Array.from({length:8},(_,i)=>({id:String(90000+i),year:2021,price:2000}))});
 const parsed=parseAutoPapaSavedPage(Buffer.from(fixture),autoPapaSourceUrl(1449));
 a.analysis={sourcePageNumber:1449,pagination:parsed.pagination,diagnostics:parsed.diagnostics,
  rows:parsed.items.map(row=>({sourceOfferId:row.sourceOfferId,rawRowSha256:hash(json(row))}))};
 b.previousReceiptSha256=hash(json(a));b.failure='georgia_autopapa_html_empty_listing_unproven';
 b.retry.reason='unrecognized_success_body';return [a,b];
}
function transport({bytes=receipts().map(json),before,objectAcl,policy,missing,wireBody}={}){
 const calls=[],objects=new Map(KEYS.map((key,i)=>[key,bytes[i]]));
 const fetcher=async(input,init)=>{
  const url=new URL(input),key=url.pathname.startsWith(PHYSICAL)?url.pathname.slice(PHYSICAL.length):null;
  const part=url.searchParams.has('acl')?'acl':url.searchParams.has('policy')?'policy':'body';
  calls.push({method:init.method,key,part});
  assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
  assert.equal(init.cache,'no-store');assert.equal(url.origin,'https://s3.regru.cloud');
  assert.match(init.headers.authorization,/^AWS4-HMAC-SHA256 /);assert.ok(init.signal instanceof AbortSignal);
  const supplied=await before?.({url,key,part,init,calls});if(supplied)return supplied;
  if(part==='acl')return new Response(objectAcl?.(key)??acl('owner'),{status:missing===key?404:200});
  if(part==='policy')return policy??new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
  assert.ok(objects.has(key));
  return new Response(wireBody?.(key,objects.get(key))??objects.get(key),{status:missing===key?404:200,
   headers:{etag:'"opaque-etag-private"','www-authenticate':CANARY,'x-private-canary':CANARY}});
 };
 return {calls,objects,fetcher};
}

async function observe(options={}){
 const wire=transport(options),report=await inspectTail({environment,fetcher:wire.fetcher,clock});return {report,calls:wire.calls};
}

test('the immutable target uses the exact queue profile, page, owner and headers',()=>{
 assert.deepEqual(TARGET,{runId:'48971479104',attempt:'1',revision:'58a081c87a554d530931aa83e93bbc462c9d4493'});
 assert.equal(PROVIDER,'autopapa_georgia_open');assert.equal(ROOT_KEY,parserProviderSourceRoot('georgia',TARGET,PROVIDER));
 assert.equal(SCOPE,AUTOPAPA_QUEUE_PROVIDER_SCOPE_SHA256);assert.equal(HEADERS,hash(json(AUTOPAPA_HEADERS)));
 assert.deepEqual(PAGES,[1449,1450]);assert.deepEqual(KEYS,PAGES.map(n=>ROOT_KEY+'response-receipts/autopapa-list/'+n+'.json'));
});

test('six GETs verify the bucket and both receipt ACLs, without disclosing rows or downloading HTML',async()=>{
 const {report,calls}=await observe();assert.equal(report.completed,true,JSON.stringify(report));
 assert.equal(report.requests.totalGets,6);assert.deepEqual(calls.map(x=>[x.key,x.part]),[[null,'acl'],[null,'policy'],
  [KEYS[0],'acl'],[KEYS[0],'body'],[KEYS[1],'acl'],[KEYS[1],'body']]);
 assert.equal(report.result.failure,'georgia_autopapa_html_empty_listing_unproven');assert.equal(report.result.highestLinkedPage,1450);
 assert.equal(report.result.adjacentHashVerified,true);assert.equal(report.scope.publicationAuthority,false);
 assert.doesNotMatch(JSON.stringify(report),/requestUrl|rawRow|sourceOfferId|synthetic-secret|canary|@|https:|\.bin|\.json|headersSha256/);
});

test('a transport failure with no body and a fixed HTTP refusal remain distinguishable',()=>{
 const [a,b]=receipts();Object.assign(b,{raw:null,receivedAt:null,failure:'georgia_provider_capture_request_failed',
  response:{httpStatus:null,contentType:null,redirected:false}});b.retry.reason='transport_unverified';
 assert.equal(projectTail(json(a),json(b)).httpStatus,null);
 const [c,d]=receipts();d.response.httpStatus=404;d.failure='georgia_provider_capture_http_status';d.retry.reason='http_not_retryable';
 assert.equal(projectTail(json(c),json(d)).httpStatus,404);
});

test('reject unrelated run, source, request, attempt, time, digest, chain and retry',()=>{
 for(const update of [r=>r.identity.revision='d'.repeat(40),r=>r.sourceId='myauto_georgia_list',r=>r.scopeSha256='c'.repeat(64),
  r=>r.request.url=CANARY,r=>r.sequence=1449,r=>r.sourcePageNumber=1449,r=>r.attemptNumber=2,r=>r.requestedAt=iso(10),
  r=>r.previousReceiptSha256='a'.repeat(64),r=>r.raw.key=CANARY,r=>r.retry.allowed=true,r=>r.retry.reason=CANARY,
  r=>r.response.contentType=CANARY,r=>r.extra=CANARY]){
  const [a,b]=receipts();update(b);assert.throws(()=>projectTail(json(a),json(b)),/georgia_tail_/);
 }
 const [a,b]=receipts();b.failure=CANARY;assert.equal(projectTail(json(a),json(b)).failure,'other');
});

test('the fence denies raw bodies, lists, redirects, writes, external hosts, and all later reads after a bad request',async()=>{
 for(const [url,init] of [[BASE+'?acl=',{method:'PUT'}],[BASE+'?list-type=2',{}],[BASE+'?acl=',{redirect:'follow'}],
  ['https://autopapa.ge/',{}],['https://s3.regru.cloud'+PHYSICAL+ROOT_KEY+'raw/autopapa-list/1450.bin',{}]]){
  let called=false;
  const fence=createTailFence(async()=>{called=true;},{clock}),valid={method:'GET',redirect:'error'};
  await assert.rejects(fence.fetch(url,{...valid,...init}));await assert.rejects(fence.fetch(BASE+'?acl=',valid));
  assert.equal(called,false);assert.equal(fence.counts().totalGets,0);
 }
});

test('nonprivate ACL, missing or oversized receipt, wrong identity and redirects stop further reads',async()=>{
 const [a,b]=receipts();a.identity.runId='999';
 for(const [opts,max]of [[{objectAcl:key=>key?publicAcl:acl('owner')},3],[{missing:KEYS[0]},3],
  [{bytes:[json(a),json(b)]},4],[{bytes:[Buffer.alloc(512*1024+1),json(b)]},4],
  [{before:()=>new Response(CANARY,{status:302,headers:{location:'https://autopapa.ge/'}})},1]]){
  const {calls,report}=await observe(opts);assert.equal(report.completed,false);assert.equal(report.result,null);assert.equal(calls.length,max);
  assert.doesNotMatch(JSON.stringify(report),/canary|https:|synthetic-secret/);
 }
});

async function invocationFixture(run){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-tail-')),root=path.join(directory,'repo'),eventPath=path.join(directory,'event.json');
 const git=args=>execFileSync('git',['-c','user.name=Offline fixture','-c','user.email=fixture@example.invalid',...args],
  {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 try{
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});git(['init','-q','--initial-branch=main']);
  await fs.writeFile(path.join(root,'controller.txt'),'reviewed\n');git(['add','--all']);git(['commit','-qm','fixture controller']);const parent=git(['rev-parse','HEAD']);
  await fs.writeFile(path.join(root,MARKER),JSON.stringify({version:1,operation:OPERATION,approvedSourceSha:parent}));
  git(['add','--all']);git(['commit','-qm','marker only']);const head=git(['rev-parse','HEAD']);
  await fs.writeFile(eventPath,JSON.stringify({before:parent,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  await run({root,environment:{...environment,GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'inspect',
   GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
   GITHUB_RUN_ID:'99991',GITHUB_SHA:head,GITHUB_EVENT_PATH:eventPath}});
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}


test('only the named first-attempt marker push is accepted',()=>invocationFixture(async profile=>{
 assert.equal(verifyTailInvocation(profile).markerPath,MARKER);
 for(const change of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'cycle'},{GITHUB_EVENT_NAME:'schedule'},{GITHUB_WORKFLOW_REF:'unknown'}])
  assert.throws(()=>verifyTailInvocation({...profile,environment:{...profile.environment,...change}}));
 await fs.appendFile(path.join(profile.root,'controller.txt'),'changed');
 assert.throws(()=>verifyTailInvocation(profile));
}));

test('the workflow validates offline first and saves only the selected JSON artifact',async()=>{
 const text=await fs.readFile(new URL('../.github/workflows/inspect-georgia-tail-48971479104.yml',import.meta.url),'utf8');
 assert(text.includes(MARKER));assert(text.includes('contents: read'));assert(text.includes('persist-credentials: false'));
 assert.equal((text.match(/secrets\./g)||[]).length,2);
 assert(text.indexOf(' --verify')<text.indexOf('secrets.'));assert(text.indexOf(' --test ')<text.indexOf('secrets.'));
 assert(text.includes('path: georgia-tail-48971479104-readonly.json'));
 assert.doesNotMatch(text,/SSH_|workflow_dispatch|pull_request|schedule:|contents: write|continue-on-error/);
});
