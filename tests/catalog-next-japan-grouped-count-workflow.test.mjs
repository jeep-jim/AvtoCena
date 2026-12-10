import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import * as grouped from '../scripts/catalog-next/japan-grouped-count-code-scope.mjs';
import * as speed from '../scripts/catalog-next/europe-model-search-speed-code-scope.mjs';
import {EUROPE_MODEL_SEARCH_LIVE_QUERIES} from '../scripts/catalog-next/europe-local-code-browser.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN as europePlan} from '../scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
import {plan as retained} from './helpers/catalog-recovery-fixture.mjs';
import {plan as searchPlan} from './helpers/europe-model-search-fixture.mjs';
import {plan as combinedPlan} from './helpers/japan-drive-page-fill-europe-fixture.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const hash=value=>createHash('sha256').update(value).digest('hex');
const workflows=Object.fromEntries(await Promise.all(['verify-china-photo-code.yml','catalog-next-china-photo-release.yml']
 .map(async name=>[name,await fs.readFile(root+'.github/workflows/'+name,'utf8')])));
const speedExact=speed.EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF;
const speedPlan={...combinedPlan,...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,speedExact[key]])),
 runtimeFiles:[...speed.EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS],pricingToServingFiles:[...speed.EUROPE_MODEL_SEARCH_SPEED_PRICING_FILES],
 pricingToServingDiffSha256:speed.EUROPE_MODEL_SEARCH_SPEED_PRICING_DIFF};

// Synthetic validator input only. The production binding remains disabled, and
// these values are never written to source, a serving plan or release evidence.
const rows=grouped.JAPAN_GROUPED_COUNT_ALLOWED_PATHS.map(path=>({path,beforeMode:'100644',beforeSha256:hash('before:'+path),
 afterMode:'100644',afterSha256:hash('after:'+path)}));
const binding={version:1,enabled:true,sourceProof:{version:1,kind:'japan-grouped-count-source-v1',retainedRuntime:retained.runtimeSha,
 runtimeSha:'a'.repeat(40),runtimeTree:'b'.repeat(40),runtimeDiffSha256:'c'.repeat(64),manifestSha256:hash(JSON.stringify(rows)),files:rows.length},
 reviewedFiles:rows,retainedImage:'sha256:'+'d'.repeat(64),retainedAcceptanceReceiptSha256:'e'.repeat(64),countObservationReceiptSha256:'f'.repeat(64),
 pricingFiles:[...new Set([...retained.pricingToServingFiles,...rows.map(row=>row.path)])].sort(),pricingDiffSha256:'1'.repeat(64)};
const plan={...retained,...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,binding.sourceProof[key]])),
 runtimeFiles:rows.map(row=>row.path),pricingToServingFiles:binding.pricingFiles,pricingToServingDiffSha256:binding.pricingDiffSha256};

function selector(source,id='photo_scope'){
 const at=source.indexOf('        id: '+id+'\n');assert(at>=0,id);
 const body=/node --input-type=module <<'JS'\n([\s\S]*?)^          JS$/m.exec(source.slice(at))?.[1];assert(body,id);
 return body.split('\n').map(line=>line.replace(/^          /,'')).join('\n');
}
function step(source,name){
 const at=source.indexOf('      - name: '+name+'\n');assert(at>=0,name);
 const end=source.indexOf('\n      - ',at+1);return {at,text:source.slice(at,end<0?undefined:end)};
}

const harness=String.raw`
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
const input=JSON.parse(fs.readFileSync(0,'utf8'));
globalThis.fetch=()=>{throw Error('workflow_fixture_network_forbidden');};
if(input.binding!==null)registerHooks({load(url,context,nextLoad){
 const result=nextLoad(url,context);
 if(url!==input.bindingUrl)return result;
 const source=String(result.source),constant=/export const JAPAN_GROUPED_COUNT_BINDING=Object\.freeze\(\{[\s\S]*\}\);\s*$/;
 assert.match(source,constant);
 return {...result,source:source.replace(constant,()=>
  'export const JAPAN_GROUPED_COUNT_BINDING=Object.freeze('+JSON.stringify(input.binding)+');\n')};
}});
const results=[];
for(const [index,plan] of input.plans.entries()){
 globalThis.workflowFixture={plan,lines:[]};
 try{
  await import('data:text/javascript;base64,'+Buffer.from(input.source+'\n// case '+index).toString('base64'));
  results.push({ok:true,outputs:Object.fromEntries(globalThis.workflowFixture.lines.join('').trim().split('\n').filter(Boolean).map(line=>line.split('=')))});
 }catch(error){results.push({ok:false,error:error.message});}
}
process.stdout.write(JSON.stringify(results));
`;
function run(source,plans,{bound=binding,id='photo_scope',inline=false}={}){
 // Execute the actual workflow body and all real profile/family validators.
 // Only plan IO/output capture and the one imported binding constant are
 // replaced in an isolated child process; the working tree is never changed.
 const body=(inline?source:selector(source,id))
  .replace("import fs from 'node:fs';",`const fs={readFileSync:()=>JSON.stringify(globalThis.workflowFixture.plan),
   appendFileSync:(_file,line)=>globalThis.workflowFixture.lines.push(line)};`)
  .replace(/from '(\.\/[^']+)'/g,(_all,name)=>'from '+JSON.stringify(new URL('../'+name,import.meta.url).href));
 const result=spawnSync(process.execPath,['--preserve-symlinks','--input-type=module','-e',harness],{cwd:root,encoding:'utf8',timeout:20000,
  input:JSON.stringify({source:body,plans,binding:bound,bindingUrl:new URL('../scripts/catalog-next/japan-grouped-count-binding.mjs',import.meta.url).href})});
 assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);
}

test('both actual workflow selectors require all retained gates for the exact grouped successor',()=>{
 assert.equal(grouped.checkedJapanGroupedCountBinding(binding),true);
 const selected=Object.values(workflows).map(source=>run(source,[plan])[0]);
 assert.deepEqual(selected[0],selected[1]);assert.equal(selected[0].ok,true);
 const outputs=selected[0].outputs;assert.equal(outputs.scope,'catalog-europe-local-v1');
 for(const name of ['catalog_recovery_required','europe_model_search_required','japan_shared_links_required',
  'japan_drive_required','japan_drive_count_required','japan_drive_page_fill_required'])assert.equal(outputs[name],'true',name);
 // The old scalar fixture remains pinned to its historical source and cannot
 // claim grouped-count acceptance or become an extra supplier operation.
 assert.equal(outputs.japan_drive_scalar_count_required,'false');
 const focused=run(workflows['verify-china-photo-code.yml'],[plan],{id:'recovery_scope'})[0];
 assert.deepEqual(focused,{ok:true,outputs:{catalog_recovery_required:'true',runtime_sha:plan.runtimeSha,runtime_tree:plan.runtimeTree}});
});

test('dormant or incomplete count binding cannot activate any grouped workflow gate',()=>{
 assert.equal(grouped.japanGroupedCountBindingReady(),false);assert.equal(grouped.JAPAN_GROUPED_COUNT_RUNTIME,null);
 const variants=[null,{...binding,enabled:false},{...binding,retainedAcceptanceReceiptSha256:null},
  {...binding,countObservationReceiptSha256:null},{...binding,reviewedFiles:rows.slice(1)}];
 for(const bound of variants){
  for(const source of Object.values(workflows))assert.equal(run(source,[plan],{bound})[0].ok,false);
  const focused=run(workflows['verify-china-photo-code.yml'],[plan],{bound,id:'recovery_scope'})[0];
  if(bound===null)assert.deepEqual(focused,{ok:true,outputs:{catalog_recovery_required:'false'}});
  else {assert.equal(focused.ok,false);assert.match(focused.error,/japan_grouped_count_profile/);}
 }
 assert.equal(grouped.JAPAN_GROUPED_COUNT_BINDING.enabled,false);
 assert.equal(grouped.JAPAN_GROUPED_COUNT_BINDING.sourceProof,null);
});

test('foreign or malformed grouped tuples cannot select preservation gates or a focused checkout',()=>{
 const invalid=[{retainedRuntime:retained.retainedRuntime},{runtimeTree:'0'.repeat(40)},{runtimeDiffSha256:'2'.repeat(64)},
  {runtimeFiles:plan.runtimeFiles.slice(1)},{runtimeFiles:[...plan.runtimeFiles,plan.runtimeFiles[0]]},
  {runtimeFiles:[...plan.runtimeFiles,'apps/web/lib/catalog/rates.ts']},{codeScope:'catalog-japan-stability-v1'},
  {acceptancePolicy:'japan-functional-observed-timing-v1'},{countAcceptance:'japan-admitted-scalar'}].map(delta=>({...plan,...delta}));
 const foreign={...plan,runtimeSha:'9'.repeat(40)};
 for(const source of Object.values(workflows))for(const result of run(source,[...invalid,foreign]))assert.equal(result.ok,false);
 const focused=run(workflows['verify-china-photo-code.yml'],[...invalid,foreign],{id:'recovery_scope'});
 for(const result of focused.slice(0,-1)){assert.equal(result.ok,false);assert.match(result.error,/japan_grouped_count_profile/);}
 assert.deepEqual(focused.at(-1),{ok:true,outputs:{catalog_recovery_required:'false'}});
});

test('enabling only the test binding leaves every historical selector output unchanged',()=>{
 const plans=[retained,speedPlan,searchPlan,combinedPlan,europePlan];
 const selected=Object.values(workflows).map(source=>{
  const before=run(source,plans,{bound:null}),after=run(source,plans);
  assert.deepEqual(after,before);return after;
 });
 assert.deepEqual(selected[0],selected[1]);
 for(const [index,result] of selected[0].entries()){
  assert.equal(result.ok,true);assert.equal(result.outputs.scope,'catalog-europe-local-v1');
  assert.equal(result.outputs.catalog_recovery_required,String(index===0));
  assert.equal(result.outputs.europe_model_search_required,String(index<3));
  assert.equal(result.outputs.japan_drive_scalar_count_required,String(index===2));
 }
 const source=workflows['verify-china-photo-code.yml'];
 assert.deepEqual(run(source,plans,{id:'recovery_scope'}),run(source,plans,{bound:null,id:'recovery_scope'}));
 assert.equal(run(source,[{...retained,runtimeFiles:[]}],{id:'recovery_scope'})[0].ok,false);
});

test('Europe wrapper retains its exact grouped dispatch and all preserving fixtures precede native gates',async()=>{
 const builder=await fs.readFile(root+'scripts/catalog-next/build-release-image.mjs','utf8');
 const expression=/const japanDrivePageFillEuropeFixtures = (\([^\n]+\)) \? await readJapanDrivePageFillEuropeFixtures\(\{runtimeRoot,plan\}\) : null;/.exec(builder)?.[1];
 assert(expression,'actual builder wrapper selector');
 const wrapper=`import fs from 'node:fs';
 import {isJapanGroupedCountProfile} from './scripts/catalog-next/japan-grouped-count-code-scope.mjs';
 import {isCatalogRecoveryProfile} from './scripts/catalog-next/catalog-recovery-code-scope.mjs';
 import {isJapanDrivePageFillEuropeProfile} from './scripts/catalog-next/japan-drive-page-fill-europe-code-scope.mjs';
 import {isEuropeModelSearchProfile} from './scripts/catalog-next/europe-model-search-code-scope.mjs';
 import {isEuropeModelSearchSpeedProfile} from './scripts/catalog-next/europe-model-search-speed-code-scope.mjs';
 const plan=JSON.parse(fs.readFileSync('.github/operations/catalog-next/china-code-serving-plan.json','utf8'));
 fs.appendFileSync(process.env.GITHUB_OUTPUT,'wrapper_required='+${expression}+'\\n');`;
 assert.deepEqual(run(wrapper,[plan,{...plan,runtimeFiles:[]},retained,speedPlan,searchPlan,combinedPlan,europePlan],{inline:true})
  .map(result=>result.outputs.wrapper_required),['true','false','true','true','true','true','false']);
 assert.equal(run(wrapper,[plan],{inline:true,bound:null})[0].outputs.wrapper_required,'false');
 for(const [filename,source] of Object.entries(workflows)){
  const gate=step(source,filename.startsWith('verify-')?'Test the native runtime and every required check for its reviewed scope'
   :'Build the verified source and check its image roundtrip').at;
  for(const [name,predicate,runners] of [
   ['Verify model family search with real filter controls',"europe_model_search_required == 'true'",['catalog-model-text-search.mjs','model-search-controls.mjs']],
   ['Verify saved vehicle parameters through reload and another save',"europe_model_search_required == 'true'",['prepared-saved-calculation.mjs']],
   ['Verify Japan sanctioned filter and shared help with real controls',"catalog_recovery_required == 'true'",['japan-sanctions-filter.mjs']],
   ['Verify saved EUROPE catalog and detail with controlled real components',"scope == 'catalog-europe-local-v1'",['europe-local-reader.mjs']],
  ]){
   const value=step(source,name);assert(value.at<gate,filename+' '+name);
   assert(value.text.includes('if: steps.photo_scope.outputs.'+predicate));
   assert.match(value.text,/set -euo pipefail/);assert.doesNotMatch(value.text,/continue-on-error|\|\| true/);
   for(const runner of runners)assert(value.text.includes('node --import tsx tests/browser/'+runner));
  }
  const artifact=step(source,'Preserve EUROPE controlled fixture and actual live evidence').text;
  for(const path of ['catalog-model-text-search/report.json','model-controls/*.png','prepared-saved-calculation/report.json',
   'prepared-saved-calculation/*.png','japan-sanctions-filter/results.json','japan-sanctions-filter/*.png'])assert(artifact.includes('/artifacts/'+path),path);
  assert.match(artifact,/if-no-files-found: error/);assert.match(artifact,/retention-days: 14/);
 }
 const ci=workflows['verify-china-photo-code.yml'],focused=ci.slice(ci.indexOf('\n  sanctions_fixture:\n'));
 assert(focused.includes("assert.equal(git(['rev-parse','HEAD^{tree}']),process.env.RECOVERY_RUNTIME_TREE)"));
 assert(focused.includes('node --import tsx tests/browser/japan-sanctions-filter.mjs'));
 assert.doesNotMatch(focused,/secrets\.|environment:|code-entry|continue-on-error|\|\| true/);
 const triggers=ci.split('\npermissions:')[0];
 for(const path of ['scripts/catalog-next/japan-grouped-count-*.mjs','scripts/catalog-next/japan-grouped-count-retained-plan.json',
  'tests/catalog-next-*.test.mjs'])assert(triggers.includes('- '+path),path);
});

test('grouped successor inherits the actual saved-detail producer and real-wrapper fixture selectors',async()=>{
 const live=await fs.readFile(root+'scripts/catalog-next/europe-local-live.mjs','utf8');
 const fixture=await fs.readFile(root+'tests/catalog-next-europe-live-browser.check.mjs','utf8');
 const producer=/const savedDetailRequired=([^;\n]+);/.exec(live)?.[1];
 const cases=/\.\.\.\(([^?\n]+)\?\['restored_saved_states'\]:\[\]\)/.exec(fixture)?.[1];
 const verify=/if\(([^\n]+)\)\{\n\s*assert\.equal\(europeSavedDetailWitnessesPassed/.exec(fixture)?.[1];
 assert(producer&&cases&&verify,'actual producer and both native wrapper selectors');
 const source=`import fs from 'node:fs';
 import {CATALOG_RECOVERY_RUNTIME} from './scripts/catalog-next/catalog-recovery-code-scope.mjs';
 import {isJapanGroupedCountProfile,JAPAN_GROUPED_COUNT_RUNTIME} from './scripts/catalog-next/japan-grouped-count-code-scope.mjs';
 const plan=JSON.parse(fs.readFileSync('.github/operations/catalog-next/china-code-serving-plan.json','utf8')),runtimeSha=plan.runtimeSha;
 fs.appendFileSync(process.env.GITHUB_OUTPUT,'producer='+(${producer})+'\\n');
 fs.appendFileSync(process.env.GITHUB_OUTPUT,'cases='+(${cases})+'\\n');
 fs.appendFileSync(process.env.GITHUB_OUTPUT,'verify='+(${verify})+'\\n');`;
 const selected=run(source,[plan,retained,speedPlan,combinedPlan,europePlan],{inline:true});
 for(const [index,result] of selected.entries())assert.deepEqual(result,{ok:true,outputs:
  Object.fromEntries(['producer','cases','verify'].map(key=>[key,String(index<2)]))});
 assert.deepEqual(run(source,[plan],{inline:true,bound:null})[0],{ok:true,outputs:{producer:'false',cases:'false',verify:'false'}});
 const malformed=run(source,[{...plan,runtimeFiles:[]}],{inline:true})[0];
 assert.equal(malformed.outputs.cases,'false');assert.equal(malformed.outputs.verify,'false');
});

test('grouped Europe acceptance requires saved-detail witnesses in real JS and independent Python validators',()=>{
 const target={generationId:'gen_europe_123_1',manifestSha256:'a'.repeat(64)};
 const preserved=Object.fromEntries(['Korea','Uae','Green','Georgia'].map(name=>['preserved'+name+'Target',
  {generationId:'gen_'+name.toLowerCase()+'_456_1',manifestSha256:'e'.repeat(64)}]));
 const liveBinding={...plan,nonce:'b'.repeat(32),generationManifestSha256:'c'.repeat(64),oracleSha256:'d'.repeat(64),europeTarget:target,...preserved};
 const pristine={identitySha256:'3'.repeat(64),state:'pristine',versionSha256:null,draftSha256:null,ledgerSha256:null,ledgerRows:0,
  displayedTotalRub:2000000,listTotalRub:2000000,galleryImageCount:14,viewports:[390,1440],
  parametersPassed:true,galleryPassed:true,navigationPassed:true,backPassed:true};
 const witness={version:1,kind:'europe-saved-detail-witnesses-v1',candidateLimit:3,cases:[
  {...pristine,identitySha256:'1'.repeat(64),state:'restored_saved_edit_requires_quote',displayedTotalRub:null,
   versionSha256:'4'.repeat(64),draftSha256:'5'.repeat(64)},
  {...pristine,identitySha256:'2'.repeat(64),state:'restored_saved_quote',displayedTotalRub:1800000,ledgerRows:2,
   versionSha256:'6'.repeat(64),draftSha256:'7'.repeat(64),ledgerSha256:'8'.repeat(64)},pristine]};
 const report={version:1,kind:'europe-local-browser-v1',codeScope:plan.codeScope,timingPolicy:plan.acceptancePolicy,
  speedGateRequired:false,speedPassed:null,timingObserved:true,passed:true,release:plan.runtimeSha,...liveBinding,
  ...Object.fromEntries(['catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed','identityPassed',
   'readOnlyBrowserFence','generationPinnedPassed','allPhotosPassed'].map(key=>[key,true])),
  galleryImageCount:14,galleryViewports:[390,1440],productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,
  apiRequests:12,siteRequests:100,elapsedMs:10000,checkedAt:'2026-12-10T00:00:10.000Z',
  modelSearchRequired:true,modelSearchPassed:true,modelSearchCases:EUROPE_MODEL_SEARCH_LIVE_QUERIES.map((query,index)=>
   ({query,total:index<2?24:48,matchedRows:24,identitySha256:(index<2?'1':'2').repeat(64)})),
  recommendationsRequired:true,recommendationsPassed:true,recommendationCounts:{sameModel:4,marketRows:4,crossMarketGroups:0,
   crossMarketRows:0,marketTotal:48,partial:false},detailWitnesses:witness,detailClickAttempts:3,detailHttpResponses:3,
  detailHttpFailures:0,backNavigationPassed:true};
 const values=[{report,plan:liveBinding}],expected=[true];
 for(const mutate of [v=>delete v.detailWitnesses,v=>v.detailWitnesses.cases.reverse(),v=>v.detailWitnesses.candidateLimit=4,
  v=>v.detailWitnesses.cases[0].state='generic_unavailable',v=>v.detailWitnesses.cases[1].galleryPassed=false]){
  const value=structuredClone(report);mutate(value);values.push({report:value,plan:liveBinding});expected.push(false);
 }
 for(const [historical,passes] of [[speedPlan,true],[retained,false]]){
  const historicalBinding={...liveBinding,...historical},value={...report,release:historical.runtimeSha};delete value.detailWitnesses;
  values.push({report:value,plan:historicalBinding});expected.push(passes);
 }
 const source=`import fs from 'node:fs';
 import {europeLocalLiveAcceptancePassed} from './scripts/catalog-next/europe-local-code-browser.mjs';
 const input=JSON.parse(fs.readFileSync('.github/operations/catalog-next/china-code-serving-plan.json','utf8'));
 fs.appendFileSync(process.env.GITHUB_OUTPUT,'accepted='+europeLocalLiveAcceptancePassed(input.report,input.plan)+'\\n');`;
 assert.deepEqual(run(source,values,{inline:true}).map(result=>result.outputs.accepted),expected.map(String));
 const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*args,**kwargs):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);m.JAPAN_GROUPED_COUNT_BINDING=v['binding']
print(json.dumps([bool(m.europe_live_passed(row['report'],row['plan'],row['plan']['oracleSha256'])) for row in v['values']]))`;
 const result=spawnSync('python3',['-I','-B','-c',python,root+'scripts/catalog-next/release-host.py'],{encoding:'utf8',timeout:20000,
  input:JSON.stringify({binding,values})});
 assert.equal(result.status,0,result.stderr||result.stdout);assert.deepEqual(JSON.parse(result.stdout),expected);
});
