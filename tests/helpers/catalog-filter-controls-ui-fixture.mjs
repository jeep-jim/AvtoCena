// Synthetic admission fixtures only; no browser, host or supplier evidence.
import {CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF, CATALOG_FILTER_CONTROLS_UI_CODE_PATHS}
  from '../../scripts/catalog-next/catalog-filter-controls-ui-code-scope.mjs';
import {japanChassisReliabilityFixtureProof, japanChassisReliabilityBrowserReport}
  from './japan-chassis-reliability-fixture.mjs';

export const catalogFilterControlsUiPlan = () => ({...CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF,
  mode:'code-update', codeScope:'catalog-japan-stability-v1', runtimeFiles:[...CATALOG_FILTER_CONTROLS_UI_CODE_PATHS],
  acceptancePolicy:'japan-functional-observed-timing-v1', countAcceptance:'japan-source-count-v1'});
export const catalogFilterControlsUiFixtureProof = (plan=catalogFilterControlsUiPlan()) =>
  japanChassisReliabilityFixtureProof(plan);
export const catalogFilterControlsUiBrowserReport = (plan=catalogFilterControlsUiPlan()) =>
  japanChassisReliabilityBrowserReport(plan);
