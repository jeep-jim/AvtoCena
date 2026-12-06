import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {captureGeorgiaRetainedMyAuto,createGeorgiaRetainedReader,
 GEORGIA_INTERNAL_MANIFEST as INTERNAL,GEORGIA_PUBLIC_MANIFEST as PUBLIC} from '../scripts/catalog-next/georgia-retained-provider.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex'),date='2026-11-15T03:00:00.000Z';
const source='myauto_georgia_list',sourceKey='catalog/internal/offers/'+source+'/old-chunk-0001.json';
const publicKey='catalog/generations/gen_old/offers/georgia/chunk-0001.json';
const row=(n,id=source)=>({id:hash(id+':'+n).slice(0,24),sourceId:id,sourceOfferId:String(n),market:'georgia',offerType:'fixed',
 year:2018,make:'Private Make',model:'Private Model',sourcePrice:12345,sourceCurrency:'USD',totalRub:1987654,
 firstSeenAt:date,updatedAt:date,operational:{savedSourceObservedAt:date,privateValue:'DO_NOT_REPORT'},images:[{id:'img',url:'https://private.example/image'}]});
function fixture({internal=true,published=true,georgia=true,myauto=true}={}){
 const value=row(1),other=row(2,'autopapa_georgia_open'),objects=new Map();
 if(internal){objects.set(INTERNAL,{updatedAt:date,sources:{[source]:{count:1,chunks:[sourceKey],updatedAt:date}}});objects.set(sourceKey,[value]);}
 if(published){objects.set(PUBLIC,{version:2,generationId:'gen_old',updatedAt:date,markets:georgia?{georgia:{count:myauto?2:1,chunks:['chunk-0001'],updatedAt:date}}:{}});
  if(georgia)objects.set(publicKey,myauto?[value,other]:[other]);}
 const calls=[],counts=new Map();let privacy=0;
 const storage={async assertPrivateBucket(){privacy++;return {verified:true};},async read(key){calls.push(key);counts.set(key,(counts.get(key)??0)+1);
  if(!objects.has(key))return null;const bytes=Buffer.from(JSON.stringify(objects.get(key)));return {bytes,etag:'"'+hash(bytes)+'"'};}};
 return {objects,calls,counts,storage,value,privacy:()=>privacy};
}
test('proves actual published MyAuto separately from reserve, keeps row bytes/identities/dates/prices, and redacts report',async()=>{
 const f=fixture(),before=JSON.stringify(f.value),result=await captureGeorgiaRetainedMyAuto({storage:f.storage});
 assert.equal(result.summary.availability,'published_provider_available');assert.equal(result.summary.publishedGeorgiaRows,2);
 assert.equal(result.summary.publishedProviderRows,1);assert.equal(result.summary.internalProviderRows,1);
 assert.equal(result.summary.providerObservedAt,date);assert.equal(result.summary.publishedMarketUpdatedAt,date);
 assert.equal(result.summary.completeUpstreamSourceProven,false);assert.equal(result.summary.storageWrites,0);
 assert.equal(JSON.stringify(result.retainedRows[0]),before);assert.equal(f.privacy(),2);
 assert.deepEqual([...f.counts.values()],[2,2,2,2]);assert.equal(result.summary.objectCount,4);
 for(const secret of ['Private Make','Private Model','DO_NOT_REPORT','https://private.example','1987654','12345',f.value.id])
  assert.equal(JSON.stringify(result.summary).includes(secret),false);
});
test('private reserve alone is never reported as an accepted/published provider',async()=>{
 const f=fixture({published:false}),r=await captureGeorgiaRetainedMyAuto({storage:f.storage});
 assert.equal(r.summary.availability,'published_manifest_absent');assert.equal(r.retainedRows.length,0);assert.equal(r.summary.internalProviderRows,1);
});
test('confirmed absent Georgia and confirmed empty MyAuto are separate from missing manifest',async()=>{
 for(const [options,status]of [[{georgia:false},'published_georgia_absent'],[{myauto:false},'published_provider_empty']]){
  const f=fixture(options),r=await captureGeorgiaRetainedMyAuto({storage:f.storage});assert.equal(r.summary.availability,status);assert.deepEqual(r.retainedRows,[]);
 }
});
test('published rows remain distinguishable when the internal reserve is absent',async()=>{
 const f=fixture({internal:false}),r=await captureGeorgiaRetainedMyAuto({storage:f.storage});
 assert.equal(r.summary.publishedProviderRows,1);assert.equal(r.summary.publishedProviderMissingInternal,1);
 assert.equal(r.summary.internalProviderPresent,false);assert.equal(r.retainedRows[0].id,f.value.id);
});
test('unknown source observation time stays null; publication time cannot invent it',async()=>{
 const f=fixture();delete f.value.operational.savedSourceObservedAt;
 const r=await captureGeorgiaRetainedMyAuto({storage:f.storage});assert.equal(r.summary.providerObservedAt,null);
 assert.equal(r.summary.publishedMarketUpdatedAt,date);
});
test('foreign paths, traversal, duplicate chunks, missing chunks and false counts fail closed',async()=>{
 for(const mutate of [
  f=>f.objects.get(INTERNAL).sources[source].chunks=['catalog/internal/offers/autopapa_georgia_open/old.json'],
  f=>f.objects.get(PUBLIC).markets.georgia.chunks=['catalog/generations/gen_old/offers/china/chunk-0001.json'],
  f=>f.objects.get(PUBLIC).markets.georgia.chunks=['../../china/chunk-0001'],
  f=>f.objects.get(PUBLIC).markets.georgia.chunks=['chunk-0001','chunk-0001'],
  f=>f.objects.delete(sourceKey),f=>f.objects.delete(publicKey),
  f=>f.objects.get(INTERNAL).sources[source].count=2,f=>f.objects.get(PUBLIC).markets.georgia.count=3,
 ]){const f=fixture();mutate(f);await assert.rejects(captureGeorgiaRetainedMyAuto({storage:f.storage}),/^Error: georgia_retained_/);}
});
test('invalid or duplicate identities cannot enter a retained snapshot',async()=>{
 for(const mutate of [f=>{f.value.id='a'.repeat(24)},f=>{f.value.market='china'},f=>f.objects.get(publicKey).push(f.value)]){
  const f=fixture();mutate(f);await assert.rejects(captureGeorgiaRetainedMyAuto({storage:f.storage}),/^Error: georgia_retained_/);
 }
});
test('source reserve and published generation changes are rejected before rows return',async()=>{
 for(const key of [INTERNAL,PUBLIC,sourceKey,publicKey]){
  const f=fixture(),read=f.storage.read;f.storage.read=async target=>{if(target===key&&f.counts.get(target)===1){
   if(target===INTERNAL)f.objects.get(target).sources[source].updatedAt='2026-11-16T03:00:00.000Z';
   else if(target===PUBLIC)f.objects.get(target).markets.georgia.updatedAt='2026-11-16T03:00:00.000Z';
   else f.objects.get(target)[0].totalRub++;}return read(target);};
  await assert.rejects(captureGeorgiaRetainedMyAuto({storage:f.storage}),/baseline_changed/);
 }
});
test('an unrelated manifest market update preserves the selected baseline',async()=>{
 const f=fixture(),read=f.storage.read;f.storage.read=async key=>{if(key===PUBLIC&&f.counts.get(key)===1){f.objects.get(key).markets.china={count:1,chunks:[],updatedAt:date};}
  return read(key);};assert.equal((await captureGeorgiaRetainedMyAuto({storage:f.storage})).summary.baselineStable,true);
});
test('failed read, failed private ACL and lost authority never become empty baseline',async()=>{
 for(const boundary of ['read','privacy','authority','refused_authority']){
  const f=fixture();let args={storage:f.storage};
  if(boundary==='read')f.storage.read=async()=>{throw Error('transport unavailable');};
  else if(boundary==='privacy')f.storage.assertPrivateBucket=async()=>({verified:false});
  else if(boundary==='refused_authority')args.assertAuthority=async()=>false;
  else args.assertAuthority=async()=>{throw Error('native changed');};
  await assert.rejects(captureGeorgiaRetainedMyAuto(args));
 }
});
const env={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',
 YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',YC_OBJECT_STORAGE_ACCESS_KEY_ID:'OFFLINE',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'OFFLINE'};
const acl='<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const absentPolicy='<Error><Code>NoSuchBucketPolicy</Code></Error>';
test('real signed transport accepts only private fixed REG GETs and checks per-object ACL',async()=>{
 const calls=[],bytes=Buffer.from('{"private":"do-not-log"}');
 const storage=createGeorgiaRetainedReader({environment:env,fetcher:async(url,init)=>{
  calls.push({url,method:init.method,redirect:init.redirect,credentials:init.credentials});
  if(url.includes('?acl='))return new Response(acl);
  if(url.includes('?policy='))return new Response(absentPolicy,{status:404});
  return new Response(bytes,{headers:{etag:'"opaque"','content-length':String(bytes.length)}});
 }});
 await assert.rejects(storage.read(INTERNAL),/read_scope/);await storage.assertPrivateBucket();
 assert.deepEqual((await storage.read(INTERNAL)).bytes,bytes);assert.equal(calls.length,4);
 assert.ok(calls.every(x=>x.method==='GET'&&x.redirect==='error'&&x.credentials==='omit'&&x.url.startsWith('https://s3.regru.cloud/avtocena-staging-8120751')));
 for(const key of ['https://api2.myauto.ge/en/products','catalog/internal/offers/china/1.json','catalog/market-rebuild/v1/georgia/accepted.json'])
  await assert.rejects(storage.read(key),/read_scope/);
 assert.equal(calls.length,4);
});
test('native workflow never uploads source bodies, accepts retry attempts or accesses SSH/provider credentials',async()=>{
 const workflow=await fs.readFile(new URL('../.github/workflows/inspect-georgia-retained-provider.yml',import.meta.url),'utf8');
 assert.match(workflow,/github\.run_attempt == '1'/);assert.match(workflow,/path: georgia-retained-provider-readonly\.json/);
 assert.doesNotMatch(workflow,/SSH_PRIVATE_KEY|REGCLOUD_SSH_KEY|image\.tar|evidence\/|raw\//);
});
