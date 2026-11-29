import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createDailyStateReader} from './inspect-china-daily-46291804670-state.mjs';
import {inspectChinaPublicationState, validateChinaLease} from './china-state.mjs';

export const MARKER = '.github/market-runs/pause-china-daily-for-japan-20261129.json';
export const OPERATION = 'pause-china-daily-for-japan-20261129';
export const WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/pause-china-daily-for-japan-20261129.yml@refs/heads/main';
export const TARGETS = Object.freeze({
  japan: Object.freeze({id: '46296112835', sha: 'd9c5710fd211bcda2ac9d5f28b9e4bc673113f54', event: 'push',
    workflow: '.github/workflows/catalog-next-china-photo-release.yml'}),
  china: Object.freeze({id: '46291804670', sha: 'c077f8e59b1c6f2d91eb821d0e34170fa21d1a18', event: 'schedule',
    workflow: '.github/workflows/catalog-next-china-daily.yml'}),
});
export const RETAINED_RUNTIME = '5b1e513dc9af3735e3b757c6fe7da763aa92837e';
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const API = 'https://api.github.com/repos/jeep-jim/AvtoCena/actions/runs/';
const KIND = 'pause-china-daily-for-japan-20261129-v1';
const terminalConclusions = new Set(['success', 'failure', 'neutral', 'cancelled', 'skipped', 'timed_out', 'action_required', 'stale', 'startup_failure']);
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const same = (left, right) => JSON.stringify(ordered(left)) === JSON.stringify(ordered(right));
const instant = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(value) && Number.isFinite(Date.parse(value));
class PauseError extends Error { constructor(code) { super(code); this.code = code; } }
const need = (value, code) => { if (!value) throw new PauseError(code); };

export function verifyPauseInvocation({root = ROOT, environment = process.env} = {}) {
  need(environment.GITHUB_ACTIONS === 'true' && environment.GITHUB_EVENT_NAME === 'push'
    && environment.GITHUB_WORKFLOW_REF === WORKFLOW && environment.GITHUB_JOB === 'pause', 'invocation');
  return verifyReadonlyInvocation({root, env: environment, markerPath: MARKER, operation: OPERATION});
}

export function checkedFixedRun(value, which) {
  const target = TARGETS[which]; need(target, 'run_target');
  need(value?.id === Number(target.id) && value.head_sha === target.sha && value.event === target.event
    && value.run_attempt === 1 && value.head_branch === 'main' && value.path === target.workflow
    && value.repository?.id === 1289722938 && value.repository.full_name === 'jeep-jim/AvtoCena'
    && value.head_repository?.id === 1289722938 && value.head_repository.full_name === 'jeep-jim/AvtoCena', 'run_identity');
  need(['pending', 'queued', 'requested', 'waiting', 'in_progress', 'completed'].includes(value.status)
    && (value.status === 'completed' ? terminalConclusions.has(value.conclusion) : value.conclusion === null)
    && instant(value.created_at) && instant(value.updated_at), 'run_status');
  return {id: target.id, status: value.status, conclusion: value.conclusion,
    createdAt: value.created_at, updatedAt: value.updated_at};
}

/** Official asynchronous cancel only. Fixed GET endpoints and at most one
 * POST /cancel for Japan, then China; no retry or force-cancel capability. */
export function createFixedGithubControl({environment = process.env, fetcher = fetch, clock = Date.now} = {}) {
  const token = environment.GITHUB_TOKEN;
  need(typeof token === 'string' && token.length > 0 && token.length <= 2048 && !/[\r\n\x00]/.test(token), 'github_credentials');
  let nextCancel = 'japan';
  async function request(which, suffix = '', method = 'GET', deadline = clock() + 15000) {
    need(Object.hasOwn(TARGETS, which) && (method === 'GET' && (suffix === '' || which === 'japan' && suffix === '/jobs?filter=all&per_page=1')
      || method === 'POST' && suffix === '/cancel'), 'github_scope');
    const remaining = deadline - clock(); need(remaining > 0, 'poll_deadline');
    const url = API + TARGETS[which].id + suffix;
    const response = await fetcher(url, {method, redirect: 'error',
      headers: {accept: 'application/vnd.github+json', authorization: 'Bearer ' + token,
        'x-github-api-version': '2022-11-28', 'user-agent': 'AvtoCena-fixed-queue-pause'},
      signal: AbortSignal.timeout(Math.max(1, Math.min(15000, remaining)))});
    need(!response.redirected && (!response.url || response.url === url), 'github_response_origin');
    const parts = []; let size = 0;
    for await (const part of response.body ?? []) {
      size += part.byteLength; need(size <= 128 * 1024, 'github_response_size'); parts.push(Buffer.from(part));
    }
    need(response.status === (method === 'POST' ? 202 : 200), 'github_http_status');
    if (method === 'POST') return {accepted: true};
    try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { throw new PauseError('github_response_json'); }
  }
  return Object.freeze({
    async readRun(which, deadline) { return checkedFixedRun(await request(which, '', 'GET', deadline), which); },
    async japanJobsZero() {
      const value = await request('japan', '/jobs?filter=all&per_page=1');
      need(value?.total_count === 0 && Array.isArray(value.jobs) && value.jobs.length === 0, 'japan_jobs_present');
      return true;
    },
    async cancel(which) {
      need(which === nextCancel, 'cancel_order_or_replay');
      nextCancel = null; // An uncertain response can never be retried.
      const result = await request(which, '/cancel', 'POST');
      if (which === 'japan') nextCancel = 'china';
      return result;
    },
  });
}

/** Each fresh snapshot is exactly eight bounded GETs through the reviewed
 * reader. Full observations remain private in memory, never in a report. */
export function createPrivateSnapshots({environment = process.env, fetcher = fetch} = {}) {
  let snapshots = 0;
  return async () => {
    need(++snapshots <= 3, 'state_snapshot_budget');
    const reader = createDailyStateReader({environment, fetcher});
    need((await reader.assertPrivateBucket())?.verified === true, 'state_privacy');
    const [accepted, intent, lease] = await Promise.all(['accepted', 'intent', 'lease'].map(name => reader.read(name)));
    need(same(reader.counts(), {documentGets: 3, metadataGets: 5, totalGets: 8}), 'state_read_budget');
    return {accepted, intent, lease};
  };
}

const leaseIdentity = value => ({owner: value.owner, epoch: value.epoch, nonce: value.nonce, acquiredAt: value.acquiredAt});
const samePublication = (left, right) => same(left.accepted, right.accepted) && same(left.intent, right.intent);
function checkedState(snapshot) {
  const stage = inspectChinaPublicationState(snapshot).status;
  need(snapshot.lease?.found === true, 'lease_missing'); validateChinaLease(snapshot.lease.value);
  return stage;
}
function noTargetIntent(snapshot) {
  return snapshot.intent.value?.owner.runId !== TARGETS.china.id
    && snapshot.intent.value?.candidate.owner.runId !== TARGETS.china.id;
}
export function requirePreCancelState(snapshot, at, baseline) {
  const stage = checkedState(snapshot), accepted = snapshot.accepted.value, lease = snapshot.lease.value;
  need(stage === 'resolved' && accepted?.current?.runtimeSha === RETAINED_RUNTIME && accepted.pending === null
    && accepted.current.owner.runId !== TARGETS.china.id && noTargetIntent(snapshot), 'publication_guard');
  need(lease.status === 'held' && Date.parse(lease.expiresAt) > at && lease.owner.runId === TARGETS.china.id
    && lease.owner.attempt === '1' && lease.owner.revision === TARGETS.china.sha, 'lease_guard');
  if (baseline) need(samePublication(snapshot, baseline)
    && same(leaseIdentity(lease), leaseIdentity(baseline.lease.value)), 'state_changed');
  return snapshot;
}

export function inspectPostTerminal(snapshot, baseline, at) {
  const publicationStage = inspectChinaPublicationState(snapshot).status, lease = snapshot.lease.value;
  if (snapshot.lease.found) validateChinaLease(lease);
  else need(snapshot.lease.found === false && lease === null && snapshot.lease.etag === null && snapshot.lease.sha256 === null, 'lease_missing');
  return {postTerminalStateRead: true, publicationStage, acceptedIntentUnchanged: samePublication(snapshot, baseline),
    publicationResolved: publicationStage === 'resolved', noTargetIntent: noTargetIntent(snapshot),
    noPendingReservation: snapshot.accepted.value?.pending === null,
    leaseHolderUnchanged: Boolean(lease) && same(leaseIdentity(lease), leaseIdentity(baseline.lease.value)),
    leaseStatus: lease?.status ?? null, leaseReleased: lease?.status === 'released',
    leaseExpired: lease?.status === 'held' ? Date.parse(lease.expiresAt) <= at : null, leaseExpiresAt: lease?.expiresAt ?? null};
}

export async function pauseFixedQueue({github, snapshot, clock = Date.now,
  delay = ms => new Promise(resolve => setTimeout(resolve, ms))} = {}) {
  const report = {version: 1, kind: KIND, japanRunId: TARGETS.japan.id, chinaRunId: TARGETS.china.id,
    startedAt: new Date(clock()).toISOString(), finishedAt: null, completed: false, status: 'stopped', stage: 'initial_guards', errorCode: null,
    japanCancelRequested: false, japanCancelAccepted: false, japanTerminalCancelled: false, japanJobsZeroAfterCancel: false,
    preChinaCancelStateRechecked: false, chinaCancelRequested: false, chinaCancelAccepted: false,
    chinaTerminalObserved: false, chinaConclusion: null, postTerminalStateRead: false,
    acceptedIntentUnchanged: null, leaseHolderUnchanged: null,
    permitsActivation: false, permitsLeaseMutation: false, permitsRollback: false, hostPhaseProven: false};
  let baseline;
  async function pendingJapan() {
    need((await github.readRun('japan')).status === 'pending', 'japan_not_pending');
    need(await github.japanJobsZero() === true, 'japan_jobs_present');
  }
  async function activeChina() { need((await github.readRun('china')).status === 'in_progress', 'china_not_active'); }
  async function terminal(which, duration) {
    const deadline = clock() + duration;
    while (true) {
      need(clock() < deadline, 'poll_deadline');
      const run = await github.readRun(which, deadline);
      if (run.status === 'completed') return run;
      if (which === 'japan') need(run.status === 'pending', 'japan_started');
      const remaining = deadline - clock(); need(remaining > 0, 'poll_deadline');
      await delay(Math.min(5000, remaining));
    }
  }
  try {
    need(github && ['readRun', 'japanJobsZero', 'cancel'].every(key => typeof github[key] === 'function')
      && typeof snapshot === 'function', 'capabilities');
    await pendingJapan(); await activeChina();
    baseline = requirePreCancelState(await snapshot(), clock());
    report.acceptedRuntimeSha = baseline.accepted.value.current.runtimeSha;
    report.acceptedGenerationId = baseline.accepted.value.current.generationId;
    report.acceptedAt = baseline.accepted.value.commit.acceptedAt;
    // Recheck both fixed GitHub runs after storage reads, before the first POST.
    await pendingJapan(); await activeChina();
    report.stage = 'cancel_pending_japan'; report.japanCancelRequested = true;
    need((await github.cancel('japan'))?.accepted === true, 'cancel_ack'); report.japanCancelAccepted = true;
    const japan = await terminal('japan', 60000);
    need(japan.conclusion === 'cancelled', 'japan_not_cancelled'); report.japanTerminalCancelled = true;
    need(await github.japanJobsZero() === true, 'japan_jobs_present'); report.japanJobsZeroAfterCancel = true;
    report.stage = 'recheck_before_china';
    requirePreCancelState(await snapshot(), clock(), baseline); report.preChinaCancelStateRechecked = true;
    await activeChina();
    report.stage = 'cancel_active_china'; report.chinaCancelRequested = true;
    need((await github.cancel('china'))?.accepted === true, 'cancel_ack'); report.chinaCancelAccepted = true;
    report.stage = 'wait_china_terminal';
    const china = await terminal('china', 300000);
    report.chinaTerminalObserved = true; report.chinaConclusion = china.conclusion;
    report.stage = 'read_post_terminal_state';
    // Required even when cancellation raced a natural terminal outcome.
    const finalSnapshot = await snapshot(); report.postTerminalStateRead = true;
    const post = inspectPostTerminal(finalSnapshot, baseline, clock()); Object.assign(report, post);
    const unchanged = post.acceptedIntentUnchanged && post.publicationResolved && post.noTargetIntent
      && post.noPendingReservation && post.leaseHolderUnchanged;
    need(china.conclusion === 'cancelled' && unchanged, 'post_terminal_reconciliation');
    report.completed = true; report.stage = 'observed';
    report.status = post.leaseReleased || post.leaseExpired ? 'cancelled_state_unchanged' : 'cancelled_waiting_for_lease_expiry';
  } catch (error) {
    report.errorCode = error instanceof PauseError ? error.code : 'observation_or_transport_failed';
    report.status = report.chinaCancelRequested ? 'needs_standard_reconciliation' : 'stopped_before_china_cancel';
  }
  report.finishedAt = new Date(clock()).toISOString();
  return report;
}

export async function pauseQueueMain({argv = process.argv.slice(2), root = ROOT, environment = process.env,
  fetcher = fetch, output = value => process.stdout.write(JSON.stringify(value) + '\n')} = {}) {
  try {
    need(argv.length === 1 && ['--verify', '--run'].includes(argv[0]), 'arguments');
    verifyPauseInvocation({root, environment});
    if (argv[0] === '--verify') { output({version: 1, kind: KIND, verified: true}); return 0; }
    const report = await pauseFixedQueue({github: createFixedGithubControl({environment, fetcher}),
      snapshot: createPrivateSnapshots({environment, fetcher})});
    output(report); return report.completed ? 0 : 1;
  } catch {
    output({version: 1, kind: KIND, completed: false, status: 'stopped', errorCode: 'invocation_or_configuration_failed',
      permitsActivation: false, permitsLeaseMutation: false, permitsRollback: false});
    return 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = await pauseQueueMain();
