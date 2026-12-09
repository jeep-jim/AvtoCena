import 'server-only';
import {createHash} from 'node:crypto';
import {compileAjesAtomicOwnerProgram,type AjesAtomicNativeInputs} from './ajes-atomic-query';
import {AjesAtomicCountInvalid,AJES_ATOMIC_COUNT_FRESH_MS} from './ajes-atomic-count-proof';
import {AJES_ATOMIC_COUNT_COLUMNS,AJES_ATOMIC_WITNESS_COLUMNS,AJES_ATOMIC_WITNESS_QUERY_SHA256,
 isAjesAtomicDiagnosticObservation} from './ajes-atomic-diagnostic-protocol';
import {bindAjesAtomicDiagnosticPlan,isConsumedAjesAtomicDiagnosticPlan,type AjesAtomicDiagnosticPlan} from './ajes-atomic-diagnostic-plan';
import {publicAjesReadReceipt} from './ajes-read-receipt';

const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
const hash=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const WITNESS_SQL="select count(*) s,count(case when d=1 then 1 end) m,count(case when d is null then 1 end) u,min(sha2(j,256)) h,min(hex(from_base64(replace(replace('-_8=','-','+'),'_','/')))) b,min(json_unquote(json_extract('{\"0\":{\"A.B\":7}}',concat('$.\"',0,'\".',json_quote('A.B'))))) q,min(length(j)) l,min(hex(concat_ws('','A',null,'B'))) c,min(locate(',GE9,',',GE8,GE9,')) lm,min(locate(',GE7,',',GE8,GE9,')) lz,min(case when 'DBA-GE9' regexp '^[A-Z0-9]{1,3}-' then substr('DBA-GE9',locate('-','DBA-GE9')+1) else 'DBA-GE9' end) ps,min(case when 'LONG-GE9' regexp '^[A-Z0-9]{1,3}-' then substr('LONG-GE9',locate('-','LONG-GE9')+1) else 'LONG-GE9' end) pk,count(distinct case when i is not null then binary i end) di from (select case when n='' then null when regexp_replace(n,'[^A-Z0-9]','') regexp json_unquote(json_extract(j,'$.r')) then 1 else 0 end d,i,j from (select upper(trim(ifnull(v,''))) n,i,j from (select ' a-wd ' v,'A' i union all select 'fwd','a' union all select null,null)s cross join (select convert(uncompress(from_base64(replace(replace('DQAAAHjaq1YqUrJSinMMd1FRqgUAGUADiw==','-','+'),'_','/'))) using utf8mb4) j)p)n)t";
export const AJES_ATOMIC_DIAGNOSTIC_PROFILE=Object.freeze({version:1,kind:'japan-owner-awd-atomic-diagnostic-v1',
 market:'japan',city:'Новокузнецк',drive:'awd',table:'stats',sqlTarget:'compressed-json',registryLayout:'make-dictionary-locate',
 maxEncodedSqlParameterBytes:32768,statementCount:1,physicalTableReferences:2,listingRowsReturned:0,
 productionCapabilityActivated:false,witnessQuerySha256:AJES_ATOMIC_WITNESS_QUERY_SHA256} as const);

type Inputs=Pick<AjesAtomicNativeInputs,'snapshot'|'sourceFields'|'runtimeSha'|'evidenceEpoch'>&{sourceReviewSha256:string};
/** One fixed owner query, not a route for arbitrary SQL or a claim of accepted
 * provider capability. Both the actual nine-column decision and independent
 * thirteen-column witnesses are evaluated by one statement and one response.
 * The outer stats reference is a SQL strategy, not a proved AJ requirement. */
export function prepareAjesAtomicDiagnosticPlan(options:Inputs){
 if(!hash(options?.sourceReviewSha256)||sha(WITNESS_SQL)!==AJES_ATOMIC_WITNESS_QUERY_SHA256)
  return Object.freeze({plan:null,metadata:null,reason:'scope_unavailable' as const});
 let compiled:ReturnType<typeof compileAjesAtomicOwnerProgram>;
 try{compiled=compileAjesAtomicOwnerProgram({...options,params:{market:'japan',city:'Новокузнецк',drive:'awd'},
  query:{table:'stats',drive:'awd'},target:AJES_ATOMIC_DIAGNOSTIC_PROFILE});}
 catch{return Object.freeze({plan:null,metadata:null,reason:'compiler_failed' as const});}
 if(!compiled)return Object.freeze({plan:null,metadata:null,reason:'scope_unavailable' as const});
 const {program,source,schema}=compiled;
 const projection=[...AJES_ATOMIC_COUNT_COLUMNS.map(key=>`a.${key} ${key}`),
  ...AJES_ATOMIC_WITNESS_COLUMNS.map(key=>`w.${key} w${key}`)].join(',');
 const sql=`select ${projection} from stats z right join (${program.query}) a on 1=0 cross join (${WITNESS_SQL}) w`;
 const binding=Object.freeze({...compiled.binding,countQueryHash:compiled.binding.queryHash,queryHash:sha(sql),
  sourceReviewSha256:options.sourceReviewSha256,witnessQueryHash:AJES_ATOMIC_WITNESS_QUERY_SHA256});
 const queryBytes=Buffer.byteLength(sql),encodedSqlParameterBytes=new URLSearchParams({sql}).toString().length;
 const metadata=Object.freeze({...binding,queryBytes,encodedSqlParameterBytes,
  countQueryBytes:program.metadata.queryBytes,countEncodedSqlParameterBytes:program.metadata.encodedSqlParameterBytes,
  requestLineForApiPathConstant:37+encodedSqlParameterBytes,physicalTableReferences:2,statementCount:1,listingRowsReturned:0,
  schemaFieldCount:schema.fields.length,sourceSchemaGuardMode:schema.guardMode,
  schemaCaseEvidence:schema.caseEvidence,schemaContractSha256:schema.contractSha256,
  schemaNativeAdmissionObserved:schema.nativeAdmissionObserved,
  sourceBodyTypeMode:program.metadata.sourceBodyTypeMode,sourceVehicleCategoryMode:program.metadata.sourceVehicleCategoryMode,
  annualBodyKeys:program.metadata.annualBodyKeys,annualMassKeys:program.metadata.annualMassKeys,
  annualPickupKeys:program.metadata.annualPickupKeys,registryMakes:program.metadata.registryMakes});
 // Preserve true size/hash metadata on refusal, before quota or fetch. No
 // branch/rule is deleted to fit the request budget.
 if(encodedSqlParameterBytes>AJES_ATOMIC_DIAGNOSTIC_PROFILE.maxEncodedSqlParameterBytes)
  return Object.freeze({plan:null,metadata,reason:'query_limit' as const});
 const plan=bindAjesAtomicDiagnosticPlan({kind:'japan-atomic-diagnostic-plan-v1',diagnosticOnly:true,binding,
  queryBytes,encodedSqlParameterBytes},
  {...source,sql,atomicCount:{constantsSha256:binding.constantsSha256},atomicDiagnostic:true});
 return Object.freeze({plan,metadata,reason:null});
}

/** The adapter must compute epochAfter from the actual after-read snapshots.
 * A valid scalar response is still unknown if any independent witness fails,
 * any decision is uncovered, or source identities are not unique. No ordinary
 * production capability/proof object is manufactured from this diagnostic. */
export function completeAjesAtomicDiagnosticObservation(plan:AjesAtomicDiagnosticPlan,observation:unknown,
 epochAfter:string,now=Date.now()){
 const fail=()=>{throw new AjesAtomicCountInvalid();};
 if(!isConsumedAjesAtomicDiagnosticPlan(plan)||epochAfter!==plan.binding.evidenceEpoch
  ||!isAjesAtomicDiagnosticObservation(observation,plan.binding.constantsSha256))return fail();
 const value=observation as any,receipt=publicAjesReadReceipt(value.sourceReceipt);
 const age=now-Date.parse(value.observedAt??'');
 if(value.stale!==false||!Array.isArray(value.items)||value.items.length!==0||value.received!==1||value.rejected!==0
  ||value.page!==1||value.pageSize!==1||!Number.isFinite(age)||age<0||age>=AJES_ATOMIC_COUNT_FRESH_MS
  ||!receipt||receipt.queryHash!==plan.binding.queryHash||receipt.table!=='stats'||receipt.kind!=='count'
  ||receipt.page!==1||receipt.pageSize!==1||receipt.stage!=='supplier'
  ||receipt.supplierAttempted!==true||receipt.observedAt!==value.observedAt||!['fresh','partial'].includes(receipt.outcome))return fail();
 const row=value.atomicCount,witnesses=value.atomicWitnesses;
 if(witnesses.passed&&(value.partial===true||receipt.outcome!=='fresh'))return fail();
 const status=!witnesses.passed?'witness_failed':row.uncoveredTotal>0?'uncovered'
  :row.validIdTotal!==row.distinctIdTotal?'identity_unproven':'exact';
 return Object.freeze({version:1,kind:'japan-atomic-count-diagnostic-evidence-v1',diagnosticOnly:true,
  productionCapabilityActivated:false,statementCount:1,queryHash:plan.binding.queryHash,
  predicateHash:plan.binding.predicateHash,evidenceEpoch:epochAfter,sourceObservedAt:value.observedAt,
  status,countEstablished:status==='exact',admittedTotal:status==='exact'?row.matchedTotal:null,
  atomicCount:row,atomicWitnesses:witnesses});
}
