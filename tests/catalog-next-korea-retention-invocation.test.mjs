import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {verifyKoreaRetentionInvocation,KOREA_RETENTION_MARKER,KOREA_RETENTION_OPERATION}
  from '../scripts/catalog-next/korea-retention-entry.mjs';

async function fixture(t,{codeChange=false,operation=KOREA_RETENTION_OPERATION}={}) {
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'korea-retention-invocation-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','-q');git('config','user.name','Retention fixture');git('config','user.email','retention@example.invalid');
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});
  await fs.writeFile(path.join(root,'controller.mjs'),'export const version=1;\n');
  git('add','.');git('commit','-qm','Reviewed controller');const before=git('rev-parse','HEAD');
  await fs.writeFile(path.join(root,KOREA_RETENTION_MARKER),JSON.stringify({version:1,operation,approvedSourceSha:before})+'\n');
  if(codeChange)await fs.writeFile(path.join(root,'controller.mjs'),'export const version=2;\n');
  git('add','.');git('commit','-qm','Request existing Korea retention');const after=git('rev-parse','HEAD');
  const eventPath=path.join(root,'event.json');
  const event={before,after,ref:'refs/heads/main',created:false,deleted:false,forced:false};
  await fs.writeFile(eventPath,JSON.stringify(event));
  const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
    GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'cleanup',GITHUB_SHA:after,
    GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/catalog-next-korea-retention.yml@refs/heads/main',
    GITHUB_EVENT_NAME:'push',GITHUB_EVENT_PATH:eventPath};
  return {root,git,before,after,event,eventPath,environment};
}

test('Korea retention admits only a marker on an already-published exact controller',async t=>{
  const f=await fixture(t);
  assert.deepEqual(verifyKoreaRetentionInvocation(f),{sourceSha:f.after});
  assert.equal(f.git('diff','--name-only',f.before,f.after),KOREA_RETENTION_MARKER);
});

test('Korea retention marker cannot change controller code or select another operation',async t=>{
  for(const [name,options,error] of [
    ['controller mutation',{codeChange:true},/marker_only_diff/],
    ['foreign operation',{operation:'delete-all-korea'},/marker_contract/],
  ])await t.test(name,async t=>{
    const f=await fixture(t,options);assert.throws(()=>verifyKoreaRetentionInvocation(f),error);
  });
});

test('Korea retention rejects combined installation pushes, forced transitions and dirty sources',async t=>{
  const f=await fixture(t);
  for(const change of [{before:'0'.repeat(40)},{after:'f'.repeat(40)},{forced:true},{created:true},{deleted:true},{ref:'refs/heads/other'}]){
    await fs.writeFile(f.eventPath,JSON.stringify({...f.event,...change}));
    assert.throws(()=>verifyKoreaRetentionInvocation(f),/push_transition/);
  }
  await fs.writeFile(f.eventPath,JSON.stringify(f.event));
  await fs.writeFile(path.join(f.root,'controller.mjs'),'export const version=3;\n');
  assert.throws(()=>verifyKoreaRetentionInvocation(f));
});

test('Korea retention keeps repository, job, main and first-attempt boundaries',async t=>{
  const f=await fixture(t);
  for(const change of [{GITHUB_REPOSITORY:'other/AvtoCena'},{GITHUB_REPOSITORY_ID:'1'},
    {GITHUB_REF:'refs/heads/other'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'other'},
    {GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/other.yml@refs/heads/main'},
    {GITHUB_EVENT_NAME:'pull_request'},{GITHUB_SHA:'f'.repeat(40)}]){
    assert.throws(()=>verifyKoreaRetentionInvocation({...f,environment:{...f.environment,...change}}),/identity|head/);
  }
});

test('existing scheduled, exact manual and successful follower invocation remain unchanged',async t=>{
  const f=await fixture(t);
  const check=extra=>verifyKoreaRetentionInvocation({...f,environment:{...f.environment,...extra}});
  assert.deepEqual(check({GITHUB_EVENT_NAME:'schedule'}),{sourceSha:f.after});
  assert.deepEqual(check({GITHUB_EVENT_NAME:'workflow_dispatch',EXPECTED_CONTROLLER_SHA:f.after}),{sourceSha:f.after});
  assert.throws(()=>check({GITHUB_EVENT_NAME:'workflow_dispatch',EXPECTED_CONTROLLER_SHA:f.before}),/manual_source/);
  const run={name:'Refresh independent Korea catalog',path:'.github/workflows/catalog-next-korea-cycle.yml',
    conclusion:'success',head_branch:'main',head_repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'}};
  await fs.writeFile(f.eventPath,JSON.stringify({workflow_run:run}));
  assert.deepEqual(check({GITHUB_EVENT_NAME:'workflow_run'}),{sourceSha:f.after});
  await fs.writeFile(f.eventPath,JSON.stringify({workflow_run:{...run,conclusion:'failure'}}));
  assert.throws(()=>check({GITHUB_EVENT_NAME:'workflow_run'}),/follower/);
});
