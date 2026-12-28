import {filterName,compactName} from './filter-display';
import {cityName} from '../location/city-url';
import {canonicalCatalogBrand} from './brands';
import {DatabaseSync} from 'node:sqlite';
import {aleadoId,aleadoIdentity} from './aleado-identity';
import {aleadoPage} from './aleado-index';
import {publicOffer} from './storage';

import type {VehicleOffer} from './types';

export function aleadoPublished(){
 return process.env.JAPAN_CATALOG_PROVIDER==='aleado';
}
function withIndex<T>(fn:(db:DatabaseSync)=>T){
 if(!aleadoPublished())throw Error('aleado_inactive');
 const db=new DatabaseSync('/run/avtocena-japan/current.sqlite',{readOnly:true});
 try{
  if(!db.prepare('SELECT 1 FROM aleado_pricing WHERE seen>=priced AND priced>0').get())throw Error('aleado_unpriced');
  return fn(db)
 }finally{db.close()}
}
export function aleadoDetail(id:string,now=new Date()):VehicleOffer|null{
 if(!aleadoId(id)||!aleadoPublished())return null;
 const today=new Date(now.getTime()+32400000).toISOString().slice(0,10);
 return withIndex(db=>{
  const row=db.prepare("SELECT offer FROM lots WHERE id=? AND (section='sold' OR (section='trades' AND day>=? AND (expiry IS NULL OR expiry>?)))").get(id,today,now.getTime());
  if(!row)return null;
  const offer=JSON.parse(String(row.offer));
  if(offer.id!==id||!aleadoIdentity(offer))throw Error('aleado_identity');
  return offer;
 });
}
export async function aleadoSelection(params:Record<string,string|string[]|undefined>,preview=false){
 const query=Object.fromEntries(Object.entries(params).map(([k,v])=>[k,Array.isArray(v)?v[0]||'':v||'']));
 const step=preview?6:24;
 const page=preview?1:Number(query.page||1);
 const result=withIndex(db=>aleadoPage(db,{...query,market:'japan',page:String(page),pageSize:String(step)}));
 const records=result.items.slice(0,step).map(o=>{
  if(!aleadoIdentity(o))throw Error('aleado_identity');
  return o;
 });
 const items=records.map(o=>publicOffer(o));
 return {items,total:result.total,page,hasMore:page*step<result.total};
}

import {validAjesChassisCode} from './ajes-chassis-protocol';
export function aleadoDirectory(p:URLSearchParams,kind:'makes'|'models'|'chassis'){
 const section=p.get('stock')==='trades'?'trades':'sold';
 const args:(string|number)[]=[section];
 const where=['section=?'];
 if(section==='trades'){
  const now=Date.now();
  where.push('day>=? AND (expiry IS NULL OR expiry>?)');
  args.push(new Date(now+32400000).toISOString().slice(0,10),now);
 }
 for(const key of ['make','model'] as const){
  if(kind==='makes'||(key==='model'&&kind!=='chassis'))continue;
  const requested=(p.get(key)||'').split(key==='make'?/[,|]/:/\|/).map(x=>x.trim().toUpperCase()).filter(Boolean);
  if(requested.length>100||requested.some(x=>x.length>256))throw Error('aleado_selection');
  const names=key!=='make'?requested:[...new Set(requested.flatMap(v=>{
   const canonical=canonicalCatalogBrand(v).toUpperCase();
   return [v,canonical,v.replace(/-/g,' '),canonical.replace(/-/g,' ')];
  }))];
  if(key==='model'&&names.length){
   const make=p.get('make')||'';
   const keyOf=(v:string)=>compactName(filterName(make,v));
   const wanted=new Set(names.map(keyOf));
   const variants=withIndex(db=>db.prepare('SELECT DISTINCT model FROM lots WHERE '+where.join(' AND ')).all(...args));
   for(const row of variants){
    const model=String(row.model);
    if(wanted.has(keyOf(model))&&!names.includes(model))names.push(model);
   }
  }
  if(names.length){
   where.push(key+' IN ('+names.map(()=>'?').join(',')+')');
   args.push(...names);
  }
 }
 const group=kind==='makes'?'make':kind==='models'?'make,model':'chassis';
 return withIndex(db=>{
  const rows=db.prepare('SELECT '+group+',count(*) AS total FROM lots WHERE '+where.join(' AND ')+' GROUP BY '+group+' ORDER BY '+group).all(...args);
  const observedAt=JSON.parse(String(db.prepare('SELECT offer FROM lots LIMIT 1').get()?.offer)).firstSeenAt;
  return {observedAt,complete:true,stale:false,
   codes:kind==='chassis'?rows.map(r=>String(r.chassis)).filter(x=>x&&validAjesChassisCode(x)):[],
   models:kind==='models'?rows.map(r=>({make:String(r.make),model:String(r.model),total:Number(r.total)})):[],
   makes:kind==='makes'?rows.map(r=>({make:String(r.make),total:Number(r.total)})):[]};
 });
}
