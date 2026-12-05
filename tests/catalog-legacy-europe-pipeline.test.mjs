import assert from 'node:assert/strict';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {assertLegacyEuropePipelineAllowed} from '../scripts/lib/legacy-europe-pipeline-guard.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

test('legacy Europe entry rejects direct, mixed and normalized target lists', () => {
  for (const value of ['europe', 'georgia,europe', ' EUROPE ', ['georgia', 'europe']])
    assert.throws(() => assertLegacyEuropePipelineAllowed(value),
      /^Error: legacy_europe_pipeline_requires_independent_path$/);
});

test('Europe stop leaves other markets to their existing controls and guards', () => {
  for (const value of [undefined, '', 'china,korea,japan,uae,georgia', ['georgia']])
    assert.doesNotThrow(() => assertLegacyEuropePipelineAllowed(value));
});

for (const [file, key, value] of [
  ['catalog-collection-plan.mjs', 'CATALOG_INTAKE_MARKET', 'europe'],
  ['catalog-source-intake.mjs', 'CATALOG_INTAKE_MARKET', 'europe'],
  ['catalog-publish-market.mjs', 'CATALOG_REBUILD_MARKETS', 'europe'],
  ['catalog-publish-raw-market.mjs', 'CATALOG_REBUILD_MARKETS', 'europe'],
  ['catalog-live-recovery-publish.mjs', 'RECOVERY_PUBLISH_MARKET', 'europe'],
  ['catalog-live-recovery-publish-batch.mjs', 'RECOVERY_BATCH_MARKETS', 'georgia,europe'],
  ['catalog-live-recovery-publish-batch-stable.mjs', 'RECOVERY_BATCH_MARKETS', 'georgia,europe'],
]) {
  test(file + ' stops Europe before storage, source, rates or publication requests', () => {
    // Use synthetic storage settings and a blocked fetch. Neither private
    // credentials nor the caller's configured storage can reach this process.
    const result = spawnSync(process.execPath,
      ['--import', 'tsx', '--import', './tests/helpers/offline-fetch.mjs', 'scripts/' + file],
      {cwd: root, env: {PATH: process.env.PATH, JSON_STORAGE_DRIVER: 'object',
        YC_OBJECT_STORAGE_ENDPOINT: 'https://storage.invalid', YC_OBJECT_STORAGE_BUCKET: 'fixture',
        YC_OBJECT_STORAGE_ACCESS_KEY_ID: 'fixture', YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: 'fixture',
        [key]: value}, encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024});
    assert.equal(result.error, undefined);
    assert.equal(result.signal, null);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Error: legacy_europe_pipeline_requires_independent_path/);
    assert.doesNotMatch(result.stdout + result.stderr, /test_live_fetch_blocked/);
  });
}
