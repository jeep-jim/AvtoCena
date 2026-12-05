import test from 'node:test';
import assert from 'node:assert/strict';
import {createParserSourceStorage,parserSourceRoot,parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';

const identity={runId:'953',attempt:'1',revision:'b'.repeat(40)},ids=['autopapa_georgia_open','myauto_georgia_list'];
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',
 YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',YC_OBJECT_STORAGE_ACCESS_KEY_ID:'fixture-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'PRIVATE_TEST_SECRET'};
const acl='<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
function fixture(){
 const objects=new Map(),requests=[],prefix='/avtocena-staging-8120751/migration-staging/full-20261011/';let foreignAcl=false;
 const fetcher=async(input,options)=>{const u=new URL(input),key=u.pathname.startsWith(prefix)?u.pathname.slice(prefix.length):null;requests.push({key,method:options.method,query:u.search});
  assert.equal(u.origin,'https://s3.regru.cloud');assert.equal(options.redirect,'error');assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 Credential=fixture-key\//);
  if(u.searchParams.has('acl'))return new Response(key===null||objects.has(key)?foreignAcl&&key?acl.replaceAll('owner','foreign'):acl:'',{status:key===null||objects.has(key)?200:404});
  if(u.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
  if(options.method==='GET')return new Response(objects.get(key)??'',{status:objects.has(key)?200:404,headers:{etag:'"fixture"'}});
  assert.equal(options.method,'PUT');assert.equal(options.headers['if-none-match'],'*');assert.equal(options.headers['x-amz-acl'],'private');
  if(objects.has(key))return new Response('',{status:412});objects.set(key,Buffer.from(options.body));return new Response('',{status:200,headers:{etag:'"fixture"'}});};
 return {objects,requests,denyObject:()=>foreignAcl=true,create:providerSourceId=>createParserSourceStorage({market:'georgia',identity,providerSourceId,environment,fetcher})};
}
test('both physical provider captures use one real native identity and independently retain same-named immutable records',async()=>{
 const f=fixture(),storages=ids.map(f.create),base=parserSourceRoot('georgia',identity);
 for(const [index,storage]of storages.entries()){
  assert.equal(storage.root,base+'providers/'+ids[index]+'/');assert.equal(storage.root,parserProviderSourceRoot('georgia',identity,ids[index]));await storage.assertPrivateBucket();
  const route=index?'myauto-list':'autopapa-list';for(const tail of ['invocation.json','collection.json','raw/'+route+'/1.bin','response-receipts/'+route+'/1.json']){
   const bytes=Buffer.from(ids[index]+':'+tail);await storage.create(storage.root+tail,bytes,{ifNoneMatch:'*'});assert.deepEqual(await storage.read(storage.root+tail),bytes);
  }
 }
 assert.equal(f.objects.size,8);assert.equal(new Set([...f.objects.keys()].map(key=>key.match(/runs\/([^/]+)\/([^/]+)/)[0])).size,1);
});
test('a provider capability cannot address its sibling, the aggregate parent, another run or another provider route before I/O',async()=>{
 const f=fixture();for(const [index,id]of ids.entries()){
  const s=f.create(id);await s.assertPrivateBucket();const before=f.requests.length,foreign=parserProviderSourceRoot('georgia',identity,ids[1-index]);
  for(const key of [foreign+'invocation.json',parserSourceRoot('georgia',identity)+'invocation.json',s.root+'../collection.json',
   s.root+'providers/'+id+'/collection.json',s.root+'raw/'+(index?'autopapa-list':'myauto-list')+'/1.bin',s.root.replace('/953/','/954/')+'collection.json']){
   await assert.rejects(s.read(key),/key/);await assert.rejects(s.create(key,Buffer.from('x'),{ifNoneMatch:'*'}),/key/);
  }
  assert.equal(f.requests.length,before);
 }
 const parent=f.create();await parent.assertPrivateBucket();const before=f.requests.length;
 await assert.rejects(parent.read(parserProviderSourceRoot('georgia',identity,ids[0])+'collection.json'),/key/);assert.equal(f.requests.length,before);
});
test('provider construction is fixed Georgia-only and cannot reinterpret a provider object or widen Green source scope',async()=>{
 for(const id of ['green','unknown','__proto__',null,{toString:()=>ids[0]}])assert.throws(()=>parserProviderSourceRoot('georgia',identity,id),/provider/);
 assert.throws(()=>parserProviderSourceRoot('green',identity,ids[0]),/provider/);
 let calls=0;assert.throws(()=>createParserSourceStorage({market:'green',identity,providerSourceId:ids[0],environment,fetcher:async()=>{calls++;}}),/provider/);assert.equal(calls,0);
 const s=createParserSourceStorage({market:'green',identity,environment,fetcher:async()=>{calls++;}});
 await assert.rejects(s.read(s.root+'providers/'+ids[0]+'/collection.json'),/key/);assert.equal(calls,0);
});
test('generic Georgia inventory scope admits only the two physical child prefixes and their matching routes; Green remains unchanged',()=>{
 const georgia=parserMarketScope('georgia'),green=parserMarketScope('green');
 for(const [index,id]of ids.entries()){
  const root=parserProviderSourceRoot('georgia',identity,id);assert.equal(georgia.prefix(root),root);
  for(const tail of ['invocation.json','collection.json','raw/'+(index?'myauto-list':'autopapa-list')+'/1.bin','response-receipts/'+(index?'myauto-list':'autopapa-list')+'/1.json']){
   assert.equal(georgia.key(root+tail),root+tail);assert.equal(georgia.immutable(root+tail),root+tail);
   assert.throws(()=>green.key((root+tail).replace('/georgia/','/green/')),/key/);
  }
  for(const tail of ['accepted.json','lease.json','raw/green-stock/1.bin','raw/'+(index?'autopapa-list':'myauto-list')+'/1.bin','raw/myauto-list/01.bin','../collection.json'])assert.throws(()=>georgia.key(root+tail),/key/);
  assert.throws(()=>green.prefix(root.replace('/georgia/','/green/')),/prefix/);
 }
 for(const suffix of ['providers/','providers/unknown/','providers/__proto__/','providers/'+ids[0]+'/raw/'])assert.throws(()=>georgia.prefix(parserSourceRoot('georgia',identity)+suffix),/prefix/);
});
test('child objects still require actual private owner ACL before exposing bytes',async()=>{
 const f=fixture(),s=f.create(ids[0]),key=s.root+'raw/autopapa-list/1.bin';await s.assertPrivateBucket();await s.create(key,Buffer.from('PRIVATE_RAW'),{ifNoneMatch:'*'});
 f.denyObject();f.requests.length=0;await assert.rejects(s.read(key),/object_acl/);assert.deepEqual(f.requests.map(row=>row.query),['?acl=']);
});
