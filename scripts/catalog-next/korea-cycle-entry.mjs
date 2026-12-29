import {m1Requested} from './m1-2027-pricing.mjs';
import {selectManagementPreparationPlan} from './management-preparation-runtime.mjs';
import {koreaPricingRepairSource,selectKoreaPricingRepair} from './korea-pricing-runtime-repair.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createKoreaRegStorage} from './korea-reg-storage.mjs';
import {safeKoreaStorageDiagnostic,safeKoreaImmutableDiagnostic} from './korea-immutable-write.mjs';
import {createKoreaState,KOREA_LEASE_MS} from './korea-state.mjs';
import {koreaRefreshDecision} from './korea-cadence.mjs';
import {enqueueKoreaRetention} from './korea-retention.mjs';
import {readKoreaPlans,checkoutKoreaRuntime,checkoutKoreaPricingRepair,prepareKoreaGeneration,sealKoreaFile,
  koreaServingObservationParameters,checkedKoreaServingRuntimeObservation} from './korea-prepare.mjs';
import {createPrivateKoreaGenerationStorage} from './korea-private-storage.mjs';
import {restorePrivateKoreaGeneration} from './korea-private-generation.mjs';
import {openKoreaDataSsh} from './korea-data-ssh.mjs';
import {runKoreaCycleWithReadRecovery} from './korea-cycle-recovery.mjs';
import {safeRuntimeCheckoutDiagnostic} from './runtime-checkout-fetch.mjs';
import {isRejectedKoreaBootstrap,replaceRejectedKoreaBootstrap,checkedKoreaBootstrapHost} from './korea-bootstrap-replacement.mjs';

const ROOT = fileURLToPath(new URL('../../',import.meta.url));
const need = (v,c) => { if (!v) throw Error('korea_cycle_' + c); };
const safe = error => /^[a-z][a-z0-9_:-]{2,160}$/.test(error?.message ?? '') ? error.message : 'korea_cycle_failed';
const log = value => process.stdout.write(JSON.stringify(value) + '\n');
const pair = value => value ? {generationId:value.generationId,manifestSha256:value.manifestSha256} : null;
const samePair = (a,b) => JSON.stringify(pair(a)) === JSON.stringify(pair(b));
const INSTALL_FILES = ['GENERATION.json','details.sqlite','query.sqlite','reports.sqlite',
  'FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson'];

export function verifyKoreaInvocation({root = ROOT,environment = process.env,finalize = false} = {}) {
  need(environment.GITHUB_WORKFLOW_REF === 'jeep-jim/AvtoCena/.github/workflows/catalog-next-korea-cycle.yml@refs/heads/main'
    && environment.GITHUB_JOB === 'cycle','workflow');
  if (['push','workflow_dispatch'].includes(environment.GITHUB_EVENT_NAME)) {
    need(!finalize,'finalize_event');
    return verifyReadonlyInvocation({root,env:environment,markerPath:'.github/market-runs/catalog-next-korea-cycle.json',
      operation:'refresh-korea-local-catalog'});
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
export async function createKoreaLeaseManager({storage,owner}) {
  const state = createKoreaState({storage}), nonce = randomBytes(16).toString('hex');
  const lease = await state.acquireLease({previous:await state.read('lease'),owner,nonce,
    expiresAt:new Date(Date.now() + KOREA_LEASE_MS).toISOString()});
  let pending = Promise.resolve(),failure;
  const run = fn => {
    const result = pending.then(fn); pending = result.catch(() => {}); return result;
  };
  const assertAuthority = () => run(async () => {
    if (failure) throw failure;
    await state.assertLease(lease);
    if (Date.parse(lease.value.expiresAt) - Date.now() < 5 * 60000) {
      const next = await state.renewLease({lease,expiresAt:new Date(Date.now() + KOREA_LEASE_MS).toISOString()});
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
  const directory = await fs.mkdtemp(path.join(temporary,'korea-ssh-'));
  return openKoreaDataSsh({root,directory,privateKey:environment.SSH_PRIVATE_KEY});
}

async function installGeneration({session,reference,paths,previous,plan,nonce,bootstrap,supersededBootstrap,assertAuthority,onProgress}) {
  const files = await Promise.all(INSTALL_FILES.map(name => sealKoreaFile(paths[name])));
  const observed = await session.call('observe',{runtimeSha:bootstrap ? plan.retainedRuntime : plan.runtimeSha});
  need(samePair(observed.pointer?.current,previous?.current),'host_predecessor');
  const stage = await session.call('init',{version:1,kind:'korea-data-install-v1',market:'korea',
    runtimeSha:bootstrap ? plan.retainedRuntime : plan.runtimeSha,nonce,generation:pair(reference),
    previousPointerSha256:observed.pointerSha256,files,bootstrap,
    ...(supersededBootstrap?{supersededBootstrap:pair(supersededBootstrap)}:{})});
  need(stage.kind === 'korea-data-stage-ready-v1' && samePair(stage.generation,reference),'host_stage');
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
  const outputDirectory = path.join(temporary,'korea-recover-' + randomBytes(8).toString('hex'));
  const restored = await restorePrivateKoreaGeneration({storage:createPrivateKoreaGenerationStorage({owner:reference.owner,storage}),
    owner:reference.owner,expectedReceiptSha256:reference.receiptSha256,outputDirectory,names:INSTALL_FILES});
  need(restored.receipt.binding.generationManifestSha256 === reference.manifestSha256
    && restored.receipt.binding.generationId === reference.generationId,'restored_binding');
  return restored;
}

export async function runKoreaCycle({root = ROOT,environment = process.env,finalize = false,sourceDeadlineAt} = {}) {
  const invocation = verifyKoreaInvocation({root,environment,finalize});
  const {plan,servingCodePlan,servingRuntimeShas} = await readKoreaPlans(root),temporary = await fs.realpath(environment.RUNNER_TEMP);
  let pricingPlan = plan;
  const report = {version:1,kind:'korea-cycle-report-v1',market:'korea',minimumYear:2015,intervalHours:48,
    completed:false,published:false,status:'starting',runtimeSha:plan.runtimeSha,leaseReleased:false};
  const storage = createKoreaRegStorage({environment});
  let manager,session,pointerPublished = false,intent,accepted,remoteCommitted = false;
  let servingRuntimeSha = plan.runtimeSha;
  const hostPlan = () => ({...plan,runtimeSha:servingRuntimeSha});
  try {
    await storage.assertPrivateBucket();
    const owner = {runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
    manager = await createKoreaLeaseManager({storage,owner});
    const {state,lease,run,assertAuthority} = manager;
    [accepted,intent] = await Promise.all([state.read('accepted'),state.read('intent')]);
    if (servingRuntimeShas.length > 1) {
      need(accepted.found,'serving_successor_before_bootstrap');
      session = await hostSession(root,temporary,environment);
      const observed = await session.call('observe',koreaServingObservationParameters(servingRuntimeShas));
      servingRuntimeSha = checkedKoreaServingRuntimeObservation(observed,servingRuntimeShas);
      await session.close(); session = null;
      pricingPlan = selectManagementPreparationPlan(plan,servingCodePlan,servingRuntimeSha);
      report.servingRuntimeSha = servingRuntimeSha;
    }
    if (accepted.found) pricingPlan = selectKoreaPricingRepair(pricingPlan);
    report.pricingRuntimeSha = pricingPlan.runtimeSha;
    let replacement;
    if (isRejectedKoreaBootstrap(intent.value?.candidate)) {
      need(!finalize,'rejected_bootstrap');
      if (['schedule','workflow_run'].includes(invocation.event)) {
        report.completed = true; report.status = 'awaiting_bootstrap_price_repair'; return report;
      }
      need(['push','workflow_dispatch'].includes(invocation.event),'replacement_event');
      replacement = await replaceRejectedKoreaBootstrap({accepted,intent,plan,state,lease,run,assertAuthority,
        nonce:randomBytes(16).toString('hex'),onProgress:log,
        observeDormant:async () => {
          session ??= await hostSession(root,temporary,environment);
          const observed = await session.call('observe',{runtimeSha:plan.retainedRuntime});
          await session.close(); session = null; return observed;
        },
        prepare:({sourceReference}) => prepareKoreaGeneration({root,runtimeRoot,runnerTemp:temporary,plan,owner,storage,
          environment,sourceReference,assertAuthority,onProgress:log,
          deadlineAt:sourceDeadlineAt ?? new Date(Date.now() + 5 * 3600000).toISOString()}),
      });
      intent = replacement.intent;
      report.sourceRows = replacement.prepared.sourceRows; report.rows = replacement.prepared.rows;
      report.supersededGenerationId = intent.value.supersededCandidate.generationId;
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
          const superseded = intent.value.supersededCandidate;
          if (superseded) checkedKoreaBootstrapHost(observed,superseded);
          else need(observed.pointer === null,'bootstrap_host_state');
          const saved = replacement?.prepared ?? await restoreCandidate({reference:intent.value.candidate,storage,temporary});
          if (superseded) {
            await assertAuthority();
            const current = await state.read('accepted'),pending = await state.read('intent');
            need(!current.found&&pending.sha256===intent.sha256&&pending.etag===intent.etag,'replacement_state_changed');
          }
          await installGeneration({session,reference:intent.value.candidate,paths:saved.paths,
            previous:observed.pointer,plan,nonce:intent.value.nonce,bootstrap:true,
            supersededBootstrap:superseded,assertAuthority,onProgress:log});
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
        verifyPublished:async ({reference}) => session.call('verify_reference',{
          runtimeSha:servingRuntimeSha,generation:pair(reference),nonce:intent.value.nonce})}));
      need(resolved.completed === true && resolved.published === true,'reconciliation_pending');
      accepted = resolved.accepted; intent = resolved.intent; remoteCommitted = true;
      report.status = 'accepted'; report.published = true;
    } else if (finalize) {
      need(accepted.found,'finalize_missing');
      session = await hostSession(root,temporary,environment);
      await session.call('verify_reference',{runtimeSha:servingRuntimeSha,generation:pair(accepted.value.current),nonce:accepted.value.publicationNonce});
      report.status = 'already_accepted'; remoteCommitted = true;
    } else {
      const decision = koreaRefreshDecision({accepted:accepted.value,intent:intent.value});
      if (!decision.due && !(decision.reason==='not_due' && m1Requested('korea',invocation,environment))) { report.completed = true; report.status = 'not_due'; report.nextDueAt = decision.dueAt; return report; }
      const bootstrap = !accepted.found;
      if (bootstrap && ['schedule','workflow_run'].includes(invocation.event)) {
        report.completed = true; report.status = 'awaiting_initial_publication'; return report;
      }
      if (intent.value?.status === 'committed') {
        const preserved = await enqueueKoreaRetention({state:manager.retentionState,lease,storage,intent,accepted});
        need(preserved.completed === true,'retention_witness_not_durable');
      }
      session = await hostSession(root,temporary,environment);
      const before = await session.call('observe',{runtimeSha:bootstrap ? plan.retainedRuntime : servingRuntimeSha});
      need(samePair(before.pointer?.current,accepted.value?.current),'host_state');
      await session.close(); session = null;
      const runtimeRoot = path.join(temporary,'korea-runtime-' + pricingPlan.runtimeSha);
      const prepared = await prepareKoreaGeneration({root,runtimeRoot,runnerTemp:temporary,plan:pricingPlan,owner,storage,environment,
        // Only the bootstrap or the explicitly pinned pricing repair may reuse
        // a closed archive. The ordinary 48-hour cycle collects its own source.
        sourceReference:bootstrap ? plan.bootstrapSourceArchive : koreaPricingRepairSource(pricingPlan,accepted.value.current,Date.now()),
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
      const verification = await session.call('verify');
      const committed = await run(() => state.commit({lease,intent,verification}));
      accepted = committed.accepted; intent = committed.intent; remoteCommitted = true;
      report.status = 'accepted'; report.published = true;
    }
    report.generationId = accepted.value.current.generationId;
    report.manifestSha256 = accepted.value.current.manifestSha256;
    report.sourceObservedAt = accepted.value.current.sourceObservedAt;
    report.pricingAsOf = accepted.value.current.pricingAsOf;
    report.retention = await enqueueKoreaRetention({state:manager.retentionState,lease,storage,intent,accepted});
    report.completed = true;
    return report;
  } catch (error) {
    report.status = 'failed'; report.errorCode = safe(error);
    const storageDiagnostic = safeKoreaStorageDiagnostic(error?.storageDiagnostic);
    const immutableDiagnostic = safeKoreaImmutableDiagnostic(error?.immutableDiagnostic);
    if (storageDiagnostic) report.storageDiagnostic = storageDiagnostic;
    if (immutableDiagnostic) report.immutableDiagnostic = immutableDiagnostic;
    if (error?.koreaPreparation && ['source_controls','source_capture','source_archive'].includes(error.koreaPreparation.phase))
      report.preparation = error.koreaPreparation;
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
    await fs.writeFile(path.join(root,'catalog-next-korea-cycle-report.json'),JSON.stringify(report,null,2) + '\n',{mode:0o600});
    log(report);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3 && ['--verify','--checkout','--cycle','--finalize'].includes(process.argv[2]),'arguments');
    const mode = process.argv[2];
    if (mode === '--verify') { verifyKoreaInvocation(); log({phase:'korea_invocation_verified',hostContacted:false}); }
    else if (mode === '--checkout') {
      const runnerTemp = await fs.realpath(process.env.RUNNER_TEMP);
      const result = await checkoutKoreaRuntime({root:ROOT,runnerTemp});
      await checkoutKoreaPricingRepair({...result,runnerTemp});
      log({phase:'korea_runtime_verified',runtimeSha:result.plan.runtimeSha,hostContacted:false});
    }
    else if (mode === '--finalize') await runKoreaCycle({finalize:true});
    else await runKoreaCycleWithReadRecovery({runCycle:options => runKoreaCycle(options),onProgress:log});
  } catch (error) {
    const checkoutDiagnostic = safeRuntimeCheckoutDiagnostic(error?.checkoutDiagnostic);
    log({phase:'korea_cycle_failed',errorCode:safe(error),...(checkoutDiagnostic ? {checkoutDiagnostic} : {})});
    process.exitCode = 1;
  }
}
