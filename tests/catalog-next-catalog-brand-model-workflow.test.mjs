import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {plan,retained} from './helpers/catalog-brand-model-fixture.mjs';
import {plan as historical} from './helpers/europe-model-search-fixture.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const workflows=Object.fromEntries(await Promise.all(['verify-china-photo-code.yml','catalog-next-china-photo-release.yml']
 .map(async name=>[name,await fs.readFile(root+'.github/workflows/'+name,'utf8')])));
function selector(source,value,id='photo_scope'){
 const start=source.indexOf('        id: '+id+'\n');assert(start>=0);
 const body=/node --input-type=module <<'JS'\n([\s\S]*?)^          JS$/m.exec(source.slice(start))?.[1];assert(body);
 const run=body.split('\n').map(line=>line.replace(/^          /,'')).join('\n')
  .replace("import fs from 'node:fs';",`const lines=[];const fs={readFileSync:()=>${JSON.stringify(JSON.stringify(value))},appendFileSync:(_file,line)=>lines.push(line)};`)
  +'\nprocess.stdout.write(lines.join(""));';
 const result=spawnSync(process.execPath,['--preserve-symlinks','--input-type=module','-e',run],{cwd:root,encoding:'utf8',timeout:20000});
 return {...result,outputs:Object.fromEntries(result.stdout.trim().split('\n').filter(Boolean).map(line=>line.split('=')))};
}
function step(source,name){const at=source.indexOf('      - name: '+name+'\n');assert(at>=0,name);
 const end=source.indexOf('\n      - ',at+1);return {at,text:source.slice(at,end<0?undefined:end)};}

test('both actual workflow selectors add the exact child to preservation gates and retain historical scalar selection',()=>{
 for(const candidate of [plan,retained,historical]){
  const outputs=Object.values(workflows).map(source=>{const result=selector(source,candidate);
   assert.equal(result.status,0,result.stderr||result.stdout);return result.outputs;});assert.deepEqual(outputs[0],outputs[1]);
  assert.equal(outputs[0].catalog_brand_model_required,String(candidate===plan));
  assert.equal(outputs[0].catalog_recovery_required,String(candidate!==historical));
  assert.equal(outputs[0].europe_model_search_required,'true');
  assert.equal(outputs[0].japan_drive_scalar_count_required,String(candidate===historical));
  for(const key of ['japan_shared_links_required','japan_drive_required','japan_drive_count_required','japan_drive_page_fill_required'])
   assert.equal(outputs[0][key],'true',key);
 }
 for(const source of Object.values(workflows))for(const delta of [{runtimeFiles:plan.runtimeFiles.slice(1)},{runtimeTree:'0'.repeat(40)},
  {retainedRuntime:historical.runtimeSha},{runtimeDiffSha256:'0'.repeat(64)},{countAcceptance:null}])
  assert.notEqual(selector(source,{...plan,...delta}).status,0,'invalid child cannot skip required gates');
 const fast=workflows['verify-china-photo-code.yml'];
 assert.equal(selector(fast,plan,'recovery_scope').outputs.catalog_recovery_required,'true');
 assert.equal(selector(fast,retained,'recovery_scope').outputs.catalog_recovery_required,'true');
 assert.equal(selector(fast,historical,'recovery_scope').outputs.catalog_recovery_required,'false');
 assert.notEqual(selector(fast,{...plan,runtimeFiles:[]},'recovery_scope').status,0);
});

test('both workflows execute exact native rail and Rio Chrome fixtures, bind artifacts and fail before image/host',()=>{
 for(const [filename,source] of Object.entries(workflows)){
  const value=step(source,'Verify brand rail and Korea model discovery with real Chrome controls');
  const gate=source.indexOf(filename.startsWith('verify-')?'      - name: Test the native runtime and every required check for its reviewed scope'
   :'      - name: Build the verified source and check its image roundtrip');assert(gate>value.at);
  assert.match(value.text,/if: steps\.photo_scope\.outputs\.catalog_brand_model_required == 'true'/);
  assert.match(value.text,/set -euo pipefail/);assert.doesNotMatch(value.text,/continue-on-error|\|\| true|BUILD_ONLY/);
  for(const expected of ['china-serving-runtime-$BRAND_MODEL_SHA','node --import tsx tests/browser/catalog-brand-rail.mjs',
   'node --import tsx tests/browser/model-suggestions.mjs | tee artifacts/catalog-brand-model/model-suggestions.stdout',
   'readCatalogBrandModelFixtures','catalog-brand-model-fixtures.json'])assert(value.text.includes(expected),expected);
  const upload=step(source,'Preserve exact brand rail and Korea model browser evidence').text;
  for(const expected of ['if-no-files-found: error','catalog-brand-model-fixtures.json','artifacts/catalog-brand-rail/results.json',
   'artifacts/catalog-brand-model/model-suggestions.stdout','artifacts/model-suggestions/*.png'])assert(upload.includes(expected),expected);
  assert(source.includes('python3 -I -B tests/catalog-next-catalog-brand-model-host.test.py'));
 }
});

test('daily and image paths require the new browser proof before host use and reject it for every historical profile',async()=>{
 const daily=await fs.readFile(root+'scripts/catalog-next/daily-release.mjs','utf8');
 const start=daily.indexOf('await verifyRuntime();'),read=daily.indexOf('await readCatalogBrandModelFixtures',start);
 assert(start>=0&&read>start&&read<daily.indexOf('await use.health(prior.current.runtimeSha)',start));
 assert(daily.includes('catalogBrandModelFixtureProofPassed(imageReceipt.catalogBrandModelFixtures,servingPlan)'));
 assert.match(daily,/else need\(!Object\.hasOwn\(imageReceipt,'catalogBrandModelFixtures'\)/);
 const image=await fs.readFile(root+'scripts/catalog-next/build-release-image.mjs','utf8');
 assert(image.includes('readCatalogBrandModelFixtures({runtimeRoot,plan})'));
 assert(image.includes('catalogBrandModelFixtures'));
});
