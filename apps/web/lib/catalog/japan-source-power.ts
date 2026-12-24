import {aleadoIdentity} from './aleado-identity';
import {isOwnerStepwgnNonHybrid} from './japan-owner-specifications';
import {namedElectrifiedPowertrainKind} from './powertrain-safety';

/** AJ confirmed PW is one integer horsepower value. The wire column is varchar(30).
 * Keep this supplier fact separate from local/edited and certified calculation power.
 */
export type JapanSupplierPower={offerId:string;hp:number;unit:'hp';source:'ajes_pw'|'aleado_catalog';combustionPreviewEligible?:true;year?:number;make?:string;model?:string;trim?:string;fuel?:string;cc?:number};

export function parseJapanSourcePower(value:unknown):number|undefined {
 if(typeof value!=='string'&&typeof value!=='number')return undefined;
 const text=String(value).trim();
 if(text.length>30||!/^\d+$/.test(text))return undefined;
 const hp=Number(text);
 return Number.isSafeInteger(hp)&&hp>0?hp:undefined;
}

export function isAjesJapanOffer(offer:any):boolean {
 return offer?.market==='japan'&&/^ajes-stats-[A-Za-z0-9_-]{1,64}$/.test(offer.id||'')
  &&(offer.sourceId===undefined||offer.sourceId==='ajes_japan_feed');
}

export function japanLocalPowerHp(offer:any):number|undefined {
 if(isOwnerStepwgnNonHybrid(offer))return 150;
 const hp=Number(offer?.powerHp);
 return Number.isFinite(hp)&&hp>0?hp:undefined;
}

function combustionPreviewEligible(offer:any):boolean {
 if(!['petrol','diesel','lpg','cng'].includes(offer?.fuel)
   ||offer.powertrainKind&&offer.powertrainKind!=='combustion'
   ||namedElectrifiedPowertrainKind(offer)||offer.operational?.fuelDefaultBlocked)return false;
 const evidence=offer.operational?.semanticEvidence;
 if(['fuel','powertrainKind','fuelPowertrain'].some(key=>['conflict','ambiguous'].includes(evidence?.[key]?.status)))return false;
 // Keep the existing local kW-to-hp draft conversion ahead of a different
 // supplier hp value, without combining two competing observations.
 return !(Number(offer.powerKw)>0||Number(offer.icePowerKw)>0);
}

function supplierFact(offer:any,hp:number,previouslyEligible=false):JapanSupplierPower {
 const fullRecord=offer.sourceId==='ajes_japan_feed'&&offer.operational&&typeof offer.operational==='object';
 const eligible=hp<=2500&&combustionPreviewEligible(offer)&&(fullRecord||previouslyEligible);
 return {offerId:offer.id,hp,unit:'hp',source:'ajes_pw',...(eligible?{combustionPreviewEligible:true as const}:{})};
}

/** A compact public fact is bound to one listing; it does not rewrite verified specifications. */
export function japanSupplierPower(offer:any):JapanSupplierPower|undefined {
 if(aleadoIdentity(offer)){
  const saved=offer.japanSupplierPower;
  // A display-only rename may change casing or use a canonical alias. Require
  // both halves of the stored mapping, never accept an unrelated model.
  const name=offer.encyclopediaDisplayIdentity;
  const sameLabel=(a:unknown,b:unknown)=>typeof a==='string'&&typeof b==='string'&&a.length>0&&a.toUpperCase()===b.toUpperCase();
  const boundNames=sameLabel(saved?.make,offer.make)&&sameLabel(saved?.model,offer.model)||
   name?.version===1&&sameLabel(name.rawMake,saved?.make)&&sameLabel(name.rawModel,saved?.model)&&
   sameLabel(name.canonicalMake,offer.make)&&sameLabel(name.canonicalModel,offer.model);
  if(!boundNames||saved?.source!=='aleado_catalog'||saved.offerId!==offer.id||saved.unit!=='hp'||
    !Number.isInteger(saved.hp)||saved.hp<1||saved.hp>2500||saved.combustionPreviewEligible!==true||
    japanLocalPowerHp(offer)!==undefined||!combustionPreviewEligible(offer)||
    offer.power30MinKw||offer.power30MinKwByMotor?.length||offer.editorialSpecifications||
    !['year','trim','fuel'].every(k=>saved[k]&&saved[k]===offer[k]))return;
  const evidence=offer.operational?.semanticEvidence;
  if(['powerHp','powerKw','engineCc'].some(k=>['conflict','ambiguous'].includes(evidence?.[k]?.status)))return;
  const raw=offer.operational?.raw?.aleadoVolume;
  if(!saved.cc||saved.cc!==(offer.engineCc||(raw?.id===offer.id&&raw.cc)))return;
  return {source:'aleado_catalog',offerId:offer.id,hp:saved.hp,unit:'hp',combustionPreviewEligible:true,
   year:offer.year,make:offer.make,model:offer.model,trim:offer.trim,fuel:offer.fuel,cc:saved.cc};
 }
 if(!isAjesJapanOffer(offer)||japanLocalPowerHp(offer)!==undefined)return undefined;
 const saved=offer.japanSupplierPower;
 if(saved?.offerId===offer.id&&saved.unit==='hp'&&saved.source==='ajes_pw'
   &&typeof saved.hp==='number'&&parseJapanSourcePower(saved.hp)!==undefined){
  return supplierFact(offer,saved.hp,saved.combustionPreviewEligible===true);
 }
 if(offer.sourceId!=='ajes_japan_feed')return undefined;
 const hp=parseJapanSourcePower(offer.operational?.raw?.sourcePower);
 return hp===undefined?undefined:supplierFact(offer,hp);
}

/** Scalar supplier hp may seed an editable combustion estimate. It is not
 * certified electric/30-minute power and never fills those separate quantities.
 */
export function japanSupplierPreviewPower(offer:any):JapanSupplierPower|undefined {
 const power=japanSupplierPower(offer);
 return power?.combustionPreviewEligible===true?power:undefined;
}

export function japanSupplierPowerLabel(offer:any):string {
 const power=japanSupplierPower(offer);
 if(power?.source==='aleado_catalog')return String(power.hp)+' л.с. · справочно';
 return power?`${power.hp} л.с. · поставщик`:'';
}

export function japanUnknownPower(offer:any):boolean {
 return (aleadoIdentity(offer)||isAjesJapanOffer(offer))&&japanLocalPowerHp(offer)===undefined&&!japanSupplierPower(offer);
}

export type JapanPowerFilterSummary={shown:number;localPower:number;supplierPower:number;unknownPower:number};
export function japanPowerFilterSummary(items:readonly any[]):JapanPowerFilterSummary {
 let localPower=0,supplierPower=0,unknownPower=0;
 for(const offer of items){
  if(japanLocalPowerHp(offer)!==undefined)localPower++;
  else if(japanSupplierPower(offer))supplierPower++;
  else unknownPower++;
 }
 return {shown:items.length,localPower,supplierPower,unknownPower};
}

export function japanPowerFilterNotice(summary:JapanPowerFilterSummary):string {
 const parts:string[]=[];
 if(summary.supplierPower)parts.push(`Мощность по данным поставщика: ${summary.supplierPower}.`);
 if(summary.unknownPower)parts.push(`Мощность не указана: ${summary.unknownPower} — эти автомобили оставлены в подборке.`);
 if(summary.supplierPower||summary.unknownPower)parts.push('Отбор не подтверждает право на льготный утилизационный сбор.');
 return parts.join(' ');
}
