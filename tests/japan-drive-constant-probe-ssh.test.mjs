import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {EventEmitter} from 'node:events';
import {Writable,PassThrough} from 'node:stream';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {PROFILE,prepareFixedProbeRuntime} from '../scripts/catalog-next/japan-drive-constant-probe-package.mjs';
import {openFixedProbeSsh,fixedProbeRemoteCommand,boundFixedHostReport,boundFixedProbeReport} from '../scripts/catalog-next/japan-drive-constant-probe.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const native=process.env.JAPAN_CONSTANT_PROBE_TEST_RUNTIME;
assert(native,'JAPAN_CONSTANT_PROBE_TEST_RUNTIME must name the exact native checkout');
const prepared=await prepareFixedProbeRuntime(native),program=prepared.program;
const controller=process.env.JAPAN_CONSTANT_PROBE_CONTROLLER_ROOT||root;
const host=fs.readFileSync(path.join(root,'scripts/catalog-next/japan-drive-constant-probe-host-contract.py'));
const hash=value=>createHash('sha256').update(value).digest('hex');
function report(){return {version:1,kind:'japan-drive-constant-capability-host-v1',completed:false,passed:false,errorCode:'runtime_binding',
 runtimeSha:PROFILE.acceptedServingRuntime,imageId:PROFILE.acceptedServingImage,acceptedReceiptSha256:PROFILE.acceptedReceiptSha256,
 querySha256:PROFILE.querySha256,programSha256:hash(program),peerSource:'sshd-SSH_CONNECTION',peerExported:false,
 knownRefusalScope:PROFILE.knownRefusalScope,knownRefusedUntilMs:PROFILE.knownRefusedUntilMs,lockAcquired:true,
 bindingVerifiedBefore:false,bindingVerifiedAfter:false,containerIdentitySha256:null,ingressSha256:null,nodeStarted:false,nodeExited:false,
 providerRequests:0,usageWritesMayHaveOccurred:false,runtime:null,hostReads:{ingress:1,containerProjection:1,health:0},
 hostFileWrites:0,leaseOperations:0,publicationOperations:0};}
function fixture(change={}){
 const calls=[],frames=[],payloads=[];let child;
 const spawnImpl=(binary,args,options)=>{
  calls.push({binary,args,options});child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();
  let initial=true;
  child.stdin=new Writable({write(chunk,encoding,callback){
   payloads.push(Buffer.from(chunk));
   if(initial){initial=false;assert.equal(chunk.length,host.length+program.length);
    queueMicrotask(()=>child.stdout.write(JSON.stringify({version:1,kind:'japan-drive-constant-capability-ready-v1',
     programSha256:change.badReady?'0'.repeat(64):hash(program),executionEnabled:PROFILE.executionEnabled})+'\n'));
   }else{
    const frame=JSON.parse(chunk.toString());frames.push(frame);
    if(change.interrupt&&frame.id===1){queueMicrotask(()=>child.emit('close',1));callback();return;}
    const value=frame.id===1?report():{closed:true,providerRequests:0};if(change.privateOutput&&frame.id===1)value.private='SYNTHETIC_PRIVATE';
    queueMicrotask(()=>child.stdout.write(JSON.stringify({id:frame.id,ok:true,result:value})+'\n'));
   }
   callback();
  },final(callback){callback();queueMicrotask(()=>child.emit('close',0));}});
  child.kill=()=>{child.killed=true;queueMicrotask(()=>child.emit('close',1));};
  return child;
 };
 return {spawnImpl,calls,frames,payloads,get child(){return child;}};
}

test('remote bootstrap preserves sshd peer before env clearing and binds both streamed programs',()=>{
 const command=fixedProbeRemoteCommand(host,program);
 assert(command.startsWith('/usr/bin/env -i PATH=/usr/bin:/bin SSH_CONNECTION="$SSH_CONNECTION" '));
 assert(command.includes('os.environ.pop("SSH_CONNECTION","")'));assert(command.includes(hash(host)));assert(command.includes(hash(program)));
 assert(!/AJES_DIAG_IP|callerIp|select count|8\.8\.8\.8|PRIVATE_KEY/.test(command));
});
test('one pinned SSH session has fixed frames, a temporary private key and no inherited secrets or proxy settings',async()=>{
 const f=fixture(),session=await openFixedProbeSsh({controllerRoot:controller,program,privateKey:'SYNTHETIC_KEY',spawnImpl:f.spawnImpl});
 assert.equal(f.calls.length,1);const call=f.calls[0];assert.equal(call.binary,'/usr/bin/ssh');
 assert.deepEqual(call.options.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});
 for(const value of ['StrictHostKeyChecking=yes','ForwardAgent=no','ControlMaster=no','ProxyCommand=none','ProxyJump=none','ClearAllForwardings=yes'])assert(call.args.includes(value));
 assert(!call.args.some(value=>value.startsWith('SetEnv=')||value.startsWith('SendEnv=')));
 assert(!fs.existsSync(call.args[call.args.indexOf('-i')+1]));
 assert.deepEqual(await session.call('japan_drive_constant_capability_v1'),report());await session.close();
 assert.deepEqual(f.frames,[{version:1,id:1,method:'japan_drive_constant_capability_v1',params:{}},{version:1,id:2,method:'close',params:{}}]);
 assert.equal(f.calls.length,1);
});
test('wrong ready binding refuses before an attempt frame, with no reconnect',async()=>{
 const f=fixture({badReady:true});
 await assert.rejects(openFixedProbeSsh({controllerRoot:controller,program,privateKey:'SYNTHETIC_KEY',spawnImpl:f.spawnImpl}));
 assert.equal(f.frames.length,0);assert.equal(f.calls.length,1);assert(f.child.killed);
});
test('private or unexpected remote output aborts without echo or recovery request',async()=>{
 const f=fixture({privateOutput:true}),session=await openFixedProbeSsh({controllerRoot:controller,program,privateKey:'SYNTHETIC_KEY',spawnImpl:f.spawnImpl});
 await assert.rejects(session.call('japan_drive_constant_capability_v1'),error=>!String(error).includes('PRIVATE'));
 assert.equal(f.frames.length,1);assert(f.child.killed);assert.equal(f.calls.length,1);
});
test('interrupted SSH after the attempt frame keeps an unknown provider outcome and does not reconnect',async()=>{
 const f=fixture({interrupt:true}),session=await openFixedProbeSsh({controllerRoot:controller,program,privateKey:'SYNTHETIC_KEY',spawnImpl:f.spawnImpl});
 await assert.rejects(session.call('japan_drive_constant_capability_v1'));
 assert.equal(session.attemptSent,true);assert.equal(session.lastProviderRequests,null);
 assert.equal(f.frames.length,1);assert.equal(f.calls.length,1);assert(f.child.killed);
});
test('host metadata cannot claim success or zero usage after an unproved execution',()=>{
 boundFixedHostReport(report(),hash(program));
 for(const mutate of [r=>{r.raw='PRIVATE';},r=>{r.runtimeSha='0'.repeat(40);},r=>{r.completed=true;},r=>{r.nodeStarted=true;},
  r=>{r.peerSource='runner';},r=>{r.providerRequests=2;},r=>{r.hostReads.cache=1;}]){
  const value=report();mutate(value);assert.throws(()=>boundFixedHostReport(value,hash(program)));
 }
});
test('outer metadata requires its concrete host outcome and never accepts arbitrary error text',()=>{
 const value={version:1,kind:'japan-drive-constant-capability-diagnostic-v1',status:'refused',completed:false,passed:false,
  errorCode:'host_refused',startedAt:'2026-12-09T12:00:00.000Z',finishedAt:'2026-12-09T12:00:01.000Z',sourceVerified:true,
  invocation:{version:1,event:'push',sourceSha:'a'.repeat(40),approvedSourceSha:'b'.repeat(40),markerPath:'.github/market-runs/japan-drive-constant-probe.json'},
  sourceAudit:prepared.audit,executionEnabled:PROFILE.executionEnabled,acceptedBindingHistorical:true,installedRuntimeClaimed:false,
  host:report(),providerRequests:0,usageWritesMayHaveOccurred:false,sourceCacheReads:0,physicalTableReferences:0};
 boundFixedProbeReport(value);
 for(const mutate of [r=>{r.errorCode='PRIVATE';},r=>{r.providerRequests=1;},r=>{r.installedRuntimeClaimed=true;},
  r=>{r.host.runtime={raw:'PRIVATE'};},r=>{r.peer='8.8.8.8';},r=>{r.sourceAudit.private='PRIVATE';},r=>{r.invocation.extra='PRIVATE';}]){
  const changed=structuredClone(value);mutate(changed);assert.throws(()=>boundFixedProbeReport(changed));
 }
});
