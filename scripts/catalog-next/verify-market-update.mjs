// Read-only preflight for a single data job. Do not import the other jobs or
// open storage sessions. Production writers still require their own lease.
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {COLLECTION_WORKFLOWS,COLLECTION_SOURCES} from '../../apps/web/lib/catalog/collection-controls-schema.ts';
import {readDataServingPlan} from './data-serving-plan.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const checks={
  china:async()=> (await import('./daily-entry.mjs')).readChinaDailyPlans(root),
  korea:async()=> (await import('./korea-prepare.mjs')).readKoreaPlans(root),
  europe:async()=> (await import('./europe-prepare.mjs')).readEuropePlans(root),
  uae:async()=> (await import('./uae-prepare.mjs')).readUaePlans(root),
  georgia:async()=> (await import('./georgia-cycle-entry.mjs')).readGeorgiaCyclePlans(root),
  green:async()=> (await import('./green-cycle-entry.mjs')).readGreenCyclePlans(root),
};
const market=process.argv[2];
if(process.argv.length!==3||!(market==='japan'||Object.hasOwn(checks,market)))throw Error('unknown_market');
const file=COLLECTION_WORKFLOWS[market];
const workflow=await readFile(path.join(root,'.github/workflows',file),'utf8');
// Georgia coalesces only identical timer wake-ups at workflow level while
// every writer (timer, marker and manual finalize) still waits on one
// permanent state lane. Validate the writer lane here; the wake-up key is
// intentionally unique for non-scheduled invocations.
const jobQueue=market==='georgia';
const group=workflow.match(jobQueue?/^      group: (catalog-next-georgia-state)$/m:/^  group: (\S+)$/m)?.[1];
const cancelPattern=jobQueue?/^      cancel-in-progress: false$/m:/^  cancel-in-progress: false$/m;
if(!group||!cancelPattern.test(workflow)||!/^  schedule:/m.test(workflow))throw Error('market_queue_invalid');
if(!COLLECTION_SOURCES.some(row=>row.market===market))throw Error('missing_source');
const report={market,file,group};
if(market==='japan'){
  const {DETAIL_REFRESH_INVOCATION:job}=await import('./japan-cached-detail-refresh-entry.mjs');
  if(!job.workflowRef.endsWith('/'+file+'@refs/heads/main')||!workflow.includes("cron: '"+job.schedule+"'"))
    throw Error('japan_cache_schedule_mismatch');
  report.scope='existing-detail-cache';
}else{
  const plan=await readDataServingPlan(root,market);
  const accepted=await checks[market]();
  const versions=market==='china'?accepted.servingPlans.map(row=>row.runtimeSha):accepted.servingRuntimeShas;
  if(!versions.includes(plan.runtimeSha)||!versions.includes(plan.retainedRuntime))
    throw Error('unverified_serving_or_rollback_version');
  report.scope='data';
  report.runtime=plan.runtimeSha;
  report.rollback=plan.retainedRuntime;
}
console.log(JSON.stringify(report));
