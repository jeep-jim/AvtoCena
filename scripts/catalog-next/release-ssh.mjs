import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {types} from 'node:util';
import {checkedJapanCandidateFailure,checkedJapanCandidateObservation} from './japan-candidate-diagnostics.mjs';

const need = (value, code) => assert(value, 'china_ssh_' + code);
const hash = raw => createHash('sha256').update(raw).digest('hex');
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
const methods = new Set(['init', 'code_preflight', 'resume_init', 'upload', 'start', 'functional', 'japan_candidate', 'speed', 'switch', 'browser_evidence', 'accept', 'recover', 'diagnose', 'retire', 'retire_recovery', 'retire_terminal_app_image', 'prune_failed_uploads', 'prune_failed_witness', 'prune_resolved_failed_uploads', 'close']);
const UPLOAD_FILES = new Set(['image.tar', 'image-receipt.json', 'GENERATION.json', 'details.sqlite', 'query.sqlite',
  'FILTER_SEMANTICS.json', 'FX_RECEIPT.json', 'RECONCILIATION.json', 'DISPOSITIONS.ndjson',
  'acceptance.json', 'regcloud-performance-gate.py', 'accepted-speed-baseline.json']);
const UPLOAD_READY_MS = 5 * 60 * 1000, UPLOAD_IDLE_MS = 5 * 60 * 1000;
const UPLOAD_VERIFY_MS = 30 * 60 * 1000, UPLOAD_PROGRESS_MS = 30 * 1000;
const CHILD_EXIT_GRACE_MS = 5000;

const APP_IMAGE_CLEANUP_KIND = 'china-terminal-app-image-cleanup-v1';
const APP_IMAGE_REASONS = Object.freeze({
  removed: ['exact_terminal_image'], already_absent: ['already_absent'],
  protected: ['current_or_rollback', 'container_reference', 'pinned_image', 'retained_bootstrap', 'ineligible_image'],
  not_applicable: ['no_terminal_image'],
});
const APP_IMAGE_PENDING_CODES = new Set(['operation_failed', 'authority_unavailable',
  'transport_unknown', 'proof_invalid', 'delete_not_confirmed']);
const APP_IMAGE_FAILURE_KIND = 'china-terminal-app-image-failure-v1';
const APP_IMAGE_FAILURE_PHASES = new Set(['proof', 'authority', 'policy', 'host_prepare',
  'prepare_binding', 'host_remove', 'result_binding', 'close']);
// Fixed literals reachable from terminal-image cleanup, not arbitrary host error text.
const APP_IMAGE_FAILURE_CODES = new Set([
  'operation_failed', 'EACCES', 'ENOENT', 'EIO', 'EMFILE', 'ENFILE', 'ENOSPC', 'EROFS', 'EPERM',
  // Exact authority causes only; no arbitrary exception text enters diagnostics.
  'china_code_lease_lost', 'china_code_state_changed',
  'china_state_storage_transport', 'china_state_storage_response_incomplete',
  'china_state_object_acl', 'china_state_read', 'china_state_missing_changed',
  'china_state_canonical_document', 'china_state_storage_clock', 'china_state_document',
  'china_private_owner_only_acl_required',
  'china_state_accepted_state', 'china_state_intent', 'china_state_lease',
  ...`app_image_authority app_image_publication app_image_authority_changed app_image_result_binding
    app_image_policy app_image_policy_changed app_image_prepare_binding app_image_close`.split(/\s+/)
    .map(code => 'china_daily_release_' + code),
  ...`app_image_report host_pin key_missing transport closed input output_bound protocol protocol_version
    reply_id remote_error request_order bootstrap_timeout start_timeout retire_terminal_app_image_timeout exit exit_timeout reply_kind aborted`.split(/\s+/)
    .map(code => 'china_ssh_' + code),
  ...`app_image_absence app_image_authority_changed app_image_bulk_cleanup app_image_candidate app_image_changed
    app_image_container_changed app_image_container_identity app_image_containers app_image_delete_not_confirmed
    app_image_delete_reply app_image_failed_plan app_image_failed_accepted app_image_image_identity
    app_image_image_set_changed app_image_images app_image_ingress_changed app_image_lock app_image_other_reference
    app_image_owner app_image_pinned app_image_policy app_image_prepare app_image_proof app_image_proof_changed
    app_image_proof_size app_image_protected_container app_image_reference app_image_reference_depth
    app_image_reference_hash app_image_retirement_incomplete app_image_rollback_proof app_image_rollback_state
    app_image_sequence app_image_successor browser_evidence_encoding browser_evidence_size code_completion_predecessor
    code_crm_predecessor code_only_identity code_pagination_predecessor code_scope code_source_binding
    green_code_identity green_terminal_history_plan green_terminal_history_receipt
    europe_code_identity europe_retained_image europe_target_scope georgia_target_scope green_target_scope uae_target_scope
    japan_code149_terminal_history_plan japan_code149_terminal_history_owner japan_code149_terminal_history_receipt
    japan_code149_terminal_history_source japan_code149_terminal_history_serving_plan
    japan_code149_terminal_history_storage japan_code149_terminal_history_parent japan_code149_terminal_history_pricing
    code_stability_predecessor code_storage_binding code_storage_builder code_storage_bytes code_storage_proof
    code_storage_receipt code_usability_predecessor count_acceptance_scope data_only_identity environment
    environment_duplicates file_owner file_size health_identity http_response ingress_backend mounted_generation
    mounted_generation_hash mounted_generation_identity mounted_reference mounts_duplicate mounts_shape plan_digest
    plan_file plan_files plan_generation plan_identity plan_mode plan_revision plan_scope predecessor_commit
    predecessor_identity predecessor_proof predecessor_proof_hash predecessor_reference predecessor_state
    predecessor_state_hash previous_state recovery_browser recovery_code_receipt recovery_conflict recovery_directory
    recovery_identity recovery_plan recovery_receipt recovery_rollback recovery_serving_changed regular_file
    retire_code_intent retire_commit retire_history retire_intent retire_intent_binding retire_intent_resolution
    retire_observation retire_original_plan retire_plan_binding retire_protected retire_state retire_view
    serving_container source_count_retained_image speed_baseline timing_policy_scope unexpected_predecessor
    operation_failed protocol_input protocol_id app_image_protocol_scope diagnosis_read_only prune_protocol_scope
    witness_protocol_scope resolved_protocol_scope unknown_method terminated disconnected browser_deadline`.split(/\s+/)
    .map(code => 'china_host_' + code),
  // Fixed observational class/site labels for uncaught image-cleanup exceptions.
  ...["blocking_io", "file_not_found", "permission", "timeout", "os", "json_decode", "value", "type", "key", "name", "unexpected"].flatMap(kind =>
    ["prepare", "authority", "select_target", "pin_protected", "assert_protected", "check_references", "require_retired_files", "inspect_target", "fence", "free", "read_outcome", "reference_plan", "generation_reference", "accepted_predecessor", "close", "unknown"]
      .map(site => 'china_host_app_image_exception_' + kind + '_' + site)),
  // The host also binds response size to these finite HTTP status codes.
  ...Array.from({length: 500}, (_, index) => 'china_host_docker_http_' + (100 + index)),
]);
function imageCleanupFailureData(value) {
  try {
    if (!value || typeof value !== 'object' || types.isProxy(value)) return;
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return;
    const keys = ['version', 'kind', 'phase', 'code'], descriptors = Object.getOwnPropertyDescriptors(value);
    const names = Reflect.ownKeys(descriptors);
    if (names.length !== keys.length || !names.every(key => typeof key === 'string' && keys.includes(key))) return;
    const result = {};
    for (const key of keys) {
      const descriptor = descriptors[key];
      if (!descriptor || !Object.hasOwn(descriptor, 'value') || descriptor.enumerable !== true) return;
      result[key] = descriptor.value;
    }
    if (result.version !== 1 || result.kind !== APP_IMAGE_FAILURE_KIND
      || !APP_IMAGE_FAILURE_PHASES.has(result.phase) || !APP_IMAGE_FAILURE_CODES.has(result.code)
      || Buffer.byteLength(JSON.stringify(result)) > 256) return;
    return Object.freeze(result);
  } catch { return; }
}
/** Observe a fixed local phase and exact known cause; never evaluate error accessors. */
export function terminalAppImageCleanupFailureDiagnostic(error, phase) {
  if (!APP_IMAGE_FAILURE_PHASES.has(phase)) return;
  let code = 'operation_failed';
  if (error && ['object', 'function'].includes(typeof error) && !types.isProxy(error)) {
    for (const key of ['message', 'code']) {
      const descriptor = Object.getOwnPropertyDescriptor(error, key);
      if (descriptor && Object.hasOwn(descriptor, 'value') && APP_IMAGE_FAILURE_CODES.has(descriptor.value)) {
        code = descriptor.value; break;
      }
    }
  }
  return imageCleanupFailureData({version: 1, kind: APP_IMAGE_FAILURE_KIND, phase, code});
}
function imageCleanupData(value, keys) {
  need(value !== null && typeof value === 'object' && !Array.isArray(value), 'app_image_report');
  const descriptors = Object.getOwnPropertyDescriptors(value), names = Reflect.ownKeys(descriptors);
  need(names.length === keys.length && names.every(key => typeof key === 'string' && keys.includes(key)), 'app_image_report');
  const result = {};
  for (const key of keys) {
    need(descriptors[key] && Object.hasOwn(descriptors[key], 'value'), 'app_image_report');
    result[key] = descriptors[key].value;
  }
  return result;
}
export function checkedTerminalAppImageCleanupReport(value) {
  const result = imageCleanupData(value, ['version', 'kind', 'completed', 'status', 'uncertain', 'imagesRemoved',
    'runtimeSha', 'imageId', 'witnessSha256', 'diskFreeBytesBefore', 'diskFreeBytesAfter', 'measuredFreeBytesChange', 'reason']);
  need(result.version === 1 && result.kind === APP_IMAGE_CLEANUP_KIND && result.completed === true
    && result.uncertain === false && typeof result.status === 'string' && typeof result.reason === 'string'
    && Object.hasOwn(APP_IMAGE_REASONS, result.status)
    && APP_IMAGE_REASONS[result.status].includes(result.reason)
    && result.imagesRemoved === (result.status === 'removed' ? 1 : 0)
    && typeof result.witnessSha256 === 'string' && /^[a-f0-9]{64}$/.test(result.witnessSha256)
    && ['diskFreeBytesBefore', 'diskFreeBytesAfter'].every(key => Number.isSafeInteger(result[key]) && result[key] >= 0)
    && Number.isSafeInteger(result.measuredFreeBytesChange)
    && result.measuredFreeBytesChange === result.diskFreeBytesAfter - result.diskFreeBytesBefore, 'app_image_report');
  need(result.status === 'not_applicable'
    ? result.runtimeSha === null && result.imageId === null
    : typeof result.runtimeSha === 'string' && /^[a-f0-9]{40}$/.test(result.runtimeSha)
      && typeof result.imageId === 'string' && /^sha256:[a-f0-9]{64}$/.test(result.imageId), 'app_image_report');
  return Object.freeze(result);
}
/** Optional diagnostics never copy arbitrary remote error text or invoke getters. */
export function terminalAppImageCleanupPending(error) {
  const fallback = Object.freeze({version: 1, kind: APP_IMAGE_CLEANUP_KIND, completed: false,
    status: 'pending', uncertain: true, errorCode: 'operation_failed'});
  try {
    if (!error || !['object', 'function'].includes(typeof error) || types.isProxy(error)) return fallback;
    const descriptor = Object.getOwnPropertyDescriptor(error ?? {}, 'appImageCleanup');
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) return fallback;
    const value = descriptor.value;
    if (!value || typeof value !== 'object' || types.isProxy(value) || Array.isArray(value)) return fallback;
    const keys = ['version', 'kind', 'completed', 'status', 'uncertain', 'errorCode'];
    const descriptors = Object.getOwnPropertyDescriptors(value), names = Reflect.ownKeys(descriptors);
    if (!names.every(key => typeof key === 'string' && (keys.includes(key) || key === 'failureDiagnostic'))) return fallback;
    const result = {};
    for (const key of keys) {
      if (!descriptors[key] || !Object.hasOwn(descriptors[key], 'value')) return fallback;
      result[key] = descriptors[key].value;
    }
    if (result.version !== 1 || result.kind !== APP_IMAGE_CLEANUP_KIND || result.completed !== false
      || result.status !== 'pending' || typeof result.uncertain !== 'boolean'
      || !APP_IMAGE_PENDING_CODES.has(result.errorCode)) return fallback;
    const optional = descriptors.failureDiagnostic;
    const diagnostic = optional && Object.hasOwn(optional, 'value') ? imageCleanupFailureData(optional.value) : undefined;
    if (diagnostic) result.failureDiagnostic = diagnostic;
    return Object.freeze(result);
  } catch { return fallback; }
}

export function checkedStartupReport(value) {
  const keys = ['version', 'kind', 'ready', 'elapsedSeconds', 'attempts', 'health', 'candidate', 'reason'];
  const exact = (row, expected) => row && typeof row === 'object' && !Array.isArray(row)
    && JSON.stringify(Object.keys(row).sort()) === JSON.stringify([...expected].sort());
  need(exact(value, keys) && value.version === 1 && value.kind === 'china-host-startup-v1' && typeof value.ready === 'boolean'
    && Number.isFinite(value.elapsedSeconds) && value.elapsedSeconds >= 0 && value.elapsedSeconds <= 3600
    && Number.isSafeInteger(value.attempts) && value.attempts >= 0 && value.attempts <= 10000
    && ['not_checked', 'ok', 'connection_refused', 'timeout', 'invalid_json', 'identity_mismatch', 'http_response', 'connection_error', 'unavailable'].includes(value.health)
    && ['ready', 'timeout', 'exited', 'oom', 'restarted', 'inspect_unavailable'].includes(value.reason)
    && value.ready === (value.reason === 'ready') && (!value.ready || value.health === 'ok'), 'startup_report');
  const candidate = value.candidate;
  need(candidate === null || (exact(candidate, ['running', 'status', 'exitCode', 'oomKilled', 'restartCount'])
    && typeof candidate.running === 'boolean' && typeof candidate.oomKilled === 'boolean'
    && ['created', 'restarting', 'running', 'removing', 'paused', 'exited', 'dead'].includes(candidate.status)
    && Number.isSafeInteger(candidate.exitCode) && Math.abs(candidate.exitCode) <= 2147483647
    && Number.isSafeInteger(candidate.restartCount) && candidate.restartCount >= 0 && candidate.restartCount <= 10000), 'startup_report');
  return value;
}

export function checkedRetainedFenceReport(value) {
  const keys = ['version', 'kind', 'ingressChanged', 'changedFields', 'mountOrderOnly',
    'beforePid', 'afterPid', 'beforeStartedAt', 'afterStartedAt'];
  const fields = ['Id', 'Image', 'Config', 'HostConfig', 'Mounts', 'Pid', 'StartedAt', 'RestartCount', 'Running'];
  need(value && typeof value === 'object' && !Array.isArray(value)
    && JSON.stringify(Object.keys(value).sort()) === JSON.stringify(keys.sort())
    && value.version === 1 && value.kind === 'china-host-retained-fence-v1'
    && typeof value.ingressChanged === 'boolean' && typeof value.mountOrderOnly === 'boolean'
    && Array.isArray(value.changedFields) && value.changedFields.length <= fields.length
    && new Set(value.changedFields).size === value.changedFields.length && value.changedFields.every(key => fields.includes(key))
    && [value.beforePid,value.afterPid].every(pid => pid === null || Number.isSafeInteger(pid) && pid >= 0 && pid <= 2147483647)
    && [value.beforeStartedAt,value.afterStartedAt].every(time => time === null || typeof time === 'string'
      && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(time)), 'retained_fence_report');
  return value;
}

/** Copy only the nonce-bound health observation, without a latency threshold. */
export function checkedJapanServerTimingObservation(value, binding) {
  const expected = ['version', 'kind', 'release', 'nonce', 'timingPolicy', 'speedGateRequired', 'speedPassed',
    'timingObserved', 'broadServerBenchmarkExecuted', 'healthSeconds', 'baselineSha256'];
  need(value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === expected.length && expected.every(key => Object.hasOwn(value, key))
    && value.version === 1 && value.kind === 'japan-server-timing-observation-v1'
    && value.timingPolicy === 'japan-functional-observed-timing-v1' && value.speedGateRequired === false
    && value.speedPassed === null && value.timingObserved === true && value.broadServerBenchmarkExecuted === false
    && /^[a-f0-9]{40}$/.test(value.release ?? '') && /^[a-f0-9]{32}$/.test(value.nonce ?? '')
    && Number.isFinite(value.healthSeconds) && value.healthSeconds >= 0
    && value.baselineSha256 === '32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59'
    && (!binding || value.release === binding.runtimeSha && value.nonce === binding.nonce), 'japan_timing_observation');
  return Object.freeze(Object.fromEntries(expected.map(key => [key, value[key]])));
}

/** Only the public paths in the frozen server baseline, plus the scoped China
 * route, may cross the SSH/report boundary. No raw output or exception text. */
export function checkedServerSpeedReport(value) {
  const paths = new Set(['/', '/api/health', '/api/leads', '/autocalc', '/cars', '/login',
    '/cars/autocatalog', '/cars/autocatalog?make=Changan', '/cars?sort=totalRub',
    '/cars?market=china', '/cars?market=china&make=Volkswagen&page=2', '/cars?market=europe&make=BMW&page=2',
    '/cars?market=china&city=%D0%9D%D0%BE%D0%B2%D0%BE%D0%BA%D1%83%D0%B7%D0%BD%D0%B5%D1%86%D0%BA',
    '/api/catalog/search?market=europe&make=BMW&page=2', '/api/catalog/search?market=china&marketPage=1&page=9',
    '/api/catalog/search?market=china&budgetTo=1500000&pageSize=6',
    '/cars/china/BMW/3%20SERIES?powerTo=160&sort=totalRub', '/cars/china/BMW/3?powerTo=160&sort=totalRub']);
  const phases = new Set(['warm', 'after_ttl', 'after_directory_ttl']);
  const errors = new Set(['AssertionError', 'HTTPError', 'URLError', 'TimeoutError', 'JSONDecodeError', 'RemoteDisconnected',
    'IncompleteRead', 'ConnectionResetError', 'ConnectionRefusedError', 'ValueError', 'KeyError', 'TypeError',
    'OSError', 'SSLError', 'UnicodeDecodeError', 'other']);
  const exact = (row, keys) => row !== null && typeof row === 'object' && !Array.isArray(row)
    && Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
  const natural = number => Number.isSafeInteger(number) && number >= 0;
  const seconds = number => Number.isFinite(number) && number >= 0 && number <= 86400;
  const boolean = number => typeof number === 'boolean';
  const valid = condition => need(condition, 'server_speed_report');
  valid(exact(value, ['present', 'sha256', 'exitCode', 'samples', 'rejectedSamples']) && boolean(value.present)
    && Array.isArray(value.samples) && natural(value.rejectedSamples) && value.samples.length + value.rejectedSamples <= 512);
  if (!value.present) {
    valid(value.sha256 === null && value.exitCode === null && value.samples.length === 0 && value.rejectedSamples === 0);
  } else {
    valid(typeof value.sha256 === 'string' && /^[a-f0-9]{64}$/.test(value.sha256)
      && Number.isSafeInteger(value.exitCode) && Math.abs(value.exitCode) <= 255);
    for (const row of value.samples) {
      valid(row !== null && typeof row === 'object' && !Array.isArray(row));
      if (row.performanceGate === 'summary') {
        valid(exact(row, ['performanceGate', 'marketScope', 'routes', 'acceptedBaselineRoutes', 'samples', 'slowSamples',
          'functionalPassed', 'performanceAccepted', 'latencyBlocking', 'acceptedBaselineEnforced']) && row.marketScope === 'china'
          && ['routes', 'acceptedBaselineRoutes'].every(key => Array.isArray(row[key]) && row[key].length <= 64 && row[key].every(route => paths.has(route)))
          && ['samples', 'slowSamples'].every(key => natural(row[key]) && row[key] <= 10000)
          && ['functionalPassed', 'performanceAccepted', 'latencyBlocking', 'acceptedBaselineEnforced'].every(key => boolean(row[key])));
        continue;
      }
      valid(paths.has(row.path));
      if (row.performanceRequest === 'started') {
        valid(exact(row, ['performanceRequest', 'path']));
      } else if (row.performanceRequest === 'complete') {
        valid(exact(row, ['performanceRequest', 'path', 'seconds', 'functionalPassed']) && seconds(row.seconds) && boolean(row.functionalPassed));
      } else if (row.performanceRequest === 'failed') {
        valid(exact(row, ['performanceRequest', 'path', 'seconds', 'errorType']) && seconds(row.seconds) && errors.has(row.errorType));
      } else if (phases.has(row.speedBaseline)) {
        const keys = ['speedBaseline', 'path', 'referenceSeconds', 'measurementNoiseSeconds', 'ceilingSeconds', 'seconds', 'blocking', 'passed'];
        if (Object.hasOwn(row, 'recheckSeconds') || Object.hasOwn(row, 'recheckMedianSeconds')) {
          keys.push('recheckSeconds', 'recheckMedianSeconds');
          valid(Array.isArray(row.recheckSeconds) && row.recheckSeconds.length === 3 && row.recheckSeconds.every(seconds) && seconds(row.recheckMedianSeconds));
        }
        valid(exact(row, keys) && ['referenceSeconds', 'measurementNoiseSeconds', 'ceilingSeconds', 'seconds'].every(key => seconds(row[key]))
          && boolean(row.blocking) && boolean(row.passed));
      } else if (phases.has(row.performanceGate)) {
        valid(exact(row, ['performanceGate', 'path', 'seconds', 'ceiling', 'passed', 'functionalPassed', 'latencyBlocking'])
          && seconds(row.seconds) && seconds(row.ceiling) && ['passed', 'functionalPassed', 'latencyBlocking'].every(key => boolean(row[key])));
      } else valid(false);
    }
  }
  const raw = JSON.stringify(value); valid(Buffer.byteLength(raw) <= 256 * 1024);
  return JSON.parse(raw);
}

/** Optional observations from the existing gate, never an acceptance verdict. */
export function checkedHomePhaseTimingReport(value, binding) {
  const exact = (row, keys) => row !== null && typeof row === 'object' && !Array.isArray(row)
    && Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
  const natural = number => Number.isSafeInteger(number) && number >= 0;
  const phases = new Set(['dealer', 'snapshot', 'counts', 'green', 'greenPricing', 'catalogPricing', 'dealerRail', 'japanRail',
    'snapshotContext', 'snapshotBody', 'snapshotPrepared', 'snapshotManifest', 'snapshotOverview', 'snapshotProjection',
    'snapshotEditorialPrepared', ...['china', 'japan', 'korea', 'uae', 'europe', 'georgia'].map(market => 'snapshotEditorial:' + market)]);
  const date = text => typeof text === 'string' && /^\d{4}-\d\d-\d\d$/.test(text)
    && Number.isFinite(Date.parse(text)) && new Date(text).toISOString().slice(0, 10) === text && !text.startsWith('0000-');
  const valid = condition => need(condition, 'home_phase_timing_report');
  valid(exact(value, ['version', 'kind', 'runtimeSha', 'nonce', 'logBytes', 'logLines', 'rejectedRows', 'limited', 'rows'])
    && value.version === 1 && value.kind === 'china-home-phase-timing-v1'
    && typeof value.runtimeSha === 'string' && /^[a-f0-9]{40}$/.test(value.runtimeSha)
    && typeof value.nonce === 'string' && /^[a-f0-9]{32}$/.test(value.nonce)
    && natural(value.logBytes) && value.logBytes <= 512 * 1024 && natural(value.logLines) && value.logLines <= 2048
    && natural(value.rejectedRows) && typeof value.limited === 'boolean' && Array.isArray(value.rows)
    && value.rows.length <= 512 && value.rows.length + value.rejectedRows <= value.logLines);
  if (binding !== undefined) valid(value.runtimeSha === binding.runtimeSha && value.nonce === binding.nonce);
  for (const row of value.rows) {
    const keys = ['trace', 'phase', 'ms', 'ok', 'policyDate', 'completedPolicyDate'];
    if (row !== null && typeof row === 'object' && Object.hasOwn(row, 'generation')) {
      keys.push('generation');
      valid(typeof row.generation === 'string' && /^gen_[0-9]{1,20}_[a-z0-9-]{1,80}$/.test(row.generation));
    }
    valid(exact(row, keys) && typeof row.trace === 'string'
      && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(row.trace)
      && phases.has(row.phase) && Number.isFinite(row.ms) && row.ms >= 0 && row.ms <= 86400000
      && typeof row.ok === 'boolean' && date(row.policyDate) && date(row.completedPolicyDate));
  }
  const raw = JSON.stringify(value); valid(Buffer.byteLength(raw) <= 256 * 1024);
  return JSON.parse(raw);
}

/** A single authenticated, ordered stream. Raw private files never enter JSON
 * logs; host reads exactly the already-approved compressed byte length. */
export class ChinaSshSession {
  constructor(child, {now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout} = {}) {
    need([now, setTimer, clearTimer].every(value => typeof value === 'function'), 'clock');
    this.child = child; this.sequence = 0; this.pending = new Map(); this.buffer = ''; this.closed = false;
    this.failure = null; this.writes = new Set(); this.now = now; this.setTimer = setTimer; this.clearTimer = clearTimer;
    this.exitWait = null;
    this.ready = new Promise((resolve, reject) => { this.readyResolve = resolve; this.readyReject = reject; });
    this.ready.catch(() => {});
    this.exited = new Promise(resolve => child.once('close', (code, signal) => {
      this.closed = true; this.fail(Error('china_ssh_closed')); resolve({code, signal});
      this.exitWait?.finish({code, signal});
    }));
    child.once('error', () => this.fail(Error('china_ssh_transport')));
    child.stdin.on('error', () => this.fail(Error('china_ssh_input')));
    child.stderr.on('data', () => {});
    child.stdout.on('data', chunk => {
      this.buffer += chunk.toString('utf8');
      if (Buffer.byteLength(this.buffer) > 4 * 1024 * 1024) return this.abort(Error('china_ssh_output_bound'));
      let end;
      while ((end = this.buffer.indexOf('\n')) >= 0) {
        const line = this.buffer.slice(0, end); this.buffer = this.buffer.slice(end + 1);
        try { this.message(JSON.parse(line)); } catch { this.abort(Error('china_ssh_protocol')); }
      }
    });
  }
  fail(error) {
    this.failure ??= error;
    this.readyReject(this.failure);
    for (const row of this.pending.values()) { this.clearTimer(row.timer); row.reject(this.failure); row.readyReject(this.failure); }
    this.pending.clear();
    for (const finish of [...this.writes]) finish(this.failure);
  }
  abort(error = Error('china_ssh_aborted')) {
    // Completion means local exit or bounded detachment, never a host outcome.
    this.fail(error); this.child.stdin.destroy(); return this.waitForExit(true);
  }
  waitForExit(terminate = false) {
    if (this.closed) return this.exited;
    if (!this.exitWait) {
      const wait = {terminated: false, settled: false, timer: undefined};
      wait.result = new Promise(resolve => {
        wait.finish = exit => {
          if (wait.settled) return;
          wait.settled = true; this.clearTimer(wait.timer); resolve(exit);
        };
      });
      this.exitWait = wait;
      if (!terminate) wait.timer = this.setTimer(() => this.abort(Error('china_ssh_exit_timeout')), CHILD_EXIT_GRACE_MS);
    }
    const wait = this.exitWait;
    if (terminate && !wait.terminated && !wait.settled) {
      wait.terminated = true; this.clearTimer(wait.timer);
      const signal = value => { try { this.child.kill(value); } catch {} };
      signal('SIGTERM');
      if (!this.closed) wait.timer = this.setTimer(() => {
        signal('SIGKILL');
        if (!this.closed) wait.timer = this.setTimer(() => {
          // Only detach this local transport. A missing close event proves no
          // host outcome and must not keep the controller's recovery pending.
          this.child.stdout.destroy(); this.child.stderr.destroy(); this.child.unref?.();
          wait.finish(undefined);
        }, CHILD_EXIT_GRACE_MS);
      }, CHILD_EXIT_GRACE_MS);
    }
    return wait.result;
  }
  arm(row, milliseconds, code) {
    this.clearTimer(row.timer);
    row.timer = this.setTimer(() => this.abort(Error('china_ssh_' + code)), milliseconds);
  }
  uploadProgress(transfer, phase, force = false) {
    const at = this.now();
    if (!force && at - transfer.lastProgressAt < UPLOAD_PROGRESS_MS) return;
    transfer.lastProgressAt = at;
    const value = {phase, file: transfer.name, sentBytes: transfer.sentBytes, receivedBytes: transfer.receivedBytes,
      expectedBytes: transfer.expectedBytes, elapsedMs: Math.max(0, Math.floor(at - transfer.startedAt))};
    // Telemetry cannot change upload authority or reveal a local filename.
    try { Promise.resolve(transfer.onProgress?.(value)).catch(() => {}); } catch {}
  }
  async write(raw) {
    if (this.failure) throw this.failure;
    const stream = this.child.stdin;
    need(!this.closed && !stream.destroyed && !stream.writableEnded, 'closed');
    // Count progress only after the writable callback confirms this chunk was
    // handled. A true write() return only describes buffering capacity. Keep
    // terminal failures observable even while the pipe is backpressured.
    await new Promise((resolve, reject) => {
      let settled = false;
      const finish = error => {
        if (settled) return;
        settled = true;
        this.writes.delete(finish);
        stream.off('close', closed); stream.off('error', inputError);
        this.child.off('close', closed); this.child.off('error', transportError);
        if (error) reject(this.failure ?? error); else resolve();
      };
      const closed = () => finish(Error('china_ssh_closed'));
      const inputError = () => finish(Error('china_ssh_input'));
      const transportError = () => finish(Error('china_ssh_transport'));
      this.writes.add(finish);
      stream.once('close', closed); stream.once('error', inputError);
      this.child.once('close', closed); this.child.once('error', transportError);
      try { stream.write(raw, error => error ? inputError() : finish()); }
      catch { inputError(); }
    });
  }
  message(value) {
    if (value.kind === 'ready') { need(value.protocol === 1, 'protocol_version'); this.readyResolve(); return; }
    const row = this.pending.get(value.id); need(row, 'reply_id');
    if (value.kind === 'upload-ready') {
      need(row.method === 'upload' && row.transfer.stage === 'ready', 'upload_ready');
      row.transfer.stage = 'sending'; this.arm(row, UPLOAD_IDLE_MS, 'upload_idle_timeout');
      this.uploadProgress(row.transfer, 'upload_ready', true); row.readyResolve(); return;
    }
    if (value.kind === 'upload-progress') {
      const progress = value.value, transfer = row.transfer;
      need(row.method === 'upload' && transfer && transfer.stage !== 'ready'
        && progress && typeof progress === 'object' && !Array.isArray(progress)
        && Object.keys(progress).sort().join(',') === 'expectedBytes,phase,receivedBytes'
        && ['receiving', 'verifying'].includes(progress.phase)
        && Number.isSafeInteger(progress.receivedBytes) && progress.receivedBytes >= transfer.receivedBytes
        && progress.receivedBytes <= transfer.expectedBytes && progress.expectedBytes === transfer.expectedBytes
        && (transfer.remotePhase !== 'verifying' || progress.phase === 'verifying')
        && (progress.phase !== 'verifying' || progress.receivedBytes === transfer.expectedBytes), 'upload_progress');
      const increased = progress.receivedBytes > transfer.receivedBytes, changed = transfer.remotePhase !== progress.phase;
      // REG emits its first receiving row only after the HTTPS headers pass.
      // Give that body its own idle window; repeated zero counts cannot renew it.
      const regBodyStarted = transfer.transport === 'reg' && transfer.remotePhase === null && progress.phase === 'receiving';
      transfer.receivedBytes = progress.receivedBytes; transfer.remotePhase = progress.phase;
      if (progress.phase === 'verifying' && transfer.stage !== 'verifying') {
        transfer.stage = 'verifying'; this.arm(row, UPLOAD_VERIFY_MS, 'upload_verify_timeout');
      } else if ((increased || regBodyStarted) && transfer.stage === 'sending') this.arm(row, UPLOAD_IDLE_MS, 'upload_idle_timeout');
      this.uploadProgress(transfer, progress.phase === 'verifying' ? 'upload_verifying' : 'upload_receiving', changed);
      return;
    }
    const startup = value.kind === 'error' && value.startup !== undefined ? checkedStartupReport(value.startup) : undefined;
    const retainedFence = value.kind === 'error' && value.retainedFence !== undefined ? checkedRetainedFenceReport(value.retainedFence) : undefined;
    this.clearTimer(row.timer); this.pending.delete(value.id);
    if (value.kind === 'result') {
      let result = value.value;
      if (row.method === 'japan_candidate' && value.japanCandidateObservation !== undefined) {
        try { this.japanCandidateObservation = checkedJapanCandidateObservation(value.japanCandidateObservation); } catch {}
      }
      if (row.method === 'speed' && result && typeof result === 'object' && Object.hasOwn(result, 'homePhaseTiming')) {
        const {homePhaseTiming, ...safe} = result;
        try { safe.homePhaseTiming = checkedHomePhaseTimingReport(homePhaseTiming); } catch {}
        result = safe;
      }
      row.resolve(result); row.readyResolve(false);
    }
    else if (value.kind === 'error') {
      const error = Error(/^china_host_[a-z0-9_]+$/.test(value.code ?? '') ? value.code : 'china_ssh_remote_error');
      if (startup !== undefined) error.startup = startup;
      if (retainedFence !== undefined) error.retainedFence = retainedFence;
      if (['japan_candidate','switch'].includes(row.method) && value.japanCandidateFailure !== undefined) {
        try { error.japanCandidateFailure = checkedJapanCandidateFailure(value.japanCandidateFailure); } catch {}
      }
      if (row.method === 'retire_terminal_app_image') error.appImageCleanup = terminalAppImageCleanupPending(value);
      if (value.serverSpeed !== undefined) {
        // Optional evidence can be omitted when malformed. Keep the original
        // authenticated gate failure so rollback/recovery behavior is unchanged.
        try { error.serverSpeed = checkedServerSpeedReport(value.serverSpeed); } catch {}
      }
      if (value.homePhaseTiming !== undefined) {
        try { error.homePhaseTiming = checkedHomePhaseTimingReport(value.homePhaseTiming); } catch {}
      }
      this.fail(error); row.reject(this.failure); row.readyReject(this.failure);
    } else throw Error('china_ssh_reply_kind');
  }
  request(method, params = {}, transfer) {
    if (this.failure) throw this.failure;
    need(methods.has(method) && this.pending.size === 0, 'request_order');
    need(method !== 'upload' || transfer, 'upload_request');
    const id = ++this.sequence;
    let resolve, reject, readyResolve, readyReject;
    const result = new Promise((yes, no) => { resolve = yes; reject = no; }); result.catch(() => {});
    const ready = new Promise((yes, no) => { readyResolve = yes; readyReject = no; }); ready.catch(() => {});
    const timeout = method === 'japan_candidate' ? 90000 : method === 'speed' ? 1600000 : method === 'start' ? 1200000 : ['resume_init', 'prune_failed_uploads', 'prune_failed_witness', 'prune_resolved_failed_uploads'].includes(method) ? 1800000 : 300000;
    const row = {method, resolve, reject, readyResolve, readyReject, transfer, timer: undefined};
    this.pending.set(id, row);
    this.arm(row, method === 'upload' ? UPLOAD_READY_MS : timeout, method === 'upload' ? 'upload_ready_timeout' : method + '_timeout');
    this.write(Buffer.from(JSON.stringify({id, method, params}) + '\n')).catch(error => this.abort(error));
    return {id, result, ready};
  }
  call(method, params) { return this.request(method, params).result; }
  async uploadFromReg(name, regSource, {expectedBytes, onProgress} = {}) {
    need(name === 'image.tar' && Number.isSafeInteger(expectedBytes) && expectedBytes > 0
      && (onProgress === undefined || typeof onProgress === 'function')
      && regSource && typeof regSource === 'object' && !Array.isArray(regSource)
      && Object.keys(regSource).sort().join(',') === 'amzDate,credential,etag,signature'
      && /^\d{8}T\d{6}Z$/.test(regSource.amzDate ?? '')
      && /^[A-Za-z0-9_+=./-]{1,256}\/\d{8}\/us-east-1\/s3\/aws4_request$/.test(regSource.credential ?? '')
      && /^[a-f0-9]{64}$/.test(regSource.signature ?? '') && /^"[a-f0-9]{32}"$/.test(regSource.etag ?? ''), 'reg_source');
    const transfer = {name, expectedBytes, sentBytes: 0, receivedBytes: 0, stage: 'ready', remotePhase: null, transport: 'reg',
      startedAt: this.now(), lastProgressAt: -Infinity, onProgress};
    try {
      // Only this JSON capability traverses SSH; body progress is exclusively
      // the exact host's counted HTTP reads. No binary bytes enter stdin here.
      const call = this.request('upload', {name, regSource: {...regSource}}, transfer);
      const result = await call.result;
      need(transfer.remotePhase === 'verifying' && transfer.receivedBytes === expectedBytes, 'reg_receipt');
      this.uploadProgress(transfer, 'upload_complete', true); return result;
    } catch (error) {
      const failure = this.failure ?? (/^china_(?:ssh|host)_[a-z0-9_]+$/.test(error?.message ?? '') ? error : Error('china_ssh_reg_upload'));
      this.abort(failure); this.uploadProgress(transfer, 'upload_failed', true); throw this.failure;
    }
  }
  async upload(name, filename, {expectedBytes, onProgress} = {}) {
    need(UPLOAD_FILES.has(name) && (onProgress === undefined || typeof onProgress === 'function'), 'upload_arguments');
    let info;
    try { info = await fs.lstat(filename); } catch { throw Error('china_ssh_upload_file'); }
    need(info.isFile() && !info.isSymbolicLink() && info.nlink === 1 && Number.isSafeInteger(info.size) && info.size > 0
      && (expectedBytes === undefined || expectedBytes === info.size), 'upload_file');
    const transfer = {name, expectedBytes: info.size, sentBytes: 0, receivedBytes: 0, stage: 'ready', remotePhase: null,
      startedAt: this.now(), lastProgressAt: -Infinity, onProgress};
    try {
      const call = this.request('upload', {name}, transfer);
      const begun = await Promise.race([call.ready, call.result.then(() => false)]);
      if (begun !== false) {
        this.uploadProgress(transfer, 'upload_sending', true);
        for await (const raw of createReadStream(filename, {highWaterMark: 128 * 1024})) {
          need(transfer.sentBytes + raw.length <= transfer.expectedBytes, 'upload_size');
          await this.write(raw); transfer.sentBytes += raw.length;
          const row = this.pending.get(call.id);
          if (row && transfer.stage === 'sending') this.arm(row, UPLOAD_IDLE_MS, 'upload_idle_timeout');
          if (transfer.stage === 'sending') this.uploadProgress(transfer, 'upload_sending');
        }
        need(transfer.sentBytes === transfer.expectedBytes, 'upload_size');
        // The local SSH pipe accepting every byte does not prove the host has
        // received it. Keep the inactivity deadline until its verifying receipt.
        if (transfer.stage === 'sending') this.uploadProgress(transfer, 'upload_sending', true);
      }
      const result = await call.result;
      this.uploadProgress(transfer, 'upload_complete', true); return result;
    } catch (error) {
      const failure = this.failure ?? (/^china_(?:ssh|host)_[a-z0-9_]+$/.test(error?.message ?? '') ? error : Error('china_ssh_upload_file'));
      this.abort(failure); this.uploadProgress(transfer, 'upload_failed', true); throw this.failure;
    }
  }
  async close() {
    const value = await this.call('close'); this.child.stdin.end();
    const exit = await this.waitForExit();
    if (this.exitWait?.terminated) throw this.failure ?? Error('china_ssh_exit_timeout');
    need(exit?.code === 0, 'exit'); return value;
  }
}

export async function openChinaSshSession({root, directory, privateKey = process.env.SSH_PRIVATE_KEY, captureSshPeer = false, spawnImpl = spawn}) {
  need(typeof captureSshPeer === 'boolean', 'peer_capture');
  const known = path.join(root, 'docs/operations/regcloud-staging-known-hosts');
  need(hash(await fs.readFile(known)) === 'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c', 'host_pin');
  const key = path.join(directory, 'ssh-key');
  need(typeof privateKey === 'string' && privateKey.length > 0, 'key_missing');
  await fs.writeFile(key, privateKey + '\n', {mode: 0o600, flag: 'wx'}); delete process.env.SSH_PRIVATE_KEY;
  const program = await fs.readFile(path.join(root, 'scripts/catalog-next/release-host.py'));
  const bootstrap = `import hashlib,sys;raw=sys.stdin.buffer.read(${program.length});assert len(raw)==${program.length};assert hashlib.sha256(raw).hexdigest()=='${hash(program)}';exec(compile(raw,'<exact-china-controller>','exec'))`;
  // Only the authenticated remote ssh shell supplies this observation. There
  // is no caller-provided address and no inherited local environment value.
  const command = '/usr/bin/env -i PATH=/usr/bin:/bin' + (captureSshPeer ? ' SSH_CONNECTION="$SSH_CONNECTION"' : '')
    + ' /usr/bin/python3 -I -B -c ' + quote(bootstrap);
  const args = ['-F', '/dev/null', '-T', '-i', key, '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes',
    '-o', 'ForwardAgent=no', '-o', 'StrictHostKeyChecking=yes', '-o', 'UserKnownHostsFile=' + known,
    '-o', 'GlobalKnownHostsFile=/dev/null', '-o', 'UpdateHostKeys=no', '-o', 'ConnectTimeout=10',
    '-o', 'ClearAllForwardings=yes', '-o', 'ServerAliveInterval=20', '-o', 'ServerAliveCountMax=3',
    'root@151.248.113.177', command];
  const child = spawnImpl('/usr/bin/ssh', args, {env: {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'}, stdio: ['pipe', 'pipe', 'pipe']});
  const session = new ChinaSshSession(child);
  // Bound transfer and startup of the verified controller separately from
  // the connection and each RPC. No command is retried on timeout.
  const timeout = setTimeout(() => session.abort(Error('china_ssh_bootstrap_timeout')), 120000);
  try { await session.write(program); await session.ready; return session; }
  catch (error) { session.abort(error); throw error; }
  finally { clearTimeout(timeout); await fs.rm(key, {force: true}); }
}
