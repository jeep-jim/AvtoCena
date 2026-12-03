import {catalogFilterControlsUiPlan} from './helpers/catalog-filter-controls-ui-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {japanDetailFilterStabilityPlan} from './helpers/japan-detail-filter-stability-fixture.mjs';
import {japanChassisPublicDtoPlan} from './helpers/japan-chassis-public-dto-fixture.mjs';
import {JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES} from '../scripts/catalog-next/japan-detail-filter-stability-code-scope.mjs';
import {JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES} from '../scripts/catalog-next/japan-chassis-public-dto-code-scope.mjs';

// Execute the actual selector with synthetic file identities. It cannot spawn a
// native test runner, build, fetch, or contact the host. Existing checkout tests
// separately exercise real Git identity, tracked files and byte restoration.
const harness=String.raw`
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import vm from 'node:vm';
const entry=process.argv[1],input=JSON.parse(readFileSync(0,'utf8')),raw=readFileSync(entry,'utf8');
const forbidden=()=>assert.fail('external capability forbidden');
const context=vm.createContext({process:{argv:['/synthetic/node','/synthetic/test.mjs'],env:{}},Buffer,URL,console});
const module=new vm.SourceTextModule(raw,{context,identifier:pathToFileURL(entry).href,
  initializeImportMeta:meta=>{meta.url=pathToFileURL(entry).href;},importModuleDynamically:forbidden});
const tracked=new Set([...raw.matchAll(/['"](tests\/[^'"\n]+\.test\.(?:mjs|ts))['"]/g)].map(match=>match[1]));
const mocks={};let missing=null,verifyCalls=0,testCalls=0;
for(const specifier of module.dependencySpecifiers){
  if(specifier==='node:fs/promises')mocks[specifier]={default:{realpath:async value=>value,
    lstat:async()=>({isFile:()=>true,isSymbolicLink:()=>false,nlink:1})}};
  else if(specifier==='node:path')mocks[specifier]={default:path};
  else if(specifier==='node:url')mocks[specifier]={fileURLToPath};
  else if(specifier==='node:child_process')mocks[specifier]={execFileSync:(command,args)=>{
    assert.equal(command,'/usr/bin/git');assert.deepEqual(Array.from(args),['--no-optional-locks','ls-tree','-r','--name-only','-z','HEAD','--','tests']);
    return Buffer.from([...tracked].filter(name=>name!==missing).join('\0')+'\0');
  }};
  else {
    const exports=await import(new URL(specifier,pathToFileURL(entry)));
    for(const value of Object.values(exports))if(Array.isArray(value))for(const row of value){
      const name=typeof row==='string'?row:row?.path;
      if(typeof name==='string'&&/^tests\/.+\.test\.(?:ts|mjs)$/.test(name))tracked.add(name);
    }
    mocks[specifier]=specifier==='./check-runtime-tests.mjs'?{...exports,
      verifyRuntimeTestsCheckout:()=>{verifyCalls++;},checkChinaRuntimeTests:forbidden,runNativeTests:forbidden}:exports;
  }
}
tracked.add('tests/ajes-synthetic-retained.test.ts');
await module.link(async specifier=>{
  const exports=mocks[specifier];assert(exports,'unmocked capability');
  return new vm.SyntheticModule(Object.keys(exports),function(){
    for(const [name,value]of Object.entries(exports))this.setExport(name,value);
  },{context});
});
await module.evaluate();
const results=[];
for(const operation of input){
  missing=operation.missing??null;verifyCalls=0;testCalls=0;
  try{
    const result=await module.namespace.checkPhotoRuntimeTests({runtimeRoot:'/synthetic/runtime',plan:operation.plan,
      patchPath:'/must-not-read',runTests:async()=>{testCalls++;return operation.exit??0;}});
    results.push({passed:true,files:result.testFiles,patch:result.compatibilityPatchApplied,verifyCalls,testCalls});
  }catch(error){results.push({passed:false,error:error.message,verifyCalls,testCalls});}
}
process.stdout.write(JSON.stringify(results));
`;
function run(input){
  const entry=fileURLToPath(new URL('../scripts/catalog-next/check-photo-runtime-tests.mjs',import.meta.url));
  const result=spawnSync(process.execPath,['--experimental-vm-modules','--input-type=module','-e',harness,entry],
    {input:JSON.stringify(input),encoding:'utf8',timeout:15000,maxBuffer:1024*1024});
  assert.equal(result.status,0,result.stderr);return JSON.parse(result.stdout);
}
const unitPaths=rows=>rows.filter(row=>row.afterSha256!==null&&/^tests\/[^/]+\.test\.(?:ts|mjs)$/.test(row.path)).map(row=>row.path);

test('detail/filter native runtime selector retains all accepted public DTO tests and requires every narrow successor regression',()=>{
  const previous=japanChassisPublicDtoPlan(),next=japanDetailFilterStabilityPlan();
  const [old,current]=run([{plan:previous},{plan:next}]);
  assert.equal(old.passed,true);assert.equal(current.passed,true);
  assert.equal(current.patch,false);assert.equal(current.verifyCalls,2);assert.equal(current.testCalls,1);
  for(const name of old.files)assert(current.files.includes(name),'lost predecessor test '+name);
  for(const name of [...unitPaths(JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES),...unitPaths(JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES)])
    assert(current.files.includes(name),'missing reviewed regression '+name);
  assert(current.files.includes('tests/japan-chassis-parser.test.ts'));
  assert(current.files.includes('tests/japan-chassis-route-integration.test.ts'));
  assert(current.files.includes('tests/japan-chassis-corpus.test.ts'));
  assert(current.files.includes('tests/japan-observed-chassis.test.ts'));
  assert(current.files.includes('tests/ajes-empty-detail-validation.test.ts'));
  assert(current.files.includes('tests/offer-url-ajes-identity.test.ts'));
});

test('detail/filter selector fails closed before any runner when a prior or new mandatory test is absent and retains nonzero-exit rejection',()=>{
  const plan=japanDetailFilterStabilityPlan();
  const required=[...new Set([...unitPaths(JAPAN_CHASSIS_PUBLIC_DTO_REVIEWED_FILES),...unitPaths(JAPAN_DETAIL_FILTER_STABILITY_REVIEWED_FILES)])];
  const results=run([...required.map(missing=>({plan,missing})),{plan,exit:1}]);
  for(const [index,result]of results.slice(0,-1).entries()){
    assert.equal(result.passed,false,required[index]);assert.equal(result.error,'china_photo_runtime_tests_test_missing');
    assert.equal(result.verifyCalls,1);assert.equal(result.testCalls,0);
  }
  assert.deepEqual(results.at(-1),{passed:false,error:'china_photo_runtime_tests_failed',verifyCalls:2,testCalls:1});
});


test('UI successor retains the exact complete7362 unit selection, with no compatibility patch or runner override',()=>{
  const [previous,next,failed]=run([{plan:japanDetailFilterStabilityPlan()},
    {plan:catalogFilterControlsUiPlan()},{plan:catalogFilterControlsUiPlan(),exit:1}]);
  assert.equal(previous.passed,true);assert.equal(next.passed,true);
  assert.deepEqual(next.files,previous.files);
  assert.equal(next.patch,false);assert.equal(next.verifyCalls,2);assert.equal(next.testCalls,1);
  assert.deepEqual(failed,{passed:false,error:'china_photo_runtime_tests_failed',verifyCalls:2,testCalls:1});
});
