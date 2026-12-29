import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {statSync,readFileSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {autoPapaSourceUrl,AUTOPAPA_HEADERS} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {GeorgiaAutoPapaProviderSshSession,createAutoPapaProviderRequest,openAutoPapaProviderSsh} from '../scripts/catalog-next/georgia-autopapa-provider-ssh.mjs';
import {collectAutoPapaProviderSource,openAutoPapaProviderSource} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {AUTOPAPA_QUEUE_FULL_RETRY_PROFILE,AUTOPAPA_QUEUE_FULL_RETRY_POLICY} from '../scripts/catalog-next/georgia-provider-capture.mjs';

const execute=promisify(execFile),hash=value=>createHash('sha256').update(value).digest('hex');
const options={method:'GET',headers:AUTOPAPA_HEADERS,redirect:'manual',credentials:'omit',cache:'no-store'};
const frame=(row,body=Buffer.alloc(0))=>Buffer.concat([Buffer.from(JSON.stringify(row)+'\n'),body]);
const bodyMetadata=(page,attempt,sequence,body,status=200)=>({sourceId:'autopapa_georgia_open',pageNumber:page,attemptNumber:attempt,requestSequence:sequence,
  requestUrl:autoPapaSourceUrl(page),httpStatus:status,contentType:'text/html',bodyBytes:body.length,bodySha256:hash(body)});
function child(handler,{program=false}={}){
  const process=new EventEmitter(),commands=[],inputs=[];let first=true;
  process.stdout=new PassThrough();process.stderr=new PassThrough();process.kill=()=>queueMicrotask(()=>process.emit('close',1));
  process.stdin=new Writable({write(bytes,encoding,callback){inputs.push(Buffer.from(bytes));callback();queueMicrotask(()=>{
    if(program&&first){first=false;process.stdout.write(frame({version:2,kind:'georgia-autopapa-provider-host-ready-v2'}));return;}
    const command=JSON.parse(bytes);commands.push(command);handler(command,process);
  });},final(callback){callback();queueMicrotask(()=>process.emit('close',0));}});
  return {child:process,commands,inputs};
}
async function fixture(specs,retryProfile){let attempted=0;const f=child((command,process)=>{
  if(command.method==='close'){process.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedRequests:attempted}}));return;}
  attempted++;const spec=specs[attempted-1];assert(spec,'no unexpected host request');
  if(spec.failed){process.stdout.write(frame({id:command.id,ok:false,error:spec.error??'georgia_autopapa_provider_host_request_failed'}));return;}
  const bytes=Buffer.from(spec.body);process.stdout.write(frame({id:command.id,ok:true,result:bodyMetadata(command.params.pageNumber,command.params.attemptNumber,attempted,bytes,spec.status??200)},bytes));
  }),session=new GeorgiaAutoPapaProviderSshSession(f.child,{retryProfile});f.child.stdout.write(frame({version:2,kind:'georgia-autopapa-provider-host-ready-v2',retryProfile}));await session.ready;
  return {...f,session};
}
test('only a host GET gets a longer frame watchdog, leaving the legacy and close deadlines intact',async t=>{
  const timers=[],original=setTimeout;
  t.mock.method(globalThis,'setTimeout',(callback,ms,...rest)=>{timers.push(ms);return original(callback,ms,...rest);});
  for(const [profile,deadline] of [[undefined,40_000],[AUTOPAPA_QUEUE_FULL_RETRY_PROFILE,110_000]]){
    const f=await fixture([{body:'one complete response'}],profile),request=createAutoPapaProviderRequest(f.session);
    timers.length=0;
    await request(autoPapaSourceUrl(1),options);await f.session.close();
    assert.deepEqual(timers,[deadline,40_000,10_000]);assert.equal(f.commands.length,2);
  }
});
test('retry request preserves all raw bytes and digest-binds exact attempts before advancing the source page',async()=>{
  const f=await fixture([{status:503,body:Buffer.from([255,0,10])},{status:200,body:'FIRST_PAGE'},{status:200,body:'SECOND_PAGE'}]),request=createAutoPapaProviderRequest(f.session);
  for(const page of [1,1,2])await request(autoPapaSourceUrl(page),options);
  const first=bodyMetadata(1,1,1,Buffer.from([255,0,10]),503),second=bodyMetadata(1,2,2,Buffer.from('FIRST_PAGE'));
  assert.deepEqual(f.commands[1].params,{pageNumber:1,attemptNumber:2,requestSequence:2,previousBodySha256:first.bodySha256,previousMetadataSha256:hash(JSON.stringify(first)+'\n')});
  assert.deepEqual(f.commands[2].params,{pageNumber:2,attemptNumber:1,requestSequence:3,previousBodySha256:second.bodySha256,previousMetadataSha256:hash(JSON.stringify(second)+'\n')});
  await f.session.close();assert.equal(f.commands.length,4);assert.doesNotMatch(JSON.stringify(f.commands),/FIRST_PAGE|SECOND_PAGE|https:/);
});
test('real v2 collector, binary SSH adapter, private readback and retry replay compose in one physical child root',async()=>{
  const f=await fixture([{status:503,body:'temporary source problem'},{body:autoPapaHtml({page:1})},{body:autoPapaHtml({page:2})}]);
  const identity={runId:'982',attempt:'1',revision:'b'.repeat(40)},root=parserProviderSourceRoot('georgia',identity,'autopapa_georgia_open'),objects=new Map();let tick=Date.parse('2026-12-05T22:00:00.000Z');
  const storage={root,assertPrivateBucket:async()=>true,read:async key=>objects.get(key)??null,create:async(key,bytes)=>{assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}};
  const transport=createAutoPapaProviderRequest(f.session),request=async(url,options)=>{if(f.commands.length)assert.ok(objects.has(root+'response-receipts/autopapa-list/'+f.commands.length+'.json'));return transport(url,options);};
  const saved=await collectAutoPapaProviderSource({identity,storage,assertAuthority:async()=>true,request,now:()=>new Date(tick++).toISOString(),pause:async ms=>{tick+=ms;}});
  assert.equal(saved.providers[0].pageCount,2);assert.equal(saved.providers[0].paginationProof.requestCount,3);assert.equal(objects.size,8);
  const reopened=await openAutoPapaProviderSource({identity,storage,expectedCollectionSha256:saved.collection.sha256}),pages=[];for await(const page of reopened.pages)pages.push(page);
  assert.deepEqual(pages.map(page=>[page.pageNumber,page.sourcePageNumber]),[[2,1],[3,2]]);assert.equal(f.commands.length,3);await f.session.close();
});
test('classified host failure survives SSH and private capture without retry or publication authority',async()=>{
  const error='georgia_autopapa_provider_host_request_timeout';
  const f=await fixture([{failed:true,error}]),request=createAutoPapaProviderRequest(f.session);
  const identity={runId:'981',attempt:'1',revision:'a'.repeat(40)};
  const root=parserProviderSourceRoot('georgia',identity,'autopapa_georgia_open'),objects=new Map();
  const storage={root,assertPrivateBucket:async()=>{},read:async key=>objects.get(key)??null,
    create:async(key,bytes)=>objects.set(key,Buffer.from(bytes))};
  const code='georgia_provider_capture_request_timeout';
  await assert.rejects(collectAutoPapaProviderSource({identity,storage,request,assertAuthority:async()=>true,
    pause:async()=>assert.fail('transport failure cannot retry')}),{message:code});
  await f.session.close();
  assert.deepEqual(f.commands.map(command=>command.method),['getPage','close']);
  const receipt=JSON.parse(objects.get(root+'response-receipts/autopapa-list/1.json'));
  assert.equal(receipt.failure,code);
  assert.deepEqual(receipt.retry,{allowed:false,delayMs:null,reason:'transport_unverified'});
  assert.equal(receipt.response.httpStatus,null);
  assert.equal(receipt.raw,null);
  assert.equal(objects.has(root+'collection.json'),false);
});
test('caller cannot introduce another endpoint, year, headers or retry a refused response',async()=>{
  let calls=0;for(const [url,changes] of [[autoPapaSourceUrl(2),{}],[autoPapaSourceUrl(1).replace('2015','2020'),{}],['https://myauto.ge/en/main',{}],
    [autoPapaSourceUrl(1),{redirect:'follow'}],[autoPapaSourceUrl(1),{credentials:'include'}],[autoPapaSourceUrl(1),{headers:{...AUTOPAPA_HEADERS,cookie:'PRIVATE'}}]]){
    await assert.rejects(createAutoPapaProviderRequest({call:async()=>{calls++;assert.fail();}})(url,{...options,...changes}),/request_scope|request_headers/);
  }assert.equal(calls,0);
  for(const spec of [{status:301,body:'redirect'},{status:403,body:'forbidden'},{status:429,body:'rate limit'},{status:500,body:'server error'},{failed:true}]){
    const f=await fixture([spec]),request=createAutoPapaProviderRequest(f.session);if(spec.failed)await assert.rejects(request(autoPapaSourceUrl(1),options),/request_failed/);else await request(autoPapaSourceUrl(1),options);
    await assert.rejects(request(autoPapaSourceUrl(1),options),/retry_scope|source_failed/);assert.equal(f.commands.length,1);await f.session.close();
  }
});
test('three transient responses exhaust retry scope; a fourth command is never sent',async()=>{
  const f=await fixture(Array.from({length:3},()=>({status:503,body:'unavailable'}))),request=createAutoPapaProviderRequest(f.session);
  for(let index=0;index<3;index++)await request(autoPapaSourceUrl(1),options);
  await assert.rejects(request(autoPapaSourceUrl(1),options),/retry_scope/);assert.equal(f.commands.length,3);await f.session.close();
});
test('wrong sequence/attempt, altered body, unknown errors, trailing and truncated frames expose no bytes',async()=>{
  for(const mode of ['page','attempt','sequence','digest','url','extra','truncated','private_error']){
    const f=child((command,process)=>{
      if(mode==='private_error'){process.stdout.write(frame({id:command.id,ok:false,error:'PRIVATE_ERROR'}));return;}
      const body=Buffer.from('PRIVATE_RAW'),row=bodyMetadata(1,1,1,body);if(mode==='page')row.pageNumber=2;if(mode==='attempt')row.attemptNumber=2;
      if(mode==='sequence')row.requestSequence=2;if(mode==='digest')row.bodySha256='0'.repeat(64);if(mode==='url')row.requestUrl='https://evil.invalid';
      process.stdout.write(frame({id:command.id,ok:true,result:row},mode==='extra'?Buffer.concat([body,Buffer.from('x')]):mode==='truncated'?body.subarray(0,2):body));
      if(mode==='truncated')process.emit('close',1);
    }),session=new GeorgiaAutoPapaProviderSshSession(f.child);f.child.stdout.write(frame({version:2,kind:'georgia-autopapa-provider-host-ready-v2'}));await session.ready;
    await assert.rejects(createAutoPapaProviderRequest(session)(autoPapaSourceUrl(1),options),error=>{assert.match(error.message,/^georgia_autopapa_provider_ssh_/);assert.doesNotMatch(error.message,/PRIVATE_/);return true;});
    assert.equal(f.commands.length,1);
  }
});
test('Python and JS share the fixed public2015 URL, header and retry policy',async()=>{
  const code="import runpy,json;v=runpy.run_path('scripts/catalog-next/georgia-autopapa-provider-host.py');print(json.dumps({'url':'https://'+v['HOST']+v['QUERY_PREFIX']+'1','headers':v['HEADERS'],'retry':sorted(v['TRANSIENT_STATUSES']),'delays':v['RETRY_DELAYS'],'queueProfile':v['QUEUE_RETRY_PROFILE'],'queueFlag':v['QUEUE_PROFILE_FLAG'],'queueSha256':v['QUEUE_BODY_SHA256'],'queueDelays':v['QUEUE_RETRY_DELAYS']}))";
  const value=JSON.parse((await execute('python3',['-I','-B','-c',code])).stdout);assert.equal(value.url,autoPapaSourceUrl(1));assert.deepEqual(value.headers,AUTOPAPA_HEADERS);
  assert.deepEqual(value.retry,[502,503,504]);assert.deepEqual(value.delays,[30,90]);
  assert.equal(value.queueProfile,AUTOPAPA_QUEUE_FULL_RETRY_PROFILE);assert.equal(value.queueFlag,'--retry-profile='+AUTOPAPA_QUEUE_FULL_RETRY_PROFILE);
  assert.equal(value.queueSha256,AUTOPAPA_QUEUE_FULL_RETRY_POLICY.exactBody.sha256);
  assert.deepEqual(value.queueDelays,AUTOPAPA_QUEUE_FULL_RETRY_POLICY.exactBody.delaysMs.map(ms=>ms/1000));
});
test('SSH sends exact new provider Python bytes under existing host pin and deletes its private key before returning',async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'autopapa-provider-ssh-test-'));
  try{
    const root=path.join(directory,'repo'),work=path.join(directory,'work');await fs.mkdir(work);await fs.mkdir(path.join(root,'docs/operations'),{recursive:true});
    await fs.mkdir(path.join(root,'scripts/catalog-next'),{recursive:true});await fs.copyFile('docs/operations/regcloud-staging-known-hosts',path.join(root,'docs/operations/regcloud-staging-known-hosts'));
    const program=await fs.readFile('scripts/catalog-next/georgia-autopapa-provider-host.py');await fs.writeFile(path.join(root,'scripts/catalog-next/georgia-autopapa-provider-host.py'),program);
    const f=child((command,process)=>process.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedRequests:0}})),{program:true});
    const session=await openAutoPapaProviderSsh({root,directory:work,privateKey:'PRIVATE_KEY',spawnImpl:(command,args,settings)=>{
      assert.equal(command,'/usr/bin/ssh');assert.equal(args.at(-2),'root@151.248.113.177');assert.ok(args.includes('StrictHostKeyChecking=yes'));
      assert.ok(args.includes('ClearAllForwardings=yes'));assert.ok(args.includes('ForwardAgent=no'));assert.ok(args.at(-1).includes(hash(program)));
      assert.deepEqual(settings.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});const key=args[args.indexOf('-i')+1];assert.equal(statSync(key).mode&0o777,0o600);
      assert.doesNotMatch(args.at(-1),/--retry-profile/);
      assert.equal(readFileSync(key,'utf8'),'PRIVATE_KEY\n');assert.doesNotMatch(JSON.stringify([args,settings]),/PRIVATE_KEY/);return f.child;
    }});assert.deepEqual(f.inputs[0],program);assert.deepEqual(await fs.readdir(work),[]);await session.close();
    await fs.appendFile(path.join(root,'docs/operations/regcloud-staging-known-hosts'),'changed');
    await assert.rejects(openAutoPapaProviderSsh({root,directory:work,privateKey:'PRIVATE',spawnImpl:()=>assert.fail()}),/host_pin/);
  }finally{await fs.rm(directory,{recursive:true,force:true});}
});

test('session retry profile is immutable and wrapper cannot negotiate a mutable/accessor or unknown profile',async()=>{
 const f=child((command,process)=>process.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedRequests:0}}))),
  session=new GeorgiaAutoPapaProviderSshSession(f.child,{retryProfile:AUTOPAPA_QUEUE_FULL_RETRY_PROFILE});
 assert.deepEqual(Object.getOwnPropertyDescriptor(session,'retryProfile'),{value:AUTOPAPA_QUEUE_FULL_RETRY_PROFILE,writable:false,enumerable:true,configurable:false});
 assert.throws(()=>{session.retryProfile=undefined;},TypeError);assert.throws(()=>Object.defineProperty(session,'retryProfile',{value:undefined}),TypeError);
 f.child.stdout.write(frame({version:2,kind:'georgia-autopapa-provider-host-ready-v2',retryProfile:AUTOPAPA_QUEUE_FULL_RETRY_PROFILE}));
 await session.ready;assert.equal(typeof createAutoPapaProviderRequest(session),'function');await session.close();
 let getterReads=0,calls=0;const fake={call:async()=>calls++};Object.defineProperty(fake,'retryProfile',{get(){getterReads++;return AUTOPAPA_QUEUE_FULL_RETRY_PROFILE;}});
 assert.throws(()=>createAutoPapaProviderRequest(fake),/retry_profile/);assert.equal(getterReads,0);assert.equal(calls,0);
 assert.throws(()=>createAutoPapaProviderRequest({call:async()=>calls++,retryProfile:AUTOPAPA_QUEUE_FULL_RETRY_PROFILE}),/retry_profile/);
 const unknown=child(()=>assert.fail());assert.throws(()=>new GeorgiaAutoPapaProviderSshSession(unknown.child,{retryProfile:'custom'}),/retry_profile/);
});

test('READY must exactly match the selected closed profile before any request frame',async()=>{
 for(const [retryProfile,ready]of [
  [undefined,{version:2,kind:'georgia-autopapa-provider-host-ready-v2',retryProfile:AUTOPAPA_QUEUE_FULL_RETRY_PROFILE}],
  [AUTOPAPA_QUEUE_FULL_RETRY_PROFILE,{version:2,kind:'georgia-autopapa-provider-host-ready-v2'}],
  [AUTOPAPA_QUEUE_FULL_RETRY_PROFILE,{version:2,kind:'georgia-autopapa-provider-host-ready-v2',retryProfile:'custom'}],
  [AUTOPAPA_QUEUE_FULL_RETRY_PROFILE,{version:2,kind:'georgia-autopapa-provider-host-ready-v2',retryProfile:AUTOPAPA_QUEUE_FULL_RETRY_PROFILE,maximumAttempts:99}]]){
   const f=child(()=>assert.fail('no request before a matched READY')),session=new GeorgiaAutoPapaProviderSshSession(f.child,{retryProfile});
   f.child.stdout.write(frame(ready));await assert.rejects(session.ready,/ready/);await session.exited;assert.equal(f.commands.length,0);
  }
});
