import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {EUROPE_ADMIN_MARKER, EUROPE_ADMIN_OPERATION, EUROPE_ADMIN_WORKFLOW,
  runEuropeNativeAdminObservation} from '../scripts/catalog-next/europe-admin-state-entry.mjs';

const execute = promisify(execFile);
const git = async (root, ...args) => (await execute('git', ['-c', 'user.name=Offline test',
  '-c', 'user.email=offline@example.invalid', ...args], {cwd:root})).stdout.trim();
async function fixture(run, extra = false) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'europe-admin-invocation-'));
  const root = path.join(directory, 'repo'), eventPath = path.join(directory, 'event.json');
  try {
    await fs.mkdir(path.join(root, '.github/market-runs'), {recursive:true});
    await git(root, 'init', '-q', '--initial-branch=main');
    await fs.writeFile(path.join(root, 'reviewed.txt'), 'synthetic controller\n');
    await git(root, 'add', '--all'); await git(root, 'commit', '-qm', 'synthetic source');
    const accepted = await git(root, 'rev-parse', 'HEAD');
    await fs.writeFile(path.join(root, EUROPE_ADMIN_MARKER), JSON.stringify({
      version:1, operation:EUROPE_ADMIN_OPERATION, approvedSourceSha:accepted}));
    if (extra) await fs.appendFile(path.join(root, 'reviewed.txt'), 'unreviewed\n');
    await git(root, 'add', '--all'); await git(root, 'commit', '-qm', 'synthetic marker');
    const source = await git(root, 'rev-parse', 'HEAD');
    await fs.writeFile(eventPath, JSON.stringify({before:accepted, after:source,
      ref:'refs/heads/main', created:false, deleted:false, forced:false}));
    const environment = {GITHUB_REPOSITORY:'jeep-jim/AvtoCena', GITHUB_REPOSITORY_ID:'1289722938',
      GITHUB_REF:'refs/heads/main', GITHUB_RUN_ATTEMPT:'1', GITHUB_EVENT_NAME:'push',
      GITHUB_SHA:source, GITHUB_EVENT_PATH:eventPath, GITHUB_RUN_ID:'1',
      GITHUB_WORKFLOW_REF:EUROPE_ADMIN_WORKFLOW, GITHUB_JOB:'observe',
      YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-not-a-real-secret'};
    await run({root, environment, accepted, source});
  } finally { await fs.rm(directory, {recursive:true, force:true}); }
}

test('reviewed admin observer receives its environment once but never serializes it or claims source health', async () => fixture(async args => {
  let calls = 0;
  const report = await runEuropeNativeAdminObservation({...args,
    clock:() => '2026-12-05T00:00:00.000Z', observe:async ({environment}) => {
      calls++; assert.equal(environment, args.environment);
      return {passed:true, completed:true, providerRequests:0, writes:0};
    }});
  assert.equal(calls, 1);
  assert.equal(report.invocation.approvedSourceSha, args.accepted);
  assert.equal(report.invocation.sourceSha, args.source);
  assert.equal(report.savedAdminStateOnly, true);
  assert.equal(report.providerHealthChecked, false);
  assert.equal(report.collectionStarted, false);
  assert.equal(report.settingsChanged, false);
  assert.equal(report.activated, false);
  assert.equal(JSON.stringify(report).includes(args.environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY), false);
}));

test('a storage failure is retained as failure and cannot trigger another observation', async () => fixture(async args => {
  let calls = 0;
  const report = await runEuropeNativeAdminObservation({...args, observe:async () => {
    calls++; return {passed:false, completed:false, errorCode:'privacy'};
  }});
  assert.equal(calls, 1); assert.equal(report.observation.passed, false);
  assert.equal(report.settingsChanged, false);
}));

test('foreign workflow/job/repository, manual event and rerun fail before the storage callback', async () => fixture(async args => {
  let calls = 0;
  const observe = async () => { calls++; return {passed:true}; };
  for (const changed of [{GITHUB_WORKFLOW_REF:EUROPE_ADMIN_WORKFLOW.replace('@refs/heads/main', '@refs/heads/other')},
    {GITHUB_JOB:'import'}, {GITHUB_REPOSITORY_ID:'1'}, {GITHUB_EVENT_NAME:'workflow_dispatch'},
    {GITHUB_EVENT_NAME:'schedule'}, {GITHUB_RUN_ATTEMPT:'2'}, {GITHUB_RUN_ID:'0'}]) {
    await assert.rejects(runEuropeNativeAdminObservation({...args,
      environment:{...args.environment, ...changed}, observe}), /(?:europe_admin_native|readonly_invocation)_/);
  }
  assert.equal(calls, 0);
}));

test('a non-marker-only change cannot authorize reading private settings', async () => fixture(async args => {
  let calls = 0;
  await assert.rejects(runEuropeNativeAdminObservation({...args, observe:async () => {calls++;}}), /marker_only_diff/);
  assert.equal(calls, 0);
}, true));

test('tracked source changes are rejected before reading and before issuing an observation receipt', async () => fixture(async args => {
  const filename = path.join(args.root, 'reviewed.txt'), original = await fs.readFile(filename);
  let calls = 0;
  await fs.appendFile(filename, 'tampered\n');
  await assert.rejects(runEuropeNativeAdminObservation({...args, observe:async () => {calls++;}}), /git_unverified/);
  assert.equal(calls, 0);
  await fs.writeFile(filename, original);
  await assert.rejects(runEuropeNativeAdminObservation({...args, observe:async () => {
    calls++; await fs.appendFile(filename, 'changed while reading\n'); return {passed:true};
  }}), /git_unverified/);
  assert.equal(calls, 1);
}));
