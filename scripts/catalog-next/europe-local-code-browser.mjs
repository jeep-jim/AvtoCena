import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isEuropeLocalProfile, EUROPE_LOCAL_EXACT_SOURCE_PROOF, EUROPE_LOCAL_CODE_SCOPE,
  EUROPE_LOCAL_TIMING_POLICY, checkedEuropeLocalTarget, europeObservedTiming} from './europe-local-code-scope.mjs';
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
    && value.reviewedManifestSha256 === EUROPE_LOCAL_EXACT_SOURCE_PROOF.manifestSha256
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
    reviewedManifestSha256:EUROPE_LOCAL_EXACT_SOURCE_PROOF.manifestSha256,
    passed:true,allPhotosPassed:true,reportSha256:hash(raw),cases:6,screenshots};
  need(europeLocalFixtureProofPassed(proof,plan),'proof'); return proof;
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
