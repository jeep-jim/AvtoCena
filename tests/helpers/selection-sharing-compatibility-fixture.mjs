// Synthetic admission data only; no browser, messenger, network or host observation.
import {SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF, SELECTION_SHARING_COMPATIBILITY_CODE_PATHS}
  from '../../scripts/catalog-next/selection-sharing-compatibility-code-scope.mjs';
import {SELECTION_SHARING_COMPATIBILITY_SOCIAL_HTTP_CASES, SELECTION_SHARING_COMPATIBILITY_CLIPBOARD_CHECKS}
  from '../../scripts/catalog-next/selection-social-preview-browser.mjs';
import {selectionPreviewFixtureProof} from './selection-social-preview-fixture.mjs';

export const selectionCompatibilityPlan=()=>({...SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF,
  mode:'code-update',codeScope:'catalog-japan-stability-v1',runtimeFiles:[...SELECTION_SHARING_COMPATIBILITY_CODE_PATHS],
  acceptancePolicy:'japan-functional-observed-timing-v1',countAcceptance:'japan-source-count-v1'});
export const selectionCompatibilityFixtureProof=(plan=selectionCompatibilityPlan())=>{
  const proof=selectionPreviewFixtureProof(plan);
  proof.reports.social.caseCount=SELECTION_SHARING_COMPATIBILITY_SOCIAL_HTTP_CASES.length;
  return proof;
};
const dates={startedAt:'2026-12-01T00:00:00.000Z',finishedAt:'2026-12-01T00:00:01.000Z'};
export const selectionCompatibilityHttpReport=(plan=selectionCompatibilityPlan())=>({
  version:1,kind:'selection-social-preview-http-v1',mode:'local-fixture',
  runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,...dates,workingTreeClean:true,passed:true,
  httpVerified:true,browserVerified:false,externalRequests:[],pageErrors:[],realMessengerDeliveryTested:false,
  screenshots:[],cases:SELECTION_SHARING_COMPATIBILITY_SOCIAL_HTTP_CASES.map(({id,checks})=>({
    id,passed:true,checks:Object.fromEntries(checks.map(name=>[name,true]))})),
});
export const selectionCompatibilityClipboardReport=(plan=selectionCompatibilityPlan())=>({
  version:1,kind:'dealer-selection-clipboard-browser-v1',passed:true,workingTreeClean:true,...dates,
  source:{runtimeSha:plan.runtimeSha,runtimeTreeSha:plan.runtimeTree},
  cases:[390,1440].map(width=>({id:'clipboard-fallback-'+width,width,
    checks:Object.fromEntries(SELECTION_SHARING_COMPATIBILITY_CLIPBOARD_CHECKS.map(name=>[name,true]))})),
  screenshots:[390,1440].map(width=>({width,height:850,path:width+'-clipboard-denied.png',sha256:'3'.repeat(64)})),
  externalRequests:[],pageErrors:[],realMessengerDeliveryTested:false,
});
