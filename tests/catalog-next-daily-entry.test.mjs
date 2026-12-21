import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {verifyChinaDailyInvocation, checkoutChinaDailyRuntimes, runChinaDailyEntry,
  readChinaDailyDeadline, chinaNotDueCleanupDeadline, readChinaDailyPlans, selectChinaDailyServingPlan,
  CHINA_DAILY_JOB_TIMEOUT_MINUTES} from '../scripts/catalog-next/daily-entry.mjs';
import {runChinaDailyCycle} from '../scripts/catalog-next/daily-controller.mjs';
import {inspectChinaPublicationState} from '../scripts/catalog-next/china-state.mjs';
import {validateChinaGenerationRetirementWitness, REG_RETENTION_COLLECTION_POLICY} from '../scripts/catalog-next/china-generation-gc.mjs';
import {maintainChinaGenerationGcQueue} from '../scripts/catalog-next/china-generation-gc-queue.mjs';
import {KOREA_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/korea-local-code-scope.mjs';
import {ENCYCLOPEDIA_DOMAIN_SERVING_PLAN} from '../scripts/catalog-next/encyclopedia-domain-code-scope.mjs';

const root = process.cwd(), sha = 'a'.repeat(40), hash = value => createHash('sha256').update(value).digest('hex');
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const env = event => ({GITHUB_REPOSITORY: 'jeep-jim/AvtoCena', GITHUB_REPOSITORY_ID: '1289722938',
  GITHUB_REF: 'refs/heads/main', GITHUB_SHA: sha, GITHUB_RUN_ID: '45399999999', GITHUB_RUN_ATTEMPT: '1',
  GITHUB_WORKFLOW_REF: 'jeep-jim/AvtoCena/.github/workflows/catalog-next-china-daily.yml@refs/heads/main',
  GITHUB_EVENT_NAME: event, EXPECTED_CONTROLLER_SHA: sha});
const git = args => { if (args[0] === 'rev-parse') return sha + '\n'; assert.equal(args[0], 'diff'); return ''; };

test('actual daily invocation accepts only the bound main workflow, real dispatch SHA or exact primary and catch-up schedules', async () => {
  const manual = await verifyChinaDailyInvocation({environment: env('workflow_dispatch'), git, event: {inputs: {controller_sha: sha}}});
  assert.equal(manual.sourceSha, sha); assert.equal(manual.event, 'workflow_dispatch'); assert.equal(manual.markerPath, null);
  for (const schedule of ['0 14 * * *', '17 0,3,6,9,12,15,18,21 * * *']) {
    const scheduled = await verifyChinaDailyInvocation({environment: env('schedule'), git, event: {schedule}});
    assert.equal(scheduled.event, 'schedule'); assert.equal(scheduled.sourceSha, sha);
    for (const changed of [{GITHUB_REPOSITORY: 'other/AvtoCena'}, {GITHUB_REPOSITORY_ID: '1'},
      {GITHUB_REF: 'refs/heads/other'}, {GITHUB_WORKFLOW_REF: 'jeep-jim/AvtoCena/.github/workflows/other.yml@refs/heads/main'},
      {GITHUB_RUN_ATTEMPT: '2'}, {GITHUB_RUN_ATTEMPT: '0'}, {GITHUB_RUN_ATTEMPT: undefined}])
      await assert.rejects(verifyChinaDailyInvocation({environment: {...env('schedule'), ...changed}, git, event: {schedule}}),
        /china_daily_entry_(workflow|attempt)/);
  }
  for (const changed of [{GITHUB_REPOSITORY_ID: '1'}, {GITHUB_REF: 'refs/heads/other'}, {GITHUB_SHA: 'b'.repeat(40)},
    {GITHUB_WORKFLOW_REF: 'jeep-jim/AvtoCena/.github/workflows/unreviewed.yml@refs/heads/main'}, {GITHUB_EVENT_NAME: 'workflow_run'}])
    await assert.rejects(verifyChinaDailyInvocation({environment: {...env('workflow_dispatch'), ...changed}, git,
      event: {inputs: {controller_sha: sha}}}), /china_daily_entry_/);
  await assert.rejects(verifyChinaDailyInvocation({environment: env('workflow_dispatch'), git, event: {inputs: {controller_sha: 'b'.repeat(40)}}}), /manual_revision/);
  for (const schedule of ['* * * * *', '17 * * * *', '0 15 * * *', '17 0,3,6,9,12,15,18,21 * * * ', undefined, ['0 14 * * *']])
    await assert.rejects(verifyChinaDailyInvocation({environment: env('schedule'), git, event: {schedule}}), /schedule/);
  await assert.rejects(verifyChinaDailyInvocation({environment: {...env('workflow_dispatch'), GITHUB_RUN_ATTEMPT: '2'}, git,
    event: {inputs: {controller_sha: sha}}}), /china_daily_entry_attempt/);
  await assert.rejects(verifyChinaDailyInvocation({environment: env('schedule'), git: () => { throw Error('dirty checkout'); },
    event: {schedule: '0 14 * * *'}}), /dirty checkout/);
});

for (const operation of ['refresh-china-generation', 'catch-up-china-generation'])
test('real push event must be the exact daily marker-only commit on its approved parent'
  + (operation === 'catch-up-china-generation' ? ' for catch-up' : ''), async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'china-daily-marker-'));
  t.after(() => fs.rm(directory, {recursive: true, force: true}));
  const repository = path.join(directory, 'repo'), eventPath = path.join(directory, 'event.json');
  await fs.mkdir(repository);
  const run = args => execFileSync('/usr/bin/git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    '-c', 'commit.gpgSign=false', ...args], {cwd: repository, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
  run(['init', '--initial-branch=main']); await fs.writeFile(path.join(repository, 'controller.mjs'), 'export const fixture = true;\n');
  run(['add', '.']); run(['commit', '-m', 'reviewed fixture controller']);
  const approved = run(['rev-parse', 'HEAD']), markerPath = '.github/market-runs/catalog-next-china-daily.json';
  await fs.mkdir(path.dirname(path.join(repository, markerPath)), {recursive: true});
  await fs.writeFile(path.join(repository, markerPath), JSON.stringify({version: 1, operation, approvedSourceSha: approved}));
  run(['add', markerPath]); run(['commit', '-m', 'approved fixture daily marker']);
  const head = run(['rev-parse', 'HEAD']), event = {before: approved, after: head, ref: 'refs/heads/main', created: false, deleted: false, forced: false};
  await fs.writeFile(eventPath, JSON.stringify(event));
  const environment = {...env('push'), GITHUB_SHA: head, GITHUB_EVENT_PATH: eventPath};
  const result = await verifyChinaDailyInvocation({root: repository, environment});
  assert.deepEqual(result, {version: 1, event: 'push', sourceSha: head, approvedSourceSha: approved, markerPath,
    ...(operation === 'catch-up-china-generation' ? {onlyIfDue: true} : {})});
  for (const change of [{forced: true}, {before: sha}, {after: approved}]) {
    await fs.writeFile(eventPath, JSON.stringify({...event, ...change}));
    await assert.rejects(verifyChinaDailyInvocation({root: repository, environment}), /readonly_invocation_push_transition/);
  }
  await fs.writeFile(eventPath, JSON.stringify(event));
  await assert.rejects(verifyChinaDailyInvocation({root: repository, environment: {...environment, GITHUB_RUN_ATTEMPT: '2'}}), /china_daily_entry_attempt/);
  await fs.writeFile(path.join(repository, 'controller.mjs'), 'export const fixture = false;\n');
  run(['add', '.']); run(['commit', '--amend', '--no-edit']);
  const changedHead = run(['rev-parse', 'HEAD']); await fs.writeFile(eventPath, JSON.stringify({...event, after: changedHead}));
  await assert.rejects(verifyChinaDailyInvocation({root: repository, environment: {...environment, GITHUB_SHA: changedHead}}), /marker_only_diff/);
});

test('the daily marker cannot choose an arbitrary operation or supply its own due policy', async () => {
  for (const operation of ['arbitrary-operation', 'schedule', null, {onlyIfDue: true}])
    await assert.rejects(verifyChinaDailyInvocation({environment: env('push'), git: args => args[0] === 'show'
      ? JSON.stringify({version: 1, operation, approvedSourceSha: sha}) : git(args)}), /china_daily_entry_operation/);
});

test('cleanup deadline comes from the exact real job start and metadata errors do not invent a clock', async () => {
  const environment = {...env('workflow_dispatch'), GITHUB_JOB: 'refresh', GITHUB_TOKEN: 'private-gh-fixture'};
  const started = '2026-11-24T08:00:00Z', job = {name: 'refresh', run_id: Number(environment.GITHUB_RUN_ID), head_sha: sha,
    status: 'in_progress', conclusion: null, started_at: started};
  const contracts = {...job, name:'contracts',status:'completed', conclusion:'success', completed_at:started};
  const args = {environment, now: () => Date.parse('2026-11-24T10:00:00Z'), fetcher: async (url, options) => {
    assert.equal(url, `https://api.github.com/repos/jeep-jim/AvtoCena/actions/runs/${environment.GITHUB_RUN_ID}/attempts/1/jobs?per_page=100`);
    assert.equal(options.headers.Authorization, 'Bearer private-gh-fixture'); assert.equal(options.redirect, 'error');
    return new Response(JSON.stringify({total_count: 2, jobs: [job,contracts]}));
  }};
  assert.equal(CHINA_DAILY_JOB_TIMEOUT_MINUTES, 360);
  assert.equal(await readChinaDailyDeadline(args), '2026-11-24T14:00:00.000Z');
  for(const changed of [{head_sha:'d'.repeat(40)},{run_id:42},{conclusion:'failure'},{name:'refresh'},
      {completed_at:'2026-11-24T08:01:00Z'},{status:'in_progress'}]){
    await assert.rejects(readChinaDailyDeadline({...args,fetcher:async()=>new Response(
      JSON.stringify({total_count:2,jobs:[job,{...contracts,...changed}]}))}),/deadline_/);
  }
  for (const changed of [{head_sha: 'b'.repeat(40)}, {run_id: 99}, {name: 'another-job'}, {status: 'completed'},
    {started_at: '2026-11-25T08:00:00Z'}, {conclusion: 'success'}])
    await assert.rejects(readChinaDailyDeadline({...args, fetcher: async () => new Response(JSON.stringify({total_count: 2, jobs: [contracts,{...job, ...changed}]}))}), /deadline_job/);
  await assert.rejects(readChinaDailyDeadline({...args, fetcher: async () => { throw Error('private-token-must-not-escape'); }}),
    error => error.message === 'china_daily_entry_deadline_transport');
  await assert.rejects(readChinaDailyDeadline({...args, fetcher: async () => new Response('{}', {status: 403})}), /deadline_status/);
});

test('not_due cleanup uses the real job start plus 28 minutes, including date boundaries', () => {
  assert.equal(chinaNotDueCleanupDeadline('2026-11-24T14:00:00.000Z'), '2026-11-24T08:28:00.000Z');
  assert.equal(chinaNotDueCleanupDeadline('2027-01-01T05:50:00.000Z'), '2027-01-01T00:18:00.000Z');
  for (const value of [null, 'private-invalid-value', '2026-11-24T14:00:00+00:00', '2026-99-24T14:00:00Z'])
    assert.throws(() => chinaNotDueCleanupDeadline(value), /china_daily_entry_cleanup_deadline/);
});

async function fixture(t, {withCodePlan = false, withRetainedPlan = false, withFollowupPlan = false, withControlsPlan = false} = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'china-daily-entry-'));
  t.after(() => fs.rm(directory, {recursive: true, force: true}));
  const control = path.join(directory, 'controller'), temporary = path.join(directory, 'runner');
  await fs.mkdir(path.join(control, '.github/operations/catalog-next'), {recursive: true});
  await fs.mkdir(temporary); await fs.mkdir(path.join(control, 'node_modules'));
  const [pricingPlan, servingPlan] = await Promise.all(['china-plan.json', 'china-serving-plan.json'].map(async name => {
    const raw = await fs.readFile(path.join(root, '.github/operations/catalog-next', name));
    await fs.writeFile(path.join(control, '.github/operations/catalog-next', name), raw); return JSON.parse(raw);
  }));
  let retainedPlan, retainedPublicDtoPlan, retainedDetailFilterPlan;
  // Historical release94 -> public DTO cases keep their original exact candidate.
  const codePlan = withControlsPlan ? structuredClone(KOREA_LOCAL_RETAINED_SERVING_PLAN) : withFollowupPlan ? JSON.parse(await fs.readFile(path.join(root,
    '.github/operations/catalog-next/china-retained-detail-filter-serving-plan.json'))) : withRetainedPlan ? JSON.parse(await fs.readFile(path.join(root,
    '.github/operations/catalog-next/china-retained-public-dto-serving-plan.json'))) : withCodePlan
    ? {...servingPlan, retainedRuntime: servingPlan.runtimeSha, runtimeSha: 'c'.repeat(40), runtimeTree: 'd'.repeat(40)} : undefined;
  if (withRetainedPlan || withFollowupPlan || withControlsPlan) {
    const name = '.github/operations/catalog-next/china-retained-serving-plan.json';
    const raw = await fs.readFile(path.join(root, name)); retainedPlan = JSON.parse(raw);
    await fs.writeFile(path.join(control, name), raw);
  }
  if (withFollowupPlan || withControlsPlan) {
    const name = '.github/operations/catalog-next/china-retained-public-dto-serving-plan.json';
    const raw = await fs.readFile(path.join(root, name)); retainedPublicDtoPlan = JSON.parse(raw);
    await fs.writeFile(path.join(control, name), raw);
  }
  if (withControlsPlan) {
    const name = '.github/operations/catalog-next/china-retained-detail-filter-serving-plan.json';
    const raw = await fs.readFile(path.join(root, name)); retainedDetailFilterPlan = JSON.parse(raw);
    await fs.writeFile(path.join(control, name), raw);
  }
  if (codePlan) await fs.writeFile(path.join(control, '.github/operations/catalog-next/china-code-serving-plan.json'), JSON.stringify(codePlan));
  const calls = [];
  const runtimes = await checkoutChinaDailyRuntimes({root: control, runnerTemp: temporary, git(args) {
    calls.push(args);
    if (args[0] === 'worktree') mkdirSync(args[3]);
    else assert.deepEqual(args.slice(0, 3), ['fetch', '--no-tags', 'https://github.com/jeep-jim/AvtoCena.git']);
    return '';
  }});
  return {control, temporary, pricingPlan, servingPlan, codePlan, retainedPlan, retainedPublicDtoPlan, retainedDetailFilterPlan, runtimes, calls};
}

test('pricing and serving checkouts stay distinct and use the two exact reviewed revisions', async t => {
  const f = await fixture(t), worktrees = f.calls.filter(args => args[0] === 'worktree');
  assert.deepEqual(worktrees.map(args => args[4]), [f.pricingPlan.runtimeSha, ENCYCLOPEDIA_DOMAIN_SERVING_PLAN.runtimeSha,
    f.servingPlan.runtimeSha, ENCYCLOPEDIA_DOMAIN_SERVING_PLAN.runtimeSha]);
  assert.notEqual(worktrees[0][3], worktrees[1][3]);
  assert.equal(f.runtimes.pricingRuntimeSha, f.pricingPlan.runtimeSha); assert.equal(f.runtimes.runtimeSha, f.servingPlan.runtimeSha);
  assert.equal(await fs.readlink(path.join(f.runtimes.pricingRoot, 'node_modules')), path.join(f.control, 'node_modules'));
  assert.equal(await fs.readlink(path.join(f.runtimes.servingRoot, 'node_modules')), path.join(f.control, 'node_modules'));
  await assert.rejects(checkoutChinaDailyRuntimes({root: f.control, runnerTemp: f.temporary, git: () => assert.fail('no overwrite')}), /checkout_exists/);
});

test('the reviewed code plan adds one exact checkout and cannot infer a revision or change the pricing runtime', async t => {
  const f = await fixture(t, {withCodePlan: true}), worktrees = f.calls.filter(args => args[0] === 'worktree');
  assert.deepEqual(worktrees.map(args => args[4]), [f.pricingPlan.runtimeSha, ENCYCLOPEDIA_DOMAIN_SERVING_PLAN.runtimeSha,
    f.servingPlan.runtimeSha, f.codePlan.runtimeSha, ENCYCLOPEDIA_DOMAIN_SERVING_PLAN.runtimeSha]);
  assert.equal(new Set(worktrees.map(args => args[3])).size, 5);
  const planSet = await readChinaDailyPlans(f.control);
  assert.equal(selectChinaDailyServingPlan(planSet, f.codePlan.runtimeSha).runtimeTree, f.codePlan.runtimeTree);
  assert.equal(selectChinaDailyServingPlan(planSet, f.servingPlan.runtimeSha).runtimeTree, f.servingPlan.runtimeTree);
  assert.throws(() => selectChinaDailyServingPlan(planSet, 'e'.repeat(40)), /accepted_runtime/);
  const filename = path.join(f.control, '.github/operations/catalog-next/china-code-serving-plan.json');
  await fs.writeFile(filename, JSON.stringify({...f.codePlan, pricingRuntimeSha: 'e'.repeat(40)}));
  await assert.rejects(readChinaDailyPlans(f.control), /plans/);
  await fs.writeFile(filename, JSON.stringify(f.servingPlan));
  await assert.rejects(readChinaDailyPlans(f.control), /plans/);
});

test('the exact accepted release94 plan remains selectable beside its prospective DTO successor', async t => {
  const f = await fixture(t, {withRetainedPlan: true}), plans = await readChinaDailyPlans(f.control);
  const raw = await fs.readFile(path.join(f.control, '.github/operations/catalog-next/china-retained-serving-plan.json'));
  assert.equal(hash(raw), 'a57334e073447ba9cafd69fbf42f871db6724a5fafbfa20096f1991a2e34a76a');
  assert.equal(f.retainedPlan.runtimeSha, '1b7b6e655026b840f0ed9e1947c60bfd8218c9b4');
  assert.equal(f.codePlan.retainedRuntime, f.retainedPlan.runtimeSha);
  assert.equal(plans.servingPlans.length, 4);
  for (const plan of [f.servingPlan, f.codePlan, f.retainedPlan]) {
    assert.deepEqual(selectChinaDailyServingPlan(plans, plan.runtimeSha), plan);
    assert.equal(plan.pricingRuntimeSha, f.pricingPlan.runtimeSha);
    assert.equal(plan.pricingRuntimeTree, f.pricingPlan.runtimeTree);
  }
  for (const unknown of ['e'.repeat(40), f.retainedPlan.retainedRuntime])
    assert.throws(() => selectChinaDailyServingPlan(plans, unknown), /accepted_runtime/);
  const worktrees = f.calls.filter(args => args[0] === 'worktree');
  assert.deepEqual(worktrees.map(args => args[4]), [f.pricingPlan.runtimeSha,
    ENCYCLOPEDIA_DOMAIN_SERVING_PLAN.runtimeSha, f.servingPlan.runtimeSha, f.codePlan.runtimeSha,
    ENCYCLOPEDIA_DOMAIN_SERVING_PLAN.runtimeSha, f.retainedPlan.runtimeSha]);
  assert.equal(new Set(worktrees.map(args => args[3])).size, 6);
  assert.equal(f.runtimes.servingRoots[f.retainedPlan.runtimeSha],
    path.join(f.temporary, 'china-serving-runtime-' + f.retainedPlan.runtimeSha));
  assert.deepEqual(f.calls.filter(args => args[0] === 'fetch').map(args => args[3]),
    [...new Set([f.pricingPlan.retainedRuntime, f.pricingPlan.runtimeSha,
      f.servingPlan.runtimeSha, f.codePlan.runtimeSha, ENCYCLOPEDIA_DOMAIN_SERVING_PLAN.runtimeSha,
      f.retainedPlan.runtimeSha])]);
});

test('retained-plan corruption, missing bindings and duplicate runtimes stop before storage or checkout', async t => {
  const cases = [
    ['missing', 'retained_plan_required', async (f, files) => fs.unlink(files.retained)],
    ['changed bytes', 'retained_plan_source', async (f, files) => fs.appendFile(files.retained, '\n')],
    ['changed historical source', 'retained_plan_source', async (f, files) => {
      f.retainedPlan.source.receiptSha256 = 'f'.repeat(64); await fs.writeFile(files.retained, JSON.stringify(f.retainedPlan));
    }],
    ['orphan archive', 'retained_plan_profile', async (f, files) => fs.unlink(files.code)],
    ['unknown candidate retaining release94', 'retained_plan_profile', (f) => { f.codePlan.runtimeSha = 'e'.repeat(40); }],
    ['candidate tree', 'retained_plan_profile', (f) => { f.codePlan.runtimeTree = 'e'.repeat(40); }],
    ['candidate diff', 'retained_plan_profile', (f) => { f.codePlan.runtimeDiffSha256 = 'e'.repeat(64); }],
    ['candidate files', 'retained_plan_profile', (f) => { f.codePlan.runtimeFiles.pop(); }],
    ['direct predecessor', 'retained_plan_profile', (f) => { f.codePlan.retainedRuntime = f.servingPlan.runtimeSha; }],
    ['candidate policy', 'retained_plan_profile', (f) => { delete f.codePlan.countAcceptance; }],
    ['candidate pricing', 'plans', (f) => { f.codePlan.pricingRuntimeSha = 'e'.repeat(40); }],
    ['pricing tree', 'plans', (f) => { f.pricingPlan.runtimeTree = 'e'.repeat(40); }],
    ['duplicate retained', 'plans', (f) => { f.servingPlan = structuredClone(f.retainedPlan); }],
    ['duplicate candidate', 'plans', (f) => { f.servingPlan = structuredClone(f.codePlan); }],
    ['missing with malformed predecessor', 'retained_plan_required', async (f, files) => {
      f.codePlan.retainedRuntime = f.servingPlan.runtimeSha; await fs.unlink(files.retained);
    }],
    ['missing with unknown candidate retaining release94', 'retained_plan_required', async (f, files) => {
      f.codePlan.runtimeSha = 'e'.repeat(40); await fs.unlink(files.retained);
    }],
  ];
  for (const [label, code, change] of cases) await t.test(label, async t => {
    const f = await fixture(t, {withRetainedPlan: true}), directory = path.join(f.control, '.github/operations/catalog-next');
    const files = {retained: path.join(directory, 'china-retained-serving-plan.json'), code: path.join(directory, 'china-code-serving-plan.json')};
    await change(f, files);
    for (const [name, plan] of [['china-plan.json', f.pricingPlan], ['china-serving-plan.json', f.servingPlan],
      ...(label === 'orphan archive' ? [] : [['china-code-serving-plan.json', f.codePlan]])])
      await fs.writeFile(path.join(directory, name), JSON.stringify(plan));
    const expected = new RegExp('^china_daily_entry_' + code + '$');
    await assert.rejects(readChinaDailyPlans(f.control), error => expected.test(error.message));
    await assert.rejects(checkoutChinaDailyRuntimes({root: f.control, runnerTemp: f.temporary,
      git: () => assert.fail('invalid plans cannot fetch or create a checkout')}), error => expected.test(error.message));
    await assert.rejects(runChinaDailyEntry({root: f.control,
      environment: {...env('schedule'), JSON_STORAGE_DRIVER: 'object', RUNNER_TEMP: f.temporary}, capabilities: {
        verifyInvocation: () => ({version: 1, event: 'schedule', sourceSha: sha}), verifyBaselines: () => {},
        createStorage: () => assert.fail('invalid plans cannot access storage'),
        createRelease: () => assert.fail('invalid plans cannot create a host adapter'),
        runCycle: () => assert.fail('invalid plans cannot acquire a lease or enter a source cycle'),
      }}), error => expected.test(error.message));
  });
});

test('the direct detail/filter successor keeps immutable public DTO and release94 plans selectable with shared exact pricing', async t => {
  const f=await fixture(t,{withFollowupPlan:true}),plans=await readChinaDailyPlans(f.control);
  const raw=await fs.readFile(path.join(f.control,'.github/operations/catalog-next/china-retained-public-dto-serving-plan.json'));
  assert.equal(raw.length,18580);assert.equal(hash(raw),'6b9a848aec11209688f363ccb7a03f873b539ff5d320375e1418299ce9560fc5');
  assert.equal(plans.servingPlans.length,5);
  assert.equal(f.codePlan.retainedRuntime,f.retainedPublicDtoPlan.runtimeSha);
  assert.equal(f.retainedPublicDtoPlan.retainedRuntime,f.retainedPlan.runtimeSha);
  for(const plan of [f.servingPlan,f.codePlan,f.retainedPlan,f.retainedPublicDtoPlan]){
    assert.deepEqual(selectChinaDailyServingPlan(plans,plan.runtimeSha),plan);
    assert.equal(plan.pricingRuntimeSha,f.pricingPlan.runtimeSha);assert.equal(plan.pricingRuntimeTree,f.pricingPlan.runtimeTree);
  }
  const checkouts=f.calls.filter(args=>args[0]==='worktree');
  assert.deepEqual(checkouts.map(args=>args[4]),[f.pricingPlan.runtimeSha,ENCYCLOPEDIA_DOMAIN_SERVING_PLAN.runtimeSha,
    ...plans.servingPlans.map(p=>p.runtimeSha)]);
  assert.equal(new Set(checkouts.map(args=>args[3])).size,7);
  assert.throws(()=>selectChinaDailyServingPlan(plans,'e'.repeat(40)),/accepted_runtime/);
});

test('missing, orphaned or altered public DTO archive and malformed successor fail before checkout, storage, lease or host', async t => {
  const cases=[
    ['missing DTO','retained_public_dto_plan_required',async(f,x)=>fs.unlink(x.dto)],
    ['changed DTO bytes','retained_public_dto_plan_source',async(f,x)=>fs.appendFile(x.dto,'\n')],
    ['changed DTO predecessor','retained_public_dto_plan_source',async(f,x)=>{f.retainedPublicDtoPlan.retainedRuntime=f.servingPlan.runtimeSha;await fs.writeFile(x.dto,JSON.stringify(f.retainedPublicDtoPlan));}],
    ['changed DTO pricing','retained_public_dto_plan_source',async(f,x)=>{f.retainedPublicDtoPlan.pricingRuntimeSha='e'.repeat(40);await fs.writeFile(x.dto,JSON.stringify(f.retainedPublicDtoPlan));}],
    ['missing release94','retained_plan_required',async(f,x)=>fs.unlink(x.old)],
    ['changed release94','retained_plan_source',async(f,x)=>fs.appendFile(x.old,'\n')],
    ['orphan DTO archive','retained_public_dto_plan_profile',f=>{f.codePlan=structuredClone(f.retainedPublicDtoPlan);}],
    ['unknown candidate','retained_public_dto_plan_profile',f=>{f.codePlan.runtimeSha='e'.repeat(40);}],
    ['wrong tree','retained_public_dto_plan_profile',f=>{f.codePlan.runtimeTree='e'.repeat(40);}],
    ['wrong diff','retained_public_dto_plan_profile',f=>{f.codePlan.runtimeDiffSha256='e'.repeat(64);}],
    ['missing file','retained_public_dto_plan_profile',f=>{f.codePlan.runtimeFiles.pop();}],
    ['wrong predecessor','retained_public_dto_plan_profile',f=>{f.codePlan.retainedRuntime=f.retainedPlan.runtimeSha;}],
    ['wrong policy','retained_public_dto_plan_profile',f=>{delete f.codePlan.countAcceptance;}],
    ['candidate pricing','plans',f=>{f.codePlan.pricingRuntimeSha='e'.repeat(40);}],
    ['pricing tree','plans',f=>{f.pricingPlan.runtimeTree='e'.repeat(40);}],
    ['duplicate DTO','plans',f=>{f.servingPlan=structuredClone(f.retainedPublicDtoPlan);}],
    ['duplicate release94','plans',f=>{f.servingPlan=structuredClone(f.retainedPlan);}],
    ['duplicate candidate','plans',f=>{f.servingPlan=structuredClone(f.codePlan);}],
    ['missing DTO with wrong predecessor','retained_public_dto_plan_required',async(f,x)=>{f.codePlan.retainedRuntime=f.servingPlan.runtimeSha;await fs.unlink(x.dto);}],
    ['missing DTO with unknown candidate retaining69','retained_public_dto_plan_required',async(f,x)=>{f.codePlan.runtimeSha='e'.repeat(40);await fs.unlink(x.dto);}],
  ];
  for(const [label,code,change] of cases)await t.test(label,async t=>{
    const f=await fixture(t,{withFollowupPlan:true}),directory=path.join(f.control,'.github/operations/catalog-next');
    await change(f,{dto:path.join(directory,'china-retained-public-dto-serving-plan.json'),old:path.join(directory,'china-retained-serving-plan.json')});
    for(const [name,plan] of [['china-plan.json',f.pricingPlan],['china-serving-plan.json',f.servingPlan],['china-code-serving-plan.json',f.codePlan]])
      await fs.writeFile(path.join(directory,name),JSON.stringify(plan));
    const expected=new RegExp('^china_daily_entry_'+code+'$');
    await assert.rejects(readChinaDailyPlans(f.control),error=>expected.test(error.message));
    await assert.rejects(checkoutChinaDailyRuntimes({root:f.control,runnerTemp:f.temporary,git:()=>assert.fail('no invalid checkout')}),error=>expected.test(error.message));
    await assert.rejects(runChinaDailyEntry({root:f.control,environment:{...env('schedule'),JSON_STORAGE_DRIVER:'object',RUNNER_TEMP:f.temporary},capabilities:{
      verifyInvocation:()=>({version:1,event:'schedule',sourceSha:sha}),verifyBaselines:()=>{},
      createStorage:()=>assert.fail('no invalid storage'),createRelease:()=>assert.fail('no invalid host'),runCycle:()=>assert.fail('no invalid lease or source'),
    }}),error=>expected.test(error.message));
  });
});

function accepted(f, {sourceObservedAt = '2026-11-24T09:00:00Z', acceptedAt = '2026-11-24T10:00:00Z',
  generation = 100, runtimeSha = f.servingPlan.runtimeSha} = {}) {
  const nonce = 'b'.repeat(32), at = acceptedAt;
  const ref = {market: 'china', generationId: `gen_china_${generation}_1`, owner: {runId: String(generation), attempt: '1', revision: sha},
    receiptSha256: '1'.repeat(64), sourceDescriptorSha256: '2'.repeat(64), generationManifestSha256: '3'.repeat(64),
    sourceCursor: 100, sourceObservedAt, runtimeSha,
    pricingRuntimeSha: f.pricingPlan.runtimeSha, imageId: 'sha256:' + '4'.repeat(64)};
  // Test-only representation of a receipt read from an authenticated host.
  const receipt = Buffer.from(JSON.stringify({version: 1, kind: 'china-host-acceptance-v1', release: ref.runtimeSha,
    pricingRuntimeSha: ref.pricingRuntimeSha, generationId: ref.generationId, generationManifestSha256: ref.generationManifestSha256,
    privateGenerationReceiptSha256: ref.receiptSha256, sourceDescriptorSha256: ref.sourceDescriptorSha256,
    sourceCursor: ref.sourceCursor, sourceObservedAt: ref.sourceObservedAt, imageId: ref.imageId, nonce,
    acceptedAt: at, retainedContainerId: '5'.repeat(64), browser: {release: ref.runtimeSha, nonce, passed: true,
      functionalPassed: true, speedPassed: true, reportSha256: '6'.repeat(64), speedReportSha256: '7'.repeat(64), detailsReportSha256: '8'.repeat(64)}}));
  const value = {version: 1, kind: 'china-accepted-state-v1', market: 'china', revision: 2, pending: null, rollback: null,
    current: {...ref, proof: {kind: 'china-accepted-proof-v1', hostReceiptBase64: receipt.toString('base64'), hostReceiptSha256: hash(receipt)}},
    commit: {nonce, intentSha256: '9'.repeat(64), previousETag: null, previousStateSha256: null, acceptedAt: at}};
  return {found: true, etag: '"native-accepted"', sha256: hash(JSON.stringify(ordered(value))), value};
}

function resolvedPublication(input, previous = {found: false, etag: null, sha256: null, value: null}) {
  const {proof, ...candidate} = input.value.current;
  const pending = {version: 1, kind: 'china-publication-intent-v1', market: 'china',
    revision: (previous.value?.revision ?? 0) + 1, nonce: input.value.commit.nonce, owner: candidate.owner,
    createdAt: input.value.commit.acceptedAt, candidate, previous, status: 'pending', resolution: null};
  const value = {...input.value, revision: (previous.value?.revision ?? 0) + 2, rollback: previous.value?.current ?? null,
    commit: {...input.value.commit, intentSha256: hash(JSON.stringify(ordered(pending))),
      previousETag: previous.etag, previousStateSha256: previous.sha256}};
  const observation = {found: true, etag: '"accepted-' + candidate.owner.runId + '"',
    sha256: hash(JSON.stringify(ordered(value))), value};
  const intentValue = {...pending, status: 'committed', resolution: {kind: 'accepted', at: value.commit.acceptedAt,
    acceptedETag: observation.etag, acceptedSha256: observation.sha256, hostReceiptSha256: proof.hostReceiptSha256}};
  const publication = {accepted: observation, intent: {found: true, etag: '"intent-' + candidate.owner.runId + '"',
    sha256: hash(JSON.stringify(ordered(intentValue))), value: intentValue}};
  assert.equal(inspectChinaPublicationState(publication).status, 'resolved');
  return publication;
}

for (const retained of [false, true, 'publicDto', 'detailFilter']) test('not_due entry bounds pending cleanup, defers missing metadata and stops expired cleanup before host or queue access'
  + (retained === 'detailFilter' ? ' on archived accepted7362 predecessor' : retained === 'publicDto' ? ' on archived public DTO predecessor' : retained ? ' on accepted release94' : ''), async t => {
  const f = await fixture(t, {withRetainedPlan: retained === true, withFollowupPlan: retained === 'publicDto', withControlsPlan: retained === 'detailFilter'}), trace = [], logs = [];
  const activeRuntime = (retained === 'detailFilter' ? f.retainedDetailFilterPlan : retained === 'publicDto' ? f.retainedPublicDtoPlan : retained ? f.retainedPlan : f.servingPlan).runtimeSha;
  let publication, clock = '2026-11-24T12:05:00.000Z', deadlineAvailable = true, sequence = 0, deadlineReads = 0;
  for (const generation of [101, 102, 103]) publication = resolvedPublication(accepted(f, {generation, runtimeSha: activeRuntime,
    sourceObservedAt: '2026-11-24T11:00:00.000Z', acceptedAt: '2026-11-24T12:00:00.000Z'}), publication?.accepted);
  const objects = new Map(Object.entries(publication)), writes = [];
  const absent = () => ({found: false, etag: null, sha256: null, value: null});
  const storage = {
    assertPrivateBucket: async () => ({verified: true}),
    read: async name => structuredClone(objects.get(name) ?? absent()),
    async compareAndSwap(name, previous, value) {
      assert.equal(name, 'lease', 'cleanup cannot replace an accepted publication');
      const prior = objects.get(name) ?? absent(); assert.equal(prior.etag, previous.etag); assert.equal(prior.sha256, previous.sha256);
      writes.push(name); objects.set(name, {found: true, etag: '"not-due-' + ++sequence + '"',
        sha256: hash(JSON.stringify(ordered(value))), value: structuredClone(value)});
    },
  };
  const capabilities = {
    verifyInvocation: () => ({version: 1, event: 'schedule', sourceSha: sha}), verifyBaselines: () => {}, createStorage: () => storage,
    runtimeGit: directory => args => { assert.equal(directory, f.runtimes.pricingRoot);
      return args[0] === 'diff' ? '' : args[1] === 'HEAD' ? f.pricingPlan.runtimeSha : f.pricingPlan.runtimeTree; },
    verifyCompatibility: async input => {
      assert.equal(input.servingPlan.runtimeSha, activeRuntime);
      assert.equal(input.runtimeRoot, f.runtimes.servingRoots[activeRuntime]);
    },
    createRelease: () => ({
      stageRelease: async () => assert.fail('not_due cannot stage a publication'),
      recoverRelease: async () => assert.fail('the fixture is already resolved'),
      retireTerminalAppImage: async () => assert.fail('not_due cannot retire an application image'),
      retireHost: async input => {
        trace.push('host'); await input.assertAuthority();
        assert.deepEqual(await input.readState(), publication);
        return {completed: true, retiredContainers: 0, filesDeleted: 0, freedBytes: 0};
      },
    }),
    readDeadline: async () => {
      deadlineReads++;
      if (!deadlineAvailable) throw Error('private-github-metadata-error');
      return '2026-11-24T18:00:00.000Z';
    },
    collectRetired: async input => {
      trace.push(input.mode);
      if (input.mode === 'enqueue-only') {
        assert.equal(input.collectionPolicy, undefined); assert.equal(input.deadlineAt, undefined);
        assert.equal(input.beforeCollect, undefined);
        return {market: 'china', completed: true, status: 'remembered', witnessRemembered: true, pending: 1};
      }
      assert.equal(input.collectionPolicy, REG_RETENTION_COLLECTION_POLICY);
      assert.equal(input.deadlineAt, '2026-11-24T12:28:00.000Z');
      assert.deepEqual(input.acceptedPublication, publication); assert.equal(typeof input.beforeCollect, 'function');
      if (clock === '2026-11-24T12:28:00.000Z') return maintainChinaGenerationGcQueue({...input, now: () => clock,
        queueStorage: Object.fromEntries(['assertPrivateBucket', 'readQueue', 'compareAndSwapQueue', 'readTask', 'createTask', 'deleteTask']
          .map(name => [name, () => assert.fail('expired cleanup must not access queue storage')]))});
      await input.beforeCollect({previousAccepted: input.previousAccepted, acceptedPublication: input.acceptedPublication,
        readState: input.readState, assertAuthority: input.assertAuthority});
      return {market: 'china', completed: true, status: 'complete', pending: 0, deletedObjects: 0};
    },
    runCycle: input => runChinaDailyCycle({...input, now: () => clock, scheduleHeartbeat: () => () => {},
      prepare: async () => assert.fail('pending cleanup cannot prepare the supplier source')}),
  };
  const invoke = () => runChinaDailyEntry({root: f.control, environment: {...env('schedule'),
    RUNNER_TEMP: f.temporary, JSON_STORAGE_DRIVER: 'object'}, capabilities, log: value => logs.push(value)});
  const drained = await invoke();
  assert.equal(drained.status, 'not_due'); assert.equal(drained.retention.completed, true);
  assert.equal(drained.cleanupMode, 'drain');
  assert.equal(drained.cleanupDeadlineAt, '2026-11-24T12:28:00.000Z'); assert.deepEqual(trace, ['enqueue-only', 'drain', 'host']);
  deadlineAvailable = false; clock = '2026-11-24T12:06:00.000Z'; trace.length = 0;
  const deferred = await invoke();
  assert.equal(deferred.status, 'not_due'); assert.equal(deferred.cleanupDeadlineAt, null);
  assert.equal(deferred.cleanupMode, 'deferred');
  assert.deepEqual(deferred.retention, {status: 'deferred', completed: false, errorCode: 'china_daily_cleanup_deadline_unavailable'});
  assert.equal(deferred.retentionResume.pending, 1); assert.deepEqual(trace, ['enqueue-only']);
  deadlineAvailable = true; clock = '2026-11-24T12:28:00.000Z'; trace.length = 0;
  const expired = await invoke();
  assert.equal(expired.status, 'not_due'); assert.equal(expired.retention.status, 'deadline');
  assert.equal(expired.cleanupMode, 'drain');
  assert.equal(expired.retention.completed, false); assert.equal(expired.retentionResume.pending, 1);
  assert.deepEqual(trace, ['enqueue-only', 'drain']); assert.equal(deadlineReads, 3, 'each run reads job metadata only once');
  for (const result of [drained, deferred, expired]) {
    assert.equal(result.published, false); assert.equal(result.sourcePrepared, false); assert.equal(result.leaseReleased, true);
  }
  assert.equal(writes.length, 6); assert(writes.every(name => name === 'lease'));
  assert.deepEqual({accepted: await storage.read('accepted'), intent: await storage.read('intent')}, publication);
  assert(!JSON.stringify(logs).includes('private-github-metadata-error'));
});

for (const selected of ['base', 'retained', 'candidate', 'publicDto', 'followup', 'detailFilter', 'controls']) test('primary and catch-up events skip preparation in a fresh source window and still prepare in the next window'
  + (selected === 'base' ? '' : ' on ' + selected + ' runtime'), async t => {
  const f = await fixture(t, {withCodePlan: true, withRetainedPlan: ['retained','candidate'].includes(selected),
    withFollowupPlan: ['publicDto','followup'].includes(selected), withControlsPlan: ['detailFilter','controls'].includes(selected)});
  const activeRuntime = (selected === 'base' ? f.servingPlan : selected === 'retained' ? f.retainedPlan
    : selected === 'publicDto' ? f.retainedPublicDtoPlan : selected === 'detailFilter' ? f.retainedDetailFilterPlan : f.codePlan).runtimeSha;
  const initial = accepted(f, {runtimeSha: activeRuntime,
    sourceObservedAt: '2026-11-25T14:05:00.000Z', acceptedAt: '2026-11-25T14:10:00.000Z'});
  const empty = () => ({found: false, etag: null, sha256: null, value: null});
  const objects = new Map([['accepted', initial]]), writes = [];
  let sequence = 0, clock, schedule, preparations = 0;
  const storage = {
    async assertPrivateBucket() { return {verified: true}; },
    async read(name) { assert.ok(['accepted', 'intent', 'lease'].includes(name)); return structuredClone(objects.get(name) ?? empty()); },
    async compareAndSwap(name, previous, value) {
      assert.equal(name, 'lease', 'fresh checks cannot replace accepted data or reserve a publication');
      const prior = objects.get(name) ?? empty();
      assert.equal(prior.etag, previous.etag); assert.equal(prior.found, previous.found);
      writes.push(name);
      objects.set(name, {found: true, etag: '"schedule-' + ++sequence + '"',
        sha256: hash(JSON.stringify(ordered(value))), value: structuredClone(value)});
    },
  };
  const capabilities = {
    verifyInvocation: ({environment}) => verifyChinaDailyInvocation({environment, git, event: {schedule}}),
    verifyBaselines: () => {}, createStorage: () => storage,
    runtimeGit: directory => args => { assert.equal(directory, f.runtimes.pricingRoot);
      return args[0] === 'diff' ? '' : args[1] === 'HEAD' ? f.pricingPlan.runtimeSha : f.pricingPlan.runtimeTree; },
    verifyCompatibility: async input => {
      assert.equal(input.servingPlan.runtimeSha, activeRuntime);
      assert.equal(input.runtimeRoot, f.runtimes.servingRoots[activeRuntime]);
    },
    createRelease: input => {
      assert.equal(input.servingPlan.runtimeSha, initial.value.current.runtimeSha, 'an unaccepted code plan cannot select the daily image');
      return {stageRelease: async () => assert.fail('no stage before preparation'),
        recoverRelease: async () => assert.fail('no host recovery for stable accepted state'),
        retireHost: async () => assert.fail('no retirement without publication'),
        retireTerminalAppImage: async () => assert.fail('not_due cannot retire any application image')};
    },
    readDeadline: async () => null,
    collectRetired: async input => { assert.equal(input.mode, 'enqueue-only');
      return {completed: true, market: 'china', status: 'no_pending'}; },
    runCycle: input => {
      assert.equal(input.trigger, 'schedule');
      return runChinaDailyCycle({...input, now: () => clock, scheduleHeartbeat: () => () => {},
        prepare: async () => { preparations++; throw Error('china_prepare_fixture_stop_before_source'); }});
    },
  };
  const invoke = () => runChinaDailyEntry({root: f.control, environment: {...env('schedule'),
    RUNNER_TEMP: f.temporary, JSON_STORAGE_DRIVER: 'object'}, capabilities});
  for (const [cron, at] of [
    ['0 14 * * *', '2026-11-25T14:11:00.000Z'],
    ...['2026-11-25T15:17:00.000Z', '2026-11-25T18:17:00.000Z', '2026-11-25T21:17:00.000Z',
      '2026-11-26T00:17:00.000Z', '2026-11-26T03:17:00.000Z', '2026-11-26T06:17:00.000Z',
      '2026-11-26T09:17:00.000Z', '2026-11-26T12:17:00.000Z']
      .map(at => ['17 0,3,6,9,12,15,18,21 * * *', at]),
  ]) {
    schedule = cron; clock = at;
    const result = await invoke();
    assert.equal(result.status, 'not_due'); assert.equal(result.sourcePrepared, false);
    assert.equal(result.cleanupMode, 'enqueue-only'); assert.equal(result.cleanupDeadlineAt, null);
    assert.equal(result.published, false); assert.equal(result.applicationBuilds, 0);
    assert.equal(result.leaseReleased, true); assert.equal(preparations, 0, 'source preparation is never entered while not due');
    assert.deepEqual(await storage.read('accepted'), initial);
  }
  assert.equal(writes.length, 18, 'each fresh check only acquires and releases its lease');
  clock = '2026-11-26T15:17:00.000Z';
  await assert.rejects(invoke(), error => error.message === 'china_prepare_fixture_stop_before_source'
    && error.report.published === false && error.report.leaseReleased === true);
  assert.equal(preparations, 1, 'the catch-up schedule reaches preparation once the next source window is due');
  assert.deepEqual(await storage.read('accepted'), initial);
});

for (const selected of ['retained', 'candidate', 'publicDto', 'followup', 'detailFilter', 'controls']) test('due source preparation keeps the accepted ' + selected + ' runtime and image at the real stage boundary', async t => {
  const f = await fixture(t, {withRetainedPlan: ['retained','candidate'].includes(selected),
    withFollowupPlan: ['publicDto','followup'].includes(selected), withControlsPlan: ['detailFilter','controls'].includes(selected)});
  const plan = selected === 'retained' ? f.retainedPlan : selected === 'publicDto' ? f.retainedPublicDtoPlan : selected === 'detailFilter' ? f.retainedDetailFilterPlan : f.codePlan;
  const clock = '2026-11-26T14:00:00.000Z', initial = accepted(f, {runtimeSha: plan.runtimeSha,
    sourceObservedAt: '2026-11-25T14:05:00.000Z', acceptedAt: '2026-11-25T14:10:00.000Z'});
  const empty = () => ({found: false, etag: null, sha256: null, value: null});
  const objects = new Map([['accepted', initial]]), events = [];
  let sequence = 0;
  const storage = {assertPrivateBucket: async () => ({verified: true}),
    read: async name => structuredClone(objects.get(name) ?? empty()),
    async compareAndSwap(name, previous, value) {
      assert.equal(name, 'lease', 'the fixture stops at staging before any publication reservation');
      assert.deepEqual(previous, objects.get(name) ?? empty());
      objects.set(name, {found: true, etag: '"due-' + ++sequence + '"',
        sha256: hash(JSON.stringify(ordered(value))), value: structuredClone(value)});
    }};
  const capabilities = {
    verifyInvocation: ({environment}) => verifyChinaDailyInvocation({environment, git, event: {schedule: '0 14 * * *'}}),
    verifyBaselines: () => {}, createStorage: () => storage,
    runtimeGit: directory => args => { assert.equal(directory, f.runtimes.pricingRoot);
      return args[0] === 'diff' ? '' : args[1] === 'HEAD' ? f.pricingPlan.runtimeSha : f.pricingPlan.runtimeTree; },
    verifyCompatibility: async input => {
      assert.deepEqual(input.servingPlan, plan);
      assert.equal(input.runtimeRoot, f.runtimes.servingRoots[plan.runtimeSha]);
    },
    createRelease: input => {
      assert.deepEqual(input.servingPlan, plan);
      return {async stageRelease(args) {
        events.push('stage'); await args.assertAuthority();
        assert.deepEqual(args.previous, initial);
        assert.equal(args.candidate.runtimeSha, initial.value.current.runtimeSha);
        assert.equal(args.candidate.imageId, initial.value.current.imageId);
        assert.equal(args.candidate.pricingRuntimeSha, f.pricingPlan.runtimeSha);
        assert.notEqual(args.candidate.generationId, initial.value.current.generationId);
        throw Error('china_daily_fixture_stop_before_host');
      }, recoverRelease: () => assert.fail('resolved source cannot need recovery'),
      retireHost: () => assert.fail('no historical retirement in this fixture'),
      retireTerminalAppImage: () => assert.fail('no historical image retirement in this fixture')};
    },
    readDeadline: async () => '2026-11-26T20:00:00.000Z',
    collectRetired: async input => {
      assert.equal(input.mode, 'enqueue-only'); return {completed: true, market: 'china', status: 'remembered', pending: 0};
    },
    runCycle: input => runChinaDailyCycle({...input, now: () => clock, scheduleHeartbeat: () => () => {},
      async prepare(args) {
        events.push('prepare'); await args.assertAuthority();
        assert.equal(args.runtimeRoot, f.runtimes.pricingRoot);
        assert.equal(args.plan.runtimeSha, f.pricingPlan.runtimeSha);
        const prior = args.sourceSelection.generation;
        assert.deepEqual(prior, initial.value.current);
        const generationId = `gen_china_${args.owner.runId}_${args.owner.attempt}`;
        const binding = {generationId, sourceDescriptorSha256: 'c'.repeat(64), generationManifestSha256: 'd'.repeat(64)};
        return {completed: true, published: false, liveCatalogWrites: 0, encyclopediaWrites: 0,
          calculatorFormulaChanges: 0, deletions: 0,
          sourceInput: {kind: 'accepted-generation', ...Object.fromEntries(['owner', 'generationId', 'receiptSha256',
            'sourceDescriptorSha256', 'runtimeSha', 'pricingRuntimeSha', 'sourceCursor', 'sourceObservedAt'].map(key => [key, prior[key]]))},
          privateGeneration: {...binding, owner: args.owner, receiptSha256: 'e'.repeat(64)},
          source: {supplierLatestVerified: true, sourceCursor: prior.sourceCursor + 1,
            sourceObservedAt: clock, sourceDescriptorSha256: binding.sourceDescriptorSha256},
          runtime: {runtimeSha: f.pricingPlan.runtimeSha}, pricing: {...binding, runtimeSha: f.pricingPlan.runtimeSha}};
      }}),
  };
  await assert.rejects(runChinaDailyEntry({root: f.control, environment: {...env('schedule'),
    RUNNER_TEMP: f.temporary, JSON_STORAGE_DRIVER: 'object'}, capabilities}), error => {
    assert.equal(error.message, 'china_daily_fixture_stop_before_host');
    assert.equal(error.report.sourcePrepared, true); assert.equal(error.report.published, false);
    assert.equal(error.report.applicationBuilds, 0); assert.equal(error.report.leaseReleased, true); return true;
  });
  assert.deepEqual(events, ['prepare', 'stage']);
  assert.deepEqual(await storage.read('accepted'), initial);
  assert.equal(sequence, 2, 'the real cycle acquires and releases only its own lease');
});

test('recovery of a code publication selects the new reviewed adapter before the single subsequent daily stage', async t => {
  const f = await fixture(t, {withCodePlan: true}), initial = accepted(f), recovered = accepted({...f, servingPlan: f.codePlan});
  const {proof: _proof, ...codeCandidate} = recovered.value.current;
  const events = [], verifications = [], creations = [];
  let preparations = 0;
  const storage = {assertPrivateBucket: async () => ({verified: true}), read: async () => initial,
    compareAndSwap: async () => assert.fail('this test substitutes the cycle, not the host proof protocol')};
  const capabilities = {
    verifyInvocation: async () => ({version: 1, event: 'workflow_dispatch', sourceSha: sha}), verifyBaselines: () => {},
    runtimeGit: directory => args => { assert.equal(directory, f.runtimes.pricingRoot);
      return args[0] === 'diff' ? '' : args[1] === 'HEAD' ? f.pricingPlan.runtimeSha : f.pricingPlan.runtimeTree; },
    verifyCompatibility: async input => {
      verifications.push(input.servingPlan.runtimeSha);
      assert.equal(input.runtimeRoot, f.runtimes.servingRoots[input.servingPlan.runtimeSha]);
    },
    createStorage: () => storage, readDeadline: async () => '2026-11-25T18:00:00Z',
    createRelease: input => {
      const runtime = input.servingPlan.runtimeSha; creations.push(runtime);
      return {
        async recoverRelease(args) {
          assert.equal(runtime, f.codePlan.runtimeSha); assert.equal(args.intent.value.candidate.runtimeSha, runtime);
          events.push('recover-new'); return {kind: 'accepted', testOnlyRecoveredReference: recovered.value.current};
        },
        async stageRelease(args) {
          assert.equal(runtime, f.codePlan.runtimeSha); assert.equal(args.previous.value.current.runtimeSha, runtime);
          events.push('stage-new'); return {candidate: args.candidate};
        },
        retireHost: async () => assert.fail('no retirement requested'),
        retireTerminalAppImage: async () => assert.fail('no terminal image cleanup requested'),
      };
    },
    runCycle: async input => {
      assert.equal(input.plan.runtimeSha, f.pricingPlan.runtimeSha);
      const result = await input.recoverRelease({intent: {value: {candidate: codeCandidate}}, assertAuthority: async () => {}});
      assert.equal(result.kind, 'accepted');
      preparations++;
      await input.stageRelease({previous: recovered, candidate: {...codeCandidate, generationId: 'gen_china_101_1'},
        assertAuthority: async () => {}});
      return {kind: 'china-daily-cycle-v1', completed: true, market: 'china', published: true, status: 'accepted'};
    },
  };
  const result = await runChinaDailyEntry({root: f.control, environment: {...env('workflow_dispatch'),
    RUNNER_TEMP: f.temporary, JSON_STORAGE_DRIVER: 'object'}, capabilities});
  assert.equal(result.status, 'accepted'); assert.equal(preparations, 1);
  assert.deepEqual(events, ['recover-new', 'stage-new']);
  assert.deepEqual(creations, [f.servingPlan.runtimeSha, f.codePlan.runtimeSha]);
  assert.deepEqual(verifications, creations);
  capabilities.runCycle = async input => input.recoverRelease({intent: {value: {candidate: {...codeCandidate, runtimeSha: 'e'.repeat(40)}}},
    assertAuthority: async () => {}});
  await assert.rejects(runChinaDailyEntry({root: f.control, environment: {...env('workflow_dispatch'),
    RUNNER_TEMP: f.temporary, JSON_STORAGE_DRIVER: 'object'}, capabilities}), /accepted_runtime/);
});

async function historicalRetirementFixture(t, historicalRuntime, {imageCleanup = false} = {}) {
  const f = await fixture(t, {withCodePlan: true}), creations = [], events = [];
  let historical;
  for (const generation of [100, 101, 102]) historical = resolvedPublication(
    accepted(f, {generation, runtimeSha: historicalRuntime}), historical?.accepted);
  const witness = {previousAccepted: historical.intent.value.previous, acceptedPublication: historical};
  assert.equal(validateChinaGenerationRetirementWitness(witness).reference.generationId, 'gen_china_100_1');
  const fresh = resolvedPublication(accepted(f, {generation: 103,
    ...(imageCleanup ? {runtimeSha: f.codePlan.runtimeSha} : {})}), historical.accepted);
  const state = {current: fresh, assertions: 0, reads: 0, retired: 0, refuseAuthorityAt: 0};
  const args = {...(imageCleanup ? {publication: fresh} : witness),
    async readState() { state.reads++; events.push('fresh-state'); return state.current; },
    async assertAuthority() {
      state.assertions++; events.push('authority');
      if (state.refuseAuthorityAt === state.assertions) throw Error('china_daily_state_changed');
    }};
  const before = structuredClone(witness), checkoutCalls = structuredClone(f.calls);
  const capabilities = {
    verifyInvocation: async () => ({version: 1, event: 'workflow_dispatch', sourceSha: sha}), verifyBaselines: () => {},
    runtimeGit: directory => argv => { assert.equal(directory, f.runtimes.pricingRoot);
      return argv[0] === 'diff' ? '' : argv[1] === 'HEAD' ? f.pricingPlan.runtimeSha : f.pricingPlan.runtimeTree; },
    verifyCompatibility: async input => { assert.equal(input.servingPlan.runtimeSha, fresh.accepted.value.current.runtimeSha); },
    createStorage: () => ({assertPrivateBucket: async () => ({verified: true}), read: async name => {
      assert.equal(name, 'accepted'); return fresh.accepted;
    }, compareAndSwap: async () => assert.fail('adapter selection must not write publication state')}),
    readDeadline: async () => '2026-11-24T18:00:00.000Z',
    createRelease: input => {
      creations.push(input.servingPlan.runtimeSha);
      return {stageRelease: async () => assert.fail('retirement cannot stage or build'),
        recoverRelease: async () => assert.fail('retirement cannot recover a publication'),
        async retireHost(received) {
          state.retired++; events.push('retire'); assert.equal(received, args);
          assert.equal(received.previousAccepted, witness.previousAccepted);
          assert.equal(received.acceptedPublication, historical);
          assert.deepEqual({previousAccepted: received.previousAccepted, acceptedPublication: received.acceptedPublication}, before);
          assert.equal(input.servingPlan.runtimeSha, fresh.accepted.value.current.runtimeSha);
          return {completed: true, retiredContainers: 0, filesDeleted: 0, freedBytes: 0};
        },
        async retireTerminalAppImage(received) {
          state.retired++; events.push('image-retire'); assert.equal(received, args);
          assert.equal(received.publication, fresh);
          assert.equal(input.servingPlan.runtimeSha, fresh.accepted.value.current.runtimeSha);
          assert.equal(received.publication.intent.value.previous.value.rollback.runtimeSha, historicalRuntime);
          const target = received.publication.intent.value.previous.value.rollback;
          return {version: 1, kind: 'china-terminal-app-image-cleanup-v1', completed: true,
            status: 'already_absent', uncertain: false, imagesRemoved: 0,
            runtimeSha: target.runtimeSha, imageId: target.imageId,
            witnessSha256: hash(JSON.stringify(ordered(received.publication))),
            diskFreeBytesBefore: 4096, diskFreeBytesAfter: 4096, measuredFreeBytesChange: 0, reason: 'already_absent'};
        }};
    },
    runCycle: async input => {
      const result = await input[imageCleanup ? 'retireTerminalAppImage' : 'retirePreviousHost'](args);
      assert.equal(result.completed, true);
      return {kind: 'china-daily-cycle-v1', completed: true, market: 'china', published: false, status: 'fixture_retired'};
    },
  };
  const invoke = () => runChinaDailyEntry({root: f.control, environment: {...env('workflow_dispatch'),
    RUNNER_TEMP: f.temporary, JSON_STORAGE_DRIVER: 'object'}, capabilities});
  return {...f, fresh, state, creations, events, args, witness, before, checkoutCalls, invoke};
}

for (const historicalRuntime of ['36c7ea726e7f070d10dbc65afc6538f13c0c1a24', 'd536c1547c4d82a339ed68ced7d8503f09b6810b']) {
  test('host retirement selects fresh accepted runtime while preserving historical ' + historicalRuntime.slice(0, 7) + ' permission', async t => {
    const f = await historicalRetirementFixture(t, historicalRuntime);
    assert(![f.servingPlan.runtimeSha, f.codePlan.runtimeSha].includes(historicalRuntime));
    assert.equal((await f.invoke()).status, 'fixture_retired');
    assert.equal(f.state.retired, 1); assert.equal(f.state.reads, 1); assert.equal(f.state.assertions, 3);
    assert.deepEqual(f.events, ['authority', 'fresh-state', 'authority', 'authority', 'retire']);
    assert.deepEqual(f.creations, [f.servingPlan.runtimeSha]); assert.deepEqual(f.calls, f.checkoutCalls);
    assert.deepEqual(f.witness, f.before);
  });
}

test('retirement refuses changed authority, unsupported current runtime or unresolved fresh state without a host action', async t => {
  for (const kind of ['authority_before_read', 'authority_after_read', 'authority_before_host', 'unsupported', 'unresolved']) {
    const f = await historicalRetirementFixture(t, '36c7ea726e7f070d10dbc65afc6538f13c0c1a24');
    if (kind.startsWith('authority_')) f.state.refuseAuthorityAt = {
      authority_before_read: 1, authority_after_read: 2, authority_before_host: 3,
    }[kind];
    else if (kind === 'unsupported') f.state.current = resolvedPublication(accepted(f, {generation: 104, runtimeSha: 'e'.repeat(40)}), f.fresh.accepted);
    else {
      const pending = {...f.fresh.intent.value, status: 'pending', resolution: null};
      f.state.current = {...f.fresh, intent: {...f.fresh.intent, value: pending, sha256: hash(JSON.stringify(ordered(pending)))}};
      assert.equal(inspectChinaPublicationState(f.state.current).status, 'accepted_needs_finalization');
    }
    await assert.rejects(f.invoke(), kind.startsWith('authority_') ? /china_daily_state_changed/
      : kind === 'unsupported' ? /china_daily_entry_accepted_runtime/ : /china_daily_entry_retirement_state/);
    assert.equal(f.state.retired, 0); assert.deepEqual(f.creations, [f.servingPlan.runtimeSha]);
    assert.deepEqual(f.calls, f.checkoutCalls); assert.deepEqual(f.witness, f.before);
  }
});

test('production entry binds accepted state, passes pricing root to preparation and serving root only to release, and filters progress logs', async t => {
  const f = await fixture(t), observation = accepted(f), logs = [], called = [];
  const hostArgs = {previousAccepted: observation, acceptedPublication: {accepted: observation, intent: 'exact-test-intent'},
    readState: async () => resolvedPublication(observation), assertAuthority: async () => {}};
  const storage = {assertPrivateBucket: async () => ({verified: true}), read: async name => { assert.equal(name, 'accepted'); return observation; },
    compareAndSwap: async () => assert.fail('the entry cannot write state outside its cycle')};
  const capabilities = {
    verifyInvocation: async () => ({version: 1, event: 'workflow_dispatch', sourceSha: sha}), verifyBaselines: () => {},
    runtimeGit: directory => args => { assert.equal(directory, f.runtimes.pricingRoot);
      return args[0] === 'diff' ? '' : args[1] === 'HEAD' ? f.pricingPlan.runtimeSha : f.pricingPlan.runtimeTree; },
    verifyCompatibility: async input => { assert.equal(input.runtimeRoot, f.runtimes.servingRoot); return {}; },
    createStorage: () => storage,
    createRelease: input => { called.push('release'); assert.equal(input.servingRoot, f.runtimes.servingRoot);
      assert.equal(input.pricingPlan.runtimeSha, f.pricingPlan.runtimeSha);
      return {stageRelease: async () => {}, recoverRelease: async () => {},
        retireTerminalAppImage: async () => assert.fail('no image cleanup requested by this entry fixture'), retireHost: async args => {
        called.push('host-retire'); assert.deepEqual(args, hostArgs);
        return {completed: true, retiredContainers: 0, filesDeleted: 0, freedBytes: 0};
      }}; },
    readDeadline: async () => '2026-11-24T18:00:00.000Z',
    collectRetired: async input => { called.push(input.mode);
      assert.equal(input.mode, 'enqueue-only', 'an accepted publication cannot wait for object deletion');
      assert.equal(input.deadlineAt, undefined); assert.equal(input.beforeCollect, undefined); assert.equal(input.collectionPolicy, undefined);
      if (input.acceptedPublication) { assert.equal(input.previousAccepted, observation);
        assert.deepEqual(input.acceptedPublication, {accepted: observation, intent: 'exact-test-intent'});
        assert.equal(typeof input.readState, 'function'); assert.equal(typeof input.assertAuthority, 'function'); }
      return {completed: true, market: 'china', status: 'no_previous_rollback'}; },
    runCycle: async input => { called.push('cycle'); assert.equal(input.runtimeRoot, f.runtimes.pricingRoot);
      assert.equal(input.plan.runtimeSha, f.pricingPlan.runtimeSha); assert.equal(input.invocation.sourceSha, sha);
      assert.equal(input.trigger, 'manual'); assert.equal(input.onlyIfDue, false); assert.equal(input.storage, storage);
      input.onProgress({phase: 'test_progress', sourceRows: 123, secret: 'private_supplier_token', sourceRecord: {private: true}});
      await input.resumeCleanup({readState: async () => {}, assertAuthority: async () => {}});
      assert.deepEqual(await input.retirePreviousHost(hostArgs), {completed: true, retiredContainers: 0, filesDeleted: 0, freedBytes: 0});
      await input.afterAccepted({previousAccepted: observation, accepted: observation, intent: 'exact-test-intent', readState: async () => {}, assertAuthority: async () => {}});
      return {kind: 'china-daily-cycle-v1', completed: true, market: 'china', published: true, status: 'accepted'};
    },
  };
  const result = await runChinaDailyEntry({root: f.control, environment: {...env('workflow_dispatch'),
    RUNNER_TEMP: f.temporary, JSON_STORAGE_DRIVER: 'object'}, capabilities, log: value => logs.push(value)});
  assert.equal(result.status, 'accepted'); assert.deepEqual(called, ['release', 'cycle', 'enqueue-only', 'host-retire', 'enqueue-only']);
  assert.equal(result.cleanupMode, 'enqueue-only'); assert.equal(result.cleanupDeadlineAt, null);
  assert.deepEqual(logs[0], {phase: 'test_progress', market: 'china', sourceRows: 123});
  assert.ok(!JSON.stringify(logs).includes('private_supplier_token'));
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(f.control, 'catalog-next-china-daily-report.json'))), result);
  capabilities.readDeadline = async () => { throw Error('private-gh-error'); };
  called.length = 0;
  const deferred = await runChinaDailyEntry({root: f.control, environment: {...env('workflow_dispatch'),
    RUNNER_TEMP: f.temporary, JSON_STORAGE_DRIVER: 'object'}, capabilities, log: value => logs.push(value)});
  assert.equal(deferred.status, 'accepted'); assert.equal(deferred.cleanupDeadlineAt, null);
  assert.equal(deferred.cleanupMode, 'enqueue-only');
  assert.deepEqual(called, ['release', 'cycle', 'enqueue-only', 'host-retire', 'enqueue-only']);
  assert.ok(!JSON.stringify(logs).includes('private-gh-error'));
  capabilities.createStorage = () => ({...storage, read: async () => ({found: false, etag: null, sha256: null, value: null})});
  called.length = 0;
  await assert.rejects(runChinaDailyEntry({root: f.control, environment: {...env('schedule'), RUNNER_TEMP: f.temporary,
    JSON_STORAGE_DRIVER: 'object'}, capabilities}), /accepted_source_required/);
  assert.deepEqual(called, [], 'no bootstrap, preparation, release or GC without accepted state');
});

test('the catch-up entry preserves its push event and checks the newer accepted source in the actual leased cycle', async t => {
  const f = await fixture(t), initial = accepted(f, {generation: 102,
    sourceObservedAt: '2026-11-24T14:05:00.000Z', acceptedAt: '2026-11-24T14:10:00.000Z'});
  const fresh = {...accepted(f, {generation: 103,
    sourceObservedAt: '2026-11-25T14:05:00.000Z', acceptedAt: '2026-11-25T14:10:00.000Z'}), etag: '"fresh-accepted"'};
  const invocation = Object.freeze({version: 1, event: 'push', sourceSha: sha, approvedSourceSha: 'b'.repeat(40),
    markerPath: '.github/market-runs/catalog-next-china-daily.json', onlyIfDue: true});
  const objects = new Map([['accepted', initial]]), writes = [];
  const empty = () => ({found: false, etag: null, sha256: null, value: null});
  const storage = {assertPrivateBucket: async () => ({verified: true}),
    read: async name => structuredClone(objects.get(name) ?? empty()),
    compareAndSwap: async (name, previous, value) => {
      assert.equal(name, 'lease', 'a fresh catch-up must not reserve or replace accepted data');
      const prior = objects.get(name) ?? empty(); assert.equal(prior.etag, previous.etag); assert.equal(prior.found, previous.found);
      writes.push(name); objects.set(name, {found: true, etag: '"lease-' + writes.length + '"',
        sha256: hash(JSON.stringify(ordered(value))), value: structuredClone(value)});
    }};
  const never = () => assert.fail('a source refreshed before lease acquisition must not reach preparation or a host action');
  const result = await runChinaDailyEntry({root: f.control, environment: {...env('push'), RUNNER_TEMP: f.temporary, JSON_STORAGE_DRIVER: 'object'},
    capabilities: {verifyInvocation: async () => invocation, verifyBaselines: () => {}, createStorage: () => storage,
      runtimeGit: () => args => args[0] === 'diff' ? '' : args[1] === 'HEAD' ? f.pricingPlan.runtimeSha : f.pricingPlan.runtimeTree,
      verifyCompatibility: async () => ({}), readDeadline: async () => null,
      createRelease: () => ({stageRelease: never, recoverRelease: never, retireHost: never, retireTerminalAppImage: never}),
      collectRetired: async () => ({completed: true, market: 'china', status: 'no_pending'}),
      runCycle: input => {
        assert.equal(input.invocation, invocation); assert.equal(input.invocation.event, 'push');
        assert.equal(input.trigger, 'manual'); assert.equal(input.onlyIfDue, true);
        // The ordinary daily finished after this entry's early read. Only the
        // real controller's post-acquisition state determines whether to collect.
        objects.set('accepted', fresh);
        return runChinaDailyCycle({...input, now: () => '2026-11-25T14:11:00.000Z', scheduleHeartbeat: () => () => {}, prepare: never});
      }}});
  assert.equal(result.status, 'not_due'); assert.equal(result.onlyIfDue, true); assert.equal(result.sourcePrepared, false);
  assert.equal(result.published, false); assert.equal(result.leaseReleased, true);
  assert.equal(result.acceptedGenerationId, fresh.value.current.generationId);
  assert.deepEqual(await storage.read('accepted'), fresh); assert.deepEqual(writes, ['lease', 'lease']);
});

test('the daily entry enables only existing bounded native state GET retries before entering its cycle', async t => {
  const f = await fixture(t), observation = accepted(f), calls = [], logs = [];
  const acl = '<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant>'
    + '<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee>'
    + '<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
  let aclAttempts = 0, cycleCalls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const parsed = new URL(url); calls.push({method: options.method, pathname: parsed.pathname, query: parsed.search});
    assert.equal(parsed.hostname, 's3.regru.cloud'); assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error'); assert(options.signal instanceof AbortSignal);
    if (parsed.searchParams.has('acl')) {
      if (parsed.pathname === '/avtocena-staging-8120751' && ++aclAttempts < 3)
        throw Object.assign(Error('private transport credential-canary'), {cause: {code: 'ECONNRESET'}});
      return new Response(acl);
    }
    if (parsed.searchParams.has('policy')) return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>', {status: 404});
    assert(parsed.pathname.endsWith('/catalog/market-rebuild/v1/china/accepted.json'));
    return new Response(JSON.stringify(ordered(observation.value)), {headers: {etag: observation.etag}});
  });
  const capabilities = {
    verifyInvocation: async () => ({version: 1, event: 'schedule', sourceSha: sha}), verifyBaselines: () => {},
    runtimeGit: () => args => args[0] === 'diff' ? '' : args[1] === 'HEAD' ? f.pricingPlan.runtimeSha : f.pricingPlan.runtimeTree,
    verifyCompatibility: async () => ({}), readDeadline: async () => '2026-11-24T18:00:00.000Z',
    createRelease: () => ({stageRelease: async () => assert.fail('no host operation'),
      recoverRelease: async () => assert.fail('no host operation'), retireHost: async () => assert.fail('no host operation'),
      retireTerminalAppImage: async () => assert.fail('no host operation')}),
    runCycle: async input => {
      cycleCalls++; assert.equal(typeof input.storage.compareAndSwap, 'function');
      assert.equal(aclAttempts, 3, 'two transient reads were retried before granting entry to the cycle');
      return {kind: 'china-daily-cycle-v1', market: 'china', completed: true, published: false, status: 'not_due'};
    },
  };
  const result = await runChinaDailyEntry({root: f.control, environment: {...env('schedule'), RUNNER_TEMP: f.temporary,
    JSON_STORAGE_DRIVER: 'object', YC_OBJECT_STORAGE_ENDPOINT: 'https://s3.regru.cloud', YC_OBJECT_STORAGE_REGION: 'us-east-1',
    YC_OBJECT_STORAGE_BUCKET: 'avtocena-staging-8120751', YC_OBJECT_STORAGE_PREFIX: 'migration-staging/full-20261011/',
    YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'test-access', YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: 'test-secret'},
  capabilities, log: value => logs.push(value)});
  assert.equal(result.status, 'not_due'); assert.equal(cycleCalls, 1); assert.equal(aclAttempts, 3);
  assert(calls.every(call => call.method === 'GET')); assert(!JSON.stringify(logs).includes('credential-canary'));
});

test('the production daily workflow has exact primary and catch-up schedules, one writer, no image build and aggregate-only artifacts', async () => {
  const text = await fs.readFile(path.join(root, '.github/workflows/catalog-next-china-daily.yml'), 'utf8');
  assert.match(text, /^name: China independent daily/m);
  assert.match(text, /^\s+if: github\.repository_id == '1289722938'/m);
  assert.match(text, /^\s+workflow_dispatch:/m); assert.match(text, /^\s+push:/m);
  assert.match(text, /paths: \[\.github\/market-runs\/catalog-next-china-daily\.json\]/);
  assert.match(text, /^\s+schedule:/m);
  assert.deepEqual([...text.matchAll(/^\s+- cron: '([^']+)'$/gm)].map(match => match[1]),
    ['0 14 * * *', '17 0,3,6,9,12,15,18,21 * * *']);
  assert.doesNotMatch(text, /^\s+workflow_run:/m);
  assert.match(text, /contents: read/); assert.match(text, /cancel-in-progress: false/);
  assert.match(text, /group: catalog-next-china/); assert.match(text, /github\.run_attempt == '1'/);
  assert.match(text, /daily-entry\.mjs --checkout/); assert.match(text, /daily-entry\.mjs --run/);
  assert.doesNotMatch(text, /docker|build-release-image|image\.tar|catalog-refresh-market|catalog-prepare-owned-china/i);
  assert.match(text, /AUTO_API_CHE168_KEY: \$\{\{ secrets\.AUTO_API_CHE168_KEY \}\}/);
  const artifact = text.slice(text.indexOf('name: Preserve aggregate'));
  assert.match(artifact, /catalog-next-china-daily-report\.json/);
  assert.match(artifact, /catalog-next-china-daily-generation-report\.json/);
  assert.doesNotMatch(artifact, /RUNNER_TEMP|sqlite|SOURCE|ACCEPTED|receiptBase64|\*\*/);
  assert.ok((await fs.stat(path.join(root, '.github/workflows/catalog-next-china-daily.yml'))).isFile());
});

test('terminal image cleanup selects the fresh accepted code adapter and keeps an obsolete runtime only inside the witness', async t => {
  const historicalRuntime = 'd536c1547c4d82a339ed68ced7d8503f09b6810b';
  const f = await historicalRetirementFixture(t, historicalRuntime, {imageCleanup: true});
  assert(![f.servingPlan.runtimeSha, f.codePlan.runtimeSha].includes(historicalRuntime));
  assert.equal((await f.invoke()).status, 'fixture_retired'); assert.equal(f.state.retired, 1);
  assert.equal(f.state.reads, 1); assert.equal(f.state.assertions, 3);
  assert.deepEqual(f.events, ['authority', 'fresh-state', 'authority', 'authority', 'image-retire']);
  assert.deepEqual(f.creations, [f.codePlan.runtimeSha]); assert.deepEqual(f.calls, f.checkoutCalls);
  assert.equal(f.args.publication, f.fresh); assert.equal(Object.hasOwn(f.args, 'target'), false);
  assert.deepEqual(f.witness, f.before);
});

test('terminal image entry refuses changed authority, unreviewed current runtime and unresolved state before a host action', async t => {
  for (const kind of ['authority_before_read', 'authority_after_read', 'authority_before_host', 'unsupported', 'unresolved']) {
    const f = await historicalRetirementFixture(t, 'd536c1547c4d82a339ed68ced7d8503f09b6810b', {imageCleanup: true});
    if (kind.startsWith('authority_')) f.state.refuseAuthorityAt = {
      authority_before_read: 1, authority_after_read: 2, authority_before_host: 3,
    }[kind];
    else if (kind === 'unsupported') f.state.current = resolvedPublication(
      accepted(f, {generation: 104, runtimeSha: 'e'.repeat(40)}), f.fresh.accepted);
    else {
      const pending = {...f.fresh.intent.value, status: 'pending', resolution: null};
      f.state.current = {...f.fresh, intent: {...f.fresh.intent, value: pending, sha256: hash(JSON.stringify(ordered(pending)))}};
    }
    await assert.rejects(f.invoke(), kind.startsWith('authority_') ? /china_daily_state_changed/
      : kind === 'unsupported' ? /china_daily_entry_accepted_runtime/ : /china_daily_entry_app_image_cleanup_state/);
    assert.equal(f.state.retired, 0); assert.deepEqual(f.creations, [f.codePlan.runtimeSha]);
    assert.deepEqual(f.calls, f.checkoutCalls); assert.equal(f.args.publication, f.fresh);
  }
});


test('UI successor adds only its exact accepted7362 archive and preserves all five selectable serving profiles',async t=>{
  const f=await fixture(t,{withControlsPlan:true}),plans=await readChinaDailyPlans(f.control);
  const raw=await fs.readFile(path.join(f.control,'.github/operations/catalog-next/china-retained-detail-filter-serving-plan.json'));
  assert.equal(raw.length,19034);assert.equal(hash(raw),'b806e2b9289e2a7b4b69e8aa6e28f17d7cacf8ff30e10cf3b489cfc519c29d19');
  assert.equal(plans.servingPlans.length,6);
  assert.equal(f.codePlan.retainedRuntime,f.retainedDetailFilterPlan.runtimeSha);
  assert.equal(f.retainedDetailFilterPlan.retainedRuntime,f.retainedPublicDtoPlan.runtimeSha);
  for(const plan of plans.servingPlans){
    assert.deepEqual(selectChinaDailyServingPlan(plans,plan.runtimeSha),plan);
    assert.equal(plan.pricingRuntimeSha,f.pricingPlan.runtimeSha);assert.equal(plan.pricingRuntimeTree,f.pricingPlan.runtimeTree);
  }
  const checkouts=f.calls.filter(args=>args[0]==='worktree');
  assert.deepEqual(checkouts.map(args=>args[4]),[f.pricingPlan.runtimeSha,ENCYCLOPEDIA_DOMAIN_SERVING_PLAN.runtimeSha,
    ...plans.servingPlans.map(p=>p.runtimeSha)]);
  assert.equal(new Set(checkouts.map(args=>args[3])).size,8);
});

test('UI archive or exact source corruption fails before checkout, storage, lease, source or host',async t=>{
  const cases=[
    ['missing7362','retained_detail_filter_plan_required',async(f,x)=>fs.unlink(x.archive)],
    ['altered7362 bytes','retained_detail_filter_plan_source',async(f,x)=>fs.appendFile(x.archive,'\n')],
    ['orphan7362','retained_detail_filter_plan_profile',f=>{f.codePlan=structuredClone(f.retainedDetailFilterPlan);}],
    ['unknown UI retaining7362','retained_detail_filter_plan_profile',f=>{f.codePlan.runtimeSha='e'.repeat(40);}],
    ['missing with unknown UI retaining7362','retained_detail_filter_plan_required',async(f,x)=>{f.codePlan.runtimeSha='e'.repeat(40);await fs.unlink(x.archive);}],
    ['wrong UI tree','retained_detail_filter_plan_profile',f=>{f.codePlan.runtimeTree='e'.repeat(40);}],
    ['wrong UI diff','retained_detail_filter_plan_profile',f=>{f.codePlan.runtimeDiffSha256='e'.repeat(64);}],
    ['missing UI source','retained_detail_filter_plan_profile',f=>{f.codePlan.runtimeFiles.pop();}],
    ['wrong UI predecessor','retained_detail_filter_plan_profile',f=>{f.codePlan.retainedRuntime=f.retainedPublicDtoPlan.runtimeSha;}],
    ['wrong UI policy','retained_detail_filter_plan_profile',f=>{delete f.codePlan.countAcceptance;}],
    ['missing69','retained_public_dto_plan_required',async(f,x)=>fs.unlink(x.dto)],
    ['altered69','retained_public_dto_plan_source',async(f,x)=>fs.appendFile(x.dto,'\n')],
    ['missing1b7','retained_plan_required',async(f,x)=>fs.unlink(x.old)],
    ['changed UI pricing','plans',f=>{f.codePlan.pricingRuntimeSha='e'.repeat(40);}],
    ['duplicate7362','plans',f=>{f.servingPlan=structuredClone(f.retainedDetailFilterPlan);}],
    ['duplicate UI','plans',f=>{f.servingPlan=structuredClone(f.codePlan);}],
  ];
  for(const [label,code,change]of cases)await t.test(label,async t=>{
    const f=await fixture(t,{withControlsPlan:true}),directory=path.join(f.control,'.github/operations/catalog-next');
    await change(f,{archive:path.join(directory,'china-retained-detail-filter-serving-plan.json'),
      dto:path.join(directory,'china-retained-public-dto-serving-plan.json'),old:path.join(directory,'china-retained-serving-plan.json')});
    await fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(f.codePlan));
    await fs.writeFile(path.join(directory,'china-serving-plan.json'),JSON.stringify(f.servingPlan));
    const expected=new RegExp('^china_daily_entry_'+code+'$');
    await assert.rejects(readChinaDailyPlans(f.control),error=>expected.test(error.message));
    await assert.rejects(checkoutChinaDailyRuntimes({root:f.control,runnerTemp:f.temporary,git:()=>assert.fail('invalid checkout')}),error=>expected.test(error.message));
    await assert.rejects(runChinaDailyEntry({root:f.control,environment:{...env('schedule'),JSON_STORAGE_DRIVER:'object',RUNNER_TEMP:f.temporary},capabilities:{
      verifyInvocation:()=>({version:1,event:'schedule',sourceSha:sha}),verifyBaselines:()=>{},createStorage:()=>assert.fail('invalid storage'),
      createRelease:()=>assert.fail('invalid host'),runCycle:()=>assert.fail('invalid lease or source'),
    }}),error=>expected.test(error.message));
  });
});
