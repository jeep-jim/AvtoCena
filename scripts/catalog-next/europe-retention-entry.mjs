import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createEuropeRegStorage} from './europe-reg-storage.mjs';
import {createEuropeLeaseManager} from './europe-cycle-entry.mjs';
import {readEuropePlans,europeServingObservationParameters,checkedEuropeServingRuntimeObservation} from './europe-prepare.mjs';
import {maintainEuropeRetention,enqueueEuropeRetention} from './europe-retention.mjs';
import {collectEuropeGeneration} from './europe-generation-gc.mjs';
import {openEuropeDataSsh} from './europe-data-ssh.mjs';
import {europeRetentionFailure} from './europe-retention-diagnostics.mjs';

const ROOT = fileURLToPath(new URL('../../',import.meta.url));
const need = (v,c) => { if (!v) throw Error('europe_retention_entry_' + c); };
const log = value => process.stdout.write(JSON.stringify(value) + '\n');

// The SSH protocol permits one outstanding command. Every caller still gets
// its own fresh observation; a failed observation stops the remaining lane.
export function createEuropeRetentionPinReader(host) {
  need(typeof host?.call === 'function','host');
  let lane = Promise.resolve();
  return () => {
    const observed = lane.then(async () => {
      const latest = await host.call('pins');
      need(latest.kind === 'europe-reader-pins-v1' && Array.isArray(latest.generations),'reader_pins');
      return latest.generations;
    });
    lane = observed.then(() => undefined);
    lane.catch(() => {});
    return observed;
  };
}

export function verifyEuropeRetentionInvocation({root = ROOT,environment = process.env} = {}) {
  need(environment.GITHUB_REPOSITORY === 'jeep-jim/AvtoCena' && environment.GITHUB_REPOSITORY_ID === '1289722938'
    && environment.GITHUB_REF === 'refs/heads/main' && environment.GITHUB_RUN_ATTEMPT === '1'
    && environment.GITHUB_JOB === 'cleanup' && /^[a-f0-9]{40}$/.test(environment.GITHUB_SHA ?? '')
    && environment.GITHUB_WORKFLOW_REF === 'jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-retention.yml@refs/heads/main'
    && ['schedule','workflow_run','workflow_dispatch'].includes(environment.GITHUB_EVENT_NAME),'identity');
  const git = args => execFileSync('git',['--no-optional-locks',...args],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']});
  need(git(['rev-parse','HEAD']).trim() === environment.GITHUB_SHA,'head'); git(['diff','--quiet','--no-ext-diff','HEAD','--']);
  if (environment.GITHUB_EVENT_NAME === 'workflow_dispatch') need(environment.EXPECTED_CONTROLLER_SHA === environment.GITHUB_SHA,'manual_source');
  if (environment.GITHUB_EVENT_NAME === 'workflow_run') {
    const event = JSON.parse(execFileSync('cat',[environment.GITHUB_EVENT_PATH],{encoding:'utf8'})),run = event.workflow_run;
    need(run?.name === 'Refresh independent EUROPE catalog' && run.path === '.github/workflows/catalog-next-europe-cycle.yml'
      && run.conclusion === 'success' && run.head_branch === 'main' && run.head_repository?.id === 1289722938
      && run.head_repository?.full_name === 'jeep-jim/AvtoCena','follower');
  }
  return {sourceSha:environment.GITHUB_SHA};
}

export async function runEuropeRetention({root = ROOT,environment = process.env} = {}) {
  const invocation = verifyEuropeRetentionInvocation({root,environment}),{plan,servingRuntimeShas} = await readEuropePlans(root);
  const storage = createEuropeRegStorage({environment}); let manager,host,report,enqueued;
  try {
    await storage.assertPrivateBucket();
    manager = await createEuropeLeaseManager({storage,owner:{runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha}});
    const {state,lease} = manager;
    const [accepted,intent] = await Promise.all([state.read('accepted'),state.read('intent')]);
    if (!accepted.found) return report = {completed:true,status:'no_accepted_europe',published:false,deletedObjects:0};
    if (intent.value?.status === 'prepared') return report = {completed:true,status:'publication_pending',published:false,deletedObjects:0};
    enqueued = await enqueueEuropeRetention({state:manager.retentionState,lease,storage,intent,accepted});
    if (enqueued.completed !== true) throw Object.assign(Error(enqueued.errorCode ?? 'europe_retention_entry_enqueue_pending'),
      {storageDiagnostic:enqueued.storageDiagnostic,immutableDiagnostic:enqueued.immutableDiagnostic});
    const directory = await fs.mkdtemp(path.join(await fs.realpath(environment.RUNNER_TEMP),'europe-retention-ssh-'));
    host = await openEuropeDataSsh({root,directory,privateKey:environment.SSH_PRIVATE_KEY});
    const observed = await host.call('observe',europeServingObservationParameters(servingRuntimeShas));
    host.runtimeSha = checkedEuropeServingRuntimeObservation(observed,servingRuntimeShas);
    need(observed.pointer?.current?.generationId === accepted.value.current.generationId
      && observed.pointer?.current?.manifestSha256 === accepted.value.current.manifestSha256,'host_accepted');
    const readPins = createEuropeRetentionPinReader(host);
    const pins = await readPins();
    // The Europe lease prevents new publication during this pass. Existing pins
    // are conservatively retained; the host additionally re-scans FDs directly
    // before every generation removal, so a disappearing pin merely delays GC.
    report = enqueued.cleanupPending ? await maintainEuropeRetention({state:manager.retentionState,lease,storage,
      readPinnedGenerations:async () => pins,readCompletionPinnedGenerations:readPins,
      collectGeneration:args => collectEuropeGeneration({...args,storage,host,onProgress:log}),onProgress:log})
      : {version:1,kind:'europe-retention-report-v1',market:'europe',completed:true,status:'nothing_to_retire',published:false,
        pending:0,collected:0,deletedObjects:0,deletedBytes:0,alreadyAbsentObjects:0,
        completionReceiptsWritten:0,completionReceiptsReused:0,
        acceptedStateWrites:0,intentStateWrites:0,providerRequests:0,applicationBuilds:0};
    if (servingRuntimeShas.length > 1) {
      report.pricingRuntimeSha = plan.runtimeSha;
      report.servingRuntimeSha = host.runtimeSha;
    }
    return report;
  } catch (error) {
    report = {version:1,kind:'europe-retention-report-v1',market:'europe',completed:false,status:'needs_reconciliation',
      published:false,...europeRetentionFailure(error,'europe_retention_entry_failed')};
    return report;
  } finally {
    if (host) try { await host.close(); } catch { if (report) report.hostSessionClosed = false; }
    if (manager) try { if (report) report.leaseReleased = await manager.close(); } catch { if (report) report.leaseReleased = false; }
    if (report) {
      if (enqueued) report.enqueue = {completed:enqueued.completed,enqueued:enqueued.enqueued,pending:enqueued.pending,
        completedReceiptsSkipped:enqueued.completedReceiptsSkipped};
      report.finishedAt = new Date().toISOString();
      await fs.writeFile(path.join(root,'catalog-next-europe-retention-report.json'),JSON.stringify(report,null,2) + '\n',{mode:0o600}); log(report);
    }
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3 && ['--verify','--run'].includes(process.argv[2]),'arguments');
    if (process.argv[2] === '--verify') { verifyEuropeRetentionInvocation(); log({phase:'europe_retention_verified',hostContacted:false}); }
    else { const report = await runEuropeRetention(); if (!report.completed) process.exitCode = 1; }
  } catch (error) { log({phase:'europe_retention_failed',...europeRetentionFailure(error,'europe_retention_entry_failed')}); process.exitCode = 1; }
}
