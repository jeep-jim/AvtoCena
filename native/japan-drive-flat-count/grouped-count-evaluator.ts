import {createHash} from 'node:crypto';
import {ajesLot} from '../native/apps/web/lib/catalog/ajes-query';
import {applyAjesLotAdmission,type AjesAdmissionSnapshot} from '../native/apps/web/lib/catalog/ajes-admission';
import {ajesResultFilter} from '../native/apps/web/lib/catalog/ajes-result-filter';
import type {CurrencyRateSnapshot} from '../native/apps/web/lib/catalog/rates';
import {JAPAN_GROUP_FIELDS,JAPAN_GROUP_SCHEMA_SHA256,compileJapanDriveGroupedPrototype} from './grouped-count-prototype';

type Plan=NonNullable<ReturnType<typeof compileJapanDriveGroupedPrototype>>;
const hash=(text:string)=>createHash('sha256').update(text).digest('hex');
const failure=(phase:string):never=>{throw new Error('group_count_'+phase);};
const nonnegative=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const number=(value:unknown)=>{
 if(!['number','string'].includes(typeof value)||!/^\d+$/.test(String(value))||!nonnegative(Number(value)))failure('aggregate_integer');
 return Number(value);
};
const plus=(a:number,b:number)=>{const total=a+b;if(!nonnegative(total))failure('aggregate_overflow');return total;};
const exactKeys=['weight','bucket','key_limit','key_bytes'];
const decoder=new TextDecoder('utf-8',{fatal:true});
export type GroupedCountResponse={rows:Record<string,unknown>[];observedAt:string;queryHash:string;stale:false;partial:false};

/** This validator's return is a prototype candidate, not a public count proof.
 * A production integration must obtain this whole response through the native
 * opaque compiled-query client, receipt, quota, timeout and cache boundary. */
export async function evaluateJapanGroupedCount(plan:Plan,response:GroupedCountResponse,options:{
 snapshot:AjesAdmissionSnapshot;localEpoch:string;params:Record<string,unknown>;
 rate:(sourcePrice:number)=>Promise<CurrencyRateSnapshot|null>;assertCurrent:()=>Promise<void>;now?:()=>number;
}){
 const now=options.now?.()??Date.now(),age=now-Date.parse(response.observedAt);
 if(plan.proof.schemaContractSha256!==JAPAN_GROUP_SCHEMA_SHA256||plan.proof.localEpoch!==options.localEpoch
  ||response.queryHash!==plan.proof.queryHash||response.stale!==false||response.partial!==false
  ||!Number.isFinite(age)||age<0||age>=30*60000)failure('binding');
 const allowed=new Set(['market','drive','city']);
 if(options.params.market!=='japan'||options.params.drive!=='awd'
  ||Object.entries(options.params).some(([key,value])=>!allowed.has(key)&&value!==undefined&&value!==null&&value!==''))failure('unsupported_filter');
 if(!Array.isArray(response.rows)||response.rows.length>500)failure('group_cap');
 // This is a bounded metadata response; never use pages to complete it.
 const responseBytes=Buffer.byteLength(JSON.stringify(response.rows));
 if(responseBytes>512*1024)failure('response_bytes');
 await options.assertCurrent();
 const seen=new Set<string>();let total=0,sourceTotal=0,knownWeight=0,unknownWeight=0,unknownGroups=0;
 let sqlAdmittedTotal=0,nativeAdmittedTotal=0,maxUnknownKeyBytes=0;
 let grandTotal:{weight:number;keyBytes:number|null}|undefined,sortLimit:number|undefined,maxKeyBytes=0;
 for(const raw of response.rows){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==exactKeys.length)failure('aggregate_shape');
  const record:Record<string,unknown>={};
  for(const [key,value] of Object.entries(raw)){
   const lowered=key.toLowerCase().trim(),name=lowered==='tag0'||lowered==='count(*)'||lowered==='count'?'weight':lowered==='tag1'?'bucket':lowered==='tag2'?'key_limit':lowered==='tag3'?'key_bytes':lowered;
   if(!exactKeys.includes(name)||Object.hasOwn(record,name))failure('aggregate_shape');
   record[name]=value;
  }
  if(exactKeys.some(key=>!Object.hasOwn(record,key)))failure('aggregate_shape');
  const key=record.bucket;
  const weight=number(record.weight);
  const limit=number(record.key_limit);
  if(limit<2||limit>8388608||sortLimit!==undefined&&sortLimit!==limit)failure('group_key_prefix');
  sortLimit=limit;
  const keyBytes=record.key_bytes===null?null:number(record.key_bytes);
  if(keyBytes!==null&&keyBytes>512*1024)failure('group_key_prefix');
  if(key===null||key===''){
   if(grandTotal||raw!==response.rows.at(-1))failure('rollup_shape');
   if(weight===0?keyBytes!==null:keyBytes===null)failure('rollup_shape');
   grandTotal={weight,keyBytes};continue;
  }
  if(typeof key!=='string'||key.length>512*1024||seen.has(key))failure('cohort_key');
  seen.add(key);
  if(!weight)failure('identity_or_finish');
  if(keyBytes===null||keyBytes<2)failure('group_key_prefix');
  maxKeyBytes=Math.max(maxKeyBytes,keyBytes);
  sourceTotal=plus(sourceTotal,weight);
  if(key==='K0'||key==='K1'){
   if(plan.proof.predicateVersion==='japan-drive-native-groups-v1')failure('cohort_key');
   knownWeight=plus(knownWeight,weight);
   if(key==='K1'){total=plus(total,weight);sqlAdmittedTotal=plus(sqlAdmittedTotal,weight);}
   continue;
  }
  if(!key.startsWith('U|'))failure('cohort_key');
  // MAX sees every original key in this aggregate, including any longer key
  // hidden by prefix grouping. A representative alone cannot establish this.
  if(keyBytes>limit||Buffer.byteLength(key)!==keyBytes)failure('group_key_prefix');
  maxUnknownKeyBytes=Math.max(maxUnknownKeyBytes,keyBytes);
  const encoded=key.slice(2).split('|');
  if(encoded.length!==JAPAN_GROUP_FIELDS.length)failure('cohort_dimensions');
  const values:Record<string,string>={};
  for(let i=0;i<encoded.length;i++){
   const part=encoded[i];
   if(part.length>8192||! /^(?:[A-F0-9]{2})*$/.test(part))failure('cohort_encoding');
   try{values[JAPAN_GROUP_FIELDS[i]]=decoder.decode(Buffer.from(part,'hex'));}catch{failure('cohort_encoding');}
  }
  const identity=values.ID;
  if(identity&&(!plan.editorialIds.includes(identity)||weight!==1))failure('editorial_identity');
  // ID-specific editorial effects are evaluated individually in this same
  // aggregate. Every other cohort has no applicable editorial entry.
  const id=identity||'group_'+hash(key).slice(0,48);
  const lot=ajesLot({...values,ID:id,FINISH:1},'stats',false);
  let accepted=false;
  if(lot){
   const rate=await options.rate(1);if(!rate)failure('currency');
   const offer=applyAjesLotAdmission(lot,rate,response.observedAt,options.snapshot,Boolean(identity));
   const filter=ajesResultFilter(options.params);
   accepted=Boolean(offer&&filter.matchesPower(offer)&&filter.matches(offer));
  }
  unknownGroups++;unknownWeight=plus(unknownWeight,weight);
  if(accepted){total=plus(total,weight);nativeAdmittedTotal=plus(nativeAdmittedTotal,weight);}
 }
 if(!grandTotal)failure(response.rows.length===500?'group_cap':'rollup_missing');
 if(grandTotal.weight!==sourceTotal||grandTotal.keyBytes!==(sourceTotal?maxKeyBytes:null))failure('rollup_incomplete');
 await options.assertCurrent();
 return {prototype:true as const,total,sourceTotal,groupCount:seen.size,knownWeight,unknownWeight,unknownGroups,responseBytes,
  sqlAdmittedTotal,nativeAdmittedTotal,groupingMaxSortLength:sortLimit!,maxUnknownKeyBytes,
  observedAt:response.observedAt,proof:{...plan.proof,admittedTotal:total,sourceTotal,groupedTotal:sourceTotal,
   sqlAdmittedTotal,nativeAdmittedTotal,groupingMaxSortLength:sortLimit!,maxUnknownKeyBytes}};
}
