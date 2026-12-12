import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {MARKER,OPERATION,WORKFLOW,verifyReplayInvocation,inspectReplay,replayPair}
 from '../scripts/catalog-next/inspect-georgia-replay-48971479104.mjs';
import {KEYS} from '../scripts/catalog-next/inspect-georgia-tail-48971479104.mjs';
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
