import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {AjesUnavailable} from './ajes-access-policy';
import {ajesRequestedCountQuery,ajesRequestedCountQueryHash} from './ajes-census';
import {ajesCatalogQuery,ajesQuery,type AjesQuery} from './ajes-query';
import {ajesResultFilter} from './ajes-result-filter';
import {countJapanAwdBins,type JapanAwdBins} from './japan-awd-facets';
import type {Observation,AjesDriveSummary} from './japan-awd-observation';
import {AWD_PAGE_BUDGET,AWD_SOURCE_WINDOW} from './japan-awd-engine';
import type {JapanAwdRenewal} from './japan-awd-renewal';
import type {JapanAwdPersistence} from './japan-awd-persistence';

type Params=Record<string,unknown>;
type Result=Observation&{bins?:JapanAwdBins};
const digest=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sha=(s:string)=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const uint=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const allowed=new Set(['market','drive','city','powerFrom','powerTo','hideSanctioned','make','model','chassis','yearFrom',
 'yearTo','engineFrom','engineTo','auctionGrade','mileageFrom','mileageTo','salePeriod','frameNumber','lotNumber',
 'bodyType','fuel','transmission','color']);
function scope(input:Params){
 if(input.market&&input.market!=='japan'||input.stock==='green')return;
 const p=ajesRequestedCountQuery(input);
 if(Object.keys(p).some(key=>!allowed.has(key))||ajesResultFilter(p).priceFilter)return;
 const {city,powerFrom,powerTo,hideSanctioned,...base}=p;
 if(!Object.keys(base).some(k=>k!=='market')&&!powerFrom&&!powerTo&&hideSanctioned!=='1')return;
 // Validate all public bounds before they can share any weighted profile.
 ajesQuery(ajesCatalogQuery(p));
 return {p,base,key:digest(base)};
}
function normalizeQuery(base:Params,resolved:AjesQuery){
 const query={...resolved};
 delete query.page;delete query.pageSize;delete query.sort;delete query.powerFrom;delete query.powerTo;
 const requested=ajesCatalogQuery(base);
 const raw=(q:AjesQuery)=>{
  const {page,pageSize,sort,make,model,modelFamilies,resolvedModels,resolvedMakes,...selection}=q;
  return Object.entries(selection).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b));
 };
 if(digest(raw(requested))!==digest(raw(query))||Boolean(requested.make)!==Boolean(query.make||query.resolvedMakes)
  ||Boolean(requested.model)!==Boolean(query.model||query.modelFamilies||query.resolvedModels))return;
 const source=ajesQuery({...query,aggregate:'count'});
 if(source.empty||source.kind!=='count'||source.table!=='stats')return;
 return {query,source:source.sql};
}
type Bound=NonNullable<ReturnType<typeof normalizeQuery>>;
type Cached=Bound&{epoch:string;result:Result};
function valid(r:Result,time:number){
 const start=Date.parse(r.sourceObservedAt),end=Date.parse(r.sourceCompletedAt);
 return uint(r.total)&&uint(r.sourceTotal)&&r.total<=r.sourceTotal&&uint(r.pages)&&r.pages>0&&r.pages<=AWD_PAGE_BUDGET
  &&uint(r.groupCount)&&r.groupCount<=250*r.pages&&(!r.sourceTotal||r.groupCount>0)
  &&sha(r.coverageHash)&&sha(r.queryHash)&&start<=end&&end<=time&&time-start<AWD_SOURCE_WINDOW&&Array.isArray(r.bins)
  &&r.bins.length<=r.groupCount*2&&countJapanAwdBins(r.bins,{market:'japan'}).total===r.total;
}

/** The resolved alias set, date range, source and evidence epoch belong to
 * the observation. Power, hiding restricted vehicles and a presentation-only
 * city are projections of the same bins. A read never schedules source IO. */
export function createFilteredDriveObservation<T>(d:{
 observe:(epoch:string,snapshot:T,ip:string,query:AjesQuery,params:Params,automatic?:boolean)=>Promise<Result|null>;
 source:(sql:string)=>number|undefined;now?:()=>number;renewal?:JapanAwdRenewal;persistence?:JapanAwdPersistence<T>;
}){
 const now=d.now??Date.now,ready=new Map<string,Cached>(),blocked=new Map<string,number>();
 // Keep a short bounded queue for foreground filters only. Counting clients
 // still read cached observations only. Neither timers nor retries start IO.
 const waiting=new Map<string,{id:string;promise:Promise<void>}>();
 const pending=new Map<string,Promise<void>>(),latest=new Map<string,string>();
 const restoring=new Map<string,{id:string;promise:Promise<void>}>();
 function get(input:Params,epoch:string,resolved?:AjesQuery):AjesDriveSummary|null{
  try{
   const s=scope(input);
   if(!s||!sha(epoch))return null;
   const found=ready.get(s.key);
   if(!found||found.epoch!==epoch)return null;
   const {result:r,source}=found;
   if(!valid(r,now())){ready.delete(s.key);return null;}
   if(normalizeQuery(s.base,resolved??found.query)?.source!==source)return null;
   const scalar=d.source(source);
   if(scalar!==undefined&&scalar!==r.sourceTotal){
    ready.delete(s.key);blocked.set(s.key,now()+5*60_000);d.renewal?.cancel('filtered:'+s.key,epoch);return null;
   }
   const {total}=countJapanAwdBins(r.bins!,s.p);
   if(total>r.sourceTotal)return null;
   const requestedQueryHash=ajesRequestedCountQueryHash(input);
   return {total,stale:false,upperBound:false,observedAt:r.sourceObservedAt,
    driveProof:{complete:true,kind:'japan-national-drive',evidenceEpoch:epoch,requestedQueryHash,sourceTotal:r.sourceTotal,
     coverageHash:digest(['filtered-drive-v1',s.key,epoch,r.coverageHash,r.queryHash,requestedQueryHash,total]),
     queryHash:r.queryHash,sourceCompletedAt:r.sourceCompletedAt,pages:r.pages,groupCount:r.groupCount}};
  }catch{return null;}
 }
 async function restore(input:Params,epoch:string,snapshot:T,resolved?:AjesQuery){
  try{
   const s=scope(input);if(!d.persistence||!s||!sha(epoch)||d.renewal&&!d.renewal.current(epoch)||get(input,epoch,resolved)
    ||now()<(blocked.get(s.key)??0))return;
   const bound=normalizeQuery(s.base,resolved??ajesCatalogQuery(s.base));if(!bound)return;
   const id=digest([epoch,s.key,bound.source]);
   const old=restoring.get(s.key);if(old?.id===id)return old.promise;
   const before=ready.get(s.key);
   const state={id,promise:Promise.resolve()};restoring.set(s.key,state);
   state.promise=Promise.resolve().then(()=>d.persistence!.read(epoch,snapshot,bound.query)).then(result=>{
    if(restoring.get(s.key)!==state||d.renewal&&!d.renewal.current(epoch)||latest.has(s.key)&&latest.get(s.key)!==id
     ||!result||!valid(result,now())||normalizeQuery(s.base,bound.query)?.source!==bound.source)return;
    const found=ready.get(s.key);
    if(found&&found!==before&&found.source!==bound.source)return;
    if(found?.epoch===epoch&&valid(found.result,now())&&Date.parse(found.result.sourceObservedAt)>=Date.parse(result.sourceObservedAt))return;
    const scalar=d.source(bound.source);if(scalar!==undefined&&scalar!==result.sourceTotal)return;
    ready.delete(s.key);ready.set(s.key,{...bound,epoch,result});
    while(ready.size>8){const key=ready.keys().next().value!;ready.delete(key);d.renewal?.cancel('filtered:'+key);}
   }).catch(()=>{}).finally(()=>{if(restoring.get(s.key)===state)restoring.delete(s.key);});
   return state.promise;
  }catch{return;}
 }
 function remember(input:Params,epoch:string,snapshot:T,ip:string,resolved:AjesQuery,key:string,observedAt:string){
  d.renewal?.remember('filtered:'+key,epoch,observedAt,async()=>{
   if(!d.renewal!.current(epoch))return 'stopped';
   const next=schedule(input,epoch,snapshot,ip,resolved,true);
   if(!next)return 'deferred';
   await next;return 'attempted';
  });
 }
 function schedule(input:Params,epoch:string,snapshot:T,ip:string,resolved:AjesQuery,automatic=false):Promise<void>|undefined{
  try{
   if(!isIP(ip)||!sha(epoch)||d.renewal&&!d.renewal.current(epoch))return;
   const s=scope(input);if(!s)return;
   const bound=normalizeQuery(s.base,resolved);if(!bound)return;
   const id=digest([epoch,s.key,bound.source]);
   // A new alias set supersedes even an older in-flight lookup. A late
   // completion must not overwrite the binding read by count-only clients.
   if(waiting.get(s.key)?.id!==id)waiting.delete(s.key);
   if(latest.get(s.key)!==id)latest.delete(s.key);
   if(ready.has(s.key)&&ready.get(s.key)?.source!==bound.source){ready.delete(s.key);d.renewal?.cancel('filtered:'+s.key,epoch);}
   if(pending.has(id)){latest.set(s.key,id);return pending.get(id);}
   const current=get(input,epoch,resolved),requested=now();
   if(current)remember(input,epoch,snapshot,ip,resolved,s.key,current.observedAt);
   if(current&&requested-Date.parse(current.observedAt)<AWD_SOURCE_WINDOW/2
    ||requested<(blocked.get(s.key)??0))return;
   const queued=waiting.get(s.key);
   if(queued)return queued.promise;
   if(pending.size>=2){
    if(automatic||current||waiting.size>=4)return;
    const drain=async()=>{
     while(pending.size>=2){
      await Promise.race(pending.values());
      if(waiting.get(s.key)?.promise!==promise)return;
      if(now()-requested>10_000||d.renewal&&!d.renewal.current(epoch)){
       waiting.delete(s.key);return;
      }
     }
     waiting.delete(s.key);
     // Revalidate the query, source cooldown and epoch after the slot opens.
     await schedule(input,epoch,snapshot,ip,resolved,false);
    };
    const promise:Promise<void>=drain();
    waiting.set(s.key,{id,promise});
    return promise;
   }
   latest.set(s.key,id);
   let success=false,refused=false;
   const task=Promise.resolve().then(()=>d.observe(epoch,snapshot,ip,bound.query,s.base,automatic)).then(async result=>{
    if(d.renewal&&!d.renewal.current(epoch)||latest.get(s.key)!==id||!result||!valid(result,now())||Date.parse(result.sourceObservedAt)<requested
     ||normalizeQuery(s.base,bound.query)?.source!==bound.source)return;
    const scalar=d.source(bound.source);
    if(scalar!==undefined&&scalar!==result.sourceTotal)return;
    try{await d.persistence?.save(epoch,snapshot,bound.query,result);}catch{}
    if(d.renewal&&!d.renewal.current(epoch)||latest.get(s.key)!==id||!valid(result,now()))return;
    ready.delete(s.key);ready.set(s.key,{...bound,epoch,result});
    while(ready.size>8){const key=ready.keys().next().value!;ready.delete(key);d.renewal?.cancel('filtered:'+key);}
    success=true;
    remember(input,epoch,snapshot,ip,resolved,s.key,result.sourceObservedAt);
   }).catch(error=>{
    // The native client enforces its own per-address cooldown.
    refused=error instanceof AjesUnavailable&&error.reason==='visitor_restricted';
    if(refused&&latest.get(s.key)===id)d.renewal?.cancel('filtered:'+s.key,epoch);
   }).finally(()=>{
    pending.delete(id);
    if(latest.get(s.key)!==id)return;
    latest.delete(s.key);
    if(!success&&!refused)blocked.set(s.key,now()+5*60_000);
    while(blocked.size>32)blocked.delete(blocked.keys().next().value!);
   });
   pending.set(id,task);
   return task;
  }catch{return;}
 }
 const needsRenewal=(input:Params,epoch:string,resolved?:AjesQuery)=>{
  const value=get(input,epoch,resolved),s=value?scope(input):undefined;
  return Boolean(value&&s&&d.renewal&&!d.renewal.retained('filtered:'+s.key,epoch,value.observedAt));
 };
 return {get,restore,schedule,needsRenewal};
}
