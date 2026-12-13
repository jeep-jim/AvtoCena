import {createHash} from 'node:crypto';
import {AjesUnavailable} from './ajes-access-policy';
import type {AjesReadReceipt} from './ajes-read-receipt';
import {compileAjesDriveDictionary} from './ajes-drive-dictionary';
import type {AjesAdmissionSnapshot} from './ajes-admission';
import type {AjesQuery} from './ajes-query';

const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
export const AWD_SOURCE_WINDOW=30*60_000;
export const AWD_PAGE_BUDGET=96;
const programs=new WeakSet<object>();
export type JapanAwdPage=Readonly<{table:'stats';kind:'count';sql:string;page:number;pageSize:500;empty:false;driveGroups:true;proof:Readonly<{queryHash:string}>}>;
export function isJapanAwdPage(item:unknown):item is JapanAwdPage {
 return !!item&&typeof item==='object'&&programs.has(item);
}
export type AwdPart={key:string;page:number;queryHash:string;bytes:number;encodedBytes:number};
export type AwdTransport=(part:JapanAwdPage)=>Promise<{driveGroups:unknown[];observedAt:string;stale:boolean;partial?:boolean;sourceReceipt?:any}>;
function check(ok:unknown,why:string):asserts ok {if(!ok)throw Error('awd_'+why);}
/** All statements are generated exclusively by the validated directory compiler.
 * The collector never visits the lots. Partial pages stay private to this run. */
export async function collectAwdGroups(input:{
 query:AjesQuery;snapshot:AjesAdmissionSnapshot;read:AwdTransport;assertCurrent:()=>Promise<void>;
 onWeights?:(value:Record<string,number>)=>void;onPart?:(part:AwdPart)=>void;onAccepted?:(key:string,rows:number,step:number,source?:number)=>void;
 filters?:Record<string,unknown>;now?:()=>number;
}) {
 const now=input.now??Date.now;
 const started=now();
 const plan=compileAjesDriveDictionary(input.query,input.snapshot,input.filters);
 if(!plan)return null;
 let pages=0,first=0,bytes=0,groupCount=0,attempts=0;
 let resumed=false;
 async function readPage(part:JapanAwdPage){
  // Keep accepted groups private to this pass. Only a timed-out supplier
  // read with its own matching receipt can resume, once across the pass.
  // Both attempts go through native quota, admission and visitor cooldown.
  const request=()=>{
   check(attempts<AWD_PAGE_BUDGET&&now()-started<AWD_SOURCE_WINDOW,'limit');
   attempts++;
   return input.read(part);
  };
  try{return await request();}
  catch(error){
   if(resumed||attempts>=AWD_PAGE_BUDGET||!(error instanceof AjesUnavailable)
      ||error.reason!=='request_timeout')throw error;
   const receipt=(error as AjesUnavailable&{sourceReceipt?:AjesReadReceipt}).sourceReceipt;
   if(receipt?.stage!=='supplier'||receipt.supplierAttempted!==true||receipt.outcome!=='unavailable'
      ||receipt.reason!=='request_timeout'||receipt.queryHash!==part.proof.queryHash
      ||receipt.table!==part.table||receipt.kind!==part.kind||receipt.page!==part.page
      ||receipt.pageSize!==part.pageSize||receipt.httpFailure)throw error;
   const finished=Date.parse(receipt.finishedAt);
   if(!Number.isFinite(finished)||finished<started||finished>now()||now()-started+30_100>=AWD_SOURCE_WINDOW)throw error;
   resumed=true;
   await new Promise<void>(resolve=>setTimeout(resolve,30_100));
   await input.assertCurrent();
   return request();
  }
 }
 const queries=createHash('sha256'),coverage=createHash('sha256');
 const seen=new Set<string>();
 await input.assertCurrent();
 for(const lane of plan.lanes){
  let page=0;
  while(!plan.done(lane.key)){
   check(attempts<AWD_PAGE_BUDGET&&now()-started<AWD_SOURCE_WINDOW,'limit');
   const sql=lane.sql(++page);
   const queryHash=hash(sql),encodedBytes=Buffer.byteLength(new URLSearchParams({sql}).toString());
   check(sql.startsWith('select count(*)')&&!seen.has(queryHash)&&encodedBytes<=256*1024,'query');
   seen.add(queryHash);
   const part=Object.freeze({table:'stats' as const,kind:'count' as const,sql,page,pageSize:500 as const,driveGroups:true as const,
     empty:false as const,proof:Object.freeze({queryHash})});
   programs.add(part);
   input.onPart?.({key:lane.key,page,queryHash,bytes:Buffer.byteLength(sql),encodedBytes});
   const response=await readPage(part);
   const receipt=response.sourceReceipt,at=Date.parse(response.observedAt);
   check(receipt?.queryHash===queryHash&&receipt.table==='stats'&&receipt.kind==='count'&&receipt.page===page&&receipt.pageSize===500
    &&receipt.outcome==='fresh'&&receipt.stage==='supplier'&&receipt.supplierAttempted===true&&receipt.observedAt===response.observedAt
    &&Number.isFinite(at)&&at>=started&&at<=now()&&!response.partial&&response.stale===false,'receipt');
   if(!pages)first=at;
   const rows=response.driveGroups;
   check(Array.isArray(rows)&&rows.length>0&&rows.length<=(lane.scalar?1:500),'rows');
   const json=JSON.stringify(rows),n=Buffer.byteLength(json);
   bytes+=n;
   check(n<=512*1024&&bytes<=32*1024*1024,'size');
   let delta:number;
   try{delta=plan.accept(lane.key,rows);}finally{input.onWeights?.(plan.weights());}
   if(!lane.scalar)groupCount+=rows.length;
   input.onAccepted?.(lane.key,rows.length,delta,plan.sourceTotal);
   queries.update(queryHash);
   coverage.update(JSON.stringify([queryHash,at,hash(json),delta]));
   pages++;
   if(pages%8===0)await input.assertCurrent();
  }
 }
 const total=plan.finish(),bins=plan.bins?.();
 check(Number.isSafeInteger(plan.sourceTotal)&&Number.isSafeInteger(total)&&total>=0&&total<=plan.sourceTotal!,'coverage');
 await input.assertCurrent();
 check(first>=started&&now()-first<AWD_SOURCE_WINDOW,'age');
 return {total,...(bins?{bins}:{}),sourceTotal:plan.sourceTotal!,pages,groupCount,queryHash:queries.digest('hex'),coverageHash:coverage.digest('hex'),
  sourceObservedAt:new Date(first).toISOString(),sourceCompletedAt:new Date(now()).toISOString()};
}
