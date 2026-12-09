import {parseAjesAtomicCountRows,isAjesAtomicCountRow,AjesAtomicCountInvalid,type AjesAtomicCountRow} from './ajes-atomic-count-proof';

export const AJES_ATOMIC_WITNESS_QUERY_SHA256='42b63909886247386bb6abd7ac1ac9911c269f546651da814af45e1046d5a6ef';
export const AJES_ATOMIC_COUNT_COLUMNS=['s','m','u','vi','di','h','ud','ub','um'] as const;
export const AJES_ATOMIC_WITNESS_COLUMNS=['s','m','u','h','b','q','l','c','lm','lz','ps','pk','di'] as const;
type WitnessName=typeof AJES_ATOMIC_WITNESS_COLUMNS[number];
export type AjesAtomicWitnessChecks=Readonly<Record<WitnessName,boolean>>;
export type AjesAtomicInlineWitnesses=Readonly<{version:1;kind:'japan-atomic-inline-witnesses';queryHash:string;
 passed:boolean;checks:AjesAtomicWitnessChecks}>;
export type AjesAtomicDiagnosticObservation={atomicCount:AjesAtomicCountRow;atomicWitnesses:AjesAtomicInlineWitnesses};
const record=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exact=(value:unknown,keys:readonly string[])=>record(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const need=(value:unknown)=>{if(!value)throw new AjesAtomicCountInvalid();};

/** Fixed synthetic values have one decimal spelling. In particular a JSON
 * numeric7 or quoted7 is accepted, while07,7.0, arrays and arbitrary strings
 * never become a successful witness. Raw values are not returned or logged. */
function checkWitnesses(values:unknown[]):AjesAtomicInlineWitnesses{
 const expected:Record<WitnessName,string|number>={s:3,m:1,u:1,
  h:'cbbe95a9e18d2f995a0289d76caea0f1125a91c75ebfe2e8ebd7214c41e5b668',
  b:'FBFF',q:7,l:13,c:'4142',lm:5,lz:0,ps:'GE9',pk:'LONG-GE9',di:2};
 const checks=Object.fromEntries(AJES_ATOMIC_WITNESS_COLUMNS.map((key,i)=>{
  const value=values[i],target=expected[key];
  const checked=typeof target==='number'?value===target||value===String(target)
   :['h','b','c'].includes(key)?typeof value==='string'&&/^[a-fA-F0-9]+$/.test(value)&&value.length===target.length&&value.toLowerCase()===target.toLowerCase()
   :value===target;
  return [key,checked];
 })) as Record<WitnessName,boolean>;
 return Object.freeze({version:1,kind:'japan-atomic-inline-witnesses',queryHash:AJES_ATOMIC_WITNESS_QUERY_SHA256,
  passed:Object.values(checks).every(Boolean),checks:Object.freeze(checks)});
}

/** The single wire row has exactly9 real columns followed by13 independent
 * fixed witnesses. Named and TAG families cannot be mixed or supplemented. */
export function parseAjesAtomicDiagnosticRows(raw:unknown,constantsSha256:string):AjesAtomicDiagnosticObservation{
 need(Array.isArray(raw)&&raw.length===1&&record(raw[0]));
 const row=(raw as any[])[0],prototype=Object.getPrototypeOf(row),descriptors=Object.getOwnPropertyDescriptors(row);
 need(prototype===Object.prototype||prototype===null);
 need(Reflect.ownKeys(descriptors).every(key=>typeof key==='string'));
 const entries=Object.entries(descriptors).map(([key,field])=>{
  need(field.enumerable&&Object.hasOwn(field,'value'));
  const value=field.value;
  need(value===null||typeof value==='number'&&Number.isFinite(value)||typeof value==='string'&&value.length<=256);
  return [key,value] as [string,unknown];
 }),lower=new Map(entries.map(([key,value])=>[key.toLowerCase(),value]));
 const named=[...AJES_ATOMIC_COUNT_COLUMNS,...AJES_ATOMIC_WITNESS_COLUMNS.map(key=>'w'+key)],tagged=named.map((_,i)=>'tag'+i);
 need(entries.length===22&&lower.size===22);
 const family=named.every(key=>lower.has(key))?named:tagged.every(key=>lower.has(key))?tagged:null;need(family);
 const values=family!.map(key=>lower.get(key));
 const atomicCount=parseAjesAtomicCountRows([Object.fromEntries(AJES_ATOMIC_COUNT_COLUMNS.map((key,i)=>[key,values[i]]))],constantsSha256);
 return Object.freeze({atomicCount,atomicWitnesses:checkWitnesses(values.slice(9))});
}

export function isAjesAtomicDiagnosticObservation(value:unknown,constantsSha256:string):value is AjesAtomicDiagnosticObservation{
 if(!record(value)||!isAjesAtomicCountRow(value.atomicCount,constantsSha256))return false;
 const proof=value.atomicWitnesses;
 return record(proof)&&exact(proof,['version','kind','queryHash','passed','checks'])&&proof.version===1
  &&proof.kind==='japan-atomic-inline-witnesses'&&proof.queryHash===AJES_ATOMIC_WITNESS_QUERY_SHA256
  &&typeof proof.passed==='boolean'&&record(proof.checks)&&exact(proof.checks,AJES_ATOMIC_WITNESS_COLUMNS)
  &&Object.values(proof.checks).every(value=>typeof value==='boolean')
  &&proof.passed===Object.values(proof.checks).every(Boolean);
}
