import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {AjesUnavailable} from './ajes-access-policy';
import {ajesQuery,AJES_CENSUS_REQUIRED_FIELDS,type AjesQuery} from './ajes-query';
import {ajesRequestedCountQueryHash} from './ajes-census';
import {publicAjesReadReceipt} from './ajes-read-receipt';
import {DetailReadCache} from './detail-read-cache';
import {compileJapanDriveGroupedCount} from './ajes-grouped-count-query';
import {evaluateJapanGroupedCount} from './ajes-grouped-count-evaluator';
import {AJES_GROUPED_COUNT_PREDICATE_VERSION,AJES_GROUPED_COUNT_FRESH_MS,JAPAN_GROUP_SCHEMA_SHA256,
 ajesGroupedCountSelection,isAjesGroupedCountSummary,type AjesGroupedCountBinding,type AjesGroupedCountSummary} from './ajes-grouped-count-proof';
import type {AjesAdmissionSnapshot} from './ajes-admission';
import type {CurrencyRateSnapshot} from './rates';

type Plan=NonNullable<ReturnType<typeof compileJapanDriveGroupedCount>>;
type GroupClient={
 readSavedSourceFields(query:AjesQuery):Promise<string[]|undefined>;
 readGroupedCount(plan:Plan,ip:string):Promise<any>;
};
type Request={params:Record<string,unknown>;snapshot:AjesAdmissionSnapshot;localEpoch:string;clientIp:string;assertCurrent:()=>Promise<void>};
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fail=(reason:string):never=>{throw new AjesUnavailable('group_count_'+reason);};

/** One fixed complete aggregate; there is no scalar fallback, group-page walk
 * or source-detail lookup. Only successful public proof metadata is cached. */
export function createAjesGroupedCountReader(deps:{
 client:GroupClient;enabled:()=>boolean;assertEnabled:()=>Promise<void>;
 rate:(amount:number)=>Promise<CurrencyRateSnapshot|null>;now?:()=>number;
}){
 const now=deps.now??Date.now;
 const counts=new DetailReadCache<AjesGroupedCountSummary>({maxEntries:128,maxBytes:512*1024,ttlMs:AJES_GROUPED_COUNT_FRESH_MS,
  concurrency:2,now,expiresAt:value=>Date.parse(value.observedAt)+AJES_GROUPED_COUNT_FRESH_MS,
  shouldCache:value=>!value.stale&&isAjesGroupedCountSummary(value,{},now())});
 const requests=new DetailReadCache<AjesGroupedCountSummary>({maxEntries:1,maxBytes:1,ttlMs:0,concurrency:2,maxQueued:32,
  queueTimeoutMs:5000,now,shouldCache:()=>false});
 const latest=new Map<string,{key:string;observedAt:string}>();
 const lookup=(key:string,expected:Partial<AjesGroupedCountBinding>)=>{
  for(const [scope,item] of latest)if(now()-Date.parse(item.observedAt)>=AJES_GROUPED_COUNT_FRESH_MS)latest.delete(scope);
  const item=latest.get(key),summary=item?counts.peekFresh(item.key):undefined;
  if(!summary||!isAjesGroupedCountSummary(summary,expected,now())){latest.delete(key);return undefined;}
  latest.delete(key);latest.set(key,item!);return summary;
 };
 return async function readGroupedCount(options:Request):Promise<AjesGroupedCountSummary|null>{
  if(!deps.enabled())return null;
  const selection=ajesGroupedCountSelection(options.params);
  if(!selection)return null;
  await deps.assertEnabled();
  if(!isIP(options.clientIp))throw new AjesUnavailable('client_ip_missing');
  await options.assertCurrent();
  if(!options.snapshot.calculationIndex||!/^[a-f0-9]{64}$/.test(options.localEpoch))return fail('context_unavailable');
  const selectionKey=JSON.stringify(selection),requestedQueryHash=ajesRequestedCountQueryHash(selection);
  // This also separates date-policy rollover without issuing a scalar COUNT.
  const sourceDefinition=ajesQuery({table:'stats',drive:'awd',aggregate:'count'},options.snapshot.calculationIndex).sql;
  const expected={requestedQueryHash,selectionKey,evidenceEpoch:options.localEpoch};
  const scopeKey=hash([AJES_GROUPED_COUNT_PREDICATE_VERSION,expected,sourceDefinition]);
  const current=async()=>{await deps.assertEnabled();await options.assertCurrent();};
  const ready=lookup(scopeKey,expected);
  const result=ready??await requests.get(scopeKey,async()=>{
   await current();
   const raced=lookup(scopeKey,expected);if(raced)return raced;
   const fields=new Set<string>();let observations=0;
   for(const pageSize of [48,24]){
    const seen=await deps.client.readSavedSourceFields({table:'stats',drive:'awd',page:1,pageSize});
    if(seen&&['ID','FINISH','AUCTION_TYPE',...AJES_CENSUS_REQUIRED_FIELDS].every(field=>seen.includes(field))){
     observations++;for(const field of seen)fields.add(field);
    }
   }
   if(!observations)return fail('schema_unavailable');
   await current();
   const plan=compileJapanDriveGroupedCount({table:'stats',drive:'awd'},options.snapshot,{
    requestedQueryHash,localEpoch:options.localEpoch,sourceFields:[...fields].sort(),schemaContractSha256:JAPAN_GROUP_SCHEMA_SHA256,
   });
   if(!plan)return fail('compiler_unavailable');
   const source=await deps.client.readGroupedCount(plan,options.clientIp),receipt=publicAjesReadReceipt(source?.sourceReceipt);
   if(!receipt||receipt.queryHash!==plan.proof.queryHash||receipt.table!=='stats'||receipt.kind!=='count'
    ||receipt.page!==1||receipt.pageSize!==500||receipt.outcome!=='fresh'||receipt.observedAt!==source.observedAt)
    return fail('receipt_mismatch');
   // A valid native memory reuse is still the same source observation; it does
   // not need a second supplier attempt and never receives a renewed date.
   let rate:Promise<CurrencyRateSnapshot|null>|undefined;
   const counted=await evaluateJapanGroupedCount(plan,{rows:source.driveGroups,queryHash:receipt.queryHash,
    observedAt:source.observedAt,stale:source.stale,partial:Boolean(source.partial) as false},{
    snapshot:options.snapshot,localEpoch:options.localEpoch,params:selection,assertCurrent:current,now,
    rate:amount=>{if(amount!==1)return fail('currency');return rate??=deps.rate(1);},
   });
   const responseSha256=hash(source.driveGroups);
   const summary:AjesGroupedCountSummary=Object.freeze({total:counted.total,stale:false,observedAt:counted.observedAt,upperBound:false,
    countProof:Object.freeze({version:1,kind:'japan-admitted-grouped',predicateVersion:AJES_GROUPED_COUNT_PREDICATE_VERSION,
     ...expected,queryHash:plan.proof.queryHash,schemaContractSha256:JAPAN_GROUP_SCHEMA_SHA256,
     identityMode:'same-statement-global-distinct',optionalFieldsMode:'same-statement-ambiguity-default',complete:true,
     sourceObservedAt:counted.observedAt,responseSha256,sourceTotal:counted.sourceTotal,sourceDistinctTotal:counted.sourceTotal,
     groupedTotal:counted.sourceTotal,groupCount:counted.groupCount,unknownGroups:counted.unknownGroups,
     knownWeight:counted.knownWeight,unknownWeight:counted.unknownWeight,knownAdmittedTotal:counted.knownAdmittedTotal,
     unknownAdmittedTotal:counted.unknownAdmittedTotal,admittedTotal:counted.total,
    }),
   });
   await current();
   if(!isAjesGroupedCountSummary(summary,{...expected,queryHash:plan.proof.queryHash},now()))return fail('proof_invalid');
   // Full identity includes the source observation, never just the time when
   // this process happened to retrieve it. No raw cohorts enter this cache.
   const observationKey=hash([scopeKey,plan.proof.queryHash,summary.observedAt,responseSha256]);
   await counts.get(observationKey,async()=>summary);
   const previous=latest.get(scopeKey);
   if(!previous||Date.parse(previous.observedAt)<=Date.parse(summary.observedAt)){
    latest.delete(scopeKey);latest.set(scopeKey,{key:observationKey,observedAt:summary.observedAt});
    while(latest.size>128)latest.delete(latest.keys().next().value!);
   }
   return summary;
  },options.clientIp+'\0'+scopeKey);
  await current();
  if(!isAjesGroupedCountSummary(result,expected,now()))return fail('proof_invalid');
  return result;
 };
}
