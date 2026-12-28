import {learnedFuel,type FuelRules} from './aleado-fuel';
import {readManagementKnowledge} from './management-knowledge';
import {withFactoryFuel} from './aleado-fuel';
import {matchesCatalogModel} from './model-filter';
import {statSync} from 'node:fs';
import {filterName,compactName} from './filter-display';
import {ajesResultFilter} from './ajes-result-filter';
import {canonicalCatalogBrand} from './brands';
import {DatabaseSync} from 'node:sqlite';
import {aleadoId,aleadoIdentity} from './aleado-identity';
import {aleadoPage} from './aleado-index';
import {publicOffer} from './storage';

import type {VehicleOffer} from './types';

export function aleadoPublished(){
 return process.env.JAPAN_CATALOG_PROVIDER==='aleado';
}
const path='/run/avtocena-japan/current.sqlite';
function snapshot(){
 const file=statSync(path,{bigint:true});
 return [file.dev,file.ino,file.mtimeNs,file.size].join('/');
}
let warming='',ready='',flags=new Uint8Array(0);
// Previous snapshots lack the power table. Read sequentially in small batches,
// yielding between batches. Publish only a complete map for that exact file.
function warmPower(version:string){
 if(warming||ready===version)return;
 warming=version;
 let source:DatabaseSync|undefined;
 const finish=()=>{warming='';source?.close()};
 try{
  source=new DatabaseSync(path,{readOnly:true});
  if(snapshot()!==version)return finish();
  const max=Number(source.prepare('SELECT max(rowid) AS n FROM lots').get()?.n);
  if(!Number.isSafeInteger(max)||max<1||max>5000000)return finish();
  const next=new Uint8Array(max+1);
  const filter=ajesResultFilter({market:'japan',powerTo:'160'});
  const batch=source.prepare('SELECT rowid AS seq,offer FROM lots NOT INDEXED WHERE rowid>? ORDER BY rowid LIMIT 192');
  let last=0;
  const step=()=>{
   try{
    if(version!==generation)return finish();
    for(const row of batch.all(last)){
     last=Number(row.seq);
     next[last]=Number(filter.matchesPower(JSON.parse(String(row.offer))));
    }
    if(last===max){flags=next;ready=version;finish()}
    else setTimeout(step,6).unref();
   }catch{finish()}
  };
  setTimeout(step,10).unref();
 }catch{finish()}
}
function withIndex<T>(fn:(db:DatabaseSync)=>T){
 if(!aleadoPublished())throw Error('aleado_inactive');
 const version=snapshot();
 const db=new DatabaseSync(path,{readOnly:true});
 try{
  if(!db.prepare('SELECT 1 FROM aleado_pricing WHERE seen>=priced AND priced>0').get())throw Error('aleado_unpriced');
  if(version!==snapshot())throw Error('aleado_snapshot_changed');
  if(generation!==version){pages.clear();generation=version}
  return fn(db)
 }finally{db.close()}
}
export function aleadoDetail(id:string,now=new Date()):VehicleOffer|null{
 if(!aleadoId(id)||!aleadoPublished())return null;
 const today=new Date(now.getTime()+32400000).toISOString().slice(0,10);
 return withIndex(db=>{
  const row=db.prepare("SELECT offer FROM lots WHERE id=? AND (section='sold' OR (section='trades' AND day>=? AND (expiry IS NULL OR expiry>?)))").get(id,today,now.getTime());
  if(!row)return null;
  const offer=withFactoryFuel(JSON.parse(String(row.offer)));
  if(offer.id!==id||!aleadoIdentity(offer))throw Error('aleado_identity');
  return offer;
 });
}
// Only cache immutable completed lots. Keep upcoming expiry checks live.
let generation='';
const pages=new Map<string,ReturnType<typeof aleadoPage>>();
function soldPage(db:DatabaseSync,params:Record<string,string>,rules:FuelRules,revision:string){

 const native=!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='aleado_power160'").get();
 if(!native)warmPower(generation);
 const fast=!native&&ready===generation&&params.powerTo==='160'&&!params.powerFrom;
 if(fast)(db as DatabaseSync&{function(name:string,options:{deterministic:boolean},fn:(id:number)=>number):void}).function('ac_power160',{deterministic:true},(id)=>flags[Number(id)]??0);
 if(params.stock==='trades'||params.salePeriod||params.page!=='1')return aleadoPage(db,params,new Date(),fast,rules);
 const key=revision+JSON.stringify(Object.entries(params).sort(([a],[b])=>a.localeCompare(b)));
 const cached=pages.get(key);
 if(cached)return structuredClone(cached);
 const result=aleadoPage(db,params,new Date(),fast,rules);
 if(pages.size>=32)pages.delete(pages.keys().next().value!);
 pages.set(key,structuredClone(result));
 return result;
}
export async function aleadoSelection(params:Record<string,string|string[]|undefined>,preview=false){
 const query=Object.fromEntries(Object.entries(params).map(([k,v])=>[k,Array.isArray(v)?v[0]||'':v||'']));
 const step=preview?6:24;
 const page=preview?1:Number(query.page||1);
 const knowledge=await readManagementKnowledge();
 const rules=learnedFuel(knowledge);
 const result=withIndex(db=>soldPage(db,{...query,market:'japan',page:String(page),pageSize:String(step)},rules,knowledge.revision));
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
    if((wanted.has(keyOf(model))||requested.some(v=>matchesCatalogModel(model,v,make)))&&!names.includes(model))names.push(model);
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
