import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import {activateEuropeIdentity,identityRuntime,verifyIdentityInvocation,verifyIdentityCheckout}
  from '../scripts/catalog-next/europe-identity-entry.mjs';
import {europeStateFixture} from './fixtures/catalog-next-europe-state-fixture.mjs';
import {createPrivateEuropeGenerationStorage} from '../scripts/catalog-next/europe-private-storage.mjs';
import {savePrivateEuropeGeneration,restorePrivateEuropeGeneration} from '../scripts/catalog-next/europe-private-generation.mjs';
import {europeRefreshDecision} from '../scripts/catalog-next/europe-cadence.mjs';

const plan=JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/europe-identity-plan.json',import.meta.url)));
const runtimeRoot=process.env.EUROPE_IDENTITY_RUNTIME_ROOT;
const pair=ref=>({generationId:ref.generationId,manifestSha256:ref.manifestSha256});
const external={skip:!runtimeRoot};

test('EUROPE identity operation requires the exact marker-only push, no dispatch or provider credentials',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'europe-marker-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
  git('init','-q','--initial-branch=main');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');
  await fs.writeFile(path.join(root,'controller.mjs'),'// reviewed\n');git('add','.');git('commit','-qm','reviewed');
  const before=git('rev-parse','HEAD'),marker='.github/market-runs/catalog-next-europe-identity.json';
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});
  await fs.writeFile(path.join(root,marker),JSON.stringify({version:1,approvedSourceSha:before,operation:'reproject-europe-vehicle-identity'}));
  git('add',marker);git('commit','-qm','marker');
  const after=git('rev-parse','HEAD'),event=path.join(root,'event.json');
  await fs.writeFile(event,JSON.stringify({before,after,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const env={GITHUB_EVENT_NAME:'push',GITHUB_EVENT_PATH:event,GITHUB_SHA:after,GITHUB_REF:'refs/heads/main',
    GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'identity',
    GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/catalog-next-europe-identity.yml@refs/heads/main'};
  assert.equal(verifyIdentityInvocation(root,env).approvedSourceSha,before);
  assert.throws(()=>verifyIdentityInvocation(root,{...env,GITHUB_EVENT_NAME:'workflow_dispatch'}),/workflow/);
  await fs.appendFile(path.join(root,'controller.mjs'),'// unreviewed\n');
  assert.throws(()=>verifyIdentityInvocation(root,env),/git_unverified/);
  const workflow=await fs.readFile(new URL('../.github/workflows/catalog-next-europe-identity.yml',import.meta.url),'utf8');
  assert.ok(workflow.includes(marker)&&workflow.includes('group: catalog-next-europe'));
  assert.doesNotMatch(workflow,/workflow_dispatch|schedule:|AUTO_API_|FX_KEY|MOBILEDE_KEY|_FEED_KEY/);
  assert.ok(workflow.includes('EUROPE_IDENTITY_RUNTIME_ROOT:')&&workflow.indexOf('activation.test.mjs')<workflow.indexOf('secrets.REGCLOUD'));
});

test('identity helper checkout is the exact reviewed child and cannot substitute its retained parent',external,()=>{
  verifyIdentityCheckout(runtimeRoot,plan);
  assert.throws(()=>verifyIdentityCheckout(runtimeRoot,{...plan,runtimeTree:'0'.repeat(40)}),/checkout/);
  assert.throws(()=>verifyIdentityCheckout(runtimeRoot,{...plan,retainedRuntime:'1'.repeat(40)}),/direct_parent/);
});

async function synthetic(t,mode='ok'){
  const {europeRow,europeFixture,prepareFixtureOffer,hash}=await import(pathToFileURL(path.join(runtimeRoot,'tests/helpers/europe-local-reader-fixture.mjs')).href);
  const offers=[europeRow('60564485047520',{make:'Other',model:'Other',sourceTitle:'Other Fiat 500X 1.3 MJet Telecamera',
    engineCc:1248,year:2023,mileageKm:99000,powerHp:95,...(mode==='wrong_source'?{sourceOfferId:'60564485047529'}:{})}),
    europeRow('60564485047521',{make:'Fiat',model:'500X'}),europeRow('60564485047522',{make:'Other',model:'Other',sourceTitle:'Other'})];
  const local=await europeFixture(t,{run:'48250285356',offers,models:[{make:'Fiat',model:'500 X',aliases:[],makeAliases:[]}],
    prepareOffer:(offer,cities)=>{const value=prepareFixtureOffer(offer,cities);delete value.projection.sourceTitle;return value;}});
  const {directory,manifest}=local;
  const db=new DatabaseSync(path.join(directory,'details.sqlite'),{readOnly:true});
  const dispositions=offers.map(offer=>{
    const row=db.prepare('SELECT full_sha256,projection_sha256 FROM offers WHERE id=?').get(offer.id);
    return JSON.stringify({id:offer.id,sourceOfferId:offer.sourceOfferId,decision:'admitted',detailSha256:row.full_sha256,projectionSha256:row.projection_sha256});
  }).join('\n')+'\n';db.close();
  manifest.source.sourceRoot='catalog/market-rebuild/v1/europe/runs/'+manifest.source.identity.runId+'/1/source/';
  const reconciliation={version:1,market:'europe',generationId:manifest.generationId,sourceRows:3,admittedRows:3,excludedRows:0,missingMakeModelRows:0};
  Object.assign(manifest,{rows:3,sourceRows:3,prepared:true,pricingRuntimeSha:plan.parent.runtimeSha,reconciliation});
  for(const [key,name,text] of [['source','SOURCE.json',JSON.stringify(manifest.source)],['dispositions','DISPOSITIONS.ndjson',dispositions],
    ['reconciliation','RECONCILIATION.json',JSON.stringify(reconciliation)],['context','RUNTIME_CONTEXT.json',JSON.stringify({receiptSha256:manifest.contextReceiptSha256})]]){
    await fs.writeFile(path.join(directory,name),text,{mode:0o400});
    manifest.files[key]={name,bytes:Buffer.byteLength(text),sha256:hash(text)};
  }
  const raw=JSON.stringify(manifest),filename=path.join(directory,'GENERATION.json');
  await fs.chmod(filename,0o600);await fs.writeFile(filename,raw);await fs.chmod(filename,0o400);
  for(const name of ['europe-market.json','editorial.json','exchange-rates.json','encyclopedia.json'])
    await fs.writeFile(path.join(directory,name),JSON.stringify({immutable:name}),{mode:0o400});
  const files=Object.fromEntries((await fs.readdir(directory)).map(name=>[name,path.join(directory,name)]));
  const f=europeStateFixture(),storage={...f.storage,async assertPrivateBucket(){return {verified:true};},
    async readControls(){return {markets:{europe:{enabled:true}},sources:{mobilede_feed:{enabled:true}}};}};
  const parent={...plan.parent,manifestSha256:hash(raw),sourceRoot:manifest.source.sourceRoot,sourceReceiptSha256:manifest.source.receiptSha256,
    pricingAsOf:manifest.pricingAsOf,sourceObservedAt:manifest.sourceObservedAt};
  const saved=await savePrivateEuropeGeneration({owner:parent.owner,files,storage:createPrivateEuropeGenerationStorage({owner:parent.owner,storage}),
    binding:{market:'europe',generationId:parent.generationId,runtimeSha:parent.runtimeSha,sourceDescriptorSha256:manifest.files.source.sha256,
      generationManifestSha256:parent.manifestSha256}});
  const lease=await f.lease(101),reference={...parent,receiptSha256:saved.receiptSha256};
  const before=await f.publish(lease,reference,'3'.repeat(32));await f.state.releaseLease({lease});
  f.events.length=0;
  const owner={attempt:'1',revision:'4'.repeat(40),runId:'48700000001'};
  const activePlan={...plan,parent,rows:3,archiveBytes:saved.receipt.totalBytes};
  const runtime=await identityRuntime(runtimeRoot);
  let opens=0,current=pair(reference),pointerSha256='5'.repeat(64),stage;
  const calls=[],uploads=[];
  const openSession=async()=>{
    opens++;
    if(mode==='newer'&&opens===2)f.put('accepted',{...before.accepted.value,revision:20});
    return {async close(){},async upload(name,file,descriptor,{assertAuthority}){
      await assertAuthority();uploads.push(name);assert.equal(hash(await fs.readFile(file)),descriptor.sha256);
    },async call(method,args){
      calls.push(method);
      if(method==='verify_reference'||method==='verify'){
        const request=method==='verify_reference'?args:stage;
        assert.deepEqual(request.generation,current);assert.equal(request.runtimeSha,plan.runtimeSha);
        return {kind:'europe-data-verification-v1',market:'europe',runtimeSha:plan.runtimeSha,...current,nonce:request.nonce,
          pointerSha256,total:method==='verify'&&mode==='bad_total'||mode==='rollback_unknown'&&calls.includes('verify')?2:3,verified:true};
      }
      if(method==='observe')return {runtimeSha:plan.runtimeSha,pointer:{current},pointerSha256};
      if(method==='init'){assert.equal(args.previousPointerSha256,pointerSha256);assert.equal(args.bootstrap,false);
        stage=args;return {kind:'europe-data-stage-ready-v1',generation:args.generation,ready:false};}
      if(method==='finish'){
        if(mode==='lost_lease'){const value=(await f.state.read('lease')).value;f.put('lease',{...value,epoch:value.epoch+1});}
        return {verified:true,generation:stage.generation};
      }
      if(method==='publish'){current=stage.generation;pointerSha256='8'.repeat(64);return {generation:current,pointerSha256};}
      if(method==='rollback'){current=pair(reference);pointerSha256='5'.repeat(64);return {rolledBack:true,generation:current};}
      assert.fail('unexpected host call: '+method);
    }};
  };
  t.mock.method(globalThis,'fetch',()=>assert.fail('supplier and FX requests forbidden'));
  const run=()=>activateEuropeIdentity({plan:activePlan,owner,runtime,storage,runnerTemp:local.root,policy:{},openSession});
  t.after(()=>{f.assertForeign();assert.ok(f.events.every(event=>!event.key.includes('/source/')));});
  return {run,calls,uploads,f,reference,local,storage,saved,activePlan,before,files};
}

test('accepted archive → true Fiat 500X index and city quote → private readback → fenced seven-file host commit',external,async t=>{
  const {run,f,reference,local,storage,saved,files,uploads}=await synthetic(t);
  const result=await run();
  assert.equal(result.status,'accepted');assert.equal(result.leaseReleased,true);assert.equal(result.targetVerified,true);
  assert.equal(result.repair.recoveredRows,1);assert.equal(result.repair.unchangedRows,2);
  assert.deepEqual([result.repair.providerRequests,result.repair.fxRequests,result.repair.priceCalculations],[0,0,0]);
  assert.equal(result.repair.frozenPricesSha256,local.manifest.queryIndex.frozenPricesSha256);
  assert.equal(result.nextDueAt,europeRefreshDecision({accepted:{current:reference}}).dueAt);
  assert.equal(uploads.length,7);assert.ok(!uploads.includes('SOURCE.json')&&!uploads.includes('RUNTIME_CONTEXT.json'));
  const accepted=(await f.state.read('accepted')).value;
  assert.deepEqual(accepted.rollback,reference);assert.equal(accepted.current.runtimeSha,reference.runtimeSha);
  assert.equal(accepted.current.sourceRoot,reference.sourceRoot);assert.equal(accepted.current.sourceReceiptSha256,reference.sourceReceiptSha256);
  assert.equal((await f.state.read('intent')).value.status,'committed');
  const {owner,receiptSha256}=accepted.current;
  const archive=await restorePrivateEuropeGeneration({storage:createPrivateEuropeGenerationStorage({owner,storage}),owner,
    expectedReceiptSha256:receiptSha256,outputDirectory:path.join(local.root,'verify'),names:saved.receipt.files.map(file=>file.name)});
  for(const name of ['SOURCE.json','RUNTIME_CONTEXT.json','FX_RECEIPT.json','europe-market.json','editorial.json','exchange-rates.json','encyclopedia.json'])
    assert.deepEqual(await fs.readFile(archive.paths[name]),await fs.readFile(files[name]));
  assert.equal(archive.receipt.files.length,13);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE-|sourceTitle|Telecamera|sourceOfferId|receiptSha256/);
});

test('identity repair refuses a replaced parent before host or archive access',external,async t=>{
  const {run,calls,f,activePlan}=await synthetic(t);
  activePlan.parent={...activePlan.parent,generationId:'gen_europe_48250285357_1'};
  await assert.rejects(run(),/parent_changed/);assert.deepEqual(calls,[]);
  assert.ok(f.events.every(event=>!event.key.includes('/runs/')));
});

test('a matching public id cannot authorize repair of a different sourceOfferId',external,async t=>{
  const {run,f}=await synthetic(t,'wrong_source');
  await assert.rejects(run(),/target_evidence/);
  assert.ok(f.mutations().every(event=>event.key.endsWith('/lease.json')));
});

test('accepted CAS drift while a private candidate is being prepared prevents reserve and host install',external,async t=>{
  const {run,calls,f}=await synthetic(t,'newer');
  await assert.rejects(run(),/publication_changed/);assert.ok(!calls.includes('init'));
  assert.equal((await f.state.read('intent')).value.status,'committed');
});

test('a fenced-out repair cannot swap the old host pointer or release the new owner lease',external,async t=>{
  const {run,calls,f,reference}=await synthetic(t,'lost_lease');
  await assert.rejects(run(),/lease_lost/);assert.ok(!calls.includes('publish'));
  assert.deepEqual((await f.state.read('accepted')).value.current,reference);
  assert.equal((await f.state.read('lease')).value.status,'held');
});

test('unexpected served total rolls back and terminally cancels only the verified identity intent',external,async t=>{
  const {run,calls,f,before}=await synthetic(t,'bad_total');
  await assert.rejects(run(),error=>error.report.rolledBack===true&&error.report.reconciliationRequired===false);
  assert.deepEqual(calls.slice(-3),['verify','rollback','verify_reference']);
  assert.equal((await f.state.read('intent')).value.status,'aborted');
  assert.deepEqual(await f.state.read('accepted'),before.accepted);
});

test('an ambiguous rollback cannot mark the intent aborted or claim a successful publication',external,async t=>{
  const {run,calls,f,before}=await synthetic(t,'rollback_unknown');
  await assert.rejects(run(),error=>error.report.reconciliationRequired===true&&!error.report.rolledBack&&!error.report.published);
  assert.deepEqual(calls.slice(-3),['verify','rollback','verify_reference']);
  assert.equal((await f.state.read('intent')).value.status,'prepared');
  assert.deepEqual(await f.state.read('accepted'),before.accepted);
});
