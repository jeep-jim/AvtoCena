import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isKoreaLocalProfile, KOREA_LOCAL_EXACT_SOURCE_PROOF, KOREA_LOCAL_CODE_SCOPE,
  KOREA_LOCAL_TIMING_POLICY, checkedKoreaLocalTarget, koreaObservedTiming} from './korea-local-code-scope.mjs';
const hash = raw => createHash('sha256').update(raw).digest('hex');
const need = (value, code) => {if (!value) throw Error('korea_code_browser_' + code);};
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const KOREA_FIXTURE_SCREENSHOTS = Object.freeze([390,1440].flatMap(width =>
  ['light','dark'].flatMap(theme => ['history','inspection'].map(kind => `${width}-${theme}-${kind}.png`))));
export function koreaLocalFixtureProofPassed(value, plan) {
  return isKoreaLocalProfile(plan) && object(value) && value.version === 1 && value.kind === 'korea-local-fixtures-v1'
    && value.runtimeSha === plan.runtimeSha && value.reviewedManifestSha256 === KOREA_LOCAL_EXACT_SOURCE_PROOF.manifestSha256
    && value.passed === true && digest(value.reportSha256) && value.cases === 5
    && Array.isArray(value.screenshots) && value.screenshots.length === 8
    && value.screenshots.every((row,i) => object(row) && row.name === KOREA_FIXTURE_SCREENSHOTS[i]
      && digest(row.sha256) && Number.isSafeInteger(row.bytes) && row.bytes > 24);
}
export async function readKoreaLocalFixtures({runtimeRoot, plan}) {
  need(isKoreaLocalProfile(plan), 'scope');
  const directory = path.join(await fs.realpath(runtimeRoot), 'artifacts/paid-korea-report');
  const read = async (name, maximum) => {
    const file = path.join(directory,name), stat = await fs.lstat(file);
    need(stat.isFile() && !stat.isSymbolicLink() && stat.size > 0 && stat.size <= maximum, 'file');
    const raw = await fs.readFile(file); need(raw.length === stat.size, 'file_changed'); return raw;
  };
  const raw = await read('report.json', 16*1024), report = JSON.parse(raw);
  need(report.version === 1 && report.kind === 'paid-korea-report-browser-v1' && report.passed === true
    && same(report.viewports,[390,1440]) && same(report.themes,['light','dark']) && report.cases === 5
    && report.screenshots === 8 && report.externalRequests === 0
    && ['historyPlacementPassed','identityPassed','unknownPreserved','independentSectionsPassed','inspectionPassed','overflowPassed']
      .every(key => report[key] === true), 'report');
  const screenshots=[];
  for (const name of KOREA_FIXTURE_SCREENSHOTS) {
    const bytes = await read(name, 8*1024**2);
    need(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
      && bytes.toString('ascii',12,16) === 'IHDR' && bytes.readUInt32BE(16) === Number(name.split('-')[0])
      && bytes.readUInt32BE(20) > 0, 'screenshot');
    screenshots.push({name,sha256:hash(bytes),bytes:bytes.length});
  }
  const proof={version:1,kind:'korea-local-fixtures-v1',runtimeSha:plan.runtimeSha,
    reviewedManifestSha256:KOREA_LOCAL_EXACT_SOURCE_PROOF.manifestSha256,
    passed:true,reportSha256:hash(raw),cases:5,screenshots};
  need(koreaLocalFixtureProofPassed(proof,plan),'proof'); return proof;
}
export function koreaLocalLiveAcceptancePassed(report, binding) {
  try {
    const target=checkedKoreaLocalTarget(binding.koreaTarget);
    return object(report) && report.version === 1 && report.kind === 'korea-local-browser-v1'
      && report.codeScope === KOREA_LOCAL_CODE_SCOPE && koreaObservedTiming(report)
      && report.passed === true && report.release === binding.runtimeSha && report.nonce === binding.nonce
      && report.generationManifestSha256 === binding.generationManifestSha256
      && report.oracleSha256 === binding.oracleSha256 && digest(report.oracleSha256)
      && same(checkedKoreaLocalTarget(report.koreaTarget),target)
      && ['catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed','historyPassed',
        'inspectionPassed','identityPassed','readOnlyBrowserFence','generationPinnedPassed'].every(key => report[key] === true)
      && ['productionMutations','directSupplierApiRequests','unexpectedRequests'].every(key => report[key] === 0)
      && Number.isSafeInteger(report.apiRequests) && report.apiRequests >= 8 && report.apiRequests <= 32
      && Number.isSafeInteger(report.siteRequests) && report.siteRequests >= report.apiRequests && report.siteRequests <= 256
      && Number.isFinite(report.elapsedMs) && report.elapsedMs >= 0 && report.elapsedMs <= 240000
      && Number.isFinite(Date.parse(report.checkedAt))
      && (!binding.startedAt || Date.parse(report.checkedAt) >= Date.parse(binding.startedAt))
      && (!binding.finishedAt || Date.parse(report.checkedAt) <= Date.parse(binding.finishedAt));
  } catch {return false;}
}
