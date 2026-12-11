import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {MANAGEMENT_CONTEXT_PATH as KEY,MANAGEMENT_ARCHIVE_FILE as NAME,managementArchiveInputs}
 from '../scripts/catalog-next/runtime-management-context.mjs';
import {savePrivateChinaGeneration,restorePrivateChinaGeneration} from '../scripts/catalog-next/private-generation.mjs';
import {savePrivateEuropeGeneration,restorePrivateEuropeGeneration} from '../scripts/catalog-next/europe-private-generation.mjs';
import {savePrivateKoreaGeneration,restorePrivateKoreaGeneration} from '../scripts/catalog-next/korea-private-generation.mjs';
import {savePrivateUaeGeneration,restorePrivateUaeGeneration} from '../scripts/catalog-next/uae-private-generation.mjs';
import {chinaGenerationRoot,createPrivateChinaGenerationStorage} from '../scripts/catalog-next/generation-storage.mjs';
import {europeObjectKey} from '../scripts/catalog-next/europe-reg-keys.mjs';
import {koreaObjectKey} from '../scripts/catalog-next/korea-reg-keys.mjs';
import {uaeObjectKey} from '../scripts/catalog-next/uae-reg-keys.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const owner={runId:'12345',attempt:'1',revision:'a'.repeat(40)};
const lanes=[['china',savePrivateChinaGeneration,restorePrivateChinaGeneration],
 ['europe',savePrivateEuropeGeneration,restorePrivateEuropeGeneration,europeObjectKey],
 ['korea',savePrivateKoreaGeneration,restorePrivateKoreaGeneration,koreaObjectKey],
 ['uae',savePrivateUaeGeneration,restorePrivateUaeGeneration,uaeObjectKey]];
const knowledge=Buffer.from(JSON.stringify({version:1,revision:'fixture-r1',models:{
 'toyota:rav4':{'same-model-other-market':{values:{engineCc:1998,powerHp:150},savedBy:'PRIVATE_FIXTURE'}}}},null,2)+'\n');

async function fixture(t,market,{legacy=false}={}){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'management-archive-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const directory=path.join(root,'context'),data=path.join(directory,'data'),filename=path.join(data,KEY);
 await fs.mkdir(path.dirname(filename),{recursive:true});await fs.writeFile(filename,knowledge);
 const pin={file:'data/'+KEY,bytes:knowledge.length,sha256:hash(knowledge)};
 const context={receipt:{files:legacy?[]:[pin]},paths:{directory,data}};
 const files={};
 for(const name of ['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','GENERATION.json',
  'RECONCILIATION.json','RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite',
  ...market==='china'?['source.sqlite']:market==='korea'?['reports.sqlite']:[]]){
  files[name]=path.join(root,name);await fs.writeFile(files[name],name==='RUNTIME_CONTEXT.json'
   ?JSON.stringify(context.receipt):JSON.stringify({fixture:true,market,name}));
 }
 const objects=new Map(),writes=[],reads=[];
 const storage={async assertPrivateBucket(){return {verified:true};},
  async putBinary(key,bytes,_contentType,condition){
   assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);
   writes.push(key);objects.set(key,Buffer.from(bytes));
  },
  async getBinary(key){reads.push(key);if(!objects.has(key))throw Error(market+'_private_read_missing');
   const data=Buffer.from(objects.get(key));return {data,size:data.length,checksum:hash(data)};
  }};
 const binding={market,generationId:`gen_${market}_${owner.runId}_${owner.attempt}`,runtimeSha:'b'.repeat(40),
  sourceDescriptorSha256:hash(await fs.readFile(files['SOURCE.json'])),
  generationManifestSha256:hash(await fs.readFile(files['GENERATION.json']))};
 return {root,directory,filename,pin,context,files,objects,writes,reads,storage,binding};
}

for(const [market,save,restore,keyValidator] of lanes){
 test(market+': optional management snapshot archives and restores the exact sealed bytes privately',async t=>{
  const f=await fixture(t,market),inputs=await managementArchiveInputs(f.context);
  assert.deepEqual(inputs.files,{[NAME]:f.filename});Object.assign(f.files,inputs.files);
  const saved=await save({owner,storage:f.storage,files:f.files,binding:f.binding});
  assert.equal(inputs.verify(saved.receipt),true);
  const pin=saved.receipt.files.find(row=>row.name===NAME);
  assert.equal(pin.bytes,knowledge.length);assert.equal(pin.sha256,hash(knowledge));
  assert.doesNotMatch(JSON.stringify(saved.receipt),/PRIVATE_FIXTURE|same-model-other-market/);
  const result=await restore({owner,storage:f.storage,expectedReceiptSha256:saved.receiptSha256,
   outputDirectory:path.join(f.root,'restored'),names:[NAME,'RUNTIME_CONTEXT.json']});
  assert.deepEqual(await fs.readFile(result.paths[NAME]),knowledge);
  const originalPin=JSON.parse(await fs.readFile(result.paths['RUNTIME_CONTEXT.json'])).files[0];
  assert.equal(pin.sha256,originalPin.sha256);assert.equal(pin.bytes,originalPin.bytes);
  const prefix=`catalog/market-rebuild/v1/${market}/runs/${owner.runId}/${owner.attempt}/generation/`;
  assert.ok(f.writes.every(key=>key.startsWith(prefix)));
  assert.equal(f.writes.at(-1),prefix+'complete.json');
  assert.equal(f.writes.some(key=>key.endsWith('/accepted.json')),false);
  if(keyValidator)for(const key of f.writes)assert.equal(keyValidator(key),key);
 });

 test(market+': an older context leaves the optional snapshot absent and still restores the generation',async t=>{
  const f=await fixture(t,market,{legacy:true});await fs.writeFile(f.filename,'unsealed invalid file');
  const inputs=await managementArchiveInputs(f.context);assert.deepEqual(inputs.files,{});
  const saved=await save({owner,storage:f.storage,files:f.files,binding:f.binding});
  assert.equal(inputs.verify(saved.receipt),true);assert.equal(saved.receipt.files.some(row=>row.name===NAME),false);
  const result=await restore({owner,storage:f.storage,expectedReceiptSha256:saved.receiptSha256,
   outputDirectory:path.join(f.root,'legacy'),names:['RUNTIME_CONTEXT.json','SOURCE.json']});
  assert.deepEqual(JSON.parse(await fs.readFile(result.paths['RUNTIME_CONTEXT.json'])),{files:[]});
  assert.equal(f.reads.some(key=>key.includes('/'+NAME+'/')),false);
 });

 if(keyValidator)test(market+': archive whitelist does not authorize another market or another knowledge file',()=>{
  const prefix=`catalog/market-rebuild/v1/${market}/runs/${owner.runId}/${owner.attempt}/generation/files/`;
  const suffix='/0-'+hash(knowledge),key=prefix+NAME+suffix;
  assert.equal(keyValidator(key),key);
  for(const bad of [key.replace('/'+market+'/', '/japan/'),prefix+'management-history.json'+suffix,
   prefix+'knowledge/management-vehicle-parameters/v1/current.json'+suffix])assert.throws(()=>keyValidator(bad));
 });
}

test('archive mapping rejects changed context bytes and seals the expected receipt against later changes',async t=>{
 const f=await fixture(t,'china'),inputs=await managementArchiveInputs(f.context);
 const exact={name:NAME,bytes:knowledge.length,sha256:hash(knowledge)};
 assert.equal(inputs.verify({files:[exact]}),true);
 for(const files of [[],[exact,exact],[{...exact,bytes:exact.bytes+1}],[{...exact,sha256:'f'.repeat(64)}]])
  assert.throws(()=>inputs.verify({files}),/archive_mismatch/);
 f.pin.sha256='e'.repeat(64);
 assert.equal(inputs.verify({files:[exact]}),true);
 await fs.writeFile(f.filename,Buffer.alloc(knowledge.length,32));
 await assert.rejects(managementArchiveInputs(f.context),/changed/);
});

test('legacy absence rejects an invented archive snapshot and duplicate context descriptors',async t=>{
 const f=await fixture(t,'china',{legacy:true}),inputs=await managementArchiveInputs(f.context);
 assert.throws(()=>inputs.verify({files:[{name:NAME,bytes:knowledge.length,sha256:hash(knowledge)}]}),/archive_mismatch/);
 f.context.receipt.files=[f.pin,f.pin];
 await assert.rejects(managementArchiveInputs(f.context),/archive_binding/);
});

test('China transport permits only the named private snapshot with create-only writes',async()=>{
 const calls=[],objects=new Map(),ownerId='fixture-owner';
 const acl=`<AccessControlPolicy><Owner><ID>${ownerId}</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>${ownerId}</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>`;
 const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'fixture-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'fixture-secret'};
 const storage=createPrivateChinaGenerationStorage({owner,environment,fetcher:async(url,options)=>{
  const u=new URL(url);calls.push({path:u.pathname,query:u.search,method:options.method});
  if(u.searchParams.has('acl'))return new Response(acl);
  if(u.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
  if(options.method==='PUT'){
   assert.equal(options.headers['if-none-match'],'*');assert.equal(options.headers['x-amz-acl'],'private');
   objects.set(u.pathname,Buffer.from(options.body));return new Response('',{status:200});
  }
  return new Response(objects.get(u.pathname));
 }});
 await storage.assertPrivateBucket();const before=calls.length;
 const prefix=chinaGenerationRoot(owner)+'/files/',key=prefix+NAME+'/0-'+hash(knowledge);
 for(const bad of [key.replace('/china/','/japan/'),prefix+'management-history.json/0-'+hash(knowledge)])
  await assert.rejects(storage.getBinary(bad),/key/);
 await assert.rejects(storage.putBinary(key,knowledge,'application/json',{ifMatch:'old'}),/create_only/);
 assert.equal(calls.length,before);
 await storage.putBinary(key,knowledge,'application/json',{ifNoneMatch:'*'});
 assert.deepEqual((await storage.getBinary(key)).data,knowledge);
 assert.ok(calls.every(row=>['GET','PUT'].includes(row.method)));
});
