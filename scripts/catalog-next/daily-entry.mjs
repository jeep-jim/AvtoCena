import {newWeb,newPricing} from './china-pricing-transition.mjs';

import {retryHealthRead} from './retry-health-read.mjs';
import {readDataServingPlan} from './data-serving-plan.mjs';
import {selectManagementPreparationPlan,chinaAcceptedPreparationReference} from './management-preparation-runtime.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyFrozenSpeedBaselines} from '../verify-frozen-speed-baselines.mjs';
import {verifyServingCompatibility} from './serving-compatibility.mjs';
import {createChinaPreparationStorage,createChinaStateStorage, createChinaState, validateChinaGenerationReference, inspectChinaPublicationState} from './china-state.mjs';
import {createChinaDailyRelease,checkedChinaDailyReleaseHealth} from './daily-release.mjs';
import {runChinaDailyCycle} from './daily-controller.mjs';
import {REG_RETENTION_COLLECTION_POLICY} from './china-generation-gc.mjs';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SHA = /^[a-f0-9]{40}$/;
const DAILY_SCHEDULES = Object.freeze(['0 14 * * *', '17 0,3,6,9,12,15,18,21 * * *']);
export const CHINA_DAILY_JOB_TIMEOUT_MINUTES = 360;
const NOT_DUE_CLEANUP_JOB_MINUTES = 30, CLEANUP_FINALIZE_RESERVE_MS = 2 * 60 * 1000;
const need = (value, code) => { if (!value) throw Error('china_daily_entry_' + code); };
const safeCode = error => /^china_[a-z0-9_]{1,150}$/.test(error?.message ?? '') ? error.message : 'china_daily_entry_failed';
import {gitAt,validatedRuntimePlans,checkoutRuntimePlans,selectChinaDailyServingPlan,servingDirectoryName} from './runtime-plan-history.mjs';
export {selectChinaDailyServingPlan};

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
  const count = environment.CHINA_PREPARATION_HANDOFF ? 3 : 2;
  need(value?.total_count === count && Array.isArray(value.jobs) && value.jobs.length === count, 'deadline_jobs');
  const worker = value.jobs.find(row => row?.name === 'prepare');
  if (count === 3) need(worker?.status === 'completed' && worker.conclusion === 'success'
    && String(worker.run_id) === environment.GITHUB_RUN_ID && worker.head_sha === environment.GITHUB_SHA,'deadline_worker');
  const contracts = value.jobs.find(row => row?.name === 'contracts');
  const job = value.jobs.find(row => row?.name === 'refresh');
  need(contracts?.status === 'completed' && contracts.conclusion === 'success'
    && String(contracts.run_id) === environment.GITHUB_RUN_ID && contracts.head_sha === environment.GITHUB_SHA, 'deadline_contracts');
  need(job, 'deadline_job');
  const started = Date.parse(job.started_at);
  need(Date.parse(contracts.completed_at) <= started && (count === 2 || (Date.parse(worker.completed_at) <= started && Date.parse(contracts.completed_at) <= Date.parse(worker.started_at))), 'deadline_order');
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

export async function readChinaDailyPlans(root = ROOT) {
  let codePlan;
  try { codePlan = await readDataServingPlan(root,'china'); }
  catch (error) { if (error.code !== 'ENOENT' || error.path !== path.resolve(root,'.github/operations/catalog-next/china-code-serving-plan.json')) throw error; }
  return validatedRuntimePlans(root,codePlan);
}

export async function checkoutChinaDailyRuntimes(options={}) {
  return checkoutRuntimePlans(await readChinaDailyPlans(options.root),options);
}

/** Callable production entry. Only root-controlled dependency functions can be
 * replaced by local tests; no callback paths or source receipts come from CLI. */
export async function runChinaDailyEntry({root = ROOT, environment = process.env, capabilities = {}, log = () => {}} = {}) {
  const preparationOnly = environment.GITHUB_JOB === 'prepare';
  const defaults = {verifyInvocation: verifyChinaDailyInvocation, verifyCompatibility: verifyServingCompatibility,
    verifyServingHealth: async sha => {
      // Preparation has no host credentials. The public reader can advance
      // independently while the verified pricing checkout remains pinned.
      if (!preparationOnly)
        return checkedChinaDailyReleaseHealth(sha);
      const response = await fetch('https://avtocena.com/api/health',{
        cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
      need(response.ok,'reader_status');
      const live = (await response.json()).releaseSha;
      need(typeof live==='string' && /^[a-f0-9]{40}$/.test(live),'reader_revision');
      await checkedChinaDailyReleaseHealth(live);
    },
    verifyBaselines: verifyFrozenSpeedBaselines, runtimeGit: gitAt,
    createStorage: () => (preparationOnly ? createChinaPreparationStorage : createChinaStateStorage)({environment, retryTransientReads: true}), createRelease: createChinaDailyRelease, runCycle: runChinaDailyCycle,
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
    if (preparationPlan !== pricingPlan) await retryHealthRead(use.verifyServingHealth, preparationPlan.runtimeSha);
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
    if (!preparationOnly) await releaseFor(reference.runtimeSha);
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
    try { if (!preparationOnly) deadlineAt = await use.readDeadline({environment}); }
    catch { progress({phase: 'daily_cleanup_deadline_unavailable'}); }
    const notDueDeadlineAt = deadlineAt ? chinaNotDueCleanupDeadline(deadlineAt) : null;
    let cleanupMode = null, cleanupDeadlineAt = null;
    let handoff;
    if (environment.GITHUB_JOB === 'refresh') {
      const encoded = environment.CHINA_PREPARATION_HANDOFF;
      need(typeof encoded === 'string' && /^[A-Za-z0-9_-]{1,32768}$/.test(encoded), 'handoff_missing');
      handoff = JSON.parse(Buffer.from(encoded,'base64url').toString('utf8'));
      need(handoff?.run === environment.GITHUB_RUN_ID && handoff.revision === invocation.sourceSha
        && handoff.attempt === environment.GITHUB_RUN_ATTEMPT, 'handoff_identity');
    }
    const report = await use.runCycle({preparationOnly, liveSource:preparationOnly && environment.CHINA_LIVE_SOURCE ? JSON.parse(Buffer.from(environment.CHINA_LIVE_SOURCE,'base64url')) : undefined, publicationWaitMs: preparationOnly ? 0 : 3600000, handoff,runtimeRoot:pricingRoot,plan:preparationPlan,invocation,
      owner: {runId: environment.GITHUB_RUN_ID, attempt: environment.GITHUB_RUN_ATTEMPT, revision: invocation.sourceSha},
      runnerTemp, prepareReportPath: path.join(root, 'catalog-next-china-daily-generation-report.json'),
      trigger: invocation.event === 'schedule' ? 'schedule' : 'manual', onlyIfDue: invocation.onlyIfDue === true
        || (invocation.event === 'workflow_dispatch' && environment.GITHUB_ACTOR === 'github-actions[bot]'), storage,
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
    if (preparationOnly) {
      need(report.leaseReleased && ['not_due','needs_reconciliation','prepared'].includes(report.status), 'worker_unresolved');
      const packet = {status:report.status,run:environment.GITHUB_RUN_ID,revision:invocation.sourceSha,
        attempt:environment.GITHUB_RUN_ATTEMPT,parentAccepted:report.parentAccepted,parentIntent:report.parentIntent,
        sourceParentAccepted:report.sourceParentAccepted,preparationStamp:report.preparationStamp,
        awaitingSiteCommit:report.awaitingSiteCommit};
      if (report.status === 'prepared') {
        const p = JSON.parse(await fs.readFile(path.join(root,'catalog-next-china-daily-generation-report.json'),'utf8'));
        const {completed,published,liveCatalogWrites,encyclopediaWrites,calculatorFormulaChanges,deletions,
          sourceInput,privateGeneration} = p;
        const {sourceCursor,sourceObservedAt,sourceDescriptorSha256,supplierLatestVerified}=p.source;
        const {generationManifestSha256,runtimeSha,generationId}=p.pricing;
        packet.prepared = {completed,published,liveCatalogWrites,encyclopediaWrites,calculatorFormulaChanges,deletions,
          sourceInput,privateGeneration,runtime:{runtimeSha:p.runtime.runtimeSha},
          source:{sourceCursor,sourceObservedAt,sourceDescriptorSha256,supplierLatestVerified},
          pricing:{generationManifestSha256,runtimeSha,generationId,sourceDescriptorSha256:p.pricing.sourceDescriptorSha256}};
      }
      const encoded=Buffer.from(JSON.stringify(packet)).toString('base64url');
      need(encoded.length <= 32768,'handoff_size');
      await fs.appendFile(environment.GITHUB_OUTPUT,'state='+report.status+'\nhandoff='+encoded+'\n');
    }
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
      if(process.env.GITHUB_JOB==='prepare' && process.env.CHINA_LIVE_SOURCE){
        const live=JSON.parse(Buffer.from(process.env.CHINA_LIVE_SOURCE,'base64url'));
        if(live.invoiceWeb===newWeb || live.runtimeSha===newPricing){
          const git=gitAt(ROOT);
          git(['fetch','--no-tags','https://github.com/jeep-jim/AvtoCena.git',newPricing]);
          git(['worktree','add','--detach',path.join(process.env.RUNNER_TEMP,'china-invoice-runtime'),newPricing]);
          await fs.symlink(path.join(ROOT,'node_modules'),path.join(process.env.RUNNER_TEMP,'china-invoice-runtime','node_modules'),'dir');
        }
      }
      log({phase: 'daily_exact_runtimes_checked_out', runtimeSha: result.runtimeSha, pricingRuntimeSha: result.pricingRuntimeSha});
    } else await runChinaDailyEntry({root: ROOT, log});
  } catch (error) { log({phase: 'daily_failed', errorCode: safeCode(error), published: false}); process.exitCode = 1; }
}
