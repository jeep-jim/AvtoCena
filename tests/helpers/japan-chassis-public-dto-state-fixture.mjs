// Synthetic accepted chain with no host or network access.
import {JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF,JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE} from '../../scripts/catalog-next/japan-chassis-fixture-compatibility-code-scope.mjs';
import {JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_RUNTIME,JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE,
  JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF} from '../../scripts/catalog-next/japan-chassis-public-dto-code-scope.mjs';
import {SELECTION_USABILITY_EXACT_SOURCE_PROOF,SELECTION_USABILITY_RETAINED_IMAGE,
  SELECTION_ENTRY_EXACT_SOURCE_PROOF,SELECTION_ENTRY_RETAINED_IMAGE} from '../../scripts/catalog-next/selection-usability-code-scope.mjs';
import {sharingRestorationStateFixture,SHARING_RESTORATION_STATE_EXPIRES_AT}
  from './sharing-restoration-state-fixture.mjs';
import {miniAcceptanceEvidence} from './japan-mini-related-count-state-fixture.mjs';
import {selectionUsabilityLiveReport} from './selection-entry-fixture.mjs';
import {japanChassisReliabilityLiveReport,chassisReliabilityHash as hash} from './japan-chassis-reliability-fixture.mjs';

export function japanChassisPublicDtoEvidence(reference,nonce,previous,{change=()=>{},omitNbox=false,omitFit=false,fitRequired=true}={}){
  const original=miniAcceptanceEvidence(reference,nonce,previous);
  const speed=JSON.parse(original.browserSpeedBytes),details=JSON.parse(original.browserDetailsBytes);
  const receipt=JSON.parse(Buffer.from(original.hostReceiptBase64,'base64'));
  const binding={runtimeSha:reference.runtimeSha,nonce,oracleSha256:speed.oracleSha256,
    generationManifestSha256:reference.generationManifestSha256,checkedAt:speed.checkedAt};
  const nbox=selectionUsabilityLiveReport(binding),fit=japanChassisReliabilityLiveReport(binding);
  change({speed,receipt,nbox,fit,details});
  const browserSpeedBytes=Buffer.from(JSON.stringify(speed));
  Object.assign(details,{precedingSpeedReportSha256:hash(browserSpeedBytes),japanReportSha256:hash(browserSpeedBytes),
    japanReportBase64:browserSpeedBytes.toString('base64')});
  if(!omitNbox){const raw=Buffer.from(JSON.stringify(nbox));Object.assign(details,{
    selectionUsabilityReportBase64:raw.toString('base64'),selectionUsabilityReportSha256:hash(raw)});}
  if(fitRequired&&!omitFit){const raw=Buffer.from(JSON.stringify(fit));Object.assign(details,{
    japanChassisReliabilityReportBase64:raw.toString('base64'),japanChassisReliabilityReportSha256:hash(raw)});}
  const browserDetailsBytes=Buffer.from(JSON.stringify(details));
  Object.assign(receipt.browser,{speedReportSha256:hash(browserSpeedBytes),detailsReportSha256:hash(browserDetailsBytes),
    reportSha256:hash(Buffer.concat([browserSpeedBytes,browserDetailsBytes]))});
  const bytes=Buffer.from(JSON.stringify(receipt));
  return {hostReceiptBase64:bytes.toString('base64'),hostReceiptSha256:hash(bytes),browserSpeedBytes,browserDetailsBytes};
}

export async function japanChassisPublicDtoStateFixture(){
  const f=await sharingRestorationStateFixture({candidateImage:SELECTION_USABILITY_RETAINED_IMAGE});
  let previous=await f.state.commit({lease:f.lease,...f.staged,evidence:f.evidence});
  await f.state.releaseLease({lease:f.lease});
  for(const [runtimeSha,imageId,nonce,fitRequired] of [
    [SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha,SELECTION_ENTRY_RETAINED_IMAGE,'e'.repeat(32),false],
    [SELECTION_ENTRY_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE,'f'.repeat(32),false],
    [JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE,'c'.repeat(32),true],
  ]){
    const lease=await f.state.acquireLease({previous:await f.state.read('lease'),owner:f.owner,nonce,
      expiresAt:SHARING_RESTORATION_STATE_EXPIRES_AT});
    const candidate={...f.candidate,runtimeSha,imageId};
    const staged=await f.state.reserve({lease,previous:previous.accepted,previousIntent:previous.intent,candidate,transition:'code-update'});
    previous=await f.state.commit({lease,...staged,evidence:japanChassisPublicDtoEvidence(candidate,nonce,previous.accepted,{fitRequired})});
    await f.state.releaseLease({lease});
  }
  const nonce='d'.repeat(32),lease=await f.state.acquireLease({previous:await f.state.read('lease'),owner:f.owner,nonce,
    expiresAt:SHARING_RESTORATION_STATE_EXPIRES_AT});
  const candidate={...f.candidate,runtimeSha:JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF.runtimeSha,
    imageId:'sha256:'+hash('synthetic public-dto candidate')};
  const staged=await f.state.reserve({lease,previous:previous.accepted,previousIntent:previous.intent,candidate,transition:'code-update'});
  return {...f,previous,current:previous.accepted.value.current,candidate,nonce,lease,staged};
}
