import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {openGreenSavedSource} from './green-saved-source.mjs';
import {openGreenNormalizedSource} from './green-normalized-source.mjs';
import {beginGreenRuntimeContext,captureGreenPricingFx,createGreenBundledReader} from './green-runtime-context.mjs';
import {inspectGreenPricingRuntime,sealGreenPricingContext,openGreenPricingContext,runGreenPricingContextBatch} from './green-pricing-context.mjs';
import {buildGreenGeneration} from './green-generation.mjs';

export const GREEN_PRICING_RUNTIME_SHA='1d5bb7455c162a65bf06e1b20f392122badfad66';
export const GREEN_PRICING_RUNTIME_TREE='7cd6380a11f4daf812974b06b44cc3aa0cb81248';
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),SELF=fileURLToPath(import.meta.url);
const systemPath=path.dirname(process.execPath)+':/usr/local/bin:/usr/bin:/bin';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=value=>hash(JSON.stringify(value));
const need=(value,code)=>{if(!value)throw Error('green_prepare_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const safe=error=>/^green_[a-z_]{2,100}$/.test(error?.message??'')?error.message:'green_prepare_failed';
async function write(directory,name,value) {
 const filename=path.join(directory,name),bytes=Buffer.from(typeof value==='string'?value:JSON.stringify(value));
 await fs.mkdir(path.dirname(filename),{recursive:true,mode:0o700});await fs.writeFile(filename,bytes,{flag:'wx',mode:0o600});
 need((await fs.readFile(filename)).equals(bytes),'local_readback');return {file:name,bytes:bytes.length,sha256:hash(bytes)};
}
async function normalizerPins(runtimeRoot,runtimeInputs) {
 const names=['apps/web/lib/catalog/green-corner-normalize.ts','apps/web/lib/catalog/green-corner-fuel.ts','apps/web/lib/catalog/green-corner-contract.ts'];
 const pins=[];
 for(const file of names) {
  const filename=path.join(ROOT,file),info=await fs.lstat(filename);
  need(info.isFile()&&!info.isSymbolicLink()&&await fs.realpath(filename)===filename,'normalizer_file');
  const bytes=await fs.readFile(filename),original=await fs.readFile(path.join(runtimeRoot,file));
  need(runtimeInputs.some(row=>row.file===file&&row.sha256===hash(original)),'normalizer_runtime_binding');
  if(file.endsWith('green-corner-normalize.ts')) {
   const marker=Buffer.from('\n// Saved-source normalization deliberately'),position=bytes.indexOf(marker);
   need(position>0&&bytes.subarray(0,position).equals(original),'normalizer_legacy_parity');
  }else need(bytes.equals(original),'normalizer_dependency_parity');
  pins.push({file,bytes:bytes.length,sha256:hash(bytes),acceptedRuntimeSha256:hash(original)});
 }
 return pins;
}
async function child(input,{directory,runtimeRoot,timeoutMs=120000}) {
 const loader=createRequire(path.join(runtimeRoot,'package.json')).resolve('tsx');
 return new Promise((resolve,reject)=>{
  const worker=spawn(process.execPath,['--import',pathToFileURL(loader).href,SELF,'--discover-model-years'],{cwd:directory,
   env:{PATH:systemPath,JSON_STORAGE_DRIVER:'local',CATALOG_LIVE_RATE_DISABLED:'1',NODE_ENV:'production',TZ:'UTC'},stdio:['pipe','pipe','pipe']});
  const chunks=[];let timedOut=false,killTimer;
  const timer=setTimeout(()=>{timedOut=true;worker.kill('SIGTERM');killTimer=setTimeout(()=>worker.kill('SIGKILL'),1000);killTimer.unref();},timeoutMs);
  worker.stdout.on('data',chunk=>chunks.push(chunk));worker.stderr.resume();worker.stdin.on('error',()=>{});worker.stdin.end(JSON.stringify(input));
  worker.on('error',()=>{clearTimeout(timer);clearTimeout(killTimer);reject(Error('green_prepare_discovery_start'));});
  worker.on('close',code=>{clearTimeout(timer);clearTimeout(killTimer);if(timedOut)return reject(Error('green_prepare_discovery_timeout'));
   let result;try{result=JSON.parse(Buffer.concat(chunks).toString());}catch{return reject(Error('green_prepare_discovery_protocol'));}
   if(code!==0||result?.completed!==true)return reject(Error(safe({message:result?.errorCode})));
   resolve(result);
  });
 });
}

/** Only identity/specification stages, in an isolated accepted-runtime process.
 * No rates, source requests, saved-scenario loading, business calculation or
 * inherited credentials. Exact captured inputs are checked before and after.
 */
export async function discoverGreenModelYears({directory,runtimeRoot,runtimeSha,runtimeTree,offers,files,absentPaths,pricingAsOf,timeoutMs=120000}={}) {
 need(Array.isArray(offers)&&Array.isArray(files)&&Array.isArray(absentPaths)&&Number.isSafeInteger(timeoutMs)&&timeoutMs>0,'discovery_arguments');
 await inspectGreenPricingRuntime({runtimeRoot,runtimeSha,runtimeTree});
 const result=await child({version:1,directory,runtimeRoot,runtimeSha,runtimeTree,offers,files,absentPaths,pricingAsOf},
  {directory,runtimeRoot,timeoutMs});
 need(result.networkAttempts===0&&result.storageWrites===0&&result.unsealedReads===0&&Array.isArray(result.modelYears)
  &&result.modelYears.every(row=>object(row)&&typeof row.key==='string'&&Number.isInteger(row.year)),'discovery_result');
 await inspectGreenPricingRuntime({runtimeRoot,runtimeSha,runtimeTree});return result;
}

/** Existing saved source -> actual saved pricing inputs + one official FX
 * receipt -> pure controller normalization -> unchanged accepted1d pricing ->
 * independent generation. No stock request, REG write, pointer, host or cleanup
 * capability is accepted here. The complete private pricing-context directory
 * (data AND evidence) is the later PRICING_CONTEXT.tar.gz archive input.
 */
export async function prepareGreenSavedGeneration({sourceIdentity,sourceStorage,sourceCollectionSha,runtimeRoot,
 runtimeSha=GREEN_PRICING_RUNTIME_SHA,runtimeTree=GREEN_PRICING_RUNTIME_TREE,encyclopedia,outputDirectory,
 generationId,readObject,bundledInputs,requestFx=globalThis.fetch,now=()=>new Date().toISOString(),assertAuthority=async()=>{},
 onProgress=async()=>{},pricingTimeoutMs=300000}={}) {
 need(runtimeSha===GREEN_PRICING_RUNTIME_SHA&&runtimeTree===GREEN_PRICING_RUNTIME_TREE,'accepted_runtime');
 need(typeof assertAuthority==='function'&&typeof onProgress==='function'&&typeof readObject==='function'&&typeof requestFx==='function','capabilities');
 need(path.isAbsolute(outputDirectory)&&path.normalize(outputDirectory)===outputDirectory
  &&outputDirectory!==runtimeRoot&&!outputDirectory.startsWith(runtimeRoot+path.sep)
  &&await fs.realpath(path.dirname(outputDirectory))===path.dirname(outputDirectory),'directory');
 await assertAuthority();
 const runtimeInputs=await inspectGreenPricingRuntime({runtimeRoot,runtimeSha,runtimeTree});
 const normalizationInputs=await normalizerPins(runtimeRoot,runtimeInputs);
 const {normalizeGreenCornerSaved}=await import('../../apps/web/lib/catalog/green-corner-normalize.ts');
 const opened=await openGreenSavedSource({identity:sourceIdentity,storage:sourceStorage,expectedCollectionSha256:sourceCollectionSha});
 const {pages,...source}=opened,ids=[];
 for await(const page of pages)for(const row of page.items)ids.push('green-'+row.id);
 need(ids.length===source.sourceCount&&new Set(ids).size===ids.length,'source_reconciliation');
 await fs.mkdir(outputDirectory,{mode:0o700});need(await fs.realpath(outputDirectory)===outputDirectory,'directory');
 const contextDirectory=path.join(outputDirectory,'pricing-context');
 const bundled=bundledInputs??await createGreenBundledReader({runtimeRoot,runtimeSha,runtimeTree});
 need(bundled.runtimeSha===runtimeSha&&bundled.runtimeTree===runtimeTree,'bundled_runtime_binding');
 await onProgress({phase:'green_inputs_capture',sourceRows:source.sourceCount,sourceObservedAt:source.sourceObservedAt});
 const materialized=await beginGreenRuntimeContext({outputDirectory:contextDirectory,encyclopedia,sourceOfferIds:ids,now,bundled,
  readObject:async input=>{await assertAuthority();return readObject(input);}});
 await assertAuthority();
 const fxBatch=await captureGreenPricingFx({directory:contextDirectory,sourceObservedAt:source.sourceObservedAt,
  requiredCurrencies:materialized.requiredCurrencies,now,request:async(...args)=>{await assertAuthority();return requestFx(...args);}});
 const normalized=await openGreenNormalizedSource({identity:sourceIdentity,storage:sourceStorage,expectedCollectionSha256:sourceCollectionSha,
  unitRate:fxBatch.unitRate,normalize:normalizeGreenCornerSaved,baseline:materialized.baseline});
 const items=[],ledger=await fs.open(path.join(contextDirectory,'NORMALIZATION.ndjson'),'wx',0o600);
 try {for await(const row of normalized.rows){items.push(row.offer);const {offer:_offer,raw:_raw,...disposition}=row;
   await ledger.writeFile(JSON.stringify(disposition)+'\n');}await ledger.sync();}finally{await ledger.close();}
 const normalization=normalized.getCompletion();
 need(normalization.normalizationComplete===true&&normalization.rows===source.sourceCount&&items.length===source.sourceCount,'normalization_reconciliation');
 const snapshot={version:1,updatedAt:source.sourceObservedAt,sourceCount:source.sourceCount,items};
 const discovery=await discoverGreenModelYears({directory:contextDirectory,runtimeRoot,runtimeSha,runtimeTree,offers:items,
  files:materialized.discoveryFiles,absentPaths:materialized.discoveryAbsentPaths,pricingAsOf:fxBatch.receipt.pricingAsOf});
 await assertAuthority();
 const materialization=await materialized.finish({verifiedNormalizedSnapshot:snapshot,modelYears:discovery.modelYears,fxBatch});
 need(same(normalizationInputs,await normalizerPins(runtimeRoot,await inspectGreenPricingRuntime({runtimeRoot,runtimeSha,runtimeTree}))),'normalizer_changed');
 await write(contextDirectory,'NORMALIZATION_CONTEXT.json',{version:1,kind:'green-normalization-context-v1',sourceIdentity,
  sourceCollectionSha,sourceObservedAt:source.sourceObservedAt,normalizationInputs,baseline:materialized.baselinePin,
  completion:normalization,normalizedSnapshotSha256:digest(snapshot),discovery});
 const context=await sealGreenPricingContext({directory:contextDirectory,runtimeRoot,runtimeSha,runtimeTree,applyM1:true,
  sourceObservedAt:source.sourceObservedAt,fxBatch,verifiedNormalizedSnapshot:snapshot,sourceCollectionSha,
  greenBundledKnowledgeReceiptSha256:materialized.greenBundledKnowledgeReceiptSha256});
 await onProgress({phase:'green_prices_prepare',sourceRows:source.sourceCount,pricingAsOf:fxBatch.receipt.pricingAsOf});
 await assertAuthority();
 const prepared=await runGreenPricingContextBatch({directory:contextDirectory,runtimeRoot,expectedReceiptSha256:context.receiptSha256,
  offers:items,timeoutMs:pricingTimeoutMs});
 await assertAuthority();
 const generation=await buildGreenGeneration({context,normalizedSnapshot:snapshot,sourceRoot:sourceStorage.root,sourceIdentity,
  captureComplete:source.captureComplete,paginationProof:source.paginationProof,generationId,outputDirectory:path.join(outputDirectory,'generation'),
  preparedBatch:prepared,assertAuthority,onProgress});
 await openGreenPricingContext({directory:contextDirectory,runtimeRoot,expectedReceiptSha256:context.receiptSha256});
 await assertAuthority();
 return {source,normalizedSnapshot:snapshot,normalization,normalizationInputs,materialization,fxBatch,context,generation,
  paths:{directory:outputDirectory,pricingContext:contextDirectory,generation:path.join(outputDirectory,'generation')},
  sourceRequests:0,officialFxRequests:1,storageWrites:0,published:false};
}

async function discoveryWorker() {
 let networkAttempts=0,storageWrites=0,unsealedReads=0;
 globalThis.fetch=async()=>{networkAttempts++;throw Error('green_prepare_discovery_network');};
 try {
  need(process.argv.length===3&&process.env.JSON_STORAGE_DRIVER==='local'&&!process.env.AVTOCENA_RELEASE_SHA,'discovery_scope');
  const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);const input=JSON.parse(Buffer.concat(chunks));
  need(input?.version===1&&process.cwd()===input.directory&&Array.isArray(input.offers)
   &&input.runtimeSha===GREEN_PRICING_RUNTIME_SHA&&input.runtimeTree===GREEN_PRICING_RUNTIME_TREE,'discovery_input');
  const NativeDate=globalThis.Date,instant=NativeDate.parse(input.pricingAsOf);need(Number.isFinite(instant),'discovery_clock');
  globalThis.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[instant]));}static now(){return instant;}};
  await inspectGreenPricingRuntime(input);
  const files=new Set(),checkedFiles=async()=>{
   for(const pin of input.files) {
    need(typeof pin.file==='string'&&pin.file.startsWith('data/')&&!pin.file.includes('..')&&!pin.file.includes('\\'),'discovery_file');
    const filename=path.join(input.directory,pin.file),info=await fs.lstat(filename),bytes=await fs.readFile(filename);
    need(info.isFile()&&!info.isSymbolicLink()&&info.nlink===1&&bytes.length===pin.bytes&&hash(bytes)===pin.sha256,'discovery_changed');
    files.add(pin.file.slice(5));
   }
   for(const name of input.absentPaths) {
    need(/^catalog\/(?:power-reference\/30-minute-power|power-knowledge\/vehicles)-index\.json$/.test(name),'discovery_absent_scope');
    try{await fs.lstat(path.join(input.directory,'data',name));throw Error('green_prepare_discovery_changed');}
    catch(error){if(error?.code!=='ENOENT')throw error;}files.add(name);
   }
  };
  await checkedFiles();const load=name=>import(pathToFileURL(path.join(input.runtimeRoot,name)).href);
  const data=await load('apps/web/lib/data.ts');need(data.getDataRoot()===path.join(input.directory,'data'),'discovery_data_root');
  const storage=data.getJsonStorage();need(storage.driver==='local','discovery_storage');
  for(const method of ['writeJson','putBinary','deleteJson','deleteBinary'])if(typeof storage[method]==='function')storage[method]=async()=>{storageWrites++;throw Error('green_prepare_discovery_write');};
  const read=storage.readJsonWithMeta.bind(storage);
  storage.readJsonWithMeta=async(name,...args)=>{if(!files.has(name)){unsealedReads++;throw Error('green_prepare_discovery_read');}return read(name,...args);};
  const editorial=await load('apps/web/lib/catalog/editorial.ts'),display=await load('apps/web/lib/catalog/display-identity.ts');
  const encyclopedia=await load('apps/web/lib/encyclopedia/calculation-index.ts'),pricing=await load('apps/web/lib/catalog/safe-public-pricing.ts');
  const management=await load('apps/web/lib/catalog/management-knowledge.ts');
  const index=JSON.parse(await fs.readFile(path.join(input.directory,'data/catalog-editorial/current.json'),'utf8'));
  const fresh=await display.applyEncyclopediaDisplayIdentityBatch(input.offers.map(row=>editorial.applyCatalogEditorial({...row,
   totalRub:null,sellerPriceRub:undefined,calculationSnapshot:undefined,savedCalculationPreview:undefined,
   deliveredCalculationPreview:undefined,japanDeliveredPreview:undefined},index)));
  const technical=fresh.map(row=>encyclopedia.applyEncyclopediaCalculation(row));
  const safeRows=technical.map(row=>pricing.safePublicPricing(row));
  const identified=await display.applyEncyclopediaDisplayIdentityBatch(safeRows),modelYears=new Map();
  for(const row of [...input.offers,...fresh,...technical,...safeRows,...identified])if(Number.isInteger(row.year)) {
   const value={key:management.managementModelKey(row.make,row.model),year:row.year};modelYears.set(JSON.stringify(value),value);
  }
  need(networkAttempts===0&&storageWrites===0&&unsealedReads===0,'discovery_io');await checkedFiles();await inspectGreenPricingRuntime(input);
  process.stdout.write(JSON.stringify({version:1,kind:'green-model-year-discovery-v1',completed:true,networkAttempts,storageWrites,unsealedReads,
   modelYears:[...modelYears.values()].sort((a,b)=>a.key.localeCompare(b.key)||a.year-b.year)}));
 }catch(error){process.stdout.write(JSON.stringify({completed:false,errorCode:safe(error),networkAttempts,storageWrites,unsealedReads}));process.exitCode=1;}
}
if(process.argv[1]&&path.resolve(process.argv[1])===SELF) {
 need(process.argv[2]==='--discover-model-years','mode');await discoveryWorker();
}
