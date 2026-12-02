// Synthetic controller admission fixtures; no browser, host or network activity.
import {createHash} from 'node:crypto';
import {SELECTION_USABILITY_EXACT_SOURCE_PROOF, SELECTION_USABILITY_CODE_PATHS,
  SELECTION_ENTRY_EXACT_SOURCE_PROOF, SELECTION_ENTRY_CODE_PATHS}
  from '../../scripts/catalog-next/selection-usability-code-scope.mjs';
import {SELECTION_STAFF_ENTRY_CASES} from '../../scripts/catalog-next/selection-usability-browser.mjs';
import {SELECTION_USABILITY_LIVE_KIND, SELECTION_USABILITY_LIVE_SCOPE, checkedSelectionUsabilityDirectory}
  from '../../scripts/catalog-next/selection-usability-live.mjs';
import {JAPAN_MINI_RELATED_COUNT_CALCULATION} from '../../scripts/catalog-next/japan-mini-related-count-live.mjs';
import {sharingRestorationFixtureProof} from './sharing-restoration-browser-fixture.mjs';

export const selectionEntryHash = value => createHash('sha256').update(value).digest('hex');
const hash = selectionEntryHash;
const plan = (proof, files) => ({...proof, mode:'code-update', codeScope:'catalog-japan-stability-v1',
  runtimeFiles:[...files], acceptancePolicy:'japan-functional-observed-timing-v1', countAcceptance:'japan-source-count-v1'});
export const selectionUsabilityPlan = () => plan(SELECTION_USABILITY_EXACT_SOURCE_PROOF, SELECTION_USABILITY_CODE_PATHS);
export const selectionEntryPlan = () => plan(SELECTION_ENTRY_EXACT_SOURCE_PROOF, SELECTION_ENTRY_CODE_PATHS);
const summary = (contract, caseCount, screenshotCount) => ({contract, caseCount, screenshotCount, bytes:100,
  sha256:hash('synthetic ' + contract), screenshotManifestSha256:hash('synthetic screenshots ' + contract)});
export const selectionUsabilityFixtureProof = (p=selectionUsabilityPlan()) => {
  const proof=sharingRestorationFixtureProof(p);
  proof.reports.navigation=summary('selection-navigation-browser-v1',10,4);
  proof.reports.filters=summary('selection-filter-usability-browser-v1',9,5);
  return proof;
};
export const selectionEntryFixtureProof = (p=selectionEntryPlan()) => {
  const proof=selectionUsabilityFixtureProof(p);
  proof.reports.staffEntry=summary('staff-selection-entry-browser-v1',10,4);
  return proof;
};
export const staffSelectionEntryReport = (p=selectionEntryPlan()) => ({
  version:1,kind:'staff-selection-entry-browser-v1',passed:true,
  source:{runtimeSha:p.runtimeSha,runtimeTreeSha:p.runtimeTree},workingTreeClean:true,
  startedAt:'2026-12-02T08:00:00.000Z',finishedAt:'2026-12-02T08:00:01.000Z',
  cases:[390,1440].flatMap(width=>Object.entries(SELECTION_STAFF_ENTRY_CASES).map(([name,checks])=>({
    id:name+'-'+width,width,checks:Object.fromEntries(checks.map(key=>[key,true]))}))),
  screenshots:[390,1440].flatMap(width=>['owner','admin'].map(role=>({path:role+'-'+width+'.png',
    width,height:1000,bytes:1000,sha256:hash('synthetic '+role+' '+width)}))),
  pageErrors:[],externalRequests:[],routerTransport:'fixture',
  authTransport:'fixture-owner-admin-manager-permission-denied-and-guest',liveProductionTested:false,
});

export function selectionUsabilityLiveReport({runtimeSha,nonce,oracleSha256,generationManifestSha256,
  checkedAt='2026-11-28T12:00:00.000Z'}) {
  const body={version:1,codes:['JF1','JF2'],observedAt:checkedAt,stale:false,complete:true};
  const raw=JSON.stringify(body);
  return {version:1,kind:SELECTION_USABILITY_LIVE_KIND,codeScope:'catalog-japan-stability-v1',
    runtimeSha,nonceSha256:hash(nonce),oracleSha256,generationManifestSha256,startedAt:checkedAt,finishedAt:checkedAt,
    passed:true,readOnly:true,responseSubstitution:false,productionMutations:0,directSupplierApiRequests:0,
    publicRequests:4,redirectResponses:0,checks:{scope:SELECTION_USABILITY_LIVE_SCOPE,warmMatches:true,
      health:['before','after'].map(phase=>({phase,status:200,releaseSha:runtimeSha,
        calculationVersion:JAPAN_MINI_RELATED_COUNT_CALCULATION,capturedAt:checkedAt,bodySha256:hash('synthetic health')})),
      directory:['first','warm'].map(phase=>checkedSelectionUsabilityDirectory(body,{phase,status:200,
        bodySha256:hash(raw),responseBytes:Buffer.byteLength(raw),capturedAt:checkedAt}))}};
}
