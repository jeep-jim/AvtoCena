import {SAFARI_WEB_RUNTIME,CHINA_PRICE_WEB_RUNTIME,acceptsWebReader,CATALOG_SEARCH_RUNTIME} from './catalog-search-readers.mjs';
import {isDeepStrictEqual} from 'node:util';
import {europeRefreshDecision} from './europe-cadence.mjs';
import {safeEuropeStorageDiagnostic} from './europe-immutable-write.mjs';

const SOURCE_BUDGET_MS = 5 * 3600000, MAX_PASSES = 3, PAUSE_MS = 10000;
const transientCodes = new Set(['TIMEOUT','DEADLINE','ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED',
  'ENETUNREACH','EHOSTUNREACH','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET']);
const transientStatus = new Set([408,425,429,500,502,503,504]);
const readFailures = new Set(['europe_source_request_failed','europe_source_controls_failed','europe_state_read_failed',
  'europe_storage_transport','europe_storage_incomplete','europe_storage_http','europe_storage_deadline']);
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
const CHINA_INVOICE_WEB_RUNTIME = 'ece80d7832ce36461d229fd60c7016eb18a77031';
export function acceptsEuropeWebReader(choices,sha) {
  return acceptsWebReader(choices,sha) || (choices.length > 1 && choices.at(-1) === CATALOG_SEARCH_RUNTIME
    && (sha === CHINA_INVOICE_WEB_RUNTIME || sha === CHINA_PRICE_WEB_RUNTIME || sha === SAFARI_WEB_RUNTIME));
}
export const isEuropeSourceReadFailureCode = code => readFailures.has(code);

// Only a prepared publication can be staged on a reviewed successor.
// The caller has checked the exact serving history and observed the live
// release. The host independently checks that history again under recovery.
export function europeStageRecovery({intent,accepted,servingRuntimeShas,servingRuntimeSha}) {
  const {candidate,previous,owner} = intent;
  if (intent.status !== 'prepared' || intent.transition !== 'publish' || !previous?.found
    || !isDeepStrictEqual(previous,accepted) || !owner || !isDeepStrictEqual(owner,candidate?.owner)
    || candidate.generationId !== 'gen_europe_' + owner.runId + '_' + owner.attempt
    || !Array.isArray(servingRuntimeShas) || !servingRuntimeShas.includes(candidate.runtimeSha)
    || !acceptsEuropeWebReader(servingRuntimeShas,servingRuntimeSha)
    || (servingRuntimeShas.includes(servingRuntimeSha)
      && servingRuntimeShas.indexOf(servingRuntimeSha) < servingRuntimeShas.indexOf(candidate.runtimeSha)))
    throw Error('europe_cycle_recovery_binding');
  return {preparedRuntimeSha:candidate.runtimeSha,runtimeShas:[...servingRuntimeShas]};
}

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
    try {
      const result = await runCycle({sourceDeadlineAt});
      // A recovered publication may already be due. Once its lease is
      // released, let the ordinary cycle reread state and enforce cadence
      // under a fresh lease. Never reset the original job deadline.
      if (result?.reconciled === true && result.status === 'accepted' && result.published === true
        && result.completed === true && result.leaseReleased === true && clock() < deadline
        && europeRefreshDecision({accepted:{current:result},now:new Date(clock()).toISOString()}).due) {
        await onProgress({phase:'europe_recovered_source_due',generationId:result.generationId,sourceDeadlineAt});
        return await runCycle({sourceDeadlineAt});
      }
      return result;
    }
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
