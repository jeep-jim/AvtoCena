import {parseCatalogSort} from '../catalog/catalog-sort';
import {CATALOG_CHASSIS_SELECTION_LIMIT,catalogChassisSelections,normalizeJapanCatalogParams} from '../catalog/catalog-filter-query';
/** Public catalogue parameters only: never forward editor flags, tokens or lead data. */
export const SELECTION_TITLE='Подборка вариантов по вашему запросу';
export const SELECTION_EVENT='avtocena:dealer-selection';
export const OPEN_SELECTION_PANEL='avtocena:dealer-selection-open';
export const OPEN_SELECTION_FILTERS='avtocena:dealer-selection-filters';
const textKeys=['salePeriod','q','make','brand','model','market','stock','source','chassis','frameNumber','lotNumber','bodyType','color','transmission','fuel','drive','auctionGrade','city','hasPrice'];
const numberKeys=['yearFrom','yearTo','budgetFrom','budget','budgetTo','mileageFrom','mileageTo','engineFrom','engineTo','powerFrom','powerTo'];
export function selectionQuery(input:URLSearchParams,strict=true){
 const raw=Object.fromEntries([...new Set(input.keys())].map(key=>{
  const values=input.getAll(key);return [key,values.length===1?values[0]:values];
 }));
 const japan=input.get('market')==='japan'&&input.get('stock')!=='green';
 const fields=japan?normalizeJapanCatalogParams(raw):raw;
 const valueOf=(key:string)=>{const value=fields[key];return Array.isArray(value)?value[0]:value;};
 const out=new URLSearchParams();
 for(const key of textKeys){const value=valueOf(key)?.trim();if(!value)continue;const chassis=japan&&key==='chassis';const limit=chassis?CATALOG_CHASSIS_SELECTION_LIMIT*81-1:300;if(value.length>limit||/[<>\u0000-\u001f\u007f]/.test(value)||chassis&&!catalogChassisSelections(value)){if(strict)throw Error('invalid_selection');continue;}out.set(key,value);}
 for(const key of numberKeys){const value=valueOf(key);if(!value)continue;if(!/^\d{1,9}(?:[.,]\d{1,3})?$/.test(value)){if(strict)throw Error('invalid_selection');continue;}out.set(key,value);}
 const hideSanctioned=valueOf('hideSanctioned');if(japan&&hideSanctioned){if(hideSanctioned==='1')out.set('hideSanctioned','1');else if(hideSanctioned!=='0'&&strict)throw Error('invalid_selection');}
 const sort=valueOf('sort');if(sort){if(parseCatalogSort(sort)!==null)out.set('sort',sort);else if(strict)throw Error('invalid_selection');}
 return out;
}
export function selectionTarget(dealerId:string,query:string){
 if(!/^[a-zA-Z0-9_-]{1,80}$/.test(dealerId))throw Error('invalid_selection');
 const params=selectionQuery(new URLSearchParams(query));params.set('selection','1');
 return `/dealers/${dealerId}?${params}#catalog`;
}

export function selectionTitle(value:unknown){
 if(typeof value!=='string')return '';
 return value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,160);
}
