import {AjesUnavailable} from './ajes-client';
import {AjesFilterUnavailable,AjesInputError,AjesCursorRefreshRequired} from './ajes-query';
import {CollectionDisabledError} from './collection-controls';
import {ajesPublicFailureReason,publicAjesReadReceipt,ajesCatalogFailureEvidence} from './ajes-read-receipt';
const instance=(error:unknown,type:Function)=>{try{return error instanceof type;}catch{return false;}};
const ownData=(error:unknown,key:string):unknown=>{
 try{if(!error||(typeof error!=='object'&&typeof error!=='function'))return undefined;
  const descriptor=Object.getOwnPropertyDescriptor(error,key);return descriptor&&Object.hasOwn(descriptor,'value')?descriptor.value:undefined;}catch{return undefined;}
};
/** Fixed public codes only; never echo provider messages, credentials, SQL or IPs. */
export function ajesErrorResponse(error:unknown){
 // Input/cursor errors retain their exact established public envelopes.
 // Failure diagnostics are only for an unavailable catalogue operation.
 if(instance(error,AjesCursorRefreshRequired))return {status:409,body:{ok:false,error:'japan_cursor_refresh_required'}};
 const filter=instance(error,AjesFilterUnavailable);
 if(instance(error,AjesInputError)||filter)return {status:400,body:{ok:false,error:filter?'japan_filters_unavailable':'invalid_japan_query'}};
 const unavailable=instance(error,AjesUnavailable);
 const sourceReceipt=unavailable?publicAjesReadReceipt(ownData(error,'sourceReceipt')):undefined;
 const evidence=ajesCatalogFailureEvidence(error);
 const extra=evidence?{catalogFailureDiagnostic:evidence.diagnostic,sourceReceipts:evidence.sourceReceipts,
  sourceReceiptsLimited:evidence.sourceReceiptsLimited}:{};
 const reason=instance(error,CollectionDisabledError)?'source_disabled':unavailable?ajesPublicFailureReason(ownData(error,'reason')):'operation_failed';
 return {status:503,body:{ok:false,error:'japan_search_unavailable',reason,...(sourceReceipt?{sourceReceipt}:{}),...extra}};
}
