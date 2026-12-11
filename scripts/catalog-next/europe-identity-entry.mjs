import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {isDeepStrictEqual as equal} from 'node:util';
import {DatabaseSync} from 'node:sqlite';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createEuropeLeaseManager,hostSession,installGeneration} from './europe-cycle-entry.mjs';
import {createEuropeRegStorage} from './europe-reg-storage.mjs';
import {createPrivateEuropeGenerationStorage} from './europe-private-storage.mjs';
import {restorePrivateEuropeGeneration,savePrivateEuropeGeneration} from './europe-private-generation.mjs';
import {createEuropeCollectionGuard} from './europe-collection-guard.mjs';
import {enqueueEuropeRetention} from './europe-retention.mjs';
import {europeRefreshDecision} from './europe-cadence.mjs';
import {readEuropePlans} from './europe-prepare.mjs';
import {isManagementPreparationRuntime} from './management-preparation-runtime.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const PLAN='.github/operations/catalog-next/europe-identity-plan.json';
const TARGET='541b3819536348dc6d16b1c7';
const need=(v,code)=>{if(!v)throw Error('europe_identity_'+code);};
const safe=error=>/^europe_[a-z0-9_]{1,120}$/.test(error?.message??'')?error.message:'europe_identity_failed';
const hash=value=>createHash('sha256').update(value).digest('hex');
const pair=ref=>ref&&({generationId:ref.generationId,manifestSha256:ref.manifestSha256});
const log=value=>process.stdout.write(JSON.stringify(value)+'\n');

export function verifyIdentityInvocation(root,env){
  need(env.GITHUB_WORKFLOW_REF==='jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-identity.yml@refs/heads/main'
    &&env.GITHUB_JOB==='identity'&&env.GITHUB_EVENT_NAME==='push','workflow');
  return verifyReadonlyInvocation({root,env,markerPath:'.github/market-runs/catalog-next-europe-identity.json',
    operation:'reproject-europe-vehicle-identity'});
}

async function approvedPlan(root){
  const plan=JSON.parse(await fs.readFile(path.join(root,PLAN)));
  const {servingCodePlan,plan:historical}=await readEuropePlans(root);
  need(plan.version===1&&plan.kind==='europe-identity-activation-v1'&&plan.market==='europe'
    &&isManagementPreparationRuntime(plan.runtimeSha)&&historical.runtimeSha===plan.parent.runtimeSha
    &&['runtimeSha','runtimeTree','retainedRuntime'].every(key=>plan[key]===servingCodePlan[key])
    &&/^[a-f0-9]{40}$/.test(plan.runtimeSha),'reviewed_plan');
  return plan;
}

export function verifyIdentityCheckout(directory,plan){
  const git=args=>execFileSync('git',['--no-optional-locks','--no-replace-objects','-c','core.fsmonitor=false',...args],
    {cwd:directory,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  need(git(['rev-parse','HEAD'])===plan.runtimeSha&&git(['rev-parse','HEAD^{tree}'])===plan.runtimeTree,'checkout');
  const parents=git(['cat-file','commit',plan.runtimeSha]).split('\n\n',1)[0].split('\n').filter(line=>line.startsWith('parent '));
  need(equal(parents,['parent '+plan.retainedRuntime]),'direct_parent');
  git(['diff','--no-ext-diff','--no-textconv','--quiet','HEAD','--']);
  need(!git(['ls-files','--others','--exclude-standard']),'untracked_source');
}

export async function identityRuntime(directory){
  const load=name=>import(pathToFileURL(path.join(directory,'scripts/catalog-next',name+'.mjs')).href);
  const [{reprojectEuropeIdentity},{openEuropeQueryIndex},{openEuropeQuerySemantics}]=await Promise.all([
    load('europe-identity-reprojection'),load('europe-query-index'),load('europe-query-semantics')]);
  return {reprojectEuropeIdentity,openEuropeQueryIndex,openEuropeQuerySemantics};
}

function targetRow(directory){
  const db=new DatabaseSync(path.join(directory,'details.sqlite'),{readOnly:true,allowExtension:false});
  try{
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    const row=db.prepare('SELECT full_json,full_sha256 FROM offers WHERE id=?').get(TARGET);
    need(row&&hash(row.full_json)===row.full_sha256,'target_checksum');
    const offer=JSON.parse(row.full_json);
    need(offer.id===TARGET&&offer.sourceOfferId==='60564485047520'&&offer.sourceId==='mobile_de_open'
      &&offer.market==='europe'&&offer.sourceTitle==='Other Fiat 500X 1.3 MJet Telecamera'
      &&offer.year===2023&&offer.engineCc===1248&&offer.mileageKm===99000&&offer.powerHp===95,'target_evidence');
    return {offer,sha256:row.full_sha256};
  }finally{db.close();}
}

async function verifyTarget(runtime,directory,manifest,original){
  const {offer,sha256}=targetRow(directory);
  need(offer.make==='Fiat'&&offer.model==='500X'&&equal({...offer,make:original.make,model:original.model},original),
    'target_identity');
  const semantics=runtime.openEuropeQuerySemantics(JSON.parse(await fs.readFile(path.join(directory,'FILTER_SEMANTICS.json'))),
    manifest.filterSemanticsSha256);
  const index=await runtime.openEuropeQueryIndex({filename:path.join(directory,'query.sqlite'),manifest:manifest.queryIndex});
  try{
    const params=semantics.compileRequest({market:'europe',city:'Владивосток',make:'Fiat',model:'500X',yearFrom:2023,
      yearTo:2023,mileageFrom:99000,mileageTo:99000,engineFrom:1248,engineTo:1248,pageSize:48});
    const row=index.query(params).items.find(item=>item.id===TARGET),facets=index.facets(params);
    need(row?.detailLocator?.sha256===sha256&&row.projection.make===offer.make&&row.projection.model===offer.model
      &&index.get(TARGET,params.cityKey)?.queryRub===row.queryRub&&row.queryRub>0
      &&facets.models.some(item=>item.make==='Fiat'&&item.model==='500X'&&item.count>0)
      &&index.query({countOnly:true}).total===manifest.rows,'target_filters');
  }finally{index.close();}
}

function exactParent(accepted,intent,plan){
  const current=accepted?.value?.current;
  need(current&&/^[a-f0-9]{64}$/.test(current.receiptSha256??'')
    &&equal(current,{...plan.parent,receiptSha256:current.receiptSha256}),'parent_changed');
  need(intent.value?.status==='committed'&&intent.value.acceptedSha256===accepted.sha256
    &&intent.value.nonce===accepted.value.publicationNonce&&equal(intent.value.candidate,current),'prior_intent');
  return current;
}

// Read ONLY the private generation, including all its context bytes. This
// requires neither a source download nor the source archive, engine or rates.
async function prepare({storage,plan,current,owner,temporary,runtime,assertAuthority,onProgress}){
  const archive=createPrivateEuropeGenerationStorage({owner:current.owner,storage});
  const raw=(await archive.getBinary(archive.root+'/complete.json')).data;
  need(hash(raw)===current.receiptSha256,'archive_checksum');
  const receipt=JSON.parse(raw),binding=receipt.binding;
  need(equal(receipt.owner,current.owner)&&receipt.files.length===plan.archiveFiles&&receipt.totalBytes===plan.archiveBytes
    &&binding.generationId===current.generationId&&binding.generationManifestSha256===current.manifestSha256
    &&binding.runtimeSha===current.runtimeSha,'archive_binding');
  const space=await fs.statfs(temporary);
  need(space.bsize*space.bavail>2*receipt.totalBytes+Math.min(receipt.totalBytes,1024**3),'runner_space');
  const directory=path.join(temporary,'accepted'),outputDirectory=path.join(temporary,'candidate');
  const restored=await restorePrivateEuropeGeneration({storage:archive,owner:receipt.owner,expectedReceiptSha256:current.receiptSha256,
    outputDirectory:directory,names:receipt.files.map(file=>file.name),onProgress:async value=>{await assertAuthority();onProgress(value);}});
  const parent=JSON.parse(await fs.readFile(restored.paths['GENERATION.json']));
  const source=parent.source.identity;
  need(parent.generationId===current.generationId&&parent.rows===plan.rows&&parent.source.sourceRoot===current.sourceRoot
    &&current.sourceRoot==='catalog/market-rebuild/v1/europe/runs/'+source.runId+'/'+source.attempt+'/source/'
    &&parent.queryIndex.binding.sourceRunId===source.runId&&parent.queryIndex.binding.sourceAttempt===source.attempt
    &&parent.queryIndex.binding.sourceReceiptSha256===current.sourceReceiptSha256
    &&parent.source.receiptSha256===current.sourceReceiptSha256&&parent.pricingRuntimeSha===current.runtimeSha
    &&parent.sourceObservedAt===current.sourceObservedAt&&parent.pricingAsOf===current.pricingAsOf,'archive_lineage');
  const original=targetRow(directory).offer;
  need(original.make==='Other'&&original.model==='Other','target_already_changed');
  const generationId='gen_europe_'+owner.runId+'_'+owner.attempt;
  const {manifest,manifestSha256,repair}=await runtime.reprojectEuropeIdentity({directory,expectedManifestSha256:current.manifestSha256,
    outputDirectory,generationId,assertAuthority,onProgress});
  need(manifest.generationId===generationId&&manifest.rows===parent.rows&&repair.parentGenerationId===current.generationId
    &&repair.parentManifestSha256===current.manifestSha256&&repair.recoveredRows>0
    &&repair.recoveredRows+repair.unchangedRows===parent.rows&&repair.providerRequests===0&&repair.fxRequests===0
    &&repair.priceCalculations===0&&manifest.queryIndex.frozenPricesSha256===parent.queryIndex.frozenPricesSha256
    &&['source','sourceRows','sourceObservedAt','pricingAsOf','pricingRuntimeSha','pricingReceiptSha256','calculationVersion',
      'contextReceiptSha256','cityKeys'].every(key=>equal(manifest[key],parent[key])),'repair_lineage');
  await verifyTarget(runtime,outputDirectory,manifest,original);
  await assertAuthority();
  const paths={...restored.paths};
  for(const name of [...Object.values(manifest.files).map(file=>file.name),'query.sqlite','GENERATION.json'])
    paths[name]=path.join(outputDirectory,name);
  const saved=await savePrivateEuropeGeneration({storage:createPrivateEuropeGenerationStorage({owner,storage}),owner,files:paths,
    binding:{...binding,generationId,generationManifestSha256:manifestSha256},assertAuthority,onProgress,
    deadlineAt:new Date(Date.now()+3*3600000).toISOString()});
  for(const file of saved.receipt.files){
    const expected=file.name==='GENERATION.json'?manifestSha256:file.name==='query.sqlite'?manifest.queryIndex.file.sha256:
      Object.values(manifest.files).find(item=>item.name===file.name)?.sha256??receipt.files.find(item=>item.name===file.name)?.sha256;
    need(file.sha256===expected,'private_readback');
  }
  return {paths,repair,reference:{...current,owner,generationId,manifestSha256,receiptSha256:saved.receiptSha256}};
}

function verified(value,runtimeSha,reference,nonce,rows){
  need(value?.kind==='europe-data-verification-v1'&&value.market==='europe'&&value.verified===true
    &&value.runtimeSha===runtimeSha&&value.nonce===nonce&&equal(pair(value),pair(reference))&&value.total===rows
    &&/^[a-f0-9]{64}$/.test(value.pointerSha256??''),'served_generation');
  return value;
}

// All external capabilities come from the guarded entry below. Tests exercise
// this same transition with real state/archives and a local host boundary.
export async function activateEuropeIdentity({plan,owner,runtime,storage,runnerTemp,policy,openSession,onProgress=()=>{}}){
  const report={version:1,kind:'europe-identity-activation-report-v1',market:'europe',runtimeSha:plan.runtimeSha,
    completed:false,published:false,leaseReleased:false,status:'starting',parent:pair(plan.parent)};
  const temporary=await fs.mkdtemp(path.join(runnerTemp,'europe-identity-'));
  let manager,session,accepted,intent,candidate,pointerPublished=false,committed=false;
  try{
    need((await storage.assertPrivateBucket())?.verified===true,'private_storage');
    manager=await createEuropeLeaseManager({storage,owner});
    const {state,lease,run}=manager;
    const {assertEnabled}=createEuropeCollectionGuard({assertAuthority:manager.assertAuthority,
      readControls:()=>storage.readControls(),policy});
    await assertEnabled(true);
    [accepted,intent]=await Promise.all([state.read('accepted'),state.read('intent')]);
    const current=exactParent(accepted,intent,plan);
    const priorRequest={runtimeSha:plan.runtimeSha,generation:pair(current),nonce:accepted.value.publicationNonce};
    const verifyPrior=async()=>verified(await session.call('verify_reference',priorRequest),
      plan.runtimeSha,current,priorRequest.nonce,plan.rows);
    session=await openSession(temporary);
    const prior=await verifyPrior();
    await session.close();session=null;
    const preserved=await enqueueEuropeRetention({state:manager.retentionState,lease,storage,intent,accepted});
    need(preserved.completed===true,'prior_witness');
    const {paths,repair,reference}=await prepare({storage,plan,current,owner,temporary,runtime,assertAuthority:assertEnabled,onProgress});
    Object.assign(report,pair(reference),{repair,rows:plan.rows,targetVerified:true,pricingRuntimeSha:reference.runtimeSha,
      sourceObservedAt:reference.sourceObservedAt,pricingAsOf:reference.pricingAsOf,
      nextDueAt:europeRefreshDecision({accepted:{current:reference}}).dueAt});
    const stillCurrent=async observedIntent=>{
      await assertEnabled(true);
      const [now,latest]=await Promise.all([state.read('accepted'),state.read('intent')]);
      need(now.sha256===accepted.sha256&&now.etag===accepted.etag
        &&latest.sha256===observedIntent.sha256&&latest.etag===observedIntent.etag,'publication_changed');
    };
    session=await openSession(temporary);
    need((await verifyPrior()).pointerSha256===prior.pointerSha256,'host_changed');
    await stillCurrent(intent);
    const nonce=randomBytes(16).toString('hex');
    intent=await run(()=>state.reserve({lease,previousAccepted:accepted,candidate:reference,nonce}));
    candidate=reference;
    // Observe both authorities immediately before the atomic host swap; the
    // installer independently checks pointer hash, runtime and uploaded bytes.
    const fenced={upload:session.upload.bind(session),async call(method,params){
      if(method==='publish')await stillCurrent(intent);
      const result=await session.call(method,params);
      if(method==='observe')need(result.pointerSha256===prior.pointerSha256&&result.runtimeSha===plan.runtimeSha,'host_changed');
      return result;
    }};
    const published=await installGeneration({session:fenced,reference,paths,previous:accepted.value,plan,nonce,bootstrap:false,
      assertAuthority:assertEnabled,onProgress});
    pointerPublished=true;
    const verification=verified(await session.call('verify'),plan.runtimeSha,reference,nonce,plan.rows);
    need(verification.pointerSha256===published.pointerSha256,'pointer_verification');
    await stillCurrent(intent);
    const result=await run(()=>state.commit({lease,intent,verification}));
    committed=true;report.published=true;report.status='accepted';
    report.retention=await enqueueEuropeRetention({state:manager.retentionState,lease,storage,intent:result.intent,accepted:result.accepted});
    report.completed=true;
    return report;
  }catch(error){
    report.status='failed';report.errorCode=safe(error);
    if(candidate&&!committed){
      report.reconciliationRequired=true;
      try{
        const actual=await manager.state.read('accepted');
        if(actual.value?.publicationNonce===intent.value.nonce&&equal(actual.value.current,candidate)){
          report.published=true;report.status='accepted_needs_reconciliation';
        }else if(pointerPublished&&actual.sha256===accepted.sha256&&actual.etag===accepted.etag&&!session.failure){
          await manager.assertAuthority();
          const rollbackReceipt=await session.call('rollback');
          const previous=accepted.value.current,nonce=accepted.value.publicationNonce;
          const verification=verified(await session.call('verify_reference',{runtimeSha:plan.runtimeSha,generation:pair(previous),nonce}),
            plan.runtimeSha,previous,nonce,plan.rows);
          await manager.run(()=>manager.state.abortIdentityAfterRollback({lease:manager.lease,intent,rollbackReceipt,verification}));
          report.rolledBack=true;report.reconciliationRequired=false;
        }
      }catch{report.reconciliationRequired=true;}
    }
    error.report=report;throw error;
  }finally{
    if(session)try{await session.close();}catch{report.hostSessionClosed=false;}
    if(manager)try{report.leaseReleased=await manager.close();}catch{report.leaseReleased=false;}
    await fs.rm(temporary,{recursive:true,force:true});
    report.finishedAt=new Date().toISOString();
  }
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  let report;
  try{
    const mode=process.argv[2],env=process.env;
    need(process.argv.length===3&&['--verify','--activate'].includes(mode),'arguments');
    const invocation=verifyIdentityInvocation(ROOT,env),plan=await approvedPlan(ROOT);
    if(mode==='--verify'){
      await fs.appendFile(env.GITHUB_OUTPUT,'runtime_sha='+plan.runtimeSha+'\n');
      log({verified:true,runtimeSha:plan.runtimeSha,hostContacted:false});
    }else{
      const checkout=path.join(ROOT,'.identity-runtime');
      need(await fs.realpath(checkout)===checkout,'checkout_root');
      verifyIdentityCheckout(checkout,plan);
      const runtime=await identityRuntime(checkout);
      // Canonical owner order lets ordinary recovery use the persisted owner
      // to validate and restore this exact immutable archive after an outage.
      const owner={attempt:env.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha,runId:env.GITHUB_RUN_ID};
      report=await activateEuropeIdentity({plan,owner,runtime,storage:createEuropeRegStorage({environment:env}),
        runnerTemp:await fs.realpath(env.RUNNER_TEMP),policy:JSON.parse(await fs.readFile(path.join(ROOT,'data/catalog/refresh-policy-v1.json'))),
        openSession:temporary=>hostSession(ROOT,temporary,env),onProgress:log});
    }
  }catch(error){
    report=error.report??{completed:false,status:'failed',errorCode:safe(error)};process.exitCode=1;
  }
  if(report){
    await fs.writeFile(path.join(ROOT,'catalog-next-europe-identity-report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
    log(report);
  }
}
