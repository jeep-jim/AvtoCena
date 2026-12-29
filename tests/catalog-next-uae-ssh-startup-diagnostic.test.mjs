import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough, Writable} from 'node:stream';
import {mkdtemp, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {openUaeDataSsh} from '../scripts/catalog-next/uae-data-ssh.mjs';
import {safeEuropeSshStartupDiagnostic} from '../scripts/catalog-next/europe-data-ssh.mjs';
import {classifySshStartupIssue, safeSshStartupDiagnostic} from '../scripts/lib/ssh-startup-diagnostic.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));

function refusedSsh(message, onSpawn) {
  return (_command, args) => {
    onSpawn(args);
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new Writable({
      write(_bytes,_encoding,done) {
        done();
        queueMicrotask(() => {
          child.stderr.write(message);
          child.emit('close',255);
        });
      },
    });
    child.kill = () => {};
    return child;
  };
}

test('UAE records a bounded timeout diagnostic after existing startup retries', async () => {
  const directory = await mkdtemp(path.join(tmpdir(),'uae-ssh-diagnostic-'));
  const calls = [];
  try {
    await assert.rejects(openUaeDataSsh({root,directory,privateKey:'fixture-key',
      spawnImpl:refusedSsh('Connection timed out (fixture transport message)',args=>calls.push(args))}),error=>{
      assert.equal(error.message,'uae_ssh_closed');
      assert.deepEqual(error.startupDiagnostic,{attempts:3,issue:'connect_timeout',exitCode:255});
      assert.ok(!JSON.stringify(error.startupDiagnostic).includes('fixture'));
      return true;
    });
    assert.equal(calls.length,3);
    assert.ok(calls.every(args=>args.includes('StrictHostKeyChecking=yes')));
    assert.deepEqual(await readdir(directory),[]);
  } finally {
    await rm(directory,{recursive:true,force:true});
  }
});

test('UAE does not retry denial or expose raw SSH output', async () => {
  const directory = await mkdtemp(path.join(tmpdir(),'uae-ssh-diagnostic-'));
  let attempts=0;
  try {
    await assert.rejects(openUaeDataSsh({root,directory,privateKey:'fixture-key',
      spawnImpl:refusedSsh('Permission denied (fixture identity)',()=>{attempts++;})}),error=>{
      assert.deepEqual(error.startupDiagnostic,{attempts:1,issue:'access_denied',exitCode:255});
      return true;
    });
    assert.equal(attempts,1);
    assert.deepEqual(await readdir(directory),[]);
  } finally {
    await rm(directory,{recursive:true,force:true});
  }
});

test('Europe retains its existing sanitizer and unknown SSH text is discarded', () => {
  assert.equal(safeEuropeSshStartupDiagnostic,safeSshStartupDiagnostic);
  assert.equal(classifySshStartupIssue('fixture unknown raw message'),null);
  assert.equal(safeSshStartupDiagnostic({attempts:1,issue:'fixture raw text',exitCode:255}),undefined);
  assert.equal(safeSshStartupDiagnostic({attempts:1,issue:'unknown',exitCode:255,raw:'fixture'}),undefined);
});
