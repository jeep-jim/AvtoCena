import {pathToFileURL} from 'node:url';

const repository = 'jeep-jim/AvtoCena';
const repositoryId = 1289722938;
const nativeWorkflow = 'aleado-japan-cycle.yml';
const workflowId = 467626409;
const readerBlob = '36e5094d812182832bceef617af24093da51ea24';
const windowStart = '2026-12-26T22:00:00Z';
const windowEnd = '2026-12-27T17:00:00Z';
const transportStep = 'Validate live Japan pricing settings before activating the selected section';
const failed = {
  id: 52095832129, job: 161085075137, event: 'workflow_dispatch', conclusion: 'failure',
  sha: '2c662771f379685613b855d4179f85a4e71431c3',
};
const preflight = {
  id: 52103810660, job: 161110688887, event: 'push', conclusion: 'success',
  sha: '2843f2da433f73c226416754e427648e61c0fdf2',
};
const sha = /^[0-9a-f]{40}$/;
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

function requireFact(ok, code) {
  if (!ok) throw new Error(code);
}

function exactRun(run, expected) {
  return run?.id === expected.id && run.workflow_id === workflowId
    && run.path === '.github/workflows/' + nativeWorkflow && run.head_repository?.id === repositoryId
    && run.head_branch === 'main' && run.run_attempt === 1 && run.status === 'completed'
    && run.event === expected.event && run.conclusion === expected.conclusion && run.head_sha === expected.sha
    && timestamp.test(run.created_at) && run.created_at >= windowStart && run.created_at < windowEnd;
}

function exactTransport(result, expected) {
  return Array.isArray(result?.jobs) && result.jobs.some(job => job.id === expected.job
    && job.name === 'transport' && job.status === 'completed' && job.conclusion === expected.conclusion
    && Array.isArray(job.steps) && job.steps.some(step => step.name === transportStep
      && step.status === 'completed' && step.conclusion === expected.conclusion));
}

export function failedBeforeSshSession(log) {
  return typeof log === 'string' && log.length <= 1_000_000 && log.split(/\r?\n/).some((line, index, rows) =>
    /^\S+ ssh: connect to host [^\s]+ port 22: Connection timed out$/.test(line)
    && /^\S+ ##\[error\]Process completed with exit code 255\.$/.test(rows[index + 1] ?? ''));
}

function canDispatch(recent, known) {
  requireFact(Array.isArray(recent?.workflow_runs), 'run_list_unavailable');
  const runs = recent.workflow_runs;
  requireFact(runs.some(run => exactRun(run, failed)) && runs.some(run => exactRun(run, preflight)), 'history_changed');
  for (const run of runs) {
    requireFact(Number.isSafeInteger(run.id) && timestamp.test(run.created_at)
      && typeof run.event === 'string' && typeof run.status === 'string', 'run_list_incomplete');
    if (run.event === 'push' || run.event === 'pull_request') continue;
    if (run.status !== 'completed') return false;
    if (run.id === known.id) continue;
    if (run.id > known.id || run.created_at >= known.created_at
      || (run.created_at >= windowStart && run.conclusion === 'success')) return false;
  }
  return true;
}

export async function retryTrades({env, api, now = () => new Date()}) {
  requireFact(env.GITHUB_REPOSITORY === repository && env.GITHUB_REPOSITORY_ID === String(repositoryId)
    && env.GITHUB_REF === 'refs/heads/main' && env.GITHUB_EVENT_NAME === 'push'
    && env.GITHUB_RUN_ATTEMPT === '1' && sha.test(env.GITHUB_SHA ?? ''), 'unexpected_invocation');
  const currentWindow = () => {
    const t = now().toISOString();
    return t >= '2026-12-27T12:00:00.000Z' && t < '2026-12-27T17:00:00.000Z';
  };
  if (!currentWindow()) return 'window_closed';
  const [, original, verified, originalJobs, preflightJobs, originalLog, preflightLog] = await Promise.all([
    api('/actions/workflows/' + nativeWorkflow).then(w => requireFact(w?.id === workflowId && w.state === 'active', 'workflow_changed')),
    api('/actions/runs/' + failed.id), api('/actions/runs/' + preflight.id),
    api('/actions/runs/' + failed.id + '/jobs'), api('/actions/runs/' + preflight.id + '/jobs'),
    api('/actions/jobs/' + failed.job + '/logs', {text: true}),
    api('/actions/jobs/' + preflight.job + '/logs', {text: true}),
  ]);
  requireFact(exactRun(original, failed) && exactRun(verified, preflight)
    && verified.created_at > original.created_at && exactTransport(originalJobs, failed)
    && exactTransport(preflightJobs, preflight), 'transport_proof_changed');
  requireFact(failedBeforeSshSession(originalLog) && typeof preflightLog === 'string'
    && preflightLog.length <= 1_000_000 && /^\S+ aleado_preflight_ok\r?$/m.test(preflightLog), 'transport_not_proved');
  const root = '/actions/workflows/' + nativeWorkflow;
  const head = await api('/git/ref/heads/main');
  requireFact(head?.object?.sha === env.GITHUB_SHA, 'main_changed');
  const reader = await api('/contents/.github/workflows/' + nativeWorkflow + '?ref=' + env.GITHUB_SHA);
  requireFact(reader?.sha === readerBlob, 'reader_changed');
  const recent = await api(root + '/runs?branch=main&per_page=50');
  if (!canDispatch(recent, original)) return 'covered';
  if (!currentWindow()) return 'window_closed';
  await api(root + '/dispatches', {method: 'POST', body: {ref: 'main', inputs: {section: 'trades'}}});
  return 'dispatched';
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const token = process.env.GH_TOKEN;
  const allowed = new Set(['unexpected_invocation', 'workflow_changed', 'transport_proof_changed',
    'transport_not_proved', 'run_list_unavailable', 'run_list_incomplete', 'history_changed',
    'main_changed', 'reader_changed', 'github_read_failed', 'dispatch_unconfirmed']);
  try {
    requireFact(typeof token === 'string' && token.length > 0, 'unexpected_invocation');
    const api = async (suffix, {method = 'GET', body, text = false} = {}) => {
      const response = await fetch('https://api.github.com/repos/' + repository + suffix, {
        method, headers: {Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28', ...(body ? {'Content-Type': 'application/json'} : {})},
        ...(body ? {body: JSON.stringify(body), redirect: 'error'} : {}), signal: AbortSignal.timeout(25_000),
      });
      if (method === 'POST') return requireFact(response.status === 204, 'dispatch_unconfirmed');
      requireFact(response.ok, 'github_read_failed');
      return text ? response.text() : response.json();
    };
    console.log('Aleado transport recovery ' + await retryTrades({env: process.env, api}));
  } catch (error) {
    console.error('Aleado transport recovery: ' + (allowed.has(error?.message) ? error.message : 'github_request_failed'));
    process.exitCode = 1;
  }
}
