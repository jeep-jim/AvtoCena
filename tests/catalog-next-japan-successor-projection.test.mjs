import {projectJapanLifecycleDailyRelease} from './helpers/japan-lifecycle-release-projection.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {projectJapanSuccessorDailyRelease, JAPAN_SUCCESSOR_DAILY_RETAINED_SHA256} from './helpers/japan-successor-daily-release-projection.mjs';
import {projectAcceptedChinaProducer} from './helpers/europe-daily-release-projection.mjs';
const source = projectJapanLifecycleDailyRelease(readFileSync(new URL('../scripts/catalog-next/daily-release.mjs', import.meta.url), 'utf8'));
const sha = value => createHash('sha256').update(value).digest('hex');

test('only the exact Japan successor delta reverses to the unchanged accepted installer and producer projection', () => {
  const retained = projectJapanSuccessorDailyRelease(source);
  assert.equal(JAPAN_SUCCESSOR_DAILY_RETAINED_SHA256, '69dbf3412f647fbac6a8d5f914c6c4ea149f6bc18950dab58cff9d71f779ea82');
  assert.equal(sha(retained), JAPAN_SUCCESSOR_DAILY_RETAINED_SHA256);
  assert.equal(projectJapanSuccessorDailyRelease(retained), retained);
  assert.equal(sha(projectAcceptedChinaProducer(source)), '153954bc509e11a1f6bf241e9f13205e7284d003ff4f001f21a34de63a470f22');
  assert.throws(() => projectJapanSuccessorDailyRelease(source + source), /must match its exact reviewed bytes/);
  assert.notEqual(sha(projectJapanSuccessorDailyRelease(source + '\n')), JAPAN_SUCCESSOR_DAILY_RETAINED_SHA256);
});

for (const part of [
  "import * as successorNational from './japan-national-successor-scope.mjs';",
  'const successor = codeUpdate && servingPlan.runtimeSha === successorNational.JAPAN_NATIONAL_RUNTIME;',
  'const national = successor || codeUpdate && servingPlan.runtimeSha === JAPAN_NATIONAL_RUNTIME;',
  'const europe = codeUpdate && !successor && isEuropeLocalProfile(servingPlan);',
  'const observedJapanTiming = successor || codeUpdate && japanObservedTimingRequired(servingPlan);',
  'successor ? successorNational.japanNationalCodeProducerPassed(servingPlan, prior.current)',
  'if (europe || successor) await readEuropeLocalFixtures',
  'includeEurope:europe||successor',
  'if (europe || successor) {',
  'if(japanPageFillFixtures){',
  'europe||successor?{europeTarget:codePreflight.europeTarget',
  'if (successor) need(functional.japanPreserved?.retainedEuropePointerPassed === true',
  "'japan_successor_live_binding'",
  'if (codeUpdate && !successor && JAPAN_BROWSER_CODE_SCOPES',
]) test('successor inverse projection rejects a changed required admission or evidence byte: ' + part, () => {
  assert.equal(source.split(part).length, 2);
  assert.throws(() => projectJapanSuccessorDailyRelease(source.replace(part, 'unreviewed')), /must match its exact reviewed bytes/);
});
