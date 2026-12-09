import 'server-only';
import {createHash} from 'node:crypto';
import type {CalculationIndex} from '../encyclopedia/calculation-index';
import {modelKey} from '../encyclopedia/calculation-index';
import {japanChassisDriveRows,japanChassisDriveMakeKey,japanChassisCode,lookupJapanChassisDrive} from '../encyclopedia/japan-chassis-drive';
import {japanDriveGroups} from './japan-drive';
import {heavyVehicleFamilies} from './heavy-vehicle-families';
import {japanMakeSqlExclusion} from './japan-vehicle-policy';
import {motorcycleSqlExclusion} from './motorcycle-policy';
import {catalogBrandCanonicalSamples} from './brands';
import {JAPAN_MIN_MODEL_YEAR} from './japan-year-policy';
import {ajesQuery,AjesInputError,type AjesQuery} from './ajes-query';
import {ajesRequestedCountQuery,ajesRequestedCountQueryHash} from './ajes-census';
import type {CatalogEditorialIndex} from './editorial';
import {annualRiskRules,compileJapanAtomicCountV2,isCompiledJapanAtomicCountProgram} from './ajes-atomic-compiler.mjs';
import {AJES_ATOMIC_COUNT_PREDICATE_VERSION} from './ajes-atomic-count-proof';
import {bindAjesAtomicCountPlan,type AjesAtomicCountPlan} from './ajes-atomic-plan';

const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
const hash=(value:unknown)=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
// Exact bytes of the supplier's published aj_bids.txt captured 2026-12-09.
// Legacy cache keys were uppercased by cdd, so this is contract-supported
// spelling evidence combined with native-admitted cache rows, not raw keys.
export const AJES_ATOMIC_SCHEMA_CONTRACT_SHA256='33e7df9c1158b7de84fdf6cabfe3fabbbc554a983239089245297bff384d1bb0';
export type AjesAtomicSourceFields={fields:string[];caseEvidence:'exact-wire-v2'|'legacy-folded-v1';nativeAdmissionObserved:boolean};
export type AjesAtomicSqlCapability=Readonly<{
 version:1;kind:'japan-atomic-sql-capability';reviewed:true;
 capabilityHash:string;predicateVersion:typeof AJES_ATOMIC_COUNT_PREDICATE_VERSION;
 sqlTarget:'compressed-json'|'literal-basic';registryLayout:'make-dictionary-locate'|'make-case-in'|'global-regexp';
 // Set only after reviewing actual provider semantics and request-size evidence.
 // A constant-function probe alone cannot fill these two acceptance fields.
 finalPredicateReviewed:true;ordinaryPolicyPreserved:true;maxEncodedSqlParameterBytes:number;
}>;

/** Deliberately unavailable until the fixed capability observation and complete
 * SQL-expression review have been accepted. No environment/browser flag can
 * turn a diagnostic compiler into authoritative inventory membership. */
export function activeAjesAtomicSqlCapability():AjesAtomicSqlCapability|null{return null;}

export function ajesAtomicOwnerScope(params:Record<string,unknown>,query:AjesQuery):boolean{
 const selected=ajesRequestedCountQuery(params);
 return selected.market==='japan'&&selected.drive==='awd'
  &&Object.keys(selected).every(key=>['market','drive','city'].includes(key))
  &&!params.sort&&query.table==='stats'&&query.drive==='awd'
  &&Object.keys(query).every(key=>['table','drive','page','pageSize'].includes(key));
}

/** Preserve exact wire spelling: ajesLot consumes uppercase keys. An omitted
 * optional field is not declared absent. The compiler adds an unqualified
 * same-name default column, so a real source column would make that statement
 * ambiguous instead of silently ignoring an admission input. */
export function ajesAtomicSchema(fields:unknown):{fields:string[];schemaHash:string;
 sourceHasBodyType:boolean;sourceHasVehicleCategory:boolean;guardMode:'observed-or-ambiguous-default-v1';
 caseEvidence:'exact-wire-v2'|'legacy-folded-contract-v1';contractSha256:string|null;nativeAdmissionObserved:boolean}|null{
 const input=Array.isArray(fields)?{fields,caseEvidence:'exact-wire-v2',nativeAdmissionObserved:false}:fields as AjesAtomicSourceFields;
 if(!input||typeof input!=='object'||!['exact-wire-v2','legacy-folded-v1'].includes(input.caseEvidence)
  ||typeof input.nativeAdmissionObserved!=='boolean'||!Array.isArray(input.fields)
  ||input.fields.some(field=>typeof field!=='string'||!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(field)))return null;
 const names=[...input.fields].sort();
 if(new Set(names.map(field=>field.toUpperCase())).size!==names.length)return null;
 const required=['ID','YEAR','FINISH','STATUS','AUCTION_TYPE','MARKA_NAME','MODEL_NAME','GRADE','PRIV','KUZOV'];
 if(!required.every(field=>names.includes(field))||names.some(field=>['BODY_TYPE','VEHICLE_CATEGORY'].includes(field.toUpperCase())&&field!==field.toUpperCase()))return null;
 // The published contract covers required fields, but neither optional native
 // admission column. Legacy folding cannot certify their wire case; absence
 // can still be tested by the same-statement ambiguity guards.
 if(input.caseEvidence==='legacy-folded-v1'&&(!input.nativeAdmissionObserved||names.some(field=>field!==field.toUpperCase())
  ||names.includes('BODY_TYPE')||names.includes('VEHICLE_CATEGORY')))return null;
 const caseEvidence=input.caseEvidence==='legacy-folded-v1'?'legacy-folded-contract-v1' as const:'exact-wire-v2' as const;
 const contractSha256=input.caseEvidence==='legacy-folded-v1'?AJES_ATOMIC_SCHEMA_CONTRACT_SHA256:null;
 const guardMode='observed-or-ambiguous-default-v1' as const;
 return {fields:names,sourceHasBodyType:names.includes('BODY_TYPE'),sourceHasVehicleCategory:names.includes('VEHICLE_CATEGORY'),
  guardMode,caseEvidence,contractSha256,nativeAdmissionObserved:input.nativeAdmissionObserved,
  schemaHash:digest(['stats','source-field-evidence-v2',guardMode,caseEvidence,contractSha256,input.nativeAdmissionObserved,names])};
}

/** Both widths have been ordinary catalogue requests. This only consults
 * existing exact query caches; it never requests a supplier schema page. */
export async function readAjesAtomicSourceFields(client:{readSavedSourceFields:(input:AjesQuery)=>Promise<string[]|undefined>;
 readSavedAtomicSourceFields?:(input:AjesQuery)=>Promise<AjesAtomicSourceFields|undefined>},query:AjesQuery){
 for(const pageSize of [48,24]){
  const fields=await (client.readSavedAtomicSourceFields?client.readSavedAtomicSourceFields({...query,page:1,pageSize})
   :client.readSavedSourceFields({...query,page:1,pageSize}));
  if(ajesAtomicSchema(fields))return fields;
 }
 return undefined;
}

function capabilityValid(value:AjesAtomicSqlCapability|null):value is AjesAtomicSqlCapability{
 return Boolean(value&&value.version===1&&value.kind==='japan-atomic-sql-capability'&&value.reviewed===true
  &&value.predicateVersion===AJES_ATOMIC_COUNT_PREDICATE_VERSION&&hash(value.capabilityHash)
  &&value.finalPredicateReviewed===true&&value.ordinaryPolicyPreserved===true
  &&['compressed-json','literal-basic'].includes(value.sqlTarget)
  &&['make-dictionary-locate','make-case-in','global-regexp'].includes(value.registryLayout)
  &&Number.isSafeInteger(value.maxEncodedSqlParameterBytes)&&value.maxEncodedSqlParameterBytes>0);
}

export type AjesAtomicNativeInputs={params:Record<string,unknown>;query:AjesQuery;
 snapshot:{calculationIndex:CalculationIndex|null;editorial:CatalogEditorialIndex};sourceFields:unknown;
 runtimeSha:string|undefined;evidenceEpoch:string};
export type AjesAtomicCompilerTarget=Pick<AjesAtomicSqlCapability,'sqlTarget'|'registryLayout'>;
/** Shared pure native-snapshot compilation. A diagnostic may inspect this
 * result without asserting that provider functions have already been proved.
 * Only the production factory below accepts a live capability profile. */
export function compileAjesAtomicOwnerProgram(options:AjesAtomicNativeInputs&{target:AjesAtomicCompilerTarget}){
 const {params,query,snapshot,target}=options;
 if(!ajesAtomicOwnerScope(params,query)||!(/^[a-f0-9]{40}$/).test(options.runtimeSha??'')
  ||!hash(options.evidenceEpoch)||!target||!['compressed-json','literal-basic'].includes(target.sqlTarget)
  ||!['make-dictionary-locate','make-case-in','global-regexp'].includes(target.registryLayout))return null;
 const schema=ajesAtomicSchema(options.sourceFields),index=snapshot.calculationIndex;
 if(!schema||!index||!hash(index.digest)||!snapshot.editorial?.entries||typeof snapshot.editorial.revision!=='string')return null;
 const source=ajesQuery({...query,aggregate:'count'},index);
 if(source.kind!=='count'||source.table!=='stats'||source.empty)return null;
 const whereAt=source.sql.indexOf(' where ');if(whereAt<0)return null;
 const pairs=new Map<string,{make:string;chassis:string;drive:string|null}>();
 for(const row of japanChassisDriveRows()){
  const make=japanChassisDriveMakeKey(row.make),chassis=japanChassisCode(row.chassisCode);
  pairs.set(make+'\0'+chassis,{make,chassis,drive:lookupJapanChassisDrive(make,chassis)??null});
 }
 const groups=japanDriveGroups(index).map(group=>{
  const prior=lookupJapanChassisDrive(group.make,group.chassis)??null,consensus=group.drive??null;
  const resolved=!consensus||prior&&prior!==consensus?null:consensus;
  return {...group,consensusDrive:consensus,registryDrive:prior,resolvedDrive:resolved,awdBefore:prior==='awd',awdAfter:resolved==='awd'};
 });
 const editorialExceptions:any[]=[];
 for(const [id,entry] of Object.entries(snapshot.editorial.entries)){
  if(entry.market!=='japan'||entry.sourceId!=='ajes_japan_feed')continue;
  // Unsupported future identity/specification forms stop compilation before AJ.
  if(entry.id!==id||id!=='ajes-stats-'+entry.sourceOfferId||!['visible','hidden','archived'].includes(entry.status)
   ||Object.keys(entry.specifications??{}).some(key=>!['drive','bodyType','transmission','color'].includes(key)))return null;
  const specs=entry.specifications??{};
  if(entry.status!=='visible'||specs.drive||specs.bodyType)editorialExceptions.push({id,market:entry.market,
   sourceId:entry.sourceId,sourceOfferId:entry.sourceOfferId,status:entry.status,drive:specs.drive??null,bodyType:specs.bodyType??null});
 }
 const aliases=new Map<string,string>();
 for(const raw of catalogBrandCanonicalSamples()){
  if(!/^[\x20-\x7e]+$/.test(raw)||raw.includes('&'))continue;
  const key=raw.toUpperCase().replace(/[^A-Z0-9]/g,''),canonical=modelKey(raw,'X').split(':')[0].toUpperCase();
  if(!/^[A-Z0-9]*$/.test(canonical)||aliases.has(key)&&aliases.get(key)!==canonical)return null;
  aliases.set(key,canonical);
 }
 const yearFrom=JAPAN_MIN_MODEL_YEAR,yearTo=new Date().getUTCFullYear()+1;
 const program=compileJapanAtomicCountV2({registryComplete:true,groupsComplete:true,editorialComplete:true,
  registryPairs:[...pairs.values()],groups,editorialExceptions,
  sourceExcludedMakes:[...new Set([japanMakeSqlExclusion(),motorcycleSqlExclusion()].flatMap(value=>[...value.matchAll(/'([^']+)'/g)].map(match=>match[1])))],
  heavyFamilies:heavyVehicleFamilies,yearFrom,yearTo,annualRulesComplete:true,annualRiskRules:annualRiskRules(index,yearFrom,yearTo),
  brandAliasesComplete:true,brandAliases:[...aliases].map(([key,canonical])=>({key,canonical})),
  sourceSchemaComplete:true,sourceHasBodyType:schema.sourceHasBodyType,sourceHasVehicleCategory:schema.sourceHasVehicleCategory,
  ordinaryWhere:source.sql.slice(whereAt+7),sourceEligibilityMode:'ordinary-where-byte-for-byte',
  sqlTarget:target.sqlTarget,registryLayout:target.registryLayout});
 if(!isCompiledJapanAtomicCountProgram(program))return null;
 const binding=Object.freeze({requestedQueryHash:ajesRequestedCountQueryHash(params),sourceQueryHash:sha(source.sql),queryHash:sha(program.query),
  predicateHash:program.metadata.predicateHash,constantsSha256:program.metadata.constantsSha256,evidenceEpoch:options.evidenceEpoch,
  schemaHash:schema.schemaHash,runtimeSha:options.runtimeSha!,
  indexDigest:index.digest,editorialRevisionSha256:sha(snapshot.editorial.revision)});
 return Object.freeze({program,source,binding,schema:Object.freeze(schema)});
}

/** The only production factory: snapshots and a separately accepted provider
 * profile, never request SQL or a diagnostic claim of function support. */
export function prepareAjesAtomicCountPlan(options:AjesAtomicNativeInputs&{capability:AjesAtomicSqlCapability|null}):AjesAtomicCountPlan|null{
 const capability=options.capability;if(!capabilityValid(capability))return null;
 const compiled=compileAjesAtomicOwnerProgram({...options,target:capability});
 if(!compiled||compiled.program.metadata.encodedSqlParameterBytes>capability.maxEncodedSqlParameterBytes)return null;
 const {program,source}=compiled,index=options.snapshot.calculationIndex;
 const binding=Object.freeze({...compiled.binding,capabilityHash:capability.capabilityHash});
 return bindAjesAtomicCountPlan({binding,queryBytes:program.metadata.queryBytes,encodedSqlParameterBytes:program.metadata.encodedSqlParameterBytes},
  {...source,sql:program.query,atomicCount:{constantsSha256:binding.constantsSha256}},input=>{
   if(!input||input.table!=='stats'||input.drive!=='awd'||Object.keys(input).some(key=>!['table','drive','page','pageSize'].includes(key)))throw new AjesInputError();
   const ordinary=ajesQuery(input,index);
   if(ordinary.kind!=='list'||ordinary.empty||ajesQuery({...input,aggregate:'count'},index).sql!==source.sql)throw new AjesInputError();
   const selected=program.listQuery({page:ordinary.page,pageSize:ordinary.pageSize});
   if(selected.encodedSqlParameterBytes>capability.maxEncodedSqlParameterBytes
    ||new URLSearchParams({sql:selected.candidateCountSql}).toString().length>capability.maxEncodedSqlParameterBytes)throw new AjesInputError();
   return Object.freeze({...ordinary,sql:selected.sql,atomicListCount:Object.freeze({...source,sql:selected.candidateCountSql})});
  });
}
