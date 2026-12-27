import assert from 'node:assert/strict';
import {test} from 'node:test';
import {failedBeforeSshSession, retryTrades} from '../scripts/operations/aleado-trades-transport-retry-20261227.mjs';

const workflow = 'aleado-japan-cycle.yml';
const endpoint = '/actions/workflows/' + workflow;
const reader = '/contents/.github/workflows/' + workflow;
const eventHead = '1'.repeat(40);
const env = {GITHUB_REPOSITORY: 'jeep-jim/AvtoCena', GITHUB_REPOSITORY_ID: '1289722938',
  GITHUB_REF: 'refs/heads/main', GITHUB_EVENT_NAME: 'push', GITHUB_RUN_ATTEMPT: '1', GITHUB_SHA: eventHead};
const now = () => new Date('2026-12-27T13:00:00Z');
const step = 'Validate live Japan pricing settings before activating the selected section';
const lost = '2026-12-27T10:38:19.6307552Z ssh: connect to host host.example port 22: Connection timed out\n'
  + '2026-12-27T10:38:19.6339636Z ##[error]Process completed with exit code 255.\n';
function run(extra) {
  return {workflow_id: 467626409, path: '.github/workflows/' + workflow, head_repository: {id: 1289722938},
    head_branch: 'main', run_attempt: 1, status: 'completed', ...extra};
}
const failed = run({id: 52095832129, event: 'workflow_dispatch', conclusion: 'failure',
  head_sha: '2c662771f379685613b855d4179f85a4e71431c3', created_at: '2026-12-27T10:35:55Z'});
const passed = run({id: 52103810660, event: 'push', conclusion: 'success',
  head_sha: '2843f2da433f73c226416754e427648e61c0fdf2', created_at: '2026-12-27T11:47:18Z'});
function job(id, conclusion) {
  return {jobs: [{id, name: 'transport', status: 'completed', conclusion,
    steps: [{name: step, status: 'completed', conclusion}]}]};
}
function fixture(overrides = {}) {
  const posts = [];
  const values = {[endpoint]: {id: 467626409, state: 'active'},
    ['/actions/runs/' + failed.id]: failed, ['/actions/runs/' + passed.id]: passed,
    ['/actions/runs/' + failed.id + '/jobs']: job(161085075137, 'failure'),
    ['/actions/runs/' + passed.id + '/jobs']: job(161110688887, 'success'),
    '/actions/jobs/161085075137/logs': lost,
    '/actions/jobs/161110688887/logs': '2026-12-27T11:47:53.4863989Z aleado_preflight_ok\n',
    '/git/ref/heads/main': {object: {sha: eventHead}},
    [reader + '?ref=' + eventHead]: {sha: '36e5094d812182832bceef617af24093da51ea24'},
    [endpoint + '/runs?branch=main&per_page=50']: {workflow_runs: [passed, failed]}, ...overrides};
  return {posts, api: async (path, opts = {}) => {
    if (opts.method === 'POST') { posts.push([path, opts.body]); return; }
    assert.ok(Object.hasOwn(values, path), path);
    return values[path];
  }};
}

test('dispatches only the normal trades workflow with exact failed SSH and later successful preflight', async () => {
  const f = fixture();
  assert.equal(await retryTrades({env, now, api: f.api}), 'dispatched');
  assert.deepEqual(f.posts, [[endpoint + '/dispatches', {ref: 'main', inputs: {section: 'trades'}}]]);
});

test('requires the observed exit before remote execution, excluding transfer errors and FTP 550', async () => {
  assert.equal(failedBeforeSshSession(lost), true);
  for (const log of [lost.replace('Connection timed out', 'Port forwarding failed'),
    lost.replace('code 255', 'code 1'), '550 No such file\n', 'ssh: connect to host host.example port 22: Connection timed out\n',
    lost.replace('##[error]', '\n##[error]')]) assert.equal(failedBeforeSshSession(log), false);
  const f = fixture({'/actions/jobs/161085075137/logs': 'FTP 550'});
  await assert.rejects(retryTrades({env, now, api: f.api}), /transport_not_proved/);
  assert.equal(f.posts.length, 0);
});

test('a newer real attempt, an active import, or an accepted import in the current source window covers the retry', async () => {
  for (const other of [
    run({id: 52103900000, event: 'schedule', conclusion: 'failure', created_at: '2026-12-27T11:48:00Z'}),
    run({id: 52092777777, event: 'workflow_dispatch', status: 'queued', created_at: '2026-12-27T10:00:00Z'}),
    run({id: 52092777777, event: 'schedule', conclusion: 'success', created_at: '2026-12-27T10:00:00Z'}),
  ]) {
    const f = fixture({[endpoint + '/runs?branch=main&per_page=50']: {workflow_runs: [passed, failed, other]}});
    assert.equal(await retryTrades({env, now, api: f.api}), 'covered');
    assert.equal(f.posts.length, 0);
  }
});

test('wrong runner identity, expired local date, modified main, missing preflight, and updated reader fail closed', async () => {
  const f = fixture();
  await assert.rejects(retryTrades({env: {...env, GITHUB_RUN_ATTEMPT: '2'}, now, api: f.api}), /unexpected_invocation/);
  assert.equal(await retryTrades({env, now: () => new Date('2026-12-27T17:00:00Z'), api: f.api}), 'window_closed');
  for (const [overrides, error] of [
    [{'/git/ref/heads/main': {object: {sha: '2'.repeat(40)}}}, /main_changed/],
    [{'/actions/jobs/161110688887/logs': 'checks passed'}, /transport_not_proved/],
    [{[reader + '?ref=' + eventHead]: {sha: '2'.repeat(40)}}, /reader_changed/],
    [{[endpoint + '/runs?branch=main&per_page=50']: {workflow_runs: [passed]}}, /history_changed/],
  ]) {
    const changed = fixture(overrides);
    await assert.rejects(retryTrades({env, now, api: changed.api}), error);
    assert.equal(changed.posts.length, 0);
  }
  assert.equal(f.posts.length, 0);
});
