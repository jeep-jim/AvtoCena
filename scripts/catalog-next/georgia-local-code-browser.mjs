import {readJapanDrivePageFillFixtures,japanDrivePageFillFixtureProofPassed} from './japan-drive-page-fill-code-browser.mjs';
import {isJapanDrivePageFillProfile,buildJapanDrivePageFillGeorgiaRuntimeProof,japanDrivePageFillGeorgiaRuntimeProofPassed} from './japan-drive-page-fill-code-scope.mjs';
import {readJapanDriveCountFixtures,japanDriveCountFixtureProofPassed} from './japan-drive-count-code-browser.mjs';
import {isJapanDriveCountProfile,buildJapanDriveCountGeorgiaRuntimeProof,japanDriveCountGeorgiaRuntimeProofPassed} from './japan-drive-count-code-scope.mjs';
import {isJapanDriveProfile,buildJapanDriveGeorgiaRuntimeProof,japanDriveGeorgiaRuntimeProofPassed} from './japan-drive-code-scope.mjs';
import {isGeorgiaGalleryProfile,isJapanDriveFamilyProfile,isGeorgiaRecommendationsFamilyProfile,isJapanSharedLinksFamilyProfile as isJapanSharedLinksProfile,
 buildGeorgiaGalleryGeorgiaRuntimeProof,georgiaGalleryGeorgiaRuntimeProofPassed} from './georgia-gallery-code-scope.mjs';
import {readGeorgiaGalleryFixtures,georgiaGalleryFixtureProofPassed} from './georgia-gallery-browser.mjs';
import {readJapanDriveFixtures,japanDriveFixtureProofPassed} from './japan-drive-code-browser.mjs';
import {buildJapanSharedLinksGeorgiaRuntimeProof,japanSharedLinksGeorgiaRuntimeProofPassed} from './japan-shared-links-code-scope.mjs';
import {isGeorgiaRecommendationsProfile,buildGeorgiaRecommendationsGeorgiaRuntimeProof,georgiaRecommendationsGeorgiaRuntimeProofPassed} from './georgia-recommendations-code-scope.mjs';
import {readGeorgiaRecommendationsJapanFixtures,georgiaRecommendationsJapanFixtureProofPassed} from './georgia-recommendations-japan-browser.mjs';
import {readGeorgiaRecommendationsFixtures,georgiaRecommendationsFixtureProofPassed} from './georgia-recommendations-browser.mjs';
import {readJapanSharedLinksFixtures,japanSharedLinksFixtureProofPassed} from './japan-shared-links-code-browser.mjs';
import {isGeorgiaFilterProfile,buildGeorgiaFilterRuntimeProof,georgiaFilterFixtureProofPassed} from './georgia-filter-code-scope.mjs';
import {isGeorgiaUiProfile,GEORGIA_UI_FIXTURE_FLAGS} from './georgia-ui-code-scope.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isGeorgiaLocalProfile, georgiaLocalExactSourceProof, GEORGIA_LOCAL_CODE_SCOPE,
  GEORGIA_LOCAL_TIMING_POLICY, checkedGeorgiaLocalTarget, georgiaObservedTiming} from './georgia-local-code-scope.mjs';
const hash = raw => createHash('sha256').update(raw).digest('hex');
const need = (value, code) => {if (!value) throw Error('georgia_code_browser_' + code);};
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const GEORGIA_FIXTURE_SCREENSHOTS = Object.freeze([390,1440].flatMap(width =>
  ['catalog','detail'].map(kind => `${width}-${kind}.png`)));
export function georgiaLocalFixtureProofPassed(value, plan) {
  return isGeorgiaLocalProfile(plan) && object(value) && value.version === 1 && value.kind === 'georgia-local-fixtures-v1'
    && value.mode === 'controlled-runtime-fixture'
    && value.runtimeSha === plan.runtimeSha && value.runtimeTree === plan.runtimeTree
    && value.reviewedManifestSha256 === georgiaLocalExactSourceProof(plan).manifestSha256
    && value.passed === true && digest(value.reportSha256) && value.cases === 6
    && (!(isGeorgiaRecommendationsProfile(plan)||isJapanSharedLinksProfile(plan)||isGeorgiaUiProfile(plan)) || GEORGIA_UI_FIXTURE_FLAGS.every(key=>value[key]===true))
    && (!isGeorgiaFilterProfile(plan) || georgiaFilterFixtureProofPassed(value,plan))
    && (!isJapanSharedLinksProfile(plan) || japanSharedLinksFixtureProofPassed(value.japanSharedLinksFixtures,plan)
      &&(isJapanDrivePageFillProfile(plan)?japanDrivePageFillGeorgiaRuntimeProofPassed(value.filterRuntimeProof,plan):isJapanDriveCountProfile(plan)?japanDriveCountGeorgiaRuntimeProofPassed(value.filterRuntimeProof,plan):isGeorgiaGalleryProfile(plan)?georgiaGalleryGeorgiaRuntimeProofPassed(value.filterRuntimeProof,plan):isJapanDriveProfile(plan)?japanDriveGeorgiaRuntimeProofPassed(value.filterRuntimeProof,plan):japanSharedLinksGeorgiaRuntimeProofPassed(value.filterRuntimeProof,plan))
      &&value.budgetAliasPageApiCountsPassed===true&&value.filterQueryMatrixPassed===true)
    && (!isJapanDriveFamilyProfile(plan)||japanDriveFixtureProofPassed(value.japanDriveFixtures,plan))
    && (!(isJapanDriveCountProfile(plan)||isJapanDrivePageFillProfile(plan))||japanDriveCountFixtureProofPassed(value.japanDriveCountFixtures,plan))
    && (!isJapanDrivePageFillProfile(plan)||japanDrivePageFillFixtureProofPassed(value.japanDrivePageFillFixtures,plan))
    && (!isGeorgiaGalleryProfile(plan)||georgiaGalleryFixtureProofPassed(value.galleryFixtures,plan))
    && (!isGeorgiaRecommendationsProfile(plan) || georgiaRecommendationsJapanFixtureProofPassed(value.japanSharedLinksFixtures,plan)
      &&georgiaRecommendationsGeorgiaRuntimeProofPassed(value.filterRuntimeProof,plan)
      &&georgiaRecommendationsFixtureProofPassed(value.recommendationFixtures,plan)
      &&value.budgetAliasPageApiCountsPassed===true&&value.filterQueryMatrixPassed===true)
    && (!isGeorgiaRecommendationsFamilyProfile(plan)||georgiaRecommendationsFixtureProofPassed(value.recommendationFixtures,plan))
    && Array.isArray(value.screenshots) && value.screenshots.length === 4
    && value.screenshots.every((row,i) => object(row) && row.name === GEORGIA_FIXTURE_SCREENSHOTS[i]
      && digest(row.sha256) && Number.isSafeInteger(row.bytes) && row.bytes > 24);
}
export async function readGeorgiaLocalFixtures({runtimeRoot, plan, paginationReportPath}) {
  need(isGeorgiaLocalProfile(plan), 'scope');
  const directory = path.join(await fs.realpath(runtimeRoot), 'artifacts/georgia-local');
  const read = async (name, maximum) => {
    const file = path.join(directory,name), stat = await fs.lstat(file);
    need(stat.isFile() && !stat.isSymbolicLink() && stat.size > 0 && stat.size <= maximum, 'file');
    const raw = await fs.readFile(file); need(raw.length === stat.size, 'file_changed'); return raw;
  };
  const raw = await read('report.json', 16*1024), report = JSON.parse(raw);
  need(report.version === 1 && report.kind === 'georgia-local-reader-browser-v1' && report.passed === true
    && report.mode === 'controlled-runtime-fixture'
    && report.runtimeSha === plan.runtimeSha && report.runtimeTree === plan.runtimeTree
    && same(report.viewports,[390,1440]) && report.cases === 6
    && report.screenshots === 4 && report.externalRequests === 0 && report.providerAndFxRequests === 0
    && ['catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed','minimumYearPassed','unknownPreserved',
      'identityPassed','generationPinnedPassed','backNavigationPassed','overflowPassed','ssrBuildPassed']
      .every(key => report[key] === true)
    && (!(isGeorgiaRecommendationsProfile(plan)||isJapanSharedLinksProfile(plan)||isGeorgiaUiProfile(plan)||isGeorgiaFilterProfile(plan)) || GEORGIA_UI_FIXTURE_FLAGS.every(key=>report[key]===true)), 'report');
  const screenshots=[];
  for (const name of GEORGIA_FIXTURE_SCREENSHOTS) {
    const bytes = await read(name, 8*1024**2);
    need(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
      && bytes.toString('ascii',12,16) === 'IHDR' && bytes.readUInt32BE(16) === Number(name.split('-')[0])
      && bytes.readUInt32BE(20) > 0, 'screenshot');
    screenshots.push({name,sha256:hash(bytes),bytes:bytes.length});
  }
  const filterRuntimeProof=isJapanDrivePageFillProfile(plan)
    ?buildJapanDrivePageFillGeorgiaRuntimeProof({tap:await read('runtime-tests.tap',512*1024),plan})
    :isJapanDriveCountProfile(plan)
    ?buildJapanDriveCountGeorgiaRuntimeProof({tap:await read('runtime-tests.tap',512*1024),plan})
    :isGeorgiaGalleryProfile(plan)
    ?buildGeorgiaGalleryGeorgiaRuntimeProof({tap:await read('runtime-tests.tap',512*1024),plan})
    :isJapanDriveProfile(plan)
    ?buildJapanDriveGeorgiaRuntimeProof({tap:await read('runtime-tests.tap',512*1024),plan})
    :isGeorgiaRecommendationsProfile(plan)
    ?buildGeorgiaRecommendationsGeorgiaRuntimeProof({tap:await read('runtime-tests.tap',512*1024),plan})
    :isJapanSharedLinksProfile(plan)
    ?buildJapanSharedLinksGeorgiaRuntimeProof({tap:await read('runtime-tests.tap',512*1024),plan})
    :isGeorgiaFilterProfile(plan)?buildGeorgiaFilterRuntimeProof({tap:await read('runtime-tests.tap',512*1024),plan}):null;
  const japanSharedLinksFixtures=isGeorgiaRecommendationsProfile(plan)?await readGeorgiaRecommendationsJapanFixtures({runtimeRoot,plan})
    :isJapanSharedLinksProfile(plan)?await readJapanSharedLinksFixtures({runtimeRoot,plan}):null;
  const galleryFixtures=isGeorgiaGalleryProfile(plan)?await readGeorgiaGalleryFixtures({runtimeRoot,plan}):null;
  const japanDriveFixtures=isJapanDriveFamilyProfile(plan)?await readJapanDriveFixtures({runtimeRoot,plan}):null;
  const japanDriveCountFixtures=(isJapanDriveCountProfile(plan)||isJapanDrivePageFillProfile(plan))?await readJapanDriveCountFixtures({runtimeRoot,plan}):null;
  const japanDrivePageFillFixtures=isJapanDrivePageFillProfile(plan)?await readJapanDrivePageFillFixtures({runtimeRoot,plan,paginationReportPath}):null;
  const recommendationFixtures=isGeorgiaRecommendationsFamilyProfile(plan)?await readGeorgiaRecommendationsFixtures({runtimeRoot,plan}):null;
  const proof={version:1,kind:'georgia-local-fixtures-v1',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
    mode:'controlled-runtime-fixture',
    reviewedManifestSha256:georgiaLocalExactSourceProof(plan).manifestSha256,
    passed:true,reportSha256:hash(raw),cases:6,screenshots,
    ...((isGeorgiaRecommendationsProfile(plan)||isJapanSharedLinksProfile(plan)||isGeorgiaUiProfile(plan)||isGeorgiaFilterProfile(plan))?Object.fromEntries(GEORGIA_UI_FIXTURE_FLAGS.map(key=>[key,report[key]])): {}),
    ...(japanSharedLinksFixtures?{japanSharedLinksFixtures}:{}),
    ...(japanDriveFixtures?{japanDriveFixtures}:{}),
    ...(japanDriveCountFixtures?{japanDriveCountFixtures}:{}),
    ...(japanDrivePageFillFixtures?{japanDrivePageFillFixtures}:{}),
    ...(galleryFixtures?{galleryFixtures}:{}),
    ...(recommendationFixtures?{recommendationFixtures}:{}),
    ...(filterRuntimeProof?{filterRuntimeProof,budgetAliasPageApiCountsPassed:filterRuntimeProof.budgetAliasPageApiCountsPassed,
      filterQueryMatrixPassed:filterRuntimeProof.filterQueryMatrixPassed}:{})};
  need(georgiaLocalFixtureProofPassed(proof,plan),'proof'); return proof;
}
export function georgiaLocalLiveAcceptancePassed(report, binding) {
  try {
    const target=checkedGeorgiaLocalTarget(binding.georgiaTarget);
    return object(report) && report.version === 1 && report.kind === 'georgia-local-browser-v1'
      && report.codeScope === GEORGIA_LOCAL_CODE_SCOPE && georgiaObservedTiming(report)
      && report.passed === true && report.release === binding.runtimeSha && report.nonce === binding.nonce
      && report.generationManifestSha256 === binding.generationManifestSha256
      && report.oracleSha256 === binding.oracleSha256 && digest(report.oracleSha256)
      && same(checkedGeorgiaLocalTarget(report.georgiaTarget),target)
      && ['catalogPassed','filterPassed','paginationPassed',
        'identityPassed','readOnlyBrowserFence','generationPinnedPassed','backNavigationPassed'].every(key => report[key] === true)
      && (report.emptyComplete === true
        ? report.detailCase === 'not_applicable_complete_empty' && report.sameCityDetailPassed === null
        : report.emptyComplete === false && ['priced','unpriced'].includes(report.detailCase) && report.sameCityDetailPassed === true)
      && ['productionMutations','directSupplierApiRequests','unexpectedRequests'].every(key => report[key] === 0)
      && Number.isSafeInteger(report.apiRequests) && report.apiRequests >= 6 && report.apiRequests <= 32
      && Number.isSafeInteger(report.siteRequests) && report.siteRequests >= report.apiRequests && report.siteRequests <= 256
      && Number.isFinite(report.elapsedMs) && report.elapsedMs >= 0 && report.elapsedMs <= 240000
      && Number.isFinite(Date.parse(report.checkedAt))
      && (!binding.startedAt || Date.parse(report.checkedAt) >= Date.parse(binding.startedAt))
      && (!binding.finishedAt || Date.parse(report.checkedAt) <= Date.parse(binding.finishedAt));
  } catch {return false;}
}
