import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as speed from '../scripts/catalog-next/europe-model-search-speed-code-scope.mjs';
import {plan as oldPlan} from './helpers/europe-model-search-fixture.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const filename='.github/workflows/verify-china-photo-code.yml';
const source=await fs.readFile(root+filename,'utf8');
const start=source.indexOf('        id: photo_scope\n');assert(start>=0);
const body=/node --input-type=module <<'JS'\n([\s\S]*?)^          JS$/m.exec(source.slice(start))?.[1];assert(body);
const exact=speed.EUROPE_MODEL_SEARCH_SPEED_EXACT_SOURCE_PROOF,parent=speed.EUROPE_MODEL_SEARCH_SPEED_RETAINED_SERVING_PLAN;
const plan={...parent,...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,exact[key]])),
 runtimeFiles:[...speed.EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS],pricingToServingFiles:[...speed.EUROPE_MODEL_SEARCH_SPEED_PRICING_FILES],
 pricingToServingDiffSha256:speed.EUROPE_MODEL_SEARCH_SPEED_PRICING_DIFF};
function runSelector(value){
 // Execute the actual inline selector with only file IO replaced by in-memory
 // input/output. Its real exact profile and scope validators are unchanged.
 const run=body.split('\n').map(line=>line.replace(/^          /,'')).join('\n')
  .replace("import fs from 'node:fs';",`const lines=[];const fs={readFileSync:()=>${JSON.stringify(JSON.stringify(value))},appendFileSync:(_file,line)=>lines.push(line)};`)
  +'\nprocess.stdout.write(lines.join(""));';
 const result=spawnSync(process.execPath,['--preserve-symlinks','--input-type=module','-e',run],{cwd:root,encoding:'utf8',timeout:20000});
 return {...result,outputs:Object.fromEntries(result.stdout.trim().split('\n').filter(Boolean).map(line=>line.split('=')))};
}
function step(name){
 const at=source.indexOf('      - name: '+name+'\n');assert(at>=0,name);
 const end=source.indexOf('\n      - ',at+1);return {at,text:source.slice(at,end<0?undefined:end)};
}

test('actual CI selector keeps Europe fixtures on a673 and keeps scalar fixture bound only to old bd4',()=>{
 for(const [candidate,europe,scalar] of [[plan,'true','false'],[oldPlan,'true','true'],[parent,'false','false']]){
  const result=runSelector(candidate);assert.equal(result.status,0,result.stderr||result.stdout);
  assert.equal(result.outputs.scope,'catalog-europe-local-v1');
  assert.equal(result.outputs.europe_model_search_required,europe);
  assert.equal(result.outputs.japan_drive_scalar_count_required,scalar);
  for(const name of ['japan_shared_links_required','japan_drive_required','japan_drive_count_required','japan_drive_page_fill_required'])
   assert.equal(result.outputs[name],'true',name);
 }
 for(const delta of [{runtimeFiles:plan.runtimeFiles.slice(1)},{runtimeTree:'0'.repeat(40)},{retainedRuntime:oldPlan.runtimeSha}])
  assert.notEqual(runSelector({...plan,...delta}).status,0,'malformed exact profile cannot select checks');
});

test('required Europe steps remain before native gate; scalar step has its independent historical predicate',()=>{
 const gate=source.indexOf('      - name: Test the native runtime and every required check for its reviewed scope');assert(gate>=0);
 for(const [name,runners] of [
  ['Verify model family search with real filter controls',['catalog-model-text-search.mjs','model-search-controls.mjs']],
  ['Verify saved vehicle parameters through reload and another save',['prepared-saved-calculation.mjs']],
 ]){
  const value=step(name);assert(value.at<gate);assert.match(value.text,/if: steps\.photo_scope\.outputs\.europe_model_search_required == 'true'/);
  assert.match(value.text,/set -euo pipefail/);assert.doesNotMatch(value.text,/continue-on-error|\|\| true/);
  for(const runner of runners)assert(value.text.includes('node --import tsx tests/browser/'+runner));
 }
 const scalar=step('Verify Japan numeric drive count through API and hydrated controls');assert(scalar.at<gate);
 assert.match(scalar.text,/if: steps\.photo_scope\.outputs\.japan_drive_scalar_count_required == 'true'/);
 assert.match(scalar.text,/node --import tsx tests\/browser\/japan-drive-scalar-count\.mjs/);
 assert.doesNotMatch(scalar.text,/outputs\.europe_model_search_required|continue-on-error|\|\| true/);
 assert.equal(speed.EUROPE_MODEL_SEARCH_SPEED_CODE_PATHS.includes('tests/browser/japan-drive-scalar-count.mjs'),false);
 assert.equal(oldPlan.runtimeFiles.includes('tests/browser/japan-drive-scalar-count.mjs'),true);
});
