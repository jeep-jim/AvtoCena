// Synthetic admission fixtures only; no browser, host or supplier evidence.
import {JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF, JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS}
  from '../../scripts/catalog-next/japan-detail-filter-stability-code-scope.mjs';
import {japanChassisReliabilityFixtureProof, japanChassisReliabilityBrowserReport}
  from './japan-chassis-reliability-fixture.mjs';
export const japanDetailFilterStabilityPlan = () => ({...JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF,
  mode:'code-update', codeScope:'catalog-japan-stability-v1', runtimeFiles:[...JAPAN_DETAIL_FILTER_STABILITY_CODE_PATHS],
  acceptancePolicy:'japan-functional-observed-timing-v1', countAcceptance:'japan-source-count-v1'});
export const japanDetailFilterStabilityFixtureProof = (plan=japanDetailFilterStabilityPlan()) =>
  japanChassisReliabilityFixtureProof(plan);
export const japanDetailFilterStabilityBrowserReport = (plan=japanDetailFilterStabilityPlan()) =>
  japanChassisReliabilityBrowserReport(plan);
