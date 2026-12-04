import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createKoreaRegStorage} from './korea-reg-storage.mjs';
import {safeKoreaStorageDiagnostic} from './korea-immutable-write.mjs';
import {assertKoreaCollectionEnabled} from './korea-source-adapter.mjs';
import {koreaSourceRoot} from './korea-contract.mjs';
import {restoreKoreaCompleteSource} from './korea-source-reuse.mjs';
import {openKoreaSourceDisk} from './korea-source-disk.mjs';
import {openKoreaSavedSource} from './korea-intake.mjs';
import {auditKoreaSavedSourcePrices,validateKoreaPriceAuditReference,koreaPriceAuditHash,
  KOREA_PRICE_AUDIT_MARKER,KOREA_PRICE_AUDIT_OPERATION,KOREA_PRICE_AUDIT_WORKFLOW} from './korea-source-price-audit.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const REPORT='catalog-next-korea-source-price-audit-report.json';
const need=(value,code)=>{if(!value)throw Error('korea_price_audit_'+code);};
const log=value=>process.stdout.write(JSON.stringify(value)+'\n');

export function verifyKoreaPriceAuditInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_WORKFLOW_REF===KOREA_PRICE_AUDIT_WORKFLOW&&environment.GITHUB_JOB==='audit'
    &&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:KOREA_PRICE_AUDIT_MARKER,operation:KOREA_PRICE_AUDIT_OPERATION});
}

export async function readKoreaPriceAuditPlan(root=ROOT){
  const raw=await fs.readFile(path.join(root,'.github/operations/catalog-next/korea-serving-plan.json'));
  const plan=JSON.parse(raw),reference=validateKoreaPriceAuditReference(plan.bootstrapSourceArchive);
  need(plan.version===1&&plan.market==='korea'&&plan.minimumYear===2015,'plan');
  return {reference,planSha256:koreaPriceAuditHash(raw)};
}

/** The only network capability accepts GET of bucket privacy, collection owner
 * controls and the explicitly pinned source's packed objects. No list, state,
 * lease, provider, host or mutation URL is reachable through this transport. */
export function createKoreaPriceAuditReadOnlyStorage({reference,environment=process.env,fetcher=fetch,
  deadlineAt,clock=Date.now}={}){
  reference=validateKoreaPriceAuditReference(reference);
  need(typeof fetcher==='function'&&typeof clock==='function'&&Number.isSafeInteger(deadlineAt),'transport');
  const bucket='/avtocena-staging-8120751',prefix=bucket+'/migration-staging/full-20261011/';
  const source=prefix+koreaSourceRoot(reference.identity),controls=prefix+'catalog/operations/collection-controls-v1.json';
  const reads={bucketPrivacyGets:0,ownerControlsGets:0,sourceGets:0};
  let controlsDeadline=deadlineAt,readingControls=false;
  const readonlyFetch=async(input,options)=>{
    const url=new URL(input),query=[...url.searchParams],name=decodeURIComponent(url.pathname);
    const remaining=Math.min(deadlineAt,name===controls?controlsDeadline:deadlineAt)-clock();
    need(remaining>0,'deadline');
    need(url.origin==='https://s3.regru.cloud'&&!url.username&&!url.password&&!url.hash
      &&options?.method==='GET'&&options.body===undefined&&options.redirect==='error','request_scope');
    const empty=query.length===0,acl=query.length===1&&query[0][0]==='acl'&&query[0][1]==='';
    const policy=query.length===1&&query[0][0]==='policy'&&query[0][1]==='';
    if(name===bucket&&(acl||policy))reads.bucketPrivacyGets++;
    else if(name===controls&&empty)reads.ownerControlsGets++;
    else if(name.startsWith(source)&&(empty||acl)
      &&/^(?:PACKED_COMPLETE\.json|packed\/(?:0|[1-9]\d*)\.(?:bin|gz))$/.test(name.slice(source.length)))reads.sourceGets++;
    else throw Error('korea_price_audit_request_scope');
    return fetcher(input,{...options,signal:AbortSignal.any([options.signal,AbortSignal.timeout(remaining)])});
  };
  const storage=createKoreaRegStorage({environment,fetcher:readonlyFetch,clock});
  const readControls=async({deadlineAt:requested=deadlineAt}={})=>{
    need(!readingControls&&Number.isSafeInteger(requested),'controls_read');
    readingControls=true;controlsDeadline=Math.min(deadlineAt,requested);
    try{return await storage.readControls();}finally{controlsDeadline=deadlineAt;readingControls=false;}
  };
  return Object.freeze({assertPrivateBucket:storage.assertPrivateBucket,readControls,
    source:Object.freeze({read:storage.source.read}),reads:()=>({...reads})});
}

/** One extra outer read for the observed exhausted source GET timeout only.
 * The REG adapter keeps its original three transport attempts and 60s request
 * bound. Both outer reads and renewed owner authorization share this fixed cap. */
export function createKoreaPriceAuditRetryingReader({reference,source,assertAuthority,deadlineAt,
  clock=Date.now,onRetry=async()=>{}}={}){
  reference=validateKoreaPriceAuditReference(reference);
  need(typeof source?.read==='function'&&typeof assertAuthority==='function'&&typeof clock==='function'
    &&typeof onRetry==='function'&&Number.isSafeInteger(deadlineAt),'read_capabilities');
  const prefix=koreaSourceRoot(reference.identity);
  return Object.freeze({async read(key,{deadlineAt:requested=deadlineAt}={}){
    need(typeof key==='string'&&key.startsWith(prefix)
      &&/^(?:PACKED_COMPLETE\.json|packed\/(?:0|[1-9]\d*)\.(?:bin|gz))$/.test(key.slice(prefix.length)),'read_scope');
    need(Number.isSafeInteger(requested),'deadline');
    const fixedDeadline=Math.min(deadlineAt,requested,clock()+120000);
    for(let attempt=1;attempt<=2;attempt++){
      need(clock()<fixedDeadline,'deadline');
      try{return await source.read(key,{deadlineAt:fixedDeadline});}
      catch(error){
        const d=error?.storageDiagnostic;
        const retry=['korea_storage_transport','korea_storage_incomplete'].includes(error?.message)
          &&d?.method==='GET'&&d.area==='source'&&d.attempts===3&&d.transportCode==='TIMEOUT'&&d.httpStatus===undefined;
        if(attempt!==1||!retry||clock()>=fixedDeadline)throw error;
        need(await assertAuthority({deadlineAt:fixedDeadline})===true,'authority');
        need(clock()<fixedDeadline,'deadline');
        await onRetry({phase:'korea_source_price_audit_read_retry',logicalAttempt:2,reason:'exhausted_source_get_timeout'});
      }
    }
  }});
}

export async function runKoreaSourcePriceAudit({root=ROOT,environment=process.env,fetcher=fetch,
  clock=Date.now,onProgress=log}={}){
  const report={version:1,kind:'korea-source-price-audit-v1',readOnly:true,completed:false,
    providerRequests:0,hostRequests:0,storageWrites:0,stateReads:0,stateWrites:0,leaseAcquired:false};
  let temporary,storage,phase='invocation';
  try{
    const invocation=verifyKoreaPriceAuditInvocation({root,environment});
    report.invocation={...invocation,runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT};
    phase='plan';const {reference,planSha256}=await readKoreaPriceAuditPlan(root);
    report.planSha256=planSha256;report.sourceReference=reference;
    const policyBytes=await fs.readFile(path.join(root,'data/catalog/refresh-policy-v1.json'));
    const policy=JSON.parse(policyBytes),deadlineAt=clock()+45*60000;
    report.readAuthority={kind:'exact_native_invocation_and_fresh_owner_controls',checks:0,
      policySha256:koreaPriceAuditHash(policyBytes)};
    storage=createKoreaPriceAuditReadOnlyStorage({reference,environment,fetcher,clock,deadlineAt});
    phase='bucket_privacy';await storage.assertPrivateBucket();report.bucketPrivacyVerified=true;
    const authority=async({deadlineAt:requested=deadlineAt}={})=>{
      const until=Math.min(deadlineAt,requested);need(Number.isSafeInteger(until)&&clock()<until,'deadline');
      const current=verifyKoreaPriceAuditInvocation({root,environment});
      need(JSON.stringify(current)===JSON.stringify(invocation),'invocation_changed');
      const controls=await storage.readControls({deadlineAt:until});assertKoreaCollectionEnabled(controls,policy);
      report.readAuthority.checks++;report.readAuthority.controlsSha256=koreaPriceAuditHash(JSON.stringify(controls));
      need(clock()<until,'deadline');
      if(phase==='restore'&&report.readAuthority.checks%16===0)
        await onProgress({phase:'korea_source_price_audit_restoring',immutableReadChecks:report.readAuthority.checks});
      return true;
    };
    phase='owner_controls';await authority();
    const runnerTemp=await fs.realpath(environment.RUNNER_TEMP);
    temporary=await fs.mkdtemp(path.join(runnerTemp,'korea-source-price-audit-'));
    report.sourceReadRecovery={retries:0,maxLogicalAttempts:2,perReadBudgetMs:120000};
    const sourceReader=createKoreaPriceAuditRetryingReader({reference,source:storage.source,assertAuthority:authority,deadlineAt,clock,
      onRetry:async event=>{report.sourceReadRecovery.retries++;await onProgress({...event,retries:report.sourceReadRecovery.retries});}});
    phase='restore';
    const restored=await restoreKoreaCompleteSource({reference,storage:sourceReader,
      outputDirectory:path.join(temporary,'source'),assertAuthority:authority,deadlineAt,
      clock:()=>new Date(clock()).toISOString()});
    phase='local_validation';
    const opened=await openKoreaSourceDisk({filename:restored.local.filename,expectedSha256:restored.local.sha256});
    const source=await openKoreaSavedSource({identity:reference.identity,storage:opened.storage,now:()=>new Date(clock()).toISOString()});
    phase='counting';
    const metrics=await auditKoreaSavedSourcePrices({source,reference,assertAuthority:authority,deadlineAt,clock,onProgress});
    phase='final_read_authority';await storage.assertPrivateBucket();await authority();
    report.sourceInputSha256=restored.local.sha256;report.metrics=metrics;
    report.metricsSha256=koreaPriceAuditHash(JSON.stringify(metrics));
    report.completed=true;report.status='complete';report.checkedAt=new Date(clock()).toISOString();
  }catch(error){
    report.status='failed';report.failedPhase=phase;
    report.errorCode=/^(?:korea_price_audit|korea_source_reuse|korea_source|korea_storage|readonly_invocation)_[a-z0-9_:-]{1,150}$/.test(error?.message??'')
      ?error.message:'korea_price_audit_failed';
    const diagnostic=safeKoreaStorageDiagnostic(error?.storageDiagnostic);if(diagnostic)report.storageDiagnostic=diagnostic;
  }finally{
    if(storage)report.storageReads=storage.reads();
    if(temporary)await fs.rm(temporary,{recursive:true,force:true});
  }
  return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv[2]==='--verify'){
    const invocation=verifyKoreaPriceAuditInvocation(),plan=await readKoreaPriceAuditPlan();
    log({kind:'korea-source-price-audit-invocation-v1',verified:true,...invocation,planSha256:plan.planSha256});
  }else{
    need(process.argv[2]==='--audit','mode');
    const report=await runKoreaSourcePriceAudit(),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');
    await fs.writeFile(REPORT,bytes,{flag:'wx',mode:0o600});
    await fs.writeFile(REPORT+'.sha256',koreaPriceAuditHash(bytes)+'  '+REPORT+'\n',{flag:'wx',mode:0o600});
    log(report);if(!report.completed)process.exitCode=1;
  }
}
