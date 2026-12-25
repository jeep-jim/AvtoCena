import {japanSupplierPower} from './japan-source-power';
import {aleadoIdentity} from './aleado-identity';
import type {VehicleOffer} from './types';
// Display-only auction value, never used to certify specifications.
export function aleadoReportedVolume(offer:VehicleOffer){
 const evidence=(offer.operational as any)?.semanticEvidence?.engineCc;
 const reported=(offer.operational?.raw as {aleadoVolume?:{id?:string;cc?:number}})?.aleadoVolume;
 if(!aleadoIdentity(offer)||!offer.id.startsWith('aleado-sold-')||offer.engineCc||offer.fuel==='electric'||
    offer.powertrainKind==='electric'||!reported||reported.id!==offer.id||
    ['exact','verified','conflict'].includes(evidence?.status)||
    (evidence?.value!=null&&Number(evidence.value)!==reported.cc))return undefined;
 const cc=reported.cc;
 const ref=(offer.operational as any)?.aleadoReference;
 const factory=ref?.factoryCc;
 if(typeof cc==='number'&&Number.isSafeInteger(cc)&&cc>=300&&cc<=10000&&
    Number.isSafeInteger(factory)&&factory>=300&&factory<=10000&&ref?.ids?.length&&
    Math.abs(factory-cc)<=(cc%100===0?25:cc%10===0?5:0)&&japanSupplierPower(offer)?.cc===cc)return factory;
 return typeof cc==='number'&&Number.isSafeInteger(cc)&&cc>=300&&cc<=10000?cc:undefined;
}
