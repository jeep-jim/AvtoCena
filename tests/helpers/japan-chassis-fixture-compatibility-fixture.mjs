// Synthetic controller admission fixtures. No browser, host or network access.
import {JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS}
  from '../../scripts/catalog-next/japan-chassis-fixture-compatibility-code-scope.mjs';
import {japanChassisReliabilityFixtureProof, japanChassisReliabilityBrowserReport}
  from './japan-chassis-reliability-fixture.mjs';

export const japanChassisFixtureCompatibilityPlan = () => ({...JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF,
  mode:'code-update', codeScope:'catalog-japan-stability-v1', runtimeFiles:[...JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_CODE_PATHS],
  acceptancePolicy:'japan-functional-observed-timing-v1', countAcceptance:'japan-source-count-v1'});
export const japanChassisFixtureCompatibilityFixtureProof = (plan=japanChassisFixtureCompatibilityPlan()) =>
  japanChassisReliabilityFixtureProof(plan);
export const japanChassisFixtureCompatibilityBrowserReport = (plan=japanChassisFixtureCompatibilityPlan()) =>
  japanChassisReliabilityBrowserReport(plan);
