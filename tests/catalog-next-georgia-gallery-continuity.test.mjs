import {JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF as driveCount} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {readKoreaPlans,koreaServingObservationParameters,checkedKoreaServingRuntimeObservation} from '../scripts/catalog-next/korea-prepare.mjs';
import {readUaePlans,uaeServingObservationParameters,checkedUaeServingRuntimeObservation} from '../scripts/catalog-next/uae-prepare.mjs';
import {readGreenCyclePlans} from '../scripts/catalog-next/green-cycle-entry.mjs';
import {readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
import {checkedParserServingRuntimeChoices} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {validateGeorgiaFieldInstallPlan,GEORGIA_FIELD_INSTALL_PREVIOUS} from '../scripts/catalog-next/georgia-field-install.mjs';
import {GEORGIA_GALLERY_EXACT_SOURCE_PROOF as exact,GEORGIA_GALLERY_RETAINED_SERVING_PLAN as retained,
 GEORGIA_GALLERY_CODE_PATHS,georgiaGalleryBindingReady} from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF as drive} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF as shared} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF as recommendations} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF as c7} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {GEORGIA_UI_EXACT_SOURCE_PROOF as c6} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF as c5} from '../scripts/catalog-next/georgia-presentation-code-scope.mjs';
import {GEORGIA_LOCAL_EXACT_SOURCE_PROOF as c4,GEORGIA_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {GREEN_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/green-local-code-scope.mjs';
import {UAE_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/uae-local-code-scope.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url)),directoryName='.github/operations/catalog-next';
const selectedSha=JSON.parse(await fs.readFile(path.join(ROOT,directoryName,'china-code-serving-plan.json'),'utf8')).runtimeSha;
const korea=UAE_LOCAL_RETAINED_SERVING_PLAN.runtimeSha,uae=GREEN_LOCAL_RETAINED_SERVING_PLAN.runtimeSha;
const green=GEORGIA_LOCAL_RETAINED_SERVING_PLAN.runtimeSha;
const common=[green,c4.runtimeSha,c5.runtimeSha,c6.runtimeSha,c7.runtimeSha,shared.runtimeSha,recommendations.runtimeSha];
const supersededSiblings=['8f3d234952bc832bbf9327f154d4c9bd2791814b','fe1c5d65c3d13c36877768dab91140cc3f211c40','28beb327a355a9591f30e7f508487c83f06d2d35','d4da1e2b7cbbd2b88b32f94865f613c94e8c64ef'];
const prefixes={korea:[korea,uae,...common],uae:[uae,...common],green:common,georgia:common.slice(1)};
const choices=market=>[...prefixes[market],exact.runtimeSha];
const successor=()=>({...retained,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,
 retainedRuntime:exact.retainedRuntime,runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:[...GEORGIA_GALLERY_CODE_PATHS]});
const check=(market,values)=>market==='korea'?koreaServingObservationParameters(values).runtimeShas
 :market==='uae'?uaeServingObservationParameters(values).runtimeShas
 :checkedParserServingRuntimeChoices(market,{runtimeSha:prefixes[market][0]},values);

async function planRoot(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-gallery-continuity-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const directory=path.join(root,directoryName);await fs.mkdir(directory,{recursive:true});
 for(const name of await fs.readdir(path.join(ROOT,directoryName)))if(name.endsWith('.json'))
  await fs.copyFile(path.join(ROOT,directoryName,name),path.join(directory,name));
 return {root,write:plan=>fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(plan))};
}

test('gallery continuity appends the exact recommendations child and preserves the separate historical drive chain',()=>{
 assert.equal(exact.retainedRuntime,recommendations.runtimeSha);assert.equal(retained.runtimeSha,recommendations.runtimeSha);
 assert.equal(drive.retainedRuntime,recommendations.runtimeSha);
 assert.equal(recommendations.retainedRuntime,shared.runtimeSha);
 assert.equal(shared.retainedRuntime,c7.runtimeSha);
 for(const market of Object.keys(prefixes)){
  const prefix=prefixes[market],next=choices(market);
  assert.equal(next.length,{korea:10,uae:9,green:8,georgia:7}[market]);
  assert.deepEqual(check(market,prefix),prefix);
  assert.deepEqual(check(market,[...prefix,drive.runtimeSha]),[...prefix,drive.runtimeSha]);
  assert.deepEqual(check(market,prefix.slice(0,-1)),prefix.slice(0,-1));
  assert.deepEqual(check(market,prefix.slice(0,-2)),prefix.slice(0,-2));
  if(georgiaGalleryBindingReady())assert.deepEqual(check(market,next),next);
  else assert.throws(()=>check(market,next),/serving_runtime_choices/);
  const invalid=[next.toReversed(),[...prefix,'f'.repeat(40)],[...next,exact.runtimeSha],
   [...prefix,drive.runtimeSha,exact.runtimeSha],[...prefix,c7.runtimeSha,exact.runtimeSha],[...prefix.slice(0,-1),exact.runtimeSha],
   [...prefix.slice(0,-2),shared.runtimeSha,exact.runtimeSha],['f'.repeat(40),...next.slice(1)],
   ...supersededSiblings.flatMap(sha=>[[...prefix,sha],[...prefix.slice(0,-1),sha]])];
  for(let i=0;i<prefix.length;i++)invalid.push(next.filter((_,index)=>index!==i));
  for(const values of invalid)assert.throws(()=>check(market,values),/serving_runtime_choices/,market);
 }
});

test('gallery serving plans preserve exact pricing and preparation while changed plans fail closed',async t=>{
 const {root,write}=await planRoot(t),readers=[['korea',readKoreaPlans],['uae',readUaePlans],['green',readGreenCyclePlans]];
 await write(retained);
 const baseline=Object.fromEntries(await Promise.all(readers.map(async([market,read])=>[market,await read(root)])));
 for(const [market]of readers)assert.deepEqual(baseline[market].servingRuntimeShas,prefixes[market]);
 await write(successor());
 for(const [market,read]of readers){
  if(georgiaGalleryBindingReady()){
   const actual=await read(root);assert.deepEqual(actual.servingRuntimeShas,choices(market));
   assert.deepEqual(actual.plan,baseline[market].plan);
   if(market==='green')assert.deepEqual(actual.preparationPlan,baseline[market].preparationPlan);
   else assert.deepEqual(actual.codePlan,baseline[market].codePlan);
  }else await assert.rejects(()=>read(root),/plan_binding/);
 }
 for(const change of [{runtimeSha:'f'.repeat(40)},{runtimeTree:'e'.repeat(40)},{retainedRuntime:c7.runtimeSha},
  {runtimeFiles:[]},{runtimeDiffSha256:'f'.repeat(64)},{acceptancePolicy:'unbound'},
  {pricingRuntimeSha:exact.runtimeSha},{pricingRuntimeTree:exact.runtimeTree},{encyclopedia:{unbound:true}}]){
  await write({...successor(),...change});
  for(const [,read]of readers)await assert.rejects(()=>read(root),/plan_binding/);
 }
});

test('Georgia scheduled choices and Korea/UAE observations retain the exact bound branch',async()=>{
 const result=await readGeorgiaCyclePlans(ROOT),ready=georgiaGalleryBindingReady();
 assert.deepEqual(result.servingRuntimeShas,[...prefixes.georgia,...(selectedSha===driveCount.runtimeSha?[drive.runtimeSha,driveCount.runtimeSha]:selectedSha===exact.runtimeSha?[exact.runtimeSha]:selectedSha===drive.runtimeSha?[drive.runtimeSha]:[])]);
 assert.equal(result.plan.runtimeSha,c4.runtimeSha);
 for(const [market,checked]of [['korea',checkedKoreaServingRuntimeObservation],['uae',checkedUaeServingRuntimeObservation]]){
  const chain=ready?choices(market):prefixes[market];
  for(const runtimeSha of chain)assert.equal(checked({version:1,kind:market+'-host-observation-v1',runtimeSha},chain),runtimeSha);
  for(const runtimeSha of ['763093f8051af92d5cfb98b400006ca1548c386a','f'.repeat(40),...supersededSiblings])
   assert.throws(()=>checked({version:1,kind:market+'-host-observation-v1',runtimeSha},chain),/serving_runtime_observation/);
 }
});

test('China daily selection retains all exact predecessors and the gallery child',async t=>{
 const {root,write}=await planRoot(t);
 await write(retained);const baseline=await readChinaDailyPlans(root);
 for(const runtime of common.slice(1))assert.equal(selectChinaDailyServingPlan(baseline,runtime).runtimeSha,runtime);
 await write(successor());
 if(!georgiaGalleryBindingReady())await assert.rejects(()=>readChinaDailyPlans(root),/georgia_plan_profile|plans/);
 else{
  const actual=await readChinaDailyPlans(root);
  for(const runtime of common.slice(1))assert.deepEqual(selectChinaDailyServingPlan(actual,runtime),selectChinaDailyServingPlan(baseline,runtime));
  const current=selectChinaDailyServingPlan(actual,exact.runtimeSha);
  assert.equal(current.retainedRuntime,recommendations.runtimeSha);
  assert.throws(()=>selectChinaDailyServingPlan(actual,drive.runtimeSha),/accepted_runtime/);
  assert.equal(current.pricingRuntimeSha,baseline.pricingPlan.runtimeSha);
  assert.equal(current.pricingRuntimeTree,baseline.pricingPlan.runtimeTree);
  assert.throws(()=>selectChinaDailyServingPlan(actual,'f'.repeat(40)),/accepted_runtime/);
 }
});

test('gallery field installation preserves the data predecessor and candidate without adopting sibling branches',()=>{
 const previous=structuredClone(GEORGIA_FIELD_INSTALL_PREVIOUS);
 const candidate={...structuredClone(previous),generationId:'gen_georgia_987654321_1',
  owner:{runId:'987654321',attempt:'1',revision:'a'.repeat(40)},manifestSha256:'b'.repeat(64),receiptSha256:'c'.repeat(64)};
 const value={version:1,kind:'georgia-saved-field-install-v1',market:'georgia',servingRuntimeSha:shared.runtimeSha,previous,candidate};
 const context={plan:{market:'georgia',runtimeSha:c4.runtimeSha},preparationPlan:{runtimeSha:previous.runtimeSha}};
 assert.deepEqual(validateGeorgiaFieldInstallPlan(value,context),value);
 const inherited={...value,servingRuntimeSha:recommendations.runtimeSha};
 assert.deepEqual(validateGeorgiaFieldInstallPlan(inherited,context),inherited);
 const next={...value,servingRuntimeSha:exact.runtimeSha};
 if(georgiaGalleryBindingReady()){
  const result=validateGeorgiaFieldInstallPlan(next,context);
  assert.deepEqual(result.previous,previous);assert.deepEqual(result.candidate,candidate);
  for(const patch of [{previous:{...previous,manifestSha256:'d'.repeat(64)}},{candidate:{...candidate,runtimeSha:exact.runtimeSha}}])
   assert.throws(()=>validateGeorgiaFieldInstallPlan({...next,...patch},context),/previous_reference|reference/);
 }else assert.throws(()=>validateGeorgiaFieldInstallPlan(next,context),/field_install_plan/);
 for(const runtime of [c6.runtimeSha,'f'.repeat(40),...supersededSiblings])
  assert.throws(()=>validateGeorgiaFieldInstallPlan({...value,servingRuntimeSha:runtime},context),/field_install_plan/);
});
