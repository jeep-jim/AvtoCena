import {isDeepStrictEqual} from 'node:util';
import {validateEuropeCompleteSourceReference} from './europe-source-reuse.mjs';

const SHA = /^[a-f0-9]{64}$/;
const GEN = /^gen_europe_[1-9][0-9]*_[1-9][0-9]*$/;
const need = (value,code) => { if (!value) throw Error('europe_source_recovery_' + code); };

/** A one-generation recovery pin. It is usable only while production still
 * serves the exact predecessor that existed when the immutable source was
 * captured. Once another generation is accepted it becomes inert. */
export function validateEuropeRecoverySourceArchive(value) {
  need(value && typeof value === 'object' && !Array.isArray(value)
    && isDeepStrictEqual(Object.keys(value).sort(),['kind','predecessor','source','version'])
    && value.version === 1 && value.kind === 'europe-recovery-source-v1','shape');
  const predecessor = value.predecessor;
  need(predecessor && typeof predecessor === 'object' && !Array.isArray(predecessor)
    && isDeepStrictEqual(Object.keys(predecessor).sort(),['generationId','manifestSha256'])
    && GEN.test(predecessor.generationId ?? '') && SHA.test(predecessor.manifestSha256 ?? ''),'predecessor');
  return Object.freeze({version:1,kind:'europe-recovery-source-v1',
    predecessor:Object.freeze({...predecessor}),source:validateEuropeCompleteSourceReference(value.source)});
}

export function selectEuropeRecoverySource({recovery,accepted}) {
  if (recovery === undefined) return undefined;
  recovery = validateEuropeRecoverySourceArchive(recovery);
  const current = accepted?.found === true ? accepted.value?.current : null;
  return current?.generationId === recovery.predecessor.generationId
    && current?.manifestSha256 === recovery.predecessor.manifestSha256 ? recovery.source : undefined;
}
