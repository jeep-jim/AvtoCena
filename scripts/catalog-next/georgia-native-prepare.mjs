import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {prepareGeorgiaSavedGeneration,GEORGIA_PRICING_RUNTIME_SHA,GEORGIA_PRICING_RUNTIME_TREE} from './georgia-prepare.mjs';
import {createGeorgiaRuntimeReader} from './georgia-runtime-context.mjs';
import {georgiaSavedSourceRoot} from './georgia-saved-source.mjs';
import {inspectGeorgiaPricingRuntime,openGeorgiaPricingContext} from './georgia-pricing-context.mjs';
import {createPrivateParserGenerationStorage} from './parser-market-private-storage.mjs';
import {savePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
import {isGeorgiaProviderPreservingSource,georgiaProviderPreservingDescriptor} from './georgia-provider-preserving-schema.mjs';
import {completeGeorgiaPreparedPresentation} from './georgia-prepared-presentation.mjs';

export const GEORGIA_PREPARATION_PLAN='.github/operations/catalog-next/georgia-preparation-plan.json';
const execute=promisify(execFile),SHA=/^[a-f0-9]{64}$/;
const systemPath=path.dirname(process.execPath)+':/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';
const encyclopediaPin=Object.freeze({bindingReleaseSha:'83ff17075e9188dcf227c8752dc064248d5f42e0',
 expectedIndexDigest:'bf2c72cb7a260ef093c0a43c2b0dad9c4c9094a4d6dc3811dd0d7f7626b0d72b'});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_native_prepare_'+code);};
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

export function validateGeorgiaPreparationPlan(plan) {
 need(plan?.version===1&&plan.market==='georgia'&&plan.minimumYear===2015&&plan.intervalHours===48
  &&plan.runtimeSha===GEORGIA_PRICING_RUNTIME_SHA&&plan.runtimeTree===GEORGIA_PRICING_RUNTIME_TREE
  &&plan.encyclopedia?.bindingReleaseSha===encyclopediaPin.bindingReleaseSha
  &&plan.encyclopedia?.expectedIndexDigest===encyclopediaPin.expectedIndexDigest,'plan');
 need(plan.sourceMode===undefined||plan.sourceMode==='provider-preserving','plan_source_mode');
 need(Object.hasOwn(plan,'bootstrapSource'),'plan_bootstrap');
 if(plan.bootstrapSource!==null){validateGeorgiaSourceReference(plan.bootstrapSource);
  need(isGeorgiaPreservingReference(plan.bootstrapSource)===(plan.sourceMode==='provider-preserving'),'plan_source_mode');}
 return plan;
}
export const GEORGIA_PREPARATION_SOURCE_IDS=Object.freeze(['autopapa_georgia_open','myauto_georgia_list']);
export const isGeorgiaPreservingReference=reference=>reference?.version===2&&reference.kind==='georgia-provider-preserving-reference-v2';
export function georgiaSourceMatchesReference(source,reference){
 if(isGeorgiaPreservingReference(reference)){
  georgiaProviderPreservingDescriptor(source);return source.assemblyComplete===true&&source.captureComplete===false&&source.marketCoverageComplete===false;
 }
 return !isGeorgiaProviderPreservingSource(source)&&source?.marketCoverageComplete===true&&source.captureComplete===true;
}
export function validateGeorgiaSourceReference(reference) {
 const preserving=isGeorgiaPreservingReference(reference);
 need(reference&&SHA.test(reference.collectionSha256??'')&&iso(reference.sourceObservedAt)
  &&Number.isSafeInteger(reference.sourceCount)&&reference.sourceCount>=0
  &&Array.isArray(reference.providerReferences)&&reference.providerReferences.length===(preserving?1:2),'source_reference');
 if(reference.version!==undefined)need(preserving,'source_reference_version');
 const root=georgiaSavedSourceRoot(reference.identity),roots=new Set([root]);
 for(const [index,provider]of reference.providerReferences.entries()){
  need(provider?.sourceId===GEORGIA_PREPARATION_SOURCE_IDS[index]&&SHA.test(provider.collectionSha256??''),'provider_reference');
  const providerBase=georgiaSavedSourceRoot(provider.identity),providerRoot=provider.sourceRoot;
  need([providerBase,providerBase+'providers/'+provider.sourceId+'/'].includes(providerRoot)
   &&!roots.has(providerRoot),'provider_source_scope');roots.add(providerRoot);
 }
 return reference;
}
export function georgiaPreparationSourceRoots(reference){
 validateGeorgiaSourceReference(reference);
 return [georgiaSavedSourceRoot(reference.identity),...reference.providerReferences.map(row=>row.sourceRoot)];
}
function sameProviderReference(actual,expected){
 return Boolean(expected)&&actual?.sourceId===expected.sourceId&&actual.sourceRoot===expected.sourceRoot
  &&actual.collectionSha256===expected.collectionSha256
  &&['runId','attempt','revision'].every(key=>actual.identity?.[key]===expected.identity[key]);
}
export async function readGeorgiaPreparationPlan(root) {
 const filename=path.join(root,GEORGIA_PREPARATION_PLAN),info=await fs.lstat(filename);
 need(info.isFile()&&!info.isSymbolicLink(),'plan_file');return validateGeorgiaPreparationPlan(JSON.parse(await fs.readFile(filename,'utf8')));
}
export function georgiaPricingRuntimeDirectory(runnerTemp) {return path.join(runnerTemp,'georgia-pricing-runtime-'+GEORGIA_PRICING_RUNTIME_SHA);}

/** Fixed public Git object and npm lockfile; performed before any storage
 * credential is supplied by the native workflow. No runtime deployment. */
export async function checkoutGeorgiaPricingRuntime({root,runnerTemp,install=true}={}) {
 const plan=await readGeorgiaPreparationPlan(root),directory=georgiaPricingRuntimeDirectory(runnerTemp);
 need(path.isAbsolute(runnerTemp)&&await fs.realpath(runnerTemp)===runnerTemp,'runner_temp');
 await fs.mkdir(directory,{mode:0o700});
 const git=async args=>(await execute('/usr/bin/git',args,{cwd:directory,env:{PATH:systemPath,GIT_TERMINAL_PROMPT:'0'},
  timeout:180000,maxBuffer:32*1024**2})).stdout;
 await git(['init','--quiet']);
 await git(['-c','credential.helper=','-c','http.extraheader=','fetch','--no-tags','--no-recurse-submodules','--depth=2',
  'https://github.com/jeep-jim/AvtoCena.git',plan.runtimeSha]);
 await git(['checkout','--quiet','--detach',plan.runtimeSha]);
 need(String(await git(['rev-parse','HEAD^{tree}'])).trim()===plan.runtimeTree,'runtime_tree');
 if(install)await execute('npm',['ci','--include=dev','--no-audit','--no-fund'],{cwd:directory,env:{PATH:systemPath},timeout:300000,maxBuffer:2*1024**2});
 const inputs=await inspectGeorgiaPricingRuntime({runtimeRoot:directory,runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree});
 return {directory,plan,inputs};
}
async function inventory(root) {
 const files=[];
 const walk=async(directory,prefix='')=>{
  need(await fs.realpath(directory)===directory,'archive_directory');
  for(const name of (await fs.readdir(directory)).sort()) {
   need(name!=='.'&&name!=='..'&&!name.includes('\\'),'archive_name');
   const filename=path.join(directory,name),info=await fs.lstat(filename),file=prefix+name;
   need(!info.isSymbolicLink(),'archive_symlink');
   if(info.isDirectory())await walk(filename,file+'/');
   else {
    need(info.isFile()&&info.nlink===1,'archive_file');const digest=createHash('sha256');let bytes=0;
    for await(const chunk of createReadStream(filename)){bytes+=chunk.length;digest.update(chunk);}
    const after=await fs.lstat(filename);need(info.ino===after.ino&&info.dev===after.dev&&info.mtimeMs===after.mtimeMs
     &&info.ctimeMs===after.ctimeMs&&info.size===bytes&&after.size===bytes,'archive_changed');
    files.push({file,bytes,sha256:digest.digest('hex')});
   }
  }
 };
 await walk(root);return files;
}
/** Archive all private context data and evidence, then extract and verify every
 * byte in a new temporary directory before allowing a private REG upload. */
export async function archiveGeorgiaPricingContext({directory,filename,assertAuthority=async()=>{},verifyContext=async()=>{}}={}) {
 need(path.isAbsolute(directory)&&path.isAbsolute(filename)&&!filename.startsWith(directory+path.sep),'archive_scope');
 await assertAuthority();await verifyContext(directory);const before=await inventory(directory);
 need(before.some(row=>row.file==='GEORGIA_PRICING_CONTEXT.json')&&before.some(row=>row.file==='GEORGIA_RUNTIME_INPUTS.json')
  &&before.some(row=>row.file==='evidence/fx/cbr.xml.bin'),'archive_evidence');
 const handle=await fs.open(filename,'wx',0o600);
 try {await new Promise((resolve,reject)=>{
  const child=spawn('/bin/tar',['--format=gnu','--sort=name','--mtime=@0','--owner=0','--group=0','--numeric-owner','-czf','-','-C',directory,'.'],
   {env:{PATH:systemPath},stdio:['ignore',handle.fd,'pipe']});child.stderr.resume();
  child.on('error',()=>reject(Error('georgia_native_prepare_archive_process')));
  child.on('close',code=>code===0?resolve():reject(Error('georgia_native_prepare_archive_process')));
 });await handle.sync();}finally{await handle.close();}
 need(equal(before,await inventory(directory)),'archive_changed');
 const verify=await fs.mkdtemp(path.join(path.dirname(filename),'georgia-context-verify-'));
 try {
  await execute('/bin/tar',['--no-same-owner','--no-same-permissions','-xzf',filename,'-C',verify],
   {env:{PATH:systemPath},timeout:300000,maxBuffer:1024**2});
  need(equal(before,await inventory(verify)),'archive_readback');
  await verifyContext(verify);
 }finally{await fs.rm(verify,{recursive:true,force:true});}
 await assertAuthority();return {filename,files:before};
}

/** Reusable private preparation. Native marker/owner controls belong to the
 * caller. This wrapper grants no host, pointer, state/CAS, list or delete action.
 * A later cycle supplies its freshly verified sourceReference in the same shape.
 */
export async function prepareGeorgiaPrivateGeneration({root,runtimeRoot,runnerTemp,plan,owner,storage,sourceReference,previousGeneration,
 assertAuthority,onProgress=async()=>{},environment=process.env,readObject,requestFx=globalThis.fetch,
 openRegGalleries,requestPresentation=globalThis.fetch,completePresentation=completeGeorgiaPreparedPresentation,now}={}) {
 validateGeorgiaPreparationPlan(plan);validateGeorgiaSourceReference(sourceReference);parserMarketScope('georgia').generationRoot(owner);
 const preserving=isGeorgiaPreservingReference(sourceReference);
 need(preserving===(plan.sourceMode==='provider-preserving'),'source_mode');
 need(storage?.market==='georgia'&&typeof storage.read==='function'&&typeof storage.write==='function'
  &&typeof storage.assertPrivateBucket==='function'&&typeof assertAuthority==='function','capabilities');
 need(path.isAbsolute(root)&&path.isAbsolute(runnerTemp)&&await fs.realpath(runnerTemp)===runnerTemp,'workspace');
 await assertAuthority();need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');
 const sourceRoot=georgiaSavedSourceRoot(sourceReference.identity);
 const scopedSource=root=>Object.freeze({root,assertPrivateBucket:()=>storage.assertPrivateBucket(),read:async key=>{
  parserMarketScope('georgia').key(key);need(typeof key==='string'&&key.startsWith(root),'source_read_scope');
  const row=await storage.read(key);return row.found?row.data:null;
 }});
 const sourceStorage=scopedSource(sourceRoot);
 const openProviderStorage=async reference=>{
  const expected=sourceReference.providerReferences.find(row=>row.sourceId===reference?.sourceId);
  need(expected&&sameProviderReference(reference,expected),'provider_read_scope');
  return scopedSource(expected.sourceRoot);
 };
 const prepared=await prepareGeorgiaSavedGeneration({sourceIdentity:sourceReference.identity,sourceStorage,
  sourceCollectionSha:sourceReference.collectionSha256,openProviderStorage,runtimeRoot,runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  encyclopedia:plan.encyclopedia,outputDirectory:path.join(runnerTemp,'georgia-prepared-'+owner.runId+'-'+owner.attempt),
  generationId:'gen_georgia_'+owner.runId+'_'+owner.attempt,readObject:readObject??createGeorgiaRuntimeReader({environment}),
  ...(preserving&&previousGeneration?{acceptedDetails:{owner,previous:previousGeneration}}:{}),
  requestFx,now,assertAuthority,onProgress,sourceMode:preserving?'preserving':'complete'});
 need(prepared.source.sourceObservedAt===sourceReference.sourceObservedAt&&prepared.source.sourceCount===sourceReference.sourceCount
  &&georgiaSourceMatchesReference(prepared.source,sourceReference)
  &&equal(prepared.source.requiredSourceIds,GEORGIA_PREPARATION_SOURCE_IDS)
  &&prepared.source.providerReferences?.every((row,index)=>sameProviderReference(row,sourceReference.providerReferences[index]))
  &&prepared.source.providerReferences.length===(preserving?1:2),'source_binding');
 const filename=path.join(prepared.paths.directory,'PRICING_CONTEXT.tar.gz');
 await archiveGeorgiaPricingContext({directory:prepared.paths.pricingContext,filename,assertAuthority,
  verifyContext:directory=>openGeorgiaPricingContext({directory,runtimeRoot,expectedReceiptSha256:prepared.context.receiptSha256})});
 const privateStorage=createPrivateParserGenerationStorage({market:'georgia',owner,storage});
 const presentation=await completePresentation({prepared,pricingContextArchive:filename,owner,storage:privateStorage,previousGeneration,
  assertAuthority,request:requestPresentation,openRegGalleries,now,onProgress});
 const empty=prepared.generation.manifest.sourceRows===0&&prepared.generation.manifest.rows===0;
 need(empty?presentation?.presentationPrepared===false&&presentation.presentationStatus==='not_applicable_empty_source'
  &&presentation.galleryRequests===0&&presentation.historicalFxRequests===0&&presentation.generation===prepared.generation
  :presentation?.presentationPrepared===true&&Number.isSafeInteger(presentation.galleryRequests)&&presentation.galleryRequests>0
   &&presentation.historicalFxRequests===1,'presentation_result');
 const generation=presentation.generation,manifest=generation.manifest,files=presentation.files;
 await assertAuthority();
 const sourceBytes=await fs.readFile(files['SOURCE.json']);
 const saved=await savePrivateParserGeneration({market:'georgia',owner,storage:privateStorage,files,
  binding:{market:'georgia',generationId:manifest.generationId,runtimeSha:plan.runtimeSha,
   sourceDescriptorSha256:hash(sourceBytes),generationManifestSha256:generation.manifestSha256},assertAuthority,onProgress});
 const reference={generationId:manifest.generationId,manifestSha256:generation.manifestSha256,
  sourceObservedAt:prepared.source.sourceObservedAt,pricingAsOf:manifest.pricingAsOf,sourceRoot,
  sourceReceiptSha256:sourceReference.collectionSha256,receiptSha256:saved.receiptSha256,runtimeSha:plan.runtimeSha,owner:{...owner}};
 return {reference,paths:files,sourceRows:manifest.sourceRows,rows:manifest.rows,sourceObservedAt:manifest.sourceObservedAt,
  pricingAsOf:manifest.pricingAsOf,prepared:true,published:false,manifest,receipt:saved.receipt,receiptSha256:saved.receiptSha256,
  sourceRequests:0,officialFxRequests:1,galleryRequests:presentation.galleryRequests,historicalFxRequests:presentation.historicalFxRequests,
  presentationPrepared:presentation.presentationPrepared,
  ...(presentation.presentationStatus?{presentationStatus:presentation.presentationStatus}:{}),directory:prepared.paths.directory};
}
