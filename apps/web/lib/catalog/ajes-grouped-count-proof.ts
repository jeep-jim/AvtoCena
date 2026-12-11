export const AJES_GROUPED_COUNT_PREDICATE_VERSION='japan-drive-flat-groups-v5';
export const AJES_GROUPED_COUNT_SCHEMA_SHA256='33e7df9c1158b7de84fdf6cabfe3fabbbc554a983239089245297bff384d1bb0';
const FRESH_MS=30*60_000;
const RETAINED_MS=7*24*60*60_000;

export type AjesGroupedCountBinding={
 requestedQueryHash:string;queryHash:string;evidenceEpoch:string;schemaContractSha256:string;
};
export type AjesGroupedCountProof=AjesGroupedCountBinding&{
 version:1;kind:'japan-admitted-grouped';predicateVersion:typeof AJES_GROUPED_COUNT_PREDICATE_VERSION;
 complete:true;sourceObservedAt:string;sourceTotal:number;groupedTotal:number;groupCount:number;
 admittedTotal:number;sqlAdmittedTotal:number;nativeAdmittedTotal:number;
 groupingWitness:'binary-extrema';maxUnknownKeyBytes:number;
 coverage:'complete-single-group-response';sourceGroupLimit:500;observedGroups:number;
};
export type AjesGroupedCountSummary={
 total:number;stale:boolean;observedAt:string;upperBound:false;countProof:AjesGroupedCountProof;
};
const hash64=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const integer=(value:unknown):value is number=>Number.isSafeInteger(value)&&Number(value)>=0;

/** The native evaluator proves the single response and every local admission.
 * This public shape binds its total without exporting SQL or source cohorts.
 * Retention preserves the original observation and cannot renew exactness. */
export function isAjesGroupedCountSummary(value:unknown,expected:Partial<AjesGroupedCountBinding>={},now=Date.now()):value is AjesGroupedCountSummary {
 if(!value||typeof value!=='object')return false;
 const summary=value as AjesGroupedCountSummary,proof=summary.countProof;
 if(!proof||typeof proof!=='object'||proof.version!==1||proof.kind!=='japan-admitted-grouped'
  ||proof.predicateVersion!==AJES_GROUPED_COUNT_PREDICATE_VERSION||proof.schemaContractSha256!==AJES_GROUPED_COUNT_SCHEMA_SHA256
  ||proof.complete!==true||proof.coverage!=='complete-single-group-response'||proof.sourceGroupLimit!==500)return false;
 if(!integer(summary.total)||typeof summary.stale!=='boolean'||summary.upperBound!==false
  ||typeof summary.observedAt!=='string'||proof.sourceObservedAt!==summary.observedAt
  ||'sourceCountProof' in summary||'selectionScope' in summary||'prototype' in summary)return false;
 for(const key of ['requestedQueryHash','queryHash','evidenceEpoch','schemaContractSha256'] as const)
  if(!hash64(proof[key])||expected[key]!==undefined&&proof[key]!==expected[key])return false;
 for(const key of ['sourceTotal','groupedTotal','groupCount','admittedTotal','sqlAdmittedTotal','nativeAdmittedTotal','maxUnknownKeyBytes','observedGroups'] as const)
  if(!integer(proof[key]))return false;
 if(proof.admittedTotal!==summary.total||proof.groupedTotal!==proof.sourceTotal||proof.sourceTotal<summary.total
  ||proof.sqlAdmittedTotal+proof.nativeAdmittedTotal!==summary.total
  ||proof.groupCount<1||proof.groupCount>=proof.sourceGroupLimit||proof.groupCount>proof.sourceTotal
  ||proof.observedGroups!==proof.groupCount
  ||proof.groupingWitness!=='binary-extrema'||proof.maxUnknownKeyBytes>512*1024)return false;
 const age=now-Date.parse(summary.observedAt);
 return Number.isFinite(now)&&Number.isFinite(age)&&age>=0&&age<(summary.stale?RETAINED_MS:FRESH_MS);
}
