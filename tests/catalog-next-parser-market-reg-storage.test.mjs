import test from 'node:test';
import assert from 'node:assert/strict';
import {createParserMarketRegStorage} from '../scripts/catalog-next/parser-market-reg-storage.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
const {createState,bytes:stateBytes}=parserMarketStateModel('green');
import {safeParserStorageDiagnostic,createAndVerifyParserImmutable} from '../scripts/catalog-next/parser-market-immutable-write.mjs';

const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret'};
const ROOT='catalog/market-rebuild/v1/green/',PHYSICAL='/avtocena-staging-8120751/migration-staging/full-20261011/';
const SOURCE=ROOT+'runs/123/1/source/',GENERATION=ROOT+'runs/123/1/generation/';
const CONTROLS='catalog/operations/collection-controls-v1.json';
const TRANSIENT_HTTP=[408,425,429,500,502,503,504];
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
    const row={method:options.method,key,url,headers:options.headers,body:options.body,signal:options.signal};requests.push(row);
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
  const storage=createParserMarketRegStorage({market:'green',environment,fetcher,clock:()=>now,pause:async ms=>{pauses.push(ms);now+=ms;}});
  return {storage,requests,objects,hooks,pauses,put,now:()=>now,advance:ms=>{now+=ms;},foreignAcl:()=>{objectOwner='foreign';},
    mutations:()=>requests.filter(row=>!['GET','HEAD'].includes(row.method))};
}

async function heldLease(f,remainingMs=15*60000){
  await f.storage.assertPrivateBucket();
  const value={version:1,kind:'green-lease-v1',market:'green',epoch:1,status:'held',
    owner:{runId:'123',attempt:'1',revision:'a'.repeat(40)},nonce:'b'.repeat(32),
    expiresAt:new Date(f.now()+remainingMs).toISOString()};
  f.put(ROOT+'lease.json',stateBytes(value));
  const state=createState({storage:f.storage,now:()=>new Date(f.now()).toISOString()});
  return {state,value,lease:await state.read('lease')};
}

function mockTimeouts(t){
  const signals=[];
  t.mock.method(AbortSignal,'timeout',ms=>{
    const controller=new AbortController();signals.push({ms,controller});return controller.signal;
  });
  return signals;
}

test('verified source inventory caches are private create-only records outside every delete and source-write scope',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();
  const key=ROOT+'gc/source-inventories/'+'a'.repeat(64)+'.json',bytes=Buffer.from('{"verifiedSyntheticInventory":true}');
  await f.storage.write(key,bytes,{ifNoneMatch:'*'});const observed=await f.storage.read(key);
  assert.deepEqual(observed.data,bytes);
  const mutations=f.mutations().length;
  await assert.rejects(f.storage.write(key,Buffer.from('changed'),{ifMatch:observed.etag}),/write_condition/);
  await assert.rejects(f.storage.remove(key,{ifMatch:observed.etag}),/immutable/);
  await assert.rejects(f.storage.source.create(key,bytes,{ifNoneMatch:'*'}),/immutable/);
  await assert.rejects(f.storage.read(key.replace('/green/','/georgia/')),/scope_key/);
  assert.equal(f.mutations().length,mutations);assert.deepEqual((await f.storage.read(key)).data,bytes);
  await assert.rejects(f.storage.write(key,Buffer.from('replaced'),{ifNoneMatch:'*'}),/conflict/);
  assert.deepEqual((await f.storage.read(key)).data,bytes);
});

test('fresh lease ACL and body observations recover after the former three-attempt limit without caching authority',async t=>{
  for(const phase of ['acl','body'])await t.test(phase,async t=>{
    const f=fixture(),{state,lease}=await heldLease(f),signals=mockTimeouts(t),started=f.now();let attempts=0;
    f.hooks.before=row=>{if(row.key===ROOT+'lease.json'&&(row.url.searchParams.has('acl')===(phase==='acl'))){
      if(++attempts<=3){const attempt=signals.at(-1);f.advance(attempt.ms);attempt.controller.abort();throw transport();}
    }};
    const actual=await state.assertLease(lease);
    assert.equal(actual.etag,lease.etag);assert.equal(actual.sha256,lease.sha256);assert.equal(attempts,4);
    assert.equal(f.now()-started,60750);assert.deepEqual(f.pauses,[250,250,250]);assert.equal(f.mutations().length,0);
    const reads=f.requests.length;await state.assertLease(lease);
    assert.equal(f.requests.length-reads,2,'every new authority check still reads the ACL and lease body');
  });
});

test('lease recovery has one 120-second ACL/body budget, truthful attempt counts, caller clamping and no permanent-error retry',async t=>{
  for(const phase of ['acl','body'])await t.test('exhausted '+phase,async t=>{
    const f=fixture(),{state,lease}=await heldLease(f),signals=mockTimeouts(t),started=f.now();let attempts=0;
    f.hooks.before=row=>{if(row.key===ROOT+'lease.json'&&(row.url.searchParams.has('acl')===(phase==='acl'))){
      attempts++;const attempt=signals.at(-1);f.advance(attempt.ms);attempt.controller.abort();throw transport();
    }};
    await assert.rejects(()=>state.assertLease(lease),error=>{
      const diagnostic={method:'GET',area:'lease',transportCode:'TIMEOUT',attempts:6};
      assert.equal(error.message,'parser_state_read_failed');assert.deepEqual(error.storageDiagnostic,diagnostic);
      assert.deepEqual(safeParserStorageDiagnostic(error.storageDiagnostic),diagnostic);return true;
    });
    assert.equal(attempts,6);assert.equal(f.now()-started,120000);assert.deepEqual(f.pauses,[250,250,250,250,250]);
    assert.equal(signals.at(-1).ms,18750);assert.equal(f.mutations().length,0);
  });
  await t.test('ACL recovery leaves only the remaining budget for content',async t=>{
    const f=fixture(),{state,lease}=await heldLease(f),signals=mockTimeouts(t),started=f.now();let aclReads=0,bodyReads=0;
    f.hooks.before=row=>{if(row.key!==ROOT+'lease.json')return;
      const fail=row.url.searchParams.has('acl')?++aclReads<=3:++bodyReads>0;
      if(fail){const attempt=signals.at(-1);f.advance(attempt.ms);attempt.controller.abort();throw transport();}
    };
    await assert.rejects(()=>state.assertLease(lease),error=>{
      assert.deepEqual(error.storageDiagnostic,{method:'GET',area:'lease',transportCode:'TIMEOUT',attempts:3});return true;
    });
    assert.equal(aclReads,4);assert.equal(bodyReads,3);assert.equal(f.now()-started,120000);
    assert.equal(signals.at(-1).ms,18750);assert.equal(f.mutations().length,0);
  });
  await t.test('a caller deadline shortens both phases',async t=>{
    const f=fixture();await heldLease(f);const signals=mockTimeouts(t),started=f.now();
    f.hooks.before=row=>{if(row.key!==ROOT+'lease.json')return;
      if(row.url.searchParams.has('acl'))f.advance(100);
      else{const attempt=signals.at(-1);f.advance(attempt.ms);attempt.controller.abort();throw transport();}
    };
    await assert.rejects(()=>f.storage.read(ROOT+'lease.json',{deadlineAt:started+750}),error=>{
      assert.deepEqual(error.storageDiagnostic,{method:'GET',area:'lease',transportCode:'TIMEOUT',attempts:1});return true;
    });
    assert.deepEqual(signals.map(row=>row.ms),[750,650]);assert.equal(f.now()-started,750);
    assert.deepEqual(f.pauses,[]);assert.equal(f.mutations().length,0);
  });
  for(const denied of [true,false])await t.test(denied?'HTTP403 stops':'unknown transport stops',async()=>{
    const f=fixture(),{state,lease}=await heldLease(f);let attempts=0;
    f.hooks.before=row=>{if(row.key===ROOT+'lease.json'){
      attempts++;if(denied)return new Response('private response',{status:403});throw Error('private unknown transport');
    }};
    await assert.rejects(()=>state.assertLease(lease),error=>{
      assert.deepEqual(error.storageDiagnostic,{method:'GET',area:'lease',attempts:1,
        ...(denied?{httpStatus:403}:{transportCode:'UNCLASSIFIED'})});
      assert.doesNotMatch(JSON.stringify(error),/private response|private unknown/);return true;
    });
    assert.equal(attempts,1);assert.deepEqual(f.pauses,[]);assert.equal(f.mutations().length,0);
  });
});

test('recovered transport cannot revive an expired, replaced or released lease or authorize renewal',async t=>{
  for(const mode of ['expired','replaced','released'])await t.test(mode,async t=>{
    const f=fixture(),{state,lease,value}=await heldLease(f,mode==='expired'?30000:15*60000),signals=mockTimeouts(t);let reads=0;
    f.hooks.before=row=>{if(row.key!==ROOT+'lease.json'||row.url.searchParams.has('acl'))return;
      if(++reads<=3){const attempt=signals.at(-1);f.advance(attempt.ms);attempt.controller.abort();throw transport();}
      if(reads===4&&mode!=='expired')f.put(ROOT+'lease.json',stateBytes(mode==='replaced'
        ?{...value,owner:{...value.owner,runId:'124'},epoch:2,nonce:'c'.repeat(32)}:{...value,status:'released'}));
    };
    const failure=mode==='expired'?/parser_state_lease_expired/:/parser_state_lease_lost/;
    await assert.rejects(()=>state.assertLease(lease),failure);assert.equal(reads,4);
    await assert.rejects(()=>state.renewLease({lease,expiresAt:new Date(f.now()+15*60000).toISOString()}),failure);
    assert.equal(f.mutations().length,0);
  });
});

test('Green capability rejects another market, legacy pointers, settings writes and nonconditional writes before I/O',async()=>{
  const f=fixture();await assert.rejects(()=>f.storage.read(ROOT+'accepted.json'),/privacy_not_checked/);
  await f.storage.assertPrivateBucket();const before=f.requests.length;
  for(const key of ['catalog/manifest.json','catalog/market-rebuild/v1/china/accepted.json','catalog/market-rebuild/v1/japan/intent.json',ROOT+'runs/123/1/source/../../accepted.json'])
    await assert.rejects(()=>f.storage.write(key,Buffer.from('x'),{ifNoneMatch:'*'}),/parser_market_scope_key/);
  await assert.rejects(()=>f.storage.write(ROOT+'accepted.json',Buffer.from('x'),{}),/write_condition/);
  await assert.rejects(()=>f.storage.remove(ROOT+'accepted.json',{ifMatch:'"x"'}),/immutable/);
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
  await f.storage.source.create(SOURCE+'collection.json',Buffer.from('source'),{ifNoneMatch:'*'});
  const count=f.mutations().length;
  await assert.rejects(()=>f.storage.write(SOURCE+'collection.json',Buffer.from('changed'),{ifMatch:'"e1"'}),/write_condition/);
  assert.equal(f.mutations().length,count);
});

test('retirement completion namespace permits only exact private create/read, never overwrite, delete or a foreign key',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();
  const key=ROOT+'gc/completions/'+'a'.repeat(64)+'.json',bytes=Buffer.from('{"completed":true}');
  await f.storage.write(key,bytes,{ifNoneMatch:'*'});
  const saved=await f.storage.read(key);assert.equal(saved.found,true);assert.deepEqual(saved.data,bytes);
  const count=f.requests.length,mutations=f.mutations().length;
  await assert.rejects(()=>f.storage.write(key,Buffer.from('changed'),{ifMatch:saved.etag}),/write_condition/);
  await assert.rejects(()=>f.storage.remove(key,{ifMatch:saved.etag}),/immutable/);
  for(const invalid of [ROOT+'gc/completions/x.json',ROOT+'gc/completions/'+'a'.repeat(64)+'.json/extra',
    ROOT+'gc/completions/../accepted.json','catalog/market-rebuild/v1/china/gc/completions/'+'a'.repeat(64)+'.json']){
    await assert.rejects(()=>f.storage.read(invalid),/parser_market_scope_key/);
    await assert.rejects(()=>f.storage.write(invalid,bytes,{ifNoneMatch:'*'}),/parser_market_scope_key/);
  }
  assert.equal(f.requests.length,count);assert.equal(f.mutations().length,mutations);
  await assert.rejects(()=>f.storage.write(key,Buffer.from('replacement'),{ifNoneMatch:'*'}),/conflict/);
  assert.deepEqual((await f.storage.read(key)).data,bytes);
});

test('lost PUT acknowledgement is not replayed; caller can settle only the exact stored readback',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();f.hooks.afterWrite=()=>{throw transport();};
  await assert.rejects(()=>f.storage.write(ROOT+'intent.json',Buffer.from('saved-before-lost-ack'),{ifNoneMatch:'*'}),/transport/);
  assert.equal(f.mutations().length,1);assert.equal((await f.storage.read(ROOT+'intent.json')).data.toString(),'saved-before-lost-ack');
  assert.equal(f.pauses.length,0);
});

test('an immutable create appearing between missing ACL and body is privately re-observed without another PUT',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();
  const key=GENERATION+'files/details.sqlite/0-'+'a'.repeat(64),bytes=Buffer.from('exact immutable part');let acls=0,authority=0;
  f.hooks.afterWrite=()=>{throw transport();};
  f.hooks.before=row=>{if(row.key===key&&row.url.searchParams.has('acl')&&++acls===1)return new Response('',{status:404});};
  const result=await createAndVerifyParserImmutable({market:'green',storage:f.storage.source,key,bytes,
    assertAuthority:async()=>{authority++;},clock:f.now,pause:async()=>{}});
  assert.deepEqual(result.data,bytes);assert.equal(result.writeAttempts,1);assert.equal(result.readbacks,1);
  assert.equal(f.mutations().length,1);assert.equal(acls,2);assert.equal(authority,2);assert.deepEqual(f.pauses,[250]);
  assert.deepEqual(f.requests.filter(row=>row.key===key).map(row=>row.method==='PUT'?'PUT':row.url.searchParams.has('acl')?'ACL':'BODY'),
    ['PUT','ACL','BODY','ACL','BODY']);
});

test('a changing presence observation cannot bypass a foreign ACL or a missing ETag, and readback reports the exact safe failure',async t=>{
  for(const variant of ['foreign_acl','missing_etag'])await t.test(variant,async()=>{
    const f=fixture();await f.storage.assertPrivateBucket();
    const key=GENERATION+'files/details.sqlite/0-'+'a'.repeat(64),bytes=Buffer.from('private exact bytes');let acls=0,bodies=0;
    f.hooks.afterWrite=()=>{throw transport();};
    f.hooks.before=row=>{if(row.key!==key||row.method!=='GET')return;
      if(row.url.searchParams.has('acl')){if(++acls===1)return new Response('',{status:404});if(variant==='foreign_acl')f.foreignAcl();}
      else if(++bodies===2&&variant==='missing_etag')return new Response(bytes,{status:200});
    };
    await assert.rejects(()=>createAndVerifyParserImmutable({market:'green',storage:f.storage.source,key,bytes,
      assertAuthority:async()=>{},clock:f.now,pause:async()=>{}}),error=>{
      assert.equal(error.message,'parser_immutable_readback_failed');
      assert.equal(error.immutableDiagnostic.readErrorCode,variant==='foreign_acl'?'parser_storage_object_acl':'parser_storage_read');
      assert.equal(error.storageDiagnostic.httpStatus,200);assert.doesNotMatch(JSON.stringify(error),/private exact bytes|details.sqlite/);return true;
    });
    assert.equal(f.mutations().length,1);assert.equal(acls,2);assert.equal(bodies,variant==='foreign_acl'?1:2);
  });
});

test('inconsistent presence is bounded to three observations and the original caller deadline',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();const key=SOURCE+'collection.json';f.put(key,'complete');
  f.hooks.before=row=>{if(row.key===key&&row.url.searchParams.has('acl'))return new Response('',{status:404});};
  await assert.rejects(()=>f.storage.read(key),error=>{assert.equal(error.message,'parser_storage_missing_changed');assert.equal(error.storageDiagnostic.httpStatus,200);return true;});
  assert.equal(f.requests.filter(row=>row.key===key).length,6);assert.deepEqual(f.pauses,[250,250]);assert.equal(f.mutations().length,0);
  const before=f.requests.length,pauses=f.pauses.length;
  await assert.rejects(()=>f.storage.read(key,{deadlineAt:f.now()+250}),/parser_storage_missing_changed/);
  assert.equal(f.requests.length-before,2);assert.equal(f.pauses.length,pauses);
});

test('a disappearing body returns absence only after a fresh missing ACL and missing body agree',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();const key=SOURCE+'collection.json';f.put(key,'complete');let bodies=0;
  f.hooks.before=row=>{if(row.key===key&&!row.url.search&&++bodies===1)f.objects.delete(key);};
  assert.deepEqual(await f.storage.read(key),{found:false,etag:null,data:null});
  assert.deepEqual(f.requests.filter(row=>row.key===key).map(row=>row.url.searchParams.has('acl')?'ACL':'BODY'),['ACL','BODY','ACL','BODY']);
  assert.equal(f.mutations().length,0);assert.deepEqual(f.pauses,[250]);
});

test('storage GET retries only known transport failures within three attempts and the original deadline',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();f.put(SOURCE+'collection.json','complete');let reads=0;
  f.hooks.before=row=>{if(row.key===SOURCE+'collection.json'&&!row.url.search){if(++reads<3)throw transport();}};
  assert.equal((await f.storage.source.read(SOURCE+'collection.json')).toString(),'complete');assert.equal(reads,3);assert.deepEqual(f.pauses,[250,250]);
  reads=0;f.hooks.before=row=>{if(row.key===SOURCE+'collection.json'&&!row.url.search){reads++;throw transport();}};
  await assert.rejects(()=>f.storage.read(SOURCE+'collection.json'),/transport/);assert.equal(reads,3);
  reads=0;f.hooks.before=row=>{if(row.key===SOURCE+'collection.json'&&!row.url.search){reads++;f.advance(60001);throw transport();}};
  await assert.rejects(()=>f.storage.read(SOURCE+'collection.json'),/transport/);assert.equal(reads,1);
});

test('transient HTTP reads recover, stop after three attempts, and report only safe status metadata',async()=>{
  for(const status of TRANSIENT_HTTP){
    const f=fixture();await f.storage.assertPrivateBucket();f.put(CONTROLS,JSON.stringify({green:true}));let reads=0;
    f.hooks.before=row=>{if(row.key===CONTROLS&&++reads===1)return new Response('private error body',{status});};
    assert.deepEqual(await f.storage.readControls(),{green:true});assert.equal(reads,2);assert.deepEqual(f.pauses,[250]);
    // Every controls observation is fresh, including after a recovered read.
    f.put(CONTROLS,JSON.stringify({green:false}));assert.deepEqual(await f.storage.readControls(),{green:false});
    assert.equal(reads,3);assert.equal(f.mutations().length,0);
  }
  const f=fixture();await f.storage.assertPrivateBucket();let reads=0;
  f.hooks.before=row=>{if(row.key===CONTROLS){reads++;return new Response('secret-key private-url body',{status:503});}};
  await assert.rejects(()=>f.storage.readControls(),error=>{
    assert.equal(error.message,'parser_storage_http');
    assert.deepEqual(error.storageDiagnostic,{method:'GET',area:'controls',httpStatus:503,attempts:3});
    assert.equal(Object.isFrozen(error.storageDiagnostic),true);assert.equal(error.cause,undefined);
    assert.doesNotMatch(JSON.stringify(error),/secret|private-url|body|collection-controls/);return true;
  });
  assert.equal(reads,3);assert.deepEqual(f.pauses,[250,250]);
  for(const [key,area,read] of [[CONTROLS,'controls',()=>f.storage.readControls()],
    [ROOT+'lease.json','lease',()=>f.storage.read(ROOT+'lease.json')],
    [SOURCE+'collection.json','source',()=>f.storage.source.read(SOURCE+'collection.json')]]){
    let denied=0;f.hooks.before=row=>{if(row.key===key){denied++;return new Response('private-denial',{status:403});}};
    const pauses=f.pauses.length;
    await assert.rejects(read,error=>{
      assert.deepEqual(error.storageDiagnostic,{method:'GET',area,httpStatus:403,attempts:1});return true;
    });
    assert.equal(denied,1);assert.equal(f.pauses.length,pauses);
  }
  f.hooks.before=row=>{if(row.key===CONTROLS)throw Object.assign(Error('private-url credential'),{code:'private-custom-code'});};
  await assert.rejects(()=>f.storage.readControls(),error=>{
    assert.deepEqual(error.storageDiagnostic,{method:'GET',area:'controls',transportCode:'UNCLASSIFIED',attempts:1});
    assert.doesNotMatch(JSON.stringify(error),/private|credential/);return true;
  });
});

test('read attempt timeouts leave room to recover and cannot extend the original sixty-second deadline',async t=>{
  const recovering=fixture(),exhausting=fixture(),late=fixture();
  for(const f of [recovering,exhausting,late]){
    await f.storage.assertPrivateBucket();f.put(CONTROLS,JSON.stringify({green:true}));
  }
  const signals=[];
  t.mock.method(AbortSignal,'timeout',ms=>{
    const controller=new AbortController();signals.push({ms,controller});return controller.signal;
  });
  let recoveredReads=0;
  recovering.hooks.before=row=>{if(row.key===CONTROLS&&++recoveredReads<3){
    const attempt=signals.at(-1);assert.equal(row.signal,attempt.controller.signal);
    recovering.advance(attempt.ms);attempt.controller.abort();throw Error('private timeout detail');
  }};
  assert.deepEqual(await recovering.storage.readControls(),{green:true});assert.equal(recoveredReads,3);
  assert.deepEqual(signals.map(row=>row.ms),[20000,20000,19500]);assert.deepEqual(recovering.pauses,[250,250]);
  signals.length=0;let failedReads=0;
  exhausting.hooks.before=row=>{if(row.key===CONTROLS){
    failedReads++;const attempt=signals.at(-1);exhausting.advance(attempt.ms);attempt.controller.abort();throw transport();
  }};
  await assert.rejects(()=>exhausting.storage.readControls(),error=>{
    assert.deepEqual(error.storageDiagnostic,{method:'GET',area:'controls',transportCode:'TIMEOUT',attempts:3});return true;
  });
  assert.equal(failedReads,3);assert.deepEqual(signals.map(row=>row.ms),[20000,20000,19500]);
  assert.equal(signals.reduce((sum,row)=>sum+row.ms,0)+exhausting.pauses.reduce((sum,ms)=>sum+ms,0),60000);
  signals.length=0;let lateReads=0;
  late.hooks.before=row=>{if(row.key===CONTROLS){lateReads++;late.advance(60001);return new Response('private',{status:503});}};
  await assert.rejects(()=>late.storage.readControls(),error=>{
    assert.deepEqual(error.storageDiagnostic,{method:'GET',area:'controls',httpStatus:503,attempts:1});return true;
  });
  assert.equal(lateReads,1);assert.deepEqual(late.pauses,[]);
  assert.equal(recovering.mutations().length+exhausting.mutations().length+late.mutations().length,0);
});

test('transient HTTP statuses never replay a conditional PUT or an immutable delete POST',async()=>{
  for(const method of ['PUT','POST'])for(const status of TRANSIENT_HTTP){
    const f=fixture();await f.storage.assertPrivateBucket();
    const key=SOURCE+'collection.json';f.put(key,'private-source');const before=await f.storage.read(key);
    f.hooks.before=row=>{if(row.method===method)return new Response('private response body',{status});};
    const operation=method==='PUT'?()=>f.storage.write(ROOT+'lease.json',Buffer.from('lease'),{ifNoneMatch:'*'})
      :()=>f.storage.remove(key,{ifMatch:before.etag});
    await assert.rejects(operation,error=>{
      assert.deepEqual(error.storageDiagnostic,{method,area:method==='PUT'?'lease':'storage',httpStatus:status,attempts:1});return true;
    });
    assert.equal(f.mutations().length,1);assert.equal(f.mutations()[0].method,method);assert.deepEqual(f.pauses,[]);
    assert.equal(f.objects.get(key).data.toString(),'private-source');
  }
});

test('an immutable operation deadline clamps both private read phases and the single conditional PUT without extending transport limits',async t=>{
  const f=fixture();await f.storage.assertPrivateBucket();f.put(SOURCE+'collection.json','source');
  const budgets=[];t.mock.method(AbortSignal,'timeout',ms=>{budgets.push(ms);return new AbortController().signal;});
  f.hooks.before=row=>{if(row.url.searchParams.has('acl')&&row.key!==null)f.advance(100);};
  assert.equal((await f.storage.source.read(SOURCE+'collection.json',{deadlineAt:f.now()+300})).toString(),'source');
  assert.deepEqual(budgets,[300,200]);
  await f.storage.source.create(SOURCE+'invocation.json',Buffer.from('start'),{ifNoneMatch:'*'},{deadlineAt:f.now()+50});
  assert.equal(budgets.at(-1),50);assert.equal(f.mutations().length,1);
  const requests=f.requests.length;
  await assert.rejects(()=>f.storage.source.read(SOURCE+'collection.json',{deadlineAt:f.now()}),failure=>{
    assert.deepEqual(failure.storageDiagnostic,{method:'GET',area:'source',transportCode:'DEADLINE',attempts:0});return true;
  });
  assert.equal(f.requests.length,requests);
});

test('source listing follows every prefix page and retains collection/invocation/raw/receipt keys',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();
  const keys=['invocation.json','raw/green-stock/1.bin','response-receipts/green-stock/1.json','collection.json'].map(name=>SOURCE+name);
  for(const key of keys)f.put(key,'private-source');f.put(GENERATION+'complete.json','another-scope');
  const actual=await f.storage.source.list(SOURCE);assert.deepEqual(actual,[...keys].sort((a,b)=>a.localeCompare(b)));
  const lists=f.requests.filter(row=>row.url.searchParams.has('list-type'));assert.equal(lists.length,2);
  assert.equal(lists[0].url.searchParams.get('continuation-token'),null);assert.equal(lists[1].url.searchParams.get('continuation-token'),'c2');
  assert.ok(lists.every(row=>row.url.searchParams.get('prefix')==='migration-staging/full-20261011/'+SOURCE));assert.equal(f.mutations().length,0);
});

test('foreign list entries and a changed object ACL stop the operation without mutations',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();f.put(SOURCE+'collection.json','source');
  f.hooks.list=text=>text.replace(encodeURIComponent('migration-staging/full-20261011/'+SOURCE+'collection.json'),
    encodeURIComponent('migration-staging/full-20261011/catalog/market-rebuild/v1/china/accepted.json'));
  await assert.rejects(()=>f.storage.source.list(SOURCE),/list_key_prefix/);f.hooks.list=null;f.foreignAcl();
  await assert.rejects(()=>f.storage.read(SOURCE+'collection.json'),/object_acl/);assert.equal(f.mutations().length,0);
});

test('a lost delete acknowledgement is settled by fresh private absence readback without another POST',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();const key=GENERATION+'files/details.sqlite/0-'+'a'.repeat(64);f.put(key,'private-file');
  const old=await f.storage.read(key);f.hooks.afterDelete=()=>{throw transport();};
  assert.deepEqual(await f.storage.remove(key,{ifMatch:old.etag}),{removed:true,absent:true});
  assert.equal(f.mutations().length,1);assert.equal(f.mutations()[0].method,'POST');assert.deepEqual(f.pauses,[]);
  const post=f.requests.findIndex(row=>row.method==='POST');
  assert.deepEqual(f.requests.slice(post+1).map(row=>[row.method,row.key,row.url.searchParams.has('acl')]),[['GET',key,true],['GET',key,false]]);
  const reconciled=await f.storage.remove(key,{ifMatch:old.etag});assert.deepEqual(reconciled,{removed:false,absent:true});assert.equal(f.mutations().length,1);
});

test('unknown delete outcomes remain failures when presence, private ACL or bounded readback is unresolved',async t=>{
  for(const mode of ['still_present','foreign_acl','readback_transport'])await t.test(mode,async()=>{
    const f=fixture();await f.storage.assertPrivateBucket();const key=SOURCE+'collection.json';f.put(key,'PRIVATE_SOURCE');
    const old=await f.storage.read(key);
    if(mode==='readback_transport')f.hooks.afterDelete=()=>{
      f.hooks.before=row=>{if(row.key===key&&!row.url.search)throw transport();};throw transport();
    };
    else f.hooks.before=row=>{if(row.method==='POST'){if(mode==='foreign_acl')f.foreignAcl();throw transport();}};
    await assert.rejects(()=>f.storage.remove(key,{ifMatch:old.etag}),error=>{
      assert.equal(error.message,mode==='foreign_acl'?'parser_storage_object_acl':'parser_storage_transport');
      assert.equal(error.storageDiagnostic.method,mode==='still_present'?'POST':'GET');
      assert.equal(error.storageDiagnostic.attempts,mode==='readback_transport'?3:1);
      assert.doesNotMatch(JSON.stringify(error),/PRIVATE_SOURCE|complete.json|signature|https/);return true;
    });
    assert.equal(f.mutations().length,1);assert.equal(f.mutations()[0].method,'POST');
    assert.equal(f.objects.has(key),mode!=='readback_transport');
  });
});

test('transient delete HTTP outcome can be reconciled only by absence; permanent and unclassified failures do not enter recovery',async t=>{
  await t.test('transient status after actual removal',async()=>{
    const f=fixture();await f.storage.assertPrivateBucket();const key=SOURCE+'collection.json';f.put(key,'PRIVATE_SOURCE');
    const old=await f.storage.read(key);
    f.hooks.before=row=>{if(row.method==='POST'){f.objects.delete(key);return new Response('PRIVATE_ERROR_BODY',{status:503});}};
    assert.deepEqual(await f.storage.remove(key,{ifMatch:old.etag}),{removed:true,absent:true});
    assert.equal(f.mutations().length,1);assert.deepEqual(f.pauses,[]);
  });
  for(const mode of ['forbidden','unclassified'])await t.test(mode,async()=>{
    const f=fixture();await f.storage.assertPrivateBucket();const key=SOURCE+'collection.json';f.put(key,'PRIVATE_SOURCE');
    const old=await f.storage.read(key);
    f.hooks.before=row=>{if(row.method==='POST'){
      if(mode==='forbidden')return new Response('PRIVATE_ERROR_BODY',{status:403});
      throw Error('PRIVATE_URL_NONCE');
    }};
    await assert.rejects(()=>f.storage.remove(key,{ifMatch:old.etag}),error=>{
      assert.equal(error.storageDiagnostic.method,'POST');assert.equal(error.storageDiagnostic.attempts,1);
      assert.doesNotMatch(JSON.stringify(error),/PRIVATE_/);return true;
    });
    assert.equal(f.requests.at(-1).method,'POST');assert.equal(f.mutations().length,1);assert.equal(f.objects.has(key),true);
  });
});

test('delete requires the exact observed immutable ETag and validates absence after success',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();const key=SOURCE+'collection.json';f.put(key,'private');
  await assert.rejects(()=>f.storage.remove(key,{ifMatch:'"different"'}),/delete_changed/);assert.equal(f.mutations().length,0);
  const old=await f.storage.read(key),result=await f.storage.remove(key,{ifMatch:old.etag});assert.deepEqual(result,{removed:true,absent:true});
  assert.equal((await f.storage.read(key)).found,false);assert.equal(f.mutations().length,1);
});

test('a failed later private bucket observation revokes all old read and write capability',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();f.put(SOURCE+'collection.json','saved');
  f.hooks.before=row=>row.url.searchParams.has('policy')?new Response('',{status:403}):null;
  await assert.rejects(f.storage.assertPrivateBucket());
  const before=f.requests.length;
  await assert.rejects(f.storage.read(SOURCE+'collection.json'),/privacy_not_checked/);
  await assert.rejects(f.storage.write(ROOT+'accepted.json',Buffer.from('{}'),{ifNoneMatch:'*'}),/privacy_not_checked/);
  assert.equal(f.requests.length,before);
});

test('empty raw HTTP bodies can be archived but state and receipts cannot be empty',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();
  const key=SOURCE+'raw/green-stock/1.bin';
  await f.storage.source.create(key,Buffer.alloc(0),{ifNoneMatch:'*'});
  assert.equal((await f.storage.source.read(key)).byteLength,0);
  const writes=f.mutations().length;
  for(const key of [ROOT+'accepted.json',SOURCE+'collection.json',SOURCE+'response-receipts/green-stock/1.json'])
    await assert.rejects(f.storage.write(key,Buffer.alloc(0),{ifNoneMatch:'*'}),/write_bytes/);
  assert.equal(f.mutations().length,writes);
});

test('an in-flight controls read cannot outlive revocation of its private bucket observation',async()=>{
  const f=fixture();await f.storage.assertPrivateBucket();f.put(CONTROLS,JSON.stringify({green:true}));
  f.hooks.before=async row=>{
    if(row.url.searchParams.has('policy'))return new Response('',{status:403});
    if(row.key===CONTROLS){await assert.rejects(f.storage.assertPrivateBucket());return new Response(JSON.stringify({green:true}));}
  };
  await assert.rejects(f.storage.readControls(),/privacy_not_checked/);
  assert.equal(f.mutations().length,0);
});
