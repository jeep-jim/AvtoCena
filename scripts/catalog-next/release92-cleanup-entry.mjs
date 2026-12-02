import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {types} from 'node:util';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createChinaState, createChinaStateStorage, inspectChinaPublicationState,
  validateChinaGenerationReference} from './china-state.mjs';
import {chinaRetentionLeaseOnlyStorage} from './china-retention-entry.mjs';
import {createChinaDailyRelease} from './daily-release.mjs';
import {checkedTerminalAppImageCleanupReport, terminalAppImageCleanupPending} from './release-ssh.mjs';
import {isSelectionEntryProfile, SELECTION_ENTRY_RETAINED_IMAGE} from './selection-usability-code-scope.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const RELEASE92_CLEANUP_MARKER = '.github/market-runs/china-release92-cleanup.json';
export const RELEASE92_CLEANUP_OPERATION = 'finish-release92-host-and-image-cleanup';
export const RELEASE92_CLEANUP_WORKFLOW = '.github/workflows/china-release92-cleanup.yml';
export const RELEASE92_CLEANUP_CI = '.github/workflows/verify-china-release92-cleanup.yml';
export const RELEASE92_CLEANUP_REPORT = 'release92-cleanup-completion.json';
export const RELEASE92_CLEANUP_PINS = Object.freeze({
  repository: 'jeep-jim/AvtoCena', repositoryId: 1289722938,
  controller: '127281a17a4de2979a07ce08b397b695ab8ce0bc',
  controllerTree: '37ab46df0612f4546dd1b9831c55523aaf5d5f75',
  releaseMarker: '4251ceefd888ba10db759a36e12aab1e2bbccb0e',
  releaseMarkerTree: 'b10a7573acc7d458148699b864867d75e36e0611',
  releaseRun: '46849899162', releaseNumber: 92, releaseJob: '143351622231',
  releaseWorkflow: '.github/workflows/catalog-next-china-photo-release.yml',
  resultArtifact: '15590491913', resultBytes: 52244,
  resultDigest: 'sha256:16c438e8aa2d3d45133e2533f9b593fb0623ab6264e2b42d7eee4bef27f7502b',
  requiredCi: '46846709751', requiredCiNumber: 182, requiredCiJob: '143340746039',
  codeCiWorkflow: '.github/workflows/verify-china-photo-code.yml',
  ciArtifact: '15587349084', ciArtifactBytes: 4663476,
  ciArtifactDigest: 'sha256:39c7c692227b36b17f613c7c46bc484f7eec17100eff07003f6b046cba3a534c',
  runtime: 'cf1a2c03a1b36a46e7784aed801223fd161279fb',
  runtimeTree: '6f625ea7ef274b0562f917ba4c963b52181a87c2',
  image: 'sha256:00f48577c52c64a707b49b574e127e1eabf755bc1ebaee117a431c0bb026e23b',
  retainedRuntime: '1fb5f54ff219af88c59ef3bef20f40825fd2ec56',
  retainedImage: 'sha256:b5dccf068d69fce0e8d03855f92c9150269a7c91126f42ac18566987889f4442',
  generation: 'gen_china_46686695610_1',
  manifest: '91b26963c051c8ef6d34c45ba65eb5a80ce5f7b2370043278bc42398d41b5c7a',
  sourceCursor: 13474449, sourceObservedAt: '2026-12-01T16:22:46.133Z',
  pricingRuntime: '64c6338e0db23c8999096bceefbf113c0136fe15',
  pricingTree: 'd2fc1f171316bfb0dc76f09e90409d4d7336f6b3',
  calculationVersion: '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90',
});
const P = RELEASE92_CLEANUP_PINS;
export const RELEASE92_CLEANUP_SOURCE_FILES = Object.freeze([
  'scripts/catalog-next/release92-cleanup-entry.mjs',
  'tests/catalog-next-release92-cleanup-entry.test.mjs',
  RELEASE92_CLEANUP_CI, RELEASE92_CLEANUP_WORKFLOW,
]);
const CHECKPOINT_FILES = new Set(['AGENTS.md', 'docs/markets/current.md',
  'docs/operations/2026-12-02-selection-usability.json', 'docs/operations/2026-12-02-staff-selection-entry.json']);
const LEASE_MS = 20 * 60000, HEARTBEAT_MS = 30000, JOB_MS = 30 * 60000, FINALIZE_MS = 120000;
const SHA = /^[a-f0-9]{40}$/, ID = /^[1-9]\d{0,19}$/;
const need = (ok, code) => { if (!ok) throw Error('release92_cleanup_' + code); };
const hash = raw => createHash('sha256').update(raw).digest('hex');
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const digest = value => hash(JSON.stringify(ordered(value)));
const equal = (a, b) => JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));
const sameObservation = (a, b) => a?.found === b?.found && a?.etag === b?.etag && a?.sha256 === b?.sha256;
const fingerprints = view => Object.fromEntries(['accepted', 'intent'].map(name => [name,
  {bodySha256: view[name].sha256, etagSha256: hash(view[name].etag), observationSha256: digest(view[name])}]));
const integer = value => Number.isSafeInteger(value) && value >= 0;
const instant = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(value)
  && Number.isFinite(Date.parse(value));
const LOCAL_CODES = new Set(['arguments', 'source', 'invocation', 'metadata', 'ci', 'artifact', 'deadline',
  'privacy', 'lease', 'state', 'changed', 'host_cleanup', 'image_cleanup', 'report', 'already_started']);
export function release92CleanupSafeError(error) {
  try {
    if (!error || !['object', 'function'].includes(typeof error) || types.isProxy(error)) return 'operation_failed';
    const value = Object.getOwnPropertyDescriptor(error, 'message')?.value;
    if (typeof value === 'string' && value.startsWith('release92_cleanup_') && LOCAL_CODES.has(value.slice(18))) return value.slice(18);
    if (typeof value === 'string' && /^china_(?:state|private|retention)_/.test(value)) return 'authority_unavailable';
    return 'operation_failed';
  } catch { return 'operation_failed'; }
}
const gitAt = root => args => {
  try { return execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000, maxBuffer: 1024 * 1024,
      env: {PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'}}); }
  catch { throw Error('release92_cleanup_source'); }
};
function parent(git, revision) {
  const header = git(['cat-file', 'commit', revision]).split('\n\n', 1)[0];
  const rows = header.split('\n').filter(line => line.startsWith('parent '));
  need(rows.length === 1, 'source'); return rows[0].slice(7);
}
function changes(git, from, to) {
  const fields = git(['diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--name-status', '-z', from, to, '--']).split('\0');
  need(fields.pop() === '' && fields.length % 2 === 0, 'source');
  return Array.from({length: fields.length / 2}, (_, i) => [fields[i * 2], fields[i * 2 + 1]]);
}
/** All original executable/configuration bytes are frozen to 127. Only these
 * four new files and four named status documents may differ in its successor. */
export function verifyRelease92FrozenSource({root = ROOT, approvedSourceSha, checkoutSha = approvedSourceSha, git = gitAt(root)}) {
  need(SHA.test(approvedSourceSha ?? '') && SHA.test(checkoutSha ?? ''), 'source');
  need(git(['rev-parse', '--verify', 'HEAD']).trim() === checkoutSha
    && git(['status', '--porcelain', '--untracked-files=no']).trim() === '', 'source');
  need(git(['rev-parse', P.controller + '^{tree}']).trim() === P.controllerTree
    && git(['rev-parse', P.releaseMarker + '^{tree}']).trim() === P.releaseMarkerTree
    && parent(git, P.releaseMarker) === P.controller, 'source');
  // A focused CI correction may fast-forward normally. The complete final
  // delta is still restricted below; no historical executable can differ.
  git(['merge-base', '--is-ancestor', P.releaseMarker, approvedSourceSha]);
  need(equal(changes(git, P.controller, P.releaseMarker), [['M', '.github/market-runs/catalog-next-china-photo-release.json']]), 'source');
  const delta = changes(git, P.releaseMarker, approvedSourceSha);
  need(RELEASE92_CLEANUP_SOURCE_FILES.every(file => delta.some(([status, name]) => status === 'A' && name === file))
    && delta.every(([status, name]) => status === 'A' && RELEASE92_CLEANUP_SOURCE_FILES.includes(name)
      || status === 'M' && CHECKPOINT_FILES.has(name))
    && new Set(delta.map(row => row[1])).size === delta.length, 'source');
  for (const file of RELEASE92_CLEANUP_SOURCE_FILES) {
    const row = git(['ls-tree', '-z', approvedSourceSha, '--', file]);
    need(row.startsWith('100644 blob ') && row.endsWith('\t' + file + '\0') && row.split('\0').length === 2, 'source');
  }
  return Object.freeze({frozenController: P.controller, frozenTree: P.controllerTree,
    approvedSourceSha, originalExecutableBytesUnchanged: true, changedPaths: delta.map(row => row[1])});
}
async function githubJson(suffix, {environment, fetcher}) {
  need(typeof environment.GITHUB_TOKEN === 'string' && environment.GITHUB_TOKEN.length > 0, 'metadata');
  const response = await fetcher('https://api.github.com/repos/' + P.repository + '/' + suffix, {
    headers: {accept: 'application/vnd.github+json', authorization: 'Bearer ' + environment.GITHUB_TOKEN,
      'x-github-api-version': '2022-11-28'}, redirect: 'error', signal: AbortSignal.timeout(15000)});
  need(response.status === 200, 'metadata');
  const chunks = []; let size = 0;
  for await (const chunk of response.body ?? []) { size += chunk.byteLength; need(size <= 1024 * 1024, 'metadata'); chunks.push(Buffer.from(chunk)); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw Error('release92_cleanup_metadata'); }
}
function checkedRun(run, {id, sha, workflow, number}) {
  need(run && ID.test(String(run.id ?? '')) && (id === undefined || String(run.id) === id)
    && (number === undefined || run.run_number === number) && run.head_sha === sha && run.path === workflow
    && run.repository?.id === P.repositoryId && run.repository?.full_name === P.repository
    && run.head_repository?.id === P.repositoryId && run.head_repository?.full_name === P.repository
    && run.head_branch === 'main' && run.event === 'push' && run.run_attempt === 1
    && run.status === 'completed' && run.conclusion === 'success', 'metadata');
  return run;
}
function checkedJob(job, {id, run, sha, name}) {
  need(job && ID.test(String(job.id ?? '')) && (id === undefined || String(job.id) === id)
    && String(job.run_id) === String(run.id) && job.run_attempt === 1 && job.head_sha === sha && job.name === name
    && job.status === 'completed' && job.conclusion === 'success'
    && instant(job.started_at) && instant(job.completed_at) && Date.parse(job.completed_at) >= Date.parse(job.started_at), 'metadata');
  return job;
}
function checkedArtifact(value, {id, run, sha, name, bytes, digest: expectedDigest}) {
  need(value && String(value.id) === id && value.name === name && value.size_in_bytes === bytes
    && value.digest === expectedDigest && value.expired === false && String(value.workflow_run?.id) === run
    && value.workflow_run.head_sha === sha && value.workflow_run.head_branch === 'main'
    && value.workflow_run.repository_id === P.repositoryId && value.workflow_run.head_repository_id === P.repositoryId, 'artifact');
  return {id, name, bytes, digest: expectedDigest};
}
async function requiredCi(workflow, source, context) {
  const collection = await githubJson('actions/workflows/' + path.basename(workflow)
    + '/runs?branch=main&event=push&head_sha=' + source + '&per_page=20', context);
  need(collection?.total_count === 1 && Array.isArray(collection.workflow_runs) && collection.workflow_runs.length === 1, 'ci');
  const run = checkedRun(collection.workflow_runs[0], {sha: source, workflow});
  const jobs = await githubJson('actions/runs/' + run.id + '/jobs?filter=latest&per_page=100', context);
  need(jobs?.total_count === 1 && Array.isArray(jobs.jobs) && jobs.jobs.length === 1, 'ci');
  const job = checkedJob(jobs.jobs[0], {run, sha: source, name: 'verify'});
  return {runId: String(run.id), jobId: String(job.id), workflow, sourceSha: source, attempt: 1, conclusion: 'success'};
}
export async function verifyRelease92OriginalAuthority({environment = process.env, fetcher = globalThis.fetch} = {}) {
  const context = {environment, fetcher};
  const release = checkedRun(await githubJson('actions/runs/' + P.releaseRun, context), {
    id: P.releaseRun, sha: P.releaseMarker, workflow: P.releaseWorkflow, number: P.releaseNumber});
  const releaseJob = checkedJob(await githubJson('actions/jobs/' + P.releaseJob, context), {
    id: P.releaseJob, run: release, sha: P.releaseMarker, name: 'release'});
  const originalArtifact = checkedArtifact(await githubJson('actions/artifacts/' + P.resultArtifact, context), {
    id: P.resultArtifact, run: P.releaseRun, sha: P.releaseMarker, name: 'china-photo-code-release-result', bytes: P.resultBytes, digest: P.resultDigest});
  const ci182 = checkedRun(await githubJson('actions/runs/' + P.requiredCi, context), {
    id: P.requiredCi, sha: P.controller, workflow: P.codeCiWorkflow, number: P.requiredCiNumber});
  checkedJob(await githubJson('actions/jobs/' + P.requiredCiJob, context), {id: P.requiredCiJob, run: ci182, sha: P.controller, name: 'verify'});
  const ciArtifact = checkedArtifact(await githubJson('actions/artifacts/' + P.ciArtifact, context), {id: P.ciArtifact, run: P.requiredCi,
    sha: P.controller, name: 'selection-social-preview-fixtures', bytes: P.ciArtifactBytes, digest: P.ciArtifactDigest});
  return {originalArtifact, originalJobStartedAt: releaseJob.started_at, originalJobCompletedAt: releaseJob.completed_at,
    frozenControllerCi: {runId: P.requiredCi, jobId: P.requiredCiJob, sourceSha: P.controller, attempt: 1, conclusion: 'success', artifact: ciArtifact}};
}
/** Production defaults are fixed. Injectable functions are offline test
 * capabilities only, never selected by workflow inputs or environment flags. */
export async function verifyRelease92CleanupInvocation({root = ROOT, environment = process.env,
  fetcher = globalThis.fetch, git = gitAt(root), markerVerifier = verifyReadonlyInvocation, now = Date.now} = {}) {
  need(environment.GITHUB_REPOSITORY === P.repository && environment.GITHUB_REPOSITORY_ID === String(P.repositoryId)
    && environment.GITHUB_REF === 'refs/heads/main' && environment.GITHUB_RUN_ATTEMPT === '1'
    && environment.GITHUB_EVENT_NAME === 'push' && environment.GITHUB_JOB === 'cleanup'
    && environment.GITHUB_WORKFLOW_REF === P.repository + '/' + RELEASE92_CLEANUP_WORKFLOW + '@refs/heads/main'
    && ID.test(environment.GITHUB_RUN_ID ?? '') && SHA.test(environment.GITHUB_SHA ?? ''), 'invocation');
  const invocation = markerVerifier({root, env: environment, markerPath: RELEASE92_CLEANUP_MARKER, operation: RELEASE92_CLEANUP_OPERATION});
  need(invocation?.version === 1 && invocation.event === 'push' && invocation.sourceSha === environment.GITHUB_SHA
    && invocation.markerPath === RELEASE92_CLEANUP_MARKER && parent(git, invocation.sourceSha) === invocation.approvedSourceSha
    && equal(changes(git, invocation.approvedSourceSha, invocation.sourceSha), [['A', RELEASE92_CLEANUP_MARKER]]), 'invocation');
  const frozen = verifyRelease92FrozenSource({root, approvedSourceSha: invocation.approvedSourceSha, checkoutSha: invocation.sourceSha, git});
  const context = {environment, fetcher};
  const original = await verifyRelease92OriginalAuthority(context);
  const focusedCi = await requiredCi(RELEASE92_CLEANUP_CI, invocation.approvedSourceSha, context);
  const currentCodeCi = await requiredCi(P.codeCiWorkflow, invocation.approvedSourceSha, context);
  const ownJobs = await githubJson('actions/runs/' + environment.GITHUB_RUN_ID + '/jobs?filter=latest&per_page=100', context);
  need(ownJobs?.total_count === 1 && Array.isArray(ownJobs.jobs) && ownJobs.jobs.length === 1, 'deadline');
  const job = ownJobs.jobs[0], started = Date.parse(job.started_at), clock = now();
  need(ID.test(String(job.id ?? '')) && job.name === 'cleanup' && String(job.run_id) === environment.GITHUB_RUN_ID && job.run_attempt === 1
    && job.head_sha === invocation.sourceSha && job.status === 'in_progress' && job.conclusion === null
    && Number.isFinite(started) && started <= clock && clock < started + JOB_MS - FINALIZE_MS, 'deadline');
  return Object.freeze({...invocation, frozen, ...original, focusedCi, currentCodeCi,
    jobId: String(job.id), deadlineAt: new Date(started + JOB_MS - FINALIZE_MS).toISOString()});
}

export function checkedRelease92Publication(view, admission) {
  need(inspectChinaPublicationState(view).status === 'resolved', 'state');
  const accepted = view.accepted.value, intent = view.intent.value;
  need(accepted?.pending === null && intent?.status === 'committed' && intent.transition === 'code-update'
    && equal(intent.owner, {runId: P.releaseRun, attempt: '1', revision: P.releaseMarker}), 'state');
  const current = validateChinaGenerationReference(accepted.current, {requireAccepted: true});
  const rollback = validateChinaGenerationReference(accepted.rollback, {requireAccepted: true});
  need(current.runtimeSha === P.runtime && current.imageId === P.image && rollback.runtimeSha === P.retainedRuntime
    && rollback.imageId === P.retainedImage && current.pricingRuntimeSha === P.pricingRuntime
    && current.generationId === P.generation && current.generationManifestSha256 === P.manifest
    && current.sourceCursor === P.sourceCursor && current.sourceObservedAt === P.sourceObservedAt, 'state');
  const {proof, ...candidate} = current;
  need(equal(candidate, intent.candidate) && equal(rollback, intent.previous.value?.current)
    && accepted.revision === intent.previous.value.revision + 2 && accepted.commit.nonce === intent.nonce
    && accepted.commit.intentSha256 === digest({...intent, status: 'pending', resolution: null})
    && accepted.commit.previousETag === intent.previous.etag && accepted.commit.previousStateSha256 === intent.previous.sha256
    && intent.resolution.hostReceiptSha256 === proof.hostReceiptSha256, 'state');
  need(instant(admission?.originalJobStartedAt) && instant(admission?.originalJobCompletedAt)
    && Date.parse(accepted.commit.acceptedAt) >= Date.parse(admission.originalJobStartedAt)
    && Date.parse(accepted.commit.acceptedAt) <= Date.parse(admission.originalJobCompletedAt), 'state');
  const target = validateChinaGenerationReference(intent.previous.value.rollback, {requireAccepted: true});
  need(![current.imageId, rollback.imageId].includes(target.imageId)
    && ![current.runtimeSha, rollback.runtimeSha].includes(target.runtimeSha), 'state');
  return {current, rollback, target, witnessSha256: digest({accepted: view.accepted, intent: view.intent})};
}
function hostResult(value) {
  need(value && !types.isProxy(value) && Object.keys(value).sort().join(',') === 'completed,filesDeleted,freedBytes,retiredContainers'
    && value.completed === true && integer(value.retiredContainers) && value.retiredContainers <= 1
    && integer(value.filesDeleted) && integer(value.freedBytes), 'host_cleanup');
  return {completed: true, retiredContainers: value.retiredContainers, filesDeleted: value.filesDeleted, freedBytes: value.freedBytes};
}
async function plans(root) {
  const [pricingPlan, servingPlan] = await Promise.all(['china-plan.json', 'china-code-serving-plan.json']
    .map(async file => JSON.parse(await fs.readFile(path.join(root, '.github/operations/catalog-next', file)))));
  need(pricingPlan.runtimeSha === P.pricingRuntime && pricingPlan.runtimeTree === P.pricingTree && isSelectionEntryProfile(servingPlan)
    && servingPlan.runtimeSha === P.runtime && servingPlan.runtimeTree === P.runtimeTree
    && servingPlan.retainedRuntime === P.retainedRuntime && SELECTION_ENTRY_RETAINED_IMAGE === P.retainedImage
    && servingPlan.pricingRuntimeSha === P.pricingRuntime && servingPlan.pricingRuntimeTree === P.pricingTree, 'source');
  return {pricingPlan, servingPlan};
}
const heartbeat = (fn, ms) => { const timer = setInterval(fn, ms); timer.unref?.(); return () => clearInterval(timer); };
/** This entry has no reserve/commit/abort, supplier, source preparation, image
 * build, staging, activation or generation-GC capability. It never rewrites the
 * original cycle receipt. A failed/uncertain phase is not retried in this run. */
export async function runRelease92Cleanup({root = ROOT, environment = process.env, capabilities = {},
  now = () => new Date().toISOString(), scheduleHeartbeat = heartbeat, fetcher = globalThis.fetch} = {}) {
  const defaults = {
    verifyInvocation: args => verifyRelease92CleanupInvocation(args), readPlans: plans,
    createStorage: args => createChinaStateStorage({...args, retryTransientReads: true}),
    createMaintenance: args => { const release = createChinaDailyRelease({...args, servingRoot: args.root});
      return Object.freeze({retireHost: release.retireHost, retireTerminalAppImage: release.retireTerminalAppImage}); },
    async begin() {
      let absent = false;
      try { await fs.lstat(path.join(root, RELEASE92_CLEANUP_REPORT)); }
      catch (error) { if (error?.code === 'ENOENT') absent = true; }
      need(absent, 'already_started');
      const handle = await fs.open(path.join(root, RELEASE92_CLEANUP_REPORT + '.once'), 'wx', 0o600);
      try { await handle.writeFile('release92-cleanup-once\n'); await handle.sync(); } finally { await handle.close(); } },
    writeReport: value => fs.writeFile(path.join(root, RELEASE92_CLEANUP_REPORT), JSON.stringify(value, null, 2) + '\n', {flag: 'wx', mode: 0o600}),
  };
  need(capabilities && Object.keys(capabilities).every(key => Object.hasOwn(defaults, key) && typeof capabilities[key] === 'function')
    && typeof now === 'function' && typeof scheduleHeartbeat === 'function' && typeof fetcher === 'function', 'arguments');
  const use = {...defaults, ...capabilities};
  const report = {version: 1, kind: 'release92-cleanup-completion-v1', market: 'china', completed: false, status: 'starting',
    originalRelease: {runId: P.releaseRun, jobId: P.releaseJob, attempt: 1, markerSha: P.releaseMarker, controllerSha: P.controller},
    originalCleanupPendingPreserved: true, sourceRequests: 0, sourcePreparations: 0, applicationBuilds: 0,
    publicationReservations: 0, acceptedStateWrites: 0, intentStateWrites: 0, generationWrites: 0,
    otherMarketWrites: 0, encyclopediaWrites: 0, leaseAcquired: false, leaseReleased: false};
  let state, lease, expected, admission, stopHeartbeat, authorityFailure, attemptedAcquire = false, phase = 'admission';
  let heartbeatPending = false, queue = Promise.resolve();
  const nonce = randomBytes(16).toString('hex');
  const at = () => { const value = now(); need(instant(value), 'arguments'); return value; };
  const serial = work => { const result = queue.then(work); queue = result.catch(() => {}); return result; };
  const pair = async () => { const [accepted, intent] = await Promise.all([state.read('accepted'), state.read('intent')]); return {accepted, intent}; };
  async function verifyLease() {
    if (authorityFailure) throw authorityFailure;
    need(Date.parse(at()) < Date.parse(admission.deadlineAt), 'deadline');
    const fresh = await state.read('lease'), clock = Date.parse(at());
    need(clock < Date.parse(admission.deadlineAt), 'deadline');
    need(lease && sameObservation(fresh, lease) && fresh.value.status === 'held' && Date.parse(fresh.value.expiresAt) > clock, 'lease');
    if (Date.parse(lease.value.expiresAt) - clock <= LEASE_MS / 2)
      lease = await state.renewLease({lease, expiresAt: new Date(clock + LEASE_MS).toISOString()});
    const verifiedAt = at(), verifiedClock = Date.parse(verifiedAt);
    need(verifiedClock < Date.parse(admission.deadlineAt), 'deadline');
    need(Date.parse(lease.value.expiresAt) > verifiedClock, 'lease');
    if (report.lease) Object.assign(report.lease, {lastVerifiedAt: verifiedAt, lastExpiresAt: lease.value.expiresAt,
      lastHeldObservationSha256: lease.sha256, freshVerifications: report.lease.freshVerifications + 1});
  }
  const readState = () => serial(async () => {
    await verifyLease(); const view = await pair();
    need(Date.parse(at()) < Date.parse(admission.deadlineAt), 'deadline');
    await verifyLease();
    need(expected && sameObservation(view.accepted, expected.accepted) && sameObservation(view.intent, expected.intent), 'changed');
    checkedRelease92Publication(view, admission); return view;
  });
  const assertAuthority = async () => { await readState(); };
  try {
    report.startedAt = at();
    admission = await use.verifyInvocation({root, environment, fetcher, now: () => Date.parse(at())});
    need(admission?.version === 1 && admission.event === 'push' && admission.sourceSha === environment.GITHUB_SHA
      && SHA.test(admission.approvedSourceSha ?? '') && ID.test(environment.GITHUB_RUN_ID ?? '')
      && environment.GITHUB_RUN_ATTEMPT === '1' && instant(admission.deadlineAt)
      && Date.parse(admission.deadlineAt) > Date.parse(at()) && Date.parse(admission.deadlineAt) - Date.parse(at()) <= JOB_MS - FINALIZE_MS, 'invocation');
    report.invocation = {runId: environment.GITHUB_RUN_ID, attempt: 1, markerSha: admission.sourceSha,
      approvedSourceSha: admission.approvedSourceSha, jobId: admission.jobId};
    report.originalResultArtifact = admission.originalArtifact;
    report.requiredCi = {frozenController: admission.frozenControllerCi, focused: admission.focusedCi, currentCode: admission.currentCodeCi};
    report.sourceAuthority = admission.frozen;
    report.deadlineAt = admission.deadlineAt;
    try { await use.begin(); } catch { throw Error('release92_cleanup_already_started'); }
    const plan = await use.readPlans(root);
    const storage = chinaRetentionLeaseOnlyStorage(await use.createStorage({environment, fetcher}));
    need((await storage.assertPrivateBucket())?.verified === true, 'privacy');
    state = createChinaState({storage, now: at});
    const previous = await state.read('lease'), clock = Date.parse(at());
    need(clock < Date.parse(admission.deadlineAt), 'deadline');
    if (previous.value?.status === 'held' && Date.parse(previous.value.expiresAt) > clock) {
      report.status = 'lease_busy'; return report;
    }
    phase = 'lease'; attemptedAcquire = true;
    lease = await state.acquireLease({previous, owner: {runId: environment.GITHUB_RUN_ID, attempt: '1', revision: admission.sourceSha},
      nonce, expiresAt: new Date(clock + LEASE_MS).toISOString()});
    report.leaseAcquired = true;
    report.lease = {owner: {...lease.value.owner}, epoch: lease.value.epoch, nonceSha256: hash(nonce),
      acquiredAt: lease.value.acquiredAt, initialExpiresAt: lease.value.expiresAt, freshVerifications: 0};
    stopHeartbeat = scheduleHeartbeat(() => {
      if (heartbeatPending || authorityFailure) return;
      heartbeatPending = true;
      void serial(verifyLease).catch(error => { authorityFailure ??= error; }).finally(() => { heartbeatPending = false; });
    }, HEARTBEAT_MS);
    need(typeof stopHeartbeat === 'function', 'arguments');
    phase = 'state'; expected = await pair();
    const bound = checkedRelease92Publication(expected, admission);
    await assertAuthority();
    report.witnessSha256 = bound.witnessSha256;
    report.initialState = fingerprints(expected);
    report.acceptedStateSha256 = expected.accepted.sha256; report.intentStateSha256 = expected.intent.sha256;
    report.acceptedReceiptSha256 = bound.current.proof.hostReceiptSha256;
    report.originalIntentOwner = {...expected.intent.value.owner};
    report.originalIntentNonceSha256 = hash(expected.intent.value.nonce);
    report.retiredTarget = {derivedFrom: 'committed-intent.previous.rollback', runtimeSha: bound.target.runtimeSha,
      imageId: bound.target.imageId, hostReceiptSha256: bound.target.proof.hostReceiptSha256};
    report.protected = {currentRuntimeSha: bound.current.runtimeSha, currentImageId: bound.current.imageId,
      rollbackRuntimeSha: bound.rollback.runtimeSha, rollbackImageId: bound.rollback.imageId,
      generationId: bound.current.generationId, generationManifestSha256: bound.current.generationManifestSha256,
      rollbackGenerationId: bound.rollback.generationId, rollbackGenerationManifestSha256: bound.rollback.generationManifestSha256,
      pricingRuntimeSha: bound.current.pricingRuntimeSha, sourceCursor: bound.current.sourceCursor, sourceObservedAt: bound.current.sourceObservedAt};
    const maintenance = use.createMaintenance({root, runnerTemp: environment.RUNNER_TEMP, environment,
      controllerSha: P.controller, ...plan});
    need(maintenance && Object.keys(maintenance).sort().join(',') === 'retireHost,retireTerminalAppImage'
      && typeof maintenance.retireHost === 'function' && typeof maintenance.retireTerminalAppImage === 'function', 'arguments');
    phase = 'host_cleanup';
    report.hostCleanup = hostResult(await maintenance.retireHost({previousAccepted: expected.intent.value.previous,
      acceptedPublication: expected, readState, assertAuthority}));
    await assertAuthority();
    phase = 'image_cleanup';
    const image = checkedTerminalAppImageCleanupReport(await maintenance.retireTerminalAppImage({publication: expected, readState, assertAuthority}));
    need(image.witnessSha256 === bound.witnessSha256 && image.runtimeSha === bound.target.runtimeSha
      && image.imageId === bound.target.imageId && image.status !== 'not_applicable', 'image_cleanup');
    report.appImageCleanup = image;
    const finalView = await readState();
    report.finalState = fingerprints(finalView);
    report.finalWitnessSha256 = digest(finalView);
    report.protectedStateUnchanged = true; report.completed = true; report.status = 'complete';
  } catch (error) {
    report.completed = false; report.status = 'pending';
    report.failure = {phase, code: release92CleanupSafeError(error)};
    if (phase === 'image_cleanup') report.appImageCleanup = terminalAppImageCleanupPending(error);
    if (phase === 'host_cleanup' && report.hostCleanup === undefined) report.hostCleanup = {completed: false, uncertain: true};
  } finally {
    stopHeartbeat?.(); await queue;
    if (state && attemptedAcquire) {
      try {
        if (!lease) {
          const observed = await state.read('lease');
          if (observed.value?.status === 'held' && observed.value.nonce === nonce
            && equal(observed.value.owner, {runId: environment.GITHUB_RUN_ID, attempt: '1', revision: admission.sourceSha})) {
            lease = observed; report.leaseAcquired = true;
          }
        }
        if (lease) { const released = await state.releaseLease({lease}); report.leaseReleased = true;
          report.leaseRelease = {status: released.value.status, releasedAt: released.value.releasedAt,
            epoch: released.value.epoch, owner: {...released.value.owner}, nonceSha256: hash(released.value.nonce),
            observationSha256: released.sha256}; }
        else report.leaseReleasePending = true;
      } catch { report.leaseReleasePending = true; }
    }
    if (report.leaseReleasePending || authorityFailure) { report.completed = false; report.status = 'pending';
      report.failure ??= {phase: report.leaseReleasePending ? 'lease_release' : 'authority',
        code: authorityFailure ? release92CleanupSafeError(authorityFailure) : 'authority_unavailable'}; }
    report.finishedAt = at();
    try { await use.writeReport(report); }
    catch { report.completed = false; report.status = 'pending'; report.failure = {phase: 'report', code: 'report'}; }
  }
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3 && ['--verify-source', '--verify', '--run'].includes(process.argv[2]), 'arguments');
    if (process.argv[2] === '--verify-source') {
      need(process.env.GITHUB_REPOSITORY === P.repository && process.env.GITHUB_REPOSITORY_ID === String(P.repositoryId)
        && process.env.GITHUB_REF === 'refs/heads/main' && process.env.GITHUB_RUN_ATTEMPT === '1'
        && process.env.GITHUB_EVENT_NAME === 'push', 'invocation');
      const frozen = verifyRelease92FrozenSource({approvedSourceSha: process.env.GITHUB_SHA});
      const authority = await verifyRelease92OriginalAuthority();
      console.log(JSON.stringify({...frozen, ...authority}));
    } else if (process.argv[2] === '--verify') {
      const value = await verifyRelease92CleanupInvocation();
      console.log(JSON.stringify({verified: true, frozenController: P.controller, approvedSourceSha: value.approvedSourceSha,
        originalRunId: P.releaseRun, focusedCi: value.focusedCi, currentCodeCi: value.currentCodeCi, deadlineAt: value.deadlineAt}));
    } else {
      const result = await runRelease92Cleanup(); console.log(JSON.stringify(result));
      if (!result.completed) process.exitCode = 1;
    }
  } catch (error) { console.error(JSON.stringify({kind: 'release92-cleanup-admission-failure-v1', code: release92CleanupSafeError(error)})); process.exitCode = 1; }
}
