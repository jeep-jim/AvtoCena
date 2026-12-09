import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {EUROPE_DAILY_RETAINED_SHA256,projectEuropeDailyRelease} from './helpers/europe-daily-release-projection.mjs';
import {projectGeorgiaDailyRelease} from './helpers/georgia-daily-release-projection.mjs';

const source=await fs.readFile(new URL('../scripts/catalog-next/daily-release.mjs',import.meta.url),'utf8');
const hash=value=>createHash('sha256').update(value).digest('hex');

test('exact Europe additions preserve the retained installer and every independently frozen historical gate',()=>{
  const retained=projectEuropeDailyRelease(source);
  assert.equal(hash(retained),EUROPE_DAILY_RETAINED_SHA256);
  assert.equal(projectEuropeDailyRelease(retained),retained);
  assert.equal(hash(projectGeorgiaDailyRelease(source)),'66e7cdf62ba307658a389b9983a9531ea2d71155b2e873f30b63dd70ab881bc9');
  assert.notEqual(hash(projectEuropeDailyRelease(source+'\n// unrelated installer mutation\n')),EUROPE_DAILY_RETAINED_SHA256);
});

for(const [before,after] of [
  ['const europe = codeUpdate && isEuropeLocalProfile(servingPlan);','const europe = true;'],
  ['includeEurope = false','includeEurope = true'],
  ['&& europeLocalFixtureProofPassed(imageReceipt.europeLocalFixtures,servingPlan)','&& true'],
  ['exit === 0 && europeLocalLiveAcceptancePassed','true && europeLocalLiveAcceptancePassed'],
  ["'retainedGreenPointerPassed','retainedGeorgiaPointerPassed'","'retainedGreenPointerPassed'"],
])test('Europe reverse projection rejects an altered admission or live-evidence predicate: '+before,()=>{
  assert.equal(source.split(before).length,2);
  assert.throws(()=>projectEuropeDailyRelease(source.replace(before,after)),/Europe installer delta must match its exact reviewed bytes/);
});
