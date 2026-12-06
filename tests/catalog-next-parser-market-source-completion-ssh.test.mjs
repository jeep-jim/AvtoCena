import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {ParserMarketDataSshSession} from '../scripts/catalog-next/parser-market-data-ssh.mjs';

function transport(market){
 const frames=[],child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();
 child.kill=()=>{};
 child.stdin=new Writable({write(bytes,_encoding,done){
  const request=JSON.parse(bytes.toString());frames.push(request);
  queueMicrotask(()=>child.stdout.write(JSON.stringify({id:request.id,ok:true,result:{verified:true}})+'\n'));
  done();
 }});
 const session=new ParserMarketDataSshSession(child,market);
 child.stdout.write(JSON.stringify({version:1,kind:'parser-host-ready-v1',market})+'\n');
 return {session,frames};
}
const params={runtimeSha:'a'.repeat(40),generation:{generationId:'gen_georgia_101_1',manifestSha256:'b'.repeat(64)},
 pointerSha256:'c'.repeat(64),nonce:'d'.repeat(32)};

test('the exact Georgia completion RPC crosses the existing framed transport without binary upload',async()=>{
 const {session,frames}=transport('georgia');await session.ready;
 assert.deepEqual(await session.call('complete_bootstrap_source',params),{verified:true});
 assert.deepEqual(frames,[{id:1,method:'complete_bootstrap_source',params}]);
});

test('the SOURCE completion capability is refused for Green before any transport write',async()=>{
 const {session,frames}=transport('green');await session.ready;
 await assert.rejects(session.call('complete_bootstrap_source',params),/parser_ssh_source_completion_market/);
 assert.deepEqual(frames,[]);
});

test('completion cannot carry replacement bytes or select another host method',async()=>{
 const {session,frames}=transport('georgia');await session.ready;
 await assert.rejects(session.call('complete_bootstrap_source',params,Buffer.from('replacement source')),/parser_ssh_upload/);
 await assert.rejects(session.call('replace_source',params),/parser_ssh_sequence/);
 assert.deepEqual(frames,[]);
});
