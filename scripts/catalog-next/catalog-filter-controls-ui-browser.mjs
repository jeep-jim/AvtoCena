import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {CATALOG_FILTER_CONTROLS_UI_CODE_PATHS, CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES,
  isCatalogFilterControlsUiProfile} from './catalog-filter-controls-ui-code-scope.mjs';
import {verifyRuntimeTestsCheckout} from './check-runtime-tests.mjs';

export const CATALOG_FILTER_CONTROLS_CHECKS = Object.freeze([
  'market-before-make', 'power-below-engine', 'picker-geometry',
  'model-options-scroll-and-apply-visible', 'collapse-discards-typed-query',
  'collapse-reopens-with-accepted-models', 'apply-commits-typed-selection',
  'checkbox-selection-remains-immediate', 'power-filter-preserves-other-values',
  'panel-values-results-and-context', 'explicit-close-and-scroll',
]);
export const CATALOG_FILTER_CONTROLS_LIMITATIONS = Object.freeze([
  'Synthetic navigation and saved fixture data; not Next/RSC or supplier evidence.',
  'Chromium viewports; no physical phone or software keyboard claim.',
  'The collapse action discards unsubmitted typed text; checkbox selections already applied remain selected.',
]);
const matrix = [[390, false], [390, true], [1440, false], [1440, true]];
const hash = raw => createHash('sha256').update(raw).digest('hex');
const need = (value, code) => assert(value, 'catalog_filter_controls_fixture_' + code);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const sameKeys = (value, keys) => object(value) && same(Object.keys(value).sort(), [...keys].sort());
const empty = value => Array.isArray(value) && value.length === 0;
const finite = value => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) < 1e6;
const count = value => Number.isSafeInteger(value) && value >= 0 && value <= 200;

function checkedFacts(row) {
  const mobile = row.width === 390, f = row.facts;
  need(sameKeys(f, ['layout', 'scroll', ...(mobile ? [] : ['brand']), 'picker', 'optionScroll',
    'cancel', 'reopened', 'applied', 'immediateSelection', 'finalValues', 'explicitClose']), 'facts');
  const l=f.layout;
  need(sameKeys(l, ['marketBeforeMake','makeBeforeModel','marketBottom','makeTop','makeBottom','modelTop',
    'primaryColumnCount','powerAfterEngine','engineBottom','powerTop','sameEngineColumn'])
    && ['marketBottom','makeTop','makeBottom','modelTop','engineBottom','powerTop'].every(key=>finite(l[key]))
    && l.marketBeforeMake === true && l.makeBeforeModel === true && l.primaryColumnCount === 1
    && l.marketBottom <= l.makeTop && l.makeBottom <= l.modelTop
    && l.powerAfterEngine === true && l.sameEngineColumn === true
    && l.powerTop >= l.engineBottom && l.powerTop-l.engineBottom <= 16, 'layout');
  need(sameKeys(f.scroll,['before']) && finite(f.scroll.before) && Math.abs(f.scroll.before-900)<3, 'initial_scroll');
  const p=f.picker;
  need(sameKeys(p,['top','bottom','height','viewportHeight','maxHeight','availableBelow','up','optionsMaxHeight',
    'optionsClientHeight','optionsScrollHeight','optionsTop','optionsBottom','applyTop','applyBottom','applyVisible'])
    && ['top','bottom','height','viewportHeight','optionsClientHeight','optionsScrollHeight','optionsTop','optionsBottom','applyTop','applyBottom'].every(key=>finite(p[key]))
    && (p.maxHeight === null || finite(p.maxHeight))
    && typeof p.up === 'boolean' && p.viewportHeight === 900 && p.top >= 0 && p.bottom <= 901
    && p.height > 0 && Math.abs(p.bottom-p.top-p.height)<1
    && p.optionsClientHeight > 0 && p.optionsScrollHeight > p.optionsClientHeight+50
    && p.applyVisible === true && p.applyTop >= p.top && p.applyBottom <= p.bottom+1 && p.applyBottom <= 901
    && typeof p.optionsMaxHeight === 'string' && p.optionsMaxHeight.length>0 && p.optionsMaxHeight.length<=100, 'picker_geometry');
  if (mobile) need(p.availableBelow === null, 'mobile_geometry');
  else {
    const b=f.brand;
    need(sameKeys(b,['maxHeight','availableBelow','up']) && finite(b.maxHeight) && finite(b.availableBelow)
      && b.up === false && Math.abs(b.maxHeight-b.availableBelow)<2, 'brand_geometry');
    need(finite(p.availableBelow) && p.availableBelow>400 && finite(p.maxHeight) && p.up === false && p.optionsMaxHeight === 'none'
      && Math.abs(p.maxHeight-p.availableBelow)<2 && Math.abs(p.height-p.availableBelow)<3, 'desktop_geometry');
  }
  need(sameKeys(f.optionScroll,['after','applyVisible']) && finite(f.optionScroll.after)
    && f.optionScroll.after>0 && f.optionScroll.applyVisible===true, 'options_scroll');
  const c=f.cancel;
  need(sameKeys(c,['beforeModel','afterModel','navigationsBefore','navigationsAfter','urlUnchanged','resultUnchanged',
    'pickerClosed','inputBlurred','typedDraftApplied']) && c.beforeModel==='X3' && c.afterModel==='X3'
    && count(c.navigationsBefore) && count(c.navigationsAfter) && c.navigationsBefore===c.navigationsAfter
    && c.urlUnchanged===true && c.resultUnchanged===true && c.pickerClosed===true
    && c.inputBlurred===true && c.typedDraftApplied===false, 'cancel');
  need(sameKeys(f.reopened,['model','query','acceptedSelected','draftAbsent'])
    && f.reopened.model==='X3' && f.reopened.query===(mobile?'':'X3')
    && f.reopened.acceptedSelected==='true' && f.reopened.draftAbsent===true, 'reopened');
  const applied=mobile?'X3|X5':'X5', selected=applied+'|X7';
  need(sameKeys(f.applied,['typed','expectedModel','model','urlModel','panelVisible'])
    && f.applied.typed==='X5' && f.applied.expectedModel===applied && f.applied.model===applied
    && f.applied.urlModel===applied && f.applied.panelVisible===true, 'apply');
  const i=f.immediateSelection;
  need(sameKeys(i,['modelBeforeCollapse','urlModelBeforeCollapse','pickerStillOpen','selectedPressed','modelAfterCollapse'])
    && i.modelBeforeCollapse===selected && i.modelAfterCollapse===selected && i.urlModelBeforeCollapse===selected
    && i.pickerStillOpen===true && i.selectedPressed==='true', 'immediate_selection');
  const v=f.finalValues;
  need(sameKeys(v,['market','make','model','engineTo','powerTo','city','pathname','dealerContext','resultModel','cardTitles','panelVisible'])
    && v.market==='japan' && v.make==='BMW' && v.model===selected && v.engineTo==='1498' && v.powerTo==='160'
    && v.city==='Новокузнецк' && v.pathname===(row.dealer?'/dealers/fixture':'/cars/japan/BMW')
    && v.dealerContext===(row.dealer?'fixture':null) && v.resultModel===selected
    && same(v.cardTitles,selected.split('|').map(model=>'BMW '+model)) && v.panelVisible===true, 'values_context');
  const e=f.explicitClose;
  need(sameKeys(e,['kind','closed','before','after','delta','reopenedValuesPreserved','bodyUnlockedAfterClose'])
    && e.kind===(mobile?'outer-mobile-sheet':'model-picker-desktop') && e.closed===true
    && [e.before,e.after,e.delta].every(finite) && e.before===(mobile?900:f.scroll.before)
    && Math.abs(e.after-e.before)===e.delta && e.delta<3
    && e.reopenedValuesPreserved===true && e.bodyUnlockedAfterClose===true, 'close_scroll');
}

// The caller first verifies the exact approved checkout. This pure report check
// is also used by the frozen offline receipt auditor; it authorizes no IO.
export function checkedCatalogFilterControlsReport(report, plan, sourceHashes) {
  need(sameKeys(report,['schemaVersion','kind','mode','sourceSha','sourceHashes','buildOnly','passed','cases','pageErrors','externalRequests','limitations'])
    && report.kind === 'catalog-filter-controls-v1' && report.schemaVersion === 1
    && report.mode === 'offline-fixture' && report.buildOnly === false && report.passed === true
    && same(report.limitations,CATALOG_FILTER_CONTROLS_LIMITATIONS), 'report');
  need(/^[a-f0-9]{40}$/.test(plan?.runtimeSha ?? '') && report.sourceSha === plan.runtimeSha, 'source');
  need(sameKeys(sourceHashes, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS)
    && Object.values(sourceHashes).every(value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value))
    && sameKeys(report.sourceHashes, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS)
    && CATALOG_FILTER_CONTROLS_UI_CODE_PATHS.every(file => report.sourceHashes[file] === sourceHashes[file]), 'source_hashes');
  need(empty(report.pageErrors) && empty(report.externalRequests), 'external_or_page_error');
  need(Array.isArray(report.cases) && report.cases.length === matrix.length
    && same(report.cases.map(row => [row?.width, row?.dealer]), matrix), 'matrix');
  for (const row of report.cases) {
    need(sameKeys(row,['width','height','dealer','passed','checks','screenshot','screenshotPhase','facts','apiRequestCount'])
      && row.height === 900 && row.passed === true && count(row.apiRequestCount), 'case');
    need(same(row.checks, CATALOG_FILTER_CONTROLS_CHECKS), 'checks');
    need(row.screenshot === `${row.width}-${row.dealer ? 'dealer' : 'public'}.png`
      && row.screenshotPhase === 'model-picker', 'screenshot');
    checkedFacts(row);
  }
  return report;
}

export async function verifyCatalogFilterControlsSource({runtimeRoot, plan}) {
  need(isCatalogFilterControlsUiProfile(plan), 'profile');
  runtimeRoot = await fs.realpath(runtimeRoot);
  verifyRuntimeTestsCheckout(runtimeRoot, plan);
  const sourceHashes = {};
  for (const row of CATALOG_FILTER_CONTROLS_UI_REVIEWED_FILES) {
    const file = path.join(runtimeRoot, row.path), stat = await fs.lstat(file);
    need(stat.isFile() && !stat.isSymbolicLink(), 'source_file');
    sourceHashes[row.path] = hash(await fs.readFile(file));
    need(sourceHashes[row.path] === row.afterSha256, 'source_bytes');
  }
  return {runtimeRoot, sourceHashes};
}

export async function readCatalogFilterControlsFixture({runtimeRoot, plan}) {
  const verified = await verifyCatalogFilterControlsSource({runtimeRoot, plan});
  const out = path.join(verified.runtimeRoot, 'artifacts/catalog-filter-controls');
  const raw = await fs.readFile(path.join(out, 'results.json'));
  const report = checkedCatalogFilterControlsReport(JSON.parse(raw), plan, verified.sourceHashes);
  const screenshots = [];
  for (const row of report.cases) {
    const file = path.join(out, row.screenshot), stat = await fs.lstat(file);
    need(stat.isFile() && !stat.isSymbolicLink(), 'screenshot_file');
    const png = await fs.readFile(file);
    need(png.length > 33 && png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      && png.subarray(12, 16).toString('ascii') === 'IHDR'
      && png.readUInt32BE(16) === row.width && png.readUInt32BE(20) === row.height, 'screenshot_bytes');
    screenshots.push({file: row.screenshot, bytes: png.length, sha256: hash(png), width: row.width, height: row.height});
  }
  return {phase: 'catalog_filter_controls_offline_passed', runtimeSha: plan.runtimeSha,
    runtimeTree: plan.runtimeTree, reportSha256: hash(raw), caseCount: report.cases.length,
    checkCount: report.cases.reduce((total, row) => total + row.checks.length, 0),
    sourceHashes: verified.sourceHashes, screenshots};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [operation, planPath, runtimeRoot, ...extra] = process.argv.slice(2);
  need(['--source', '--report'].includes(operation) && planPath && runtimeRoot && extra.length === 0, 'arguments');
  const plan = JSON.parse(await fs.readFile(planPath, 'utf8'));
  if (operation === '--source') {
    const result = await verifyCatalogFilterControlsSource({runtimeRoot, plan});
    console.log(JSON.stringify({phase: 'catalog_filter_controls_exact_source', runtimeSha: plan.runtimeSha,
      runtimeTree: plan.runtimeTree, sourceHashes: result.sourceHashes}));
  } else console.log(JSON.stringify(await readCatalogFilterControlsFixture({runtimeRoot, plan})));
}
