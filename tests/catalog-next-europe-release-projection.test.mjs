import {projectJapanSuccessorDailyRelease} from './helpers/japan-successor-daily-release-projection.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {projectManagementPreparationDailyRelease,EUROPE_DAILY_RETAINED_SHA256,projectEuropeDailyRelease,
  JAPAN_DRIVE_PAGE_FILL_EUROPE_DAILY_RETAINED_SHA256,projectJapanDrivePageFillEuropeDailyRelease,
  EUROPE_MODEL_SEARCH_DAILY_RETAINED_SHA256,projectEuropeModelSearchDailyRelease}
  from './helpers/europe-daily-release-projection.mjs';
import {projectGeorgiaDailyRelease} from './helpers/georgia-daily-release-projection.mjs';

const source=projectJapanSuccessorDailyRelease(await fs.readFile(new URL('../scripts/catalog-next/daily-release.mjs',import.meta.url),'utf8'));
const hash=value=>createHash('sha256').update(value).digest('hex');
const combinedSource=projectEuropeModelSearchDailyRelease(source);
assert.equal(hash(combinedSource),EUROPE_MODEL_SEARCH_DAILY_RETAINED_SHA256);

test('the exact six combined-family additions restore the reviewed d507 installer before its historical projection',()=>{
  const retained=projectJapanDrivePageFillEuropeDailyRelease(source);
  assert.equal(hash(retained),JAPAN_DRIVE_PAGE_FILL_EUROPE_DAILY_RETAINED_SHA256);
  assert.equal(projectJapanDrivePageFillEuropeDailyRelease(retained),retained);
  assert.equal(hash(projectEuropeDailyRelease(retained)),EUROPE_DAILY_RETAINED_SHA256);
  assert.notEqual(hash(projectJapanDrivePageFillEuropeDailyRelease(source+'\n// unrelated installer mutation\n')),
    JAPAN_DRIVE_PAGE_FILL_EUROPE_DAILY_RETAINED_SHA256);
});

for(const [before,after] of [
  ["import {isJapanDrivePageFillEuropeProfile,checkedJapanDrivePageFillEuropeAcceptedPredecessor}",
    "import {isJapanDrivePageFillEuropeProfile,unreviewedAcceptedPredecessor}"],
  ['const japanPageFillEurope=codeUpdate&&isJapanDrivePageFillEuropeProfile(servingPlan);','const japanPageFillEurope=true;'],
  ['if(japanPageFillEurope)checkedJapanDrivePageFillEuropeAcceptedPredecessor(prior.current);',
    'if(false)checkedJapanDrivePageFillEuropeAcceptedPredecessor(prior.current);'],
  ['if (japanPageFillEurope) await readJapanDrivePageFillEuropeFixtures({runtimeRoot:servingRoot,plan:servingPlan});',
    'if (false) await readJapanDrivePageFillEuropeFixtures({runtimeRoot:servingRoot,plan:servingPlan});'],
  ['need(japanDrivePageFillEuropeFixtureProofPassed(imageReceipt.japanDrivePageFillEuropeFixtures,servingPlan)',
    'need(true||japanDrivePageFillEuropeFixtureProofPassed(imageReceipt.japanDrivePageFillEuropeFixtures,servingPlan)'],
  ['need(equal(await readJapanDrivePageFillEuropeFixtures({runtimeRoot:servingRoot,plan:servingPlan}),imageReceipt.japanDrivePageFillEuropeFixtures)',
    'need(true||equal(await readJapanDrivePageFillEuropeFixtures({runtimeRoot:servingRoot,plan:servingPlan}),imageReceipt.japanDrivePageFillEuropeFixtures)'],
  ['need(exit===0&&validate(JSON.parse(bytes),','need(true&&validate(JSON.parse(bytes),'],
  ['need(japanDrivePageFillEuropeLiveEvidencePassed(japanEvidence,{','need(true||japanDrivePageFillEuropeLiveEvidencePassed(japanEvidence,{'],
  ['JSON.stringify({...details,...japanEvidence,passed:true','JSON.stringify({...details,passed:true'],
])test('combined-family reverse projection refuses an altered admission or evidence predicate: '+before,()=>{
  assert.equal(combinedSource.split(before).length,2);
  assert.throws(()=>projectEuropeDailyRelease(combinedSource.replace(before,after)),
    /combined Japan\/Europe installer delta must match its exact reviewed bytes/);
});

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


test('management preparation reverses only its exact reviewed transition and preserves every historical installer digest',()=>{
  const retained=projectManagementPreparationDailyRelease(source);
  assert.equal(projectManagementPreparationDailyRelease(retained),retained);
  assert.equal(hash(projectEuropeModelSearchDailyRelease(source)),EUROPE_MODEL_SEARCH_DAILY_RETAINED_SHA256);
  assert.equal(hash(projectEuropeDailyRelease(source)),EUROPE_DAILY_RETAINED_SHA256);
  assert.equal(hash(projectGeorgiaDailyRelease(source)),'66e7cdf62ba307658a389b9983a9531ea2d71155b2e873f30b63dd70ab881bc9');
  for(const [before,after] of [
    ['import {chinaPreparationTransitionPassed}','import {unreviewedTransitionPassed}'],
    ['preparationPlan = pricingPlan','preparationPlan = servingPlan'],
    ["&& chinaPreparationTransitionPassed(prior.current,candidate,preparationPlan)","&& true"],
    ["candidate.runtimeSha === servingPlan.runtimeSha\n      && chinaPreparationTransitionPassed", "true\n      && chinaPreparationTransitionPassed"],
  ]){
    assert.equal(source.split(before).length,2);
    assert.throws(()=>projectManagementPreparationDailyRelease(source.replace(before,after)),
      /management preparation installer delta must match its exact reviewed bytes/);
  }
  const unrelated=source.replace('validateChinaGenerationReference({...candidate, proof}, {requireAccepted: true});',
    'validateChinaGenerationReference({...candidate, proof});');
  assert.notEqual(hash(projectGeorgiaDailyRelease(unrelated)),
    '66e7cdf62ba307658a389b9983a9531ea2d71155b2e873f30b63dd70ab881bc9');
});
