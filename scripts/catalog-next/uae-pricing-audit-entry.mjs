import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync,spawn} from 'node:child_process';
import {isDeepStrictEqual} from 'node:util';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createUaeRegStorage} from './uae-reg-storage.mjs';
import {createUaeState,UAE_STATE_KEYS} from './uae-state.mjs';
import {restorePrivateUaeGeneration} from './uae-private-generation.mjs';
import {restoreUaeCompleteSource} from './uae-source-reuse.mjs';
import {checkedUaeSourceArchiveReceipt} from './uae-source-archive.mjs';
import {uaeSourceRoot} from './uae-contract.mjs';
import {safeUaeStorageDiagnostic} from './uae-immutable-write.mjs';
import {auditNeed,auditHash,auditDigest,UAE_AUDIT_PIN,UAE_AUDIT_FILES,UAE_AUDIT_MARKER,UAE_AUDIT_OPERATION,
  UAE_AUDIT_WORKFLOW,UAE_AUDIT_IDENTITY,UAE_AUDIT_SOURCE_REFERENCE,UAE_AUDIT_GENERATION_ROOT,
  validateUaeAuditIntent,selectedGenerationKeys} from './uae-pricing-audit.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const REPORT='catalog-next-uae-pricing-audit-report.json';
const log=value=>process.stdout.write(JSON.stringify(value)+'\n');
/** Bound imports, parsing and computation too, then wait for close before any
 * temporary input cleanup. A stuck TERM handler receives KILL after five seconds. */
export function runUaeAuditChild({args,options,deadlineAt,clock=Date.now,spawnImpl=spawn,killGraceMs=5000}={}){
  const remaining=deadlineAt-clock();auditNeed(Number.isSafeInteger(remaining)&&remaining>0,'deadline');
  return new Promise((resolve,reject)=>{
    let expired=false,forceTimer,settled=false;
    const child=spawnImpl(process.execPath,args,options);
    const timer=setTimeout(()=>{expired=true;child.kill('SIGTERM');
      forceTimer=setTimeout(()=>child.kill('SIGKILL'),killGraceMs);},remaining);
    const finish=(error,code)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(forceTimer);
      if(error)reject(Error('uae_pricing_audit_worker_start'));
      else if(expired)reject(Error('uae_pricing_audit_worker_deadline'));
      else resolve(code);
    };
    child.once('error',error=>finish(error));child.once('close',code=>finish(null,code));
  });
}
export function verifyUaePricingAuditInvocation({root=ROOT,environment=process.env}={}){
  auditNeed(environment.GITHUB_WORKFLOW_REF===UAE_AUDIT_WORKFLOW&&environment.GITHUB_JOB==='audit'
    &&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:UAE_AUDIT_MARKER,operation:UAE_AUDIT_OPERATION});
}
export function verifyUaeAuditRuntime(runtimeRoot){
  auditNeed(path.isAbsolute(runtimeRoot),'runtime_root');
  const git=args=>{try{return execFileSync('git',['--no-optional-locks','-c','core.fsmonitor=false',...args],
    {cwd:runtimeRoot,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:65536}).trim();}catch{auditNeed(false,'runtime_source');}};
  auditNeed(git(['rev-parse','HEAD'])===UAE_AUDIT_PIN.runtimeSha&&git(['rev-parse','HEAD^{tree}'])===UAE_AUDIT_PIN.runtimeTree,'runtime_pin');
  git(['diff','--quiet','--no-ext-diff','--no-textconv','HEAD','--']);return true;
}

/** Transport denies every mutation/list/host/provider URL before fetch. Exact
 * generation and source part keys are enabled only after receipt verification. */
export function createUaePricingAuditTransport({environment=process.env,fetcher=fetch,deadlineAt,clock=Date.now}={}){
  auditNeed(typeof fetcher==='function'&&Number.isSafeInteger(deadlineAt),'transport');
  const bucket='/avtocena-staging-8120751',prefix=bucket+'/migration-staging/full-20261011/';
  const sourceRoot=uaeSourceRoot(UAE_AUDIT_IDENTITY),sourceComplete=sourceRoot+'PACKED_COMPLETE.json';
  const generationComplete=UAE_AUDIT_GENERATION_ROOT+'complete.json';
  const allowed=new Set([UAE_STATE_KEYS.intent,generationComplete,sourceComplete]);
  const reads={bucketPrivacyGets:0,intentGets:0,generationGets:0,sourceGets:0};
  const guardedFetch=async(input,options)=>{
    const url=new URL(input),query=[...url.searchParams],name=decodeURIComponent(url.pathname),remaining=deadlineAt-clock();
    auditNeed(remaining>0,'deadline');
    auditNeed(url.origin==='https://s3.regru.cloud'&&!url.username&&!url.password&&!url.hash
      &&options?.method==='GET'&&options.body===undefined&&options.redirect==='error','request_scope');
    const empty=query.length===0,acl=query.length===1&&query[0][0]==='acl'&&query[0][1]==='';
    const policy=query.length===1&&query[0][0]==='policy'&&query[0][1]==='';
    if(name===bucket&&(acl||policy))reads.bucketPrivacyGets++;
    else{
      auditNeed(name.startsWith(prefix)&&(empty||acl),'request_scope');const key=name.slice(prefix.length);
      auditNeed(allowed.has(key),'request_scope');
      if(key===UAE_STATE_KEYS.intent)reads.intentGets++;
      else if(key.startsWith(sourceRoot))reads.sourceGets++;
      else reads.generationGets++;
    }
    return fetcher(input,{...options,signal:AbortSignal.any([options.signal,AbortSignal.timeout(remaining)].filter(Boolean))});
  };
  const storage=createUaeRegStorage({environment,fetcher:guardedFetch,clock});
  const read=(key)=>storage.read(key,{deadlineAt});
  return Object.freeze({assertPrivateBucket:storage.assertPrivateBucket,read,
    write:async()=>{throw Error('uae_pricing_audit_write_forbidden');},
    authorizeGeneration(bytes,candidate){const checked=selectedGenerationKeys(bytes,candidate);for(const key of checked.keys)allowed.add(key);return checked.receipt;},
    authorizeSource(bytes,expectedSourceReceiptSha256){
      auditNeed(auditHash(bytes)===UAE_AUDIT_PIN.archiveReceiptSha256,'archive_receipt_hash');
      const receipt=checkedUaeSourceArchiveReceipt(JSON.parse(bytes),{identity:UAE_AUDIT_IDENTITY,expectedSourceReceiptSha256});
      auditNeed(receipt.parts.length===14,'source_parts');for(const part of receipt.parts)allowed.add(part.key);return receipt;
    },
    getBinary:async key=>{const value=await read(key);auditNeed(value.found,'immutable_missing');return {data:value.data};},
    source:Object.freeze({read:async key=>(await read(key)).data}),reads:()=>({...reads})});
}

export async function validateUaeAuditSnapshots(paths,candidate){
  const bodies=Object.fromEntries(await Promise.all(UAE_AUDIT_FILES.filter(n=>n!=='DISPOSITIONS.ndjson')
    .map(async name=>[name,await fs.readFile(paths[name])])));
  const values=Object.fromEntries(Object.entries(bodies).map(([n,b])=>[n,JSON.parse(b)]));
  const manifest=values['GENERATION.json'],source=values['SOURCE.json'],context=values['RUNTIME_CONTEXT.json'],fx=values['FX_RECEIPT.json'];
  auditNeed(auditHash(bodies['GENERATION.json'])===UAE_AUDIT_PIN.manifestSha256
    &&manifest.generationId===UAE_AUDIT_PIN.generationId&&manifest.pricingRuntimeSha===UAE_AUDIT_PIN.runtimeSha
    &&manifest.market==='uae'&&manifest.minimumYear===null&&manifest.rows===UAE_AUDIT_PIN.rows
    &&manifest.sourceRows===UAE_AUDIT_PIN.sourceRows&&manifest.prepared===true&&manifest.published===false,'manifest');
  auditNeed(isDeepStrictEqual(source.identity,UAE_AUDIT_IDENTITY)&&source.receiptSha256===candidate.sourceReceiptSha256
    &&source.complete.pages===UAE_AUDIT_PIN.pages&&source.complete.count===UAE_AUDIT_PIN.sourceRows
    &&source.complete.completedAt===candidate.sourceObservedAt
    &&manifest.source.receiptSha256===source.receiptSha256,'source_descriptor');
  auditNeed(context.receiptSha256===auditDigest(context.receipt)&&context.receiptSha256===manifest.contextReceiptSha256
    &&context.receipt.runtimeSha===UAE_AUDIT_PIN.runtimeSha&&context.receipt.kind==='uae-verified-pricing-context-v1'
    &&fx.receiptSha256===auditDigest(fx.receipt)&&fx.receiptSha256===manifest.pricingReceiptSha256,'snapshot_receipts');
  const pairs={'encyclopedia.json':'data/knowledge/encyclopedia/calculation-v1.json',
    'editorial.json':'data/catalog-editorial/current.json','uae-market.json':'data/markets/markets.json',
    'exchange-rates.json':'data/fees/exchange-rates.json'};
  for(const [name,file] of Object.entries(pairs)){
    const entry=context.receipt.files.find(x=>x.file===file);
    auditNeed(entry&&entry.sha256===auditHash(bodies[name])&&entry.bytes===bodies[name].length,'context_file');
  }
  const index=values['encyclopedia.json'];auditNeed(index.digest===context.receipt.encyclopedia.digest
    &&index.digest===auditDigest(index.models)&&auditHash(bodies['encyclopedia.json'])===context.receipt.encyclopedia.indexSha256,'encyclopedia');
  const reconciliation=values['RECONCILIATION.json'];auditNeed(isDeepStrictEqual(reconciliation,manifest.reconciliation),'reconciliation_snapshot');
  return {source,reconciliation,proof:{manifestVerified:true,sourceDescriptorVerified:true,contextFilesVerified:true,
    encyclopediaDigestVerified:true,fxReceiptVerified:true,sourceObservedAt:manifest.sourceObservedAt,pricingAsOf:manifest.pricingAsOf}};
}

export async function runUaePricingAudit({root=ROOT,environment=process.env,fetcher=fetch,clock=Date.now}={}){
  const report={version:1,kind:'uae-first-prepared-pricing-audit-v1',readOnly:true,completed:false,
    generationId:UAE_AUDIT_PIN.generationId,manifestSha256:UAE_AUDIT_PIN.manifestSha256,runtimeSha:UAE_AUDIT_PIN.runtimeSha,
    providerRequests:0,hostRequests:0,publicRequests:0,storageWrites:0,stateWrites:0,leaseReads:0,leaseWrites:0,
    pricesRecalculated:false,sqliteFilesRead:0,activated:false};
  let temporary,transport,phase='invocation';
  try{
    const invocation=verifyUaePricingAuditInvocation({root,environment});report.invocation=invocation;
    const runtimeRoot=await fs.realpath(environment.UAE_AUDIT_RUNTIME_ROOT);verifyUaeAuditRuntime(runtimeRoot);
    const deadlineAt=clock()+45*60000;
    phase='bucket_privacy';transport=createUaePricingAuditTransport({environment,fetcher,deadlineAt,clock});
    auditNeed((await transport.assertPrivateBucket())?.verified===true,'privacy');
    const state=createUaeState({storage:transport});phase='intent';
    const initial=await state.read('intent'),candidate=validateUaeAuditIntent(initial);
    const authority=async()=>{
      auditNeed(clock()<deadlineAt,'deadline');const current=await state.read('intent');validateUaeAuditIntent(current);
      auditNeed(current.etag===initial.etag&&current.sha256===initial.sha256,'intent_changed');return true;
    };
    const base=await fs.realpath(environment.RUNNER_TEMP);temporary=await fs.mkdtemp(path.join(base,'uae-pricing-audit-'));
    phase='generation_receipt';const receipt=await transport.read(UAE_AUDIT_GENERATION_ROOT+'complete.json');
    auditNeed(receipt.found,'generation_missing');transport.authorizeGeneration(receipt.data,candidate);
    phase='generation_restore';
    const restored=await restorePrivateUaeGeneration({storage:transport,owner:UAE_AUDIT_PIN.owner,
      expectedReceiptSha256:candidate.receiptSha256,outputDirectory:path.join(temporary,'generation'),names:UAE_AUDIT_FILES});
    phase='snapshot_validation';const snapshots=await validateUaeAuditSnapshots(restored.paths,candidate);report.snapshotProof=snapshots.proof;
    phase='source_receipt';const archive=await transport.read(uaeSourceRoot(UAE_AUDIT_IDENTITY)+'PACKED_COMPLETE.json');
    auditNeed(archive.found,'source_archive_missing');transport.authorizeSource(archive.data,candidate.sourceReceiptSha256);
    phase='source_restore';const source=await restoreUaeCompleteSource({reference:UAE_AUDIT_SOURCE_REFERENCE,
      storage:transport.source,outputDirectory:path.join(temporary,'source'),assertAuthority:authority,deadlineAt,
      clock:()=>new Date(clock()).toISOString()});
    auditNeed(source.sourceReceiptSha256===candidate.sourceReceiptSha256,'source_receipt_binding');
    phase='local_worker';await authority();verifyUaeAuditRuntime(runtimeRoot);
    const config={version:1,runtimeRoot,runtimeSha:UAE_AUDIT_PIN.runtimeSha,generationDirectory:path.join(temporary,'generation'),
      sourceInput:source.local.filename,sourceInputSha256:source.local.sha256,deadlineAt};
    const filename=path.join(temporary,'audit-input.json');await fs.writeFile(filename,JSON.stringify(config),{flag:'wx',mode:0o600});
    const status=await runUaeAuditChild({deadlineAt,clock,args:['--import',pathToFileURL(path.join(root,'node_modules/tsx/dist/loader.mjs')).href,
        path.join(root,'scripts/catalog-next/uae-pricing-audit-worker.mjs'),filename],
      options:{cwd:temporary,env:{PATH:environment.PATH,NODE_ENV:'production',JSON_STORAGE_DRIVER:'local',TZ:'Asia/Krasnoyarsk'},stdio:['ignore','ignore','ignore']}});
    const result=JSON.parse(await fs.readFile(path.join(temporary,'audit-worker-result.json')));
    if(result.completed!==true&&/^uae_pricing_audit_[a-z_]{1,100}$/.test(result.errorCode??''))throw Error(result.errorCode);
    auditNeed(status===0&&result.completed===true,'worker_failed');report.metrics=result.metrics;
    phase='final_binding';await authority();verifyUaeAuditRuntime(runtimeRoot);
    auditNeed(isDeepStrictEqual(verifyUaePricingAuditInvocation({root,environment}),invocation),'invocation_changed');
    auditNeed((await transport.assertPrivateBucket())?.verified===true,'privacy');
    report.immutableInputsVerified=true;report.intentUnchanged=true;report.completed=true;
    report.status='complete_read_only_diagnostic';report.metricsSha256=auditDigest(report.metrics);
  }catch(error){
    report.status='failed';report.failedPhase=phase;
    report.errorCode=/^(?:uae_pricing_audit|uae_source_reuse|uae_source|uae_generation|uae_state|uae_storage|readonly_invocation)_[a-z0-9_:-]{1,150}$/.test(error?.message??'')
      ?error.message:'uae_pricing_audit_failed';
    const diagnostic=safeUaeStorageDiagnostic(error?.storageDiagnostic);if(diagnostic)report.storageDiagnostic=diagnostic;
  }finally{
    if(transport)report.storageReads=transport.reads();
    if(temporary)await fs.rm(temporary,{recursive:true,force:true});
    report.finishedAt=new Date(clock()).toISOString();
  }
  return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv[2]==='--verify')log({kind:'uae-pricing-audit-invocation-v1',verified:true,...verifyUaePricingAuditInvocation()});
  else{
    auditNeed(process.argv[2]==='--audit','mode');const report=await runUaePricingAudit(),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');
    await fs.writeFile(REPORT,bytes,{flag:'wx',mode:0o600});
    await fs.writeFile(REPORT+'.sha256',auditHash(bytes)+'  '+REPORT+'\n',{flag:'wx',mode:0o600});
    log(report);if(!report.completed)process.exitCode=1;
  }
}
