import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const workflow = readFileSync(new URL('../.github/workflows/aleado-trades-recovery-20261227.yml', import.meta.url), 'utf8');
const script = workflow.split('run: |\n')[1].replace(/^          /gm, '');
const proof = {id: 52087517863, head_sha: '091bb7a0ed24c66988563faa39c1a46ffe19ec75', event: 'push',
  status: 'completed', conclusion: 'success', created_at: '2026-12-27T09:22:37Z'};
const prior = {event: 'schedule', status: 'completed', conclusion: 'failure', created_at: '2026-12-27T06:37:18Z'};

function run(runs, date = '2026-12-27') {
  const root = mkdtempSync(path.join(os.tmpdir(), 'aleado-dispatch-'));
  try {
    const bin = path.join(root, 'bin');
    mkdirSync(bin);
    const stub = (name, body) => writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, {mode: 0o700});
    stub('date', 'printf "%s\\n" "$TEST_DAY"');
    stub('gh', 'if [ "$2" = "--method" ]; then printf "%s\\n" "$*" >> dispatched; else cat input.json; fi');
    writeFileSync(path.join(root, 'input.json'), JSON.stringify({workflow_runs: runs}));
    writeFileSync(path.join(root, 'dispatched'), '');
    const result = spawnSync('bash', ['-c', script], {cwd: root, encoding: 'utf8',
      env: {...process.env, PATH: `${bin}:${process.env.PATH}`, TEST_DAY: date}});
    return {status: result.status, dispatch: readFileSync(path.join(root, 'dispatched'), 'utf8')};
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
}

test('uses the repaired Aleado transport once for the outstanding trades slot', () => {
  const checks = {event: 'pull_request', status: 'completed', conclusion: 'success', created_at: '2026-12-27T07:40:04Z'};
  const result = run([prior, proof, checks]);
  assert.equal(result.status, 0);
  assert.equal(result.dispatch, 'api --method POST repos/jeep-jim/AvtoCena/actions/workflows/aleado-japan-cycle.yml/dispatches -f ref=main -f inputs[section]=trades\n');
});

test('refuses missing proof, active or already attempted imports, and a later day', () => {
  assert.notEqual(run([prior]).status, 0);
  assert.equal(run([prior]).dispatch, '');
  const active = {...prior, status: 'in_progress'};
  const attempted = {...prior, event: 'workflow_dispatch', created_at: '2026-12-27T09:24:00Z'};
  assert.equal(run([proof, active]).dispatch, '');
  assert.equal(run([proof, {...prior, conclusion: 'success'}]).dispatch, '');
  assert.equal(run([proof, attempted]).dispatch, '');
  assert.equal(run([proof], '2026-12-28').dispatch, '');
});
