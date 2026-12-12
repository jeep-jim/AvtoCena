import {createHash} from 'node:crypto';
import type {AjesExactCountSummary} from './ajes-census';

const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ttl=30*60_000;
const fresh=(at:number,now:number)=>Number.isFinite(at)&&at<=now&&now-at<ttl;
const validHash=(s:string)=>/^[a-f0-9]{64}$/.test(s);
type Scalar={observedAt:string;total:number;stale?:boolean;partial?:boolean;upperBound?:boolean};
type Window={current:()=>boolean;page:number;received:number;observedAt:string;ids:readonly string[];
 matches:readonly {id:string;offerId?:string;unknownPower:boolean}[];partial?:boolean;stale?:boolean};
type Page={current:()=>boolean;at:number;size:number;matched:number;unknown:number;ids:Buffer;digest:string;membership?:string};
type Series={source:string;order:string;epoch:string;first:number;pages:Map<number,Page>;
 ready?:AjesExactCountSummary};
const width=48;

/** Only observations the ordinary site reader has already made. The caller
 * supplies a cache peek, never a loader. No lot, URL, make or plain ID is
 * retained. A scalar is a coverage check, never the number shown for AWD. */
export function createJapanAwdCoverage(peek:(source:string)=>Scalar|undefined,now=()=>Date.now()){
 const series=new Map<string,Series>();
 // Keep observation versions, not the cars. Eviction of a large photo or
 // listing from the regular read cache must not make a full count impossible.
 const versions=new Map<string,{at:number;digest:string}>();
 function recordVersion(queryHash:string,observedAt:string,digest:string){
  const at=Date.parse(observedAt),old=versions.get(queryHash);
  if(!validHash(queryHash)||!validHash(digest)||!fresh(at,now())||old&&old.at>at)return ()=>false;
  if(old&&old.at===at&&old.digest!==digest){
   // Conflicting observations at the same instant cannot prove membership.
   versions.set(queryHash,{at,digest:''});return ()=>false;
  }
  const version=old&&old.at===at?old:{at,digest};
  versions.delete(queryHash);versions.set(queryHash,version);
  while(versions.size>32768)versions.delete(versions.keys().next().value!);
  return ()=>versions.get(queryHash)===version;
 }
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
  if(!validHash(key)||!validHash(epoch)||!source||!order||!input.current()||input.stale||input.partial||!fresh(at,time))return;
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
   unknown:matches.filter(m=>m.unknownPower).length,digest,
   membership:matches.every(m=>typeof m.offerId==='string'&&m.offerId.length>0)
    ?hash([received,matches.map(m=>m.offerId)]):undefined});
  slots++;
  series.delete(key);series.set(key,state);
  while(series.size>128||slots*width*16>32*1024*1024)drop(series.keys().next().value!);
 }
 // A single current nonempty source window disproves an empty superset.
 // This is a veto only. It cannot provide a positive count or prove zero.
 function hasRows(key:string,epoch:string){
  const state=series.get(key),time=now();
  if(!state||state.epoch!==epoch)return false;
  for(const part of state.pages.values())if(part.size>0&&fresh(part.at,time)&&part.current())return true;
  return false;
 }
 function get(key:string,epoch:string,requestHash:string):AjesExactCountSummary|null{
  const time=now();expire(time);
  const state=series.get(key);
  if(!state||state.epoch!==epoch||!validHash(requestHash))return null;
  const scalar=peek(state.source);
  // Use the LIST reader's own end condition, never the length of the
  // visible cards. A nonempty short final source window is terminal only
  // with all preceding full windows verified below. An empty response
  // needs independent confirmation. For an exact multiple of 48 the site
  // may already hold a confirming scalar observed AFTER every LIST window.
  // Never open a request for it or rely on an earlier scalar to stop a LIST.
  const last=state.pages.size,tail=state.pages.get(last);
  if(!tail||(!scalar&&(tail.size===width||tail.size===0)))return null;
  const n=(last-1)*width+tail.size;
  const scalarAt=scalar?Date.parse(scalar.observedAt):NaN;
  if(scalar&&(scalar.stale||scalar.partial||scalar.upperBound||scalar.total!==n||
    !fresh(scalarAt,time)))return null;
  const at=new Date(scalar?Math.min(state.first,scalarAt):state.first).toISOString();
  // Only current observations qualify. Evicting actual car objects is
  // independent of retiring the compact page version used here.
  for(const part of state.pages.values())if(!part.current()||(tail.size===width&&scalarAt<=part.at))return null;
  const prior=state.ready;
  if(prior&&prior.countProof.sourceTotal===n&&prior.observedAt===at){
   return {...prior,countProof:{...prior.countProof,requestedQueryHash:requestHash}};
  }
  const seen=new Set<string>(),digest=createHash('sha256');
  let total=0,unknown=0;
  for(let i=1;i<=last;i++){
   const part=state.pages.get(i);
   if(!part||part.size!==(i===last?tail.size:width)||!fresh(part.at,time))return null;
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
   version:1,kind:'japan-admitted-census',predicateVersion:'japan-local-list-v2',
   requestedQueryHash:requestHash,queryHash:hash([key,state.order,sourceQueryHash]),evidenceEpoch:epoch,
   sourceQueryHash,coverageHash:digest.digest('hex'),complete:true,sourceObservedAt:at,
   sourceCompletedAt:new Date(time).toISOString(),sourceTotal:n,sourceDistinctTotal:seen.size,
   groupedTotal:n,groupCount:last,pages:last,baseAdmittedTotal:total,correctionCount:0,
   correctionDelta:0,admittedTotal:total,knownTotal:total-unknown,unknownTotal:unknown,
  }};
  return state.ready;
 }
 // Numerals are useful only with the exact continuation accepted by
 // readFilteredAjesPage. Reconstruct boundaries from the per-batch counts,
 // never by treating a filtered position as a raw offset. No row reads.
 function navigation(key:string,epoch:string,requestHash:string,options:{
  cursorKey:string;pageSize:number;page:number;tag:'j1'|'j4';after:unknown;
  nextCursor:string|null;visible:number;
 }){
  const proof=get(key,epoch,requestHash),state=series.get(key);
  if(!proof||!state||proof.total===0)return;
  const {cursorKey,pageSize,page,tag,after,nextCursor,visible}=options;
  if(pageSize!==24||!Number.isSafeInteger(page)||page<1||!cursorKey)return;
  const total=proof.total,pageCount=Math.ceil(total/pageSize);
  if(page>pageCount||visible!==Math.min(pageSize,total-(page-1)*pageSize))return;
  const queryHash=hash([pageSize,cursorKey,width]);
  const cursors:Record<string,string>={};
  let pos=1,skip=0;
  for(let number=1;number<=pageCount;number++){
   if(number>1&&(Math.abs(number-page)<=1||number===pageCount)){
    const membership=skip?state.pages.get(pos)?.membership:'-';
    if(!membership)return;
    cursors[number]=[tag,pos,skip,number,queryHash,membership].join('.');
   }
   let needed=Math.min(pageSize,total-(number-1)*pageSize);
   for(let reads=0;needed>0;reads++){
    // A sparse, truncated intermediate page changes the page numbering.
    if(reads>=8)return;
    const part=state.pages.get(pos);
    if(!part||skip>part.matched)return;
    const take=Math.min(needed,part.matched-skip);
    skip+=take;needed-=take;
    if(skip===part.matched){pos++;skip=0;}
   }
  }
  if((page===1?Boolean(after):after!==cursors[page])||
     (page<pageCount&&nextCursor!==cursors[page+1]))return;
  return {total,pageCount,cursors};
 }
 return {observe,get,navigation,recordVersion,hasRows};
}
