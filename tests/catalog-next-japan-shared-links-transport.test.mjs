import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter,once} from 'node:events';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import vm from 'node:vm';
import {endRejectedJapanSharedLinksConnect,closeJapanSharedLinksProbeSocket,drainJapanSharedLinksSockets,finalizeJapanSharedLinksSocketOutcome}
 from '../scripts/catalog-next/japan-shared-links-live-runtime-fixture.mjs';

const fixtureUrl=new URL('../scripts/catalog-next/japan-shared-links-live-runtime-fixture.mjs',import.meta.url);
const fault=code=>Object.assign(Error('controlled_socket_failure'),{code});
class OwnedSocket extends EventEmitter{
 writableEnded=false;destroyed=false;writes=[];
 end(value){this.writes.push(value);this.writableEnded=true;return this;}
 destroy(){this.destroyed=true;return this;}
}

test('the actual local 403 followed by a TCP reset fails the old unowned branch and closes safely with ownership',t=>{
 const child=String.raw`
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
const mode=process.argv[2],{endRejectedJapanSharedLinksConnect}=await import(process.argv[3]);
const unexpected=[],resets=[];
const server=http.createServer();
server.on('connect',(request,client)=>{
 assert.equal(request.url,'not-approved.invalid:443');
 if(mode==='before')client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
 else{
  endRejectedJapanSharedLinksConnect(client,error=>unexpected.push(error));
  assert.equal(client.listenerCount('error'),1);
  client.on('error',error=>resets.push(error.code));
 }
 // Read the peer's terminal state deterministically; no external connection.
 client.resume();
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const {response,socket}=await new Promise((resolve,reject)=>{
 const request=http.request({hostname:'127.0.0.1',port:server.address().port,method:'CONNECT',path:'not-approved.invalid:443'});
 request.on('connect',(response,socket)=>resolve({response,socket}));request.on('error',reject);request.end();
});
assert.equal(response.statusCode,403);console.log(JSON.stringify({status:response.statusCode}));
const closed=new Promise((resolve,reject)=>{socket.on('error',reject);socket.once('close',resolve);});
socket.resetAndDestroy();await closed;
await new Promise(resolve=>server.close(resolve));
assert.deepEqual(unexpected,[]);assert.deepEqual(resets,['ECONNRESET']);
console.log(JSON.stringify({status:response.statusCode,reset:resets[0],unexpected:unexpected.length}));
`;
 const run=mode=>spawnSync(process.execPath,['--input-type=module','-',mode,fixtureUrl.href],
  {input:child,encoding:'utf8',timeout:10000,maxBuffer:128*1024});
 const before=run('before');assert.equal(before.error,undefined);assert.equal(before.status,1,before.stderr);
 assert.deepEqual(JSON.parse(before.stdout.trim()),{status:403});assert.match(before.stderr,/Unhandled 'error' event/);assert.match(before.stderr,/ECONNRESET/);
 const after=run('after');assert.equal(after.error,undefined);assert.equal(after.status,0,after.stderr);
 assert.deepEqual(after.stdout.trim().split('\n').map(line=>JSON.parse(line)),[{status:403},{status:403,reset:'ECONNRESET',unexpected:0}]);
 t.diagnostic('Baseline child: HTTP 403 then unhandled ECONNRESET, exit 1. Fixed child: HTTP 403 then owned ECONNRESET, exit 0.');
});

test('the actual probe keeps a real 403 and rejects reset before any CONNECT response',async()=>{
 const source=await fs.readFile(fixtureUrl,'utf8'),start=source.indexOf(' const probe=(origin,method,requestPath)=>'),end=source.indexOf('\n assert.equal(await probe(',start);
 assert(start>=0&&end>start);
 const probe=vm.runInNewContext(source.slice(start,end)+'\nprobe;', {http,closeJapanSharedLinksProbeSocket,Error});
 for(const reply of [true,false]){
  const unexpected=[],sockets=new Set(),server=http.createServer();
  server.on('connection',socket=>{sockets.add(socket);socket.once('close',()=>sockets.delete(socket));});
  server.on('connect',(request,client)=>{
   assert.equal(request.url,'not-approved.invalid:443');
   if(reply)endRejectedJapanSharedLinksConnect(client,error=>unexpected.push(error));
   else{client.on('error',error=>unexpected.push(error));client.resetAndDestroy();}
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  try{
   const actual=probe('http://127.0.0.1:'+server.address().port,'CONNECT','not-approved.invalid:443');
   if(reply)assert.equal(await actual,403);
   else await assert.rejects(actual,error=>error.code==='ECONNRESET');
  }finally{
   for(const socket of sockets)socket.destroy();await new Promise(resolve=>server.close(resolve));
  }
  assert.deepEqual(unexpected,[]);
 }
});

test('a handed off probe socket stays pending until close and rejects late unexpected errors',async()=>{
 for(const code of ['ECONNRESET','EPIPE']){
  const socket=new OwnedSocket(),error=fault(code),result=closeJapanSharedLinksProbeSocket(socket);
  let settled=false;result.then(()=>{settled=true;},()=>{settled=true;});
  await Promise.resolve();assert.equal(settled,false);assert.equal(socket.destroyed,true);
  const outcome=code==='EPIPE'?assert.rejects(result,actual=>actual===error):result;
  socket.emit('error',error);assert.equal(settled,false);socket.emit('close');await outcome;
 }
 const early=new OwnedSocket(),error=fault('ECONNRESET');
 early.destroy=function(){this.emit('error',error);this.destroyed=true;this.emit('close');return this;};
 await assert.rejects(closeJapanSharedLinksProbeSocket(early),actual=>actual===error);
});

test('unknown denied socket errors survive scenario counter resets and force a written failed report',async()=>{
 const configuration={stats:{transportFailures:0}},socket=new OwnedSocket(),error=fault('EPIPE');
 endRejectedJapanSharedLinksConnect(socket,actual=>{configuration.socketFailure??=actual;});
 assert.equal(socket.writes[0],'HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
 configuration.stats={transportFailures:0};socket.emit('error',error);socket.emit('close');
 assert.equal(configuration.socketFailure,error);assert.equal(socket.destroyed,true);
 const report={passed:true},written=[];
 await assert.rejects(finalizeJapanSharedLinksSocketOutcome({report,configuration,
  write:async()=>{written.push(JSON.parse(JSON.stringify(report)));}}),actual=>actual===error);
 assert.deepEqual(written,[{passed:false,failure:'controlled_socket_failure'}]);assert.equal(report.passed,false);
 // A reset before this helper's own end is not classified as closing cleanup.
 const early=new OwnedSocket(),reset=fault('ECONNRESET'),observed=[];
 early.end=function(value){this.emit('error',reset);return OwnedSocket.prototype.end.call(this,value);};
 endRejectedJapanSharedLinksConnect(early,actual=>observed.push(actual));assert.deepEqual(observed,[reset]);
});

test('a late cleanup failure cannot replace the original scenario failure or publish passed true',async()=>{
 const primary=fault('SCENARIO_FAILURE'),cleanup=fault('EPIPE'),configuration={socketFailure:cleanup};
 const report={passed:false,failure:'scenario_failed'},written=[];
 await assert.rejects(async()=>{
  try{throw primary;}finally{
   await finalizeJapanSharedLinksSocketOutcome({report,configuration,primaryFailure:primary,
    write:async()=>{written.push(JSON.parse(JSON.stringify(report)));}});
  }
 },actual=>actual===primary);
 assert.deepEqual(written,[{passed:false,failure:'scenario_failed'}]);
 const success={passed:true};let writes=0;
 await finalizeJapanSharedLinksSocketOutcome({report:success,configuration:{stats:{transportFailures:0}},write:async()=>{writes++;}});
 assert.deepEqual(success,{passed:true});assert.equal(writes,1);
});

test('server close cannot finalize while destroyed or outbound sockets still await their actual close',async()=>{
 const configuration={stats:{}},rejected=new OwnedSocket(),upstream=new OwnedSocket(),error=fault('EPIPE');
 endRejectedJapanSharedLinksConnect(rejected,actual=>{configuration.socketFailure??=actual;});
 rejected.destroyed=true; // Node marks destruction before emitting close.
 const report={passed:true},written=[];let serverClosed=false,settled=false;
 const result=(async()=>{
  await drainJapanSharedLinksSockets(new Set([rejected,upstream]),[{close(done){serverClosed=true;done();}}]);
  await finalizeJapanSharedLinksSocketOutcome({report,configuration,write:async()=>{written.push(JSON.parse(JSON.stringify(report)));}});
 })();
 result.then(()=>{settled=true;},()=>{settled=true;});
 // An event-loop checkpoint, not a time-based delay: resolved promises would
 // have finalized by now, but both sockets still own pending close events.
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(serverClosed,true);assert.equal(settled,false);assert.deepEqual(written,[]);
 rejected.emit('error',error);rejected.emit('close');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(settled,false);assert.deepEqual(written,[]);assert.equal(configuration.socketFailure,error);
 upstream.emit('close');await assert.rejects(result,actual=>actual===error);
 assert.deepEqual(written,[{passed:false,failure:'controlled_socket_failure'}]);
});
