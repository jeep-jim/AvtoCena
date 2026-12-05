import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync,statSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {EventEmitter} from 'node:events';
import {Writable,PassThrough} from 'node:stream';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {GEORGIA_OBSERVATION_SOURCES} from '../scripts/catalog-next/georgia-source-observation.mjs';
import {GeorgiaObservationSshSession,createGeorgiaSshObservationRequest,openGeorgiaObservationSsh}
  from '../scripts/catalog-next/georgia-source-observation-ssh.mjs';

const execute=promisify(execFile),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const source=GEORGIA_OBSERVATION_SOURCES[0],other=GEORGIA_OBSERVATION_SOURCES[1];
const ready={version:1,kind:'georgia-source-observation-host-ready-v1'};
const frame=(row,body=Buffer.alloc(0))=>Buffer.concat([Buffer.from(JSON.stringify(row)+'\n'),body]);
const metadata=(sourceId,body,httpStatus=200)=>({sourceId,httpStatus,contentType:'text/html',bodyBytes:body.length,bodySha256:hash(body)});
const options=value=>({method:'GET',headers:value.headers,redirect:'manual',credentials:'omit',...(value.cache?{cache:value.cache}:{})});
function childFixture(onCommand=()=>{},program=false) {
  const child=new EventEmitter(),commands=[],input=[],killed=[];let first=true;
  child.stdout=new PassThrough();child.stderr=new PassThrough();
  child.stdin=new Writable({write(chunk,encoding,callback){
    input.push(Buffer.from(chunk));callback();
    queueMicrotask(()=>{
      if(program&&first){first=false;child.stdout.write(frame(ready));return;}
      const command=JSON.parse(chunk);commands.push(command);onCommand(command,child);
    });
  },final(callback){callback();queueMicrotask(()=>child.emit('close',0));}});
  child.kill=signal=>{killed.push(signal);queueMicrotask(()=>child.emit('close',1));};
  return {child,commands,input,killed};
}
async function sessionFixture(onCommand) {
  const f=childFixture(onCommand),session=new GeorgiaObservationSshSession(f.child);
  f.child.stdout.write(frame(ready));await session.ready;return {...f,session};
}

test('binary frames preserve exact private bytes across arbitrary SSH chunks and expose only two source capabilities',async()=>{
  const bodies=[Buffer.from([0xff,0,10,13,123,125]),Buffer.from('PRIVATE_403\n')];
  const f=await sessionFixture((command,child)=>{
    if(command.method==='close'){child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedSources:[source.sourceId,other.sourceId]}}));return;}
    const index=command.params.sourceId===source.sourceId?0:1,body=bodies[index];
    const bytes=frame({id:command.id,ok:true,result:metadata(command.params.sourceId,body,index?403:200)},body);
    for(let offset=0;offset<bytes.length;offset+=3)child.stdout.write(bytes.subarray(offset,offset+3));
  });
  const request=createGeorgiaSshObservationRequest(f.session);
  for(const [index,value]of GEORGIA_OBSERVATION_SOURCES.entries()) {
    const response=await request(value.url,options(value));assert.equal(response.status,index?403:200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),bodies[index]);assert.equal(response.redirected,false);
  }
  await assert.rejects(request(source.url,options(source)),/already_attempted/);
  await assert.rejects(f.session.call('publish'),/method/);
  await f.session.close();assert.equal(f.commands.length,3);assert.deepEqual(f.killed,[]);
});

test('3xx and empty response frames remain first responses and cannot cause another URL request',async()=>{
  const f=await sessionFixture((command,child)=>{
    const body=command.params.sourceId===source.sourceId?Buffer.alloc(0):Buffer.from('PRIVATE_REDIRECT');
    child.stdout.write(frame({id:command.id,ok:true,result:metadata(command.params.sourceId,body,command.id===1?301:302)},body));
  });
  const request=createGeorgiaSshObservationRequest(f.session);
  assert.equal((await request(source.url,options(source))).status,301);
  assert.equal((await request(other.url,options(other))).status,302);
  assert.deepEqual(f.commands.map(row=>row.params),[{sourceId:source.sourceId},{sourceId:other.sourceId}]);f.session.abort();
});

test('ordinary source failure is bounded, consumes its attempt and leaves the other independent source available',async()=>{
  const f=await sessionFixture((command,child)=>{
    if(command.id===1){child.stdout.write(frame({id:command.id,ok:false,error:'georgia_observation_host_request_failed'}));return;}
    const body=Buffer.from('second response');child.stdout.write(frame({id:command.id,ok:true,result:metadata(other.sourceId,body)},body));
  });
  const request=createGeorgiaSshObservationRequest(f.session);
  await assert.rejects(request(source.url,options(source)),/^Error: georgia_observation_host_request_failed$/);
  assert.equal((await request(other.url,options(other))).status,200);
  await assert.rejects(request(source.url,options(source)),/already_attempted/);assert.equal(f.commands.length,2);f.session.abort();
});

test('substituted, corrupt, truncated and oversized frames never return body bytes',async t=>{
  for(const mode of ['source','digest','status','type','size','extra','truncated','private error'])await t.test(mode,async()=>{
    const f=await sessionFixture((command,child)=>{
      const body=Buffer.from('PRIVATE_BODY'),value=metadata(source.sourceId,body);
      if(mode==='source')value.sourceId=other.sourceId;
      if(mode==='digest')value.bodySha256='0'.repeat(64);
      if(mode==='status')value.httpStatus=999;
      if(mode==='type')value.contentType='PRIVATE_CONTENT_TYPE';
      if(mode==='size')value.bodyBytes=33*1024*1024;
      if(mode==='private error'){child.stdout.write(frame({id:command.id,ok:false,error:'PRIVATE_SSH_FAILURE'}));return;}
      child.stdout.write(frame({id:command.id,ok:true,result:value},mode==='truncated'?body.subarray(0,2):
        mode==='extra'?Buffer.concat([body,Buffer.from('extra')]):body));
      if(mode==='truncated')child.emit('close',1);
    });
    await assert.rejects(f.session.call('observe',source.sourceId),error=>{
      assert.match(error.message,/^georgia_observation_ssh_/);assert.doesNotMatch(error.message,/PRIVATE/);return true;
    });
    assert.ok(f.session.failure);assert.equal(f.commands.length,1);
  });
});

test('adapter denies alternate URLs, cookie/auth headers, unsafe request modes and repeated sources before SSH',async()=>{
  let calls=0;const session={call:async()=>{calls++;assert.fail('not permitted');}};
  for(const [url,changes]of[
    [source.url+'?page=2',{}],[source.url,{method:'POST'}],[source.url,{body:'private'}],
    [source.url,{redirect:'follow'}],[source.url,{credentials:'include'}],[source.url,{cache:'reload'}],
    [source.url,{headers:{...source.headers,cookie:'PRIVATE'}}],
    [source.url,{headers:{...source.headers,authorization:'PRIVATE'}}],
  ])await assert.rejects(createGeorgiaSshObservationRequest(session)(url,{...options(source),...changes}),/request_scope|request_headers/);
  assert.equal(calls,0);
});

test('abort terminates an in-flight command without retrying its GET',async()=>{
  const f=await sessionFixture(()=>{}),controller=new AbortController();
  const pending=f.session.call('observe',source.sourceId,controller.signal);controller.abort();
  await assert.rejects(pending,/cancelled/);assert.equal(f.commands.length,1);assert.ok(f.killed.length>=1);
});

test('pinned SSH starts only exact Python bytes in an isolated environment and removes the local key',async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-observation-ssh-test-'));
  try {
    const root=path.join(directory,'repo'),work=path.join(directory,'work');await fs.mkdir(work);
    await fs.mkdir(path.join(root,'docs/operations'),{recursive:true});await fs.mkdir(path.join(root,'scripts/catalog-next'),{recursive:true});
    await fs.copyFile('docs/operations/regcloud-staging-known-hosts',path.join(root,'docs/operations/regcloud-staging-known-hosts'));
    const program=await fs.readFile('scripts/catalog-next/georgia-source-observation-host.py');
    await fs.writeFile(path.join(root,'scripts/catalog-next/georgia-source-observation-host.py'),program);
    const f=childFixture((command,child)=>child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedSources:[]}})),true);
    let spawned=0;
    const session=await openGeorgiaObservationSsh({root,directory:work,privateKey:'PRIVATE_SSH_KEY',spawnImpl:(command,args,settings)=>{
      spawned++;assert.equal(command,'/usr/bin/ssh');assert.equal(args.at(-2),'root@151.248.113.177');
      assert.ok(args.includes('StrictHostKeyChecking=yes'));assert.ok(args.includes('ForwardAgent=no'));
      assert.ok(args.includes('ClearAllForwardings=yes'));assert.ok(args.includes('IdentitiesOnly=yes'));
      assert.match(args.at(-1),/^\/usr\/bin\/env -i PATH=\/usr\/bin:\/bin \/usr\/bin\/python3 -I -B -c /);
      assert.ok(args.at(-1).includes(hash(program)));assert.ok(args.at(-1).includes('read('+program.length+')'));
      assert.deepEqual(settings.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});
      assert.doesNotMatch(JSON.stringify([args,settings]),/PRIVATE_SSH_KEY/);
      const key=args[args.indexOf('-i')+1];assert.equal(statSync(key).mode&0o777,0o600);assert.equal(readFileSync(key,'utf8'),'PRIVATE_SSH_KEY\n');
      return f.child;
    }});
    assert.equal(spawned,1);assert.deepEqual(f.input[0],program);assert.deepEqual(await fs.readdir(work),[]);await session.close();
    await fs.appendFile(path.join(root,'docs/operations/regcloud-staging-known-hosts'),'changed');
    await assert.rejects(openGeorgiaObservationSsh({root,directory:work,privateKey:'PRIVATE',spawnImpl:()=>assert.fail('pin must stop SSH')}),/host_pin/);
    assert.deepEqual(await fs.readdir(work),[]);
  } finally {await fs.rm(directory,{recursive:true,force:true});}
});

test('Python fixed hosts, paths and headers exactly match the accepted observer request descriptors',async()=>{
  const code="import json,runpy;v=runpy.run_path('scripts/catalog-next/georgia-source-observation-host.py');print(json.dumps({'sources':v['SOURCES'],'headers':v['HEADERS']}))";
  const {stdout}=await execute('python3',['-I','-B','-c',code]);const fixed=JSON.parse(stdout);
  for(const value of GEORGIA_OBSERVATION_SOURCES){const url=new URL(value.url);
    assert.deepEqual(fixed.sources[value.sourceId],[url.hostname,url.pathname+url.search]);assert.deepEqual(fixed.headers,value.headers);}
  assert.deepEqual(Object.keys(fixed.sources),GEORGIA_OBSERVATION_SOURCES.map(value=>value.sourceId));
});
