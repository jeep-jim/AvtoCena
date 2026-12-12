// Synthetic reports below test rejection rules only. They never populate the
// native chassis, knowledge and Japan drive witness, which comes from catalog-identity-runtime-evidence.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as child from '../scripts/catalog-next/catalog-identity-code-scope.mjs';
import * as speed from '../scripts/catalog-next/japan-drive-complete-code-scope.mjs';
import * as family from '../scripts/catalog-next/europe-code-family.mjs';
import {japanDriveScalarCountLiveRuntime,japanDrivePageFillLiveRuntime}
 from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {japanDrivePageFillEuropeLiveEvidencePassed}
 from '../scripts/catalog-next/japan-drive-page-fill-europe-code-browser.mjs';
import {driveLive,sharedLive,evidence} from './helpers/japan-drive-page-fill-europe-fixture.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const active=child.CATALOG_IDENTITY_RUNTIME!==null;
const exact=child.CATALOG_IDENTITY_EXACT_SOURCE_PROOF;
const plan={...child.CATALOG_IDENTITY_RETAINED_SERVING_PLAN,
 ...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,exact[key]])),
 runtimeFiles:child.CATALOG_IDENTITY_CODE_PATHS,pricingToServingFiles:child.CATALOG_IDENTITY_PRICING_FILES,
 pricingToServingDiffSha256:child.CATALOG_IDENTITY_PRICING_DIFF};

test('chassis-and-japan-drive activation binds real native evidence and preserves the accepted generation lineage',{skip:!active},()=>{
 assert.equal(child.CATALOG_IDENTITY_MODE,'chassis-and-japan-drive');
 assert.ok(child.catalogIdentityBindingReady());assert.ok(child.catalogIdentityReleaseBindingReady());
 assert.ok(child.isCatalogIdentityProfile(plan));assert.ok(family.isEuropeLocalProfile(plan));
 assert.equal(plan.retainedRuntime,speed.JAPAN_DRIVE_COMPLETE_RUNTIME);
 assert.equal(plan.pricingRuntimeSha,child.CATALOG_IDENTITY_RETAINED_SERVING_PLAN.pricingRuntimeSha);
 assert.equal(plan.pricingRuntimeTree,child.CATALOG_IDENTITY_RETAINED_SERVING_PLAN.pricingRuntimeTree);
 assert.equal(plan.countAcceptance,undefined);
 assert.equal(child.CATALOG_IDENTITY_KNOWLEDGE_WITNESS.cases,122);
 assert.ok(child.catalogIdentityKnowledgeWitnessPassed(child.CATALOG_IDENTITY_KNOWLEDGE_WITNESS,plan));
 assert.deepEqual(child.CATALOG_IDENTITY_KNOWLEDGE_WITNESS.sourceHashes,
  Object.fromEntries(child.CATALOG_IDENTITY_REVIEWED_FILES.map(row=>[row.path,row.afterSha256])));
 const expected={...speed.JAPAN_DRIVE_COMPLETE_FIXTURE_SOURCE_HASHES};
 const changed=child.CATALOG_IDENTITY_REVIEWED_FILES.filter(row=>Object.hasOwn(expected,row.path));
 assert.deepEqual(changed.map(row=>row.path),[]);
 for(const row of changed){
  assert.equal(row.beforeSha256,expected[row.path]);
  expected[row.path]=row.afterSha256;
 }
 assert.deepEqual(child.CATALOG_IDENTITY_FIXTURE_SOURCE_HASHES,expected);
 assert.deepEqual(speed.JAPAN_DRIVE_COMPLETE_CODE_PATHS.filter(file=>child.CATALOG_IDENTITY_CODE_PATHS.includes(file)),
  ["apps/web/lib/catalog/management-knowledge.ts","tests/management-knowledge.test.ts"]);
 assert.deepEqual(family.europeLocalPricingExceptions(plan),["apps/web/lib/encyclopedia/calculation-index.ts","apps/web/lib/encyclopedia/shared-chassis-drive.ts","apps/web/lib/encyclopedia/shared-chassis-revision.json","apps/web/lib/encyclopedia/shared-chassis-startup.ts"]);
 assert.deepEqual(child.CATALOG_IDENTITY_REVIEWED_FILES.filter(row=>row.path.startsWith('apps/web/lib/encyclopedia/')),[{"path":"apps/web/lib/encyclopedia/calculation-index.ts","beforeMode":"100644","beforeSha256":"ffbd985c8112ad1c56ab926af869d3a1daac774e60ff8c9e96912bb0029a81d9","afterMode":"100644","afterSha256":"04b9e322246eaf20d098c4d5db78104f0a594857567bb8f7f8974eb4f4274039"},{"path":"apps/web/lib/encyclopedia/shared-chassis-drive.ts","beforeMode":null,"beforeSha256":null,"afterMode":"100644","afterSha256":"9fc9bfa2ec66ea519a2632be70d0dd6acdd87f8f9ea2ddaf5de8def3e096ae03"},{"path":"apps/web/lib/encyclopedia/shared-chassis-revision.json","beforeMode":null,"beforeSha256":null,"afterMode":"100644","afterSha256":"5440e71a0682149f6aa76a48d962b6f6c0536e490ae5a73028f84dec9d13c913"},{"path":"apps/web/lib/encyclopedia/shared-chassis-startup.ts","beforeMode":null,"beforeSha256":null,"afterMode":"100644","afterSha256":"8e9e85fddfb47384ec8b30177955ccb4e8b9f9f92dc82f854d282334b9a21520"}]);
 const history=family.europeLocalServingHistory(plan);
 assert.equal(history.length,9);assert.equal(history.at(-2).runtimeSha,plan.retainedRuntime);
 assert.deepEqual(history.at(-1),plan);
 assert.deepEqual(family.europeLocalExactSourceProof(plan),exact);
 const current={runtimeSha:plan.retainedRuntime,imageId:child.CATALOG_IDENTITY_RETAINED_IMAGE,
  pricingRuntimeSha:plan.pricingRuntimeSha,proof:{kind:'china-accepted-proof-v1'}};
 assert.equal(child.checkedCatalogIdentityAcceptedPredecessor(current),current);
 assert.throws(()=>child.checkedCatalogIdentityAcceptedPredecessor({...current,imageId:'sha256:'+'0'.repeat(64)}));
});

test('identity witness rejects a synthetic pass, omitted source, changed test producer and wrong runtime',{skip:!active},()=>{
 assert.equal(child.catalogIdentityKnowledgeWitnessPassed({passed:true,cases:122},plan),false);
 for(const alter of [value=>{value.runtimeSha=plan.retainedRuntime;},value=>{value.reportSha256='0'.repeat(64);},
  value=>{delete value.sourceHashes[Object.keys(value.sourceHashes)[0]];},
  value=>{value.producerHashes['scripts/catalog-next/catalog-identity-runtime-evidence.mjs']='f'.repeat(64);},
  value=>{value.testFiles=value.testFiles.slice(1);},value=>{value.passed=false;},value=>{value.cases=0;}]){
  const bad=structuredClone(child.CATALOG_IDENTITY_KNOWLEDGE_WITNESS);alter(bad);
  assert.equal(child.catalogIdentityKnowledgeWitnessPassed(bad,plan),false);
 }
 assert.equal(child.isCatalogIdentityProfile({...plan,countAcceptance:{passed:true}}),false);
});

test('identity live acceptance retains accepted143 drive, append, Back and timing checks without claiming an exact count',{skip:!active},()=>{
 assert.equal(japanDriveScalarCountLiveRuntime(plan.runtimeSha),false);
 assert.equal(japanDrivePageFillLiveRuntime(plan.runtimeSha),true);
 const drive={...driveLive(),release:plan.runtimeSha},shared={...sharedLive(),release:plan.runtimeSha};
 const binding={runtimeSha:plan.runtimeSha,nonce:drive.nonce,generationManifestSha256:drive.generationManifestSha256,
  oracleSha256:drive.oracleSha256};
 assert.equal(drive.scalarCount,undefined);assert.equal(drive.groupedCount,undefined);
 assert.ok(drive.queries.every(row=>row.total===null&&row.countSummary===null));
 assert.ok(japanDrivePageFillEuropeLiveEvidencePassed(evidence(shared,drive),binding));
 const cases=[drive];
 for(const alter of [value=>{value.continuation.rows=47;},value=>{value.continuation.retainedPrefix=false;},
  value=>{value.browserObservations[4].idsSha256='9'.repeat(64);},value=>{value.queries[0].total=400;},
  value=>{value.interactionTimings.pop();},value=>{value.directSupplierApiRequests=1;}]){
  const bad=structuredClone(drive);alter(bad);cases.push(bad);
  assert.equal(japanDrivePageFillEuropeLiveEvidencePassed(evidence(shared,bad),binding),false);
 }
 const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*args,**kwargs):raise AssertionError('network or mutation forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);plan=v['plan'];plan.update(v['binding'])
assert m.catalog_identity_release_binding_ready()
assert m.catalog_identity_knowledge_witness_passed(m.CATALOG_IDENTITY_KNOWLEDGE_WITNESS,plan)
assert m.catalog_identity_plan(plan)
transition={**plan,'pricingRuntimeSha':plan['runtimeSha']}
for prior in (plan['pricingRuntimeSha'],plan['retainedRuntime'],plan['runtimeSha']):
    reference={'runtimeSha':plan['runtimeSha'],'pricingRuntimeSha':prior}
    assert m.management_preparation_transition(transition,reference)
    assert not m.management_preparation_transition({**transition,'runtimeTree':'0'*40},reference)
    assert not m.management_preparation_transition(transition,{**reference,'runtimeSha':plan['retainedRuntime']})
    assert not m.management_preparation_transition(transition,{**reference,'pricingRuntimeSha':'0'*40})
assert not m.japan_drive_scalar_count_live(plan)
assert not getattr(m,'japan_drive_grouped_count_live',lambda p:False)(plan)
print(json.dumps([bool(m.japan_drive_live_passed(row,plan,v['binding']['oracleSha256'])) for row in v['cases']]))`;
 const result=spawnSync('python3',['-I','-B','-c',python,root+'scripts/catalog-next/release-host.py'],
  {encoding:'utf8',input:JSON.stringify({plan,binding,cases}),timeout:20000});
 assert.equal(result.status,0,result.stderr||result.stdout);
 assert.deepEqual(JSON.parse(result.stdout),cases.map((_,index)=>index===0));
});

test('required CI and release each replay the exact native report before browser and image preparation',()=>{
 for(const name of ['verify-china-photo-code.yml','catalog-next-china-photo-release.yml']){
  const raw=fs.readFileSync(root+'.github/workflows/'+name,'utf8');
  const replay=raw.indexOf('name: Replay the reviewed native chassis, knowledge and Japan drive evidence');
  assert.ok(replay>0);assert.match(raw,/catalog-identity-runtime-evidence\.mjs --plan .*--runtime-root .*--output /);
  assert.ok(raw.indexOf('code-entry.mjs --checkout')<replay);
  const browser=raw.indexOf(name.startsWith('verify-')?'name: Prepare Chromium':'name: Prepare real mobile');
  assert.ok(replay<browser);assert.match(raw,/if-no-files-found: error/);
  assert.match(raw,/node scripts\/verify-frozen-speed-baselines\.mjs/);
 }
});
