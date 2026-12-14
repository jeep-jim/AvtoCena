import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {projectJapanLifecycleDailyRelease,projectJapanLifecycleWorkflow,
  JAPAN_LIFECYCLE_DAILY_RETAINED_SHA256,JAPAN_LIFECYCLE_WORKFLOW_RETAINED_SHA256} from './helpers/japan-lifecycle-release-projection.mjs';
import {projectJapanCandidateDailyRelease,projectJapanCandidateWorkflow,
  JAPAN_CANDIDATE_DAILY_RETAINED_SHA256,JAPAN_CANDIDATE_WORKFLOW_RETAINED_SHA256} from './helpers/japan-candidate-daily-release-projection.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sha=v=>createHash('sha256').update(v).digest('hex');
const daily=read('scripts/catalog-next/daily-release.mjs');
const workflow=read('.github/workflows/catalog-next-china-photo-release.yml');

test('the exact lifecycle registration reverses to the accepted M6 installer and retains all older frozen digests',()=>{
 assert.equal(JAPAN_LIFECYCLE_DAILY_RETAINED_SHA256,'2f418a15176c7d88a2547a09b6fa142e85cf1a3734086d87203da96ba4caa058');
 assert.equal(JAPAN_LIFECYCLE_WORKFLOW_RETAINED_SHA256,'920a135a5ec3e6ba2c6feb57b659c6875b29728a2bbbc27ed082753ba2e9d716');
 const retained=projectJapanLifecycleDailyRelease(daily);
 assert.equal(sha(retained),JAPAN_LIFECYCLE_DAILY_RETAINED_SHA256);
 assert.equal(projectJapanLifecycleDailyRelease(retained),retained);
 assert.equal(sha(projectJapanLifecycleWorkflow(workflow)),JAPAN_LIFECYCLE_WORKFLOW_RETAINED_SHA256);
 assert.equal(sha(projectJapanCandidateDailyRelease(daily)),JAPAN_CANDIDATE_DAILY_RETAINED_SHA256);
 assert.equal(sha(projectJapanCandidateWorkflow(workflow)),JAPAN_CANDIDATE_WORKFLOW_RETAINED_SHA256);
});

test('lifecycle admission requires its own producer and retains private warm, proof-linked switch and both post-switch live gates',()=>{
 for(const part of [
  'const lifecycle = codeUpdate && servingPlan.runtimeSha === lifecycleNational.JAPAN_NATIONAL_RUNTIME;',
  'const successor = lifecycle || codeUpdate && servingPlan.runtimeSha === successorNational.JAPAN_NATIONAL_RUNTIME;',
  'lifecycle ? lifecycleNational.japanNationalCodeProducerPassed(servingPlan, prior.current)',
  'lifecycleNational.isJapanNationalProfile(servingPlan)',
  'lifecycleNational.japanNationalReleaseBindingReady()',
  'japanCandidateWarmup = await runJapanCandidateWarmup({session,plan,assertAuthority:guard,onProgress});',
  'japanCandidateWarmupProofSha256(checkedJapanCandidateWarmupProof(japanCandidateWarmup,plan))',
  "session.call('switch',warmSwitch)",
  "['japanSharedLinks','japan-shared-links-live.mjs'",
  "['japanDrive','japan-drive-live.mjs'",
 ])assert.ok(daily.includes(part),part);
 assert.ok(daily.indexOf('runJapanCandidateWarmup({')<daily.indexOf("session.call('switch',warmSwitch)"));
 assert.ok(daily.indexOf("session.call('switch',warmSwitch)")<daily.indexOf("'japan_successor_live_binding'"));
});

test('a changed lifecycle source, producer or live admission byte cannot be hidden by the exact inverse projection',()=>{
 for(const part of ["import * as lifecycleNational from './japan-lifecycle-scope.mjs';",
  'const lifecycle = codeUpdate && servingPlan.runtimeSha === lifecycleNational.JAPAN_NATIONAL_RUNTIME;',
  'lifecycle ? lifecycleNational.japanNationalCodeProducerPassed(servingPlan, prior.current)',
  'lifecycleNational.japanNationalReleaseBindingReady()']){
  assert.ok(daily.includes(part),part);
  assert.throws(()=>projectJapanLifecycleDailyRelease(daily.replace(part,'unreviewed')),/must match its exact reviewed bytes/);
 }
 assert.throws(()=>projectJapanLifecycleDailyRelease(daily+daily),/must match its exact reviewed bytes/);
 assert.notEqual(sha(projectJapanLifecycleDailyRelease(daily+'\n')),JAPAN_LIFECYCLE_DAILY_RETAINED_SHA256);
 assert.throws(()=>projectJapanLifecycleWorkflow(workflow.replace('japan-lifecycle-runtime-evidence.mjs','unreviewed.mjs')),/must match its exact reviewed bytes/);
});
