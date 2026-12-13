import test from 'node:test';
import {createHash} from 'node:crypto';
import {autoPapaSourceUrl,parseAutoPapaCyclePage} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {AUTOPAPA_SPARSE_PROVIDER_SCOPE_SHA256} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {MARKER,OPERATION,WORKFLOW,verifyReplayInvocation,inspectReplay,replayPair,CYCLE_OPERATION,replayCyclePair,CHECK_OPERATION,verifyShortListing}
 from '../scripts/catalog-next/inspect-georgia-replay-48971479104.mjs';
import {KEYS,CYCLE_KEYS,CYCLE_RAW,CYCLE_TARGET,CYCLE_SCOPE,PROVIDER,HEADERS} from '../scripts/catalog-next/inspect-georgia-tail-48971479104.mjs';
import {autoPapaHtml,pageUrl} from './helpers/georgia-saved-source-fixtures.mjs';
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
 YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
 YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret-never-print'};
const BASE='https://s3.regru.cloud/avtocena-staging-8120751',PHYSICAL='/avtocena-staging-8120751/migration-staging/full-20261011/';
const CANARY='private-canary token=secret user@example.invalid 192.0.2.19 https://private.invalid/?session=hidden';

const clock=()=>Date.parse('2026-12-12T15:00:00.000Z');
const acl=owner=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';




const resource='<script src="https://example.invalid/recaptcha/index.js?private=canary"></script>';
const previous=Buffer.from(autoPapaHtml({page:1449,last:1457,
 rows:Array.from({length:8},(_,i)=>({id:String(7900000+i),extra:CANARY}))})+' '.repeat(8100)+resource);

const current='<head><title>Search</title>'+resource+'</head>'+autoPapaHtml({page:1450,last:1457,rows:[]})
 .replace('<div class="pager">','<div class="pager"><a href="'+pageUrl(1449)+'">Previous</a>')
 .replace('<body>','<body>No results found');

test('only the verified continuation is observed, without serializing links, markup or card data',()=>{
 const result=replayPair(previous,Buffer.from(current));
 assert.deepEqual(result,{originalRefusalConfirmed:true,precedingPage:1449,precedingRows:8,emptyPage:1450,emptyRows:0,
  nextPage:1451,highestAdvertisedPage:1457,terminal:false,completenessProven:false,publicationAuthority:false});
 assert.doesNotMatch(JSON.stringify(result),/canary|private|https:|Toyota|Camry|790000|<|>|@|\.bin|index\.js/);
});

test('a denial or inconsistent pagination cannot be reported as a verified continuation',()=>{
 for(const text of [current.replace('Search','Just a moment'),current+'<iframe></iframe>',
  current.replace('No results found','Unknown'),current.replace('rel="next"','rel="other"'),
  current.replace('example.invalid','other.invalid'),current.replace(pageUrl(1449),pageUrl(1448))])
  assert.throws(()=>replayPair(previous,Buffer.from(text)));
});

test('fail closed before a raw read on unverified ACLs, wrong or oversized receipt, or redirect',async()=>{
 for(const scenario of ['acl','receipt','redirect','size']){
  const calls=[];
  const fetcher=async(input,init)=>{
   const url=new URL(input);calls.push(url);
   assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
   assert.equal(url.origin,'https://s3.regru.cloud');assert.match(init.headers.authorization,/^AWS4-HMAC-SHA256 /);
   assert(!url.pathname.endsWith('.bin'));
   if(url.searchParams.has('acl'))return new Response(acl(scenario==='acl'&&calls.length===3?'foreign':'owner'));
   if(url.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
   assert.equal(url.pathname,PHYSICAL+KEYS[0]);
   return new Response(scenario==='size'?Buffer.alloc(65537):CANARY,{status:scenario==='redirect'?302:200,headers:{etag:'"opaque"'}});
  };
  const report=await inspectReplay({environment,fetcher,clock});
  assert.equal(report.completed,false);assert.equal(report.result,null);assert.equal(calls.length,scenario==='acl'?3:4);
  assert.equal(report.requests.byObject.rawAcl+report.requests.byObject.rawBody,0);
  assert.doesNotMatch(JSON.stringify(report),/canary|secret|https:|\.bin|@|<|>/);
 }
});

async function invocationFixture(run,operation=OPERATION){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-tail-')),root=path.join(directory,'repo'),eventPath=path.join(directory,'event.json');
 const git=args=>execFileSync('git',['-c','user.name=Offline fixture','-c','user.email=fixture@example.invalid',...args],
  {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 try{
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});git(['init','-q','--initial-branch=main']);
  await fs.writeFile(path.join(root,'controller.txt'),'reviewed\n');git(['add','--all']);git(['commit','-qm','fixture controller']);const parent=git(['rev-parse','HEAD']);
  await fs.writeFile(path.join(root,MARKER),JSON.stringify({version:1,operation,approvedSourceSha:parent}));
  git(['add','--all']);git(['commit','-qm','marker only']);const head=git(['rev-parse','HEAD']);
  await fs.writeFile(eventPath,JSON.stringify({before:parent,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  await run({root,environment:{...environment,GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'inspect',
   GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
   GITHUB_RUN_ID:'99991',GITHUB_SHA:head,GITHUB_EVENT_PATH:eventPath}});
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}


test('only the named first-attempt marker push is accepted',()=>invocationFixture(async profile=>{
 assert.equal(verifyReplayInvocation(profile).markerPath,MARKER);
 for(const change of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'cycle'},{GITHUB_EVENT_NAME:'schedule'},{GITHUB_WORKFLOW_REF:'unknown'}])
  assert.throws(()=>verifyReplayInvocation({...profile,environment:{...profile.environment,...change}}));
 await fs.appendFile(path.join(profile.root,'controller.txt'),'changed');
 assert.throws(()=>verifyReplayInvocation(profile));
}));

test('the workflow validates offline first and saves only the selected JSON artifact',async()=>{
 const text=await fs.readFile(new URL('../.github/workflows/inspect-georgia-replay-48971479104.yml',import.meta.url),'utf8');
 assert(text.includes(MARKER));assert(text.includes('contents: read'));assert(text.includes('persist-credentials: false'));
 assert.equal((text.match(/secrets\./g)||[]).length,2);
 assert(text.indexOf(' --verify')<text.indexOf('secrets.'));assert(text.indexOf(' --test ')<text.indexOf('secrets.'));
 assert(text.includes('path: georgia-replay-48971479104-readonly.json'));
 assert.doesNotMatch(text,/SSH_|workflow_dispatch|pull_request|schedule:|contents: write|continue-on-error/);
});

const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),json=x=>Buffer.from(JSON.stringify(x)+'\n');
const cyclePrior=Buffer.from(autoPapaHtml({page:1450,last:1459,
 rows:Array.from({length:10},(_,i)=>({id:String(7900400+i),extra:CANARY}))})+' '.repeat(8100)+resource);
const cycleLast=Buffer.from('<head><title>Search</title>'+resource+'</head>'+autoPapaHtml({page:1451,last:1459,
 rows:[{id:'7100011',extra:CANARY}]}).replace('<div class="pager">','<div class="pager"><a href="'+pageUrl(1450)+'">Previous</a>'));
function pairTransport(corrupt){
 const first=parseAutoPapaCyclePage(cyclePrior,autoPapaSourceUrl(1450));
 const receipts=[cyclePrior,cycleLast].map((bytes,i)=>{
  const n=1450+i,time=new Date(clock()+i*3000).toISOString();
  return {version:2,kind:'georgia-provider-source-response-v2',market:'georgia',sourceId:PROVIDER,identity:{...CYCLE_TARGET},
   scopeSha256:CYCLE_SCOPE,sequence:n,sourcePageNumber:n,attemptNumber:1,invocationSha256:'a'.repeat(64),previousReceiptSha256:'b'.repeat(64),
   request:{method:'GET',url:autoPapaSourceUrl(n),headersSha256:HEADERS},requestedAt:time,receivedAt:time,parsedAt:time,
   response:{httpStatus:200,contentType:'text/html',redirected:false},
   raw:{key:CYCLE_RAW[i],bytes:bytes.length,sha256:hash(bytes)},failure:i?'georgia_autopapa_html_challenge':null,
   analysis:i?null:{sourcePageNumber:n,pagination:first.pagination,diagnostics:first.diagnostics,
    rows:first.items.map(row=>({sourceOfferId:row.sourceOfferId,rawRowSha256:hash(JSON.stringify(row))}))},
   retry:{allowed:false,delayMs:null,reason:i?'unrecognized_success_body':'page_complete'}};
 });
 receipts[1].previousReceiptSha256=hash(json(receipts[0]));
 corrupt?.(receipts[1]);
 const calls=[],objects=new Map([[CYCLE_RAW[0],cyclePrior],[CYCLE_RAW[1],cycleLast],...CYCLE_KEYS.map((key,i)=>[key,json(receipts[i])])]);
 return {calls,objects,fetcher:async(input,init)=>{
  const url=new URL(input);calls.push(url);
  assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
  assert.equal(url.origin,'https://s3.regru.cloud');assert.match(init.headers.authorization,/^AWS4-HMAC-SHA256 /);
  if(url.searchParams.has('acl'))return new Response(acl('owner'));
  if(url.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
  const key=url.pathname.slice(PHYSICAL.length);assert.ok(objects.has(key));
  return new Response(objects.get(key),{headers:{etag:'"private"'}});
 }};
}
test('a second exact operation selects only 49068806498, with no arbitrary run or page input',async()=>{
 await invocationFixture(async profile=>assert.equal(verifyReplayInvocation(profile).operation,CYCLE_OPERATION),CYCLE_OPERATION);
 await invocationFixture(async profile=>assert.throws(()=>verifyReplayInvocation(profile)),CYCLE_OPERATION+'1');
 assert.equal(CYCLE_SCOPE,AUTOPAPA_SPARSE_PROVIDER_SCOPE_SHA256);
 assert.equal(CYCLE_TARGET.runId,'49068806498');
 const transport=pairTransport(),report=await inspectReplay({environment,fetcher:transport.fetcher,clock,operation:CYCLE_OPERATION});
 assert.equal(report.completed,true,JSON.stringify(report));assert.equal(report.requests.totalGets,10);
 assert.deepEqual(report.target,CYCLE_TARGET);assert.equal(report.result.priorRows,10);
 assert.equal(report.result.refused.page,1451);assert.equal(report.result.refused.canonicalDetails,1);
 assert.equal(report.result.sharedLibraryMarkers,1);assert.equal(report.result.visibleInterruption,false);
 assert.equal(report.result.replay,'challenge');assert.equal(report.result.completenessProven,false);
 assert.equal(report.result.publicationAuthority,false);assert.equal(report.scope.providerRequests,0);
 assert.doesNotMatch(JSON.stringify(report),/canary|secret|https:|Toyota|Camry|790040|710001|<|>|@|\.bin|index\.js/);
});
test('49068806498 refuses mismatched chain, owner, scope, failure, object and changed private bytes',async()=>{
 for(const mutate of [r=>r.previousReceiptSha256='e'.repeat(64),r=>r.identity.runId='48971479104',r=>r.scopeSha256='c'.repeat(64),
  r=>r.failure=null,r=>r.raw.key=CYCLE_RAW[0],r=>r.raw.bytes=2097153]){
  const t=pairTransport(mutate),report=await inspectReplay({environment,fetcher:t.fetcher,clock,operation:CYCLE_OPERATION});
  assert.equal(report.completed,false);assert.equal(report.result,null);assert.equal(t.calls.length,6);
 }
 const t=pairTransport();t.objects.set(CYCLE_RAW[1],Buffer.from(CANARY));
 const report=await inspectReplay({environment,fetcher:t.fetcher,clock,operation:CYCLE_OPERATION});
 assert.equal(report.completed,false);assert.equal(report.result,null);assert.equal(t.calls.length,10);
 assert.doesNotMatch(JSON.stringify(report),/canary|secret|https:|\.bin|@|<|>/);
 const blocked=replayCyclePair(cyclePrior,Buffer.from(cycleLast+'<form><input name="captcha"></form>Verify you are human'));
 assert.equal(blocked.visibleInterruption,true);assert.equal(blocked.interactiveInterruption,true);
});
test('the corrected parser proves the 10 to 1 transition and keeps the historical refusal reproducible',async()=>{
 await invocationFixture(async profile=>assert.equal(verifyReplayInvocation(profile).operation,CHECK_OPERATION),CHECK_OPERATION);
 const result=verifyShortListing(cyclePrior,cycleLast);
 assert.deepEqual(result,{originalRefusalConfirmed:true,precedingPage:1450,precedingRows:10,shortPage:1451,shortRows:1,
  nextPage:1452,highestAdvertisedPage:1459,terminal:false,completenessProven:false,publicationAuthority:false});
 assert.throws(()=>verifyShortListing(cyclePrior,Buffer.from(cycleLast+'<iframe></iframe>')));
 const transport=pairTransport(),report=await inspectReplay({environment,fetcher:transport.fetcher,clock,operation:CHECK_OPERATION});
 assert.equal(report.completed,false);assert.equal(report.requests.totalGets,6);
 assert.equal(report.requests.byObject.rawBody,0,'a synthetic pair cannot be recast as the pinned observation');
});
