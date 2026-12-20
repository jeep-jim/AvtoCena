import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {runJapanCachedDetailRefresh, safeDetailRefreshError, DETAIL_REFRESH_PROOF_OPERATION} from './japan-cached-detail-refresh.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const DETAIL_REFRESH_INVOCATION = Object.freeze({
  repository: 'jeep-jim/AvtoCena', repositoryId: '1289722938', ref: 'refs/heads/main',
  workflowRef: 'jeep-jim/AvtoCena/.github/workflows/japan-cached-detail-refresh.yml@refs/heads/main',
  job: 'refresh', schedule: '17 * * * *', markerPath: '.github/market-runs/japan-cached-detail-refresh.json',
  operation: 'japan-cached-detail-refresh-v1', report: 'japan-cached-detail-refresh-report.json',
  proofOperation: DETAIL_REFRESH_PROOF_OPERATION,
});
const need = (value, code) => { if (!value) throw Error('japan_detail_refresh_' + code); };
const gitAt = root => args => {
  try { return execFileSync('/usr/bin/git', ['--no-optional-locks', '--no-replace-objects', '-c', 'core.fsmonitor=false', ...args],
    {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024,
      env: {PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'}}); }
  catch { throw Error('japan_detail_refresh_git_unverified'); }
};

export async function verifyJapanDetailRefreshInvocation({root = ROOT, environment = process.env,
  git = gitAt(root), event, verifyMarker = verifyReadonlyInvocation} = {}) {
  const p = DETAIL_REFRESH_INVOCATION;
  need(environment.GITHUB_ACTIONS === 'true' && environment.GITHUB_REPOSITORY === p.repository
    && environment.GITHUB_REPOSITORY_ID === p.repositoryId && environment.GITHUB_REF === p.ref
    && environment.GITHUB_WORKFLOW_REF === p.workflowRef && environment.GITHUB_JOB === p.job, 'workflow');
  need(environment.GITHUB_RUN_ATTEMPT === '1' && /^[1-9][0-9]{0,19}$/.test(environment.GITHUB_RUN_ID ?? ''), 'attempt');
  need(/^[a-f0-9]{40}$/.test(environment.GITHUB_SHA ?? '') && ['push', 'schedule', 'workflow_dispatch'].includes(environment.GITHUB_EVENT_NAME), 'event');
  const sourceSha = git(['rev-parse', '--verify', 'HEAD']).trim();
  need(sourceSha === environment.GITHUB_SHA, 'controller_identity');
  git(['diff', '--quiet', '--no-ext-diff', '--no-textconv', 'HEAD', '--']);
  let invocation;
  if (environment.GITHUB_EVENT_NAME === 'push') {
    let candidate; try { candidate = JSON.parse(git(['show', sourceSha + ':' + p.markerPath])); } catch { throw Error('japan_detail_refresh_marker_operation'); }
    // Only select between literal profiles here. The shared helper still checks
    // the entire marker schema, regular file, exact parent, single-path diff and
    // the real GitHub push transition; marker data cannot authorize new inputs.
    const operation = candidate?.operation === p.operation ? p.operation : candidate?.operation === p.proofOperation ? p.proofOperation : null;
    need(operation, 'marker_operation');
    // Reuse only its exact-parent / marker-only Git invariant. This operation
    // CAN cause ordinary supplier reads, application cache writes and checkpoint
    // CAS writes; it is deliberately not described as a read-only operation.
    invocation = {...verifyMarker({root, env: environment, markerPath: p.markerPath, operation}), operation};
  } else {
    if (event === undefined) {
      let bytes; try { bytes = await fs.readFile(environment.GITHUB_EVENT_PATH); } catch { throw Error('japan_detail_refresh_event_file'); }
      need(bytes.length > 0 && bytes.length <= 256 * 1024, 'event_size');
      try { event = JSON.parse(bytes.toString('utf8')); } catch { throw Error('japan_detail_refresh_event_file'); }
    }
    if (environment.GITHUB_EVENT_NAME === 'workflow_dispatch') {
      need(environment.GITHUB_ACTOR === 'github-actions[bot]' && event?.inputs?.controller_sha === sourceSha
        && Object.keys(event.inputs).length === 1, 'recovery_event');
    } else need(event?.schedule === p.schedule, 'schedule');
    invocation = {version: 1, event: environment.GITHUB_EVENT_NAME, sourceSha, approvedSourceSha: sourceSha, markerPath: null, operation: p.operation};
  }
  return {...invocation, runId: environment.GITHUB_RUN_ID, attempt: '1'};
}

export async function runJapanDetailRefreshEntry({root = ROOT, environment = process.env,
  verify = verifyJapanDetailRefreshInvocation, run = runJapanCachedDetailRefresh} = {}) {
  const invocation = await verify({root, environment});
  const report = await run({invocation, environment});
  const bytes = JSON.stringify(report) + '\n'; need(Buffer.byteLength(bytes) <= 32 * 1024, 'report_size');
  await fs.writeFile(path.join(root, DETAIL_REFRESH_INVOCATION.report), bytes, {flag: 'wx', mode: 0o600});
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.length === 3 && ['--verify', '--refresh'].includes(process.argv[2]), 'arguments');
    if (process.argv[2] === '--verify') process.stdout.write(JSON.stringify({verified: true,
      invocation: await verifyJapanDetailRefreshInvocation(), operationMayRefreshSupplierDetails: true}) + '\n');
    else {
      const report = await runJapanDetailRefreshEntry(); process.stdout.write(JSON.stringify(report) + '\n');
      if (['failed', 'stopped_unconfirmed'].includes(report.status) || report.error) process.exitCode = 1;
    }
  } catch (error) { process.stderr.write(safeDetailRefreshError(error) + '\n'); process.exitCode = 1; }
}
