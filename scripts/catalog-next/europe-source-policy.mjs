import {createHash} from 'node:crypto';
import {EUROPE_MARKET,EUROPE_SOURCE_ID,EUROPE_REFRESH_INTERVAL_MS,checkedEuropeSourceScope}
  from './europe-source-contract.mjs';

export const EUROPE_SOURCE_POLICY_PATH = '.github/operations/catalog-next/europe-source-policy.json';
export const EUROPE_SOURCE_POLICY_KIND = 'europe-owner-source-policy-v1';
export const EUROPE_SOURCE_POLICY_INSTRUCTION_DATE = '2026-12-05';
const need = (value,code) => { if (!value) throw Error('europe_policy_' + code); };
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value,expected) => record(value)
  && Object.keys(value).sort().join(',') === [...expected].sort().join(',');

/** The owner's confirmed selection is data, not an execution capability.
 * This pure validator performs no I/O, reads or changes no collection switch,
 * and proves no upstream completeness. Unknown raw values stay saved; it does
 * not guess their year or automatically admit them to the published catalog.
 * A collector still needs its separately reviewed access and invocation gate. */
export function checkedEuropeSourcePolicy(value) {
  need(keys(value,['version','kind','market','sourceId','ownerInstruction','scope','refresh','rawCapture','damage','limits','authority'])
    && value.version === 1 && value.kind === EUROPE_SOURCE_POLICY_KIND
    && value.market === EUROPE_MARKET && value.sourceId === EUROPE_SOURCE_ID,'shape');
  const instruction = value.ownerInstruction;
  need(keys(instruction,['date','origin']) && instruction.date === EUROPE_SOURCE_POLICY_INSTRUCTION_DATE
    && instruction.origin === 'current_owner_chat','instruction');
  const scope = checkedEuropeSourceScope(value.scope);
  need(scope.years.mode === 'range' && scope.years.min === 2015 && scope.years.max === null
    && scope.powerHp.mode === 'all' && scope.engineCc.mode === 'all','selection');
  const refresh = value.refresh;
  need(keys(refresh,['intervalHours','basis']) && refresh.intervalHours === 48
    && refresh.intervalHours * 3600000 === EUROPE_REFRESH_INTERVAL_MS
    && refresh.basis === 'accepted_source_observed_at','refresh');
  const raw = value.rawCapture;
  need(keys(raw,['beforeParsing','beforeAdmission','unknownValues','missingPrice','invalidRows'])
    && raw.beforeParsing === true && raw.beforeAdmission === true && raw.unknownValues === 'retain'
    && raw.missingPrice === 'retain' && raw.invalidRows === 'retain_with_reason','raw_capture');
  need(keys(value.damage,['mode']) && value.damage.mode === 'unspecified','damage');
  need(keys(value.limits,['maximumSourceRows','maximumPages']) && value.limits.maximumSourceRows === null
    && value.limits.maximumPages === null,'limits');
  const authority = value.authority;
  need(keys(authority,['collection','sourceCompleteness','publication','withdrawal'])
    && Object.values(authority).every(item => item === false),'authority');
  return Object.freeze({version:1,kind:EUROPE_SOURCE_POLICY_KIND,market:EUROPE_MARKET,sourceId:EUROPE_SOURCE_ID,
    ownerInstruction:Object.freeze({date:EUROPE_SOURCE_POLICY_INSTRUCTION_DATE,origin:'current_owner_chat'}),scope,
    refresh:Object.freeze({intervalHours:48,basis:'accepted_source_observed_at'}),
    rawCapture:Object.freeze({beforeParsing:true,beforeAdmission:true,unknownValues:'retain',missingPrice:'retain',invalidRows:'retain_with_reason'}),
    damage:Object.freeze({mode:'unspecified'}),limits:Object.freeze({maximumSourceRows:null,maximumPages:null}),
    authority:Object.freeze({collection:false,sourceCompleteness:false,publication:false,withdrawal:false})});
}

/** Deterministic binding for future raw receipts. A matching digest cannot
 * substitute for actual capture, partition/snapshot evidence or acceptance. */
export const europeSourcePolicySha256 = value => createHash('sha256')
  .update(JSON.stringify(checkedEuropeSourcePolicy(value))).digest('hex');
