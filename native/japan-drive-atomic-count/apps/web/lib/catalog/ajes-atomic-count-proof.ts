/** A single supplier statement proves final admitted membership only when its
 * own uncovered witness is zero. This is neither a source COUNT nor a census
 * assembled from separate observations. No SQL or private rule is serialized.
 */
export const AJES_ATOMIC_COUNT_PREDICATE_VERSION='japan-final-drive-atomic-v1';
export const AJES_ATOMIC_COUNT_FRESH_MS=30*60_000;
const RETAINED_MS=7*24*60*60_000;
const hash64=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const sha40=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const record=(v:unknown):v is Record<string,any>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const keys=(v:unknown,names:readonly string[])=>record(v)&&Object.keys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k));
const integer=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0;
export class AjesAtomicCountInvalid extends Error {constructor(){super('ajes_atomic_count_unproven');}}
const need=(v:unknown):void=>{if(!v)throw new AjesAtomicCountInvalid();};

export type AjesAtomicCountRow={sourceTotal:number;matchedTotal:number;uncoveredTotal:number;
 validIdTotal:number;distinctIdTotal:number;constantsSha256:string|null;
 uncoveredDomain:number;uncoveredBody:number;uncoveredMass:number};
export type AjesAtomicCountBinding={requestedQueryHash:string;sourceQueryHash:string;queryHash:string;
 predicateHash:string;constantsSha256:string;evidenceEpoch:string;schemaHash:string;capabilityHash:string;
 runtimeSha:string;indexDigest:string;editorialRevisionSha256:string};
const BINDING_KEYS=['requestedQueryHash','sourceQueryHash','queryHash','predicateHash','constantsSha256','evidenceEpoch',
 'schemaHash','capabilityHash','runtimeSha','indexDigest','editorialRevisionSha256'] as const;
const bindingValid=(v:unknown):v is AjesAtomicCountBinding=>keys(v,BINDING_KEYS)&&sha40((v as AjesAtomicCountBinding).runtimeSha)
 &&BINDING_KEYS.filter(k=>k!=='runtimeSha').every(k=>hash64((v as AjesAtomicCountBinding)[k]));
const ROW_KEYS=['sourceTotal','matchedTotal','uncoveredTotal','validIdTotal','distinctIdTotal','constantsSha256','uncoveredDomain','uncoveredBody','uncoveredMass'] as const;
function rowValid(v:unknown):v is AjesAtomicCountRow {
 if(!keys(v,ROW_KEYS))return false;const r=v as AjesAtomicCountRow;
 return ROW_KEYS.filter(k=>k!=='constantsSha256').every(k=>integer(r[k]))
  &&r.uncoveredDomain+r.uncoveredBody+r.uncoveredMass===r.uncoveredTotal
  &&r.matchedTotal+r.uncoveredTotal<=r.sourceTotal&&r.matchedTotal<=r.validIdTotal
  &&r.distinctIdTotal<=r.validIdTotal&&r.validIdTotal<=r.sourceTotal
  &&(r.sourceTotal===0?r.constantsSha256===null:hash64(r.constantsSha256));
}
export const isAjesAtomicCountRow=(value:unknown,expectedConstants:string):value is AjesAtomicCountRow=>
 hash64(expectedConstants)&&rowValid(value)&&(value.sourceTotal===0||value.constantsSha256===expectedConstants);
/** Alias families are exact. Mixing names/TAG columns or accepting extra rows
 * would hide a provider projection error. Neither prices nor IDs are accepted.
 */
export function parseAjesAtomicCountRows(raw:unknown,expectedConstants:string):AjesAtomicCountRow {
 need(hash64(expectedConstants)&&Array.isArray(raw)&&raw.length===1&&record(raw[0]));
 const row=(raw as any[])[0],entries=Object.entries(row),lower=new Map(entries.map(([k,v])=>[k.toLowerCase(),v]));
 need(entries.length===9&&lower.size===9);
 const named=['s','m','u','vi','di','h','ud','ub','um'],tagged=['tag0','tag1','tag2','tag3','tag4','tag5','tag6','tag7','tag8'];
 const family=named.every(k=>lower.has(k))?named:tagged.every(k=>lower.has(k))?tagged:null;need(family);
 const values=family!.map(k=>lower.get(k));
 const number=(v:unknown)=>{need((typeof v==='string'||typeof v==='number')&&/^\d+$/.test(String(v))&&integer(Number(v)));return Number(v);};
 const result:AjesAtomicCountRow={sourceTotal:number(values[0]),matchedTotal:number(values[1]),uncoveredTotal:number(values[2]),
  validIdTotal:number(values[3]),distinctIdTotal:number(values[4]),constantsSha256:values[5]===null?null:String(values[5]),
  uncoveredDomain:number(values[6]),uncoveredBody:number(values[7]),uncoveredMass:number(values[8])};
 need(rowValid(result)&&(result.sourceTotal===0||result.constantsSha256===expectedConstants));
 return Object.freeze(result);
}

export type AjesAtomicCountProof=AjesAtomicCountBinding&{version:1;kind:'japan-admitted-atomic';
 predicateVersion:typeof AJES_ATOMIC_COUNT_PREDICATE_VERSION;complete:true;sourceObservedAt:string;
 sourceTotal:number;validIdTotal:number;distinctIdTotal:number;uncoveredTotal:0;admittedTotal:number;statementCount:1};
export type AjesAtomicCountSummary={total:number;stale:boolean;observedAt:string;upperBound:false;countProof:AjesAtomicCountProof};
const PROOF_KEYS=[...BINDING_KEYS,'version','kind','predicateVersion','complete','sourceObservedAt','sourceTotal','validIdTotal',
 'distinctIdTotal','uncoveredTotal','admittedTotal','statementCount'];
export function isAjesAtomicCountSummary(value:unknown,expected:Partial<AjesAtomicCountBinding>={},now=Date.now()):value is AjesAtomicCountSummary {
 if(!keys(value,['total','stale','observedAt','upperBound','countProof']))return false;
 const summary=value as AjesAtomicCountSummary,p=summary.countProof;
 if(!keys(p,PROOF_KEYS)||!bindingValid(Object.fromEntries(BINDING_KEYS.map(k=>[k,p[k]]))))return false;
 if(p.version!==1||p.kind!=='japan-admitted-atomic'||p.predicateVersion!==AJES_ATOMIC_COUNT_PREDICATE_VERSION
  ||p.complete!==true||p.statementCount!==1||p.uncoveredTotal!==0||summary.upperBound!==false
  ||typeof summary.stale!=='boolean'||typeof summary.observedAt!=='string'||summary.observedAt!==p.sourceObservedAt
  ||!integer(summary.total)||summary.total!==p.admittedTotal
  ||![p.sourceTotal,p.validIdTotal,p.distinctIdTotal].every(integer)
  ||p.validIdTotal!==p.distinctIdTotal||p.validIdTotal>p.sourceTotal||summary.total>p.validIdTotal)return false;
 const age=now-Date.parse(summary.observedAt);
 if(!Number.isFinite(now)||!Number.isFinite(age)||age<0||age>=(summary.stale?RETAINED_MS:AJES_ATOMIC_COUNT_FRESH_MS))return false;
 for(const key of BINDING_KEYS)if(expected[key]!==undefined&&p[key]!==expected[key])return false;
 return true;
}

export function createAjesAtomicCountSummary(observation:{atomicCount:unknown;observedAt:string;stale?:unknown;partial?:unknown},
 binding:AjesAtomicCountBinding,now=Date.now()):AjesAtomicCountSummary {
 need(bindingValid(binding)&&record(observation)&&observation.stale===false&&observation.partial!==true
  &&rowValid(observation.atomicCount));
 const row=observation.atomicCount as AjesAtomicCountRow;
 need(row.uncoveredTotal===0&&row.validIdTotal===row.distinctIdTotal
  &&(row.sourceTotal===0||row.constantsSha256===binding.constantsSha256));
 const countProof:AjesAtomicCountProof={...binding,version:1,kind:'japan-admitted-atomic',predicateVersion:AJES_ATOMIC_COUNT_PREDICATE_VERSION,
  complete:true,sourceObservedAt:observation.observedAt,sourceTotal:row.sourceTotal,validIdTotal:row.validIdTotal,
  distinctIdTotal:row.distinctIdTotal,uncoveredTotal:0,admittedTotal:row.matchedTotal,statementCount:1};
 const result:AjesAtomicCountSummary={total:row.matchedTotal,stale:false,observedAt:observation.observedAt,upperBound:false,countProof};
 need(isAjesAtomicCountSummary(result,binding,now));Object.freeze(countProof);return Object.freeze(result);
}

/** One read through the existing AJ client. An epoch mismatch, unsupported row,
 * stale recovery or refusal never triggers another supplier request here. */
export async function readAjesAtomicCountSummary(options:{binding:AjesAtomicCountBinding;assertCurrent:()=>Promise<void>;
 read:()=>Promise<{atomicCount:unknown;observedAt:string;stale?:unknown;partial?:unknown}>;now?:()=>number}){
 need(bindingValid(options.binding));await options.assertCurrent();
 const observation=await options.read();await options.assertCurrent();
 return createAjesAtomicCountSummary(observation,options.binding,(options.now??Date.now)());
}
