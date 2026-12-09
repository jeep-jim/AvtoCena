import {formatCatalogCount} from './count-format';
import type {AjesCountProof} from './ajes-census';
import {isAjesSourceCountSummary,type AjesSourceCountProof} from './ajes-source-count';

export const AJES_COUNT_FRESH_MS=30*60_000;

export type AjesAdmittedScalarProof={version:1;kind:'japan-admitted-scalar';complete:true;predicateVersion:'japan-drive-flat-v1';
 requestedQueryHash:string;queryHash:string;localEpoch:string;admittedTotal:number};
export type AjesAdmittedScalarSummary={total:number;stale:boolean;observedAt:string;upperBound:false;countProof:AjesAdmittedScalarProof};
export function isAjesAdmittedScalarSummary(summary:unknown):summary is AjesAdmittedScalarSummary {
 if(!summary||typeof summary!=='object')return false;
 const value=summary as AjesCountSummary,proof=value.countProof;
 return value.upperBound===false&&typeof value.stale==='boolean'&&Number.isSafeInteger(value.total)&&value.total>=0
  &&typeof value.observedAt==='string'&&Number.isFinite(Date.parse(value.observedAt))
  &&!value.sourceCountProof&&value.selectionScope===undefined&&value.precision===undefined
  &&proof?.version===1&&proof.kind==='japan-admitted-scalar'&&proof.complete===true&&proof.predicateVersion==='japan-drive-flat-v1'
  &&proof.admittedTotal===value.total&&[proof.requestedQueryHash,proof.queryHash,proof.localEpoch].every(hash=>typeof hash==='string'&&/^[a-f0-9]{64}$/.test(hash));
}

export type AjesCountSummary = {total:number; stale:boolean; observedAt:string; upperBound:boolean;countProof?:AjesCountProof|AjesAdmittedScalarProof;
 precision?:'source-upper-bound';selectionScope?:'source-candidates';sourceScopeComplete?:boolean;sourceCountProof?:AjesSourceCountProof};
/** Drive is resolved after the source query. Its candidate COUNT does not
 * describe the selected drive, including when retained from an older render.
 * A complete, locally admitted count remains useful for this same selection. */
export function ajesCountForSelection(summary:AjesCountSummary|null|undefined,selection:Record<string,unknown>|string):AjesCountSummary|null {
 let params:Record<string,unknown>;
 try{params=typeof selection==='string'?JSON.parse(selection):selection;}catch{return summary??null;}
 if(!params||typeof params!=='object'||Array.isArray(params))return summary??null;
 const drive=String(Array.isArray(params.drive)?params.drive[0]??'':params.drive??'').trim();
 if(params.market==='japan'&&params.stock!=='green'&&drive
  &&(summary?.upperBound||summary?.sourceCountProof||summary?.selectionScope==='source-candidates'))return null;
 return summary??null;
}
/** A retained proof keeps its original observation time. Failed refreshes
 * cannot extend the backend counter's thirty-minute freshness window. */
function agedCount(summary?:AjesCountSummary|null):AjesCountSummary|null {
 if(!summary||summary.stale)return summary??null;
 const observedAt=Date.parse(summary.observedAt);
 return !Number.isFinite(observedAt)||Date.now()-observedAt>=AJES_COUNT_FRESH_MS?{...summary,stale:true}:summary;
}
function admittedCount(summary?:AjesCountSummary|null):summary is AjesCountSummary {
 if(!summary||summary.upperBound||!Number.isSafeInteger(summary.total)||summary.total<0)return false;
 if(summary.sourceCountProof||summary.selectionScope==='source-candidates')return false;
 const age=Date.now()-Date.parse(summary.observedAt);
 if(!Number.isFinite(age)||age<0||age>=7*24*60*60_000)return false;
 // Older completely exhausted pages also carry an exact count. When a census
 // proof is supplied, its coverage and admitted result must agree with it.
 const proof=summary.countProof;
 if(proof?.kind==='japan-admitted-scalar')return isAjesAdmittedScalarSummary(summary);
 return proof===undefined||Boolean(proof)&&proof.version===1&&proof.kind==='japan-admitted-census'&&proof.complete===true
  &&proof.admittedTotal===summary.total&&proof.groupedTotal===proof.sourceTotal&&proof.sourceDistinctTotal===proof.sourceTotal
  &&[proof.sourceTotal,proof.knownTotal,proof.unknownTotal].every(value=>Number.isSafeInteger(value)&&value>=0)
  &&proof.knownTotal+proof.unknownTotal===summary.total;
}
function usableCount(summary?:AjesCountSummary|null):summary is AjesCountSummary {
 return admittedCount(summary)||isAjesSourceCountSummary(summary);
}
/** Display only the validated aggregate. Freshness and provenance remain in
 * metadata; an unavailable aggregate never becomes the number of loaded cards. */
export function ajesCountText(summary?:AjesCountSummary|null):string {
 summary=agedCount(summary);
 return usableCount(summary)?formatCatalogCount(summary.total):'';
}
export function exactAjesCount(summary?:AjesCountSummary|null):number|undefined {
 summary=agedCount(summary);
 return admittedCount(summary)&&!summary.stale?summary.total:undefined;
}
/** Keep a proven total through an append outage, and let a newer source
 * observation supersede it. These inputs must belong to the same query. */
export function latestAjesCountSummary(previous?:AjesCountSummary|null,incoming?:AjesCountSummary|null):AjesCountSummary|null {
 previous=agedCount(previous);incoming=agedCount(incoming);
 if(!usableCount(incoming))return usableCount(previous)?previous:null;
 if(!usableCount(previous))return incoming;
 // A complete admitted observation is more informative than a candidate
 // bound. Keep it for its own freshness window; a refusal cannot renew it.
 if(!previous.stale&&admittedCount(previous)&&incoming.upperBound)return previous;
 if(!incoming.stale&&admittedCount(incoming)&&previous.upperBound)return incoming;
 const priorTime=Date.parse(previous.observedAt),nextTime=Date.parse(incoming.observedAt);
 return agedCount(Number.isFinite(priorTime)&&(!Number.isFinite(nextTime)||priorTime>nextTime)?previous:incoming);
}
/** The heading is the full matching inventory. The number already appended is
 * independent metadata; it never substitutes for a missing inventory total. */
export function ajesVisibleCount(summary?:AjesCountSummary|null,loaded?:number) {
 summary=agedCount(summary);
 const loadedCount=typeof loaded==='number'&&Number.isSafeInteger(loaded)&&loaded>=0?loaded:undefined;
 const exact=exactAjesCount(summary);
 // A late independent aggregate may describe a newer source observation. It
 // cannot turn already visible cars into a zero or a smaller exact selection.
 const total=exact!==undefined&&(loadedCount===undefined||exact>=loadedCount)?exact:undefined;
 if(total!==undefined)return {text:ajesCountText(summary),total,loadedCount,status:'exact' as const};
 if(summary?.stale&&usableCount(summary))return {text:ajesCountText(summary),total,loadedCount,status:'stale' as const};
 // A source count can be useful without proving an admitted inventory total.
 // Only a complete candidate scope is an upper bound of the user's selection.
 if(isAjesSourceCountSummary(summary)&&(loadedCount===undefined||summary.total>=loadedCount))
  return {text:ajesCountText(summary),total,loadedCount,status:summary.sourceScopeComplete?'bounded' as const:'source' as const};
 const text='';
 return {text,total,loadedCount,status:loadedCount&&loadedCount>0?'partial' as const:'pending' as const};
}
/** The shared heading, home rail and filter label show the same numeric value.
 * Exact/source precision stays in count metadata; loaded rows never populate `total`. */
export function ajesCountLabel(summary?:AjesCountSummary|null,loaded?:number):string {
 return ajesVisibleCount(summary,loaded).text;
}
export function ajesCountExplanation(summary?:AjesCountSummary|null,loaded?:number):string|undefined {
 const count=ajesVisibleCount(summary,loaded);
 const shown=count.loadedCount===undefined?'':`Показано ${formatCatalogCount(count.loadedCount)}.`;
 // Numeric copy does not turn a source aggregate into an exact admitted total.
 // The badge retains its status/proof/query metadata. Loading progress already
 // appears next to pagination.
 if(count.status==='bounded'||count.status==='source')return undefined;
 if(count.status==='stale')return `Сохранённое количество; обновление пока недоступно. ${shown}`.trim();
 if(count.status==='exact'&&shown)return shown;
 return undefined;
}
/** A count label is independent of cursor pagination and contains no copy. */
export function ajesPaginationCountText(summary?:AjesCountSummary|null,_pageSize=24):string {
 return ajesCountText(summary);
}

