import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash,createPublicKey,generateKeyPairSync,privateDecrypt,createDecipheriv,constants} from 'node:crypto';
import * as production from '../scripts/catalog-next/georgia-saved-gallery-input.mjs';
import {signRawGcS3Request} from '../scripts/lib/catalog-raw-gc-s3.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const owner={runId:'99991',attempt:'1',revision:'a'.repeat(40)};
const at=Date.parse('2026-12-07T04:00:00.000Z'),clock=()=>at;
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
 YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
 YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-access-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret'};
const CANARY='private-error https://private.invalid/?credential=hidden';
const noChange=async()=>{};
const acl='<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const absentPolicy='<Error><Code>NoSuchBucketPolicy</Code></Error>';
function wire(before){
 const calls=[];
 return {calls,fetcher:async(url,init)=>{
  calls.push({url,init});
  assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
  assert.equal(init.cache,'no-store');assert.ok(init.signal instanceof AbortSignal);assert.equal(init.body,undefined);
  assert.equal(url,calls.length===1?'https://s3.regru.cloud/avtocena-staging-8120751?acl=':
   'https://s3.regru.cloud/avtocena-staging-8120751?policy=');
  assert.ok(calls.length<=2);assert.match(init.headers.authorization,/^AWS4-HMAC-SHA256 /);
  const supplied=await before?.(calls.length);if(supplied)return supplied;
  return calls.length===1?new Response(acl):new Response(absentPolicy,{status:404});
 }};
}
const issue=(module,transport,extra={})=>module.issueSavedGalleryInput({owner,environment,fetcher:transport.fetcher,clock,assertInvocation:noChange,...extra});
function assertNoCapability(report){
 assert.equal(report.completed,false);assert.equal(report.capabilityIssued,false);assert.equal(report.envelope,null);
 assert.equal(JSON.stringify(report).includes(CANARY),false);
 assert.equal(JSON.stringify(report).includes(environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY),false);
 assert.equal(JSON.stringify(report).includes(environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID),false);
}

const sourceUrl=new URL('../scripts/catalog-next/georgia-saved-gallery-input.mjs',import.meta.url);
// The only operational literals changed in an isolated copy are the public
// recipient and raw SHA. The same real signer/encryption/private guards execute
// with synthetic data; no actual HTML or real recipient private key is read.
const syntheticRaw=Buffer.alloc(54708,97);
const keys=generateKeyPairSync('rsa',{modulusLength:3072});
const testPublicKey=keys.publicKey.export({type:'spki',format:'pem'}).toString();
async function recipientFixture(run){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'saved-input-recipient-'));
 try{
  let source=await fs.readFile(sourceUrl,'utf8');
  assert.equal(source.split("export const RAW_SHA256='"+production.RAW_SHA256+"';").length,2);
  source=source.replace("export const RAW_SHA256='"+production.RAW_SHA256+"';","export const RAW_SHA256='"+hash(syntheticRaw)+"';");
  source=source.replace("export const PUBLIC_KEY_SHA256='"+production.PUBLIC_KEY_SHA256+"';",
   "export const PUBLIC_KEY_SHA256='"+hash(testPublicKey)+"';");
  const pattern=/export const PUBLIC_KEY_PEM=\[[\s\S]*?\]\.join\('\\n'\);/;
  assert.ok(pattern.test(source));source=source.replace(pattern,'export const PUBLIC_KEY_PEM='+JSON.stringify(testPublicKey)+';');
  source=source.replace(/from '(\.[^']+)'/g,(_,specifier)=>"from '"+new URL(specifier,sourceUrl).href+"'");
  const file=path.join(dir,'fixture.mjs');await fs.writeFile(file,source,{mode:0o600});
  await run(await import(pathToFileURL(file).href));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
}
function decrypt(envelope){
 assert.equal(hash(JSON.stringify(envelope.binding)),envelope.aadSha256);
 const ciphertext=Buffer.from(envelope.ciphertextBase64,'base64');
 assert.equal(ciphertext.length,envelope.ciphertextBytes);assert.equal(hash(ciphertext),envelope.ciphertextSha256);
 const key=privateDecrypt({key:keys.privateKey,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},
  Buffer.from(envelope.wrappedKeyBase64,'base64'));
 assert.equal(key.length,32);
 const cipher=createDecipheriv('aes-256-gcm',key,Buffer.from(envelope.nonceBase64,'base64'));
 cipher.setAAD(Buffer.from(JSON.stringify(envelope.binding)));cipher.setAuthTag(Buffer.from(envelope.tagBase64,'base64'));
 try{return JSON.parse(Buffer.concat([cipher.update(ciphertext),cipher.final()]).toString());}
 finally{key.fill(0);}
}
function signatureForPut(put,body){
 const url=new URL(put.url),headers={...put.headers};delete headers.authorization;
 const atText=headers['x-amz-date'],date=atText.slice(0,4)+'-'+atText.slice(4,6)+'-'+atText.slice(6,8)+'T'+
  atText.slice(9,11)+':'+atText.slice(11,13)+':'+atText.slice(13,15)+'Z';
 delete headers.host;delete headers['x-amz-date'];delete headers['x-amz-content-sha256'];
 return signRawGcS3Request({method:put.method,host:url.host,path:url.pathname,query:Object.fromEntries(url.searchParams),
  body,headers,region:'us-east-1',accessKeyId:environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,
  secretAccessKey:environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY,at:Date.parse(date)}).headers.authorization;
}

test('fixed real body/recipient/source pins and existing immutable source scope are preserved',()=>{
 assert.equal(production.RAW_BYTES,54708);
 assert.equal(production.RAW_SHA256,'97915100374c2adbd4648c870a5102ddd6d980b2cacd7059831a65d107f7789b');
 assert.equal(production.PUBLIC_KEY_SHA256,'8e185a81a0488cd28fd0d17388641aa6e4bf2faa3c17a9923760db1f8f6170d5');
 assert.equal(hash(production.PUBLIC_KEY_PEM),production.PUBLIC_KEY_SHA256);
 assert.equal(Buffer.byteLength(production.PUBLIC_KEY_PEM),625);
 assert.equal(createPublicKey(production.PUBLIC_KEY_PEM).asymmetricKeyDetails.modulusLength,3072);
 assert.equal(production.PUBLIC_KEY_PEM.includes('PRIVATE KEY'),false);
 const key=production.savedGalleryInputKey(owner);
 assert.equal(key,'catalog/market-rebuild/v1/georgia/runs/99991/1/source/raw/autopapa-detail/900410.bin');
 assert.equal(parserMarketScope('georgia').immutable(key),key);
 assert.equal(production.SOURCE.observedAt,'2026-12-07T01:24:11.350Z');
 assert.equal(hash(production.SOURCE.sourceId+':'+production.SOURCE.sourceOfferId).slice(0,24),production.SOURCE.offerId);
});

test('issuer makes exactly two privacy GETs and emits only encrypted, body-bound create authorization',async()=>recipientFixture(async module=>{
 const transport=wire(),report=await issue(module,transport);
 assert.equal(report.completed,true);assert.equal(report.capabilityIssued,true);assert.equal(report.privateBucketVerified,true);
 assert.equal(report.uploadPerformedByIssuer,false);assert.equal(report.rawReadbackVerified,false);
 assert.equal(report.requests.gets,2);assert.equal(transport.calls.length,2);
 for(const field of ['puts','posts','deletes'])assert.equal(report.requests[field],0);
 for(const field of ['nativeStorageWrites','sourceRequests','hostRequests','stateReads','stateWrites','listRequests','deleteRequests'])
  assert.equal(report.scope[field],0);
 for(const field of ['plaintextIncluded','plaintextCredentialsIncluded','generalStorageCredentialsIncluded','sourceCollectionComplete','marketCoverageComplete','publicationAuthority','withdrawalAuthority'])
  assert.equal(report.scope[field],false);
 const put=decrypt(report.envelope);
 assert.equal(put.kind,'georgia-saved-gallery-exact-put-v1');assert.equal(put.method,'PUT');
 assert.equal(put.url,'https://s3.regru.cloud/avtocena-staging-8120751/migration-staging/full-20261011/'+report.input.key);
 assert.deepEqual(put.owner,owner);assert.deepEqual(put.input,report.input);assert.deepEqual(put.source,module.SOURCE);
 assert.equal(put.headers['content-length'],'54708');assert.equal(put.headers['content-type'],'text/html; charset=utf-8');
 assert.equal(put.headers['x-amz-content-sha256'],hash(syntheticRaw));assert.equal(put.headers['if-none-match'],'*');
 assert.equal(put.headers['x-amz-acl'],'private');
 assert.equal(signatureForPut(put,syntheticRaw),put.headers.authorization);
 assert.equal(Date.parse(put.clientUseBefore)-Date.parse(put.issuedAt),300000);
 assert.equal(report.envelope.algorithm,'RSA-3072-OAEP-SHA256+AES-256-GCM');
 assert.equal(Buffer.from(report.envelope.wrappedKeyBase64,'base64').length,384);
 assert.equal(Buffer.from(report.envelope.nonceBase64,'base64').length,12);
 assert.equal(Buffer.from(report.envelope.tagBase64,'base64').length,16);
 for(const value of [CANARY,'AWS4-HMAC-SHA256',environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,
  environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY,put.headers.authorization,syntheticRaw.toString()])
  assert.equal(JSON.stringify(report).includes(value),false);
}));

test('same signed capability cannot authorize other body, path, method, ACL, length or overwrite condition',async()=>recipientFixture(async module=>{
 const report=await issue(module,wire()),put=decrypt(report.envelope);
 const mutations=[
  candidate=>{candidate.url=candidate.url.replace('/900410.bin','/900411.bin');},
  candidate=>{candidate.url=candidate.url.replace('/99991/','/99992/');},
  candidate=>{candidate.method='POST';},
  candidate=>{candidate.headers['if-none-match']='changed';},
  candidate=>{delete candidate.headers['if-none-match'];},
  candidate=>{candidate.headers['x-amz-acl']='public-read';},
  candidate=>{candidate.headers['content-length']='54709';},
  candidate=>{candidate.headers['content-type']='application/octet-stream';},
 ];
 for(const mutate of mutations){
  const changed=structuredClone(put);mutate(changed);
  assert.notEqual(signatureForPut(changed,syntheticRaw),put.headers.authorization);
 }
 const changed=Buffer.from(syntheticRaw);changed[0]=98;
 assert.notEqual(signatureForPut(put,changed),put.headers.authorization);
 // Conditional replay is tested independently of cryptographic identity.
 const created=new Set();
 const accept=()=>{assert.equal(put.headers['if-none-match'],'*');if(created.has(put.url))return 412;created.add(put.url);return 200;};
 assert.equal(accept(),200);assert.equal(accept(),412);
}));

test('AES authentication binds public owner/body/date metadata and detects altered ciphertext/tag',async()=>recipientFixture(async module=>{
 const report=await issue(module,wire()),second=await issue(module,wire());
 assert.notEqual(report.envelope.ciphertextBase64,second.envelope.ciphertextBase64);
 for(const mutate of [
  e=>{e.binding.owner.runId='99992';e.aadSha256=hash(JSON.stringify(e.binding));},
  e=>{e.binding.input.sha256='a'.repeat(64);e.aadSha256=hash(JSON.stringify(e.binding));},
  e=>{e.binding.clientUseBefore='2027-01-01T00:00:00.000Z';e.aadSha256=hash(JSON.stringify(e.binding));},
  e=>{e.tagBase64=Buffer.alloc(16).toString('base64');},
  e=>{const bytes=Buffer.from(e.ciphertextBase64,'base64');bytes[0]^=1;e.ciphertextBase64=bytes.toString('base64');e.ciphertextSha256=hash(bytes);},
 ]){
  const changed=structuredClone(report.envelope);mutate(changed);assert.throws(()=>decrypt(changed));
 }
}));

test('invalid owner, runtime overrides, storage endpoint and credentials fail before any network call',async()=>{
 for(const bad of [null,{...owner,attempt:'2'},{...owner,runId:'0'},{...owner,runId:99991},{...owner,runId:'9007199254740992'},
  {...owner,runId:'../1'},{...owner,revision:'0'.repeat(40)},{...owner,key:'foreign'}]){
  const transport=wire();assertNoCapability(await issue(production,transport,{owner:bad}));assert.equal(transport.calls.length,0);
 }
 for(const patch of [{YC_OBJECT_STORAGE_ENDPOINT:'https://foreign.invalid'},{YC_OBJECT_STORAGE_PREFIX:'foreign/'},
  {YC_OBJECT_STORAGE_BUCKET:'foreign'},{YC_OBJECT_STORAGE_ACCESS_KEY_ID:''},{YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:''}]){
  const transport=wire();assertNoCapability(await issue(production,transport,{environment:{...environment,...patch}}));
  assert.equal(transport.calls.length,0);
 }
 const transport=wire(),report=await issue(production,transport,{key:'foreign',rawSha:'b'.repeat(64),rawBytes:1,publicKey:testPublicKey});
 assert.equal(report.completed,true);assert.equal(report.input.sha256,production.RAW_SHA256);assert.equal(report.input.bytes,54708);
 assert.equal(report.envelope.publicKeySha256,production.PUBLIC_KEY_SHA256);
});

test('privacy failures, transport failures, redirects and oversized responses issue no capability or retries',async t=>{
 const cases=[
  ['acl403',()=>new Response(CANARY,{status:403}),1],
  ['acl public',()=>new Response(acl.replace('FULL_CONTROL','READ')),1],
  ['policy grant',n=>n===2?Response.json({Version:'2012-10-17',Statement:{Effect:'Allow'}}):null,2],
  ['policy unknown404',n=>n===2?new Response(CANARY,{status:404}):null,2],
  ['policy503',n=>n===2?new Response(CANARY,{status:503}):null,2],
  ['transport',()=>{throw Error(CANARY);},1],
  ['redirect',()=>new Response(CANARY,{status:307,headers:{location:'https://private.invalid'}}),1],
  ['wrong response URL',()=>({status:200,redirected:false,url:'https://private.invalid',headers:new Headers(),body:[]}),1],
  ['oversized',()=>new Response(Buffer.alloc(65537)),1],
 ];
 for(const [name,before,count]of cases)await t.test(name,async()=>{
  const transport=wire(before),report=await issue(production,transport);assertNoCapability(report);
  assert.equal(transport.calls.length,count);
 });
});

test('elapsed deadline and late controller change discard capability after the last privacy GET',async()=>{
 let now=at;const transport=wire(n=>{if(n===2)now=at+45000;});
 const report=await issue(production,transport,{clock:()=>now});assertNoCapability(report);assert.equal(transport.calls.length,2);
 assert.equal(report.failure.errorCode,'georgia_saved_input_deadline');
 let checks=0;const changed=wire(),second=await issue(production,changed,{assertInvocation:async()=>{
  if(++checks===6)throw Error('georgia_saved_input_native_changed');
 }});
 assertNoCapability(second);assert.equal(changed.calls.length,2);assert.equal(second.failure.phase,'final_invocation');
});

async function invocationFixture(run){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'saved-input-invocation-')),root=path.join(dir,'repo'),eventPath=path.join(dir,'event.json');
 const git=args=>execFileSync('git',['-c','user.name=Offline fixture','-c','user.email=fixture@example.invalid',...args],
  {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 try{
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});git(['init','-q','--initial-branch=main']);
  await fs.writeFile(path.join(root,'controller.txt'),'reviewed\n');git(['add','--all']);git(['commit','-qm','controller']);const parent=git(['rev-parse','HEAD']);
  await fs.writeFile(path.join(root,production.MARKER),JSON.stringify({version:1,operation:production.OPERATION,approvedSourceSha:parent}));
  git(['add','--all']);git(['commit','-qm','marker']);const head=git(['rev-parse','HEAD']);
  await fs.writeFile(eventPath,JSON.stringify({before:parent,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  await run({root,environment:{...environment,GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:production.WORKFLOW,GITHUB_JOB:'issue',
   GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
   GITHUB_RUN_ID:'99991',GITHUB_SHA:head,GITHUB_EVENT_PATH:eventPath}});
 }finally{await fs.rm(dir,{recursive:true,force:true});}
}

test('native invocation is marker-only, exact repository/main/parent/attempt and verify requires no credential',async()=>invocationFixture(async profile=>{
 assert.equal(production.verifySavedGalleryInputInvocation(profile).owner.revision,profile.environment.GITHUB_SHA);
 for(const [key,value]of [['GITHUB_ACTIONS','false'],['GITHUB_EVENT_NAME','workflow_dispatch'],['GITHUB_EVENT_NAME','schedule'],
  ['GITHUB_WORKFLOW_REF','foreign'],['GITHUB_JOB','inspect'],['GITHUB_RUN_ATTEMPT','2'],['GITHUB_RUN_ID','invalid'],
  ['GITHUB_REPOSITORY','foreign'],['GITHUB_REF','refs/heads/other']])
  assert.throws(()=>production.verifySavedGalleryInputInvocation({...profile,environment:{...profile.environment,[key]:value}}));
 const env={...profile.environment};delete env.YC_OBJECT_STORAGE_ACCESS_KEY_ID;delete env.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY;
 const transport=wire(),output=[];
 assert.equal(await production.savedGalleryInputMain({...profile,environment:env,argv:['--verify'],fetcher:transport.fetcher,output:v=>output.push(v)}),0);
 assert.equal(output[0].verified,true);assert.equal(transport.calls.length,0);
 assert.equal(await production.savedGalleryInputMain({...profile,argv:['--issue','--key=foreign'],fetcher:transport.fetcher,output:v=>output.push(v)}),1);
 assert.equal(transport.calls.length,0);
}));

test('actual native tracked mutation during policy read rejects before encrypted output',async()=>invocationFixture(async profile=>{
 const transport=wire(async n=>{if(n===2)await fs.writeFile(path.join(profile.root,'controller.txt'),'changed\n');});
 const output=[];
 assert.equal(await production.savedGalleryInputMain({...profile,argv:['--issue'],fetcher:transport.fetcher,clock,output:v=>output.push(v)}),1);
 assert.equal(transport.calls.length,2);assert.equal(output.length,1);assertNoCapability(output[0]);
}));

test('workflow is additive, push-only, credential-free preflight then exact encrypted artifact only',async()=>{
 const source=await fs.readFile(new URL('../.github/workflows/catalog-next-georgia-saved-input.yml',import.meta.url),'utf8');
 assert.ok(source.includes("paths: ['"+production.MARKER+"']"));assert.equal(source.includes('workflow_dispatch'),false);
 assert.ok(source.indexOf('georgia-saved-gallery-input.mjs --verify')<source.indexOf('REGCLOUD_S3_ACCESS_KEY_ID'));
 assert.ok(source.indexOf('tests/catalog-next-georgia-saved-gallery-input.test.mjs')<source.indexOf('REGCLOUD_S3_ACCESS_KEY_ID'));
 assert.ok(source.includes('--issue > georgia-saved-gallery-900410-input.json'));
 assert.ok(source.includes('path: georgia-saved-gallery-900410-input.json'));assert.ok(source.includes('retention-days: 1'));
 assert.equal(/ssh|curl|wget|npm|PRIVATE KEY|workflow_dispatch|source-900410.html/.test(source),false);
});
