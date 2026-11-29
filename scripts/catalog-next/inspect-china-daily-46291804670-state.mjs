import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {CHINA_STATE_KEYS, createChinaStateStorage, inspectChinaPublicationState, validateChinaLease} from './china-state.mjs';

export const TARGET_RUN = '46291804670';
export const MARKER = '.github/market-runs/china-daily-46291804670-state-readonly.json';
export const OPERATION = 'inspect-china-daily-46291804670-state';
export const WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/inspect-china-daily-46291804670-state.yml@refs/heads/main';
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const KIND = 'china-daily-state-readonly-v1';
const BUCKET = '/avtocena-staging-8120751';
const paths = new Set(Object.values(CHINA_STATE_KEYS).map(key => BUCKET + '/migration-staging/full-20261011/' + key));
const need = (value, code) => { if (!value) throw Error('china_daily_state_probe_' + code); };
const instant = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

export function verifyDailyStateInvocation({root = ROOT, environment = process.env} = {}) {
  need(environment.GITHUB_ACTIONS === 'true' && environment.GITHUB_EVENT_NAME === 'push'
    && environment.GITHUB_WORKFLOW_REF === WORKFLOW && environment.GITHUB_JOB === 'inspect', 'invocation');
  return verifyReadonlyInvocation({root, env: environment, markerPath: MARKER, operation: OPERATION});
}

/** Transport fence: three document GETs and five privacy metadata GETs, each
 * at most once. No retry, write, listing, arbitrary URL or host capability. */
export function createStateProbeGetFence(fetcher) {
  need(typeof fetcher === 'function', 'fetcher');
  const seen = new Set(); let documentGets = 0, metadataGets = 0;
  return Object.freeze({
    async fetch(url, init) {
      const target = new URL(url), query = [...target.searchParams];
      need(init?.method === 'GET' && init.body === undefined && init.redirect === 'error'
        && target.origin === 'https://s3.regru.cloud' && !target.username && !target.password && !target.hash
        && (target.pathname === BUCKET
          ? query.length === 1 && ['acl', 'policy'].includes(query[0][0]) && query[0][1] === ''
          : paths.has(target.pathname) && (query.length === 0
            || query.length === 1 && query[0][0] === 'acl' && query[0][1] === '')), 'readonly_request');
      const identity = target.pathname + '?' + (query[0]?.[0] ?? 'document');
      need(seen.size < 8 && !seen.has(identity), 'read_budget');
      seen.add(identity);
      if (query.length) metadataGets++; else documentGets++;
      return fetcher(url, init);
    },
    counts: () => ({documentGets, metadataGets, totalGets: seen.size}),
  });
}

export function createDailyStateReader({environment = process.env, fetcher = fetch} = {}) {
  const fence = createStateProbeGetFence(fetcher);
  const storage = createChinaStateStorage({environment, fetcher: fence.fetch, retryTransientReads: false});
  return Object.freeze({assertPrivateBucket: () => storage.assertPrivateBucket(),
    read: name => storage.read(name), counts: fence.counts});
}

/** This is a non-atomic observation of durable publication state. In
 * particular, no reservation does not prove that the host is inactive. */
export function projectDailyState({accepted, intent, lease, startedAt, observedAt}) {
  need(instant(startedAt) && instant(observedAt) && observedAt >= startedAt, 'clock');
  const publicationStage = inspectChinaPublicationState({accepted, intent}).status;
  need(lease && typeof lease.found === 'boolean', 'lease');
  if (lease.found) validateChinaLease(lease.value);
  else need(lease.value === null && lease.etag === null && lease.sha256 === null, 'lease');
  const current = accepted.value?.current, savedIntent = intent.value, savedLease = lease.value;
  return {
    version: 1, kind: KIND, targetRunId: TARGET_RUN, completed: true, startedAt, observedAt,
    atomicSnapshot: false, publicationStage,
    acceptedOwnerIsTargetRun: current?.owner.runId === TARGET_RUN,
    intentOwnerIsTargetRun: savedIntent?.owner.runId === TARGET_RUN,
    intentCandidateOwnerIsTargetRun: savedIntent?.candidate.owner.runId === TARGET_RUN,
    leaseOwnerIsTargetRun: savedLease?.owner.runId === TARGET_RUN,
    accepted: {found: accepted.found, hasCurrent: Boolean(current), ownerRunId: current?.owner.runId ?? null,
      runtimeSha: current?.runtimeSha ?? null, generationId: current?.generationId ?? null,
      acceptedAt: accepted.value?.commit?.acceptedAt ?? null, hasPendingReservation: Boolean(accepted.value?.pending),
      reservationCreatedAt: accepted.value?.pending?.createdAt ?? null},
    intent: {found: intent.found, status: savedIntent?.status ?? null, ownerRunId: savedIntent?.owner.runId ?? null,
      candidateOwnerRunId: savedIntent?.candidate.owner.runId ?? null,
      runtimeSha: savedIntent?.candidate.runtimeSha ?? null, generationId: savedIntent?.candidate.generationId ?? null,
      transition: savedIntent ? savedIntent.transition ?? 'generation-update' : null,
      createdAt: savedIntent?.createdAt ?? null, resolvedAt: savedIntent?.resolution?.at ?? null,
      resolutionKind: savedIntent?.resolution?.kind ?? null},
    lease: {found: lease.found, status: savedLease?.status ?? null, ownerRunId: savedLease?.owner.runId ?? null,
      acquiredAt: savedLease?.acquiredAt ?? null, expiresAt: savedLease?.expiresAt ?? null,
      releasedAt: savedLease?.releasedAt ?? null,
      expired: savedLease?.status === 'held' ? Date.parse(savedLease.expiresAt) <= Date.parse(observedAt) : null},
    scope: {stateDocumentGets: 3, metadataGets: 5, totalGets: 8, writes: 0, hostRequests: 0, sourceRequests: 0,
      hostPhaseProven: false, permitsCancel: false, permitsRollback: false, permitsLeaseMutation: false},
  };
}

export async function inspectDailyState({reader, environment, fetcher, now = () => new Date().toISOString()} = {}) {
  const startedAt = now(); need(instant(startedAt), 'clock');
  const source = reader ?? createDailyStateReader({environment, fetcher});
  need(source && ['assertPrivateBucket', 'read', 'counts'].every(key => typeof source[key] === 'function'), 'reader');
  need((await source.assertPrivateBucket())?.verified === true, 'privacy');
  const accepted = await source.read('accepted');
  const intent = await source.read('intent');
  const lease = await source.read('lease');
  const count = source.counts();
  need(count.documentGets === 3 && count.metadataGets === 5 && count.totalGets === 8, 'read_count');
  return projectDailyState({accepted, intent, lease, startedAt, observedAt: now()});
}

export async function dailyStateProbeMain({argv = process.argv.slice(2), root = ROOT, environment = process.env,
  fetcher = fetch, output = value => process.stdout.write(JSON.stringify(value) + '\n')} = {}) {
  try {
    need(argv.length === 1 && ['--verify', '--inspect'].includes(argv[0]), 'arguments');
    verifyDailyStateInvocation({root, environment});
    output(argv[0] === '--verify' ? {version: 1, kind: KIND, targetRunId: TARGET_RUN, verified: true}
      : await inspectDailyState({environment, fetcher}));
    return 0;
  } catch {
    output({version: 1, kind: KIND, targetRunId: TARGET_RUN, completed: false,
      errorCode: 'china_daily_state_probe_unavailable'});
    return 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = await dailyStateProbeMain();
