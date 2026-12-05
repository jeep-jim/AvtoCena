import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {prepareGreenSavedGeneration,GREEN_PRICING_RUNTIME_SHA,GREEN_PRICING_RUNTIME_TREE} from './green-prepare.mjs';
import {createGreenRuntimeReader} from './green-runtime-context.mjs';
import {greenSavedSourceRoot} from './green-saved-source.mjs';
import {inspectGreenPricingRuntime,openGreenPricingContext} from './green-pricing-context.mjs';
import {createPrivateParserGenerationStorage} from './parser-market-private-storage.mjs';
import {savePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';

export const GREEN_PREPARATION_PLAN='.github/operations/catalog-next/green-preparation-plan.json';
const execute=promisify(execFile),SHA=/^[a-f0-9]{64}$/;
const systemPath=path.dirname(process.execPath)+':/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';
const encyclopediaPin=Object.freeze({bindingReleaseSha:'83ff17075e9188dcf227c8752dc064248d5f42e0',
 expectedIndexDigest:'bf2c72cb7a260ef093c0a43c2b0dad9c4c9094a4d6dc3811dd0d7f7626b0d72b'});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('green_native_prepare_'+code);};
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

export function validateGreenPreparationPlan(plan) {
 need(plan?.version===1&&plan.market==='green'&&plan.minimumYear===null&&plan.intervalHours===48
  &&plan.runtimeSha===GREEN_PRICING_RUNTIME_SHA&&plan.runtimeTree===GREEN_PRICING_RUNTIME_TREE
  &&plan.encyclopedia?.bindingReleaseSha===encyclopediaPin.bindingReleaseSha
  &&plan.encyclopedia?.expectedIndexDigest===encyclopediaPin.expectedIndexDigest,'plan');
 validateGreenSourceReference(plan.bootstrapSource);return plan;
}
export function validateGreenSourceReference(reference) {
 need(reference&&SHA.test(reference.collectionSha256??'')&&iso(reference.sourceObservedAt)
  &&Number.isSafeInteger(reference.sourceCount)&&reference.sourceCount>=0
  &&Number.isSafeInteger(reference.pageCount)&&reference.pageCount===Math.max(1,Math.ceil(reference.sourceCount/50)),'source_reference');
 greenSavedSourceRoot(reference.identity);return reference;
}
export async function readGreenPreparationPlan(root) {
 const filename=path.join(root,GREEN_PREPARATION_PLAN),info=await fs.lstat(filename);
 need(info.isFile()&&!info.isSymbolicLink(),'plan_file');return validateGreenPreparationPlan(JSON.parse(await fs.readFile(filename,'utf8')));
}
export function greenPricingRuntimeDirectory(runnerTemp) {return path.join(runnerTemp,'green-pricing-runtime-'+GREEN_PRICING_RUNTIME_SHA);}

/** Fixed public Git object and npm lockfile; performed before any storage
 * credential is supplied by the native workflow. No runtime deployment. */
export async function checkoutGreenPricingRuntime({root,runnerTemp,install=true}={}) {
 const plan=await readGreenPreparationPlan(root),directory=greenPricingRuntimeDirectory(runnerTemp);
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
 const inputs=await inspectGreenPricingRuntime({runtimeRoot:directory,runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree});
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
export async function archiveGreenPricingContext({directory,filename,assertAuthority=async()=>{},verifyContext=async()=>{}}={}) {
 need(path.isAbsolute(directory)&&path.isAbsolute(filename)&&!filename.startsWith(directory+path.sep),'archive_scope');
 await assertAuthority();await verifyContext(directory);const before=await inventory(directory);
 need(before.some(row=>row.file==='GREEN_PRICING_CONTEXT.json')&&before.some(row=>row.file==='evidence/baseline/current.json')
  &&before.some(row=>row.file==='evidence/fx/cbr.xml.bin'),'archive_evidence');
 const handle=await fs.open(filename,'wx',0o600);
 try {await new Promise((resolve,reject)=>{
  const child=spawn('/bin/tar',['--format=gnu','--sort=name','--mtime=@0','--owner=0','--group=0','--numeric-owner','-czf','-','-C',directory,'.'],
   {env:{PATH:systemPath},stdio:['ignore',handle.fd,'pipe']});child.stderr.resume();
  child.on('error',()=>reject(Error('green_native_prepare_archive_process')));
  child.on('close',code=>code===0?resolve():reject(Error('green_native_prepare_archive_process')));
 });await handle.sync();}finally{await handle.close();}
 need(equal(before,await inventory(directory)),'archive_changed');
 const verify=await fs.mkdtemp(path.join(path.dirname(filename),'green-context-verify-'));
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
export async function prepareGreenPrivateGeneration({root,runtimeRoot,runnerTemp,plan,owner,storage,sourceReference,
 assertAuthority,onProgress=async()=>{},environment=process.env,readObject,requestFx=globalThis.fetch,now}={}) {
 validateGreenPreparationPlan(plan);validateGreenSourceReference(sourceReference);parserMarketScope('green').generationRoot(owner);
 need(storage?.market==='green'&&typeof storage.read==='function'&&typeof storage.write==='function'
  &&typeof storage.assertPrivateBucket==='function'&&typeof assertAuthority==='function','capabilities');
 need(path.isAbsolute(root)&&path.isAbsolute(runnerTemp)&&await fs.realpath(runnerTemp)===runnerTemp,'workspace');
 await assertAuthority();need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');
 const sourceRoot=greenSavedSourceRoot(sourceReference.identity);
 const sourceStorage={root:sourceRoot,assertPrivateBucket:()=>storage.assertPrivateBucket(),read:async key=>{
  need(typeof key==='string'&&key.startsWith(sourceRoot),'source_read_scope');await assertAuthority();
  const row=await storage.read(key);return row.found?row.data:null;
 }};
 const prepared=await prepareGreenSavedGeneration({sourceIdentity:sourceReference.identity,sourceStorage,
  sourceCollectionSha:sourceReference.collectionSha256,runtimeRoot,runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  encyclopedia:plan.encyclopedia,outputDirectory:path.join(runnerTemp,'green-prepared-'+owner.runId+'-'+owner.attempt),
  generationId:'gen_green_'+owner.runId+'_'+owner.attempt,readObject:readObject??createGreenRuntimeReader({environment}),
  requestFx,now,assertAuthority,onProgress});
 need(prepared.source.sourceObservedAt===sourceReference.sourceObservedAt&&prepared.source.sourceCount===sourceReference.sourceCount
  &&prepared.source.pageCount===sourceReference.pageCount,'source_binding');
 const filename=path.join(prepared.paths.directory,'PRICING_CONTEXT.tar.gz');
 await archiveGreenPricingContext({directory:prepared.paths.pricingContext,filename,assertAuthority,
  verifyContext:directory=>openGreenPricingContext({directory,runtimeRoot,expectedReceiptSha256:prepared.context.receiptSha256})});
 const manifest=prepared.generation.manifest,files=Object.fromEntries(Object.values(manifest.files).map(row=>
  [row.name,path.join(prepared.paths.generation,row.name)]));
 files['GENERATION.json']=prepared.generation.manifestPath;files['PRICING_CONTEXT.tar.gz']=filename;
 const sourceBytes=await fs.readFile(files['SOURCE.json']);
 const saved=await savePrivateParserGeneration({market:'green',owner,storage:createPrivateParserGenerationStorage({market:'green',owner,storage}),files,
  binding:{market:'green',generationId:manifest.generationId,runtimeSha:plan.runtimeSha,
   sourceDescriptorSha256:hash(sourceBytes),generationManifestSha256:prepared.generation.manifestSha256},assertAuthority,onProgress});
 const reference={generationId:manifest.generationId,manifestSha256:prepared.generation.manifestSha256,
  sourceObservedAt:prepared.source.sourceObservedAt,pricingAsOf:manifest.pricingAsOf,sourceRoot,
  sourceReceiptSha256:sourceReference.collectionSha256,receiptSha256:saved.receiptSha256,runtimeSha:plan.runtimeSha,owner:{...owner}};
 return {reference,paths:files,sourceRows:manifest.sourceRows,rows:manifest.rows,sourceObservedAt:manifest.sourceObservedAt,
  pricingAsOf:manifest.pricingAsOf,prepared:true,published:false,manifest,receipt:saved.receipt,receiptSha256:saved.receiptSha256,
  sourceRequests:0,officialFxRequests:1,directory:prepared.paths.directory};
}
