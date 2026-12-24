import {aleadoId,aleadoIdentity} from './aleado-identity';
import {canonicalCatalogBrand} from './brands';
import {matchesCatalogModel} from './model-filter';
import {validAjesChassisCode} from './ajes-chassis-protocol';

export type JapanObservedChassis={make:string;model:string;code:string;observedAt:string};
export type JapanChassisEvidence=JapanObservedChassis&{version:1;offerId:string};
const MAX_AGE=7*86400000;
const fresh=(value:string,now:number)=>{const age=now-Date.parse(value);return age>=0&&age<MAX_AGE;};

function verifiedProvider(offer:any){
 return aleadoIdentity(offer)||(offer?.sourceId==='ajes_japan_feed'&&!aleadoId(offer.id));
}
function cardObservation(offer:any,now:number):JapanObservedChassis|null {
 if(offer?.market!=='japan'
  ||(!aleadoId(offer.id)&&!/^ajes-stats-[A-Za-z0-9_-]{1,64}$/.test(offer.id||'')))return null;
 const code=offer.operational?.chassisCode||offer.chassisCode;
 const observedAt=offer.firstSeenAt||offer.updatedAt;
 if(typeof code!=='string'||!code.trim()||!validAjesChassisCode(code.trim())
  ||typeof offer.make!=='string'||!offer.make.trim()||typeof offer.model!=='string'||!offer.model.trim()
  ||typeof observedAt!=='string'||!fresh(observedAt,now))return null;
 return {make:offer.make,model:offer.model,code:code.trim(),observedAt};
}

/** The server creates this projection before removing private source fields.
 * Never trust an incoming public proof as evidence of the original source. */
export function publicJapanChassisEvidence(offer:any,publicCode:string|undefined,now=Date.now()):JapanChassisEvidence|undefined {
 if(!verifiedProvider(offer))return undefined;
 const row=cardObservation(offer,now);
 return row&&row.code===publicCode?{version:1,offerId:offer.id,...row}:undefined;
}

/** Only a code already carried by an admitted, visible AJ card. Public DTOs
 * need their server projection; an ID prefix alone does not prove the source.
 * CatalogCard keeps its ordinary visibility/admission gate before this hook. */
export function japanObservedChassis(offer:any,now=Date.now()):JapanObservedChassis|null {
 const row=cardObservation(offer,now);
 if(!row)return null;
 if(offer.sourceId!==undefined)return verifiedProvider(offer)?row:null;
 const proof=offer.japanChassisEvidence;
 if(proof?.version!==1||proof.offerId!==offer.id||proof.make!==row.make||proof.model!==row.model
  ||proof.code!==row.code||proof.observedAt!==row.observedAt)return null;
 return row;
}

/** Match the existing catalogue discovery rules, including case, aliases and
 * model families. This describes viewed cards, never a complete directory. */
export function observedJapanChassisCodes(rows:Iterable<JapanObservedChassis>,make:string,model:string,now=Date.now()):string[] {
 const makes=make.split(',').map(value=>canonicalCatalogBrand(value).toLocaleLowerCase('ru-RU')).filter(Boolean);
 if(!makes.length||!model.trim())return [];
 return [...new Set([...rows].filter(row=>fresh(row.observedAt,now)
  &&makes.includes(canonicalCatalogBrand(row.make).toLocaleLowerCase('ru-RU'))
  &&matchesCatalogModel(row.model,model,row.make)).map(row=>row.code))]
  .sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
}
