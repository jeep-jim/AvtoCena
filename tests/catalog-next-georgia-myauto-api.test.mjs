import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import fs from 'node:fs/promises';
import {readFileSync,statSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {MYAUTO_API_OBSERVATION_SOURCE as SOURCE,MYAUTO_API_BINDING_EVIDENCE,
  collectMyAutoApiObservation,openMyAutoApiObservation} from '../scripts/catalog-next/georgia-myauto-api-observation.mjs';
import {createMyAutoApiObservationRequest,openMyAutoApiObservationSsh} from '../scripts/catalog-next/georgia-myauto-api-ssh.mjs';
import {MYAUTO_API_BODY,apiHash,myAutoApiStorage,apiResponse,apiOptions,apiFrame,myAutoApiSession}
  from './helpers/georgia-myauto-api-fixture.mjs';

test('the single API request has a fixed reviewed saved-script binding, no caller URL or credentials',()=>{
  assert.equal(SOURCE.sourceId,'myauto_georgia_list');assert.equal(SOURCE.route,'myauto-list');
  assert.equal(SOURCE.requestedMinimumYear,2015);assert.equal(SOURCE.cache,'no-store');
  assert.equal(SOURCE.headers.accept,'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8');
  assert.equal(MYAUTO_API_BINDING_EVIDENCE.transportMethodObserved,false);assert.equal(MYAUTO_API_BINDING_EVIDENCE.querySerializationObserved,false);
  assert.equal(SOURCE.url,'https://api2.myauto.ge/en/products?TypeID=0&ForRent=0&Mans=&ProdYearFrom=2015&CurrencyID=3&MileageType=1&Page=1');
  assert.equal(MYAUTO_API_BINDING_EVIDENCE.requestMethod,'GET');assert.equal(MYAUTO_API_BINDING_EVIDENCE.requestUrl,SOURCE.url);
  assert.equal(MYAUTO_API_BINDING_EVIDENCE.responseSchemaVerified,false);
  assert.match(MYAUTO_API_BINDING_EVIDENCE.mainSha256,/^[a-f0-9]{64}$/);
  assert.match(MYAUTO_API_BINDING_EVIDENCE.bindingReportSha256,/^[a-f0-9]{64}$/);
  assert.ok(Object.isFrozen(SOURCE));assert.ok(Object.isFrozen(SOURCE.headers));
});

test('raw JSON is immutable and exactly read back before any body decoding, then replay reproduces the aggregate diagnostics',async()=>{
  const f=myAutoApiStorage(),rawKey=f.root+'raw/myauto-list/1.bin',receiptKey=f.root+'response-receipts/myauto-list/1.json';
  let requests=0;const parse=JSON.parse,observed=[];
  JSON.parse=function(value,...rest){if(value===MYAUTO_API_BODY)observed.push({retained:f.objects.get(rawKey)?.equals(Buffer.from(MYAUTO_API_BODY))===true,
    readback:f.events.lastIndexOf('read:'+rawKey)>f.events.lastIndexOf('create:'+rawKey)});return parse(value,...rest);};
  try {
    const saved=await collectMyAutoApiObservation({...f,request:async(url,options)=>{
      requests++;assert.equal(f.objects.has(f.root+'invocation.json'),true);assert.equal(url,SOURCE.url);
      assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit');
      assert.deepEqual([...new Headers(options.headers)],[...new Headers(SOURCE.headers)]);return apiResponse();}});
    assert.equal(requests,1);assert.equal(f.objects.size,4);assert.equal(saved.observations[0].status,'json_structure_observed');
    assert.equal(saved.observations[0].arrays.find(row=>row.path==='$.data.items').objectRows,2);
    assert.ok(f.events.indexOf('create:'+receiptKey)>f.events.indexOf('read:'+rawKey));
    assert.deepEqual(await openMyAutoApiObservation({...f,expectedCollection:saved.collection}),saved);
    assert.equal(observed.length,2);assert.ok(observed.every(row=>row.retained&&row.readback));
    assert.doesNotMatch(JSON.stringify(saved),/PRIVATE_|71352619|16921\.25|foreign\.invalid|myAutoApiScriptRan/);
    assert.equal(saved.sourceCompleteness,false);assert.equal(saved.observations[0].responseSchemaVerified,false);
    assert.equal(globalThis.myAutoApiScriptRan,undefined);
    const clock=['requestedAt','receivedAt','retainedAt','analysedAt'].map(key=>Date.parse(saved.observations[0][key]));
    assert.ok(clock.every(Number.isFinite));assert.ok(clock.every((value,index)=>index===0||value>=clock[index-1]));
    assert.deepEqual(f.objects.get(rawKey),Buffer.from(MYAUTO_API_BODY));
  } finally {JSON.parse=parse;}
});

test('redirects, refusals, service errors, empty/invalid/HTML bodies are retained once without a follow-up or complete-market claim',async()=>{
  for(const [status,body,locations,expected] of [
    [301,'PRIVATE_REDIRECT',['https://foreign.invalid/PRIVATE_TOKEN'],'redirect_not_followed'],
    [401,'PRIVATE_AUTH',[],'http_response_not_successful'],[403,'PRIVATE_DENIED',[],'http_response_not_successful'],
    [429,'PRIVATE_RATE',[],'http_response_not_successful'],[503,'PRIVATE_UNAVAILABLE',[],'http_response_not_successful'],
    [200,'',[],'non_json_body_retained'],[200,Buffer.from([255,0]),[],'non_utf8_body_retained'],
    [200,'<html><script>PRIVATE_CODE()</script></html>',[],'html_document_observed'],
    [200,'{"error":"PRIVATE_ERROR"}',[],'json_structure_observed'],[200,'[]',[],'json_structure_observed']]) {
    const f=myAutoApiStorage();let calls=0;
    const saved=await collectMyAutoApiObservation({...f,request:async()=>{calls++;return apiResponse(body,status,locations);}});
    assert.equal(calls,1);assert.equal(saved.observations[0].status,expected);assert.equal(saved.sourceCompleteness,false);
    assert.equal(saved.publicationAuthority,false);assert.equal(saved.withdrawalAuthority,false);
    assert.deepEqual(f.objects.get(f.root+'raw/myauto-list/1.bin'),Buffer.from(body));
    assert.deepEqual(await openMyAutoApiObservation({...f,expectedCollection:saved.collection}),saved);
    assert.doesNotMatch(JSON.stringify(saved),/PRIVATE_|foreign\.invalid/);
  }
});

test('actual content encoding is retained with opaque bytes and never silently decoded or used to issue another request',async()=>{
  const f=myAutoApiStorage(),body=Buffer.from([31,139,8,0,255,0,10]);let calls=0;
  const saved=await collectMyAutoApiObservation({...f,request:async()=>{calls++;return apiResponse(body,200,[],'gzip');}});
  assert.equal(calls,1);assert.equal(saved.observations[0].contentEncoding,'gzip');
  assert.equal(saved.observations[0].status,'non_utf8_body_retained');
  assert.deepEqual(f.objects.get(f.root+'raw/myauto-list/1.bin'),body);
  assert.deepEqual(await openMyAutoApiObservation({...f,expectedCollection:saved.collection}),saved);
});

test('failed immutable readback prevents JSON parsing; changed raw or receipt cannot pass pinned replay',async()=>{
  const f=myAutoApiStorage(),create=f.storage.create,parse=JSON.parse;let decoded=0;
  JSON.parse=function(value,...rest){if(value===MYAUTO_API_BODY)decoded++;return parse(value,...rest);};
  f.storage.create=async(key,bytes,condition)=>{await create(key,bytes,condition);if(key.endsWith('.bin'))f.objects.set(key,Buffer.from('changed'));};
  try {await assert.rejects(collectMyAutoApiObservation({...f,request:async()=>apiResponse()}),/immutable_readback/);assert.equal(decoded,0);}
  finally {JSON.parse=parse;}
  assert.equal(f.objects.has(f.root+'collection.json'),false);
  for(const tail of ['raw/myauto-list/1.bin','response-receipts/myauto-list/1.json']) {
    const g=myAutoApiStorage(),saved=await collectMyAutoApiObservation({...g,request:async()=>apiResponse()});
    g.objects.set(g.root+tail,Buffer.from('changed'));
    await assert.rejects(openMyAutoApiObservation({...g,expectedCollection:saved.collection}),/raw_changed|record_changed/);
  }
});

test('a repeated invocation cannot refresh the fixed archive, and an absent response remains a failed attempt without invented bytes',async()=>{
  const f=myAutoApiStorage();let calls=0;const request=async()=>{calls++;return apiResponse();};
  await collectMyAutoApiObservation({...f,request});
  await assert.rejects(collectMyAutoApiObservation({...f,request}),/invocation_exists/);assert.equal(calls,1);
  const g=myAutoApiStorage(),saved=await collectMyAutoApiObservation({...g,request:async()=>{throw Error('PRIVATE_TRANSPORT');}});
  assert.equal(saved.observations[0].status,'request_failed');assert.equal(saved.observations[0].rawSha256,null);
  assert.equal(g.objects.size,3);assert.equal(saved.observations[0].receivedAt,null);
  assert.deepEqual(await openMyAutoApiObservation({...g,expectedCollection:saved.collection}),saved);
  assert.doesNotMatch(JSON.stringify(saved),/PRIVATE_TRANSPORT/);
});

test('owner and positively verified private bucket gates precede the only GET, while a lost create acknowledgement settles by exact readback',async()=>{
  for(const mode of ['owner','private','unproven']) {
    const f=myAutoApiStorage();let calls=0;
    if(mode==='owner')f.assertAuthority=async()=>false;
    else f.storage.assertPrivateBucket=async()=>mode==='private'?false:undefined;
    await assert.rejects(collectMyAutoApiObservation({...f,request:async()=>{calls++;return apiResponse();}}),/authority|private|all_sources_disabled/);
    assert.equal(calls,0);assert.equal(f.objects.size,0);
  }
  const f=myAutoApiStorage(),create=f.storage.create;
  f.storage.create=async(...args)=>{await create(...args);throw Error('lost acknowledgement');};
  const saved=await collectMyAutoApiObservation({...f,request:async()=>apiResponse()});assert.equal(f.objects.size,4);
  assert.deepEqual(await openMyAutoApiObservation({...f,expectedCollection:saved.collection}),saved);
});

test('SSH frames bind binary data, private redirect metadata and encoding, with one source attempt and no arbitrary method',async()=>{
  const body=Buffer.from([255,0,10]),f=await myAutoApiSession({body,status:301,locations:['https://foreign.invalid/PRIVATE'],contentEncoding:'gzip'});
  const request=createMyAutoApiObservationRequest(f.session),response=await request(SOURCE.url,apiOptions());
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),body);assert.equal(response.headers.get('content-encoding'),'gzip');
  assert.equal(response.redirected,false);assert.deepEqual(response.locationValues,['https://foreign.invalid/PRIVATE']);
  await assert.rejects(request(SOURCE.url,apiOptions()),/already_attempted/);
  await assert.rejects(f.session.call('observe','autopapa_georgia_open'),/method/);
  await assert.rejects(f.session.call('exec',SOURCE.sourceId),/method/);
  await f.session.close();assert.deepEqual(f.commands.map(row=>row.method),['observe','close']);
});

test('SSH request adapter rejects another URL, query, method, credentials, headers, body or redirect policy without a remote command',async()=>{
  const f=await myAutoApiSession(),request=createMyAutoApiObservationRequest(f.session);
  for(const [url,options] of [[SOURCE.url+'x',apiOptions()],['https://foreign.invalid/',apiOptions()],
    [SOURCE.url,{...apiOptions(),method:'POST'}],[SOURCE.url,{...apiOptions(),body:'PRIVATE_BODY'}],
    [SOURCE.url,{...apiOptions(),headers:{...SOURCE.headers,cookie:'PRIVATE'}}],
    [SOURCE.url,{...apiOptions(),redirect:'follow'}],[SOURCE.url,{...apiOptions(),credentials:'include'}],
    [SOURCE.url,{...apiOptions(),cache:'force-cache'}]])await assert.rejects(request(url,options),/scope|headers/);
  assert.equal(f.commands.length,0);await f.session.close();
});

test('actual SSH launcher binds the accepted host and exact Python bytes with an isolated environment and removed private key',async()=>{
  const root=process.cwd(),directory=await fs.mkdtemp(path.join(os.tmpdir(),'myauto-api-ssh-test-'));let key,program;
  try {
    const session=await openMyAutoApiObservationSsh({root,directory,privateKey:'PRIVATE_TEST_KEY',spawnImpl:(binary,args,options)=>{
      assert.equal(binary,'/usr/bin/ssh');assert.deepEqual(options.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});
      assert.ok(args.includes('root@151.248.113.177'));
      for(const option of ['StrictHostKeyChecking=yes','IdentitiesOnly=yes','ForwardAgent=no','ClearAllForwardings=yes','UpdateHostKeys=no'])assert.ok(args.includes(option));
      key=args[args.indexOf('-i')+1];assert.equal(statSync(key).mode&0o777,0o600);assert.equal(readFileSync(key,'utf8'),'PRIVATE_TEST_KEY\n');
      assert.doesNotMatch(JSON.stringify(args),/PRIVATE_TEST_KEY/);
      const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();let first=true;
      child.stdin=new Writable({write(chunk,encoding,done){done();queueMicrotask(()=>{
        if(first){first=false;program=Buffer.from(chunk);assert.deepEqual(program,readFileSync(path.join(root,'scripts/catalog-next/georgia-myauto-api-host.py')));
          assert.ok(args.at(-1).includes(apiHash(program)));child.stdout.write(apiFrame({version:1,kind:'georgia-myauto-api-host-ready-v1'}));return;}
        const command=JSON.parse(chunk);assert.equal(command.method,'close');
        child.stdout.write(apiFrame({id:command.id,ok:true,result:{closed:true,attemptedSources:[]}}));
      });},final(done){done();queueMicrotask(()=>child.emit('close',0));}});
      child.kill=()=>queueMicrotask(()=>child.emit('close',1));return child;
    }});
    await assert.rejects(fs.stat(key),{code:'ENOENT'});await session.close();assert.ok(program.length>0);
  } finally {await fs.rm(directory,{recursive:true,force:true});}
});
