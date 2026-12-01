// Synthetic evidence-admission data only; this helper makes no browser or network observations.
import {createHash} from 'node:crypto';
import {SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, SELECTION_SOCIAL_PREVIEW_CODE_PATHS}
  from '../../scripts/catalog-next/selection-social-preview-code-scope.mjs';
import {SELECTION_SOCIAL_HTTP_CASES} from '../../scripts/catalog-next/selection-social-preview-browser.mjs';
export const selectionPreviewHash = raw => createHash('sha256').update(raw).digest('hex');
export const selectionPreviewPlan = () => ({...SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF,
  mode:'code-update',codeScope:'catalog-japan-stability-v1',runtimeFiles:[...SELECTION_SOCIAL_PREVIEW_CODE_PATHS],
  acceptancePolicy:'japan-functional-observed-timing-v1',countAcceptance:'japan-source-count-v1'});
export const selectionPreviewFixtureProof = (plan=selectionPreviewPlan()) => ({version:1,
  kind:'selection-social-preview-fixture-proof-v1',passed:true,runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  offlineFixtures:true,externalRequests:0,pageErrors:0,realMessengerDeliveryTested:false,
  reports:Object.fromEntries([
    ['city','prepared-china-detail-city-browser-v1',12,24],['sharing','dealer-selection-sharing-browser-v1',4,0],
    ['sanctions','japan-sanctions-guide-successor-browser-v1',4,28],['corrections','japan-mini-related-count-browser-v1',2,2],
    ['social','selection-social-preview-http-v1',SELECTION_SOCIAL_HTTP_CASES.length,0],
    ['clipboard','dealer-selection-clipboard-browser-v1',2,2],
  ].map(([name,contract,caseCount,screenshotCount])=>[name,{contract,caseCount,screenshotCount,bytes:100,
    sha256:selectionPreviewHash('synthetic report '+name),screenshotManifestSha256:selectionPreviewHash('synthetic PNG manifest '+name)}]))});
