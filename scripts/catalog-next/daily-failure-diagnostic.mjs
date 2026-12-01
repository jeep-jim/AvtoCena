import {types} from 'node:util';
import {checkedChinaStateStorageFailure} from './china-state.mjs';
import {checkedChinaGenerationStorageFailure} from './generation-storage.mjs';

// A diagnostic is a small projection of known control facts, never an error
// message, storage key, URL, response body, credential or publication receipt.
const CODES = new Set([
  'operation_failed', 'china_daily_failed', 'china_daily_clock',
  'china_daily_lease_lost', 'china_daily_state_changed',
  'china_state_clock', 'china_state_conflict', 'china_state_lease',
  'china_state_lease_not_active', 'china_state_lease_extension',
  'china_state_storage_transport', 'china_state_storage_response_incomplete',
  'china_state_storage_clock', 'china_state_privacy_not_checked',
  'china_state_missing_changed', 'china_state_object_acl', 'china_state_read',
  'china_state_document', 'china_state_canonical_document',
  'china_state_observation', 'china_state_observation_binding',
  'china_state_owner', 'china_state_write_not_committed', 'china_state_write_failed',
  'china_refresh_control_refused', 'china_refresh_control_invalid', 'china_refresh_control_disabled',
  'china_generation_storage_transport', 'china_generation_storage_incomplete',
]);
const PHASES = new Set(['foreground-lease-read', 'background-lease-read',
  'foreground-lease-validation', 'background-lease-validation', 'lease-renewal',
  'publication-state-read', 'publication-state-validation', 'preparation-control', 'preparation-storage', 'lease-release', 'cycle']);
const CONTROL_ORIGINS = new Set(['authority', 'collection-controls']);
const own = (value, key) => {
  if (!value || typeof value !== 'object' || types.isProxy(value)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
};
const code = error => {
  const value = own(error, 'message');
  return CODES.has(value) ? value : 'operation_failed';
};

export function chinaDailyStorageFailure(error) {
  try {
    const value = own(error, 'stateStorageFailure');
    if (!value || types.isProxy(value)) return null;
    return checkedChinaStateStorageFailure(value);
  } catch { return null; }
}

export function chinaDailyGenerationStorageFailure(error) {
  try {
    const value = own(error, 'generationStorageFailure');
    if (!value || types.isProxy(value)) return null;
    return checkedChinaGenerationStorageFailure(value);
  } catch { return null; }
}

export function checkedChinaDailyFailureDiagnostic(value) {
  const fail = () => { throw Error('china_daily_failure_diagnostic'); };
  if (!value || typeof value !== 'object' || types.isProxy(value)) return fail();
  const prototype = Object.getPrototypeOf(value), descriptors = Object.getOwnPropertyDescriptors(value);
  const required = ['version', 'kind', 'phase', 'code'], optional = ['controlOrigin', 'stateStorageFailure', 'generationStorageFailure'];
  if (![Object.prototype, null].includes(prototype)
    || !required.every(key => Object.hasOwn(descriptors, key))
    || !Reflect.ownKeys(descriptors).every(key => required.includes(key) || optional.includes(key))
    || !Reflect.ownKeys(descriptors).every(key => Object.hasOwn(descriptors[key], 'value'))) return fail();
  const result = Object.fromEntries(Object.keys(descriptors).map(key => [key, descriptors[key].value]));
  if (result.version !== 1 || result.kind !== 'china-daily-failure-v1'
    || !PHASES.has(result.phase) || !CODES.has(result.code)
    || Object.hasOwn(result, 'controlOrigin') && !CONTROL_ORIGINS.has(result.controlOrigin)) return fail();
  if (Object.hasOwn(result, 'stateStorageFailure')) {
    if (!result.stateStorageFailure || types.isProxy(result.stateStorageFailure)) return fail();
    result.stateStorageFailure = checkedChinaStateStorageFailure(result.stateStorageFailure);
  }
  if (Object.hasOwn(result, 'generationStorageFailure')) {
    if (!result.generationStorageFailure || types.isProxy(result.generationStorageFailure)) return fail();
    result.generationStorageFailure = checkedChinaGenerationStorageFailure(result.generationStorageFailure);
  }
  return Object.freeze(result);
}

export function readChinaDailyFailureDiagnostic(error) {
  try { return checkedChinaDailyFailureDiagnostic(own(error, 'dailyFailureDiagnostic')); }
  catch { return null; }
}

export function chinaDailyFailureDiagnostic(error, phase) {
  const existing = readChinaDailyFailureDiagnostic(error);
  if (existing) return existing;
  const storage = chinaDailyStorageFailure(error);
  const generationStorage = chinaDailyGenerationStorageFailure(error);
  return checkedChinaDailyFailureDiagnostic({version: 1, kind: 'china-daily-failure-v1', phase, code: code(error),
    ...(storage ? {stateStorageFailure: storage} : {}),
    ...(generationStorage ? {generationStorageFailure: generationStorage} : {})});
}

export function chinaDailyFailureError(error, phase) {
  const diagnostic = chinaDailyFailureDiagnostic(error, phase);
  const failure = Error(diagnostic.code === 'operation_failed' ? 'china_daily_failed' : diagnostic.code);
  failure.dailyFailureDiagnostic = diagnostic;
  if (diagnostic.stateStorageFailure) failure.stateStorageFailure = diagnostic.stateStorageFailure;
  if (diagnostic.generationStorageFailure) failure.generationStorageFailure = diagnostic.generationStorageFailure;
  return failure;
}

/** Preserve the existing refresh control boundary while retaining only typed
 * cause facts. refreshChinaSource already preserves china_refresh_control_ errors. */
export function chinaDailyControlFailure(error, controlOrigin) {
  const diagnostic = checkedChinaDailyFailureDiagnostic({
    ...chinaDailyFailureDiagnostic(error, 'preparation-control'), controlOrigin});
  const failure = Error(['china_refresh_control_invalid', 'china_refresh_control_disabled'].includes(diagnostic.code)
    ? diagnostic.code : 'china_refresh_control_refused');
  failure.dailyFailureDiagnostic = diagnostic;
  if (diagnostic.stateStorageFailure) failure.stateStorageFailure = diagnostic.stateStorageFailure;
  if (diagnostic.generationStorageFailure) failure.generationStorageFailure = diagnostic.generationStorageFailure;
  return failure;
}

/** Match the existing code-controller exception exactly: only an authenticated
 * typed GET transport miss for the lease's ACL/document is background uncertainty.
 * This grants no authority and does not cover renewal PUT/readback failures. */
export function transientChinaDailyHeartbeatReadFailure(error) {
  try {
    const failure = chinaDailyStorageFailure(error);
    if (!failure) return null;
    return failure.method === 'GET' && failure.target === 'lease' && ['document', 'acl'].includes(failure.part)
      && failure.cause !== 'UNKNOWN'
      && own(error, 'message') === (failure.phase === 'headers' ? 'china_state_storage_transport' : 'china_state_storage_response_incomplete')
      ? failure : null;
  } catch { return null; }
}
