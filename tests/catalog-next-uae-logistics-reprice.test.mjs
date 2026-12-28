import {CHINA_INVOICE_WEB_RUNTIME,CATALOG_SEARCH_RUNTIME} from '../scripts/catalog-next/catalog-search-readers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {verifyUaeInvocation} from '../scripts/catalog-next/uae-cycle-entry.mjs';
import {selectManagementPreparationPlan} from '../scripts/catalog-next/management-preparation-runtime.mjs';
import {checkedUaeServingRuntimeObservation,readUaePlans} from '../scripts/catalog-next/uae-prepare.mjs';
import {UAE_FREIGHT_BASE,UAE_FREIGHT_PRICING,UAE_FREIGHT_TREE,UAE_FREIGHT_SERVING,
  uaeFreightPlan,uaeRepriceNeeded,acceptedUaeArchive,verifyUaeFreightCheckout,
  verifyUaeFreightLedger,verifyUaeManagementRepairPrices,verifyUaeManagementRepair,
  UAE_MANAGEMENT_REPAIR_MARKER,UAE_MANAGEMENT_REPAIR_OPERATION} from '../scripts/catalog-next/uae-logistics-reprice.mjs';
import {uaeRefreshDecision} from '../scripts/catalog-next/uae-cadence.mjs';
import {createUaeSourceDiskCapture} from '../scripts/catalog-next/uae-source-disk.mjs';
import {collectUaeSource} from '../scripts/catalog-next/uae-intake.mjs';
import {saveUaeSourceArchive} from '../scripts/catalog-next/uae-source-archive.mjs';
import {restoreUaeCompleteSource} from '../scripts/catalog-next/uae-source-reuse.mjs';
import {uaeFixture,IDENTITY} from './fixtures/catalog-next-uae-source-fixture.mjs';

const previous='54ae09a7a3a28375d9c8b2afee478f041974799b';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function temp(t) {
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'uae-freight-'));
  t.after(()=>fs.rm(root,{force:true,recursive:true}));
  return root;
}

test('UAE pricing pin permits exactly one 3000 to 4000 change, identical to the live code',async()=>{
  const file='apps/web/lib/catalog/market-logistics.ts', next='  uae: 4_000,';
  const responses={
    'rev-list':UAE_FREIGHT_PRICING+' '+UAE_FREIGHT_BASE,'rev-parse':UAE_FREIGHT_TREE,diff:file,
    [UAE_FREIGHT_BASE]:'  uae: 3_000,',[UAE_FREIGHT_PRICING]:next,[UAE_FREIGHT_SERVING]:next,
  };
  const run=(patch={})=>verifyUaeFreightCheckout(async([command,source])=>
    ({...responses,...patch})[command==='show'?source.split(':')[0]:command]+'\n');
  await run();
  for (const key of Object.keys(responses)) await assert.rejects(run({[key]:responses[key]+' extra'}),/uae_freight_/);
});

test('activation depends on the verified live revision and does not shift the 48h deadline',()=>{
  const later='a'.repeat(40), history=[previous,UAE_FREIGHT_SERVING,later];
  const plan={market:'uae',runtimeSha:UAE_FREIGHT_BASE,intervalHours:48};
  const active=uaeFreightPlan(plan,history,UAE_FREIGHT_SERVING);
  assert.equal(uaeFreightPlan(plan,history,previous),plan);
  assert.equal(active.runtimeSha,UAE_FREIGHT_PRICING);
  assert.equal(active.runtimeTree,UAE_FREIGHT_TREE);
  assert.deepEqual(uaeFreightPlan(plan,history,later),active);
  const chain=[...history,CATALOG_SEARCH_RUNTIME];
  assert.deepEqual(uaeFreightPlan(plan,chain,CHINA_INVOICE_WEB_RUNTIME),active);
  assert.throws(()=>uaeFreightPlan(plan,chain,'b'.repeat(40)),/freight_plan/);
  assert.throws(()=>uaeFreightPlan(plan,history,'b'.repeat(40)),/freight_plan/);
  assert.throws(()=>uaeFreightPlan(plan,[later,UAE_FREIGHT_SERVING],later),/freight_chain/);
  const current={runtimeSha:UAE_FREIGHT_BASE,sourceObservedAt:'2026-12-09T08:00:00.000Z'};
  const accepted={current}, before=uaeRefreshDecision({accepted,now:'2026-12-11T07:59:59.999Z'});
  assert.equal(uaeRepriceNeeded(plan,current,before),false);
  assert.equal(uaeRepriceNeeded(active,current,before),true);
  assert.equal(uaeRepriceNeeded(active,{...current,runtimeSha:active.runtimeSha},before),false);
  assert.equal(uaeRepriceNeeded(active,current,uaeRefreshDecision({accepted,intent:{status:'prepared'}})),false);
  const after=uaeRefreshDecision({accepted,now:before.dueAt});
  assert.equal(after.due,true);assert.equal(uaeRepriceNeeded(active,current,after),false);
});

test('the verified UAE serving successor keeps the accepted management pricing producer',async()=>{
  const root=fileURLToPath(new URL('../',import.meta.url));
  const {plan,servingCodePlan,servingRuntimeShas}=await readUaePlans(root);
  const predecessor='8b06e19f168bf4d869b00de9a28a9173d54a16bf';
  const rollbackWebReader='61c95691298392332cf16987bd7a3d09f3595689';
  const dealerRateReader='f9b2af5f42fe98c222592dcd06eec601e203e534';
  const successor='eef58928b89550c8a9e935441e91538d3191971f';
  const observed=runtimeSha=>checkedUaeServingRuntimeObservation({
    version:1,kind:'uae-host-observation-v1',runtimeSha
  },servingRuntimeShas);
  const freight=uaeFreightPlan(plan,servingRuntimeShas,observed(successor));
  const before=selectManagementPreparationPlan(freight,servingCodePlan,observed(predecessor),servingRuntimeShas);
  assert.equal(before.runtimeSha,'6721b3804bb3d0d5d5668678f90fc0f8b518bab3');
  for(const reader of [rollbackWebReader,dealerRateReader,successor]){
    assert.deepEqual(selectManagementPreparationPlan(freight,servingCodePlan,observed(reader),servingRuntimeShas),before);
  }
  assert.equal(selectManagementPreparationPlan(freight,servingCodePlan,successor,servingRuntimeShas.slice(0,-1)),freight);
  assert.equal(selectManagementPreparationPlan(freight,servingCodePlan,'b'.repeat(40),servingRuntimeShas),freight);
  const accepted={
    current:{generationId:'gen_uae_52146659834_1',runtimeSha:UAE_FREIGHT_PRICING,
      manifestSha256:'28819fca79f4fb3af59c7f9de1437054d32fe42fa77d2e930623ab59899e0cea'},
    rollback:{generationId:'gen_uae_51815805664_1',runtimeSha:before.runtimeSha,
      manifestSha256:'83ee22a2a65431c58b45ced9886aaf026d7253196624cc2e3355b828eb03b6b4'}
  };
  const input={plan:before,accepted,decision:{due:false,reason:'not_due'}};
  assert.equal(verifyUaeManagementRepair(input),true);
  assert.throws(()=>verifyUaeManagementRepair({...input,plan:freight}),/management_runtime/);
  assert.throws(()=>verifyUaeManagementRepair({...input,accepted:{...accepted,rollback:null}}),/management_pair/);
  assert.throws(()=>verifyUaeManagementRepair({...input,decision:{due:true,reason:'source_due'}}),/management_source_age/);
});

test('a UAE repair requires its own exact marker and approved parent',async t=>{
  const root=await temp(t),marker=path.join(root,UAE_MANAGEMENT_REPAIR_MARKER);
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','--quiet');
  git('config','user.name','UAE test');
  git('config','user.email','uae-test@example.invalid');
  await fs.writeFile(path.join(root,'controller.txt'),'ready');
  git('add','controller.txt');git('commit','-qm','reviewed controller');
  const parent=git('rev-parse','HEAD');
  await fs.mkdir(path.dirname(marker),{recursive:true});
  await fs.writeFile(marker,JSON.stringify({version:1,operation:UAE_MANAGEMENT_REPAIR_OPERATION,approvedSourceSha:parent}));
  git('add',UAE_MANAGEMENT_REPAIR_MARKER);git('commit','-qm','approved repair marker');
  const eventPath=path.join(root,'event.json'),ref='refs/heads/main';
  const environment={GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/catalog-next-uae-cycle.yml@refs/heads/main',
    GITHUB_JOB:'cycle',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
    GITHUB_REF:ref,GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push',GITHUB_EVENT_PATH:eventPath};
  const setEvent=async before=>{
    environment.GITHUB_SHA=git('rev-parse','HEAD');
    await fs.writeFile(eventPath,JSON.stringify({before,after:environment.GITHUB_SHA,ref,created:false,deleted:false,forced:false}));
  };
  await setEvent(parent);
  assert.equal(verifyUaeInvocation({root,environment}).managementRepair,true);
  assert.throws(()=>verifyUaeInvocation({root,environment:{...environment,GITHUB_RUN_ATTEMPT:'2'}}),/ref_or_attempt/);
  await fs.writeFile(path.join(root,'controller.txt'),'unexpected');
  git('add','controller.txt');git('commit','--amend','--no-edit','--quiet');
  await setEvent(parent);
  assert.throws(()=>verifyUaeInvocation({root,environment}),/readonly_invocation_marker/);
  const dispatch={...environment,GITHUB_EVENT_NAME:'workflow_dispatch',EXPECTED_CONTROLLER_SHA:environment.GITHUB_SHA};
  assert.equal(verifyUaeInvocation({root,environment:dispatch}).managementRepair,undefined);
});

test('a UAE repair must retain published prices and improve coverage before admission',()=>{
  const before=new DatabaseSync(':memory:'),after=new DatabaseSync(':memory:');
  try {
    for (const db of [before,after]) {
      db.exec(`CREATE TABLE offers (id TEXT PRIMARY KEY,projection_json TEXT);
        WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<28169)
        INSERT INTO offers SELECT i,json_object('totalRub',CASE WHEN i<=6 THEN 1000000 END) FROM n;`);
    }
    const manifest={rows:28169,reconciliation:{pricedRows:6}};
    const check=()=>verifyUaeManagementRepairPrices({before,after,manifest});
    assert.throws(check,/management_coverage/);
    after.exec("UPDATE offers SET projection_json=json_object('totalRub',1000000) WHERE id='7'");
    manifest.reconciliation.pricedRows=7;
    assert.deepEqual(check(),{rows:28169,before:6,after:7,retained:6});
    after.exec("UPDATE offers SET projection_json=json_object('totalRub',NULL) WHERE id='6'");
    after.exec("UPDATE offers SET projection_json=json_object('totalRub',1000000) WHERE id='8'");
    assert.throws(check,/management_coverage/);
    after.exec("DELETE FROM offers WHERE id='28169'");
    assert.throws(check,/management_rows/);
  } finally { before.close(); after.close(); }
});

test('an accepted UAE archive is reused without intake, source writes, or timestamp changes',async t=>{
  const root=await temp(t),f=uaeFixture({});
  const capture=await createUaeSourceDiskCapture({identity:IDENTITY,directory:path.join(root,'original'),now:f.now});
  const source=await collectUaeSource(f.options({storage:capture.storage})), local=await capture.seal(source);
  const objects=new Map(),storage={
    async read(key){return objects.get(key);},
    async create(key,value){assert(!objects.has(key));objects.set(key,Buffer.from(value));},
    async list(){return [...objects.keys()];},
  };
  const saved=await saveUaeSourceArchive({identity:IDENTITY,local,storage,assertAuthority:async()=>true,clock:f.now});
  const current={generationId:'gen_uae_50000000000_1',manifestSha256:'a'.repeat(64),runtimeSha:UAE_FREIGHT_BASE,
    sourceObservedAt:source.completedAt,sourceReceiptSha256:source.completeSha256,sourceRoot:source.sourceRoot};
  let enabled=true,reads=0;
  const clock=()=>Date.parse(f.now()), deadlineAt=clock()+3600000;
  const options={current,assertEnabled:async()=>enabled,deadlineAt,clock,storage:{
    async read(key){assert(enabled);reads++;assert(key.startsWith(current.sourceRoot));return objects.get(key);}
  }};
  const reference=await acceptedUaeArchive(options);
  assert.equal(reference.archiveReceiptSha256,saved.receiptSha256);
  assert.deepEqual(reference.identity,IDENTITY);
  const restored=await restoreUaeCompleteSource({reference,storage:options.storage,assertAuthority:options.assertEnabled,
    deadlineAt,outputDirectory:path.join(root,'restored'),clock:f.now});
  assert.equal(restored.sourceObservedAt,source.completedAt);assert.equal(restored.local.sha256,local.sha256);
  assert.deepEqual(f.requestedPages(),[1,2]);
  await assert.rejects(acceptedUaeArchive({...options,current:{...current,sourceReceiptSha256:'0'.repeat(64)}}),/expected_source/);
  await assert.rejects(acceptedUaeArchive({...options,current:{...current,sourceObservedAt:new Date(clock()-1).toISOString()}}),/freight_time/);
  const total=reads;enabled=false;
  await assert.rejects(acceptedUaeArchive(options),/freight_lease/);
  await assert.rejects(acceptedUaeArchive({...options,deadlineAt:deadlineAt+48*3600000,clock:()=>clock()+48*3600000}),/freight_age/);
  assert.equal(reads,total);
});

test('frozen ledger checks exact USD rate, one logistics line, and preserved N1 overrides',async t=>{
  const root=await temp(t),files={'details.sqlite':path.join(root,'details.sqlite'),'FX_RECEIPT.json':path.join(root,'fx.json')};
  const receipt={market:'uae',rates:{USD:{effectiveRate:82.7961,rateDate:'2026-12-10',rateSource:'cbr'}}};
  const receiptSha256=hash(JSON.stringify(receipt));
  await fs.writeFile(files['FX_RECEIPT.json'],JSON.stringify({receipt,receiptSha256}));
  const manifest={pricingRuntimeSha:UAE_FREIGHT_PRICING,pricingReceiptSha256:receiptSha256,
    reconciliation:{pricedRows:2,cityPriceRows:99}};
  const db=new DatabaseSync(files['details.sqlite']);
  db.exec('CREATE TABLE offers (full_json TEXT, projection_json TEXT)');
  const row=(amount,custom=false)=>({totalRub:500000,transportToBorderRub:custom?amount:undefined,
    calculationSnapshot:{marketConfig:{logisticsUsd:4000,logisticsRub:amount,logisticsUsdRateRub:82.7961},
      customsInput:{vehicleCategory:custom?'N1':'M1'},breakdown:[{id:'logistics',amountRub:amount}]}});
  const put=db.prepare('INSERT INTO offers VALUES (?,?)');
  for (const offer of [row(331184),row(12345,true),{totalRub:null}])
    put.run(JSON.stringify(offer),JSON.stringify({totalRub:offer.totalRub}));
  db.close();
  const result=await verifyUaeFreightLedger({files,manifest});
  assert.equal(result.logisticsRub,331184);assert.equal(result.differenceAtSameRateRub,82796);
  assert.equal(result.pricedRows,2);assert.equal(result.customTransportRows,1);
  for (const bad of [row(248388),row(331184)]) {
    if (bad.calculationSnapshot.marketConfig.logisticsRub===331184) bad.calculationSnapshot.breakdown.push({id:'logistics',amountRub:331184});
    const edit=new DatabaseSync(files['details.sqlite']);
    edit.prepare('UPDATE offers SET full_json=? WHERE rowid=1').run(JSON.stringify(bad));edit.close();
    await assert.rejects(verifyUaeFreightLedger({files,manifest}),/freight_ledger/);
  }
});
