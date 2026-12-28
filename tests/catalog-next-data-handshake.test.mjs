import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
for (const n of ['korea','europe','uae']) test(n+' reconnects only before readiness and never retries access denial',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'data-handshake-'));
 t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const lib=await import('../scripts/catalog-next/'+n+'-data-ssh.mjs');
 const open=lib['open'+n[0].toUpperCase()+n.slice(1)+'DataSsh'];
 let count=0,deny=false;
 function spawnImpl(){
  const c=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),stderr:new PassThrough(),kill(){}});
  c.stdin.resume();count++;
  setImmediate(()=>{if(deny)c.stderr.write('Permission denied');
   if(count===1||deny)c.emit('close',255);
   else c.stdout.write(JSON.stringify({version:1,kind:n+'-host-ready-v1'})+'\n');});
  return c;
 }
 const args={root:process.cwd(),directory,privateKey:'test',spawnImpl};
 const session=await open(args);
 assert.equal(count,2);assert.equal(session.sequence,0);
 session.child.emit('close',0);
 deny=true;await assert.rejects(open(args));assert.equal(count,3);
 assert.deepEqual(await fs.readdir(directory),[]);
});