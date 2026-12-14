import {createHash} from 'node:crypto';
import type {JsonStorage} from '../data';
import {ajesQuery,type AjesQuery} from './ajes-query';
import {countJapanAwdBins,type JapanAwdBins} from './japan-awd-facets';
import type {Observation} from './japan-awd-observation';

export type JapanDerivedObservation=Observation&{bins?:JapanAwdBins};
export type JapanAwdPersistence<T>={
 read:(epoch:string,snapshot:T,query:AjesQuery)=>Promise<JapanDerivedObservation|null>;
 save:(epoch:string,snapshot:T,query:AjesQuery,result:JapanDerivedObservation)=>Promise<void>;
};
type Authority={policyHash:string;chassisHash:string};
type Binding=Authority&{kind:'national'|'filtered';epoch:string;queryHash:string;sourceHash:string};
type Store=Pick<JsonStorage,'readJsonWithMeta'|'writeJson'>;
const windowMs=30*60_000,slots=16,maxBytes=8*1024*1024;
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sha=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const object=(value:unknown):value is Record<string,any>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const exact=(value:Record<string,unknown>,keys:string[])=>Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const uint=(value:unknown):value is number=>Number.isSafeInteger(value)&&Number(value)>=0;
const at=(value:unknown)=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
 &&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value?Date.parse(value):NaN;
const resultKeys=['total','sourceTotal','pages','groupCount','sourceObservedAt','sourceCompletedAt','coverageHash','queryHash'];
const binKeys=['hp','visible','visiblePowered','clear','clearPowered','weight'];
function validResult(value:unknown,kind:Binding['kind'],now:number):value is JapanDerivedObservation{
 if(!object(value)||!exact(value,[...resultKeys,...(kind==='filtered'?['bins']:[])])||!Number.isFinite(now)
  ||!uint(value.total)||!uint(value.sourceTotal)||value.total>value.sourceTotal||!uint(value.pages)||value.pages<1||value.pages>96
  ||!uint(value.groupCount)||value.groupCount>value.pages*250||value.sourceTotal>0&&value.groupCount===0
  ||!sha(value.coverageHash)||!sha(value.queryHash))return false;
 const first=at(value.sourceObservedAt),last=at(value.sourceCompletedAt);
 if(!(first<=last&&last<=now&&now-first<windowMs))return false;
 if(kind==='filtered'){
  if(!Array.isArray(value.bins)||value.bins.length>value.groupCount*2)return false;
  const seen=new Set<string>();
  for(const bin of value.bins){
   if(!object(bin)||!exact(bin,binKeys)||!uint(bin.weight)
    ||bin.hp!==null&&!(typeof bin.hp==='number'&&Number.isFinite(bin.hp)&&bin.hp>0)
    ||['visible','visiblePowered','clear','clearPowered'].some(key=>typeof bin[key]!=='boolean'))return false;
   const key=JSON.stringify([bin.hp,bin.visible,bin.visiblePowered,bin.clear,bin.clearPowered]);
   if(seen.has(key))return false;seen.add(key);
  }
  if(countJapanAwdBins(value.bins,{market:'japan'}).total!==value.total)return false;
 }
 return true;
}
function checked(value:unknown,binding:Binding,now:number):JapanDerivedObservation|null{
 try{
  if(!object(value)||!exact(value,['version','kind','binding','result','sha256'])||value.version!==1
   ||value.kind!=='japan-derived-exact-count-v1'||!object(value.binding)
   ||!exact(value.binding,['kind','epoch','queryHash','sourceHash','policyHash','chassisHash'])
   ||Object.keys(binding).some(key=>value.binding[key]!==binding[key as keyof Binding])
   ||!sha(value.sha256)||value.sha256!==hash([value.binding,value.result])||!validResult(value.result,binding.kind,now)
   ||Buffer.byteLength(JSON.stringify(value))>maxBytes)return null;
  return structuredClone(value.result);
 }catch{return null;}
}

/** Only verified derived totals and numeric membership bins cross processes.
 * No source rows, IDs, SQL, visitor address, credentials or synthetic receipts.
 * Sixteen fixed slots bound retention. The three base profiles have reserved
 * slots so other selections cannot evict the seven standard projections.
 */
export function createJapanAwdPersistence<T>(d:{storage:()=>Store;authority:(snapshot:T)=>Authority|null;
 isCurrent?:(epoch:string,snapshot:T)=>boolean|Promise<boolean>;now?:()=>number}){
 const now=d.now??Date.now;
 function bind(kind:Binding['kind'],epoch:string,snapshot:T,input:AjesQuery):Binding|null{
  const authority=d.authority(snapshot);if(!sha(epoch)||!authority||!sha(authority.policyHash)||!sha(authority.chassisHash))return null;
  const query={...input};delete query.page;delete query.pageSize;delete query.sort;delete query.powerFrom;delete query.powerTo;
  const source=ajesQuery({...query,aggregate:'count'});
  if(source.table!=='stats'||source.kind!=='count'||source.empty)return null;
  const normalized=Object.entries(query).filter(([,value])=>value!==undefined).sort(([a],[b])=>a.localeCompare(b));
  return {kind,epoch,queryHash:hash(normalized),sourceHash:hash(source.sql),policyHash:authority.policyHash,chassisHash:authority.chassisHash};
 }
 const baseAwdHash=hash([['drive','awd'],['table','stats']]),baseAllHash=hash([['table','stats']]);
 const location=(binding:Binding)=>{
  const slot=binding.kind==='national'?0:binding.queryHash===baseAwdHash?1:binding.queryHash===baseAllHash?2
   :3+parseInt(hash([binding.kind,binding.queryHash]).slice(0,8),16)%(slots-3);
  return `catalog/partner-cache/ajes/queries/counts/derived-${slot}.json`;
 };
 const current=async(epoch:string,snapshot:T)=>!d.isCurrent||await d.isCurrent(epoch,snapshot);
 function cache(kind:Binding['kind']):JapanAwdPersistence<T>{
  return {
   async read(epoch,snapshot,query){
    try{
     const binding=bind(kind,epoch,snapshot,query);if(!binding||!await current(epoch,snapshot))return null;
     const saved=await d.storage().readJsonWithMeta<unknown>(location(binding),null);
     if(!saved.found||!await current(epoch,snapshot)||hash(bind(kind,epoch,snapshot,query))!==hash(binding))return null;
     return checked(saved.value,binding,now());
    }catch{return null;}
   },
   async save(epoch,snapshot,query,result){
    try{
     const binding=bind(kind,epoch,snapshot,query);if(!binding||!validResult(result,kind,now())||!await current(epoch,snapshot))return;
     const copy=structuredClone(result),value={version:1,kind:'japan-derived-exact-count-v1',binding,result:copy,sha256:hash([binding,copy])};
     if(Buffer.byteLength(JSON.stringify(value))>maxBytes)return;
     const storage=d.storage(),key=location(binding),prior=await storage.readJsonWithMeta<unknown>(key,null);
     if(!await current(epoch,snapshot)||hash(bind(kind,epoch,snapshot,query))!==hash(binding)||!validResult(copy,kind,now()))return;
     const previous=prior.found?checked(prior.value,binding,now()):null;
     if(previous&&Date.parse(previous.sourceObservedAt)>=Date.parse(copy.sourceObservedAt))return;
     // A missing ETag never authorizes overwriting an existing object. A
     // racing newer writer wins; cache failures cannot invalidate live proof.
     if(prior.found&&!prior.etag)return;
     await storage.writeJson(key,value,prior.found?{ifMatch:prior.etag}:{ifNoneMatch:'*'});
    }catch{}
   },
  };
 }
 return {national:cache('national'),filtered:cache('filtered')};
}
