import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {spawn} from 'node:child_process';
import {setImmediate as turn} from 'node:timers/promises';
import {GeorgiaCompleteHostSession,runGeorgiaHostSsh,georgiaHostBootstrap} from '../scripts/catalog-next/georgia-complete-source-host-ssh.mjs';
import {hashGeorgiaHostFile} from '../scripts/catalog-next/georgia-complete-source-host-package.mjs';
import {georgiaHostHash as hash,GEORGIA_HOST_CYCLE_PROFILE as CYCLE} from '../scripts/catalog-next/georgia-complete-source-host-contract.mjs';
import {syntheticHostBinding,syntheticAutoPapaHostBinding,syntheticAutoPapaCycleBinding,bindingDigest} from './helpers/georgia-host-source-fixture.mjs';

function fixture({guard,binding=syntheticHostBinding()}={}){
 const sealed={binding,packageSha256:bindingDigest(binding)},commands=[];let closed=false,exit=1;
 const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();
 child.stdin=new Writable({write(bytes,_encoding,callback){commands.push(JSON.parse(bytes));callback();},
  final(callback){callback();queueMicrotask(()=>{if(!closed){closed=true;child.emit('close',exit);}});}});
 child.kill=()=>{if(!closed){closed=true;queueMicrotask(()=>child.emit('close',1));}};
 const session=new GeorgiaCompleteHostSession({child,sealed,assertNativeAuthority:guard??(async()=>binding.invocation)});
 const emit=row=>child.stdout.write(JSON.stringify(row)+'\n');
 const ready=async()=>{emit({kind:'ready',packageSha256:sealed.packageSha256,nodeVersion:binding.nodeVersion,
  nodeSha256:binding.files[0].sha256,bundleSha256:binding.files[1].sha256});await session.ready;};
 const request=(sequence=1)=>({kind:'authorize',sequence,nonce:String(sequence).repeat(64),sourceId:null,identity:binding.identity,packageSha256:sealed.packageSha256});
 const finish=()=>{exit=0;emit({kind:'result',value:{identity:binding.identity,packageSha256:sealed.packageSha256,passed:true},
  packageSha256:sealed.packageSha256,cleanup:{workerExited:true,descendantsReaped:true,temporaryDirectoryRemoved:true}});};
 return {binding,sealed,commands,child,session,emit,ready,request,finish};
}
test('one-use host requests cause a fresh native check and exact ACK, and success waits for actual cleanup and process exit',async()=>{
 let checks=0;const f=fixture({guard:async()=>{checks++;return f.binding.invocation;}});await f.ready();
 await f.session.start({accessKeyId:'offline',secretAccessKey:'PRIVATE'},10000);
 f.emit(f.request());await turn();await f.session.queue;
 const ack=f.commands.find(row=>row.kind==='authority');assert.equal(checks,2);assert.equal(ack.nonce,f.request().nonce);
 assert.equal(new Date(ack.checkedAt).toISOString(),ack.checkedAt);
 assert.equal(ack.allowed,true);assert.deepEqual(ack.identity,f.binding.identity);assert.equal(f.commands[1].kind,'liveness');
 f.finish();const result=await f.session.finished;assert.equal(result.nativeChecks,1);assert.equal(result.cleanup.descendantsReaped,true);
 assert.equal(f.session.exitedCode,0);
});
test('wrong package or reused nonce cannot request another native authorization',async t=>{
 for(const kind of ['package','nonce'])await t.test(kind,async()=>{
  const f=fixture();await f.ready();await f.session.start({accessKeyId:'offline',secretAccessKey:'PRIVATE'},10000);
  if(kind==='nonce'){f.emit(f.request());await turn();await f.session.queue;}
  const row=f.request(kind==='nonce'?2:1);if(kind==='nonce')row.nonce=f.request().nonce;else row.packageSha256='f'.repeat(64);
  f.emit(row);await assert.rejects(f.session.finished,/ssh_authority_request/);
  assert.equal(f.commands.filter(row=>row.kind==='authority').length,kind==='nonce'?1:0);
 });
});
test('native verifier failure ends the foreground channel and sends no granting ACK',async()=>{
 let calls=0;const f=fixture({guard:async()=>{if(++calls>1)throw Error('readonly_invocation_head_mismatch');return f.binding.invocation;}});
 await f.ready();await f.session.start({accessKeyId:'offline',secretAccessKey:'PRIVATE'},10000);f.emit(f.request());
 await assert.rejects(f.session.finished,/readonly_invocation_head_mismatch/);
 assert.equal(f.commands.some(row=>row.kind==='authority'),false);
});
test('cancellation and remote EOF unblock a pending native verifier without issuing a late ACK',async t=>{
 for(const mode of ['cancel','eof'])await t.test(mode,async()=>{
  let calls=0;const f=fixture({guard:async()=>++calls===1?f.binding.invocation:new Promise(()=>{})});
  await f.ready();await f.session.start({accessKeyId:'offline',secretAccessKey:'PRIVATE'},10000);
  f.emit(f.request());await turn();assert.equal(f.session.nativeWaiting,true);
  if(mode==='cancel')f.session.fail(Error('georgia_host_source_cancelled'));else f.child.kill();
  await assert.rejects(f.session.finished,/cancelled|ssh_closed/);
  assert.equal(f.commands.some(row=>row.kind==='authority'),false);assert.equal(f.session.nativeWaiting,false);
 });
});
test('unconfirmed descendant cleanup cannot produce transport success',async()=>{
 const f=fixture();await f.ready();await f.session.start({accessKeyId:'offline',secretAccessKey:'PRIVATE'},10000);
 f.emit({kind:'result',value:{identity:f.binding.identity,packageSha256:f.sealed.packageSha256,passed:true},packageSha256:f.sealed.packageSha256,
  cleanup:{workerExited:true,descendantsReaped:false,temporaryDirectoryRemoved:true}});
 await assert.rejects(f.session.finished,/ssh_result/);
});

async function transportFixture(t,worker,{autopapa=false,autopapaCycle=false}={}){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-host-protocol-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const binding=autopapaCycle?syntheticAutoPapaCycleBinding():autopapa?syntheticAutoPapaHostBinding():syntheticHostBinding(),root=process.cwd(),node=await fs.realpath(process.execPath),paths=[node];
 binding.files[0]={name:'node',...await hashGeorgiaHostFile(node,192*1024*1024)};
 for(const [index,body]of [Buffer.from(worker),Buffer.from('# synthetic transport fixture\n'),Buffer.from('# synthetic transport fixture\n')].slice(0,binding.files.length-1).entries()){
  const name=binding.files[index+1].name,filename=path.join(directory,name);await fs.writeFile(filename,body,{mode:0o400});paths.push(filename);
  binding.files[index+1]={name,bytes:body.length,sha256:hash(body)};
 }
 const supervisor=await fs.readFile(path.join(root,'scripts/catalog-next/georgia-complete-source-host.py'));
 const sealed={binding,packageSha256:bindingDigest(binding),paths,supervisor,supervisorSha256:hash(supervisor)};
 const spawnImpl=(command,args,options)=>{
  assert.equal(command,'/usr/bin/ssh');assert.equal(args.at(-2),'root@151.248.113.177');assert.ok(args.includes('StrictHostKeyChecking=yes'));
  const bootstrap=georgiaHostBootstrap(supervisor);
  return spawn('/usr/bin/python3',['-I','-B','-c',bootstrap],options);
 };
 return {root,directory,sealed,spawnImpl,privateKey:'EXPLICIT_OFFLINE_KEY',credentials:{accessKeyId:'offline',secretAccessKey:'EXPLICIT_PRIVATE_TEST_SECRET'},
  assertNativeAuthority:async()=>binding.invocation,budgetMs:10000};
}

test('a checked supervisor failure is not replaced by a later broken stdin write',async t=>{
 const f=await transportFixture(t,'// This transport fixture never starts a worker.\n');
 const spawnImpl=()=>{
  const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();let closed=false;
  const close=()=>{if(!closed){closed=true;child.emit('close',1);}};
  child.kill=()=>{queueMicrotask(close);};
  child.stdin=new Writable({write(_bytes,_encoding,callback){
   child.stdout.write(JSON.stringify({kind:'failure',error:'georgia_host_source_bootstrap_timeout',
    packageSha256:f.sealed.packageSha256,cleanup:{workerExited:true,descendantsReaped:true,temporaryDirectoryRemoved:true}})+'\n');
   // stdout records the primary failure before SSH's pending upload reports
   // EPIPE. Neither raw transport text nor the synthetic key may escape.
   setImmediate(()=>{callback(Object.assign(Error('PRIVATE_TRANSPORT_TEXT'),{code:'EPIPE'}));setImmediate(close);});
  }});
  return child;
 };
 await assert.rejects(runGeorgiaHostSsh({...f,spawnImpl}),error=>{
  assert.equal(error.message,'georgia_host_source_bootstrap_timeout');
  assert.doesNotMatch(String(error),/PRIVATE_TRANSPORT_TEXT|EXPLICIT_OFFLINE_KEY|EXPLICIT_PRIVATE_TEST_SECRET/);return true;
 });
 await assert.rejects(fs.stat(path.join(f.directory,'source-host-ssh-key')),{code:'ENOENT'});
});

test('actual pinned Node + actual Python supervisor complete the offline binary bootstrap and fresh nonce protocol without network',async t=>{
 // The substitute bundle deliberately has no source/storage network code. The
 // real supervisor, Node binary, SSH protocol, nonce gate and cleanup execute.
 const worker="import readline from 'node:readline';let start;const input=readline.createInterface({input:process.stdin});input.on('line',line=>{const row=JSON.parse(line);if(!start){start=row;process.stdout.write(JSON.stringify({kind:'authorize',sequence:1,nonce:'a'.repeat(64),sourceId:null,identity:start.binding.identity,packageSha256:start.packageSha256})+'\\n');}else{if(row.kind!=='authority'||row.nonce!=='a'.repeat(64)||!row.allowed)process.exit(2);process.stdout.write(JSON.stringify({kind:'worker_result',value:{identity:start.binding.identity,packageSha256:start.packageSha256,passed:true}})+'\\n',()=>process.exit(0));}});";
 const f=await transportFixture(t,worker);const result=await runGeorgiaHostSsh(f);
 assert.equal(result.value.passed,true);assert.equal(result.nativeChecks,1);
 assert.deepEqual(result.cleanup,{workerExited:true,descendantsReaped:true,temporaryDirectoryRemoved:true});
 await assert.rejects(fs.stat(path.join(f.directory,'source-host-ssh-key')),{code:'ENOENT'});
});

test('AutoPapa actual three-file supervisor bootstrap has no MyAuto program and grants only its bound fresh nonce',async t=>{
 const worker="import fs from 'node:fs';import readline from 'node:readline';let start;const input=readline.createInterface({input:process.stdin});input.on('line',line=>{const row=JSON.parse(line);if(!start){start=row;if(start.binding.files.length!==3||fs.existsSync('myauto.py')||start.cycleLease)process.exit(2);process.stdout.write(JSON.stringify({kind:'authorize',sequence:1,nonce:'a'.repeat(64),sourceId:'autopapa_georgia_open',identity:start.binding.identity,packageSha256:start.packageSha256})+'\\n');}else{if(row.kind!=='authority'||!row.allowed)process.exit(2);process.stdout.write(JSON.stringify({kind:'worker_result',value:{identity:start.binding.identity,packageSha256:start.packageSha256,passed:true}})+'\\n',()=>process.exit(0));}});";
 const f=await transportFixture(t,worker,{autopapa:true}),result=await runGeorgiaHostSsh(f);
 assert.equal(result.nativeChecks,1);assert.equal(result.value.passed,true);assert.equal(result.cleanup.descendantsReaped,true);
 assert.equal(result.cleanup.temporaryDirectoryRemoved,true);
});

test('AutoPapa source and cycle SSH authority frame reject a forged MyAuto source before any native granting callback',async t=>{
 for(const cycle of [false,true])await t.test(cycle?'cycle':'source',async()=>{
 let checks=0;const binding=cycle?syntheticAutoPapaCycleBinding():syntheticAutoPapaHostBinding(),f=fixture({binding,guard:async()=>{checks++;return binding.invocation;}});
 await f.ready();await f.session.start({accessKeyId:'offline',secretAccessKey:'PRIVATE'},10000,
  cycle?{owner:binding.identity,epoch:7,nonce:'fa'.repeat(16)}:undefined);
 f.emit({...f.request(),sourceId:'myauto_georgia_list'});await assert.rejects(f.session.finished,/ssh_authority_request/);
 assert.equal(checks,1);assert.equal(f.commands.some(row=>row.kind==='authority'),false);
 });
});

test('actual AutoPapa cycle supervisor receives the private lease with only its three executable files and nonce scope',async t=>{
 const worker="import fs from 'node:fs';import readline from 'node:readline';let start;const input=readline.createInterface({input:process.stdin});input.on('line',line=>{const row=JSON.parse(line);if(!start){start=row;if(start.binding.version!==2||start.binding.captureMode!=='autopapa-only-v1'||start.binding.files.length!==3||fs.existsSync('myauto.py')||start.binding.job!=='cycle'||start.cycleLease?.epoch!==7||start.cycleLease?.nonce?.length!==32||JSON.stringify(start.cycleLease.owner)!==JSON.stringify(start.binding.identity))process.exit(2);process.stdout.write(JSON.stringify({kind:'authorize',sequence:1,nonce:'a'.repeat(64),sourceId:'autopapa_georgia_open',identity:start.binding.identity,packageSha256:start.packageSha256})+'\\n');}else{if(row.kind!=='authority'||!row.allowed||!Number.isFinite(Date.parse(row.checkedAt)))process.exit(2);process.stdout.write(JSON.stringify({kind:'worker_result',value:{identity:start.binding.identity,packageSha256:start.packageSha256,passed:true}})+'\\n',()=>process.exit(0));}});";
 const f=await transportFixture(t,worker,{autopapaCycle:true}),cycleLease={owner:f.sealed.binding.identity,epoch:7,nonce:'fa'.repeat(16)};
 const result=await runGeorgiaHostSsh({...f,cycleLease});assert.equal(result.value.passed,true);assert.equal(result.nativeChecks,1);
 assert.equal(JSON.stringify(f.sealed.binding).includes(cycleLease.nonce),false);assert.equal(JSON.stringify(result).includes(cycleLease.nonce),false);
 assert.deepEqual(result.cleanup,{workerExited:true,descendantsReaped:true,temporaryDirectoryRemoved:true});
});

test('cycle lease pin travels only in the private start frame through the actual supervisor and never in package/result',async t=>{
 const worker="import readline from 'node:readline';let start;const input=readline.createInterface({input:process.stdin});input.on('line',line=>{const row=JSON.parse(line);if(!start){start=row;if(start.binding.job!=='cycle'||start.cycleLease?.epoch!==7||start.cycleLease?.nonce?.length!==32||JSON.stringify(start.cycleLease.owner)!==JSON.stringify(start.binding.identity))process.exit(2);process.stdout.write(JSON.stringify({kind:'authorize',sequence:1,nonce:'a'.repeat(64),sourceId:null,identity:start.binding.identity,packageSha256:start.packageSha256})+'\\n');}else{if(row.kind!=='authority'||!row.allowed||!Number.isFinite(Date.parse(row.checkedAt)))process.exit(2);process.stdout.write(JSON.stringify({kind:'worker_result',value:{identity:start.binding.identity,packageSha256:start.packageSha256,passed:true}})+'\\n',()=>process.exit(0));}});";
 const f=await transportFixture(t,worker),binding=f.sealed.binding;
 Object.assign(binding,{workflow:CYCLE.workflow,job:CYCLE.job,operation:CYCLE.operation,
  invocation:{version:1,event:'schedule',sourceSha:binding.identity.revision,approvedSourceSha:binding.identity.revision,action:'cycle'}});
 f.sealed.packageSha256=bindingDigest(binding);const cycleLease={owner:binding.identity,epoch:7,nonce:'4f'.repeat(16)};
 assert.equal(JSON.stringify(binding).includes(cycleLease.nonce),false);
 const result=await runGeorgiaHostSsh({...f,cycleLease});assert.equal(result.value.passed,true);assert.equal(result.nativeChecks,1);
 assert.equal(JSON.stringify(result).includes(cycleLease.nonce),false);assert.equal(result.cleanup.descendantsReaped,true);
});

test('cancellation during awaited initial native verification cannot start SSH or leak a bootstrap',async t=>{
 const f=await transportFixture(t,'process.exit(0);'),controller=new AbortController();let launches=0;
 await assert.rejects(runGeorgiaHostSsh({...f,signal:controller.signal,assertNativeAuthority:async()=>{
  await turn();controller.abort();return f.sealed.binding.invocation;},spawnImpl:()=>{launches++;assert.fail('cancelled job must not spawn');}}),/cancelled/);
 assert.equal(launches,0);await assert.rejects(fs.stat(path.join(f.directory,'source-host-ssh-key')),{code:'ENOENT'});
});

test('coalesced bootstrap, package header and binary files never lose bytes to buffered stdin',async()=>{
 const supervisor=await fs.readFile('scripts/catalog-next/georgia-complete-source-host.py'),binding=syntheticHostBinding();
 // This tiny executable is explicitly a protocol fixture, not a claim about
 // the production Node runtime. No worker or source request is started.
 const bodies=[Buffer.from('#!/usr/bin/python3\nprint("v24.22.3")\n'),Buffer.from('// unused fixture\n'),Buffer.from('# unused\n'),Buffer.from('# unused\n')];
 binding.files=binding.files.map((file,index)=>({name:file.name,bytes:bodies[index].length,sha256:hash(bodies[index])}));
 const packageSha256=bindingDigest(binding),child=spawn('/usr/bin/python3',['-I','-B','-c',georgiaHostBootstrap(supervisor)],
  {env:{PATH:'/usr/bin:/bin'},stdio:['pipe','pipe','pipe']});
 const output=[];child.stdout.on('data',bytes=>output.push(bytes));child.stderr.on('data',()=>{});
 const exit=new Promise(resolve=>child.once('close',resolve));
 child.stdin.end(Buffer.concat([supervisor,Buffer.from(JSON.stringify({kind:'package',binding,packageSha256})+'\n'),...bodies]));
 assert.equal(await exit,1);const rows=Buffer.concat(output).toString('utf8').trim().split('\n').map(line=>JSON.parse(line));
 assert.equal(rows[0].kind,'ready');assert.equal(rows[1].kind,'failure');assert.equal(rows[1].error,'georgia_host_source_eof');
 assert.equal(rows[1].packageSha256,packageSha256);assert.deepEqual(rows[1].cleanup,{workerExited:true,descendantsReaped:true,temporaryDirectoryRemoved:true});
});
