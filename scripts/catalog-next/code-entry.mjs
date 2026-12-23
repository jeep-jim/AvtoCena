import {isEuropeLocalProfile, europeLocalRetainedServingPlan} from './europe-code-family.mjs';
import {isGeorgiaLocalProfile, georgiaLocalRetainedServingPlan} from './georgia-local-code-scope.mjs';
import {isGreenLocalProfile, GREEN_LOCAL_RETAINED_SERVING_PLAN} from './green-local-code-scope.mjs';
import {isKoreaLocalProfile, KOREA_LOCAL_RETAINED_SERVING_PLAN} from './korea-local-code-scope.mjs';
import {isUaeLocalProfile, UAE_LOCAL_RETAINED_SERVING_PLAN} from './uae-local-code-scope.mjs';
import {isCatalogFilterControlsUiProfile} from './catalog-filter-controls-ui-code-scope.mjs';
import {isJapanDetailFilterStabilityProfile, JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF} from './japan-detail-filter-stability-code-scope.mjs';
import {isJapanChassisPublicDtoProfile, JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF} from './japan-chassis-public-dto-code-scope.mjs';
import {JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF} from './japan-chassis-fixture-compatibility-code-scope.mjs';
import {isSelectionUsabilityProfile, isSelectionEntryProfile, SELECTION_USABILITY_EXACT_SOURCE_PROOF,
  SELECTION_ENTRY_EXACT_SOURCE_PROOF} from './selection-usability-code-scope.mjs';
import {isJapanChassisReliabilityFamilyProfile as isJapanChassisReliabilityProfile} from './selection-usability-code-scope.mjs';
import {isSharingRestorationProfile, SHARING_RESTORATION_EXACT_SOURCE_PROOF} from './sharing-restoration-code-scope.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {verifyFrozenSpeedBaselines} from '../verify-frozen-speed-baselines.mjs';
import {validatedRuntimePlans,checkoutRuntimePlans} from './runtime-plan-history.mjs';
import {buildChinaReleaseImage} from './build-release-image.mjs';
import {verifyChinaPhotoCodeRuntime} from './photo-code-scope.mjs';
import {JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF} from './japan-mini-related-count-code-scope.mjs';
import {isSelectionCitySharingProfile} from './selection-city-sharing-code-scope.mjs';
import {isSelectionSocialPreviewProfile, SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF} from './selection-social-preview-code-scope.mjs';
import {isSelectionSharingCompatibilityProfile, SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF} from './selection-sharing-compatibility-code-scope.mjs';
import {createChinaDailyRelease} from './daily-release.mjs';
import {createChinaStateStorage, checkedChinaStateStorageFailure} from './china-state.mjs';
import {runChinaCodeCycle} from './code-controller.mjs';
import {MARKET_NAMES_SERVING_PLAN} from './market-names-code-scope.mjs';
import {ENCYCLOPEDIA_DOMAIN_SERVING_PLAN} from './encyclopedia-domain-code-scope.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const need = (value, code) => { if (!value) throw Error('china_code_entry_' + code); };
const safeCode = error => /^china_[a-z0-9_]{1,150}$/.test(error?.message ?? '') ? error.message : 'china_code_entry_failed';
const log = value => process.stdout.write(JSON.stringify(value) + '\n');
const MARKET_NAMES_MARKER='.github/market-runs/market-names-release.json';
const PHOTO_MARKER='.github/market-runs/catalog-next-china-photo-release.json';
const ENCYCLOPEDIA_MARKER='.github/market-runs/encyclopedia-domain-release.json';
function verifiedInvocation({root=ROOT,environment=process.env}={}) {
  if(environment.GITHUB_EVENT_NAME==='push')try {
    return {...verifyReadonlyInvocation({root,env:environment,markerPath:MARKET_NAMES_MARKER,
      operation:'activate-market-names'}),domain:'market-names'};
  } catch {}
  if(environment.GITHUB_EVENT_NAME==='push')try {
    return {...verifyReadonlyInvocation({root,env:environment,markerPath:ENCYCLOPEDIA_MARKER,
      operation:'activate-encyclopedia-domain'}),domain:true};
  } catch {}
  return {...verifyReadonlyInvocation({root,env:environment,markerPath:PHOTO_MARKER,
    operation:'activate-china-photo-code'}),domain:false};
}

export function verifySiteContractInvocation({root = ROOT, environment = process.env} = {}) {
  need(environment.GITHUB_WORKFLOW_REF === 'jeep-jim/AvtoCena/.github/workflows/catalog-next-china-photo-release.yml@refs/heads/main'
    && environment.GITHUB_JOB === 'contracts', 'workflow');
  return verifiedInvocation({root,environment});
}

export function verifyChinaCodeInvocation({root = ROOT, environment = process.env} = {}) {
  need(environment.GITHUB_WORKFLOW_REF === 'jeep-jim/AvtoCena/.github/workflows/catalog-next-china-photo-release.yml@refs/heads/main'
    && environment.GITHUB_JOB === 'release', 'workflow');
  return verifiedInvocation({root,environment});
}

/** Select a fixed reviewed plan only after the marker-only invocation has been
 * authenticated.  The committed Japan candidate remains untouched; the copy
 * exists solely in this isolated workflow checkout. */
export async function prepareSelectedCodePlan({root=ROOT,environment=process.env,job=environment.GITHUB_JOB,invocation=null}={}) {
  invocation??=job==='contracts'?verifySiteContractInvocation({root,environment}):verifyChinaCodeInvocation({root,environment});
  if(invocation.domain)await fs.writeFile(path.join(root,'.github/operations/catalog-next/china-code-serving-plan.json'),
    JSON.stringify(invocation.domain==='market-names'?MARKET_NAMES_SERVING_PLAN:ENCYCLOPEDIA_DOMAIN_SERVING_PLAN,null,2)+'\n');
  return invocation;
}

// The installer validates its own candidate and history. A broken or
// pending China refresh plan must not select the site's checkout.
export async function readSiteRuntimePlans(root=ROOT) {
  const plan=JSON.parse(await fs.readFile(path.join(root,'.github/operations/catalog-next/china-code-serving-plan.json'),'utf8'));
  return validatedRuntimePlans(root,plan);
}

async function configuration(root, temporary, invocation) {
  const [pricingPlan, servingPlan, basePlan] = await Promise.all(['china-plan.json', 'china-code-serving-plan.json', 'china-serving-plan.json']
    .map(async name => name==='china-code-serving-plan.json' && invocation?.domain==='market-names'
      ? MARKET_NAMES_SERVING_PLAN
      : JSON.parse(await fs.readFile(path.join(root, '.github/operations/catalog-next', name)))));
  let expectedRetainedRuntime = basePlan.runtimeSha;
  if (isEuropeLocalProfile(servingPlan)) {
    const europeRetained=europeLocalRetainedServingPlan(servingPlan);
    const archived=await validatedRuntimePlans(root,servingPlan);
    need(archived.servingPlans.some(plan=>plan.runtimeSha===europeRetained.runtimeSha)
      && servingPlan.retainedRuntime===europeRetained.runtimeSha
      && servingPlan.pricingRuntimeSha===pricingPlan.runtimeSha
      && servingPlan.pricingRuntimeTree===pricingPlan.runtimeTree,'europe_plan_predecessor');
    expectedRetainedRuntime=europeRetained.runtimeSha;
  } else if (isGeorgiaLocalProfile(servingPlan)) {
    const archived = await validatedRuntimePlans(root,servingPlan), retained = georgiaLocalRetainedServingPlan(servingPlan);
    need(archived.servingPlans.some(plan => (isGreenLocalProfile(plan)||isGeorgiaLocalProfile(plan))
      && plan.runtimeSha === servingPlan.retainedRuntime)
      && servingPlan.retainedRuntime === retained.runtimeSha
      && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha
      && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree, 'georgia_plan_predecessor');
    expectedRetainedRuntime = retained.runtimeSha;
  } else if (isGreenLocalProfile(servingPlan)) {
    const archived = await validatedRuntimePlans(root,servingPlan);
    need(archived.servingPlans.some(plan => isUaeLocalProfile(plan)
      && plan.runtimeSha === servingPlan.retainedRuntime)
      && servingPlan.retainedRuntime === GREEN_LOCAL_RETAINED_SERVING_PLAN.runtimeSha
      && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha
      && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree, 'green_plan_predecessor');
    expectedRetainedRuntime = GREEN_LOCAL_RETAINED_SERVING_PLAN.runtimeSha;
  } else if (isUaeLocalProfile(servingPlan)) {
    const archived = await validatedRuntimePlans(root,servingPlan);
    need(archived.servingPlans.some(plan => isKoreaLocalProfile(plan)
      && plan.runtimeSha === servingPlan.retainedRuntime)
      && servingPlan.retainedRuntime === UAE_LOCAL_RETAINED_SERVING_PLAN.runtimeSha
      && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha
      && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree, 'uae_plan_predecessor');
    expectedRetainedRuntime = UAE_LOCAL_RETAINED_SERVING_PLAN.runtimeSha;
  } else if (isKoreaLocalProfile(servingPlan)) {
    const archived = await validatedRuntimePlans(root,servingPlan);
    need(archived.servingPlans.some(plan => isCatalogFilterControlsUiProfile(plan)
      && plan.runtimeSha === servingPlan.retainedRuntime)
      && servingPlan.retainedRuntime === KOREA_LOCAL_RETAINED_SERVING_PLAN.runtimeSha
      && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha
      && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree, 'korea_plan_predecessor');
    expectedRetainedRuntime = KOREA_LOCAL_RETAINED_SERVING_PLAN.runtimeSha;
  } else if (isCatalogFilterControlsUiProfile(servingPlan)) {
    // Exact UI-only chain: controls -> accepted detail/filter -> public DTO -> unchanged history.
    const archived = await validatedRuntimePlans(root,servingPlan);
    const detailFilter = JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF;
    const publicDto = JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF;
    need(archived.servingPlans.some(plan => isJapanDetailFilterStabilityProfile(plan)
      && plan.runtimeSha === servingPlan.retainedRuntime), 'plan_predecessor');
    const chassis = JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF;
    const entry = SELECTION_ENTRY_EXACT_SOURCE_PROOF, usability = SELECTION_USABILITY_EXACT_SOURCE_PROOF;
    const restoration = SHARING_RESTORATION_EXACT_SOURCE_PROOF;
    const compatibility = SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF;
    const social = SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, mini = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF;
    need(isSelectionCitySharingProfile(basePlan)
      && servingPlan.retainedRuntime === detailFilter.runtimeSha && detailFilter.retainedRuntime === publicDto.runtimeSha
      && publicDto.retainedRuntime === chassis.runtimeSha
      && chassis.retainedRuntime === entry.runtimeSha
      && entry.retainedRuntime === usability.runtimeSha
      && usability.retainedRuntime === restoration.runtimeSha && restoration.retainedRuntime === compatibility.runtimeSha
      && compatibility.retainedRuntime === social.runtimeSha && social.retainedRuntime === mini.runtimeSha
      && basePlan.runtimeSha === mini.retainedRuntime
      && pricingPlan.runtimeSha === '64c6338e0db23c8999096bceefbf113c0136fe15'
      && pricingPlan.runtimeTree === 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3'
      && basePlan.pricingRuntimeSha === pricingPlan.runtimeSha && basePlan.pricingRuntimeTree === pricingPlan.runtimeTree
      && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree,
    'plan_predecessor');
    expectedRetainedRuntime = detailFilter.runtimeSha;
  } else if (isJapanDetailFilterStabilityProfile(servingPlan)) {
    // Exact successor chain: detail/filter -> accepted public DTO -> release94 -> unchanged history.
    const archived = await validatedRuntimePlans(root,servingPlan);
    const publicDto = JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF;
    need(archived.servingPlans.some(plan => isJapanChassisPublicDtoProfile(plan)
      && plan.runtimeSha === servingPlan.retainedRuntime), 'plan_predecessor');
    const chassis = JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF;
    const entry = SELECTION_ENTRY_EXACT_SOURCE_PROOF, usability = SELECTION_USABILITY_EXACT_SOURCE_PROOF;
    const restoration = SHARING_RESTORATION_EXACT_SOURCE_PROOF;
    const compatibility = SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF;
    const social = SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, mini = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF;
    need(isSelectionCitySharingProfile(basePlan)
      && servingPlan.retainedRuntime === publicDto.runtimeSha && publicDto.retainedRuntime === chassis.runtimeSha
      && chassis.retainedRuntime === entry.runtimeSha
      && entry.retainedRuntime === usability.runtimeSha
      && usability.retainedRuntime === restoration.runtimeSha && restoration.retainedRuntime === compatibility.runtimeSha
      && compatibility.retainedRuntime === social.runtimeSha && social.retainedRuntime === mini.runtimeSha
      && basePlan.runtimeSha === mini.retainedRuntime
      && pricingPlan.runtimeSha === '64c6338e0db23c8999096bceefbf113c0136fe15'
      && pricingPlan.runtimeTree === 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3'
      && basePlan.pricingRuntimeSha === pricingPlan.runtimeSha && basePlan.pricingRuntimeTree === pricingPlan.runtimeTree
      && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree,
    'plan_predecessor');
    expectedRetainedRuntime = publicDto.runtimeSha;
  } else if (isJapanChassisPublicDtoProfile(servingPlan)) {
    // Exact accepted chain: public DTO -> accepted release94 -> staff entry -> unchanged daily/pricing.
    const chassis = JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF;
    const entry = SELECTION_ENTRY_EXACT_SOURCE_PROOF, usability = SELECTION_USABILITY_EXACT_SOURCE_PROOF;
    const restoration = SHARING_RESTORATION_EXACT_SOURCE_PROOF;
    const compatibility = SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF;
    const social = SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, mini = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF;
    need(isSelectionCitySharingProfile(basePlan)
      && servingPlan.retainedRuntime === chassis.runtimeSha && chassis.retainedRuntime === entry.runtimeSha
      && entry.retainedRuntime === usability.runtimeSha
      && usability.retainedRuntime === restoration.runtimeSha && restoration.retainedRuntime === compatibility.runtimeSha
      && compatibility.retainedRuntime === social.runtimeSha && social.retainedRuntime === mini.runtimeSha
      && basePlan.runtimeSha === mini.retainedRuntime
      && pricingPlan.runtimeSha === '64c6338e0db23c8999096bceefbf113c0136fe15'
      && pricingPlan.runtimeTree === 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3'
      && basePlan.pricingRuntimeSha === pricingPlan.runtimeSha && basePlan.pricingRuntimeTree === pricingPlan.runtimeTree
      && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree,
    'plan_predecessor');
    expectedRetainedRuntime = chassis.runtimeSha;
  } else if (isJapanChassisReliabilityProfile(servingPlan)) {
    // Exact accepted chain only: chassis reliability -> staff entry -> usability -> restoration -> R4 -> R2 -> MINI -> daily.
    const entry = SELECTION_ENTRY_EXACT_SOURCE_PROOF, usability = SELECTION_USABILITY_EXACT_SOURCE_PROOF;
    const restoration = SHARING_RESTORATION_EXACT_SOURCE_PROOF;
    const compatibility = SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF;
    const social = SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, mini = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF;
    need(isSelectionCitySharingProfile(basePlan)
      && servingPlan.retainedRuntime === entry.runtimeSha && entry.retainedRuntime === usability.runtimeSha
      && usability.retainedRuntime === restoration.runtimeSha && restoration.retainedRuntime === compatibility.runtimeSha
      && compatibility.retainedRuntime === social.runtimeSha && social.retainedRuntime === mini.runtimeSha
      && basePlan.runtimeSha === mini.retainedRuntime
      && pricingPlan.runtimeSha === '64c6338e0db23c8999096bceefbf113c0136fe15'
      && pricingPlan.runtimeTree === 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3'
      && basePlan.pricingRuntimeSha === pricingPlan.runtimeSha && basePlan.pricingRuntimeTree === pricingPlan.runtimeTree
      && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree,
    'plan_predecessor');
    expectedRetainedRuntime = entry.runtimeSha;
  } else if (isSelectionEntryProfile(servingPlan)) {
    // Exact accepted chain only: staff entry -> usability -> restoration -> R4 -> R2 -> MINI -> unchanged daily.
    const usability = SELECTION_USABILITY_EXACT_SOURCE_PROOF;
    const restoration = SHARING_RESTORATION_EXACT_SOURCE_PROOF;
    const compatibility = SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF;
    const social = SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, mini = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF;
    need(isSelectionCitySharingProfile(basePlan)
      && servingPlan.retainedRuntime === usability.runtimeSha && usability.retainedRuntime === restoration.runtimeSha && restoration.retainedRuntime === compatibility.runtimeSha && compatibility.retainedRuntime === social.runtimeSha && social.retainedRuntime === mini.runtimeSha
      && basePlan.runtimeSha === mini.retainedRuntime
      && pricingPlan.runtimeSha === '64c6338e0db23c8999096bceefbf113c0136fe15'
      && pricingPlan.runtimeTree === 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3'
      && basePlan.pricingRuntimeSha === pricingPlan.runtimeSha && basePlan.pricingRuntimeTree === pricingPlan.runtimeTree
      && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree,
    'plan_predecessor');
    expectedRetainedRuntime = usability.runtimeSha;
  } else if (isSelectionUsabilityProfile(servingPlan)) {
    // Exact accepted chain only: usability -> restoration -> R4 -> R2 -> MINI -> unchanged daily.
    const restoration = SHARING_RESTORATION_EXACT_SOURCE_PROOF;
    const compatibility = SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF;
    const social = SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, mini = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF;
    need(isSelectionCitySharingProfile(basePlan)
      && servingPlan.retainedRuntime === restoration.runtimeSha && restoration.retainedRuntime === compatibility.runtimeSha && compatibility.retainedRuntime === social.runtimeSha && social.retainedRuntime === mini.runtimeSha
      && basePlan.runtimeSha === mini.retainedRuntime
      && pricingPlan.runtimeSha === '64c6338e0db23c8999096bceefbf113c0136fe15'
      && pricingPlan.runtimeTree === 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3'
      && basePlan.pricingRuntimeSha === pricingPlan.runtimeSha && basePlan.pricingRuntimeTree === pricingPlan.runtimeTree
      && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree,
    'plan_predecessor');
    expectedRetainedRuntime = restoration.runtimeSha;
  } else if (isSharingRestorationProfile(servingPlan)) {
    // Exact accepted chain only: restoration -> R4 -> R2 -> MINI -> unchanged daily.
    const compatibility = SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF;
    const social = SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, mini = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF;
    need(isSelectionCitySharingProfile(basePlan)
      && servingPlan.retainedRuntime === compatibility.runtimeSha && compatibility.retainedRuntime === social.runtimeSha && social.retainedRuntime === mini.runtimeSha
      && basePlan.runtimeSha === mini.retainedRuntime
      && pricingPlan.runtimeSha === '64c6338e0db23c8999096bceefbf113c0136fe15'
      && pricingPlan.runtimeTree === 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3'
      && basePlan.pricingRuntimeSha === pricingPlan.runtimeSha && basePlan.pricingRuntimeTree === pricingPlan.runtimeTree
      && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree,
    'plan_predecessor');
    expectedRetainedRuntime = compatibility.runtimeSha;
  } else if (isSelectionSharingCompatibilityProfile(servingPlan)) {
    // Exact accepted chain only: compatibility -> R2 -> MINI -> unchanged daily.
    const social = SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF, mini = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF;
    need(isSelectionCitySharingProfile(basePlan)
      && servingPlan.retainedRuntime === social.runtimeSha && social.retainedRuntime === mini.runtimeSha
      && basePlan.runtimeSha === mini.retainedRuntime
      && pricingPlan.runtimeSha === '64c6338e0db23c8999096bceefbf113c0136fe15'
      && pricingPlan.runtimeTree === 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3'
      && basePlan.pricingRuntimeSha === pricingPlan.runtimeSha && basePlan.pricingRuntimeTree === pricingPlan.runtimeTree
      && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree,
    'plan_predecessor');
    expectedRetainedRuntime = social.runtimeSha;
  } else if (isSelectionSocialPreviewProfile(servingPlan)) {
    // The daily plan remains the accepted selection-city source. Only this
    // exact successor may retain its independently pinned MINI successor.
    const mini = JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF;
    need(isSelectionCitySharingProfile(basePlan)
      && servingPlan.retainedRuntime === mini.runtimeSha && basePlan.runtimeSha === mini.retainedRuntime
      && pricingPlan.runtimeSha === '64c6338e0db23c8999096bceefbf113c0136fe15'
      && pricingPlan.runtimeTree === 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3'
      && basePlan.pricingRuntimeSha === pricingPlan.runtimeSha && basePlan.pricingRuntimeTree === pricingPlan.runtimeTree
      && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree,
    'plan_predecessor');
    expectedRetainedRuntime = mini.runtimeSha;
  } else {
    need(servingPlan.retainedRuntime === basePlan.runtimeSha && servingPlan.pricingRuntimeSha === pricingPlan.runtimeSha
      && servingPlan.pricingRuntimeTree === pricingPlan.runtimeTree, 'plan_predecessor');
  }
  const servingRoot = await fs.realpath(path.join(temporary, 'china-serving-runtime-' + servingPlan.runtimeSha));
  const verified = await verifyChinaPhotoCodeRuntime({runtimeRoot: servingRoot, servingPlan, pricingPlan});
  need(verified.frozenHttpOracleReusable === true && verified.retainedRuntime === expectedRetainedRuntime, 'scope');
  return {pricingPlan, servingPlan, servingRoot};
}

export async function runChinaPhotoCodeEntry({root = ROOT, environment = process.env} = {}) {
  const invocation = verifyChinaCodeInvocation({root, environment});
  verifyFrozenSpeedBaselines(root);
  need(environment.JSON_STORAGE_DRIVER === 'object', 'storage_driver');
  const runnerTemp = await fs.realpath(environment.RUNNER_TEMP);
  const {pricingPlan, servingPlan, servingRoot} = await configuration(root, runnerTemp, invocation);
  const image = JSON.parse(await fs.readFile(path.join(runnerTemp, 'china-release-build/image-receipt.json')));
  need(image.runtimeSha === servingPlan.runtimeSha && image.runtimeTree === servingPlan.runtimeTree
    && image.archiveRoundTripVerified === true && /^sha256:[a-f0-9]{64}$/.test(image.imageId ?? ''), 'image_binding');
  const progress = row => {
    const phase = row?.phase;
    if (typeof phase !== 'string' || !/^[a-z0-9_:-]{1,120}$/.test(phase)) return;
    const result = {phase, market: 'china'};
    if (/^release_japan_candidate_(?:start|read|list)_(?:base|combined)$/.test(phase)
      || phase === 'release_japan_candidate_seal') {
      if (['started','pending','ready','sealed'].includes(row.state)) result.state = row.state;
      if (Number.isSafeInteger(row.elapsedMs) && row.elapsedMs >= 0) result.elapsedMs = row.elapsedMs;
    } else if (phase === 'code_japan_report_observed') {
      // This precedes report binding. Forward only its complete scalar shape,
      // including oversize byte counts; never any untrusted report fields.
      const {bytes, exitCode, sha256} = row;
      if (Number.isSafeInteger(bytes) && bytes >= 0
        && (exitCode === null || Number.isSafeInteger(exitCode) && exitCode >= 0 && exitCode <= 255)
        && typeof sha256 === 'string' && /^[a-f0-9]{64}$/.test(sha256))
        Object.assign(result, {bytes, exitCode, sha256});
    } else if (/^release_upload_(?:ready|sending|receiving|verifying|complete|failed)$/.test(phase)) {
      const {file, sentBytes, receivedBytes, expectedBytes, elapsedMs} = row;
      // These are fixed controller file names and aggregate counters, never
      // local paths, SSH stderr, file contents or arbitrary remote fields.
      if (['GENERATION.json', 'details.sqlite', 'query.sqlite', 'FILTER_SEMANTICS.json', 'FX_RECEIPT.json',
        'RECONCILIATION.json', 'DISPOSITIONS.ndjson', 'image.tar', 'image-receipt.json',
        'regcloud-performance-gate.py', 'accepted-speed-baseline.json', 'acceptance.json'].includes(file)) result.file = file;
      for (const [name, value] of Object.entries({sentBytes, receivedBytes, expectedBytes, elapsedMs}))
        if (Number.isSafeInteger(value) && value >= 0) result[name] = value;
    } else if (/^image_reg_(?:staging|readback|ready|cleanup|cleanup_failed)$/.test(phase)) {
      for (const name of ['bytes', 'expectedBytes', 'elapsedMs', 'removed'])
        if (Number.isSafeInteger(row[name]) && row[name] >= 0) result[name] = row[name];
      if (typeof row.completed === 'boolean') result.completed = row.completed;
    } else for (const name of ['generationBytes', 'availableDiskBytes', 'neededBytes'])
      if (Number.isSafeInteger(row[name]) && row[name] >= 0) result[name] = row[name];
    log(result);
  };
  const release = createChinaDailyRelease({root, servingRoot, pricingPlan, servingPlan, controllerSha: invocation.sourceSha,
    runnerTemp, environment, onProgress: progress});
  const reportPath = path.join(root, 'catalog-next-china-photo-release-report.json');
  try {
    const report = await runChinaCodeCycle({plan: servingPlan, publicationWaitMs: 3600000,  imageId: image.imageId, invocation,
      owner: {runId: environment.GITHUB_RUN_ID, attempt: environment.GITHUB_RUN_ATTEMPT, revision: invocation.sourceSha},
      storage: createChinaStateStorage({environment, retryTransientReads: true}), stageCodeRelease: release.stageCodeRelease,
      recoverRelease: release.recoverRelease, retirePreviousHost: release.retireHost,
      retireTerminalAppImage: release.retireTerminalAppImage, onProgress: progress,
      preserveRetention: ({readState, assertAuthority}) => import('./china-generation-gc-queue.mjs').then(module =>
        module.maintainChinaGenerationGcQueue({mode: 'enqueue-only', readState, assertAuthority, environment, onProgress: progress}))});
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', {mode: 0o600}); log(report);
    need(report.completed === true && ['accepted', 'already_accepted'].includes(report.status), 'not_accepted');
    return report;
  } catch (error) {
    const report = error?.report ?? {version: 1, kind: 'china-code-cycle-v1', market: 'china', completed: false,
      published: false, status: 'failed', errorCode: safeCode(error)};
    try { report.stateStorageFailure = checkedChinaStateStorageFailure(error?.stateStorageFailure); } catch {}
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', {mode: 0o600}); log(report);
    throw Error(safeCode(error));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3 && ['--checkout', '--verify', '--build', '--run'].includes(process.argv[2]), 'arguments');
    const mode = process.argv[2];
    if (mode === '--run') {
      const accepted=await runChinaPhotoCodeEntry();
      // One public, read-only storefront check after the deployment has
      // finished. Its timing and visible state are separate from acceptance.
      if(accepted?.published===true&&accepted.status==='accepted'
        &&accepted.acceptedRuntimeSha==='e0f2adac391f7ef09c0fb468a051154cfaf75671'){
        const started=Date.now();
        try{
          const response=await fetch('https://avtocena.com/cars/japan?drive=awd&powerTo=160&hideSanctioned=1&city=Новокузнецк',{
            credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(90000)});
          let html='';
          if(response.ok&&response.headers.get('content-type')?.startsWith('text/html')){
            for await(const chunk of response.body){
              if(html.length+chunk.length>3*1024*1024)break;
              html+=Buffer.from(chunk).toString('utf8');
            }
          }
          const status=html.match(/data-japan-count-status="(partial|pending|exact|incomplete)"/)?.[1]??'unavailable';
          const cards=Number(html.match(/data-japan-loaded-count="(\d{1,2})"/)?.[1]);
          log({phase:'japan_awd_power_sanctions_storefront',httpStatus:response.status,status,
            loaded:Number.isSafeInteger(cards)?cards:null,elapsedMs:Date.now()-started});
        }catch{log({phase:'japan_awd_power_sanctions_storefront',status:'unavailable',elapsedMs:Date.now()-started});}
      }
    }
    else if (mode === '--checkout') {
      await checkoutRuntimePlans(await readSiteRuntimePlans(ROOT),{root: ROOT});
      log({phase: 'photo_exact_sources_checked_out', hostContacted: false});
    } else {
      verifyFrozenSpeedBaselines(ROOT);
      const runnerTemp = await fs.realpath(process.env.RUNNER_TEMP), config = await configuration(ROOT, runnerTemp);
      if (mode === '--verify') {
        // Archived release families predate the independently selected producer.
        // Keep their fixed verification protocol. The active release family
        // verifies the daily transition on the real detached checkouts.
        if (isEuropeLocalProfile(config.servingPlan)) {
          const {verifyChinaDailyCodeContinuity} = await import('./code-daily-continuity.mjs');
          verifyChinaDailyCodeContinuity({root: ROOT, runnerTemp, ...config});
        }
        log({phase: 'photo_exact_source_verified', runtimeSha: config.servingPlan.runtimeSha,
          retainedRuntime: config.servingPlan.retainedRuntime, hostContacted: false});
      } else await buildChinaReleaseImage({runtimeRoot: config.servingRoot, plan: config.servingPlan, pricingPlan: config.pricingPlan,
        runnerTemp, dockerHost: process.env.CHINA_BUILD_DOCKER_HOST, onProgress: log});
    }
  } catch (error) { log({phase: 'photo_code_failed', errorCode: safeCode(error)}); process.exitCode = 1; }
}
