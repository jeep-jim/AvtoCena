import fs from 'node:fs/promises';
import path from 'node:path';
import {parserSourceRoot} from './parser-source-storage.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {sealGeorgiaHostPackage} from './georgia-complete-source-host-package.mjs';
import {runGeorgiaHostSsh} from './georgia-complete-source-host-ssh.mjs';
import {validateGeorgiaHostCycleLease,GEORGIA_HOST_CYCLE_LEASE_PROTOCOL} from './georgia-complete-source-host-lease.mjs';
import {safeGeorgiaSourceStorageDiagnostic,safeGeorgiaSourceImmutableDiagnostic} from './georgia-source-immutable-write.mjs';
export {GEORGIA_HOST_CYCLE_LEASE_PROTOCOL} from './georgia-complete-source-host-lease.mjs';
import {GEORGIA_HOST_CAPTURE_MS,GEORGIA_HOST_SOURCE_IDS as IDS,validateGeorgiaHostComplete,validateGeorgiaHostAutoPapa,
 GEORGIA_HOST_WORKFLOW,GEORGIA_HOST_CYCLE_PROFILE,GEORGIA_HOST_AUTOPAPA_PROFILE,
 georgiaHostIsAutoPapa,georgiaHostSourceIds,georgiaHostNeed as need,
 georgiaHostSame as same,georgiaHostExact as exact,georgiaHostNatural as natural,georgiaHostDigest as digest,
 georgiaHostProgress,georgiaHostSafeError} from './georgia-complete-source-host-contract.mjs';

const SECRET_ENV=['SSH_PRIVATE_KEY','YC_OBJECT_STORAGE_ACCESS_KEY_ID','YC_OBJECT_STORAGE_SECRET_ACCESS_KEY','GITHUB_TOKEN','GH_TOKEN'];
const clone=value=>structuredClone(value);
function checkedDiagnostics(value){
 const result={};for(const [key,check]of [['storageDiagnostic',safeGeorgiaSourceStorageDiagnostic],['immutableDiagnostic',safeGeorgiaSourceImmutableDiagnostic]]){
  let safe;try{safe=check(Object.getOwnPropertyDescriptor(value,key)?.value);}catch{}
  if(safe)result[key]=safe;
 }
 let cleanup;try{cleanup=Object.getOwnPropertyDescriptor(value,'providerCleanupErrorCode')?.value;}catch{}
 if(typeof cleanup==='string'&&georgiaHostSafeError({message:cleanup})===cleanup)result.providerCleanupErrorCode=cleanup;
 return result;
}
const metric=value=>exact(value,['count','totalMs','maxMs'])&&Object.values(value).every(natural)&&value.maxMs<=value.totalMs;
export function checkedGeorgiaHostTiming(value){
 need(exact(value,['reg','nativeChecks','source','elapsedMs'])&&natural(value.elapsedMs)&&metric(value.nativeChecks)
  &&exact(value.source,IDS)&&IDS.every(id=>metric(value.source[id]))
  &&exact(value.reg,['count','totalMs','byOperation'])&&natural(value.reg.count)&&natural(value.reg.totalMs)
  &&value.reg.byOperation&&typeof value.reg.byOperation==='object'&&!Array.isArray(value.reg.byOperation),'timing');
 const rows=Object.entries(value.reg.byOperation);
 need(rows.every(([key,row])=>['controlsRead','bucketAcl','bucketPolicy','sourcePut','objectAcl','objectBody','leaseAcl','leaseBody'].includes(key)&&metric(row))
  &&rows.reduce((n,[,row])=>n+row.count,0)===value.reg.count&&rows.reduce((n,[,row])=>n+row.totalMs,0)===value.reg.totalMs,'timing');
 return clone(value);
}
function checkedProgress(value,binding,packageSha256){
 need(same(value?.identity,binding.identity)&&value?.packageSha256===packageSha256,'progress_binding');
 need(value.sourceId===undefined||georgiaHostSourceIds(binding).includes(value.sourceId),'progress_source');
 const row=georgiaHostProgress(value);if(value.phase==='georgia_source_verification')row.phase=value.phase;
 need(natural(value.cycleLeaseChecks)&&(binding.job==='cycle'||value.cycleLeaseChecks===0),'progress_lease_checks');
 return {...row,identity:clone(binding.identity),packageSha256,executionMode:'reg-host-worker-v1',cycleLeaseChecks:value.cycleLeaseChecks,
  timing:checkedGeorgiaHostTiming(value.timing)};
}
function checkedResult(value,sealed,nativeChecks){
 const autopapa=georgiaHostIsAutoPapa(sealed.binding),selectedIds=georgiaHostSourceIds(sealed.binding);
 need(value?.version===1&&value.kind===(autopapa?'georgia-host-autopapa-source-result-v1':'georgia-host-complete-source-result-v1')&&same(value.identity,sealed.binding.identity)
  &&value.packageSha256===sealed.packageSha256&&typeof value.passed==='boolean'&&typeof value.completed==='boolean'
  &&typeof value.captureComplete==='boolean'&&typeof value.marketCoverageComplete==='boolean'
  &&['sourceRequests','providerResponses','providerSessions','storageCreateAttempts','cycleLeaseChecks'].every(key=>natural(value[key]))
  &&value.providerSessions<=selectedIds.length&&value.providerResponses<=value.sourceRequests
  &&['marketStateWrites','hostCatalogWrites','priceCalculations','officialFxRequests'].every(key=>value[key]===0)
  &&value.runtimeChanged===false&&value.activated===false,'result');
 const timing=checkedGeorgiaHostTiming(value.timing);
 if(autopapa)need(value.myautoRequests===0&&timing.source[IDS[1]].count===0
  &&['sourceCompleteness','publicationAuthority','withdrawalAuthority','deletionAuthority'].every(key=>value[key]===false),'autopapa_authority');
 need(timing.nativeChecks.count===nativeChecks&&IDS.reduce((n,id)=>n+timing.source[id].count,0)===value.sourceRequests,'result_counters');
 need(sealed.binding.job==='cycle'?value.cycleLeaseChecks<=nativeChecks:value.cycleLeaseChecks===0,'result_lease_checks');
 if(sealed.binding.job!=='cycle')need(!timing.reg.byOperation.leaseAcl&&!timing.reg.byOperation.leaseBody,'source_only_lease_reads');
 const common={sourceRequests:value.sourceRequests,providerResponses:value.providerResponses,providerSessions:value.providerSessions,
  storageCreateAttempts:value.storageCreateAttempts,cycleLeaseChecks:value.cycleLeaseChecks,sshSessions:1,hostCleanupConfirmed:true,timing};
 if(!value.passed){need(value.completed===false&&value.captureComplete===false&&value.marketCoverageComplete===false,'failed_result');
  const error=Error(georgiaHostSafeError({message:value.errorCode})),diagnostics=checkedDiagnostics(value);
  for(const [key,row]of Object.entries(diagnostics))Object.defineProperty(error,key,{value:row,enumerable:true});
  Object.defineProperty(error,'report',{value:{...common,...diagnostics},enumerable:true});throw error;}
 need(value.completed&&value.captureComplete&&value.marketCoverageComplete===!autopapa&&exact(value.capture,['source','inventory']),'complete_result');
 const complete=autopapa?validateGeorgiaHostAutoPapa(value.capture.source,value.capture.inventory,sealed.binding.identity,sealed.binding)
  :validateGeorgiaHostComplete(value.capture.source,value.capture.inventory,sealed.binding.identity);
 need(value.providerSessions===selectedIds.length&&value.sourceRequests>=complete.pageCount&&value.providerResponses===value.sourceRequests
  &&(!autopapa||value.sourceRequests===complete.requestCount)
  &&Object.entries(complete).every(([key,expected])=>same(value[key],expected)),'complete_counters');
 need(sealed.binding.job!=='cycle'||value.cycleLeaseChecks===nativeChecks&&nativeChecks>0
  &&timing.reg.byOperation.leaseAcl?.count>=nativeChecks&&timing.reg.byOperation.leaseBody?.count>=nativeChecks,'complete_lease_checks');
 return {source:clone(value.capture.source),inventory:clone(value.capture.inventory),...common,...complete};
}

/** The compiled callers provide their own actual native invocation guard.
 * The cycle's private pin adds fresh read-only lease checks on the host, while
 * the actual runner retains heartbeat/CAS and its full boundary assertions.
 * The source-only entry has no market lease/state/publication capability.
 * The returned source/inventory are verified projections, never iterators or
 * caller claims. One SSH supervisor owns only the profile's provider children. */
export async function collectGeorgiaCompleteSourceOnHost({root,directory,identity,invocation,profile,privateKey,storageCredentials,cycleLease,
 assertNativeAuthority,onProgress=async()=>{},signal,budgetMs=GEORGIA_HOST_CAPTURE_MS,
 sealPackage=sealGeorgiaHostPackage,runHost=runGeorgiaHostSsh}={}){
 parserSourceRoot('georgia',identity);need(['complete-source','cycle','autopapa-source','autopapa-cycle'].includes(profile)&&typeof assertNativeAuthority==='function'
  &&typeof onProgress==='function'&&exact(storageCredentials,['accessKeyId','secretAccessKey'])
  &&typeof storageCredentials.accessKeyId==='string'&&typeof storageCredentials.secretAccessKey==='string','collector_capability');
 need(same(await assertNativeAuthority(),invocation),'native_invocation');
 const cycle=profile==='cycle'||profile==='autopapa-cycle',autopapa=profile==='autopapa-source'||profile==='autopapa-cycle';
 need(cycle?cycleLease!==undefined:cycleLease===undefined,'cycle_lease_profile');
 // Remove these explicitly supplied storage/SSH/GitHub secret variables while
 // starting the compiler. This is not a claim about every runner environment
 // variable. Existing caller values are restored before the caller resumes.
 const hidden=new Map();for(const key of SECRET_ENV)if(Object.hasOwn(process.env,key)){hidden.set(key,process.env[key]);delete process.env[key];}
 let sealed;
 try{sealed=await sealPackage({root,directory,identity,invocation,profile,assertNativeAuthority});}
 finally{for(const [key,value]of hidden)process.env[key]=value;}
 need(same(sealed?.binding?.identity,identity)&&same(sealed.binding.invocation,invocation)
  &&sealed.binding.workflow===(cycle?GEORGIA_HOST_CYCLE_PROFILE.workflow:
   profile==='autopapa-source'?GEORGIA_HOST_AUTOPAPA_PROFILE.workflow:GEORGIA_HOST_WORKFLOW)
  &&sealed.binding.version===(profile==='autopapa-cycle'?2:1)&&georgiaHostIsAutoPapa(sealed.binding)===autopapa,'sealed_caller');
 const privateLease=validateGeorgiaHostCycleLease(sealed.binding,cycleLease);
 const proof={executionMode:'reg-host-worker-v1',packageSha256:sealed.packageSha256,sourceManifestSha256:sealed.binding.sourceManifestSha256,
  nodeVersion:sealed.binding.nodeVersion,nodeSha256:sealed.binding.files[0].sha256,bundleSha256:sealed.binding.files[1].sha256,
  supervisorSha256:sealed.supervisorSha256,providerProgramSha256:Object.fromEntries(georgiaHostSourceIds(sealed.binding).map((id,index)=>[id,sealed.binding.files[index+2].sha256])),
  ...(privateLease?{cycleLeaseProtocol:GEORGIA_HOST_CYCLE_LEASE_PROTOCOL}:{})};
 need(Object.values(proof).filter(value=>typeof value==='string'&&value.length===64).every(digest),'package_proof');
 await onProgress({phase:'georgia_source_host_start',identity:clone(identity),...proof,sourceRequests:0,sshSessions:0,providerSessions:0});
 const remote=await runHost({root,directory,privateKey,sealed,credentials:storageCredentials,cycleLease:privateLease??undefined,assertNativeAuthority,
  signal,budgetMs,onProgress:value=>onProgress(checkedProgress(value,sealed.binding,sealed.packageSha256))});
 need(remote&&exact(remote.cleanup,['workerExited','descendantsReaped','temporaryDirectoryRemoved'])
  &&Object.values(remote.cleanup).every(value=>value===true)&&natural(remote.nativeChecks),'cleanup_result');
 const result=checkedResult(remote.value,sealed,remote.nativeChecks);
 need(same(await assertNativeAuthority(),invocation),'native_invocation');
 return {...result,...proof,providerRequests:result.sourceRequests,sshSessions:1,providerSessions:georgiaHostSourceIds(sealed.binding).length,
  sourceRoots:georgiaHostIsAutoPapa(sealed.binding)?[result.source.sourceRoot]:[result.source.sourceRoot,...result.source.providerReferences.map(row=>row.sourceRoot)],
  hostCleanupConfirmed:true,nativeIdentityChecks:remote.nativeChecks};
}

/** Keeps the source workflow's original, exact invocation verifier on the
 * runner. Nothing on the host synthesizes GitHub environment or a Git tree. */
async function runGeorgiaSourceOnHost({root,environment=process.env,verifyInvocation,onProgress=async()=>{},
 collect=collectGeorgiaCompleteSourceOnHost,createControls=createParserMarketRegStorage,clock=()=>new Date().toISOString(),autopapa=false}={}){
 need(typeof verifyInvocation==='function','entry_verifier');
 const invocation=verifyInvocation({root,environment}),identity={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,
  revision:invocation.sourceSha};parserSourceRoot('georgia',identity);
 const selectedIds=autopapa?IDS.slice(0,1):IDS;
 const report={version:2,kind:autopapa?'georgia-native-autopapa-provider-source-v2':'georgia-native-complete-source-v2',identity,invocation,minimumYear:2015,executionMode:'reg-host-worker-v1',
  passed:false,completed:false,phase:'owner_controls',captureComplete:false,marketCoverageComplete:false,
  sourceRequests:0,sshSessions:0,providerSessions:0,storageCreateAttempts:0,marketStateWrites:0,hostCatalogWrites:0,
  priceCalculations:0,officialFxRequests:0,runtimeChanged:false,activated:false,startedAt:clock()};
 if(autopapa)Object.assign(report,{market:'georgia',sourceId:IDS[0],myautoRequests:0,sourcePageQuota:null,sourceRowQuota:null,
  sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false,deletionAuthority:false,automaticAdoption:false});
 let directory;
 try{
  const assertNativeAuthority=async()=>{const fresh=verifyInvocation({root,environment});need(same(fresh,invocation),'native_invocation');return fresh;};
  // Preserve the original native entry's owner-off boundary before any SSH
  // session or package work. This startup observation never authorizes a later
  // source GET/write; those still require fresh host controls individually.
  const controls=createControls({market:'georgia',environment});await controls.assertPrivateBucket();
  const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
   import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
  let ownerFailure;
  const boundaryOwner=async()=>{if(ownerFailure)throw ownerFailure;
   try{const current=validateCollectionControls(await controls.readControls());need(selectedIds.every(id=>collectionEnabled(current,id)),'owner_disabled');}
   catch(error){ownerFailure=error;throw ownerFailure;}};
  await boundaryOwner();
  await assertNativeAuthority();report.phase='source_host_setup';
  const runnerTemp=await fs.realpath(environment.RUNNER_TEMP);directory=await fs.mkdtemp(path.join(runnerTemp,'georgia-source-host-'));
  const result=await collect({root,directory,identity,invocation,profile:autopapa?'autopapa-source':'complete-source',privateKey:environment.SSH_PRIVATE_KEY,
   storageCredentials:{accessKeyId:environment.YC_OBJECT_STORAGE_ACCESS_KEY_ID,secretAccessKey:environment.YC_OBJECT_STORAGE_SECRET_ACCESS_KEY},
   assertNativeAuthority,onProgress:async value=>{
    for(const key of ['sourceRequests','providerSessions','sshSessions'])if(natural(value?.[key]))report[key]=Math.max(report[key],value[key]);
    if(value?.phase==='georgia_source_progress'){report.phase='source_collection';report.sshSessions=1;}
    if(value?.phase==='georgia_source_verification'){report.phase='source_verification';report.sshSessions=1;}
    if(value?.phase==='georgia_source_host_start')for(const key of ['packageSha256','sourceManifestSha256','nodeVersion','nodeSha256',
     'bundleSha256','supervisorSha256','providerProgramSha256'])report[key]=clone(value[key]);
    await onProgress(value);
   }});
  need(result.executionMode==='reg-host-worker-v1'&&result.sshSessions===1&&result.providerSessions===selectedIds.length&&result.hostCleanupConfirmed===true,'entry_result');
  const complete=autopapa?validateGeorgiaHostAutoPapa(result.source,result.inventory,identity):validateGeorgiaHostComplete(result.source,result.inventory,identity);
  for(const key of ['sourceRequests','sshSessions','providerSessions','storageCreateAttempts','timing','hostCleanupConfirmed'])report[key]=clone(result[key]);
  await boundaryOwner();await assertNativeAuthority();
  if(autopapa)report.reuse=georgiaAutoPapaReuseObservation(complete.sourceObservedAt,clock());
  Object.assign(report,complete,{passed:true,completed:true,phase:'complete',captureComplete:true,marketCoverageComplete:!autopapa});
  for(const key of ['sourceRequests','sshSessions','providerSessions','storageCreateAttempts','timing','packageSha256','sourceManifestSha256',
   'nodeVersion','nodeSha256','bundleSha256','supervisorSha256','providerProgramSha256','hostCleanupConfirmed','nativeIdentityChecks'])
   report[key]=clone(result[key]);
 }catch(error){report.errorCode=georgiaHostSafeError(error);
  for(const key of ['sourceRequests','providerSessions','sshSessions','storageCreateAttempts'])if(natural(error?.report?.[key]))report[key]=Math.max(report[key],error.report[key]);
  if(error?.report?.hostCleanupConfirmed===true)report.hostCleanupConfirmed=true;
  Object.assign(report,checkedDiagnostics(error?.report),checkedDiagnostics(error));
  if(error?.report?.timing)try{report.timing=checkedGeorgiaHostTiming(error.report.timing);}catch{}
 }finally{if(directory)await fs.rm(directory,{recursive:true,force:true}).catch(()=>{});report.finishedAt=clock();}
 return report;
}

export const runGeorgiaCompleteSourceOnHost=args=>runGeorgiaSourceOnHost({...args,autopapa:false});
export const runGeorgiaAutoPapaSourceOnHost=args=>runGeorgiaSourceOnHost({...args,autopapa:true});

export function georgiaAutoPapaReuseObservation(sourceObservedAt,evaluatedAt){
 const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
 need(iso(sourceObservedAt)&&iso(evaluatedAt)&&sourceObservedAt<=evaluatedAt,'autopapa_reuse_clock');
 const ageMs=Date.parse(evaluatedAt)-Date.parse(sourceObservedAt),limitMs=48*60*60*1000;
 return {status:'provider_archive_only',automaticAdoption:false,fullMarketPreparationAllowed:false,requiresCompleteMyAuto:true,
  maximumProviderAgeHours:48,evaluatedAt,ageMs,reuseAgeLimitAt:new Date(Date.parse(sourceObservedAt)+limitMs).toISOString(),
  withinAgeWindow:ageMs<limitMs,requiresSeparateNativeReview:true};
}
