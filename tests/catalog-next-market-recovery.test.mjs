import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recover} from '../scripts/catalog-next/market-recovery.mjs';
const sha='f'.repeat(40);
const run={id:100,workflow_id:3,run_attempt:1,head_repository:{full_name:'jeep-jim/AvtoCena'},
  path:'.github/workflows/catalog-next-china-daily.yml',event:'schedule',head_branch:'main',status:'completed',conclusion:'failure'};
const api=(r, others=[], writes=[])=>async (path,body)=>{
  if(body) return writes.push({path,body});
  if(path==='/commits/main') return {sha};
  if(path.includes('/runs?')) return {workflow_runs:[r,...others]};
  return {state:'active',path:r.path,id:r.workflow_id};
};
for(const m of ['china','europe','korea','uae','green','georgia','japan']) test('isolated bounded recovery '+m,async()=>{
  const file=m==='japan'?'japan-cached-detail-refresh.yml':m==='china'?'catalog-next-china-daily.yml':'catalog-next-'+m+'-cycle.yml';
  const r={...run,path:'.github/workflows/'+file}, writes=[];
  const workflow=readFileSync(r.path,'utf8');
  assert.match(workflow,/workflow_dispatch:[\s\S]+controller_sha:/);
  assert.ok(readFileSync('.github/workflows/catalog-next-market-recovery.yml','utf8').includes('- '+workflow.match(/^name: (.+)$/m)[1]+'\n'));
  await recover(r,api(r,[],writes));
  assert.deepEqual(writes,[{path:'/actions/workflows/'+file+'/dispatches',body:{ref:'main',
    inputs:{controller_sha:sha,...(['green','georgia'].includes(m)?{action:'cycle'}:{})}}}]);
});
test('no retries for intentional stops, other repositories, active jobs, completed replacements or bot retries',async()=>{
  for(const change of [{conclusion:'success'},{run_attempt:2},{head_repository:{}},{head_branch:'other'},{path:'x'}])
    await recover({...run,...change},assert.fail);
  for(const other of [{id:99,status:'queued'},{id:101,status:'completed',conclusion:'success'}])
    assert.equal(await recover(run,api(run,[other])),'covered');
  await assert.rejects(recover({...run,event:'workflow_dispatch',actor:{login:'github-actions[bot]'}},assert.fail),/automatic recovery failed/);
});

test('cancelled run needs positive job timeout evidence on the original attempt',async()=>{
  const r={...run,conclusion:'cancelled'};
  for(const [conclusion,id,count,expected] of [['cancelled',100,1,0],['failure',100,1,0],
    ['timed_out',101,1,0],['timed_out',100,2,0],['timed_out',100,1,1]]){
    const writes=[], handler=api(r,[],writes);
    await recover(r,(p,b)=>p==='/actions/runs/100/attempts/1/jobs?per_page=100'
      ? {total_count:count,jobs:[{run_id:id,status:'completed',conclusion}]}:handler(p,b));
    assert.equal(writes.length,expected);
  }
});
test('late cancellation, newer failure and race with another writer all suppress retry',async()=>{
  for(const other of [{id:101,status:'completed',conclusion:'cancelled'},
    {id:101,status:'completed',conclusion:'failure'},{id:99,status:'in_progress'},
    {...run,run_attempt:2}]){
    let reads=0; const writes=[], handler=api(run,[],writes);
    await recover(run,(p,b)=>p.includes('/runs?') && ++reads===2 ?
      {workflow_runs:other.id===100?[other]:[run,other]}:handler(p,b));
    assert.equal(writes.length,0);
  }
});
test('workflow and controller both handle cancelled runs',()=>{
  assert.match(readFileSync('.github/workflows/catalog-next-market-recovery.yml','utf8'),/"cancelled"/);
});
