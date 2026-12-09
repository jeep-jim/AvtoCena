import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {verifyEuropeInvocation} from '../scripts/catalog-next/europe-cycle-entry.mjs';
import {verifyEuropeRetentionInvocation} from '../scripts/catalog-next/europe-retention-entry.mjs';

const workflowDirectory=new URL('../.github/workflows/',import.meta.url);
async function workflow(name){
  const source=await fs.readFile(new URL(name,workflowDirectory),'utf8');
  const declared=source.match(/^name: ([^\r\n]+)$/m)?.[1];
  assert.ok(declared,'the actual workflow must declare one name');
  return {source,name:declared};
}
async function fixture(t){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'europe-invocation-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','-q','--initial-branch=main');git('config','user.name','Europe invocation fixture');
  git('config','user.email','europe-invocation@example.invalid');
  await fs.writeFile(path.join(root,'controller.mjs'),'export const reviewed=true;\n');
  git('add','.');git('commit','-qm','Reviewed controller');
  const sha=git('rev-parse','HEAD'),eventPath=path.join(root,'event.json');
  const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
    GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:sha,GITHUB_EVENT_PATH:eventPath};
  const writeRun=run=>fs.writeFile(eventPath,JSON.stringify({workflow_run:run}));
  const profile=(job,event)=>({...environment,GITHUB_JOB:job==='cycle'?'cycle':'cleanup',GITHUB_EVENT_NAME:event,
    GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-'+job+'.yml@refs/heads/main'});
  const check=(job,env)=>job==='cycle'?verifyEuropeInvocation({root,environment:env,finalize:env.GITHUB_EVENT_NAME==='workflow_run'})
    :verifyEuropeRetentionInvocation({root,environment:env});
  return {root,sha,writeRun,profile,check};
}

test('actual workflow names authorize release finalization and its exact Europe retention follower',async t=>{
  const f=await fixture(t),release=await workflow('catalog-next-china-photo-release.yml'),cycle=await workflow('catalog-next-europe-cycle.yml'),
    retention=await workflow('catalog-next-europe-retention.yml');
  assert(cycle.source.includes("workflows: ['"+release.name+"']"));
  assert(retention.source.includes("workflows: ['"+cycle.name+"']"));
  for(const [job,name,file] of [['cycle',release.name,'catalog-next-china-photo-release.yml'],
    ['retention',cycle.name,'catalog-next-europe-cycle.yml']]){
    await f.writeRun({name,path:'.github/workflows/'+file,conclusion:'success',head_branch:'main',run_attempt:1,
      head_repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'}});
    assert.equal(f.check(job,f.profile(job,'workflow_run')).sourceSha,f.sha);
  }
});

test('follower names remain case sensitive and foreign paths, repositories and failed outcomes stay rejected',async t=>{
  const f=await fixture(t),release=await workflow('catalog-next-china-photo-release.yml'),cycle=await workflow('catalog-next-europe-cycle.yml');
  for(const [job,name,file] of [['cycle',release.name,'catalog-next-china-photo-release.yml'],
    ['retention',cycle.name,'catalog-next-europe-cycle.yml']]){
    const run={name,path:'.github/workflows/'+file,conclusion:'success',head_branch:'main',run_attempt:1,
      head_repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'}};
    for(const changed of [{name:name.toLowerCase()},{path:'.github/workflows/foreign.yml'},
      {conclusion:'failure'},{head_branch:'other'},{head_repository:{id:1,full_name:'jeep-jim/AvtoCena'}},
      {head_repository:{id:1289722938,full_name:'other/AvtoCena'}},...(job==='cycle'?[{run_attempt:2}]:[])]){
      await f.writeRun({...run,...changed});
      assert.throws(()=>f.check(job,f.profile(job,'workflow_run')),/release_event|follower/);
    }
  }
});

test('scheduled and exact manual Europe entries preserve main, first attempt and clean controller boundaries',async t=>{
  const f=await fixture(t);
  for(const job of ['cycle','retention']){
    const scheduled=f.profile(job,'schedule');
    assert.equal(f.check(job,scheduled).sourceSha,f.sha);
    assert.equal(f.check(job,{...f.profile(job,'workflow_dispatch'),EXPECTED_CONTROLLER_SHA:f.sha}).sourceSha,f.sha);
    assert.throws(()=>f.check(job,{...f.profile(job,'workflow_dispatch'),EXPECTED_CONTROLLER_SHA:'f'.repeat(40)}));
    for(const changed of [{GITHUB_REPOSITORY:'other/AvtoCena'},{GITHUB_REPOSITORY_ID:'1'},
      {GITHUB_REF:'refs/heads/other'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'other'},
      {GITHUB_WORKFLOW_REF:scheduled.GITHUB_WORKFLOW_REF.replace('@refs/heads/main','@refs/heads/other')},
      {GITHUB_SHA:'f'.repeat(40)},{GITHUB_EVENT_NAME:'pull_request'}]){
      assert.throws(()=>f.check(job,{...scheduled,...changed}));
    }
  }
  await fs.writeFile(path.join(f.root,'controller.mjs'),'export const reviewed=false;\n');
  for(const job of ['cycle','retention'])assert.throws(()=>f.check(job,f.profile(job,'schedule')));
});
