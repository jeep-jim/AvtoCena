import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync,statSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {EventEmitter} from 'node:events';
import {Writable,PassThrough} from 'node:stream';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {AUTOPAPA_HEADERS} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {GEORGIA_GALLERY_HOST_CAPTURE_SHA,galleryHostObservationBinding,GeorgiaGalleryHostObservationSession,
  createGalleryHostObservationRequest,openGalleryHostObservationSsh} from '../scripts/catalog-next/georgia-gallery-host-observation-ssh.mjs';

const execute=promisify(execFile),hash=value=>createHash('sha256').update(value).digest('hex');
const targets=['944000','900410','900411','900412'].map(sourceOfferId=>({
  sourceOfferId,offerId:hash('autopapa_georgia_open:'+sourceOfferId).slice(0,24),
  sourceUrl:'https://autopapa.ge/en/usd/chevrolet/trailblazer/'+sourceOfferId,
}));
const binding=galleryHostObservationBinding(targets);
const ready={version:1,kind:'georgia-gallery-host-observation-ready-v1',bindingSha256:hash(JSON.stringify(binding))};
const frame=(row,body=Buffer.alloc(0))=>Buffer.concat([Buffer.from(JSON.stringify(row)+'\n'),body]);
const metadata=(target,body,httpStatus=200)=>({offerId:target.offerId,sourceOfferId:target.sourceOfferId,requestUrl:target.sourceUrl,
  httpStatus,contentType:'text/html',bodyBytes:body.length,bodySha256:hash(body)});
const options=()=>({method:'GET',headers:AUTOPAPA_HEADERS,redirect:'error',credentials:'omit'});
function childFixture(onCommand=()=>{},program=false){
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
async function sessionFixture(onCommand){
  const f=childFixture(onCommand),session=new GeorgiaGalleryHostObservationSession(f.child,binding);
  f.child.stdout.write(frame(ready));await session.ready;return {...f,session};
}

test('four hash-bound saved details preserve exact response bytes and leave no fifth request capability',async()=>{
  const bodies=[Buffer.from([0xff,0,10,13,123,125]),Buffer.from('PRIVATE_403\n'),Buffer.alloc(0),Buffer.from('PRIVATE_404')];
  const statuses=[200,403,302,404];
  const f=await sessionFixture((command,child)=>{
    if(command.method==='close'){
      child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedOfferIds:targets.map(row=>row.offerId)}}));return;
    }
    const index=targets.findIndex(row=>row.offerId===command.params.offerId),body=bodies[index];
    const bytes=frame({id:command.id,ok:true,result:metadata(targets[index],body,statuses[index])},body);
    for(let offset=0;offset<bytes.length;offset+=3)child.stdout.write(bytes.subarray(offset,offset+3));
  });
  const request=createGalleryHostObservationRequest(f.session,targets);
  for(const [index,target]of targets.entries()){
    const response=await request(target.sourceUrl,options());
    assert.equal(response.status,statuses[index]);assert.equal(response.redirected,false);assert.equal(response.url,target.sourceUrl);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),bodies[index]);
  }
  await assert.rejects(request(targets[0].sourceUrl,options()),/already_attempted/);
  await assert.rejects(f.session.call('observe',{offerId:'f'.repeat(24)}),/target/);
  await assert.rejects(f.session.call('publish'),/method/);
  await f.session.close();assert.equal(f.commands.length,5);assert.deepEqual(f.killed,[]);
  assert.deepEqual(f.commands.slice(0,4).map(row=>row.params),targets.map(row=>({offerId:row.offerId})));
});

test('ordinary host failure consumes its one attempt and allows only the remaining bound IDs',async()=>{
  const f=await sessionFixture((command,child)=>{
    if(command.id===1){child.stdout.write(frame({id:1,ok:false,error:'georgia_gallery_observation_host_request_failed'}));return;}
    const target=targets.find(row=>row.offerId===command.params.offerId),body=Buffer.from('other private response');
    child.stdout.write(frame({id:command.id,ok:true,result:metadata(target,body,403)},body));
  });
  const request=createGalleryHostObservationRequest(f.session,targets);
  await assert.rejects(request(targets[0].sourceUrl,options()),/^Error: georgia_gallery_observation_host_request_failed$/);
  await assert.rejects(request(targets[0].sourceUrl,options()),/already_attempted/);
  assert.equal((await request(targets[1].sourceUrl,options())).status,403);
  assert.equal(f.commands.length,2);f.session.abort();
});

test('finite target table denies changed identity, duplicate, missing, additional or foreign URLs',()=>{
  for(const change of [
    rows=>rows.pop(),rows=>rows.push({...targets[0]}),rows=>{rows[1]={...rows[0]};},
    rows=>{rows[0].offerId='a'.repeat(24);},rows=>{rows[0].sourceUrl='https://example.invalid/en/usd/ford/focus/944000';},
    rows=>{rows[0].sourceUrl+='?page=1';},rows=>{rows[0].sourceUrl=rows[0].sourceUrl.replace('https://','https://user:pass@');},
    rows=>{rows[0].headers={cookie:'PRIVATE'};},
  ]){
    const rows=structuredClone(targets);change(rows);assert.throws(()=>galleryHostObservationBinding(rows),/target|identity|url/);
  }
  assert.equal(binding.captureManifestSha256,GEORGIA_GALLERY_HOST_CAPTURE_SHA);
  assert.ok(Object.isFrozen(binding)&&Object.isFrozen(binding.targets)&&binding.targets.every(Object.isFrozen));
});

test('adapter blocks arbitrary URLs, cookies, authorization, redirects, retries and unsupported options before SSH',async()=>{
  let calls=0;const session={call:async()=>{calls++;assert.fail('not permitted');}};
  for(const [url,change]of [
    [targets[0].sourceUrl+'?x=1',{}],['https://example.invalid/detail',{}],[targets[0].sourceUrl.replace('944000','944001'),{}],
    [targets[0].sourceUrl,{method:'POST'}],[targets[0].sourceUrl,{body:'PRIVATE'}],
    [targets[0].sourceUrl,{redirect:'follow'}],[targets[0].sourceUrl,{credentials:'include'}],
    [targets[0].sourceUrl,{headers:{...AUTOPAPA_HEADERS,cookie:'PRIVATE'}}],
    [targets[0].sourceUrl,{headers:{...AUTOPAPA_HEADERS,authorization:'PRIVATE'}}],
    [targets[0].sourceUrl,{cache:'reload'}],[targets[0].sourceUrl,{retries:3}],[targets[0].sourceUrl,{proxy:'PRIVATE'}],
  ])await assert.rejects(createGalleryHostObservationRequest(session,targets)(url,{...options(),...change}),/request_scope/);
  assert.equal(calls,0);
});

test('concurrent requests for the same bound ID consume a single attempt',async()=>{
  let calls=0;const session={call:async(_method,{offerId})=>{
    calls++;const body=Buffer.from('private'),target=targets.find(row=>row.offerId===offerId);
    return {...metadata(target,body,403),body};
  }};
  const request=createGalleryHostObservationRequest(session,targets);
  const results=await Promise.allSettled(Array.from({length:5},()=>request(targets[0].sourceUrl,options())));
  assert.equal(results.filter(row=>row.status==='fulfilled').length,1);
  assert.equal(results.filter(row=>row.status==='rejected').length,4);assert.equal(calls,1);
});

test('corrupt, foreign, private, truncated or extra protocol output cannot escape as a successful observation',async t=>{
  for(const mode of ['id','source','url','digest','status','type','size','extra','truncated','private error'])await t.test(mode,async()=>{
    const f=await sessionFixture((command,child)=>{
      const body=Buffer.from('PRIVATE_BODY'),value=metadata(targets[0],body);
      if(mode==='id')value.offerId=targets[1].offerId;
      if(mode==='source')value.sourceOfferId=targets[1].sourceOfferId;
      if(mode==='url')value.requestUrl=targets[1].sourceUrl;
      if(mode==='digest')value.bodySha256='0'.repeat(64);
      if(mode==='status')value.httpStatus=999;
      if(mode==='type')value.contentType='PRIVATE_CONTENT_TYPE';
      if(mode==='size')value.bodyBytes=4*1024**2+1;
      if(mode==='private error'){child.stdout.write(frame({id:command.id,ok:false,error:'PRIVATE_SSH_FAILURE'}));return;}
      child.stdout.write(frame({id:command.id,ok:true,result:value},mode==='truncated'?body.subarray(0,2):
        mode==='extra'?Buffer.concat([body,Buffer.from('extra')]):body));
      if(mode==='truncated')child.emit('close',1);
    });
    await assert.rejects(f.session.call('observe',{offerId:targets[0].offerId}),error=>{
      assert.match(error.message,/^georgia_gallery_observation_ssh_/);assert.doesNotMatch(error.message,/PRIVATE/);return true;
    });
    assert.ok(f.session.failure);assert.equal(f.commands.length,1);
  });
});

test('wrong ready digest, incorrect close receipt and an aborted request cannot be retried',async()=>{
  const bad=childFixture(),session=new GeorgiaGalleryHostObservationSession(bad.child,binding);
  bad.child.stdout.write(frame({...ready,bindingSha256:'0'.repeat(64)}));await assert.rejects(session.ready,/ready/);
  const f=await sessionFixture((command,child)=>child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedOfferIds:['foreign']}})));
  await assert.rejects(f.session.close(),/close_receipt/);
  const pending=await sessionFixture(()=>{}),controller=new AbortController();
  const call=pending.session.call('observe',{offerId:targets[0].offerId},controller.signal);controller.abort();
  await assert.rejects(call,/cancelled/);assert.equal(pending.commands.length,1);assert.ok(pending.killed.length>=1);
});

test('pinned SSH transfers only reviewed Python and bound public targets in an isolated environment',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-gallery-observation-ssh-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const root=path.join(directory,'repo'),work=path.join(directory,'work');await fs.mkdir(work);
  await fs.mkdir(path.join(root,'docs/operations'),{recursive:true});await fs.mkdir(path.join(root,'scripts/catalog-next'),{recursive:true});
  let known;try{known=await fs.readFile('docs/operations/regcloud-staging-known-hosts');}
  catch(error){if(error.code!=='ENOENT')throw error;known=(await execute('git',['show','HEAD:docs/operations/regcloud-staging-known-hosts'],{encoding:'buffer'})).stdout;}
  await fs.writeFile(path.join(root,'docs/operations/regcloud-staging-known-hosts'),known);
  const program=await fs.readFile('scripts/catalog-next/georgia-gallery-host-observation-host.py'),bound=Buffer.from(JSON.stringify(binding));
  await fs.writeFile(path.join(root,'scripts/catalog-next/georgia-gallery-host-observation-host.py'),program);
  const f=childFixture((command,child)=>child.stdout.write(frame({id:command.id,ok:true,result:{closed:true,attemptedOfferIds:[]}})),true);
  let spawned=0;
  const session=await openGalleryHostObservationSsh({root,directory:work,targets,privateKey:'PRIVATE_SSH_KEY',spawnImpl:(command,args,settings)=>{
    spawned++;assert.equal(command,'/usr/bin/ssh');assert.equal(args.at(-2),'root@151.248.113.177');
    for(const option of ['StrictHostKeyChecking=yes','ForwardAgent=no','ClearAllForwardings=yes','IdentitiesOnly=yes','BatchMode=yes',
      'GlobalKnownHostsFile=/dev/null','UpdateHostKeys=no'])assert.ok(args.includes(option));
    assert.match(args.at(-1),/^\/usr\/bin\/env -i PATH=\/usr\/bin:\/bin \/usr\/bin\/python3 -I -B -c /);
    for(const data of [program,bound]){assert.ok(args.at(-1).includes(hash(data)));assert.ok(args.at(-1).includes('read('+data.length+')'));}
    assert.deepEqual(settings.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});
    assert.doesNotMatch(JSON.stringify([args,settings]),/PRIVATE_SSH_KEY|AWS_|S3_|YC_OBJECT_STORAGE|HTTP_PROXY/);
    const key=args[args.indexOf('-i')+1];assert.equal(statSync(key).mode&0o777,0o600);
    assert.equal(readFileSync(key,'utf8'),'PRIVATE_SSH_KEY\n');return f.child;
  }});
  assert.equal(spawned,1);assert.deepEqual(f.input[0],Buffer.concat([program,bound]));
  assert.deepEqual(await fs.readdir(work),[]);await session.close();
  await t.test('the exact quoted bootstrap starts and closes locally without a source request',async()=>{
    const local=await openGalleryHostObservationSsh({root,directory:work,targets,privateKey:'LOCAL_TEST_KEY',
      spawnImpl:(command,args,settings)=>{
        assert.equal(command,'/usr/bin/ssh');
        // Run only the produced remote command, locally. No SSH is launched;
        // close is the sole RPC, so Python never invokes observe_target.
        return spawn('/bin/sh',['-c',args.at(-1)],settings);
      }});
    assert.equal(local.isReady,true);assert.equal(local.bindingSha256,hash(bound));
    await local.close();assert.deepEqual(local.attempted,[]);assert.equal(local.sequence,1);
    assert.deepEqual(await fs.readdir(work),[]);
  });
  await fs.appendFile(path.join(root,'docs/operations/regcloud-staging-known-hosts'),'changed');
  await assert.rejects(openGalleryHostObservationSsh({root,directory:work,targets,privateKey:'PRIVATE',
    spawnImpl:()=>assert.fail('host pin must stop SSH')}),/host_pin/);
  assert.deepEqual(await fs.readdir(work),[]);
});

test('Python sends the same ordinary source headers and capture binding as the GitHub observation',async()=>{
  const code="import json,runpy;v=runpy.run_path('scripts/catalog-next/georgia-gallery-host-observation-host.py');print(json.dumps({'headers':v['HEADERS'],'capture':v['CAPTURE_SHA'],'maxBody':v['MAX_BODY']}))";
  const {stdout}=await execute('python3',['-I','-B','-c',code]),fixed=JSON.parse(stdout);
  assert.deepEqual(fixed.headers,AUTOPAPA_HEADERS);assert.equal(fixed.capture,GEORGIA_GALLERY_HOST_CAPTURE_SHA);
  assert.equal(fixed.maxBody,4*1024**2);
});
