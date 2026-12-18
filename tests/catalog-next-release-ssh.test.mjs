import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {EventEmitter} from 'node:events';
import {spawn} from 'node:child_process';
import {PassThrough, Writable} from 'node:stream';
import {ChinaSshSession, checkedTerminalAppImageCleanupReport, terminalAppImageCleanupPending,
  terminalAppImageCleanupFailureDiagnostic} from '../scripts/catalog-next/release-ssh.mjs';

function childWithInput(t, write, {clock, highWaterMark = 1} = {}) {
  const child = new EventEmitter();
  child.stdin = new Writable({highWaterMark, write});
  child.stdout = new PassThrough(); child.stderr = new PassThrough();
  child.kill = () => {
    if (!child.killed) { child.killed = true; queueMicrotask(() => child.emit('close', null, 'SIGTERM')); }
    return true;
  };
  const session = new ChinaSshSession(child, clock);
  t.after(() => session.abort());
  return {child, session};
}

test('abort rejects a write waiting for drain even when the pipe closes without error', {timeout: 20_000}, async t => {
  const {child, session} = childWithInput(t, (_raw, _encoding, _callback) => {});
  const pending = session.write(Buffer.from('backpressured bytes'));
  const rejected = assert.rejects(pending, /china_ssh_aborted/);
  session.abort(); await session.exited; await rejected;
  assert.equal(child.stdin.destroyed, true);
  assert.equal(child.stdin.listenerCount('drain'), 0);
  assert.equal(child.stdin.listenerCount('close'), 0);
  await assert.rejects(session.write(Buffer.from('late write')), /china_ssh_aborted/);
});

test('a real streamed upload rejects after transport closes during a blocked body write', {timeout: 20_000}, async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'china-ssh-'));
  t.after(() => fs.rm(directory, {recursive: true, force: true}));
  const filename = path.join(directory, 'details.sqlite.gz');
  await fs.writeFile(filename, Buffer.alloc(8192, 1));
  let started, request;
  const bodyStarted = new Promise(resolve => { started = resolve; });
  const {child, session} = childWithInput(t, (raw, _encoding, callback) => {
    if (!request) {
      request = JSON.parse(raw);
      queueMicrotask(() => {
        child.stdout.write(JSON.stringify({kind: 'upload-ready', id: request.id}) + '\n');
        callback();
      });
    } else {
      assert.equal(raw.length, 8192);
      started(); // Keep this callback pending to simulate a full SSH pipe.
    }
  });
  const uploading = session.upload('details.sqlite', filename);
  const rejected = assert.rejects(uploading, /china_ssh_closed/);
  await bodyStarted;
  // A remote close alone is sufficient; no local stdin error/drain is needed.
  child.emit('close', 255, null);
  await rejected;
  assert.equal(session.pending.size, 0);
  assert.equal(child.stdin.listenerCount('drain'), 0);
  assert.equal(child.stdin.listenerCount('close'), 0);
});

test('successful write callbacks remove only the temporary listeners', {timeout: 20_000}, async t => {
  let release;
  const {child, session} = childWithInput(t, (_raw, _encoding, callback) => { release = callback; });
  const writes = 25;
  for (let i = 0; i < writes; i++) {
    const pending = session.write(Buffer.from('ordinary bytes'));
    assert.equal(session.writes.size, 1);
    release(); await pending;
    assert.equal(child.stdin.listenerCount('drain'), 0);
    assert.equal(child.stdin.listenerCount('close'), 0);
    assert.equal(child.stdin.listenerCount('error'), 1); // Session's permanent error observer.
    assert.equal(child.listenerCount('close'), 1);
  }
});

function fakeClock() {
  let at = 0, sequence = 0;
  const timers = new Map();
  return {
    now: () => at,
    setTimer(fn, ms) { const id = ++sequence; timers.set(id, {fn, at: at + ms}); return id; },
    clearTimer(id) { timers.delete(id); },
    advance(ms) {
      const until = at + ms;
      for (;;) {
        const due = [...timers].filter(([, row]) => row.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]); at = due[1].at; due[1].fn();
      }
      at = until;
    },
    pending: () => timers.size,
  };
}

function exitFixture(t) {
  const clock = fakeClock(), signals = [], child = new EventEmitter();
  child.stdin = new Writable({write(_raw, _encoding, callback) { callback(); }});
  child.stdout = new PassThrough(); child.stderr = new PassThrough();
  child.kill = signal => { signals.push(signal); return true; };
  let detached = 0; child.unref = () => { detached++; };
  const session = new ChinaSshSession(child, clock);
  t.after(() => { child.emit('close', null, 'SIGKILL'); return session.abort(); });
  return {child, session, clock, signals, detached: () => detached};
}

for (const code of [0, 255])
test('close observes a normal local exit without escalation: ' + code, async t => {
  const {child, session, clock, signals, detached} = exitFixture(t), receipt = {closed: true};
  const closing = session.close();
  const checked = code === 0 ? closing : assert.rejects(closing, /china_ssh_exit$/);
  session.message({kind: 'result', id: session.sequence, value: receipt});
  await Promise.resolve();
  assert.equal(clock.pending(), 1);
  child.emit('close', code, null);
  assert.deepEqual(await session.exited, {code, signal: null});
  const result = await checked;
  if (code === 0) assert.equal(result, receipt);
  assert.equal(clock.pending(), 0); assert.deepEqual(signals, []); assert.equal(detached(), 0);
});

test('close cannot accept a zero exit after its graceful deadline forced TERM', async t => {
  const {child, session, clock, signals} = exitFixture(t);
  child.kill = signal => { signals.push(signal); child.emit('close', 0, null); return true; };
  const rejected = assert.rejects(session.close(), /china_ssh_exit_timeout/);
  session.message({kind: 'result', id: session.sequence, value: {closed: true, accepted: true}});
  await Promise.resolve(); clock.advance(5000); await rejected;
  assert.deepEqual(signals, ['SIGTERM']); assert.equal(clock.pending(), 0);
  assert.equal(session.failure.message, 'china_ssh_exit_timeout');
});

test('close settles after TERM and KILL even when no local close event arrives, without inventing an exit', async t => {
  const {child, session, clock, signals, detached} = exitFixture(t);
  let observedExit = false, settled = false;
  session.exited.then(() => { observedExit = true; });
  const closing = session.close(); closing.then(() => { settled = true; }, () => { settled = true; });
  const rejected = assert.rejects(closing, /china_ssh_exit_timeout/);
  session.message({kind: 'result', id: session.sequence, value: {closed: true, accepted: true}});
  await Promise.resolve();
  clock.advance(4999); assert.deepEqual(signals, []); assert.equal(settled, false);
  clock.advance(1); assert.deepEqual(signals, ['SIGTERM']);
  clock.advance(4999); assert.deepEqual(signals, ['SIGTERM']);
  clock.advance(1); assert.deepEqual(signals, ['SIGTERM', 'SIGKILL']);
  clock.advance(5000); await rejected;
  assert.equal(settled, true); assert.equal(observedExit, false); assert.equal(session.closed, false);
  assert.equal(child.stdin.destroyed && child.stdout.destroyed && child.stderr.destroyed, true);
  assert.equal(detached(), 1); assert.equal(clock.pending(), 0);
  await session.abort(); assert.deepEqual(signals, ['SIGTERM', 'SIGKILL']);
});

test('abort keeps the first RPC timeout and shares a bounded local shutdown across repeated calls', async t => {
  const {session, clock, signals, detached} = exitFixture(t);
  const pending = session.call('start'), rejected = assert.rejects(pending, /china_ssh_start_timeout/);
  clock.advance(1_200_000); await rejected;
  const failure = session.failure, stopped = session.abort(Error('china_ssh_later_failure'));
  assert.equal(session.abort(), stopped); assert.deepEqual(signals, ['SIGTERM']);
  clock.advance(5000); assert.deepEqual(signals, ['SIGTERM', 'SIGKILL']);
  clock.advance(5000); assert.equal(await stopped, undefined);
  assert.equal(session.failure, failure); assert.equal(session.closed, false);
  assert.equal(clock.pending(), 0); assert.equal(detached(), 1);
  await assert.rejects(session.close(), error => error === failure);
});

test('an authenticated close error remains primary when abort has to kill a stuck local child', async t => {
  const {session, clock, signals} = exitFixture(t);
  const closing = session.close(), rejected = assert.rejects(closing, /china_host_cleanup_failed/);
  session.message({kind: 'error', id: session.sequence, code: 'china_host_cleanup_failed'});
  await rejected;
  const failure = session.failure, stopped = session.abort();
  clock.advance(10_000); await stopped;
  assert.equal(session.failure, failure); assert.equal(failure.message, 'china_host_cleanup_failed');
  assert.deepEqual(signals, ['SIGTERM', 'SIGKILL']); assert.equal(clock.pending(), 0);
});

test('a real local process that replies to close but ignores TERM is killed and never reports success', {timeout: 20_000}, async t => {
  const clock = fakeClock();
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    process.on('SIGTERM', () => {});
    process.stdin.on('data', raw => {
      const request = JSON.parse(raw);
      process.stdout.write(JSON.stringify({kind: 'result', id: request.id, value: {closed: true}}) + '\\n');
    });
    setInterval(() => {}, 1000);
  `], {stdio: ['pipe', 'pipe', 'pipe']});
  t.after(() => { child.kill('SIGKILL'); child.stdin.destroy(); });
  const replied = new Promise(resolve => child.stdout.once('data', resolve));
  const session = new ChinaSshSession(child, clock);
  const rejected = assert.rejects(session.close(), /china_ssh_exit_timeout/);
  await replied; await new Promise(resolve => setImmediate(resolve));
  clock.advance(5000); clock.advance(5000);
  await rejected;
  assert.deepEqual(await session.exited, {code: null, signal: 'SIGKILL'});
  assert.equal(session.failure.message, 'china_ssh_exit_timeout'); assert.equal(clock.pending(), 0);
});

async function uploadFile(t, bytes = 8192) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'china-ssh-progress-'));
  t.after(() => fs.rm(directory, {recursive: true, force: true}));
  const filename = path.join(directory, 'private-local-name.gz');
  await fs.writeFile(filename, Buffer.alloc(bytes, 1)); return filename;
}

const regSource = {amzDate: '20261129T180000Z', credential: 'test-key/20261129/us-east-1/s3/aws4_request',
  signature: 'a'.repeat(64), etag: '"' + 'b'.repeat(32) + '"'};

test('REG image upload sends only a closed capability and counts only host-confirmed bytes', async t => {
  const progress = [], requests = [], clock = fakeClock();
  const {child, session} = childWithInput(t, (raw, _encoding, callback) => {
    const request = JSON.parse(raw); requests.push(request); callback();
    queueMicrotask(() => {
      child.stdout.write(JSON.stringify({kind: 'upload-ready', id: request.id}) + '\n');
      for (const receivedBytes of [0, 4096, 8192]) {
        clock.advance(60000);
        child.stdout.write(JSON.stringify({kind: 'upload-progress', id: request.id,
          value: {phase: 'receiving', receivedBytes, expectedBytes: 8192}}) + '\n');
      }
      child.stdout.write(JSON.stringify({kind: 'upload-progress', id: request.id,
        value: {phase: 'verifying', receivedBytes: 8192, expectedBytes: 8192}}) + '\n');
      child.stdout.write(JSON.stringify({kind: 'result', id: request.id,
        value: {verified: true, file: 'image.tar', bytes: 16384}}) + '\n');
    });
  }, {clock});
  assert.deepEqual(await session.uploadFromReg('image.tar', regSource, {expectedBytes: 8192, onProgress: row => progress.push(row)}),
    {verified: true, file: 'image.tar', bytes: 16384});
  assert.equal(requests.length, 1); assert.deepEqual(requests[0].params, {name: 'image.tar', regSource});
  assert(progress.every(row => row.sentBytes === 0)); assert.equal(progress.at(-1).receivedBytes, 8192);
  assert.equal(progress.at(-1).phase, 'upload_complete'); assert.equal(clock.pending(), 0);
  assert(!JSON.stringify(progress).includes(regSource.signature)); assert(!JSON.stringify(progress).includes('test-key'));
});

test('REG stalled reads preserve the idle timeout and remote errors remain the first terminal cause', async t => {
  for (const failure of ['idle', 'remote']) {
    const clock = fakeClock(), progress = []; let request, entered;
    const started = new Promise(resolve => { entered = resolve; });
    const {child, session} = childWithInput(t, (raw, _encoding, callback) => {
      request = JSON.parse(raw); callback();
      queueMicrotask(() => { child.stdout.write(JSON.stringify({kind: 'upload-ready', id: request.id}) + '\n'); entered(); });
    }, {clock});
    const pending = session.uploadFromReg('image.tar', regSource, {expectedBytes: 8192, onProgress: row => progress.push(row)});
    const rejected = assert.rejects(pending, failure === 'idle' ? /china_ssh_upload_idle_timeout/ : /china_host_reg_image_http/);
    await started;
    if (failure === 'idle') clock.advance(5 * 60 * 1000);
    else child.stdout.write(JSON.stringify({kind: 'error', id: request.id, code: 'china_host_reg_image_http'}) + '\n');
    await rejected; await session.exited;
    assert.equal(progress.at(-1).phase, 'upload_failed'); assert.equal(progress.at(-1).sentBytes, 0);
    assert.equal(clock.pending(), 0);
  }
});

test('REG header completion starts one fresh body idle window, while repeated zero counts cannot renew it', async t => {
  for (const progressing of [true, false]) {
    const clock = fakeClock(), progress = []; let request, entered;
    const started = new Promise(resolve => { entered = resolve; });
    const {child, session} = childWithInput(t, (raw, _encoding, callback) => {
      request = JSON.parse(raw); callback();
      queueMicrotask(() => { child.stdout.write(JSON.stringify({kind: 'upload-ready', id: request.id}) + '\n'); entered(); });
    }, {clock});
    const pending = session.uploadFromReg('image.tar', regSource, {expectedBytes: 8192, onProgress: row => progress.push(row)});
    const finished = progressing ? pending : assert.rejects(pending, /china_ssh_upload_idle_timeout/);
    await started;
    const host = (phase, receivedBytes) => child.stdout.write(JSON.stringify({kind: 'upload-progress', id: request.id,
      value: {phase, receivedBytes, expectedBytes: 8192}}) + '\n');
    clock.advance(4 * 60 * 1000); host('receiving', 0); // Validated HTTP headers after four minutes.
    clock.advance(4 * 60 * 1000); assert.equal(session.failure, null); // Beyond the original ready deadline.
    if (progressing) {
      host('receiving', 4096); clock.advance(4 * 60 * 1000); assert.equal(session.failure, null);
      host('verifying', 8192);
      child.stdout.write(JSON.stringify({kind: 'result', id: request.id,
        value: {verified: true, file: 'image.tar', bytes: 16384}}) + '\n');
      assert.equal((await finished).verified, true); assert.equal(progress.at(-1).phase, 'upload_complete');
    } else {
      host('receiving', 0); // This duplicate must not move the deadline from minute nine to thirteen.
      clock.advance(60 * 1000); await finished; await session.exited;
      assert.equal(progress.at(-1).phase, 'upload_failed'); assert.equal(progress.at(-1).receivedBytes, 0);
    }
    assert.equal(clock.pending(), 0);
  }
});

test('REG capabilities reject arbitrary URL/header fields and cannot transfer generation files', async t => {
  const {session} = childWithInput(t, () => { assert.fail('invalid capability reached SSH'); });
  for (const [name, source] of [['details.sqlite', regSource], ['image.tar', {...regSource, url: 'https://other.invalid'}],
    ['image.tar', {...regSource, signature: 'raw-private-text'}], ['image.tar', {...regSource, etag: '"x"'}]]) {
    await assert.rejects(session.uploadFromReg(name, source, {expectedBytes: 8192}), /china_ssh_reg_source/);
  }
  assert.equal(session.pending.size, 0);
});

test('a buffered write is unfinished until its callback and preserves the first timeout across pipe close', async t => {
  let complete;
  const {child, session} = childWithInput(t, (_raw, _encoding, callback) => { complete = callback; }, {highWaterMark: 65536});
  let finished = false;
  const writing = session.write(Buffer.from('small buffered chunk')).then(() => { finished = true; });
  const failure = Error('china_ssh_upload_idle_timeout');
  const rejected = assert.rejects(writing, error => error === failure);
  await Promise.resolve(); assert.equal(finished, false);
  session.abort(failure); await session.exited; await rejected;
  complete(); child.emit('error', Error('private transport text'));
  assert.equal(session.failure, failure); assert.equal(session.writes.size, 0);
  await assert.rejects(session.write(Buffer.from('late')), error => error === failure);
});

test('a progressing upload can exceed thirty minutes and reports only aggregate progress', {timeout: 20_000}, async t => {
  const bytes = 20 * 128 * 1024 + 7, filename = await uploadFile(t, bytes), clock = fakeClock(), progress = [];
  let request, sent = 0;
  const {child, session} = childWithInput(t, (raw, _encoding, callback) => {
    if (!request) {
      request = JSON.parse(raw); callback();
      queueMicrotask(() => child.stdout.write(JSON.stringify({kind: 'upload-ready', id: request.id}) + '\n'));
    } else {
      clock.advance(2 * 60 * 1000); sent += raw.length; callback();
      if (sent === bytes) queueMicrotask(() => {
        child.stdout.write(JSON.stringify({kind: 'upload-progress', id: request.id,
          value: {phase: 'verifying', receivedBytes: bytes, expectedBytes: bytes}}) + '\n');
        child.stdout.write(JSON.stringify({kind: 'result', id: request.id, value: {verified: true, file: 'image.tar', bytes}}) + '\n');
      });
    }
  }, {clock});
  const result = await session.upload('image.tar', filename, {expectedBytes: bytes, onProgress: row => progress.push(row)});
  assert.equal(result.verified, true); assert(clock.now() > 30 * 60 * 1000);
  assert.equal(session.failure, null); assert.equal(clock.pending(), 0); assert.equal(session.pending.size, 0);
  assert.equal(progress.at(-1).phase, 'upload_complete'); assert.equal(progress.at(-1).sentBytes, bytes);
  assert.equal(progress.at(-1).receivedBytes, bytes); assert.equal(progress.at(-1).expectedBytes, bytes);
  for (const row of progress) {
    assert.deepEqual(Object.keys(row).sort(), ['elapsedMs', 'expectedBytes', 'file', 'phase', 'receivedBytes', 'sentBytes']);
    assert.equal(row.file, 'image.tar'); assert(Number.isSafeInteger(row.elapsedMs) && row.elapsedMs >= 0);
  }
  assert(!JSON.stringify(progress).includes('private-local-name'));
});

test('ready and verification waits retain separate bounded deadlines', {timeout: 20_000}, async t => {
  for (const stage of ['ready', 'verify']) {
    const filename = await uploadFile(t), clock = fakeClock(), progress = [];
    let seen, request, bodySeen;
    const waiting = new Promise(resolve => { seen = resolve; });
    const body = new Promise(resolve => { bodySeen = resolve; });
    const {child, session} = childWithInput(t, (raw, _encoding, callback) => {
      if (!request) {
        request = JSON.parse(raw); callback(); seen();
        if (stage === 'verify') queueMicrotask(() => child.stdout.write(JSON.stringify({kind: 'upload-ready', id: request.id}) + '\n'));
      } else {
        callback(); bodySeen();
        queueMicrotask(() => child.stdout.write(JSON.stringify({kind: 'upload-progress', id: request.id,
          value: {phase: 'verifying', receivedBytes: 8192, expectedBytes: 8192}}) + '\n'));
      }
    }, {clock});
    const upload = session.upload('image.tar', filename, {onProgress: row => progress.push(row)});
    const rejected = assert.rejects(upload, new RegExp('china_ssh_upload_' + stage + '_timeout'));
    await waiting;
    if (stage === 'verify') {
      await body;
      while (!progress.some(row => row.phase === 'upload_verifying')) await new Promise(resolve => setImmediate(resolve));
    }
    clock.advance((stage === 'ready' ? 5 : 30) * 60 * 1000);
    await rejected; await session.exited;
    assert.equal(progress.at(-1).phase, 'upload_failed');
    assert.equal(progress.at(-1).sentBytes, stage === 'ready' ? 0 : 8192);
    assert.equal(clock.pending(), 0); assert.equal(session.failure.message, 'china_ssh_upload_' + stage + '_timeout');
  }
});

test('local EOF waits for increasing remote receipt and equal-count verification without inventing host progress', {timeout: 20_000}, async t => {
  const filename = await uploadFile(t), clock = fakeClock(), progress = [];
  let request;
  const {child, session} = childWithInput(t, (raw, _encoding, callback) => {
    if (!request) {
      request = JSON.parse(raw); callback();
      queueMicrotask(() => child.stdout.write(JSON.stringify({kind: 'upload-ready', id: request.id}) + '\n'));
    } else callback();
  }, {clock});
  const upload = session.upload('image.tar', filename, {onProgress: row => progress.push(row)});
  const rejected = assert.rejects(upload, /china_ssh_upload_verify_timeout/);
  while (!progress.some(row => row.phase === 'upload_sending' && row.sentBytes === 8192))
    await new Promise(resolve => setImmediate(resolve));
  assert(!progress.some(row => row.phase === 'upload_verifying'));
  assert.equal(progress.at(-1).receivedBytes, 0);
  const host = (phase, receivedBytes) => child.stdout.write(JSON.stringify({kind: 'upload-progress', id: request.id,
    value: {phase, receivedBytes, expectedBytes: 8192}}) + '\n');
  for (const receivedBytes of [4096, 8192]) {
    clock.advance(4 * 60 * 1000); host('receiving', receivedBytes);
    assert.equal(session.failure, null);
  }
  host('verifying', 8192);
  assert.equal(progress.at(-1).phase, 'upload_verifying');
  assert.equal(progress.at(-1).receivedBytes, 8192);
  clock.advance(29 * 60 * 1000); host('verifying', 8192);
  assert.equal(session.failure, null);
  clock.advance(60 * 1000); await rejected; await session.exited;
  assert.equal(progress.at(-1).phase, 'upload_failed');
  assert.equal(session.failure.message, 'china_ssh_upload_verify_timeout');
  assert.equal(clock.pending(), 0);
});

test('a stalled body does not reset its idle timeout for repeated host counters', {timeout: 20_000}, async t => {
  const filename = await uploadFile(t), clock = fakeClock(), progress = [];
  let request, entered;
  const blocked = new Promise(resolve => { entered = resolve; });
  const {child, session} = childWithInput(t, (raw, _encoding, callback) => {
    if (!request) {
      request = JSON.parse(raw); callback();
      queueMicrotask(() => child.stdout.write(JSON.stringify({kind: 'upload-ready', id: request.id}) + '\n'));
    } else entered();
  }, {clock});
  const upload = session.upload('image.tar', filename, {onProgress: row => progress.push(row)});
  const rejected = assert.rejects(upload, error => error.message === 'china_ssh_upload_idle_timeout');
  await blocked;
  for (let i = 0; i < 4; i++) {
    clock.advance(60 * 1000);
    child.stdout.write(JSON.stringify({kind: 'upload-progress', id: request.id,
      value: {phase: 'receiving', receivedBytes: 0, expectedBytes: 8192}}) + '\n');
  }
  clock.advance(60 * 1000); await rejected; await session.exited;
  assert.equal(progress.at(-1).phase, 'upload_failed'); assert.equal(progress.at(-1).sentBytes, 0);
  assert.equal(session.failure.message, 'china_ssh_upload_idle_timeout'); assert.equal(clock.pending(), 0);
});

test('an authenticated remote upload error releases a blocked writer without being masked by close', {timeout: 20_000}, async t => {
  const filename = await uploadFile(t);
  let request, entered;
  const blocked = new Promise(resolve => { entered = resolve; });
  const {child, session} = childWithInput(t, (raw, _encoding, callback) => {
    if (!request) {
      request = JSON.parse(raw); callback();
      queueMicrotask(() => child.stdout.write(JSON.stringify({kind: 'upload-ready', id: request.id}) + '\n'));
    } else entered();
  });
  const upload = session.upload('image.tar', filename);
  const rejected = assert.rejects(upload, error => error.message === 'china_host_upload_checksum');
  await blocked;
  child.stdout.write(JSON.stringify({kind: 'error', id: request.id, code: 'china_host_upload_checksum'}) + '\n');
  await rejected; await session.exited;
  assert.equal(session.failure.message, 'china_host_upload_checksum'); assert.equal(session.writes.size, 0);
});

test('host progress is bound to this upload size and refuses decreasing or premature verification counters', {timeout: 20_000}, async t => {
  for (const invalid of [
    {phase: 'receiving', receivedBytes: 1, expectedBytes: 999},
    {phase: 'receiving', receivedBytes: 8193, expectedBytes: 8192},
    {phase: 'receiving', receivedBytes: -1, expectedBytes: 8192},
    {phase: 'receiving', receivedBytes: 0, expectedBytes: 8192},
    {phase: 'verifying', receivedBytes: 1, expectedBytes: 8192},
    {phase: 'receiving', receivedBytes: 0, expectedBytes: 8192, private: 'must-not-escape'},
  ]) {
    const filename = await uploadFile(t), progress = [];
    let request, entered;
    const blocked = new Promise(resolve => { entered = resolve; });
    const {child, session} = childWithInput(t, (raw, _encoding, callback) => {
      if (!request) {
        request = JSON.parse(raw); callback();
        queueMicrotask(() => child.stdout.write(JSON.stringify({kind: 'upload-ready', id: request.id}) + '\n'));
      } else entered();
    });
    const upload = session.upload('image.tar', filename, {onProgress: row => progress.push(row)});
    const rejected = assert.rejects(upload, /china_ssh_protocol/);
    await blocked;
    child.stdout.write(JSON.stringify({kind: 'upload-progress', id: request.id,
      value: {phase: 'receiving', receivedBytes: 1, expectedBytes: 8192}}) + '\n');
    child.stdout.write(JSON.stringify({kind: 'upload-progress', id: request.id, value: invalid}) + '\n');
    await rejected; await session.exited;
    assert(!JSON.stringify(progress).includes('must-not-escape'));
  }
});

test('a pipe error rejects the pending write with a safe code', {timeout: 20_000}, async t => {
  const {child, session} = childWithInput(t, (_raw, _encoding, _callback) => {});
  const pending = session.write(Buffer.from('blocked'));
  const rejected = assert.rejects(pending, error => error.message === 'china_ssh_input');
  child.stdin.destroy(Error('private transport diagnostic must not escape'));
  await rejected;
  assert.equal(child.stdin.listenerCount('drain'), 0);
});

function imageResult(overrides = {}) {
  return {version: 1, kind: 'china-terminal-app-image-cleanup-v1', completed: true, status: 'removed',
    uncertain: false, imagesRemoved: 1, runtimeSha: 'a'.repeat(40), imageId: 'sha256:' + 'b'.repeat(64),
    witnessSha256: 'c'.repeat(64), diskFreeBytesBefore: 100, diskFreeBytesAfter: 175,
    measuredFreeBytesChange: 75, reason: 'exact_terminal_image', ...overrides};
}

test('terminal image success copier requires completed evidence and measures df independently of image size', () => {
  const valid = imageResult();
  assert.deepEqual(checkedTerminalAppImageCleanupReport(valid), valid);
  assert.equal(Object.isFrozen(checkedTerminalAppImageCleanupReport(valid)), true);
  for (const patch of [{completed: false}, {uncertain: true}, {status: 'pending'}, {imagesRemoved: 0},
    {diskFreeBytesBefore: -1}, {diskFreeBytesAfter: Number.MAX_SAFE_INTEGER + 1}, {measuredFreeBytesChange: 1},
    {reason: 'raw private diagnostic'}, {witnessSha256: 'not-a-hash'}, {runtimeSha: null}, {sql: 'private'}]) {
    assert.throws(() => checkedTerminalAppImageCleanupReport({...valid, ...patch}), /china_ssh_app_image_report/);
  }
  for (const reason of ['current_or_rollback', 'container_reference', 'pinned_image', 'retained_bootstrap', 'ineligible_image']) {
    assert.equal(checkedTerminalAppImageCleanupReport(imageResult({status: 'protected', imagesRemoved: 0, reason})).reason, reason);
  }
  assert.equal(checkedTerminalAppImageCleanupReport(imageResult({diskFreeBytesAfter: 70, measuredFreeBytesChange: -30})).imagesRemoved, 1);
  let reads = 0;
  const accessor = {...valid}; Object.defineProperty(accessor, 'reason', {enumerable: true, get() { reads++; return 'exact_terminal_image'; }});
  assert.throws(() => checkedTerminalAppImageCleanupReport(accessor)); assert.equal(reads, 0);
});

test('terminal image pending projection is bounded and does not invoke or echo remote getters/messages', () => {
  const pending = {version: 1, kind: 'china-terminal-app-image-cleanup-v1', completed: false,
    status: 'pending', uncertain: true, errorCode: 'delete_not_confirmed'};
  assert.deepEqual(terminalAppImageCleanupPending({appImageCleanup: pending}), pending);
  const fallback = terminalAppImageCleanupPending(Error('private source URL and token'));
  assert.equal(fallback.errorCode, 'operation_failed'); assert.equal(fallback.uncertain, true);
  let reads = 0;
  const accessor = Object.defineProperty({}, 'appImageCleanup', {get() { reads++; throw Error('private'); }});
  assert.deepEqual(terminalAppImageCleanupPending(accessor), fallback); assert.equal(reads, 0);
  for (const value of [null, {...pending, extra: 'private'}, {...pending, completed: true}, {...pending, errorCode: 'private-url'}]) {
    assert.deepEqual(terminalAppImageCleanupPending({appImageCleanup: value}), fallback);
  }
});

test('terminal image pending diagnostics preserve only exact finite metadata without changing failure authority', () => {
  const pending = {version: 1, kind: 'china-terminal-app-image-cleanup-v1', completed: false,
    status: 'pending', uncertain: false, errorCode: 'proof_invalid'};
  const diagnostic = {version: 1, kind: 'china-terminal-app-image-failure-v1',
    phase: 'host_prepare', code: 'china_host_app_image_failed_plan'};
  const actual = terminalAppImageCleanupPending({appImageCleanup: {...pending, failureDiagnostic: diagnostic}});
  assert.deepEqual(actual, {...pending, failureDiagnostic: diagnostic});
  assert.notEqual(actual.failureDiagnostic, diagnostic);
  assert(Object.isFrozen(actual) && Object.isFrozen(actual.failureDiagnostic));
  assert(Buffer.byteLength(JSON.stringify(actual.failureDiagnostic)) <= 256);
  assert.deepEqual(terminalAppImageCleanupPending({appImageCleanup: pending}), pending, 'legacy pending stays unchanged');
  assert.throws(() => checkedTerminalAppImageCleanupReport({...imageResult(), failureDiagnostic: diagnostic}),
    /china_ssh_app_image_report/, 'diagnostics cannot extend the completed proof contract');
  for (const invalid of [null, [], {...diagnostic, version: 2}, {...diagnostic, phase: 'private phase'},
    {...diagnostic, code: 'china_host_app_image_private_secret'}, {...diagnostic, extra: 'private://secret'},
    {...diagnostic, code: 'x'.repeat(300)}, Object.assign(Object.create({private: true}), diagnostic),
    {...diagnostic, [Symbol('private')]: true}]) {
    assert.deepEqual(terminalAppImageCleanupPending({appImageCleanup: {...pending, failureDiagnostic: invalid}}), pending,
      'malformed optional metadata must not change pending status or uncertainty');
  }
});

test('terminal image pending diagnostics never invoke proxy traps or nested accessors', () => {
  const pending = {version: 1, kind: 'china-terminal-app-image-cleanup-v1', completed: false,
    status: 'pending', uncertain: false, errorCode: 'proof_invalid'};
  const diagnostic = {version: 1, kind: 'china-terminal-app-image-failure-v1',
    phase: 'host_prepare', code: 'china_host_app_image_failed_plan'};
  let touched = 0;
  const trap = () => { touched++; throw Error('private://must-not-escape'); };
  const proxy = value => new Proxy(value, {get: trap, getPrototypeOf: trap, ownKeys: trap, getOwnPropertyDescriptor: trap});
  const accessor = {...diagnostic}; Object.defineProperty(accessor, 'code', {enumerable: true, get: trap});
  const optionalAccessor = {...pending}; Object.defineProperty(optionalAccessor, 'failureDiagnostic', {enumerable: true, get: trap});
  for (const value of [proxy(diagnostic), accessor])
    assert.deepEqual(terminalAppImageCleanupPending({appImageCleanup: {...pending, failureDiagnostic: value}}), pending);
  assert.deepEqual(terminalAppImageCleanupPending({appImageCleanup: optionalAccessor}), pending);
  const fallback = terminalAppImageCleanupPending({});
  assert.deepEqual(terminalAppImageCleanupPending(proxy({appImageCleanup: pending})), fallback);
  assert.deepEqual(terminalAppImageCleanupPending({appImageCleanup: proxy(pending)}), fallback);
  const outerAccessor = Object.defineProperty({}, 'appImageCleanup', {get: trap});
  assert.deepEqual(terminalAppImageCleanupPending(outerAccessor), fallback);
  assert.equal(touched, 0);
});

test('terminal image failure factory records fixed causes without evaluating exception properties', () => {
  const expected = code => ({version: 1, kind: 'china-terminal-app-image-failure-v1', phase: 'host_prepare', code});
  for (const code of ['china_ssh_exit_timeout', 'china_host_app_image_failed_plan', 'china_host_predecessor_proof_hash',
    'china_host_japan_code149_terminal_history_pricing', 'china_host_japan_code149_terminal_history_receipt',
    'china_host_europe_code_identity', 'china_host_europe_retained_image',
    'china_host_docker_http_100', 'china_host_docker_http_200', 'china_host_docker_http_503', 'china_host_docker_http_599'])
    assert.deepEqual(terminalAppImageCleanupFailureDiagnostic(Error(code), 'host_prepare'), expected(code));
  for (const message of ['private://secret', 'china_host_app_image_private_secret',
    'china_host_japan_code149_terminal_history_plan_private', 'china_host_japan_code149_terminal_history_pricing/path',
    'china_host_docker_http_99', 'china_host_docker_http_600'])
    assert.deepEqual(terminalAppImageCleanupFailureDiagnostic(Error(message), 'host_prepare'), expected('operation_failed'));
  assert.deepEqual(terminalAppImageCleanupFailureDiagnostic(Object.assign(Error('private path'), {code: 'ENOENT'}), 'policy'),
    {...expected('ENOENT'), phase: 'policy'});
  assert.equal(terminalAppImageCleanupFailureDiagnostic(Error('china_host_app_image_failed_plan'), 'private phase'), undefined);
  let touched = 0;
  const trap = () => { touched++; throw Error('private://secret'); };
  const accessor = Object.create(null, {message: {get: trap}, code: {get: trap}});
  const proxy = new Proxy({}, {get: trap, getPrototypeOf: trap, ownKeys: trap, getOwnPropertyDescriptor: trap});
  for (const value of [accessor, proxy])
    assert.deepEqual(terminalAppImageCleanupFailureDiagnostic(value, 'host_prepare'), expected('operation_failed'));
  assert.equal(touched, 0);
});

test('the exact terminal-image RPC preserves only its safe pending receipt on a failed DELETE', async t => {
  const pending = {version: 1, kind: 'china-terminal-app-image-cleanup-v1', completed: false,
    status: 'pending', uncertain: true, errorCode: 'delete_not_confirmed'};
  const {child, session} = childWithInput(t, (raw, _encoding, callback) => {
    const request = JSON.parse(raw);
    assert.equal(request.method, 'retire_terminal_app_image');
    queueMicrotask(() => {
      child.stdout.write(JSON.stringify({kind: 'error', id: request.id, code: 'china_host_app_image_delete_reply',
        appImageCleanup: pending, unrelated: 'private'}) + '\n');
      callback();
    });
  });
  await assert.rejects(session.call('retire_terminal_app_image', {action: 'remove'}), error => {
    assert.equal(error.message, 'china_host_app_image_delete_reply');
    assert.deepEqual(error.appImageCleanup, pending); assert.equal(Object.hasOwn(error, 'unrelated'), false); return true;
  });
});

test('cleanup distinguishes controller bootstrap from a host prepare timeout without exposing arbitrary details', () => {
  for (const code of ['china_ssh_bootstrap_timeout','china_ssh_retire_terminal_app_image_timeout']) {
    assert.equal(terminalAppImageCleanupFailureDiagnostic(Error(code),'host_prepare').code,code);
    assert.equal(terminalAppImageCleanupFailureDiagnostic(Error(code+' private detail'),'host_prepare').code,'operation_failed');
  }
});
