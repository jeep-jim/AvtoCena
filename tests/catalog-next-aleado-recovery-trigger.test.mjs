import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const workflow = readFileSync(new URL('../.github/workflows/aleado-trades-recovery-20261227.yml', import.meta.url), 'utf8');
const script = workflow.split('run: |\n')[1].replace(/^          /gm, '');
const prior = {event: 'schedule', status: 'completed', conclusion: 'failure', created_at: '2026-12-27T06:37:18Z'};
const trustedBlob = 'ed7e364f4f8796bce909e3b1dbbbec184667f902';
const preflightStep = 'Validate live Japan pricing settings before activating the selected section';

function run(runs, {date = '2026-12-27', reader = trustedBlob, verified = true} = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'aleado-dispatch-'));
  try {
    const bin = path.join(root, 'bin');
    mkdirSync(bin);
    const stub = (name, body) => writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, {mode: 0o700});
    stub('date', 'printf "%s\\n" "$TEST_DAY"');
    stub('gh', `case "$2" in
      --method) printf "%s\\n" "$*" >> dispatched ;;
      */contents/*) printf "%s\\n" "$TEST_READER" ;;
      */jobs) cat jobs.json ;;
      *) cat input.json ;;
    esac`);
    writeFileSync(path.join(root, 'input.json'), JSON.stringify({workflow_runs: runs}));
    writeFileSync(path.join(root, 'jobs.json'), JSON.stringify({jobs: [{name: 'transport', conclusion: 'success',
      steps: [{name: preflightStep, conclusion: verified ? 'success' : 'failure'}]}]}));
    writeFileSync(path.join(root, 'dispatched'), '');
    const result = spawnSync('bash', ['-c', script], {cwd: root, encoding: 'utf8',
      env: {...process.env, PATH: `${bin}:${process.env.PATH}`, TEST_DAY: date, TEST_READER: reader,
        PREFLIGHT_RUN_ID: '42', PREFLIGHT_SHA: 'a'.repeat(40), PREFLIGHT_CREATED_AT: '2026-12-27T09:47:00Z'}});
    return {status: result.status, dispatch: readFileSync(path.join(root, 'dispatched'), 'utf8')};
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
}

test('uses the repaired Aleado transport once for the outstanding trades slot', () => {
  const checks = {event: 'pull_request', status: 'completed', conclusion: 'success', created_at: '2026-12-27T07:40:04Z'};
  const result = run([prior, checks]);
  assert.equal(result.status, 0);
  assert.equal(result.dispatch, 'api --method POST repos/jeep-jim/AvtoCena/actions/workflows/aleado-japan-cycle.yml/dispatches -f ref=main -f inputs[section]=trades\n');
});

test('refuses missing proof, active or already attempted imports, and a later day', () => {
  assert.notEqual(run([prior], {verified: false}).status, 0);
  assert.equal(run([prior], {verified: false}).dispatch, '');
  assert.equal(run([prior], {reader: 'b'.repeat(40)}).dispatch, '');
  const active = {...prior, status: 'in_progress'};
  const attempted = {...prior, event: 'workflow_dispatch', created_at: '2026-12-27T09:48:00Z'};
  assert.equal(run([active]).dispatch, '');
  assert.equal(run([{...prior, conclusion: 'success'}]).dispatch, '');
  assert.equal(run([attempted]).dispatch, '');
  assert.equal(run([], {date: '2026-12-28'}).dispatch, '');
});
