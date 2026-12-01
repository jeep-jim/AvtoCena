import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedChinaDailyFailureDiagnostic, chinaDailyFailureDiagnostic, chinaDailyFailureError,
  chinaDailyControlFailure, readChinaDailyFailureDiagnostic, chinaDailyStorageFailure, chinaDailyGenerationStorageFailure,
  transientChinaDailyHeartbeatReadFailure} from '../scripts/catalog-next/daily-failure-diagnostic.mjs';

const facts = (extra = {}) => ({version: 1, kind: 'china-state-storage-failure-v1', method: 'GET',
  target: 'lease', part: 'document', phase: 'headers', attempts: 3, cause: 'TIME_LIMIT', ...extra});
function failure(extra = {}, message = 'china_state_storage_transport') {
  const error = Error(message); error.stateStorageFailure = facts(extra);
  error.cause = Error('private://credential-canary'); return error;
}

test('control diagnostics retain exact typed cause and origin through the existing refresh boundary', () => {
  const original = failure(), foreground = chinaDailyFailureError(original, 'foreground-lease-read');
  const control = chinaDailyControlFailure(foreground, 'authority');
  assert.equal(control.message, 'china_refresh_control_refused');
  assert.deepEqual(readChinaDailyFailureDiagnostic(control), {version: 1, kind: 'china-daily-failure-v1',
    phase: 'foreground-lease-read', code: original.message, controlOrigin: 'authority', stateStorageFailure: facts()});
  assert.equal(JSON.stringify(control).includes('credential-canary'), false);
  assert(Object.isFrozen(control.dailyFailureDiagnostic) && Object.isFrozen(control.dailyFailureDiagnostic.stateStorageFailure));
  assert.notEqual(control.dailyFailureDiagnostic.stateStorageFailure, original.stateStorageFailure);
  for (const code of ['china_refresh_control_invalid', 'china_refresh_control_disabled']) {
    const error = chinaDailyControlFailure(Error(code), 'collection-controls');
    assert.equal(error.message, code);
    assert.equal(error.dailyFailureDiagnostic.controlOrigin, 'collection-controls');
  }
});

test('only matching typed background lease GET transport facts qualify as uncertainty', () => {
  for (const part of ['acl', 'document']) for (const phase of ['headers', 'body']) {
    const message = phase === 'headers' ? 'china_state_storage_transport' : 'china_state_storage_response_incomplete';
    assert.deepEqual(transientChinaDailyHeartbeatReadFailure(failure({part, phase}, message)), facts({part, phase}));
  }
  for (const error of [failure({method: 'PUT', attempts: 1}), failure({cause: 'UNKNOWN'}),
    failure({target: 'accepted'}), failure({target: 'bucket', part: 'acl'}), failure({part: 'policy'}),
    failure({privateUrl: 'credential-canary'}), failure({}, 'china_state_object_acl'),
    failure({phase: 'body'}), Error('china_state_storage_transport')])
    assert.equal(transientChinaDailyHeartbeatReadFailure(error), null);
});

test('prefix-spoofed messages, accessors, proxies and inherited facts cannot leak or execute', () => {
  let accesses = 0;
  const trap = () => { accesses++; throw Error('credential-canary'); };
  const accessor = {}; Object.defineProperty(accessor, 'message', {get: trap});
  const proxy = new Proxy({}, {get: trap, getPrototypeOf: trap, ownKeys: trap, getOwnPropertyDescriptor: trap});
  const inherited = Object.create({message: 'china_state_storage_transport', stateStorageFailure: facts()});
  for (const error of [Error('china_state_credential_canary'), accessor, proxy, inherited]) {
    const result = chinaDailyControlFailure(error, 'collection-controls');
    assert.equal(result.message, 'china_refresh_control_refused');
    assert.equal(result.dailyFailureDiagnostic.code, 'operation_failed');
    assert.equal(result.dailyFailureDiagnostic.stateStorageFailure, undefined);
    assert(!JSON.stringify(result).includes('credential'));
  }
  const metadata = failure(); Object.defineProperty(metadata, 'stateStorageFailure', {get: trap});
  assert.equal(chinaDailyStorageFailure(metadata), null);
  const nestedProxy = failure(); nestedProxy.stateStorageFailure = proxy;
  assert.equal(chinaDailyStorageFailure(nestedProxy), null);
  const reportAccessor = {}; Object.defineProperty(reportAccessor, 'dailyFailureDiagnostic', {get: trap});
  assert.equal(readChinaDailyFailureDiagnostic(reportAccessor), null);
  assert.equal(accesses, 0);
});

test('diagnostic projection rejects arbitrary fields, symbols, nested secrets and invalid phases', () => {
  const valid = chinaDailyFailureDiagnostic(failure(), 'lease-release');
  for (const value of [{...valid, privateKey: 'credential-canary'}, {...valid, phase: 'private-path'},
    {...valid, code: 'china_state_credential_canary'}, {...valid, controlOrigin: 'private-origin'},
    {...valid, stateStorageFailure: {...facts(), url: 'credential-canary'}},
    {...valid, [Symbol('private')]: 'credential-canary'}])
    assert.throws(() => checkedChinaDailyFailureDiagnostic(value), /china_daily_failure_diagnostic|china_state_storage_failure_evidence/);
  const accessor = {...valid}; Object.defineProperty(accessor, 'code', {get: () => assert.fail('getter executed')});
  assert.throws(() => checkedChinaDailyFailureDiagnostic(accessor), /china_daily_failure_diagnostic/);
});

test('private generation failures retain only the checked typed storage projection', () => {
  const facts = {version: 1, kind: 'china-generation-storage-failure-v1', method: 'GET', target: 'generation',
    part: 'object', phase: 'body', attempts: 3, cause: 'UND_ERR_SOCKET'};
  const error = Error('china_generation_storage_incomplete'); error.generationStorageFailure = facts;
  error.cause = Error('private-object credential-canary');
  const wrapped = chinaDailyFailureError(error, 'preparation-storage');
  assert.equal(wrapped.message, error.message);
  assert.deepEqual(wrapped.dailyFailureDiagnostic, {version: 1, kind: 'china-daily-failure-v1',
    phase: 'preparation-storage', code: error.message, generationStorageFailure: facts});
  assert.equal(wrapped.dailyFailureDiagnostic.stateStorageFailure, undefined);
  assert(Object.isFrozen(wrapped.generationStorageFailure)); assert.notEqual(wrapped.generationStorageFailure, facts);
  assert(!JSON.stringify(wrapped).includes('credential-canary'));
  for (const invalid of [{...facts, key: 'private-object'}, {...facts, cause: 'credential-canary'},
    {...facts, method: 'PUT', attempts: 2}]) {
    error.generationStorageFailure = invalid;
    assert.equal(chinaDailyGenerationStorageFailure(error), null);
    assert.equal(chinaDailyFailureDiagnostic(error, 'preparation-storage').generationStorageFailure, undefined);
  }
  let accessed = 0;
  Object.defineProperty(error, 'generationStorageFailure', {get: () => { accessed++; throw Error('secret'); }});
  assert.equal(chinaDailyGenerationStorageFailure(error), null); assert.equal(accessed, 0);
});
