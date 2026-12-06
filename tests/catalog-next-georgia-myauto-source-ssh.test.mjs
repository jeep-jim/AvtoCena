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
import {myAutoSourceUrl,MYAUTO_SOURCE_HEADERS} from '../scripts/catalog-next/georgia-myauto-json.mjs';
import {GeorgiaMyAutoSourceSshSession,createMyAutoSourceRequest,openMyAutoSourceSsh} from '../scripts/catalog-next/georgia-myauto-source-ssh.mjs';
import {collectMyAutoSavedSource,openMyAutoSavedSource} from '../scripts/catalog-next/georgia-myauto-saved-source.mjs';
import {parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {myAutoJson} from './helpers/georgia-myauto-source-fixture.mjs';

const execute=promisify(execFile),hash=value=>createHash('sha256').update(value).digest('hex');
const options={method:'GET',headers:MYAUTO_SOURCE_HEADERS,redirect:'manual',credentials:'omit',cache:'no-store'};
const frame=(row,body=Buffer.alloc(0))=>Buffer.concat([Buffer.from(JSON.stringify(row)+'\n'),body]);
const bodyMetadata=(page,attempt,sequence,body,status=200)=>({sourceId:'myauto_georgia_list',pageNumber:page,attemptNumber:attempt,requestSequence:sequence,
  requestUrl:myAutoSourceUrl(page),httpStatus:status,contentType:'application/json',bodyBytes:body.length,bodySha256:hash(body)});
function child(handler,{program=false}={}){
  const process=new EventEmitter(),commands=[],inputs=[];let first=true;
  process.stdout=new PassThrough();process.stderr=new PassThrough();process.kill=()=>queueMicrotask(()=>process.emit('close',1));
  process.stdin=new Writable({write(bytes,encoding,callback){inputs.push(Buffer.from(bytes));callback();queueMicrotask(()=>{
    if(program&&first){first=false;process.stdout.write(frame({version:2,kind:'georgia-myauto-source-host-ready-v2'}));return;}
    const command=JSON.parse(bytes);commands.push(command);handler(command,process);
  });},final(callback){callback();queueMicrotask(()=>process.emit('close',0));}});
  return {child:process,commands,inputs};
}
async function fixture(specs){let attempted=0;const f=child((command,process)=>{
  if(command.method==='close'){process.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedRequests:attempted}}));return;}
  attempted++;const spec=specs[attempted-1];assert(spec,'no unexpected host request');
  if(spec.failed){process.stdout.write(frame({id:command.id,ok:false,error:'georgia_myauto_source_host_request_failed'}));return;}
  const bytes=Buffer.from(spec.body);process.stdout.write(frame({id:command.id,ok:true,result:bodyMetadata(command.params.pageNumber,command.params.attemptNumber,attempted,bytes,spec.status??200)},bytes));
  }),session=new GeorgiaMyAutoSourceSshSession(f.child);f.child.stdout.write(frame({version:2,kind:'georgia-myauto-source-host-ready-v2'}));await session.ready;
  return {...f,session};
}
test('retry request preserves all raw bytes and digest-binds exact attempts before advancing the source page',async()=>{
  const f=await fixture([{status:503,body:Buffer.from([255,0,10])},{status:200,body:'FIRST_PAGE'},{status:200,body:'SECOND_PAGE'}]),request=createMyAutoSourceRequest(f.session);
  for(const page of [1,1,2])await request(myAutoSourceUrl(page),options);
  const first=bodyMetadata(1,1,1,Buffer.from([255,0,10]),503),second=bodyMetadata(1,2,2,Buffer.from('FIRST_PAGE'));
  assert.deepEqual(f.commands[1].params,{pageNumber:1,attemptNumber:2,requestSequence:2,previousBodySha256:first.bodySha256,previousMetadataSha256:hash(JSON.stringify(first)+'\n')});
  assert.deepEqual(f.commands[2].params,{pageNumber:2,attemptNumber:1,requestSequence:3,previousBodySha256:second.bodySha256,previousMetadataSha256:hash(JSON.stringify(second)+'\n')});
  await f.session.close();assert.equal(f.commands.length,4);assert.doesNotMatch(JSON.stringify(f.commands),/FIRST_PAGE|SECOND_PAGE|https:/);
});
test('real v2 collector, binary SSH adapter, private readback and retry replay compose in one physical child root',async()=>{
  const f=await fixture([{status:503,body:'temporary source problem'},{body:myAutoJson({page:1})},{body:myAutoJson({page:2})}]);
  const identity={runId:'982',attempt:'1',revision:'b'.repeat(40)},root=parserProviderSourceRoot('georgia',identity,'myauto_georgia_list'),objects=new Map();let tick=Date.parse('2026-12-05T22:00:00.000Z');
  const storage={root,assertPrivateBucket:async()=>true,read:async key=>objects.get(key)??null,create:async(key,bytes)=>{assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}};
  const transport=createMyAutoSourceRequest(f.session),request=async(url,options)=>{if(f.commands.length)assert.ok(objects.has(root+'response-receipts/myauto-list/'+f.commands.length+'.json'));return transport(url,options);};
  const saved=await collectMyAutoSavedSource({identity,storage,assertAuthority:async()=>true,request,now:()=>new Date(tick++).toISOString(),pause:async ms=>{tick+=ms;}});
  assert.equal(saved.providers[1].pageCount,2);assert.equal(saved.providers[1].paginationProof.requestCount,3);assert.equal(objects.size,8);
  const reopened=await openMyAutoSavedSource({identity,storage,expectedCollectionSha256:saved.collection.sha256}),pages=[];for await(const page of reopened.pages)pages.push(page);
  assert.deepEqual(pages.map(page=>[page.pageNumber,page.sourcePageNumber]),[[2,1],[3,2]]);assert.equal(f.commands.length,3);await f.session.close();
});
test('caller cannot introduce another endpoint, year, headers or retry a refused response',async()=>{
  let calls=0;for(const [url,changes] of [[myAutoSourceUrl(2),{}],[myAutoSourceUrl(1).replace('2015','2020'),{}],['https://myauto.ge/en/main',{}],
    [myAutoSourceUrl(1),{redirect:'follow'}],[myAutoSourceUrl(1),{credentials:'include'}],[myAutoSourceUrl(1),{headers:{...MYAUTO_SOURCE_HEADERS,cookie:'PRIVATE'}}]]){
    await assert.rejects(createMyAutoSourceRequest({call:async()=>{calls++;assert.fail();}})(url,{...options,...changes}),/request_scope|request_headers/);
  }assert.equal(calls,0);
  for(const spec of [{status:301,body:'redirect'},{status:403,body:'forbidden'},{status:429,body:'rate limit'},{status:500,body:'server error'},{failed:true}]){
    const f=await fixture([spec]),request=createMyAutoSourceRequest(f.session);if(spec.failed)await assert.rejects(request(myAutoSourceUrl(1),options),/request_failed/);else await request(myAutoSourceUrl(1),options);
    await assert.rejects(request(myAutoSourceUrl(1),options),/retry_scope|source_failed/);assert.equal(f.commands.length,1);await f.session.close();
  }
});
test('three transient responses exhaust retry scope; a fourth command is never sent',async()=>{
  const f=await fixture(Array.from({length:3},()=>({status:503,body:'unavailable'}))),request=createMyAutoSourceRequest(f.session);
  for(let index=0;index<3;index++)await request(myAutoSourceUrl(1),options);
  await assert.rejects(request(myAutoSourceUrl(1),options),/retry_scope/);assert.equal(f.commands.length,3);await f.session.close();
});
test('wrong sequence/attempt, altered body, unknown errors, trailing and truncated frames expose no bytes',async()=>{
  for(const mode of ['page','attempt','sequence','digest','url','extra','truncated','private_error']){
    const f=child((command,process)=>{
      if(mode==='private_error'){process.stdout.write(frame({id:command.id,ok:false,error:'PRIVATE_ERROR'}));return;}
      const body=Buffer.from('PRIVATE_RAW'),row=bodyMetadata(1,1,1,body);if(mode==='page')row.pageNumber=2;if(mode==='attempt')row.attemptNumber=2;
      if(mode==='sequence')row.requestSequence=2;if(mode==='digest')row.bodySha256='0'.repeat(64);if(mode==='url')row.requestUrl='https://evil.invalid';
      process.stdout.write(frame({id:command.id,ok:true,result:row},mode==='extra'?Buffer.concat([body,Buffer.from('x')]):mode==='truncated'?body.subarray(0,2):body));
      if(mode==='truncated')process.emit('close',1);
    }),session=new GeorgiaMyAutoSourceSshSession(f.child);f.child.stdout.write(frame({version:2,kind:'georgia-myauto-source-host-ready-v2'}));await session.ready;
    await assert.rejects(createMyAutoSourceRequest(session)(myAutoSourceUrl(1),options),error=>{assert.match(error.message,/^georgia_myauto_source_ssh_/);assert.doesNotMatch(error.message,/PRIVATE_/);return true;});
    assert.equal(f.commands.length,1);
  }
});
test('Python and JS share the fixed public2015 URL, header and retry policy',async()=>{
  const code="import runpy,json;v=runpy.run_path('scripts/catalog-next/georgia-myauto-source-host.py');print(json.dumps({'url':'https://'+v['HOST']+v['QUERY_PREFIX']+'1','headers':v['HEADERS'],'retry':sorted(v['TRANSIENT_STATUSES']),'delays':v['RETRY_DELAYS']}))";
  const value=JSON.parse((await execute('python3',['-I','-B','-c',code])).stdout);assert.equal(value.url,myAutoSourceUrl(1));assert.deepEqual(value.headers,MYAUTO_SOURCE_HEADERS);
  assert.deepEqual(value.retry,[502,503,504]);assert.deepEqual(value.delays,[30,90]);
});
test('SSH sends exact new provider Python bytes under existing host pin and deletes its private key before returning',async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'myauto-source-ssh-test-'));
  try{
    const root=path.join(directory,'repo'),work=path.join(directory,'work');await fs.mkdir(work);await fs.mkdir(path.join(root,'docs/operations'),{recursive:true});
    await fs.mkdir(path.join(root,'scripts/catalog-next'),{recursive:true});await fs.copyFile('docs/operations/regcloud-staging-known-hosts',path.join(root,'docs/operations/regcloud-staging-known-hosts'));
    const program=await fs.readFile('scripts/catalog-next/georgia-myauto-source-host.py');await fs.writeFile(path.join(root,'scripts/catalog-next/georgia-myauto-source-host.py'),program);
    const f=child((command,process)=>process.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedRequests:0}})),{program:true});
    const session=await openMyAutoSourceSsh({root,directory:work,privateKey:'PRIVATE_KEY',spawnImpl:(command,args,settings)=>{
      assert.equal(command,'/usr/bin/ssh');assert.equal(args.at(-2),'root@151.248.113.177');assert.ok(args.includes('StrictHostKeyChecking=yes'));
      assert.ok(args.includes('ClearAllForwardings=yes'));assert.ok(args.includes('ForwardAgent=no'));assert.ok(args.at(-1).includes(hash(program)));
      assert.deepEqual(settings.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});const key=args[args.indexOf('-i')+1];assert.equal(statSync(key).mode&0o777,0o600);
      assert.equal(readFileSync(key,'utf8'),'PRIVATE_KEY\n');assert.doesNotMatch(JSON.stringify([args,settings]),/PRIVATE_KEY/);return f.child;
    }});assert.deepEqual(f.inputs[0],program);assert.deepEqual(await fs.readdir(work),[]);await session.close();
    await fs.appendFile(path.join(root,'docs/operations/regcloud-staging-known-hosts'),'changed');
    await assert.rejects(openMyAutoSourceSsh({root,directory:work,privateKey:'PRIVATE',spawnImpl:()=>assert.fail()}),/host_pin/);
  }finally{await fs.rm(directory,{recursive:true,force:true});}
});
