import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createEuropeState} from '../scripts/catalog-next/europe-state.mjs';
import {createPrivateEuropeGenerationStorage} from '../scripts/catalog-next/europe-private-storage.mjs';
import {savePrivateEuropeGeneration,restorePrivateEuropeGeneration} from '../scripts/catalog-next/europe-private-generation.mjs';
import {acceptsEuropeWebReader,europeStageRecovery,runEuropeCycleWithReadRecovery} from '../scripts/catalog-next/europe-cycle-recovery.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const owner = {runId:'101',attempt:'1',revision:'a'.repeat(40)};
const sourceObservedAt = '2026-12-11T17:00:00.000Z';
const history = ['1'.repeat(40),'2'.repeat(40),'3'.repeat(40)];
const candidate = {owner,generationId:'gen_europe_101_1',runtimeSha:history[1],sourceObservedAt};
const accepted = {found:true,etag:'"1"',sha256:'d'.repeat(64),value:{current:{generationId:'gen_europe_100_1'}}};

test('the original private archive restores after a real state round trip without changing any receipt bytes',async t => {
  const dir = await fs.realpath(await fs.mkdtemp(path.join(tmpdir(),'eu-recovery-')));
  t.after(() => fs.rm(dir,{recursive:true,force:true}));
  const objects = new Map();
  const storage = {
    async assertPrivateBucket(){return {verified:true};},
    async write(key,bytes,condition) {
      assert.deepEqual(condition,{ifNoneMatch:'*'}); assert.equal(objects.has(key),false);
      objects.set(key,Buffer.from(bytes));
    },
    async read(key) {
      const data = objects.get(key);
      return data ? {found:true,etag:'"' + hash(data) + '"',data} : {found:false,etag:null,data:null};
    },
  };
  const files = {};
  for (const name of ['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','GENERATION.json',
    'RECONCILIATION.json','RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite']) {
    files[name] = path.join(dir,name);
    await fs.writeFile(files[name],name === 'details.sqlite' ? 'fixture'.repeat(1000) : name);
  }
  const archive = createPrivateEuropeGenerationStorage({owner,storage});
  const manifestSha256 = hash('GENERATION.json');
  const {receiptSha256,receipt} = await savePrivateEuropeGeneration({storage:archive,owner,files,
    binding:{market:'europe',generationId:candidate.generationId,runtimeSha:candidate.runtimeSha,
      sourceDescriptorSha256:hash('SOURCE.json'),generationManifestSha256:manifestSha256}});
  const state = createEuropeState({storage,now:() => sourceObservedAt});
  const lease = await state.acquireLease({owner,previous:await state.read('lease'),nonce:'e'.repeat(32),
    expiresAt:'2026-12-11T17:10:00.000Z'});
  await state.reserve({lease,previousAccepted:await state.read('accepted'),nonce:'b'.repeat(32),
    candidate:{...candidate,manifestSha256,receiptSha256}});
  const ref = (await state.read('intent')).value.candidate;
  assert.notDeepEqual(Object.keys(ref.owner),Object.keys(receipt.owner));
  const outputDirectory = path.join(dir,'restored');
  const args = {storage:archive,owner:ref.owner,expectedReceiptSha256:ref.receiptSha256,outputDirectory,
    names:['details.sqlite','GENERATION.json']};
  for (const invalid of [{...owner,revision:'e'.repeat(40)},{...owner,extra:true},{...owner,attempt:1}])
    await assert.rejects(restorePrivateEuropeGeneration({...args,owner:invalid}),/receipt_identity/);
  await assert.rejects(restorePrivateEuropeGeneration({...args,expectedReceiptSha256:'0'.repeat(64)}),/receipt_checksum/);
  await assert.rejects(fs.stat(outputDirectory),{code:'ENOENT'});
  const restored = await restorePrivateEuropeGeneration(args);
  assert.equal(restored.receiptSha256,receiptSha256);
  assert.deepEqual(restored.receipt,receipt);
  for (const name of args.names) assert.deepEqual(await fs.readFile(restored.paths[name]),await fs.readFile(files[name]));
});

test('only the same prepared owner, predecessor and forward serving history can enter host recovery',() => {
  const intent = {status:'prepared',transition:'publish',owner,candidate,previous:structuredClone(accepted)};
  const args = {intent,accepted,servingRuntimeShas:history,servingRuntimeSha:history[2]};
  assert.deepEqual(europeStageRecovery(args),{runtimeShas:history,preparedRuntimeSha:history[1]});
  for (const bad of [
    {intent:{...intent,owner:{...owner,revision:'f'.repeat(40)}}},
    {intent:{...intent,candidate:{...candidate,generationId:'gen_europe_102_1'}}},
    {intent:{...intent,transition:'rollback'}},{intent:{...intent,status:'committed'}},
    {accepted:{...accepted,etag:'"2"'}},{accepted:{...accepted,sha256:'f'.repeat(64)}},
    {servingRuntimeSha:history[0]},{servingRuntimeSha:'e'.repeat(40)},{servingRuntimeShas:history.slice(2)},
  ]) assert.throws(() => europeStageRecovery({...args,...bad}),/recovery_binding/);
});

test('after reconciling a stale source one ordinary cycle rechecks cadence with the original deadline',async () => {
  const recovered = {status:'accepted',completed:true,reconciled:true,published:true,leaseReleased:true,
    generationId:candidate.generationId,sourceObservedAt};
  const due = Date.parse(sourceObservedAt) + 48 * 3600000;
  for (const [now,change,count] of [[due,{},2],[due-1,{},1],[due,{leaseReleased:false},1],
    [due,{reconciled:false},1],[due,{published:false},1],[due,{completed:false},1]]) {
    const calls = [];
    await runEuropeCycleWithReadRecovery({clock:() => now,runCycle:async options => {
      calls.push(options);return {...recovered,...change};
    }});
    assert.equal(calls.length,count);
    if (count === 2) assert.deepEqual(calls[0],calls[1]);
  }
});

test('negative host acknowledgement keeps the exact method and excludes private text',async () => {
  const {PassThrough} = await import('node:stream');
  const {EventEmitter} = await import('node:events');
  const {EuropeDataSshSession} = await import('../scripts/catalog-next/europe-data-ssh.mjs');
  for(const method of ['finish','publish','verify_reference','verify']) {
    const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),
      stderr:new PassThrough(),kill(){this.emit('close',1);}});
    const session=new EuropeDataSshSession(child);
    child.stdout.write(JSON.stringify({version:1,kind:'europe-host-ready-v1'})+'\n');
    await session.ready;
    child.stdin.once('data',()=>{
      child.stdout.write(JSON.stringify({id:1,ok:false,error:'europe_host_search_timeout',trace:'private'})+'\n');
    });
    await assert.rejects(session.call(method),error=>error.message==='europe_host_search_timeout'
      && error.hostMethod===method && !JSON.stringify(error).includes('private'));
    assert.equal(session.sequence,1);
    assert.equal(await session.exited,1);
  }
});

test('China invoice web is only an exact successor of the complete Europe reader chain', () => {
  const search='0b4841bcc6ce0642f4617a3fd075040e8cf48b30';
  const invoice='ece80d7832ce36461d229fd60c7016eb18a77031';
  assert.equal(acceptsEuropeWebReader([...history,search],invoice),true);
  assert.equal(acceptsEuropeWebReader([search],invoice),false);
  assert.equal(acceptsEuropeWebReader(history,invoice),false);
  assert.equal(acceptsEuropeWebReader([...history,search],'f'.repeat(40)),false);
});
