import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';
/** Offline integration of controller observers with the exact C2 public DTO.
 * Synthetic generations live only in a temporary directory. No production
 * endpoint, Docker daemon, provider or object storage is contacted. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-presentation-code-scope.mjs';
import {GEORGIA_UI_EXACT_SOURCE_PROOF,georgiaUiBindingReady} from '../scripts/catalog-next/georgia-ui-code-scope.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF,georgiaFilterBindingReady} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF,japanSharedLinksBindingReady} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,japanDriveBindingReady} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF,japanDriveCountBindingReady} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF,japanDrivePageFillBindingReady} from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';
import {checkedGeorgiaLiveSearch,georgiaLiveSourceId,georgiaLiveSavedRub,
 georgiaLiveDetailPriceMatches,georgiaLiveUnpricedDetailMatches} from '../scripts/catalog-next/georgia-local-live.mjs';
const runtimeRoot=path.resolve(process.argv[2]||''),controllerRoot=fileURLToPath(new URL('..',import.meta.url));
assert.equal(await fs.realpath(runtimeRoot),runtimeRoot);
const checkedIdentity=execFileSync('/usr/bin/git',['rev-parse','HEAD','HEAD^{tree}'],{cwd:runtimeRoot,encoding:'utf8'}).trim().split('\n');
const runtimeProof=[GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF,...(georgiaUiBindingReady()?[GEORGIA_UI_EXACT_SOURCE_PROOF]:[]),
 ...(georgiaFilterBindingReady()?[GEORGIA_FILTER_EXACT_SOURCE_PROOF]:[]),
 ...(japanSharedLinksBindingReady()?[JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF]:[]),
 ...(georgiaRecommendationsBindingReady()?[GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF]:[]),
 ...(japanDriveBindingReady()?[JAPAN_DRIVE_EXACT_SOURCE_PROOF]:[]),
 ...(japanDriveCountBindingReady()?[JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF]:[]),
 ...(japanDrivePageFillBindingReady()?[JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF]:[])]
 .find(proof=>proof.runtimeSha===checkedIdentity[0]);
assert(runtimeProof,'exact reviewed Georgia runtime required');
assert.deepEqual(checkedIdentity,[runtimeProof.runtimeSha,runtimeProof.runtimeTree]);
execFileSync('/usr/bin/git',['diff','--quiet','HEAD','--'],{cwd:runtimeRoot});
const runtimeFile=name=>pathToFileURL(path.join(runtimeRoot,name)).href,cleanups=[];
const previousRoot=process.env.CATALOG_GEORGIA_LOCAL_ROOT,previousDirectory=process.cwd(),previousFetch=globalThis.fetch;
let reader,storage,previousRead,mutableReads=0,networkRequests=0;
try{
 process.chdir(runtimeRoot);
 await import(runtimeFile('tests/helpers/server-only-hook.mjs'));
 const fixture=await import(runtimeFile('tests/helpers/georgia-local-reader-fixture.mjs'));
 reader=await import(runtimeFile('apps/web/lib/catalog/georgia-local-reader.ts'));
 const {publicOffer,resetCatalogReadCachesForTests}=await import(runtimeFile('apps/web/lib/catalog/storage.ts'));
 const {isSellerPricedOffer}=await import(runtimeFile('apps/web/lib/catalog/seller-price-contract.ts'));
 const {getJsonStorage}=await import(runtimeFile('apps/web/lib/data.ts'));
 cleanups.push(()=>resetCatalogReadCachesForTests());
 storage=getJsonStorage();previousRead=storage.readJson;
 storage.readJson=async()=>{mutableReads++;throw Error('georgia_live_runtime_mutable_read_forbidden');};
 globalThis.fetch=async()=>{networkRequests++;throw Error('georgia_live_runtime_network_forbidden');};
 const f=await fixture.writeGeorgiaFixtureGeneration({after:fn=>cleanups.push(fn)});
 await fixture.acceptGeorgiaFixture(f.root,f);process.env.CATALOG_GEORGIA_LOCAL_ROOT=f.root;
 const target={generationId:f.manifest.generationId,manifestSha256:f.manifestSha256},city='Красноярск';
 const result=await reader.searchLocalGeorgia({market:'georgia',city,page:1,pageSize:48,preparedCut:target.generationId},{clampPage:false});
 // This is the exact transformation in the frozen /api/catalog/georgia route,
 // including actual publicOffer and the JSON serialization boundary.
 const response=JSON.parse(JSON.stringify({ok:true,...result,items:result.items.map(publicOffer)}));
 checkedGeorgiaLiveSearch(response,target);
 assert.equal(response.items.length,38);assert.equal(response.total,38);
 const counts=Object.fromEntries(['autopapa_georgia_open','myauto_georgia_list'].map(source=>[source,{priced:0,unpriced:0}]));
 let sellerOnly=0,unknown=0;
 for(const row of response.items){
  assert(!Object.hasOwn(row,'sourceId'));assert(!Object.hasOwn(row,'operational'));assert(!JSON.stringify(row).includes('PRIVATE-'));
  const source=georgiaLiveSourceId(row);assert(source);const rub=georgiaLiveSavedRub(row);counts[source][rub===null?'unpriced':'priced']++;
  if(rub!==null){
   assert(georgiaLiveDetailPriceMatches(rub,String(rub),Math.round(rub).toLocaleString('ru-RU')+'₽'));
   assert(!georgiaLiveDetailPriceMatches(rub,String(rub),(Math.round(rub)+1).toLocaleString('ru-RU')+'₽'));
  }else if(isSellerPricedOffer(row)){
   sellerOnly++;assert(georgiaLiveUnpricedDetailMatches(row,String(row.sellerPriceRub),Math.round(row.sellerPriceRub).toLocaleString('ru-RU')+'₽','Цена продавца\nБез доставки\nи платежей'));
   assert(!georgiaLiveUnpricedDetailMatches(row,String(row.sellerPriceRub+1),Math.round(row.sellerPriceRub+1).toLocaleString('ru-RU')+'₽','Цена продавца\nБез доставки и платежей'));
  }else{
   unknown++;assert(georgiaLiveUnpricedDetailMatches(row,null,'Цена по запросу','Стоимость под ключ\nЦена по запросу'));
   assert(!georgiaLiveUnpricedDetailMatches(row,'1000000','1 000 000 ₽','Цена по запросу'));
  }
  assert.equal(georgiaLiveSourceId({...row,sourceId:source}),source);
  assert.equal(georgiaLiveSourceId({...row,sourceId:'foreign'}),null);
  assert.equal(georgiaLiveSourceId({...row,sourceOfferId:row.sourceOfferId+'0'}),null);
 }
 assert(Object.values(counts).every(value=>value.priced>0&&value.unpriced>0));assert(sellerOnly>0&&unknown>0);
 const python=String.raw`
import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
d=json.load(sys.stdin)
for row in d['items']:
 h.checked_georgia_public_row(row,d['target'])
 for changed in ({**row,'sourceId':'foreign'},{**row,'sourceOfferId':row['sourceOfferId']+'0'}):
  try:h.checked_georgia_public_row(changed,d['target'])
  except h.ReleaseError:pass
  else:raise AssertionError('mismatched public identity admitted')
print(len(d['items']))
`;
 const pythonRows=Number(execFileSync('python3',['-I','-B','-c',python,path.join(controllerRoot,'scripts/catalog-next/release-host.py')],
  {input:JSON.stringify({items:response.items,target}),encoding:'utf8',timeout:30000}));
 assert.equal(pythonRows,response.items.length);assert.equal(mutableReads,0);assert.equal(networkRequests,0);
 const report={version:1,kind:'georgia-live-runtime-projection-v1',mode:'synthetic-offline-runtime-fixture',
  runtimeSha:runtimeProof.runtimeSha,runtimeTree:runtimeProof.runtimeTree,
  passed:true,rows:response.items.length,providers:counts,sellerOnly,unknown,actualPublicOffer:true,jsonBoundary:true,
  pythonAdmissionRows:pythonRows,mutableReads,networkRequests};
 if(process.env.GEORGIA_LIVE_RUNTIME_REPORT)await fs.writeFile(process.env.GEORGIA_LIVE_RUNTIME_REPORT,JSON.stringify(report)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify(report));
}finally{
 await reader?.resetLocalGeorgiaReaderForTests();
 if(storage)storage.readJson=previousRead;globalThis.fetch=previousFetch;
 if(previousRoot===undefined)delete process.env.CATALOG_GEORGIA_LOCAL_ROOT;else process.env.CATALOG_GEORGIA_LOCAL_ROOT=previousRoot;
 for(const cleanup of cleanups.reverse())await cleanup();process.chdir(previousDirectory);
}
