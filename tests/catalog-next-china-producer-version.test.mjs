import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('China daily verifies both producer versions before changing the candidate environment', () => {
  const suite = fileURLToPath(new URL('./catalog-next-china-producer-version.test.py', import.meta.url));
  const result = spawnSync('python3', ['-I', '-B', suite], {encoding: 'utf8', timeout: 20000, maxBuffer: 65536});
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Ran 10 tests/);
  assert.match(result.stderr, /\nOK\n/);
});
