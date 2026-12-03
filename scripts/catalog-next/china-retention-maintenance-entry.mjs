import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {types} from 'node:util';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createChinaState, createChinaStateStorage, inspectChinaPublicationState,
  validateChinaGenerationReference, protectedChinaGenerations} from './china-state.mjs';
import {readChinaDailyPlans, selectChinaDailyServingPlan} from './daily-entry.mjs';
import {createChinaDailyRelease} from './daily-release.mjs';
import {maintainChinaGenerationGcQueue} from './china-generation-gc-queue.mjs';
import {REG_RETENTION_COLLECTION_POLICY} from './china-generation-gc.mjs';
import {readChinaRetentionDeadline, chinaRetentionLeaseOnlyStorage, summarizeChinaRetention,
  chinaRetentionSafeError} from './china-retention-entry.mjs';
import {chinaDailyStorageFailure, transientChinaDailyHeartbeatReadFailure} from './daily-failure-diagnostic.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const CHINA_RETENTION_MAINTENANCE = Object.freeze({
  workflow: 'jeep-jim/AvtoCena/.github/workflows/catalog-next-china-retention-maintenance.yml@refs/heads/main',
  marker: '.github/market-runs/catalog-next-china-retention-maintenance.json',
  operation: 'maintain-exact-accepted-china-retention',
  report: 'catalog-next-china-retention-maintenance-report.json',
});
// This reviewed target is accepted release98, not a runtime allowlist. A later
// release needs a new explicit reviewed binding; no CLI or marker can supply it.
export const CHINA_RETENTION_MAINTENANCE_TARGET = Object.freeze({
  runtimeSha: 'e0d734068d3a9f9a4226f37274ad9b559e5f0d64',
  runtimeTree: '105a853720cf186816b3a8704401cbd1390734a2',
  imageId: 'sha256:676d941c4efdb8cbdc8ccb4256716ded77d29f475d45f003a1983ecf06521958',
  generationId: 'gen_china_46910850542_1',
  generationManifestSha256: '74cee5d0744e21417c312a54a1383dbe0486e99d567ff98698bc789c51d72fa6',
  pricingRuntimeSha: '64c6338e0db23c8999096bceefbf113c0136fe15',
  pricingRuntimeTree: 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3',
  sourceObservedAt: '2026-12-02T16:25:40.464Z', sourceCursor: 13502909,
  planCanonicalSha256: '2dff0b9d848c36fe8a5bc2d0a7f0f9e5168ab0a8de37d7fecb756504bdf4b4fb',
  publicationRunId: '47096941747', publicationAttempt: '1',
  publicationRevision: 'eba9b3ddc206a9f2c3cc5ad4ab811ae3ee9b91b4',
});
const SHA = /^[a-f0-9]{40}$/, HASH = /^[a-f0-9]{64}$/, ID = /^[1-9]\d{0,19}$/;
const LEASE_MS = 900000, HEARTBEAT_MS = 30000;
const need = (value, code) => { if (!value) throw Error('china_retention_maintenance_' + code); };
const iso = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(value)
  && Number.isFinite(Date.parse(value));
const sameObservation = (a, b) => a?.found === b?.found && a?.etag === b?.etag && a?.sha256 === b?.sha256;
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const digest = value => createHash('sha256').update(JSON.stringify(ordered(value))).digest('hex');
const LOCAL_CODES = new Set(['arguments', 'binding', 'workflow', 'event', 'source', 'target_plan', 'target_state',
  'target_publication', 'state_changed', 'lease_lost', 'deadline', 'privacy', 'protected_target', 'report_write']);
export function chinaRetentionMaintenanceSafeError(error) {
  const descriptor = error && typeof error === 'object' && !types.isProxy(error)
    ? Object.getOwnPropertyDescriptor(error, 'message') : null;
  const message = descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : null;
  if (typeof message === 'string' && message.startsWith('china_retention_maintenance_')
    && LOCAL_CODES.has(message.slice('china_retention_maintenance_'.length)))
    return message.slice('china_retention_maintenance_'.length);
  return chinaRetentionSafeError(error);
}
function checkedBinding() {
  const t = CHINA_RETENTION_MAINTENANCE_TARGET;
  need([t.runtimeSha, t.runtimeTree, t.pricingRuntimeSha, t.pricingRuntimeTree, t.publicationRevision].every(v => SHA.test(v))
    && /^sha256:[a-f0-9]{64}$/.test(t.imageId) && /^gen_china_[1-9]\d{0,19}_1$/.test(t.generationId)
    && HASH.test(t.generationManifestSha256) && HASH.test(t.planCanonicalSha256)
    && iso(t.sourceObservedAt) && Number.isSafeInteger(t.sourceCursor) && t.sourceCursor >= 0
    && ID.test(t.publicationRunId) && t.publicationAttempt === '1', 'binding');
  return t;
}
const gitAt = root => args => {
  try { return execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024, timeout: 15000,
      env: {PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'}}); }
  catch { throw Error('china_retention_maintenance_source'); }
};

/** A real single-marker push authorizes only this separately pinned maintenance.
 * The shared helper is used for Git invariants, not to call the work read-only. */
export async function verifyChinaRetentionMaintenanceInvocation({root = ROOT, environment = process.env,
  git = gitAt(root), verifyMarker = verifyReadonlyInvocation} = {}) {
  checkedBinding();
  const p = CHINA_RETENTION_MAINTENANCE;
  need(environment.GITHUB_ACTIONS === 'true' && environment.GITHUB_REPOSITORY === 'jeep-jim/AvtoCena'
    && environment.GITHUB_REPOSITORY_ID === '1289722938' && environment.GITHUB_REF === 'refs/heads/main'
    && environment.GITHUB_WORKFLOW_REF === p.workflow && environment.GITHUB_JOB === 'retain'
    && environment.GITHUB_RUN_ATTEMPT === '1' && ID.test(environment.GITHUB_RUN_ID ?? '')
    && SHA.test(environment.GITHUB_SHA ?? ''), 'workflow');
  need(environment.GITHUB_EVENT_NAME === 'push', 'event');
  need(git(['rev-parse', '--verify', 'HEAD']).trim() === environment.GITHUB_SHA
    && git(['status', '--porcelain', '--untracked-files=no']).trim() === '', 'source');
  const invocation = verifyMarker({root, env: environment, markerPath: p.marker, operation: p.operation});
  need(invocation?.version === 1 && invocation.event === 'push' && invocation.sourceSha === environment.GITHUB_SHA
    && SHA.test(invocation.approvedSourceSha ?? '') && invocation.markerPath === p.marker, 'source');
  return Object.freeze({...invocation, operation: p.operation});
}
export function checkedChinaRetentionMaintenancePlan(plans) {
  const t = checkedBinding(), selected = selectChinaDailyServingPlan(plans, t.runtimeSha);
  need(digest(selected) === t.planCanonicalSha256 && selected.runtimeTree === t.runtimeTree
    && plans.pricingPlan.runtimeSha === t.pricingRuntimeSha && plans.pricingPlan.runtimeTree === t.pricingRuntimeTree,
  'target_plan');
  return selected;
}
export function checkedChinaRetentionMaintenanceState(view, plans) {
  const t = checkedBinding(), servingPlan = checkedChinaRetentionMaintenancePlan(plans);
  need(inspectChinaPublicationState(view).status === 'resolved' && !view.accepted.value.pending
    && view.intent.value.status === 'committed', 'target_state');
  const current = validateChinaGenerationReference(view.accepted.value.current, {requireAccepted: true});
  if (view.accepted.value.rollback) validateChinaGenerationReference(view.accepted.value.rollback, {requireAccepted: true});
  need(['runtimeSha', 'imageId', 'generationId', 'generationManifestSha256', 'pricingRuntimeSha', 'sourceObservedAt', 'sourceCursor']
    .every(key => current[key] === t[key]), 'target_state');
  const intent = view.intent.value;
  need(intent.transition === 'code-update' && intent.owner?.runId === t.publicationRunId
    && intent.owner.attempt === t.publicationAttempt && intent.owner.revision === t.publicationRevision,
  'target_publication');
  return {current, servingPlan};
}
const heartbeat = (fn, interval) => { const timer = setInterval(fn, interval); timer.unref?.(); return () => clearInterval(timer); };

/** No source preparation, build, reserve, commit, recovery or publication callback
 * is exposed. The original follower and daily entry are unchanged. */
export async function runChinaRetentionMaintenance({root = ROOT, environment = process.env, capabilities = {},
  now = () => new Date().toISOString(), scheduleHeartbeat = heartbeat, fetcher = globalThis.fetch} = {}) {
  const defaults = {verifyInvocation: verifyChinaRetentionMaintenanceInvocation, readDeadline: readChinaRetentionDeadline,
    readPlans: readChinaDailyPlans, createStorage: args => createChinaStateStorage({...args, retryTransientReads: true}),
    collectQueue: maintainChinaGenerationGcQueue,
    createRetireHost: args => createChinaDailyRelease({...args, servingRoot: args.root}).retireHost,
    writeReport: report => fs.writeFile(path.join(root, CHINA_RETENTION_MAINTENANCE.report), JSON.stringify(report, null, 2) + '\n',
      {flag: 'wx', mode: 0o600})};
  need(capabilities && Object.keys(capabilities).every(key => Object.hasOwn(defaults, key) && typeof capabilities[key] === 'function')
    && typeof now === 'function' && typeof scheduleHeartbeat === 'function' && typeof fetcher === 'function', 'arguments');
  const use = {...defaults, ...capabilities};
  const report = {version: 1, kind: 'china-retention-maintenance-cycle-v1', market: 'china', completed: false, status: 'starting',
    supplierRequests: 0, sourcePreparations: 0, applicationBuilds: 0, publicationReservations: 0,
    acceptedStateWrites: 0, intentStateWrites: 0, targetVerifiedBeforeLease: false, leaseAcquired: false, leaseReleased: false};
  let state, lease, expected, plans, invocation, deadlineAt, attemptedAcquire = false, stopHeartbeat, authorityFailure;
  let pendingHeartbeat = false, queue = Promise.resolve();
  const nonce = randomBytes(16).toString('hex');
  const at = () => { const value = now(); need(iso(value), 'arguments'); return value; };
  const liveDeadline = () => need(Date.parse(at()) < Date.parse(deadlineAt), 'deadline');
  const serial = work => { const result = queue.then(work); queue = result.catch(() => {}); return result; };
  const pair = async () => { const [accepted, intent] = await Promise.all([state.read('accepted'), state.read('intent')]); return {accepted, intent}; };
  const failure = (error, phase) => {
    const value = {phase, reason: chinaRetentionMaintenanceSafeError(error)};
    const storage = chinaDailyStorageFailure(error); if (storage) value.stateStorageFailure = storage;
    return value;
  };
  async function authority({background = false} = {}) {
    if (authorityFailure) throw authorityFailure;
    liveDeadline();
    let observed;
    try { observed = await state.read('lease'); }
    catch (error) {
      const uncertainty = background ? transientChinaDailyHeartbeatReadFailure(error) : null;
      if (!uncertainty) throw error;
      report.heartbeatReadUncertainty = {observations: Math.min(Number.MAX_SAFE_INTEGER,
        (report.heartbeatReadUncertainty?.observations ?? 0) + 1), lastFailure: uncertainty};
      return null; // No authority, renewal or other write follows an uncertain read.
    }
    const clock = Date.parse(at());
    need(lease && sameObservation(observed, lease) && observed.value.status === 'held'
      && Date.parse(observed.value.expiresAt) > clock, 'lease_lost');
    const view = await pair();
    need(expected && sameObservation(view.accepted, expected.accepted) && sameObservation(view.intent, expected.intent), 'state_changed');
    checkedChinaRetentionMaintenanceState(view, plans); liveDeadline();
    if (Date.parse(lease.value.expiresAt) - Date.parse(at()) <= LEASE_MS / 2)
      lease = await state.renewLease({lease, expiresAt: new Date(Date.parse(at()) + LEASE_MS).toISOString()});
    return view;
  }
  const readState = () => serial(() => authority());
  const assertAuthority = async () => { await readState(); };
  try {
    report.startedAt = at(); checkedBinding();
    invocation = await use.verifyInvocation({root, environment});
    need(invocation?.version === 1 && invocation.event === 'push' && invocation.operation === CHINA_RETENTION_MAINTENANCE.operation
      && invocation.sourceSha === environment.GITHUB_SHA && SHA.test(invocation.sourceSha ?? '')
      && SHA.test(invocation.approvedSourceSha ?? '') && ID.test(environment.GITHUB_RUN_ID ?? '')
      && environment.GITHUB_RUN_ATTEMPT === '1', 'arguments');
    report.controllerSha = invocation.sourceSha;
    deadlineAt = await use.readDeadline({environment, fetcher, now: () => Date.parse(at())});
    need(iso(deadlineAt) && Date.parse(deadlineAt) > Date.parse(at())
      && Date.parse(deadlineAt) - Date.parse(at()) <= 28 * 60000, 'deadline');
    report.deadlineAt = deadlineAt;
    plans = await use.readPlans(root); checkedChinaRetentionMaintenancePlan(plans); liveDeadline();
    const storage = chinaRetentionLeaseOnlyStorage(await use.createStorage({environment, fetcher}));
    need((await storage.assertPrivateBucket())?.verified === true, 'privacy'); liveDeadline();
    state = createChinaState({storage, now: at});
    expected = await pair();
    const {current, servingPlan} = checkedChinaRetentionMaintenanceState(expected, plans);
    report.targetVerifiedBeforeLease = true;
    report.acceptedGenerationId = current.generationId; report.currentRuntimeSha = current.runtimeSha;
    const previous = await state.read('lease'), clock = Date.parse(at()); liveDeadline();
    if (previous.value?.status === 'held' && Date.parse(previous.value.expiresAt) > clock) {
      report.status = 'lease_busy'; return report;
    }
    attemptedAcquire = true;
    lease = await state.acquireLease({previous, owner: {runId: environment.GITHUB_RUN_ID, attempt: '1', revision: invocation.sourceSha},
      nonce, expiresAt: new Date(clock + LEASE_MS).toISOString()});
    report.leaseAcquired = true;
    await assertAuthority();
    stopHeartbeat = scheduleHeartbeat(() => {
      if (pendingHeartbeat || authorityFailure) return;
      pendingHeartbeat = true;
      void serial(() => authority({background: true})).catch(error => {
        authorityFailure ??= error; report.authorityFailure ??= failure(error, 'heartbeat');
      }).finally(() => { pendingHeartbeat = false; });
    }, HEARTBEAT_MS);
    need(typeof stopHeartbeat === 'function', 'arguments');
    const retireHost = use.createRetireHost({root, runnerTemp: environment.RUNNER_TEMP, environment,
      controllerSha: invocation.sourceSha, pricingPlan: plans.pricingPlan, servingPlan});
    need(typeof retireHost === 'function', 'arguments');
    const result = await use.collectQueue({mode: 'drain', deadlineAt, readState, assertAuthority,
      environment, fetcher, now: at, collectionPolicy: REG_RETENTION_COLLECTION_POLICY,
      beforeCollect: async args => {
        await args.assertAuthority(); const view = await readState();
        need(!protectedChinaGenerations(view).references.some(reference => reference.generationId === args.task.reference.generationId),
          'protected_target');
        return retireHost(args);
      }});
    report.retention = summarizeChinaRetention(result); await assertAuthority();
    report.completed = report.retention.completed; report.status = report.retention.status;
    if (report.retention.errorCode) report.errorCode = report.retention.errorCode;
  } catch (error) {
    report.completed = false; report.errorCode = chinaRetentionMaintenanceSafeError(error);
    report.failure = failure(error, 'maintenance');
    report.status = report.errorCode === 'deadline' ? 'deadline' : report.errorCode === 'outcome_unknown' ? 'needs_reconciliation' : 'paused';
  } finally {
    stopHeartbeat?.(); await queue;
    // Releasing our own conditional lease is required even if the target changed;
    // it grants no authority for GC or publication and never alters accepted/intent.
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
    if (process.argv[2] === '--verify') {
      const invocation = await verifyChinaRetentionMaintenanceInvocation();
      checkedChinaRetentionMaintenancePlan(await readChinaDailyPlans(ROOT));
      console.log(JSON.stringify({verified: true, invocation, operation: CHINA_RETENTION_MAINTENANCE.operation}));
    } else {
      const report = await runChinaRetentionMaintenance(); console.log(JSON.stringify(report));
      if (!report.completed && report.status !== 'lease_busy') process.exitCode = 1;
    }
  } catch (error) {
    console.error(JSON.stringify({version: 1, kind: 'china-retention-maintenance-cycle-v1', completed: false,
      errorCode: chinaRetentionMaintenanceSafeError(error)})); process.exitCode = 1;
  }
}
