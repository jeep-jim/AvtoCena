// Synthetic controller admission fixtures. No browser, host or network access.
import {JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF, JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS}
  from '../../scripts/catalog-next/japan-chassis-source-recovery-code-scope.mjs';
import {japanChassisReliabilityFixtureProof, japanChassisReliabilityBrowserReport}
  from './japan-chassis-reliability-fixture.mjs';

export const japanChassisSourceRecoveryPlan = () => ({...JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF,
  mode:'code-update', codeScope:'catalog-japan-stability-v1', runtimeFiles:[...JAPAN_CHASSIS_SOURCE_RECOVERY_CODE_PATHS],
  acceptancePolicy:'japan-functional-observed-timing-v1', countAcceptance:'japan-source-count-v1'});
export const japanChassisSourceRecoveryFixtureProof = (plan=japanChassisSourceRecoveryPlan()) =>
  japanChassisReliabilityFixtureProof(plan);
export const japanChassisSourceRecoveryBrowserReport = (plan=japanChassisSourceRecoveryPlan()) =>
  japanChassisReliabilityBrowserReport(plan);
