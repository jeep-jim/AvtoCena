import {createHash} from 'node:crypto';
import {ajesLot} from '../native/apps/web/lib/catalog/ajes-query';
import {applyAjesLotAdmission,type AjesAdmissionSnapshot} from '../native/apps/web/lib/catalog/ajes-admission';
import {ajesResultFilter} from '../native/apps/web/lib/catalog/ajes-result-filter';
import type {CurrencyRateSnapshot} from '../native/apps/web/lib/catalog/rates';
import {isJapanGroupedCountQuery,JAPAN_DRIVE_COUNT_PREDICATE,JAPAN_GROUP_SCHEMA_SHA256,compileJapanDriveGroupedPrototype} from './grouped-count-prototype';

type Plan=NonNullable<ReturnType<typeof compileJapanDriveGroupedPrototype>>;
const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
function fail(code:string):never{throw Error('group_count_'+code);}
const keys=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const uint=(value:unknown)=>{
 if(!['string','number'].includes(typeof value)||!/^\d+$/.test(String(value)))fail('aggregate_integer');
 const n=Number(value);if(!Number.isSafeInteger(n)||n<0)fail('aggregate_integer');return n;
};
const integer=(value:unknown,nullable=false):number|null=>{
 if(nullable&&value===null)return null;
 if(!['string','number'].includes(typeof value)||! /^-?\d+$/.test(String(value)))fail('cohort_dimensions');
 const n=Number(value);if(!Number.isSafeInteger(n))fail('cohort_dimensions');return n;
};
const add=(a:number,b:number)=>{const n=a+b;if(!Number.isSafeInteger(n)||n<0)fail('aggregate_overflow');return n;};
const label=(value:string)=>value.toLowerCase().replace(/\s/g,'');
const countNames=new Set(['tag0','count(*)','count','total']);
const varcharLengths:Record<string,number>={ID:20,MARKA_NAME:13,MODEL_NAME:29,GRADE:150,KUZOV:128,PRIV:20,KPP:20,TIME:16,PW:30,STATUS:80};
/** Validate only the bounded dictionary received. Its weight is diagnostic,
 * not an independently witnessed partition size or admitted AWD count. */
export async function observeOrdinaryGroups(plan:Plan,response:{
 rows:unknown;queryHash:string;observedAt:string;stale:boolean;partial:boolean;
},options:{
 snapshot:AjesAdmissionSnapshot;localEpoch:string;params:Record<string,unknown>;
 rate:(sourcePrice:number)=>Promise<CurrencyRateSnapshot|null>;assertCurrent:()=>Promise<void>;
}){
 const snapshotHash=()=>sha(JSON.stringify({editorial:options.snapshot.editorial,calculationIndex:options.snapshot.calculationIndex}));
 const fresh=()=>{const age=Date.now()-Date.parse(response.observedAt);return Number.isFinite(age)&&age>=0&&age<30*60*1000;};
 if(!isJapanGroupedCountQuery(plan)||plan.proof.predicateVersion!==JAPAN_DRIVE_COUNT_PREDICATE
  ||plan.proof.schemaContractSha256!==JAPAN_GROUP_SCHEMA_SHA256||plan.proof.localEpoch!==options.localEpoch
  ||snapshotHash()!==plan.proof.admissionSnapshotHash||plan.proof.requestedQueryHash!==sha(JSON.stringify(options.params))
  ||response.queryHash!==plan.proof.queryHash||response.stale!==false||response.partial!==false||!fresh())fail('binding');
 const projection=plan.ordinaryProjection;
 if(projection.length!==18||!Array.isArray(response.rows)||!response.rows.length)fail('aggregate_shape');
 if(response.rows.length>plan.pageSize)fail('group_cap');
 if(Buffer.byteLength(JSON.stringify(response.rows))>512*1024)fail('response_bytes');
 const filter=ajesResultFilter(options.params),seen=new Set<string>();
 let nativeAccepted=0,nativeRejected=0,ordinaryWeight=0;
  for(const raw of response.rows){
   if(!keys(raw)||Object.keys(raw).length!==projection.length+1)fail('aggregate_shape');
   const slots=new Map<number,unknown>();
   for(const [key,value] of Object.entries(raw)){
    const normalized=label(key);
    const slot=countNames.has(normalized)?0:/^tag[1-9]\d*$/.test(normalized)?Number(normalized.slice(3))
     :projection.findIndex(part=>part.sql===normalized)+1;
    if(slot<0||slot>projection.length||slots.has(slot)||slot===0&&!countNames.has(normalized))fail('aggregate_shape');
    slots.set(slot,value);
   }
   if(slots.size!==projection.length+1||!slots.has(0))fail('aggregate_shape');
   const weight=uint(slots.get(0));if(!weight)fail('aggregate_integer');
   const values:Record<string,unknown>={},identities:Record<string,string|null>={};
   for(let i=0;i<projection.length;i++){
    const part=projection[i],value=slots.get(i+1);
    if(part.kind==='integer'){values[part.field]=integer(value,part.field==='ENG_V');continue;}
    if(part.kind==='hex'){
     if(value===null){identities[part.field]=null;continue;}
     if(typeof value!=='string'||! /^(?:[0-9A-F]{2})*$/.test(value)||value.length>varcharLengths[part.field]*8)fail('cohort_encoding');
     identities[part.field]=value;continue;
    }
    // Preserve exactly the ordinary JSON representation accepted by ajesText;
    // HEX proves the byte key, it does not prescribe a source character set.
    if(value!==null&&(typeof value!=='string'&&typeof value!=='number'||typeof value==='number'&&!Number.isFinite(value)))fail('cohort_encoding');
    if(value!==null&&[...String(value)].length>varcharLengths[part.field])fail('cohort_dimensions');
    values[part.field]=value;
   }
   for(const [field,identity] of Object.entries(identities))if((identity===null)!==(values[field]===null))fail('cohort_encoding');
   const canonical=JSON.stringify(plan.dimensions.map(field=>Object.hasOwn(identities,field)?['hex',identities[field]]:['integer',values[field]]));
   if(seen.has(canonical))fail('cohort_key');seen.add(canonical);
   const id='group_'+sha(canonical).slice(0,48);
   const lot=ajesLot({...values,...plan.representatives,ID:id},'stats',false);
   let accepted=false;
   if(lot){
    const rate=await options.rate(1);if(!rate)fail('currency');
    const offer=applyAjesLotAdmission(lot,rate,response.observedAt,options.snapshot,false);
    accepted=Boolean(offer&&filter.matchesPower(offer)&&filter.matches(offer));
   }
   if(accepted)nativeAccepted=add(nativeAccepted,weight);else nativeRejected=add(nativeRejected,weight);
   ordinaryWeight=add(ordinaryWeight,weight);
  }
 if(add(nativeAccepted,nativeRejected)!==ordinaryWeight)fail('aggregate_overflow');
 await options.assertCurrent();
 if(!fresh()||snapshotHash()!==plan.proof.admissionSnapshotHash)fail('binding');
 return ordinaryWeight;
}
