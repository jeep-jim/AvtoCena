import test from 'node:test';
import assert from 'node:assert/strict';
import {runSelectionSocialPreviewFixture} from './helpers/selection-social-preview-fixture.mjs';

test('actual short-link HTTP responses preserve head previews, custom text, crawlable images, old links and safe navigation', async () => {
  const result = await runSelectionSocialPreviewFixture();
  assert.equal(result.cases.length, 9);
  assert.ok(result.cases.every(item => item.passed && Object.values(item.checks).every(Boolean)));
  assert.equal(result.evidence.length, 8);
  assert.deepEqual(result.externalRequests, []);
});
