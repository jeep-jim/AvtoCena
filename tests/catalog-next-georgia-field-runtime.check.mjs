import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF,japanSharedLinksBindingReady} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,japanDriveBindingReady} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF,japanDriveCountBindingReady} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF,japanDrivePageFillBindingReady} from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';
// This explicit post-checkout integration check is deliberately not a *.test.mjs:
// the controller test job runs before the pinned application checkout exists.
// Missing or changed C7 sources are an error, never a skipped success.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {build} from 'esbuild';
import {setup,id,cities,runtimeSha as pricingRuntimeSha} from './helpers/georgia-field-runtime-fixture.mjs';
import {buildGeorgiaFieldGeneration,georgiaFieldGenerationProof} from '../scripts/catalog-next/georgia-field-generation.mjs';
import {savePrivateParserGeneration,restorePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';

const execute=promisify(execFile),repoRoot=fileURLToPath(new URL('../',import.meta.url));
const RUNTIME='4acf5fe2613fc5ed7142a066c4041e8e80c7cc1e',TREE='3c558ea3159ca98b44065974b231da5823186573';
const PARENT='6e493dd3c8ddf86dc44904391ca69cd9454d39c5';
const READER_SHA='77a05b416ac0e07ce21a93f47d31bd5acb192e47c80b13a7b29b08fbaf2c43f1';
const SERVING=['GENERATION.json','details.sqlite','query.sqlite','FILTER_SEMANTICS.json',
  'FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson','SOURCE.json'];
const FIELDS=['mileageKm','bodyType','transmission','drive','powerHp'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const clone=value=>JSON.parse(JSON.stringify(value));
const ids=rows=>rows.map(row=>row.id).sort();
const reference=built=>({generationId:built.manifest.generationId,manifestSha256:built.manifestSha256});
const cleanups=[];let runtime,api,oldFetch,originalStorageMethods;
const oldEnvironment=new Map();
const environment=(key,value)=>{oldEnvironment.set(key,process.env[key]);process.env[key]=value;};
const report={version:1,kind:'georgia-field-c7-runtime-roundtrip-v1',passed:false,
  syntheticFixture:true,privateTransport:'in_memory_fixture',sourceTransport:'synthetic_capture_responses',
  liveObservation:false,publicationAuthority:false,runtimeSha:RUNTIME,runtimeTree:TREE,
  pricingRuntimeSha,networkCalls:0,mutableCatalogCalls:0,privateReads:0,privateWrites:0,privacyChecks:0,checks:{}};

async function exactRuntime(directory){
  assert.equal(typeof directory,'string','an explicit pinned C7 runtime directory is required');
  assert.ok(path.isAbsolute(directory));assert.equal(await fs.realpath(directory),directory);
  const git=async args=>(await execute('git',['-C',directory,...args],{maxBuffer:1024*1024})).stdout.trim();
  const head=await git(['rev-parse','HEAD']),japan=JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF;
  const successor=japanSharedLinksBindingReady()&&head===japan.runtimeSha&&japan.retainedRuntime===RUNTIME;
  const recommendations=GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,drive=JAPAN_DRIVE_EXACT_SOURCE_PROOF;
  const recommendationChain=georgiaRecommendationsBindingReady()&&recommendations.retainedRuntime===japan.runtimeSha
    &&japanSharedLinksBindingReady()&&japan.retainedRuntime===RUNTIME;
  const recommendationSuccessor=recommendationChain&&head===recommendations.runtimeSha;
  const driveSuccessor=recommendationChain&&japanDriveBindingReady()&&head===drive.runtimeSha
    &&drive.retainedRuntime===recommendations.runtimeSha;
  const count=JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF;
  const countSuccessor=recommendationChain&&japanDriveBindingReady()&&drive.retainedRuntime===recommendations.runtimeSha
    &&japanDriveCountBindingReady()&&head===count.runtimeSha&&count.retainedRuntime===drive.runtimeSha;
  const pageFill=JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF;
  const pageFillSuccessor=recommendationChain&&japanDriveBindingReady()&&drive.retainedRuntime===recommendations.runtimeSha
    &&japanDriveCountBindingReady()&&count.retainedRuntime===drive.runtimeSha
    &&japanDrivePageFillBindingReady()&&head===pageFill.runtimeSha&&pageFill.retainedRuntime===count.runtimeSha;
  const revision=pageFillSuccessor?pageFill.runtimeSha:countSuccessor?count.runtimeSha:driveSuccessor?drive.runtimeSha:recommendationSuccessor?recommendations.runtimeSha:successor?japan.runtimeSha:RUNTIME,
    tree=pageFillSuccessor?pageFill.runtimeTree:countSuccessor?count.runtimeTree:driveSuccessor?drive.runtimeTree:recommendationSuccessor?recommendations.runtimeTree:successor?japan.runtimeTree:TREE,
    parent=pageFillSuccessor?count.runtimeSha:countSuccessor?drive.runtimeSha:driveSuccessor?recommendations.runtimeSha:recommendationSuccessor?japan.runtimeSha:successor?RUNTIME:PARENT;
  assert.equal(await git(['rev-parse',revision+'^{tree}']),tree);
  assert.equal(await git(['show','-s','--format=%P',revision]),parent);
  report.runtimeSha=revision;report.runtimeTree=tree;
  if(successor)report.retainedRuntimeSha=RUNTIME;
  if(recommendationSuccessor)report.retainedRuntimeSha=japan.runtimeSha;
  if(driveSuccessor)report.retainedRuntimeSha=recommendations.runtimeSha;
  if(countSuccessor)report.retainedRuntimeSha=drive.runtimeSha;
  if(pageFillSuccessor)report.retainedRuntimeSha=count.runtimeSha;
  // Local preparation may have C6 HEAD with exactly C7's two reviewed files.
  // All relevant tracked source bytes, not just the HEAD label, must equal C7.
  await git(['diff','--quiet','--no-ext-diff',revision,'--','apps','packages','scripts','tests','package.json','package-lock.json']);
  assert.equal(hash(await fs.readFile(path.join(directory,'apps/web/lib/catalog/georgia-local-reader.ts'))),READER_SHA);
  return {head,tree,sourceBytesMatch:true,readerSha256:READER_SHA};
}

function privateTransport(){
  const objects=new Map(),scope=parserMarketScope('georgia');
  return {objects,market:'georgia',
    async assertPrivateBucket(){report.privacyChecks++;return {verified:true};},
    async read(key){scope.key(key);report.privateReads++;const data=objects.get(key);
      return data?{found:true,data:Buffer.from(data),etag:'"'+hash(data)+'"'}:{found:false};},
    async write(key,bytes,condition){scope.immutable(key);assert.deepEqual(condition,{ifNoneMatch:'*'});
      assert.equal(objects.has(key),false,'fixture storage accepts only immutable creates');
      assert.ok(Buffer.isBuffer(bytes));objects.set(key,Buffer.from(bytes));report.privateWrites++;
      return {etag:'"'+hash(bytes)+'"'};},
  };
}
async function saveAndRestore(built,owner,storage,outputDirectory){
  const capability=createPrivateParserGenerationStorage({market:'georgia',owner,storage});
  const files=built.files??Object.fromEntries((await fs.readdir(built.directory)).map(name=>[name,path.join(built.directory,name)]));
  const saved=await savePrivateParserGeneration({market:'georgia',owner,storage:capability,files,
    binding:{market:'georgia',generationId:built.manifest.generationId,runtimeSha:pricingRuntimeSha,
      sourceDescriptorSha256:built.manifest.files.source.sha256,generationManifestSha256:built.manifestSha256},
    assertAuthority:async()=>true});
  const restored=await restorePrivateParserGeneration({market:'georgia',owner,storage:capability,
    expectedReceiptSha256:saved.receiptSha256,outputDirectory,names:Object.keys(files)});
  assert.deepEqual(restored.receipt,saved.receipt);
  for(const descriptor of saved.receipt.files){
    const bytes=await fs.readFile(restored.paths[descriptor.name]);
    assert.equal(bytes.length,descriptor.bytes);assert.equal(hash(bytes),descriptor.sha256);
    assert.deepEqual(bytes,await fs.readFile(files[descriptor.name]));
  }
  assert.equal(saved.receipt.published,false);assert.equal(saved.receipt.liveCatalogWrites,0);assert.equal(saved.receipt.deletions,0);
  return {saved,restored};
}
async function mountServing(root,built,restored){
  const directory=path.join(root,'generations',built.manifest.generationId);await fs.mkdir(directory,{recursive:true});
  for(const name of SERVING)await fs.copyFile(restored.paths[name],path.join(directory,name));
  assert.deepEqual((await fs.readdir(directory)).sort(),[...SERVING].sort());
}
async function accepted(root,current,rollback=null){
  await fs.writeFile(path.join(root,'accepted.json'),JSON.stringify({version:1,kind:'georgia-local-accepted-v1',market:'georgia',
    current:reference(current),rollback:rollback?reference(rollback):null}));
}
async function actualRuntimeModule(root){
  await import(pathToFileURL(path.join(runtime,'tests/helpers/server-only-hook.mjs')).href);
  const exports=[
    ['apps/web/lib/catalog/georgia-local-reader.ts','searchLocalGeorgia,readLocalGeorgiaOffer,localGeorgiaCounts,localGeorgiaFacets,resetLocalGeorgiaReaderForTests,georgiaLocalOfferGuard'],
    ['apps/web/lib/catalog/storage.ts','publicOffer,searchOffers,countCatalogOffers,readCatalogFacets,resetCatalogReadCachesForTests'],
    ['apps/web/lib/data.ts','getJsonStorage'],
    ['apps/web/lib/catalog/saved-calculation-preview.ts','offerWithSavedPreview'],
    ['apps/web/lib/catalog/calculated-price.ts','calculatedCatalogPrice'],
  ].map(([filename,names])=>'export {'+names+'} from '+JSON.stringify(path.join(runtime,filename))+';').join('\n');
  const outfile=path.join(root,'actual-c7.cjs');
  // A new temporary link resolves external packages without modifying either
  // checkout's dependencies. All application business modules are bundled as-is.
  await fs.symlink(await fs.realpath(path.join(runtime,'node_modules')),path.join(root,'node_modules'),'dir');
  await build({stdin:{contents:exports,resolveDir:runtime,sourcefile:'field-runtime-entry.mjs'},outfile,
    platform:'node',format:'cjs',bundle:true,packages:'external',tsconfig:path.join(runtime,'apps/web/tsconfig.json'),logLevel:'silent'});
  return createRequire(import.meta.url)(outfile);
}
function immutableOfferFields(offer){
  const result=clone(offer);for(const field of FIELDS)delete result[field];
  for(const key of ['preparedGeorgiaSelection','preparedGeorgiaCityPrices','preparedGeorgiaCalculation'])if(result[key])delete result[key].generationId;
  return result;
}
async function snapshot(city,generationId){
  const page=await api.searchLocalGeorgia({market:'georgia',city,pageSize:48,preparedCut:generationId},{includeFacets:true});
  assert.equal(page.total,7);assert.equal(page.items.length,7);
  const details={};for(const item of page.items){
    const read=await api.readLocalGeorgiaOffer(item.id,city,generationId);assert.ok(read?.offer);read.assertCurrent();
    details[item.id]=clone(read.offer);
  }
  return {page:clone(page),details};
}

try{
  assert.equal(process.argv.length,3,'usage: node --import tsx field-runtime.check.mjs /absolute/pinned-runtime');
  runtime=process.argv[2];report.source=await exactRuntime(runtime);
  oldFetch=globalThis.fetch;globalThis.fetch=async()=>{report.networkCalls++;throw Error('field_runtime_network_forbidden');};
  const f=await setup({after:fn=>cleanups.push(fn)},{presentation:true,dom:true}),storage=privateTransport();
  const parent=await saveAndRestore(f.parent,f.args.expectedParentReference.owner,storage,path.join(f.root,'restored-parent'));
  assert.equal(parent.saved.receipt.files.length,13);
  const result=await buildGeorgiaFieldGeneration({...f.args,parentDirectory:path.join(f.root,'restored-parent'),
    parentReceipt:parent.saved.receipt,expectedParentReference:{...f.args.expectedParentReference,receiptSha256:parent.saved.receiptSha256}});
  assert.ok(georgiaFieldGenerationProof(result));
  const witness=result.fieldEvidence.records.find(row=>row.record.id===id('970002')).record.fields;
  assert.equal(witness.mileageKm.witness.kind,'autopapa_saved_card_primary_km_v1');
  assert.equal(witness.bodyType.witness.kind,'autopapa_saved_card_body_badge_v1');
  assert.equal(witness.transmission.witness.kind,'autopapa_saved_card_transmission_v1');
  assert.equal(witness.powerHp.status,'exact');assert.equal(witness.powerHp.value,180);
  report.checks.currentObservedDomWitnesses=true;
  const owner={runId:'73',attempt:'1',revision:'f'.repeat(40)};
  const child=await saveAndRestore(result,owner,storage,path.join(f.root,'restored-child'));
  assert.equal(child.saved.receipt.files.length,14);
  const unchanged=Object.keys(parent.restored.paths).filter(name=>!['GENERATION.json','RECONCILIATION.json','DISPOSITIONS.ndjson','details.sqlite','query.sqlite'].includes(name));
  for(const name of unchanged)assert.deepEqual(await fs.readFile(child.restored.paths[name]),await fs.readFile(parent.restored.paths[name]),name);
  const dispositions=async restored=>(await fs.readFile(restored.paths['DISPOSITIONS.ndjson'],'utf8')).trim().split('\n').map(line=>{
    const {detailSha256,projectionSha256,...decision}=JSON.parse(line);assert.match(detailSha256,/^[a-f0-9]{64}$/);
    assert.match(projectionSha256,/^[a-f0-9]{64}$/);return decision;});
  assert.deepEqual(await dispositions(child.restored),await dispositions(parent.restored),'admission decisions only update field-record hashes');
  const reconciliation=async restored=>{const {generationId,...counts}=JSON.parse(await fs.readFile(restored.paths['RECONCILIATION.json'],'utf8'));return counts;};
  assert.deepEqual(await reconciliation(child.restored),await reconciliation(parent.restored));
  assert.equal(result.manifest.sourceObservedAt,f.parent.manifest.sourceObservedAt);
  assert.equal(result.manifest.pricingAsOf,f.parent.manifest.pricingAsOf);
  assert.equal(result.manifest.pricingRuntimeSha,pricingRuntimeSha);
  assert.deepEqual(result.manifest.source,f.parent.manifest.source);
  assert.deepEqual(result.manifest.presentationEnrichment,f.parent.manifest.presentationEnrichment);
  report.privateFiles={parent:13,derivative:14,serving:SERVING.length};
  report.checks.privateSaveReadbackRestore=true;report.checks.unchangedPrivateFiles=unchanged.sort();
  const python=[
    'import importlib.util,json,sys',
    'spec=importlib.util.spec_from_file_location("field_roundtrip_host",sys.argv[1])',
    'host=importlib.util.module_from_spec(spec);sys.modules[spec.name]=host;spec.loader.exec_module(host)',
    'raw=open(sys.argv[2],"rb").read();manifest=json.loads(raw)',
    'assert host.sha(raw)==sys.argv[3]',
    'target={"generationId":manifest["generationId"],"manifestSha256":host.sha(raw)}',
    'assert host.checked_georgia_manifest(manifest,target)==manifest',
    'assert manifest["fieldEnrichment"]["inheritedPresentation"]["enrichmentSha256"]==host.sha(host.json_bytes(manifest["presentationEnrichment"]))',
    'print(json.dumps({"manifestAccepted":True,"inheritedPresentationBound":True}))',
  ].join('\n');
  const host=await execute('python3',['-B','-c',python,path.join(repoRoot,'scripts/catalog-next/release-host.py'),
    child.restored.paths['GENERATION.json'],result.manifestSha256],{maxBuffer:1024*1024});
  assert.deepEqual(JSON.parse(host.stdout),{manifestAccepted:true,inheritedPresentationBound:true});report.checks.pythonHostManifest=true;
  const servingRoot=path.join(f.root,'serving');await fs.mkdir(servingRoot);
  await mountServing(servingRoot,f.parent,parent.restored);await mountServing(servingRoot,result,child.restored);
  environment('CATALOG_GEORGIA_LOCAL_ROOT',servingRoot);environment('JSON_STORAGE_DRIVER','local');
  api=await actualRuntimeModule(f.root);
  const catalogStorage=api.getJsonStorage();originalStorageMethods=new Map();
  for(const name of ['readJson','readJsonWithMeta','readBinary','writeJson','writeBinary','remove','list'])if(typeof catalogStorage[name]==='function'){
    originalStorageMethods.set(name,catalogStorage[name]);catalogStorage[name]=async()=>{report.mutableCatalogCalls++;throw Error('field_runtime_mutable_catalog_forbidden');};
  }
  await accepted(servingRoot,f.parent);const before={};
  for(const city of cities)before[city]=await snapshot(city,f.parent.manifest.generationId);
  assert.equal(before[cities[0]].page.items.find(row=>row.id===id('970002')).mileageKm,undefined);
  await api.resetLocalGeorgiaReaderForTests();api.resetCatalogReadCachesForTests();
  await accepted(servingRoot,result,f.parent);const after={};
  for(const city of cities){
    after[city]=await snapshot(city,result.manifest.generationId);
    assert.deepEqual(ids(after[city].page.items),ids(before[city].page.items));
    assert.deepEqual(after[city].page.items.map(row=>row.id),before[city].page.items.map(row=>row.id),'canonical public order');
    for(const row of after[city].page.items){
      const prior=before[city].page.items.find(item=>item.id===row.id);
      assert.deepEqual(immutableOfferFields(row),immutableOfferFields(prior),'page preserves all non-field bytes after generation selection');
      assert.deepEqual(immutableOfferFields(after[city].details[row.id]),immutableOfferFields(before[city].details[row.id]),'full detail preserves all non-field bytes');
      const full=(await api.readLocalGeorgiaOffer(row.id,city,result.manifest.generationId)).offer;
      const dto=api.publicOffer(full);assert.ok(api.georgiaLocalOfferGuard(dto));assert.equal(dto.operational,undefined);
      assert.equal(dto.sourceId,undefined);assert.equal(dto.fieldEnrichment,undefined);assert.equal(dto.provenance,undefined);
      const expected=f.input.preparedBatch.cityPrices[row.id].values[city];
      if(expected!==null){assert.equal(api.calculatedCatalogPrice(api.offerWithSavedPreview(dto)),expected);
        assert.equal(full.preparedGeorgiaCalculation.calculation.totalRub,expected);}
    }
  }
  const city=cities[0],cut=result.manifest.generationId,full=after[city].details;
  assert.equal(full[id('970001')].mileageKm,0);assert.equal(full[id('970003')].mileageKm??null,null);
  assert.equal(full[id('970002')].mileageKm,32000);assert.equal(full[id('970002')].bodyType,'hatchback');
  assert.equal(full[id('970002')].transmission,'automatic');assert.equal(full[id('970001')].images.length,18);
  assert.equal(full[id('970004')].mileageKm,45000);assert.equal(full[id('970004')].bodyType,'suv');
  assert.equal(full[id('970004')].drive,'fwd');assert.equal(full[id('970005')].bodyType??null,null);
  assert.equal(full[id('970007')].mileageKm??null,null);assert.equal(full[id('970007')].bodyType,'offroad');
  assert.equal(full[id('970003')].powerHp,180,'source-confirmed power fills the only missing public power value');
  assert.equal((await api.readLocalGeorgiaOffer(id('970006'),city,cut)).offer,null);
  const bodyParams={market:'georgia',city,preparedCut:cut,bodyType:'hatchback'};
  const bodyPage=await api.searchLocalGeorgia(bodyParams,{includeFacets:true});assert.deepEqual(ids(bodyPage.items),[id('970002')]);
  assert.equal(bodyPage.total,1);assert.deepEqual((await api.localGeorgiaCounts(bodyParams)).counts,{Toyota:1});
  assert.deepEqual((await api.localGeorgiaFacets(bodyParams)).bodyTypes,['hatchback']);
  const publicWinner=api.publicOffer((await api.readLocalGeorgiaOffer(id('970002'),city,cut)).offer);
  assert.equal(publicWinner.mileageKm,32000);assert.equal(publicWinner.bodyType,'hatchback');assert.equal(publicWinner.transmission,'automatic');
  const primary=await api.searchLocalGeorgia({...bodyParams,bodyType:undefined,mileageFrom:32000,mileageTo:32000});
  assert.deepEqual(ids(primary.items),[id('970002')]);
  const positive=await api.searchLocalGeorgia({market:'georgia',city,preparedCut:cut,mileageTo:100});
  assert.equal(positive.total,0,'existing numeric mileage range excludes true zero and unknown');
  const budget=f.input.preparedBatch.cityPrices[id('970002')].values[city];assert.equal(Number.isInteger(budget),false);
  const budgetParams={market:'georgia',city,preparedCut:cut,budget:String(budget),pageSize:48};
  const alias=await api.searchLocalGeorgia(budgetParams),canonical=await api.searchLocalGeorgia({...budgetParams,budget:undefined,budgetTo:String(budget)});
  assert.deepEqual(ids(alias.items),ids(canonical.items));assert.equal(alias.total,canonical.total);assert.ok(alias.total>0&&alias.total<7);
  const expectedIds=after[city].page.items.filter(row=>{const rub=f.input.preparedBatch.cityPrices[row.id].values[city];return rub!==null&&rub<=budget;}).map(row=>row.id).sort();
  assert.deepEqual(ids(alias.items),expectedIds);
  assert.deepEqual((await api.localGeorgiaCounts(budgetParams)).counts,(await api.localGeorgiaCounts({...budgetParams,budget:undefined,budgetTo:budget})).counts);
  assert.deepEqual((await api.localGeorgiaFacets(budgetParams)).counts,(await api.localGeorgiaCounts(budgetParams)).counts);
  assert.deepEqual(ids((await api.searchOffers(budgetParams)).items),expectedIds);
  assert.equal((await api.countCatalogOffers(budgetParams)).total,expectedIds.length);
  assert.deepEqual((await api.readCatalogFacets(budgetParams)).bodyTypes,(await api.localGeorgiaFacets(budgetParams)).bodyTypes);
  const power={market:'georgia',city,powerTo:160,pageSize:48};
  assert.deepEqual(ids((await api.searchLocalGeorgia({...power,preparedCut:cut})).items),
    ids((await api.searchLocalGeorgia({...power,preparedCut:f.parent.manifest.generationId})).items));
  const newPower=await api.searchLocalGeorgia({market:'georgia',city,powerFrom:160,pageSize:48,preparedCut:cut}),
    oldPower=await api.searchLocalGeorgia({market:'georgia',city,powerFrom:160,pageSize:48,preparedCut:f.parent.manifest.generationId});
  assert.equal(newPower.total,oldPower.total+1);assert.ok(newPower.items.some(row=>row.id===id('970003')));
  const retained=await api.searchLocalGeorgia({market:'georgia',city,pageSize:48,preparedCut:f.parent.manifest.generationId});
  assert.deepEqual(clone(retained.items),before[city].page.items,'retained cut stays readable with its original metadata');
  await assert.rejects(api.searchLocalGeorgia({preparedCut:'gen_georgia_999_1'}),/georgia_local_cut_changed/);
  assert.equal(f.saved.requests(),2,'field restoration makes no additional source requests');
  assert.equal(report.networkCalls,0);assert.equal(report.mutableCatalogCalls,0);
  report.checks={...report.checks,servingSubsetOnly:true,actualC7Reader:true,sourceRows:result.manifest.sourceRows,publicRows:result.manifest.rows,
    duplicateLatestObservation:true,bodyPageCountFacets:true,mileagePageDetailPublicDto:true,trueZeroAndUnknownDistinct:true,
    zeroRangeContractUnchanged:true,previewAndExistingConflictsRetained:true,budgetAliasPageCountFacets:true,
    cityMoneyAndFullLedgersUnchanged:true,gallery18Unchanged:true,sourceDatesIdsOrderAndExistingPowerPreserved:true,
    sourceConfirmedPowerIndexed:true,
    retainedCutUnchanged:true,unknownCutRejected:true,externalReadsBlocked:true};
  assert.deepEqual(await exactRuntime(runtime),report.source);report.passed=true;
}catch(error){
  report.error=String(error?.message??error);process.exitCode=1;
}finally{
  if(api){await api.resetLocalGeorgiaReaderForTests();api.resetCatalogReadCachesForTests();
    if(originalStorageMethods)for(const [name,value]of originalStorageMethods)api.getJsonStorage()[name]=value;}
  if(oldFetch)globalThis.fetch=oldFetch;
  for(const [key,value]of oldEnvironment){if(value===undefined)delete process.env[key];else process.env[key]=value;}
  for(const cleanup of cleanups.reverse())await cleanup();
}
const bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');
if(process.env.GEORGIA_FIELD_RUNTIME_REPORT){
  const filename=process.env.GEORGIA_FIELD_RUNTIME_REPORT;assert.ok(path.isAbsolute(filename));
  assert.ok(!runtime||!filename.startsWith(runtime+path.sep),'evidence must not modify the runtime checkout');
  await fs.mkdir(path.dirname(filename),{recursive:true});await fs.writeFile(filename,bytes,{flag:'wx'});
  await fs.writeFile(filename+'.sha256',hash(bytes)+'  '+path.basename(filename)+'\n',{flag:'wx'});
}
process.stdout.write(bytes);
