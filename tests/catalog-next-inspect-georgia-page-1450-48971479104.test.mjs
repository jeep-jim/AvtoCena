import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {RECEIPT_SHA,PREVIOUS_SHA,RAW_BYTES,RECEIPT_KEY,RAW_KEY,MARKER,OPERATION,WORKFLOW,
 verifyPageInvocation,inspectPage,observeRefusedPage,createPageFence,receiptBodyPin}
 from '../scripts/catalog-next/inspect-georgia-page-1450-48971479104.mjs';
import {TARGET,KEYS,ROOT_KEY} from '../scripts/catalog-next/inspect-georgia-tail-48971479104.mjs';
import {autoPapaSourceUrl,parseAutoPapaSavedPage} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
 YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
 YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret-never-print'};
const BASE='https://s3.regru.cloud/avtocena-staging-8120751',PHYSICAL='/avtocena-staging-8120751/migration-staging/full-20261011/';
const CANARY='private-canary token=secret user@example.invalid 192.0.2.19 https://private.invalid/?session=hidden';

const clock=()=>Date.parse('2026-12-12T15:00:00.000Z');
const acl=owner=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';



const fixture=()=>autoPapaHtml({page:1450,last:1457,rows:[{id:'7909988123',extra:CANARY}]});
const inspect=text=>observeRefusedPage(Buffer.from(text));
test('only the recorded page, exact failed receipt and previous receipt are pinned',()=>{
 assert.equal(TARGET.runId,'48971479104');assert.equal(TARGET.attempt,'1');assert.equal(KEYS[1],RECEIPT_KEY);
 assert.equal(RAW_KEY,ROOT_KEY+'raw/autopapa-list/1450.bin');assert.equal(RAW_BYTES,178186);
 assert.equal(RECEIPT_SHA,'177ed25a0363da45860ca12f9369640a8b0d84835d59d16bd47239f36d9508c7');
 assert.equal(PREVIOUS_SHA,'b3466b96b2cbc7f6a4a9514fc3f9b456431eeff99575067544a755850f1269bd');
 assert.throws(()=>receiptBodyPin(Buffer.from('{}')),/receipt_hash/);
});

test('an untouched synthetic listing is refused even for an inert comment, with no disclosure of card contents',()=>{
 const text='<!-- captcha '+CANARY+' -->'+fixture();
 assert.throws(()=>parseAutoPapaSavedPage(Buffer.from(text),autoPapaSourceUrl(1450)),/georgia_autopapa_html_challenge/);
 const result=inspect(text);
 assert.equal(result.originalRefusalConfirmed,true);assert.deepEqual(result.markers.captchaReference.prefixLocations,['comment']);
 assert.equal(result.structure.articleElements,1);assert.equal(result.structure.articlesWithDetailLink,1);
 assert.equal(result.structure.pagerElements,1);assert.equal(result.structure.currentPage1450,true);assert.equal(result.structure.exactNextPage1451,true);
 assert.doesNotMatch(JSON.stringify(result),/private|canary|7909988123|Camry|Toyota|https:|@|<|>|\.bin/);
});

test('the ordinary model name Challenger does not trigger the original test; accepted pages are outside scope',()=>{
 const text=fixture().replace('Toyota Camry','Dodge Challenger');
 assert.equal(parseAutoPapaSavedPage(Buffer.from(text),autoPapaSourceUrl(1450)).pageNumber,1450);
 assert.throws(()=>inspect(text),/original_refusal/);
 assert.throws(()=>inspect(' '.repeat(8000)+'<!-- CAPTCHA -->'+text),/original_refusal/);
 assert.throws(()=>observeRefusedPage(Buffer.alloc(RAW_BYTES+1)),/body_limit/);
 assert.throws(()=>observeRefusedPage(Buffer.from([255])),/original_refusal/);
});

test('title, embedded resources, structured data, article text and forms have distinct finite locations',()=>{
 const listing=fixture().replace('Toyota Camry','captcha '+CANARY).replace('source-card','source-card captcha');
 const result=inspect('<head><title>Just a Moment</title><meta name="description" content="captcha">'+
  '<script src="/captcha"></script><script type="application/ld+json">{"test":"CAPTCHA"}</script>'+
  '<script>const str="<article>cf-chl";</script><style>.captcha {color:black}</style></head>'+
  '<form><iframe title="Access Denied"></iframe></form>'+listing);
 assert.deepEqual(result.markers.waitMessage.prefixLocations,['titleText']);
 assert.deepEqual(inspect('<script>const recaptcha=true;</script>'+fixture()).prefixCaptchaUse,{standalone:0,embeddedInWord:1});
 assert.deepEqual(result.markers.challengeReference.prefixLocations,['scriptText']);
 assert.deepEqual(result.markers.accessDenied.prefixLocations,['interactiveTag']);
 assert.deepEqual(result.markers.captchaReference.prefixLocations,['articleTag','articleText','metadata','scriptTag','structuredData','styleText']);
 assert.equal(result.structure.referenceInForm,true);assert.equal(result.structure.referenceInFrame,true);
 assert.equal(result.structure.articleElements,1);assert.equal(result.structure.forms,1);assert.equal(result.structure.frames,1);
 assert.doesNotMatch(JSON.stringify(result),/canary|https:|@|<|>|source-card|str=|black/);
});

test('a document with a wait title alone cannot be mistaken for a list; matches past the prefix are separate',()=>{
 const result=inspect('<title>Just a moment</title><body>'+(' '.repeat(8100))+'access denied</body>');
 assert.equal(result.structure.articleElements+result.structure.pagerElements,0);
 assert.equal(result.structure.hasTitle,true);assert.equal(result.markers.waitMessage.prefixCount,1);
 assert.equal(result.markers.accessDenied.prefixCount,0);assert.equal(result.markers.accessDenied.documentCount,1);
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
   assert.equal(url.pathname,PHYSICAL+RECEIPT_KEY);
   return new Response(scenario==='size'?Buffer.alloc(65537):CANARY,{status:scenario==='redirect'?302:200,headers:{etag:'"opaque"'}});
  };
  const report=await inspectPage({environment,fetcher,clock});
  assert.equal(report.completed,false);assert.equal(report.result,null);assert.equal(calls.length,scenario==='acl'?3:4);
  assert.equal(report.requests.byObject.rawAcl+report.requests.byObject.rawBody,0);
  assert.doesNotMatch(JSON.stringify(report),/canary|secret|https:|\.bin|@|<|>/);
 }
});

test('the fence refuses raw access, foreign origin, listings, mutations and retries',async()=>{
 for(const [url,init] of [[BASE+'?acl=',{method:'POST'}],[BASE+'?acl=',{body:'data'}],[BASE+'?list-type=2',{}],
  ['https://autopapa.ge/',{}],['https://s3.regru.cloud'+PHYSICAL+RAW_KEY,{}]]){
  let calls=0;const fence=createPageFence(async()=>{calls++;},{clock}),valid={method:'GET',redirect:'error'};
  await assert.rejects(fence.fetch(url,{...valid,...init}));await assert.rejects(fence.fetch(BASE+'?acl=',valid));
  assert.throws(()=>fence.authorizeSavedBody(Buffer.from('{}')));assert.equal(calls,0);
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
 assert.equal(verifyPageInvocation(profile).markerPath,MARKER);
 for(const change of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'cycle'},{GITHUB_EVENT_NAME:'schedule'},{GITHUB_WORKFLOW_REF:'unknown'}])
  assert.throws(()=>verifyPageInvocation({...profile,environment:{...profile.environment,...change}}));
 await fs.appendFile(path.join(profile.root,'controller.txt'),'changed');
 assert.throws(()=>verifyPageInvocation(profile));
}));

test('the workflow validates offline first and saves only the selected JSON artifact',async()=>{
 const text=await fs.readFile(new URL('../.github/workflows/inspect-georgia-page-1450-48971479104.yml',import.meta.url),'utf8');
 assert(text.includes(MARKER));assert(text.includes('contents: read'));assert(text.includes('persist-credentials: false'));
 assert.equal((text.match(/secrets\./g)||[]).length,2);
 assert(text.indexOf(' --verify')<text.indexOf('secrets.'));assert(text.indexOf(' --test ')<text.indexOf('secrets.'));
 assert(text.includes('path: georgia-page-1450-48971479104-readonly.json'));
 assert.doesNotMatch(text,/SSH_|workflow_dispatch|pull_request|schedule:|contents: write|continue-on-error/);
});
