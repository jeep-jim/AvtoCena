// Synthetic validator inputs only; Chrome is executed by both required workflows.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {catalogBrandModelFixtureProofPassed,catalogBrandModelRailReportPassed,catalogBrandModelPickerStdoutPassed,readCatalogBrandModelFixtures}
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

test('image fixture proof binds exact native source, rail report and both Rio screenshots',()=>{
 const good=fixtureProof();assert.equal(catalogBrandModelFixtureProofPassed(good,plan),true);
 const bad=[{passed:false},{runtimeSha:retained.runtimeSha},{runtimeTree:'0'.repeat(40)},{reviewedManifestSha256:'0'.repeat(64)},
  {railCases:19},{modelViewports:[1440]},{railReportSha256:'0'.repeat(64)},{modelSuggestionsStdoutSha256:null},
  {sourceHashes:{...good.sourceHashes,'scripts/catalog-next/korea-query-semantics.mjs':'0'.repeat(64)}},
  {modelScreenshots:good.modelScreenshots.slice(1)},{modelScreenshots:good.modelScreenshots.toReversed()},
  {modelScreenshots:good.modelScreenshots.map(row=>({...row,bytes:0}))},{buildOnly:true}].map(delta=>({...good,...delta}));
 assert(bad.every(value=>!catalogBrandModelFixtureProofPassed(value,plan)));
 assert.equal(catalogBrandModelFixtureProofPassed(good,retained),false);
});

test('picker stdout needs both exact Rio journeys and the final whole-script completion marker',()=>{
 const rows=[390,1440].map(width=>({width,koreaRioPrideDiscovery:true,exactRioSelected:true,russianTextPreserved:true,
  inventoryRequests:2,supplierAttempts:0}));
 const marker='inventory-only models, pickup models, error retry and request deadline passed';
 const encode=(values,suffix=marker)=>Buffer.from(values.map(row=>JSON.stringify(row)).join('\n')+'\n'+suffix+'\n');
 assert.equal(catalogBrandModelPickerStdoutPassed(encode(rows)),true);
 for(const raw of [encode(rows,''),encode(rows.slice(1)),encode([...rows,rows[0]]),encode(rows.toReversed()),
  encode(rows.map(row=>({...row,inventoryRequests:3}))),encode(rows.map(row=>({...row,supplierAttempts:1}))),
  encode(rows.map(row=>({...row,exactRioSelected:false}))),encode(rows.map(row=>({...row,russianTextPreserved:false}))),
  encode(rows,marker+'\nfailed'),Buffer.concat([encode(rows),Buffer.from([255])]),Buffer.from('\0'+encode(rows))])
  assert.equal(catalogBrandModelPickerStdoutPassed(raw),false);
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
