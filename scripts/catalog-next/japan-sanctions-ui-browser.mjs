/** The owner removed the duplicate detail paragraph. Existing API/grid/list
 * supplier evidence remains required; this capability checks the preserved
 * editor on that same detail navigation, without a new source read. */
const need = (value, code) => { if (!value) throw Error('japan_sanctions_ui_' + code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, expected) => object(value) && Object.keys(value).length === expected.length
  && expected.every(key => Object.hasOwn(value, key));
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const nullablePositive = value => value === null || positive(value);

export function japanSanctionsUiRequirement(value) {
  if (value === undefined || value === '0') return false;
  need(value === '1', 'requirement');
  return true;
}

export function japanSanctionsUiAcceptancePassed(report) {
  const proof = report?.checks?.sanctionsUi, detail = proof?.detail;
  if (report?.japanSanctionsUiRequired !== true || report.japanSanctionsUiPassed !== true
    || report.japanNumericLabelOnlyRequired !== true
    || !keys(proof, ['contract', 'detail']) || proof.contract !== 'japan-sanctions-ui-browser-v1'
    || !keys(detail, ['standalonePowerDuplicateAbsent', 'powerEditorPreserved', 'powerEditorEditable',
      'powerKind', 'expectedEditorHp', 'editorHp', 'supplierHp', 'supplierPreviewEligible'])
    || detail.standalonePowerDuplicateAbsent !== true || detail.powerEditorPreserved !== true
    || detail.powerEditorEditable !== true || typeof detail.supplierPreviewEligible !== 'boolean'
    || !nullablePositive(detail.expectedEditorHp) || !nullablePositive(detail.editorHp)
    || !(detail.supplierHp === null || Number.isSafeInteger(detail.supplierHp) && detail.supplierHp > 0)) return false;
  if (detail.powerKind === 'supplier-preview') return detail.supplierPreviewEligible === true
    && positive(detail.supplierHp) && detail.expectedEditorHp === detail.supplierHp
    && detail.editorHp === detail.expectedEditorHp;
  if (detail.powerKind === 'local') return positive(detail.expectedEditorHp)
    && detail.editorHp === detail.expectedEditorHp;
  return detail.powerKind === 'unseeded' && detail.supplierPreviewEligible === false
    && detail.expectedEditorHp === null;
}

export function checkedJapanSanctionsDetailPower(snapshot, row) {
  need(snapshot?.standaloneParagraphs === 0, 'detail_duplicate_power');
  need(snapshot.summaryVisible === true && snapshot.editorCount === 1 && snapshot.editorVisible === true
    && snapshot.editorType === 'number', 'detail_power_editor');
  need(snapshot.editorEditable === true, 'detail_power_editable');
  need(typeof snapshot.editorValue === 'string' && (snapshot.editorValue === ''
    || /^\d+(?:\.\d+)?$/.test(snapshot.editorValue) && positive(Number(snapshot.editorValue))), 'detail_power_value');
  const editorHp = snapshot.editorValue === '' ? null : Number(snapshot.editorValue);
  const supplied = row?.japanSupplierPower;
  const supplierHp = supplied === undefined ? null : supplied?.hp;
  need(supplied === undefined || supplied?.offerId === row.id && supplied.unit === 'hp'
    && supplied.source === 'ajes_pw' && Number.isSafeInteger(supplierHp) && supplierHp > 0, 'detail_supplier_binding');
  const supplierPreviewEligible = supplied?.combustionPreviewEligible === true;
  const localHp = positive(row?.powerHp) ? row.powerHp : null;
  const powerKind = localHp !== null ? 'local' : supplierPreviewEligible ? 'supplier-preview' : 'unseeded';
  const expectedEditorHp = localHp ?? (supplierPreviewEligible ? supplierHp : null);
  const detail = {standalonePowerDuplicateAbsent: true, powerEditorPreserved: true, powerEditorEditable: true,
    powerKind, expectedEditorHp, editorHp, supplierHp, supplierPreviewEligible};
  const proof = {contract: 'japan-sanctions-ui-browser-v1', detail};
  need(japanSanctionsUiAcceptancePassed({japanSanctionsUiRequired: true, japanSanctionsUiPassed: true,
    japanNumericLabelOnlyRequired: true, checks: {sanctionsUi: proof}}), 'detail_power_evidence');
  return proof;
}

export async function verifyJapanSanctionsDetailPower(page, row) {
  const anchor = page.locator('#offer-parameters');
  need(await anchor.count() === 1, 'detail_parameters_anchor');
  const standaloneParagraphs = await anchor.evaluate(node => [...node.parentElement.children].filter(child =>
    child.tagName === 'P' && (child.hasAttribute('data-japan-supplier-power')
      || child.hasAttribute('data-japan-power-unknown'))).length);
  const summary = page.locator('.ac-inline-parameters details[data-parameter-editor] > summary[aria-label^="Мощность:"]');
  need(await summary.count() === 1, 'detail_power_summary');
  await summary.scrollIntoViewIfNeeded();
  const summaryVisible = await summary.isVisible();
  const wasOpen = await summary.evaluate(node => node.parentElement.open);
  if (!wasOpen) await summary.click();
  const input = page.locator('input[aria-label="Мощность, л.с."]');
  const editorCount = await input.count();
  need(editorCount === 1, 'detail_power_editor');
  const snapshot = {standaloneParagraphs, summaryVisible, editorCount,
    editorVisible: await input.isVisible(), editorEditable: await input.isEditable(),
    editorType: await input.getAttribute('type'), editorValue: await input.inputValue()};
  const proof = checkedJapanSanctionsDetailPower(snapshot, row);
  if (!wasOpen) await summary.click();
  return proof;
}

/** Build-only evidence never satisfies the required real Chromium matrix. */
export function checkedJapanSanctionsUiFixture(report) {
  need(object(report) && report.passed === true && report.browserVerified === true
    && report.mode === 'local-fixture' && report.bundleBuilt === true && report.status === 'passed'
    && Array.isArray(report.cases) && report.cases.length === 4, 'fixture_browser');
  const expected = new Set(['390:light', '390:dark', '1440:light', '1440:dark']);
  for (const row of report.cases) {
    const identity = row.width + ':' + row.theme;
    need(expected.delete(identity), 'fixture_matrix');
    need(['passed', 'realCatalogCard', 'soldHiddenWithSanctions', 'soldPreservedWithoutSanctions',
      'duplicatePowerAbsent', 'cardLinkPreserved', 'cardNavigationPrevented', 'codeSearch', 'unknownCodeEmptyState',
      'focusTrap', 'focusRestored', 'escape', 'backdrop', 'closeButton', 'detailGuide', 'verticalTableScroll']
      .every(key => row[key] === true), 'fixture_interactions');
    need(JSON.stringify(row.realCatalogPriceVariants) === JSON.stringify(['seller', 'calculated'])
      && row.rows === 36 && row.codes === 75 && row.brands === 8, 'fixture_reference');
    need(row.mobileGripSwipe === (row.width === 390 ? true : 'not-applicable')
      && row.mobileCardGripSwipe === (row.width === 390 ? true : 'not-applicable')
      && row.horizontalOverflow === false, 'fixture_layout');
    need(row.interactionApiRequests === 0 && row.supplierRequests === 0 && row.externalRequests === 0
      && Array.isArray(row.blockedRequests) && row.blockedRequests.length === 0
      && Array.isArray(row.pageErrors) && row.pageErrors.length === 0, 'fixture_read_only');
    need(Array.isArray(row.screenshots) && row.screenshots.length === 6
      && new Set(row.screenshots).size === 6
      && row.screenshots.every(name => typeof name === 'string' && /^[\w.-]+\.png$/.test(name)), 'fixture_screenshots');
  }
  need(expected.size === 0, 'fixture_matrix');
  return report;
}
