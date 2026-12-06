import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash,createPublicKey} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import * as production from '../scripts/catalog-next/export-georgia-autopapa-503-47605319979.mjs';
import {TARGET_IDENTITY,SOURCE_ID,RECEIPT_KEY,RAW_KEY,SCOPE_SHA256,REQUEST_URL,REQUEST_HEADERS_SHA256}
 from '../scripts/catalog-next/inspect-georgia-autopapa-503-47605319979.mjs';

const sourceUrl=new URL('../scripts/catalog-next/export-georgia-autopapa-503-47605319979.mjs',import.meta.url);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),json=value=>Buffer.from(JSON.stringify(value)+'\n');
const CANARY='private-synthetic-error-only token=secret https://private.invalid/?session=hidden';
const rawDefault=Buffer.from(CANARY.padEnd(189,'x'));assert.equal(rawDefault.length,189);
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
 YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
 YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret'};
const clock=()=>Date.parse('2026-12-06T05:00:00.000Z');
const physical='/avtocena-staging-8120751/migration-staging/full-20261011/';
const acl=owner=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
function receipt(){return {version:2,kind:'georgia-provider-source-response-v2',market:'georgia',sourceId:SOURCE_ID,
 identity:{...TARGET_IDENTITY},scopeSha256:SCOPE_SHA256,sequence:53,sourcePageNumber:43,attemptNumber:3,
 invocationSha256:'a'.repeat(64),previousReceiptSha256:'b'.repeat(64),
 request:{method:'GET',url:REQUEST_URL,headersSha256:REQUEST_HEADERS_SHA256},
 requestedAt:'2026-12-06T04:04:46.575Z',receivedAt:'2026-12-06T04:04:47.178Z',parsedAt:'2026-12-06T04:04:47.776Z',
 response:{httpStatus:503,contentType:'text/html',redirected:false},raw:{key:RAW_KEY,bytes:189,sha256:hash(rawDefault)},
 failure:'georgia_provider_capture_http_status',analysis:null,retry:{allowed:false,delayMs:null,reason:'attempts_exhausted'}};}
const receiptDefault=json(receipt());
function transport({receiptBytes=receiptDefault,raw=rawDefault,before,objectAcl}={}){
 const calls=[],objects=new Map([[RECEIPT_KEY,receiptBytes],[RAW_KEY,raw]]);
 const fetcher=async(input,init)=>{
  const url=new URL(input),key=url.pathname.startsWith(physical)?url.pathname.slice(physical.length):null;
  const part=url.searchParams.has('acl')?'acl':url.searchParams.has('policy')?'policy':'body';
  calls.push({key,part,method:init.method});
  assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(init.method,'GET');assert.equal(init.redirect,'error');
  assert.equal(init.credentials,'omit');assert.equal(init.cache,'no-store');assert.ok(init.signal instanceof AbortSignal);
  assert.match(init.headers.authorization,/^AWS4-HMAC-SHA256 /);
  const response=await before?.({key,part,calls});if(response)return response;
  if(part==='acl')return new Response(objectAcl?.(key)??acl('owner'));
  if(part==='policy')return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
  assert.ok(objects.has(key));return new Response(objects.get(key),{headers:{etag:'"private-etag"','x-private':CANARY}});
 };return {calls,fetcher};
}

// No actual private body or receipt is present in the test. Only these two
// expected hash literals are replaced in an isolated module copy, so the same
// strict operational path can be exercised with synthetic bytes. Production
// exports accept no pin overrides. Imports still resolve to the real helpers.
async function fixture(run,{receiptSha=hash(receiptDefault),rawSha=hash(rawDefault)}={}){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'autopapa-encrypted-fixture-'));
 try{
  let source=await fs.readFile(sourceUrl,'utf8');
  for(const [name,actual,wanted]of [['RECEIPT_SHA256',production.RECEIPT_SHA256,receiptSha],['RAW_SHA256',production.RAW_SHA256,rawSha]]){
   const from="export const "+name+"='"+actual+"';",to="export const "+name+"='"+wanted+"';";
   assert.equal(source.split(from).length,2);source=source.replace(from,to);
  }
  source=source.replace(/from '(\.[^']+)'/g,(_,specifier)=>"from '"+new URL(specifier,sourceUrl).href+"'");
  const file=path.join(directory,'fixture.mjs');await fs.writeFile(file,source,{mode:0o600});
  await run(await import(pathToFileURL(file).href));
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}

test('public recipient and immutable receipt/raw pins match the verified prior read and cannot be overridden',()=>{
 assert.equal(production.RECEIPT_SHA256,'84113cf3bb3e5817adcea680a7bac98f67eaea0cfb4aa0917b9cfdd1a17e1f57');
 assert.equal(production.RAW_SHA256,'f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4');
 assert.equal(production.PUBLIC_KEY_SHA256,'5232a12318f2844298aeb5c3dbc04b70105ddee566791f9c894e9e6671d2cad4');
 assert.equal(hash(production.PUBLIC_KEY_PEM),production.PUBLIC_KEY_SHA256);
 const key=createPublicKey(production.PUBLIC_KEY_PEM);assert.equal(key.type,'public');assert.equal(key.asymmetricKeyType,'rsa');
 assert.equal(key.asymmetricKeyDetails.modulusLength,3072);assert.equal(production.PUBLIC_KEY_PEM.includes('PRIVATE KEY'),false);
 assert.throws(()=>production.checkedPinnedAutoPapa503Receipt(receiptDefault),{message:'georgia_autopapa_503_export_receipt_pin'});
});

test('fixed RSA OAEP SHA256 helper produces randomized 384-byte ciphertext without serializing synthetic plaintext',()=>{
 const one=production.encryptAutoPapa503Body(rawDefault),two=production.encryptAutoPapa503Body(rawDefault);
 assert.equal(one.algorithm,'RSA-3072-OAEP-SHA256');assert.equal(one.publicKeySha256,production.PUBLIC_KEY_SHA256);
 assert.equal(one.plaintextBytes,189);assert.equal(one.plaintextSha256,hash(rawDefault));assert.equal(one.cipherBytes,384);
 assert.equal(Buffer.from(one.cipherBase64,'base64').length,384);assert.match(one.cipherBase64,/^[A-Za-z0-9+/]{512}$/);
 assert.notEqual(one.cipherBase64,two.cipherBase64);assert.equal(JSON.stringify(one).includes(CANARY),false);
 assert.equal(JSON.stringify(one).includes(rawDefault.toString('base64')),false);
 for(const bad of [rawDefault.toString(),rawDefault.subarray(0,188),Buffer.concat([rawDefault,Buffer.from('x')]),null])
  assert.throws(()=>production.encryptAutoPapa503Body(bad));
});

test('unchanged production pins refuse a canonical synthetic receipt after four GETs and before either raw GET',async()=>{
 const wire=transport(),report=await production.exportSavedAutoPapa503({environment,fetcher:wire.fetcher,clock,
  receiptSha:hash(receiptDefault),rawSha:hash(rawDefault)});
 assert.equal(report.completed,false);assert.equal(report.result,null);assert.equal(wire.calls.length,4);
 assert.equal(wire.calls.some(row=>row.key===RAW_KEY),false);assert.equal(report.failure.errorCode,'georgia_autopapa_503_export_receipt_pin');
 assert.equal(JSON.stringify(report).includes(CANARY),false);
});

test('isolated pinned fixture executes exactly the six real adapter GETs then returns cipher and bounded provenance only',async()=>fixture(async module=>{
 const wire=transport(),report=await module.exportSavedAutoPapa503({environment,fetcher:wire.fetcher,clock});
 assert.equal(report.completed,true);assert.equal(report.requests.totalGets,6);
 assert.deepEqual(wire.calls.map(row=>[row.key,row.part]),[[null,'acl'],[null,'policy'],[RECEIPT_KEY,'acl'],[RECEIPT_KEY,'body'],[RAW_KEY,'acl'],[RAW_KEY,'body']]);
 for(const key of ['privateBucketVerified','privateReceiptVerified','privateRawVerified'])assert.equal(report[key],true);
 assert.equal(report.result.knownReceiptPinVerified,true);assert.equal(report.result.knownRawPinVerified,true);
 assert.equal(report.result.receiptSha256,hash(receiptDefault));assert.equal(report.result.plaintextSha256,hash(rawDefault));
 assert.equal(report.result.responseHeaders,null);assert.equal(report.result.plaintextBytes,189);
 assert.equal(Buffer.from(report.result.cipherBase64,'base64').length,384);
 assert.deepEqual(Object.keys(report.result).sort(),['receiptSha256','knownReceiptPinVerified','knownRawPinVerified','httpStatus','retryReason',
  'responseHeaders','algorithm','publicKeySha256','cipherBytes','cipherBase64','plaintextBytes','plaintextSha256'].sort());
 for(const value of [CANARY,rawDefault.toString('base64'),'private-etag',environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY,REQUEST_URL])
  assert.equal(JSON.stringify(report).includes(value),false);
 for(const key of ['listGets','storageWrites','sourceRequests','hostRequests','controlReads','marketStateReads','marketStateWrites','deleteRequests'])
  assert.equal(report.scope[key],0);
 for(const key of ['plaintextIncluded','rawReportIncluded','fullReceiptChainVerified','captureCompletenessProven','publicationAuthority','withdrawalAuthority'])
  assert.equal(report.scope[key],false);
}));

test('changed receipt or raw metadata fails before raw authorization, even when a canonical fixture receipt is otherwise valid',async t=>{
 await t.test('changed known receipt',()=>fixture(async module=>{
  const changed=receipt();changed.parsedAt='2026-12-06T04:04:47.777Z';const wire=transport({receiptBytes:json(changed)});
  const report=await module.exportSavedAutoPapa503({environment,fetcher:wire.fetcher,clock});
  assert.equal(report.failure.errorCode,'georgia_autopapa_503_export_receipt_pin');assert.equal(wire.calls.length,4);assert.equal(report.result,null);
 }));
 for(const [name,mutate]of [['wrong raw length',r=>{r.raw.bytes=188;}],['wrong raw SHA',r=>{r.raw.sha256='0'.repeat(64);}],
  ['wrong owner',r=>{r.identity.attempt='2';}],['wrong page',r=>{r.sourcePageNumber=44;}]])await t.test(name,async()=>{
   const changed=receipt();mutate(changed);const bytes=json(changed);
   await fixture(async module=>{const wire=transport({receiptBytes:bytes});
    const report=await module.exportSavedAutoPapa503({environment,fetcher:wire.fetcher,clock});
    assert.equal(report.completed,false);assert.equal(report.result,null);assert.equal(wire.calls.length,4);
    assert.equal(wire.calls.some(row=>row.key===RAW_KEY),false);
   },{receiptSha:hash(bytes)});
  });
});

test('changed raw readback length or content produces no ciphertext after private reads',async()=>fixture(async module=>{
 for(const raw of [Buffer.alloc(189,120),rawDefault.subarray(0,188),Buffer.concat([rawDefault,Buffer.from('x')])]){
  const wire=transport({raw}),report=await module.exportSavedAutoPapa503({environment,fetcher:wire.fetcher,clock});
  assert.equal(report.completed,false);assert.equal(report.result,null);assert.equal(wire.calls.length,6);
  assert.equal(JSON.stringify(report).includes(CANARY),false);assert.equal(JSON.stringify(report).includes('cipherBase64'),false);
 }
}));

test('privacy and transport failures remain bounded and cannot expose plaintext or arbitrary failure text',async()=>fixture(async module=>{
 for(const [options,count]of [[{objectAcl:key=>key===RAW_KEY?acl('foreign'):acl('owner')},5],
  [{before:()=>{throw Error(CANARY);}},1],[{before:({key,part})=>key===RAW_KEY&&part==='body'?new Response(CANARY,{status:503}):null},6]]){
  const wire=transport(options),report=await module.exportSavedAutoPapa503({environment,fetcher:wire.fetcher,clock});
  assert.equal(report.completed,false);assert.equal(report.result,null);assert.equal(wire.calls.length,count);
  assert.equal(JSON.stringify(report).includes(CANARY),false);
 }
}));

async function invocationFixture(run){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'autopapa-encrypted-native-')),root=path.join(directory,'repo'),eventPath=path.join(directory,'event.json');
 const git=args=>execFileSync('git',['-c','user.name=Offline fixture','-c','user.email=fixture@example.invalid',...args],
  {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 try{
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});git(['init','-q','--initial-branch=main']);
  await fs.writeFile(path.join(root,'controller.txt'),'reviewed\n');git(['add','--all']);git(['commit','-qm','fixture controller']);const parent=git(['rev-parse','HEAD']);
  await fs.writeFile(path.join(root,production.MARKER),JSON.stringify({version:1,operation:production.OPERATION,approvedSourceSha:parent}));
  git(['add','--all']);git(['commit','-qm','marker only']);const head=git(['rev-parse','HEAD']);
  await fs.writeFile(eventPath,JSON.stringify({before:parent,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  await run({root,environment:{...environment,GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:production.WORKFLOW,GITHUB_JOB:'inspect',
   GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
   GITHUB_RUN_ID:'99991',GITHUB_SHA:head,GITHUB_EVENT_PATH:eventPath}});
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}

test('new exact marker invocation verifies before credential use and rejects all extra or foreign export inputs',async()=>invocationFixture(async profile=>{
 assert.equal(production.verifyAutoPapa503ExportInvocation(profile).sourceSha,profile.environment.GITHUB_SHA);
 for(const [key,value]of [['GITHUB_ACTIONS','false'],['GITHUB_EVENT_NAME','workflow_dispatch'],['GITHUB_EVENT_NAME','schedule'],
  ['GITHUB_WORKFLOW_REF','foreign'],['GITHUB_JOB','collect'],['GITHUB_RUN_ATTEMPT','2'],['GITHUB_RUN_ID','invalid']])
  assert.throws(()=>production.verifyAutoPapa503ExportInvocation({...profile,environment:{...profile.environment,[key]:value}}));
 const noCredentials={...profile.environment};delete noCredentials.YC_OBJECT_STORAGE_ACCESS_KEY_ID;delete noCredentials.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
 let calls=0;const output=[],fetcher=async()=>{calls++;throw Error(CANARY);};
 assert.equal(await production.autoPapa503ExportMain({...profile,environment:noCredentials,argv:['--verify'],fetcher,output:v=>output.push(v)}),0);
 assert.equal(calls,0);
 assert.equal(await production.autoPapa503ExportMain({...profile,environment:noCredentials,argv:['--export'],fetcher,output:v=>output.push(v)}),1);
 assert.equal(calls,0);
 assert.equal(await production.autoPapa503ExportMain({...profile,argv:['--export','--public-key=foreign'],fetcher,output:v=>output.push(v)}),1);
 assert.equal(calls,0);
 assert.equal(await production.autoPapa503ExportMain({...profile,argv:['--export'],fetcher,output:v=>output.push(v)}),1);
 assert.equal(calls,1);assert.equal(JSON.stringify(output).includes(CANARY),false);
}));

test('native controller change during the last private read discards even the encrypted result',async()=>invocationFixture(async profile=>fixture(async module=>{
 const output=[],wire=transport({before:async({key,part})=>{if(key===RAW_KEY&&part==='body')await fs.writeFile(path.join(profile.root,'controller.txt'),'changed\n');}});
 assert.equal(await module.autoPapa503ExportMain({...profile,argv:['--export'],fetcher:wire.fetcher,output:value=>output.push(value)}),1);
 assert.equal(wire.calls.length,6);assert.equal(output.length,1);assert.equal(output[0].completed,false);assert.equal(output[0].result,undefined);
 assert.equal(JSON.stringify(output).includes(CANARY),false);assert.equal(JSON.stringify(output).includes('cipherBase64'),false);
})));

test('workflow verifies and runs fixed-target tests before REG credentials and uploads only encrypted JSON',async()=>{
 const text=await fs.readFile(new URL('../.github/workflows/export-georgia-autopapa-503-47605319979.yml',import.meta.url),'utf8');
 assert.ok(text.includes("paths: ['"+production.MARKER+"']"));assert.equal(text.includes('workflow_dispatch'),false);
 assert.ok(text.indexOf('export-georgia-autopapa-503-47605319979.mjs --verify')<text.indexOf('REGCLOUD_S3_ACCESS_KEY_ID'));
 assert.ok(text.indexOf('tests/catalog-next-export-georgia-autopapa-503-47605319979.test.mjs')<text.indexOf('REGCLOUD_S3_ACCESS_KEY_ID'));
 assert.ok(text.includes('tests/catalog-next-inspect-georgia-autopapa-503-47605319979.test.mjs tests/readonly-marker-invocation.test.mjs'));
 assert.ok(text.includes('--export > georgia-autopapa-503-47605319979-encrypted.json'));
 assert.ok(text.includes('path: georgia-autopapa-503-47605319979-encrypted.json'));assert.ok(text.includes('retention-days: 1'));
 assert.equal(/ssh|curl|wget|npm|private\.pem|PRIVATE KEY/.test(text),false);
});
