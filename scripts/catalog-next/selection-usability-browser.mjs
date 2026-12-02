import {isSelectionUsabilityFamilyProfile, isSelectionEntryFamilyProfile} from './selection-usability-code-scope.mjs';

const need = (value, code) => { if (!value) throw Error('selection_usability_fixture_' + code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, expected) => object(value) && Object.keys(value).length === expected.length
  && expected.every(key => Object.hasOwn(value, key));
const empty = value => Array.isArray(value) && value.length === 0;
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const natural = value => Number.isSafeInteger(value) && value >= 0;
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 120;

export const SELECTION_USABILITY_FIXTURES = Object.freeze({
  navigation: Object.freeze({file:'artifacts/selection-navigation/results.json', contract:'selection-navigation-browser-v1', caseCount:10, screenshotCount:4}),
  filters: Object.freeze({file:'artifacts/selection-filter-usability/results.json', contract:'selection-filter-usability-browser-v1', caseCount:9, screenshotCount:5}),
});
export const SELECTION_ENTRY_FIXTURES = Object.freeze({
  staffEntry: Object.freeze({file:'artifacts/staff-selection-entry/results.json', contract:'staff-selection-entry-browser-v1', caseCount:10, screenshotCount:4}),
});
const STAFF_SAME_PAGE_CHECKS = Object.freeze(['realStaffMenu','ownDealerEventOnly','aliasAndFiltersRetained',
  'selectionFlagSet','catalogHashSet','catalogAnchoredWithoutBottomClamp','sameHashReentryAnchored',
  'nativeHistoryStateRetained','noEntryAddedToHistory','searchParamsObservedByDealerLink','draftTitleAndTextRetained','noPrematureFilterLock',
  'subsequentFilterRetainsSelectionAndPosition']);
export const SELECTION_STAFF_ENTRY_CASES = Object.freeze({
  'owner-same-page': STAFF_SAME_PAGE_CHECKS,
  'admin-cross-page': Object.freeze(['realStaffMenu','configuredDealerTarget','selectionFlagSet','noForcedFilterFlag',
    'catalogAnchoredWithoutBottomClamp','noPrematureFilterLock','otherPageFiltersNotCopied','draftTitleAndTextRetained']),
  'manager-same-page': STAFF_SAME_PAGE_CHECKS,
  'permission-denied': Object.freeze(['staffMenuAvailable','selectionEntryAbsent']),
  'guest-entry-absent': Object.freeze(['publicAccountLinkAvailable','staffMenuAbsent','selectionEntryAbsent']),
});
export const SELECTION_NAVIGATION_CASES = Object.freeze({
  'selection-entry':['buttonNavigation','catalogAnchor','existingCityAndMakePreserved','noPrematureFilterLock'],
  'filter-position':['delayedFilterResponse','positionRetained'],
  'selection-copy-notice':['successExpires','repeatResetsTimer','readyLinkRemains','errorGuidanceRemains'],
  'ordinary-page-navigation':['vehicleStartsAtTop','catalogStartsAtTop','catalogToCatalogStartsAtTop','nativeBackPositionPreserved','explicitHashPreserved','selectionReentryAnchored'],
  'offer-copy-notice':['successExpires','readyLinkRemains','missingCalculationDoesNotBlock'],
});
export const SELECTION_FILTER_CASES = Object.freeze({
  'chassis-selection':['modelScopedLazyRequest','exactCodeInChassisQuery','cityPreserved','unrelatedFilterKeepsCode','modelChangeClearsCode','makeChangeClearsCode','fullRowDropdown','noLayoutExpansion'],
  'chassis-stale-response':['oldModelResponseIgnored','currentModelChoicesRetained'],
  'manual-and-source':['failureOffersManualEntry','manualCodeStillApplies','retryFetchesAgain','sourceChangeClearsCode','nonJapanFieldAbsent'],
  'chassis-scope-guards':['missingModelNoDirectory','chinaNoDirectory','greenNoDirectory','noBlankScopeRequests'],
});
export const SELECTION_BRAND_HEIGHT_CHECKS = Object.freeze(['fillsVisibleFilterColumn','moreThanSixChoices','scrollable','insideViewport']);

function common(report, plan, extra, kind) {
  need(isSelectionUsabilityFamilyProfile(plan) && keys(report, ['version','kind','passed','source','workingTreeClean',
    'startedAt','finishedAt','cases','screenshots','pageErrors','externalRequests','routerTransport',...extra])
    && report.version === 1 && report.kind === kind && report.passed === true && report.workingTreeClean === true
    && keys(report.source, ['runtimeSha','runtimeTreeSha']) && report.source.runtimeSha === plan.runtimeSha
    && report.source.runtimeTreeSha === plan.runtimeTree && empty(report.pageErrors) && empty(report.externalRequests)
    && report.routerTransport === 'fixture' && typeof report.startedAt === 'string' && typeof report.finishedAt === 'string'
    && Number.isFinite(Date.parse(report.startedAt)) && Number.isFinite(Date.parse(report.finishedAt))
    && Date.parse(report.finishedAt) >= Date.parse(report.startedAt), 'report');
}

function matrix(report, scenarios, brandHeight = false) {
  const expected = new Map([390,1440].flatMap(width => Object.entries(scenarios).map(([name, checks]) =>
    [name + '-' + width, {width, checks, name}])));
  if (brandHeight) expected.set('desktop-brand-height', {width:1440, checks:SELECTION_BRAND_HEIGHT_CHECKS, name:'desktop-brand-height'});
  need(Array.isArray(report.cases) && report.cases.length === expected.size, 'matrix');
  for (const row of report.cases) {
    const target = expected.get(row?.id);
    const extra = target?.name === 'filter-position' ? ['layout'] : target?.name === 'desktop-brand-height' ? ['geometry'] : [];
    need(target && expected.delete(row.id) && keys(row, ['id','width','checks',...extra]) && row.width === target.width
      && keys(row.checks, target.checks) && target.checks.every(name => row.checks[name] === true), 'checks');
    if (target.name === 'filter-position') need(row.layout === (row.width === 1440 ? 'desktop-display-contents' : 'mobile-fixed-body'), 'filter_layout');
    if (target.name === 'desktop-brand-height') {
      const g = row.geometry;
      need(keys(g, ['menuHeight','listHeight','menuBottom','boundary','scrollable','visibleChoices'])
        && ['menuHeight','listHeight','menuBottom','boundary'].every(key => finite(g[key]))
        && g.menuHeight > 400 && g.listHeight > 288 && g.listHeight < g.menuHeight
        && g.menuBottom >= g.menuHeight && g.menuBottom <= g.boundary && g.boundary <= 1000
        && g.boundary - g.menuBottom <= 2 && g.scrollable === true && natural(g.visibleChoices) && g.visibleChoices > 6, 'brand_geometry');
    }
  }
  need(expected.size === 0, 'matrix');
}

function screenshots(report, expected) {
  const remaining = new Map(expected.map(([file,width,height]) => [file,{width,height}]));
  need(Array.isArray(report.screenshots) && report.screenshots.length === remaining.size, 'screenshots');
  for (const row of report.screenshots) {
    const target = remaining.get(row?.path);
    need(target && remaining.delete(row.path) && keys(row, ['path','width','height','sha256','bytes'])
      && row.width === target.width && row.height === target.height && digest(row.sha256)
      && natural(row.bytes) && row.bytes >= 24 && row.bytes <= 32 * 1024 ** 2, 'screenshot');
  }
  need(remaining.size === 0, 'screenshots');
}

export function checkedSelectionNavigationFixture(report, plan) {
  common(report, plan, ['clipboardTransport','realMessengerDeliveryTested'], 'selection-navigation-browser-v1');
  need(report.clipboardTransport === 'fixture-success-and-denial' && report.realMessengerDeliveryTested === false, 'navigation_transport');
  matrix(report, SELECTION_NAVIGATION_CASES);
  screenshots(report, [390,1440].flatMap(width => [['selection-' + width + '.png',width,900],['offer-' + width + '.png',width,900]]));
  return report;
}

export function checkedSelectionFilterUsabilityFixture(report, plan) {
  common(report, plan, ['chassisRequests','chassisTransport','liveSupplierTested'], 'selection-filter-usability-browser-v1');
  need(report.chassisTransport === 'fixture-source-codes' && report.liveSupplierTested === false, 'filter_transport');
  matrix(report, SELECTION_FILTER_CASES, true);
  need(Array.isArray(report.chassisRequests) && report.chassisRequests.length > 0 && report.chassisRequests.length <= 32
    && [390,1440].every(width => report.chassisRequests.some(row => row?.width === width)), 'requests');
  for (const row of report.chassisRequests) need(keys(row, ['width','market','make','model'])
    && [390,1440].includes(row.width) && row.market === 'japan' && text(row.make) && text(row.model), 'request_scope');
  screenshots(report, [['desktop-brand-height.png',1440,1000],
    ...[390,1440].flatMap(width => [['japan-codes-' + width + '.png',width,1000],['manual-fallback-' + width + '.png',width,1000]])]);
  return report;
}

export function checkedStaffSelectionEntryFixture(report, plan) {
  need(isSelectionEntryFamilyProfile(plan), 'staff_entry_scope');
  common(report, plan, ['authTransport','liveProductionTested'], 'staff-selection-entry-browser-v1');
  need(report.authTransport === 'fixture-owner-admin-manager-permission-denied-and-guest'
    && report.liveProductionTested === false, 'staff_entry_transport');
  matrix(report, SELECTION_STAFF_ENTRY_CASES);
  screenshots(report, [390,1440].flatMap(width => [['owner-' + width + '.png',width,1000],['admin-' + width + '.png',width,1000]]));
  return report;
}
