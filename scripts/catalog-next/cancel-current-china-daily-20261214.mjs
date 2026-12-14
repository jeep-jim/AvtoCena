import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath, pathToFileURL} from 'node:url';

export const MARKER = '.github/market-runs/cancel-current-china-daily-20261214.json';
export const OPERATION = 'cancel-current-china-daily-20261214';
export const WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/cancel-current-china-daily-20261214.yml@refs/heads/main';
export const TARGETS = Object.freeze({
  daily: Object.freeze({id: '49215335746', sha: 'b47e7e795f6fb5c1a2718ce31e109ed3a30f1274', event: 'schedule',
    workflow: '.github/workflows/catalog-next-china-daily.yml'}),
  release: Object.freeze({id: '49217714903', sha: '822e0e363d44095732f688a6763b15ae40ff01d0', event: 'push',
    workflow: '.github/workflows/catalog-next-china-photo-release.yml'}),
});
export const RETAINED_RUNTIME = 'e0f2adac391f7ef09c0fb468a051154cfaf75671';
export const OBSERVER_PATH = 'scripts/catalog-next/inspect-current-japan-queue-20261214.mjs';
export const OBSERVER_SHA256 = '822bf0a83b98935d793c83895ffa5a22014965bfa254173775bf80becf4b89aa';
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const API = 'https://api.github.com/repos/jeep-jim/AvtoCena/actions/runs/';
const KIND = 'cancel-current-china-daily-20261214-v1';
const terminals = new Set(['success', 'failure', 'neutral', 'cancelled', 'skipped', 'timed_out', 'action_required', 'stale', 'startup_failure']);
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const same = (left, right) => JSON.stringify(ordered(left)) === JSON.stringify(ordered(right));
const instant = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(value) && Number.isFinite(Date.parse(value));
class CancelError extends Error { constructor(code) { super(code); this.code = code; } }
const need = (value, code) => { if (!value) throw new CancelError(code); };
const ownsDaily = owner => owner?.runId === TARGETS.daily.id && owner?.attempt === '1' && owner?.revision === TARGETS.daily.sha;
const metadata = () => ({version: 1, kind: KIND, dailyRunId: TARGETS.daily.id, releaseRunId: TARGETS.release.id,
  atomicSnapshot: false, permitsActivation: false, permitsLeaseMutation: false, permitsRollback: false, hostPhaseProven: false});

/** Keep the already reviewed observer and its full immutable C5 second checkout
 * unchanged. Import neither reader nor its dependency graph before pin checks. */
export async function loadCancellationReader({root = ROOT} = {}) {
  const absolute = path.resolve(root, OBSERVER_PATH), info = fs.lstatSync(absolute);
  need(fs.realpathSync(absolute) === absolute && info.isFile() && info.nlink === 1
    && info.size > 0 && info.size < 256 * 1024, 'observer_file');
  need(createHash('sha256').update(fs.readFileSync(absolute)).digest('hex') === OBSERVER_SHA256, 'observer_hash');
  const observer = await import(pathToFileURL(absolute).href);
  return observer.loadReviewedReader({root});
}

export function verifyCancelInvocation({root = ROOT, environment = process.env, reviewed} = {}) {
  need(environment.GITHUB_ACTIONS === 'true' && environment.GITHUB_EVENT_NAME === 'push'
    && environment.GITHUB_WORKFLOW_REF === WORKFLOW && environment.GITHUB_JOB === 'cancel_daily', 'invocation');
  need(typeof reviewed?.verifyReadonlyInvocation === 'function', 'reviewed_verifier');
  return reviewed.verifyReadonlyInvocation({root, env: environment, markerPath: MARKER, operation: OPERATION});
}

export function checkedFixedRun(value, which) {
  const target = Object.hasOwn(TARGETS, which) && TARGETS[which]; need(target, 'run_target');
  need(value?.id === Number(target.id) && value.head_sha === target.sha && value.event === target.event
    && value.run_attempt === 1 && value.head_branch === 'main' && value.path === target.workflow
    && value.repository?.id === 1289722938 && value.repository.full_name === 'jeep-jim/AvtoCena'
    && value.head_repository?.id === 1289722938 && value.head_repository.full_name === 'jeep-jim/AvtoCena', 'run_identity');
  need(['pending', 'queued', 'requested', 'waiting', 'in_progress', 'completed'].includes(value.status)
    && (value.status === 'completed' ? terminals.has(value.conclusion) : value.conclusion === null)
    && instant(value.created_at) && instant(value.updated_at), 'run_status');
  return {id: target.id, status: value.status, conclusion: value.conclusion,
    createdAt: value.created_at, updatedAt: value.updated_at};
}

/** Exactly one possible mutation: the official daily POST /cancel, never a
 * release cancellation, force-cancel, retry, control, lease or host mutation. */
export function createFixedGithubControl({environment = process.env, fetcher = fetch, clock = Date.now} = {}) {
  const token = environment.GITHUB_TOKEN;
  need(typeof token === 'string' && token.length > 0 && token.length <= 2048 && !/[\r\n\x00]/.test(token), 'github_credentials');
  let cancelSpent = false, gets = 0, jobsReads = 0;
  async function request(which, suffix = '', method = 'GET', deadline = clock() + 15000) {
    need(Object.hasOwn(TARGETS, which) && (method === 'GET' && (suffix === ''
      || which === 'release' && suffix === '/jobs?filter=all&per_page=1')
      || method === 'POST' && which === 'daily' && suffix === '/cancel'), 'github_scope');
    if (method === 'GET') need(++gets <= 66, 'github_read_budget');
    const remaining = deadline - clock(); need(remaining > 0, 'poll_deadline');
    const url = API + TARGETS[which].id + suffix;
    const response = await fetcher(url, {method, redirect: 'error',
      headers: {accept: 'application/vnd.github+json', authorization: 'Bearer ' + token,
        'x-github-api-version': '2022-11-28', 'user-agent': 'AvtoCena-current-daily-cancel'},
      signal: AbortSignal.timeout(Math.max(1, Math.min(15000, remaining)))});
    need(!response.redirected && (!response.url || response.url === url), 'github_response_origin');
    const parts = []; let size = 0;
    for await (const part of response.body ?? []) {
      size += part.byteLength; need(size <= 128 * 1024, 'github_response_size'); parts.push(Buffer.from(part));
    }
    need(response.status === (method === 'POST' ? 202 : 200), 'github_http_status');
    if (method === 'POST') return {accepted: true};
    try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { throw new CancelError('github_response_json'); }
  }
  return Object.freeze({
    async readRun(which, deadline) { return checkedFixedRun(await request(which, '', 'GET', deadline), which); },
    async releaseJobsZero() {
      need(++jobsReads <= 2, 'github_jobs_budget');
      const value = await request('release', '/jobs?filter=all&per_page=1');
      need(value?.total_count === 0 && Array.isArray(value.jobs) && value.jobs.length === 0, 'release_jobs_present');
      return true;
    },
    async cancelDaily(...args) {
      need(args.length === 0 && !cancelSpent, 'cancel_scope_or_replay');
      cancelSpent = true; // Lost acknowledgement cannot permit a second POST.
      return request('daily', '/cancel', 'POST');
    },
  });
}

/** At most three fresh snapshots. Each uses the unchanged reader's eight GETs:
 * two bucket checks, three object ACL checks, and three document reads. */
export function createPrivateSnapshots({reviewed, environment = process.env, fetcher = fetch, clock = Date.now} = {}) {
  let snapshots = 0;
  return async () => {
    need(++snapshots <= 3, 'state_snapshot_budget');
    const startedAt = new Date(clock()).toISOString();
    const reader = reviewed.createDailyStateReader({environment, fetcher});
    need((await reader.assertPrivateBucket())?.verified === true, 'state_privacy');
    const accepted = await reader.read('accepted');
    const intent = await reader.read('intent');
    const lease = await reader.read('lease');
    need(same(reader.counts(), {documentGets: 3, metadataGets: 5, totalGets: 8}), 'state_read_budget');
    return {accepted, intent, lease, startedAt, finishedAt: new Date(clock()).toISOString()};
  };
}

const leaseIdentity = value => ({owner: value.owner, epoch: value.epoch, nonce: value.nonce, acquiredAt: value.acquiredAt});
const samePublication = (left, right) => same(left.accepted, right.accepted) && same(left.intent, right.intent);
const noDailyIntent = snapshot => snapshot.intent.value?.owner?.runId !== TARGETS.daily.id
  && snapshot.intent.value?.candidate?.owner?.runId !== TARGETS.daily.id;

export function requirePreCancelState(snapshot, at, baseline, reviewed) {
  const stage = reviewed.inspectChinaPublicationState(snapshot).status;
  need(snapshot.lease?.found === true, 'lease_missing'); reviewed.validateChinaLease(snapshot.lease.value);
  const accepted = snapshot.accepted.value, lease = snapshot.lease.value;
  need(stage === 'resolved' && accepted?.current?.runtimeSha === RETAINED_RUNTIME && accepted.pending === null
    && accepted.current.owner.runId !== TARGETS.daily.id && noDailyIntent(snapshot), 'publication_guard');
  need(lease.status === 'held' && Date.parse(lease.expiresAt) > at && ownsDaily(lease.owner), 'lease_guard');
  if (baseline) need(samePublication(snapshot, baseline)
    && same(leaseIdentity(lease), leaseIdentity(baseline.lease.value)), 'state_changed');
  return snapshot;
}

export function inspectPostTerminal(snapshot, baseline, at, reviewed) {
  const publicationStage = reviewed.inspectChinaPublicationState(snapshot).status, lease = snapshot.lease.value;
  if (snapshot.lease.found) reviewed.validateChinaLease(lease);
  else need(snapshot.lease.found === false && lease === null && snapshot.lease.etag === null && snapshot.lease.sha256 === null, 'lease_missing');
  return {postTerminalStateRead: true, observedAt: snapshot.finishedAt, publicationStage,
    acceptedIntentUnchanged: samePublication(snapshot, baseline), publicationResolved: publicationStage === 'resolved',
    noDailyIntent: noDailyIntent(snapshot), pending: Boolean(snapshot.accepted.value?.pending) || snapshot.intent.value?.status === 'pending',
    currentOwnedByDaily: snapshot.accepted.value?.current?.owner?.runId === TARGETS.daily.id,
    runtimeExpected: snapshot.accepted.value?.current?.runtimeSha === RETAINED_RUNTIME,
    leaseHolderUnchanged: Boolean(lease) && same(leaseIdentity(lease), leaseIdentity(baseline.lease.value)),
    targetOwnsLease: lease?.status === 'held' && ownsDaily(lease.owner), leaseStatus: lease?.status ?? null,
    leaseExpired: lease?.status === 'held' ? Date.parse(lease.expiresAt) <= at : null, leaseExpiresAt: lease?.expiresAt ?? null};
}

export async function cancelCurrentDaily({reviewed, github, snapshot, clock = Date.now,
  delay = ms => new Promise(resolve => setTimeout(resolve, ms))} = {}) {
  const report = {...metadata(), startedAt: new Date(clock()).toISOString(), finishedAt: null,
    completed: false, status: 'stopped_before_cancel', stage: 'initial_guards', errorCode: null,
    preCancelStateRechecked: false, releasePendingJobsZeroBeforeCancel: false,
    dailyCancelRequested: false, dailyCancelAccepted: false, dailyTerminalObserved: false,
    dailyConclusion: null, postTerminalStateRead: false, acceptedIntentUnchanged: null, leaseHolderUnchanged: null};
  async function pendingReleaseAndActiveDaily() {
    need((await github.readRun('release')).status === 'pending', 'release_not_pending');
    need(await github.releaseJobsZero() === true, 'release_jobs_present');
    need((await github.readRun('daily')).status === 'in_progress', 'daily_not_active');
  }
  try {
    need(github && ['readRun', 'releaseJobsZero', 'cancelDaily'].every(key => typeof github[key] === 'function')
      && typeof snapshot === 'function' && reviewed, 'capabilities');
    await pendingReleaseAndActiveDaily();
    const baseline = requirePreCancelState(await snapshot(), clock(), null, reviewed);
    report.stage = 'recheck_before_cancel';
    const recheck = requirePreCancelState(await snapshot(), clock(), baseline, reviewed);
    report.preCancelStateRechecked = true;
    await pendingReleaseAndActiveDaily();
    // A lease that expired during the final bounded GitHub reads is not live.
    requirePreCancelState(recheck, clock(), baseline, reviewed);
    report.releasePendingJobsZeroBeforeCancel = true;
    report.stage = 'cancel_daily'; report.dailyCancelRequested = true;
    need((await github.cancelDaily())?.accepted === true, 'cancel_ack'); report.dailyCancelAccepted = true;
    report.stage = 'wait_daily_terminal';
    const deadline = clock() + 300000; let terminal = null;
    for (let poll = 0; poll < 60; poll++) {
      need(clock() < deadline, 'poll_deadline');
      const run = await github.readRun('daily', deadline);
      if (run.status === 'completed') { terminal = run; break; }
      need(run.status === 'in_progress', 'daily_unexpected_status');
      const remaining = deadline - clock(); need(remaining > 0, 'poll_deadline');
      await delay(Math.min(5000, remaining));
    }
    need(terminal, 'poll_deadline');
    report.dailyTerminalObserved = true; report.dailyConclusion = terminal.conclusion;
    report.stage = 'read_post_terminal_state';
    Object.assign(report, inspectPostTerminal(await snapshot(), baseline, clock(), reviewed));
    // M5 may now start normally. A changed private state is observed, not
    // rewritten or treated as authority to activate, renew, recover or unlock.
    report.completed = true; report.stage = 'observed';
    const unchanged = report.acceptedIntentUnchanged && report.leaseHolderUnchanged && report.publicationResolved && !report.pending
      && report.noDailyIntent && !report.currentOwnedByDaily && report.runtimeExpected;
    report.status = terminal.conclusion !== 'cancelled' ? 'natural_terminal_observed'
      : !unchanged ? 'cancelled_state_changed_observed'
      : report.targetOwnsLease && !report.leaseExpired ? 'cancelled_waiting_for_lease_expiry' : 'cancelled_state_unchanged';
  } catch (error) {
    report.errorCode = error instanceof CancelError ? error.code : 'observation_or_transport_failed';
    report.status = report.dailyCancelRequested ? 'needs_standard_reconciliation' : 'stopped_before_cancel';
  }
  report.finishedAt = new Date(clock()).toISOString();
  return report;
}

export async function cancelDailyMain({argv = process.argv.slice(2), root = ROOT, environment = process.env,
  fetcher = fetch, loadReader = loadCancellationReader, output = value => process.stdout.write(JSON.stringify(value) + '\n')} = {}) {
  try {
    need(argv.length === 1 && ['--verify', '--run'].includes(argv[0]), 'arguments');
    const reviewed = await loadReader({root}); verifyCancelInvocation({root, environment, reviewed});
    if (argv[0] === '--verify') { output({...metadata(), verified: true}); return 0; }
    const report = await cancelCurrentDaily({reviewed, github: createFixedGithubControl({environment, fetcher}),
      snapshot: createPrivateSnapshots({reviewed, environment, fetcher})});
    output(report); return report.completed ? 0 : 1;
  } catch {
    output({...metadata(), completed: false, observedAt: new Date().toISOString(), status: 'stopped_before_cancel',
      errorCode: 'invocation_or_configuration_failed'});
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = await cancelDailyMain();
