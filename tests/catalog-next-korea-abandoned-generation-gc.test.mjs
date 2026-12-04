import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {REVIEWED_ABANDONED_KOREA_GENERATION as nativeTarget} from '../scripts/catalog-next/korea-abandoned-generation-gc.mjs';
import {createKoreaSourceIdentity,KOREA_SOURCE_SCOPE,koreaSourceRoot} from '../scripts/catalog-next/korea-contract.mjs';
import {KOREA_STATE_KEYS,koreaGenerationRoot,koreaStateDigest} from '../scripts/catalog-next/korea-state.mjs';
import {koreaStateFixture,koreaTestReference} from './fixtures/catalog-next-korea-state-fixture.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const identity = createKoreaSourceIdentity({runId:nativeTarget.owner.runId,attempt:nativeTarget.owner.attempt,
  producerSha:nativeTarget.owner.revision,scope:KOREA_SOURCE_SCOPE});
const root = koreaGenerationRoot(nativeTarget.generationId),sourceRoot = koreaSourceRoot(identity),runtimeSha = 'c'.repeat(40);
const manifestRaw = Buffer.from(JSON.stringify({version:1,schemaVersion:1,kind:'korea-local-generation-v1',market:'korea',minimumYear:2015,
  generationId:nativeTarget.generationId,pricingRuntimeSha:nativeTarget.runtimeSha,prepared:true,published:false,activationAuthorized:false,
  source:{identity,sourceRoot,receiptSha256:'e'.repeat(64)}}) + '\n');
// The native manifest is private. Offline tests substitute only its fixed
// expected digest in an in-memory copy of this module, then run the complete
// real collector against synthetic sealed bytes. Production has no target or
// digest injection API; its exact native constant is separately asserted.
const moduleUrl = new URL('../scripts/catalog-next/korea-abandoned-generation-gc.mjs',import.meta.url);
let moduleSource = await fs.readFile(moduleUrl,'utf8');
assert.equal(moduleSource.split(nativeTarget.manifestSha256).length,2);
moduleSource = moduleSource.replace(nativeTarget.manifestSha256,hash(manifestRaw))
  .replace(/from '(\.\/[^']+)'/g,(_,name) => `from '${new URL(name,moduleUrl).href}'`);
const {collectKnownAbandonedKoreaGeneration:collect,KOREA_ABANDONED_GENERATION_PLAN_KEY:planKey,
  REVIEWED_ABANDONED_KOREA_GENERATION:target} = await import('data:text/javascript;base64,' + Buffer.from(moduleSource).toString('base64'));

async function fixture() {
  const f = koreaStateFixture(),lease = await f.lease(500);
  await f.publish(lease,koreaTestReference(101));
  // The new accepted generation intentionally reuses this complete source.
  await f.publish(lease,koreaTestReference(102,{sourceRoot}));
  const partKeys = [],addPart = (name,index,bytes) => {
    const key = root + 'files/' + name + '/' + index + '-' + hash(bytes);
    f.objects.set(key,{etag:'"part-' + partKeys.length + '"',data:Buffer.from(bytes)});partKeys.push(key);return key;
  };
  addPart('details.sqlite',0,Buffer.from('synthetic first SQLite part'));
  addPart('details.sqlite',1,Buffer.from('synthetic second SQLite part'));
  addPart('SOURCE.json',0,Buffer.from('synthetic saved source descriptor'));
  const manifestKey = addPart('GENERATION.json',0,gzipSync(manifestRaw));
  const retained = [sourceRoot+'PACKED_COMPLETE.json',sourceRoot+'packed/0.gz',
    koreaGenerationRoot('gen_korea_999_1')+'files/details.sqlite/0-'+'f'.repeat(64)];
  for (const key of retained) f.put(key,{synthetic:'preserved'});
  const kept = new Map(retained.map(key => [key,Buffer.from(f.bytes(key))]));
  const hooks = {beforeList:null,beforeRemove:null,afterRemove:null,verification:null,pins:[]};
  const storage = {...f.storage,
    async list(prefix) {
      assert.equal(prefix,root,'only the fixed abandoned generation is listed');f.events.push({op:'list',key:prefix});
      await hooks.beforeList?.(prefix);
      return [...f.objects.entries()].filter(([key]) => key.startsWith(prefix)).map(([key,value]) => ({key,etag:value.etag,size:value.data.length}));
    },
    async remove(key,condition) {
      assert.ok(partKeys.includes(key),'no source or caller-selected removal');assert.ok(f.objects.has(planKey),'durable plan before delete');
      f.events.push({op:'remove',key,condition});await hooks.beforeRemove?.(key);
      assert.equal(condition.ifMatch,f.objects.get(key)?.etag);f.objects.delete(key);await hooks.afterRemove?.(key);
      return {removed:true,absent:true};
    },
  };
  const verifyAcceptedPublication = async ({reference,nonce,runtimeSha:expected}) => {
    f.events.push({op:'verify'});assert.equal(expected,runtimeSha);
    const proof = {version:1,kind:'korea-data-verification-v1',market:'korea',verified:true,runtimeSha,
      generationId:reference.generationId,manifestSha256:reference.manifestSha256,nonce,pointerSha256:'d'.repeat(64),total:120876};
    return hooks.verification ? hooks.verification(proof) : proof;
  };
  const run = () => collect({storage,state:f.state,lease,runtimeSha,verifyAcceptedPublication,readPinnedGenerations:async () => hooks.pins});
  const cleanupWrites = () => f.events.filter(row => row.op === 'remove' || row.op === 'write' && row.key === planKey);
  const stateBefore = {accepted:f.bytes('accepted'),intent:f.bytes('intent'),lease:f.bytes('lease')};
  const assertKept = () => {for (const [key,bytes] of kept) assert.deepEqual(f.bytes(key),bytes);f.assertForeign();
    assert.equal(f.events.filter(row => row.key?.startsWith(sourceRoot)).length,0,'source archive is not even read by this collector');};
  return {f,lease,hooks,storage,run,addPart,partKeys,manifestKey,cleanupWrites,assertKept,
    assertState() {for (const [name,bytes] of Object.entries(stateBefore)) assert.deepEqual(f.bytes(name),bytes);}};
}

test('the production collector is fixed to the exact reviewed native owner and manifest',() => {
  assert.deepEqual(nativeTarget.owner,{runId:'47272826473',attempt:'1',revision:'889dc15f294f1cfa438892f1a012339bd9a7f4d5'});
  assert.equal(nativeTarget.generationId,'gen_korea_47272826473_1');
  assert.equal(nativeTarget.manifestSha256,'b24e917435f2ac278322d30160d92ccbb7766d49df07cdb2fe6fb46ec728103c');
  assert.ok(Object.isFrozen(nativeTarget) && Object.isFrozen(nativeTarget.owner));
});

test('accepted source reuse permits only sealed abandoned parts, with exact durable manifest proof and source untouched',async () => {
  const x = await fixture();x.hooks.pins = ['gen_korea_101_1','gen_korea_102_1'];
  x.f.hooks.afterWrite = key => {if (key === planKey) throw Error('synthetic_plan_ack_lost');};
  const result = await x.run();assert.equal(result.completed,true);assert.equal(result.deletedObjects,4);assert.equal(result.remainingObjects,0);
  for (const field of ['sourceWrites','acceptedStateWrites','intentStateWrites','providerRequests','applicationBuilds','hostWrites']) assert.equal(result[field],0);
  const plan = JSON.parse(x.f.bytes(planKey));assert.deepEqual(plan.target,target);assert.equal(plan.manifestJson,manifestRaw.toString());
  assert.equal(plan.publication.acceptedSha256,koreaStateDigest(x.f.bytes('accepted')));
  assert.ok(plan.objects.every(row => row.key.startsWith(root+'files/') && row.key.endsWith(row.sha256)));
  const writes = x.cleanupWrites();assert.equal(writes.filter(row => row.op === 'write').length,1);assert.equal(writes.at(-1).key,x.manifestKey);
  assert.ok(x.f.events.findIndex(row => row.op === 'verify') < x.f.events.findIndex(row => row.op === 'remove'));
  x.assertKept();x.assertState();
});

test('fresh publication, HTTP, target protection, incomplete receipt and lease guards precede every cleanup mutation',async t => {
  const cases = [
    ['no accepted',x => x.f.objects.delete(KOREA_STATE_KEYS.accepted),/publication_required/],
    ['pending intent',async x => x.f.state.reserve({lease:x.lease,previousAccepted:await x.f.state.read('accepted'),candidate:koreaTestReference(103),nonce:'f'.repeat(32)}),/publication_required/],
    ['current target',async x => x.f.publish(x.lease,koreaTestReference(47272826473,{manifestSha256:target.manifestSha256,sourceRoot})),/protected/],
    ['rollback target',async x => {await x.f.publish(x.lease,koreaTestReference(47272826473,{manifestSha256:target.manifestSha256,sourceRoot}));await x.f.publish(x.lease,koreaTestReference(104));},/protected/],
    ['active reader',x => {x.hooks.pins = [target.generationId];},/protected/],
    ['complete generation',x => x.f.put(root+'complete.json',{synthetic:true}),/generation_complete/],
    ['HTTP failed',x => {x.hooks.verification = v => ({...v,verified:false});},/served_publication_required/],
    ['HTTP wrong generation',x => {x.hooks.verification = v => ({...v,generationId:'gen_korea_999_1'});},/served_publication_required/],
    ['expired lease',x => x.f.advance(11*60000),/lease_expired/],
    ['original owner',x => {x.lease.value.owner.runId = target.owner.runId;},/cleanup_owner/],
  ];
  for (const [name,change,error] of cases) await t.test(name,async () => {
    const x = await fixture();await change(x);const result = await x.run();
    assert.equal(result.completed,false);assert.match(result.errorCode,error);assert.equal(x.cleanupWrites().length,0);x.assertKept();
  });
});

test('wrong decoded manifest, wrong part digest, unexpected files and foreign inventory cannot produce a plan',async t => {
  await t.test('manifest bytes differ from the reviewed SHA',async () => {
    const x = await fixture();x.f.objects.delete(x.manifestKey);
    x.addPart('GENERATION.json',0,gzipSync(Buffer.from(manifestRaw.toString().replace('2015','2014'))));
    const result = await x.run();assert.match(result.errorCode,/manifest_checksum/);assert.equal(x.cleanupWrites().length,0);x.assertKept();
  });
  await t.test('encoded content disagrees with key hash',async () => {
    const x = await fixture(),row = x.f.objects.get(x.partKeys[0]);row.data = Buffer.alloc(row.data.length,120);
    const result = await x.run();assert.match(result.errorCode,/inventory_changed/);assert.equal(x.cleanupWrites().length,0);x.assertKept();
  });
  for (const [name,key,error] of [
    ['unreached later file',root+'files/query.sqlite/0-'+'f'.repeat(64),/part_key/],
    ['out-of-range part',root+'files/details.sqlite/349-'+'f'.repeat(64),/part_key/],
    ['source object',sourceRoot+'packed/0.gz',/foreign_generation/],
    ['another generation',koreaGenerationRoot('gen_korea_999_1')+'files/details.sqlite/0-'+'f'.repeat(64),/foreign_generation/],
  ]) await t.test(name,async () => {
    const x = await fixture(),list = x.storage.list;x.storage.list = async prefix => [...await list(prefix),{key,etag:'"foreign"',size:1}];
    const result = await x.run();assert.match(result.errorCode,error);assert.equal(x.cleanupWrites().length,0);x.assertKept();
  });
});

test('unknown deletion stops immediately; the next invocation resumes fixed plan through fresh absence without replay',async () => {
  const x = await fixture();let once = false;
  x.hooks.afterRemove = () => {if (!once) {once = true;throw Error('synthetic_delete_ack_lost');}};
  const first = await x.run();assert.equal(first.completed,false);assert.equal(first.deletedObjects,0);
  const deleted = x.cleanupWrites().find(row => row.op === 'remove').key,planBefore = Buffer.from(x.f.bytes(planKey));
  assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,1);
  x.hooks.afterRemove = null;const second = await x.run();assert.equal(second.completed,true);assert.equal(second.alreadyAbsentObjects,1);
  assert.equal(second.deletedObjects,3);assert.equal(x.cleanupWrites().filter(row => row.op === 'remove' && row.key === deleted).length,1);
  assert.deepEqual(x.f.bytes(planKey),planBefore);assert.equal(x.cleanupWrites().filter(row => row.op === 'write').length,1);x.assertKept();x.assertState();
});

test('resume after an unacknowledged final manifest removal uses durable proof without requiring the missing part',async () => {
  const x = await fixture();x.hooks.afterRemove = key => {if (key === x.manifestKey) throw Error('synthetic_final_ack_lost');};
  const first = await x.run();assert.equal(first.completed,false);assert.equal(first.deletedObjects,3);assert.equal(x.f.objects.has(x.manifestKey),false);
  const before = x.f.events.length,mutations = x.cleanupWrites().length;x.hooks.afterRemove = null;
  const second = await x.run();assert.equal(second.completed,true);assert.equal(second.status,'already_empty');assert.equal(second.remainingObjects,0);
  assert.equal(x.f.events.slice(before).filter(row => row.op === 'read' && row.key.startsWith(root+'files/')).length,0);
  assert.equal(x.cleanupWrites().length,mutations);x.assertKept();x.assertState();
});

test('post-plan byte changes, newly completed generation and newly pinned reader stop before the next deletion',async t => {
  await t.test('same ETag and size with changed bytes',async () => {
    const x = await fixture();x.f.hooks.afterWrite = key => {
      if (key === planKey) {const row = x.f.objects.get(x.partKeys[0]);row.data = Buffer.alloc(row.data.length,121);}
    };
    const result = await x.run();assert.equal(result.completed,false);assert.match(result.errorCode,/object_changed/);
    assert.equal(x.cleanupWrites().filter(row => row.op === 'remove' && row.key === x.partKeys[0]).length,0);x.assertKept();
  });
  for (const [name,change,error] of [
    ['expired lease',x => x.f.advance(11*60000),/lease_expired/],
    ['new complete',x => x.f.put(root+'complete.json',{synthetic:true}),/generation_complete/],
    ['new pin',x => {x.hooks.pins = [target.generationId];},/protected/],
  ]) await t.test(name,async () => {
    const x = await fixture();x.hooks.afterRemove = () => change(x);const result = await x.run();
    assert.equal(result.completed,false);assert.match(result.errorCode,error);assert.equal(result.deletedObjects,1);
    assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,1);x.assertKept();
  });
});

test('an empty abandoned generation is a verified no-op without inspecting the retained source',async () => {
  const x = await fixture();for (const key of x.partKeys) x.f.objects.delete(key);
  const result = await x.run();assert.equal(result.completed,true);assert.equal(result.status,'already_empty');
  assert.equal(result.remainingObjects,0);assert.equal(x.cleanupWrites().length,0);assert.equal(x.f.events.filter(row => row.op === 'verify').length,1);
  x.assertKept();x.assertState();
});
