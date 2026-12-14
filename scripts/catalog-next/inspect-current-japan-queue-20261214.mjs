import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';

export const TARGET = Object.freeze({runId: '49215335746', attempt: '1',
  revision: 'b47e7e795f6fb5c1a2718ce31e109ed3a30f1274'});
export const RELATED_RELEASE_RUN = '49217714903';
export const EXPECTED_RUNTIME = 'e0f2adac391f7ef09c0fb468a051154cfaf75671';
export const MARKER = '.github/market-runs/inspect-current-japan-queue-20261214.json';
export const OPERATION = 'inspect-current-japan-queue-20261214';
export const WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/inspect-current-japan-queue-20261214.yml@refs/heads/main';
export const READER_SOURCE = '78c3604cd90bf4120a1e3abc3fc99a67448c396e';
export const READER_DIRECTORY = 'queue-state-reader';
export const READER_PINS = Object.freeze({
  'scripts/catalog-next/inspect-china-daily-46291804670-state.mjs': '7a3831a8b7f07689bebb0ee1f752aa864d6fc719ad27029f55e217bafe02122e',
  'scripts/catalog-next/china-state.mjs': '26716e8636b06d98c53c001614a2b674655ff9629966bcef9e8fee0822816bfb',
  'scripts/lib/readonly-marker-invocation.mjs': '734306ad77a3f17e7dd626e6d4677c74154d4d8292e71cb4957ad832532d2307',
});
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const KIND = 'current-japan-queue-state-readonly-v1';
const STAGES = new Set(['idle', 'resolved', 'conflict', 'unreserved', 'reserved',
  'accepted_needs_finalization', 'unreserved_abort_needs_finalization', 'rollback_needs_evidence']);
const need = (value, code) => { if (!value) throw Error('current_queue_state_' + code); };
const sha = raw => createHash('sha256').update(raw).digest('hex');
const instant = value => typeof value === 'string' && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString() === value;
const owns = owner => owner?.runId === TARGET.runId && owner?.attempt === TARGET.attempt
  && owner?.revision === TARGET.revision;
const metadata = () => ({version: 1, kind: KIND, targetRunId: TARGET.runId,
  relatedReleaseRunId: RELATED_RELEASE_RUN, atomicSnapshot: false});

/** The complete second checkout pins transitive imports, not just entry files.
 * No reader module is imported until its immutable checkout and file pins pass. */
export async function loadReviewedReader({root = ROOT} = {}) {
  const directory = path.join(root, READER_DIRECTORY);
  need(fs.realpathSync(directory) === path.resolve(directory), 'reader_directory');
  const git = args => execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects',
    '-c', 'core.fsmonitor=false', ...args], {cwd: directory,
    env: {PATH: '/usr/bin:/bin', GIT_NO_LAZY_FETCH: '1'},
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 10000, maxBuffer: 1024 * 1024});
  need(git(['rev-parse', '--verify', 'HEAD']).trim() === READER_SOURCE, 'reader_revision');
  git(['diff', '--quiet', '--no-ext-diff', '--no-textconv', 'HEAD', '--']);
  for (const [filename, expected] of Object.entries(READER_PINS)) {
    const absolute = path.join(directory, filename);
    need(fs.realpathSync(absolute) === absolute, 'reader_symlink');
    const info = fs.lstatSync(absolute);
    need(info.isFile() && info.nlink === 1 && info.size > 0 && info.size < 256 * 1024, 'reader_file');
    need(sha(fs.readFileSync(absolute)) === expected, 'reader_hash');
    const entry = git(['ls-tree', '-z', 'HEAD', '--', filename]);
    need(entry.startsWith('100644 blob ') && entry.endsWith('\t' + filename + '\0')
      && entry.split('\0').length === 2, 'reader_mode');
  }
  const load = filename => import(pathToFileURL(path.join(directory, filename)).href);
  const verifier = await load('scripts/lib/readonly-marker-invocation.mjs');
  const reader = await load('scripts/catalog-next/inspect-china-daily-46291804670-state.mjs');
  const state = await load('scripts/catalog-next/china-state.mjs');
  return Object.freeze({verifyReadonlyInvocation: verifier.verifyReadonlyInvocation,
    createDailyStateReader: reader.createDailyStateReader,
    inspectChinaPublicationState: state.inspectChinaPublicationState, validateChinaLease: state.validateChinaLease});
}

export function verifyQueueInvocation({root = ROOT, environment = process.env, reviewed} = {}) {
  need(environment.GITHUB_ACTIONS === 'true' && environment.GITHUB_EVENT_NAME === 'push'
    && environment.GITHUB_WORKFLOW_REF === WORKFLOW && environment.GITHUB_JOB === 'inspect', 'invocation');
  need(typeof reviewed?.verifyReadonlyInvocation === 'function', 'reviewed_verifier');
  return reviewed.verifyReadonlyInvocation({root, env: environment, markerPath: MARKER, operation: OPERATION});
}

/** Whitelist projection only. Neither absence of an intent nor a live lease
 * establishes the host phase, runner progress or authority for any action. */
export function projectQueueState({accepted, intent, lease, startedAt, finishedAt}, reviewed) {
  need(instant(startedAt) && instant(finishedAt) && finishedAt >= startedAt, 'clock');
  const stage = reviewed.inspectChinaPublicationState({accepted, intent}).status;
  need(STAGES.has(stage) && lease && typeof lease.found === 'boolean', 'state');
  if (lease.found) reviewed.validateChinaLease(lease.value);
  else need(lease.value === null && lease.etag === null && lease.sha256 === null, 'lease');
  const holder = lease.value, savedIntent = intent.value, current = accepted.value?.current;
  const held = holder?.status === 'held';
  return Object.freeze({...metadata(), completed: true, startedAt, finishedAt, stage,
    resolved: stage === 'resolved',
    pending: Boolean(accepted.value?.pending) || savedIntent?.status === 'pending',
    targetOwnsLease: held && owns(holder.owner),
    expiresAt: held ? holder.expiresAt : null,
    expired: held ? Date.parse(holder.expiresAt) <= Date.parse(finishedAt) : null,
    targetIntent: owns(savedIntent?.owner) || owns(savedIntent?.candidate?.owner),
    currentOwnedByTarget: owns(current?.owner),
    runtimeExpected: current?.runtimeSha === EXPECTED_RUNTIME});
}

/** Success requires exactly the original eight GETs: bucket ACL/policy,
 * three object ACLs and three state documents. Failure stops without retries. */
export async function inspectQueueState({reviewed, reader, environment = process.env,
  fetcher = fetch, now = () => new Date().toISOString()} = {}) {
  const startedAt = now(); need(instant(startedAt), 'clock');
  const source = reader ?? reviewed.createDailyStateReader({environment, fetcher});
  need(source && ['assertPrivateBucket', 'read', 'counts'].every(key => typeof source[key] === 'function'), 'reader');
  need((await source.assertPrivateBucket())?.verified === true, 'privacy');
  const accepted = await source.read('accepted');
  const intent = await source.read('intent');
  const lease = await source.read('lease');
  const count = source.counts();
  need(count.documentGets === 3 && count.metadataGets === 5 && count.totalGets === 8, 'read_count');
  return projectQueueState({accepted, intent, lease, startedAt, finishedAt: now()}, reviewed);
}

export async function queueStateMain({argv = process.argv.slice(2), root = ROOT,
  environment = process.env, fetcher = fetch, loadReader = loadReviewedReader,
  now = () => new Date().toISOString(), output = value => process.stdout.write(JSON.stringify(value) + '\n')} = {}) {
  try {
    need(argv.length === 1 && ['--verify', '--inspect'].includes(argv[0]), 'arguments');
    const reviewed = await loadReader({root});
    verifyQueueInvocation({root, environment, reviewed});
    output(argv[0] === '--verify' ? {...metadata(), verified: true}
      : await inspectQueueState({reviewed, environment, fetcher, now}));
    return 0;
  } catch {
    output({...metadata(), completed: false, observedAt: new Date().toISOString(),
      errorCode: 'current_queue_state_unavailable'});
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = await queueStateMain();
