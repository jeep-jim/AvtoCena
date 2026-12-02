import {canonicalCatalogBrand} from './brands';
import {matchesCatalogModel} from './model-filter';
import {validAjesChassisCode} from './ajes-chassis-protocol';

export type JapanObservedChassis={make:string;model:string;code:string;observedAt:string};
const MAX_AGE=7*86400000;
const fresh=(value:string,now:number)=>{const age=now-Date.parse(value);return age>=0&&age<MAX_AGE;};

/** Only a code already carried by an admitted, visible AJ card. No model
 * lookup, inferred chassis, vehicle read or new source observation. */
export function japanObservedChassis(offer:any,now=Date.now()):JapanObservedChassis|null {
 if(offer?.market!=='japan'||offer.sourceId!=='ajes_japan_feed'
  ||!/^ajes-stats-[A-Za-z0-9_-]{1,64}$/.test(offer.id||''))return null;
 const code=offer.operational?.chassisCode||offer.chassisCode;
 const observedAt=offer.firstSeenAt||offer.updatedAt;
 if(typeof code!=='string'||!code.trim()||!validAjesChassisCode(code.trim())
  ||typeof offer.make!=='string'||!offer.make.trim()||typeof offer.model!=='string'||!offer.model.trim()
  ||typeof observedAt!=='string'||!fresh(observedAt,now))return null;
 return {make:offer.make,model:offer.model,code:code.trim(),observedAt};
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
