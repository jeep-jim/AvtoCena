import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {georgiaEntryFixture} from './helpers/georgia-entry-fixture.mjs';
import {GEORGIA_CYCLE_WORKFLOW,GEORGIA_CYCLE_MARKER} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {GEORGIA_RETENTION_WORKFLOW} from '../scripts/catalog-next/georgia-retention-entry.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const workflow=kind=>fs.readFile(path.join(root,'.github/workflows/catalog-next-georgia-'+kind+'.yml'),'utf8');

test('native Georgia state writers share a permanent lane while private preparation owns a separate lane',async()=>{
 const [cycle,retention,preparation]=await Promise.all(['cycle','retention','preparation'].map(workflow));
 assert(cycle.includes("  group: catalog-next-georgia-wake-${{ github.event_name == 'schedule' && 'timer' || github.run_id }}\n  cancel-in-progress: false\njobs:"));
 assert.match(cycle,/jobs:\n  cycle:\n(?:    #[^\n]*\n)*    concurrency:\n      group: catalog-next-georgia-state\n      cancel-in-progress: false\n      queue: max\n    if:/);
 assert.match(retention,/concurrency:\n  group: catalog-next-georgia-state\n  cancel-in-progress: false\n  queue: max\n/);
 assert.match(preparation,/concurrency:\n  group: catalog-next-georgia-preparation\n  cancel-in-progress: false\n  queue: max\n/);
 assert(cycle.includes('paths: ['+GEORGIA_CYCLE_MARKER+']'));
 assert.equal(GEORGIA_CYCLE_WORKFLOW,'jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-cycle.yml@refs/heads/main');
 assert.equal(GEORGIA_RETENTION_WORKFLOW,'jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-retention.yml@refs/heads/main');
 assert.match(cycle,/name: Refresh independent Georgia catalog\non:/);
 assert.match(cycle,/      queue: max\n    if: github.repository_id == '1289722938' && github.ref == 'refs\/heads\/main' && github.run_attempt == '1'/);
 assert(cycle.includes('options: [cycle, finalize]'));
 assert(cycle.includes('EXPECTED_CONTROLLER_SHA: ${{ inputs.controller_sha }}'));
 assert(cycle.includes('GEORGIA_CYCLE_ACTION: ${{ inputs.action }}'));
 assert.match(retention,/jobs:\n  cleanup:/);
 assert(retention.includes("workflows: ['Refresh independent Georgia catalog']"));
 for(const expected of ["github.repository_id == '1289722938'","github.ref == 'refs/heads/main'","github.run_attempt == '1'",
  "github.event.workflow_run.conclusion == 'success'","github.event.workflow_run.run_attempt == 1",
  "github.event.workflow_run.head_branch == 'main'","github.event.workflow_run.head_repository.id == 1289722938"])
  assert(retention.includes(expected),expected);
 for(const [kind,value]of [['cycle',cycle],['retention',retention]]){
  assert(value.includes('permissions:\n  contents: read\n'));
  assert(value.includes('environment: regcloud-staging'));
  assert(value.includes('fetch-depth: 2\n          persist-credentials: false'));
  assert(value.includes('actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683'));
  assert(value.includes('actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020'));
  assert(value.includes('actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02'));
  const verify=value.indexOf('scripts/catalog-next/georgia-'+kind+'-entry.mjs --verify');
  const credentials=value.indexOf('secrets.REGCLOUD_');
  assert(verify>=0&&credentials>verify);
  assert(value.slice(0,credentials).includes('tests/catalog-next-georgia-operational-workflows.test.mjs'));
  assert(value.slice(0,credentials).includes('tests/catalog-legacy-georgia-retirement.test.mjs'));
  assert(value.includes('YC_OBJECT_STORAGE_ENDPOINT: https://s3.regru.cloud'));
  assert(value.includes('YC_OBJECT_STORAGE_PREFIX: migration-staging/full-20261011/'));
  assert.equal((value.match(/secrets\./g)||[]).length,3);
  assert(value.includes('catalog-next-georgia-'+kind+'-report.json\n            catalog-next-georgia-'+kind+'-report.json.sha256'));
  assert.equal((value.match(/uses: actions\/upload-artifact@/g)||[]).length,1);
  const parts=value.split('      - name: Select post-publication field diagnostics for marker pushes only');
  assert(!parts[0].includes('continue-on-error:'),'no publication step may ignore failures');
  if(kind==='cycle'){
   assert.equal(parts.length,2);
   assert(parts[0].includes('georgia-cycle-entry.mjs --run'));
   assert(!parts[0].includes('playwright')&&!parts[0].includes('georgia-field-live'));
   assert(parts[1].includes("if: github.event_name == 'push'"));
   assert(!parts[1].includes('secrets.')&&!parts[1].includes('georgia-cycle-entry.mjs'));
   assert.equal((parts[1].match(/continue-on-error: true/g)||[]).length,3);
  }
  for(const forbidden of ['pull_request:','workflow_call:','contents: write','cancel-in-progress: true',
   'curl ','aws ','delete-prefix','REGCLOUD_SSH_KEY }}\n        run: echo'])assert(!value.includes(forbidden),forbidden);
  const commands=value.split(/\n        run: (?:\|\n)?/).slice(1).map(text=>text.split(/\n      - /,1)[0]);
  assert(commands.every(text=>!text.includes('${{')),'untrusted inputs never interpolate into shell commands');
 }
 assert(!retention.includes('--checkout'));
 assert(cycle.indexOf('--checkout')<cycle.indexOf('secrets.REGCLOUD_'));
});

async function cliFixture(t){
 const f=await georgiaEntryFixture(t,{bootstrap:false,generations:0});
 const directory=path.join(f.root,'scripts/catalog-next');await fs.mkdir(directory,{recursive:true});
 const cyclePath=path.join(directory,'georgia-cycle-entry.mjs'),retentionPath=path.join(directory,'georgia-retention-entry.mjs');
 for(const [kind,destination]of [['cycle',cyclePath],['retention',retentionPath]]){
  const filename=path.join(root,'scripts/catalog-next/georgia-'+kind+'-entry.mjs');
  const source=(await fs.readFile(filename,'utf8')).replace(/(\bfrom\s*|\bimport\s*\()(['"])(\.{1,2}\/[^'"\n]+)\2/g,
   (_,prefix,quote,specifier)=>prefix+quote+pathToFileURL(kind==='retention'&&specifier==='./georgia-cycle-entry.mjs'
    ?cyclePath:path.resolve(path.dirname(filename),specifier)).href+quote);
  await fs.writeFile(destination,source);
 }
 const run=(kind,environment={},mode='--verify')=>{
  const result=spawnSync(process.execPath,['--import','tsx','--import',path.join(root,'tests/helpers/offline-fetch.mjs'),
   kind==='cycle'?cyclePath:retentionPath,mode],{cwd:root,env:{PATH:process.env.PATH,...f.environment,...environment},
    encoding:'utf8',timeout:30000,maxBuffer:1024*1024});
  assert.equal(result.error,undefined);assert.equal(result.signal,null);
  assert.doesNotMatch(result.stdout+result.stderr,/test_live_fetch_blocked|synthetic-key|synthetic-secret/);
  return {status:result.status,report:JSON.parse(result.stdout.trim())};
 };
 return {...f,run};
}

test('actual cycle CLI accepts its marker and exact manual controller, and finalization skips checkout',async t=>{
 const f=await cliFixture(t);
 const pushed=f.run('cycle');assert.equal(pushed.status,0);assert.equal(pushed.report.verified,true);
 assert.equal(pushed.report.invocation.action,'cycle');assert.equal(pushed.report.bootstrapPinned,false);
 assert.equal(f.plan.minimumYear,2015);assert.equal(f.plan.intervalHours,48);
 const scheduled=f.run('cycle',{GITHUB_EVENT_NAME:'schedule'});assert.equal(scheduled.status,0);assert.equal(scheduled.report.invocation.action,'cycle');
 const manual={GITHUB_EVENT_NAME:'workflow_dispatch',EXPECTED_CONTROLLER_SHA:f.environment.GITHUB_SHA,GEORGIA_CYCLE_ACTION:'finalize'};
 const finalized=f.run('cycle',manual);assert.equal(finalized.status,0);assert.equal(finalized.report.invocation.action,'finalize');
 const checkout=f.run('cycle',manual,'--checkout');assert.equal(checkout.status,0);assert.equal(checkout.report.phase,'georgia_pricing_checkout_not_needed');
 for(const changed of [{...manual,EXPECTED_CONTROLLER_SHA:'a'.repeat(40)},{...manual,GEORGIA_CYCLE_ACTION:'download'},
  {GITHUB_WORKFLOW_REF:GEORGIA_CYCLE_WORKFLOW.replace('@refs/heads/main','@refs/heads/foreign')},{GITHUB_RUN_ATTEMPT:'2'}]){
  const failed=f.run('cycle',changed);assert.equal(failed.status,1);assert.equal(failed.report.phase,'georgia_cycle_failed');
 }
 assert.equal(f.events.length,0);
});

test('actual retention CLI accepts only its pinned manual invocation or successful exact native follower',async t=>{
 const f=await cliFixture(t),base={GITHUB_WORKFLOW_REF:GEORGIA_RETENTION_WORKFLOW,GITHUB_JOB:'cleanup',GITHUB_EVENT_NAME:'schedule'};
 const scheduled=f.run('retention',base);assert.equal(scheduled.status,0);assert.equal(scheduled.report.verified,true);
 const manual={...base,GITHUB_EVENT_NAME:'workflow_dispatch',EXPECTED_CONTROLLER_SHA:f.environment.GITHUB_SHA};
 assert.equal(f.run('retention',manual).status,0);
 assert.equal(f.run('retention',{...manual,EXPECTED_CONTROLLER_SHA:'a'.repeat(40)}).status,1);
 const eventPath=path.join(f.temporary,'native-follower.json');
 const event={workflow_run:{name:'Refresh independent Georgia catalog',path:'.github/workflows/catalog-next-georgia-cycle.yml',
  conclusion:'success',head_branch:'main',run_attempt:1,head_repository:{id:1289722938,full_name:'jeep-jim/AvtoCena'}}};
 await fs.writeFile(eventPath,JSON.stringify(event));
 const follower={...base,GITHUB_EVENT_NAME:'workflow_run',GITHUB_EVENT_PATH:eventPath};
 assert.equal(f.run('retention',follower).status,0);
 await fs.writeFile(eventPath,JSON.stringify({workflow_run:{...event.workflow_run,path:'.github/workflows/catalog-next-green-cycle.yml'}}));
 const failed=f.run('retention',follower);assert.equal(failed.status,1);assert.equal(failed.report.errorCode,'georgia_retention_native_follower');
 assert.equal(f.events.length,0);
});
