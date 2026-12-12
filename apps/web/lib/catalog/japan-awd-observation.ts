import {isIP} from 'node:net';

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
 observe:(epoch:string,snapshot:T,ip:string)=>Promise<Observation|null>;
 source:()=>number|undefined;now?:()=>number;
}){
 const now=d.now??Date.now;
 let ready:{epoch:string;result:Observation}|undefined;
 let pending:Promise<void>|undefined,nextTry=0;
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
  const r=ready.result,source=d.source();
  if(!valid(r,now())){ready=undefined;return null;}
  if(source!==undefined&&source!==r.sourceTotal){
   // A still-cached source scalar can disagree with a later observation.
   // Never start another country-wide pass on every adjacent LIST click.
   ready=undefined;nextTry=now()+5*60_000;return null;
  }
  return {total:r.total,observedAt:r.sourceObservedAt,stale:false,upperBound:false,
   driveProof:{kind:'japan-national-drive',complete:true,evidenceEpoch:epoch,requestedQueryHash:d.requestedHash(p),
    sourceTotal:r.sourceTotal,coverageHash:r.coverageHash,queryHash:r.queryHash,sourceCompletedAt:r.sourceCompletedAt,
    groupCount:r.groupCount,pages:r.pages}};
 }
 function schedule(p:Params,epoch:string,snapshot:T,ip:string){
  if(pending||!isIP(ip)||!eligible(p,epoch)||get(p,epoch)||now()<nextTry)return;
  const requested=now();
  // Exactly one in-flight operation. There are no timers, retries or new
  // visitors invented for a cache miss. Failure leaves user-facing LIST alone.
  pending=Promise.resolve().then(()=>d.observe(epoch,snapshot,ip)).then(result=>{
   if(!result||!valid(result,now())||Date.parse(result.sourceObservedAt)<requested)return;
   ready={epoch,result:{...result}};
  }).catch(()=>{}).finally(()=>{
   // Avoid a country-wide burst if a dictionary is unavailable. This
   // negative cache never relaxes the native quota or per-visitor refusal.
   nextTry=now()+(ready?.epoch===epoch?0:5*60_000);pending=undefined;
  });
 }
 return {get,schedule,settled:()=>pending};
}
