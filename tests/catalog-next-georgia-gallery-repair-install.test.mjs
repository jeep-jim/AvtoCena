import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {runParserMarketCycle,parserMarketInstallFiles} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {GEORGIA_GALLERY_REPAIR_INSTALL_OPERATION,GEORGIA_GALLERY_REPAIR_INSTALL_PLAN,
 GEORGIA_GALLERY_REPAIR_INSTALL_PREVIOUS as PARENT,GEORGIA_GALLERY_REPAIR_INSTALL_FILES as FILES,
 GEORGIA_GALLERY_REPAIR_INSTALL_JAPAN_RUNTIME as JAPAN,GEORGIA_GALLERY_REPAIR_INSTALL_BASE_RUNTIME as BASE,
 GEORGIA_GALLERY_REPAIR_INSTALL_SERVING_RUNTIME as RUNTIME,georgiaGalleryRepairInstallServingRuntimeShas,
 restoreGeorgiaGalleryRepairInstallEvidence} from '../scripts/catalog-next/georgia-gallery-repair-install.mjs';
import {GEORGIA_GALLERY_EXACT_SOURCE_PROOF,georgiaGalleryBindingReady} from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,japanDriveBindingReady} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),model=parserMarketStateModel('georgia');
const preparation=JSON.parse(await fs.readFile(path.join(root,'.github/operations/catalog-next/georgia-gallery-repair-preparation-plan.json'),'utf8'));
const cyclePlan=JSON.parse(await fs.readFile(path.join(root,'.github/operations/catalog-next/georgia-cycle-plan.json'),'utf8'));
const candidate=()=>({...structuredClone(PARENT),generationId:'gen_georgia_77002_1',manifestSha256:'a'.repeat(64),
 receiptSha256:'b'.repeat(64),owner:{runId:'77002',attempt:'1',revision:'c'.repeat(40)}});
const replacement=()=>({version:2,kind:'georgia-saved-gallery-repair-install-v2',market:'georgia',previous:structuredClone(PARENT),
 candidate:candidate(),servingRuntimeSha:RUNTIME,selectionPlanSha256:preparation.selectionPlanSha256});
const exact={runtimeSha:RUNTIME,runtimeTree:'7c3b031905b98d50a6766e0bb25a87cf3d2dbba5',retainedRuntime:'5788e08b3ac622c5eca4344fe0d2e17834ace2a1'};
const japanExact={runtimeSha:JAPAN,runtimeTree:'b771612d47889b815d51305fc8407ddc882ea42f',retainedRuntime:'f0dfda7c45d5e42ee3d3656a00c7f45272753b93'};
const baseExact={runtimeSha:BASE,runtimeTree:'736ed4f93b5c83ab9b0fb52d5ff7008bef7b8cd3'};

test('repair installation is a separate operation with the complete sixteen-file proof',async()=>{
 assert.equal(GEORGIA_GALLERY_REPAIR_INSTALL_OPERATION,'install-georgia-saved-gallery-repair-v2');
 assert.equal(new Set(FILES).size,16);assert.equal(FILES.length,16);assert.equal(parserMarketInstallFiles('georgia').length,8);
 assert.ok(FILES.includes('PHOTO_GALLERY_SOURCE.ndjson'));assert.ok(FILES.includes('PRICING_CONTEXT.tar.gz'));
 const ready=georgiaGalleryBindingReady()&&Object.entries(exact).every(([k,v])=>GEORGIA_GALLERY_EXACT_SOURCE_PROOF[k]===v);
 const baseReady=georgiaRecommendationsBindingReady()&&Object.entries(baseExact).every(([k,v])=>GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF[k]===v);
 const japanReady=baseReady&&japanDriveBindingReady()&&Object.entries(japanExact).every(([k,v])=>JAPAN_DRIVE_EXACT_SOURCE_PROOF[k]===v);
 assert.deepEqual(georgiaGalleryRepairInstallServingRuntimeShas(),baseReady?[BASE,...(japanReady?[JAPAN,...(ready?[RUNTIME]:[])]:[])]:[]);
 const shipped=JSON.parse(await fs.readFile(path.join(root,GEORGIA_GALLERY_REPAIR_INSTALL_PLAN),'utf8'));
 assert.deepEqual(shipped.previous,PARENT);assert.equal(shipped.selectionPlanSha256,preparation.selectionPlanSha256);
});

test('isolated profile fixtures admit only the reviewed f0 reader and exact bound successor chain',async t=>{
 const filename=path.join(root,'scripts/catalog-next/georgia-gallery-repair-install.mjs'),original=await fs.readFile(filename,'utf8');
 const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'gallery-repair-profile-'));t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
 // Only this in-memory dependency is synthetic. No production source/image
 // binding is changed, and this test does not claim an accepted image exists.
 for(const [i,entry]of [
  {proof:exact,ready:true,expected:[BASE,JAPAN,RUNTIME]},
  {proof:exact,ready:false,expected:[BASE,JAPAN]},
  {proof:{...exact,runtimeSha:'d'.repeat(40)},ready:true,expected:[BASE,JAPAN]},
  {proof:{...exact,runtimeTree:'d'.repeat(40)},ready:true,expected:[BASE,JAPAN]},
  {proof:{...exact,retainedRuntime:BASE},ready:true,expected:[BASE,JAPAN]},
  {proof:exact,ready:true,japanReady:false,expected:[BASE]},
  ...['runtimeSha','runtimeTree','retainedRuntime'].map(key=>({proof:exact,ready:true,japanProof:{...japanExact,[key]:'d'.repeat(40)},expected:[BASE]})),
  {proof:exact,ready:true,baseReady:false,expected:[]},
  ...['runtimeSha','runtimeTree'].map(key=>({proof:exact,ready:true,baseProof:{...baseExact,[key]:'d'.repeat(40)},expected:[]})),
 ].entries()){
  const output=await build({entryPoints:[filename],bundle:true,platform:'node',format:'esm',target:'node24',write:false,
   packages:'external',external:['./georgia-gallery-repair.mjs'],logLevel:'silent',plugins:[{name:'explicit-synthetic-profile',setup(builder){
    builder.onLoad({filter:/georgia-gallery-repair-install\.mjs$/},args=>{
     assert.equal(args.path,filename);return {contents:original.replace("'./georgia-gallery-code-scope.mjs'","'synthetic-repair-profile'")
      .replace("'./japan-drive-code-scope.mjs'","'synthetic-japan-profile'")
      .replace("'./georgia-recommendations-code-scope.mjs'","'synthetic-base-profile'"),loader:'js',resolveDir:path.dirname(filename)};
    });
    builder.onResolve({filter:/^synthetic-repair-profile$/},()=>({path:'binding',namespace:'synthetic-repair'}));
    builder.onLoad({filter:/.*/,namespace:'synthetic-repair'},()=>({contents:
     'export const GEORGIA_GALLERY_EXACT_SOURCE_PROOF='+JSON.stringify(entry.proof)+';\nexport const georgiaGalleryBindingReady=()=>'+entry.ready+';',loader:'js'}));
    builder.onResolve({filter:/^synthetic-japan-profile$/},()=>({path:'binding',namespace:'synthetic-japan'}));
    builder.onLoad({filter:/.*/,namespace:'synthetic-japan'},()=>({contents:
     'export const JAPAN_DRIVE_EXACT_SOURCE_PROOF='+JSON.stringify(entry.japanProof??japanExact)+';\nexport const japanDriveBindingReady=()=>'+(entry.japanReady??true)+';',loader:'js'}));
    builder.onResolve({filter:/^synthetic-base-profile$/},()=>({path:'binding',namespace:'synthetic-base'}));
    builder.onLoad({filter:/.*/,namespace:'synthetic-base'},()=>({contents:
     'export const GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF='+JSON.stringify(entry.baseProof??baseExact)+';\nexport const georgiaRecommendationsBindingReady=()=>'+(entry.baseReady??true)+';',loader:'js'}));
   }}]});
  const file=path.join(temporary,'profile-'+i+'.mjs');await fs.writeFile(file,output.outputFiles[0].contents);
  const api=await import(pathToFileURL(file).href),options={plan:cyclePlan,preparationPlan:{runtimeSha:PARENT.runtimeSha}};
  assert.deepEqual(api.georgiaGalleryRepairInstallServingRuntimeShas(),entry.expected);
  for(const runtime of [BASE,JAPAN,RUNTIME,'82ae8799aaca9152a588c0abd8a71c2f7318c327']){
   const value={...replacement(),servingRuntimeSha:runtime};
   if(entry.expected.includes(runtime))assert.deepEqual(api.validateGeorgiaGalleryRepairInstallPlan(value,options),value);
   else assert.throws(()=>api.validateGeorgiaGalleryRepairInstallPlan(value,options),/repair_install_plan/);
  }
  if(!entry.expected.length)continue;
  for(const change of [p=>{p.version=1;},p=>{p.kind='georgia-saved-gallery-install-v1';},p=>{p.candidate=null;},
   p=>{p.previous.manifestSha256='d'.repeat(64);},p=>{p.candidate.pricingAsOf='2026-12-08T00:00:00.000Z';},
   p=>{p.selectionPlanSha256='d'.repeat(64);},p=>{p.candidate.owner.runId=PARENT.owner.runId;},p=>{p.extra=true;}]){
   const changed={...replacement(),servingRuntimeSha:entry.expected[0]};change(changed);assert.throws(()=>api.validateGeorgiaGalleryRepairInstallPlan(changed,options),/(georgia_|parser_)/);
  }
 }
 assert.equal(await fs.readFile(filename,'utf8'),original);
});

// These are controlled routing capabilities, not fake source proofs. The real
// repair builder suite separately verifies SQLite, raw bytes and reverse bridges.
async function routingFixture(t){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'gallery-repair-routing-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const paths={};for(const name of FILES){paths[name]=path.join(directory,name);await fs.writeFile(paths[name],JSON.stringify({kind:'synthetic-routing-file',name}));}
 const saved={reference:candidate(),receipt:{files:FILES.map(name=>({name}))},paths:Object.fromEntries(parserMarketInstallFiles('georgia').map(name=>[name,paths[name]]))};
 let restores=0,proofs=0;
 const args={saved,storage:{market:'georgia'},runnerTemp:directory,replacement:replacement(),selectionPlan:preparation.selectionPlan,
  restore:async input=>{restores++;assert.deepEqual(input.owner,candidate().owner);assert.equal(input.expectedReceiptSha256,candidate().receiptSha256);
   assert.deepEqual([...input.names].sort(),FILES.filter(name=>!parserMarketInstallFiles('georgia').includes(name)).sort());
   assert.equal(input.storage.list,undefined);assert.equal(input.storage.remove,undefined);
   return {receipt:saved.receipt,paths:Object.fromEntries(input.names.map(name=>[name,paths[name]]))};},
  assertCandidate:async(value,plan,options)=>{proofs++;assert.deepEqual(plan,replacement());assert.equal(Object.keys(value.paths).length,16);
   assert.deepEqual(options.selectionPlan,preparation.selectionPlan);assert.equal(options.selectionPlanSha256,preparation.selectionPlanSha256);await options.assertAuthority();}};
 return {directory,args,counts:()=>({restores,proofs})};
}

test('eight serving files gain the eight private files and exact V2 proof before returning to the host',async t=>{
 const f=await routingFixture(t),result=await restoreGeorgiaGalleryRepairInstallEvidence(f.args);
 assert.deepEqual(f.counts(),{restores:1,proofs:1});assert.equal(Object.keys(result.paths).length,16);
 assert.equal(result.fieldEvidence.kind,'synthetic-routing-file');assert.equal(result.cleanupDirectories.length,1);
});

test('authority loss and receipt substitution stop before the candidate proof and remove owned restore directories',async t=>{
 const first=await routingFixture(t);
 await assert.rejects(restoreGeorgiaGalleryRepairInstallEvidence({...first.args,assertAuthority:async()=>false}),/repair_install_authority/);
 assert.deepEqual(first.counts(),{restores:0,proofs:0});
 const second=await routingFixture(t),restore=second.args.restore;
 second.args.restore=async input=>({...await restore(input),receipt:{files:[]}});
 await assert.rejects(restoreGeorgiaGalleryRepairInstallEvidence(second.args),/repair_install_receipt/);
 assert.deepEqual(second.counts(),{restores:1,proofs:0});
 assert.equal((await fs.readdir(second.directory)).some(name=>name.startsWith('georgia-gallery-repair-recover-')),false);
});

test('V1 replacement, changed parent and serialized selection substitutions cannot start evidence restoration',async t=>{
 for(const change of [p=>{p.version=1;},p=>{p.kind='georgia-saved-gallery-install-v1';},
  p=>{p.previous.manifestSha256='d'.repeat(64);},p=>{p.selectionPlanSha256='d'.repeat(64);}]){
  const f=await routingFixture(t);change(f.args.replacement);
  await assert.rejects(restoreGeorgiaGalleryRepairInstallEvidence(f.args),/repair_install_replacement/);assert.deepEqual(f.counts(),{restores:0,proofs:0});
 }
 const f=await routingFixture(t);f.args.selectionPlan={...preparation.selectionPlan,extra:true};
 await assert.rejects(restoreGeorgiaGalleryRepairInstallEvidence(f.args),/repair_install_selection_sha256/);assert.deepEqual(f.counts(),{restores:0,proofs:0});
});

test('generic cycle dispatch accepts only the matching V2 kind while preserving the three V1 schemas',async()=>{
 for(const entry of [
  {version:2,kind:'georgia-saved-gallery-repair-install-v2',allowed:true},
  ...['georgia-saved-presentation-install-v1','georgia-saved-field-install-v1','georgia-saved-gallery-install-v1'].map(kind=>({version:1,kind,allowed:true})),
  {version:1,kind:'georgia-saved-gallery-repair-install-v2',allowed:false},
  {version:2,kind:'georgia-saved-gallery-install-v1',allowed:false},
  {version:2,kind:'unknown',allowed:false},
 ]){
  let privacy=0;const stopped=()=>{throw Error('synthetic_stop_before_io');};
  const args={market:'georgia',storage:{market:'georgia',assertPrivateBucket:async()=>{privacy++;stopped();}},owner:{runId:'77002',attempt:'1',revision:'c'.repeat(40)},
   plan:cyclePlan,prepareGeneration:stopped,restoreGeneration:stopped,openHost:stopped,
   savedReplacement:{...replacement(),...entry,servingRuntimeSha:cyclePlan.runtimeSha}};
  await assert.rejects(runParserMarketCycle(args),entry.allowed?/synthetic_stop_before_io/:/parser_cycle_saved_replacement/);
  assert.equal(privacy,entry.allowed?1:0);
 }
});
