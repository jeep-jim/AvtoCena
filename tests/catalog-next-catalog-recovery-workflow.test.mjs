import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as speed from '../scripts/catalog-next/europe-model-search-speed-code-scope.mjs';
import {plan as oldPlan} from './helpers/europe-model-search-fixture.mjs';
import {plan} from './helpers/catalog-recovery-fixture.mjs';
import {plan as parent} from './helpers/japan-drive-page-fill-europe-fixture.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const workflows=Object.fromEntries(await Promise.all(['verify-china-photo-code.yml','catalog-next-china-photo-release.yml']
 .map(async name=>[name,await fs.readFile(root+'.github/workflows/'+name,'utf8')])));
const speedExact=speed.EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF;
const speedPlan={...parent,...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,speedExact[key]])),
 runtimeFiles:[...speed.EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS],pricingToServingFiles:[...speed.EUROPE_MODEL_SEARCH_SPEED_PRICING_FILES],
 pricingToServingDiffSha256:speed.EUROPE_MODEL_SEARCH_SPEED_PRICING_DIFF};
function runSelector(source,value,stepId='photo_scope'){
 const start=source.indexOf('        id: '+stepId+'\n');assert(start>=0);
 const body=/node --input-type=module <<'JS'\n([\s\S]*?)^          JS$/m.exec(source.slice(start))?.[1];assert(body);
 // Actual workflow selector; only local plan IO and output capture are replaced.
 // Exact native profile/scope validators are not stubbed.
 const run=body.split('\n').map(line=>line.replace(/^          /,'')).join('\n')
  .replace("import fs from 'node:fs';",`const lines=[];const fs={readFileSync:()=>${JSON.stringify(JSON.stringify(value))},appendFileSync:(_file,line)=>lines.push(line)};`)
  +'\nprocess.stdout.write(lines.join(""));';
 const result=spawnSync(process.execPath,['--preserve-symlinks','--input-type=module','-e',run],{cwd:root,encoding:'utf8',timeout:20000});
 return {...result,outputs:Object.fromEntries(result.stdout.trim().split('\n').filter(Boolean).map(line=>line.split('=')))};
}
function step(source,name){
 const at=source.indexOf('      - name: '+name+'\n');assert(at>=0,name);
 const end=source.indexOf('\n      - ',at+1);return {at,text:source.slice(at,end<0?undefined:end)};
}

test('required CI and release execute the same source-bound catalog recovery selector',()=>{
 for(const candidate of [plan,speedPlan,oldPlan,parent]){
  const selected=Object.entries(workflows).map(([name,source])=>{
   const result=runSelector(source,candidate);assert.equal(result.status,0,name+': '+(result.stderr||result.stdout));return result.outputs;
  });
  assert.deepEqual(selected[0],selected[1]);
  assert.equal(selected[0].scope,'catalog-europe-local-v1');
  assert.equal(selected[0].catalog_recovery_required,String(candidate===plan));
  assert.equal(selected[0].europe_model_search_required,String(candidate!==parent));
  for(const key of ['japan_shared_links_required','japan_drive_required','japan_drive_count_required','japan_drive_page_fill_required'])
   assert.equal(selected[0][key],'true',key);
  assert.equal(selected[0].japan_drive_scalar_count_required,String(candidate===oldPlan));
 }
 for(const source of Object.values(workflows))for(const delta of [{runtimeFiles:plan.runtimeFiles.slice(1)},{runtimeTree:'0'.repeat(40)},
  {retainedRuntime:oldPlan.runtimeSha},{retainedRuntime:speedPlan.runtimeSha}])
  assert.notEqual(runSelector(source,{...plan,...delta}).status,0,'foreign/malformed native source cannot select checks');
});

test('both workflows run saved reload, Europe controls and sanctions help before the native image gate',()=>{
 for(const [filename,source] of Object.entries(workflows)){
  const gate=source.indexOf(filename.startsWith('verify-')
   ?'      - name: Test the native runtime and every required check for its reviewed scope'
   :'      - name: Build the verified source and check its image roundtrip');assert(gate>=0,filename);
  for(const [name,key,runners] of [
   ['Verify model family search with real filter controls','europe_model_search_required',['catalog-model-text-search.mjs','model-search-controls.mjs']],
   ['Verify saved vehicle parameters through reload and another save','europe_model_search_required',['prepared-saved-calculation.mjs']],
   ['Verify Japan sanctioned filter and shared help with real controls','catalog_recovery_required',['japan-sanctions-filter.mjs']],
  ]){
   const value=step(source,name);assert(value.at<gate,filename+' '+name);
   assert(value.text.includes("if: steps.photo_scope.outputs."+key+" == 'true'"));
   assert.match(value.text,/set -euo pipefail/);assert.doesNotMatch(value.text,/continue-on-error|\|\| true/);
   for(const runner of runners)assert(value.text.includes('node --import tsx tests/browser/'+runner));
  }
  assert(source.includes('/artifacts/japan-sanctions-filter/results.json'));
  assert(source.includes('/artifacts/japan-sanctions-filter/*.png'));
  const scalar=step(source,'Verify Japan numeric drive count through API and hydrated controls');assert(scalar.at<gate);
  assert.match(scalar.text,/if: steps\.photo_scope\.outputs\.japan_drive_scalar_count_required == 'true'/);
  assert.doesNotMatch(scalar.text,/continue-on-error|\|\| true/);
 }
});

test('parallel sanctions feedback runs only the exact recovery source and cannot replace the full required job',()=>{
 const source=workflows['verify-china-photo-code.yml'];
 const begin=source.indexOf('\n  sanctions_fixture:\n'),fullBegin=source.indexOf('\n  verify:\n');assert(fullBegin>=0&&begin>fullBegin);
 const focused=source.slice(begin),full=source.slice(fullBegin,begin);
 assert.doesNotMatch(focused,/secrets\.|environment:|--run|code-entry|continue-on-error|\|\| true/);
 assert.doesNotMatch(full,/needs:\s*sanctions_fixture/);
 assert.match(full,/node --import tsx --import \.\/tests\/helpers\/offline-fetch\.mjs --test tests\/catalog-next-\*\.test\.mjs/);
 assert(focused.includes('actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683'));
 assert(focused.includes('actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020'));
 assert(focused.includes("assert.equal(git(['rev-parse','HEAD^{tree}']),process.env.RECOVERY_RUNTIME_TREE)"));
 assert(focused.includes('node --import tsx tests/browser/japan-sanctions-filter.mjs'));
 const europeFast=step(focused,'Verify Europe saved detail navigation independently of the full gate');
 assert(europeFast.text.includes("if: steps.recovery_scope.outputs.catalog_recovery_required == 'true'"));
 assert(europeFast.text.includes('node tests/catalog-next-europe-live-browser.check.mjs "$GITHUB_WORKSPACE/catalog-recovery-native"'));
 assert(focused.includes('${{ runner.temp }}/europe-live-fast-regression.json'));
 assert(full.includes('Verify EUROPE live navigation request budgets with real browser'));
 for(const candidate of [plan,speedPlan,oldPlan,parent]){
  const result=runSelector(source,candidate,'recovery_scope');assert.equal(result.status,0,result.stderr||result.stdout);
  assert.equal(result.outputs.catalog_recovery_required,String(candidate===plan));
  if(candidate===plan)assert.deepEqual(result.outputs,{catalog_recovery_required:'true',runtime_sha:plan.runtimeSha,runtime_tree:plan.runtimeTree});
  else assert.deepEqual(result.outputs,{catalog_recovery_required:'false'});
 }
 assert.notEqual(runSelector(source,{...plan,runtimeFiles:[]},'recovery_scope').status,0);
});
