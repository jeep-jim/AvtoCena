import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createKoreaRegStorage} from './korea-reg-storage.mjs';
import {createKoreaLeaseManager} from './korea-cycle-entry.mjs';
import {readKoreaPlans,koreaServingObservationParameters,checkedKoreaServingRuntimeObservation} from './korea-prepare.mjs';
import {maintainKoreaRetention,enqueueKoreaRetention} from './korea-retention.mjs';
import {collectKoreaGeneration} from './korea-generation-gc.mjs';
import {collectKnownFailedKoreaSource} from './korea-failed-source-gc.mjs';
import {collectKnownAbandonedKoreaGeneration} from './korea-abandoned-generation-gc.mjs';
import {openKoreaDataSsh} from './korea-data-ssh.mjs';
import {koreaRetentionFailure} from './korea-retention-diagnostics.mjs';

const ROOT = fileURLToPath(new URL('../../',import.meta.url));
export const KOREA_RETENTION_MARKER = '.github/market-runs/catalog-next-korea-retention.json';
export const KOREA_RETENTION_OPERATION = 'retire-unreferenced-korea-generations';
const need = (v,c) => { if (!v) throw Error('korea_retention_entry_' + c); };
const log = value => process.stdout.write(JSON.stringify(value) + '\n');

// The SSH protocol permits one outstanding command. Every caller still gets
// its own fresh observation; a failed observation stops the remaining lane.
export function createKoreaRetentionPinReader(host) {
  need(typeof host?.call === 'function','host');
  let lane = Promise.resolve();
  return () => {
    const observed = lane.then(async () => {
      const latest = await host.call('pins');
      need(latest.kind === 'korea-reader-pins-v1' && Array.isArray(latest.generations),'reader_pins');
      return latest.generations;
    });
    lane = observed.then(() => undefined);
    lane.catch(() => {});
    return observed;
  };
}

export function verifyKoreaRetentionInvocation({root = ROOT,environment = process.env} = {}) {
  need(environment.GITHUB_REPOSITORY === 'jeep-jim/AvtoCena' && environment.GITHUB_REPOSITORY_ID === '1289722938'
    && environment.GITHUB_REF === 'refs/heads/main' && environment.GITHUB_RUN_ATTEMPT === '1'
    && environment.GITHUB_JOB === 'cleanup' && /^[a-f0-9]{40}$/.test(environment.GITHUB_SHA ?? '')
    && environment.GITHUB_WORKFLOW_REF === 'jeep-jim/AvtoCena/.github/workflows/catalog-next-korea-retention.yml@refs/heads/main'
    && ['schedule','workflow_run','workflow_dispatch','push'].includes(environment.GITHUB_EVENT_NAME),'identity');
  const git = args => execFileSync('git',['--no-optional-locks',...args],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']});
  need(git(['rev-parse','HEAD']).trim() === environment.GITHUB_SHA,'head'); git(['diff','--quiet','--no-ext-diff','HEAD','--']);
  if (environment.GITHUB_EVENT_NAME === 'push') {
    // Reuse the source-only verifier: the marker must be the sole change on
    // top of an already-published controller. The existing retention policy,
    // lease, publication witnesses and host reader pins still authorize GC.
    verifyReadonlyInvocation({root,env:environment,markerPath:KOREA_RETENTION_MARKER,
      operation:KOREA_RETENTION_OPERATION});
  }
  if (environment.GITHUB_EVENT_NAME === 'workflow_dispatch') need(environment.EXPECTED_CONTROLLER_SHA === environment.GITHUB_SHA,'manual_source');
  if (environment.GITHUB_EVENT_NAME === 'workflow_run') {
    const event = JSON.parse(execFileSync('cat',[environment.GITHUB_EVENT_PATH],{encoding:'utf8'})),run = event.workflow_run;
    need(run?.name === 'Refresh independent Korea catalog' && run.path === '.github/workflows/catalog-next-korea-cycle.yml'
      && run.conclusion === 'success' && run.head_branch === 'main' && run.head_repository?.id === 1289722938
      && run.head_repository?.full_name === 'jeep-jim/AvtoCena','follower');
  }
  return {sourceSha:environment.GITHUB_SHA};
}

export async function runKoreaRetention({root = ROOT,environment = process.env} = {}) {
  const invocation = verifyKoreaRetentionInvocation({root,environment}),{plan,servingRuntimeShas} = await readKoreaPlans(root);
  const storage = createKoreaRegStorage({environment}); let manager,host,report,enqueued;
  try {
    await storage.assertPrivateBucket();
    manager = await createKoreaLeaseManager({storage,owner:{runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha}});
    const {state,lease} = manager;
    const [accepted,intent] = await Promise.all([state.read('accepted'),state.read('intent')]);
    if (!accepted.found) return report = {completed:true,status:'no_accepted_korea',published:false,deletedObjects:0};
    if (intent.value?.status === 'prepared') return report = {completed:true,status:'publication_pending',published:false,deletedObjects:0};
    enqueued = await enqueueKoreaRetention({state:manager.retentionState,lease,storage,intent,accepted});
    if (enqueued.completed !== true) throw Object.assign(Error(enqueued.errorCode ?? 'korea_retention_entry_enqueue_pending'),
      {storageDiagnostic:enqueued.storageDiagnostic});
    const directory = await fs.mkdtemp(path.join(await fs.realpath(environment.RUNNER_TEMP),'korea-retention-ssh-'));
    host = await openKoreaDataSsh({root,directory,privateKey:environment.SSH_PRIVATE_KEY});
    const observed = await host.call('observe',koreaServingObservationParameters(servingRuntimeShas));
    host.runtimeSha = checkedKoreaServingRuntimeObservation(observed,servingRuntimeShas);
    need(observed.pointer?.current?.generationId === accepted.value.current.generationId
      && observed.pointer?.current?.manifestSha256 === accepted.value.current.manifestSha256,'host_accepted');
    const readPins = createKoreaRetentionPinReader(host);
    const pins = await readPins();
    // The Korea lease prevents new publication during this pass. Existing pins
    // are conservatively retained; the host additionally re-scans FDs directly
    // before every generation removal, so a disappearing pin merely delays GC.
    report = enqueued.cleanupPending ? await maintainKoreaRetention({state:manager.retentionState,lease,storage,
      readPinnedGenerations:async () => pins,readCompletionPinnedGenerations:readPins,
      collectGeneration:args => collectKoreaGeneration({...args,storage,host,onProgress:log}),onProgress:log})
      : {version:1,kind:'korea-retention-report-v1',market:'korea',completed:true,status:'nothing_to_retire',published:false,
        pending:0,collected:0,deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0,
        completionReceiptsWritten:0,completionReceiptsReused:0,
        acceptedStateWrites:0,intentStateWrites:0,providerRequests:0,applicationBuilds:0};
    if (servingRuntimeShas.length > 1) {
      report.pricingRuntimeSha = plan.runtimeSha;
      report.servingRuntimeSha = host.runtimeSha;
    }
    if (!report.completed) log({phase:'korea_retention_generation_failed',...report});
    const knownCleanup = {storage,state:manager.retentionState,lease,
      runtimeSha:host.runtimeSha,
      verifyAcceptedPublication:({reference,nonce,runtimeSha}) => host.call('verify_reference',{runtimeSha,nonce,
        generation:{generationId:reference.generationId,manifestSha256:reference.manifestSha256}}),
      readPinnedGenerations:readPins,onProgress:log};
    report.failedSourceCleanup = await collectKnownFailedKoreaSource(knownCleanup);
    if (report.failedSourceCleanup.completed)
      report.abandonedGenerationCleanup = await collectKnownAbandonedKoreaGeneration(knownCleanup);
    for (const cleanup of [report.failedSourceCleanup,report.abandonedGenerationCleanup].filter(Boolean)) {
      for (const key of ['deletedObjects','deletedBytes','alreadyAbsentObjects'])
        report[key] = (report[key] ?? 0) + cleanup[key];
      if (!cleanup.completed) { report.completed = false; report.status = 'needs_reconciliation'; }
      else if (cleanup.deletedObjects > 0 && report.status === 'nothing_to_retire') report.status = 'complete';
    }
    return report;
  } catch (error) {
    report = {version:1,kind:'korea-retention-report-v1',market:'korea',completed:false,status:'needs_reconciliation',
      published:false,...koreaRetentionFailure(error,'korea_retention_entry_failed')};
    return report;
  } finally {
    if (host) try { await host.close(); } catch { if (report) report.hostSessionClosed = false; }
    if (manager) try { if (report) report.leaseReleased = await manager.close(); } catch { if (report) report.leaseReleased = false; }
    if (report) {
      if (enqueued) report.enqueue = {completed:enqueued.completed,enqueued:enqueued.enqueued,pending:enqueued.pending,
        completedReceiptsSkipped:enqueued.completedReceiptsSkipped};
      report.finishedAt = new Date().toISOString();
      await fs.writeFile(path.join(root,'catalog-next-korea-retention-report.json'),JSON.stringify(report,null,2) + '\n',{mode:0o600}); log(report);
    }
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3 && ['--verify','--run'].includes(process.argv[2]),'arguments');
    if (process.argv[2] === '--verify') { verifyKoreaRetentionInvocation(); log({phase:'korea_retention_verified',hostContacted:false}); }
    else { const report = await runKoreaRetention(); if (!report.completed) process.exitCode = 1; }
  } catch (error) { log({phase:'korea_retention_failed',...koreaRetentionFailure(error,'korea_retention_entry_failed')}); process.exitCode = 1; }
}
