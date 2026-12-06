import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createParserSourceStorage,parserSourceRoot,parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {createAndVerifyGeorgiaSourceImmutable,safeGeorgiaSourceStorageDiagnostic,safeGeorgiaSourceImmutableDiagnostic}
 from '../scripts/catalog-next/georgia-source-immutable-write.mjs';

const identity={runId:'909',attempt:'1',revision:'b'.repeat(40)};
const hash=value=>createHash('sha256').update(value).digest('hex');
const acl=owner=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant>'
 +'<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee>'
 +'<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const transient=code=>Object.assign(Error('PRIVATE_RAW_TRANSPORT_MESSAGE'),{code});

function fixture({sourceId='autopapa_georgia_open',tail,guarded=false,wallClock=false}={}){
 const root=sourceId===null?parserSourceRoot('georgia',identity):parserProviderSourceRoot('georgia',identity,sourceId);
 const route=sourceId==='myauto_georgia_list'?'myauto-list':'autopapa-list';
 const f={root,objects:new Map(),events:[],puts:0,reads:0,enabled:true,time:Date.parse('2026-12-06T03:00:00.000Z'),hook:null,afterPause:null};
 const clock=()=>wallClock?Date.now():f.time;
 const pause=async ms=>{f.events.push({kind:'pause',ms});if(wallClock)await new Promise(resolve=>setTimeout(resolve,ms));else f.time+=ms;await f.afterPause?.();};
 const owner=async()=>{f.events.push({kind:'owner'});return f.enabled;};
 const fetcher=async(input,options)=>{
  const url=new URL(input),prefix='/avtocena-staging-8120751/migration-staging/full-20261011/';
  assert.equal(url.origin,'https://s3.regru.cloud');
  const key=url.pathname.startsWith(prefix)?url.pathname.slice(prefix.length):null;
  const part=url.searchParams.has('acl')?'acl':url.searchParams.has('policy')?'policy':'body';
  const row={kind:'wire',method:options.method,key,part};
  assert.ok(key===null||key.startsWith(root));assert.ok(['GET','PUT'].includes(options.method));
  if(options.method==='PUT'){
   assert.equal(f.events.at(-1).kind,'owner','fresh owner guard immediately precedes each actual PUT');
   assert.equal(options.headers['if-none-match'],'*');assert.equal(options.headers['x-amz-acl'],'private');
   assert.equal(options.headers['x-amz-content-sha256'],hash(options.body));f.puts++;
   row.bytes=Buffer.from(options.body);
  }
  f.events.push(row);const injected=await f.hook?.(row,options);if(injected)return injected;
  if(key===null&&part==='acl')return new Response(acl('owner'));
  if(key===null&&part==='policy')return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
  assert.ok(key!==null);
  if(options.method==='PUT'){
   if(f.objects.has(key))return new Response('',{status:412});
   f.objects.set(key,Buffer.from(options.body));return new Response('',{status:200});
  }
  if(part==='acl')return new Response(f.objects.has(key)?acl('owner'):'',{status:f.objects.has(key)?200:404});
  f.reads++;return new Response(f.objects.get(key)??'',{status:f.objects.has(key)?200:404,
   headers:f.objects.has(key)?{etag:'"fixed-private-object"'}:{}});
 };
 const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'offline-access',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'PRIVATE_TEST_SECRET'};
 const actual=createParserSourceStorage({market:'georgia',identity,...(sourceId===null?{}:{providerSourceId:sourceId}),environment,fetcher,clock,pause});
 const storage=guarded?{...actual,async createAuthorized(...args){if(!await owner())throw Error('georgia_native_owner_disabled');return actual.create(...args);}}:actual;
 f.args={identity,sourceId,storage,key:root+(tail??'raw/'+route+'/1.bin'),bytes:Buffer.from('unchanged saved response'),assertAuthority:owner,clock,pause};
 f.raw=()=>f.events.filter(row=>row.kind==='wire'&&row.key===f.args.key);
 return f;
}

test('each fixed own object uses one guarded PUT and one real private ACL/body readback on success',async t=>{
 for(const [sourceId,tail]of [[null,'invocation.json'],[null,'collection.json'],
  ['autopapa_georgia_open','invocation.json'],['autopapa_georgia_open','collection.json'],
  ['autopapa_georgia_open','raw/autopapa-list/1.bin'],['autopapa_georgia_open','response-receipts/autopapa-list/1.json'],
  ['myauto_georgia_list','raw/myauto-list/1.bin']])await t.test(String(sourceId)+':'+tail,async()=>{
   const f=fixture({sourceId,tail,guarded:true}),r=await createAndVerifyGeorgiaSourceImmutable(f.args);
   assert.deepEqual(r.data,f.args.bytes);assert.equal(r.sha256,hash(f.args.bytes));assert.equal(r.writeAttempts,1);assert.equal(r.readbacks,1);
   assert.equal(r.recovered,false);assert.equal(f.events.filter(row=>row.kind==='owner').length,1);
   assert.deepEqual(f.raw().map(row=>row.method+':'+row.part),['PUT:body','GET:acl','GET:body']);
   assert.deepEqual(safeGeorgiaSourceImmutableDiagnostic(r.immutableDiagnostic),r.immutableDiagnostic);
  });
 const empty=fixture();empty.args.bytes=Buffer.alloc(0);assert.equal((await createAndVerifyGeorgiaSourceImmutable(empty.args)).bytes,0);
});

test('one known ambiguous PUT recovers only after two actual ACL404/body404 pairs and a fresh conditional create',async()=>{
 const f=fixture({guarded:true}),original=Buffer.from(f.args.bytes);
 f.hook=(row)=>{if(row.method==='PUT'&&f.puts===1){f.args.bytes.fill(0);throw transient('ETIMEDOUT');}};
 const r=await createAndVerifyGeorgiaSourceImmutable(f.args);
 assert.deepEqual(r.data,original);assert.equal(r.writeAttempts,2);assert.equal(r.readbacks,3);assert.equal(r.recovered,true);
 assert.equal(r.immutableDiagnostic.writeAcknowledged,true);
 assert.equal(r.immutableDiagnostic.writeDiagnostic.transportCode,'ETIMEDOUT');
 assert.equal(r.storageDiagnostic.transportCode,'ETIMEDOUT','a later acknowledged write does not erase the recovered failure');
 assert.deepEqual(f.raw().map(row=>row.method+':'+row.part),[
  'PUT:body','GET:acl','GET:body','GET:acl','GET:body','PUT:body','GET:acl','GET:body']);
 assert.deepEqual(f.events.filter(row=>row.kind==='pause').map(row=>row.ms),[250]);
 assert.equal(f.events.filter(row=>row.kind==='owner').length,2);
 assert.equal(f.events.filter(row=>row.kind==='wire'&&row.key===null).length,4,'bucket privacy is refreshed before recovery');
 assert.ok(f.raw().filter(row=>row.method==='PUT').every(row=>row.bytes.equals(original)));
});

test('lost acknowledgement with retained exact bytes and a late first success do not authorize extra writes',async t=>{
 for(const mode of ['already_retained','during_backoff','after_second_absence'])await t.test(mode,async()=>{
  const f=fixture(),body=Buffer.from(f.args.bytes);let owners=0;
  f.hook=(row)=>{if(row.method==='PUT'&&f.puts===1){if(mode==='already_retained')f.objects.set(row.key,body);throw transient('ECONNRESET');}};
  if(mode==='during_backoff')f.afterPause=()=>f.objects.set(f.args.key,body);
  if(mode==='after_second_absence')f.args.assertAuthority=async()=>{
   f.events.push({kind:'owner'});if(++owners===2)f.objects.set(f.args.key,body);return true;};
  const r=await createAndVerifyGeorgiaSourceImmutable(f.args);
  assert.deepEqual(r.data,body);assert.equal(f.puts,mode==='after_second_absence'?2:1);
  if(mode==='after_second_absence')assert.equal(r.immutableDiagnostic.writeDiagnostic.httpStatus,412);
 });
});

test('only finite known transient PUT outcomes can authorize a second conditional call',async t=>{
 for(const status of [403,408,409,412,425,429,500,501,502,503,504])await t.test('REG HTTP '+status,async()=>{
  const f=fixture();f.hook=row=>row.method==='PUT'&&f.puts===1?new Response('',{status}):undefined;
  const eligible=[408,500,502,503,504].includes(status);
  if(eligible)assert.equal((await createAndVerifyGeorgiaSourceImmutable(f.args)).writeAttempts,2);
  else await assert.rejects(createAndVerifyGeorgiaSourceImmutable(f.args),error=>{
   assert.equal(error.immutableDiagnostic.writeDiagnostic.httpStatus,status);return /readback_missing/.test(error.message);});
  assert.equal(f.puts,eligible?2:1);
 });
 for(const code of ['ECONNRESET','UND_ERR_CONNECT_TIMEOUT','EAI_AGAIN','PRIVATE_UNCLASSIFIED'])await t.test(code,async()=>{
  const f=fixture();f.hook=row=>{if(row.method==='PUT'&&f.puts===1)throw transient(code);};
  if(code==='PRIVATE_UNCLASSIFIED')await assert.rejects(createAndVerifyGeorgiaSourceImmutable(f.args),error=>{
   assert.equal(error.immutableDiagnostic.writeDiagnostic.transportCode,'UNCLASSIFIED');
   assert.doesNotMatch(JSON.stringify(error),/PRIVATE|https:|catalog\//);return true;});
  else assert.equal((await createAndVerifyGeorgiaSourceImmutable(f.args)).writeAttempts,2);
  assert.equal(f.puts,code==='PRIVATE_UNCLASSIFIED'?1:2);
 });
});

test('failed private read, ACL/body disagreement and conflicting bytes never allow another PUT',async t=>{
 for(const mode of ['acl_denied','body_failure','acl404_body200','conflict'])await t.test(mode,async()=>{
  const f=fixture();
  f.hook=(row)=>{
   if(row.method==='PUT'){if(mode==='conflict')f.objects.set(row.key,Buffer.from('PRIVATE_CONFLICTING_BODY'));throw transient('ETIMEDOUT');}
   if(row.key!==f.args.key)return;
   if(mode==='acl_denied'&&row.part==='acl')return new Response('',{status:403});
   if(mode==='body_failure'&&row.part==='body')throw transient('ECONNRESET');
   if(mode==='acl404_body200'&&row.part==='body')return new Response('PRIVATE_UNVERIFIED_BODY',{headers:{etag:'"present"'}});
  };
  await assert.rejects(createAndVerifyGeorgiaSourceImmutable(f.args),error=>{
   assert.ok(safeGeorgiaSourceImmutableDiagnostic(error.immutableDiagnostic));
   assert.equal(error.immutableDiagnostic.writeDiagnostic.transportCode,'ETIMEDOUT');
   if(mode==='acl_denied')assert.equal(error.immutableDiagnostic.readDiagnostic.httpStatus,403);
   if(mode==='body_failure')assert.equal(error.immutableDiagnostic.readDiagnostic.transportCode,'ECONNRESET');
   assert.doesNotMatch(JSON.stringify(error),/PRIVATE|https:|catalog\//);return /readback/.test(error.message);
  });assert.equal(f.puts,1);
 });
});

test('a second unsuccessful conditional create is the final write even when absence persists',async()=>{
 const f=fixture();f.hook=row=>{if(row.method==='PUT')throw transient('ETIMEDOUT');};
 await assert.rejects(createAndVerifyGeorgiaSourceImmutable(f.args),error=>{
  assert.equal(error.immutableDiagnostic.writeAttempts,2);assert.equal(error.immutableDiagnostic.readbacks,3);
  assert.equal(error.immutableDiagnostic.confirmedAbsences,3);return /readback_missing/.test(error.message);
 });assert.equal(f.puts,2);
});

test('fresh owner refusal or shared fatal abort prevents a recovery PUT and preserves the original source bytes',async t=>{
 for(const mode of ['owner','abort'])await t.test(mode,async()=>{
  const f=fixture({guarded:true}),abort=new AbortController();f.args.signal=abort.signal;
  f.hook=row=>{if(row.method==='PUT')throw transient('ETIMEDOUT');};
  f.afterPause=()=>{if(mode==='owner')f.enabled=false;else abort.abort();};
  await assert.rejects(createAndVerifyGeorgiaSourceImmutable(f.args),/owner_disabled|cancelled/);
  assert.equal(f.puts,1);assert.equal(f.objects.size,0);
 });
});

test('the supplied object deadline reaches actual PUT and GET AbortSignals in the unchanged private adapter',async t=>{
 for(const method of ['PUT','GET'])await t.test(method,async()=>{
  const f=fixture({wallClock:true});let aborted=false;
  f.hook=async(row,options)=>{
   if(row.method==='PUT'&&method==='GET')throw transient('ETIMEDOUT');
   if(row.method===method&&row.key===f.args.key&&row.part==='body')await new Promise((_,reject)=>{
    const stop=()=>{aborted=true;reject(options.signal.reason);};
    if(options.signal.aborted)stop();else options.signal.addEventListener('abort',stop,{once:true});
   });
  };
  const started=Date.now();f.args.deadlineAt=started+300;
  await assert.rejects(createAndVerifyGeorgiaSourceImmutable(f.args),error=>{
   assert.ok(safeGeorgiaSourceImmutableDiagnostic(error.immutableDiagnostic));return /deadline|readback/.test(error.message);});
  assert.equal(aborted,true);assert.equal(f.puts,1);assert.ok(Date.now()-started<2000);
 });
});

test('scope rejects foreign runs, mismatched providers, metadata paths and mutable state before any I/O',async()=>{
 for(const tail of ['../accepted.json','raw/myauto-list/1.bin','raw/autopapa-detail/1.bin','raw/autopapa-list/01.bin',
  'raw/autopapa-list/1.json','response-receipts/autopapa-list/1.bin','lease.json']){
  const f=fixture();await assert.rejects(createAndVerifyGeorgiaSourceImmutable({...f.args,key:f.root+tail}),/scope/);assert.equal(f.events.length,0);
 }
 const aggregate=fixture({sourceId:null});await assert.rejects(createAndVerifyGeorgiaSourceImmutable(aggregate.args),/scope/);
 const foreign=fixture();await assert.rejects(createAndVerifyGeorgiaSourceImmutable({...foreign.args,identity:{...identity,runId:'910'}}),/scope/);
 assert.equal(foreign.events.length,0);
});

test('finite diagnostic projection rejects unknown fields, accessor values and malformed operation/outcome combinations',()=>{
 const valid={method:'PUT',area:'source',part:'body',attempts:1,transportCode:'TIMEOUT'};
 assert.deepEqual(safeGeorgiaSourceStorageDiagnostic(valid),valid);
 for(const change of [{secret:'PRIVATE'},{part:'policy'},{attempts:2},{httpStatus:403},{transportCode:'PRIVATE'},{area:'lease'}])
  assert.equal(safeGeorgiaSourceStorageDiagnostic({...valid,...change}),null);
 const accessor={...valid};Object.defineProperty(accessor,'transportCode',{get(){throw Error('PRIVATE');},enumerable:true});
 assert.equal(safeGeorgiaSourceStorageDiagnostic(accessor),null);
 const diag={version:1,objectKind:'raw',phase:'readback',writeAttempts:1,readbacks:1,confirmedAbsences:1,
  writeAcknowledged:false,readback:'absent',writeDiagnostic:valid,readDiagnostic:null};
 assert.deepEqual(safeGeorgiaSourceImmutableDiagnostic(diag),diag);
 for(const change of [{raw:'PRIVATE'},{writeAttempts:3},{readbacks:4},{confirmedAbsences:2},{phase:'PRIVATE'}])
  assert.equal(safeGeorgiaSourceImmutableDiagnostic({...diag,...change}),null);
});
