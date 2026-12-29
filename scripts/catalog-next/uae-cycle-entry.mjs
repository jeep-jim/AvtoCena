import {m1Requested} from './m1-2027-pricing.mjs';
import {selectManagementPreparationPlan,isManagementPreparationRuntime} from './management-preparation-runtime.mjs';
import {uaeFreightPlan,uaeRepriceNeeded,UAE_FREIGHT_PRICING,UAE_MANAGEMENT_REPAIR_MARKER,UAE_MANAGEMENT_REPAIR_OPERATION,
  verifyUaeManagementRepair,verifyUaeManagementRepairPrices} from './uae-logistics-reprice.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createUaeRegStorage} from './uae-reg-storage.mjs';
import {safeUaeStorageDiagnostic,safeUaeImmutableDiagnostic} from './uae-immutable-write.mjs';
import {createUaeState,UAE_LEASE_MS} from './uae-state.mjs';
import {uaeRefreshDecision} from './uae-cadence.mjs';
import {enqueueUaeRetention} from './uae-retention.mjs';
import {readUaePlans,checkoutUaeRuntime,prepareUaeGeneration,sealUaeFile,
  uaeServingObservationParameters,checkedUaeServingRuntimeObservation} from './uae-prepare.mjs';
import {createPrivateUaeGenerationStorage} from './uae-private-storage.mjs';
import {restorePrivateUaeGeneration} from './uae-private-generation.mjs';
import {openUaeDataSsh} from './uae-data-ssh.mjs';
import {safeSshStartupDiagnostic} from '../lib/ssh-startup-diagnostic.mjs';
import {runUaeCycleWithReadRecovery} from './uae-cycle-recovery.mjs';
import {safeRuntimeCheckoutDiagnostic} from './runtime-checkout-fetch.mjs';

const ROOT = fileURLToPath(new URL('../../',import.meta.url));
const need = (v,c) => { if (!v) throw Error('uae_cycle_' + c); };
const safe = error => /^[a-z][a-z0-9_:-]{2,160}$/.test(error?.message ?? '') ? error.message : 'uae_cycle_failed';
const log = value => process.stdout.write(JSON.stringify(value) + '\n');
const pair = value => value ? {generationId:value.generationId,manifestSha256:value.manifestSha256} : null;
const samePair = (a,b) => JSON.stringify(pair(a)) === JSON.stringify(pair(b));
const INSTALL_FILES = ['GENERATION.json','details.sqlite','query.sqlite',
  'FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson'];

export function verifyUaeInvocation({root = ROOT,environment = process.env,finalize = false} = {}) {
  need(environment.GITHUB_WORKFLOW_REF === 'jeep-jim/AvtoCena/.github/workflows/catalog-next-uae-cycle.yml@refs/heads/main'
    && environment.GITHUB_JOB === 'cycle','workflow');
  if (['push','workflow_dispatch'].includes(environment.GITHUB_EVENT_NAME)) {
    need(!finalize,'finalize_event');
    let repair=false;
    if (environment.GITHUB_EVENT_NAME === 'push' && environment.GITHUB_EVENT_PATH) {
      const parent=JSON.parse(execFileSync('cat',[environment.GITHUB_EVENT_PATH],{encoding:'utf8'})).before;
      need(/^[a-f0-9]{40}$/.test(parent??''),'marker_parent');
      repair=execFileSync('git',['--no-optional-locks','--no-replace-objects','diff','--name-only','--no-renames',parent,'HEAD','--'],
        {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()===UAE_MANAGEMENT_REPAIR_MARKER;
    }
    const invocation = verifyReadonlyInvocation({root,env:environment,
      markerPath:repair ? UAE_MANAGEMENT_REPAIR_MARKER : '.github/market-runs/catalog-next-uae-cycle.json',
      operation:repair ? UAE_MANAGEMENT_REPAIR_OPERATION : 'refresh-uae-local-catalog'});
    return repair ? {...invocation,managementRepair:true} : invocation;
  }
  need(environment.GITHUB_REPOSITORY === 'jeep-jim/AvtoCena' && environment.GITHUB_REPOSITORY_ID === '1289722938'
    && environment.GITHUB_REF === 'refs/heads/main' && environment.GITHUB_RUN_ATTEMPT === '1'
    && /^[a-f0-9]{40}$/.test(environment.GITHUB_SHA ?? ''),'identity');
  const git = args => execFileSync('git',['--no-optional-locks',...args],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']});
  need(git(['rev-parse','HEAD']).trim() === environment.GITHUB_SHA,'head');
  git(['diff','--quiet','--no-ext-diff','HEAD','--']);
  if (finalize || environment.GITHUB_EVENT_NAME === 'workflow_run') {
    need(environment.GITHUB_EVENT_NAME === 'workflow_run','finalize_event');
    const event = JSON.parse(execFileSync('cat',[environment.GITHUB_EVENT_PATH],{encoding:'utf8'}));
    const run = event.workflow_run;
    need(run?.name === 'Publish reviewed catalog code with accepted China data'
      && run.path === '.github/workflows/catalog-next-china-photo-release.yml' && run.head_branch === 'main'
      && run.conclusion === 'success' && run.run_attempt === 1
      && run.head_repository?.id === 1289722938 && run.head_repository?.full_name === 'jeep-jim/AvtoCena','release_event');
  } else need(environment.GITHUB_EVENT_NAME === 'schedule','event');
  return {version:1,event:environment.GITHUB_EVENT_NAME,sourceSha:environment.GITHUB_SHA,approvedSourceSha:environment.GITHUB_SHA};
}

/** Renewal and publication operations share one serial lane, so a heartbeat
 * cannot invalidate the operation's own ETag while a conditional write runs. */
export async function createUaeLeaseManager({storage,owner}) {
  const state = createUaeState({storage}), nonce = randomBytes(16).toString('hex');
  const lease = await state.acquireLease({previous:await state.read('lease'),owner,nonce,
    expiresAt:new Date(Date.now() + UAE_LEASE_MS).toISOString()});
  let pending = Promise.resolve(),failure;
  const run = fn => {
    const result = pending.then(fn); pending = result.catch(() => {}); return result;
  };
  const assertAuthority = () => run(async () => {
    if (failure) throw failure;
    await state.assertLease(lease);
    if (Date.parse(lease.value.expiresAt) - Date.now() < 5 * 60000) {
      const next = await state.renewLease({lease,expiresAt:new Date(Date.now() + UAE_LEASE_MS).toISOString()});
      Object.assign(lease,next);
    }
    return lease;
  });
  const timer = setInterval(() => assertAuthority().catch(error => { failure ??= error; }),60000);
  timer.unref();
  return {state,lease,run,assertAuthority,
    retentionState:{...state,assertLease:() => assertAuthority()},
    async close() { clearInterval(timer); return run(async () => { Object.assign(lease,await state.releaseLease({lease})); return true; }); },
  };
}

async function hostSession(root,temporary,environment) {
  const directory = await fs.mkdtemp(path.join(temporary,'uae-ssh-'));
  return openUaeDataSsh({root,directory,privateKey:environment.SSH_PRIVATE_KEY});
}

async function installGeneration({session,reference,paths,previous,plan,nonce,bootstrap,assertAuthority,onProgress}) {
  const files = await Promise.all(INSTALL_FILES.map(name => sealUaeFile(paths[name])));
  const observed = await session.call('observe',{runtimeSha:bootstrap ? plan.retainedRuntime : plan.runtimeSha});
  need(samePair(observed.pointer?.current,previous?.current),'host_predecessor');
  const stage = await session.call('init',{version:1,kind:'uae-data-install-v1',market:'uae',
    runtimeSha:bootstrap ? plan.retainedRuntime : plan.runtimeSha,nonce,generation:pair(reference),
    previousPointerSha256:observed.pointerSha256,files,bootstrap});
  need(stage.kind === 'uae-data-stage-ready-v1' && samePair(stage.generation,reference),'host_stage');
  if (!stage.ready) {
    for (const descriptor of files) if (stage.received?.[descriptor.name] !== descriptor.bytes)
      await session.upload(descriptor.name,paths[descriptor.name],descriptor,{assertAuthority,onProgress});
    await assertAuthority();
    const prepared = await session.call('finish'); need(prepared.verified === true && samePair(prepared.generation,reference),'host_prepared');
  }
  await assertAuthority();
  const published = await session.call('publish'); need(samePair(published.generation,reference),'host_publication');
  return published;
}

async function restoreCandidate({reference,storage,temporary}) {
  need(/^[a-f0-9]{64}$/.test(reference.receiptSha256 ?? '') && reference.owner,'saved_candidate');
  const outputDirectory = path.join(temporary,'uae-recover-' + randomBytes(8).toString('hex'));
  const restored = await restorePrivateUaeGeneration({storage:createPrivateUaeGenerationStorage({owner:reference.owner,storage}),
    owner:reference.owner,expectedReceiptSha256:reference.receiptSha256,outputDirectory,names:INSTALL_FILES});
  need(restored.receipt.binding.generationManifestSha256 === reference.manifestSha256
    && restored.receipt.binding.generationId === reference.generationId,'restored_binding');
  return restored;
}

export async function runUaeCycle({root = ROOT,environment = process.env,finalize = false,sourceDeadlineAt} = {}) {
  const invocation = verifyUaeInvocation({root,environment,finalize});
  const {plan,servingCodePlan,servingRuntimeShas} = await readUaePlans(root),temporary = await fs.realpath(environment.RUNNER_TEMP);
  let pricingPlan = plan;
  const report = {version:1,kind:'uae-cycle-report-v1',market:'uae',minimumYear:null,intervalHours:48,
    completed:false,published:false,status:'starting',runtimeSha:plan.runtimeSha,leaseReleased:false};
  const storage = createUaeRegStorage({environment});
  let manager,session,pointerPublished = false,intent,accepted,remoteCommitted = false;
  let servingRuntimeSha = plan.runtimeSha;
  const hostPlan = () => ({...plan,runtimeSha:servingRuntimeSha});
  const checkFreight = async reference => {
    if (reference.runtimeSha !== UAE_FREIGHT_PRICING && !isManagementPreparationRuntime(reference.runtimeSha)) return;
    const {verifyUaePublishedLogistics} = await import('./uae-local-live.mjs')
      .catch(() => { throw Error('uae_cycle_freight_import'); });
    report.publicLogistics = await verifyUaePublishedLogistics({...pair(reference),pricingRuntimeSha:reference.runtimeSha,
      pricingAsOf:reference.pricingAsOf,ledger:report.logistics});
    need(['verified','no_eligible_card'].includes(report.publicLogistics?.status),'public_freight');
  };
  try {
    await storage.assertPrivateBucket();
    const owner = {runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
    manager = await createUaeLeaseManager({storage,owner});
    const {state,lease,run,assertAuthority} = manager;
    [accepted,intent] = await Promise.all([state.read('accepted'),state.read('intent')]);
    if (servingRuntimeShas.length > 1) {
      need(accepted.found,'serving_successor_before_bootstrap');
      session = await hostSession(root,temporary,environment);
      const observed = await session.call('observe',uaeServingObservationParameters(servingRuntimeShas));
      servingRuntimeSha = checkedUaeServingRuntimeObservation(observed,servingRuntimeShas);
      await session.close(); session = null;
      pricingPlan = selectManagementPreparationPlan(uaeFreightPlan(plan,servingRuntimeShas,servingRuntimeSha),
        servingCodePlan,servingRuntimeSha,servingRuntimeShas);
      report.runtimeSha = report.pricingRuntimeSha = pricingPlan.runtimeSha;
      report.servingRuntimeSha = servingRuntimeSha;
    }
    if (intent.value?.status === 'prepared') {
      need(!invocation.managementRepair,'management_repair_pending');
      const bootstrap = !intent.value.previous.found;
      if (!finalize && invocation.event !== 'workflow_run' && bootstrap) {
        report.status = 'prepared_for_code_release';
        report.generationId = intent.value.candidate.generationId;
        report.manifestSha256 = intent.value.candidate.manifestSha256;
        // The release workflow consumes the already-published dormant mirror.
        // An interrupted initial host stage requires the same saved candidate,
        // never a second paid source download.
        session = await hostSession(root,temporary,environment);
        const observed = await session.call('observe',{runtimeSha:plan.retainedRuntime});
        if (!samePair(observed.pointer?.current,intent.value.candidate)) {
          need(observed.pointer === null,'bootstrap_host_state');
          const saved = await restoreCandidate({reference:intent.value.candidate,storage,temporary});
          await installGeneration({session,reference:intent.value.candidate,paths:saved.paths,
            previous:observed.pointer,plan,nonce:intent.value.nonce,bootstrap:true,
            assertAuthority,onProgress:log});
        }
        report.completed = true;
        return report;
      }
      session = await hostSession(root,temporary,environment);
      let observed = await session.call('observe',{runtimeSha:servingRuntimeSha});
      if (!samePair(observed.pointer?.current,intent.value.candidate)) {
        need(!finalize && !bootstrap && samePair(observed.pointer?.current,intent.value.previous.value?.current),'pending_host_state');
        const saved = await restoreCandidate({reference:intent.value.candidate,storage,temporary});
        await installGeneration({session,reference:intent.value.candidate,paths:saved.paths,
          previous:intent.value.previous.value,plan:hostPlan(),nonce:intent.value.nonce,bootstrap:false,assertAuthority,onProgress:log});
        pointerPublished = true;
        observed = await session.call('observe',{runtimeSha:servingRuntimeSha});
      }
      const resolved = await run(() => state.reconcile({lease,intent,readPublished:async () => observed.pointer,
        verifyPublished:async ({reference}) => {
          const verification = await session.call('verify_reference',{
            runtimeSha:servingRuntimeSha,generation:pair(reference),nonce:intent.value.nonce});
          await checkFreight(reference);
          return verification;
        }}));
      need(resolved.completed === true && resolved.published === true,'reconciliation_pending');
      accepted = resolved.accepted; intent = resolved.intent; remoteCommitted = true;
      report.status = 'accepted'; report.published = true;
    } else if (finalize) {
      need(accepted.found,'finalize_missing');
      session = await hostSession(root,temporary,environment);
      await session.call('verify_reference',{runtimeSha:servingRuntimeSha,generation:pair(accepted.value.current),nonce:accepted.value.publicationNonce});
      report.status = 'already_accepted'; remoteCommitted = true;
    } else {
      const decision = uaeRefreshDecision({accepted:accepted.value,intent:intent.value});
      const reprice = invocation.managementRepair
        ? verifyUaeManagementRepair({plan:pricingPlan,accepted:accepted.value,decision})
        : uaeRepriceNeeded(pricingPlan,accepted.value?.current,decision);
      if (!decision.due && !reprice && !(decision.reason==='not_due' && m1Requested('uae',invocation,environment))) { report.completed = true; report.status = 'not_due'; report.nextDueAt = decision.dueAt; return report; }
      const bootstrap = !accepted.found;
      if (bootstrap && ['schedule','workflow_run'].includes(invocation.event)) {
        report.completed = true; report.status = 'awaiting_initial_publication'; return report;
      }
      if (intent.value?.status === 'committed') {
        const preserved = await enqueueUaeRetention({state:manager.retentionState,lease,storage,intent,accepted});
        need(preserved.completed === true,'retention_witness_not_durable');
      }
      session = await hostSession(root,temporary,environment);
      const before = await session.call('observe',{runtimeSha:bootstrap ? plan.retainedRuntime : servingRuntimeSha});
      need(samePair(before.pointer?.current,accepted.value?.current),'host_state');
      await session.close(); session = null;
      const runtimeRoot = path.join(temporary,'uae-runtime-' + pricingPlan.runtimeSha);
      const prepared = await prepareUaeGeneration({root,runtimeRoot,runnerTemp:temporary,plan:pricingPlan,owner,storage,environment,
        repriceCurrent:reprice ? accepted.value.current : undefined,
        assertAuthority,onProgress:log,deadlineAt:sourceDeadlineAt ?? new Date(Date.now() + 5 * 3600000).toISOString()});
      report.sourceRows = prepared.sourceRows; report.rows = prepared.rows;
      if (prepared.logistics) report.logistics = {...prepared.logistics,sourceReused:reprice,
        previousGenerationId:accepted.value?.current.generationId};
      if (invocation.managementRepair) {
        await assertAuthority();
        const reference=accepted.value.current;
        const restored=await restorePrivateUaeGeneration({
          storage:createPrivateUaeGenerationStorage({owner:reference.owner,storage}),owner:reference.owner,
          expectedReceiptSha256:reference.receiptSha256,outputDirectory:path.join(temporary,'uae-management-price-baseline'),
          names:['details.sqlite']
        });
        need(restored.receipt.binding.generationManifestSha256===reference.manifestSha256,'management_repair_baseline');
        await assertAuthority();
        const baseline=new DatabaseSync(restored.paths['details.sqlite'],{readOnly:true});
        try {
          const candidate=new DatabaseSync(prepared.paths['details.sqlite'],{readOnly:true});
          try {
            report.managementPriceCoverage=verifyUaeManagementRepairPrices({
              before:baseline,after:candidate,manifest:prepared.manifest
            });
          } finally { candidate.close(); }
        } finally { baseline.close(); }
      }
      if (reprice) need(!uaeRefreshDecision({accepted:accepted.value,intent:intent.value}).due,'reprice_expired');
      report.generationId = prepared.reference.generationId; report.manifestSha256 = prepared.reference.manifestSha256;
      const nonce = randomBytes(16).toString('hex');
      await assertAuthority();
      intent = await run(() => state.reserve({lease,previousAccepted:accepted,candidate:prepared.reference,nonce}));
      session = await hostSession(root,temporary,environment);
      await installGeneration({session,reference:prepared.reference,paths:prepared.paths,previous:accepted.value,
        plan:hostPlan(),nonce,bootstrap,assertAuthority,onProgress:log});
      pointerPublished = true;
      if (bootstrap) {
        report.completed = true; report.status = 'prepared_for_code_release'; return report;
      }
      await checkFreight(prepared.reference);
      const verification = await session.call('verify');
      const committed = await run(() => state.commit({lease,intent,verification}));
      accepted = committed.accepted; intent = committed.intent; remoteCommitted = true;
      report.status = 'accepted'; report.published = true;
    }
    report.generationId = accepted.value.current.generationId;
    report.manifestSha256 = accepted.value.current.manifestSha256;
    report.sourceObservedAt = accepted.value.current.sourceObservedAt;
    report.pricingAsOf = accepted.value.current.pricingAsOf;
    report.acceptedPricingRuntimeSha = accepted.value.current.runtimeSha;
    report.rollbackGenerationId = accepted.value.rollback?.generationId;
    report.retention = await enqueueUaeRetention({state:manager.retentionState,lease,storage,intent,accepted});
    report.completed = true;
    return report;
  } catch (error) {
    report.status = 'failed'; report.errorCode = safe(error);
    const sshStartupDiagnostic = safeSshStartupDiagnostic(error?.startupDiagnostic);
    if (sshStartupDiagnostic) report.sshStartupDiagnostic = sshStartupDiagnostic;
    const storageDiagnostic = safeUaeStorageDiagnostic(error?.storageDiagnostic);
    const immutableDiagnostic = safeUaeImmutableDiagnostic(error?.immutableDiagnostic);
    if (storageDiagnostic) report.storageDiagnostic = storageDiagnostic;
    if (immutableDiagnostic) report.immutableDiagnostic = immutableDiagnostic;
    if (error?.uaePreparation && ['source_controls','source_capture','source_archive'].includes(error.uaePreparation.phase))
      report.preparation = error.uaePreparation;
    if (pointerPublished && !remoteCommitted && manager && intent?.value?.candidate) {
      try {
        const current = await manager.state.read('accepted');
        if (current.value?.publicationNonce === intent.value.nonce && samePair(current.value.current,intent.value.candidate)) {
          report.published = true; report.status = 'accepted_needs_reconciliation';
        } else if (current.sha256 === intent.value.previous.sha256 && session && !session.failure) {
          await manager.assertAuthority(); await session.call('rollback'); report.rolledBack = true;
        }
      } catch { report.reconciliationRequired = true; }
    }
    error.report = report; throw error;
  } finally {
    if (session) try { await session.close(); } catch { report.hostSessionClosed = false; }
    if (manager) try { report.leaseReleased = await manager.close(); } catch { report.leaseReleased = false; }
    report.finishedAt = new Date().toISOString();
    await fs.writeFile(path.join(root,'catalog-next-uae-cycle-report.json'),JSON.stringify(report,null,2) + '\n',{mode:0o600});
    log(report);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3 && ['--verify','--checkout','--cycle','--finalize'].includes(process.argv[2]),'arguments');
    const mode = process.argv[2];
    if (mode === '--verify') { verifyUaeInvocation(); log({phase:'uae_invocation_verified',hostContacted:false}); }
    else if (mode === '--checkout') { const result = await checkoutUaeRuntime({root:ROOT,runnerTemp:await fs.realpath(process.env.RUNNER_TEMP)}); log({phase:'uae_runtime_verified',runtimeSha:result.plan.runtimeSha,hostContacted:false}); }
    else if (mode === '--finalize') await runUaeCycle({finalize:true});
    else await runUaeCycleWithReadRecovery({runCycle:options => runUaeCycle(options),onProgress:log});
  } catch (error) {
    const checkoutDiagnostic = safeRuntimeCheckoutDiagnostic(error?.checkoutDiagnostic);
    log({phase:'uae_cycle_failed',errorCode:safe(error),...(checkoutDiagnostic ? {checkoutDiagnostic} : {})});
    process.exitCode = 1;
  }
}
