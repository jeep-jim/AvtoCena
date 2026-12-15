import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {checkedCatalogFilterControlsReport,verifyCatalogFilterControlsSource,
  CATALOG_FILTER_CONTROLS_CHECKS,CATALOG_FILTER_CONTROLS_LIMITATIONS} from '../scripts/catalog-next/catalog-filter-controls-ui-browser.mjs';
import {CATALOG_FILTER_CONTROLS_UI_CODE_PATHS} from '../scripts/catalog-next/catalog-filter-controls-ui-code-scope.mjs';

// Synthetic report-contract probes. These are not browser evidence.
const plan={runtimeSha:'a'.repeat(40)};
const hashes=Object.fromEntries(CATALOG_FILTER_CONTROLS_UI_CODE_PATHS.map(file=>[file,'b'.repeat(64)]));
function valid(){
  return {schemaVersion:1,kind:'catalog-filter-controls-v1',mode:'offline-fixture',sourceSha:plan.runtimeSha,
    sourceHashes:{...hashes},buildOnly:false,passed:true,pageErrors:[],externalRequests:[],limitations:[...CATALOG_FILTER_CONTROLS_LIMITATIONS],
    cases:[[390,false],[390,true],[1440,false],[1440,true]].map(([width,dealer])=>{
      const mobile=width===390,applied=mobile?'X3|X5':'X5',selected=applied+'|X7';
      return {width,height:900,dealer,passed:true,checks:[...CATALOG_FILTER_CONTROLS_CHECKS],
        screenshot:`${width}-${dealer?'dealer':'public'}.png`,screenshotPhase:'model-picker',apiRequestCount:4,facts:{
          layout:{marketBeforeMake:true,makeBeforeModel:true,marketBottom:180,makeTop:190,makeBottom:240,modelTop:250,
            primaryColumnCount:1,powerAfterEngine:true,engineBottom:1000,powerTop:1010,sameEngineColumn:true},
          scroll:{before:900},...(mobile?{}:{brand:{maxHeight:650,availableBelow:650,up:false}}),
          picker:{top:100,bottom:700,height:600,viewportHeight:900,maxHeight:600,availableBelow:mobile?null:600,up:false,
            optionsMaxHeight:'none',optionsClientHeight:400,optionsScrollHeight:2400,optionsTop:200,optionsBottom:600,
            applyTop:630,applyBottom:680,applyVisible:true},
          optionScroll:{after:120,applyVisible:true},
          cancel:{beforeModel:'X3',afterModel:'X3',navigationsBefore:0,navigationsAfter:0,urlUnchanged:true,resultUnchanged:true,
            pickerClosed:true,inputBlurred:true,typedDraftApplied:false},
          reopened:{model:'X3',query:mobile?'':'X3',acceptedSelected:'true',draftAbsent:true},
          applied:{typed:'X5',expectedModel:applied,model:applied,urlModel:applied,panelVisible:true},
          immediateSelection:{modelBeforeCollapse:selected,urlModelBeforeCollapse:selected,pickerStillOpen:true,selectedPressed:'true',modelAfterCollapse:selected},
          finalValues:{market:'japan',make:'BMW',model:selected,engineTo:'1498',powerTo:'160',city:'Новокузнецк',
            pathname:dealer?'/dealers/fixture':'/cars/japan/BMW',dealerContext:dealer?'fixture':null,resultModel:selected,
            cardTitles:selected.split('|').map(model=>'BMW '+model),panelVisible:true},
          explicitClose:{kind:mobile?'outer-mobile-sheet':'model-picker-desktop',closed:true,before:900,after:900,delta:0,
            reopenedValuesPreserved:true,bodyUnlockedAfterClose:true},
        }};
    })};
}

test('exact offline controls matrix contains four cases and44 named checks with contextual primitive facts',()=>{
  const report=valid();assert.equal(checkedCatalogFilterControlsReport(report,plan,hashes),report);
  assert.equal(report.cases.reduce((sum,row)=>sum+row.checks.length,0),44);
});

test('controls report rejects source, build-only, incomplete matrix, privacy and functional counterexamples',()=>{
  const probes=[
    r=>r.kind='old-fixture',r=>r.schemaVersion=2,r=>r.mode='live',r=>r.buildOnly=true,r=>r.passed=false,
    r=>r.sourceSha='c'.repeat(40),r=>r.sourceHashes[CATALOG_FILTER_CONTROLS_UI_CODE_PATHS[0]]='c'.repeat(64),
    r=>delete r.sourceHashes[CATALOG_FILTER_CONTROLS_UI_CODE_PATHS[0]],r=>r.sourceHashes.extra='c'.repeat(64),
    r=>delete r.sourceHashes['tests/browser/model-suggestions.mjs'],
    r=>delete r.sourceHashes['tests/browser/model-search-controls.mjs'],
    r=>r.cases.pop(),r=>r.cases.reverse(),r=>r.cases[1]=structuredClone(r.cases[0]),r=>r.cases[0].passed=false,
    r=>r.cases[0].checks.pop(),r=>r.cases[0].checks.reverse(),r=>r.cases[0].height=800,
    r=>r.cases[0].screenshot='../image.png',r=>r.cases[0].screenshotPhase='after-close',r=>r.cases[0].apiRequestCount=-1,
    r=>r.pageErrors.push('synthetic'),r=>r.externalRequests.push('synthetic'),r=>r.privateText='synthetic',r=>r.limitations=[],
    r=>r.cases[0].facts.layout.marketBeforeMake=false,r=>r.cases[0].facts.layout.makeBeforeModel=false,
    r=>r.cases[0].facts.layout.primaryColumnCount=3,r=>r.cases[0].facts.layout.powerTop=980,
    r=>r.cases[0].facts.layout.sameEngineColumn=false,r=>r.cases[0].facts.layout.modelTop=NaN,
    r=>r.cases[2].facts.picker.maxHeight=400,r=>r.cases[2].facts.picker.height=400,
    r=>r.cases[2].facts.brand.maxHeight=400,r=>r.cases[0].facts.picker.applyVisible=false,
    r=>r.cases[0].facts.picker.applyBottom=950,r=>r.cases[0].facts.optionScroll.after=0,
    r=>r.cases[0].facts.picker.optionsClientHeight=0,r=>r.cases[0].facts.cancel.afterModel='X3|X5',
    r=>r.cases[0].facts.cancel.navigationsAfter++,r=>r.cases[0].facts.cancel.urlUnchanged=false,
    r=>r.cases[0].facts.cancel.resultUnchanged=false,r=>r.cases[0].facts.cancel.pickerClosed=false,
    r=>r.cases[0].facts.cancel.inputBlurred=false,r=>r.cases[0].facts.cancel.typedDraftApplied=true,
    r=>r.cases[0].facts.reopened.query='X5',r=>r.cases[0].facts.reopened.acceptedSelected='false',
    r=>r.cases[0].facts.applied.urlModel='X3',r=>r.cases[0].facts.immediateSelection.modelAfterCollapse='X3',
    r=>r.cases[0].facts.finalValues.powerTo='',r=>r.cases[0].facts.finalValues.engineTo='',
    r=>r.cases[1].facts.finalValues.dealerContext=null,r=>r.cases[0].facts.finalValues.city='Москва',
    r=>r.cases[0].facts.finalValues.cardTitles.reverse(),r=>r.cases[0].facts.finalValues.panelVisible=false,
    r=>r.cases[0].facts.explicitClose.after=910,r=>r.cases[0].facts.explicitClose.delta=3,
    r=>r.cases[0].facts.explicitClose.reopenedValuesPreserved=false,r=>r.cases[0].facts.explicitClose.bodyUnlockedAfterClose=false,
    ...Object.keys(valid().cases[0].facts).map(key=>r=>delete r.cases[0].facts[key]),
  ];
  for(const [index,change]of probes.entries()){
    const report=valid();change(report);assert.throws(()=>checkedCatalogFilterControlsReport(report,plan,hashes),
      /catalog_filter_controls_fixture_/,String(index));
  }
});

test('an unknown UI tuple fails before the report verifier can inspect a filesystem path',async()=>{
  await assert.rejects(verifyCatalogFilterControlsSource({runtimeRoot:'/must-not-exist-or-be-read',plan}),
    /catalog_filter_controls_fixture_profile/);
});

test('both native workflows run and preserve the new exact offline fixture before build or host without weakening the older fixtures',async()=>{
  const names=['verify-china-photo-code.yml','catalog-next-china-photo-release.yml'];
  function step(text,name){const rows=text.split(/\n      - /).filter(row=>row.startsWith('name: '+name+'\n'));assert.equal(rows.length,1,name);return rows[0];}
  for(const [index,name]of names.entries()){
    const text=await fs.readFile(new URL('../.github/workflows/'+name,import.meta.url),'utf8');
    const contracts=step(text,index===0?'Check publication, daily continuity, rollback and unchanged baselines':
      'Verify publication contracts without production access');
    const historicalFetch='GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c http.extraheader= fetch --no-tags --no-recurse-submodules --depth=1 --no-write-fetch-head https://github.com/jeep-jim/AvtoCena.git 864f1795c127a3d6b95d7b9b673228b3093f4338';
    const historicalTree='git --no-optional-locks cat-file -e 864f1795c127a3d6b95d7b9b673228b3093f4338^{tree}';
    const testCommand='node --import tsx --import ./tests/helpers/offline-fetch.mjs --test tests/catalog-next-*.test.mjs tests/release-speed-guard-contract.test.mjs';
    assert.equal(contracts.split(historicalFetch).length-1,1);
    assert(contracts.indexOf(historicalTree)>contracts.indexOf(historicalFetch));
    assert(contracts.indexOf(testCommand)>contracts.indexOf(historicalTree));
    assert(!/--unshallow|--deepen|fetch-depth: 0|git checkout|git reset/.test(contracts));
    if(index===1){
      const check=contracts.indexOf('verifySiteContractInvocation();');
      assert(check>=0 && check<contracts.indexOf(historicalFetch));
      const release=step(text,'Verify exact invocation and source before host contact');
      const auth=release.indexOf('verifyChinaCodeInvocation();');
      assert(auth>=0 && auth<release.indexOf('code-entry.mjs --checkout'));
    }

    const sourceModels=step(text,'Verify Japan supplier-only brand and model controls on the exact candidate');
    const suggestions='node --import tsx tests/browser/model-suggestions.mjs';
    const searchControls='node --import tsx tests/browser/model-search-controls.mjs';
    assert.equal(sourceModels.split(suggestions).length-1,1);
    assert.equal(sourceModels.split(searchControls).length-1,1);
    assert(sourceModels.indexOf('cd "$RUNNER_TEMP/china-serving-runtime-$STABILITY_SHA"')<sourceModels.indexOf(suggestions));
    assert(sourceModels.indexOf(searchControls)>sourceModels.indexOf(suggestions));
    assert(sourceModels.indexOf(searchControls)<sourceModels.indexOf('cd "$GITHUB_WORKSPACE"'));
    assert.equal(/continue-on-error|\|\|\s*(?:true|:)/.test(sourceModels),false);
    const verify=step(text,'Verify catalog filter controls on the exact UI successor');
    const upload=step(text,'Preserve exact catalog filter controls browser evidence');
    assert(text.includes("'filter_controls_required=' + isCatalogFilterControlsUiProfile(plan)"));
    assert(verify.includes("if: steps.photo_scope.outputs.filter_controls_required == 'true'"));
    for(const key of ['LIVE_ORIGIN','FILTER_CONTROLS_BUILD_ONLY'])assert(verify.includes(key+": ''"));
    assert(verify.includes('FILTER_CONTROLS_OUT: artifacts/catalog-filter-controls'));
    assert(verify.includes('set -euo pipefail'));
    const source=verify.indexOf('catalog-filter-controls-ui-browser.mjs --source');
    const runtime=verify.indexOf('cd "$RUNNER_TEMP/china-serving-runtime-$FILTER_RUNTIME_SHA"');
    const driver=verify.indexOf('node tests/browser/catalog-filter-controls.mjs');
    const controller=verify.indexOf('cd "$GITHUB_WORKSPACE"');
    const report=verify.indexOf('catalog-filter-controls-ui-browser.mjs --report');
    assert(source>=0&&runtime>source&&driver>runtime&&controller>driver&&report>controller);
    assert.equal(/continue-on-error|\|\|\s*(?:true|:)|secrets\.|SSH_PRIVATE_KEY/.test(verify),false);
    assert.equal(text.split('node tests/browser/catalog-filter-controls.mjs').length-1,1);
    const prior=text.slice(0,text.indexOf(verify));
    assert(prior.includes('scripts/catalog-next/code-entry.mjs --verify'));
    assert(prior.includes('node tests/browser/catalog-filter-persistence.mjs'));
    assert(prior.includes('node scripts/catalog-next/selection-social-preview-browser.mjs'));
    assert(upload.includes("if: always() && steps.photo_scope.outputs.filter_controls_required == 'true'"));
    assert(upload.includes('name: catalog-filter-controls-fixtures'));
    for(const file of ['results.json','*.png'])assert(upload.includes('${{ runner.temp }}/china-serving-runtime-*/artifacts/catalog-filter-controls/'+file));
    for(const old of ['Preserve exact catalog filter persistence browser evidence','Preserve exact selection social-preview and clipboard evidence'])
      assert.equal(step(text,old).includes('catalog-filter-controls'),false);
    if(index===1)for(const later of ['Build the verified source and check its image roundtrip',
      'Restore the exact previously built combined image and repeat its isolated roundtrip',
      'Publish the code with existing China bytes and automatic rollback'])assert(text.indexOf(verify)<text.indexOf(step(text,later)));
    else for(const path of ['.github/operations/catalog-next/china-retained-detail-filter-serving-plan.json',
      'scripts/catalog-next/catalog-filter-controls-ui-*.mjs','tests/helpers/catalog-filter-controls-ui-*.mjs','tests/browser/catalog-filter-controls*'])
      assert(text.split('\npermissions:')[0].includes('- '+path));
  }
});
