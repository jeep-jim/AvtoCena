// Synthetic validator inputs only; Chrome is executed by both required workflows.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {catalogBrandModelFixtureProofPassed,catalogBrandModelRailReportPassed,readCatalogBrandModelFixtures}
 from '../scripts/catalog-next/catalog-brand-model-code-browser.mjs';
import {CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES} from '../scripts/catalog-next/catalog-brand-model-code-scope.mjs';
import {plan,retained,railReport,fixtureProof} from './helpers/catalog-brand-model-fixture.mjs';

test('only actual Chrome completion for both viewports and every rail input case satisfies the rail guard',()=>{
 const good=railReport();assert.equal(catalogBrandModelRailReportPassed(good,plan),true);
 const bad=[{buildOnly:true},{passed:false},{sourceSha:retained.runtimeSha},{cases:[]},{cases:good.cases.slice(1)},
  {pageErrors:['error']},{externalRequests:['https://example.invalid']},{failure:'crashed'},{deadlineExceeded:true},
  {sourceHashes:{...good.sourceHashes,'apps/web/components/catalog/BrandLogoRail.tsx':'0'.repeat(64)}}]
  .map(delta=>({...good,...delta}));
 for(let index=0;index<good.cases.length;index++)for(const [key,value] of Object.entries(good.cases[index]))if(value===true){
  const changed=structuredClone(good);changed.cases[index][key]=false;bad.push(changed);
 }
 assert(bad.every(value=>!catalogBrandModelRailReportPassed(value,plan)));
 assert.equal(catalogBrandModelRailReportPassed(good,retained),false);
});

test('rail fixture proof binds exact native source, report and both viewports without unrelated evidence',()=>{
 const good=fixtureProof();assert.equal(catalogBrandModelFixtureProofPassed(good,plan),true);
 assert.equal(Object.keys(good.sourceHashes).length,8);
 const bad=[{passed:false},{runtimeSha:retained.runtimeSha},{runtimeTree:'0'.repeat(40)},{reviewedManifestSha256:'0'.repeat(64)},
  {railCases:19},{railViewports:[1440]},{railViewports:[1440,390]},{railReportSha256:'0'.repeat(64)},{railReportSha256:null},
  {sourceHashes:Object.fromEntries(Object.entries(good.sourceHashes).slice(1))},
  {sourceHashes:{...good.sourceHashes,'apps/web/components/catalog/BrandLogoRail.tsx':'0'.repeat(64)}},
  {sourceHashes:{...good.sourceHashes,'scripts/catalog-next/korea-query-semantics.mjs':'0'.repeat(64)}},
  {modelViewports:[390,1440]},{modelSuggestionsStdoutSha256:'1'.repeat(64)},
  {modelScreenshots:[]},{buildOnly:true}].map(delta=>({...good,...delta}));
 assert(bad.every(value=>!catalogBrandModelFixtureProofPassed(value,plan)));
 assert.equal(catalogBrandModelFixtureProofPassed(good,retained),false);
});

test('artifact reader rejects foreign source bytes and symlinks before accepting any supplied report',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'brand-model-artifact-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const first=Object.keys(CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES)[0],file=path.join(root,first);
 await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,'foreign source');
 await assert.rejects(()=>readCatalogBrandModelFixtures({runtimeRoot:root,plan}),/browser_source_hash/);
 await fs.rename(file,file+'.target');await fs.symlink(file+'.target',file);
 await assert.rejects(()=>readCatalogBrandModelFixtures({runtimeRoot:root,plan}),/browser_file/);
 await assert.rejects(()=>readCatalogBrandModelFixtures({runtimeRoot:root,plan:retained}),/browser_scope/);
});
