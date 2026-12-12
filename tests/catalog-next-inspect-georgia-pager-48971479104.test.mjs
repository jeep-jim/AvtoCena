import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {PREVIOUS_KEY,MARKER,OPERATION,WORKFLOW,verifyPagerInvocation,recordedPins,createPagerFence,
 compareSavedNavigation,inspectPager} from '../scripts/catalog-next/inspect-georgia-pager-48971479104.mjs';
import {RAW_KEY} from '../scripts/catalog-next/inspect-georgia-page-1450-48971479104.mjs';
import {TARGET,KEYS,ROOT_KEY} from '../scripts/catalog-next/inspect-georgia-tail-48971479104.mjs';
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
const compare=html=>compareSavedNavigation(previous,Buffer.from(resource+html));
const page=options=>autoPapaHtml({page:1450,last:1457,rows:[],...options});

test('only the two recorded owner keys can be read and neither pin can be changed',()=>{
 assert.equal(TARGET.runId,'48971479104');
 assert.equal(PREVIOUS_KEY,ROOT_KEY+'raw/autopapa-list/1449.bin');
 assert.equal(RAW_KEY,ROOT_KEY+'raw/autopapa-list/1450.bin');
 assert.throws(()=>recordedPins(Buffer.from('{}'),Buffer.from('{}')),/receipt_hash/);
});

test('a shared script outside the previous prefix is observed without disclosing resources, card or body text',()=>{
 const result=compare(page({}));
 assert.equal(result.originalRefusalConfirmed,true);
 assert.equal(result.preceding.articles,8);assert.equal(result.preceding.highestLink,1457);
 assert.deepEqual(result.refused.higherLinks,[1451,1457]);assert.equal(result.refused.onlyNextIsSuccessor,true);
 assert.equal(result.refused.terminalShape,false);assert.equal(result.sharedScriptResource,true);
 assert.equal(result.sharedScriptInBothPrefixes,false);assert.equal(result.completenessProven,false);
 assert.doesNotMatch(JSON.stringify(result),/canary|https:|invalid\/|Toyota|Camry|790000|<|>|@|\.bin|index\.js/);
});

test('the next relation is recognized even with a normalized same-query order',()=>{
 const next=pageUrl(1451).replace('order=date_desc&amp;','')+'&amp;order=date_desc';
 const result=compare(page({}).replaceAll(pageUrl(1451),next));
 assert.equal(result.refused.onlyNextIsSuccessor,true);assert.equal(result.refused.terminalShape,false);
});

test('an empty final shape and explicit end message never erase an earlier higher advertised page',()=>{
 const result=compare(page({last:1450,next:null})+'<div class="no-results">No more listings. No results found.</div>');
 assert.equal(result.refused.terminalShape,true);assert.equal(result.refused.labels.explicitNoResults,true);
 assert.equal(result.refused.labels.explicitEnd,true);assert.equal(result.refused.labels.emptyContainer,true);
 assert.equal(result.advertisedPagesOutstanding,true);assert.equal(result.completenessProven,false);
});

test('missing next, wrong scope, wrong current page, hidden and direct links have distinct observations',()=>{
 assert.equal(compare(page({next:null})).refused.terminalShape,false);
 assert.equal(compare(page({next:null,last:1450,active:1449})).refused.currentBound,false);
 assert.equal(compare(page({}).replaceAll(pageUrl(1451),'https://example.invalid/')).refused.invalidNavigation,1);
 const a=compare(page({next:null,last:1450})+'<a href="'+pageUrl(1451)+'">Out of pager</a>');
 assert.equal(a.refused.nonPagerHigher,true);assert.equal(a.completenessProven,false);
 const b=compare(page({next:null,last:1450})+'<iframe>Access denied</iframe>');
 assert.equal(b.refused.labels.interruption,true);assert.equal(b.completenessProven,false);
 assert.throws(()=>compareSavedNavigation(previous,Buffer.from(page({}))),/original_refusal/);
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
  const report=await inspectPager({environment,fetcher,clock});
  assert.equal(report.completed,false);assert.equal(report.result,null);assert.equal(calls.length,scenario==='acl'?3:4);
  assert.equal(report.requests.byObject.rawAcl+report.requests.byObject.rawBody,0);
  assert.doesNotMatch(JSON.stringify(report),/canary|secret|https:|\.bin|@|<|>/);
 }
});

test('the fence refuses raw access, foreign origin, listings, mutations and retries',async()=>{
 for(const [url,init] of [[BASE+'?acl=',{method:'POST'}],[BASE+'?acl=',{body:'data'}],[BASE+'?list-type=2',{}],
  ['https://autopapa.ge/',{}],['https://s3.regru.cloud'+PHYSICAL+RAW_KEY,{}]]){
  let calls=0;const fence=createPagerFence(async()=>{calls++;},{clock}),valid={method:'GET',redirect:'error'};
  await assert.rejects(fence.fetch(url,{...valid,...init}));await assert.rejects(fence.fetch(BASE+'?acl=',valid));
  assert.throws(()=>fence.authorizePair(Buffer.from('{}')));assert.equal(calls,0);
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
 assert.equal(verifyPagerInvocation(profile).markerPath,MARKER);
 for(const change of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'cycle'},{GITHUB_EVENT_NAME:'schedule'},{GITHUB_WORKFLOW_REF:'unknown'}])
  assert.throws(()=>verifyPagerInvocation({...profile,environment:{...profile.environment,...change}}));
 await fs.appendFile(path.join(profile.root,'controller.txt'),'changed');
 assert.throws(()=>verifyPagerInvocation(profile));
}));

test('the workflow validates offline first and saves only the selected JSON artifact',async()=>{
 const text=await fs.readFile(new URL('../.github/workflows/inspect-georgia-pager-48971479104.yml',import.meta.url),'utf8');
 assert(text.includes(MARKER));assert(text.includes('contents: read'));assert(text.includes('persist-credentials: false'));
 assert.equal((text.match(/secrets\./g)||[]).length,2);
 assert(text.indexOf(' --verify')<text.indexOf('secrets.'));assert(text.indexOf(' --test ')<text.indexOf('secrets.'));
 assert(text.includes('path: georgia-pager-48971479104-readonly.json'));
 assert.doesNotMatch(text,/SSH_|workflow_dispatch|pull_request|schedule:|contents: write|continue-on-error/);
});
