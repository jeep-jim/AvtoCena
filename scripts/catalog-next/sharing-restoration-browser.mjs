import {isRestoredSharingFamilyProfile} from './selection-usability-code-scope.mjs';
import {checkedDealerSelectionSharingFixture as checkedHistoricalDealerSelectionSharingFixture}
  from './selection-city-sharing-browser.mjs';

// Additive caption contract. The accepted historical validator and its source bytes stay unchanged.
const need = (value, code) => { if (!value) throw Error('sharing_restoration_fixture_' + code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value, expected) => object(value) && Object.keys(value).length === expected.length
  && expected.every(key => Object.hasOwn(value, key));
const empty = value => Array.isArray(value) && value.length === 0;
const revision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const time = report => typeof report.startedAt === 'string' && typeof report.finishedAt === 'string'
  && Number.isFinite(Date.parse(report.startedAt)) && Number.isFinite(Date.parse(report.finishedAt))
  && Date.parse(report.finishedAt) >= Date.parse(report.startedAt);

export function checkedDealerSelectionSharingFixture(report, plan) {
  if (!isRestoredSharingFamilyProfile(plan)) return checkedHistoricalDealerSelectionSharingFixture(report, plan);
  need(object(report) && report.version === 1 && report.kind === 'dealer-selection-sharing-browser-v1'
    && report.passed === true && revision(plan.runtimeSha) && revision(plan.runtimeTree)
    && keys(report.source, ['runtimeSha', 'runtimeTreeSha'])
    && report.source.runtimeSha === plan.runtimeSha && report.source.runtimeTreeSha === plan.runtimeTree && time(report)
    && !Object.hasOwn(report, 'error') && empty(report.externalRequests) && empty(report.pageErrors)
    && report.realMessengerDeliveryTested === false, 'sharing_report');
  need(Array.isArray(report.legacyFlows) && report.legacyFlows.length === 2
    && same(report.legacyFlows.map(row => row.width).sort((a, b) => a - b), [390, 1440])
    && report.legacyFlows.every(row => row.passed === true), 'sharing_legacy');
  const standard = ['defaultCaption', 'customCaption', 'captionAndUrl', 'linkRemainsVisible',
    'customTitleStored', 'customTitleChangesPreparedLink', 'queryPreserved'];
  const expected = new Map([
    ['mobile-native', {width:390, method:'native', miniapp:false, checks:standard}],
    ['desktop-clipboard', {width:1440, method:'clipboard', miniapp:false, checks:standard}],
    ['mobile-native-error-clipboard', {width:390, method:'clipboard', miniapp:false,
      checks:['captionAndUrl', 'customCaption', 'nativeCaptionAndUrl', 'customTitleStored', 'queryPreserved']}],
    ['mobile-miniapp-clipboard', {width:390, method:'clipboard', miniapp:true,
      checks:['captionAndUrl', 'customCaption', 'preparedUrlPreserved', 'noExtraLinkCreation', 'noMessengerApiCalls']}],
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
