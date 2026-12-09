import {safeEuropeStorageDiagnostic} from './europe-immutable-write.mjs';

const SOURCE_BUDGET_MS = 5 * 3600000, MAX_PASSES = 3, PAUSE_MS = 10000;
const transientCodes = new Set(['TIMEOUT','DEADLINE','ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED',
  'ENETUNREACH','EHOSTUNREACH','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET']);
const transientStatus = new Set([408,425,429,500,502,503,504]);
const readFailures = new Set(['europe_source_request_failed','europe_source_controls_failed','europe_state_read_failed',
  'europe_storage_transport','europe_storage_incomplete','europe_storage_http','europe_storage_deadline']);
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
export const isEuropeSourceReadFailureCode = code => readFailures.has(code);

/** A new pass is permitted only after the failed reader has positively released
 * its lease. runCycle creates a fresh manager and guard, while the unchanged
 * native run/attempt/producer reopens its own verified local source prefix.
 * Ownership loss, publication uncertainty and later preparation failures are
 * never converted into a retry. */
export function canResumeEuropeSourceRead(error) {
  const report = error?.report,preparation = report?.preparation;
  const diagnostic = safeEuropeStorageDiagnostic(preparation?.storageDiagnostic);
  const leaseRead = preparation?.stage === 'lease' && preparation.errorCode === 'europe_state_read_failed'
    && diagnostic?.area === 'lease';
  const controlsRead = preparation?.stage === 'controls_read' && diagnostic?.area === 'controls'
    && ['europe_storage_transport','europe_storage_incomplete','europe_storage_http','europe_storage_deadline'].includes(preparation.errorCode);
  return report?.version === 1 && report.kind === 'europe-cycle-report-v1' && report.market === 'europe'
    && report.minimumYear === null && report.status === 'failed' && report.completed === false
    && isEuropeSourceReadFailureCode(report.errorCode)
    && report.published === false && report.leaseReleased === true
    && !report.reconciliationRequired && !report.rolledBack
    && preparation?.phase === 'source_controls' && preparation.recoveryScope === 'source' && (leaseRead || controlsRead)
    && (preparation.providerErrorCode === undefined || preparation.providerErrorCode === 'auto_api_transport_failed')
    && ['GET','HEAD'].includes(diagnostic.method)
    && (transientCodes.has(diagnostic.transportCode) || transientStatus.has(diagnostic.httpStatus));
}

/** Bounded continuation inside the SAME native GitHub job. The callback keeps
 * the real invocation identity; no event, run ID, attempt or producer is changed.
 * Every pass shares one original five-hour source deadline. */
export async function runEuropeCycleWithReadRecovery({runCycle,clock = Date.now,pause = delay,onProgress = () => {}} = {}) {
  if (typeof runCycle !== 'function' || typeof clock !== 'function' || typeof pause !== 'function'
    || typeof onProgress !== 'function') throw Error('europe_cycle_recovery_capabilities');
  const startedAt = clock();
  if (!Number.isSafeInteger(startedAt) || startedAt < 0) throw Error('europe_cycle_recovery_clock');
  const deadline = startedAt + SOURCE_BUDGET_MS,sourceDeadlineAt = new Date(deadline).toISOString();
  for (let pass = 1; pass <= MAX_PASSES; pass++) {
    try { return await runCycle({sourceDeadlineAt}); }
    catch (error) {
      if (pass === MAX_PASSES || !canResumeEuropeSourceRead(error) || clock() + PAUSE_MS >= deadline) throw error;
      await onProgress({phase:'europe_source_read_recovery',completedPasses:pass,nextPass:pass + 1,
        leaseReleased:true,sourceDeadlineAt,storageDiagnostic:safeEuropeStorageDiagnostic(error.report.preparation.storageDiagnostic)});
      await pause(PAUSE_MS);
      if (clock() >= deadline) throw error;
    }
  }
  throw Error('europe_cycle_recovery_exhausted');
}
