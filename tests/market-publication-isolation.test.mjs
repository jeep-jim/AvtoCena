import {marketWriterGroup} from '../scripts/catalog-next/market-writer-group.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,cp,rm,readFile,writeFile,unlink,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readDataServingPlan} from '../scripts/catalog-next/data-serving-plan.mjs';
import {readChinaDailyPlans} from '../scripts/catalog-next/daily-entry.mjs';
import {readEuropePlans} from '../scripts/catalog-next/europe-prepare.mjs';
import {readKoreaPlans} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans} from '../scripts/catalog-next/uae-prepare.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {verifyJapanDetailRefreshInvocation,DETAIL_REFRESH_INVOCATION as aj} from '../scripts/catalog-next/japan-cached-detail-refresh-entry.mjs';
import {NATIVE_HEALTH_WORKFLOWS} from '../scripts/catalog-next/native-freshness.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const dir='.github/operations/catalog-next';
async function japan(folder) {
  const revision='a'.repeat(40);
  return verifyJapanDetailRefreshInvocation({root:folder,event:{schedule:aj.schedule},
    git:args=>args[0]==='rev-parse'?revision:'',
    environment:{GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:aj.repository,GITHUB_REPOSITORY_ID:aj.repositoryId,
      GITHUB_REF:aj.ref,GITHUB_WORKFLOW_REF:aj.workflowRef,GITHUB_JOB:aj.job,GITHUB_RUN_ATTEMPT:'1',
      GITHUB_RUN_ID:'123',GITHUB_SHA:revision,GITHUB_EVENT_NAME:'schedule'}});
}
const readers={china:readChinaDailyPlans,korea:readKoreaPlans,uae:readUaePlans,europe:readEuropePlans,
  georgia:readGeorgiaCyclePlans,green:readGreenCyclePlans,japan};
const markets=Object.keys(readers);
const all=folder=>Promise.allSettled(markets.map(market=>readers[market](folder)));
async function fixture(t){
  const folder=await mkdtemp(path.join(tmpdir(),'isolated-serving-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  await cp(path.join(root,dir),path.join(folder,dir),{recursive:true});
  return folder;
}

test('seven scheduled entry points have distinct queues and do not cancel running updates',async()=>{
  const groups=new Set();
  for(const market of markets){
    const workflow=await readFile(path.join(root,'.github/workflows',NATIVE_HEALTH_WORKFLOWS[market].file),'utf8');
    const group=marketWriterGroup(market,workflow);
    assert.ok(group && !groups.has(group),market);
    groups.add(group);
    assert.match(workflow,/^  cancel-in-progress: false$/m);
    assert.match(workflow,/^  schedule:/m);
  }
});

test('a broken web release cannot invalidate accepted data plans',async t=>{
  const folder=await fixture(t);
  const baseline=await all(folder);
  for(const [index,item] of baseline.entries())assert.equal(item.status,'fulfilled',markets[index]+': '+item.reason);
  const pending=path.join(folder,dir,'china-code-serving-plan.json');
  await writeFile(pending,'{unfinished');
  assert.deepEqual(await all(folder),baseline);
  await unlink(pending);
  assert.deepEqual(await all(folder),baseline);
});

for(const market of markets.filter(m=>m!=='japan')){
  test(market+' rejects its own damaged plan while all other entry points remain valid',async t=>{
    const folder=await fixture(t);
    const baseline=await all(folder);
    const file=path.join(folder,dir,'data-serving',market+'.json');
    const bytes=await readFile(file);
    const check=async()=>{
      const results=await all(folder);
      for(const [i,result] of results.entries()){
        if(markets[i]===market)assert.equal(result.status,'rejected',market);
        else {
          assert.equal(result.status,'fulfilled',markets[i]+': '+result.reason);
          assert.deepEqual(result,baseline[i]);
        }
      }
    };
    await writeFile(file,'{}');
    await check();
    await unlink(file);
    await check();
    await symlink('../china-code-serving-plan.json',file);
    await check();
    await unlink(file);
    await writeFile(file,bytes);
    assert.deepEqual(await all(folder),baseline);
  });
}
test('Japan has no feed-plan fallback and arbitrary paths are rejected',async()=>{
  for(const name of ['japan','../green','constructor',''])await assert.rejects(readDataServingPlan(root,name),/unknown_data_market/);
});

test('China contracts run outside the installation queue and only the dependent writer can touch production',async()=>{
  const read=name=>readFile(path.join(root,'.github/workflows',name+'.yml'),'utf8');
  const daily=await read('catalog-next-china-daily');
  const installer=await read('catalog-next-china-photo-release');
  const [prefix,contracts,prepare,writer]=daily.split(/^  (?:contracts|prepare|refresh):$/m);
  assert.deepEqual([...daily.matchAll(/^  (contracts|prepare|refresh):$/gm)].map(m=>m[1]),['contracts','prepare','refresh']);
  assert.match(prepare,/needs: contracts/);
  assert.match(prepare,/handoff: .*steps\.source\.outputs\.handoff/);
  assert.match(prepare,/AUTO_API_CHE168_KEY:/);
  assert.doesNotMatch(prepare,/SSH_PRIVATE_KEY|REGCLOUD_SSH_KEY|continue-on-error|concurrency:/);
  assert.match(writer,/CHINA_PREPARATION_HANDOFF: .*needs\.prepare\.outputs\.handoff/);
  assert.match(writer,/SSH_PRIVATE_KEY:/);
  assert.doesNotMatch(writer,/AUTO_API_CHE168_KEY|continue-on-error/);
  assert.match(prefix,/^  group: catalog-next-china-data$/m);
  assert.match(contracts,/run-china-daily-contracts\.sh/);
  assert.doesNotMatch(contracts,/secrets\.|environment:|--run\b|continue-on-error|concurrency:/);
  const [site,checks,release]=installer.split(/^  (?:contracts|release):$/m);
  assert.match(site,/^  group: catalog-next-site-code$/m);
  assert.match(checks,/tests\/catalog-next-\*\.test\.mjs tests\/release-speed-guard-contract\.test\.mjs/);
  assert.doesNotMatch(checks,/secrets\.|environment:|--run\b|continue-on-error|concurrency:/);
  assert.match(release,/needs: contracts\n    concurrency:\n      group: catalog-next-site-install\n      cancel-in-progress: false\n      queue: max/);
  assert.match(release,/verifyChinaCodeInvocation[\s\S]+--checkout[\s\S]+--verify[\s\S]+--build[\s\S]+SSH_PRIVATE_KEY/);
  assert.match(writer,/needs: prepare\n    concurrency:\n      group: catalog-next-china\n      cancel-in-progress: false\n      queue: max/);
  assert.match(writer,/environment: regcloud-staging/);
  assert.match(writer,/daily-entry\.mjs --run/);
  assert.doesNotMatch(writer,/run-china-daily-contracts\.sh/);
});

test('China contracts and site deployment cannot use each other’s job authority',async()=>{
  const {verifySiteContractInvocation,verifyChinaCodeInvocation}=await import('../scripts/catalog-next/code-entry.mjs');
  const env=job=>({environment:{GITHUB_JOB:job,
    GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/catalog-next-china-photo-release.yml@refs/heads/main'}});
  for(const [verify,job] of [[verifySiteContractInvocation,'contracts'],[verifyChinaCodeInvocation,'release']]){
    for(const other of ['contracts','refresh','release'])if(job!==other){
      assert.throws(()=>verify(env(other)),/china_code_entry_workflow/);
    }
    assert.throws(()=>verify(env(job)),/readonly_invocation_repository/);
  }
});

test('seven queues reject a missing, shared or cancellable Georgia writer lock',async()=>{
 const workflow=await readFile(path.join(root,'.github/workflows',NATIVE_HEALTH_WORKFLOWS.georgia.file),'utf8');
 assert.equal(marketWriterGroup('georgia',workflow),'catalog-next-georgia-state');
 for(const bad of [workflow.replace('catalog-next-georgia-state','catalog-next-china'),
  workflow.replace('      cancel-in-progress: false','      cancel-in-progress: true'),
  workflow.replace('queue: max','queue: single'),workflow.replace('github.run_id','github.ref')])
  assert.equal(marketWriterGroup('georgia',bad),undefined);
});
