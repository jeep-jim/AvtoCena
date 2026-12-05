import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {EUROPE_ARCHIVE_MARKER, EUROPE_ARCHIVE_OPERATION, EUROPE_ARCHIVE_WORKFLOW,
  runEuropeNativeArchiveObservation} from '../scripts/catalog-next/europe-historical-archive-entry.mjs';

const execute = promisify(execFile);
const git = async (root, ...args) => (await execute('git', ['-c', 'user.name=Offline test',
  '-c', 'user.email=offline@example.invalid', ...args], {cwd: root})).stdout.trim();
async function fixture(run, extra = false) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'europe-archive-invocation-'));
  const root = path.join(directory, 'repo'), eventPath = path.join(directory, 'event.json');
  try {
    await fs.mkdir(path.join(root, '.github/market-runs'), {recursive: true});
    await git(root, 'init', '-q', '--initial-branch=main');
    await fs.writeFile(path.join(root, 'reviewed.txt'), 'synthetic controller\n');
    await git(root, 'add', '--all'); await git(root, 'commit', '-qm', 'synthetic source');
    const accepted = await git(root, 'rev-parse', 'HEAD');
    await fs.writeFile(path.join(root, EUROPE_ARCHIVE_MARKER), JSON.stringify({version: 1,
      operation: EUROPE_ARCHIVE_OPERATION, approvedSourceSha: accepted}));
    if (extra) await fs.appendFile(path.join(root, 'reviewed.txt'), 'unreviewed\n');
    await git(root, 'add', '--all'); await git(root, 'commit', '-qm', 'synthetic marker');
    const source = await git(root, 'rev-parse', 'HEAD');
    await fs.writeFile(eventPath, JSON.stringify({before: accepted, after: source,
      ref: 'refs/heads/main', created: false, deleted: false, forced: false}));
    const environment = {GITHUB_REPOSITORY: 'jeep-jim/AvtoCena', GITHUB_REPOSITORY_ID: '1289722938',
      GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ATTEMPT: '1', GITHUB_EVENT_NAME: 'push',
      GITHUB_SHA: source, GITHUB_EVENT_PATH: eventPath, GITHUB_RUN_ID: '1',
      GITHUB_WORKFLOW_REF: EUROPE_ARCHIVE_WORKFLOW, GITHUB_JOB: 'observe',
      YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: 'synthetic-private-not-a-real-secret'};
    await run({root, environment, accepted, source});
  } finally {await fs.rm(directory, {recursive: true, force: true});}
}

test('exact marker-only invocation runs once and does not claim restore, collection or publication', async () => fixture(async args => {
  let calls = 0;
  const report = await runEuropeNativeArchiveObservation({...args, clock: () => '2026-12-05T12:00:00.000Z',
    observe: async ({environment}) => {calls++; assert.equal(environment, args.environment); return {passed: true, status: 'absent'};}});
  assert.equal(calls, 1); assert.equal(report.invocation.approvedSourceSha, args.accepted);
  assert.equal(report.invocation.sourceSha, args.source); assert.equal(report.availabilityScope, 'manifest_report_only');
  assert.equal(report.collectionStarted, false); assert.equal(report.publicationStarted, false); assert.equal(report.activated, false);
  assert.equal(report.observation.status, 'absent');
  assert.equal(JSON.stringify(report).includes(args.environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY), false);
}));

test('foreign workflow, job, repository, manual invocation and rerun fail before storage access', async () => fixture(async args => {
  let calls = 0;
  for (const changed of [{GITHUB_WORKFLOW_REF: EUROPE_ARCHIVE_WORKFLOW.replace('@refs/heads/main', '@refs/heads/other')},
    {GITHUB_JOB: 'publish'}, {GITHUB_REPOSITORY_ID: '1'}, {GITHUB_EVENT_NAME: 'workflow_dispatch'},
    {GITHUB_EVENT_NAME: 'schedule'}, {GITHUB_RUN_ATTEMPT: '2'}, {GITHUB_RUN_ID: '0'}])
    await assert.rejects(runEuropeNativeArchiveObservation({...args, environment: {...args.environment, ...changed},
      observe: async () => {calls++;}}), /(?:europe_archive_native|readonly_invocation)_/);
  assert.equal(calls, 0);
}));

test('non-marker source changes cannot authorize a private archive read', async () => fixture(async args => {
  let calls = 0; await assert.rejects(runEuropeNativeArchiveObservation({...args,
    observe: async () => {calls++;}}), /marker_only_diff/); assert.equal(calls, 0);
}, true));

test('storage failure stays a single failed observation', async () => fixture(async args => {
  let calls = 0; const report = await runEuropeNativeArchiveObservation({...args,
    observe: async () => {calls++; return {passed: false, errorCode: 'europe_archive_manifest_changed'};}});
  assert.equal(calls, 1); assert.equal(report.observation.passed, false); assert.equal(report.activated, false);
}));

test('tracked code tampering before or during the read prevents a native receipt', async () => fixture(async args => {
  const filename = path.join(args.root, 'reviewed.txt'), original = await fs.readFile(filename); let calls = 0;
  await fs.appendFile(filename, 'unreviewed\n');
  await assert.rejects(runEuropeNativeArchiveObservation({...args, observe: async () => {calls++;}}), /git_unverified/);
  assert.equal(calls, 0); await fs.writeFile(filename, original);
  await assert.rejects(runEuropeNativeArchiveObservation({...args, observe: async () => {
    calls++; await fs.appendFile(filename, 'changed during read\n'); return {passed: true};
  }}), /git_unverified/); assert.equal(calls, 1);
}));
