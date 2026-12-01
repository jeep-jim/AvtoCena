import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {isSelectionCitySharingProfile} from './selection-city-sharing-code-scope.mjs';
import {checkedJapanSanctionsUiFixture} from './japan-sanctions-ui-browser.mjs';

const need = (value, code) => { if (!value) throw Error('selection_city_sharing_fixture_' + code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, expected) => object(value) && Object.keys(value).length === expected.length
  && expected.every(key => Object.hasOwn(value, key));
const empty = value => Array.isArray(value) && value.length === 0;
const hash = value => createHash('sha256').update(value).digest('hex');
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pngName = name => typeof name === 'string' && /^[\w.-]+\.png$/.test(name);
const time = report => typeof report.startedAt === 'string' && typeof report.finishedAt === 'string'
  && Number.isFinite(Date.parse(report.startedAt)) && Number.isFinite(Date.parse(report.finishedAt))
  && Date.parse(report.finishedAt) >= Date.parse(report.startedAt);
const identity = (report, plan, treeKey = 'runtimeTree') => revision(plan?.runtimeSha) && revision(plan?.runtimeTree)
  && report?.runtimeSha === plan.runtimeSha && report?.[treeKey] === plan.runtimeTree;

export function checkedPreparedChinaDetailCityFixture(report, plan) {
  need(object(report) && report.contract === 'prepared-china-detail-city-browser-v1'
    && report.mode === 'local-fixture' && report.passed === true && report.browserVerified === true
    && identity(report, plan) && time(report) && !Object.hasOwn(report, 'error')
    && report.totalCaseCount === 12 && Array.isArray(report.cases) && report.cases.length === 12
    && empty(report.blockedRequests) && empty(report.pageErrors), 'city_report');
  const expected = new Set([390, 1440].flatMap(width => ['guest', 'staff'].flatMap(audience =>
    ['pinned', 'preliminary', 'no-city'].map(scenario => `${width}:${audience}:${scenario}`))));
  const screenshots = new Set();
  for (const row of report.cases) {
    need(object(row) && expected.delete(`${row.width}:${row.audience}:${row.scenario}`), 'city_matrix');
    const pinned = row.scenario !== 'no-city', stored = row.audience === 'guest' ? 'Москва' : 'Омск';
    need(row.passed === true && !Object.hasOwn(row, 'error') && empty(row.unexpectedRequests)
      && empty(row.pageErrors) && row.oldStoredCity === stored && row.storagePreserved === true
      && row.preliminaryLabelPreserved === true, 'city_assertions');
    need(row.ssrCity === (pinned ? 'Новокузнецк' : '')
      && row.hydratedCity === (pinned ? 'Новокузнецк' : stored)
      && row.initialTotalRub === (pinned ? 2500000 : 2380000)
      && row.initialDeliveryRub === (pinned ? 120000 : 0)
      && Array.isArray(row.initialBreakdown) && row.initialBreakdown.length > 0
      && row.initialBreakdown.every(part => object(part) && typeof part.amountRub === 'number' && Number.isFinite(part.amountRub))
      && row.initialBreakdown.reduce((sum, part) => sum + part.amountRub, 0) === row.initialTotalRub
      && row.priceLabel === (row.scenario === 'preliminary' ? 'Предварительно под ключ'
        : pinned ? 'Стоимость под ключ' : 'Ориентир без доставки'), 'city_prepared');
    need(keys(row.sameCity, ['calculateRequests', 'priceUnchanged', 'breakdownUnchanged'])
      && row.sameCity.calculateRequests === 0 && row.sameCity.priceUnchanged === true
      && row.sameCity.breakdownUnchanged === true, 'city_same_value');
    need(keys(row.changedCity, ['calculateRequests', 'requestedCity', 'existingCalculatePath', 'totalRub'])
      && row.changedCity.calculateRequests === 1 && row.changedCity.requestedCity === 'Казань'
      && row.changedCity.existingCalculatePath === true && row.changedCity.totalRub === 2600000, 'city_change');
    need(pinned ? row.initialCalculateRequests === 0 && row.pinnedCityPreserved === true
      && row.pinnedPricePreserved === true && row.pinnedBreakdownPreserved === true && row.oldCookieIgnored === true
      : row.initialCalculateRequests === 1 && row.noCityPreserved === true && row.storedCityApplied === true
        && row.oldCookieIgnored === undefined, 'city_cookie');
    need(Array.isArray(row.screenshots) && row.screenshots.length === 2
      && row.screenshots.every(name => pngName(name) && !screenshots.has(name) && screenshots.add(name)), 'city_screenshots');
  }
  need(expected.size === 0 && screenshots.size === 24, 'city_matrix');
  return report;
}

export function checkedDealerSelectionSharingFixture(report, plan) {
  need(object(report) && report.version === 1 && report.kind === 'dealer-selection-sharing-browser-v1'
    && report.passed === true && identity(report.source, plan, 'runtimeTreeSha') && time(report)
    && !Object.hasOwn(report, 'error') && empty(report.externalRequests) && empty(report.pageErrors)
    && report.realMessengerDeliveryTested === false, 'sharing_report');
  need(Array.isArray(report.legacyFlows) && report.legacyFlows.length === 2
    && same(report.legacyFlows.map(row => row.width).sort((a, b) => a - b), [390, 1440])
    && report.legacyFlows.every(row => row.passed === true), 'sharing_legacy');
  const standard = ['defaultUrlOnly', 'customUrlOnly', 'captionAbsent', 'customTitleStored', 'customTitleChangesPreparedLink', 'queryPreserved'];
  const expected = new Map([
    ['mobile-native', {width:390, method:'native', miniapp:false, checks:standard}],
    ['desktop-clipboard', {width:1440, method:'clipboard', miniapp:false, checks:standard}],
    ['mobile-native-error-clipboard', {width:390, method:'clipboard', miniapp:false,
      checks:['urlOnly', 'captionAbsent', 'nativeAttemptUrlOnly', 'customTitleStored', 'queryPreserved']}],
    ['mobile-miniapp-clipboard', {width:390, method:'clipboard', miniapp:true,
      checks:['urlOnly', 'captionAbsent', 'preparedUrlPreserved', 'noExtraLinkCreation', 'noMessengerApiCalls']}],
  ]);
  need(Array.isArray(report.cases) && report.cases.length === expected.size, 'sharing_matrix');
  for (const row of report.cases) {
    const entry = expected.get(row?.id);
    need(entry && expected.delete(row.id), 'sharing_matrix');
    need(row.width === entry.width && row.method === entry.method && row.miniapp === entry.miniapp
      && keys(row.checks, entry.checks) && entry.checks.every(key => row.checks[key] === true), 'sharing_payload');
  }
  need(expected.size === 0, 'sharing_matrix');
  return report;
}

export function checkedSelectionSanctionsFixture(report, plan) {
  checkedJapanSanctionsUiFixture(report);
  need(identity(report, plan), 'sanctions_runtime');
  need(report.cases.every(row => ['realRoutePreloader', 'sanctionsRouteLoaderAbsent',
    'normalCardNavigationLoader', 'brandLogos', 'smallBrandLabels'].every(key => row[key] === true)), 'sanctions_successor');
  for (const row of report.cases) {
    need(pngName(row.normalNavigationScreenshot) && !row.screenshots.includes(row.normalNavigationScreenshot), 'sanctions_navigation_png');
    need(Array.isArray(row.brandLogoProof) && row.brandLogoProof.length === 8
      && new Set(row.brandLogoProof.map(item => item.name)).size === 8
      && row.brandLogoProof.every(item => typeof item.name === 'string' && item.name.length > 0
        && typeof item.src === 'string' && item.src.startsWith('/brand-logos/local/' + row.theme + '/')
        && Number.isSafeInteger(item.width) && item.width > 0 && item.nameBelowLogo === true
        && item.imageFitsCell === true && typeof item.labelSize === 'number' && item.labelSize > 0 && item.labelSize <= 11), 'sanctions_logos');
  }
  return report;
}

const descriptors = Object.freeze({
  city: {file:'artifacts/prepared-china-detail-city/results.json', contract:'prepared-china-detail-city-browser-v1', caseCount:12, screenshotCount:24},
  sharing: {file:'artifacts/dealer-selection/results.json', contract:'dealer-selection-sharing-browser-v1', caseCount:4, screenshotCount:0},
  sanctions: {file:'artifacts/japan-sanctions-guide/results.json', contract:'japan-sanctions-guide-successor-browser-v1', caseCount:4, screenshotCount:28},
});

export function selectionCitySharingFixtureProofPassed(proof, plan) {
  if (!isSelectionCitySharingProfile(plan)
    || !keys(proof, ['version', 'kind', 'passed', 'runtimeSha', 'runtimeTree', 'offlineFixtures',
      'externalRequests', 'pageErrors', 'realMessengerDeliveryTested', 'reports'])
    || proof.version !== 1 || proof.kind !== 'selection-city-sharing-fixture-proof-v1' || proof.passed !== true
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

export async function readSelectionCitySharingFixtures({runtimeRoot, plan}) {
  need(isSelectionCitySharingProfile(plan), 'scope');
  const root = await fs.realpath(runtimeRoot), reports = {};
  for (const [name, expected] of Object.entries(descriptors)) {
    const filename = path.join(root, expected.file), raw = await regularFile(filename, 256 * 1024);
    const report = JSON.parse(raw);
    if (name === 'city') checkedPreparedChinaDetailCityFixture(report, plan);
    else if (name === 'sharing') checkedDealerSelectionSharingFixture(report, plan);
    else checkedSelectionSanctionsFixture(report, plan);
    const screenshots = [];
    for (const row of report.cases) for (const image of name === 'sharing' ? [] : name === 'sanctions' ? [...row.screenshots, row.normalNavigationScreenshot] : row.screenshots) {
      need(pngName(image) && !screenshots.some(item => item.file === image), 'screenshot_path');
      const png = await regularFile(path.join(path.dirname(filename), image), 32 * 1024 ** 2);
      need(png.length >= 24 && png.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
        && png.toString('ascii', 12, 16) === 'IHDR' && png.readUInt32BE(16) === row.width
        && png.readUInt32BE(20) > 0, 'screenshot_png');
      screenshots.push({file:image, sha256:hash(png), bytes:png.length, width:png.readUInt32BE(16), height:png.readUInt32BE(20)});
    }
    need(screenshots.length === expected.screenshotCount, 'screenshot_count');
    screenshots.sort((a, b) => a.file.localeCompare(b.file, 'en'));
    reports[name] = {contract:expected.contract, sha256:hash(raw), bytes:raw.length, caseCount:expected.caseCount,
      screenshotCount:screenshots.length, screenshotManifestSha256:hash(JSON.stringify(screenshots))};
  }
  const proof = {version:1, kind:'selection-city-sharing-fixture-proof-v1', passed:true,
    runtimeSha:plan.runtimeSha, runtimeTree:plan.runtimeTree, offlineFixtures:true, externalRequests:0, pageErrors:0,
    realMessengerDeliveryTested:false, reports};
  need(selectionCitySharingFixtureProofPassed(proof, plan), 'proof');
  return proof;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [planFile, runtimeRoot, output] = process.argv.slice(2);
  need(planFile && runtimeRoot && output && process.argv.length === 5, 'arguments');
  const plan = JSON.parse(await fs.readFile(planFile));
  const proof = await readSelectionCitySharingFixtures({runtimeRoot, plan});
  await fs.writeFile(output, JSON.stringify(proof, null, 2) + '\n', {flag:'wx'});
  console.log(JSON.stringify(proof));
}
