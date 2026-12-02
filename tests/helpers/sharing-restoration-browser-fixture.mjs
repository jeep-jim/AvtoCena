// Synthetic admission fixtures only. These helpers make no browser, network or messenger observations.
import {SHARING_RESTORATION_EXACT_SOURCE_PROOF, SHARING_RESTORATION_CODE_PATHS}
  from '../../scripts/catalog-next/sharing-restoration-code-scope.mjs';
import {SHARING_RESTORATION_NEXT_CASES, SHARING_RESTORATION_OFFER_CASES, SHARING_RESTORATION_CLIPBOARD_CHECKS}
  from '../../scripts/catalog-next/selection-social-preview-browser.mjs';
import {selectionPreviewFixtureProof, selectionPreviewHash} from './selection-social-preview-fixture.mjs';
const dates = {startedAt:'2026-12-02T00:00:00.000Z', finishedAt:'2026-12-02T00:00:01.000Z'};
const checks = names => Object.fromEntries(names.map(name => [name, true]));
const screenshots = suffix => [390, 1440].map(width => ({width, height:850, path:width + suffix, sha256:'3'.repeat(64)}));
export const sharingRestorationPlan = () => ({...SHARING_RESTORATION_EXACT_SOURCE_PROOF,
  mode:'code-update', codeScope:'catalog-japan-stability-v1', runtimeFiles:[...SHARING_RESTORATION_CODE_PATHS],
  acceptancePolicy:'japan-functional-observed-timing-v1', countAcceptance:'japan-source-count-v1'});
export const sharingRestorationFixtureProof = (plan=sharingRestorationPlan()) => {
  const proof=selectionPreviewFixtureProof(plan);
  Object.assign(proof.reports.social, {contract:'selection-social-preview-next-v1', caseCount:9, screenshotCount:2});
  proof.reports.offerSharing = {contract:'offer-sharing-restoration-browser-v1', caseCount:8, screenshotCount:2,
    bytes:100, sha256:selectionPreviewHash('synthetic offer sharing report'),
    screenshotManifestSha256:selectionPreviewHash('synthetic offer sharing PNG manifest')};
  return proof;
};
export const sharingRestorationNextReport = (plan=sharingRestorationPlan()) => ({
  version:1, kind:'selection-social-preview-next-v1', mode:'local-fixture',
  runtimeSha:plan.runtimeSha, runtimeTree:plan.runtimeTree, workingTreeClean:true, ...dates,
  passed:true, httpVerified:true, browserVerified:true, productionNextVerified:true,
  realMessengerDeliveryTested:false, externalRequests:[], pageErrors:[], nextBuildId:'synthetic-admission-build',
  screenshots:screenshots('-next-preview.png'),
  cases:SHARING_RESTORATION_NEXT_CASES.map(row => ({id:row.id, passed:true, checks:checks(row.checks)})),
});
export const sharingRestorationOfferReport = (plan=sharingRestorationPlan()) => ({
  version:1, kind:'offer-sharing-restoration-browser-v1', passed:true,
  source:{runtimeSha:plan.runtimeSha, runtimeTreeSha:plan.runtimeTree}, workingTreeClean:true, ...dates,
  realMessengerDeliveryTested:false, externalRequests:[], pageErrors:[], screenshots:screenshots('-offer-ready.png'),
  cases:[390, 1440].flatMap(width => SHARING_RESTORATION_OFFER_CASES.map(row =>
    ({width, scenario:row.scenario, passed:true, checks:checks(row.checks)}))),
});
export const sharingRestorationClipboardReport = (plan=sharingRestorationPlan()) => ({
  version:1, kind:'dealer-selection-clipboard-browser-v1', passed:true,
  source:{runtimeSha:plan.runtimeSha, runtimeTreeSha:plan.runtimeTree}, workingTreeClean:true, ...dates,
  realMessengerDeliveryTested:false, externalRequests:[], pageErrors:[], screenshots:screenshots('-clipboard-denied.png'),
  cases:[390, 1440].map(width => ({id:'clipboard-fallback-' + width, width, checks:checks(SHARING_RESTORATION_CLIPBOARD_CHECKS)})),
});
export const sharingRestorationSelectionReport = (plan=sharingRestorationPlan()) => ({
  version:1, kind:'dealer-selection-sharing-browser-v1', passed:true, ...dates,
  source:{runtimeSha:plan.runtimeSha, runtimeTreeSha:plan.runtimeTree},
  realMessengerDeliveryTested:false, externalRequests:[], pageErrors:[],
  legacyFlows:[{width:390, passed:true}, {width:1440, passed:true}],
  cases:[
    ...[{id:'mobile-native', width:390, method:'native'}, {id:'desktop-clipboard', width:1440, method:'clipboard'}]
      .map(row => ({...row, miniapp:false, checks:checks(['defaultCaption', 'customCaption', 'captionAndUrl', 'linkRemainsVisible',
        'customTitleStored', 'customTitleChangesPreparedLink', 'queryPreserved'])})),
    {id:'mobile-native-error-clipboard', width:390, method:'clipboard', miniapp:false,
      checks:checks(['captionAndUrl', 'customCaption', 'nativeCaptionAndUrl', 'customTitleStored', 'queryPreserved'])},
    {id:'mobile-miniapp-clipboard', width:390, method:'clipboard', miniapp:true,
      checks:checks(['captionAndUrl', 'customCaption', 'preparedUrlPreserved', 'noExtraLinkCreation', 'noMessengerApiCalls'])},
  ],
});
