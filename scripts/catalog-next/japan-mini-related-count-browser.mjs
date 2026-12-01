import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {isJapanMiniRelatedCountProfile} from './japan-mini-related-count-code-scope.mjs';
import {checkedPreparedChinaDetailCityFixture, checkedDealerSelectionSharingFixture,
  checkedSelectionSanctionsFixture} from './selection-city-sharing-browser.mjs';

const need = (value, code) => { if (!value) throw Error('japan_mini_related_count_fixture_' + code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, expected) => object(value) && Object.keys(value).length === expected.length
  && expected.every(key => Object.hasOwn(value, key));
const empty = value => Array.isArray(value) && value.length === 0;
const hash = value => createHash('sha256').update(value).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const pngName = name => typeof name === 'string' && /^[\w.-]+\.png$/.test(name);
const identity = (report, plan) => revision(plan?.runtimeSha) && revision(plan?.runtimeTree)
  && report?.runtimeSha === plan.runtimeSha && report?.runtimeTree === plan.runtimeTree;
const correctionChecks = Object.freeze(['miniLabel', 'sourceIdentityAndUrlPreserved', 'ordinaryBmwAndChinaPreserved',
  'sourceCountPlusStock', 'precisionMetadata', 'stale', 'unknown', 'unproven', 'stockUnavailable', 'zero',
  'duplicateCountAbsent', 'stockAllLink']);

/** Exact-runtime offline browser evidence; never a live supplier or production result. */
export function checkedJapanMiniRelatedCountFixture(report, plan) {
  need(keys(report, ['version', 'kind', 'mode', 'runtimeSha', 'runtimeTree', 'workingTreeClean', 'startedAt',
    'finishedAt', 'passed', 'browserVerified', 'externalRequests', 'pageErrors', 'cases', 'screenshots'])
    && report.version === 1 && report.kind === 'japan-mini-related-count-browser-v1' && report.mode === 'local-fixture'
    && report.passed === true && report.browserVerified === true && report.workingTreeClean === true
    && identity(report, plan) && empty(report.externalRequests) && empty(report.pageErrors)
    && typeof report.startedAt === 'string' && typeof report.finishedAt === 'string'
    && Number.isFinite(Date.parse(report.startedAt)) && Number.isFinite(Date.parse(report.finishedAt))
    && Date.parse(report.finishedAt) >= Date.parse(report.startedAt), 'correction_report');
  need(Array.isArray(report.cases) && report.cases.length === 2
    && Array.isArray(report.screenshots) && report.screenshots.length === 2, 'correction_matrix');
  const widths = new Set([390, 1440]), screenshotWidths = new Set([390, 1440]);
  for (const row of report.cases) need(keys(row, ['viewport', 'passed', 'checks']) && row.passed === true
    && keys(row.viewport, ['width', 'height']) && widths.delete(row.viewport.width) && row.viewport.height === 850
    && keys(row.checks, correctionChecks) && correctionChecks.every(name => row.checks[name] === true), 'correction_checks');
  for (const row of report.screenshots) need(keys(row, ['width', 'height', 'path', 'sha256'])
    && screenshotWidths.delete(row.width) && row.height === 850 && row.path === `${row.width}-source.png`
    && digest(row.sha256), 'correction_screenshots');
  need(widths.size === 0 && screenshotWidths.size === 0, 'correction_matrix');
  return report;
}

const descriptors = Object.freeze({
  city: {file:'artifacts/prepared-china-detail-city/results.json', contract:'prepared-china-detail-city-browser-v1', caseCount:12, screenshotCount:24},
  sharing: {file:'artifacts/dealer-selection/results.json', contract:'dealer-selection-sharing-browser-v1', caseCount:4, screenshotCount:0},
  sanctions: {file:'artifacts/japan-sanctions-guide/results.json', contract:'japan-sanctions-guide-successor-browser-v1', caseCount:4, screenshotCount:28},
  corrections: {file:'artifacts/japan-mini-related-count/results.json', contract:'japan-mini-related-count-browser-v1', caseCount:2, screenshotCount:2},
});

export function japanMiniRelatedCountFixtureProofPassed(proof, plan) {
  if (!isJapanMiniRelatedCountProfile(plan)
    || !keys(proof, ['version', 'kind', 'passed', 'runtimeSha', 'runtimeTree', 'offlineFixtures',
      'externalRequests', 'pageErrors', 'realMessengerDeliveryTested', 'reports'])
    || proof.version !== 1 || proof.kind !== 'japan-mini-related-count-fixture-proof-v1' || proof.passed !== true
    || !identity(proof, plan) || proof.offlineFixtures !== true || proof.externalRequests !== 0
    || proof.pageErrors !== 0 || proof.realMessengerDeliveryTested !== false || !keys(proof.reports, Object.keys(descriptors))) return false;
  return Object.entries(descriptors).every(([name, expected]) => {
    const row = proof.reports[name];
    return keys(row, ['contract', 'sha256', 'bytes', 'caseCount', 'screenshotCount', 'screenshotManifestSha256'])
      && row.contract === expected.contract && row.caseCount === expected.caseCount && row.screenshotCount === expected.screenshotCount
      && digest(row.sha256) && digest(row.screenshotManifestSha256)
      && Number.isSafeInteger(row.bytes) && row.bytes > 0 && row.bytes <= 256 * 1024;
  });
}

async function regularFile(filename, maximum) {
  const stat = await fs.lstat(filename);
  need(stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1 && stat.size > 0 && stat.size <= maximum, 'file');
  const raw = await fs.readFile(filename);
  need(raw.length === stat.size, 'file_size');
  return raw;
}

export async function readJapanMiniRelatedCountFixtures({runtimeRoot, plan}) {
  need(isJapanMiniRelatedCountProfile(plan), 'scope');
  const root = await fs.realpath(runtimeRoot), reports = {};
  for (const [name, expected] of Object.entries(descriptors)) {
    const filename = path.join(root, expected.file), raw = await regularFile(filename, 256 * 1024);
    const report = JSON.parse(raw);
    if (name === 'city') checkedPreparedChinaDetailCityFixture(report, plan);
    else if (name === 'sharing') checkedDealerSelectionSharingFixture(report, plan);
    else if (name === 'sanctions') checkedSelectionSanctionsFixture(report, plan);
    else checkedJapanMiniRelatedCountFixture(report, plan);
    const screenshots = [];
    const images = name === 'corrections' ? report.screenshots.map(row => ({...row, file:row.path}))
      : report.cases.flatMap(row => (name === 'sharing' ? [] : name === 'sanctions'
        ? [...row.screenshots, row.normalNavigationScreenshot] : row.screenshots).map(file => ({file, width:row.width})));
    for (const row of images) {
      need(pngName(row.file) && !screenshots.some(item => item.file === row.file), 'screenshot_path');
      const png = await regularFile(path.join(path.dirname(filename), row.file), 32 * 1024 ** 2);
      need(png.length >= 24 && png.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
        && png.toString('ascii', 12, 16) === 'IHDR' && png.readUInt32BE(16) === row.width
        && png.readUInt32BE(20) > 0, 'screenshot_png');
      if (name === 'corrections') need(hash(png) === row.sha256 && png.readUInt32BE(20) === row.height, 'correction_screenshot_bytes');
      screenshots.push({file:row.file, sha256:hash(png), bytes:png.length, width:png.readUInt32BE(16), height:png.readUInt32BE(20)});
    }
    need(screenshots.length === expected.screenshotCount, 'screenshot_count');
    screenshots.sort((a, b) => a.file.localeCompare(b.file, 'en'));
    reports[name] = {contract:expected.contract, sha256:hash(raw), bytes:raw.length, caseCount:expected.caseCount,
      screenshotCount:screenshots.length, screenshotManifestSha256:hash(JSON.stringify(screenshots))};
  }
  const proof = {version:1, kind:'japan-mini-related-count-fixture-proof-v1', passed:true,
    runtimeSha:plan.runtimeSha, runtimeTree:plan.runtimeTree, offlineFixtures:true, externalRequests:0, pageErrors:0,
    realMessengerDeliveryTested:false, reports};
  need(japanMiniRelatedCountFixtureProofPassed(proof, plan), 'proof');
  return proof;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [planFile, runtimeRoot, output] = process.argv.slice(2);
  need(planFile && runtimeRoot && output && process.argv.length === 5, 'arguments');
  const plan = JSON.parse(await fs.readFile(planFile));
  const proof = await readJapanMiniRelatedCountFixtures({runtimeRoot, plan});
  await fs.writeFile(output, JSON.stringify(proof, null, 2) + '\n', {flag:'wx'});
  console.log(JSON.stringify(proof));
}
