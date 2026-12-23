import {managementPreparationPlan} from './management-preparation-runtime.mjs';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_RETAINED_SERVING_PLAN,europeLocalServingHistory,isEuropeLocalProfile} from './europe-code-family.mjs';
import {isJapanDrivePageFillProfile,JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN} from './japan-drive-page-fill-code-scope.mjs';
import {isJapanDriveCountProfile,JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN} from './japan-drive-count-code-scope.mjs';
import {isGeorgiaGalleryProfile,GEORGIA_GALLERY_RETAINED_SERVING_PLAN} from './georgia-gallery-code-scope.mjs';
import {isGeorgiaRecommendationsProfile,GEORGIA_RECOMMENDATIONS_RETAINED_SERVING_PLAN} from './georgia-recommendations-code-scope.mjs';
import {isJapanSharedLinksProfile,JAPAN_SHARED_LINKS_RETAINED_SERVING_PLAN} from './japan-shared-links-code-scope.mjs';
import {isJapanDriveProfile,JAPAN_DRIVE_RETAINED_SERVING_PLAN} from './japan-drive-code-scope.mjs';
import {isGeorgiaFilterProfile,GEORGIA_FILTER_RETAINED_SERVING_PLAN} from './georgia-filter-code-scope.mjs';
import {isGeorgiaUiProfile,GEORGIA_UI_RETAINED_SERVING_PLAN} from './georgia-ui-code-scope.mjs';
import {isGeorgiaPresentationProfile,GEORGIA_PRESENTATION_RETAINED_SERVING_PLAN} from './georgia-presentation-code-scope.mjs';
import {GEORGIA_LOCAL_CODE_SCOPE, isGeorgiaLocalProfile, GEORGIA_LOCAL_RETAINED_SERVING_PLAN} from './georgia-local-code-scope.mjs';
import {GREEN_LOCAL_CODE_SCOPE, isGreenLocalProfile, GREEN_LOCAL_RETAINED_SERVING_PLAN} from './green-local-code-scope.mjs';
import {KOREA_LOCAL_CODE_SCOPE, KOREA_LOCAL_RETAINED_SERVING_PLAN, isKoreaLocalProfile} from './korea-local-code-scope.mjs';
import {UAE_LOCAL_CODE_SCOPE, UAE_LOCAL_RETAINED_SERVING_PLAN, isUaeLocalProfile} from './uae-local-code-scope.mjs';
import {isCatalogFilterControlsUiProfile, CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF}
  from './catalog-filter-controls-ui-code-scope.mjs';
import {isJapanDetailFilterStabilityProfile, JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF}
  from './japan-detail-filter-stability-code-scope.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {isJapanChassisPublicDtoProfile, JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF}
  from './japan-chassis-public-dto-code-scope.mjs';
import {isJapanChassisFixtureCompatibilityProfile, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF}
  from './japan-chassis-fixture-compatibility-code-scope.mjs';
import {MARKET_NAMES_SERVING_PLAN} from './market-names-code-scope.mjs';
import {ENCYCLOPEDIA_DOMAIN_SERVING_PLAN,isJapanNationalProfile as isEncyclopediaDomainProfile}
  from './encyclopedia-domain-code-scope.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SHA = /^[a-f0-9]{40}$/;
// Exact production plan from accepted release94 / daily23 controller
// b38fc96138e2465db99f25ab0da52cabc834ed1d.
// Keep its original source, pricing and predecessor bindings byte-for-byte.
const RETAINED_SERVING_PLAN_SHA256 = 'a57334e073447ba9cafd69fbf42f871db6724a5fafbfa20096f1991a2e34a76a';
const need = (value, code) => { if (!value) throw Error('china_daily_entry_' + code); };
export const gitAt = root => args => {
  try { return execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 ** 2,
      env: {PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'}}); }
  catch { throw Error('china_daily_entry_git_failed'); }
};

// Exact A5 code-serving-plan bytes for the accepted public DTO predecessor.
const RETAINED_PUBLIC_DTO_SERVING_PLAN_SHA256 = '6b9a848aec11209688f363ccb7a03f873b539ff5d320375e1418299ce9560fc5';

// Exact accepted release97 code-plan bytes; keep its historical source/pricing/predecessor identity.
const RETAINED_DETAIL_FILTER_SERVING_PLAN_SHA256 = 'b806e2b9289e2a7b4b69e8aa6e28f17d7cacf8ff30e10cf3b489cfc519c29d19';

export async function validatedRuntimePlans(root, codePlan) {
  const [pricingPlan, servingPlan] = await Promise.all(['china-plan.json', 'china-serving-plan.json'].map(async name =>
    JSON.parse(await fs.readFile(path.join(root, '.github/operations/catalog-next', name), 'utf8'))));
  let retainedBytes, retainedPlan;
  try { retainedBytes = await fs.readFile(path.join(root, '.github/operations/catalog-next/china-retained-serving-plan.json')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const latestCodePlan=codePlan;
  const europe=isEuropeLocalProfile(latestCodePlan);
  if(latestCodePlan?.codeScope===EUROPE_LOCAL_CODE_SCOPE)need(europe,'europe_plan_profile');
  if(europe)codePlan=EUROPE_LOCAL_RETAINED_SERVING_PLAN;
  const georgia = codePlan?.codeScope === GEORGIA_LOCAL_CODE_SCOPE;
  const gallery=isGeorgiaGalleryProfile(codePlan);
  if(gallery)need(isGeorgiaRecommendationsProfile(GEORGIA_GALLERY_RETAINED_SERVING_PLAN)
    &&codePlan.retainedRuntime===GEORGIA_GALLERY_RETAINED_SERVING_PLAN.runtimeSha,'georgia_gallery_predecessor');
  const drivePageFill=isJapanDrivePageFillProfile(codePlan);
  if(drivePageFill)need(isJapanDriveCountProfile(JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN)
    &&codePlan.retainedRuntime===JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN.runtimeSha,'japan_drive_page_fill_predecessor');
  const driveCountPlan=drivePageFill?JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN:codePlan;
  const driveCount=isJapanDriveCountProfile(driveCountPlan);
  if(driveCount)need(isJapanDriveProfile(JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN)
    &&driveCountPlan.retainedRuntime===JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN.runtimeSha,'japan_drive_count_predecessor');
  const drivePlan=driveCount?JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN:gallery?GEORGIA_GALLERY_RETAINED_SERVING_PLAN:codePlan;
  const japanDrive=isJapanDriveProfile(drivePlan);
  if(japanDrive)need(isGeorgiaRecommendationsProfile(JAPAN_DRIVE_RETAINED_SERVING_PLAN)
    &&drivePlan.retainedRuntime===JAPAN_DRIVE_RETAINED_SERVING_PLAN.runtimeSha,'japan_drive_predecessor');
  const recommendations=gallery||japanDrive||isGeorgiaRecommendationsProfile(codePlan);
  if(recommendations)need(isJapanSharedLinksProfile(GEORGIA_RECOMMENDATIONS_RETAINED_SERVING_PLAN)
    &&(japanDrive?JAPAN_DRIVE_RETAINED_SERVING_PLAN:gallery?GEORGIA_GALLERY_RETAINED_SERVING_PLAN:codePlan).retainedRuntime===GEORGIA_RECOMMENDATIONS_RETAINED_SERVING_PLAN.runtimeSha,'georgia_recommendations_predecessor');
  const japanSharedLinks = recommendations || isJapanSharedLinksProfile(codePlan);
  if(japanSharedLinks)need(isGeorgiaFilterProfile(JAPAN_SHARED_LINKS_RETAINED_SERVING_PLAN)
    &&(recommendations?GEORGIA_RECOMMENDATIONS_RETAINED_SERVING_PLAN:codePlan).retainedRuntime===JAPAN_SHARED_LINKS_RETAINED_SERVING_PLAN.runtimeSha,'japan_shared_links_predecessor');
  const georgiaFilter = japanSharedLinks || isGeorgiaFilterProfile(codePlan);
  if(georgiaFilter)need(isGeorgiaUiProfile(GEORGIA_FILTER_RETAINED_SERVING_PLAN)
    &&(japanSharedLinks?JAPAN_SHARED_LINKS_RETAINED_SERVING_PLAN:codePlan).retainedRuntime===GEORGIA_FILTER_RETAINED_SERVING_PLAN.runtimeSha,'georgia_filter_predecessor');
  const georgiaUi = japanSharedLinks || georgiaFilter || isGeorgiaUiProfile(codePlan);
  if(georgiaUi)need(isGeorgiaPresentationProfile(GEORGIA_UI_RETAINED_SERVING_PLAN)
    &&(georgiaFilter?GEORGIA_FILTER_RETAINED_SERVING_PLAN:codePlan).retainedRuntime===GEORGIA_UI_RETAINED_SERVING_PLAN.runtimeSha,'georgia_ui_predecessor');
  const georgiaPresentation = georgiaUi || isGeorgiaPresentationProfile(codePlan);
  if(georgiaPresentation)need(isGeorgiaLocalProfile(GEORGIA_PRESENTATION_RETAINED_SERVING_PLAN)
    &&(georgiaUi?GEORGIA_UI_RETAINED_SERVING_PLAN:codePlan).retainedRuntime===GEORGIA_PRESENTATION_RETAINED_SERVING_PLAN.runtimeSha,'georgia_presentation_predecessor');
  if (georgia) need(isGeorgiaLocalProfile(codePlan) && isGreenLocalProfile(GEORGIA_LOCAL_RETAINED_SERVING_PLAN), 'georgia_plan_profile');
  const green = georgia || codePlan?.codeScope === GREEN_LOCAL_CODE_SCOPE;
  if (green) need(isGreenLocalProfile(georgia ? GEORGIA_LOCAL_RETAINED_SERVING_PLAN : codePlan) && isUaeLocalProfile(GREEN_LOCAL_RETAINED_SERVING_PLAN), 'green_plan_profile');
  const uae = green || codePlan?.codeScope === UAE_LOCAL_CODE_SCOPE;
  if (uae) need(isUaeLocalProfile(green ? GREEN_LOCAL_RETAINED_SERVING_PLAN : codePlan) && isKoreaLocalProfile(UAE_LOCAL_RETAINED_SERVING_PLAN), 'uae_plan_profile');
  const korea = uae || codePlan?.codeScope === KOREA_LOCAL_CODE_SCOPE;
  if (korea) need(isKoreaLocalProfile(uae ? UAE_LOCAL_RETAINED_SERVING_PLAN : codePlan)
    && isCatalogFilterControlsUiProfile(KOREA_LOCAL_RETAINED_SERVING_PLAN), 'korea_plan_profile');
  const controlsSuccessor = korea ? KOREA_LOCAL_RETAINED_SERVING_PLAN : codePlan;
  let retainedDetailFilterBytes, retainedDetailFilterPlan;
  try { retainedDetailFilterBytes = await fs.readFile(path.join(root, '.github/operations/catalog-next/china-retained-detail-filter-serving-plan.json')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (retainedDetailFilterBytes !== undefined
    || codePlan?.runtimeSha === CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF.runtimeSha
    || codePlan?.retainedRuntime === JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF.runtimeSha) {
    need(retainedDetailFilterBytes !== undefined, 'retained_detail_filter_plan_required');
    need(createHash('sha256').update(retainedDetailFilterBytes).digest('hex') === RETAINED_DETAIL_FILTER_SERVING_PLAN_SHA256,
      'retained_detail_filter_plan_source');
    retainedDetailFilterPlan = JSON.parse(retainedDetailFilterBytes);
    need(isJapanDetailFilterStabilityProfile(retainedDetailFilterPlan) && isCatalogFilterControlsUiProfile(controlsSuccessor)
      && controlsSuccessor.retainedRuntime === retainedDetailFilterPlan.runtimeSha, 'retained_detail_filter_plan_profile');
  }
  const detailFilterSuccessor = retainedDetailFilterPlan ?? codePlan;
  let retainedPublicDtoBytes, retainedPublicDtoPlan;
  try { retainedPublicDtoBytes = await fs.readFile(path.join(root, '.github/operations/catalog-next/china-retained-public-dto-serving-plan.json')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (retainedPublicDtoBytes !== undefined || retainedDetailFilterPlan !== undefined
    || detailFilterSuccessor?.runtimeSha === JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF.runtimeSha
    || detailFilterSuccessor?.retainedRuntime === JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF.runtimeSha) {
    need(retainedPublicDtoBytes !== undefined, 'retained_public_dto_plan_required');
    need(createHash('sha256').update(retainedPublicDtoBytes).digest('hex') === RETAINED_PUBLIC_DTO_SERVING_PLAN_SHA256,
      'retained_public_dto_plan_source');
    retainedPublicDtoPlan = JSON.parse(retainedPublicDtoBytes);
    need(isJapanChassisPublicDtoProfile(retainedPublicDtoPlan) && isJapanDetailFilterStabilityProfile(detailFilterSuccessor)
      && detailFilterSuccessor.retainedRuntime === retainedPublicDtoPlan.runtimeSha, 'retained_public_dto_plan_profile');
  }
  // A prospective DTO release must not remove its accepted predecessor from
  // ordinary daily selection. Historical profiles without this binding keep
  // their prior plan set; an orphaned or malformed new binding fails closed.
  if (retainedBytes !== undefined || retainedPublicDtoPlan !== undefined
    || codePlan?.runtimeSha === JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF.runtimeSha
    || codePlan?.retainedRuntime === JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF.runtimeSha) {
    need(retainedBytes !== undefined, 'retained_plan_required');
    need(createHash('sha256').update(retainedBytes).digest('hex') === RETAINED_SERVING_PLAN_SHA256, 'retained_plan_source');
    retainedPlan = JSON.parse(retainedBytes);
    const successor = retainedPublicDtoPlan ?? codePlan;
    need(isJapanChassisFixtureCompatibilityProfile(retainedPlan) && isJapanChassisPublicDtoProfile(successor)
      && successor.retainedRuntime === retainedPlan.runtimeSha, 'retained_plan_profile');
  }
  need(isEncyclopediaDomainProfile(ENCYCLOPEDIA_DOMAIN_SERVING_PLAN),'encyclopedia_domain_plan_profile');
  const servingPlans = [servingPlan, ...(codePlan === undefined ? [] : [codePlan]),
    ...(latestCodePlan?.runtimeSha===ENCYCLOPEDIA_DOMAIN_SERVING_PLAN.runtimeSha?[]:[ENCYCLOPEDIA_DOMAIN_SERVING_PLAN]),
    ...(europe && latestCodePlan?.runtimeSha!==MARKET_NAMES_SERVING_PLAN.runtimeSha?[MARKET_NAMES_SERVING_PLAN]:[]),
    ...(europe ? europeLocalServingHistory(latestCodePlan) : []),
    ...(retainedPlan === undefined ? [] : [retainedPlan]),
    ...(retainedPublicDtoPlan === undefined ? [] : [retainedPublicDtoPlan]),
    ...(retainedDetailFilterPlan === undefined ? [] : [retainedDetailFilterPlan]),
    ...(korea ? [KOREA_LOCAL_RETAINED_SERVING_PLAN] : []),
    ...(uae ? [UAE_LOCAL_RETAINED_SERVING_PLAN] : []),
    ...(green ? [GREEN_LOCAL_RETAINED_SERVING_PLAN] : []), ...(georgia ? [GEORGIA_LOCAL_RETAINED_SERVING_PLAN] : []),
    ...(georgiaPresentation ? [GEORGIA_PRESENTATION_RETAINED_SERVING_PLAN] : []),
    ...(georgiaUi ? [GEORGIA_UI_RETAINED_SERVING_PLAN] : []),
    ...(georgiaFilter ? [GEORGIA_FILTER_RETAINED_SERVING_PLAN] : []),
    ...(japanSharedLinks ? [JAPAN_SHARED_LINKS_RETAINED_SERVING_PLAN] : []),
    ...(recommendations ? [GEORGIA_RECOMMENDATIONS_RETAINED_SERVING_PLAN] : []),
    ...(japanDrive ? [JAPAN_DRIVE_RETAINED_SERVING_PLAN] : []),
    ...(driveCount ? [JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN] : []),
    ...(drivePageFill ? [JAPAN_DRIVE_PAGE_FILL_RETAINED_SERVING_PLAN] : []),
    ...(gallery ? [GEORGIA_GALLERY_RETAINED_SERVING_PLAN] : [])];
  need(pricingPlan.version === 1 && pricingPlan.market === 'china' && pricingPlan.minimumYear === 2014
    && [pricingPlan.runtimeSha, pricingPlan.runtimeTree, pricingPlan.retainedRuntime].every(value => SHA.test(value ?? ''))
    && servingPlans.every(plan => plan?.version === 1 && plan.market === 'china' && plan.minimumYear === 2014
      && [plan.runtimeSha, plan.runtimeTree, plan.retainedRuntime].every(value => SHA.test(value ?? ''))
      && plan.pricingRuntimeSha === pricingPlan.runtimeSha && plan.pricingRuntimeTree === pricingPlan.runtimeTree)
    && new Set(servingPlans.map(plan => plan.runtimeSha)).size === servingPlans.length, 'plans');
  return {pricingPlan, servingPlan, servingPlans,preparationPlan:managementPreparationPlan(pricingPlan,latestCodePlan)};
}

/** State selects a reviewed plan, never an unreviewed checkout revision. Both
 * old and new runtimes remain available during a resumable code publication. */
export function selectChinaDailyServingPlan(planSet, runtimeSha) {
  const matches = planSet.servingPlans.filter(plan => plan.runtimeSha === runtimeSha);
  need(matches.length === 1, 'accepted_runtime');
  return matches[0];
}
export const servingDirectoryName = (planSet, plan) => plan === planSet.servingPlan
  ? 'china-serving-runtime' : 'china-serving-runtime-' + plan.runtimeSha;

/** Two detached roots remain distinct throughout pricing and public-oracle
 * execution. A retained image is reused on the server; no Docker build here. */
export async function checkoutRuntimePlans(planSet,{root = ROOT, runnerTemp = process.env.RUNNER_TEMP, git = gitAt(root)}) {
  const {pricingPlan, servingPlan, servingPlans,preparationPlan} = planSet;
  const temporary = await fs.realpath(runnerTemp), pricingRoot = path.join(temporary, 'china-pricing-runtime');
  const servingRoots = Object.fromEntries(servingPlans.map(plan => [plan.runtimeSha, path.join(temporary, servingDirectoryName(planSet, plan))]));
  const preparationRoot = preparationPlan === pricingPlan ? pricingRoot
    : path.join(temporary,'china-runtime-' + preparationPlan.runtimeSha);
  // While the controller knows about the new image, the predecessor may
  // still be the running, accepted app. Keep its producer root distinct too.
  const preparations = servingPlans.map(plan => managementPreparationPlan(pricingPlan,plan))
    .filter(plan => plan !== pricingPlan).map(plan => [path.join(temporary,'china-runtime-' + plan.runtimeSha),plan.runtimeSha]);
  need(preparationRoot === pricingRoot || preparations.some(([directory]) => directory === preparationRoot),'preparation_checkout');
  for (const directory of [pricingRoot,...preparations.map(([directory]) => directory),...Object.values(servingRoots)]) {
    const exists = await fs.lstat(directory).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; });
    need(!exists, 'checkout_exists');
  }
  for (const revision of new Set([pricingPlan.retainedRuntime, pricingPlan.runtimeSha, ...servingPlans.map(plan => plan.runtimeSha)]))
    git(['fetch', '--no-tags', 'https://github.com/jeep-jim/AvtoCena.git', revision]);
  for (const [directory, revision] of [[pricingRoot, pricingPlan.runtimeSha],
    ...preparations,
    ...servingPlans.map(plan => [servingRoots[plan.runtimeSha], plan.runtimeSha])]) {
    git(['worktree', 'add', '--detach', directory, revision]);
    await fs.symlink(path.join(root, 'node_modules'), path.join(directory, 'node_modules'), 'dir');
  }
  return {pricingRoot,preparationRoot,servingRoot: servingRoots[servingPlan.runtimeSha],servingRoots,
    pricingRuntimeSha:pricingPlan.runtimeSha,preparationRuntimeSha:preparationPlan.runtimeSha,runtimeSha:servingPlan.runtimeSha};
}
