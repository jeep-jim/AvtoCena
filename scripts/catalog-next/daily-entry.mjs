import {readDataServingPlan} from './data-serving-plan.mjs';
import {managementPreparationPlan,selectManagementPreparationPlan,chinaAcceptedPreparationReference} from './management-preparation-runtime.mjs';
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
import {verifyFrozenSpeedBaselines} from '../verify-frozen-speed-baselines.mjs';
import {verifyServingCompatibility} from './serving-compatibility.mjs';
import {createChinaStateStorage, createChinaState, validateChinaGenerationReference, inspectChinaPublicationState} from './china-state.mjs';
import {createChinaDailyRelease,checkedChinaDailyReleaseHealth} from './daily-release.mjs';
import {runChinaDailyCycle} from './daily-controller.mjs';
import {REG_RETENTION_COLLECTION_POLICY} from './china-generation-gc.mjs';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {isJapanChassisPublicDtoProfile, JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF}
  from './japan-chassis-public-dto-code-scope.mjs';
import {isJapanChassisFixtureCompatibilityProfile, JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF}
  from './japan-chassis-fixture-compatibility-code-scope.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SHA = /^[a-f0-9]{40}$/;
const DAILY_SCHEDULES = Object.freeze(['0 14 * * *', '17 0,3,6,9,12,15,18,21 * * *']);
export const CHINA_DAILY_JOB_TIMEOUT_MINUTES = 360;
const NOT_DUE_CLEANUP_JOB_MINUTES = 30, CLEANUP_FINALIZE_RESERVE_MS = 2 * 60 * 1000;
// Exact production plan from accepted release94 / daily23 controller
// b38fc96138e2465db99f25ab0da52cabc834ed1d.
// Keep its original source, pricing and predecessor bindings byte-for-byte.
const RETAINED_SERVING_PLAN_SHA256 = 'a57334e073447ba9cafd69fbf42f871db6724a5fafbfa20096f1991a2e34a76a';
const need = (value, code) => { if (!value) throw Error('china_daily_entry_' + code); };
const safeCode = error => /^china_[a-z0-9_]{1,150}$/.test(error?.message ?? '') ? error.message : 'china_daily_entry_failed';
const gitAt = root => args => {
  try { return execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 ** 2,
      env: {PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'}}); }
  catch { throw Error('china_daily_entry_git_failed'); }
};

/** Real schedule/dispatch/marker verification. No marker synthesis, event-file edits,
 * or replacement of GITHUB_SHA by a pricing/serving revision. */
export async function verifyChinaDailyInvocation({root = ROOT, environment = process.env, git = gitAt(root), event}) {
  need(environment.GITHUB_REPOSITORY === 'jeep-jim/AvtoCena' && environment.GITHUB_REPOSITORY_ID === '1289722938'
    && environment.GITHUB_REF === 'refs/heads/main'
    && environment.GITHUB_WORKFLOW_REF === 'jeep-jim/AvtoCena/.github/workflows/catalog-next-china-daily.yml@refs/heads/main', 'workflow');
  need(environment.GITHUB_RUN_ATTEMPT === '1', 'attempt');
  need(SHA.test(environment.GITHUB_SHA ?? '') && /^[1-9]\d{0,19}$/.test(environment.GITHUB_RUN_ID ?? '')
    && ['workflow_dispatch', 'schedule', 'push'].includes(environment.GITHUB_EVENT_NAME), 'event');
  const sourceSha = git(['rev-parse', '--verify', 'HEAD']).trim();
  need(sourceSha === environment.GITHUB_SHA, 'controller_identity');
  git(['diff', '--quiet', '--no-ext-diff', '--no-textconv', 'HEAD', '--']);
  if (environment.GITHUB_EVENT_NAME === 'push') {
    const markerPath = '.github/market-runs/catalog-next-china-daily.json';
    let marker;
    try { marker = JSON.parse(git(['show', sourceSha + ':' + markerPath])); }
    catch { throw Error('china_daily_entry_marker'); }
    need(['refresh-china-generation', 'catch-up-china-generation'].includes(marker?.operation), 'operation');
    const invocation = verifyReadonlyInvocation({root, env: environment, markerPath, operation: marker.operation});
    return Object.freeze({...invocation, ...(marker.operation === 'catch-up-china-generation' ? {onlyIfDue: true} : {})});
  }
  if (event === undefined) {
    try { event = JSON.parse(await fs.readFile(environment.GITHUB_EVENT_PATH, 'utf8')); }
    catch { throw Error('china_daily_entry_event_file'); }
  }
  if (environment.GITHUB_EVENT_NAME === 'workflow_dispatch') need(environment.EXPECTED_CONTROLLER_SHA === sourceSha
    && event?.inputs?.controller_sha === sourceSha, 'manual_revision');
  else need(DAILY_SCHEDULES.includes(event?.schedule), 'schedule');
  return Object.freeze({version: 1, event: environment.GITHUB_EVENT_NAME, sourceSha,
    approvedSourceSha: sourceSha, markerPath: null});
}

/** The job's actual start comes from its authenticated GitHub attempt, not the
 * later start of this script. Metadata failure defers cleanup, never refresh. */
export async function readChinaDailyDeadline({environment = process.env, fetcher = fetch, now = Date.now} = {}) {
  need(/^[1-9]\d{0,19}$/.test(environment.GITHUB_RUN_ID ?? '') && /^[1-9]\d{0,5}$/.test(environment.GITHUB_RUN_ATTEMPT ?? '')
    && SHA.test(environment.GITHUB_SHA ?? '') && environment.GITHUB_JOB === 'refresh'
    && typeof environment.GITHUB_TOKEN === 'string' && environment.GITHUB_TOKEN.length > 0, 'deadline_identity');
  const url = `https://api.github.com/repos/jeep-jim/AvtoCena/actions/runs/${environment.GITHUB_RUN_ID}/attempts/${environment.GITHUB_RUN_ATTEMPT}/jobs?per_page=100`;
  let response;
  try { response = await fetcher(url, {headers: {Accept: 'application/vnd.github+json',
    Authorization: 'Bearer ' + environment.GITHUB_TOKEN, 'X-GitHub-Api-Version': '2022-11-28'},
    redirect: 'error', signal: AbortSignal.timeout(15000)}); }
  catch { throw Error('china_daily_entry_deadline_transport'); }
  need(response.ok, 'deadline_status');
  const parts = []; let size = 0;
  for await (const part of response.body ?? []) { size += part.byteLength; need(size <= 512 * 1024, 'deadline_size'); parts.push(Buffer.from(part)); }
  let value; try { value = JSON.parse(Buffer.concat(parts).toString()); } catch { throw Error('china_daily_entry_deadline_json'); }
  need(value?.total_count === 2 && Array.isArray(value.jobs) && value.jobs.length === 2, 'deadline_jobs');
  const contracts = value.jobs.find(row => row?.name === 'contracts');
  const job = value.jobs.find(row => row?.name === 'refresh');
  need(contracts?.status === 'completed' && contracts.conclusion === 'success'
    && String(contracts.run_id) === environment.GITHUB_RUN_ID && contracts.head_sha === environment.GITHUB_SHA, 'deadline_contracts');
  need(job, 'deadline_job');
  const started = Date.parse(job.started_at);
  need(Date.parse(contracts.completed_at) <= started, 'deadline_order');
  need(job.name === 'refresh' && String(job.run_id) === environment.GITHUB_RUN_ID && job.head_sha === environment.GITHUB_SHA
    && job.status === 'in_progress' && job.conclusion === null && Number.isFinite(started) && started <= now(), 'deadline_job');
  return new Date(started + CHINA_DAILY_JOB_TIMEOUT_MINUTES * 60000).toISOString();
}

/** A fresh-source check only starts cleanup work within the same 30-minute
 * window as the dedicated retention job, leaving two minutes for finalization.
 * Derive it from the authenticated job start, never from this script's start.
 * Existing in-flight operations still reconcile their outcome normally. */
export function chinaNotDueCleanupDeadline(jobDeadlineAt) {
  need(typeof jobDeadlineAt === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(jobDeadlineAt)
    && Number.isFinite(Date.parse(jobDeadlineAt)), 'cleanup_deadline');
  const started = Date.parse(jobDeadlineAt) - CHINA_DAILY_JOB_TIMEOUT_MINUTES * 60000;
  return new Date(started + NOT_DUE_CLEANUP_JOB_MINUTES * 60000 - CLEANUP_FINALIZE_RESERVE_MS).toISOString();
}

// Exact A5 code-serving-plan bytes for the accepted public DTO predecessor.
const RETAINED_PUBLIC_DTO_SERVING_PLAN_SHA256 = '6b9a848aec11209688f363ccb7a03f873b539ff5d320375e1418299ce9560fc5';

// Exact accepted release97 code-plan bytes; keep its historical source/pricing/predecessor identity.
const RETAINED_DETAIL_FILTER_SERVING_PLAN_SHA256 = 'b806e2b9289e2a7b4b69e8aa6e28f17d7cacf8ff30e10cf3b489cfc519c29d19';

export async function readChinaDailyPlans(root = ROOT) {
  const [pricingPlan, servingPlan] = await Promise.all(['china-plan.json', 'china-serving-plan.json'].map(async name =>
    JSON.parse(await fs.readFile(path.join(root, '.github/operations/catalog-next', name), 'utf8'))));
  let codePlan;
  try { codePlan = await readDataServingPlan(root,'china'); }
  catch (error) { if (error.code !== 'ENOENT' || error.path !== path.resolve(root,'.github/operations/catalog-next/china-code-serving-plan.json')) throw error; }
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
  const servingPlans = [servingPlan, ...(codePlan === undefined ? [] : [codePlan]),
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
const servingDirectoryName = (planSet, plan) => plan === planSet.servingPlan
  ? 'china-serving-runtime' : 'china-serving-runtime-' + plan.runtimeSha;

/** Two detached roots remain distinct throughout pricing and public-oracle
 * execution. A retained image is reused on the server; no Docker build here. */
export async function checkoutChinaDailyRuntimes({root = ROOT, runnerTemp = process.env.RUNNER_TEMP, git = gitAt(root)}) {
  const planSet = await readChinaDailyPlans(root), {pricingPlan, servingPlan, servingPlans,preparationPlan} = planSet;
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

/** Callable production entry. Only root-controlled dependency functions can be
 * replaced by local tests; no callback paths or source receipts come from CLI. */
export async function runChinaDailyEntry({root = ROOT, environment = process.env, capabilities = {}, log = () => {}} = {}) {
  const defaults = {verifyInvocation: verifyChinaDailyInvocation, verifyCompatibility: verifyServingCompatibility,
    verifyServingHealth: checkedChinaDailyReleaseHealth,
    verifyBaselines: verifyFrozenSpeedBaselines, runtimeGit: gitAt,
    createStorage: () => createChinaStateStorage({environment, retryTransientReads: true}), createRelease: createChinaDailyRelease, runCycle: runChinaDailyCycle,
    readDeadline: readChinaDailyDeadline,
    collectRetired: args => import('./china-generation-gc-queue.mjs').then(module => module.maintainChinaGenerationGcQueue(args))};
  need(capabilities && Object.keys(capabilities).every(key => Object.hasOwn(defaults, key) && typeof capabilities[key] === 'function'), 'capabilities');
  const use = {...defaults, ...capabilities};
  const reportPath = path.join(root, 'catalog-next-china-daily-report.json');
  try {
    const invocation = await use.verifyInvocation({root, environment});
    use.verifyBaselines(root);
    need(environment.JSON_STORAGE_DRIVER === 'object', 'storage_driver');
    const planSet = await readChinaDailyPlans(root), {pricingPlan} = planSet;
    const runnerTemp = await fs.realpath(environment.RUNNER_TEMP);
    const storage = use.createStorage();
    need((await storage.assertPrivateBucket())?.verified === true, 'state_privacy');
    const state = createChinaState({storage}), accepted = await state.read('accepted');
    need(accepted.found && accepted.value.current, 'accepted_source_required');
    const reference = validateChinaGenerationReference(accepted.value.current, {requireAccepted: true});
    const acceptedServingPlan = selectChinaDailyServingPlan(planSet,reference.runtimeSha);
    need(chinaAcceptedPreparationReference(reference,pricingPlan),'accepted_runtime');
    const preparationPlan = selectManagementPreparationPlan(pricingPlan,acceptedServingPlan,reference.runtimeSha);
    if (preparationPlan !== pricingPlan) await use.verifyServingHealth(preparationPlan.runtimeSha);
    const pricingRoot = await fs.realpath(path.join(runnerTemp,preparationPlan === pricingPlan
      ? 'china-pricing-runtime' : 'china-runtime-' + preparationPlan.runtimeSha));
    const pricingGit = use.runtimeGit(pricingRoot);
    need(pricingGit(['rev-parse','HEAD']).trim() === preparationPlan.runtimeSha
      && pricingGit(['rev-parse','HEAD^{tree}']).trim() === preparationPlan.runtimeTree,'pricing_checkout');
    pricingGit(['diff','--quiet','--no-ext-diff','HEAD','--']);
    const progress = value => {
      if (typeof value?.phase !== 'string' || !/^[a-z0-9_:-]{1,120}$/.test(value.phase)) return;
      const record = {phase: value.phase, market: 'china'};
      for (const name of ['rows', 'sourceRows', 'parts', 'totalParts', 'bytes', 'storedBytes'])
        if (Number.isSafeInteger(value[name]) && value[name] >= 0) record[name] = value[name];
      if (/^release_upload_(?:ready|sending|receiving|verifying|complete|failed)$/.test(value.phase)) {
        const {file, sentBytes, receivedBytes, expectedBytes, elapsedMs} = value;
        if (['GENERATION.json', 'details.sqlite', 'query.sqlite', 'FILTER_SEMANTICS.json', 'FX_RECEIPT.json',
          'RECONCILIATION.json', 'DISPOSITIONS.ndjson', 'image.tar', 'image-receipt.json',
          'regcloud-performance-gate.py', 'accepted-speed-baseline.json', 'acceptance.json'].includes(file)) record.file = file;
        for (const [name, count] of Object.entries({sentBytes, receivedBytes, expectedBytes, elapsedMs}))
          if (Number.isSafeInteger(count) && count >= 0) record[name] = count;
      }
      log(record);
    };
    const releases = new Map();
    async function releaseFor(runtimeSha) {
      if (releases.has(runtimeSha)) return releases.get(runtimeSha);
      const servingPlan = selectChinaDailyServingPlan(planSet, runtimeSha);
      const servingRoot = await fs.realpath(path.join(runnerTemp, servingDirectoryName(planSet, servingPlan)));
      need(pricingRoot !== servingRoot, 'separate_runtime_roots');
      await use.verifyCompatibility({runtimeRoot: servingRoot, servingPlan, pricingPlan});
      const release = use.createRelease({root,servingRoot,pricingPlan,servingPlan,
        preparationPlan:selectManagementPreparationPlan(pricingPlan,servingPlan,runtimeSha),controllerSha:invocation.sourceSha,
        runnerTemp, environment, onProgress: progress});
      need(['stageRelease', 'recoverRelease', 'retireHost', 'retireTerminalAppImage'].every(key => typeof release?.[key] === 'function'), 'retirement_hook');
      releases.set(runtimeSha, release); return release;
    }
    await releaseFor(reference.runtimeSha);
    const release = {
      async stageRelease(args) {
        const retained = validateChinaGenerationReference(args.previous?.value?.current, {requireAccepted: true});
        return (await releaseFor(retained.runtimeSha)).stageRelease(args);
      },
      async recoverRelease(args) {
        const candidate = validateChinaGenerationReference(args.intent?.value?.candidate);
        return (await releaseFor(candidate.runtimeSha)).recoverRelease(args);
      },
      async retireHost(args) {
        need(typeof args?.readState === 'function' && typeof args?.assertAuthority === 'function', 'retirement_authority');
        await args.assertAuthority();
        const current = await args.readState();
        await args.assertAuthority();
        need(inspectChinaPublicationState(current).status === 'resolved', 'retirement_state');
        const retained = validateChinaGenerationReference(current.accepted.value?.current, {requireAccepted: true});
        need(chinaAcceptedPreparationReference(retained,pricingPlan),'accepted_runtime');
        const adapter = await releaseFor(retained.runtimeSha);
        await args.assertAuthority();
        // Historical permission stays intact; only the host adapter is selected
        // from the fresh protected state, never from an obsolete serving plan.
        return adapter.retireHost(args);
      },
      async retireTerminalAppImage(args) {
        need(typeof args?.readState === 'function' && typeof args?.assertAuthority === 'function', 'app_image_cleanup_authority');
        await args.assertAuthority();
        const current = await args.readState();
        await args.assertAuthority();
        need(inspectChinaPublicationState(current).status === 'resolved', 'app_image_cleanup_state');
        const retained = validateChinaGenerationReference(current.accepted.value?.current, {requireAccepted: true});
        need(chinaAcceptedPreparationReference(retained,pricingPlan),'accepted_runtime');
        const adapter = await releaseFor(retained.runtimeSha);
        await args.assertAuthority();
        // The current reviewed adapter receives the original terminal witness;
        // an obsolete or rolled-back image never selects a new runtime checkout.
        return adapter.retireTerminalAppImage(args);
      },
    };
    let deadlineAt = null;
    try { deadlineAt = await use.readDeadline({environment}); }
    catch { progress({phase: 'daily_cleanup_deadline_unavailable'}); }
    const notDueDeadlineAt = deadlineAt ? chinaNotDueCleanupDeadline(deadlineAt) : null;
    let cleanupMode = null, cleanupDeadlineAt = null;
    const report = await use.runCycle({runtimeRoot:pricingRoot,plan:preparationPlan,invocation,
      owner: {runId: environment.GITHUB_RUN_ID, attempt: environment.GITHUB_RUN_ATTEMPT, revision: invocation.sourceSha},
      runnerTemp, prepareReportPath: path.join(root, 'catalog-next-china-daily-generation-report.json'),
      trigger: invocation.event === 'schedule' ? 'schedule' : 'manual', onlyIfDue: invocation.onlyIfDue === true, storage,
      stageRelease: release.stageRelease, recoverRelease: release.recoverRelease, retirePreviousHost: release.retireHost,
      retireTerminalAppImage: release.retireTerminalAppImage, onProgress: progress,
      resumeCleanup: ({readState, assertAuthority}) => {
        cleanupMode = 'enqueue-only';
        return use.collectRetired({mode: 'enqueue-only', readState, assertAuthority, environment, onProgress: progress});
      },
      afterAccepted: ({previousAccepted, accepted, intent, readState, assertAuthority, cleanupReason}) => {
        // A completed or recovered publication remembers its exact retirement
        // witness, then releases the publication queue. Only a fresh-source
        // catch-up drains the resumable queue within its existing 28-minute
        // window; old object deletion must not consume the six-hour refresh.
        const drain = cleanupReason === 'not_due';
        cleanupMode = drain ? 'drain' : 'enqueue-only';
        cleanupDeadlineAt = drain ? notDueDeadlineAt : null;
        if (drain && !cleanupDeadlineAt) {
          cleanupMode = 'deferred';
          return {market: 'china', completed: false, status: 'deferred', errorCode: 'china_daily_cleanup_deadline_unavailable'};
        }
        return use.collectRetired({mode: cleanupMode,
          ...(drain ? {deadlineAt: cleanupDeadlineAt, beforeCollect: release.retireHost,
            collectionPolicy: REG_RETENTION_COLLECTION_POLICY} : {}), previousAccepted,
          acceptedPublication: {accepted, intent}, readState, assertAuthority, environment,
          onProgress: progress});
      }});
    report.cleanupMode = cleanupMode;
    report.cleanupDeadlineAt = cleanupDeadlineAt;
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', {mode: 0o600}); log(report); return report;
  } catch (error) {
    const report = error?.report?.kind === 'china-daily-cycle-v1' ? error.report : {version: 1, kind: 'china-daily-cycle-v1',
      market: 'china', completed: false, published: false, status: 'failed', errorCode: safeCode(error),
      applicationBuilds: 0, encyclopediaWrites: 0, otherMarketWrites: 0, deletions: 0};
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', {mode: 0o600}); log(report);
    const failure = Error(safeCode(error)); failure.report = report; throw failure;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const log = value => process.stdout.write(JSON.stringify(value) + '\n');
  try {
    need(process.argv.length === 3 && ['--checkout', '--run'].includes(process.argv[2]), 'arguments');
    if (process.argv[2] === '--checkout') {
      await verifyChinaDailyInvocation({root: ROOT});
      const result = await checkoutChinaDailyRuntimes({root: ROOT});
      log({phase: 'daily_exact_runtimes_checked_out', runtimeSha: result.runtimeSha, pricingRuntimeSha: result.pricingRuntimeSha});
    } else await runChinaDailyEntry({root: ROOT, log});
  } catch (error) { log({phase: 'daily_failed', errorCode: safeCode(error), published: false}); process.exitCode = 1; }
}
