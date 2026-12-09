import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {PROFILE, remoteCommand, sshArguments, checkedReport, verifyInvocation} from '../scripts/catalog-next/staging-lock-bootstrap-entry.mjs';
const host = fs.readFileSync(new URL('../' + PROFILE.host, import.meta.url));
const config = fs.readFileSync(new URL('../' + PROFILE.config, import.meta.url));

test('sealed host program and separate boot-only file are exact', () => {
  assert.equal(createHash('sha256').update(host).digest('hex'), PROFILE.hostSha256);
  assert.equal(createHash('sha256').update(config).digest('hex'), PROFILE.configSha256);
  assert.equal(config.toString(), 'f! /run/lock/avtocena-staging-prepare.lock 0600 root root - -\n');
  assert.match(remoteCommand(host), /^\/usr\/bin\/env -i PATH=\/usr\/bin:\/bin \/usr\/bin\/python3 -I -B -c /);
  assert.throws(() => remoteCommand(Buffer.concat([host, Buffer.from('\n')])));
});

test('SSH pins the existing host and cannot inherit proxies, agent, command or host-key overrides', () => {
  const args = sshArguments('/fixed/key', '/fixed/known', remoteCommand(host));
  for (const value of ['StrictHostKeyChecking=yes', 'UserKnownHostsFile=/fixed/known', 'ForwardAgent=no',
    'BatchMode=yes', 'IdentitiesOnly=yes', 'ClearAllForwardings=yes', 'ProxyCommand=none',
    'ProxyJump=none', 'PermitLocalCommand=no', 'GlobalKnownHostsFile=/dev/null', 'ControlMaster=no'])
    assert.ok(args.includes(value), value);
  assert.equal(args.at(-2), 'root@151.248.113.177');
  assert.equal(args.at(-1), remoteCommand(host));
});

test('entry requires the fixed workflow push job before any SSH', () => {
  assert.throws(() => verifyInvocation({environment: {}}));
  assert.throws(() => verifyInvocation({environment: {GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'workflow_dispatch'}}));
});

test('success requires both lock observations, truthful creations and immutable accepted runtime', () => {
  const valid = {version: 1, kind: 'fixed-staging-lock-bootstrap-v1', runtime: PROFILE.runtime, image: PROFILE.image,
    completed: true, stagingBeforeMissing: true, runtimeBeforeMissing: false, bootConfigBeforeMissing: true,
    stagingLockCreated: 1, bootConfigCreated: 1, otherHostFileWrites: 0, runtimeChanges: 0,
    dataChanges: 0, supplierRequests: 0, serviceCommands: 0, processSignals: 0, healthPreflight: true,
    healthBefore: true, healthAfter: true, runtimeUnchanged: true, stagingLockHeld: true, runtimeLockHeld: true,
    locksUnchanged: true, runtimeLockPreserved: true,
    procBefore: {processes: 1, threads: 1, fds: 2, vanished: 0, stagingMatches: 0, runtimeMatches: 1},
    procAfter: {processes: 1, threads: 1, fds: 2, vanished: 0, stagingMatches: 1, runtimeMatches: 1},
    errorCode: null, errno: null, writerQuiescenceVerifiedByThisScript: false, atomicProcSnapshotClaimed: false};
  assert.equal(checkedReport(valid), valid);
  const noop = {...valid, stagingBeforeMissing: false, bootConfigBeforeMissing: false,
    stagingLockCreated: 0, bootConfigCreated: 0};
  assert.equal(checkedReport(noop), noop);
  for (const key of ['otherHostFileWrites', 'runtimeChanges', 'dataChanges', 'supplierRequests', 'serviceCommands', 'processSignals'])
    assert.throws(() => checkedReport({...valid, [key]: 1}), key);
  for (const key of ['healthPreflight', 'healthBefore', 'healthAfter', 'runtimeUnchanged', 'stagingLockHeld',
    'runtimeLockHeld', 'locksUnchanged', 'runtimeLockPreserved'])
    assert.throws(() => checkedReport({...valid, [key]: false}), key);
  assert.throws(() => checkedReport({...valid, atomicProcSnapshotClaimed: true}));
  assert.throws(() => checkedReport({...valid, writerQuiescenceVerifiedByThisScript: true}));
  assert.throws(() => checkedReport({...valid, runtime: 'wrong'}));
  assert.throws(() => checkedReport({...valid, privatePayload: 'forbidden'}));
  assert.throws(() => checkedReport({...valid, procBefore: {}}));
  for (const key of ['stagingMatches', 'runtimeMatches'])
    assert.throws(() => checkedReport({...valid, procAfter: {...valid.procAfter, [key]: 0}}));
  assert.throws(() => checkedReport({...valid, procAfter: {...valid.procAfter, fds: 262145}}));
  assert.throws(() => checkedReport({...valid, procAfter: {...valid.procAfter, stagingMatches: 2}}));
  for (const key of ['stagingBeforeMissing', 'bootConfigBeforeMissing'])
    assert.throws(() => checkedReport({...valid, [key]: false}));
  assert.throws(() => checkedReport({...valid, runtimeBeforeMissing: true}));
  assert.throws(() => checkedReport({...valid, completed: false, errorCode: 'private arbitrary message'}));
  assert.equal(checkedReport({...valid, completed: false, errorCode: 'deleted_runtime_lock_fd', procAfter: null}).stagingLockCreated, 1);
  const partial = {...valid, completed: false, errorCode: 'runtime_lock_busy', bootConfigCreated: 0,
    runtimeLockHeld: false, healthBefore: false, healthAfter: false, runtimeUnchanged: false,
    locksUnchanged: false, runtimeLockPreserved: false, procAfter: null};
  assert.equal(checkedReport(partial).stagingLockCreated, 1);
});
