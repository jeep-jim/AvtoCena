import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {galleryInstallFixture} from './helpers/georgia-gallery-install-fixture.mjs';
import {GEORGIA_GALLERY_INSTALL_OPERATION,GEORGIA_GALLERY_INSTALL_PLAN,GEORGIA_GALLERY_INSTALL_PREVIOUS,
 GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME,GEORGIA_GALLERY_INSTALL_FILES,validateGeorgiaGalleryInstallPlan,
 georgiaGalleryInstallServingRuntimeShas,readGeorgiaGalleryInstallPlan,restoreGeorgiaGalleryInstallEvidence} from '../scripts/catalog-next/georgia-gallery-install.mjs';
import {restoreGeorgiaCycleGeneration,readGeorgiaCyclePlans} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {restorePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {parserMarketInstallFiles} from '../scripts/catalog-next/parser-market-cycle.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,japanDriveBindingReady} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {GEORGIA_GALLERY_EXACT_SOURCE_PROOF,georgiaGalleryBindingReady} from '../scripts/catalog-next/georgia-gallery-code-scope.mjs';
const repo=fileURLToPath(new URL('../',import.meta.url)),plan={market:'georgia',runtimeSha:'21abbc5081cfda6175d237fd3a3b11c0d6b7194b'},
 preparationPlan={runtimeSha:GEORGIA_GALLERY_INSTALL_PREVIOUS.runtimeSha};
function reviewedPlan(){const previous=structuredClone(GEORGIA_GALLERY_INSTALL_PREVIOUS);return {version:1,
 kind:'georgia-saved-gallery-install-v1',market:'georgia',previous,candidate:{...structuredClone(previous),generationId:'gen_georgia_987654321_1',
 manifestSha256:'b'.repeat(64),receiptSha256:'c'.repeat(64),owner:{runId:'987654321',attempt:'1',revision:'a'.repeat(40)}},
 servingRuntimeSha:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME};}
const replacement=f=>({version:1,kind:'georgia-saved-gallery-install-v1',market:'georgia',
 previous:f.parent.reference,candidate:f.candidate.reference,servingRuntimeSha:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME});

test('only exact FIELD predecessor, distinct sealed candidate and an explicitly reviewed compatible runtime can validate the gallery plan',()=>{
 assert.equal(GEORGIA_GALLERY_INSTALL_OPERATION,'install-georgia-saved-galleries-v1');
 const input=reviewedPlan(),checked=validateGeorgiaGalleryInstallPlan(input,{plan,preparationPlan});
 assert.deepEqual(checked,input);assert.ok(Object.isFrozen(checked)&&Object.isFrozen(checked.previous.owner));
 input.candidate.owner.revision='e'.repeat(40);assert.notEqual(input.candidate.owner.revision,checked.candidate.owner.revision);
 for(const change of [v=>{v.candidate=null;},v=>{v.previous=null;},v=>{v.kind='georgia-saved-field-install-v1';},
  v=>{v.market='green';},v=>{v.extra=true;},v=>{v.previous.manifestSha256='e'.repeat(64);},
  v=>{v.candidate.manifestSha256=v.previous.manifestSha256;},v=>{v.candidate.receiptSha256=v.previous.receiptSha256;},
  v=>{v.candidate.owner=structuredClone(v.previous.owner);},v=>{v.candidate.unreviewed=true;},
  ...['sourceObservedAt','pricingAsOf','runtimeSha','sourceRoot','sourceReceiptSha256'].map(key=>v=>{v.candidate[key]=
   key==='sourceRoot'?'catalog/market-rebuild/v1/georgia/runs/999/1/source/':key==='runtimeSha'?'a'.repeat(40):
    key==='sourceReceiptSha256'?'a'.repeat(64):'2026-01-01T00:00:00.000Z';}),
  ...['6596aced647235fa4cc80b48cd941f30e4878c82','28beb327a355a9591f30e7f508487c83f06d2d35',
   'a'.repeat(40),plan.runtimeSha].map(sha=>v=>{v.servingRuntimeSha=sha;})]){
  const value=reviewedPlan();change(value);assert.throws(()=>validateGeorgiaGalleryInstallPlan(value,{plan,preparationPlan}));
 }
 for(const options of [{plan:{...plan,market:'green'},preparationPlan},{plan,preparationPlan:{runtimeSha:'a'.repeat(40)}}])
  assert.throws(()=>validateGeorgiaGalleryInstallPlan(reviewedPlan(),options),/gallery_install_plan/);
});

test('saved photo data admits only an independently reviewed parent and the selected exact bound gallery profile',()=>{
 const japan='82ae8799aaca9152a588c0abd8a71c2f7318c327',galleryCandidates=[
  {runtimeSha:'d4da1e2b7cbbd2b88b32f94865f613c94e8c64ef',runtimeTree:'f3c2ca0c3de8e3a29eb124ef7c09d0dba98da9c2',retainedRuntime:japan},
  {runtimeSha:'41d6bd6f6dd92645afec4dcdf06d45fbaf47a5f3',runtimeTree:'840c8e784f27b1a85a3145fccfe83570fca38e4f',retainedRuntime:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME},
 ];
 const japanAdmitted=japanDriveBindingReady()&&JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha===japan
  &&JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeTree==='a7e004403909abf75a71e80781f97bc9dd18af53'
  &&JAPAN_DRIVE_EXACT_SOURCE_PROOF.retainedRuntime===GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME;
 const currentJapanAdmitted=japanDriveBindingReady()&&JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha==='5788e08b3ac622c5eca4344fe0d2e17834ace2a1'
  &&JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeTree==='b771612d47889b815d51305fc8407ddc882ea42f'
  &&JAPAN_DRIVE_EXACT_SOURCE_PROOF.retainedRuntime===GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME;
 const child=georgiaGalleryBindingReady()?galleryCandidates.find(pin=>Object.entries(pin).every(([key,value])=>
  GEORGIA_GALLERY_EXACT_SOURCE_PROOF[key]===value)&&(pin.retainedRuntime===GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME||japanAdmitted)):null;
 const choices=georgiaGalleryInstallServingRuntimeShas();
 assert.deepEqual(choices,[GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME,...(japanAdmitted?[japan]:currentJapanAdmitted?[JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha]:[]),...(child?[child.runtimeSha]:[])]);
 if(!japanAdmitted&&!currentJapanAdmitted)assert.throws(()=>validateGeorgiaGalleryInstallPlan({...reviewedPlan(),servingRuntimeSha:JAPAN_DRIVE_EXACT_SOURCE_PROOF.runtimeSha},{plan,preparationPlan}),/gallery_install_plan/);
 assert.ok(Object.isFrozen(choices));
 for(const servingRuntimeSha of choices){
  const input={...reviewedPlan(),servingRuntimeSha},checked=validateGeorgiaGalleryInstallPlan(input,{plan,preparationPlan});
  assert.equal(checked.servingRuntimeSha,servingRuntimeSha);assert.equal(checked.candidate.runtimeSha,GEORGIA_GALLERY_INSTALL_PREVIOUS.runtimeSha);
  assert.equal(checked.candidate.pricingAsOf,GEORGIA_GALLERY_INSTALL_PREVIOUS.pricingAsOf);
  assert.deepEqual(checked.previous,GEORGIA_GALLERY_INSTALL_PREVIOUS);
 }
 for(const candidate of galleryCandidates)if(candidate.runtimeSha!==child?.runtimeSha)
  assert.throws(()=>validateGeorgiaGalleryInstallPlan({...reviewedPlan(),servingRuntimeSha:candidate.runtimeSha},{plan,preparationPlan}),/gallery_install_plan/);
});

test('an isolated synthetic profile proves that readiness cannot admit a different child SHA, tree or predecessor',async t=>{
 // Only the install module's imported readiness/proof is replaced in this
 // offline bundle. No retained image or production profile file is modified.
 const filename=path.join(repo,'scripts/catalog-next/georgia-gallery-install.mjs'),original=await fs.readFile(filename,'utf8'),
  temporary=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-gallery-install-runtime-'));
 t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
 const expected={runtimeSha:'d4da1e2b7cbbd2b88b32f94865f613c94e8c64ef',runtimeTree:'f3c2ca0c3de8e3a29eb124ef7c09d0dba98da9c2',
  retainedRuntime:'82ae8799aaca9152a588c0abd8a71c2f7318c327'},standalone={
  runtimeSha:'41d6bd6f6dd92645afec4dcdf06d45fbaf47a5f3',runtimeTree:'840c8e784f27b1a85a3145fccfe83570fca38e4f',
  retainedRuntime:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME},reviewedJapan={runtimeSha:expected.retainedRuntime,
  runtimeTree:'a7e004403909abf75a71e80781f97bc9dd18af53',retainedRuntime:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME};
 for(const [index,entry]of [
  {name:'exact bound V5 child',proof:expected,ready:true,admitted:expected.runtimeSha},
  {name:'exact bound f0 child',proof:standalone,ready:true,admitted:standalone.runtimeSha},
  {name:'pending V5 child',proof:expected,ready:false,admitted:null},
  {name:'pending f0 child',proof:standalone,ready:false,admitted:null},
  {name:'different child',proof:{...expected,runtimeSha:'a'.repeat(40)},ready:true,admitted:null},
  {name:'different tree',proof:{...expected,runtimeTree:'a'.repeat(40)},ready:true,admitted:null},
  {name:'V5 child with wrong predecessor',proof:{...expected,retainedRuntime:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME},ready:true,admitted:null},
  {name:'f0 child with wrong predecessor',proof:{...standalone,retainedRuntime:expected.retainedRuntime},ready:true,admitted:null},
  {name:'new unreviewed Japan source cannot authorize the old V5 child',proof:expected,ready:true,admitted:null,
   japanProof:{runtimeSha:'9'.repeat(40),runtimeTree:'b771612d47889b815d51305fc8407ddc882ea42f',retainedRuntime:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME},japanAdmitted:false},
  {name:'standalone child does not depend on an unreviewed Japan sibling',proof:standalone,ready:true,admitted:standalone.runtimeSha,
   japanProof:{runtimeSha:'9'.repeat(40),runtimeTree:'b771612d47889b815d51305fc8407ddc882ea42f',retainedRuntime:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME},japanAdmitted:false},
  {name:'reviewed V6 reader cannot authorize the old V5 child',proof:expected,ready:true,admitted:null,
   japanProof:{runtimeSha:'5788e08b3ac622c5eca4344fe0d2e17834ace2a1',runtimeTree:'b771612d47889b815d51305fc8407ddc882ea42f',retainedRuntime:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME}},
  {name:'standalone child remains available with the reviewed V6 reader',proof:standalone,ready:true,admitted:standalone.runtimeSha,
   japanProof:{runtimeSha:'5788e08b3ac622c5eca4344fe0d2e17834ace2a1',runtimeTree:'b771612d47889b815d51305fc8407ddc882ea42f',retainedRuntime:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME}},
  {name:'V6 runtime with another tree is not a reviewed reader',proof:expected,ready:true,admitted:null,
   japanProof:{runtimeSha:'5788e08b3ac622c5eca4344fe0d2e17834ace2a1',runtimeTree:'0'.repeat(40),retainedRuntime:GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME},japanAdmitted:false},
 ].entries())await t.test(entry.name,async()=>{
  let rewrites=0;
  const bundled=await build({entryPoints:[filename],bundle:true,platform:'node',format:'esm',target:'node24',write:false,
   packages:'external',logLevel:'silent',plugins:[{name:'synthetic-install-profile-only',setup(builder){
    builder.onLoad({filter:/georgia-gallery-install\.mjs$/},args=>{
     assert.equal(args.path,filename);rewrites++;
     assert.equal(original.split("'./georgia-gallery-code-scope.mjs'").length,2);
     assert.equal(original.split("'./japan-drive-code-scope.mjs'").length,2);
     return {contents:original.replace("'./georgia-gallery-code-scope.mjs'","'synthetic-gallery-reader-binding'")
      .replace("'./japan-drive-code-scope.mjs'","'synthetic-japan-reader-binding'"),
      loader:'js',resolveDir:path.dirname(filename)};
    });
    builder.onResolve({filter:/^synthetic-japan-reader-binding$/},()=>({path:'japan-profile',namespace:'synthetic-japan-binding'}));
    builder.onLoad({filter:/.*/,namespace:'synthetic-japan-binding'},()=>({contents:
     'export const JAPAN_DRIVE_EXACT_SOURCE_PROOF=Object.freeze('+JSON.stringify(entry.japanProof??reviewedJapan)+');\n'
     +'export const japanDriveBindingReady=()=>true;\n',loader:'js'}));
    builder.onResolve({filter:/^synthetic-gallery-reader-binding$/},()=>({path:'profile',namespace:'synthetic-binding'}));
    builder.onLoad({filter:/.*/,namespace:'synthetic-binding'},()=>({contents:
     'export const GEORGIA_GALLERY_EXACT_SOURCE_PROOF=Object.freeze('+JSON.stringify(entry.proof)+');\n'
     +'export const georgiaGalleryBindingReady=()=>'+JSON.stringify(entry.ready)+';\n',loader:'js'}));
   }}]});
  assert.equal(rewrites,1);const output=path.join(temporary,'profile-'+index+'.mjs');await fs.writeFile(output,bundled.outputFiles[0].contents);
  const runtime=await import(pathToFileURL(output).href),choices=runtime.georgiaGalleryInstallServingRuntimeShas();
  assert.deepEqual(choices,[GEORGIA_GALLERY_INSTALL_SERVING_RUNTIME,...(entry.japanAdmitted===false?[]:[(entry.japanProof??reviewedJapan).runtimeSha]),...(entry.admitted?[entry.admitted]:[])]);
  for(const candidate of [expected,standalone]){
   const value={...reviewedPlan(),servingRuntimeSha:candidate.runtimeSha};
   if(entry.admitted===candidate.runtimeSha)assert.equal(runtime.validateGeorgiaGalleryInstallPlan(value,{plan,preparationPlan}).servingRuntimeSha,candidate.runtimeSha);
   else assert.throws(()=>runtime.validateGeorgiaGalleryInstallPlan(value,{plan,preparationPlan}),/gallery_install_plan/);
  }
 });
 assert.equal(await fs.readFile(filename,'utf8'),original);
});

test('the shipped plan has a real FIELD parent and no unreviewed candidate; the reader rejects unsafe input',async t=>{
 const shipped=JSON.parse(await fs.readFile(path.join(repo,GEORGIA_GALLERY_INSTALL_PLAN),'utf8'));
 assert.deepEqual(shipped.previous,GEORGIA_GALLERY_INSTALL_PREVIOUS);
 if(shipped.candidate===null)await assert.rejects(readGeorgiaGalleryInstallPlan({root:repo,plan,preparationPlan}),/gallery_install_unarmed/);
 else assert.deepEqual(await readGeorgiaGalleryInstallPlan({root:repo,plan,preparationPlan}),shipped);
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-gallery-install-plan-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const filename=path.join(root,GEORGIA_GALLERY_INSTALL_PLAN);await fs.mkdir(path.dirname(filename),{recursive:true});
 await fs.writeFile(filename,JSON.stringify(reviewedPlan()));
 assert.deepEqual(await readGeorgiaGalleryInstallPlan({root,plan,preparationPlan}),reviewedPlan());
 const target=path.join(root,'target.json');await fs.rename(filename,target);await fs.symlink(target,filename);
 await assert.rejects(readGeorgiaGalleryInstallPlan({root,plan,preparationPlan}),/plan_file/);
 await fs.unlink(filename);await fs.link(target,filename);
 await assert.rejects(readGeorgiaGalleryInstallPlan({root,plan,preparationPlan}),/plan_file/);
 await fs.unlink(filename);await fs.mkdir(filename);
 await assert.rejects(readGeorgiaGalleryInstallPlan({root,plan,preparationPlan}),/plan_file/);
 await fs.rmdir(filename);await fs.writeFile(filename,' '.repeat(32769));
 await assert.rejects(readGeorgiaGalleryInstallPlan({root,plan,preparationPlan}),/plan_file/);
});

test('real private restore adds exactly eight proof files, verifies FIELD and photo bytes, and leaves only eight serving files',async t=>{
 const f=await galleryInstallFixture(t),{preparationPlan}=await readGeorgiaCyclePlans(repo),calls=[];let authority=0;
 const saved=await restoreGeorgiaCycleGeneration({reference:f.candidate.reference,storage:f.store.raw,runnerTemp:f.f.root,preparationPlan,
  galleryReplacement:replacement(f),assertAuthority:async()=>{authority++;return true;},restore:async args=>{
   calls.push([...args.names]);return restorePrivateParserGeneration(args);}});
 assert.deepEqual(calls[0],parserMarketInstallFiles('georgia'));
 assert.deepEqual(calls[1].sort(),GEORGIA_GALLERY_INSTALL_FILES.filter(name=>!parserMarketInstallFiles('georgia').includes(name)).sort());
 assert.equal(new Set(calls.flat()).size,16);assert.equal(calls.flat().length,16);
 assert.equal(saved.cleanupDirectories.length,2);assert.equal(Object.keys(saved.paths).length,16);
 assert.deepEqual(saved.fieldEvidence,f.generation.fieldEvidence??JSON.parse(await fs.readFile(f.parent.paths['FIELD_ENRICHMENT.json'],'utf8')));
 assert.equal(saved.manifest.galleryEnrichment.allNonImageFieldsPreserved,true);assert.ok(authority>1);
 assert.deepEqual(parserMarketInstallFiles('georgia'),calls[0]);
 const evidence=saved.receipt.files.find(file=>file.name==='PHOTO_GALLERY_SOURCE.ndjson');assert.ok(evidence.bytes>0);
});

test('missing or changed private photo evidence rejects before publication and removes every new restore directory',async t=>{
 for(const mode of ['missing','changed'])await t.test(mode,async t=>{
  const f=await galleryInstallFixture(t),{preparationPlan}=await readGeorgiaCyclePlans(repo),
   part=f.candidate.receipt.files.find(file=>file.name==='PHOTO_GALLERY_SOURCE.ndjson').parts[0];
  if(mode==='missing')f.store.objects.delete(part.key);else f.store.objects.set(part.key,Buffer.from('corrupted private photo part'));
  await assert.rejects(restoreGeorgiaCycleGeneration({reference:f.candidate.reference,storage:f.store.raw,runnerTemp:f.f.root,preparationPlan,
   galleryReplacement:replacement(f)}),/parser_(private|generation)_/);
  assert.equal((await fs.readdir(f.f.root)).some(name=>/^georgia-(?:gallery-)?recover-/.test(name)),false);
 });
});

test('automatic recovery supplies the immutable original FIELD parent and never substitutes the accepted candidate as parent',async t=>{
 const f=await galleryInstallFixture(t),{preparationPlan}=await readGeorgiaCyclePlans(repo);let verified=0;
 await restoreGeorgiaCycleGeneration({reference:f.candidate.reference,storage:f.store.raw,runnerTemp:f.f.root,preparationPlan,
  assertGalleryCandidate:async(saved,value)=>{verified++;assert.deepEqual(value.previous,GEORGIA_GALLERY_INSTALL_PREVIOUS);
   assert.deepEqual(value.candidate,f.candidate.reference);assert.equal(Object.keys(saved.paths).length,16);}});
 assert.equal(verified,1);
 // The explicit native plan's actual-parent boundary remains strict. The
 // synthetic fixture must not pass automatic recovery's real predecessor pin.
 await assert.rejects(restoreGeorgiaCycleGeneration({reference:f.candidate.reference,storage:f.store.raw,runnerTemp:f.f.root,preparationPlan}),
  /georgia_gallery_derivative_(replacement_reference|saved_reference)/);
});

test('evidence restoration checks owner authority and receipt identity before the expensive candidate proof',async t=>{
 const f=await galleryInstallFixture(t),saved={...f.candidate,paths:{'GENERATION.json':f.candidate.paths['GENERATION.json']}};
 let restores=0,proofs=0;
 await assert.rejects(restoreGeorgiaGalleryInstallEvidence({saved,storage:f.store.raw,runnerTemp:f.f.root,replacement:replacement(f),
  assertAuthority:async()=>false,restore:async()=>{restores++;},assertCandidate:async()=>{proofs++;}}),/gallery_install_authority/);
 assert.equal(restores,0);assert.equal(proofs,0);
 await assert.rejects(restoreGeorgiaGalleryInstallEvidence({saved,storage:f.store.raw,runnerTemp:f.f.root,replacement:replacement(f),
  restore:async args=>{const result=await restorePrivateParserGeneration(args);return {...result,receipt:{...result.receipt,published:true}};},
  assertCandidate:async()=>{proofs++;}}),/gallery_install_receipt/);
 assert.equal(proofs,0);assert.equal((await fs.readdir(f.f.root)).some(name=>name.startsWith('georgia-gallery-recover-')),false);
});
