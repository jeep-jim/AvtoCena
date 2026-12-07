import {GEORGIA_PRESENTATION_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/georgia-presentation-code-scope.mjs';
import {runGeorgiaBoundFixtureTests} from './helpers/georgia-bound-unit-harness.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {GEORGIA_LOCAL_CODE_SCOPE,GEORGIA_LOCAL_TIMING_POLICY,GEORGIA_LOCAL_RETAINED_RUNTIME,GEORGIA_LOCAL_RETAINED_IMAGE,
 GEORGIA_LOCAL_RETAINED_SERVING_PLAN,GEORGIA_LOCAL_EXACT_SOURCE_PROOF,GEORGIA_LOCAL_CODE_PATHS,
 GEORGIA_LOCAL_REVIEWED_FILES,GEORGIA_LOCAL_PROTECTED_EXCEPTIONS,georgiaLocalBindingReady,isGeorgiaLocalProfile,
 georgiaLocalSourceProofPassed,checkedGeorgiaLocalTarget,checkedGeorgiaBundledKnowledgeProof,checkedGeorgiaServerTimingObservation} from '../scripts/catalog-next/georgia-local-code-scope.mjs';
import {checkedCatalogCodeScope} from '../scripts/catalog-next/photo-code-scope.mjs';
import {georgiaLocalLiveAcceptancePassed,georgiaLocalFixtureProofPassed,readGeorgiaLocalFixtures,GEORGIA_FIXTURE_SCREENSHOTS} from '../scripts/catalog-next/georgia-local-code-browser.mjs';
import {checkedGeorgiaLiveSearch,georgiaLiveDetailPathMatches,georgiaLiveSavedRub,georgiaLiveDetailPriceMatches,georgiaLiveSourceId,georgiaLiveUnpricedDetailMatches} from '../scripts/catalog-next/georgia-local-live.mjs';
import {isGreenLocalProfile} from '../scripts/catalog-next/green-local-code-scope.mjs';
import {readChinaDailyPlans,selectChinaDailyServingPlan} from '../scripts/catalog-next/daily-entry.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
// Historical C4 profile remains independently exercised after the active plan advances.
const plan=()=>structuredClone(GEORGIA_PRESENTATION_RETAINED_SERVING_PLAN);
const target={generationId:'gen_georgia_123_1',manifestSha256:'a'.repeat(64)};
const binding={runtimeSha:'b'.repeat(40),nonce:'c'.repeat(32),generationManifestSha256:'d'.repeat(64),oracleSha256:'e'.repeat(64),georgiaTarget:target};
function report(){return {version:1,kind:'georgia-local-browser-v1',codeScope:GEORGIA_LOCAL_CODE_SCOPE,release:binding.runtimeSha,
 nonce:binding.nonce,generationManifestSha256:binding.generationManifestSha256,oracleSha256:binding.oracleSha256,georgiaTarget:target,
 timingPolicy:GEORGIA_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:true,passed:true,
 catalogPassed:true,filterPassed:true,paginationPassed:true,sameCityDetailPassed:true,backNavigationPassed:true,
 emptyComplete:false,detailCase:'priced',identityPassed:true,readOnlyBrowserFence:true,generationPinnedPassed:true,
 productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:6,siteRequests:50,elapsedMs:1500,
 checkedAt:'2026-12-05T16:00:00.000Z'};}

if (!georgiaLocalBindingReady()) {
 test('unbound Georgia production profile cannot authorize a code release',()=>{
  assert.equal(GEORGIA_LOCAL_RETAINED_IMAGE,null);
  assert.equal(georgiaLocalBindingReady(),false);
  assert.equal(isGeorgiaLocalProfile(plan()),false);
  assert.throws(()=>checkedCatalogCodeScope(plan()));
 });
 test('Georgia positive contracts run only in an isolated synthetic unit process until the accepted image is bound',async()=>{
  assert.deepEqual(await runGeorgiaBoundFixtureTests(import.meta.url),
   {passed:true,mode:'synthetic-unbound-profile-unit-fixture',productionBindingUnchanged:true});
  assert.equal(GEORGIA_LOCAL_RETAINED_IMAGE,null);assert.equal(georgiaLocalBindingReady(),false);
 });
} else {
test('Georgia source profile binds the direct accepted Green successor and exact reviewed files',()=>{
 assert.equal(georgiaLocalBindingReady(),true);assert.equal(isGeorgiaLocalProfile(plan()),true);
 assert.equal(checkedCatalogCodeScope(plan()),GEORGIA_LOCAL_CODE_SCOPE);
 assert.equal(GEORGIA_LOCAL_RETAINED_RUNTIME,'b638952e1c32255b2aa44999894c4712532cdafb');
 assert.equal(isGreenLocalProfile(GEORGIA_LOCAL_RETAINED_SERVING_PLAN),true);
 assert.equal(hash(JSON.stringify(GEORGIA_LOCAL_REVIEWED_FILES)),GEORGIA_LOCAL_EXACT_SOURCE_PROOF.manifestSha256);
 assert.deepEqual(GEORGIA_LOCAL_PROTECTED_EXCEPTIONS,['apps/web/lib/encyclopedia/calculation-index.ts']);
 assert.equal(georgiaLocalSourceProofPassed(GEORGIA_LOCAL_EXACT_SOURCE_PROOF,plan()),true);
 for(const changes of [{runtimeSha:'0'.repeat(40)},{runtimeTree:'f'.repeat(40)},{retainedRuntime:'f'.repeat(40)},
  {runtimeDiffSha256:'0'.repeat(64)},{acceptancePolicy:'uae-functional-observed-timing-v1'},
  {countAcceptance:'japan-source-count-v1'},{runtimeFiles:[]},
  {runtimeFiles:[...GEORGIA_LOCAL_CODE_PATHS,'apps/web/lib/data.ts']}]){
  assert.equal(isGeorgiaLocalProfile({...plan(),...changes}),false);assert.throws(()=>checkedCatalogCodeScope({...plan(),...changes}));
 }
 assert.equal(georgiaLocalSourceProofPassed({...GEORGIA_LOCAL_EXACT_SOURCE_PROOF,borrowed:true},plan()),false);
});

test('daily plan selection preserves every accepted predecessor alongside prospective Georgia',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-serving-plans-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const directory=path.join(root,'.github/operations/catalog-next');await fs.mkdir(directory,{recursive:true});
 for(const name of ['china-plan.json','china-serving-plan.json','china-retained-serving-plan.json','china-retained-public-dto-serving-plan.json','china-retained-detail-filter-serving-plan.json'])
  await fs.copyFile(new URL('../.github/operations/catalog-next/'+name,import.meta.url),path.join(directory,name));
 await fs.writeFile(path.join(directory,'china-code-serving-plan.json'),JSON.stringify(plan()));
 const plans=await readChinaDailyPlans(root);
 assert.equal(selectChinaDailyServingPlan(plans,GEORGIA_LOCAL_RETAINED_RUNTIME).codeScope,'catalog-green-local-v1');
 assert.equal(selectChinaDailyServingPlan(plans,GEORGIA_LOCAL_EXACT_SOURCE_PROOF.runtimeSha).codeScope,GEORGIA_LOCAL_CODE_SCOPE);
 for(const scope of ['catalog-korea-local-v1','catalog-uae-local-v1'])assert(plans.servingPlans.some(value=>value.codeScope===scope));
 assert.throws(()=>selectChinaDailyServingPlan(plans,'0'.repeat(40)));
});

test('Georgia requires actual complete filesystem comparison without inventing a read-only root',()=>{
 const proof={version:1,kind:'georgia-accepted-bundled-knowledge-v1',runtimeSha:'1d5bb7455c162a65bf06e1b20f392122badfad66',
  runtimeTree:'7cd6380a11f4daf812974b06b44cc3aa0cb81248',imageId:GEORGIA_LOCAL_RETAINED_IMAGE,
  gitInventorySha256:'1eddf3a52c8c65d9b608e3784389d025750da28123f49c1010d804080775c393',receiptSha256:'d'.repeat(64),
  files:250,bytes:10000,verifiedArchiveFiles:270,verifiedArchiveBytes:20000,archivesRead:7,
  rootFilesystemReadOnly:false,mountOverridesPresent:false,filesystemEqualityVerified:true};
 for(const rootFilesystemReadOnly of [false,true])
  assert.deepEqual(checkedGeorgiaBundledKnowledgeProof({...proof,rootFilesystemReadOnly}),{...proof,rootFilesystemReadOnly});
 for(const change of [{files:142},{verifiedArchiveFiles:156},{archivesRead:5},{bytes:0},{verifiedArchiveBytes:9999},
  {runtimeSha:'1'.repeat(40)},{runtimeTree:'2'.repeat(40)},{imageId:'sha256:'+'3'.repeat(64)},
  {gitInventorySha256:'4'.repeat(64)},{receiptSha256:null},{mountOverridesPresent:true},
  {filesystemEqualityVerified:false},{rootFilesystemReadOnly:null},{guessed:true}])
  assert.throws(()=>checkedGeorgiaBundledKnowledgeProof({...proof,...change}));
 assert.throws(()=>checkedGeorgiaBundledKnowledgeProof(undefined));
});

test('live Georgia search keeps source identities, 2015 minimum and unknown prices without fabricated prices',()=>{
 const row={id:hash('autopapa_georgia_open:123').slice(0,24),sourceOfferId:'123',sourceId:'autopapa_georgia_open',market:'georgia',offerType:'fixed',year:2015,
  preparedGeorgiaSelection:{version:1,generationId:target.generationId,city:'Красноярск'},
  preparedGeorgiaCityPrices:{version:1,generationId:target.generationId,baseRub:900000,values:{'Красноярск':1200000}}};
 const value={ok:true,generationId:target.generationId,preparedGeorgia:{...target,sourceObservedAt:'2026-12-05T14:00:00.000Z',pricingAsOf:'2026-12-05T15:00:00.000Z'},total:1,page:1,pageSize:24,items:[row]};
 for(const year of [2015,2026,2027])assert.equal(checkedGeorgiaLiveSearch({...value,items:[{...row,year}]},target).items[0].year,year);
 assert.equal(georgiaLiveSavedRub(row),1200000);
 for(const rub of [563697.4,1200000.6]){
  const fraction={...row,preparedGeorgiaCityPrices:{...row.preparedGeorgiaCityPrices,values:{'Красноярск':rub}}};
  assert.equal(georgiaLiveSavedRub(fraction),rub);
  assert(checkedGeorgiaLiveSearch({...value,items:[fraction]},target));
 }
 assert(georgiaLiveDetailPriceMatches(563697.4,'563697.4','563 697 ₽'));
 for(const text of ['563 6970 ₽','Под ключ 563 697 ₽','563 697 USD','563 697 ₽ 1'])assert.equal(georgiaLiveDetailPriceMatches(563697.4,'563697.4',text),false);
 assert(georgiaLiveDetailPriceMatches(1200000.6,'1200000.6','1 200 001 ₽'));
 assert.equal(georgiaLiveDetailPriceMatches(563697.4,'563697','563 697 ₽'),false);
 assert.equal(georgiaLiveDetailPriceMatches(1200000.6,'1200000.6','1 200 000 ₽'),false);
 for(const rub of [NaN,Infinity,-1,0,Number.MAX_SAFE_INTEGER+1,'563697.4']){
  const invalid={...row,preparedGeorgiaCityPrices:{...row.preparedGeorgiaCityPrices,values:{'Красноярск':rub}}};
  assert.equal(georgiaLiveSavedRub(invalid),null);
  assert.throws(()=>checkedGeorgiaLiveSearch({...value,items:[invalid]},target));
 }
 const unknown={...row,preparedGeorgiaCityPrices:{...row.preparedGeorgiaCityPrices,values:{'Красноярск':null}}};
 assert.equal(georgiaLiveSavedRub(unknown),null);assert(checkedGeorgiaLiveSearch({...value,items:[unknown]},target));
 for(const change of [{sourceId:'another_source'},{sourceOfferId:'999'},{market:'green'},{offerType:'auction'},
  {year:2014},{year:null},{year:undefined},{year:2015.5},{preparedGeorgiaSelection:{...row.preparedGeorgiaSelection,city:'Москва'}}])
  assert.throws(()=>checkedGeorgiaLiveSearch({...value,items:[{...row,...change}]},target));
 assert.throws(()=>checkedGeorgiaLiveSearch({...value,stale:true},target));
 assert.throws(()=>checkedGeorgiaLiveSearch({...value,items:[row,row]},target));
 assert(checkedGeorgiaLiveSearch({...value,total:0,items:[]},target));
 assert.throws(()=>checkedGeorgiaLiveSearch({...value,items:[]},target));
 for(const url of ['/cars/offer/'+row.id,'/cars/offer/'+row.id+'/toyota-2015'])assert(georgiaLiveDetailPathMatches(url,row.id));
 for(const url of ['/cars/offer/'+row.id+'4','/cars/offer/'+row.id+'/../other','/cars/offer/'+row.id+'/a/b'])assert.equal(georgiaLiveDetailPathMatches(url,row.id),false);
 assert.throws(()=>checkedGeorgiaLocalTarget({...target,generationId:'gen_green_123_1'}));
});

test('unpriced detail binds the exact primary price and permits only saved seller or explicit unknown presentation',()=>{
 const base={id:hash('autopapa_georgia_open:123').slice(0,24),sourceOfferId:'123',market:'georgia',offerType:'fixed',year:2015,
  preparedGeorgiaSelection:{version:1,generationId:target.generationId,city:'Красноярск'},
  preparedGeorgiaCityPrices:{version:1,generationId:target.generationId,baseRub:null,values:{'Красноярск':null}}};
 assert.equal(georgiaLiveSourceId(base),'autopapa_georgia_open');assert.equal(georgiaLiveSourceId({...base,sourceId:'foreign'}),null);
 assert(georgiaLiveUnpricedDetailMatches(base,null,'Цена по запросу','Стоимость под ключ\nЦена по запросу'));
 for(const [attribute,text,panel] of [['1200000','1 200 000 ₽','Цена продавца'],[null,'1 200 000 ₽','Цена по запросу'],
  ['1','Цена по запросу','Цена по запросу'],[null,'Цена по запросу 1 ₽','Цена по запросу']])
  assert.equal(georgiaLiveUnpricedDetailMatches(base,attribute,text,panel),false);
 const seller={...base,catalogPricingMode:'seller',calculationStatus:'needs_data',sourcePrice:10000,sourceCurrency:'USD',sellerPriceRub:900000,
  calculationSnapshot:{currencyRate:{rateSource:'cbr',currency:'USD',sourcePrice:10000,effectiveRate:90}}};
 const label='Цена продавца\n900 000 ₽\nБез доставки\nи платежей';
 assert(georgiaLiveUnpricedDetailMatches(seller,'900000','900 000₽',label));
 for(const [attribute,text,panel] of [['900001','900 001 ₽',label],['900000','900 0000 ₽',label],
  ['900000','900 000 ₽','Стоимость под ключ'],[null,'Цена по запросу','Цена по запросу']])
  assert.equal(georgiaLiveUnpricedDetailMatches(seller,attribute,text,panel),false);
 const selection={...base,make:'Fixture',model:'Model',sourcePrice:10000.25,sourceCurrency:'USD',recoveryQualification:{status:'selection_required'},
  modificationSelection:{version:1,status:'selection_required',options:[{id:'synthetic'}]}};
 selection.modificationSelection.binding=JSON.stringify([selection.id,selection.market,selection.make,selection.model,selection.year,selection.sourcePrice,selection.sourceCurrency]);
 assert(georgiaLiveUnpricedDetailMatches(selection,null,'10 000,25 USD','Цена продавца\nБез доставки и платежей'));
 assert.equal(georgiaLiveUnpricedDetailMatches(selection,null,'10 000,25 ₽','Цена продавца\nБез доставки и платежей'),false);
 assert.equal(georgiaLiveUnpricedDetailMatches(selection,'10000.25','10 000,25 USD','Цена продавца\nБез доставки и платежей'),false);
});

test('live acceptance requires real detail evidence or an explicit complete empty catalog',()=>{
 assert.equal(georgiaLocalLiveAcceptancePassed(report(),binding),true);
 assert.equal(georgiaLocalLiveAcceptancePassed({...report(),detailCase:'unpriced'},binding),true);
 const empty={...report(),emptyComplete:true,detailCase:'not_applicable_complete_empty',sameCityDetailPassed:null};
 assert.equal(georgiaLocalLiveAcceptancePassed(empty,binding),true);
 for(const value of [{...empty,sameCityDetailPassed:true},{...empty,detailCase:'priced'},
  {...report(),sameCityDetailPassed:null},{...report(),detailCase:'not_applicable_complete_empty'}])
  assert.equal(georgiaLocalLiveAcceptancePassed(value,binding),false);
 for(const key of ['catalogPassed','filterPassed','paginationPassed','backNavigationPassed','identityPassed',
  'readOnlyBrowserFence','generationPinnedPassed','passed','timingObserved'])
  assert.equal(georgiaLocalLiveAcceptancePassed({...report(),[key]:false},binding),false,key);
 for(const change of [{productionMutations:1},{directSupplierApiRequests:1},{unexpectedRequests:1},{apiRequests:5},{apiRequests:33},
  {siteRequests:257},{elapsedMs:240001},{georgiaTarget:{...target,manifestSha256:'f'.repeat(64)}},
  {release:'0'.repeat(40)},{oracleSha256:'0'.repeat(64)},{speedPassed:true},{timingPolicy:'uae-functional-observed-timing-v1'}])
  assert.equal(georgiaLocalLiveAcceptancePassed({...report(),...change},binding),false);
});

test('Georgia observed timing cannot borrow another release, broad benchmark or synthetic speed success',()=>{
 const value={version:1,kind:'georgia-server-timing-observation-v1',release:binding.runtimeSha,nonce:binding.nonce,
  timingPolicy:GEORGIA_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:true,
  broadServerBenchmarkExecuted:false,healthSeconds:1.2,baselineSha256:'32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59'};
 assert.deepEqual(checkedGeorgiaServerTimingObservation(value,binding),value);
 for(const change of [{nonce:'1'.repeat(32)},{speedPassed:true},{healthSeconds:-1},{kind:'uae-server-timing-observation-v1'},
  {broadServerBenchmarkExecuted:true}])assert.throws(()=>checkedGeorgiaServerTimingObservation({...value,...change},binding));
});

test('controlled browser evidence cannot be relabeled as real live acceptance or use old runtime screenshots',async t=>{
 const fixture={version:1,kind:'georgia-local-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan().runtimeSha,runtimeTree:plan().runtimeTree,
  reviewedManifestSha256:GEORGIA_LOCAL_EXACT_SOURCE_PROOF.manifestSha256,passed:true,reportSha256:'f'.repeat(64),cases:6,
  screenshots:GEORGIA_FIXTURE_SCREENSHOTS.map(name=>({name,sha256:'e'.repeat(64),bytes:100}))};
 assert.equal(georgiaLocalFixtureProofPassed(fixture,plan()),true);
 for(const change of [{mode:'production'},{cases:5},{runtimeSha:GEORGIA_LOCAL_RETAINED_RUNTIME},{runtimeTree:'0'.repeat(40)}])
  assert.equal(georgiaLocalFixtureProofPassed({...fixture,...change},plan()),false);
 assert.equal(georgiaLocalLiveAcceptancePassed(fixture,binding),false);
 const runtimeRoot=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-fixture-binding-'));t.after(()=>fs.rm(runtimeRoot,{recursive:true,force:true}));
 const directory=path.join(runtimeRoot,'artifacts/georgia-local');await fs.mkdir(directory,{recursive:true});
 await fs.writeFile(path.join(directory,'report.json'),JSON.stringify({version:1,kind:'georgia-local-reader-browser-v1',mode:'controlled-runtime-fixture',passed:true,runtimeSha:GEORGIA_LOCAL_RETAINED_RUNTIME}));
 await assert.rejects(readGeorgiaLocalFixtures({runtimeRoot,plan:plan()}),/^Error: georgia_code_browser_report$/);
});

test('native Georgia publication has one image producer after the real fixture and before host activation',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/catalog-next-china-photo-release.yml',import.meta.url),'utf8');
 const steps=workflow.split(/\n      - /).slice(1);
 const locate=command=>{const selected=steps.map((text,index)=>({text,index})).filter(row=>row.text.includes(command));assert.equal(selected.length,1,command);return selected[0];};
 const runs=step=>step.text.match(/^        if: (.+)$/m)?.[1].split(/\s+\|\|\s+/).some(clause=>clause===`steps.photo_scope.outputs.scope == '${GEORGIA_LOCAL_CODE_SCOPE}'`);
 const fixture=locate('node --import tsx tests/browser/georgia-local-reader.mjs'),build=locate('scripts/catalog-next/code-entry.mjs --build'),
  restore=locate('scripts/catalog-next/restore-photo-image.mjs --run'),publish=locate('scripts/catalog-next/code-entry.mjs --run');
 assert(runs(fixture));assert.deepEqual([build,restore].filter(runs),[build]);assert(fixture.index<build.index&&build.index<publish.index);
 for(const name of ['catalog-next-china-photo-release.yml','verify-china-photo-code.yml']){
  const text=readFileSync(new URL('../.github/workflows/'+name,import.meta.url),'utf8'),check='tests/catalog-next-georgia-live-runtime.check.mjs \"$RUNNER_TEMP/china-serving-runtime-$GEORGIA_CODE_SHA\"';
  assert.equal(text.split(check).length-1,1);assert(text.indexOf(check)<text.indexOf('node --import tsx tests/browser/georgia-local-reader.mjs'));
  const readers='node --import tsx --import ./tests/helpers/offline-fetch.mjs --test --test-reporter=tap tests/georgia-local-reader.test.ts | tee "$RUNNER_TEMP/georgia-filter-runtime-tests.tap"';
  const composite='node --import tsx --import ./tests/helpers/offline-fetch.mjs --test tests/georgia-composite-reader.test.ts';
  const browser='node --import tsx tests/browser/georgia-local-reader.mjs';
  const preserve='install -m 600 "$RUNNER_TEMP/georgia-filter-runtime-tests.tap" artifacts/georgia-local/runtime-tests.tap';
  for(const command of [readers,composite,preserve])assert.equal(text.split(command).length-1,1);
  assert(text.indexOf(readers)<text.indexOf(composite)&&text.indexOf(composite)<text.indexOf(browser));
  assert(text.indexOf(browser)<text.indexOf(preserve)&&text.indexOf(preserve)<text.indexOf('const proof=await readGeorgiaLocalFixtures'));
  assert(text.includes('${{ runner.temp }}/china-serving-runtime-*/artifacts/georgia-local/runtime-tests.tap'));
  assert(text.includes('${{ runner.temp }}/georgia-live-runtime-projection.json'));
 }
 assert.doesNotMatch(fixture.text,/continue-on-error|\|\|\s*(?:true|:)/);
});

}
