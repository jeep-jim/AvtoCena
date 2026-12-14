import * as initial from '../scripts/catalog-next/japan-national-initial-scope.mjs';
// Synthetic reports below test rejection rules only. They never populate the
// national Japan AWD, chassis and knowledge witness, which comes from japan-national-runtime-evidence.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as child from '../scripts/catalog-next/japan-national-code-scope.mjs';
import * as speed from '../scripts/catalog-next/catalog-identity-code-scope.mjs';
import * as family from '../scripts/catalog-next/europe-code-family.mjs';
import {japanDriveScalarCountLiveRuntime,japanDrivePageFillLiveRuntime}
 from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {japanDrivePageFillEuropeLiveEvidencePassed}
 from '../scripts/catalog-next/japan-drive-page-fill-europe-code-browser.mjs';
import {driveLive,sharedLive,evidence} from './helpers/japan-drive-page-fill-europe-fixture.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const active=child.JAPAN_NATIONAL_RUNTIME!==null;
const exact=child.JAPAN_NATIONAL_EXACT_SOURCE_PROOF;
const plan={...child.JAPAN_NATIONAL_RETAINED_SERVING_PLAN,
 ...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,exact[key]])),
 runtimeFiles:child.JAPAN_NATIONAL_CODE_PATHS,pricingToServingFiles:child.JAPAN_NATIONAL_PRICING_FILES,
 pricingToServingDiffSha256:child.JAPAN_NATIONAL_PRICING_DIFF};

test('japan-national-drive activation binds real native evidence and preserves the accepted generation lineage',{skip:!active},()=>{
 assert.equal(child.JAPAN_NATIONAL_MODE,'japan-national-drive');
 assert.ok(child.japanNationalBindingReady());assert.ok(child.japanNationalReleaseBindingReady());
 assert.ok(child.isJapanNationalProfile(plan));assert.ok(family.isEuropeLocalProfile(plan));
 assert.equal(plan.retainedRuntime,initial.JAPAN_NATIONAL_RUNTIME);
 assert.equal(initial.JAPAN_NATIONAL_RETAINED_RUNTIME,speed.CATALOG_IDENTITY_RUNTIME);
 assert.ok(initial.japanNationalReleaseBindingReady());
 assert.ok(initial.japanNationalKnowledgeWitnessPassed(initial.JAPAN_NATIONAL_KNOWLEDGE_WITNESS,child.JAPAN_NATIONAL_RETAINED_SERVING_PLAN));
 assert.equal(initial.JAPAN_NATIONAL_KNOWLEDGE_WITNESS.cases,143);
 assert.equal(plan.pricingRuntimeSha,child.JAPAN_NATIONAL_RETAINED_SERVING_PLAN.pricingRuntimeSha);
 assert.equal(plan.pricingRuntimeTree,child.JAPAN_NATIONAL_RETAINED_SERVING_PLAN.pricingRuntimeTree);
 assert.equal(plan.countAcceptance,undefined);
 assert.equal(child.JAPAN_NATIONAL_KNOWLEDGE_WITNESS.cases,169);
 assert.ok(child.japanNationalKnowledgeWitnessPassed(child.JAPAN_NATIONAL_KNOWLEDGE_WITNESS,plan));
 assert.deepEqual(child.JAPAN_NATIONAL_KNOWLEDGE_WITNESS.sourceHashes,
  Object.fromEntries(child.JAPAN_NATIONAL_REVIEWED_FILES.map(row=>[row.path,row.afterSha256])));
 const expected={...speed.CATALOG_IDENTITY_FIXTURE_SOURCE_HASHES};
 const changed=child.JAPAN_NATIONAL_REVIEWED_FILES.filter(row=>Object.hasOwn(expected,row.path));
 assert.deepEqual(changed.map(row=>row.path),[]);
 for(const row of changed){
  assert.equal(row.beforeSha256,expected[row.path]);
  expected[row.path]=row.afterSha256;
 }
 assert.deepEqual(child.JAPAN_NATIONAL_FIXTURE_SOURCE_HASHES,expected);
 assert.deepEqual(speed.CATALOG_IDENTITY_CODE_PATHS.filter(file=>initial.JAPAN_NATIONAL_CODE_PATHS.includes(file)),
  ["apps/web/components/catalog/AjesCatalog.tsx","apps/web/components/catalog/CatalogLoadMore.tsx","apps/web/lib/catalog/ajes-catalog.ts","apps/web/lib/catalog/ajes-client.ts","apps/web/lib/encyclopedia/shared-chassis-drive.ts","tests/ajes-catalog-count-continuation.test.ts","tests/ajes-catalog-failure-diagnostic.test.ts","tests/ajes-count-unavailable.test.ts","tests/ajes-source-count.test.ts","tests/browser/japan-local-pages.mjs","tests/japan-source-power.test.ts"]);
 assert.deepEqual(family.europeLocalPricingExceptions(child.JAPAN_NATIONAL_RETAINED_SERVING_PLAN),["apps/web/lib/encyclopedia/shared-chassis-drive.ts"]);
 assert.deepEqual(initial.JAPAN_NATIONAL_REVIEWED_FILES.filter(row=>row.path.startsWith('apps/web/lib/encyclopedia/')),[{"path":"apps/web/lib/encyclopedia/shared-chassis-drive.ts","beforeMode":"100644","beforeSha256":"9fc9bfa2ec66ea519a2632be70d0dd6acdd87f8f9ea2ddaf5de8def3e096ae03","afterMode":"100644","afterSha256":"f092c023e59e791f7fa916b12ce700a6e112af72a51a9fcae6161ed0bc752242"}]);
 assert.deepEqual(child.JAPAN_NATIONAL_CODE_PATHS,["apps/web/components/catalog/AjesCatalog.tsx","apps/web/components/catalog/CatalogLoadMore.tsx","apps/web/components/catalog/JapanCatalogCount.tsx","apps/web/lib/catalog/ajes-catalog.ts","apps/web/lib/catalog/ajes-client.ts","apps/web/lib/catalog/ajes-drive-dictionary.ts","apps/web/lib/catalog/japan-awd-engine.ts","apps/web/lib/catalog/japan-awd-facets.ts","apps/web/lib/catalog/japan-awd-filtered.ts","apps/web/lib/catalog/japan-awd-observation.ts","apps/web/lib/catalog/japan-awd-summary.ts","apps/web/lib/catalog/offer-quality.ts","tests/ajes-catalog-count-continuation.test.ts","tests/ajes-catalog-progressive.test.ts","tests/ajes-source-count.test.ts","tests/browser/japan-local-pages.mjs","tests/japan-awd-filtered.test.ts","tests/japan-awd-observation.test.ts","tests/japan-sanctions-visible-pricing.test.ts","tests/uae-local-reader.test.ts"]);
 assert.ok(child.JAPAN_NATIONAL_KNOWLEDGE_WITNESS.testFiles.includes('tests/uae-local-reader.test.ts'));
 assert.deepEqual(family.europeLocalPricingExceptions(plan),[]);
 assert.deepEqual(family.europeLocalExactSourceProof(child.JAPAN_NATIONAL_RETAINED_SERVING_PLAN),initial.JAPAN_NATIONAL_EXACT_SOURCE_PROOF);
 assert.deepEqual(child.JAPAN_NATIONAL_REVIEWED_FILES.filter(row=>row.path.startsWith('apps/web/lib/encyclopedia/')),[]);
 const history=family.europeLocalServingHistory(plan);
 assert.equal(history.length,11);assert.equal(history.at(-2).runtimeSha,plan.retainedRuntime);
 assert.deepEqual(history.at(-1),plan);
 assert.deepEqual(family.europeLocalExactSourceProof(plan),exact);
 const current={runtimeSha:plan.retainedRuntime,imageId:child.JAPAN_NATIONAL_RETAINED_IMAGE,
  pricingRuntimeSha:plan.pricingRuntimeSha,proof:{kind:'china-accepted-proof-v1'}};
 assert.equal(child.checkedJapanNationalAcceptedPredecessor(current),current);
 assert.throws(()=>child.checkedJapanNationalAcceptedPredecessor({...current,imageId:'sha256:'+'0'.repeat(64)}));
});

test('national witness rejects a synthetic pass, omitted source, changed test producer and wrong runtime',{skip:!active},()=>{
 assert.equal(child.japanNationalKnowledgeWitnessPassed({passed:true,cases:169},plan),false);
 for(const alter of [value=>{value.runtimeSha=plan.retainedRuntime;},value=>{value.reportSha256='0'.repeat(64);},
  value=>{delete value.sourceHashes[Object.keys(value.sourceHashes)[0]];},
  value=>{value.producerHashes['scripts/catalog-next/japan-national-runtime-evidence.mjs']='f'.repeat(64);},
  value=>{value.testFiles=value.testFiles.slice(1);},value=>{value.passed=false;},value=>{value.cases=0;}]){
  const bad=structuredClone(child.JAPAN_NATIONAL_KNOWLEDGE_WITNESS);alter(bad);
  assert.equal(child.japanNationalKnowledgeWitnessPassed(bad,plan),false);
 }
 assert.equal(child.isJapanNationalProfile({...plan,countAcceptance:{passed:true}}),false);
});

test('national acceptance refuses historical drive observations without a proven total',{skip:!active},()=>{
 
 assert.equal(japanDrivePageFillLiveRuntime(plan.runtimeSha),true);
 const drive={...driveLive(),release:plan.runtimeSha},shared={...sharedLive(),release:plan.runtimeSha};
 const binding={runtimeSha:plan.runtimeSha,nonce:drive.nonce,generationManifestSha256:drive.generationManifestSha256,
  oracleSha256:drive.oracleSha256};
 assert.equal(drive.scalarCount,undefined);assert.equal(drive.groupedCount,undefined);
 assert.ok(drive.queries.every(row=>row.total===null&&row.countSummary===null));
 assert.equal(japanDrivePageFillEuropeLiveEvidencePassed(evidence(shared,drive),binding),false);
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
assert m.japan_national_release_binding_ready()
assert m.japan_national_knowledge_witness_passed(m.JAPAN_NATIONAL_KNOWLEDGE_WITNESS,plan)
assert m.japan_national_plan(plan)
transition={**plan,'pricingRuntimeSha':plan['runtimeSha']}
for prior in (plan['pricingRuntimeSha'],m.CATALOG_IDENTITY_RUNTIME,plan['retainedRuntime'],plan['runtimeSha']):
    reference={'runtimeSha':plan['runtimeSha'],'pricingRuntimeSha':prior}
    assert m.management_preparation_transition(transition,reference)
    assert not m.management_preparation_transition({**transition,'runtimeTree':'0'*40},reference)
    assert not m.management_preparation_transition(transition,{**reference,'runtimeSha':plan['retainedRuntime']})
    assert not m.management_preparation_transition(transition,{**reference,'pricingRuntimeSha':'0'*40})


print(json.dumps([bool(m.japan_drive_live_passed(row,plan,v['binding']['oracleSha256'])) for row in v['cases']]))`;
 const result=spawnSync('python3',['-I','-B','-c',python,root+'scripts/catalog-next/release-host.py'],
  {encoding:'utf8',input:JSON.stringify({plan,binding,cases}),timeout:20000});
 assert.equal(result.status,0,result.stderr||result.stdout);
 assert.deepEqual(JSON.parse(result.stdout),cases.map(()=>false));
});

test('national CI and release each replay the exact native report before browser and image preparation',()=>{
 for(const name of ['verify-china-photo-code.yml','catalog-next-china-photo-release.yml']){
  const raw=fs.readFileSync(root+'.github/workflows/'+name,'utf8');
  const replay=raw.indexOf('name: Replay the reviewed national Japan AWD, chassis and knowledge evidence');
  assert.ok(replay>0);
  // The closed dispatch is exercised for every bound profile by the lifecycle fixture.
  assert.match(raw,/japan-national-runtime-evidence\.mjs\)\n\s+\[\[ "\$NATIONAL_SUCCESSOR_REQUIRED" == 'false' \]\] ;;/);
  assert.match(raw,/node "scripts\/catalog-next\/\$NATIONAL_PRODUCER" --plan .*--runtime-root .*--output /);
  assert.ok(raw.indexOf('code-entry.mjs --checkout')<replay);
  const browser=raw.indexOf(name.startsWith('verify-')?'name: Prepare Chromium':'name: Prepare real mobile');
  assert.ok(replay<browser);assert.match(raw,/if-no-files-found: error/);
  assert.match(raw,/node scripts\/verify-frozen-speed-baselines\.mjs/);
 }
});
