import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {openGeorgiaSavedSource} from './georgia-saved-source.mjs';
import {openGeorgiaNormalizedSource,georgiaStableOfferId} from './georgia-normalized-source-v2.mjs';
import {beginGeorgiaRuntimeContext,captureGeorgiaPricingFx,createGeorgiaBundledReader} from './georgia-runtime-context.mjs';
import {inspectGeorgiaPricingRuntime,sealGeorgiaPricingContext,openGeorgiaPricingContext} from './georgia-pricing-context.mjs';
import {openGeorgiaPricingSession} from './georgia-pricing-session.mjs';
import {buildGeorgiaGeneration,georgiaSourceDescriptor} from './georgia-generation.mjs';

export const GEORGIA_PRICING_RUNTIME_SHA='1d5bb7455c162a65bf06e1b20f392122badfad66';
export const GEORGIA_PRICING_RUNTIME_TREE='7cd6380a11f4daf812974b06b44cc3aa0cb81248';
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),SELF=fileURLToPath(import.meta.url);
const systemPath=path.dirname(process.execPath)+':/usr/local/bin:/usr/bin:/bin';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),digest=value=>hash(JSON.stringify(value));
const need=(value,code)=>{if(!value)throw Error('georgia_prepare_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const safe=error=>/^georgia_[a-z_]{2,100}$/.test(error?.message??'')?error.message:'georgia_prepare_failed';
const controllerDependencies=['scripts/catalog-next/georgia-normalized-source.mjs','scripts/catalog-next/georgia-normalized-source-v2.mjs','scripts/catalog-next/georgia-autopapa-html.mjs',
 'scripts/catalog-next/georgia-saved-field-values.mjs',
 'scripts/catalog-next/georgia-saved-source.mjs','scripts/catalog-next/georgia-source-observation.mjs',
 'scripts/catalog-next/parser-source-storage.mjs','scripts/catalog-next/private-storage.mjs','scripts/lib/catalog-raw-gc-s3.mjs'];
const completeDependencies=['scripts/catalog-next/georgia-complete-source.mjs','scripts/catalog-next/georgia-provider-capture.mjs',
 'scripts/catalog-next/georgia-source-replay.mjs','scripts/catalog-next/georgia-source-immutable-write.mjs',
 'scripts/catalog-next/georgia-autopapa-provider-source.mjs','scripts/catalog-next/georgia-myauto-json.mjs',
 'scripts/catalog-next/georgia-myauto-enums.mjs',
 'scripts/catalog-next/georgia-myauto-saved-source.mjs'];
export async function georgiaNormalizerPins(sourceMode){
 need(['complete','provider','preserving'].includes(sourceMode),'source_mode');
 const pins=[];
 for(const file of [...controllerDependencies,...(['complete','preserving'].includes(sourceMode)?completeDependencies:[]),
  ...(sourceMode==='preserving'?['scripts/catalog-next/georgia-provider-preserving-source.mjs','scripts/catalog-next/georgia-provider-preserving-schema.mjs',
   'scripts/catalog-next/georgia-detail-specs.mjs','scripts/catalog-next/georgia-retained-gallery.mjs',
   'scripts/catalog-next/georgia-retained-provider.mjs']:[])].sort()){
  const filename=path.join(ROOT,file),before=await fs.lstat(filename);
  need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&await fs.realpath(filename)===filename,'normalizer_file');
  const bytes=await fs.readFile(filename),after=await fs.lstat(filename);
  need(before.ino===after.ino&&before.dev===after.dev&&before.mtimeMs===after.mtimeMs&&before.ctimeMs===after.ctimeMs
   &&before.size===bytes.length&&after.size===bytes.length,'normalizer_changed');
  pins.push({file,bytes:bytes.length,sha256:hash(bytes)});
 }
 return pins;
}
async function write(directory,name,value){
 const filename=path.join(directory,name),bytes=Buffer.from(JSON.stringify(value));
 await fs.writeFile(filename,bytes,{flag:'wx',mode:0o600});need((await fs.readFile(filename)).equals(bytes),'local_readback');
 return {file:name,bytes:bytes.length,sha256:hash(bytes)};
}
async function discoveryChild(input,{directory,runtimeRoot,timeoutMs}){
 const loader=createRequire(path.join(runtimeRoot,'package.json')).resolve('tsx');
 return new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['--import',pathToFileURL(loader).href,SELF,'--discover-model-years'],{cwd:directory,
   env:{PATH:systemPath,JSON_STORAGE_DRIVER:'local',CATALOG_LIVE_RATE_DISABLED:'1',NODE_ENV:'production',TZ:'UTC'},stdio:['pipe','pipe','pipe']});
  const chunks=[];let timedOut=false,killTimer;
  const timer=setTimeout(()=>{timedOut=true;child.kill('SIGTERM');killTimer=setTimeout(()=>child.kill('SIGKILL'),1000);killTimer.unref();},timeoutMs);
  child.stdout.on('data',chunk=>chunks.push(chunk));child.stderr.resume();child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(input));
  child.on('error',()=>{clearTimeout(timer);clearTimeout(killTimer);reject(Error('georgia_prepare_discovery_start'));});
  child.on('close',code=>{clearTimeout(timer);clearTimeout(killTimer);
   if(timedOut)return reject(Error('georgia_prepare_discovery_timeout'));
   let result;try{result=JSON.parse(Buffer.concat(chunks).toString());}catch{return reject(Error('georgia_prepare_discovery_protocol'));}
   if(code!==0||result?.completed!==true)return reject(Error(safe({message:result?.errorCode})));
   resolve(result);
  });
 });
}

/** Use the accepted identity/specification stages to capture every raw and
 * canonical management key and the actual normalized model dictionary.
 * No source, FX, business calculation or saved-scenario replay occurs here. */
export async function discoverGeorgiaModelYears({directory,runtimeRoot,runtimeSha,runtimeTree,offers,files,absentPaths,
 pricingAsOf,timeoutMs=180000}={}){
 need(Array.isArray(offers)&&Array.isArray(files)&&Array.isArray(absentPaths)
  &&Number.isSafeInteger(timeoutMs)&&timeoutMs>0,'discovery_arguments');
 await inspectGeorgiaPricingRuntime({runtimeRoot,runtimeSha,runtimeTree});
 const result=await discoveryChild({version:1,directory,runtimeRoot,runtimeSha,runtimeTree,offers,files,absentPaths,pricingAsOf},
  {directory,runtimeRoot,timeoutMs});
 need(result.networkAttempts===0&&result.storageWrites===0&&result.unsealedReads===0&&Array.isArray(result.modelYears)
  &&result.modelYears.every(row=>object(row)&&typeof row.key==='string'&&Number.isInteger(row.year))
  &&Array.isArray(result.semanticModels)&&result.semanticModels.every(row=>object(row)&&typeof row.make==='string'
   &&typeof row.model==='string'&&Array.isArray(row.aliases)&&Array.isArray(row.makeAliases)),'discovery_result');
 await inspectGeorgiaPricingRuntime({runtimeRoot,runtimeSha,runtimeTree});return result;
}

/** Saved independent provider archives -> exact immutable context -> accepted
 * Georgia calculations -> independent SQL generation. Complete mode requires
 * both verified providers; explicit provider mode can only produce a private
 * partial candidate. Neither mode has source, REG write, host or pointer APIs.
 * The whole pricing-context directory, including evidence, is archived later. */
export async function prepareGeorgiaSavedGeneration({sourceIdentity,sourceStorage,sourceCollectionSha,openProviderStorage,
 runtimeRoot,runtimeSha=GEORGIA_PRICING_RUNTIME_SHA,runtimeTree=GEORGIA_PRICING_RUNTIME_TREE,encyclopedia,outputDirectory,
 generationId,readObject,bundledInputs,requestFx=globalThis.fetch,now=()=>new Date().toISOString(),assertAuthority=async()=>{},
 onProgress=async()=>{},pricingTimeoutMs=300000,pricingBatchSize=256,sourceMode='complete',acceptedDetails}={}){
 need(runtimeSha===GEORGIA_PRICING_RUNTIME_SHA&&runtimeTree===GEORGIA_PRICING_RUNTIME_TREE,'accepted_runtime');
 need(typeof assertAuthority==='function'&&typeof onProgress==='function'&&typeof readObject==='function'&&typeof requestFx==='function'
  &&['complete','provider','preserving'].includes(sourceMode)&&(!['complete','preserving'].includes(sourceMode)||typeof openProviderStorage==='function')
  &&Number.isSafeInteger(pricingBatchSize)&&pricingBatchSize>0&&Number.isSafeInteger(pricingTimeoutMs)&&pricingTimeoutMs>0,'capabilities');
 need(path.isAbsolute(outputDirectory)&&path.normalize(outputDirectory)===outputDirectory
  &&outputDirectory!==runtimeRoot&&!outputDirectory.startsWith(runtimeRoot+path.sep)
  &&await fs.realpath(path.dirname(outputDirectory))===path.dirname(outputDirectory),'directory');
 await assertAuthority();await inspectGeorgiaPricingRuntime({runtimeRoot,runtimeSha,runtimeTree});
 const normalizationInputs=await georgiaNormalizerPins(sourceMode);
 const preserving=sourceMode==='preserving'?await import('./georgia-provider-preserving-source.mjs'):null;
 const full=sourceMode==='complete'?await import('./georgia-complete-source.mjs'):null;
 need(sourceMode!=='complete'||typeof full?.openCompleteGeorgiaPreparationSource==='function','complete_source_api');
 const sourceArguments={identity:sourceIdentity,storage:sourceStorage,expectedCollectionSha256:sourceCollectionSha,
  ...(['complete','preserving'].includes(sourceMode)?{openProviderStorage}:{} )};
 let source,ids,normalize;
 if(preserving){
  const opened=await preserving.openGeorgiaProviderPreservingPreparationSource(sourceArguments);
  source=opened.source;ids=opened.sourceOfferIds;normalize=baseline=>opened.normalize(baseline);
 }else if(full){
  const opened=await full.openCompleteGeorgiaPreparationSource(sourceArguments);
  source=opened.source;ids=opened.sourceOfferIds;normalize=baseline=>opened.normalize(baseline);
 }else{
  const {pages,...saved}=await openGeorgiaSavedSource(sourceArguments);source=saved;ids=[];
  for await(const page of pages)for(const row of page.items)ids.push(georgiaStableOfferId(row.sourceId,row.sourceOfferId));
  normalize=baseline=>openGeorgiaNormalizedSource({...sourceArguments,baseline});
 }
 need(ids.length===source.sourceCount&&new Set(ids).size===ids.length,'source_reconciliation');
 const sourceDescriptor=georgiaSourceDescriptor(source),sourceSeal=digest(sourceDescriptor);
 need(sourceMode==='complete'?source.marketCoverageComplete===true:sourceMode==='preserving'
  ?source.version===2&&source.assemblyComplete===true&&source.captureComplete===false&&source.marketCoverageComplete===false
  :source.marketCoverageComplete===false,'source_mode');
 await fs.mkdir(outputDirectory,{mode:0o700});need(await fs.realpath(outputDirectory)===outputDirectory,'directory');
 const contextDirectory=path.join(outputDirectory,'pricing-context');
 const bundled=bundledInputs??await createGeorgiaBundledReader({runtimeRoot,runtimeSha,runtimeTree});
 need(bundled.runtimeSha===runtimeSha&&bundled.runtimeTree===runtimeTree,'bundled_runtime_binding');
 await onProgress({phase:'georgia_inputs_capture',sourceRows:source.sourceCount,sourceObservedAt:source.sourceObservedAt,
  marketCoverageComplete:source.marketCoverageComplete});
 const materialized=await beginGeorgiaRuntimeContext({outputDirectory:contextDirectory,encyclopedia,sourceOfferIds:ids,now,bundled,
  readObject:async input=>{await assertAuthority();return readObject(input);}});
 await assertAuthority();
 const normalized=await normalize(materialized.baseline),items=[];
 const ledger=await fs.open(path.join(contextDirectory,'NORMALIZATION.ndjson'),'wx',0o600);
 try{for await(const row of normalized.rows){items.push(row.offer);const {offer:_offer,raw:_raw,...disposition}=row;
   await ledger.writeFile(JSON.stringify(disposition)+'\n');}await ledger.sync();}finally{await ledger.close();}
 const normalization=normalized.getCompletion();
 need(normalization.normalizationComplete===true&&normalization.rows===source.sourceCount&&items.length===source.sourceCount
  &&same(items.map(row=>row.id).sort(),[...ids].sort())&&normalization.collectionSha256===sourceCollectionSha,'normalization_reconciliation');
 const snapshot={version:1,updatedAt:source.sourceObservedAt,sourceCount:source.sourceCount,items};
 if(acceptedDetails){
  need(preserving&&generationId==='gen_georgia_'+acceptedDetails.owner.runId+'_'+acceptedDetails.owner.attempt,'accepted_details');
  const {supplementAcceptedGeorgiaSpecs}=await import('./georgia-retained-gallery.mjs');
  const directory=path.join(outputDirectory,'technical-evidence');
  const enriched=await supplementAcceptedGeorgiaSpecs({previous:acceptedDetails.previous,owner:acceptedDetails.owner,
   snapshot,directory,assertAuthority});
  need(enriched.length===items.length&&enriched.every((row,i)=>row.id===items[i].id),'technical_identity');
  for(const [i,offer] of enriched.entries())items[i]=offer;
 }
 const requiredCurrencies=new Set(materialized.requiredCurrencies);
 for(const row of items)if(typeof row.sourcePrice==='number'&&Number.isFinite(row.sourcePrice)&&row.sourcePrice>0){
  need(typeof row.sourceCurrency==='string'&&/^[A-Z]{3}$/.test(row.sourceCurrency),'source_currency');requiredCurrencies.add(row.sourceCurrency);
 }
 const fxBatch=await captureGeorgiaPricingFx({directory:contextDirectory,sourceObservedAt:source.sourceObservedAt,
  requiredCurrencies:[...requiredCurrencies].sort(),now,request:async(...args)=>{await assertAuthority();return requestFx(...args);}});
 const discovery=await discoverGeorgiaModelYears({directory:contextDirectory,runtimeRoot,runtimeSha,runtimeTree,offers:items,
  files:materialized.discoveryFiles,absentPaths:materialized.discoveryAbsentPaths,pricingAsOf:fxBatch.receipt.pricingAsOf});
 await assertAuthority();const {semanticModels,...discoverySummary}=discovery;
 const materialization=await materialized.finish({verifiedNormalizedSnapshot:snapshot,modelYears:discovery.modelYears,fxBatch,
  semanticModels,sourceDescriptor});
 need(same(normalizationInputs,await georgiaNormalizerPins(sourceMode)),'normalizer_changed');
 need(digest(georgiaSourceDescriptor(source))===sourceSeal,'source_changed');
 await write(contextDirectory,'NORMALIZATION_CONTEXT.json',{version:1,kind:'georgia-normalization-context-v1',sourceIdentity,sourceMode,
  sourceCollectionSha,sourceObservedAt:source.sourceObservedAt,sourceDescriptorSha256:sourceSeal,
  normalizationInputs,baseline:materialized.baselinePin,baselineSources:materialized.baselineSources,
  completion:normalization,normalizedSnapshotSha256:digest(snapshot),discovery:{...discoverySummary,semanticModelsSha256:digest(semanticModels)}});
 const context=await sealGeorgiaPricingContext({directory:contextDirectory,runtimeRoot,runtimeSha,runtimeTree,
  sourceObservedAt:source.sourceObservedAt,fxBatch,verifiedNormalizedSnapshot:snapshot,sourceCollectionSha,sourceDescriptor,semanticModels,
  georgiaBundledKnowledgeReceiptSha256:materialized.georgiaBundledKnowledgeReceiptSha256});
 await onProgress({phase:'georgia_prices_prepare',sourceRows:source.sourceCount,pricingAsOf:fxBatch.receipt.pricingAsOf});
 const preparedBatches=async function*(){
  let offset=0,session;
  try{
   session=await openGeorgiaPricingSession({directory:contextDirectory,runtimeRoot,
    expectedReceiptSha256:context.receiptSha256,timeoutMs:pricingTimeoutMs,assertAuthority});
   do{
    const offers=items.slice(offset,offset+pricingBatchSize),prepared=await session.batch(offers);
    yield prepared;offset+=offers.length;
    await onProgress({phase:'georgia_prices_batch_prepared',processedRows:offset,sourceRows:source.sourceCount});
   }while(offset<items.length);
   await session.finish();
  }finally{await session?.close();}
 };
 const generation=await buildGeorgiaGeneration({context,normalizedSnapshot:snapshot,source,semanticModels,generationId,
  outputDirectory:path.join(outputDirectory,'generation'),preparedBatches:preparedBatches(),assertAuthority,onProgress});
 await openGeorgiaPricingContext({directory:contextDirectory,runtimeRoot,expectedReceiptSha256:context.receiptSha256});
 await assertAuthority();
 return {source,normalizedSnapshot:snapshot,normalization,normalizationInputs,materialization,fxBatch,context,generation,
  paths:{directory:outputDirectory,pricingContext:contextDirectory,generation:path.join(outputDirectory,'generation')},
  sourceRequests:0,officialFxRequests:1,storageWrites:0,published:false};
}

async function discoveryWorker(){
 let networkAttempts=0,storageWrites=0,unsealedReads=0;
 globalThis.fetch=async()=>{networkAttempts++;throw Error('georgia_prepare_discovery_network');};
 try{
  need(process.argv.length===3&&process.env.JSON_STORAGE_DRIVER==='local'&&!process.env.AVTOCENA_RELEASE_SHA,'discovery_scope');
  const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);const input=JSON.parse(Buffer.concat(chunks));
  need(input?.version===1&&process.cwd()===input.directory&&Array.isArray(input.offers)
   &&input.runtimeSha===GEORGIA_PRICING_RUNTIME_SHA&&input.runtimeTree===GEORGIA_PRICING_RUNTIME_TREE,'discovery_input');
  const NativeDate=globalThis.Date,instant=NativeDate.parse(input.pricingAsOf);need(Number.isFinite(instant),'discovery_clock');
  globalThis.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[instant]));}static now(){return instant;}};
  await inspectGeorgiaPricingRuntime(input);
  const files=new Set(),checkFiles=async()=>{
   for(const pin of input.files){
    need(typeof pin.file==='string'&&pin.file.startsWith('data/')&&!pin.file.includes('..')&&!pin.file.includes('\\'),'discovery_file');
    const filename=path.join(input.directory,pin.file),info=await fs.lstat(filename),bytes=await fs.readFile(filename);
    need(info.isFile()&&!info.isSymbolicLink()&&info.nlink===1&&bytes.length===pin.bytes&&hash(bytes)===pin.sha256,'discovery_changed');
    files.add(pin.file.slice(5));
   }
   for(const name of input.absentPaths){
    need(/^catalog\/(?:power-reference\/30-minute-power|power-knowledge\/vehicles|vehicle-knowledge\/(?:models|variants|v2-bridge-variants))(?:-index)?\.json$/.test(name),'discovery_absent_scope');
    try{await fs.lstat(path.join(input.directory,'data',name));throw Error('georgia_prepare_discovery_changed');}
    catch(error){if(error?.code!=='ENOENT')throw error;}files.add(name);
   }
  };
  await checkFiles();const load=name=>import(pathToFileURL(path.join(input.runtimeRoot,name)).href);
  const data=await load('apps/web/lib/data.ts');need(data.getDataRoot()===path.join(input.directory,'data'),'discovery_data_root');
  const storage=data.getJsonStorage();need(storage.driver==='local','discovery_storage');
  for(const method of ['writeJson','putBinary','deleteJson','deleteBinary'])if(typeof storage[method]==='function')
   storage[method]=async()=>{storageWrites++;throw Error('georgia_prepare_discovery_write');};
  const read=storage.readJsonWithMeta.bind(storage);
  storage.readJsonWithMeta=async(name,...args)=>{if(!files.has(name)){unsealedReads++;throw Error('georgia_prepare_discovery_read');}return read(name,...args);};
  const editorial=await load('apps/web/lib/catalog/editorial.ts'),display=await load('apps/web/lib/catalog/display-identity.ts');
  const encyclopedia=await load('apps/web/lib/encyclopedia/calculation-index.ts'),pricing=await load('apps/web/lib/catalog/safe-public-pricing.ts');
  const management=await load('apps/web/lib/catalog/management-knowledge.ts'),knowledge=await load('apps/web/lib/catalog/vehicle-knowledge.ts');
  const index=JSON.parse(await fs.readFile(path.join(input.directory,'data/catalog-editorial/current.json'),'utf8'));
  const fresh=await display.applyEncyclopediaDisplayIdentityBatch(input.offers.map(row=>editorial.applyCatalogEditorial({...row,
   totalRub:null,sellerPriceRub:undefined,calculationSnapshot:undefined,savedCalculationPreview:undefined,
   deliveredCalculationPreview:undefined,japanDeliveredPreview:undefined},index)));
  const technical=fresh.map(row=>encyclopedia.applyEncyclopediaCalculation(row));
  const safeRows=technical.map(row=>pricing.safePublicPricing(row));
  const identified=await display.applyEncyclopediaDisplayIdentityBatch(safeRows),modelYears=new Map();
  for(const row of [...input.offers,...fresh,...technical,...safeRows,...identified])if(Number.isInteger(row.year)){
   const value={key:management.managementModelKey(row.make,row.model),year:row.year};modelYears.set(JSON.stringify(value),value);
  }
  const semanticModels=await knowledge.readVehicleKnowledgeModels();
  need(networkAttempts===0&&storageWrites===0&&unsealedReads===0,'discovery_io');await checkFiles();await inspectGeorgiaPricingRuntime(input);
  process.stdout.write(JSON.stringify({version:1,kind:'georgia-model-year-discovery-v1',completed:true,networkAttempts,storageWrites,unsealedReads,
   modelYears:[...modelYears.values()].sort((a,b)=>a.key.localeCompare(b.key)||a.year-b.year),semanticModels}));
 }catch(error){process.stdout.write(JSON.stringify({completed:false,errorCode:safe(error),networkAttempts,storageWrites,unsealedReads}));process.exitCode=1;}
}
if(process.argv[1]&&path.resolve(process.argv[1])===SELF){need(process.argv[2]==='--discover-model-years','mode');await discoveryWorker();}
