import {chinaAcceptedPreparationReference} from './management-preparation-runtime.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {types} from 'node:util';
import {createChinaState, createChinaStateStorage, inspectChinaPublicationState,
  validateChinaGenerationReference, protectedChinaGenerations} from './china-state.mjs';
import {maintainChinaGenerationGcQueue} from './china-generation-gc-queue.mjs';
import {REG_RETENTION_COLLECTION_POLICY, checkedGcProgress} from './china-generation-gc.mjs';
import {readChinaDailyPlans, selectChinaDailyServingPlan} from './daily-entry.mjs';
import {createChinaDailyRelease} from './daily-release.mjs';
import {chinaDailyStorageFailure, transientChinaDailyHeartbeatReadFailure} from './daily-failure-diagnostic.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const CHINA_RETENTION_WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/catalog-next-china-retention.yml@refs/heads/main';
export const CHINA_RETENTION_PRODUCER = '.github/workflows/catalog-next-china-daily.yml';
export const CHINA_RETENTION_REPORT = 'catalog-next-china-retention-report.json';
export const CHINA_RETENTION_JOB_MINUTES = 30;
const FINALIZE_RESERVE_MS = 120000, LEASE_MS = 900000, HEARTBEAT_MS = 30000;
const SHA = /^[a-f0-9]{40}$/, ID = /^[1-9]\d{0,19}$/;
const need = (value, code) => { if (!value) throw Error('china_retention_' + code); };
const integer = value => Number.isSafeInteger(value) && value >= 0;
const iso = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(value)
  && Number.isFinite(Date.parse(value));
const sameObservation = (a, b) => a?.found === b?.found && a?.etag === b?.etag && a?.sha256 === b?.sha256;
const own = (value, key) => {
  if (!value || typeof value !== 'object' || types.isProxy(value)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
};
const LOCAL_CODES = new Set(['arguments', 'workflow', 'event', 'producer', 'producer_metadata', 'producer_jobs', 'trusted_checkout',
  'github_auth', 'github_http', 'github_size', 'github_document', 'deadline', 'deadline_job', 'state', 'state_changed',
  'deadline_job_total', 'deadline_job_list', 'deadline_job_count', 'deadline_job_record', 'deadline_job_name',
  'deadline_job_run', 'deadline_job_source', 'deadline_job_status', 'deadline_job_conclusion',
  'deadline_job_started_at', 'deadline_job_clock',
  'lease_lost', 'storage_scope', 'privacy', 'plans', 'target_protected', 'result', 'report_write']);
const ERROR_CODES = new Map([
  ['china_state_lease_held', 'lease_busy'], ['china_state_conflict', 'conflict'],
  ['china_state_lease_not_active', 'lease_lost'], ['china_state_lease_extension', 'lease_lost'],
  ['china_state_storage_transport', 'storage_transport'], ['china_state_storage_response_incomplete', 'storage_incomplete'],
  ['china_state_write_not_committed', 'write_not_committed'], ['china_state_object_acl', 'object_acl'],
  ['china_gc_storage_transport', 'storage_transport'], ['china_gc_storage_incomplete', 'storage_incomplete'],
  ['china_gc_queue_deadline', 'deadline'], ['china_gc_deadline', 'deadline'],
  ['china_gc_delete_outcome_unknown', 'outcome_unknown'], ['china_gc_queue_task_delete_outcome_unknown', 'outcome_unknown'],
]);
export function chinaRetentionSafeError(error) {
  const message = own(error, 'message');
  if (typeof message === 'string' && message.startsWith('china_retention_')
    && LOCAL_CODES.has(message.slice('china_retention_'.length))) return message.slice('china_retention_'.length);
  return ERROR_CODES.get(message) ?? 'operation_failed';
}
const gitAt = root => args => {
  try { return execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 ** 2, timeout: 15000,
      env: {PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'}}); }
  catch { throw Error('china_retention_trusted_checkout'); }
};

async function githubJson(suffix, {environment, fetcher}) {
  need(typeof environment.GITHUB_TOKEN === 'string' && environment.GITHUB_TOKEN.length > 0, 'github_auth');
  const response = await fetcher('https://api.github.com/repos/jeep-jim/AvtoCena/' + suffix, {
    headers: {accept: 'application/vnd.github+json', authorization: 'Bearer ' + environment.GITHUB_TOKEN,
      'x-github-api-version': '2022-11-28'}, redirect: 'error', signal: AbortSignal.timeout(15000)});
  need(response.status === 200, 'github_http');
  const chunks = []; let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength; need(size <= 512 * 1024, 'github_size'); chunks.push(Buffer.from(chunk));
  }
  let value; try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Error('china_retention_github_document'); }
  return value;
}
function checkedProducer(value) {
  need(value && ID.test(String(value.id ?? '')) && Number.isSafeInteger(value.workflow_id) && value.workflow_id > 0
    && value.path === CHINA_RETENTION_PRODUCER && value.head_branch === 'main'
    && value.head_repository?.id === 1289722938 && value.head_repository?.full_name === 'jeep-jim/AvtoCena'
    && value.repository?.id === 1289722938 && value.repository?.full_name === 'jeep-jim/AvtoCena'
    && value.status === 'completed' && value.conclusion === 'success' && value.run_attempt === 1
    && ['schedule', 'push', 'workflow_dispatch'].includes(value.event) && SHA.test(value.head_sha ?? ''), 'producer');
  return Object.freeze({runId: String(value.id), attempt: '1', headSha: value.head_sha, workflowId: value.workflow_id, event: value.event});
}

/** workflow_run provides permission to inspect the existing retirement queue,
 * never executable source. Only the trusted default-branch GITHUB_SHA is run. */
export async function verifyChinaRetentionInvocation({root = ROOT, environment = process.env,
  fetcher = globalThis.fetch, git = gitAt(root), event} = {}) {
  need(environment.GITHUB_REPOSITORY === 'jeep-jim/AvtoCena' && environment.GITHUB_REPOSITORY_ID === '1289722938'
    && environment.GITHUB_REF === 'refs/heads/main' && environment.GITHUB_WORKFLOW_REF === CHINA_RETENTION_WORKFLOW
    && environment.GITHUB_JOB === 'retain' && environment.GITHUB_RUN_ATTEMPT === '1'
    && ID.test(environment.GITHUB_RUN_ID ?? '') && SHA.test(environment.GITHUB_SHA ?? ''), 'workflow');
  need(environment.GITHUB_EVENT_NAME === 'workflow_run', 'event');
  const sourceSha = git(['rev-parse', '--verify', 'HEAD']).trim();
  need(sourceSha === environment.GITHUB_SHA && git(['status', '--porcelain', '--untracked-files=no']).trim() === '', 'trusted_checkout');
  if (event === undefined) {
    const raw = await fs.readFile(environment.GITHUB_EVENT_PATH);
    need(raw.length <= 512 * 1024, 'event');
    try { event = JSON.parse(raw); } catch { throw Error('china_retention_event'); }
  }
  need(event?.action === 'completed' && event.repository?.id === 1289722938
    && event.repository?.full_name === 'jeep-jim/AvtoCena', 'event');
  const producer = checkedProducer(event.workflow_run);
  const actual = checkedProducer(await githubJson('actions/runs/' + producer.runId, {environment, fetcher}));
  need(JSON.stringify(actual) === JSON.stringify(producer), 'producer_metadata');
  return Object.freeze({version: 1, event: 'workflow_run', sourceSha, producer});
}

export async function readChinaRetentionProducerPublication(producer, {environment = process.env, fetcher = globalThis.fetch} = {}) {
  need(ID.test(producer?.runId ?? '') && producer.attempt === '1' && SHA.test(producer.headSha ?? ''), 'producer_jobs');
  const result = await githubJson('actions/runs/' + producer.runId + '/jobs?filter=latest&per_page=100', {environment, fetcher});
  need(result?.total_count === 4 && Array.isArray(result.jobs) && result.jobs.length === 4, 'producer_jobs');
  const jobs = new Map();
  for (const job of result.jobs) {
    need(job && ['contracts', 'live', 'prepare', 'refresh'].includes(job.name) && !jobs.has(job.name)
      && String(job.run_id) === producer.runId && job.run_attempt === 1
      && job.head_sha === producer.headSha && job.status === 'completed' && Array.isArray(job.steps), 'producer_jobs');
    jobs.set(job.name, job);
  }
  const prepare = jobs.get('prepare'), refresh = jobs.get('refresh');
  need(jobs.get('contracts').conclusion === 'success' && jobs.get('live').conclusion === 'success', 'producer_jobs');
  if (prepare.conclusion === 'skipped' && refresh.conclusion === 'skipped'
    && prepare.steps.length === 0 && refresh.steps.length === 0) return 'not_due';
  need(prepare.conclusion === 'success' && refresh.conclusion === 'success', 'producer_jobs');
  const stepConclusion = name => {
    const matches = refresh.steps.filter(step => step?.name === name);
    need(matches.length === 1 && matches[0].status === 'completed', 'producer_jobs');
    return matches[0].conclusion;
  };
  const publication = stepConclusion('Replace China data on the current application');
  const noPublication = stepConclusion('Report current window');
  if (publication === 'skipped' && noPublication === 'success') return 'not_due';
  need(publication === 'success' && noPublication === 'skipped', 'producer_jobs');
  return 'published';
}

export async function readChinaRetentionDeadline({environment = process.env, fetcher = globalThis.fetch, now = Date.now} = {}) {
  need(ID.test(environment.GITHUB_RUN_ID ?? '') && SHA.test(environment.GITHUB_SHA ?? ''), 'arguments');
  const value = await githubJson('actions/runs/' + environment.GITHUB_RUN_ID + '/jobs?filter=latest&per_page=100', {environment, fetcher});
  // Keep every admission predicate and the native job-start deadline intact.
  // Only fixed categories are exported: raw metadata/error text is not evidence
  // safe for this report. A later failure must identify the rejected predicate
  // instead of losing it behind the historical aggregate deadline_job code.
  need(value?.total_count === 1, 'deadline_job_total');
  need(Array.isArray(value.jobs), 'deadline_job_list');
  need(value.jobs.length === 1, 'deadline_job_count');
  need(value.jobs[0] && typeof value.jobs[0] === 'object', 'deadline_job_record');
  const job = value.jobs[0], started = Date.parse(job.started_at), clock = now();
  need(job.name === 'retain', 'deadline_job_name');
  need(String(job.run_id) === environment.GITHUB_RUN_ID, 'deadline_job_run');
  need(job.head_sha === environment.GITHUB_SHA, 'deadline_job_source');
  need(job.status === 'in_progress', 'deadline_job_status');
  need(job.conclusion === null, 'deadline_job_conclusion');
  need(Number.isFinite(started), 'deadline_job_started_at');
  need(started <= clock, 'deadline_job_clock');
  const deadline = started + CHINA_RETENTION_JOB_MINUTES * 60000 - FINALIZE_RESERVE_MS;
  need(clock < deadline, 'deadline');
  return new Date(deadline).toISOString();
}

/** This capability cannot reserve, commit, abandon or rewrite accepted/intent. */
export function chinaRetentionLeaseOnlyStorage(storage) {
  need(storage && ['assertPrivateBucket', 'read', 'compareAndSwap'].every(key => typeof storage[key] === 'function'), 'arguments');
  return Object.freeze({assertPrivateBucket: () => storage.assertPrivateBucket(),
    read(name) { need(['accepted', 'intent', 'lease'].includes(name), 'storage_scope'); return storage.read(name); },
    compareAndSwap(name, previous, value) {
      need(name === 'lease', 'storage_scope'); return storage.compareAndSwap(name, previous, value);
    }});
}
function checkedCurrent(view, plans) {
  need(inspectChinaPublicationState(view).status === 'resolved' && !view.accepted.value.pending
    && view.intent.value.status === 'committed', 'state');
  const current = validateChinaGenerationReference(view.accepted.value.current, {requireAccepted: true});
  if (view.accepted.value.rollback) validateChinaGenerationReference(view.accepted.value.rollback, {requireAccepted: true});
  const servingPlan = selectChinaDailyServingPlan(plans, current.runtimeSha);
  need(chinaAcceptedPreparationReference(current,plans.pricingPlan)
    && servingPlan.pricingRuntimeSha === plans.pricingPlan.runtimeSha,'plans');
  return {current, servingPlan};
}
export function summarizeChinaRetention(value) {
  need(value?.version === 1 && value.kind === 'china-generation-gc-queue-report-v1' && value.market === 'china'
    && value.mode === 'drain' && typeof value.completed === 'boolean'
    && ['complete', 'paused', 'needs_reconciliation', 'deadline'].includes(value.status)
    && (value.pending === null || integer(value.pending))
    && value.otherMarketWrites === 0 && value.encyclopediaWrites === 0 && value.liveCatalogWrites === 0, 'result');
  need(value.completed ? value.status === 'complete' && value.pending === 0 : value.status !== 'complete', 'result');
  const result = {completed: value.completed, status: value.status, pending: value.pending};
  for (const key of ['enqueued', 'collected', 'pruned', 'deletedObjects', 'deletedBytes', 'alreadyAbsentObjects',
    'hostCleanupsCompleted', 'retiredContainers', 'filesDeleted', 'freedBytes']) {
    need(integer(value[key]), 'result'); result[key] = value[key];
  }
  if (value.errorCode !== undefined) result.errorCode = chinaRetentionSafeError({message: value.errorCode});
  if (value.stage !== undefined) {
    need(['authority', 'queue', 'host_retirement', 'collection_admission', 'collection', 'queue_checkpoint', 'prune', 'complete'].includes(value.stage), 'result');
    result.stage = value.stage;
  }
  if (value.collectionProgress !== undefined) result.collectionProgress = checkedGcProgress(value.collectionProgress);
  return result;
}
const heartbeat = (fn, interval) => { const timer = setInterval(fn, interval); timer.unref?.(); return () => clearInterval(timer); };

/** Separate post-acceptance maintenance. No source/pricing/build/reserve/activate
 * callback is exposed; all deletions remain inside the existing exact GC engine. */
export async function runChinaRetentionEntry({root = ROOT, environment = process.env, capabilities = {},
  now = () => new Date().toISOString(), scheduleHeartbeat = heartbeat, fetcher = globalThis.fetch} = {}) {
  const defaults = {verifyInvocation: verifyChinaRetentionInvocation, readDeadline: readChinaRetentionDeadline,
    readProducerPublication: readChinaRetentionProducerPublication,
    readPlans: readChinaDailyPlans,
    createStorage: args => createChinaStateStorage({...args, retryTransientReads: true}),
    collectQueue: maintainChinaGenerationGcQueue,
    createRetireHost: args => createChinaDailyRelease({...args, servingRoot: args.root}).retireHost,
    writeReport: report => fs.writeFile(path.join(root, CHINA_RETENTION_REPORT), JSON.stringify(report, null, 2) + '\n', {mode: 0o600})};
  need(capabilities && Object.keys(capabilities).every(key => Object.hasOwn(defaults, key) && typeof capabilities[key] === 'function')
    && typeof now === 'function' && typeof scheduleHeartbeat === 'function' && typeof fetcher === 'function', 'arguments');
  const use = {...defaults, ...capabilities};
  const report = {version: 1, kind: 'china-retention-cycle-v1', market: 'china', completed: false, status: 'starting',
    supplierRequests: 0, sourcePreparations: 0, applicationBuilds: 0, publicationReservations: 0,
    acceptedStateWrites: 0, intentStateWrites: 0, leaseAcquired: false, leaseReleased: false};
  let state, lease, expected, plans, invocation, stopHeartbeat, authorityFailure, deadlineAt, attemptedAcquire = false;
  let heartbeatPending = false, queue = Promise.resolve();
  const nonce = randomBytes(16).toString('hex');
  const at = () => { const value = now(); need(iso(value), 'arguments'); return value; };
  const serial = work => { const result = queue.then(work); queue = result.catch(() => {}); return result; };
  const pair = async () => { const [accepted, intent] = await Promise.all([state.read('accepted'), state.read('intent')]); return {accepted, intent}; };
  function failure(error, phase) {
    const result = {phase, reason: chinaRetentionSafeError(error)};
    const storage = chinaDailyStorageFailure(error); if (storage) result.stateStorageFailure = storage;
    return result;
  }
  async function verifyLease({background = false} = {}) {
    if (authorityFailure) throw authorityFailure;
    let observed;
    try { observed = await state.read('lease'); }
    catch (error) {
      const evidence = background ? transientChinaDailyHeartbeatReadFailure(error) : null;
      if (!evidence) throw error;
      report.heartbeatReadUncertainty = {observations: Math.min(Number.MAX_SAFE_INTEGER,
        (report.heartbeatReadUncertainty?.observations ?? 0) + 1), lastFailure: evidence};
      return; // No authority is granted; every foreground fence reads again.
    }
    const clock = Date.parse(at());
    need(lease && sameObservation(observed, lease) && observed.value.status === 'held' && Date.parse(observed.value.expiresAt) > clock, 'lease_lost');
    if (Date.parse(lease.value.expiresAt) - clock <= LEASE_MS / 2)
      lease = await state.renewLease({lease, expiresAt: new Date(clock + LEASE_MS).toISOString()});
  }
  const readState = () => serial(async () => {
    need(Date.parse(at()) < Date.parse(deadlineAt), 'deadline'); await verifyLease();
    const view = await pair();
    need(expected && sameObservation(view.accepted, expected.accepted) && sameObservation(view.intent, expected.intent), 'state_changed');
    checkedCurrent(view, plans);
    return view;
  });
  const assertAuthority = async () => { await readState(); };
  try {
    report.startedAt = at();
    invocation = await use.verifyInvocation({root, environment, fetcher});
    need(invocation?.version === 1 && invocation.event === 'workflow_run' && SHA.test(invocation.sourceSha ?? '')
      && ID.test(invocation.producer?.runId ?? '') && invocation.producer.attempt === '1'
      && SHA.test(invocation.producer.headSha ?? '') && ID.test(environment.GITHUB_RUN_ID ?? '')
      && environment.GITHUB_RUN_ATTEMPT === '1', 'arguments');
    report.controllerSha = invocation.sourceSha; report.producer = invocation.producer;
    deadlineAt = await use.readDeadline({environment, fetcher, now: () => Date.parse(at())});
    need(iso(deadlineAt) && Date.parse(deadlineAt) > Date.parse(at())
      && Date.parse(deadlineAt) - Date.parse(at()) <= CHINA_RETENTION_JOB_MINUTES * 60000 - FINALIZE_RESERVE_MS, 'deadline');
    report.deadlineAt = deadlineAt;
    const publication = await use.readProducerPublication(invocation.producer, {environment, fetcher});
    need(publication === 'published' || publication === 'not_due', 'producer_jobs');
    report.producerPublication = publication;
    if (publication === 'not_due') {
      report.completed = true; report.status = 'no_publication'; return report;
    }
    plans = await use.readPlans(root);
    const storage = chinaRetentionLeaseOnlyStorage(await use.createStorage({environment, fetcher}));
    need((await storage.assertPrivateBucket())?.verified === true, 'privacy');
    state = createChinaState({storage, now: at});
    const previous = await state.read('lease'), clock = Date.parse(at());
    if (previous.value?.status === 'held' && Date.parse(previous.value.expiresAt) > clock) {
      report.status = 'lease_busy'; return report;
    }
    attemptedAcquire = true;
    lease = await state.acquireLease({previous, owner: {runId: environment.GITHUB_RUN_ID, attempt: '1', revision: invocation.sourceSha},
      nonce, expiresAt: new Date(clock + LEASE_MS).toISOString()});
    report.leaseAcquired = true;
    stopHeartbeat = scheduleHeartbeat(() => {
      if (heartbeatPending || authorityFailure) return;
      heartbeatPending = true;
      void serial(() => verifyLease({background: true})).catch(error => {
        authorityFailure ??= error; report.authorityFailure ??= failure(error, 'heartbeat');
      }).finally(() => { heartbeatPending = false; });
    }, HEARTBEAT_MS);
    need(typeof stopHeartbeat === 'function', 'arguments');
    expected = await pair();
    const {current, servingPlan} = checkedCurrent(expected, plans);
    await assertAuthority();
    report.acceptedGenerationId = current.generationId; report.currentRuntimeSha = current.runtimeSha;
    report.acceptedRevision = expected.accepted.value.revision;
    // A newer publication, a no-op catch-up or a lease-busy producer is not an
    // instruction to clean a different publication. The existing catch-up stays.
    const producerOwns = owner => owner?.runId === invocation.producer.runId && owner.attempt === invocation.producer.attempt
      && owner.revision === invocation.producer.headSha;
    if (!producerOwns(current.owner) || !producerOwns(expected.intent.value.owner)
      || expected.intent.value.transition === 'code-update') {
      report.completed = true; report.status = 'superseded'; return report;
    }
    const retireHost = use.createRetireHost({root, runnerTemp: environment.RUNNER_TEMP, environment,
      controllerSha: invocation.sourceSha, pricingPlan: plans.pricingPlan, servingPlan});
    need(typeof retireHost === 'function', 'arguments');
    const result = await use.collectQueue({mode: 'drain', deadlineAt, readState, assertAuthority, environment, fetcher, now: at,
      collectionPolicy: REG_RETENTION_COLLECTION_POLICY,
      beforeCollect: async args => {
        await args.assertAuthority(); const view = await readState();
        need(!protectedChinaGenerations(view).references.some(reference => reference.generationId === args.task.reference.generationId), 'target_protected');
        return retireHost(args);
      }});
    report.retention = summarizeChinaRetention(result);
    await assertAuthority();
    report.completed = report.retention.completed; report.status = report.retention.status;
    if (report.retention.errorCode) report.errorCode = report.retention.errorCode;
  } catch (error) {
    report.completed = false; report.errorCode = chinaRetentionSafeError(error);
    report.failure = failure(error, 'maintenance');
    report.status = report.errorCode === 'deadline' ? 'deadline' : report.errorCode === 'outcome_unknown' ? 'needs_reconciliation' : 'paused';
  } finally {
    stopHeartbeat?.(); await queue;
    if (state && attemptedAcquire) {
      try {
        if (!lease) {
          const observed = await state.read('lease');
          if (observed.value?.status === 'held' && observed.value.nonce === nonce
            && observed.value.owner?.runId === environment.GITHUB_RUN_ID && observed.value.owner?.attempt === '1'
            && observed.value.owner?.revision === invocation.sourceSha) {
            lease = observed; report.leaseAcquired = true;
          }
        }
        if (lease) { await state.releaseLease({lease}); report.leaseReleased = true; }
        else report.leaseReleasePending = true;
      } catch (error) { report.leaseReleasePending = true; report.leaseReleaseFailure = failure(error, 'lease-release'); }
    }
    if (report.leaseReleasePending) { report.completed = false; report.status = 'needs_reconciliation'; }
    report.finishedAt = at();
    try { await use.writeReport(report); }
    catch { report.completed = false; report.status = 'paused'; report.errorCode = 'report_write'; }
  }
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3 && ['--verify', '--run'].includes(process.argv[2]), 'arguments');
    if (process.argv[2] === '--verify') console.log(JSON.stringify(await verifyChinaRetentionInvocation()));
    else {
      const report = await runChinaRetentionEntry(); console.log(JSON.stringify(report));
      if (!report.completed && report.status !== 'lease_busy') process.exitCode = 1;
    }
  } catch (error) {
    console.error(JSON.stringify({version: 1, kind: 'china-retention-cycle-v1', completed: false, errorCode: chinaRetentionSafeError(error)}));
    process.exitCode = 1;
  }
}
