import {m1Requested} from './m1-2027-pricing.mjs';
import {selectManagementPreparationPlan} from './management-preparation-runtime.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createEuropeRegStorage} from './europe-reg-storage.mjs';
import {safeEuropeStorageDiagnostic,safeEuropeImmutableDiagnostic} from './europe-immutable-write.mjs';
import {createEuropeState,EUROPE_LEASE_MS} from './europe-state.mjs';
import {europeGalleryDecision} from './europe-cadence.mjs';
import {enqueueEuropeRetention} from './europe-retention.mjs';
import {readEuropePlans,checkoutEuropeRuntime,prepareEuropeGeneration,sealEuropeFile,
  europeServingObservationParameters,checkedEuropeServingRuntimeObservation} from './europe-prepare.mjs';
import {createPrivateEuropeGenerationStorage} from './europe-private-storage.mjs';
import {restorePrivateEuropeGeneration} from './europe-private-generation.mjs';
import {openEuropeDataSsh,safeEuropeSshStartupDiagnostic} from './europe-data-ssh.mjs';
import {europeStageRecovery,runEuropeCycleWithReadRecovery} from './europe-cycle-recovery.mjs';
import {safeRuntimeCheckoutDiagnostic} from './runtime-checkout-fetch.mjs';

const ROOT = fileURLToPath(new URL('../../',import.meta.url));
const need = (v,c) => { if (!v) throw Error('europe_cycle_' + c); };
const safe = error => /^[a-z][a-z0-9_:-]{2,160}$/.test(error?.message ?? '') ? error.message : 'europe_cycle_failed';
const log = value => process.stdout.write(JSON.stringify(value) + '\n');
const pair = value => value ? {generationId:value.generationId,manifestSha256:value.manifestSha256} : null;
const samePair = (a,b) => JSON.stringify(pair(a)) === JSON.stringify(pair(b));
const INSTALL_FILES = ['GENERATION.json','details.sqlite','query.sqlite',
  'FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson'];

export function verifyEuropeInvocation({root = ROOT,environment = process.env,finalize = false} = {}) {
  need(environment.GITHUB_WORKFLOW_REF === 'jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-cycle.yml@refs/heads/main'
    && environment.GITHUB_JOB === 'cycle','workflow');
  if (['push','workflow_dispatch'].includes(environment.GITHUB_EVENT_NAME)) {
    need(!finalize,'finalize_event');
    return verifyReadonlyInvocation({root,env:environment,markerPath:'.github/market-runs/catalog-next-europe-cycle.json',
      operation:'refresh-europe-local-catalog'});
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
export async function createEuropeLeaseManager({storage,owner}) {
  const state = createEuropeState({storage}), nonce = randomBytes(16).toString('hex');
  const lease = await state.acquireLease({previous:await state.read('lease'),owner,nonce,
    expiresAt:new Date(Date.now() + EUROPE_LEASE_MS).toISOString()});
  let pending = Promise.resolve(),failure;
  const run = fn => {
    const result = pending.then(fn); pending = result.catch(() => {}); return result;
  };
  const assertAuthority = () => run(async () => {
    if (failure) throw failure;
    await state.assertLease(lease);
    if (Date.parse(lease.value.expiresAt) - Date.now() < 5 * 60000) {
      const next = await state.renewLease({lease,expiresAt:new Date(Date.now() + EUROPE_LEASE_MS).toISOString()});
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
  const directory = await fs.mkdtemp(path.join(temporary,'europe-ssh-'));
  return openEuropeDataSsh({root,directory,privateKey:environment.SSH_PRIVATE_KEY});
}

async function installGeneration({session,reference,paths,previous,plan,nonce,bootstrap,assertAuthority,onProgress,recovery}) {
  const files = await Promise.all(INSTALL_FILES.map(name => sealEuropeFile(paths[name])));
  const observed = await session.call('observe',{runtimeSha:bootstrap ? plan.retainedRuntime : plan.runtimeSha});
  need(samePair(observed.pointer?.current,previous?.current),'host_predecessor');
  if (recovery) need(samePair(observed.pointer?.rollback,previous?.rollback),'host_rollback');
  await assertAuthority();
  const request = {version:1,kind:'europe-data-install-v1',market:'europe',
    runtimeSha:bootstrap ? plan.retainedRuntime : plan.runtimeSha,nonce,generation:pair(reference),
    previousPointerSha256:observed.pointerSha256,files,bootstrap};
  const stage = recovery ? await session.call('resume',{...recovery,plan:request}) : await session.call('init',request);
  need(stage.kind === 'europe-data-stage-ready-v1' && samePair(stage.generation,reference),'host_stage');
  if (!stage.ready) {
    for (const descriptor of files) if (stage.received?.[descriptor.name] !== descriptor.bytes)
      await session.upload(descriptor.name,paths[descriptor.name],descriptor,{assertAuthority,onProgress});
    await assertAuthority();
    onProgress({phase:'europe_host_finish',generationId:reference.generationId});
    const prepared = await session.call('finish'); need(prepared.verified === true && samePair(prepared.generation,reference),'host_prepared');
  }
  await assertAuthority();
  onProgress({phase:'europe_host_publish',generationId:reference.generationId});
  const published = await session.call('publish'); need(samePair(published.generation,reference),'host_publication');
  return published;
}

async function restoreCandidate({reference,storage,temporary}) {
  need(/^[a-f0-9]{64}$/.test(reference.receiptSha256 ?? '') && reference.owner,'saved_candidate');
  const outputDirectory = path.join(temporary,'europe-recover-' + randomBytes(8).toString('hex'));
  const restored = await restorePrivateEuropeGeneration({storage:createPrivateEuropeGenerationStorage({owner:reference.owner,storage}),
    owner:reference.owner,expectedReceiptSha256:reference.receiptSha256,outputDirectory,names:INSTALL_FILES,onProgress:log});
  need(restored.receipt.binding.generationManifestSha256 === reference.manifestSha256
    && restored.receipt.binding.generationId === reference.generationId
    && restored.receipt.binding.runtimeSha === reference.runtimeSha,'restored_binding');
  return restored;
}

export async function runEuropeCycle({root = ROOT,environment = process.env,finalize = false,sourceDeadlineAt} = {}) {
  const invocation = verifyEuropeInvocation({root,environment,finalize});
  const {plan,servingCodePlan,servingRuntimeShas} = await readEuropePlans(root),temporary = await fs.realpath(environment.RUNNER_TEMP);
  let pricingPlan = plan;
  const report = {version:1,kind:'europe-cycle-report-v1',market:'europe',minimumYear:null,intervalHours:24,
    completed:false,published:false,status:'starting',runtimeSha:plan.runtimeSha,leaseReleased:false};
  const storage = createEuropeRegStorage({environment});
  let manager,session,pointerPublished = false,intent,accepted,remoteCommitted = false;
  let servingRuntimeSha = plan.runtimeSha,pendingActive = false;
  const hostPlan = () => ({...plan,runtimeSha:servingRuntimeSha});
  try {
    await storage.assertPrivateBucket();
    const owner = {runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
    manager = await createEuropeLeaseManager({storage,owner});
    const {state,lease,run,assertAuthority} = manager;
    [accepted,intent] = await Promise.all([state.read('accepted'),state.read('intent')]);
    if (servingRuntimeShas.length > 1) {
      need(accepted.found,'serving_successor_before_bootstrap');
      session = await hostSession(root,temporary,environment);
      const observed = await session.call('observe',europeServingObservationParameters(servingRuntimeShas));
      servingRuntimeSha = checkedEuropeServingRuntimeObservation(observed,servingRuntimeShas);
      await session.close(); session = null;
      pricingPlan = selectManagementPreparationPlan(plan,servingCodePlan,servingRuntimeSha);
      report.pricingRuntimeSha = pricingPlan.runtimeSha;
      report.servingRuntimeSha = servingRuntimeSha;
    }
    if (intent.value?.status === 'prepared') {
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
      log({phase:'europe_host_recovery_observed',generationId:observed.pointer?.current?.generationId,
        candidateGenerationId:intent.value.candidate.generationId});
      if (!samePair(observed.pointer?.current,intent.value.candidate)) {
        need(!finalize && !bootstrap && samePair(observed.pointer?.current,intent.value.previous.value?.current),'pending_host_state');
        const recovery = europeStageRecovery({intent:intent.value,accepted,servingRuntimeShas,servingRuntimeSha});
        await session.close(); session = null;
        const saved = await restoreCandidate({reference:intent.value.candidate,storage,temporary});
        await assertAuthority();
        session = await hostSession(root,temporary,environment);
        await installGeneration({session,reference:intent.value.candidate,paths:saved.paths,recovery,
          previous:intent.value.previous.value,plan:hostPlan(),nonce:intent.value.nonce,bootstrap:false,assertAuthority,onProgress:log});
        pointerPublished = true;
        observed = await session.call('observe',{runtimeSha:servingRuntimeSha});
      }
      pendingActive = samePair(observed.pointer?.current,intent.value.candidate);
      need(pendingActive && samePair(observed.pointer.rollback,intent.value.previous.value?.current),'pending_host_state');
      await assertAuthority();
      log({phase:'europe_host_verify_reference',generationId:intent.value.candidate.generationId});
      // Keep the heartbeat free during cold HTTP verification. No writes
      // happen here. Reconcile rechecks lease, intent and predecessor under
      // the serialized state manager before it can accept this exact proof.
      const verification = await session.call('verify_reference',{runtimeSha:servingRuntimeSha,
        generation:pair(intent.value.candidate),nonce:intent.value.nonce});
      await assertAuthority();
      need(verification.runtimeSha === servingRuntimeSha && verification.nonce === intent.value.nonce
        && verification.pointerSha256 === observed.pointerSha256,'verification_binding');
      const resolved = await run(() => state.reconcile({lease,intent,readPublished:async () => observed.pointer,
        verifyPublished:async () => verification}));
      need(resolved.completed === true && resolved.published === true,'reconciliation_pending');
      accepted = resolved.accepted; intent = resolved.intent; remoteCommitted = true;
      report.reconciled = true;
      report.status = 'accepted'; report.published = true;
    } else if (finalize) {
      need(accepted.found,'finalize_missing');
      session = await hostSession(root,temporary,environment);
      await session.call('verify_reference',{runtimeSha:servingRuntimeSha,generation:pair(accepted.value.current),nonce:accepted.value.publicationNonce});
      report.status = 'already_accepted'; remoteCommitted = true;
    } else {
      const decision = europeGalleryDecision({event:invocation.event,accepted:accepted.value,intent:intent.value});
      if (!decision.due && !(decision.reason==='not_due' && m1Requested('europe',invocation,environment))) { report.completed = true; report.status = 'not_due'; report.nextDueAt = decision.dueAt; return report; }
      const bootstrap = !accepted.found;
      if (bootstrap && ['schedule','workflow_run'].includes(invocation.event)) {
        report.completed = true; report.status = 'awaiting_initial_publication'; return report;
      }
      if (intent.value?.status === 'committed') {
        const preserved = await enqueueEuropeRetention({state:manager.retentionState,lease,storage,intent,accepted});
        need(preserved.completed === true,'retention_witness_not_durable');
      }
      session = await hostSession(root,temporary,environment);
      const before = await session.call('observe',{runtimeSha:bootstrap ? plan.retainedRuntime : servingRuntimeSha});
      need(samePair(before.pointer?.current,accepted.value?.current),'host_state');
      await session.close(); session = null;
      const runtimeRoot = path.join(temporary,'europe-runtime-' + pricingPlan.runtimeSha);
      const prepared = await prepareEuropeGeneration({root,runtimeRoot,runnerTemp:temporary,plan:pricingPlan,owner,storage,environment,
        // The pinned complete archive is initial bootstrap input only. Every
        // accepted daily gallery refresh captures a new full supplier snapshot.
        sourceReference:bootstrap ? plan.bootstrapSourceArchive : undefined,
        assertAuthority,onProgress:log,deadlineAt:sourceDeadlineAt ?? new Date(Date.now() + 5 * 3600000).toISOString()});
      report.sourceRows = prepared.sourceRows; report.rows = prepared.rows;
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
      log({phase:'europe_host_verify',generationId:prepared.reference.generationId});
      const verification = await session.call('verify');
      const committed = await run(() => state.commit({lease,intent,verification}));
      accepted = committed.accepted; intent = committed.intent; remoteCommitted = true;
      report.status = 'accepted'; report.published = true;
    }
    report.generationId = accepted.value.current.generationId;
    report.manifestSha256 = accepted.value.current.manifestSha256;
    report.sourceObservedAt = accepted.value.current.sourceObservedAt;
    report.pricingAsOf = accepted.value.current.pricingAsOf;
    report.retention = await enqueueEuropeRetention({state:manager.retentionState,lease,storage,intent,accepted});
    report.completed = true;
    return report;
  } catch (error) {
    report.status = 'failed'; report.errorCode = safe(error);
    if (['init','resume','upload','finish','publish','observe','verify','verify_reference','rollback','close'].includes(error.hostMethod))
      report.hostMethod = error.hostMethod;
    const sshStartupDiagnostic = safeEuropeSshStartupDiagnostic(error?.startupDiagnostic);
    if (sshStartupDiagnostic) report.sshStartupDiagnostic = sshStartupDiagnostic;
    const storageDiagnostic = safeEuropeStorageDiagnostic(error?.storageDiagnostic);
    const immutableDiagnostic = safeEuropeImmutableDiagnostic(error?.immutableDiagnostic);
    if (storageDiagnostic) report.storageDiagnostic = storageDiagnostic;
    if (immutableDiagnostic) report.immutableDiagnostic = immutableDiagnostic;
    if (error?.europePreparation && ['source_controls','source_capture','source_archive'].includes(error.europePreparation.phase))
      report.preparation = error.europePreparation;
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
    // A remote exception closes the SSH session. The pointer might already
    // be active when publication or verification loses its acknowledgement.
    // Keep the original intent for guarded recovery by the next cycle.
    if (!remoteCommitted && !report.rolledBack && (pointerPublished || pendingActive || error.hostMethod === 'publish'))
      report.reconciliationRequired = true;
    error.report = report; throw error;
  } finally {
    if (session) try { await session.close(); } catch { report.hostSessionClosed = false; }
    if (manager) try { report.leaseReleased = await manager.close(); } catch (error) {
      report.leaseReleased = false;
      report.leaseReleaseErrorCode = safe(error);
      const diagnostic = safeEuropeStorageDiagnostic(error?.storageDiagnostic);
      if (diagnostic) report.leaseReleaseDiagnostic = diagnostic;
    }
    report.finishedAt = new Date().toISOString();
    await fs.writeFile(path.join(root,'catalog-next-europe-cycle-report.json'),JSON.stringify(report,null,2) + '\n',{mode:0o600});
    log(report);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3 && ['--verify','--checkout','--cycle','--finalize'].includes(process.argv[2]),'arguments');
    const mode = process.argv[2];
    if (mode === '--verify') { verifyEuropeInvocation(); log({phase:'europe_invocation_verified',hostContacted:false}); }
    else if (mode === '--checkout') { const result = await checkoutEuropeRuntime({root:ROOT,runnerTemp:await fs.realpath(process.env.RUNNER_TEMP)}); log({phase:'europe_runtime_verified',runtimeSha:result.plan.runtimeSha,hostContacted:false}); }
    else if (mode === '--finalize') await runEuropeCycle({finalize:true});
    else await runEuropeCycleWithReadRecovery({runCycle:options => runEuropeCycle(options),onProgress:log});
  } catch (error) {
    const checkoutDiagnostic = safeRuntimeCheckoutDiagnostic(error?.checkoutDiagnostic);
    log({phase:'europe_cycle_failed',errorCode:safe(error),...(checkoutDiagnostic ? {checkoutDiagnostic} : {})});
    process.exitCode = 1;
  }
}
