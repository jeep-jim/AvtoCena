import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {EUROPE_OBSERVER_MARKER, EUROPE_OBSERVER_OPERATION, EUROPE_OBSERVER_WORKFLOW,
  EUROPE_OBSERVER_CONFIG, runEuropeNativeObservation}
  from '../scripts/catalog-next/europe-source-observer-entry.mjs';

const execute = promisify(execFile);
const git = async (root, ...args) => (await execute('git', ['-c', 'user.name=Offline test',
  '-c', 'user.email=offline@example.invalid', ...args], {cwd: root})).stdout.trim();

async function fixture(run, {extra = false} = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'europe-observer-invocation-'));
  const root = path.join(directory, 'repo'), eventPath = path.join(directory, 'event.json');
  try {
    await fs.mkdir(path.join(root, '.github/market-runs'), {recursive: true});
    await git(root, 'init', '-q', '--initial-branch=main');
    await fs.writeFile(path.join(root, 'reviewed.txt'), 'synthetic approved source\n');
    await git(root, 'add', '--all'); await git(root, 'commit', '-qm', 'synthetic source');
    const accepted = await git(root, 'rev-parse', 'HEAD');
    await fs.writeFile(path.join(root, EUROPE_OBSERVER_MARKER), JSON.stringify({
      version: 1, operation: EUROPE_OBSERVER_OPERATION, approvedSourceSha: accepted,
    }));
    if (extra) await fs.appendFile(path.join(root, 'reviewed.txt'), 'unreviewed\n');
    await git(root, 'add', '--all'); await git(root, 'commit', '-qm', 'synthetic marker');
    const source = await git(root, 'rev-parse', 'HEAD');
    await fs.writeFile(eventPath, JSON.stringify({before: accepted, after: source,
      ref: 'refs/heads/main', created: false, deleted: false, forced: false}));
    const environment = {GITHUB_REPOSITORY: 'jeep-jim/AvtoCena', GITHUB_REPOSITORY_ID: '1289722938',
      GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ATTEMPT: '1', GITHUB_EVENT_NAME: 'push',
      GITHUB_SHA: source, GITHUB_EVENT_PATH: eventPath, GITHUB_RUN_ID: '1',
      GITHUB_WORKFLOW_REF: EUROPE_OBSERVER_WORKFLOW, GITHUB_JOB: 'observe'};
    await run({root, environment, accepted, source});
  } finally { await fs.rm(directory, {recursive: true, force: true}); }
}

test('a reviewed marker invokes one diagnostic and cannot represent a complete market', async () => fixture(async args => {
  let calls = 0;
  const result = await runEuropeNativeObservation({...args, clock: () => '2026-12-05T00:00:00.000Z',
    observe: async ({config}) => {
      calls++; assert.deepEqual(config, {version: 1, purpose: 'access-schema-only',
        sourceId: 'mobile_de_open', marketSelection: null});
      assert.equal(Object.isFrozen(config), true);
      return {passed: true, requests: 1};
    }});
  assert.equal(calls, 1);
  assert.equal(result.invocation.approvedSourceSha, args.accepted);
  assert.equal(result.invocation.sourceSha, args.source);
  assert.equal(result.notMarketSelection, true);
  assert.equal(result.sourceCompleteness, false);
  assert.equal(result.marketCollectionStarted, false);
  assert.equal(result.marketStateWrites, 0);
  assert.equal(result.storageWrites, 0);
  assert.equal(result.activated, false);
  assert.equal(result.observation.passed, true);
  assert.equal(EUROPE_OBSERVER_CONFIG.marketSelection, null);
}));

test('a failed access sample remains a failed sample, with no collection or retry', async () => fixture(async args => {
  let calls = 0;
  const report = await runEuropeNativeObservation({...args, observe: async () => {
    calls++; return {passed: false, requests: 1, errorCode: 'access_denied'};
  }});
  assert.equal(calls, 1);
  assert.equal(report.observation.passed, false);
  assert.equal(report.sourceCompleteness, false);
  assert.equal(report.activated, false);
}));

test('another workflow, job, event, repo or a rerun cannot call the source', async () => fixture(async args => {
  let calls = 0;
  const observe = async () => {calls++; return {passed: true};};
  for (const changed of [{GITHUB_WORKFLOW_REF: EUROPE_OBSERVER_WORKFLOW.replace('@refs/heads/main', '@refs/heads/other')},
    {GITHUB_JOB: 'collect'}, {GITHUB_EVENT_NAME: 'workflow_dispatch'}, {GITHUB_EVENT_NAME: 'schedule'},
    {GITHUB_RUN_ID: '0'}, {GITHUB_REPOSITORY_ID: '1'}, {GITHUB_RUN_ATTEMPT: '2'},
    {GITHUB_REF: 'refs/heads/other'}]) {
    await assert.rejects(runEuropeNativeObservation({...args,
      environment: {...args.environment, ...changed}, observe}), /(?:europe_source_observer_native|readonly_invocation)_/);
  }
  assert.equal(calls, 0);
}));

test('a marker carrying an unrelated change fails before the network-capable callback', async () => fixture(async args => {
  let calls = 0;
  await assert.rejects(runEuropeNativeObservation({...args, observe: async () => {calls++;}}), /marker_only_diff/);
  assert.equal(calls, 0);
}, {extra: true}));

test('a modified checkout fails before a call and cannot produce a success receipt after one', async () => fixture(async args => {
  const filename = path.join(args.root, 'reviewed.txt');
  const original = await fs.readFile(filename);
  let calls = 0;
  await fs.appendFile(filename, 'tampered\n');
  await assert.rejects(runEuropeNativeObservation({...args, observe: async () => {calls++;}}), /git_unverified/);
  assert.equal(calls, 0);
  await fs.writeFile(filename, original);
  await assert.rejects(runEuropeNativeObservation({...args, observe: async () => {
    calls++; await fs.appendFile(filename, 'changed during request\n'); return {passed: true};
  }}), /git_unverified/);
  assert.equal(calls, 1);
}));
