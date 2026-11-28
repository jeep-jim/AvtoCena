import {readCalculationIndex,type CalculationIndex} from '../encyclopedia/calculation-index';
import 'server-only';
import {assertAjesJapanTable} from './ajes-access-policy';
import {headers} from 'next/headers';
import {ajesClient} from './ajes-runtime';
import {AjesUnavailable} from './ajes-client';
import {convertToRub} from './rates';
import type {ajesLot,AjesQuery} from './ajes-query';
import {readCatalogEditorial,type CatalogEditorialIndex} from './editorial';
import {applyAjesLotAdmission} from './ajes-admission';
import {noteAjesCatalogFailure,type AjesCatalogFailureStage} from './ajes-read-receipt';
export async function cappedAjesQuery(query:AjesQuery):Promise<AjesQuery>{
 assertAjesJapanTable(query.table);
 return query;
}
export type AjesPublicEvidenceSnapshot=Readonly<{editorial:CatalogEditorialIndex;calculationIndex:CalculationIndex|null}>;
/** Use the same five-second reader as the existing pricing path. The caller
 * rechecks its epoch around pricing; a fresh-only read would bypass that cache
 * and allow pricing to reapply a different editorial revision.
 */
export async function readAjesPublicEvidenceSnapshot():Promise<AjesPublicEvidenceSnapshot>{
 let editorial:CatalogEditorialIndex,calculationIndex:CalculationIndex|null;
 try{editorial=await readCatalogEditorial();}
 catch(error){throw noteAjesCatalogFailure(error,'editorial');}
 try{calculationIndex=readCalculationIndex();}
 catch(error){throw noteAjesCatalogFailure(error,'calculation_index');}
 return Object.freeze({editorial,calculationIndex});
}
export async function readAjesPublic(query:AjesQuery,options:{editorial?:boolean;evidenceSnapshot?:AjesPublicEvidenceSnapshot;measure?:(stage:string,ms:number)=>void}={}){
 const sourceReceipts:unknown[]=[];
 let failureStage:AjesCatalogFailureStage='query';
 try{
 query=await cappedAjesQuery(query);
 const ip=(await headers()).get('x-real-ip')||'';
 const sourceStart=performance.now();
 failureStage='source_read';
 const result=await ajesClient.read(query,ip).catch(error=>{
  // Fixed local error codes only: never log visitor IPs, SQL, URLs or supplier bodies.
  const allowed=new Set(['client_ip_missing','not_configured','invalid_response','visitor_restricted','request_failed','request_timeout','connect_timeout','response_too_large','empty_response','identity_mismatch','quota_invalid','quota_exhausted','quota_busy','local_busy','query_too_large']);
  const reason=error instanceof AjesUnavailable&&allowed.has(error.reason)?error.reason:'operation_failed';
  console.warn('AJES_PUBLIC_FAILURE',reason);
  throw error;
 });
 if(result.sourceReceipt)sourceReceipts.push(result.sourceReceipt);
 options.measure?.('supplier-read',performance.now()-sourceStart);
 failureStage='editorial';
 const indexStart=performance.now();const index=options.evidenceSnapshot?.editorial??await readCatalogEditorial();
 failureStage='calculation_index';
 const calculationIndex=options.evidenceSnapshot?options.evidenceSnapshot.calculationIndex:readCalculationIndex();
 options.measure?.('editorial-read',performance.now()-indexStart);
 failureStage='admission';
 const items=await Promise.all(result.items.map(async(lot:NonNullable<ReturnType<typeof ajesLot>>)=>{
  const enrichStart=performance.now();
  let rate:Awaited<ReturnType<typeof convertToRub>>;
  try{
   rate=await convertToRub(lot.finalPriceJpy||lot.sourcePrice,lot.currency as 'JPY'|'KRW'|'CNY');
   if(!rate)throw Error('ajes_currency_unavailable');
  }catch(error){throw noteAjesCatalogFailure(error,'rate_conversion',sourceReceipts);}
  try{
   const offer=applyAjesLotAdmission(lot,rate,result.observedAt,{editorial:index,calculationIndex},options.editorial!==false);
   options.measure?.('enrichment-sum',performance.now()-enrichStart);
   return offer;
  }catch(error){throw noteAjesCatalogFailure(error,'admission',sourceReceipts);}
 }));
 failureStage='projection';
 const {sourceEvidence: _privateEvidence,sourceEvidenceById: _privateListEvidence,emptyPageEvidence: _privateEmptyEvidence,sourceFields:_privateSchema,...publicResult}=result;
 return {...publicResult,items:items.filter((offer):offer is NonNullable<typeof offer>=>Boolean(offer))};
 }catch(error){throw noteAjesCatalogFailure(error,failureStage,sourceReceipts);}
}
export async function getAjesOffer(id:string,options:{editorial?:boolean}={}){
 const match=id.match(/^ajes-stats-([A-Za-z0-9_-]{1,64})$/);
 if(!match)return null;
 const result=await readAjesPublic({table:'stats',id:match[1]},options);
 return result.items[0]||null;
}
