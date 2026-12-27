import * as recoveryNational from '../scripts/catalog-next/catalog-recovery-scope.mjs';
import * as acceptedRecoveryNational from '../scripts/catalog-next/catalog-budget-recovery-accepted-scope.mjs';
import * as firstResults from '../scripts/catalog-next/japan-first-results-scope.mjs';
import {spawnSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
import * as lifecycleNational from '../scripts/catalog-next/japan-lifecycle-scope.mjs';
import * as successorNational from '../scripts/catalog-next/japan-national-successor-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {REVIEWED_QUEUE_READER_SOURCE} from './helpers/reviewed-queue-reader-fixture.mjs';
import {READER_SOURCE,READER_PINS} from '../scripts/catalog-next/inspect-current-japan-queue-20261214.mjs';
import {projectBoundedSshExitDailyRelease,projectJapanLifecycleDailyRelease,projectJapanLifecycleWorkflow,
  JAPAN_LIFECYCLE_DAILY_RETAINED_SHA256,JAPAN_LIFECYCLE_WORKFLOW_RETAINED_SHA256} from './helpers/japan-lifecycle-release-projection.mjs';
import {projectJapanCandidateDailyRelease,projectJapanCandidateWorkflow,
  JAPAN_CANDIDATE_DAILY_RETAINED_SHA256,JAPAN_CANDIDATE_WORKFLOW_RETAINED_SHA256} from './helpers/japan-candidate-daily-release-projection.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sha=v=>createHash('sha256').update(v).digest('hex');
const daily=read('scripts/catalog-next/daily-release.mjs');
const workflow=read('.github/workflows/catalog-next-china-photo-release.yml');

test('the bounded SSH stop projection preserves accepted installer bytes and exposes unreviewed shutdown changes',()=>{
 const retainedHash='2bd10d534b6ca1e039aacaf108118c993a78b0f47405cd2992abb906aaa795af';
 const retained=projectBoundedSshExitDailyRelease(daily);
 assert.equal(sha(retained),retainedHash);
 assert.equal(projectBoundedSshExitDailyRelease(retained),retained);
 const reviewed='  async function stop(session) { if (session) await session.abort(); }\n';
 assert.equal(daily.split(reviewed).length,2);
 assert.throws(()=>projectBoundedSshExitDailyRelease(daily+reviewed),/must match its exact reviewed bytes/);
 for(const changed of [reviewed.replace('await session.abort()','session.abort()'),
  reviewed.replace('session.abort()','session.close()'),reviewed+'  unreviewed();\n'])
  assert.notEqual(sha(projectBoundedSshExitDailyRelease(daily.replace(reviewed,changed))),retainedHash);
});

test('all four test preflights provide the immutable completed queue reader before its unchanged tests run',()=>{
 assert.equal(REVIEWED_QUEUE_READER_SOURCE,READER_SOURCE);
 assert.equal(READER_SOURCE,'78c3604cd90bf4120a1e3abc3fc99a67448c396e');
 assert.equal(READER_PINS['scripts/catalog-next/china-state.mjs'],'26716e8636b06d98c53c001614a2b674655ff9629966bcef9e8fee0822816bfb');
 const fetch='GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c http.extraheader= fetch --no-tags --no-recurse-submodules --depth=1 --no-write-fetch-head https://github.com/jeep-jim/AvtoCena.git '+READER_SOURCE;
 const verify='git --no-optional-locks cat-file -e '+READER_SOURCE+'^{tree}';
 const dataOnly=read('.github/workflows/catalog-next-china-daily.yml');
 assert.ok(!dataOnly.includes(READER_SOURCE) && dataOnly.includes('run-china-daily-contracts.sh'));
 const fullSuite='node --import tsx --import ./tests/helpers/offline-fetch.mjs --test tests/catalog-next-*.test.mjs tests/release-speed-guard-contract.test.mjs';
 for(const [file,suite] of [
  ['.github/workflows/catalog-next-china-photo-release.yml',fullSuite],
  ['.github/workflows/verify-china-photo-code.yml',fullSuite],
  ['.github/workflows/ci.yml','node --import tsx --test tests/catalog-next-*.test.mjs'],
 ]){
  const raw=read(file);assert.equal(raw.split(fetch).length,2);assert.equal(raw.split(verify).length,2);
  assert.equal(raw.split(suite).length,2,file);
  assert(raw.indexOf(fetch)<raw.indexOf(verify)&&raw.indexOf(verify)<raw.indexOf(suite),file);
 }
});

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
  'const lifecycle = codeUpdate && servingPlan.runtimeSha === japanLifecycleFor(servingPlan?.runtimeSha).JAPAN_NATIONAL_RUNTIME;',
  'const successor = lifecycle || codeUpdate && servingPlan.runtimeSha === successorNational.JAPAN_NATIONAL_RUNTIME;',
  'lifecycle ? japanLifecycleFor(servingPlan?.runtimeSha).japanNationalCodeProducerPassed(servingPlan, prior.current)',
  'japanLifecycleFor(servingPlan?.runtimeSha).isJapanNationalProfile(servingPlan)',
  'japanLifecycleFor(servingPlan?.runtimeSha).japanNationalReleaseBindingReady()',
  'japanCandidateWarmup = await runJapanCandidateWarmup({session,plan,assertAuthority:guard,onProgress});',
  'japanCandidateWarmupProofSha256(checkedJapanCandidateWarmupProof(japanCandidateWarmup,plan))',
  "session.call('switch',warmSwitch)",
  "['japanSharedLinks','japan-shared-links-live.mjs'",
  "['japanDrive','japan-drive-live.mjs'",
 ])assert.ok(daily.includes(part),part);
 assert.ok(daily.indexOf('runJapanCandidateWarmup({')<daily.indexOf("session.call('switch',warmSwitch)"));
 assert.ok(daily.indexOf("session.call('switch',warmSwitch)")<daily.indexOf("'japan_successor_live_binding'"));
});

test('site queue measurement preserves the frozen workflow and rejects changed steps', () => {
  assert.equal(sha(projectJapanLifecycleWorkflow(workflow)), JAPAN_LIFECYCLE_WORKFLOW_RETAINED_SHA256);

  const badStart = workflow.replace('phase: start', 'phase: finish');
  assert.throws(() => projectJapanLifecycleWorkflow(badStart), /load measurement header/);

  const brokenDependency = workflow.replace('    needs: contracts', '    needs: unreviewed');
  assert.throws(() => projectJapanLifecycleWorkflow(brokenDependency), /load measurement header/);

  const badFinish = workflow.replace(/if: always\(\)(?=\n        with:\n          phase: finish\n$)/, 'if: success()');
  assert.throws(() => projectJapanLifecycleWorkflow(badFinish), /load measurement footer/);
});

test('a changed lifecycle source, producer or live admission byte cannot be hidden by the exact inverse projection',()=>{
 for(const part of ["import {japanLifecycleFor} from './japan-first-results-select.mjs';",
  'const lifecycle = codeUpdate && servingPlan.runtimeSha === japanLifecycleFor(servingPlan?.runtimeSha).JAPAN_NATIONAL_RUNTIME;',
  'lifecycle ? japanLifecycleFor(servingPlan?.runtimeSha).japanNationalCodeProducerPassed(servingPlan, prior.current)',
  'japanLifecycleFor(servingPlan?.runtimeSha).japanNationalReleaseBindingReady()']){
  assert.ok(daily.includes(part),part);
  assert.throws(()=>projectJapanLifecycleDailyRelease(daily.replace(part,'unreviewed')),/must match its exact reviewed bytes/);
 }
 assert.throws(()=>projectJapanLifecycleDailyRelease(daily+daily),/must match its exact reviewed bytes/);
 assert.notEqual(sha(projectJapanLifecycleDailyRelease(daily+'\n')),JAPAN_LIFECYCLE_DAILY_RETAINED_SHA256);
 assert.throws(()=>projectJapanLifecycleWorkflow(workflow.replace('japan-lifecycle-runtime-evidence.mjs','unreviewed.mjs')),/must match its exact reviewed bytes/);
});

// Execute only the real routing shell with a local node recorder. No native
// producer, host, source provider or workflow is invoked by this fixture.
function selectedProducer(yaml,plan){
 const selected={};
 const statements=yaml.split('\n').filter(line=>line.includes("'national_producer='")||line.includes("'successor_required='"));
 assert.equal(statements.length,2);
 runInNewContext(statements.join('\n'),{plan,recoveryNational,acceptedRecoveryNational,firstResults,lifecycleNational,successorNational,
  fs:{appendFileSync:(_path,row)=>{const [key,value]=row.trim().split('=');selected[key]=value;}},
  process:{env:{GITHUB_OUTPUT:'fixture-only'}}});
 return selected;
}
function nationalReplay(yaml){
 const marker='      - name: Replay the reviewed national Japan AWD, chassis and knowledge evidence\n';
 assert.equal(yaml.split(marker).length,2);
 const start=yaml.indexOf(marker),end=yaml.indexOf('\n      - name:',start+marker.length);
 assert.ok(end>start);const block=yaml.slice(start,end);
 assert.ok(block.includes("if: steps.photo_scope.outputs.national_required == 'true'"));
 assert.ok(block.includes('timeout-minutes: 25'));
 assert.ok(block.includes('NATIONAL_PRODUCER: ${{ steps.photo_scope.outputs.national_producer }}'));
 assert.ok(block.includes('NATIONAL_SUCCESSOR_REQUIRED: ${{ steps.photo_scope.outputs.successor_required }}'));
 const run=block.slice(block.indexOf('        run: |\n')+'        run: |\n'.length)
  .split('\n').map(line=>line.slice(10)).join('\n');
 assert.equal(run.split('node "scripts/catalog-next/$NATIONAL_PRODUCER"').length,2);
 return run;
}
function recordedReplay(run,selected,runtime){
 const prefix=String.raw`node() {
 if [[ "$1" == '-p' ]]; then printf '%s\n' "$FIXTURE_RUNTIME"; return; fi
 printf '%s\n' "$@"
}
`;
 return spawnSync('bash',['-euo','pipefail','-c',prefix+run],{encoding:'utf8',timeout:2000,
  env:{PATH:process.env.PATH,RUNNER_TEMP:'/tmp/r2-producer-guard',FIXTURE_RUNTIME:runtime,
   NATIONAL_PRODUCER:selected.national_producer,NATIONAL_SUCCESSOR_REQUIRED:selected.successor_required}});
}
function assertSelectedReplay(run,selected,plan){
 const result=recordedReplay(run,selected,plan.runtimeSha);
 assert.equal(result.status,0,result.stderr||result.stdout);
 assert.deepEqual(result.stdout.trim().split('\n'),['scripts/catalog-next/'+selected.national_producer,
  '--plan','.github/operations/catalog-next/china-code-serving-plan.json',
  '--runtime-root','/tmp/r2-producer-guard/china-serving-runtime-'+plan.runtimeSha,
  '--output','/tmp/r2-producer-guard/japan-national-fixture-report.json']);
}

test('release and source CI replay the computed exact producer for R2, c878 and e0f and refuse unrelated scripts',()=>{
 const plans=[JSON.parse(read('.github/operations/catalog-next/china-code-serving-plan.json')),
  recoveryNational.JAPAN_NATIONAL_RETAINED_SERVING_PLAN,acceptedRecoveryNational.JAPAN_NATIONAL_RETAINED_SERVING_PLAN,
  firstResults.JAPAN_NATIONAL_RETAINED_SERVING_PLAN,lifecycleNational.JAPAN_NATIONAL_RETAINED_SERVING_PLAN,successorNational.JAPAN_NATIONAL_RETAINED_SERVING_PLAN];
 const expected=['recovery/japan-lifecycle-runtime-evidence.mjs','recovery-accepted/japan-lifecycle-runtime-evidence.mjs',
  'first-results/japan-lifecycle-runtime-evidence.mjs','japan-lifecycle-runtime-evidence.mjs','japan-national-successor-runtime-evidence.mjs','japan-national-runtime-evidence.mjs'];
 for(const filename of ['.github/workflows/catalog-next-china-photo-release.yml','.github/workflows/verify-china-photo-code.yml']){
  const yaml=read(filename),run=nationalReplay(yaml);
  for(let i=0;i<plans.length;i++){
   const selected=selectedProducer(yaml,plans[i]);
   assert.deepEqual(selected,{national_producer:expected[i],successor_required:i<5?'true':'false'});
   assertSelectedReplay(run,selected,plans[i]);
   const mismatch=recordedReplay(run,{...selected,successor_required:i<5?'false':'true'},plans[i].runtimeSha);
   assert.notEqual(mismatch.status,0);assert.equal(mismatch.stdout,'');
  }
  for(const bad of ['', 'unreviewed.mjs','../../unreviewed.mjs','japan-lifecycle-runtime-evidence.mjs --unsafe']){
   const result=recordedReplay(run,{national_producer:bad,successor_required:'true'},plans[0].runtimeSha);
   assert.notEqual(result.status,0);assert.equal(result.stdout,'');
  }
  // Reproduce the missed defect: selection remains R2 but the command silently
  // calls the old c878 producer. The guard must reject that exact mismatch.
  const hardcoded=run.replace('node "scripts/catalog-next/$NATIONAL_PRODUCER"',
   'node scripts/catalog-next/japan-national-successor-runtime-evidence.mjs');
  assert.throws(()=>assertSelectedReplay(hardcoded,selectedProducer(yaml,plans[0]),plans[0]));
 }
});

test('the site queue split never masks a changed deployment gate',()=>{
 const changed=String(workflow).replace('needs: contracts','needs: unverified');
 assert.notEqual(changed,String(workflow));
 assert.throws(()=>projectJapanLifecycleWorkflow(changed),/exact reviewed bytes/);
});
