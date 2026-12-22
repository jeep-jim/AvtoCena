import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const repo = 'jeep-jim/AvtoCena';
const targets = new Map([
  ['catalog-next-china-daily.yml','china'],
  ...['korea','uae','europe','green','georgia'].map(m => ['catalog-next-'+m+'-cycle.yml',m]),
  ['japan-cached-detail-refresh.yml','japan']
]);

// A fresh dispatch gets its own run id and must go through the normal due,
// ownership, pending-generation and acceptance checks. Never retry a retry.
export async function recover(run, api) {
  if (run.head_branch !== 'main' || run.head_repository?.full_name !== repo ||
      run.status !== 'completed' || !['cancelled','failure','timed_out','startup_failure'].includes(run.conclusion) ||
      !['push','schedule','workflow_dispatch','workflow_run'].includes(run.event) ||
      run.run_attempt !== 1 || !Number.isSafeInteger(run.id)) return 'ineligible';
  const file = run.path?.split('/').at(-1);
  const market = targets.get(file);
  if (!market || run.path !== '.github/workflows/'+file) return 'unknown';
  if (run.event === 'workflow_dispatch' && run.actor?.login === 'github-actions[bot]') {
    throw Error(market+': automatic recovery failed, inspect run '+run.id);
  }
  const base = '/actions/workflows/'+file;
  const definition = await api(base);
  if (definition.id !== run.workflow_id || definition.path !== run.path || definition.state !== 'active')
    throw Error('workflow identity or state changed');
  // Cancellation alone never authorizes restarting a stopped run.
  if (run.conclusion === 'cancelled') {
    const jobs = await api('/actions/runs/'+run.id+'/attempts/1/jobs?per_page=100');
    if (!Array.isArray(jobs.jobs) || jobs.jobs.length !== jobs.total_count ||
        !jobs.jobs.every(j=>j.run_id===run.id && j.status==='completed') ||
        !jobs.jobs.some(j=>j.conclusion==='timed_out')) return 'cancelled without confirmed timeout';
  }
  const recent = await api(base+'/runs?branch=main&per_page=100');
  const original = recent.workflow_runs.find(r=>r.id===run.id);
  if (!original || original.run_attempt !== 1 || original.conclusion !== run.conclusion) return 'superseded';
  if (recent.workflow_runs.some(r => r.id !== run.id && (r.status !== 'completed'
    || r.id > run.id))) return 'covered';
  const {sha} = await api('/commits/main');
  if (!/^[0-9a-f]{40}$/.test(sha)) throw Error('missing controller revision');
  // Look for a new writer even when it was queued after the first read.
  const check = await api(base+'/runs?branch=main&per_page=100');
  if (!check.workflow_runs.some(r=>r.id===run.id && r.run_attempt===1 && r.conclusion===run.conclusion)
      || check.workflow_runs.some(r=>r.id>run.id || r.status!=='completed')) return 'covered';
  const inputs = {controller_sha:sha};
  if (market === 'green' || market === 'georgia') inputs.action = 'cycle';
  await api(base+'/dispatches',{ref:'main',inputs});
  return market+': recovery dispatched for '+run.id;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const e = process.env;
  if (e.GITHUB_REPOSITORY !== repo || e.GITHUB_REF !== 'refs/heads/main' ||
      e.GITHUB_EVENT_NAME !== 'workflow_run' || e.GITHUB_RUN_ATTEMPT !== '1') throw Error('unexpected invocation');
  const {workflow_run: run} = JSON.parse(await readFile(e.GITHUB_EVENT_PATH,'utf8'));
  console.log(await recover(run,async (path, body)=>{
    const response = await fetch('https://api.github.com/repos/'+repo+path,{
      headers:{Authorization:'Bearer '+e.GH_TOKEN,Accept:'application/vnd.github+json','Content-Type':'application/json'},
      method:body?'POST':'GET',body:body && JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000)});
    if (!response.ok) throw Error('GitHub '+response.status+' '+path);
    return body ? null : response.json();
  }));
}
