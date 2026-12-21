import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {
  managementPreparationPlan,
  selectManagementPreparationPlan,
  isManagementPreparationPlan,
} from '../scripts/catalog-next/management-preparation-runtime.mjs';
import * as accepted from '../scripts/catalog-next/catalog-budget-recovery-accepted-scope.mjs';
import * as streaming from '../scripts/catalog-next/catalog-recovery-scope.mjs';

const plans = new URL('../.github/operations/catalog-next/', import.meta.url);
const historical = JSON.parse(await fs.readFile(new URL('china-plan.json', plans), 'utf8'));
const serving = JSON.parse(await fs.readFile(new URL('china-code-serving-plan.json', plans), 'utf8'));

test('the streaming successor keeps the accepted recovery producer in the daily preparation chain', () => {
  assert.equal(accepted.japanNationalReleaseBindingReady(), true);
  assert.equal(streaming.japanNationalReleaseBindingReady(), true);
  assert.equal(serving.retainedRuntime, accepted.JAPAN_NATIONAL_RUNTIME);
  assert.equal(serving.runtimeSha, streaming.JAPAN_NATIONAL_RUNTIME);

  const acceptedProducer = managementPreparationPlan(historical, streaming.JAPAN_NATIONAL_RETAINED_SERVING_PLAN);
  const streamingProducer = managementPreparationPlan(historical, serving);
  assert.equal(acceptedProducer.runtimeSha, accepted.JAPAN_NATIONAL_RUNTIME);
  assert.equal(streamingProducer.runtimeSha, streaming.JAPAN_NATIONAL_RUNTIME);
  assert.equal(isManagementPreparationPlan(acceptedProducer), true);
  assert.equal(isManagementPreparationPlan(streamingProducer), true);

  assert.deepEqual(
    selectManagementPreparationPlan(historical, serving, accepted.JAPAN_NATIONAL_RUNTIME),
    acceptedProducer,
  );
  assert.deepEqual(
    selectManagementPreparationPlan(historical, serving, streaming.JAPAN_NATIONAL_RUNTIME),
    streamingProducer,
  );
  assert.equal(
    selectManagementPreparationPlan(historical, {...serving, retainedRuntime: 'f'.repeat(40)}, serving.runtimeSha),
    historical,
  );
});
