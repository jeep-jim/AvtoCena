import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash, randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {types} from 'node:util';
import {createChinaStateStorage, createChinaState, inspectChinaPublicationState,
  validateChinaGenerationReference, validateChinaCodeTransition} from './china-state.mjs';
import {openChinaSshSession} from './release-ssh.mjs';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {verifyFrozenSpeedBaselines} from '../verify-frozen-speed-baselines.mjs';

export const EXACT = Object.freeze({
  runId: '46569675646', attempt: '1', controllerSha: 'e0723b9847751f5a73ad3b9c447940f4739e6ba1',
  runtimeSha: '27558a99671fadc349669e9b4ad2e1010fbb6dd0',
  imageId: 'sha256:be0ce5d72a55eb2d19e656129547746e08f7bf953dd9de50db0b46b81ca6c887',
  nonce: '6d91d303d31e001c38818eabac75e6c9',
  generationId: 'gen_china_46238032535_1',
  manifestSha256: 'c531279bb1425dbaf0c60fa69ffc2275cc4009d663a6288a7ce418ca6f36fba8',
  sourceCursor: 13419978, sourceObservedAt: '2026-11-29T08:36:05.310Z',
  pricingRuntimeSha: '64c6338e0db23c8999096bceefbf113c0136fe15',
  previousRuntime: '6c0abce91fd092c3d556149ead931d9b41d1430f',
  previousImage: 'sha256:4851c70cff38995ee68c767e008c8398a3f40c9d87c1226b738a31833b10b97b',
  liveReportSha256: 'ee965cbbb1dce2fc0ca53fccfa89feae688094a6866269417503e09b419d9c2b',
  calculationVersion: '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90',
});
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const MARKER = '.github/market-runs/china-reconcile-accepted-code-46569675646.json';
const WORKFLOW = 'jeep-jim/AvtoCena/.github/workflows/china-reconcile-accepted-code-46569675646.yml@refs/heads/main';
const POLICY = 'japan-functional-observed-timing-v1', COUNT = 'japan-source-count-v1', SCOPE = 'catalog-japan-stability-v1';
const need = (value, code) => { if (!value) throw Error('china_exact_accepted_reconcile_' + code); };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
const equal = (a, b) => JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));
const same = (a, b) => a.found === b.found && a.etag === b.etag && a.sha256 === b.sha256;
const SAFE_ERRORS = new Set([
  ...['workflow', 'original_intent', 'previous_pair', 'unrecoverable_state', 'accepted_missing', 'reserved_pair',
    'committed_pair', 'resolved_outcome', 'host_outcome', 'host_proof_bytes', 'host_proof_hash', 'speed_bytes',
    'details_bytes', 'original_live_report', 'host_proof_json', 'speed_json', 'details_json', 'host_proof_binding',
    'report_hashes', 'browser_binding', 'public_identity', 'public_health', 'public_health_body', 'public_health_bound',
    'public_health_json', 'public_service', 'lease_busy', 'state_changed', 'lease_lost', 'lease_changed',
    'stored_proof_changed', 'not_resolved', 'lease_release_unconfirmed', 'host_not_read_only', 'privacy', 'ssh_key',
    'arguments', 'unverified'].map(code => 'china_exact_accepted_reconcile_' + code),
  ...['conflict', 'write_not_committed', 'lease_held', 'lease_not_active', 'lease_request', 'lease',
    'observation', 'observation_binding', 'accepted_state', 'intent', 'reference_binding', 'code_update_data_identity',
    'count_acceptance_scope', 'host_binding', 'browser_binding', 'acceptance_intent', 'report_hashes',
    'storage_transport', 'storage_response_incomplete', 'storage_configuration', 'storage_credentials',
    'storage_response_size', 'bucket_acl', 'object_acl', 'read', 'canonical_document', 'write_failed',
    'privacy_not_checked', 'privacy_changed', 'resolution_unproved', 'reservation', 'intent_not_pending']
    .map(code => 'china_state_' + code),
  ...['recovery_identity', 'recovery_plan', 'recovery_receipt', 'recovery_conflict', 'recovery_browser',
    'recovery_code_receipt', 'recovery_serving_changed', 'recovery_after_init', 'recovery_rollback']
    .map(code => 'china_host_' + code),
  ...['exit', 'remote_error', 'transport', 'closed', 'input', 'request_order', 'timeout']
    .map(code => 'china_ssh_' + code),
  ...['repository', 'ref_or_attempt', 'event', 'head_format', 'fixed_profile', 'git_unverified', 'head_mismatch',
    'manual_source', 'marker_regular_file', 'marker_json', 'marker_contract', 'approved_parent', 'marker_only_diff',
    'push_event_unverified', 'push_transition'].map(code => 'readonly_invocation_' + code),
]);
export function safeError(error) {
  // Never read arbitrary getters, Proxy traps, causes or toJSON on an error.
  if (!error || !['object', 'function'].includes(typeof error) || types.isProxy(error))
    return 'china_exact_accepted_reconcile_unverified';
  const descriptor = Object.getOwnPropertyDescriptor(error, 'message');
  return descriptor && Object.hasOwn(descriptor, 'value') && typeof descriptor.value === 'string'
    && SAFE_ERRORS.has(descriptor.value) ? descriptor.value : 'china_exact_accepted_reconcile_unverified';
}
const failureReports = new WeakMap();
const timing = value => value?.timingPolicy === POLICY && value.speedGateRequired === false
  && value.speedPassed === null && value.timingObserved === true;

export function verifyInvocation(env = process.env) {
  need(env.GITHUB_EVENT_NAME === 'push' && env.GITHUB_WORKFLOW_REF === WORKFLOW && env.GITHUB_JOB === 'reconcile', 'workflow');
  const invocation = verifyReadonlyInvocation({root: ROOT, env, markerPath: MARKER,
    operation: 'reconcile-exact-accepted-code-46569675646'});
  verifyFrozenSpeedBaselines(ROOT);
  return invocation;
}

export function checkedTargetView(view) {
  const status = inspectChinaPublicationState(view).status;
  const intent = view.intent.value, previous = intent?.previous?.value, candidate = intent?.candidate;
  need(view.intent.found && intent.transition === 'code-update' && intent.nonce === EXACT.nonce
    && intent.owner.runId === EXACT.runId && intent.owner.attempt === EXACT.attempt
    && intent.owner.revision === EXACT.controllerSha && candidate.runtimeSha === EXACT.runtimeSha
    && candidate.imageId === EXACT.imageId && candidate.generationId === EXACT.generationId
    && candidate.generationManifestSha256 === EXACT.manifestSha256 && candidate.sourceCursor === EXACT.sourceCursor
    && candidate.sourceObservedAt === EXACT.sourceObservedAt && candidate.pricingRuntimeSha === EXACT.pricingRuntimeSha, 'original_intent');
  need(intent.previous.found && previous?.pending === null && previous.current?.runtimeSha === EXACT.previousRuntime
    && previous.current.imageId === EXACT.previousImage && previous.rollback !== null, 'previous_pair');
  validateChinaCodeTransition(candidate, previous.current);
  need(['reserved', 'accepted_needs_finalization', 'resolved'].includes(status), 'unrecoverable_state');
  need(view.accepted.found, 'accepted_missing');
  const accepted = view.accepted.value;
  if (status === 'reserved') {
    need(intent.status === 'pending' && equal(accepted.current, previous.current)
      && equal(accepted.rollback, previous.rollback) && equal(accepted.commit, previous.commit), 'reserved_pair');
  } else {
    const {proof, ...current} = accepted.current ?? {};
    const pendingIntent = {...intent, status: 'pending', resolution: null};
    need(equal(current, candidate) && proof && equal(accepted.rollback, previous.current) && accepted.pending === null
      && accepted.revision === previous.revision + 2 && accepted.commit.nonce === EXACT.nonce
      && accepted.commit.intentSha256 === hash(JSON.stringify(ordered(pendingIntent)))
      && accepted.commit.previousETag === intent.previous.etag
      && accepted.commit.previousStateSha256 === intent.previous.sha256, 'committed_pair');
    need(status === 'resolved' ? intent.status === 'committed' && intent.resolution.kind === 'accepted'
      && intent.resolution.hostReceiptSha256 === proof.hostReceiptSha256 : intent.status === 'pending', 'resolved_outcome');
  }
  return status;
}

function decode(value, limit, code) {
  need(typeof value === 'string' && value.length > 0 && value.length <= Math.ceil(limit / 3) * 4, code);
  const bytes = Buffer.from(value, 'base64');
  need(bytes.length > 0 && bytes.length <= limit && bytes.toString('base64') === value, code);
  return bytes;
}
function json(bytes, code) {
  try { return JSON.parse(bytes.toString('utf8')); }
  catch { throw Error('china_exact_accepted_reconcile_' + code); }
}

/** Only bytes recovered by the authenticated host session are evidence. This
 * validates them without rewriting a receipt, report, nonce or passed flag. */
export function checkedAcceptedOutcome(outcome, intent) {
  need(outcome?.status === 'accepted' && Object.keys(outcome).sort().join(',')
    === 'browserDetailsBase64,browserSpeedBase64,hostReceiptBase64,hostReceiptSha256,status'
    && /^[a-f0-9]{64}$/.test(outcome.hostReceiptSha256 ?? ''), 'host_outcome');
  const raw = decode(outcome.hostReceiptBase64, 65536, 'host_proof_bytes');
  need(hash(raw) === outcome.hostReceiptSha256, 'host_proof_hash');
  const browserSpeedBytes = decode(outcome.browserSpeedBase64, 256 * 1024, 'speed_bytes');
  const browserDetailsBytes = decode(outcome.browserDetailsBase64, 512 * 1024, 'details_bytes');
  need(hash(browserSpeedBytes) === EXACT.liveReportSha256, 'original_live_report');
  const receipt = json(raw, 'host_proof_json'), speed = json(browserSpeedBytes, 'speed_json');
  const details = json(browserDetailsBytes, 'details_json'), saved = intent.value;
  const proof = {kind: 'china-accepted-proof-v1', hostReceiptBase64: outcome.hostReceiptBase64,
    hostReceiptSha256: outcome.hostReceiptSha256};
  validateChinaGenerationReference({...saved.candidate, proof}, {requireAccepted: true});
  need(receipt.nonce === EXACT.nonce && receipt.transition === 'code-update' && receipt.codeScope === SCOPE
    && receipt.acceptancePolicy === POLICY && receipt.countAcceptance === COUNT
    && receipt.retainedRuntimeSha === EXACT.previousRuntime && receipt.retainedImageId === EXACT.previousImage
    && receipt.previousAcceptedETag === saved.previous.etag && receipt.previousAcceptedStateSha256 === saved.previous.sha256
    && Date.parse(receipt.acceptedAt) >= Date.parse(saved.createdAt), 'host_proof_binding');
  need(receipt.browser.speedReportSha256 === EXACT.liveReportSha256
    && hash(browserDetailsBytes) === receipt.browser.detailsReportSha256
    && hash(Buffer.concat([browserSpeedBytes, browserDetailsBytes])) === receipt.browser.reportSha256, 'report_hashes');
  need(speed.release === EXACT.runtimeSha && speed.nonce === EXACT.nonce && speed.passed === true
    && speed.generationManifestSha256 === EXACT.manifestSha256 && speed.countAcceptance === COUNT && timing(speed)
    && details.kind === 'japan-code-browser-details-v1' && details.release === EXACT.runtimeSha
    && details.nonce === EXACT.nonce && details.passed === true && details.generationManifestSha256 === EXACT.manifestSha256
    && details.countAcceptance === COUNT && timing(details) && details.retainedChinaOraclePassed === true
    && details.unrelatedBrowserBenchmarksExecuted === false && details.oracleSha256 === speed.oracleSha256
    && details.precedingSpeedReportSha256 === EXACT.liveReportSha256 && details.japanReportSha256 === EXACT.liveReportSha256
    && details.japanReportBase64 === outcome.browserSpeedBase64, 'browser_binding');
  return {hostReceiptBase64: outcome.hostReceiptBase64, hostReceiptSha256: outcome.hostReceiptSha256,
    browserSpeedBytes, browserDetailsBytes};
}

function checkedHealth(value) {
  need(value?.status === 200 && value.runtimeSha === EXACT.runtimeSha
    && value.calculationVersion === EXACT.calculationVersion, 'public_identity');
  return {status: 200, runtimeSha: value.runtimeSha, calculationVersion: value.calculationVersion};
}
export async function publicHealth(fetcher = fetch) {
  const response = await fetcher('https://avtocena.com/api/health',
    {cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000)});
  need(response.status === 200 && (!response.url || response.url === 'https://avtocena.com/api/health'), 'public_health');
  const reader = response.body?.getReader(); need(reader, 'public_health_body');
  const chunks = []; let size = 0;
  try {
    while (true) { const item = await reader.read(); if (item.done) break;
      size += item.value.byteLength; need(size <= 65536, 'public_health_bound'); chunks.push(item.value); }
  } finally { await reader.cancel().catch(() => {}); }
  const value = json(Buffer.concat(chunks), 'public_health_json');
  need(value.ok === true && value.service === 'avtocena-web' && value.catalogProjectionParts === 'scoped-v1', 'public_service');
  return checkedHealth({status: 200, runtimeSha: value.releaseSha, calculationVersion: value.calculationVersion});
}

function summary(view) {
  return {state: inspectChinaPublicationState(view).status, acceptedSha256: view.accepted.sha256,
    intentSha256: view.intent.sha256, revision: view.accepted.value.revision,
    currentRuntimeSha: view.accepted.value.current.runtimeSha, currentGenerationId: view.accepted.value.current.generationId,
    rollbackRuntimeSha: view.accepted.value.rollback.runtimeSha, rollbackGenerationId: view.accepted.value.rollback.generationId};
}
const storedProofMatches = (view, evidence) => view.accepted.value.current.proof.hostReceiptSha256 === evidence.hostReceiptSha256
  && view.accepted.value.current.proof.hostReceiptBase64 === evidence.hostReceiptBase64;

/** Complete only release83's existing accepted outcome. The sole writes are
 * an owned lease and existing commit/finalize CAS operations; no publication
 * intent, host switch, source collection, cleanup or data generation is made. */
export async function reconcileExact({state, readHostOutcome, health = publicHealth, owner,
  now = () => new Date().toISOString(), onProgress = () => {}}) {
  const pair = async () => { const [accepted, intent] = await Promise.all([state.read('accepted'), state.read('intent')]); return {accepted, intent}; };
  const initial = await pair(), initialStatus = checkedTargetView(initial), previousLease = await state.read('lease');
  need(previousLease.found && (previousLease.value.status === 'released'
    || Date.parse(previousLease.value.expiresAt) <= Date.parse(now())), 'lease_busy');
  onProgress('initial_state', summary(initial));
  const beforeHealth = checkedHealth(await health()); onProgress('public_health_before', beforeHealth);
  let lease, result, failure, leaseReleased = false, transitionAttempted = false;
  const unchanged = async expected => {
    const view = await pair(); need(same(view.accepted, expected.accepted) && same(view.intent, expected.intent), 'state_changed'); return view;
  };
  const assertLease = async () => {
    const actual = await state.read('lease');
    need(lease ? same(actual, lease) && actual.value.status === 'held' && Date.parse(actual.value.expiresAt) > Date.parse(now())
      : same(actual, previousLease), 'lease_lost');
  };
  try {
    await unchanged(initial); need(same(await state.read('lease'), previousLease), 'lease_changed');
    if (initialStatus !== 'resolved') {
      lease = await state.acquireLease({previous: previousLease, owner, nonce: randomBytes(16).toString('hex'),
        expiresAt: new Date(Date.parse(now()) + 10 * 60 * 1000).toISOString()});
      onProgress('lease', {status: 'held'}); await assertLease(); await unchanged(initial);
    }
    const evidence = checkedAcceptedOutcome(await readHostOutcome(), initial.intent);
    onProgress('durable_host_acceptance', {runtimeSha: EXACT.runtimeSha, hostReceiptSha256: evidence.hostReceiptSha256,
      originalLiveReportSha256: EXACT.liveReportSha256});
    checkedHealth(await health()); await unchanged(initial); await assertLease();
    if (initialStatus !== 'reserved') need(storedProofMatches(initial, evidence), 'stored_proof_changed');
    let final;
    if (initialStatus === 'resolved') final = initial;
    else if (initialStatus === 'reserved') {
      transitionAttempted = true;
      final = await state.commit({lease, intent: initial.intent, reservation: initial.accepted, evidence});
    } else {
      transitionAttempted = true;
      final = {accepted: initial.accepted, intent: await state.finalize({lease, ...initial})};
    }
    need(checkedTargetView(final) === 'resolved' && storedProofMatches(final, evidence), 'not_resolved');
    onProgress('resolved_state', summary(final));
    const afterHealth = checkedHealth(await health()); await unchanged(final); await assertLease();
    result = {completed: true, status: initialStatus === 'resolved' ? 'already_resolved' : 'resolved',
      initialState: initialStatus, finalState: 'resolved', hostReceiptSha256: evidence.hostReceiptSha256,
      originalLiveReportSha256: EXACT.liveReportSha256, beforeHealth, afterHealth,
      acceptedStateWrites: initialStatus === 'reserved' ? 1 : 0, intentStateWrites: initialStatus === 'resolved' ? 0 : 1,
      hostMutations: 0, newIntentCreated: false, newPublicationCreated: false, generationWrites: 0,
      sourceRequests: 0, priceCalculations: 0, filesDeleted: 0, containersDeleted: 0,
      currentRuntimeSha: EXACT.runtimeSha, imageId: EXACT.imageId, currentGenerationId: EXACT.generationId,
      rollbackRuntimeSha: EXACT.previousRuntime, rollbackImageId: EXACT.previousImage};
  } catch (error) { failure = error; }
  finally {
    if (lease) {
      try { await state.releaseLease({lease}); leaseReleased = true; onProgress('lease', {status: 'released'}); }
      catch { onProgress('lease', {status: 'unconfirmed'}); failure ??= Error('china_exact_accepted_reconcile_lease_release_unconfirmed'); }
    }
  }
  if (failure) {
    const error = Error(safeError(failure));
    error.reconciliation = Object.freeze({initialState: initialStatus, transitionAttempted, leaseAcquired: Boolean(lease), leaseReleased,
      ...(lease && !leaseReleased ? {leaseReleasePending: true} : {})});
    failureReports.set(error, error.reconciliation);
    throw error;
  }
  return {...result, leaseAcquired: Boolean(lease), leaseReleased};
}

export async function readAcceptedHostOutcome(session) {
  const value = await session.call('recover', {runtimeSha: EXACT.runtimeSha, nonce: EXACT.nonce});
  const closed = await session.close();
  need(closed?.closed === true && closed.readOnly === true, 'host_not_read_only');
  return value;
}

async function main() {
  const invocation = verifyInvocation();
  if (process.argv[2] === '--verify') { process.stdout.write(JSON.stringify(invocation) + '\n'); return; }
  const report = {version: 1, kind: 'china-exact-accepted-code-reconciliation-v1', originalRunId: EXACT.runId,
    originalRunAttempt: EXACT.attempt, originalControllerSha: EXACT.controllerSha, originalReleaseStatus: 'needs_reconciliation',
    reconciliationControllerSha: invocation.sourceSha, completed: false, observations: []};
  let directory, session, failure;
  try {
    const storage = createChinaStateStorage(); need((await storage.assertPrivateBucket())?.verified === true, 'privacy');
    const state = createChinaState({storage}), privateKey = process.env.SSH_PRIVATE_KEY;
    need(typeof privateKey === 'string' && privateKey.length > 0, 'ssh_key');
    directory = await fs.mkdtemp(path.join(await fs.realpath(process.env.RUNNER_TEMP), 'exact-accepted-reconciliation-'));
    await fs.chmod(directory, 0o700);
    const result = await reconcileExact({state, owner: {runId: process.env.GITHUB_RUN_ID,
      attempt: process.env.GITHUB_RUN_ATTEMPT, revision: invocation.sourceSha},
      onProgress: (phase, value) => { report.observations.push({phase, ...value}); process.stdout.write(JSON.stringify({phase, ...value}) + '\n'); },
      readHostOutcome: async () => {
        session = await openChinaSshSession({root: ROOT, directory, privateKey});
        const value = await readAcceptedHostOutcome(session); session = null; return value;
      }});
    Object.assign(report, result);
  } catch (error) { failure = Error(safeError(error)); report.errorCode = failure.message;
    const bounded = failureReports.get(error); if (bounded) Object.assign(report, bounded); }
  finally {
    if (session) { session.abort(); await session.exited; }
    if (directory) await fs.rm(directory, {recursive: true, force: true});
    report.finishedAt = new Date().toISOString();
    await fs.writeFile(path.join(ROOT, 'china-exact-accepted-code-reconciliation-46569675646-report.json'),
      JSON.stringify(report, null, 2) + '\n', {mode: 0o600, flag: 'wx'});
  }
  process.stdout.write(JSON.stringify(report) + '\n');
  if (failure) throw failure;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { need(process.argv.length === 3 && ['--verify', '--run'].includes(process.argv[2]), 'arguments'); await main(); }
  catch (error) { process.stderr.write(safeError(error) + '\n'); process.exitCode = 1; }
}
