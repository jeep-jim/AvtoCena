import test from 'node:test';
import assert from 'node:assert/strict';
import {createKoreaRegStorage} from '../scripts/catalog-next/korea-reg-storage.mjs';

const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret'};
const ROOT='catalog/market-rebuild/v1/korea/',PHYSICAL='/avtocena-staging-8120751/migration-staging/full-20261011/';
const SOURCE=ROOT+'runs/123/1/source/',GENERATION=ROOT+'runs/123/1/generation/';
const acl=owner=>`<AccessControlPolicy><Owner><ID>${owner}</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>${owner}</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>`;
const noPolicy='<Error><Code>NoSuchBucketPolicy</Code></Error>';
const transport=()=>Object.assign(Error('synthetic_transport'),{cause:{code:'ECONNRESET'}});
const xml=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

function fixture(){
  const objects=new Map(),requests=[],pauses=[],hooks={before:null,afterWrite:null,afterDelete:null,list:null};
  let version=0,now=Date.parse('2026-12-04T00:00:00.000Z'),objectOwner='owner';
  const put=(key,raw)=>objects.set(key,{data:Buffer.from(raw),etag:'"e'+(++version)+'"'});
  const fetcher=async(input,options)=>{
    const url=new URL(input),key=url.pathname.startsWith(PHYSICAL)?url.pathname.slice(PHYSICAL.length):null;
    const row={method:options.method,key,url,headers:options.headers,body:options.body};requests.push(row);
    assert.equal(url.origin,'https://s3.regru.cloud');assert.equal(options.redirect,'error');
    assert.match(options.headers.authorization,/^AWS4-HMAC-SHA256 /);assert.equal(options.signal.aborted,false);
    const injected=await hooks.before?.(row);if(injected)return injected;
    if(url.searchParams.has('acl'))return new Response(key===null||objects.has(key)?acl(key===null?'owner':objectOwner):'',{status:key===null||objects.has(key)?200:404});
    if(url.searchParams.has('policy'))return new Response(noPolicy,{status:404});
    if(url.searchParams.has('list-type')){
      const prefix=url.searchParams.get('prefix').slice('migration-staging/full-20261011/'.length);
      const cursor=url.searchParams.get('continuation-token'),offset=cursor===null?0:Number(cursor.slice(1));
      const selected=[...objects.entries()].filter(([name])=>name.startsWith(prefix)).sort(([a],[b])=>a.localeCompare(b));
      const page=selected.slice(offset,offset+2),more=offset+page.length<selected.length;
      let text='<ListBucketResult><Name>avtocena-staging-8120751</Name><Prefix>'+encodeURIComponent('migration-staging/full-20261011/'+prefix)
        +'</Prefix><MaxKeys>1000</MaxKeys><EncodingType>url</EncodingType><KeyCount>'+page.length+'</KeyCount><IsTruncated>'+more+'</IsTruncated>'
        +(cursor===null?'':'<ContinuationToken>'+cursor+'</ContinuationToken>')
        +page.map(([name,item])=>'<Contents><Key>'+encodeURIComponent('migration-staging/full-20261011/'+name)+'</Key><ETag>'+xml(item.etag)
          +'</ETag><Size>'+item.data.length+'</Size><LastModified>2026-12-04T00:00:00.000Z</LastModified><Type>Normal</Type></Contents>').join('')
        +(more?'<NextContinuationToken>c'+(offset+page.length)+'</NextContinuationToken>':'')+'</ListBucketResult>';
      if(hooks.list)text=hooks.list(text,row);return new Response(text);
    }
    if(options.method==='PUT'){
      assert.equal(options.headers['x-amz-acl'],'private');const old=objects.get(key);
      if(options.headers['if-none-match']==='*'&&old||options.headers['if-match']&&options.headers['if-match']!==old?.etag.slice(1,-1))return new Response('',{status:412});
      put(key,options.body);await hooks.afterWrite?.(row);return new Response('',{status:200});
    }
    if(options.method==='POST'){
      assert.equal(key,null);assert.equal(url.searchParams.get('delete'),'');
      const match=Buffer.from(options.body).toString().match(/<Key>migration-staging\/full-20261011\/([^<]+)<\/Key>/);assert.ok(match);
      objects.delete(match[1]);await hooks.afterDelete?.(row);return new Response('<DeleteResult><Deleted><Key>'+match[1]+'</Key></Deleted></DeleteResult>');
    }
    assert.equal(options.method,'GET');const value=objects.get(key);
    return new Response(value?.data??'',{status:value?200:404,headers:value?{etag:value.etag}:undefined});
  };
  const storage=createKoreaRegStorage({environment,fetcher,clock:()=>now,pause:async ms=>{pauses.push(ms);now+=ms;}});
  return {storage,requests,objects,hooks,pauses,put,advance:ms=>{now+=ms;},foreignAcl:()=>{objectOwner='foreign';},
    mutations:()=>requests.filter(row=>!['GET','HEAD'].includes(row.method))};
}

test('Korea capability rejects another market, legacy pointers, settings writes and nonconditional writes before I/O',async()=>{
  const f=fixture();await assert.rejects(()=>f.storage.read(ROOT+'accepted.json'),/privacy_not_checked/);
  await f.storage.assertPrivateBucket();const before=f.requests.length;
  for(const key of ['catalog/manifest.json','catalog/market-rebuild/v1/china/accepted.json','catalog/market-rebuild/v1/japan/intent.json',ROOT+'runs/123/1/source/../../accepted.json'])
    await assert.rejects(()=>f.storage.write(key,Buffer.from('x'),{ifNoneMatch:'*'}),/korea_storage_key/);
  await assert.rejects(()=>f.storage.write(ROOT+'accepted.json',Buffer.from('x'),{}),/write_condition/);
  await assert.rejects(()=>f.storage.remove(ROOT+'accepted.json',{ifMatch:'"x"'}),/immutable_key/);
  await assert.rejects(()=>f.storage.write('catalog/operations/collection-controls-v1.json',Buffer.from('x'),{ifNoneMatch:'*'}),/key/);
  await assert.rejects(()=>f.storage.list('catalog/market-rebuild/v1/china/'),/prefix/);
  assert.equal(f.requests.length,before);assert.equal(f.mutations().length,0);
});

test('conditional state PUT uses exact native ETag and immutable source cannot be overwritten',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();
  await f.storage.write(ROOT+'accepted.json',Buffer.from('first'),{ifNoneMatch:'*'});
  const prior=await f.storage.read(ROOT+'accepted.json');
  await f.storage.write(ROOT+'accepted.json',Buffer.from('second'),{ifMatch:prior.etag});
  assert.equal((await f.storage.read(ROOT+'accepted.json')).data.toString(),'second');
  const last=f.mutations().at(-1);assert.equal(last.headers['if-match'],prior.etag.slice(1,-1));
  await assert.rejects(()=>f.storage.write(ROOT+'accepted.json',Buffer.from('third'),{ifMatch:prior.etag}),/conflict/);
  await f.storage.source.create(SOURCE+'complete.json',Buffer.from('source'),{ifNoneMatch:'*'});
  const count=f.mutations().length;
  await assert.rejects(()=>f.storage.write(SOURCE+'complete.json',Buffer.from('changed'),{ifMatch:'"e1"'}),/write_condition/);
  assert.equal(f.mutations().length,count);
});

test('lost PUT acknowledgement is not replayed; caller can settle only the exact stored readback',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();f.hooks.afterWrite=()=>{throw transport();};
  await assert.rejects(()=>f.storage.write(ROOT+'intent.json',Buffer.from('saved-before-lost-ack'),{ifNoneMatch:'*'}),/transport/);
  assert.equal(f.mutations().length,1);assert.equal((await f.storage.read(ROOT+'intent.json')).data.toString(),'saved-before-lost-ack');
  assert.equal(f.pauses.length,0);
});

test('storage GET retries only known transport failures within three attempts and the original deadline',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();f.put(SOURCE+'complete.json','complete');let reads=0;
  f.hooks.before=row=>{if(row.key===SOURCE+'complete.json'&&!row.url.search){if(++reads<3)throw transport();}};
  assert.equal((await f.storage.source.read(SOURCE+'complete.json')).toString(),'complete');assert.equal(reads,3);assert.deepEqual(f.pauses,[250,250]);
  reads=0;f.hooks.before=row=>{if(row.key===SOURCE+'complete.json'&&!row.url.search){reads++;throw transport();}};
  await assert.rejects(()=>f.storage.read(SOURCE+'complete.json'),/transport/);assert.equal(reads,3);
  reads=0;f.hooks.before=row=>{if(row.key===SOURCE+'complete.json'&&!row.url.search){reads++;f.advance(60001);throw transport();}};
  await assert.rejects(()=>f.storage.read(SOURCE+'complete.json'),/transport/);assert.equal(reads,1);
});

test('source listing follows every prefix page and retains complete/start/page/receipt keys',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();
  const keys=['start.json','pages/1.json','page-receipts/1.json','complete.json'].map(name=>SOURCE+name);
  for(const key of keys)f.put(key,'private-source');f.put(GENERATION+'complete.json','another-scope');
  const actual=await f.storage.source.list(SOURCE);assert.deepEqual(actual,[...keys].sort((a,b)=>a.localeCompare(b)));
  const lists=f.requests.filter(row=>row.url.searchParams.has('list-type'));assert.equal(lists.length,2);
  assert.equal(lists[0].url.searchParams.get('continuation-token'),null);assert.equal(lists[1].url.searchParams.get('continuation-token'),'c2');
  assert.ok(lists.every(row=>row.url.searchParams.get('prefix')==='migration-staging/full-20261011/'+SOURCE));assert.equal(f.mutations().length,0);
});

test('foreign list entries and a changed object ACL stop the operation without mutations',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();f.put(SOURCE+'complete.json','source');
  f.hooks.list=text=>text.replace(encodeURIComponent('migration-staging/full-20261011/'+SOURCE+'complete.json'),
    encodeURIComponent('migration-staging/full-20261011/catalog/market-rebuild/v1/china/accepted.json'));
  await assert.rejects(()=>f.storage.source.list(SOURCE),/list_key_prefix/);f.hooks.list=null;f.foreignAcl();
  await assert.rejects(()=>f.storage.read(SOURCE+'complete.json'),/object_acl/);assert.equal(f.mutations().length,0);
});

test('unknown delete is a single POST; fresh exact absence reconciliation never replays it',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();const key=GENERATION+'files/details.sqlite/0-'+'a'.repeat(64);f.put(key,'private-file');
  const old=await f.storage.read(key);f.hooks.afterDelete=()=>{throw transport();};
  await assert.rejects(()=>f.storage.remove(key,{ifMatch:old.etag}),/transport/);assert.equal(f.mutations().length,1);assert.equal(f.mutations()[0].method,'POST');
  const reconciled=await f.storage.remove(key,{ifMatch:old.etag});assert.deepEqual(reconciled,{removed:false,absent:true});assert.equal(f.mutations().length,1);
});

test('delete requires the exact observed immutable ETag and validates absence after success',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();const key=SOURCE+'complete.json';f.put(key,'private');
  await assert.rejects(()=>f.storage.remove(key,{ifMatch:'"different"'}),/delete_changed/);assert.equal(f.mutations().length,0);
  const old=await f.storage.read(key),result=await f.storage.remove(key,{ifMatch:old.etag});assert.deepEqual(result,{removed:true,absent:true});
  assert.equal((await f.storage.read(key)).found,false);assert.equal(f.mutations().length,1);
});
