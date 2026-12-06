import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {GeorgiaPricingTransport} from '../scripts/catalog-next/georgia-pricing-session.mjs';

test('a worker cannot hide trailing stdout bytes or an extra response behind a successful result',async t=>{
 for(const tail of ['trailing-without-newline','{"id":2,"ok":true,"result":{}}\n'])await t.test(tail,async t=>{
  const child=spawn(process.execPath,['--input-type=module','-e',
   'process.stdin.once("data",bytes=>{const command=JSON.parse(bytes);process.stdout.write(JSON.stringify({id:command.id,ok:true,result:{closed:true}})+"\\n"+'+JSON.stringify(tail)+');process.exitCode=0;process.stdin.destroy();});'],
   {env:{},stdio:['pipe','pipe','pipe']});
  const transport=new GeorgiaPricingTransport(child,5000);t.after(()=>transport.close());
  assert.deepEqual(await transport.request('finish'),{closed:true});
  await assert.rejects(transport.finish(),/georgia_context_session_protocol/);
  await transport.close();assert.equal(transport.closed,true);assert.throws(()=>process.kill(child.pid,0),{code:'ESRCH'});
 });
});
