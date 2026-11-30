import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {japanSanctionsUiRequirement, checkedJapanSanctionsDetailPower,
  japanSanctionsUiAcceptancePassed, checkedJapanSanctionsUiFixture}
  from '../scripts/catalog-next/japan-sanctions-ui-browser.mjs';

const snapshot = (value = '') => ({standaloneParagraphs: 0, summaryVisible: true, editorCount: 1,
  editorVisible: true, editorEditable: true, editorType: 'number', editorValue: value});
const supplier = (eligible = true) => ({id: 'ajes-stats-example', market: 'japan', japanSupplierPower:
  {offerId: 'ajes-stats-example', hp: 160, unit: 'hp', source: 'ajes_pw', ...(eligible ? {combustionPreviewEligible: true} : {})}});
const report = proof => ({japanSanctionsUiRequired: true, japanSanctionsUiPassed: true,
  japanNumericLabelOnlyRequired: true, checks: {sanctionsUi: proof}});

test('only the explicit sanctions capability changes the legacy detail paragraph contract', async () => {
  assert.equal(japanSanctionsUiRequirement(undefined), false);
  assert.equal(japanSanctionsUiRequirement('0'), false);
  assert.equal(japanSanctionsUiRequirement('1'), true);
  for (const value of [true, 1, '', 'true', null]) assert.throws(() => japanSanctionsUiRequirement(value), /requirement/);
  const source = await fs.readFile(new URL('../scripts/catalog-next/japan-browser-acceptance.mjs', import.meta.url), 'utf8');
  assert(source.includes('if(requireSanctionsUi){\n   report.checks.sanctionsUi=await verifyJapanSanctionsDetailPower(page,detailRow);'));
  assert(source.includes("}else if(detailRow.japanSupplierPower){\n   const label=page.locator('[data-japan-supplier-power]').first();"));
  assert(source.includes("requireSanctionsUi:japanSanctionsUiRequirement(process.env.CATALOG_JAPAN_SANCTIONS_UI_REQUIRED)"));
  assert(source.includes("(!requireSanctionsUi||stability&&requireNumericLabelOnly)"));
  assert.equal((source.match(/verifyJapanSanctionsDetailPower\(page,detailRow\)/g) || []).length, 1);
});

test('eligible combustion supplier hp remains the exact editable numeric value', () => {
  const proof = checkedJapanSanctionsDetailPower(snapshot('160'), supplier());
  assert.equal(japanSanctionsUiAcceptancePassed(report(proof)), true);
  assert.deepEqual(proof.detail, {standalonePowerDuplicateAbsent: true, powerEditorPreserved: true,
    powerEditorEditable: true, powerKind: 'supplier-preview', expectedEditorHp: 160, editorHp: 160,
    supplierHp: 160, supplierPreviewEligible: true});
  for (const value of ['', '159', '0', '160 л.с.', 'NaN', '-1'])
    assert.throws(() => checkedJapanSanctionsDetailPower(snapshot(value), supplier()), /detail_power/);
});

test('local admitted or manual power keeps priority over a conflicting supplier value', () => {
  const row = {...supplier(), powerHp: 150};
  const proof = checkedJapanSanctionsDetailPower(snapshot('150'), row);
  assert.equal(proof.detail.powerKind, 'local');
  assert.equal(proof.detail.expectedEditorHp, 150);
  assert.equal(japanSanctionsUiAcceptancePassed(report(proof)), true);
  assert.throws(() => checkedJapanSanctionsDetailPower(snapshot('160'), row), /power_evidence/);
});

test('ineligible PW does not become a mandatory calculator or certified-power seed', () => {
  for (const fuel of ['hybrid', 'electric', undefined]) {
    const row = {...supplier(false), fuel};
    const proof = checkedJapanSanctionsDetailPower(snapshot(), row);
    assert.equal(proof.detail.powerKind, 'unseeded');
    assert.equal(proof.detail.expectedEditorHp, null);
    assert.equal(proof.detail.editorHp, null);
    assert.equal(proof.detail.supplierHp, 160);
    assert.equal(japanSanctionsUiAcceptancePassed(report(proof)), true);
    // A separate permitted local/kW-derived detail value may exist. This UI
    // verifier neither replaces it with PW nor invents a certified-power claim.
    const independent = checkedJapanSanctionsDetailPower(snapshot('149.63'), row);
    assert.equal(independent.detail.expectedEditorHp, null);
    assert.equal(independent.detail.editorHp, 149.63);
  }
  const unknown = checkedJapanSanctionsDetailPower(snapshot(), {id: 'ajes-stats-unknown', japanPowerUnknown: true});
  assert.equal(unknown.detail.supplierHp, null);
  assert.equal(japanSanctionsUiAcceptancePassed(report(unknown)), true);
});

test('hidden standalone paragraphs, removed editors and invalid source identities fail the new branch', () => {
  for (const change of [{standaloneParagraphs: 1}, {summaryVisible: false}, {editorCount: 0}, {editorCount: 2},
    {editorVisible: false}, {editorEditable: false}, {editorType: 'text'}])
    assert.throws(() => checkedJapanSanctionsDetailPower({...snapshot('160'), ...change}, supplier()), /japan_sanctions_ui_/);
  for (const change of [{offerId: 'ajes-stats-other'}, {unit: 'kw'}, {source: 'invented'}, {hp: 159.5}, {hp: '160'}]) {
    const row = supplier(); Object.assign(row.japanSupplierPower, change);
    assert.throws(() => checkedJapanSanctionsDetailPower(snapshot('160'), row), /supplier_binding/);
  }
});

test('report capability is strict, complete and cannot replace historical count or power proof', () => {
  const good = report(checkedJapanSanctionsDetailPower(snapshot('160'), supplier()));
  for (const flag of ['japanSanctionsUiRequired', 'japanSanctionsUiPassed', 'japanNumericLabelOnlyRequired']) {
    for (const value of [undefined, false, 'true']) assert.equal(japanSanctionsUiAcceptancePassed({...good, [flag]: value}), false);
  }
  for (const key of Object.keys(good.checks.sanctionsUi.detail)) {
    const changed = structuredClone(good); delete changed.checks.sanctionsUi.detail[key];
    assert.equal(japanSanctionsUiAcceptancePassed(changed), false, key);
  }
  for (const change of [{standalonePowerDuplicateAbsent: false}, {powerEditorPreserved: false}, {powerEditorEditable: false},
    {editorHp: 159}, {expectedEditorHp: 159}, {supplierPreviewEligible: false}, {supplierHp: 159}, {extra: true}]) {
    const changed = structuredClone(good); Object.assign(changed.checks.sanctionsUi.detail, change);
    assert.equal(japanSanctionsUiAcceptancePassed(changed), false);
  }
});

function fixture() {
  return {passed: true, browserVerified: true, mode: 'local-fixture', bundleBuilt: true, status: 'passed',
    cases: [390, 1440].flatMap(width => ['light', 'dark'].map(theme => ({width, theme,
      ...Object.fromEntries(['passed', 'realCatalogCard', 'soldHiddenWithSanctions', 'soldPreservedWithoutSanctions',
        'duplicatePowerAbsent', 'cardLinkPreserved', 'cardNavigationPrevented', 'codeSearch', 'unknownCodeEmptyState',
        'focusTrap', 'focusRestored', 'escape', 'backdrop', 'closeButton', 'detailGuide', 'verticalTableScroll'].map(key => [key, true])),
      realCatalogPriceVariants: ['seller', 'calculated'], rows: 36, codes: 75, brands: 8,
      mobileGripSwipe: width === 390 ? true : 'not-applicable',
      mobileCardGripSwipe: width === 390 ? true : 'not-applicable', horizontalOverflow: false,
      interactionApiRequests: 0, supplierRequests: 0, externalRequests: 0, blockedRequests: [], pageErrors: [],
      screenshots: Array.from({length: 6}, (_, n) => `${width}-${theme}-${n}.png`)})))};
}

test('real Chromium sanctions fixture requires all four viewports/themes and bounded offline interactions', () => {
  assert.equal(checkedJapanSanctionsUiFixture(fixture()).cases.length, 4);
  for (const change of [{passed: false}, {browserVerified: false}, {status: 'built-not-browser-verified'},
    {mode: 'live'}, {cases: fixture().cases.slice(1)}, {cases: [fixture().cases[0], ...fixture().cases.slice(0, 3)]}])
    assert.throws(() => checkedJapanSanctionsUiFixture({...fixture(), ...change}), /fixture_/);
  for (const change of [{soldHiddenWithSanctions: false}, {soldPreservedWithoutSanctions: false}, {duplicatePowerAbsent: false},
    {focusRestored: false}, {mobileGripSwipe: false}, {mobileCardGripSwipe: false}, {rows: 35}, {codes: 74}, {brands: 7}, {interactionApiRequests: 1},
    {supplierRequests: 1}, {externalRequests: 1}, {blockedRequests: [{}]}, {pageErrors: ['error']},
    {screenshots: ['../escape.png']}, {horizontalOverflow: true}]) {
    const changed = fixture(); Object.assign(changed.cases[0], change);
    assert.throws(() => checkedJapanSanctionsUiFixture(changed), /fixture_/);
  }
});
