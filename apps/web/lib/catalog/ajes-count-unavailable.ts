import {AjesUnavailable} from './ajes-access-policy';
import {publicAjesReadReceipt,type AjesReadReceipt} from './ajes-read-receipt';

// A visitor refusal leaves optional count metadata unavailable. The supplier
// client keeps its refusal and cooldown; this marker obtains no blocked data.
const recoverableCountReasons=new Set(['invalid_response','empty_response','request_failed','request_timeout','connect_timeout','quota_exhausted','quota_busy','local_busy','visitor_restricted']);
type CountBinding={queryHash:string;table:'stats'|'main'};

/** Only the scalar attempt can create this marker. Directory, query, caller
 * access, owner/configuration and evidence failures keep their error contract. */
class AjesScalarCountUnavailable extends AjesUnavailable {
 readonly sourceReceipt:AjesReadReceipt;
 constructor(error:AjesUnavailable,receipt:AjesReadReceipt){
  super(error.reason);
  this.sourceReceipt=Object.freeze(receipt);
  Object.defineProperty(this,'cause',{value:error});
 }
}

/** Grouped metadata has a separate, fixed 500-row receipt contract. */
class AjesGroupedCountUnavailable extends AjesUnavailable {
 readonly sourceReceipt:AjesReadReceipt;
 constructor(error:AjesUnavailable,receipt:AjesReadReceipt){
  super(error.reason);
  this.sourceReceipt=Object.freeze(receipt);
  Object.defineProperty(this,'cause',{value:error});
 }
}

export async function readAjesScalarCount<T>(read:()=>Promise<T>,binding:CountBinding):Promise<T>{
 try{return await read();}
 catch(error){
  if(!(error instanceof AjesUnavailable)||!recoverableCountReasons.has(error.reason))throw error;
  const field=Object.getOwnPropertyDescriptor(error,'sourceReceipt');
  const receipt=field&&'value' in field?publicAjesReadReceipt(field.value):undefined;
  if(!receipt||receipt.kind!=='count'||receipt.outcome!=='unavailable'||receipt.reason!==error.reason
   ||receipt.queryHash!==binding.queryHash||receipt.table!==binding.table||receipt.page!==1||receipt.pageSize!==1
   ||!['supplier','cooldown','queue','storage'].includes(receipt.stage)||receipt.observedAt!==undefined)throw error;
  // HTTP errors stay blocking: a cooldown retains only its reason and cannot
  // prove that the original response was free of credential/access refusals.
  throw new AjesScalarCountUnavailable(error,receipt);
 }
}

export async function readAjesGroupedCount<T>(read:()=>Promise<T>,binding:{queryHash:string;table:'stats'}):Promise<T>{
 try{return await read();}
 catch(error){
  if(!(error instanceof AjesUnavailable)||!recoverableCountReasons.has(error.reason))throw error;
  const field=Object.getOwnPropertyDescriptor(error,'sourceReceipt');
  const receipt=field&&'value' in field?publicAjesReadReceipt(field.value):undefined;
  if(!receipt||receipt.kind!=='count'||receipt.outcome!=='unavailable'||receipt.reason!==error.reason
   ||receipt.queryHash!==binding.queryHash||receipt.table!==binding.table||receipt.page!==1||receipt.pageSize!==500
   ||!['supplier','cooldown','queue','storage'].includes(receipt.stage)||receipt.observedAt!==undefined)throw error;
  throw new AjesGroupedCountUnavailable(error,receipt);
 }
}

/** Unknown is not zero, a new observation, or a new cache entry. Retained
 * summaries, when available, have already succeeded through the normal reader. */
export function unavailableAjesCountResult(error:unknown){
 if(!(error instanceof AjesScalarCountUnavailable)&&!(error instanceof AjesGroupedCountUnavailable))return null;
 return {total:null,countSummary:null,countIncomplete:true,items:[],reason:error.reason,sourceReceipt:error.sourceReceipt};
}
