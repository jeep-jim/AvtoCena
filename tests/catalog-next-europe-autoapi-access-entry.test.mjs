import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {EUROPE_AUTOAPI_ACCESS_MARKER, EUROPE_AUTOAPI_ACCESS_OPERATION,
  EUROPE_AUTOAPI_ACCESS_WORKFLOW, runEuropeAutoApiAccessObservation}
  from '../scripts/catalog-next/europe-autoapi-access-entry.mjs';

const execute = promisify(execFile);
const git = async (root, ...args) => (await execute('git', ['-c', 'user.name=Offline test',
  '-c', 'user.email=offline@example.invalid', ...args], {cwd: root})).stdout.trim();

async function fixture(run, {extra = false} = {}) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'europe-autoapi-access-'));
  const root = path.join(directory, 'repo'), eventPath = path.join(directory, 'event.json');
  try {
    await fs.mkdir(path.join(root, '.github/market-runs'), {recursive: true});
    await git(root, 'init', '-q', '--initial-branch=main');
    await fs.writeFile(path.join(root, 'reviewed.txt'), 'synthetic source\n');
    await git(root, 'add', '--all'); await git(root, 'commit', '-qm', 'source');
    const accepted = await git(root, 'rev-parse', 'HEAD');
    await fs.writeFile(path.join(root, EUROPE_AUTOAPI_ACCESS_MARKER), JSON.stringify({
      version: 1, operation: EUROPE_AUTOAPI_ACCESS_OPERATION, approvedSourceSha: accepted,
    }));
    if (extra) await fs.appendFile(path.join(root, 'reviewed.txt'), 'unreviewed\n');
    await git(root, 'add', '--all'); await git(root, 'commit', '-qm', 'marker');
    const source = await git(root, 'rev-parse', 'HEAD');
    await fs.writeFile(eventPath, JSON.stringify({before: accepted, after: source,
      ref: 'refs/heads/main', created: false, deleted: false, forced: false}));
    const environment = {GITHUB_REPOSITORY: 'jeep-jim/AvtoCena', GITHUB_REPOSITORY_ID: '1289722938',
      GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ATTEMPT: '1', GITHUB_EVENT_NAME: 'push',
      GITHUB_SHA: source, GITHUB_EVENT_PATH: eventPath, GITHUB_RUN_ID: '1',
      GITHUB_WORKFLOW_REF: EUROPE_AUTOAPI_ACCESS_WORKFLOW, GITHUB_JOB: 'observe',
      AUTO_API_EXISTING_KEY: 'offline-private-key'};
    await run({root, environment, accepted, source});
  } finally { await fs.rm(directory, {recursive: true, force: true}); }
}

test('one verified observation receives one existing key without exporting it or claiming listings', async () => fixture(async args => {
  let calls = 0;
  const result = await runEuropeAutoApiAccessObservation({...args,
    clock: () => '2026-12-05T00:00:00.000Z', observe: async options => {
      calls++; assert.deepEqual(options, {apiKey: 'offline-private-key'});
      return {passed: true, providerRequests: 1, filterCounts: {marks: 2}};
    }});
  assert.equal(calls, 1);
  assert.equal(result.invocation.approvedSourceSha, args.accepted);
  assert.equal(result.invocation.sourceSha, args.source);
  assert.equal(result.listingFreshnessVerified, false);
  assert.equal(result.sourceCompleteness, false);
  assert.equal(result.marketCollectionStarted, false);
  assert.equal(result.activated, false);
  assert.equal(result.mobileDeRequests, 0);
  assert.equal(result.subscriptionChanges, 0);
  assert.equal(JSON.stringify(result).includes('offline-private-key'), false);
}));

test('a rejected credential stays rejected without another observation', async () => fixture(async args => {
  let calls = 0;
  const result = await runEuropeAutoApiAccessObservation({...args, observe: async () => {
    calls++; return {passed: false, status: 'refused', httpStatus: 403, providerRequests: 1};
  }});
  assert.equal(calls, 1);
  assert.equal(result.observation.passed, false);
  assert.equal(result.activated, false);
}));

test('foreign workflow, job, repository, event, rerun and ref cannot invoke a credentialed request', async () => fixture(async args => {
  let calls = 0;
  for (const changed of [{GITHUB_WORKFLOW_REF: 'foreign'}, {GITHUB_JOB: 'collect'},
    {GITHUB_EVENT_NAME: 'workflow_dispatch'}, {GITHUB_RUN_ID: '0'}, {GITHUB_REPOSITORY_ID: '1'},
    {GITHUB_RUN_ATTEMPT: '2'}, {GITHUB_REF: 'refs/heads/other'}]) {
    await assert.rejects(runEuropeAutoApiAccessObservation({...args,
      environment: {...args.environment, ...changed}, observe: async () => {calls++;}}),
    /(?:europe_autoapi_access_native|readonly_invocation)_/);
  }
  assert.equal(calls, 0);
}));

test('unreviewed source in marker commit cannot obtain the credential callback', async () => fixture(async args => {
  let calls = 0;
  await assert.rejects(runEuropeAutoApiAccessObservation({...args, observe: async () => {calls++;}}), /marker_only_diff/);
  assert.equal(calls, 0);
}, {extra: true}));

test('proxy, preload or disabled TLS environment stops before the credentialed callback', async () => fixture(async args => {
  let calls = 0;
  for (const changed of [{HTTPS_PROXY: 'https://private.invalid'}, {NODE_OPTIONS: '--require secret.js'},
    {NODE_EXTRA_CA_CERTS: '/private.pem'}, {NODE_USE_ENV_PROXY: '1'}, {NODE_TLS_REJECT_UNAUTHORIZED: '0'}]) {
    await assert.rejects(runEuropeAutoApiAccessObservation({...args,
      environment: {...args.environment, ...changed}, observe: async () => {calls++;}}), /transport_environment/);
  }
  assert.equal(calls, 0);
}));

test('tracked source mutation during observation cannot produce a success receipt', async () => fixture(async args => {
  let calls = 0;
  await assert.rejects(runEuropeAutoApiAccessObservation({...args, observe: async () => {
    calls++; await fs.appendFile(path.join(args.root, 'reviewed.txt'), 'changed\n'); return {passed: true};
  }}), /git_unverified/);
  assert.equal(calls, 1);
}));
