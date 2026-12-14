import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {ChinaSshSession,openChinaSshSession} from '../scripts/catalog-next/release-ssh.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));

test('only the C6 session preserves the authenticated remote SSH peer, never a chosen local address',async t=>{
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'japan-candidate-ssh-'));
  t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
  for(const captureSshPeer of [false,true]) {
    const directory=path.join(temporary,String(captureSshPeer));await fs.mkdir(directory);
    let captured;
    const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();
    child.kill=()=>{queueMicrotask(()=>child.emit('close',null,'SIGTERM'));return true;};
    child.stdin=new Writable({write(raw,_encoding,callback){
      assert(raw.length>1000);callback();queueMicrotask(()=>child.stdout.write(JSON.stringify({kind:'ready',protocol:1})+'\n'));
    }});
    const session=await openChinaSshSession({root,directory,privateKey:'offline-key-fixture',captureSshPeer,
      spawnImpl:(command,args,options)=>{captured={command,args,options};return child;}});
    assert.equal(captured.command,'/usr/bin/ssh');
    assert.deepEqual(captured.options.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});
    assert(captured.args.includes('ForwardAgent=no'));assert(captured.args.includes('ClearAllForwardings=yes'));
    const command=captured.args.at(-1);
    if(captureSshPeer)assert.match(command,/^\/usr\/bin\/env -i PATH=\/usr\/bin:\/bin SSH_CONNECTION="\$SSH_CONNECTION" \/usr\/bin\/python3 -I -B -c /);
    else assert.match(command,/^\/usr\/bin\/env -i PATH=\/usr\/bin:\/bin \/usr\/bin\/python3 -I -B -c /);
    assert(!command.includes('8.8.8.8'));assert(!command.includes('X-Real-IP'));
    await assert.rejects(fs.access(path.join(directory,'ssh-key')),{code:'ENOENT'});
    session.abort();await session.exited;
  }
});

test('the new single-operation RPC has its own finite 90-second timeout and leaves functional timeout unchanged',async()=>{
  for(const [method,expected] of [['japan_candidate',90000],['functional',300000]]) {
    let armed;
    const child=new EventEmitter();child.stdin=new Writable({write(_raw,_encoding,callback){callback();}});
    child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>{queueMicrotask(()=>child.emit('close',null,'SIGTERM'));return true;};
    const session=new ChinaSshSession(child,{now:()=>0,setTimer:(fn,ms)=>{armed={fn,ms};return 1;},clearTimer:()=>{}});
    const operation=session.call(method,method==='japan_candidate'?{step:'read_base'}:{});
    const rejected=assert.rejects(operation,new RegExp('china_ssh_'+method+'_timeout'));
    assert.equal(armed.ms,expected);armed.fn();await rejected;await session.exited;
  }
});
