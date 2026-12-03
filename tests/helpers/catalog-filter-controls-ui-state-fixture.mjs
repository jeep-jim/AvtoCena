import {CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE, CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF}
  from '../../scripts/catalog-next/catalog-filter-controls-ui-code-scope.mjs';
import {JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE, JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF}
  from '../../scripts/catalog-next/japan-detail-filter-stability-code-scope.mjs';
import {japanChassisPublicDtoEvidence} from './japan-chassis-public-dto-state-fixture.mjs';
// Synthetic accepted chain with no host or network access.
import {JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF,JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE} from '../../scripts/catalog-next/japan-chassis-fixture-compatibility-code-scope.mjs';
import {JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_RUNTIME,JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE,
  JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF} from '../../scripts/catalog-next/japan-chassis-public-dto-code-scope.mjs';
import {SELECTION_USABILITY_EXACT_SOURCE_PROOF,SELECTION_USABILITY_RETAINED_IMAGE,
  SELECTION_ENTRY_EXACT_SOURCE_PROOF,SELECTION_ENTRY_RETAINED_IMAGE} from '../../scripts/catalog-next/selection-usability-code-scope.mjs';
import {sharingRestorationStateFixture,SHARING_RESTORATION_STATE_EXPIRES_AT}
  from './sharing-restoration-state-fixture.mjs';
import {chassisReliabilityHash as hash} from './japan-chassis-reliability-fixture.mjs';

export async function catalogFilterControlsUiStateFixture(){
  const f=await sharingRestorationStateFixture({candidateImage:SELECTION_USABILITY_RETAINED_IMAGE});
  let previous=await f.state.commit({lease:f.lease,...f.staged,evidence:f.evidence});
  await f.state.releaseLease({lease:f.lease});
  for(const [runtimeSha,imageId,nonce,fitRequired] of [
    [SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha,SELECTION_ENTRY_RETAINED_IMAGE,'e'.repeat(32),false],
    [SELECTION_ENTRY_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_RETAINED_IMAGE,'f'.repeat(32),false],
    [JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE,'c'.repeat(32),true],
    [JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF.runtimeSha,JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE,'b'.repeat(32),true],
    [JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF.runtimeSha,CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE,'a'.repeat(32),true],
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
  const candidate={...f.candidate,runtimeSha:CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF.runtimeSha,
    imageId:'sha256:'+hash('synthetic controls UI candidate')};
  const staged=await f.state.reserve({lease,previous:previous.accepted,previousIntent:previous.intent,candidate,transition:'code-update'});
  return {...f,previous,current:previous.accepted.value.current,candidate,nonce,lease,staged};
}

export {japanChassisPublicDtoEvidence as catalogFilterControlsUiEvidence} from './japan-chassis-public-dto-state-fixture.mjs';
