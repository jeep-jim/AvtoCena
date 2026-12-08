import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync,statSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {EventEmitter} from 'node:events';
import {Writable,PassThrough} from 'node:stream';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {AUTOPAPA_HEADERS} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {galleryHostCaptureBinding,GeorgiaGalleryHostCaptureSession,createGalleryHostCaptureRequest,
  openGeorgiaGalleryHostCaptureSsh,galleryHostCaptureQueueResponse} from '../scripts/catalog-next/georgia-gallery-host-capture-ssh.mjs';

const execute=promisify(execFile),hash=value=>createHash('sha256').update(value).digest('hex');
const targets=Array.from({length:17},(_,i)=>{
  const sourceOfferId=String(900410+i);return {sourceOfferId,offerId:hash('autopapa_georgia_open:'+sourceOfferId).slice(0,24),
    sourceUrl:'https://autopapa.ge/en/usd/toyota/prius/'+sourceOfferId};
});
const closeReceipt=attempted=>({closed:true,attemptedRequests:attempted.length,attemptedOfferIdsSha256:hash(JSON.stringify(attempted))});
const options=()=>({method:'GET',headers:AUTOPAPA_HEADERS,redirect:'error',credentials:'omit'});
const frame=(row,body=Buffer.alloc(0))=>Buffer.concat([Buffer.from(JSON.stringify(row)+'\n'),body]);
const metadata=(target,body,httpStatus=200)=>({offerId:target.offerId,sourceOfferId:target.sourceOfferId,requestUrl:target.sourceUrl,
  httpStatus,contentType:'text/html',bodyBytes:body.length,bodySha256:hash(body)});
function fixture(workerIndex=0,onCommand=()=>{},Session=GeorgiaGalleryHostCaptureSession,allTargets=targets){
  const binding=galleryHostCaptureBinding(allTargets,workerIndex),child=new EventEmitter(),commands=[],killed=[];
  child.stdout=new PassThrough();child.stderr=new PassThrough();
  child.stdin=new Writable({write(chunk,_encoding,callback){
    callback();queueMicrotask(()=>{const command=JSON.parse(chunk);commands.push(command);onCommand(command,child);});
  },final(callback){callback();queueMicrotask(()=>child.emit('close',0));}});
  child.kill=signal=>{killed.push(signal);queueMicrotask(()=>child.emit('close',1));};
  const session=new Session(child,binding);
  child.stdout.write(frame({version:1,kind:'georgia-gallery-host-capture-ready-v1',bindingSha256:hash(JSON.stringify(binding))}));
  return {binding,child,session,commands,killed};
}

test('full binding covers all accepted targets without a four-row quota and separates workers by exact index',()=>{
  const tables=Array.from({length:4},(_,worker)=>galleryHostCaptureBinding(targets,worker));
  for(const [worker,value]of tables.entries()){
    assert.equal(value.census,17);assert.equal(value.workers,4);assert.equal(value.workerIndex,worker);
    assert.equal(value.targetBindingsSha256,hash(JSON.stringify(targets)));assert.deepEqual(value.targets,targets);
    assert.deepEqual(value.parent,{generationId:'gen_georgia_47780624586_1',manifestSha256:'017f9130f93045f906c19f486704bf27b7d8332f34c31102a817c93873a07910'});
  }
  for(const worker of [-1,4,1.5,'0'])assert.throws(()=>galleryHostCaptureBinding(targets,worker),/targets/);
  for(const change of [
    rows=>{rows[1]={...rows[0]};},rows=>{rows[0].sourceUrl='https://example.invalid/detail';},
    rows=>{rows[0].offerId='a'.repeat(24);},rows=>{rows[0].sourceUrl+='?x=1';},rows=>{rows[0].headers={cookie:'PRIVATE'};},
  ]){const rows=structuredClone(targets);change(rows);assert.throws(()=>galleryHostCaptureBinding(rows),/target|identity|url/);}
  assert.equal(galleryHostCaptureBinding(targets.slice(0,1)).census,1);
});

test('worker protocol permits only its disjoint saved IDs and preserves exact binary 403/redirect responses',async()=>{
  const owned=targets.filter((_row,i)=>i%4===0),statuses=[200,403,302,404,410];
  const f=fixture(0,(command,child)=>{
    if(command.method==='close'){child.stdout.write(frame({id:command.id,ok:true,result:closeReceipt(owned.map(row=>row.offerId))}));return;}
    const target=owned.find(row=>row.offerId===command.params.offerId),index=owned.indexOf(target),body=Buffer.from([0xff,0,10,index]);
    const bytes=frame({id:command.id,ok:true,result:metadata(target,body,statuses[index])},body);
    for(let offset=0;offset<bytes.length;offset+=3)child.stdout.write(bytes.subarray(offset,offset+3));
  });
  await f.session.ready;
  await assert.rejects(f.session.call('observe',{offerId:targets[1].offerId}),/target/);
  for(const [index,target]of owned.entries()){
    const result=await f.session.call('observe',{offerId:target.offerId});
    assert.equal(result.httpStatus,statuses[index]);assert.deepEqual(result.body,Buffer.from([0xff,0,10,index]));
  }
  await assert.rejects(f.session.call('observe',{offerId:owned[0].offerId}),/already_attempted/);
  await f.session.close();assert.equal(f.commands.length,owned.length+1);assert.deepEqual(f.killed,[]);
});

test('batches of four route the full census to four workers without simultaneous commands on one worker',async()=>{
  const seen=[],active=new Set();let peak=0,requests=0;
  const sessions=Array.from({length:4},(_,worker)=>({call:async(method,{offerId})=>{
    assert.equal(method,'observe');const index=targets.findIndex(row=>row.offerId===offerId);
    assert.equal(index%4,worker);assert.ok(!active.has(worker));active.add(worker);peak=Math.max(peak,active.size);
    await new Promise(resolve=>setImmediate(resolve));active.delete(worker);seen.push(offerId);
    const body=Buffer.from('PRIVATE_RESPONSE');return {...metadata(targets[index],body,200),body};
  }}));
  const request=createGalleryHostCaptureRequest(sessions,targets,{onSourceRequest:()=>requests++});
  for(let offset=0;offset<targets.length;offset+=4){
    const responses=await Promise.all(targets.slice(offset,offset+4).map(row=>request(row.sourceUrl,options())));
    for(const response of responses){const parts=[];for await(const bytes of response.body)parts.push(bytes);
      assert.equal(Buffer.concat(parts).toString(),'PRIVATE_RESPONSE');}
  }
  assert.equal(peak,4);assert.equal(requests,targets.length);assert.equal(new Set(seen).size,targets.length);
  await assert.rejects(request(targets[0].sourceUrl,options()),/already_attempted/);
});

test('foreign URLs, credentials, retry options and redirects cannot issue a host source RPC',async()=>{
  let called=0;const sessions=Array.from({length:4},()=>({call:async()=>{called++;assert.fail();}}));
  for(const [url,patch]of [
    ['https://example.invalid/x',{}],[targets[0].sourceUrl+'?page=2',{}],
    [targets[0].sourceUrl,{method:'POST'}],[targets[0].sourceUrl,{redirect:'follow'}],[targets[0].sourceUrl,{credentials:'include'}],
    [targets[0].sourceUrl,{headers:{...AUTOPAPA_HEADERS,cookie:'PRIVATE'}}],
    [targets[0].sourceUrl,{headers:{...AUTOPAPA_HEADERS,authorization:'PRIVATE'}}],
    [targets[0].sourceUrl,{proxy:'PRIVATE'}],[targets[0].sourceUrl,{retries:4}],[targets[0].sourceUrl,{body:'PRIVATE'}],
  ])await assert.rejects(createGalleryHostCaptureRequest(sessions,targets)(url,{...options(),...patch}),/request_scope/);
  assert.equal(called,0);
});

test('hash-exact queue profile permits at most five attempts, and all other responses consume the target once',async()=>{
  const known='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4';
  assert.equal(galleryHostCaptureQueueResponse({httpStatus:503,contentType:'text/html',bodyBytes:189,bodySha256:known}),true);
  for(const patch of [{httpStatus:403},{httpStatus:429},{contentType:'text/plain'},{bodyBytes:188},{bodySha256:'0'.repeat(64)}])
    assert.equal(galleryHostCaptureQueueResponse({httpStatus:503,contentType:'text/html',bodyBytes:189,bodySha256:known,...patch}),false);
  // Use the same explicit synthetic-body substitution as existing queue-profile
  // tests; no synthetic body is claimed to have the real source hash.
  const synthetic=Buffer.from('OFFLINE QUEUE PROFILE FIXTURE'.padEnd(189,'.'));
  const filename=new URL('../scripts/catalog-next/georgia-gallery-host-capture-ssh.mjs',import.meta.url);
  const source=await fs.readFile(filename,'utf8');assert.equal(source.split(known).length,2);
  const bundled=await build({stdin:{contents:source.replace(known,hash(synthetic)),resolveDir:path.dirname(filename.pathname),sourcefile:filename.pathname},
    bundle:true,platform:'node',format:'esm',write:false});
  const patched=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'));
  const owned=targets[0];let count=0;
  const f=fixture(0,(command,child)=>{
    if(command.method==='close'){child.stdout.write(frame({id:command.id,ok:true,result:closeReceipt(Array.from({length:5},()=>owned.offerId))}));return;}
    count++;child.stdout.write(frame({id:command.id,ok:true,result:metadata(owned,synthetic,503)},synthetic));
  },patched.GeorgiaGalleryHostCaptureSession);
  await f.session.ready;for(let i=0;i<5;i++)assert.equal((await f.session.call('observe',{offerId:owned.offerId})).httpStatus,503);
  await assert.rejects(f.session.call('observe',{offerId:owned.offerId}),/already_attempted/);assert.equal(count,5);await f.session.close();
  for(const status of [403,429,503]){
    let calls=0;const body=Buffer.from('different source body'),sessions=Array.from({length:4},()=>({call:async()=>{
      calls++;return {...metadata(owned,body,status),body};}}));
    const request=createGalleryHostCaptureRequest(sessions,targets);await request(owned.sourceUrl,options());
    await assert.rejects(request(owned.sourceUrl,options()),/already_attempted/);assert.equal(calls,1);
  }
});

test('failure, corrupt body, foreign identity and truncated output cannot authorize another attempt or leak private text',async t=>{
  for(const mode of ['ordinary','private','digest','identity','truncated'])await t.test(mode,async()=>{
    const f=fixture(0,(command,child)=>{
      if(mode==='ordinary'||mode==='private'){child.stdout.write(frame({id:command.id,ok:false,error:mode==='ordinary'?
        'georgia_gallery_capture_host_request_failed':'PRIVATE_EXCEPTION'}));return;}
      const body=Buffer.from('PRIVATE_BODY'),value=metadata(targets[0],body);
      if(mode==='digest')value.bodySha256='0'.repeat(64);if(mode==='identity')value.offerId=targets[4].offerId;
      child.stdout.write(frame({id:command.id,ok:true,result:value},mode==='truncated'?body.subarray(0,1):body));
      if(mode==='truncated')child.emit('close',1);
    });
    await f.session.ready;await assert.rejects(f.session.call('observe',{offerId:targets[0].offerId}),error=>{
      assert.doesNotMatch(error.message,/PRIVATE/);return /^georgia_gallery_capture_/.test(error.message);
    });
    await assert.rejects(f.session.call('observe',{offerId:targets[0].offerId}),/already_attempted|sequence/);
    assert.equal(f.commands.length,1);f.session.abort();
  });
});

test('four exact Python bootstraps start and close locally with no SSH, source GET or storage credentials',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'ga-full-host-capture-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const root=path.join(directory,'repo'),work=path.join(directory,'work');await fs.mkdir(work);
  await fs.mkdir(path.join(root,'docs/operations'),{recursive:true});await fs.mkdir(path.join(root,'scripts/catalog-next'),{recursive:true});
  let known;try{known=await fs.readFile('docs/operations/regcloud-staging-known-hosts');}
  catch(error){if(error.code!=='ENOENT')throw error;known=(await execute('git',['show','HEAD:docs/operations/regcloud-staging-known-hosts'],{encoding:'buffer'})).stdout;}
  await fs.writeFile(path.join(root,'docs/operations/regcloud-staging-known-hosts'),known);
  const program=await fs.readFile('scripts/catalog-next/georgia-gallery-host-capture-host.py');
  await fs.writeFile(path.join(root,'scripts/catalog-next/georgia-gallery-host-capture-host.py'),program);
  let spawned=0,started=0,requests=0;
  const pool=await openGeorgiaGalleryHostCaptureSsh({root,directory:work,targets,privateKey:'PRIVATE_SSH_KEY',
    onSessionStarted:()=>started++,onSourceRequest:()=>requests++,spawnImpl:(command,args,settings)=>{
      assert.equal(command,'/usr/bin/ssh');assert.equal(args.at(-2),'root@151.248.113.177');
      const worker=spawned++,bound=Buffer.from(JSON.stringify(galleryHostCaptureBinding(targets,worker)));
      for(const option of ['StrictHostKeyChecking=yes','ForwardAgent=no','ClearAllForwardings=yes','IdentitiesOnly=yes','BatchMode=yes'])
        assert.ok(args.includes(option));
      assert.deepEqual(settings.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});
      assert.match(args.at(-1),/^\/usr\/bin\/env -i PATH=\/usr\/bin:\/bin \/usr\/bin\/python3 -I -B -c /);
      for(const bytes of [program,bound]){assert.ok(args.at(-1).includes(hash(bytes)));assert.ok(args.at(-1).includes('read('+bytes.length+')'));}
      assert.doesNotMatch(JSON.stringify([args,settings]),/PRIVATE_SSH_KEY|S3_|YC_OBJECT_STORAGE|HTTP_PROXY/);
      const key=args[args.indexOf('-i')+1];assert.equal(statSync(key).mode&0o777,0o600);assert.equal(readFileSync(key,'utf8'),'PRIVATE_SSH_KEY\n');
      return spawn('/bin/sh',['-c',args.at(-1)],settings);
    }});
  assert.equal(spawned,4);assert.equal(started,4);assert.equal(requests,0);
  assert.deepEqual(await pool.close(),{workersSettled:true,transportCloseVerified:true});
  assert.equal(requests,0);assert.deepEqual(await fs.readdir(work),[]);
  await t.test('an aborted source RPC settles all four children before returning an incomplete close result',async()=>{
    let worker=0,observed=0;const exited=new Set();
    const partial=await openGeorgiaGalleryHostCaptureSsh({root,directory:work,targets,privateKey:'OFFLINE_KEY',
      spawnImpl:()=>{
        const index=worker++,child=new EventEmitter();let first=true;
        child.stdout=new PassThrough();child.stderr=new PassThrough();
        const finish=code=>{exited.add(index);child.emit('close',code);};
        child.stdin=new Writable({write(bytes,_encoding,callback){
          callback();queueMicrotask(()=>{
            if(first){first=false;child.stdout.write(frame({version:1,kind:'georgia-gallery-host-capture-ready-v1',
              bindingSha256:hash(JSON.stringify(galleryHostCaptureBinding(targets,index)))}));return;}
            const command=JSON.parse(bytes);
            if(command.method==='observe'){observed++;return;}
            child.stdout.write(frame({id:command.id,ok:true,result:closeReceipt([])}));
          });
        },final(callback){callback();queueMicrotask(()=>finish(0));}});
        child.kill=()=>{queueMicrotask(()=>finish(1));return true;};return child;
      }});
    const abort=new AbortController(),pending=partial.request(targets[0].sourceUrl,{...options(),signal:abort.signal});
    abort.abort();await assert.rejects(pending,/cancelled/);
    const closed=await partial.close();
    assert.deepEqual(closed,{workersSettled:true,transportCloseVerified:false,
      transportCloseErrorCode:'georgia_gallery_capture_ssh_cancelled'});
    assert.equal(observed,1);assert.equal(exited.size,4);assert.equal(await partial.close(),closed);
    assert.deepEqual(await fs.readdir(work),[]);
  });
  await fs.appendFile(path.join(root,'docs/operations/regcloud-staging-known-hosts'),'changed');
  await assert.rejects(openGeorgiaGalleryHostCaptureSsh({root,directory:work,targets,privateKey:'PRIVATE',
    spawnImpl:()=>assert.fail('wrong pin')}),/host_pin/);
});

test('Python headers, fixed parent and four-worker policy match the Node binding exactly',async()=>{
  const code="import json,runpy;v=runpy.run_path('scripts/catalog-next/georgia-gallery-host-capture-host.py');print(json.dumps({'headers':v['HEADERS'],'parent':v['PARENT'],'workers':v['WORKERS']}))";
  const result=JSON.parse((await execute('python3',['-I','-B','-c',code])).stdout);
  assert.deepEqual(result.headers,AUTOPAPA_HEADERS);assert.deepEqual(result.parent,galleryHostCaptureBinding(targets).parent);assert.equal(result.workers,4);
});

test('all 14600 IDs produce four valid compact close receipts below the unchanged 8192-byte header bound',async()=>{
  const census=Array.from({length:14600},(_,i)=>{
    const sourceOfferId=String(920000+i);return {sourceOfferId,offerId:hash('autopapa_georgia_open:'+sourceOfferId).slice(0,24),
      sourceUrl:'https://autopapa.ge/en/usd/toyota/prius/'+sourceOfferId};
  });
  const byId=new Map(census.map(row=>[row.offerId,row]));let allRequests=0;
  for(let worker=0;worker<4;worker++){
    const owned=census.filter((_row,index)=>index%4===worker),attempted=[];
    const f=fixture(worker,(command,child)=>{
      if(command.method==='close'){
        const bytes=frame({id:command.id,ok:true,result:closeReceipt(attempted)});
        assert.ok(bytes.length<8192);child.stdout.write(bytes);return;
      }
      attempted.push(command.params.offerId);
      child.stdout.write(frame({id:command.id,ok:true,result:metadata(byId.get(command.params.offerId),Buffer.alloc(0))}));
    },GeorgiaGalleryHostCaptureSession,census);
    await f.session.ready;
    for(const row of owned)await f.session.call('observe',{offerId:row.offerId});
    await f.session.close();assert.equal(attempted.length,3650);assert.equal(f.commands.length,3651);
    assert.deepEqual(attempted,owned.map(row=>row.offerId));allRequests+=attempted.length;
  }
  assert.equal(allRequests,14600);
});

test('empty shards close exactly; a changed attempt count or ordered-ID digest is rejected',async()=>{
  const empty=fixture(3,(command,child)=>child.stdout.write(frame({id:command.id,ok:true,result:closeReceipt([])})),
    GeorgiaGalleryHostCaptureSession,targets.slice(0,1));
  await empty.session.ready;await empty.session.close();assert.deepEqual(empty.session.attempted,[]);
  for(const patch of [{attemptedRequests:1},{attemptedOfferIdsSha256:'0'.repeat(64)},{attemptedRequests:'0'},{attemptedOfferIds:[]}]){
    const f=fixture(0,(command,child)=>child.stdout.write(frame({id:command.id,ok:true,result:{...closeReceipt([]),...patch}})));
    await f.session.ready;await assert.rejects(f.session.close(),/close_receipt/);
  }
});
