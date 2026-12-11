// Synthetic reports below test rejection rules only. They never populate the
// native knowledge witness, which comes from knowledge-runtime-evidence.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as child from '../scripts/catalog-next/japan-drive-complete-code-scope.mjs';
import * as speed from '../scripts/catalog-next/japan-drive-speed-code-scope.mjs';
import * as family from '../scripts/catalog-next/europe-code-family.mjs';
import {japanDriveScalarCountLiveRuntime,japanDrivePageFillLiveRuntime}
 from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {japanDrivePageFillEuropeLiveEvidencePassed}
 from '../scripts/catalog-next/japan-drive-page-fill-europe-code-browser.mjs';
import {driveLive,sharedLive,evidence} from './helpers/japan-drive-page-fill-europe-fixture.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const active=child.JAPAN_DRIVE_COMPLETE_RUNTIME!==null;
const exact=child.JAPAN_DRIVE_COMPLETE_EXACT_SOURCE_PROOF;
const plan={...child.JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN,
 ...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,exact[key]])),
 runtimeFiles:child.JAPAN_DRIVE_COMPLETE_CODE_PATHS,pricingToServingFiles:child.JAPAN_DRIVE_COMPLETE_PRICING_FILES,
 pricingToServingDiffSha256:child.JAPAN_DRIVE_COMPLETE_PRICING_DIFF};

test('knowledge-only activation binds real native evidence and preserves the accepted generation lineage',{skip:!active},()=>{
 assert.equal(child.JAPAN_DRIVE_COMPLETE_MODE,'knowledge-only');
 assert.ok(child.japanDriveCompleteBindingReady());assert.ok(child.japanDriveCompleteReleaseBindingReady());
 assert.ok(child.isJapanDriveCompleteProfile(plan));assert.ok(family.isEuropeLocalProfile(plan));
 assert.equal(plan.retainedRuntime,speed.JAPAN_DRIVE_SPEED_RUNTIME);
 assert.equal(plan.pricingRuntimeSha,child.JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN.pricingRuntimeSha);
 assert.equal(plan.pricingRuntimeTree,child.JAPAN_DRIVE_COMPLETE_RETAINED_SERVING_PLAN.pricingRuntimeTree);
 assert.equal(plan.countAcceptance,undefined);
 assert.equal(child.JAPAN_DRIVE_COMPLETE_KNOWLEDGE_WITNESS.cases,64);
 assert.ok(child.japanDriveCompleteKnowledgeWitnessPassed(child.JAPAN_DRIVE_COMPLETE_KNOWLEDGE_WITNESS,plan));
 assert.deepEqual(child.JAPAN_DRIVE_COMPLETE_KNOWLEDGE_WITNESS.sourceHashes,
  Object.fromEntries(child.JAPAN_DRIVE_COMPLETE_REVIEWED_FILES.map(row=>[row.path,row.afterSha256])));
 assert.deepEqual(child.JAPAN_DRIVE_COMPLETE_FIXTURE_SOURCE_HASHES,speed.JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES);
 assert.ok(speed.JAPAN_DRIVE_SPEED_CODE_PATHS.every(file=>!child.JAPAN_DRIVE_COMPLETE_CODE_PATHS.includes(file)));
 assert.deepEqual(family.europeLocalExactSourceProof(plan),exact);
 const current={runtimeSha:plan.retainedRuntime,imageId:child.JAPAN_DRIVE_COMPLETE_RETAINED_IMAGE,
  pricingRuntimeSha:plan.pricingRuntimeSha,proof:{kind:'china-accepted-proof-v1'}};
 assert.equal(child.checkedJapanDriveCompleteAcceptedPredecessor(current),current);
 assert.throws(()=>child.checkedJapanDriveCompleteAcceptedPredecessor({...current,imageId:'sha256:'+'0'.repeat(64)}));
});

test('knowledge witness rejects a synthetic pass, omitted source, changed test producer and wrong runtime',{skip:!active},()=>{
 assert.equal(child.japanDriveCompleteKnowledgeWitnessPassed({passed:true,cases:64},plan),false);
 for(const alter of [value=>{value.runtimeSha=plan.retainedRuntime;},value=>{value.reportSha256='0'.repeat(64);},
  value=>{delete value.sourceHashes[Object.keys(value.sourceHashes)[0]];},
  value=>{value.producerHashes['scripts/catalog-next/knowledge-runtime-evidence.mjs']='f'.repeat(64);},
  value=>{value.testFiles=value.testFiles.slice(1);},value=>{value.passed=false;},value=>{value.cases=0;}]){
  const bad=structuredClone(child.JAPAN_DRIVE_COMPLETE_KNOWLEDGE_WITNESS);alter(bad);
  assert.equal(child.japanDriveCompleteKnowledgeWitnessPassed(bad,plan),false);
 }
 assert.equal(child.isJapanDriveCompleteProfile({...plan,countAcceptance:{passed:true}}),false);
});

test('knowledge live acceptance retains accepted143 drive, append, Back and timing checks without claiming an exact count',{skip:!active},()=>{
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
assert m.japan_drive_complete_release_binding_ready()
assert m.japan_drive_complete_knowledge_witness_passed(m.JAPAN_DRIVE_COMPLETE_KNOWLEDGE_WITNESS,plan)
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
  const replay=raw.indexOf('name: Replay the reviewed native knowledge evidence');
  assert.ok(replay>0);assert.match(raw,/knowledge-runtime-evidence\.mjs --plan .*--runtime-root .*--output /);
  assert.ok(raw.indexOf('code-entry.mjs --checkout')<replay);
  const browser=raw.indexOf(name.startsWith('verify-')?'name: Prepare Chromium':'name: Prepare real mobile');
  assert.ok(replay<browser);assert.match(raw,/if-no-files-found: error/);
  assert.match(raw,/node scripts\/verify-frozen-speed-baselines\.mjs/);
 }
});
