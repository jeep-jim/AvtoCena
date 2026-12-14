import {isIP} from 'node:net';
import {AjesUnavailable} from './ajes-access-policy';
import type {JapanAwdRenewal} from './japan-awd-renewal';
import type {JapanAwdPersistence} from './japan-awd-persistence';

type Params=Record<string,unknown>;
export type Observation={
 total:number;sourceTotal:number;pages:number;groupCount:number;
 sourceObservedAt:string;sourceCompletedAt:string;coverageHash:string;queryHash:string;
};
export type AjesDriveSummary={
 total:number;observedAt:string;stale:false;upperBound:false;
 driveProof:Readonly<{kind:'japan-national-drive';complete:true;evidenceEpoch:string;requestedQueryHash:string;
  sourceTotal:number;coverageHash:string;queryHash:string;sourceCompletedAt:string;groupCount:number;pages:number}>;
};
const digest=(v:string)=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const uint=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const fresh=30*60_000;
// Only the default statistics universe. normalize() must retain all effective
// selection keys. It omits presentation, sort and pagination parameters.
export function createNationalDriveObservation<T>(d:{
 normalize:(p:Params)=>Record<string,string>;requestedHash:(p:Params)=>string;
 observe:(epoch:string,snapshot:T,ip:string,automatic?:boolean)=>Promise<Observation|null>;
 source:()=>number|undefined;now?:()=>number;renewal?:JapanAwdRenewal;persistence?:JapanAwdPersistence<T>;
}){
 const now=d.now??Date.now;
 let ready:{epoch:string;result:Observation}|undefined;
 // Hold one complete, newer result so existing reverse cursors remain
 // verifiable until the original observation expires. Never extend its age.
 let replacement:typeof ready;
 let pending:Promise<void>|undefined,nextTry=0;
 let restoring:{epoch:string;promise:Promise<void>}|undefined;
 const query={table:'stats' as const,drive:'awd'};
 function eligible(p:Params,epoch:string){
  if(!digest(epoch)||p.market&&p.market!=='japan'||p.stock==='green')return false;
  const q=d.normalize(p);
  return q.market==='japan'&&q.drive==='awd'&&Object.keys(q).every(k=>['drive','city','market'].includes(k));
 }
 function valid(r:Observation,time:number){
  const start=Date.parse(r.sourceObservedAt),end=Date.parse(r.sourceCompletedAt);
  return uint(r.total)&&uint(r.sourceTotal)&&r.total<=r.sourceTotal
    &&uint(r.pages)&&r.pages>=1&&r.pages<=96&&uint(r.groupCount)
    &&(!r.sourceTotal||r.groupCount>0)&&r.groupCount<=r.pages*250
    &&digest(r.coverageHash)&&digest(r.queryHash)&&start<=end&&end<=time&&time-start<fresh;
 }
 function get(p:Params,epoch:string):AjesDriveSummary|null{
  if(!ready||ready.epoch!==epoch||!eligible(p,epoch))return null;
  if(!valid(ready.result,now())){
   ready=replacement;replacement=undefined;
   if(!ready||ready.epoch!==epoch||!valid(ready.result,now())){ready=undefined;return null;}
  }
  const r=ready.result,source=d.source();
  if(source!==undefined&&source!==r.sourceTotal){
   // A still-cached source scalar can disagree with a later observation.
   // Never start another country-wide pass on every adjacent LIST click.
   ready=undefined;replacement=undefined;nextTry=now()+5*60_000;d.renewal?.cancel('national',epoch);return null;
  }
  return {total:r.total,observedAt:r.sourceObservedAt,stale:false,upperBound:false,
   driveProof:{kind:'japan-national-drive',complete:true,evidenceEpoch:epoch,requestedQueryHash:d.requestedHash(p),
    sourceTotal:r.sourceTotal,coverageHash:r.coverageHash,queryHash:r.queryHash,sourceCompletedAt:r.sourceCompletedAt,
    groupCount:r.groupCount,pages:r.pages}};
 }
 async function restore(p:Params,epoch:string,snapshot:T){
  if(!d.persistence||!eligible(p,epoch)||d.renewal&&!d.renewal.current(epoch)||get(p,epoch)||now()<nextTry)return;
  if(restoring?.epoch===epoch)return restoring.promise;
  const state={epoch,promise:Promise.resolve()};restoring=state;
  state.promise=Promise.resolve().then(()=>d.persistence!.read(epoch,snapshot,query)).then(result=>{
   if(restoring!==state||d.renewal&&!d.renewal.current(epoch)||!result||!valid(result,now()))return;
   if(ready?.epoch===epoch&&valid(ready.result,now())&&Date.parse(ready.result.sourceObservedAt)>=Date.parse(result.sourceObservedAt))return;
   const source=d.source();if(source!==undefined&&source!==result.sourceTotal)return;
   ready={epoch,result:{...result}};replacement=undefined;
  }).catch(()=>{}).finally(()=>{if(restoring===state)restoring=undefined;});
  return state.promise;
 }
 function remember(p:Params,epoch:string,snapshot:T,ip:string,observedAt:string){
  d.renewal?.remember('national',epoch,observedAt,async()=>{
   if(!d.renewal!.current(epoch))return 'stopped';
   const task=schedule(p,epoch,snapshot,ip,true);
   if(!task)return 'deferred';
   await task;return 'attempted';
  });
 }
 function schedule(p:Params,epoch:string,snapshot:T,ip:string,automatic=false):Promise<void>|undefined{
  if(!isIP(ip)||!eligible(p,epoch)||d.renewal&&!d.renewal.current(epoch))return;
  if(pending)return pending;
  const current=get(p,epoch),requested=now();
  if(current)remember(p,epoch,snapshot,ip,current.observedAt);
  if(requested<nextTry||current&&(replacement||requested-Date.parse(current.observedAt)<fresh/2))return;
  let completed=false,refused=false;
  // Foreground callers and the retained renewal share this one operation.
  // The original visitor and evidence snapshot are never replaced by a timer.
  pending=Promise.resolve().then(()=>d.observe(epoch,snapshot,ip,automatic)).then(async result=>{
   if(d.renewal&&!d.renewal.current(epoch)||!result||!valid(result,now())||Date.parse(result.sourceObservedAt)<requested)return;
   const source=d.source();if(source!==undefined&&source!==result.sourceTotal)return;
   try{await d.persistence?.save(epoch,snapshot,query,result);}catch{}
   if(d.renewal&&!d.renewal.current(epoch)||!valid(result,now()))return;
   const latest={epoch,result:{...result}};
   if(ready?.epoch===epoch&&valid(ready.result,now())&&ready.result.sourceTotal===result.sourceTotal&&ready.result.total===result.total){
    replacement=latest;
   }else{
    ready=latest;replacement=undefined;
   }
   completed=true;
   remember(p,epoch,snapshot,ip,result.sourceObservedAt);
  }).catch(error=>{
   refused=error instanceof AjesUnavailable&&error.reason==='visitor_restricted';
   if(refused)d.renewal?.cancel('national',epoch);
  }).finally(()=>{
   // Avoid a country-wide burst if a dictionary is unavailable. This
   // negative cache never propagates a visitor-specific refusal to others.
   nextTry=now()+(completed||refused?0:5*60_000);pending=undefined;
  });
  return pending;
 }
 const needsRenewal=(p:Params,epoch:string)=>{
  const value=get(p,epoch);
  return Boolean(value&&d.renewal&&!d.renewal.retained('national',epoch,value.observedAt));
 };
 return {get,restore,schedule,needsRenewal,settled:()=>pending};
}
