import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {koreaFullpageAsyncScripts,createKoreaFullpageScriptHold,koreaFullpageTwoFrames,koreaFullpageWithinDeadline}
  from './helpers/korea-local-fullpage-delay.mjs';

const origin='http://127.0.0.1:43210';
const scripts=new Set(['/_next/static/chunks/webpack.js','/_next/static/chunks/main-app.js']);
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
function route(path,{type='script',continuation=async()=>{},abortion=async()=>{}}={}){
  const calls={continued:0,aborted:0};
  return {calls,request:()=>({url:()=>new URL(path,origin).href,resourceType:()=>type}),
    async continue(){calls.continued++;await continuation();},
    async abort(reason){assert.equal(reason,'blockedbyclient');calls.aborted++;await abortion();}};
}

test('script discovery consumes inline payloads and admits only real async same-origin Next scripts',()=>{
  const html=`<script>self.__next_f.push([1,"<script async src='/_next/static/chunks/fake.js'>"])</script>
    <script src="/_next/static/chunks/webpack.js?v=one&amp;cache=two" async=""></script>
    <script async src='/_next/static/chunks/main-app.js?v=one'></script>
    <script async src='https://elsewhere.invalid/_next/static/chunks/external.js'></script>
    <script src='/_next/static/chunks/not-async.js'></script>
    <script async src='/other.js'></script>`;
  assert.deepEqual(koreaFullpageAsyncScripts(html,origin),scripts);
  assert.throws(()=>koreaFullpageAsyncScripts('<script>"<script async src=\'/fake.js\'>"</script>',origin),/korea_fullpage_async_scripts/);
});

test('held script requests continue once, while unrelated requests pass without waiting',async()=>{
  const hold=createKoreaFullpageScriptHold(scripts,origin,{deadline:Date.now()+1000});
  const webpack=route('/_next/static/chunks/webpack.js?v=actual');
  const main=route('/_next/static/chunks/main-app.js');
  const stylesheet=route('/style.css',{type:'stylesheet'});
  const pending=[hold.forward(webpack),hold.forward(main)];
  await hold.forward(stylesheet);
  assert.equal(stylesheet.calls.continued,1);
  assert.equal(webpack.calls.continued,0);
  assert.equal(main.calls.continued,0);
  assert.equal(hold.snapshot().bootstrapHeld,true);
  await hold.release();await Promise.all(pending);await hold.release();
  assert.deepEqual(webpack.calls,{continued:1,aborted:0});
  assert.deepEqual(main.calls,{continued:1,aborted:0});
  assert.equal(hold.snapshot().heldScriptRequests,2);
  assert.equal(hold.snapshot().continuedScriptRequests,2);
});

test('release of a stuck continuation ends at the original remaining deadline', {timeout:20_000},async()=>{
  const continuation=deferred();
  let now=1000;
  const deadline=now+30;
  const hold=createKoreaFullpageScriptHold(scripts,origin,{deadline,now:()=>now});
  const request=route('/_next/static/chunks/main-app.js',{continuation:()=>continuation.promise});
  const pending=hold.forward(request);
  await assert.rejects(hold.release(),/korea_fullpage_deadline/);
  assert.equal(request.calls.continued,1);
  now=deadline;
  continuation.resolve();await pending;
  await assert.rejects(hold.release(),/korea_fullpage_deadline/);
  assert.equal(request.calls.continued,1);
});

test('cancelling a hold aborts the held request without continuing it',async()=>{
  const hold=createKoreaFullpageScriptHold(scripts,origin,{deadline:Date.now()+1000});
  const request=route('/_next/static/chunks/main-app.js');
  const pending=hold.forward(request);
  await hold.release({cancel:true});await pending;await hold.release({cancel:true});
  assert.deepEqual(request.calls,{continued:0,aborted:1});
  assert.equal(hold.snapshot().continuedScriptRequests,0);
});

test('deadline expiry releases the gate for cancellation without sending the held request',async()=>{
  let now=1000;
  const hold=createKoreaFullpageScriptHold(scripts,origin,{deadline:1010,now:()=>now});
  const request=route('/_next/static/chunks/main-app.js');
  const pending=hold.forward(request);now=1011;
  await assert.rejects(hold.release(),/korea_fullpage_deadline/);await pending;
  assert.deepEqual(request.calls,{continued:0,aborted:1});
});

test('a stalled cancellation cannot make release wait forever', {timeout:20_000},async()=>{
  const abortion=deferred();
  const hold=createKoreaFullpageScriptHold(scripts,origin,{deadline:Date.now()+30});
  const request=route('/_next/static/chunks/main-app.js',{abortion:()=>abortion.promise});
  const pending=hold.forward(request);
  await assert.rejects(hold.release({cancel:true}),/korea_fullpage_deadline/);
  assert.deepEqual(request.calls,{continued:0,aborted:1});
  abortion.resolve();await pending;
});

test('the frame observer performs two frames and shares the existing deadline',async()=>{
  let frames=0;
  const page={evaluate:fn=>vm.runInNewContext('('+fn.toString()+')()',{
    requestAnimationFrame:callback=>{frames++;queueMicrotask(callback);},
  })};
  await koreaFullpageTwoFrames(page,{deadline:Date.now()+1000});
  assert.equal(frames,2);
});

test('a stopped frame clock times out and its late rejection remains observed', {timeout:20_000},async()=>{
  const evaluation=deferred();let evaluations=0;
  const page={evaluate:()=>{evaluations++;return evaluation.promise;}};
  await assert.rejects(koreaFullpageTwoFrames(page,{deadline:Date.now()+30}),/korea_fullpage_deadline/);
  assert.equal(evaluations,1);
  evaluation.reject(Error('late evaluation failure'));
  await new Promise(resolve=>setImmediate(resolve));
});

test('an exhausted or missing deadline cannot start another observation',async()=>{
  let observations=0;
  const observe=()=>{observations++;};
  await assert.rejects(koreaFullpageWithinDeadline(observe,{deadline:100,now:()=>100}),/korea_fullpage_deadline/);
  await assert.rejects(koreaFullpageWithinDeadline(observe),/korea_fullpage_deadline/);
  assert.equal(observations,0);
});
