import * as marketNames from './market-names-code-scope.mjs';
import * as recoveryNational from './catalog-recovery-scope.mjs';
import * as firstResults from './japan-first-results-scope.mjs';
import {japanNationalBindingReady as japanLifecycleBindingReady,JAPAN_NATIONAL_RUNTIME as JAPAN_LIFECYCLE_RUNTIME} from './japan-lifecycle-scope.mjs';
import {japanNationalBindingReady as japanSuccessorBindingReady,JAPAN_NATIONAL_RUNTIME as JAPAN_SUCCESSOR_RUNTIME} from './japan-national-successor-scope.mjs';
import {japanNationalBindingReady,JAPAN_NATIONAL_RUNTIME} from './japan-national-code-scope.mjs';
import {catalogIdentityBindingReady,CATALOG_IDENTITY_RUNTIME} from './catalog-identity-code-scope.mjs';
import {japanDriveCompleteBindingReady,JAPAN_DRIVE_COMPLETE_RUNTIME} from './japan-drive-complete-code-scope.mjs';
import {japanDriveSpeedBindingReady,JAPAN_DRIVE_SPEED_RUNTIME} from './japan-drive-speed-code-scope.mjs';
import {catalogAwdBindingReady,CATALOG_AWD_RUNTIME} from './catalog-brand-model-awd-code-scope.mjs';
import {catalogRailBindingReady,CATALOG_RAIL_RUNTIME} from './catalog-rail-code-scope.mjs';
import {catalogBrandModelBindingReady,CATALOG_BRAND_MODEL_RUNTIME} from './catalog-brand-model-code-scope.mjs';
import {europeSavedDetailWitnessesPassed} from './europe-saved-detail-live-proof.mjs';
export {europeSavedDetailWitnessesPassed} from './europe-saved-detail-live-proof.mjs';
import {CATALOG_RECOVERY_RUNTIME} from './catalog-recovery-code-scope.mjs';
import {EUROPE_MODEL_SEARCH_SPEED_RUNTIME} from './europe-model-search-speed-code-scope.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isEuropeLocalProfile, europeLocalExactSourceProof, EUROPE_LOCAL_CODE_SCOPE,
  EUROPE_LOCAL_TIMING_POLICY, checkedEuropeLocalTarget, europeObservedTiming} from './europe-code-family.mjs';
import {EUROPE_MODEL_SEARCH_RUNTIME} from './europe-model-search-code-scope.mjs';
const hash = raw => createHash('sha256').update(raw).digest('hex');
const need = (value, code) => {if (!value) throw Error('europe_code_browser_' + code);};
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const EUROPE_FIXTURE_SCREENSHOTS = Object.freeze([390,1440].flatMap(width =>
  ['catalog','detail'].map(kind => `${width}-${kind}.png`)));
const retainedMarkets = Object.freeze([['Korea','korea'],['Uae','uae'],['Green','green'],['Georgia','georgia']]);

/** These are the host-observed neighboring cuts bound into this Europe run.
 * Browser evidence cannot substitute a cut from another market or revision. */
export function checkedEuropePreservedTargets(value) {
  need(object(value),'preserved_targets');
  return Object.fromEntries(retainedMarkets.map(([name,market])=>{
    const field='preserved'+name+'Target',target=value[field];
    need(object(target)&&Object.keys(target).length===2&&Object.keys(target).every(key=>['generationId','manifestSha256'].includes(key))
      &&new RegExp('^gen_'+market+'_[1-9]\\d*_[1-9]\\d*$').test(target.generationId||'')&&digest(target.manifestSha256),'preserved_target');
    return [field,{generationId:target.generationId,manifestSha256:target.manifestSha256}];
  }));
}
export function europeLocalFixtureProofPassed(value, plan) {
  return isEuropeLocalProfile(plan) && object(value) && value.version === 1 && value.kind === 'europe-local-fixtures-v1'
    && value.mode === 'controlled-runtime-fixture'
    && value.runtimeSha === plan.runtimeSha && value.runtimeTree === plan.runtimeTree
    && value.reviewedManifestSha256 === europeLocalExactSourceProof(plan).manifestSha256
    && value.passed === true && value.allPhotosPassed === true && digest(value.reportSha256) && value.cases === 6
    && Array.isArray(value.screenshots) && value.screenshots.length === 4
    && value.screenshots.every((row,i) => object(row) && row.name === EUROPE_FIXTURE_SCREENSHOTS[i]
      && digest(row.sha256) && Number.isSafeInteger(row.bytes) && row.bytes > 24);
}
export async function readEuropeLocalFixtures({runtimeRoot, plan}) {
  need(isEuropeLocalProfile(plan), 'scope');
  const directory = path.join(await fs.realpath(runtimeRoot), 'artifacts/europe-local');
  const read = async (name, maximum) => {
    const file = path.join(directory,name), stat = await fs.lstat(file);
    need(stat.isFile() && !stat.isSymbolicLink() && stat.size > 0 && stat.size <= maximum, 'file');
    const raw = await fs.readFile(file); need(raw.length === stat.size, 'file_changed'); return raw;
  };
  const raw = await read('report.json', 16*1024), report = JSON.parse(raw);
  need(report.version === 1 && report.kind === 'europe-local-reader-browser-v1' && report.passed === true
    && report.mode === 'controlled-runtime-fixture'
    && report.runtimeSha === plan.runtimeSha && report.runtimeTree === plan.runtimeTree
    && same(report.viewports,[390,1440]) && report.cases === 6
    && report.screenshots === 4 && report.externalRequests === 0
    && ['catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed','allYearsPassed','retainedMarketsPassed','identityPassed','overflowPassed','allPhotosPassed']
      .every(key => report[key] === true), 'report');
  const screenshots=[];
  for (const name of EUROPE_FIXTURE_SCREENSHOTS) {
    const bytes = await read(name, 8*1024**2);
    need(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
      && bytes.toString('ascii',12,16) === 'IHDR' && bytes.readUInt32BE(16) === Number(name.split('-')[0])
      && bytes.readUInt32BE(20) > 0, 'screenshot');
    screenshots.push({name,sha256:hash(bytes),bytes:bytes.length});
  }
  const proof={version:1,kind:'europe-local-fixtures-v1',runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
    mode:'controlled-runtime-fixture',
    reviewedManifestSha256:europeLocalExactSourceProof(plan).manifestSha256,
    passed:true,allPhotosPassed:true,reportSha256:hash(raw),cases:6,screenshots};
  need(europeLocalFixtureProofPassed(proof,plan),'proof'); return proof;
}
export const EUROPE_MODEL_SEARCH_LIVE_QUERIES = Object.freeze(['Yaris Cross','ярис кросс','Cross','кросс','Yaris','ярис']);

/** Bounded evidence of the six owner-reported query variants on the exact
 * existing cut. Only counts and identity/price digests are exported. */
export function europeModelSearchLiveProofPassed(report) {
  const cases=report?.modelSearchCases;
  return report?.modelSearchRequired===true&&report?.modelSearchPassed===true
    &&Array.isArray(cases)&&cases.length===6
    &&cases.every((row,index)=>object(row)
      &&same(Object.keys(row).sort(),['identitySha256','matchedRows','query','total'])
      &&row.query===EUROPE_MODEL_SEARCH_LIVE_QUERIES[index]
      &&Number.isSafeInteger(row.total)&&row.total>0
      &&row.matchedRows===Math.min(24,row.total)&&digest(row.identitySha256))
    &&cases[0].total===cases[1].total&&cases[0].identitySha256===cases[1].identitySha256
    &&cases[2].total===cases[3].total&&cases[2].identitySha256===cases[3].identitySha256
    &&cases[4].total===cases[5].total&&cases[4].identitySha256===cases[5].identitySha256
    &&cases[2].total>cases[0].total&&cases[4].total>=cases[0].total;
}

/** Availability of a neighboring model is inventory-dependent. Record the
 * actual aggregate groups without treating an absent car as a route failure. */
export function europeRecommendationsLiveProofPassed(report) {
  const counts=report?.recommendationCounts;
  return report?.recommendationsRequired===true&&report?.recommendationsPassed===true&&object(counts)
    &&same(Object.keys(counts).sort(),['crossMarketGroups','crossMarketRows','marketRows','marketTotal','partial','sameModel'])
    &&['sameModel','marketRows'].every(key=>Number.isSafeInteger(counts[key])&&counts[key]>=1&&counts[key]<=4)
    &&Number.isSafeInteger(counts.crossMarketGroups)&&counts.crossMarketGroups>=0&&counts.crossMarketGroups<=4
    &&Number.isSafeInteger(counts.crossMarketRows)&&counts.crossMarketRows>=counts.crossMarketGroups
    &&counts.crossMarketRows<=4*counts.crossMarketGroups
    &&Number.isSafeInteger(counts.marketTotal)&&counts.marketTotal>=counts.sameModel+counts.marketRows+1
    &&typeof counts.partial==='boolean';
}

export function europeLocalLiveAcceptancePassed(report, binding) {
  try {
    const target=checkedEuropeLocalTarget(binding.europeTarget);
    return object(report) && report.version === 1 && report.kind === 'europe-local-browser-v1'
      && report.codeScope === EUROPE_LOCAL_CODE_SCOPE && europeObservedTiming(report)
      && report.passed === true && report.release === binding.runtimeSha && report.nonce === binding.nonce
      && report.generationManifestSha256 === binding.generationManifestSha256
      && report.oracleSha256 === binding.oracleSha256 && digest(report.oracleSha256)
      && same(checkedEuropeLocalTarget(report.europeTarget),target)
      && same(checkedEuropePreservedTargets(report),checkedEuropePreservedTargets(binding))
      && (binding.runtimeSha!==EUROPE_MODEL_SEARCH_RUNTIME||europeModelSearchLiveProofPassed(report)&&europeRecommendationsLiveProofPassed(report))
      && (binding.runtimeSha!==CATALOG_RECOVERY_RUNTIME||europeModelSearchLiveProofPassed(report)&&europeRecommendationsLiveProofPassed(report)
        &&europeSavedDetailWitnessesPassed(report))
      && (!((marketNames.japanNationalBindingReady()&&binding.runtimeSha===marketNames.JAPAN_NATIONAL_RUNTIME||recoveryNational.japanNationalBindingReady()&&binding.runtimeSha===recoveryNational.JAPAN_NATIONAL_RUNTIME||firstResults.japanNationalBindingReady()&&binding.runtimeSha===firstResults.JAPAN_NATIONAL_RUNTIME||japanLifecycleBindingReady()&&binding.runtimeSha===JAPAN_LIFECYCLE_RUNTIME||japanSuccessorBindingReady()&&binding.runtimeSha===JAPAN_SUCCESSOR_RUNTIME||japanNationalBindingReady()&&binding.runtimeSha===JAPAN_NATIONAL_RUNTIME||catalogIdentityBindingReady()&&binding.runtimeSha===CATALOG_IDENTITY_RUNTIME||japanDriveCompleteBindingReady()&&binding.runtimeSha===JAPAN_DRIVE_COMPLETE_RUNTIME||japanDriveSpeedBindingReady()&&binding.runtimeSha===JAPAN_DRIVE_SPEED_RUNTIME||catalogAwdBindingReady()&&binding.runtimeSha===CATALOG_AWD_RUNTIME||catalogBrandModelBindingReady()&&binding.runtimeSha===CATALOG_BRAND_MODEL_RUNTIME||catalogRailBindingReady()&&binding.runtimeSha===CATALOG_RAIL_RUNTIME))||europeModelSearchLiveProofPassed(report)
        &&europeRecommendationsLiveProofPassed(report)&&europeSavedDetailWitnessesPassed(report))
      && (binding.runtimeSha!==EUROPE_MODEL_SEARCH_SPEED_RUNTIME||europeModelSearchLiveProofPassed(report)&&europeRecommendationsLiveProofPassed(report))
      && ['catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed',
        'identityPassed','readOnlyBrowserFence','generationPinnedPassed','allPhotosPassed'].every(key => report[key] === true)
      && Number.isSafeInteger(report.galleryImageCount) && report.galleryImageCount>=2
      && same(report.galleryViewports,[390,1440])
      && ['productionMutations','directSupplierApiRequests','unexpectedRequests'].every(key => report[key] === 0)
      && Number.isSafeInteger(report.apiRequests) && report.apiRequests >= 6 && report.apiRequests <= 32
      && Number.isSafeInteger(report.siteRequests) && report.siteRequests >= report.apiRequests && report.siteRequests <= 256
      && Number.isFinite(report.elapsedMs) && report.elapsedMs >= 0 && report.elapsedMs <= 240000
      && Number.isFinite(Date.parse(report.checkedAt))
      && (!binding.startedAt || Date.parse(report.checkedAt) >= Date.parse(binding.startedAt))
      && (!binding.finishedAt || Date.parse(report.checkedAt) <= Date.parse(binding.finishedAt));
  } catch {return false;}
}
