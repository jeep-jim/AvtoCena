import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {openParserMarketDataSsh} from '../scripts/catalog-next/parser-market-data-ssh.mjs';
for(const market of ['georgia','green']) for(const mode of ['recover','denied','closed','protocol']){
 test(market+' pre-RPC '+mode,async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'parser-start-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  let count=0;
  const open=openParserMarketDataSsh({root:process.cwd(),directory,market,privateKey:'fixture',wait:async()=>{},spawnImpl:()=>{
    count++;
    const child=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough(),kill(){}});
    child.stdin=new Writable({write(b,e,done){
      done();
      setImmediate(()=>{
       if(mode==='denied')child.stderr.write('Permission denied (publickey).');
       if(mode==='protocol')child.stdout.write('invalid\n');
       if(mode==='recover'&&count===2)child.stdout.write(JSON.stringify({version:1,kind:'parser-host-ready-v1',market})+'\n');
       else child.emit('close',255);
      });
    }});
    return child;
  }});
  if(mode==='recover'){
   const result=await open;
   result.child.emit('close',1);
   await assert.rejects(result.call('observe'),/parser_ssh_sequence/);
  }else await assert.rejects(open,/parser_ssh_/);
  assert.equal(count,mode==='recover'?2:mode==='closed'?3:1);
  assert.deepEqual(await fs.readdir(directory),[]);
 });
}
