import {GEORGIA_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {GREEN_LOCAL_CODE_SCOPE,GREEN_LOCAL_TIMING_POLICY,GREEN_LOCAL_RETAINED_RUNTIME,GREEN_LOCAL_RETAINED_IMAGE,
 GREEN_LOCAL_RETAINED_SERVING_PLAN,GREEN_LOCAL_EXACT_SOURCE_PROOF,GREEN_LOCAL_CODE_PATHS,
 GREEN_LOCAL_REVIEWED_FILES,GREEN_LOCAL_PROTECTED_EXCEPTIONS,greenLocalBindingReady,isGreenLocalProfile,
 greenLocalSourceProofPassed,checkedGreenLocalTarget,checkedGreenBundledKnowledgeProof,checkedGreenServerTimingObservation} from '../scripts/catalog-next/green-local-code-scope.mjs';
import {checkedCatalogCodeScope} from '../scripts/catalog-next/photo-code-scope.mjs';
import {greenLocalLiveAcceptancePassed,greenLocalFixtureProofPassed,readGreenLocalFixtures,GREEN_FIXTURE_SCREENSHOTS} from '../scripts/catalog-next/green-local-code-browser.mjs';
import {checkedGreenLiveSearch,greenLiveDetailPathMatches,greenLiveSavedRub,greenLiveDetailPriceMatches} from '../scripts/catalog-next/green-local-live.mjs';
import {isUaeLocalProfile} from '../scripts/catalog-next/uae-local-code-scope.mjs';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const plan=()=>structuredClone(GEORGIA_LOCAL_RETAINED_SERVING_PLAN);
const target={generationId:'gen_green_123_1',manifestSha256:'a'.repeat(64)};
const binding={runtimeSha:'b'.repeat(40),nonce:'c'.repeat(32),generationManifestSha256:'d'.repeat(64),oracleSha256:'e'.repeat(64),greenTarget:target};
function report(){return {version:1,kind:'green-local-browser-v1',codeScope:GREEN_LOCAL_CODE_SCOPE,release:binding.runtimeSha,
 nonce:binding.nonce,generationManifestSha256:binding.generationManifestSha256,oracleSha256:binding.oracleSha256,greenTarget:target,
 timingPolicy:GREEN_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:true,passed:true,
 catalogPassed:true,filterPassed:true,paginationPassed:true,sameCityDetailPassed:true,backNavigationPassed:true,
 emptyComplete:false,detailCase:'priced',identityPassed:true,readOnlyBrowserFence:true,generationPinnedPassed:true,
 productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:6,siteRequests:50,elapsedMs:1500,
 checkedAt:'2026-12-05T16:00:00.000Z'};}

test('Green source profile binds the direct accepted UAE successor and exact reviewed files',()=>{
 assert.equal(greenLocalBindingReady(),true);assert.equal(isGreenLocalProfile(plan()),true);
 assert.equal(checkedCatalogCodeScope(plan()),GREEN_LOCAL_CODE_SCOPE);
 assert.equal(GREEN_LOCAL_RETAINED_RUNTIME,'1d5bb7455c162a65bf06e1b20f392122badfad66');
 assert.equal(isUaeLocalProfile(GREEN_LOCAL_RETAINED_SERVING_PLAN),true);
 assert.equal(hash(JSON.stringify(GREEN_LOCAL_REVIEWED_FILES)),GREEN_LOCAL_EXACT_SOURCE_PROOF.manifestSha256);
 assert.deepEqual(GREEN_LOCAL_PROTECTED_EXCEPTIONS,['apps/web/lib/encyclopedia/calculation-index.ts']);
 assert.equal(greenLocalSourceProofPassed(GREEN_LOCAL_EXACT_SOURCE_PROOF,plan()),true);
 for(const changes of [{runtimeSha:'0'.repeat(40)},{runtimeTree:'f'.repeat(40)},{retainedRuntime:'f'.repeat(40)},
  {runtimeDiffSha256:'0'.repeat(64)},{acceptancePolicy:'uae-functional-observed-timing-v1'},
  {countAcceptance:'japan-source-count-v1'},{runtimeFiles:[]},
  {runtimeFiles:[...GREEN_LOCAL_CODE_PATHS,'apps/web/lib/data.ts']}]){
  assert.equal(isGreenLocalProfile({...plan(),...changes}),false);assert.throws(()=>checkedCatalogCodeScope({...plan(),...changes}));
 }
 assert.equal(greenLocalSourceProofPassed({...GREEN_LOCAL_EXACT_SOURCE_PROOF,borrowed:true},plan()),false);
});

test('daily plan selection preserves the accepted runtime alongside the prospective Green release',async()=>{
 const plans=await readChinaDailyPlans();
 assert.equal(selectChinaDailyServingPlan(plans,GREEN_LOCAL_RETAINED_RUNTIME).codeScope,'catalog-uae-local-v1');
 assert.equal(selectChinaDailyServingPlan(plans,GREEN_LOCAL_EXACT_SOURCE_PROOF.runtimeSha).codeScope,GREEN_LOCAL_CODE_SCOPE);
 assert.throws(()=>selectChinaDailyServingPlan(plans,'0'.repeat(40)));
});

test('Green requires actual complete filesystem comparison without inventing a read-only root',()=>{
 const proof={version:1,kind:'green-accepted-bundled-knowledge-v1',runtimeSha:GREEN_LOCAL_RETAINED_RUNTIME,
  runtimeTree:'7cd6380a11f4daf812974b06b44cc3aa0cb81248',imageId:GREEN_LOCAL_RETAINED_IMAGE,
  gitInventorySha256:'752a8de8b87408f32efb735bb87549cecc161da6b1973630461b686935fc5cac',receiptSha256:'d'.repeat(64),
  files:143,bytes:10000,verifiedArchiveFiles:157,verifiedArchiveBytes:20000,archivesRead:6,
  rootFilesystemReadOnly:false,mountOverridesPresent:false,filesystemEqualityVerified:true};
 for(const rootFilesystemReadOnly of [false,true])
  assert.deepEqual(checkedGreenBundledKnowledgeProof({...proof,rootFilesystemReadOnly}),{...proof,rootFilesystemReadOnly});
 for(const change of [{files:142},{verifiedArchiveFiles:156},{archivesRead:5},{bytes:0},{verifiedArchiveBytes:9999},
  {runtimeSha:'1'.repeat(40)},{runtimeTree:'2'.repeat(40)},{imageId:'sha256:'+'3'.repeat(64)},
  {gitInventorySha256:'4'.repeat(64)},{receiptSha256:null},{mountOverridesPresent:true},
  {filesystemEqualityVerified:false},{rootFilesystemReadOnly:null},{guessed:true}])
  assert.throws(()=>checkedGreenBundledKnowledgeProof({...proof,...change}));
 assert.throws(()=>checkedGreenBundledKnowledgeProof(undefined));
});

test('live Green search keeps source identities, all years and unknown values without fabricated prices',()=>{
 const row={id:'green-123',sourceOfferId:'123',sourceId:'akebono_green_japan_open',market:'japan',offerType:'fixed',year:1955,
  preparedGreenSelection:{version:1,generationId:target.generationId,city:'Красноярск'},
  preparedGreenCityPrices:{version:1,generationId:target.generationId,baseRub:900000,values:{'Красноярск':1200000}}};
 const value={ok:true,generationId:target.generationId,preparedGreen:{...target,sourceObservedAt:'2026-12-05T14:00:00.000Z',pricingAsOf:'2026-12-05T15:00:00.000Z'},total:1,page:1,pageSize:24,items:[row]};
 for(const year of [1886,1990,2014,2026,2027,null,undefined])assert.equal(checkedGreenLiveSearch({...value,items:[{...row,year}]},target).items[0].year,year);
 assert.equal(greenLiveSavedRub(row),1200000);
 for(const rub of [563697.4,1200000.6]){
  const fraction={...row,preparedGreenCityPrices:{...row.preparedGreenCityPrices,values:{'Красноярск':rub}}};
  assert.equal(greenLiveSavedRub(fraction),rub);
  assert(checkedGreenLiveSearch({...value,items:[fraction]},target));
 }
 assert(greenLiveDetailPriceMatches(563697.4,'563697.4','Под ключ 563 697 ₽'));
 assert(greenLiveDetailPriceMatches(1200000.6,'1200000.6','Под ключ 1 200 001 ₽'));
 assert.equal(greenLiveDetailPriceMatches(563697.4,'563697','563 697 ₽'),false);
 assert.equal(greenLiveDetailPriceMatches(1200000.6,'1200000.6','1 200 000 ₽'),false);
 for(const rub of [NaN,Infinity,-1,0,Number.MAX_SAFE_INTEGER+1,'563697.4']){
  const invalid={...row,preparedGreenCityPrices:{...row.preparedGreenCityPrices,values:{'Красноярск':rub}}};
  assert.equal(greenLiveSavedRub(invalid),null);
  assert.throws(()=>checkedGreenLiveSearch({...value,items:[invalid]},target));
 }
 const unknown={...row,preparedGreenCityPrices:{...row.preparedGreenCityPrices,values:{'Красноярск':null}}};
 assert.equal(greenLiveSavedRub(unknown),null);assert(checkedGreenLiveSearch({...value,items:[unknown]},target));
 for(const change of [{sourceId:'another_source'},{sourceOfferId:'999'},{market:'georgia'},{offerType:'auction'},
  {year:2015.5},{preparedGreenSelection:{...row.preparedGreenSelection,city:'Москва'}}])
  assert.throws(()=>checkedGreenLiveSearch({...value,items:[{...row,...change}]},target));
 assert.throws(()=>checkedGreenLiveSearch({...value,stale:true},target));
 assert.throws(()=>checkedGreenLiveSearch({...value,items:[row,row]},target));
 assert(checkedGreenLiveSearch({...value,total:0,items:[]},target));
 assert.throws(()=>checkedGreenLiveSearch({...value,items:[]},target));
 for(const url of ['/cars/offer/green-123','/cars/offer/green-123/toyota-1990'])assert(greenLiveDetailPathMatches(url,'green-123'));
 for(const url of ['/cars/offer/green-1234','/cars/offer/green-123/../other','/cars/offer/green-123/a/b'])assert.equal(greenLiveDetailPathMatches(url,'green-123'),false);
 assert.throws(()=>checkedGreenLocalTarget({...target,generationId:'gen_georgia_123_1'}));
});

test('live acceptance requires real detail evidence or an explicit complete empty catalog',()=>{
 assert.equal(greenLocalLiveAcceptancePassed(report(),binding),true);
 assert.equal(greenLocalLiveAcceptancePassed({...report(),detailCase:'unpriced'},binding),true);
 const empty={...report(),emptyComplete:true,detailCase:'not_applicable_complete_empty',sameCityDetailPassed:null};
 assert.equal(greenLocalLiveAcceptancePassed(empty,binding),true);
 for(const value of [{...empty,sameCityDetailPassed:true},{...empty,detailCase:'priced'},
  {...report(),sameCityDetailPassed:null},{...report(),detailCase:'not_applicable_complete_empty'}])
  assert.equal(greenLocalLiveAcceptancePassed(value,binding),false);
 for(const key of ['catalogPassed','filterPassed','paginationPassed','backNavigationPassed','identityPassed',
  'readOnlyBrowserFence','generationPinnedPassed','passed','timingObserved'])
  assert.equal(greenLocalLiveAcceptancePassed({...report(),[key]:false},binding),false,key);
 for(const change of [{productionMutations:1},{directSupplierApiRequests:1},{unexpectedRequests:1},{apiRequests:5},{apiRequests:33},
  {siteRequests:257},{elapsedMs:240001},{greenTarget:{...target,manifestSha256:'f'.repeat(64)}},
  {release:'0'.repeat(40)},{oracleSha256:'0'.repeat(64)},{speedPassed:true},{timingPolicy:'uae-functional-observed-timing-v1'}])
  assert.equal(greenLocalLiveAcceptancePassed({...report(),...change},binding),false);
});

test('Green observed timing cannot borrow another release, broad benchmark or synthetic speed success',()=>{
 const value={version:1,kind:'green-server-timing-observation-v1',release:binding.runtimeSha,nonce:binding.nonce,
  timingPolicy:GREEN_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:true,
  broadServerBenchmarkExecuted:false,healthSeconds:1.2,baselineSha256:'32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59'};
 assert.deepEqual(checkedGreenServerTimingObservation(value,binding),value);
 for(const change of [{nonce:'1'.repeat(32)},{speedPassed:true},{healthSeconds:-1},{kind:'uae-server-timing-observation-v1'},
  {broadServerBenchmarkExecuted:true}])assert.throws(()=>checkedGreenServerTimingObservation({...value,...change},binding));
});

test('controlled browser evidence cannot be relabeled as real live acceptance or use old runtime screenshots',async t=>{
 const fixture={version:1,kind:'green-local-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan().runtimeSha,runtimeTree:plan().runtimeTree,
  reviewedManifestSha256:GREEN_LOCAL_EXACT_SOURCE_PROOF.manifestSha256,passed:true,reportSha256:'f'.repeat(64),cases:6,
  screenshots:GREEN_FIXTURE_SCREENSHOTS.map(name=>({name,sha256:'e'.repeat(64),bytes:100}))};
 assert.equal(greenLocalFixtureProofPassed(fixture,plan()),true);
 for(const change of [{mode:'production'},{cases:5},{runtimeSha:GREEN_LOCAL_RETAINED_RUNTIME},{runtimeTree:'0'.repeat(40)}])
  assert.equal(greenLocalFixtureProofPassed({...fixture,...change},plan()),false);
 assert.equal(greenLocalLiveAcceptancePassed(fixture,binding),false);
 const runtimeRoot=await fs.mkdtemp(path.join(os.tmpdir(),'green-fixture-binding-'));t.after(()=>fs.rm(runtimeRoot,{recursive:true,force:true}));
 const directory=path.join(runtimeRoot,'artifacts/green-local');await fs.mkdir(directory,{recursive:true});
 await fs.writeFile(path.join(directory,'report.json'),JSON.stringify({version:1,kind:'green-local-reader-browser-v1',mode:'controlled-runtime-fixture',passed:true,runtimeSha:GREEN_LOCAL_RETAINED_RUNTIME}));
 await assert.rejects(readGreenLocalFixtures({runtimeRoot,plan:plan()}),/^Error: green_code_browser_report$/);
});

test('native Green publication has one image producer after the real fixture and before host activation',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/catalog-next-china-photo-release.yml',import.meta.url),'utf8');
 const steps=workflow.split(/\n      - /).slice(1);
 const locate=command=>{const selected=steps.map((text,index)=>({text,index})).filter(row=>row.text.includes(command));assert.equal(selected.length,1,command);return selected[0];};
 const runs=step=>step.text.match(/^        if: (.+)$/m)?.[1].split(/\s+\|\|\s+/).some(clause=>clause===`steps.photo_scope.outputs.scope == '${GREEN_LOCAL_CODE_SCOPE}'`);
 const fixture=locate('node --import tsx tests/browser/green-local-reader.mjs'),build=locate('scripts/catalog-next/code-entry.mjs --build'),
  restore=locate('scripts/catalog-next/restore-photo-image.mjs --run'),publish=locate('scripts/catalog-next/code-entry.mjs --run');
 assert(runs(fixture));assert.deepEqual([build,restore].filter(runs),[build]);assert(fixture.index<build.index&&build.index<publish.index);
 assert.doesNotMatch(fixture.text,/continue-on-error|\|\|\s*(?:true|:)/);
});
