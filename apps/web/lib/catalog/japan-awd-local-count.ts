import {createHash} from 'node:crypto';
import type {AjesExactCountSummary} from './ajes-census';

const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ttl=30*60_000;
const fresh=(at:number,now:number)=>Number.isFinite(at)&&at<=now&&now-at<ttl;
const validHash=(s:string)=>/^[a-f0-9]{64}$/.test(s);
type Scalar={observedAt:string;total:number;stale?:boolean;partial?:boolean;upperBound?:boolean};
type Window={current:()=>boolean;page:number;received:number;observedAt:string;ids:readonly string[];
 matches:readonly {id:string;unknownPower:boolean}[];partial?:boolean;stale?:boolean};
type Page={current:()=>boolean;at:number;size:number;matched:number;unknown:number;ids:Buffer;digest:string};
type Series={source:string;order:string;epoch:string;first:number;pages:Map<number,Page>;
 ready?:AjesExactCountSummary};
const width=48;

/** Only observations the ordinary site reader has already made. The caller
 * supplies a cache peek, never a loader. No lot, URL, make or plain ID is
 * retained. A scalar is a coverage check, never the number shown for AWD. */
export function createJapanAwdCoverage(peek:(source:string)=>Scalar|undefined,now=()=>Date.now()){
 const series=new Map<string,Series>();
 let slots=0;
 // Bound auxiliary memory, not catalogue size. Dropping a series drops its
 // proof too. There is no partial total and no attempt to fill holes by IO.
 const drop=(key:string)=>{
  const old=series.get(key);
  if(old){slots-=old.pages.size;series.delete(key);}
 };
 const expire=(time:number)=>{
  for(const [key,value] of series)if(!fresh(value.first,time))drop(key);
 };
 function observe(key:string,epoch:string,source:string,order:string,input:Window){
  const time=now(),at=Date.parse(input.observedAt);
  expire(time);
  if(!validHash(key)||!validHash(epoch)||!source||!order||input.stale||input.partial||!fresh(at,time))return;
  const {page,ids,matches,received}=input;
  if(!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(received)||received<0||received>width
    ||ids.length!==received||new Set(ids).size!==received||ids.some(id=>!/^[A-Za-z0-9_-]{1,64}$/.test(id))
    ||new Set(matches.map(m=>m.id)).size!==matches.length||matches.some(m=>!ids.includes(m.id))){
   drop(key);return;
  }
  const digest=hash([ids,matches]);
  let state=series.get(key);
  if(state&&(state.epoch!==epoch||state.source!==source||state.order!==order)){
   drop(key);state=undefined;
  }
  const old=state?.pages.get(page);
  if(old){
   if(at<old.at)return;
   if(old.digest===digest&&at===old.at){old.current=input.current;return;}
   // Never splice a refreshed position into a previous sequence.
   drop(key);state=undefined;
  }
  if(!state)state={source,order,epoch,first:at,pages:new Map()};
  state.first=Math.min(at,state.first);
  state.ready=undefined;
  // Compact fingerprints allow cross-page uniqueness checks without
  // retaining the underlying records or reconstructing their attributes.
  const fingerprints=Buffer.concat(ids.map(id=>createHash('sha256').update(id).digest().subarray(0,16)));
  state.pages.set(page,{current:input.current,at,size:received,ids:fingerprints,matched:matches.length,
   unknown:matches.filter(m=>m.unknownPower).length,digest});
  slots++;
  series.delete(key);series.set(key,state);
  while(series.size>128||slots*width*16>16*1024*1024)drop(series.keys().next().value!);
 }
 function get(key:string,epoch:string,requestHash:string):AjesExactCountSummary|null{
  const time=now();expire(time);
  const state=series.get(key);
  if(!state||state.epoch!==epoch||!validHash(requestHash))return null;
  const scalar=peek(state.source);
  if(!scalar||scalar.stale||scalar.partial||scalar.upperBound||!Number.isSafeInteger(scalar.total)||scalar.total<0
    ||!fresh(Date.parse(scalar.observedAt),time))return null;
  const n=scalar.total;
  // A fully consumed last batch needs the ordinary, confirmed empty page.
  // Neither a full first batch nor COUNT authorises an inferred LIST ending.
  const last=Math.floor(n/width)+1;
  if(state.pages.size!==last)return null;
  const at=new Date(Math.min(state.first,Date.parse(scalar.observedAt))).toISOString();
  // Count the pages the site would actually serve together now. Retired,
  // replaced or evicted batches no longer describe the live selection, even
  // if the raw size and the editorial epoch have not changed.
  for(const part of state.pages.values())if(!part.current())return null;
  const prior=state.ready;
  if(prior&&prior.countProof.sourceTotal===n&&prior.observedAt===at){
   return {...prior,countProof:{...prior.countProof,requestedQueryHash:requestHash}};
  }
  const seen=new Set<string>(),digest=createHash('sha256');
  let total=0,unknown=0;
  for(let i=1;i<=last;i++){
   const part=state.pages.get(i);
   if(!part||part.size!==(i===last?n%width:width)||!fresh(part.at,time))return null;
   for(let j=0;j<part.ids.length;j+=16){
    const id=part.ids.toString('hex',j,j+16);
    if(seen.has(id))return null;
    seen.add(id);
   }
   digest.update(part.digest);
   total+=part.matched;unknown+=part.unknown;
  }
  if(seen.size!==n||total>n||!fresh(Date.parse(at),now()))return null;
  const sourceQueryHash=createHash('sha256').update(state.source).digest('hex');
  state.ready={total,stale:false,observedAt:at,upperBound:false,countProof:{
   version:1,kind:'japan-admitted-census',predicateVersion:'japan-local-awd-v1',
   requestedQueryHash:requestHash,queryHash:hash([key,state.order,sourceQueryHash]),evidenceEpoch:epoch,
   sourceQueryHash,coverageHash:digest.digest('hex'),complete:true,sourceObservedAt:at,
   sourceCompletedAt:new Date(time).toISOString(),sourceTotal:n,sourceDistinctTotal:seen.size,
   groupedTotal:n,groupCount:last,pages:last,baseAdmittedTotal:total,correctionCount:0,
   correctionDelta:0,admittedTotal:total,knownTotal:total-unknown,unknownTotal:unknown,
  }};
  return state.ready;
 }
 return {observe,get};
}
