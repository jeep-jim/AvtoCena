import * as recoveryNational from './catalog-recovery-scope.mjs';
import * as firstResults from './japan-first-results-scope.mjs';
// Closed diagnostic schema. Neither partial counts nor resource observations
// grant authority or replace the candidate/public functional acceptance.
import {createHash} from 'node:crypto';
import {japanNationalBindingReady as lifecycleBindingReady,JAPAN_NATIONAL_RUNTIME as LIFECYCLE_RUNTIME} from './japan-lifecycle-scope.mjs';
const POLICY='japan-private-candidate-count-v1',RUNTIME='c8781a790678f8fe0483fb57acf5b34833fcc793';
const keys=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...k].sort().join(',');
const need=(v)=>{if(!v)throw Error('china_japan_candidate_diagnostic');};
const integer=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const date=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v));
const STATES=['R','S','D','Z','T','t','X','I','P'];
const WAITS=['running','io_wait','page_wait','writeback','rpc','nfs','cifs','fuse','futex','poll','other','unavailable'];
const CALLS=['running','no_syscall','read','write','sync','metadata','open','wait','poll','network','other','unavailable'];
const FS=['block_fs','network_fs','overlay','fuse','tmpfs','other','unknown','not_applicable','unavailable'];
const FILES=['china','korea','europe','uae','green','georgia'].flatMap(m=>[m+'_query',m+'_details'])
  .concat(['calculation','unknown','not_applicable','unavailable']);
const STEPS=['start_combined','read_combined','list_combined','start_base','read_base','list_base','seal','switch'];
const CODES=new Set(`phase step order deadline call_deadline changed lane route http_scope peer_missing peer_invalid peer_not_public
  http_response http_socket http_size http_deadline json ssr_attributes ssr_html ssr_catalog ssr_failure ssr_evidence
  count_envelope pending count current_count list_count list classification list_membership cursor base_complete receipts receipt receipt_time
  navigation tail seal proof_shape proof_binding proof_time proof_count proof_ssr proof_list proof_navigation proof_totals`
  .split(/\s+/).filter(Boolean).map(c=>'china_host_japan_candidate_'+c).concat(['china_host_operation_failed',
    'china_host_candidate_changed','china_host_retained_changed','china_host_ingress_changed','china_host_health_identity',
    'china_host_http_response','china_host_terminated','china_host_disconnected']));
export function checkedJapanCandidateProc(value){
  const common=['version','kind','state','elapsedMs','procReads','procBytes'];
  need(value?.version===1&&value.kind==='japan-private-count-proc-v1'&&['read','unavailable'].includes(value.state)
    &&integer(value.elapsedMs,2000)&&integer(value.procReads,512)&&integer(value.procBytes,262144));
  if(value.state==='unavailable'){need(keys(value,common));return structuredClone(value);}
  need(keys(value,[...common,'atomic','leaders','threads','diagnosedThreads','uninspectedWaiters','waitCategories',
    'syscallKinds','filesystemKinds','fileLabels','observations'])&&value.atomic===false
    &&integer(value.diagnosedThreads,8)&&integer(value.uninspectedWaiters,64));
  for(const [field,max] of [['leaders',8],['threads',64]]){
    const row=value[field];need(keys(row,['observed','states'])&&integer(row.observed,max)&&row.observed>=1&&keys(row.states,STATES)
      &&Object.values(row.states).every(n=>integer(n,max))&&Object.values(row.states).reduce((a,b)=>a+b,0)===row.observed);
  }
  need(value.threads.observed>=value.leaders.observed&&value.diagnosedThreads<=value.threads.observed
    &&value.uninspectedWaiters===value.threads.states.D+value.threads.states.S-value.diagnosedThreads
    &&Array.isArray(value.observations)&&value.observations.length===value.diagnosedThreads);
  for(const row of value.observations)need(keys(row,['state','waitCategory','syscallKind','filesystemKind','fileLabel'])
    &&['D','S'].includes(row.state)&&WAITS.includes(row.waitCategory)&&CALLS.includes(row.syscallKind)
    &&FS.includes(row.filesystemKind)&&FILES.includes(row.fileLabel));
  for(const [field,enums,observation] of [['waitCategories',WAITS,'waitCategory'],['syscallKinds',CALLS,'syscallKind'],
    ['filesystemKinds',FS,'filesystemKind'],['fileLabels',FILES,'fileLabel']]){
    need(keys(value[field],enums)&&enums.every(name=>integer(value[field][name],8)
      &&value[field][name]===value.observations.filter(row=>row[observation]===name).length));
  }
  return structuredClone(value);
}

export function checkedJapanCandidateObservation(value,plan){
  const names=['version','kind','policy','runtimeSha','controllerSha','imageId','nonceSha256','candidateSha256',
    'step','observedAt','elapsedMs','ingressSwitched','samples'];
  need(keys(value,names)&&value.kind==='japan-candidate-observation-v1'&&date(value.observedAt));
  // Reuse only the closed shape/binding checker; this transient value is never
  // emitted, persisted, or represented as a real failure observation.
  const {observedAt,...fields}=value;
  checkedJapanCandidateFailure({...fields,kind:'japan-candidate-failure-v1',failedAt:observedAt,
    errorCode:'china_host_operation_failed'},plan);
  return structuredClone(value);
}

export function japanCandidateFailureFromObservation(value,plan,error){
  const observation=checkedJapanCandidateObservation(value,plan);
  const code=error?.message;
  return {version:1,kind:'japan-candidate-controller-failure-v1',failedAt:new Date().toISOString(),
    errorCode:['china_japan_candidate_deadline','china_japan_candidate_poll_limit'].includes(code)
      ?code:'china_japan_candidate_controller_stopped',observation};
}

export function checkedJapanCandidateFailure(value,plan){
  need(keys(value,['version','kind','policy','runtimeSha','controllerSha','imageId','nonceSha256','candidateSha256',
    'step','failedAt','elapsedMs','errorCode','ingressSwitched','samples'])&&value.version===1
    &&value.kind==='japan-candidate-failure-v1'&&value.policy===POLICY
    &&(value.runtimeSha===RUNTIME||value.runtimeSha===recoveryNational.JAPAN_NATIONAL_RUNTIME&&recoveryNational.japanNationalBindingReady()||value.runtimeSha===firstResults.JAPAN_NATIONAL_RUNTIME&&firstResults.japanNationalBindingReady()||value.runtimeSha===LIFECYCLE_RUNTIME&&lifecycleBindingReady())
    &&typeof value.controllerSha==='string'&&/^[a-f0-9]{40}$/.test(value.controllerSha)
    &&typeof value.imageId==='string'&&/^sha256:[a-f0-9]{64}$/.test(value.imageId)
    &&digest(value.nonceSha256)&&(value.candidateSha256===null||digest(value.candidateSha256))
    &&STEPS.includes(value.step)&&date(value.failedAt)&&integer(value.elapsedMs,1202000)
    &&CODES.has(value.errorCode)&&value.ingressSwitched===false&&Array.isArray(value.samples)&&value.samples.length<=9);
  for(const sample of value.samples){
    need(keys(sample,['phase','checkedAt','elapsedMs','state','observation'])&&['before','pending','failed'].includes(sample.phase)
      &&date(sample.checkedAt)&&Date.parse(sample.checkedAt)<=Date.parse(value.failedAt)
      &&integer(sample.elapsedMs,1202000)&&sample.elapsedMs<=value.elapsedMs
      &&['read','unavailable'].includes(sample.state));
    if(sample.observation===null)need(sample.state==='unavailable');
    else need(checkedJapanCandidateProc(sample.observation).state===sample.state);
  }
  if(plan)need(value.runtimeSha===plan.runtimeSha&&value.controllerSha===plan.controllerSha&&value.imageId===plan.imageId
    &&value.nonceSha256===createHash('sha256').update(plan.nonce).digest('hex')&&plan.japanCandidateWarmupPolicy===POLICY);
  need(Buffer.byteLength(JSON.stringify(value))<=32*1024);
  return structuredClone(value);
}
