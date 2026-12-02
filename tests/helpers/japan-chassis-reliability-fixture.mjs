// Synthetic controller admission fixtures. No browser, host or network access.
import {createHash} from 'node:crypto';
import {JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF, JAPAN_CHASSIS_RELIABILITY_CODE_PATHS}
  from '../../scripts/catalog-next/japan-chassis-reliability-code-scope.mjs';
import {selectionEntryFixtureProof} from './selection-entry-fixture.mjs';
import {selectionUsabilityLiveReport} from './selection-entry-fixture.mjs';
import {checkedJapanChassisReliabilityDirectory} from '../../scripts/catalog-next/japan-chassis-reliability-live.mjs';
import {JAPAN_CHASSIS_RELIABILITY_CASES} from '../../scripts/catalog-next/japan-chassis-reliability-browser.mjs';

export const chassisReliabilityHash = value => createHash('sha256').update(value).digest('hex');
export const japanChassisReliabilityPlan = () => ({...JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF,
  mode:'code-update', codeScope:'catalog-japan-stability-v1', runtimeFiles:[...JAPAN_CHASSIS_RELIABILITY_CODE_PATHS],
  acceptancePolicy:'japan-functional-observed-timing-v1', countAcceptance:'japan-source-count-v1'});
export const japanChassisReliabilityFixtureProof = (plan=japanChassisReliabilityPlan()) => {
  const proof=selectionEntryFixtureProof(plan);
  proof.reports.chassisReliability={contract:'japan-chassis-reliability-browser-v1', caseCount:12,
    screenshotCount:4, bytes:100, sha256:chassisReliabilityHash('synthetic chassis report'),
    screenshotManifestSha256:chassisReliabilityHash('synthetic chassis screenshot manifest')};
  return proof;
};

export function japanChassisReliabilityLiveReport(binding) {
  const report=selectionUsabilityLiveReport(binding), capturedAt=report.startedAt;
  const body={version:1,codes:['GS4','GS6'],observedAt:capturedAt,stale:false,complete:true};
  const raw=JSON.stringify(body);
  report.kind='japan-chassis-reliability-live-v1';
  report.checks.scope='japan-honda-fit-chassis';
  report.checks.directory=['first','warm'].map(phase=>checkedJapanChassisReliabilityDirectory(body,{phase,status:200,
    bodySha256:chassisReliabilityHash(raw),responseBytes:Buffer.byteLength(raw),capturedAt}));
  return report;
}

export const japanChassisReliabilityBrowserReport=(plan=japanChassisReliabilityPlan())=>({
  version:1,kind:'japan-chassis-reliability-browser-v1',passed:true,
  source:{runtimeSha:plan.runtimeSha,runtimeTreeSha:plan.runtimeTree},workingTreeClean:true,
  startedAt:'2026-12-02T12:00:00.000Z',finishedAt:'2026-12-02T12:00:01.000Z',
  cases:[390,1440].flatMap(width=>Object.entries(JAPAN_CHASSIS_RELIABILITY_CASES).map(([name,checks])=>({
    id:name+'-'+width,width,checks:Object.fromEntries(checks.map(key=>[key,true]))}))),
  screenshots:[390,1440].flatMap(width=>['fallback','ready'].map(name=>({path:name+'-'+width+'.png',
    width,height:1000,sha256:chassisReliabilityHash('synthetic '+name+' '+width),bytes:1000}))),
  pageErrors:[],externalRequests:[],chassisRequests:[390,1440].flatMap(width=>[
    {width,market:'japan',make:'Honda',model:'FIT',mode:'fail'},
    {width,market:'japan',make:'Honda',model:'FIT',mode:'hold'},
    {width,market:'japan',make:'Honda',model:'N BOX',mode:'fail'},
    {width,market:'japan',make:'Honda',model:'FIT',mode:'retry'},
    {width,market:'japan',make:'Honda',model:'FIT',mode:'partial'},
  ]),routerTransport:'fixture',chassisTransport:'fixture-source-codes',
  cardTransport:'actual-catalog-card-with-fixture-offers',liveSupplierTested:false,
});
