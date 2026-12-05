import assert from 'node:assert/strict';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {assertLegacyUaePublicationAllowed} from '../scripts/lib/legacy-uae-publication-guard.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
test('legacy UAE publication refuses direct, mixed and normalized targets', () => {
  for (const value of ['uae', 'georgia,uae', ' UAE ', ['georgia', 'uae']])
    assert.throws(() => assertLegacyUaePublicationAllowed(value), /^Error: legacy_uae_publication_retired$/);
});
test('retirement guard leaves other targets to their existing publisher policies', () => {
  for (const value of [undefined, '', 'china,korea,japan,europe,georgia', ['georgia']])
    assert.doesNotThrow(() => assertLegacyUaePublicationAllowed(value));
});
for (const [file, key, value] of [
  ['catalog-publish-market.mjs', 'CATALOG_REBUILD_MARKETS', 'uae'],
  ['catalog-publish-raw-market.mjs', 'CATALOG_REBUILD_MARKETS', 'uae'],
  ['catalog-live-recovery-publish.mjs', 'RECOVERY_PUBLISH_MARKET', 'uae'],
  ['catalog-live-recovery-publish-batch.mjs', 'RECOVERY_BATCH_MARKETS', 'georgia,uae'],
  ['catalog-live-recovery-publish-batch-stable.mjs', 'RECOVERY_BATCH_MARKETS', 'georgia,uae'],
]) {
  test(file + ' refuses UAE before publication work with live fetch blocked', () => {
    const result = spawnSync(process.execPath,
      ['--import', 'tsx', '--import', './tests/helpers/offline-fetch.mjs', 'scripts/' + file],
      {cwd: root, env: {...process.env, [key]: value}, encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024});
    assert.equal(result.error, undefined);
    assert.equal(result.signal, null);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Error: legacy_uae_publication_retired/);
    assert.doesNotMatch(result.stdout + result.stderr, /test_live_fetch_blocked/);
  });
}
