import {parserMarketScope} from './parser-market-scope.mjs';

const TRANSIENT_STATUS = new Set([408,425,429,500,502,503,504]);
const TRANSPORT = new Set(['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED','ENETUNREACH','EHOSTUNREACH',
  'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET',
  'TIMEOUT','REQUEST_TIMEOUT','DEADLINE','UNCLASSIFIED']);
const READ_ERRORS = new Set(['transport','incomplete','http','deadline','missing_changed','object_acl','read',
  'privacy_changed','privacy_not_checked','response_size'].map(code => 'parser_storage_' + code));
const integer = value => Number.isSafeInteger(value) && value >= 0;
const need = (value,code) => { if (!value) throw Error('parser_immutable_' + code); };
function plain(value) {
  if (!value || typeof value !== 'object' || ![Object.prototype,null].includes(Object.getPrototypeOf(value))) return null;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  if (Object.values(descriptors).some(row => !Object.hasOwn(row,'value'))) return null;
  return Object.fromEntries(Object.entries(descriptors).map(([key,row]) => [key,row.value]));
}
export function safeParserStorageDiagnostic(value) {
  try {
    const row = plain(value);
    if (!row || Object.keys(row).some(key => !['method','area','attempts','httpStatus','transportCode'].includes(key))
      || !['GET','HEAD','PUT','POST'].includes(row.method) || !['controls','lease','source','storage'].includes(row.area)
      || !integer(row.attempts) || row.attempts > (row.area === 'lease' && ['GET','HEAD'].includes(row.method) ? 6 : 3)) return null;
    const status = Object.hasOwn(row,'httpStatus'),code = Object.hasOwn(row,'transportCode');
    if (status === code || status && (!Number.isInteger(row.httpStatus) || row.httpStatus < 100 || row.httpStatus > 599)
      || code && (typeof row.transportCode !== 'string' || !TRANSPORT.has(row.transportCode))) return null;
    return Object.freeze({method:row.method,area:row.area,attempts:row.attempts,
      ...(status ? {httpStatus:row.httpStatus} : {transportCode:row.transportCode})});
  } catch { return null; }
}
export function safeParserImmutableDiagnostic(value) {
  try {
    const row = plain(value),allowed = ['phase','writeAttempts','readbacks','writeAcknowledged','readback','writeHttpStatus','writeTransportCode','readErrorCode'];
    if (!row || Object.keys(row).some(key => !allowed.includes(key))
      || !['authority','create','readback','pause','deadline'].includes(row.phase)
      || !integer(row.writeAttempts) || row.writeAttempts > 3 || !integer(row.readbacks) || row.readbacks > 5
      || typeof row.writeAcknowledged !== 'boolean' || !['not_started','absent','equal','conflict','failed'].includes(row.readback)
      || Object.hasOwn(row,'writeHttpStatus') && (!Number.isInteger(row.writeHttpStatus) || row.writeHttpStatus < 100 || row.writeHttpStatus > 599)
      || Object.hasOwn(row,'writeTransportCode') && (typeof row.writeTransportCode !== 'string' || !TRANSPORT.has(row.writeTransportCode))
      || Object.hasOwn(row,'readErrorCode') && !READ_ERRORS.has(row.readErrorCode)) return null;
    return Object.freeze({...row});
  } catch { return null; }
}
const diagnosticFrom = error => safeParserStorageDiagnostic(error?.storageDiagnostic);
const retryable = diagnostic => diagnostic?.method === 'PUT' && (TRANSIENT_STATUS.has(diagnostic.httpStatus)
  || diagnostic.transportCode !== 'UNCLASSIFIED' && TRANSPORT.has(diagnostic.transportCode));
const acknowledgedReadTimeout = error => {
  const diagnostic = diagnosticFrom(error);
  return ['parser_storage_transport','parser_storage_incomplete'].includes(error?.message)
    && diagnostic?.method === 'GET' && diagnostic.area === 'storage' && diagnostic.attempts === 3
    && diagnostic.transportCode === 'TIMEOUT';
};

/** A repeat is a new conditional create after a fresh, successful absence read.
 * The generic transport never replays PUT/CAS. Existing exact bytes settle a
 * lost acknowledgement; a conflicting value or failed read never allows a write.
 * Callbacks must forward the supplied deadline clamp to their bounded transport. */
export async function createAndVerifyParserImmutable({market,storage,key,bytes,assertAuthority,deadlineAt,
  clock = Date.now,pause = ms => new Promise(resolve => setTimeout(resolve,ms))} = {}) {
  parserMarketScope(market).immutable(key);
  need(storage && typeof storage.create === 'function' && typeof storage.read === 'function'
    && typeof assertAuthority === 'function' && typeof clock === 'function' && typeof pause === 'function','capabilities');
  need(bytes instanceof Uint8Array && bytes.length > 0 && bytes.length <= 64 * 1024 ** 2,'bytes');
  const expected = Buffer.from(bytes),started = clock(); need(Number.isFinite(started),'clock');
  const supplied = deadlineAt === undefined ? Infinity : typeof deadlineAt === 'string' ? Date.parse(deadlineAt) : deadlineAt;
  need(supplied === Infinity || Number.isFinite(supplied),'deadline_input');
  const deadline = Math.min(started + 180000,supplied);
  let writeAttempts = 0,readbacks = 0,writeAcknowledged = false,readback = 'not_started',lastWriteDiagnostic,readRecoveryUsed = false;
  const fail = (code,phase,cause) => {
    const error = Error('parser_immutable_' + code),diagnostic = diagnosticFrom(cause) ?? lastWriteDiagnostic;
    if (diagnostic) Object.defineProperty(error,'storageDiagnostic',{value:diagnostic,enumerable:true});
    const value = {phase,writeAttempts,readbacks,writeAcknowledged,readback,
      ...(lastWriteDiagnostic?.httpStatus === undefined ? {} : {writeHttpStatus:lastWriteDiagnostic.httpStatus}),
      ...(lastWriteDiagnostic?.transportCode === undefined ? {} : {writeTransportCode:lastWriteDiagnostic.transportCode}),
      ...(phase === 'readback' && READ_ERRORS.has(cause?.message) ? {readErrorCode:cause.message} : {})};
    Object.defineProperty(error,'immutableDiagnostic',{value:Object.freeze(value),enumerable:true});
    throw error;
  };
  const budget = () => { if (!Number.isFinite(clock()) || clock() >= deadline) fail('deadline','deadline'); };
  const authority = async () => {
    budget(); try { if (await assertAuthority() === false) fail('authority_failed','authority'); }
    catch (error) { fail('authority_failed','authority',error); } budget();
  };
  const observe = async () => {
    let recovering = false;
    for (;;) {
      budget(); if (readbacks >= 5) fail('readback_limit','readback');
      let actual; readbacks++;
      try { actual = await storage.read(key,{deadlineAt:deadline}); }
      catch (error) {
        readback = 'failed';
        if (!writeAcknowledged || readRecoveryUsed || readbacks >= 5 || !acknowledgedReadTimeout(error))
          fail('readback_failed','readback',error);
        // One exhausted generation GET may be read again after a fresh lease
        // check, within this object's original budget. It never authorizes PUT.
        readRecoveryUsed = true; recovering = true;
        await authority(); continue;
      }
      budget();
      if (actual === null) {
        readback = 'absent';
        if (recovering) fail('create_unconfirmed','readback');
        return null;
      }
      if (!(actual instanceof Uint8Array)) { readback = 'failed'; fail('readback_shape','readback'); }
      const saved = Buffer.from(actual);
      if (!saved.equals(expected)) { readback = 'conflict'; fail('conflict','readback'); }
      readback = 'equal'; return saved;
    }
  };
  const verified = async data => { await authority(); return {verified:true,data,writeAttempts,readbacks}; };
  for (;;) {
    await authority(); budget(); writeAttempts++; writeAcknowledged = false; lastWriteDiagnostic = null;
    try { await storage.create(key,Buffer.from(expected),{ifNoneMatch:'*'},{deadlineAt:deadline}); writeAcknowledged = true; }
    catch (error) { lastWriteDiagnostic = diagnosticFrom(error); }
    budget();
    let saved = await observe(); if (saved !== null) return verified(saved);
    if (writeAttempts >= 3 || !writeAcknowledged && !retryable(lastWriteDiagnostic)) fail('create_unconfirmed','create');
    if (deadline - clock() <= 250) fail('deadline','deadline');
    try { await pause(250); } catch { fail('pause_failed','pause'); } budget();
    // Recheck after backoff. If the first write became visible, no second PUT
    // is needed. Otherwise the next loop checks the lease before If-None-Match.
    saved = await observe(); if (saved !== null) return verified(saved);
  }
}
