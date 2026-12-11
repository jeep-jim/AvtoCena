import 'server-only';
import {getJsonStorage} from '../data';
import {ajesClient} from './ajes-runtime';
import {ajesRequestedCountQuery,ajesRequestedCountQueryHash} from './ajes-census';
import {readAjesGroupedCount} from './ajes-count-unavailable';
import {publicAjesReadReceipt} from './ajes-read-receipt';
import {compileJapanDriveGroupedPrototype,JAPAN_GROUP_SCHEMA_SHA256} from './japan-drive-grouped-compiler';
import {evaluateJapanGroupedCount} from './japan-drive-grouped-evaluator';
import {isAjesGroupedCountSummary,AJES_GROUPED_COUNT_PREDICATE_VERSION,type AjesGroupedCountSummary} from './ajes-grouped-count-proof';
import type {AjesQuery} from './ajes-query';
import type {AjesPublicEvidenceSnapshot} from './ajes-public';
import type {CurrencyRateSnapshot} from './rates';

/** A neutral internal amount is used only by the shared admission constructor.
 * The stored JPY observation never becomes a customer price or an FX refresh. */
async function storedJpyAdmissionRate():Promise<CurrencyRateSnapshot|null>{
 const rates=await getJsonStorage().readJson<any>('fees/exchange-rates.json',null);
 const row=Array.isArray(rates?.rates)?rates.rates.find((value:any)=>String(value?.currency).toUpperCase()==='JPY'):rates?.JPY;
 const date=row?.rateDate||row?.date,parsed=new Date(date||'');
 if(!row||!['cbr','cbr_live'].includes(row.rateSource)||typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)
  ||!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)return null;
 const cbrRate=Number(row.cbrRate??row.value),nominal=Number(row.nominal),effectiveRate=cbrRate/nominal;
 if(!Number.isFinite(cbrRate)||cbrRate<=0||!Number.isFinite(nominal)||nominal<=0||!Number.isFinite(effectiveRate)||effectiveRate<=0)return null;
 return {currency:'JPY',sourcePrice:1,sourcePriceRub:Math.round(effectiveRate),cbrRate,nominal,effectiveRate,rateDate:date,rateSource:row.rateSource};
}

const unavailableEvidence=new Set(['binding','unsupported_filter','group_cap','response_bytes','aggregate_shape','aggregate_integer','aggregate_overflow',
 'cohort_key','cohort_dimensions','cohort_encoding','identity_or_finish','editorial_identity','group_key_prefix','currency']);

export async function readJapanDriveGroupedCount(params:Record<string,unknown>,query:AjesQuery,snapshot:AjesPublicEvidenceSnapshot,
 evidenceEpoch:string,ip:string,assertCurrent:()=>Promise<void>):Promise<AjesGroupedCountSummary|null>{
 const requested=ajesRequestedCountQuery(params);
 if(params.market!=='japan'||requested.drive!=='awd'||Object.keys(requested).some(key=>!['market','drive','city'].includes(key)))return null;
 await assertCurrent();
 // Inspect only existing first-page metadata. Missing schema never triggers
 // a source LIST, schema discovery, a second aggregate or an inventory walk.
 const fields=await Promise.all([48,24].map(pageSize=>ajesClient.readSavedSourceFields({table:'stats',drive:'awd',page:1,pageSize})));
 const sourceFields=[...new Set(fields.flatMap(value=>value??[]))].sort();
 const requestedQueryHash=ajesRequestedCountQueryHash(requested);
 const program=compileJapanDriveGroupedPrototype(query,snapshot,{requestedQueryHash,localEpoch:evidenceEpoch,sourceFields,
  schemaContractSha256:JAPAN_GROUP_SCHEMA_SHA256});
 if(!program)return null;
 await assertCurrent();
 const result=await readAjesGroupedCount(()=>ajesClient.readGroupedCount(program,ip),{queryHash:program.proof.queryHash,table:'stats'});
 const receipt=publicAjesReadReceipt(result?.sourceReceipt);
 // A fresh cached read has its own receipt with supplierAttempted=false.
 if(!receipt||receipt.kind!=='count'||receipt.table!=='stats'||receipt.page!==1||receipt.pageSize!==500
  ||receipt.queryHash!==program.proof.queryHash||receipt.outcome!=='fresh'||receipt.observedAt!==result.observedAt
  ||result.stale!==false||result.partial===true)return null;
 let rate:Promise<CurrencyRateSnapshot|null>|undefined;
 let counted;
 try{
  counted=await evaluateJapanGroupedCount(program,{rows:result.driveGroups,queryHash:receipt.queryHash,
   observedAt:result.observedAt,stale:false,partial:false},{
   snapshot,localEpoch:evidenceEpoch,params:requested,assertCurrent,
   rate:async amount=>amount===1?(rate??=storedJpyAdmissionRate()):null,
  });
 }catch(error){
  if(error instanceof Error&&error.message.startsWith('group_count_')&&unavailableEvidence.has(error.message.slice(12)))return null;
  throw error;
 }
 await assertCurrent();
 const summary:AjesGroupedCountSummary={total:counted.total,stale:false,observedAt:counted.observedAt,upperBound:false,countProof:{
  version:1,kind:'japan-admitted-grouped',predicateVersion:AJES_GROUPED_COUNT_PREDICATE_VERSION,complete:true,
  requestedQueryHash,queryHash:program.proof.queryHash,evidenceEpoch,schemaContractSha256:JAPAN_GROUP_SCHEMA_SHA256,
  sourceObservedAt:counted.observedAt,sourceTotal:counted.sourceTotal,groupedTotal:counted.sourceTotal,groupCount:counted.groupCount,
  admittedTotal:counted.total,sqlAdmittedTotal:counted.sqlAdmittedTotal,nativeAdmittedTotal:counted.nativeAdmittedTotal,
  groupingWitness:counted.proof.groupingWitness,maxUnknownKeyBytes:counted.maxUnknownKeyBytes,
  coverage:counted.coverage,sourceGroupLimit:counted.sourceGroupLimit,observedGroups:counted.observedGroups,
 }};
 if(!isAjesGroupedCountSummary(summary,{requestedQueryHash,queryHash:program.proof.queryHash,evidenceEpoch,schemaContractSha256:JAPAN_GROUP_SCHEMA_SHA256}))return null;
 Object.freeze(summary.countProof);
 return Object.freeze(summary);
}
