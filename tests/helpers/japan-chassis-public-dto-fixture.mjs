// Synthetic controller admission fixtures. No browser, host or network access.
import {JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF, JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS}
  from '../../scripts/catalog-next/japan-chassis-public-dto-code-scope.mjs';
import {japanChassisReliabilityFixtureProof, japanChassisReliabilityBrowserReport}
  from './japan-chassis-reliability-fixture.mjs';

export const japanChassisPublicDtoPlan = () => ({...JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF,
  mode:'code-update', codeScope:'catalog-japan-stability-v1', runtimeFiles:[...JAPAN_CHASSIS_PUBLIC_DTO_CODE_PATHS],
  acceptancePolicy:'japan-functional-observed-timing-v1', countAcceptance:'japan-source-count-v1'});
export const japanChassisPublicDtoFixtureProof = (plan=japanChassisPublicDtoPlan()) =>
  japanChassisReliabilityFixtureProof(plan);
export const japanChassisPublicDtoBrowserReport = (plan=japanChassisPublicDtoPlan()) =>
  japanChassisReliabilityBrowserReport(plan);
