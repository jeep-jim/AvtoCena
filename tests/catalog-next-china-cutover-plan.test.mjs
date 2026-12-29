import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {CHINA_CUTOVER_52333824895 as p, CHINA_CUTOVER_52474414565 as nextProfile} from '../scripts/catalog-next/china-cutover-evidence.mjs';
import {buildChinaRegistryMigrationPlan} from '../scripts/catalog-next/china-cutover-plan.mjs';
import {stageChinaRegistryMigration,verifyChinaRegistryStageInvocation} from '../scripts/catalog-next/china-registry-stage.mjs';
import {createPrivateChinaRegistryStageStorage} from '../scripts/catalog-next/private-storage.mjs';

const legacyCurrent = 'gen_china_51359439114_1', legacyRollback = 'gen_china_51118319801_1';
function fixture(profile = p) {
  const active = {generationId:profile.activeId,generationManifestSha256:profile.activeManifest,receiptSha256:profile.activeReceipt,
    sourceDescriptorSha256:profile.activeDescriptor,runtimeSha:profile.activeRuntime,sourceObservedAt:profile.activeObservedAt,
    sourceCursor:profile.activeCursor,owner:structuredClone(profile.activeOwner),rows:profile.activeRows};
  const rollback = {generationId:profile.previousId,generationManifestSha256:profile.previousManifest,receiptSha256:profile.previousReceipt,
    sourceDescriptorSha256:profile.previousDescriptor,runtimeSha:profile.previousRuntime,sourceObservedAt:profile.previousObservedAt,
    sourceCursor:profile.previousCursor,owner:structuredClone(profile.previousOwner),rows:profile.previousRows};
  const publication = {version:1,kind:'china-live-publication-pair-v1',market:'china',status:'observed',
    webReleaseSha:profile.activeRelease,webImageId:profile.activeImage,observedAt: profile === nextProfile ? '2026-12-29T09:19:11.899Z' : '2026-12-28T18:25:00.000Z',active,rollback,deletionPermitted:false};
  const host = (ref, isActive) => ({active:isActive,running:isActive,readOnly:true,
    imagePresent:true,generationId:ref.generationId,manifestSha256:ref.generationManifestSha256,
    webReleaseSha:profile.activeRelease,imageId:profile.activeImage});
  const witness = {kind:'china-cutover-evidence-v1',stateWrites:0,cutoverAuthorized:false,deletionPermitted:false,
    observedAt: profile === nextProfile ? '2026-12-29T09:25:00.000Z' : '2026-12-28T19:08:00.000Z',native:{current:legacyCurrent,rollback:legacyRollback,pending:false,
      inspection:'resolved',intentStatus:'aborted',leaseStatus:'released',protected:[legacyCurrent,legacyRollback],
      binding:{accepted:'a'.repeat(64),intent:'b'.repeat(64)}},active:host(active,true),
    predecessor:{generationId:profile.previousId,manifestSha256:profile.previousManifest,archiveReceiptSha256:profile.previousReceipt,
      retained:[host(rollback,false)]},protectedGenerationIds:[legacyCurrent,legacyRollback,profile.activeId,profile.previousId,'gen_china_123456_2']};
  const archive = (ref,kind) => ({kind,completed:true,storageWrites:0,filesVerified:8,sqliteVerified:2,
    generationId:ref.generationId,rows:ref.rows,sourceObservedAt:ref.sourceObservedAt,
    manifestSha256:ref.generationManifestSha256,receiptSha256:ref.receiptSha256});
  return {publication,witness,activeArchive:{...archive(active,'china-active-storage-verification-v1'),
    cutoverAuthorized:false,deletionPermitted:false},rollbackArchive:profile === nextProfile
      ? {...archive(rollback,profile.previousArchiveKind),cutoverAuthorized:false,deletionPermitted:false}
      : archive(rollback,'china-rollback-storage-verification-v1')};
}

test('keeps both registry pairs and any additional protected generation in a read-only proposal', () => {
  const f=fixture(), plan=buildChinaRegistryMigrationPlan(f);
  assert.deepEqual(plan.proposed,{current:f.publication.active,rollback:f.publication.rollback});
  assert.deepEqual(plan.protectedGenerationIds,f.witness.protectedGenerationIds.toSorted());
  assert.equal(plan.legacyPrecondition.acceptedFingerprint,'a'.repeat(64));
  assert.equal(plan.legacyPrecondition.intentFingerprint,'b'.repeat(64));
  assert.equal(plan.cutoverAuthorized,false);
  assert.equal(plan.deletionPermitted,false);
  for(const field of ['requiresFreshHostReadback','requiresLease','requiresConditionalWrites'])assert.equal(plan[field],true);
});

const invalid = [
  ['substituted archive', f=>{f.activeArchive.receiptSha256='f'.repeat(64)}, /archive_binding/],
  ['wrong archive role', f=>{f.rollbackArchive.kind=f.activeArchive.kind}, /archive_binding/],
  ['incomplete restore', f=>{f.rollbackArchive.sqliteVerified=1}, /archive_binding/],
  ['active authority in input', f=>{f.activeArchive.deletionPermitted=true}, /active_archive_authority/],
  ['unfinished legacy writer', f=>{f.witness.native.pending=true}, /legacy_binding/],
  ['unbound legacy fingerprint', f=>{delete f.witness.native.binding.intent}, /legacy_binding/],
  ['wrong active pricing runtime', f=>{f.publication.active.runtimeSha='a'.repeat(40)}, /publication_binding/],
  ['wrong rollback pricing runtime', f=>{f.publication.rollback.runtimeSha='a'.repeat(40)}, /publication_binding/],
  ['wrong rollback cursor below active', f=>{f.publication.rollback.sourceCursor-=1}, /publication_binding/],
  ['wrong active date in pair and archive', f=>{
    f.publication.active.sourceObservedAt=f.activeArchive.sourceObservedAt='2026-12-28T17:03:00.000Z';
  }, /publication_binding/],
  ['wrong rollback date in pair and archive', f=>{
    f.publication.rollback.sourceObservedAt=f.rollbackArchive.sourceObservedAt='2026-12-27T14:59:00.000Z';
  }, /publication_binding/],
  ['wrong active count in pair and archive', f=>{
    f.publication.active.rows=f.activeArchive.rows=p.activeRows+1;
  }, /publication_binding/],
  ['wrong rollback count in pair and archive', f=>{
    f.publication.rollback.rows=f.rollbackArchive.rows=p.previousRows+1;
  }, /publication_binding/],
  ['readback predates publication', f=>{f.witness.observedAt='2026-12-28T18:24:59.999Z'}, /legacy_binding/],
  ['writable current mount', f=>{f.witness.active.readOnly=false}, /host_binding/],
  ['retained image missing', f=>{f.witness.predecessor.retained[0].imagePresent=false}, /host_binding/],
  ['old rollback omitted', f=>{f.witness.protectedGenerationIds=f.witness.protectedGenerationIds.filter(x=>x!==legacyRollback)}, /protection_closure/],
  ['rollback source rewound', f=>{f.publication.rollback.sourceCursor=p.activeCursor+1}, /publication_binding/],
];
for(const [label, alter, error] of invalid) test('rejects ' + label, () => {
  const f=fixture(); alter(f);
  assert.throws(() => buildChinaRegistryMigrationPlan(f),error);
});

function stageFixture() {
  const {witness, ...proofs}=fixture();
  const freshWitness=structuredClone(witness);
  freshWitness.observedAt='2026-12-29T07:20:00.000Z';
  return {...proofs,historicalWitness:witness,freshWitness,
    now:()=>Date.parse('2026-12-29T07:20:01.000Z')};
}

test('storage staging accepts only the separate exact reviewed push marker',()=>{
  const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
    GITHUB_REF:'refs/heads/main',GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/.github/workflows/china-registry-migration-plan.yml@refs/heads/main',
    GITHUB_JOB:'plan',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1'};
  const verifyMarker=value=>value;
  const binding=verifyChinaRegistryStageInvocation({env,verifyMarker});
  assert.equal(binding.markerPath,'.github/market-runs/china-registry-migration-stage.json');
  assert.equal(binding.operation,'stage-china-registry-migration-v1');
  for(const changes of [{GITHUB_JOB:'contracts'},{GITHUB_EVENT_NAME:'pull_request'},
    {GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_RUN_ATTEMPT:'2'}]) {
    assert.throws(()=>verifyChinaRegistryStageInvocation({env:{...env,...changes},verifyMarker}),/stage_invocation/);
  }
  assert.throws(()=>verifyChinaRegistryStageInvocation({env,verifyMarker:()=>{
    throw new Error('readonly_invocation_marker_only_diff');
  }}),/readonly_invocation_marker_only_diff/);
});

test('one conditional stage and fresh native checks surround a verified independent readback', async()=>{
  const input=stageFixture(),calls=[];
  let data;
  const storage={assertPrivateBucket:async()=>{calls.push('privacy');return {verified:true};},
    create:async bytes=>{calls.push('create');data=Buffer.from(bytes);},
    read:async()=>{calls.push('read');return {data};}};
  const result=await stageChinaRegistryMigration({...input,storage,assertCurrent:async()=>{calls.push('snapshot');}});
  assert.deepEqual(calls,['privacy','snapshot','create','read','snapshot']);
  assert.equal(result.created,true);
  assert.equal(result.cutoverAuthorized,false);
  assert.equal(result.deletionPermitted,false);
  assert.equal(result.current,p.activeId);
  assert.equal(result.rollback,p.previousId);
  assert.deepEqual(result.protectedGenerationIds,input.freshWitness.protectedGenerationIds.toSorted());
  const record=JSON.parse(data);
  assert.equal(record.status,'staged');
  assert.equal(record.kind,'china-registry-migration-stage-v1');
  assert.equal(record.requiresLease,true);
  assert.equal(record.requiresConditionalWrites,true);
  assert.equal(record.cutoverAuthorized,false);
  assert.equal(record.deletionPermitted,false);

  storage.create=async()=>{throw new Error('one acknowledgement lost or object already exists');};
  assert.equal((await stageChinaRegistryMigration({...input,storage,assertCurrent:async()=>{}})).created,false);
  data=Buffer.from('{}');
  await assert.rejects(stageChinaRegistryMigration({...input,storage,assertCurrent:async()=>{}}), /stage_readback_mismatch/);
});

for(const [label,mutate,code] of [
  ['changed native receipt',x=>{x.freshWitness.native.binding.intent='d'.repeat(64);},'stage_precondition_changed'],
  ['changed host protection closure',x=>{x.freshWitness.protectedGenerationIds.push('gen_china_666_1');},'stage_precondition_changed'],
  ['stale observation',x=>{x.now=()=>Date.parse('2026-12-29T07:23:00.001Z');},'stage_observation_stale'],
]) test('does not stage on '+label,async()=>{
  const input=stageFixture();mutate(input);
  const storage={assertPrivateBucket:async()=>{assert.fail('must stop before storage access');}};
  await assert.rejects(stageChinaRegistryMigration({...input,storage,assertCurrent:async()=>{}}),new RegExp(code));
});

test('a changed native snapshot before or after conditional staging cannot emit a staged receipt',async()=>{
  for(const failAt of [1,2]) {
    let reads=0,writes=0,data;
    const storage={assertPrivateBucket:async()=>({verified:true}),
      create:async bytes=>{writes++;data=Buffer.from(bytes);},read:async()=>({data})};
    const assertCurrent=async()=>{if(++reads===failAt)throw new Error('stage_precondition_changed');};
    await assert.rejects(stageChinaRegistryMigration({...stageFixture(),storage,assertCurrent}),/stage_precondition_changed/);
    assert.equal(writes,failAt-1);
  }
});

test('production capability signs only owner-checked reads and one create-only REG path',async()=>{
  const acl='<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant>'+
    '<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee>'+
    '<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
  const env={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
    YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
    YC_OBJECT_STORAGE_ACCESS_KEY_ID:'fixture-id',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'fixture-secret'};
  const base='/avtocena-staging-8120751',path=base+env.YC_OBJECT_STORAGE_PREFIX.replace(/^/,'/')+
    'catalog/market-rebuild/v1/china/registry-migration/staged/52333824895.json';
  const calls=[];
  const storage=createPrivateChinaRegistryStageStorage({environment:env,fetcher:async (raw,options)=>{
    const url=new URL(raw);
    assert.equal(url.origin,'https://s3.regru.cloud');
    assert.equal(options.redirect,'error');
    calls.push([options.method,url.pathname,url.search]);
    if(url.searchParams.has('acl'))return new Response(acl);
    if(url.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    if(options.method==='PUT') {
      assert.equal(options.headers['if-none-match'],'*');
      assert.equal(options.headers['x-amz-acl'],'private');
      assert.equal(options.headers['content-type'],'application/json');
      return new Response('{}');
    }
    return new Response('staged');
  }});
  assert.deepEqual(Object.keys(storage).sort(),['assertPrivateBucket','create','read']);
  await assert.rejects(storage.create(Buffer.from('{}')),/bucket_not_verified/);
  await storage.assertPrivateBucket();
  await storage.create(Buffer.from('{}'));
  assert.equal((await storage.read()).data.toString(),'staged');
  assert.deepEqual(calls,[['GET',base,'?acl='],['GET',base,'?policy='],['PUT',path,''],
    ['GET',path,'?acl='],['GET',path,'']]);
});

test('pins the new immutable active and rollback archive while protecting both older native pointers', () => {
  const f=fixture(nextProfile), plan=buildChinaRegistryMigrationPlan(f);
  assert.equal(plan.proposed.current.generationId,'gen_china_52474414565_1');
  assert.equal(plan.proposed.rollback.generationId,'gen_china_52333824895_1');
  assert.deepEqual(plan.counts,{current:222075,rollback:218533});
  assert.ok(plan.protectedGenerationIds.includes(legacyCurrent));
  assert.ok(plan.protectedGenerationIds.includes(legacyRollback));
  assert.equal(plan.deletionPermitted,false);
  f.rollbackArchive.deletionPermitted=true;
  assert.throws(()=>buildChinaRegistryMigrationPlan(f),/archive_binding/);
});

test('a valid-looking generation cannot select an unreviewed storage key', () => {
  assert.throws(()=>createPrivateChinaRegistryStageStorage({runId:'52474414566'}),/china_registry_stage_profile/);
  assert.throws(()=>createPrivateChinaRegistryStageStorage({runId:'../accepted'}),/china_registry_stage_profile/);
  assert.throws(()=>createPrivateChinaRegistryStageStorage({runId:52474414565}),/china_registry_stage_profile/);
});

test('the new staging capability writes only its exact separate key and never overwrites', async () => {
  const root='/avtocena-staging-8120751';
  const prefix='migration-staging/full-20261011/';
  const suffix='catalog/market-rebuild/v1/china/registry-migration/staged/52474414565.json';
  const env={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
    YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:prefix,
    YC_OBJECT_STORAGE_ACCESS_KEY_ID:'fixture-id',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'fixture-secret'};
  const acl='<AccessControlPolicy><Owner><ID>owner</ID></Owner><AccessControlList><Grant>'+
    '<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>owner</ID></Grantee>'+
    '<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
  const puts=[];
  const storage=createPrivateChinaRegistryStageStorage({runId:'52474414565',environment:env,fetcher:async (raw,options)=>{
    const url=new URL(raw);
    if(url.searchParams.has('acl'))return new Response(acl);
    if(url.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    assert.equal(options.method,'PUT');
    assert.equal(options.headers['if-none-match'],'*');
    assert.equal(options.headers['x-amz-acl'],'private');
    puts.push(url.pathname);
    return new Response('{}');
  }});
  await storage.assertPrivateBucket();
  await storage.create(Buffer.from('{}'));
  assert.deepEqual(puts,[root+'/'+prefix+suffix]);
});

test('the marker-bound stage uses the authenticated new producer and read-only witness', async () => {
  const workflow=await readFile(new URL('../.github/workflows/china-registry-migration-plan.yml',import.meta.url),'utf8');
  assert.match(workflow,/paths: \['\.github\/market-runs\/china-registry-migration-stage\.json'\]/);
  assert.match(workflow,/verify 52474414565 f5f2ad8496c823103fc5b7ff964122e119fae9f3 18130499935/);
  assert.match(workflow,/verify 52496053600 bdafe3c80d2c7c7b2944bb0635a459988b5c22b7 18133554804/);
  assert.match(workflow,/china-prior-active-storage-report\.json > china-rollback\.json/);
  assert.match(workflow,/bind-52474414565/);
  assert.doesNotMatch(workflow,/workflow_dispatch|actions: write|contents: write/);
  assert.ok(workflow.indexOf('china-registry-stage.mjs --verify') < workflow.indexOf('sha256sum -c'));
  assert.ok(workflow.indexOf('sha256sum -c') < workflow.indexOf('bind-52474414565'));
});
