import {normalizeJapanCatalogParams} from './catalog-filter-query';

export const AJES_GROUPED_COUNT_PREDICATE_VERSION='japan-drive-unknown-groups-v3';
export const JAPAN_GROUP_SCHEMA_SHA256='33e7df9c1158b7de84fdf6cabfe3fabbbc554a983239089245297bff384d1bb0';
export const AJES_GROUPED_COUNT_FRESH_MS=30*60_000;
const retainedMs=7*24*60*60_000;
const hash64=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const nonnegative=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;

/** The fixed aggregate covers the broad AWD selection only. Display and
 * pagination parameters do not alter membership. A nonempty unproved filter,
 * including sanctions, cannot borrow this total from the broad selection. */
export function ajesGroupedCountSelection(params:Record<string,unknown>):Record<string,string>|null {
 if(!params||typeof params!=='object'||Array.isArray(params))return null;
 params=normalizeJapanCatalogParams(params);
 const ignored=new Set(['sort','page','pageSize','after','view','marketPage','countOnly','source']);
 const selection:Record<string,string>={};
 for(const [key,input] of Object.entries(params)){
  if(ignored.has(key))continue;
  const value=String(Array.isArray(input)?input[0]??'':input??'').trim();
  if(!value)continue;
  if(!['market','drive','city'].includes(key))return null;
  selection[key]=value;
 }
 if(selection.market&&selection.market!=='japan'||selection.drive!=='awd')return null;
 selection.market='japan';
 return Object.fromEntries(Object.entries(selection).sort(([a],[b])=>a.localeCompare(b)));
}

/** These weights describe SQL/locally evaluated cohorts, never known versus
 * unknown horsepower. The independent ROLLUP covers every source identity. */
export type AjesGroupedCountProof={
 version:1;kind:'japan-admitted-grouped';predicateVersion:typeof AJES_GROUPED_COUNT_PREDICATE_VERSION;
 requestedQueryHash:string;selectionKey:string;queryHash:string;evidenceEpoch:string;
 schemaContractSha256:typeof JAPAN_GROUP_SCHEMA_SHA256;
 identityMode:'same-statement-global-distinct';optionalFieldsMode:'same-statement-ambiguity-default';
 complete:true;sourceObservedAt:string;responseSha256:string;
 sourceTotal:number;sourceDistinctTotal:number;groupedTotal:number;groupCount:number;unknownGroups:number;
 knownWeight:number;unknownWeight:number;knownAdmittedTotal:number;unknownAdmittedTotal:number;admittedTotal:number;
};
export type AjesGroupedCountSummary={total:number;stale:boolean;observedAt:string;upperBound:false;countProof:AjesGroupedCountProof};
export type AjesGroupedCountBinding=Pick<AjesGroupedCountProof,'requestedQueryHash'|'selectionKey'|'queryHash'|'evidenceEpoch'>;

/** The server supplies exact expected bindings; the browser validates the same
 * finite proof and compares selectionKey with its current filter state. */
export function isAjesGroupedCountSummary(value:unknown,expected:Partial<AjesGroupedCountBinding>={},now=Date.now()):value is AjesGroupedCountSummary {
 if(!value||typeof value!=='object')return false;
 const summary=value as AjesGroupedCountSummary,proof=summary.countProof;
 if(summary.upperBound!==false||typeof summary.stale!=='boolean'||!nonnegative(summary.total)
  ||Object.hasOwn(summary,'sourceCountProof')||!proof||typeof proof!=='object')return false;
 if(proof.version!==1||proof.kind!=='japan-admitted-grouped'||proof.predicateVersion!==AJES_GROUPED_COUNT_PREDICATE_VERSION
  ||proof.complete!==true||proof.schemaContractSha256!==JAPAN_GROUP_SCHEMA_SHA256
  ||proof.identityMode!=='same-statement-global-distinct'||proof.optionalFieldsMode!=='same-statement-ambiguity-default'
  ||![proof.requestedQueryHash,proof.queryHash,proof.evidenceEpoch,proof.responseSha256].every(hash64))return false;
 if(typeof proof.selectionKey!=='string'||proof.selectionKey.length>2048)return false;
 try{
  const selected=ajesGroupedCountSelection(JSON.parse(proof.selectionKey));
  if(!selected||JSON.stringify(selected)!==proof.selectionKey)return false;
 }catch{return false;}
 for(const key of ['requestedQueryHash','selectionKey','queryHash','evidenceEpoch'] as const)
  if(expected[key]!==undefined&&proof[key]!==expected[key])return false;
 if(typeof summary.observedAt!=='string'||summary.observedAt!==proof.sourceObservedAt
  ||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(summary.observedAt))return false;
 const age=now-Date.parse(summary.observedAt);
 if(!Number.isFinite(now)||!Number.isFinite(age)||age<0||age>=(summary.stale?retainedMs:AJES_GROUPED_COUNT_FRESH_MS))return false;
 const numbers=[proof.sourceTotal,proof.sourceDistinctTotal,proof.groupedTotal,proof.groupCount,proof.unknownGroups,
  proof.knownWeight,proof.unknownWeight,proof.knownAdmittedTotal,proof.unknownAdmittedTotal,proof.admittedTotal];
 if(!numbers.every(nonnegative)||proof.groupCount>499||proof.unknownGroups>proof.groupCount
  ||proof.sourceDistinctTotal!==proof.sourceTotal||proof.groupedTotal!==proof.sourceTotal
  ||proof.knownWeight+proof.unknownWeight!==proof.sourceTotal
  ||proof.groupCount!==proof.unknownGroups+(proof.knownWeight>0?1:0)
  ||proof.unknownWeight<proof.unknownGroups||(proof.unknownWeight===0)!==(proof.unknownGroups===0)
  ||proof.knownAdmittedTotal>proof.knownWeight||proof.unknownAdmittedTotal>proof.unknownWeight
  ||proof.knownAdmittedTotal+proof.unknownAdmittedTotal!==proof.admittedTotal
  ||proof.admittedTotal!==summary.total||summary.total>proof.sourceTotal
  ||(proof.sourceTotal===0)!==(proof.groupCount===0))return false;
 return true;
}
