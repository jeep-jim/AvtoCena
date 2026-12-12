import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {REVIEWED_ABANDONED_KOREA_GENERATION as nativeTarget,REVIEWED_ABANDONED_KOREA_GENERATIONS as nativeTargets,
  KOREA_ABANDONED_GENERATION_PLAN_KEYS as nativePlanKeys} from '../scripts/catalog-next/korea-abandoned-generation-gc.mjs';
import {createKoreaSourceIdentity,KOREA_SOURCE_SCOPE,koreaSourceRoot} from '../scripts/catalog-next/korea-contract.mjs';
import {KOREA_STATE_KEYS,koreaGenerationRoot,koreaStateDigest} from '../scripts/catalog-next/korea-state.mjs';
import {koreaStateFixture,koreaTestReference} from './fixtures/catalog-next-korea-state-fixture.mjs';
import {KOREA_RETENTION_QUEUE} from '../scripts/catalog-next/korea-retention.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const identity = createKoreaSourceIdentity({runId:nativeTarget.owner.runId,attempt:nativeTarget.owner.attempt,
  producerSha:nativeTarget.owner.revision,scope:KOREA_SOURCE_SCOPE});
const root = koreaGenerationRoot(nativeTarget.generationId),sourceRoot = koreaSourceRoot(identity),runtimeSha = 'c'.repeat(40);
const manifestFor = (target,sourceIdentity = identity) => Buffer.from(JSON.stringify({version:1,schemaVersion:1,
  kind:'korea-local-generation-v1',market:'korea',minimumYear:2015,generationId:target.generationId,
  pricingRuntimeSha:target.runtimeSha,prepared:true,published:false,activationAuthorized:false,
  source:{identity:sourceIdentity,sourceRoot:koreaSourceRoot(sourceIdentity),receiptSha256:'e'.repeat(64)}}) + '\n');
const manifestRaws = nativeTargets.map(target => manifestFor(target)),manifestRaw = manifestRaws[0];
// The native manifest is private. Offline tests substitute only its fixed
// expected digest in an in-memory copy of this module, then run the complete
// real collector against synthetic sealed bytes. Production has no target or
// digest injection API; its exact native constant is separately asserted.
const moduleUrl = new URL('../scripts/catalog-next/korea-abandoned-generation-gc.mjs',import.meta.url);
const nativeModuleSource = await fs.readFile(moduleUrl,'utf8');
async function loadCollector(manifests = manifestRaws) {
  let moduleSource = nativeModuleSource;
  for (const [index,target] of nativeTargets.entries()) {
    assert.equal(moduleSource.split(target.manifestSha256).length,2);
    moduleSource = moduleSource.replace(target.manifestSha256,hash(manifests[index]));
  }
  moduleSource = moduleSource.replace(/from '(\.\/[^']+)'/g,(_,name) => `from '${new URL(name,moduleUrl).href}'`);
  return import('data:text/javascript;base64,' + Buffer.from(moduleSource).toString('base64'));
}
const compiled = await loadCollector();
const {KOREA_ABANDONED_GENERATION_PLAN_KEY:planKey,REVIEWED_ABANDONED_KOREA_GENERATION:target} = compiled;

async function fixture(index = 0,{module = compiled,manifests = manifestRaws} = {}) {
  const target = module.REVIEWED_ABANDONED_KOREA_GENERATIONS[index],planKey = module.KOREA_ABANDONED_GENERATION_PLAN_KEYS[index];
  const root = koreaGenerationRoot(target.generationId),manifestRaw = manifests[index];
  const roots = module.REVIEWED_ABANDONED_KOREA_GENERATIONS.map(row => koreaGenerationRoot(row.generationId));
  const f = koreaStateFixture(),lease = await f.lease(500);
  await f.publish(lease,koreaTestReference(101));
  // The new accepted generation intentionally reuses this complete source.
  await f.publish(lease,koreaTestReference(102,{sourceRoot}));
  const partKeys = [],addPartFor = (generationIndex,name,index,bytes) => {
    const key = roots[generationIndex] + 'files/' + name + '/' + index + '-' + hash(bytes);
    f.objects.set(key,{etag:'"part-' + partKeys.length + '"',data:Buffer.from(bytes)});partKeys.push(key);return key;
  };
  const addPart = (name,partIndex,bytes) => addPartFor(index,name,partIndex,bytes);
  addPart('details.sqlite',0,Buffer.from('synthetic first SQLite part'));
  addPart('details.sqlite',1,Buffer.from('synthetic second SQLite part'));
  addPart('SOURCE.json',0,Buffer.from('synthetic saved source descriptor'));
  const manifestKey = addPart('GENERATION.json',0,gzipSync(manifestRaw));
  const retained = [sourceRoot+'PACKED_COMPLETE.json',sourceRoot+'packed/0.gz',
    koreaGenerationRoot('gen_korea_102_1')+'files/query.sqlite/0-'+'f'.repeat(64),
    koreaGenerationRoot('gen_korea_999_1')+'files/details.sqlite/0-'+'f'.repeat(64)];
  for (const key of retained) f.put(key,{synthetic:'preserved'});
  const kept = new Map(retained.map(key => [key,Buffer.from(f.bytes(key))]));
  const hooks = {beforeList:null,beforeRemove:null,afterRemove:null,beforePins:null,verification:null,pins:[]};
  const storage = {...f.storage,
    async list(prefix) {
      assert.ok(roots.includes(prefix),'only the two fixed abandoned generations are listed');f.events.push({op:'list',key:prefix});
      await hooks.beforeList?.(prefix);
      return [...f.objects.entries()].filter(([key]) => key.startsWith(prefix)).map(([key,value]) => ({key,etag:value.etag,size:value.data.length}));
    },
    async remove(key,condition) {
      assert.ok(partKeys.includes(key),'no source or caller-selected removal');
      const selectedPlan = module.KOREA_ABANDONED_GENERATION_PLAN_KEYS[roots.findIndex(prefix => key.startsWith(prefix))];
      assert.ok(f.objects.has(selectedPlan),'matching durable plan before delete');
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
  const run = () => module.collectKnownAbandonedKoreaGeneration({storage,state:f.state,lease,runtimeSha,
    verifyAcceptedPublication,readPinnedGenerations:async () => {await hooks.beforePins?.();return hooks.pins;}});
  const cleanupWrites = () => f.events.filter(row => row.op === 'remove' || row.op === 'write'
    && module.KOREA_ABANDONED_GENERATION_PLAN_KEYS.includes(row.key));
  const stateBefore = {accepted:f.bytes('accepted'),intent:f.bytes('intent'),lease:f.bytes('lease')};
  const assertKept = () => {for (const [key,bytes] of kept) assert.deepEqual(f.bytes(key),bytes);f.assertForeign();
    assert.equal(f.events.filter(row => row.key?.startsWith(sourceRoot)).length,0,'source archive is not even read by this collector');};
  return {f,lease,hooks,storage,run,addPart,addPartFor,partKeys,manifestKey,cleanupWrites,assertKept,target,root,planKey,manifestRaw,
    assertState() {for (const [name,bytes] of Object.entries(stateBefore)) assert.deepEqual(f.bytes(name),bytes);}};
}

// The injected event occurs while sibling object reads are still pending,
// so their following fresh guards must see it before starting a deletion.
function holdSiblingReadsUntilFirstRemoval(x) {
  const read = x.storage.read,afterRemove = x.hooks.afterRemove;
  let first,release;const gate = new Promise(resolve => {release = resolve;});
  x.storage.read = async key => {
    if (x.f.objects.has(x.planKey) && key !== x.manifestKey && x.partKeys.includes(key)) {
      first ??= key;
      if (key !== first) await gate;
    }
    return read(key);
  };
  x.hooks.afterRemove = async key => {
    try {await afterRemove?.(key);} finally {setImmediate(release);}
  };
}

test('the production collector is fixed to the exact reviewed native owner and manifest',() => {
  assert.deepEqual(nativeTarget.owner,{runId:'47272826473',attempt:'1',revision:'889dc15f294f1cfa438892f1a012339bd9a7f4d5'});
  assert.equal(nativeTarget.generationId,'gen_korea_47272826473_1');
  assert.equal(nativeTarget.manifestSha256,'b24e917435f2ac278322d30160d92ccbb7766d49df07cdb2fe6fb46ec728103c');
  assert.ok(Object.isFrozen(nativeTarget) && Object.isFrozen(nativeTarget.owner));
  assert.equal(nativePlanKeys[0],'catalog/market-rebuild/v1/korea/gc/plans/371d399d3b44fa202c6a67320b954dd66116d79f776a9767b30e1c8e9310fc0c.json');
});

test('abandoned-generation report and aggregate preserve only validated storage diagnostics',async()=>{
  const x=await fixture(),diagnostic={method:'GET',area:'storage',httpStatus:503,attempts:3};
  x.hooks.beforeList=()=>{throw Object.assign(Error('korea_storage_http'),{storageDiagnostic:diagnostic,privateUrl:'PRIVATE_NONCE'});};
  const result=await x.run();assert.equal(result.completed,false);assert.equal(result.errorCode,'korea_storage_http');
  assert.deepEqual(result.storageDiagnostic,diagnostic);assert.deepEqual(result.generations[0].storageDiagnostic,diagnostic);
  assert.equal(x.cleanupWrites().length,0);assert.doesNotMatch(JSON.stringify(result),/PRIVATE_NONCE|privateUrl/);x.assertKept();x.assertState();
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
  holdSiblingReadsUntilFirstRemoval(x);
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
    const x = await fixture();x.hooks.afterRemove = () => change(x);holdSiblingReadsUntilFirstRemoval(x);const result = await x.run();
    assert.equal(result.completed,false);assert.match(result.errorCode,error);assert.equal(result.deletedObjects,1);
    assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,1);x.assertKept();
  });
});

test('an empty abandoned generation is a verified no-op without inspecting the retained source',async () => {
  const x = await fixture();for (const key of x.partKeys) x.f.objects.delete(key);
  const result = await x.run();assert.equal(result.completed,true);assert.equal(result.status,'already_empty');
  assert.equal(result.remainingObjects,0);assert.equal(x.cleanupWrites().length,0);assert.equal(x.f.events.filter(row => row.op === 'verify').length,2);
  x.assertKept();x.assertState();
});

test('cycle6 has its exact generation owner and manifest, separately pinned to the retained source4 identity',() => {
  assert.equal(nativeTargets.length,2);assert.equal(nativeTargets[0],nativeTarget);
  const second = nativeTargets[1];
  assert.deepEqual(second.owner,{runId:'47317488081',attempt:'1',revision:'fad6e47610f6d227a12fb1e31dfd1ed3f38cd9a8'});
  assert.equal(second.generationId,'gen_korea_47317488081_1');
  assert.equal(second.manifestSha256,'f68bdbf232691d653a987ede40014230294556be6557053060661c951814756a');
  assert.equal(second.runtimeSha,'a2305966a5144be2aa3410a3826520bc63b785d4');
  assert.deepEqual(second.sourceIdentity,identity);assert.notEqual(second.owner.runId,second.sourceIdentity.runId);
  assert.equal(second.workflowConclusion,'failure');assert.equal(second.published,false);assert.equal(second.leaseReleased,true);
  assert.ok(Object.isFrozen(nativeTargets) && Object.isFrozen(second) && Object.isFrozen(second.owner)
    && Object.isFrozen(second.sourceIdentity));
  assert.equal(new Set(nativePlanKeys).size,2);
  assert.equal(nativePlanKeys[1],`catalog/market-rebuild/v1/korea/gc/plans/${koreaStateDigest(second)}.json`);
});

test('real collector retires all cycle6 reached files and unordered 175 query parts including index178, retaining source4 and accepted bytes',async () => {
  const x = await fixture(1);
  for (const key of x.partKeys) x.f.objects.delete(key);x.partKeys.length = 0;
  const fileParts = {'DISPOSITIONS.ndjson':5,'FILTER_SEMANTICS.json':1,'FX_RECEIPT.json':1,'GENERATION.json':1,
    'RECONCILIATION.json':1,'RUNTIME_CONTEXT.json':1,'SOURCE.json':1,'details.sqlite':450,
    'editorial.json':1,'encyclopedia.json':15,'exchange-rates.json':1,'korea-market.json':1};
  for (const [name,count] of Object.entries(fileParts)) for (let index = 0; index < count; index++) {
    x.addPart(name,index,name === 'GENERATION.json' ? gzipSync(x.manifestRaw) : Buffer.from(`synthetic ${name}/${index}`));
  }
  const missing = new Set([3,81,125,176]);
  for (let index = 178; index >= 0; index--) if (!missing.has(index)) x.addPart('query.sqlite',index,Buffer.from('query '+index));
  assert.equal(x.partKeys.length,654);
  x.hooks.pins = ['gen_korea_101_1','gen_korea_102_1'];
  const result = await x.run();assert.equal(result.completed,true);assert.equal(result.reviewedGenerations,2);
  assert.equal(result.deletedObjects,654);assert.equal(result.remainingObjects,0);
  assert.deepEqual(result.generations.map(row => [row.generationId,row.status]),[
    ['gen_korea_47272826473_1','already_empty'],['gen_korea_47317488081_1','complete']]);
  const plan = JSON.parse(x.f.bytes(x.planKey));
  assert.deepEqual(plan.target,x.target);assert.equal(plan.manifestJson,x.manifestRaw.toString());
  assert.equal(plan.objects.filter(row => row.key.includes('/query.sqlite/')).length,175);
  assert.ok(plan.objects.some(row => row.key.includes('/query.sqlite/178-')));
  assert.equal(plan.objects.some(row => row.key.includes('/query.sqlite/176-')),false);
  assert.equal(x.cleanupWrites().at(-1).key,x.manifestKey);
  for (const field of ['sourceWrites','acceptedStateWrites','intentStateWrites','providerRequests','applicationBuilds','hostWrites']) assert.equal(result[field],0);
  x.assertKept();x.assertState();
});

test('both native abandoned generations use independent plans and contribute to the entry-compatible aggregate',async () => {
  const x = await fixture();
  const manifest6 = x.addPartFor(1,'GENERATION.json',0,gzipSync(manifestRaws[1]));
  x.addPartFor(1,'query.sqlite',178,Buffer.from('acknowledged last-index query part'));
  const result = await x.run();assert.equal(result.completed,true);assert.equal(result.deletedObjects,6);
  assert.equal(result.remainingObjects,0);assert.deepEqual(result.generations.map(row => row.deletedObjects),[4,2]);
  const plans = compiled.KOREA_ABANDONED_GENERATION_PLAN_KEYS.map(key => JSON.parse(x.f.bytes(key)));
  assert.deepEqual(plans.map(plan => plan.target.generationId),nativeTargets.map(target => target.generationId));
  assert.ok(plans.every(plan => plan.objects.every(row => row.key.startsWith(koreaGenerationRoot(plan.target.generationId)))));
  assert.equal(x.cleanupWrites().filter(row => row.op === 'write').length,2);
  assert.equal(x.cleanupWrites().at(-1).key,manifest6);x.assertKept();x.assertState();
});

test('cycle6 rejects a manifest whose source was incorrectly derived from its generation owner',async () => {
  const owner = nativeTargets[1].owner;
  const wrongSource = createKoreaSourceIdentity({runId:owner.runId,attempt:owner.attempt,producerSha:owner.revision,scope:KOREA_SOURCE_SCOPE});
  const manifests = [manifestRaws[0],manifestFor(nativeTargets[1],wrongSource)],module = await loadCollector(manifests);
  const x = await fixture(1,{module,manifests}),result = await x.run();
  assert.equal(result.completed,false);assert.match(result.errorCode,/manifest_binding/);
  assert.equal(x.cleanupWrites().length,0);x.assertKept();
});

test('cycle6 still requires accepted and live-verified publication and remains protected by current, rollback, pending, pins and complete',async t => {
  const cases = [
    ['no accepted',x => x.f.objects.delete(KOREA_STATE_KEYS.accepted),/publication_required/],
    ['pending target',async x => x.f.state.reserve({lease:x.lease,previousAccepted:await x.f.state.read('accepted'),
      candidate:koreaTestReference(47317488081,{manifestSha256:x.target.manifestSha256,sourceRoot}),nonce:'f'.repeat(32)}),/publication_required/],
    ['current target',async x => x.f.publish(x.lease,koreaTestReference(47317488081,{manifestSha256:x.target.manifestSha256,sourceRoot})),/protected/],
    ['rollback target',async x => {await x.f.publish(x.lease,koreaTestReference(47317488081,{manifestSha256:x.target.manifestSha256,sourceRoot}));
      await x.f.publish(x.lease,koreaTestReference(104,{sourceRoot}));},/protected/],
    ['active reader',x => {x.hooks.pins = [x.target.generationId];},/protected/],
    ['complete receipt',x => x.f.put(x.root+'complete.json',{synthetic:true}),/generation_complete/],
    ['live verification failed',x => {x.hooks.verification = value => ({...value,verified:false});},/served_publication_required/],
    ['lease expired',x => x.f.advance(11*60000),/lease_expired/],
  ];
  for (const [name,change,error] of cases) await t.test(name,async () => {
    const x = await fixture(1);await change(x);const result = await x.run();
    assert.equal(result.completed,false);assert.match(result.errorCode,error);
    assert.equal(x.cleanupWrites().length,0);x.assertKept();
  });
});

test('cycle6 fixed file limits reject late, out-of-range, duplicate and foreign objects before a plan exists',async t => {
  const cases = [
    ['details part450',x => x.root+'files/details.sqlite/450-'+'f'.repeat(64),/part_key/],
    ['encyclopedia part15',x => x.root+'files/encyclopedia.json/15-'+'f'.repeat(64),/part_key/],
    ['query part179',x => x.root+'files/query.sqlite/179-'+'f'.repeat(64),/part_key/],
    ['unstarted reports',x => x.root+'files/reports.sqlite/0-'+'f'.repeat(64),/part_key/],
    ['retained source4',() => sourceRoot+'packed/0.gz',/foreign_generation/],
    ['accepted generation',() => koreaGenerationRoot('gen_korea_102_1')+'files/query.sqlite/0-'+'f'.repeat(64),/foreign_generation/],
  ];
  for (const [name,key,error] of cases) await t.test(name,async () => {
    const x = await fixture(1),list = x.storage.list;
    x.storage.list = async prefix => [...await list(prefix),...(prefix === x.root ? [{key:key(x),etag:'"foreign"',size:1}] : [])];
    const result = await x.run();assert.equal(result.completed,false);assert.match(result.errorCode,error);
    assert.equal(x.cleanupWrites().length,0);x.assertKept();
  });
  await t.test('same query slot with two hashes',async () => {
    const x = await fixture(1);x.addPart('query.sqlite',178,Buffer.from('first'));x.addPart('query.sqlite',178,Buffer.from('second'));
    const result = await x.run();assert.equal(result.completed,false);assert.match(result.errorCode,/duplicate_part/);
    assert.equal(x.cleanupWrites().length,0);x.assertKept();
  });
  await t.test('acknowledged query bytes disagree with the content-addressed key',async () => {
    const x = await fixture(1),key = x.addPart('query.sqlite',178,Buffer.from('acknowledged'));
    x.f.objects.get(key).data = Buffer.alloc(x.f.objects.get(key).data.length,120);
    const result = await x.run();assert.equal(result.completed,false);assert.match(result.errorCode,/inventory_changed/);
    assert.equal(x.cleanupWrites().length,0);x.assertKept();
  });
});

test('cycle6 conditional deletion resumes the same durable plan after an unknown first or final removal',async t => {
  for (const position of ['first','manifest']) await t.test(position,async () => {
    const x = await fixture(1);let interrupted = false;
    x.hooks.afterRemove = key => {if (!interrupted && (position === 'first' || key === x.manifestKey)) {
      interrupted = true;throw Error('synthetic_cycle6_delete_ack_lost');
    }};
    if (position === 'first') holdSiblingReadsUntilFirstRemoval(x);
    const first = await x.run();assert.equal(first.completed,false);assert.equal(first.status,'needs_reconciliation');
    const planBefore = Buffer.from(x.f.bytes(x.planKey)),deletedBefore = x.cleanupWrites().filter(row => row.op === 'remove').map(row => row.key);
    assert.equal(deletedBefore.length,position === 'first' ? 1 : 4);
    x.hooks.afterRemove = null;const second = await x.run();assert.equal(second.completed,true);assert.equal(second.remainingObjects,0);
    assert.deepEqual(x.f.bytes(x.planKey),planBefore);assert.equal(x.cleanupWrites().filter(row => row.op === 'write').length,1);
    for (const key of deletedBefore) assert.equal(x.cleanupWrites().filter(row => row.op === 'remove' && row.key === key).length,1);
    x.assertKept();x.assertState();
  });
});

test('cycle6 is rechecked after every removal and stops immediately if a reader pins it',async () => {
  const x = await fixture(1);x.hooks.afterRemove = () => {x.hooks.pins = [x.target.generationId];};
  holdSiblingReadsUntilFirstRemoval(x);
  const result = await x.run();assert.equal(result.completed,false);assert.match(result.errorCode,/protected/);
  assert.equal(result.deletedObjects,1);assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,1);
  assert.equal(x.f.objects.has(x.manifestKey),true);x.assertKept();x.assertState();
});

const deferred = () => {let resolve;const promise = new Promise(done => {resolve = done;});return {promise,resolve};};
function addConcurrentGenerationParts(x) {
  for (let index = 2; index < 8; index++) x.addPart('details.sqlite',index,Buffer.from('synthetic concurrent part '+index));
}

test('abandoned-generation plan reads and removals overlap by exactly four while manifest stays last', {timeout:20_000}, async () => {
  const x = await fixture();addConcurrentGenerationParts(x);
  const read = x.storage.read,remove = x.storage.remove,readGate = deferred(),removeGate = deferred();
  let activeReads = 0,peakReads = 0,activeDeletes = 0,peakDeletes = 0;
  x.storage.read = async key => {
    if (key === x.manifestKey || !x.partKeys.includes(key) || x.f.objects.has(x.planKey)) return read(key);
    activeReads++;peakReads = Math.max(peakReads,activeReads);if (activeReads === 4) readGate.resolve();
    try {await readGate.promise;return await read(key);} finally {activeReads--;}
  };
  x.storage.remove = async (key,condition) => {
    if (key === x.manifestKey) {
      assert.equal(activeDeletes,0);assert.ok(x.partKeys.filter(name => name !== key).every(name => !x.f.objects.has(name)));
      return remove(key,condition);
    }
    activeDeletes++;peakDeletes = Math.max(peakDeletes,activeDeletes);if (activeDeletes === 4) removeGate.resolve();
    try {await removeGate.promise;return await remove(key,condition);} finally {activeDeletes--;}
  };
  const result = await x.run();
  assert.equal(result.completed,true);assert.equal(peakReads,4);assert.equal(peakDeletes,4);
  assert.equal(activeReads,0);assert.equal(activeDeletes,0);assert.equal(result.deletedObjects,x.partKeys.length);
  assert.deepEqual(JSON.parse(x.f.bytes(x.planKey)).objects.map(row => row.key),x.partKeys);
  assert.equal(x.cleanupWrites().at(-1).key,x.manifestKey);x.assertKept();x.assertState();
});

test('abandoned-generation removal failure drains started requests, schedules no fifth part, and preserves manifest', {timeout:20_000}, async () => {
  const x = await fixture();addConcurrentGenerationParts(x);
  const remove = x.storage.remove,entered = deferred(),failed = deferred(),drain = deferred(),started = [];
  x.storage.remove = async (key,condition) => {
    assert.notEqual(key,x.manifestKey);started.push(key);const index = started.length;
    if (index === 4) entered.resolve();
    if (index === 1) {
      await entered.promise;await remove(key,condition);failed.resolve();throw Error('synthetic_delete_ack_lost');
    }
    await drain.promise;return remove(key,condition);
  };
  let settled = false;const running = x.run().then(result => {settled = true;return result;});
  await failed.promise;await new Promise(resolve => setImmediate(resolve));
  assert.equal(started.length,4);assert.equal(settled,false);assert.ok(x.f.objects.has(x.manifestKey));
  drain.resolve();const result = await running;
  assert.equal(result.completed,false);assert.equal(result.deletedObjects,3);assert.equal(result.generations.length,1);
  assert.equal(started.length,4);assert.ok(x.f.objects.has(x.manifestKey));
  assert.ok(started.every(key => !x.f.objects.has(key)));
  const events = x.f.events.length;await new Promise(resolve => setImmediate(resolve));assert.equal(x.f.events.length,events);
  x.assertKept();x.assertState();
});

test('abandoned-generation state observation failure stops every deletion but drains its blocked pins request before returning', {timeout:20_000}, async () => {
  const x = await fixture(),entered = deferred(),drain = deferred();let failed = false,pinCalls = 0,settled = false;
  x.f.hooks.beforeRead = key => {
    if (x.f.objects.has(x.planKey) && key === KOREA_STATE_KEYS.accepted && !failed) {
      failed = true;throw Error('korea_storage_observation_failed');
    }
  };
  x.hooks.beforePins = async () => {
    if (x.f.objects.has(x.planKey) && ++pinCalls === 1) {entered.resolve();await drain.promise;}
  };
  const running = x.run().then(result => {settled = true;return result;});
  await entered.promise;await new Promise(resolve => setImmediate(resolve));
  assert.equal(failed,true);assert.equal(settled,false);assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,0);
  drain.resolve();const result = await running;
  assert.equal(result.completed,false);assert.equal(result.errorCode,'korea_state_read_failed');
  assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,0);
  assert.ok(x.partKeys.every(key => x.f.objects.has(key)));x.assertKept();x.assertState();
});

test('abandoned-generation lease expiry during pre-delete pins preserves every part and the queue',async () => {
  const x = await fixture(),read = x.storage.read;let objectRead = false,expired = false;
  x.f.put(KOREA_RETENTION_QUEUE,{version:1,kind:'korea-retention-queue-v1',market:'korea',revision:1,items:[]});
  const queueBefore = Buffer.from(x.f.bytes(KOREA_RETENTION_QUEUE));
  const before = new Map(x.partKeys.map(key => [key,Buffer.from(x.f.bytes(key))]));
  x.storage.read = async key => {
    const result = await read(key);
    if (x.f.objects.has(x.planKey) && key !== x.manifestKey && x.partKeys.includes(key)) objectRead = true;
    return result;
  };
  x.hooks.beforePins = () => {
    if (objectRead && !expired) {expired = true;x.f.advance(11*60000);}
  };
  const result = await x.run();
  assert.equal(expired,true);assert.equal(result.completed,false);assert.match(result.errorCode,/lease_expired/);
  assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,0);
  for (const [key,bytes] of before) assert.deepEqual(x.f.bytes(key),bytes);
  assert.deepEqual(x.f.bytes(KOREA_RETENTION_QUEUE),queueBefore);x.assertKept();x.assertState();
});

async function sealAbandonedPlanBeforeDeletion(x) {
  x.hooks.beforePins = () => {
    if (x.f.objects.has(x.planKey)) throw Error('synthetic_pause_after_plan');
  };
  const result = await x.run();assert.equal(result.completed,false);assert.equal(result.deletedObjects,0);
  assert.ok(x.f.objects.has(x.planKey));assert.equal(x.cleanupWrites().filter(row => row.op === 'remove').length,0);
  x.hooks.beforePins = null;
  return Buffer.from(x.f.bytes(x.planKey));
}

test('abandoned-generation resume skips a large absent prefix without GETs or extra authority observations',async () => {
  const pinCounts = [];
  for (const absentCount of [0,48]) {
    const x = await fixture(),keep = x.partKeys.find(key => key.includes('/SOURCE.json/')),absent = [];
    for (const key of x.partKeys) if (key !== x.manifestKey && key !== keep) x.f.objects.delete(key);
    for (let index = 0; index < absentCount; index++) absent.push(x.addPart('details.sqlite',index,Buffer.from('synthetic previous part '+index)));
    const planBefore = await sealAbandonedPlanBeforeDeletion(x);
    for (const key of absent) x.f.objects.delete(key);
    const eventsBefore = x.f.events.length;let pins = 0;
    x.hooks.beforePins = () => {pins++;};
    x.f.hooks.beforeRead = key => assert.ok(!absent.includes(key),'listed-absent parts must not be read on resume');
    const result = await x.run(),events = x.f.events.slice(eventsBefore);
    assert.equal(result.completed,true);assert.equal(result.deletedObjects,2);
    assert.equal(result.alreadyAbsentObjects,absentCount);assert.equal(result.remainingObjects,0);
    assert.deepEqual(events.filter(row => row.op === 'remove').map(row => row.key),[keep,x.manifestKey]);
    assert.equal(events.filter(row => row.op === 'read' && absent.includes(row.key)).length,0);
    assert.deepEqual(x.f.bytes(x.planKey),planBefore);x.assertKept();x.assertState();pinCounts.push(pins);
  }
  assert.ok(pinCounts[0] > 0);assert.equal(pinCounts[1],pinCounts[0]);
});

test('a skipped abandoned part that reappears is never deleted and blocks manifest or final completion',async t => {
  for (const phase of ['before_manifest','after_manifest']) await t.test(phase,async () => {
    const x = await fixture(),skipped = x.partKeys[0];
    const planBefore = await sealAbandonedPlanBeforeDeletion(x),saved = x.f.objects.get(skipped);
    x.f.objects.delete(skipped);const eventsBefore = x.f.events.length;let restored = false;
    x.hooks.afterRemove = key => {
      if (!restored && (phase === 'before_manifest' ? key !== x.manifestKey : key === x.manifestKey)) {
        x.f.objects.set(skipped,saved);restored = true;
      }
    };
    const result = await x.run(),events = x.f.events.slice(eventsBefore);
    assert.equal(restored,true);assert.equal(result.completed,false);
    assert.match(result.errorCode,phase === 'before_manifest' ? /manifest_not_last/ : /generation_not_empty/);
    assert.equal(events.filter(row => row.op === 'remove' && row.key === skipped).length,0);
    assert.equal(events.filter(row => row.op === 'read' && row.key === skipped).length,0);
    assert.deepEqual(x.f.objects.get(skipped),saved);
    assert.equal(x.f.objects.has(x.manifestKey),phase === 'before_manifest');
    assert.deepEqual(x.f.bytes(x.planKey),planBefore);x.assertKept();x.assertState();
  });
});
