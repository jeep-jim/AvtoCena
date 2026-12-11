import {createHash} from 'node:crypto';
import {publicAjesReadReceipt} from '../native/apps/web/lib/catalog/ajes-read-receipt';
import type {AjesAdmissionSnapshot} from '../native/apps/web/lib/catalog/ajes-admission';
import type {CurrencyRateSnapshot} from '../native/apps/web/lib/catalog/rates';
import {compileJapanDriveGroupedPrototype,JAPAN_GROUP_SCHEMA_SHA256} from './grouped-count-prototype';
import {evaluateJapanGroupedCount} from './grouped-count-evaluator';
import {groupedCompilerStructure,type GroupedCompilerDiagnostic} from './compiler-diagnostic';
import type {GroupedCompilerRefusal} from './grouped-count-prototype';

const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const GROUP_OBSERVATION_SELECTION=Object.freeze({market:'japan',drive:'awd',city:'Новокузнецк'});
export const GROUP_OBSERVATION_REQUEST_HASH=digest(GROUP_OBSERVATION_SELECTION);
const phases=new Set(['binding','unsupported_filter','group_cap','response_bytes','aggregate_shape','aggregate_integer','aggregate_overflow',
 'cohort_key','cohort_dimensions','cohort_encoding','identity_or_finish','editorial_identity','group_key_prefix','rollup_missing','rollup_shape','rollup_incomplete','currency']);
const providerReasons=new Set(['client_ip_missing','not_configured','configuration_unavailable','quota_busy','quota_invalid','quota_exhausted',
 'visitor_restricted','invalid_response','connect_timeout','request_timeout','query_too_large','response_too_large','empty_response','request_failed','source_disabled']);

/** One fixed business selection, no caller SQL/table/URL, no automatic retry.
 * The separately sealed host supplies native credentials, actual sshd peer,
 * installed-runtime lock, unchanged native quota and bounded storage guards.
 * This core cannot establish that outer boundary merely by being imported. */
function readDiagnosticAggregateWeight(rows:unknown):number {
 if(!Array.isArray(rows)||rows.length!==1||!rows[0]||typeof rows[0]!=='object'||Array.isArray(rows[0]))throw Error('group_count_aggregate_shape');
 const keys=Object.keys(rows[0]);
 if(keys.length!==1||!['count(*)','count','tag0','total'].includes(keys[0].toLowerCase().replace(/\s/g,'')))throw Error('group_count_aggregate_shape');
 const raw=rows[0][keys[0]];
 if(!(typeof raw==='number'||typeof raw==='string'&&/^\d+$/.test(raw)))throw Error('group_count_aggregate_integer');
 const value=typeof raw==='number'?raw:Number(raw);
 if(!Number.isSafeInteger(value)||value<0||Object.is(value,-0))throw Error('group_count_aggregate_integer');
 return value;
}

export function createSingleGroupedObservation(){
 let attempted=false;
 return async function observe(input:{
  runtimeSha:string;localEpoch:string;sourceFields:readonly string[];snapshot:AjesAdmissionSnapshot;visitorIp:string;
  client:{readGroupedCount:(plan:NonNullable<ReturnType<typeof compileJapanDriveGroupedPrototype>>,peer:string)=>Promise<any>};
  rate:(sourcePrice:number)=>Promise<CurrencyRateSnapshot|null>;assertCurrent:()=>Promise<void>;
 }){
  const startedAt=new Date().toISOString();
  const report={version:1,kind:'japan-drive-group-count-observation-v1',runtimeSha:input.runtimeSha,startedAt,finishedAt:startedAt,
   completed:false,passed:false,status:'refused',reason:null as string|null,phase:'prepare',
   compilerDiagnostic:null as GroupedCompilerDiagnostic|null,
   query:null as {sha256:string;bytes:number;encodedBytes:number}|null,exactTotal:null as number|null,
   sourceTotal:null as number|null,diagnosticAggregateWeight:null as number|null,groupRows:null as number|null,unknownGroups:null as number|null,
   unknownWeight:null as number|null,knownWeight:null as number|null,observedAt:null as string|null,
   sourceReceipt:null as ReturnType<typeof publicAjesReadReceipt>|null,
   sourceRowsExported:0,sourceCacheWrites:0,applicationWrites:0,productionCapabilityActivated:false};
  try{
   if(attempted){report.reason='already_attempted';return report;}attempted=true;
   if(!/^[a-f0-9]{40}$/.test(input.runtimeSha)||!/^[a-f0-9]{64}$/.test(input.localEpoch))throw Error('group_count_binding');
   const structure=groupedCompilerStructure(input.snapshot);
   let refusal:GroupedCompilerRefusal|undefined;
   const plan=compileJapanDriveGroupedPrototype({table:'stats',drive:'awd'},input.snapshot,{
    localEpoch:input.localEpoch,requestedQueryHash:GROUP_OBSERVATION_REQUEST_HASH,sourceFields:input.sourceFields,schemaContractSha256:JAPAN_GROUP_SCHEMA_SHA256,
   },value=>{refusal=value;});
   if(plan)report.compilerDiagnostic={version:1,code:'ready',guard:0,structure};
   else if(refusal)report.compilerDiagnostic={version:1,code:refusal.code,guard:refusal.guard,structure};
   if(!plan){report.reason=refusal?'compiler_'+refusal.code:'compiler_unavailable';return report;}
   report.query={sha256:plan.proof.queryHash,bytes:Buffer.byteLength(plan.sql),encodedBytes:Buffer.byteLength(new URLSearchParams({sql:plan.sql}).toString())};
   if(report.query.encodedBytes>256*1024){report.reason='query_too_large';return report;}
   await input.assertCurrent();report.phase='native_read';
   const result=await input.client.readGroupedCount(plan,input.visitorIp);
   const receipt=publicAjesReadReceipt(result?.sourceReceipt);report.sourceReceipt=receipt??null;
   if(!receipt||receipt.queryHash!==plan.proof.queryHash||receipt.table!=='stats'||receipt.kind!=='count'
    ||receipt.page!==1||receipt.pageSize!==500||receipt.outcome!=='fresh'||receipt.supplierAttempted!==true
    ||receipt.observedAt!==result.observedAt)throw Error('group_count_binding');
   report.observedAt=result.observedAt;
   report.groupRows=Array.isArray(result.driveGroups)?result.driveGroups.length:null;
   report.phase='cohort_validation';
   if(['japan-drive-unknown-weight-diagnostic-v1','japan-drive-unknown-weight-diagnostic-v2'].includes(plan.proof.predicateVersion)){
    const age=Date.now()-Date.parse(result.observedAt);
    if(result.stale!==false||Boolean(result.partial)||!Number.isFinite(age)||age<0||age>=30*60*1000)throw Error('group_count_binding');
    const weight=readDiagnosticAggregateWeight(result.driveGroups);
    await input.assertCurrent();
    report.diagnosticAggregateWeight=weight;
    // This is the unresolved partition's weight, never an admitted AWD total.
    throw Error('group_count_aggregate_shape');
   }
   if(['japan-drive-priv-group-diagnostic-v1','japan-drive-expression-diagnostic-v1','japan-drive-expression-no-rollup-diagnostic-v1','japan-drive-if-binary-ordinal-diagnostic-v1','japan-drive-priv-extrema-diagnostic-v1','japan-drive-priv-binary-extrema-diagnostic-v1','japan-drive-priv-literal-extrema-diagnostic-v1','japan-drive-priv-hex-extrema-diagnostic-v1','japan-drive-priv-hex-projection-diagnostic-v1','japan-drive-priv-hex-wrapped-extrema-diagnostic-v1','japan-drive-where-case-normalization-diagnostic-v1','japan-drive-where-case-hex-group-diagnostic-v1'].includes(plan.proof.predicateVersion))throw Error('group_count_aggregate_shape');
   const counted=await evaluateJapanGroupedCount(plan,{rows:result.driveGroups,queryHash:receipt.queryHash,
    observedAt:result.observedAt,stale:result.stale,partial:Boolean(result.partial) as false},{
    snapshot:input.snapshot,localEpoch:input.localEpoch,params:GROUP_OBSERVATION_SELECTION,rate:input.rate,assertCurrent:input.assertCurrent,
   });
   report.completed=true;report.passed=true;report.status='exact';report.reason=null;report.phase='complete';
   report.exactTotal=counted.total;report.sourceTotal=counted.sourceTotal;
   report.unknownGroups=counted.unknownGroups;report.unknownWeight=counted.unknownWeight;report.knownWeight=counted.knownWeight;
   return report;
  }catch(error:any){
   const raw=typeof error?.message==='string'&&error.message.startsWith('group_count_')?error.message.slice(12):'';
   const provider=typeof error?.reason==='string'?error.reason:'';
   report.reason=phases.has(raw)?raw:providerReasons.has(provider)?provider:/^http_[1-5][0-9]{2}$/.test(provider)?'provider_http':'operation_failed';
   const receipt=publicAjesReadReceipt(error?.sourceReceipt);if(receipt)report.sourceReceipt=receipt;
   return report;
  }finally{report.finishedAt=new Date().toISOString();}
 };
}
