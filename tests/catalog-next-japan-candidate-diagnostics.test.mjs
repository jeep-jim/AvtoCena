import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {readFileSync} from 'node:fs';
import {checkedJapanCandidateProc,checkedJapanCandidateFailure,checkedJapanCandidateObservation,
  japanCandidateFailureFromObservation} from '../scripts/catalog-next/japan-candidate-diagnostics.mjs';
import {ChinaSshSession} from '../scripts/catalog-next/release-ssh.mjs';
import {projectJapanCandidateWorkflow,JAPAN_CANDIDATE_WORKFLOW_RETAINED_SHA256,
  projectJapanCandidateDailyRelease,JAPAN_CANDIDATE_DAILY_RETAINED_SHA256} from './helpers/japan-candidate-daily-release-projection.mjs';
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const plan={runtimeSha:'c8781a790678f8fe0483fb57acf5b34833fcc793',controllerSha:'a'.repeat(40),imageId:'sha256:'+'b'.repeat(64),
  nonce:'c'.repeat(32),japanCandidateWarmupPolicy:'japan-private-candidate-count-v1'};
const at='2026-12-14T10:00:00.000Z';
const proc=()=>({version:1,kind:'japan-private-count-proc-v1',state:'unavailable',elapsedMs:1,procReads:0,procBytes:0});
function observation(){return {version:1,kind:'japan-candidate-observation-v1',policy:plan.japanCandidateWarmupPolicy,
  runtimeSha:plan.runtimeSha,controllerSha:plan.controllerSha,imageId:plan.imageId,nonceSha256:sha(plan.nonce),candidateSha256:'d'.repeat(64),
  step:'read_combined',observedAt:at,elapsedMs:5000,ingressSwitched:false,
  samples:[{phase:'pending',checkedAt:at,elapsedMs:5000,state:'unavailable',observation:proc()}]};}
function failure(){const {observedAt,...value}=observation();return {...value,kind:'japan-candidate-failure-v1',failedAt:observedAt,
  errorCode:'china_host_japan_candidate_current_count'};}

test('diagnostic boundaries reject private values, unknown fields, malformed counts and unrelated release bindings',()=>{
  assert.deepEqual(checkedJapanCandidateProc(proc()),proc());
  assert.deepEqual(checkedJapanCandidateObservation(observation(),plan),observation());
  assert.deepEqual(checkedJapanCandidateFailure(failure(),plan),failure());
  for(const mutate of [v=>{v.rawPath='/private/path';},v=>{v.samples[0].observation.pid=123;},v=>{v.samples[0].observation.procBytes=262145;},
    v=>{v.samples[0].observation.procReads=513;},v=>{v.samples[0].state='running';},v=>{v.samples[0].observation.state='D';},
    v=>{v.nonceSha256='f'.repeat(64);},v=>{v.controllerSha='f'.repeat(40);},v=>{v.samples=Array(10).fill(v.samples[0]);},
    v=>{v.errorCode='private exception';},v=>{v.ingressSwitched=true;}]) {
    const bad=failure();mutate(bad);assert.throws(()=>checkedJapanCandidateFailure(bad,plan),/diagnostic/);
  }
  const unknown=failure();unknown.samples[0].observation=null;
  assert.deepEqual(checkedJapanCandidateFailure(unknown,plan),unknown);
});

test('controller stop keeps the last dated observation separate and does not invent a new resource sample',()=>{
  const value=observation();
  for(const code of ['china_japan_candidate_poll_limit','china_japan_candidate_deadline','private exception with URL']){
    const saved=japanCandidateFailureFromObservation(value,plan,Error(code));
    assert.equal(saved.kind,'japan-candidate-controller-failure-v1');assert.deepEqual(saved.observation,value);
    assert.equal(saved.errorCode,code.startsWith('china_japan_candidate_')?code:'china_japan_candidate_controller_stopped');
    assert.equal(saved.elapsedMs,undefined);assert.equal(saved.samples,undefined);
    assert(!JSON.stringify(saved).includes('private exception'));
  }
  const bad=observation();bad.imageId='sha256:'+'e'.repeat(64);
  assert.throws(()=>japanCandidateFailureFromObservation(bad,plan,Error('stopped')),/diagnostic/);
});

test('SSH retains only sanitized optional observations and preserves the original switch error and gate result',async t=>{
  const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();let next;
  child.kill=()=>{queueMicrotask(()=>child.emit('close',null,'SIGTERM'));return true;};
  child.stdin=new Writable({write(raw,_encoding,callback){
    const request=JSON.parse(raw);callback();queueMicrotask(()=>child.stdout.write(JSON.stringify({...next,id:request.id})+'\n'));
  }});
  const session=new ChinaSshSession(child);t.after(()=>session.abort());
  next={kind:'result',value:{state:'pending'},japanCandidateObservation:observation()};
  assert.deepEqual(await session.call('japan_candidate',{step:'read_combined'}),{state:'pending'});
  assert.deepEqual(session.japanCandidateObservation,observation());
  next={kind:'result',value:{state:'pending'},japanCandidateObservation:{...observation(),raw:'private'}};
  assert.deepEqual(await session.call('japan_candidate',{step:'read_combined'}),{state:'pending'});
  assert.deepEqual(session.japanCandidateObservation,observation());
  const record={...failure(),step:'switch'};
  next={kind:'error',code:'china_host_japan_candidate_current_count',japanCandidateFailure:record};
  await assert.rejects(session.call('switch',{}),error=>error.message==='china_host_japan_candidate_current_count'
    &&assert.deepEqual(error.japanCandidateFailure,record)===undefined);
  session.abort();await session.exited;
});

test('C6 changes only the exact reviewed installer delta and the two existing always-upload artifact paths',()=>{
  const workflow=readFileSync(new URL('../.github/workflows/catalog-next-china-photo-release.yml',import.meta.url),'utf8');
  const daily=readFileSync(new URL('../scripts/catalog-next/daily-release.mjs',import.meta.url),'utf8');
  assert.equal(sha(projectJapanCandidateWorkflow(workflow)),JAPAN_CANDIDATE_WORKFLOW_RETAINED_SHA256);
  assert.equal(sha(projectJapanCandidateDailyRelease(daily)),JAPAN_CANDIDATE_DAILY_RETAINED_SHA256);
  assert.throws(()=>projectJapanCandidateWorkflow(workflow+workflow),/exact reviewed bytes/);
  assert.throws(()=>projectJapanCandidateWorkflow(workflow.replace('catalog-next-japan-candidate-warmup-failure.json','unreviewed.json')),/exact reviewed bytes/);
  assert.match(workflow,/if: always\(\)[\s\S]*name: china-photo-code-release-result[\s\S]*catalog-next-japan-candidate-warmup-failure\.json/);
});
