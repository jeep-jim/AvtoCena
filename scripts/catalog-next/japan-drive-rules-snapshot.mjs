// Private inputs and their projections exist only in memory. The only public
// output is the fixed aggregate/digest report below. No app startup or provider IO.
import {createHash,createHmac} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import {gunzipSync,gzipSync} from 'node:zlib';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import * as pureCrypto from 'node:crypto';
import pureAssert from 'node:assert/strict';
import * as pureZlib from 'node:zlib';
import {verifyJapanDriveRulesInvocation} from './japan-drive-rules-snapshot-entry.mjs';

export const PROFILE=Object.freeze({
 version:1,operation:'japan-drive-rules-snapshot-readonly',acceptedReleaseCode:'CODE131',
 researchRuntimeSha:'69cdca83705f61b76d8a11062b68b2cba996a710',
 researchRuntimeTree:'95c8a87c6394905326d9ad9ea7e82f2a726e0e0f',
 acceptedRuntimeSha:'cddbf8b56612f71b4a18f55417adde16704109ad',
 acceptedRuntimeTree:'6bf127fe2e950022ab0827ad425acb79845d3261',
 acceptedNativeSourceComparisonSha256:'a5a650db66b909adb70f5bf39fe5356f97b90dded64b9bfcfed96559037230db',
 indexDigest:'bf2c72cb7a260ef093c0a43c2b0dad9c4c9094a4d6dc3811dd0d7f7626b0d72b',
 indexContentSha256:'66cc4ce64e0469daad2991251f88887dcd3a07cc26510ca1b58696bcea348a3c',
 indexDecodedBytes:122298260,
 measurementSourceSha256:'117cfe6a6691f9fb206a7c8ec062754f01d4905d9280c36b5abfcaceaf3ad399',
});
// Historical accepted baseline, verified from the exact CODE131 cycle bytes.
// This is not a claim that research69 (or this baseline) is currently installed.
export const ACCEPTED_RELEASE=Object.freeze({
 status:'accepted',releaseCode:'CODE131',runId:'48200130860',
 controllerSha:'d4b6cfdc8ef01443a45757232fb95807ad3d3dee',
 markerSha:'563a505a8e6c12d74d645d9a1986169b4cbea28b',
 imageId:'sha256:97c51cdbbb1543d18f05f8ab7ac36dbc772d653b73c28ef27600b773b6793693',
 acceptanceReceiptSha256:'1a5b9ec474fbe019a6257b2dfe7ca40d0d869503f74eae4fdcf06131e8e40c89',
 finishedAt:'2026-12-09T01:40:22.995Z',leaseReleased:true,retentionPreserved:true,
 runtimeSha:PROFILE.acceptedRuntimeSha,runtimeTree:PROFILE.acceptedRuntimeTree,
});
export const LIMIT=Object.freeze({
 objects:3,totalMs:180000,requestMs:30000,indexBytes:256*1024*1024,editorialBytes:8*1024*1024,
 bodyReads:65536,modules:64,moduleBytes:256*1024,sourceBytes:1024*1024,bundleBytes:1024*1024,
 compileMs:5000,projectMs:15000,reportBytes:4*1024*1024,projectionBytes:4*1024*1024,
 modelBuckets:100000,facts:1000000,editorialEntries:50000,
});
export const OBJECTS=Object.freeze([
 {role:'editorialBefore',key:'catalog-editorial/current.json',maxBytes:LIMIT.editorialBytes},
 {role:'index',key:'knowledge/encyclopedia/calculation-indexes/'+PROFILE.indexDigest+'.json',maxBytes:LIMIT.indexBytes},
 {role:'editorialAfter',key:'catalog-editorial/current.json',maxBytes:LIMIT.editorialBytes},
].map(Object.freeze));
const ERROR_CODES=new Set(['arguments','release_binding_pending','release_binding_invalid','invocation_invalid',
 'runtime_pin_mismatch','runtime_source_changed','native_baseline_mismatch','module_scope','module_limit','bundle_unavailable',
 'compiler_failed','projection_invalid','configuration_unavailable','deadline','transport_unavailable',
 'input_missing','object_limit','encoding_invalid','body_invalid','metadata_unavailable',
 'index_binding','index_schema','editorial_schema','editorial_changed','output_schema','output_limit']);
export class DriveRulesError extends Error{constructor(code){super(code);this.code=code;}}
const need=(value,code)=>{if(!value)throw new DriveRulesError(code);};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const own=(value,key)=>Object.hasOwn(value,key);
const exact=(value,keys)=>record(value)&&Object.keys(value).length===keys.length&&keys.every(key=>own(value,key));
const hash=value=>createHash('sha256').update(value).digest('hex');
const hash64=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const sha40=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const finiteInt=(value,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(value)&&value>=0&&value<=max;
const str=(value,max=256)=>typeof value==='string'&&value.length>0&&value.length<=max&&!/[\u0000-\u001f\u007f]/u.test(value);
const safeCode=error=>ERROR_CODES.has(error?.code)?error.code:'compiler_failed';
const checkTime=(deadline,now)=>need(Number.isFinite(now())&&now()<deadline,'deadline');
const at=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)?Date.parse(value):NaN;
const exec=promisify(execFile);
const noCredentialEnvironment=()=>need(!['REGCLOUD_S3_ACCESS_KEY_ID','REGCLOUD_S3_SECRET_ACCESS_KEY']
 .some(key=>Object.hasOwn(process.env,key)),'configuration_unavailable');

export function assertAcceptedRelease(binding=ACCEPTED_RELEASE){
 need(binding?.status!=='pending','release_binding_pending');
 need(exact(binding,Object.keys(ACCEPTED_RELEASE))&&Object.keys(ACCEPTED_RELEASE).every(key=>binding[key]===ACCEPTED_RELEASE[key])
  &&binding.status==='accepted'&&/^[1-9][0-9]{6,19}$/.test(binding.runId??'')
  &&sha40(binding.controllerSha)&&sha40(binding.markerSha)&&/^sha256:[a-f0-9]{64}$/.test(binding.imageId??'')
  &&hash64(binding.acceptanceReceiptSha256)&&binding.runtimeSha===PROFILE.acceptedRuntimeSha
  &&binding.runtimeTree===PROFILE.acceptedRuntimeTree&&binding.releaseCode===PROFILE.acceptedReleaseCode
  &&Number.isFinite(at(binding.finishedAt))&&binding.leaseReleased===true&&binding.retentionPreserved===true,
 'release_binding_invalid');
 return hash(JSON.stringify(binding));
}

// This function is compiled together with the exact native helpers. It models
// only the chassis branch: source/grade/text precedence is not a vehicle count.
function nativeGroupProjection(index){
 const groups=japanDriveGroups(index);
 return groups.map(group=>{
  const registryDrive=lookupJapanChassisDrive(group.make,group.chassis)||null;
  const consensusDrive=group.drive||null;
  const blockReason=!consensusDrive?'chassis_incomplete'
   :registryDrive&&registryDrive!==consensusDrive?'chassis_conflict':null;
  const resolvedDrive=blockReason?null:consensusDrive||registryDrive;
  return {make:group.make,model:group.model,year:group.year,chassis:group.chassis,
   consensusDrive,registryDrive,resolvedDrive,blockReason,
   awdBefore:registryDrive==='awd',awdAfter:resolvedDrive==='awd'};
 });
}
function nativeMeasurementInputs(){
 const pairs=new Map();
 for(const row of japanChassisDriveRows()){
  const make=japanChassisDriveMakeKey(row.make),chassis=japanChassisCode(row.chassisCode);
  pairs.set(make+'\0'+chassis,{make,chassis,drive:lookupJapanChassisDrive(make,chassis)||null});
 }
 const exclusions=[japanMakeSqlExclusion(),motorcycleSqlExclusion()];
 if(!exclusions.every(value=>/^marka_name not in \('[A-Z0-9 -]+'(?:,'[A-Z0-9 -]+')*\)$/.test(value)))throw Error('projection_invalid');
 const sourceExcludedMakes=[...new Set(exclusions.flatMap(value=>[...value.matchAll(/'([^']+)'/g)].map(match=>match[1])))];
 return {registryComplete:true,groupsComplete:true,editorialComplete:true,registryPairs:[...pairs.values()],
  sourceExcludedMakes,heavyFamilies:heavyVehicleFamilies,yearFrom:JAPAN_MIN_MODEL_YEAR};
}
const ENTRY=[
 "import {japanDriveGroups,resolveJapanDrive} from './apps/web/lib/catalog/japan-drive.ts';",
 "import {lookupJapanChassisDrive,japanChassisDriveRows,japanChassisDriveMakeKey,japanChassisCode} from './apps/web/lib/encyclopedia/japan-chassis-drive.ts';",
 "import {editorialSpecificationOptions} from './apps/web/lib/catalog/editorial-specifications.ts';",
 "import {japanMakeSqlExclusion} from './apps/web/lib/catalog/japan-vehicle-policy.ts';",
 "import {motorcycleSqlExclusion} from './apps/web/lib/catalog/motorcycle-policy.ts';",
 "import {heavyVehicleFamilies} from './apps/web/lib/catalog/heavy-vehicle-families.ts';",
 "import {JAPAN_MIN_MODEL_YEAR} from './apps/web/lib/catalog/japan-year-policy.ts';",
 "import {measureJapanDriveAtomicPrototype,measureJapanAnnualAdmissionRisk} from './controller-measurement.mjs';",
 'export '+nativeGroupProjection.toString(),
 nativeMeasurementInputs.toString(),
 'export const measure=(groups,editorialExceptions,yearTo)=>measureJapanDriveAtomicPrototype({...nativeMeasurementInputs(),groups,editorialExceptions,yearTo});',
 'export const annualRisk=(index,yearTo)=>measureJapanAnnualAdmissionRisk(index,{indexComplete:true,yearFrom:JAPAN_MIN_MODEL_YEAR,yearTo});',
 'export const decision=(offer,index)=>resolveJapanDrive(offer,index);',
 'export const registryRows=()=>japanChassisDriveRows();',
 'export const editorialOptions=editorialSpecificationOptions;',
].join('\n');
const ROOT_SOURCES=Object.freeze([
 'apps/web/lib/catalog/japan-drive.ts',
 'apps/web/lib/catalog/editorial-specifications.ts',
 'apps/web/lib/catalog/japan-vehicle-policy.ts',
 'apps/web/lib/catalog/motorcycle-policy.ts',
 'apps/web/lib/catalog/heavy-vehicle-families.ts',
 'apps/web/lib/catalog/japan-year-policy.ts',
 'apps/web/lib/encyclopedia/japan-chassis-drive.ts',
 'apps/web/lib/encyclopedia/japan-chassis-drive/manifest.ts',
]);
const permittedSource=file=>ROOT_SOURCES.includes(file)
 ||/^apps\/web\/lib\/encyclopedia\/japan-chassis-drive\/part-[0-9]{4}\.json$/.test(file);

export async function bundleDriveRulesCompiler({files,readSource,measurementSource,deadline=Date.now()+LIMIT.totalMs,now=Date.now}){
 need(files instanceof Set&&typeof readSource==='function','arguments');
 need(typeof measurementSource==='string'&&hash(measurementSource)===PROFILE.measurementSourceSha256,'module_scope');
 let sourceBytes=0;const sources=new Map();
 try{
  const compiled=await build({stdin:{contents:ENTRY,sourcefile:'drive-rules-entry.ts',loader:'ts'},
   bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent',treeShaking:true,tsconfigRaw:{},
   plugins:[{name:'pinned-drive-rules-no-io',setup(b){
    b.onResolve({filter:/.*/},args=>{
     checkTime(deadline,now);
     if(args.importer==='controller-measurement.mjs'&&['node:assert/strict','node:crypto','node:zlib'].includes(args.path)){
      return {path:args.path,external:true};
     }
     need(args.path.startsWith('./')||args.path.startsWith('../'),'module_scope');
     const relative=path.posix.normalize(path.posix.join(args.importer?path.posix.dirname(args.importer):'.',args.path));
     if(relative==='controller-measurement.mjs')return {path:relative,namespace:'measurement'};
     const found=[relative,relative+'.ts',relative+'.json',relative+'/index.ts'].find(file=>files.has(file));
     need(found&&!found.includes('\\')&&permittedSource(found),'module_scope');
     return {path:found,namespace:'pinned'};
    });
    b.onLoad({filter:/.*/,namespace:'measurement'},()=>({contents:measurementSource,loader:'js'}));
    b.onLoad({filter:/.*/,namespace:'pinned'},async args=>{
     checkTime(deadline,now);
     if(!sources.has(args.path)){
      need(sources.size<LIMIT.modules,'module_limit');
      const source=await readSource(args.path);
      need(typeof source==='string'&&Buffer.byteLength(source)<=LIMIT.moduleBytes,'module_limit');
      sourceBytes+=Buffer.byteLength(source);need(sourceBytes<=LIMIT.sourceBytes,'module_limit');
      sources.set(args.path,source);
     }
     return {contents:sources.get(args.path),loader:args.path.endsWith('.json')?'json':'ts'};
    });
   }}]});
  const source=compiled.outputFiles?.[0]?.text;
  need(typeof source==='string'&&Buffer.byteLength(source)<=LIMIT.bundleBytes,'module_limit');
  need(ROOT_SOURCES.every(file=>sources.has(file)),'module_scope');
  let blockedIoAttempts=0;
  const denied=()=>{blockedIoAttempts++;throw new DriveRulesError('module_scope');};
  const module={exports:{}};
  const pureModules={'node:crypto':Object.freeze({createHash:pureCrypto.createHash}),
   'node:assert/strict':Object.freeze({equal:pureAssert.equal,deepEqual:pureAssert.deepEqual}),
   'node:zlib':Object.freeze({deflateSync:pureZlib.deflateSync,inflateSync:pureZlib.inflateSync})};
  const context=vm.createContext({module,exports:module.exports,Buffer,URLSearchParams,fetch:denied,
   require:name=>own(pureModules,name)?pureModules[name]:denied(),
   console:Object.freeze({log:denied,warn:denied,error:denied,info:denied,debug:denied})},
   {codeGeneration:{strings:false,wasm:false}});
  new vm.Script(source,{filename:'pinned-japan-drive-rules'}).runInContext(context,{timeout:LIMIT.compileMs});
  need(['nativeGroupProjection','decision','registryRows','measure','annualRisk'].every(key=>typeof module.exports[key]==='function')
   &&record(module.exports.editorialOptions),'bundle_unavailable');
  const call=(method,args)=>{
   checkTime(deadline,now);context.privateArgs=args;
   try{
    const result=new vm.Script('module.exports.'+method+'(...privateArgs)').runInContext(context,
     {timeout:Math.max(1,Math.min(LIMIT.projectMs,deadline-now()))});
    need(blockedIoAttempts===0,'module_scope');checkTime(deadline,now);return result;
   }catch(error){throw new DriveRulesError(blockedIoAttempts?'module_scope':safeCode(error));}
   finally{delete context.privateArgs;}
  };
  const sourceAudit={moduleCount:sources.size,sourceBytes,bundleBytes:Buffer.byteLength(source),
   measurementSourceSha256:PROFILE.measurementSourceSha256,
   nativeSourcesEqual:false,acceptedModuleCount:0,acceptedSourceComparisonSha256:null,
   bundleSha256:hash(source),sourceManifestSha256:hash(JSON.stringify([...sources].map(([file,value])=>({file,sha256:hash(value)}))
    .sort((a,b)=>a.file<b.file?-1:a.file>b.file?1:0))),blockedIoAttempts};
  return {sourceAudit,project:index=>call('nativeGroupProjection',[index]),
   decision:(offer,index)=>call('decision',[offer,index]),registryRows:()=>call('registryRows',[]),
   measure:(groups,editorial,yearTo)=>call('measure',[groups,editorial,yearTo]),
   annualRisk:(index,yearTo)=>call('annualRisk',[index,yearTo]),
   editorialOptions:module.exports.editorialOptions};
 }catch(error){
  if(error instanceof DriveRulesError)throw error;
  // Esbuild diagnostics can contain source text. Never forward them to stdout.
  const codes=error?.errors?.map(value=>value?.detail?.code)||[];
  throw new DriveRulesError(codes.find(code=>ERROR_CODES.has(code))||'bundle_unavailable');
 }
}
/** Compare the actual loaded source, not a guessed directory/diff allowlist.
 * The new controller measurement helper is separately bound and is not claimed
 * to be part of the accepted application. Native source equality covers all
 * and only the native modules that esbuild actually requests. */
export async function readEquivalentNativeSource(file,{readBlob,comparisons}){
 need(permittedSource(file)&&typeof readBlob==='function'&&comparisons instanceof Map,'module_scope');
 let research,accepted;
 try{[research,accepted]=await Promise.all([readBlob(PROFILE.researchRuntimeSha,file),readBlob(PROFILE.acceptedRuntimeSha,file)]);}
 catch{throw new DriveRulesError('native_baseline_mismatch');}
 need(Buffer.isBuffer(research)&&Buffer.isBuffer(accepted)&&research.length>0
  &&research.length<=LIMIT.moduleBytes&&research.equals(accepted),'native_baseline_mismatch');
 const row={file,equal:true,bytes:research.length,sha256:hash(research)};
 need(!comparisons.has(file)||JSON.stringify(comparisons.get(file))===JSON.stringify(row),'native_baseline_mismatch');
 comparisons.set(file,row);
 try{return new TextDecoder('utf-8',{fatal:true}).decode(research);}
 catch{throw new DriveRulesError('native_baseline_mismatch');}
}
export async function prepareDriveRulesRuntime(runtimeRoot,{deadline=Date.now()+LIMIT.totalMs,now=Date.now}={}){
 noCredentialEnvironment();
 need(typeof runtimeRoot==='string'&&path.isAbsolute(runtimeRoot),'arguments');
 assertAcceptedRelease();
 const git=async(args,binary=false)=>{
  checkTime(deadline,now);
  try{return (await exec('git',['-c','core.fsmonitor=false','-C',runtimeRoot,...args],{
   encoding:binary?'buffer':'utf8',timeout:Math.max(1,Math.min(LIMIT.compileMs,deadline-now())),maxBuffer:LIMIT.moduleBytes,
   env:{PATH:process.env.PATH,LANG:'C.UTF-8',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
    GIT_OPTIONAL_LOCKS:'0',GIT_NO_REPLACE_OBJECTS:'1'}})).stdout;}
  catch{throw new DriveRulesError('runtime_pin_mismatch');}
 };
 const verify=async()=>{
  const identity=(await git(['rev-parse','HEAD','HEAD^{tree}'])).trim().split('\n');
  need(identity[0]===PROFILE.researchRuntimeSha&&identity[1]===PROFILE.researchRuntimeTree,'runtime_pin_mismatch');
  need(!(await git(['status','--porcelain','--untracked-files=no'])).trim(),'runtime_source_changed');
  const baseline=(await git(['rev-parse',PROFILE.acceptedRuntimeSha,PROFILE.acceptedRuntimeSha+'^{tree}'])).trim().split('\n');
  need(baseline[0]===PROFILE.acceptedRuntimeSha&&baseline[1]===PROFILE.acceptedRuntimeTree,'native_baseline_mismatch');
  const parents=(await git(['cat-file','commit',PROFILE.researchRuntimeSha])).split('\n\n',1)[0]
   .split('\n').filter(line=>line.startsWith('parent '));
  need(parents.length===1&&parents[0]==='parent '+PROFILE.acceptedRuntimeSha,'native_baseline_mismatch');
 };
 await verify();
 const fileSet=async ref=>new Set((await git(['ls-tree','-r','-z',ref,'--',...ROOT_SOURCES,
  'apps/web/lib/encyclopedia/japan-chassis-drive'])).split('\0').filter(Boolean).map(row=>{
   const match=row.match(/^100644 blob [a-f0-9]{40}\t(.+)$/);need(match,'native_baseline_mismatch');return match[1];
  }));
 const [files,acceptedFiles]=await Promise.all([fileSet(PROFILE.researchRuntimeSha),fileSet(PROFILE.acceptedRuntimeSha)]);
 const comparisons=new Map();
 const compiler=await bundleDriveRulesCompiler({files,deadline,now,
  measurementSource:await readFile(new URL('./japan-drive-count-atomic-measure.mjs',import.meta.url),'utf8'),
  readSource:file=>{
   need(acceptedFiles.has(file),'native_baseline_mismatch');
   return readEquivalentNativeSource(file,{comparisons,readBlob:(ref,file)=>git(['show',ref+':'+file],true)});
  }});
 await verify();need(comparisons.size===compiler.sourceAudit.moduleCount&&comparisons.size===52,'native_baseline_mismatch');
 const compared=[...comparisons.values()].sort((a,b)=>a.file<b.file?-1:a.file>b.file?1:0);
 need(hash(JSON.stringify(compared))===PROFILE.acceptedNativeSourceComparisonSha256,'native_baseline_mismatch');
 return {...compiler,sourceAudit:{...compiler.sourceAudit,nativeSourcesEqual:true,acceptedModuleCount:comparisons.size,
  acceptedSourceComparisonSha256:hash(JSON.stringify(compared))}};
}

const MARKETS=['japan','china','korea','uae','europe','georgia'];
const allowedKeys=(value,keys)=>record(value)&&Object.keys(value).every(key=>keys.includes(key));
const SCHEMA_COUNT_KEYS=['modelBuckets','visitedBuckets','facts','ignoredRootFields','ignoredFactMetadataFields',
 'ignoredConstraintFields','ignoredValueFields','ignoredSourceMetadataFields','nonIntegerYearFacts',
 'nonRecordConstraintsFacts','missingSourcesFacts','missingValuesFacts','structuredIdentityFacts',
 'structuredDriveFacts','nonBooleanCompleteFacts','nonArrayMarketsFacts','structuredAnnualValueFacts'];
const SCHEMA_CATEGORIES=['metadata','raw_binding','root_container','version','models_container','bucket_limit',
 'bucket_array','fact_limit','fact_container','constraints_unreadable','semantic_digest','deadline',
 'native_projection_execution','native_projection_shape'];
const SCHEMA_STAGES=['not_started','metadata','raw_binding','root','models','facts','semantic_digest','native_projection','complete'];
export function emptySchemaDiagnostics(){return {version:1,scope:'native-drive-and-annual-risk-inputs',status:'not_started',
 stage:'not_started',category:null,rawBindingVerified:false,semanticDigestVerified:false,nativeProjectionVerified:false,
 counts:Object.fromEntries(SCHEMA_COUNT_KEYS.map(key=>[key,0]))};}
function schemaFailure(diagnostics,category,code='index_schema'){
 diagnostics.status='rejected';diagnostics.category=category;throw new DriveRulesError(code);
}
function validMetadata(envelope,role,now){
 need(exact(envelope,['value','metadata'])&&exact(envelope.metadata,
  ['role','contentSha256','lastModified','receivedBytes','decodedBytes']),'metadata_unavailable');
 const m=envelope.metadata;
 need(m.role===role&&hash64(m.contentSha256)&&Number.isFinite(at(m.lastModified))&&at(m.lastModified)<=now
  &&finiteInt(m.receivedBytes,LIMIT.indexBytes)&&m.receivedBytes>0
  &&finiteInt(m.decodedBytes,LIMIT.indexBytes)&&m.decodedBytes>0,'metadata_unavailable');
 return m;
}
export function validateDriveIndex(envelope,profile=PROFILE,{deadline=Date.now()+LIMIT.totalMs,now=Date.now,
 diagnostics=emptySchemaDiagnostics()}={}){
 const require=(value,category,code)=>{if(!value)schemaFailure(diagnostics,category,code);};
 try{
  diagnostics.status='checking';diagnostics.stage='metadata';
  const metadata=validMetadata(envelope,'index',now()),index=envelope.value;
  diagnostics.stage='raw_binding';
  require(metadata.contentSha256===profile.indexContentSha256&&metadata.decodedBytes===profile.indexDecodedBytes,'raw_binding','index_binding');
  diagnostics.rawBindingVerified=true;diagnostics.stage='root';
  require(record(index),'root_container');require(index.version===1,'version');
  require(index.digest===profile.indexDigest&&hash64(index.digest),'semantic_digest','index_binding');
  require(record(index.models),'models_container');
  diagnostics.counts.ignoredRootFields=Object.keys(index).filter(key=>!['version','digest','models'].includes(key)).length;
  diagnostics.stage='semantic_digest';checkTime(deadline,now);
  require(hash(JSON.stringify(index.models))===index.digest,'semantic_digest','index_binding');checkTime(deadline,now);
  diagnostics.semanticDigestVerified=true;diagnostics.stage='models';
  const keys=Object.keys(index.models),counts=diagnostics.counts;counts.modelBuckets=keys.length;
  require(keys.length<=LIMIT.modelBuckets,'bucket_limit');
  const ignored=(value,used)=>record(value)?Object.keys(value).filter(key=>!used.includes(key)).length:0;
  for(const key of keys){
   counts.visitedBuckets++;require(Array.isArray(index.models[key]),'bucket_array');diagnostics.stage='facts';
   for(const fact of index.models[key]){
    if((++counts.facts&1023)===0)checkTime(deadline,now);
    require(counts.facts<=LIMIT.facts,'fact_limit');require(record(fact),'fact_container');
    // Native reads constraints.chassisCode before its continue condition.
    // Other fields are passed unchanged; unknown drive/markets/complete values
    // remain native blockers instead of being dropped or normalized here.
    require(fact.constraints!==null&&fact.constraints!==undefined,'constraints_unreadable');
    counts.ignoredFactMetadataFields+=ignored(fact,['make','model','year','constraints','values','sources','chassisDriveComplete']);
    counts.ignoredConstraintFields+=ignored(fact.constraints,['chassisCode']);
    counts.ignoredValueFields+=ignored(fact.values,['drive','bodyType','grossVehicleWeightKg']);
    counts.ignoredSourceMetadataFields+=ignored(fact.sources,['drive'])+ignored(fact.sources?.drive,['markets']);
    counts.nonIntegerYearFacts+=Number(!Number.isInteger(fact.year));
    counts.nonRecordConstraintsFacts+=Number(!record(fact.constraints));
    counts.missingSourcesFacts+=Number(fact.sources===null||fact.sources===undefined);
    counts.missingValuesFacts+=Number(fact.values===null||fact.values===undefined);
    counts.structuredIdentityFacts+=Number([fact.make,fact.model,fact.constraints.chassisCode].some(value=>value!==null&&typeof value==='object'));
    counts.structuredDriveFacts+=Number(fact.values?.drive!==null&&typeof fact.values?.drive==='object');
    counts.nonBooleanCompleteFacts+=Number(own(fact,'chassisDriveComplete')&&typeof fact.chassisDriveComplete!=='boolean');
    const markets=fact.sources?.drive?.markets;
    counts.nonArrayMarketsFacts+=Number(markets!==undefined&&!Array.isArray(markets));
    counts.structuredAnnualValueFacts+=Number([fact.values?.bodyType,fact.values?.grossVehicleWeightKg].some(value=>value!==null&&typeof value==='object'));
   }
  }
  checkTime(deadline,now);diagnostics.status='validated';diagnostics.stage='complete';
  return {index,counts:{modelBuckets:keys.length,facts:counts.facts}};
 }catch(error){
  diagnostics.status='rejected';diagnostics.category??=error?.code==='deadline'?'deadline':'metadata';throw error;
 }
}

const EDITORIAL_KEYS=['id','market','sourceId','sourceOfferId','make','model','title','photos','status','reason',
 'specifications','sellerPrice','version','updatedAt','updatedBy','updatedByName','originalTitle','originalPhoto'];
const UNKNOWN_COUNTS=['unknownSpecificationEntries','invalidDriveEntries','invalidBodyEntries','invalidOtherSpecificationEntries',
 'unsupportedEditorialIdentityEntries'];
const emptyUnsupported=()=>Object.fromEntries(UNKNOWN_COUNTS.map(key=>[key,0]));
export function projectJapanEditorial(envelope,options,role='editorialBefore',now=Date.now()){
 validMetadata(envelope,role,now);const value=envelope.value;
 need(exact(value,['revision','entries'])&&str(value.revision,128)&&record(value.entries),'editorial_schema');
 const entries=Object.entries(value.entries);need(entries.length<=LIMIT.editorialEntries,'editorial_schema');
 const projected=[],unsupported=emptyUnsupported();
 const counts={japanEntries:0,hiddenEntries:0,driveOverrides:0,bodyOverrides:0,otherFilterOverrides:0,priceOverrides:0};
 for(const [key,row] of entries){
  need(allowedKeys(row,EDITORIAL_KEYS)&&str(key,512)&&row.id===key
   &&str(row.sourceId,128)&&str(row.sourceOfferId,512)&&MARKETS.includes(row.market)
   &&['visible','hidden','archived'].includes(row.status),'editorial_schema');
  for(const field of ['make','model','title','reason','version','updatedAt','updatedBy','updatedByName','originalTitle','originalPhoto']){
   need(!own(row,field)||typeof row[field]==='string'&&row[field].length<=16384,'editorial_schema');
  }
  need(!own(row,'photos')||row.photos===null||Array.isArray(row.photos)&&row.photos.length<=100
   &&row.photos.every(photo=>typeof photo==='string'&&photo.length<=16384),'editorial_schema');
  need(!own(row,'specifications')||record(row.specifications),'editorial_schema');
  need(!own(row,'sellerPrice')||row.sellerPrice===null||exact(row.sellerPrice,['amount','currency'])
   &&Number.isFinite(row.sellerPrice.amount)&&row.sellerPrice.amount>0&&str(row.sellerPrice.currency,8),'editorial_schema');
  if(row.market!=='japan'||row.sourceId!=='ajes_japan_feed')continue;
  counts.japanEntries++;
  if(!/^[A-Za-z0-9_-]{1,64}$/.test(row.sourceOfferId)||key!=='ajes-stats-'+row.sourceOfferId){
   unsupported.unsupportedEditorialIdentityEntries++;
  }
  const specs=row.specifications||{},keys=Object.keys(specs);
  if(keys.some(k=>!['drive','bodyType','transmission','color'].includes(k)))unsupported.unknownSpecificationEntries++;
  const drive=own(specs,'drive')&&options.drive.some(([value])=>value===specs.drive)?specs.drive:null;
  const bodyType=own(specs,'bodyType')&&options.bodyType.some(([value])=>value===specs.bodyType)?specs.bodyType:null;
  if(own(specs,'drive')&&!drive)unsupported.invalidDriveEntries++;
  if(own(specs,'bodyType')&&!bodyType)unsupported.invalidBodyEntries++;
  if(own(specs,'transmission')&&!options.transmission.some(([value])=>value===specs.transmission)
   ||own(specs,'color')&&(!str(specs.color,60)))unsupported.invalidOtherSpecificationEntries++;
  if(own(specs,'transmission')||own(specs,'color'))counts.otherFilterOverrides++;
  if(row.sellerPrice)counts.priceOverrides++;
  if(row.status!=='visible')counts.hiddenEntries++;
  if(drive)counts.driveOverrides++;
  if(bodyType)counts.bodyOverrides++;
  if(row.status!=='visible'||drive||bodyType)projected.push({id:key,market:'japan',sourceId:row.sourceId,
   sourceOfferId:row.sourceOfferId,status:row.status,drive,bodyType});
 }
 projected.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return {revision:value.revision,entries:projected,counts,unsupported};
}
const DRIVE_VALUES=[null,'awd','fwd','rwd'];
export function validateGroupProjection(groups){
 need(Array.isArray(groups)&&groups.length<=LIMIT.facts,'projection_invalid');
 const identities=new Set();
 for(const row of groups){
  need(exact(row,['make','model','year','chassis','consensusDrive','registryDrive','resolvedDrive','blockReason','awdBefore','awdAfter'])
   &&str(row.make,512)&&str(row.model,512)&&str(row.chassis,4096)&&Number.isSafeInteger(row.year)
   &&['consensusDrive','registryDrive','resolvedDrive'].every(key=>DRIVE_VALUES.includes(row[key]))
   &&[null,'chassis_incomplete','chassis_conflict'].includes(row.blockReason)
   &&row.awdBefore===(row.registryDrive==='awd')&&row.awdAfter===(row.resolvedDrive==='awd'),'projection_invalid');
  const key=JSON.stringify([row.make,row.model,row.year,row.chassis]);
  need(!identities.has(key),'projection_invalid');identities.add(key);
  const reason=!row.consensusDrive?'chassis_incomplete'
   :row.registryDrive&&row.registryDrive!==row.consensusDrive?'chassis_conflict':null;
  need(row.blockReason===reason&&row.resolvedDrive===(reason?null:row.consensusDrive||row.registryDrive),'projection_invalid');
 }
 return [...groups].sort((a,b)=>{
  const x=JSON.stringify([a.make,a.model,a.year,a.chassis]),y=JSON.stringify([b.make,b.model,b.year,b.chassis]);
  return x<y?-1:x>y?1:0;
 });
}

const encode=value=>encodeURIComponent(value).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const hmac=(key,value)=>createHmac('sha256',key).update(value).digest();
const cancel=body=>{try{void body?.cancel().catch(()=>{});}catch{}};
const parse=bytes=>{
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
 catch{throw new DriveRulesError('body_invalid');}
};
export function takeDriveRulesCredentials(environment){
 const captured={REGCLOUD_S3_ACCESS_KEY_ID:environment?.REGCLOUD_S3_ACCESS_KEY_ID,
  REGCLOUD_S3_SECRET_ACCESS_KEY:environment?.REGCLOUD_S3_SECRET_ACCESS_KEY};
 delete process.env.REGCLOUD_S3_ACCESS_KEY_ID;delete process.env.REGCLOUD_S3_SECRET_ACCESS_KEY;
 return captured;
}
export const newCounters=()=>({objectGets:0,acceptedResponseBytes:0,decodedBytes:0,objectEvidence:[],
 supplierRequests:0,hostRequests:0,storageWrites:0,bucketListings:0,historyReads:0});
/** Three fixed GET-only capabilities; no retry, fallback, key input or binding alias. */
export function createDriveRulesReader({environment,fetcher=globalThis.fetch,now=Date.now,
 deadline=now()+LIMIT.totalMs,counters=newCounters(),requestMs=LIMIT.requestMs}){
 const access=environment?.REGCLOUD_S3_ACCESS_KEY_ID,secret=environment?.REGCLOUD_S3_SECRET_ACCESS_KEY;
 need(typeof access==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(access)
  &&typeof secret==='string'&&secret.length>=16&&secret.length<=256,'configuration_unavailable');
 need(Number.isSafeInteger(requestMs)&&requestMs>0&&requestMs<=LIMIT.requestMs,'arguments');
 let position=0;
 return async role=>{
  const definition=OBJECTS[position];need(definition&&role===definition.role,'object_limit');position++;
  checkTime(deadline,now);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),Math.max(1,Math.min(requestMs,deadline-now())));
  let response,reader,onAbort,received=0,pulls=0;
  const interrupted=new Promise((_,reject)=>{
   onAbort=()=>reject(new DriveRulesError('deadline'));controller.signal.addEventListener('abort',onAbort,{once:true});
  });interrupted.catch(()=>{});
  const live=()=>{checkTime(deadline,now);need(!controller.signal.aborted,'deadline');};
  try{
   const url=new URL('https://s3.regru.cloud/avtocena-staging-8120751/'
    +('migration-staging/full-20261011/'+definition.key).split('/').map(encode).join('/'));
   const stamp=new Date(now()).toISOString().replace(/[:-]|\.\d{3}/g,''),day=stamp.slice(0,8);
   const scope=day+'/us-east-1/s3/aws4_request',payload=hash('');
   const headers={host:url.host,'x-amz-content-sha256':payload,'x-amz-date':stamp};
   const names=Object.keys(headers).sort(),canonicalHeaders=names.map(name=>name+':'+headers[name]+'\n').join('');
   const canonical=['GET',url.pathname,'',canonicalHeaders,names.join(';'),payload].join('\n');
   const signing=hmac(hmac(hmac(hmac('AWS4'+secret,day),'us-east-1'),'s3'),'aws4_request');
   headers.authorization='AWS4-HMAC-SHA256 Credential='+access+'/'+scope+', SignedHeaders='+names.join(';')
    +', Signature='+createHmac('sha256',signing).update(['AWS4-HMAC-SHA256',stamp,scope,hash(canonical)].join('\n')).digest('hex');
   headers['accept-encoding']='identity';live();counters.objectGets++;
   response=await Promise.race([Promise.resolve(fetcher(url,{method:'GET',headers,redirect:'error',signal:controller.signal})).then(value=>{
    if(controller.signal.aborted){cancel(value.body);throw new DriveRulesError('deadline');}return value;
   }),interrupted]);live();
   need(response.status!==404,'input_missing');
   need(response.status===200&&!response.redirected&&(!response.url||response.url===url.href),'transport_unavailable');
   const encoding=response.headers.get('content-encoding')||'identity',declared=response.headers.get('content-length');
   need(['identity','gzip'].includes(encoding),'encoding_invalid');
   need(declared===null||/^\d{1,10}$/.test(declared)&&Number(declared)>0&&Number(declared)<=definition.maxBytes,'object_limit');
   const modifiedAt=Date.parse(response.headers.get('last-modified')??'');
   need(Number.isFinite(modifiedAt)&&modifiedAt<=now(),'metadata_unavailable');
   reader=response.body?.getReader();need(reader,'body_invalid');const chunks=[];
   while(true){
    live();need(++pulls<=LIMIT.bodyReads,'object_limit');
    const item=await Promise.race([reader.read(),interrupted]);live();if(item.done)break;
    need(item.value instanceof Uint8Array&&received+item.value.byteLength<=definition.maxBytes,'object_limit');
    received+=item.value.byteLength;chunks.push(item.value);
   }
   let body=Buffer.concat(chunks,received);
   if(encoding==='gzip'&&body[0]===0x1f&&body[1]===0x8b){
    need(declared===null||received===Number(declared),'body_invalid');
    try{body=gunzipSync(body,{maxOutputLength:definition.maxBytes});}catch{throw new DriveRulesError('body_invalid');}
   }else if(encoding==='identity')need(declared===null||received===Number(declared),'body_invalid');
   live();need(body.length>0&&body.length<=definition.maxBytes,'object_limit');
   const metadata={role,contentSha256:hash(body),lastModified:new Date(modifiedAt).toISOString(),
    receivedBytes:received,decodedBytes:body.length};
   const value=parse(body);live();
   counters.acceptedResponseBytes+=received;counters.decodedBytes+=body.length;counters.objectEvidence.push(metadata);
   return {value,metadata};
  }catch(error){
   if(error instanceof DriveRulesError)throw error;
   throw new DriveRulesError(controller.signal.aborted?'deadline':'transport_unavailable');
  }finally{
   clearTimeout(timer);controller.signal.removeEventListener('abort',onAbort);controller.abort();
   if(reader)cancel(reader);else cancel(response?.body);
  }
 };
}

export async function collectDriveRules({readObject,compiler,deadline=Date.now()+LIMIT.totalMs,now=Date.now,
 projectionBytes=LIMIT.projectionBytes,schemaDiagnostics=emptySchemaDiagnostics()},profile=PROFILE){
 need(typeof readObject==='function'&&compiler&&Number.isSafeInteger(projectionBytes)
  &&projectionBytes>0&&projectionBytes<=LIMIT.projectionBytes,'arguments');
 const before=await readObject('editorialBefore');checkTime(deadline,now);
 const editorial=projectJapanEditorial(before,compiler.editorialOptions,'editorialBefore',now());
 const rawIndex=await readObject('index');checkTime(deadline,now);
 const {index,counts:indexCounts}=validateDriveIndex(rawIndex,profile,{deadline,now,diagnostics:schemaDiagnostics});
 schemaDiagnostics.stage='native_projection';let rawGroups,groups;
 try{rawGroups=compiler.project(index);}catch{schemaFailure(schemaDiagnostics,'native_projection_execution','projection_invalid');}
 try{groups=validateGroupProjection(rawGroups);}catch{schemaFailure(schemaDiagnostics,'native_projection_shape','projection_invalid');}
 schemaDiagnostics.nativeProjectionVerified=true;schemaDiagnostics.stage='complete';checkTime(deadline,now);
 // The full private package never leaves this stack or enters stdout/artifacts.
 const packageBytes=Buffer.from(JSON.stringify({version:1,scope:'japan-default-drive-and-admission',
  researchRuntimeSha:profile.researchRuntimeSha,acceptedRuntimeSha:profile.acceptedRuntimeSha,
  indexDigest:index.digest,editorialRevision:editorial.revision,
  groups,editorialExceptions:editorial.entries}),'utf8');
 const packed=gzipSync(packageBytes,{level:9});
 const unsupported=editorial.unsupported;
 const supported=Object.values(unsupported).every(value=>value===0);
 const packageWithinLimit=packageBytes.length<=projectionBytes;
 const projectionComplete=supported&&packageWithinLimit;
 let measurement=null,measurementFailure=null,annualRisk=null,annualRiskFailure=null;
 const yearTo=new Date(now()).getUTCFullYear()+1;
 if(projectionComplete){
  try{measurement=sanitizeMeasurement(compiler.measure(groups,editorial.entries,yearTo));}
  catch(error){measurementFailure=safeCode(error);}
 }
 // Measure the ordinary annual buckets too: their body/GVWR facts are not
 // restricted to Japan-labelled drive sources. No private key leaves the VM.
 try{annualRisk=sanitizeAnnualRisk(compiler.annualRisk(index,yearTo),profile);}
 catch(error){annualRiskFailure=safeCode(error);}
 checkTime(deadline,now);
 const after=await readObject('editorialAfter');
 const editorialAfter=projectJapanEditorial(after,compiler.editorialOptions,'editorialAfter',now());
 need(before.metadata.contentSha256===after.metadata.contentSha256
  &&before.metadata.decodedBytes===after.metadata.decodedBytes&&editorial.revision===editorialAfter.revision,'editorial_changed');
 checkTime(deadline,now);
 const counts={...indexCounts,groups:groups.length,
  confirmedGroups:groups.filter(row=>row.consensusDrive!==null).length,
  incompleteGroups:groups.filter(row=>row.blockReason==='chassis_incomplete').length,
  conflictGroups:groups.filter(row=>row.blockReason==='chassis_conflict').length,
  registryAwdGroups:groups.filter(row=>row.awdBefore).length,
  resolvedAwdGroups:groups.filter(row=>row.awdAfter).length,
  awdAdditions:groups.filter(row=>!row.awdBefore&&row.awdAfter).length,
  awdVetoes:groups.filter(row=>row.awdBefore&&!row.awdAfter).length,
  editorial:editorial.counts,unsupported};
 return {completed:projectionComplete&&measurement!==null&&annualRisk!==null,status:!supported?'counts_only_unsupported'
  :!packageWithinLimit?'counts_only_projection_limit':measurementFailure||annualRiskFailure?'counts_only_measurement_failed':'complete',
  projectionComplete,countsComplete:true,snapshotStable:true,counts,measurement,measurementFailure,annualRisk,annualRiskFailure,schemaDiagnostics,
  evidence:{indexDigest:index.digest,indexContentSha256:rawIndex.metadata.contentSha256,indexBytes:rawIndex.metadata.decodedBytes,
   editorialRevisionSha256:hash(editorial.revision),editorialContentSha256:before.metadata.contentSha256,
   editorialBytes:before.metadata.decodedBytes,editorialUnchanged:true,
   acceptedBaselineEvidenceEpoch:hash(JSON.stringify(['japan-known-before-unknown-v1',profile.acceptedRuntimeSha,editorial.revision,index.digest])),
   researchEvidenceEpoch:hash(JSON.stringify(['japan-known-before-unknown-v1',profile.researchRuntimeSha,editorial.revision,index.digest]))},
  sizing:{canonicalBytes:packageBytes.length,canonicalSha256:hash(packageBytes),gzipBytes:packed.length,gzipSha256:hash(packed)},
  sourceAudit:compiler.sourceAudit};
}

const MEASUREMENT_KEYS=['experiment','productionReady','providerRequests','sourcePolicyYearFrom','pairs','aliasExpandedPairs',
 'registryChecks','registryRegexChars','compilerMemoStates','constantsRawBytes','constantsSha256','compressedBytes',
 'standardDecoderEncodedBytes','urlDecoderEncodedBytes','selectedDecoder','queryBytes','encodedQueryBytes','remainingBudget',
 'withinExploratoryBudget','exploratoryBudgetBytes','modelYearDelta','editorialCounts','sourceAndDriveCompileComplete','finalMembershipComplete','querySha256'];
const DELTA_KEYS=['groups','sameAwdOutcome','additionGroups','vetoGroups','additionPatternEntries','vetoPatternEntries','outsideAsciiDomain','outsideYearScope'];
const MEASUREMENT_UNVERIFIED=Object.freeze(['publication_policy','final_body_mass_admission','provider_dialect','live_coverage']);
export function sanitizeMeasurement(value){
 const suffix=own(value??{},'unresolved')?'unresolved':'unverifiedTypes';
 need(exact(value,[...MEASUREMENT_KEYS,suffix])&&value.experiment==='japan-drive-atomic-count-ascii-witness'
  &&value.productionReady===false&&value.providerRequests===0&&value.finalMembershipComplete===false
  &&value.sourceAndDriveCompileComplete===false&&value.exploratoryBudgetBytes===6000
  &&['standard-base64','base64url-replace'].includes(value.selectedDecoder),'projection_invalid');
 const numeric=['sourcePolicyYearFrom','pairs','aliasExpandedPairs','registryChecks','registryRegexChars','compilerMemoStates',
  'constantsRawBytes','compressedBytes','standardDecoderEncodedBytes','urlDecoderEncodedBytes','queryBytes','encodedQueryBytes'];
 need(numeric.every(key=>finiteInt(value[key]))&&hash64(value.constantsSha256)&&hash64(value.querySha256)
  &&value.remainingBudget===value.exploratoryBudgetBytes-value.encodedQueryBytes
  &&value.withinExploratoryBudget===(value.encodedQueryBytes<=value.exploratoryBudgetBytes)
  &&exact(value.modelYearDelta,DELTA_KEYS)&&Object.values(value.modelYearDelta).every(v=>finiteInt(v))
  &&exact(value.editorialCounts,['hidden','awd','nonAwd','body'])&&Object.values(value.editorialCounts).every(v=>finiteInt(v)),
 'projection_invalid');
 need(suffix==='unresolved'?Array.isArray(value.unresolved)&&value.unresolved.length===4
  :JSON.stringify(value.unverifiedTypes)===JSON.stringify(MEASUREMENT_UNVERIFIED),'projection_invalid');
 // Never forward helper prose, private arrays, SQL, regular expressions or IDs.
 return {...Object.fromEntries(MEASUREMENT_KEYS.map(key=>[key,key==='modelYearDelta'||key==='editorialCounts'
  ?Object.fromEntries(Object.entries(value[key])):value[key]])),unverifiedTypes:[...MEASUREMENT_UNVERIFIED]};
}

const ANNUAL_RISK_NUMBERS=['sourcePolicyYearFrom','sourcePolicyYearTo','modelBuckets','facts','inScopeFacts',
 'outsideYearFacts','unreachableBucketFacts','bodyPresentFacts','massPresentFacts','bodyNeutralFacts','bodyRiskFacts',
 'massRiskFacts','bodyRiskKeys','massRiskKeys','unionRiskKeys','outsideAsciiRiskKeys','canonicalBytes','patternChars',
 'trieNodes','constantsRawBytes','compressedBytes','decoderEncodedSqlParameterBytes'];
const ANNUAL_RISK_HASHES=['indexDigest','canonicalSha256','constantsSha256','compressedSha256'];
const ANNUAL_RISK_KEYS=['kind','riskSemantics','scope','providerRequests','privateProjectionExported',
 'vehicleCountEstablished','finalMembershipComplete',...ANNUAL_RISK_NUMBERS,...ANNUAL_RISK_HASHES];
export function sanitizeAnnualRisk(value,profile=PROFILE){
 need(exact(value,ANNUAL_RISK_KEYS)&&value.kind==='japan-annual-admission-risk-sizing-v1'
  &&value.riskSemantics==='conservative-superset'&&value.scope==='covered-ascii-source-years'
  &&value.providerRequests===0&&value.privateProjectionExported===false&&value.vehicleCountEstablished===false
  &&value.finalMembershipComplete===false&&ANNUAL_RISK_NUMBERS.every(key=>finiteInt(value[key]))
  &&ANNUAL_RISK_HASHES.every(key=>hash64(value[key]))&&value.indexDigest===profile.indexDigest
  &&value.sourcePolicyYearFrom===2008&&value.sourcePolicyYearTo>=value.sourcePolicyYearFrom&&value.sourcePolicyYearTo<=2100
  &&value.modelBuckets<=LIMIT.modelBuckets&&value.facts<=LIMIT.facts
  &&value.facts===value.inScopeFacts+value.outsideYearFacts+value.unreachableBucketFacts
  &&value.bodyPresentFacts===value.bodyNeutralFacts+value.bodyRiskFacts&&value.bodyPresentFacts<=value.inScopeFacts
  &&value.massRiskFacts<=value.massPresentFacts&&value.massPresentFacts<=value.inScopeFacts
  &&value.bodyRiskKeys<=value.bodyRiskFacts&&value.massRiskKeys<=value.massRiskFacts
  &&value.unionRiskKeys>=Math.max(value.bodyRiskKeys,value.massRiskKeys)
  &&value.unionRiskKeys<=value.bodyRiskKeys+value.massRiskKeys
  &&value.outsideAsciiRiskKeys<=value.bodyRiskFacts+value.massRiskFacts,'projection_invalid');
 // Reconstruct only fixed scalar fields. Raw identities, donor arrays and
 // regular-expression/compiler contents can never enter a report.
 return Object.fromEntries(ANNUAL_RISK_KEYS.map(key=>[key,value[key]]));
}

const COUNT_KEYS=['modelBuckets','facts','groups','confirmedGroups','incompleteGroups','conflictGroups',
 'registryAwdGroups','resolvedAwdGroups','awdAdditions','awdVetoes','editorial','unsupported'];
const EDITORIAL_COUNT_KEYS=['japanEntries','hiddenEntries','driveOverrides','bodyOverrides','otherFilterOverrides','priceOverrides'];
const EVIDENCE_KEYS=['indexDigest','indexContentSha256','indexBytes','editorialRevisionSha256','editorialContentSha256',
 'editorialBytes','editorialUnchanged','acceptedBaselineEvidenceEpoch','researchEvidenceEpoch'];
const AUDIT_KEYS=['moduleCount','sourceBytes','bundleBytes','bundleSha256','sourceManifestSha256','blockedIoAttempts','measurementSourceSha256',
 'nativeSourcesEqual','acceptedModuleCount','acceptedSourceComparisonSha256'];
const COUNTER_KEYS=['objectGets','acceptedResponseBytes','decodedBytes','objectEvidence','supplierRequests','hostRequests',
 'storageWrites','bucketListings','historyReads'];
const REPORT_KEYS=['version','kind','researchRuntimeSha','researchRuntimeTree','acceptedRuntimeSha','acceptedRuntimeTree',
 'acceptedReleaseCode','acceptedBindingHistorical','installedRuntimeClaimed','releaseBindingSha256','guardOrder',
 'capturedAt','completed','status','projectionComplete','countsComplete','snapshotStable','privateProjectionExported',
 'rawObjectsExported','vehicleCountEstablished','scope','sourceVerified','counts','evidence','sizing','measurement','measurementFailure',
 'annualRisk','annualRiskFailure','schemaDiagnostics','sourceAudit','counters'];
export function boundDriveRulesReport(report,profile=PROFILE){
 need(exact(report,REPORT_KEYS)&&report.version===1&&report.kind==='japan-drive-rules-readonly-v1'
  &&report.researchRuntimeSha===PROFILE.researchRuntimeSha&&report.researchRuntimeTree===PROFILE.researchRuntimeTree
  &&report.acceptedRuntimeSha===PROFILE.acceptedRuntimeSha&&report.acceptedRuntimeTree===PROFILE.acceptedRuntimeTree
  &&report.acceptedReleaseCode===PROFILE.acceptedReleaseCode&&report.acceptedBindingHistorical===true&&report.installedRuntimeClaimed===false
  &&report.guardOrder==='workflow_pre_secret_and_worker_pre_network_repeat'
  &&(report.releaseBindingSha256===null||hash64(report.releaseBindingSha256))&&Number.isFinite(at(report.capturedAt))
  &&['completed','projectionComplete','countsComplete','snapshotStable','sourceVerified'].every(k=>typeof report[k]==='boolean')
  &&[false].includes(report.privateProjectionExported)&&report.rawObjectsExported===false&&report.vehicleCountEstablished===false
  &&report.scope==='japan-chassis-consensus-and-default-drive-admission-editorial'
  &&(['complete','counts_only_unsupported','counts_only_projection_limit','counts_only_measurement_failed'].includes(report.status)||ERROR_CODES.has(report.status)),
 'output_schema');
 if(report.counts!==null){
  const c=report.counts;
  need(exact(c,COUNT_KEYS)&&COUNT_KEYS.filter(k=>!['editorial','unsupported'].includes(k)).every(k=>finiteInt(c[k]))
   &&exact(c.editorial,EDITORIAL_COUNT_KEYS)&&Object.values(c.editorial).every(v=>finiteInt(v))
   &&exact(c.unsupported,UNKNOWN_COUNTS)&&Object.values(c.unsupported).every(v=>finiteInt(v))
   &&c.facts>=c.groups&&c.confirmedGroups+c.incompleteGroups===c.groups&&c.conflictGroups<=c.confirmedGroups
   &&c.resolvedAwdGroups===c.registryAwdGroups+c.awdAdditions-c.awdVetoes
   &&Object.values(c.editorial).every(v=>v<=c.editorial.japanEntries),'output_schema');
 }
 if(report.evidence!==null){
  const e=report.evidence;
  need(exact(e,EVIDENCE_KEYS)&&EVIDENCE_KEYS.filter(k=>!['indexBytes','editorialBytes','editorialUnchanged'].includes(k)).every(k=>hash64(e[k]))
   &&finiteInt(e.indexBytes,LIMIT.indexBytes)&&finiteInt(e.editorialBytes,LIMIT.editorialBytes)&&e.editorialUnchanged===true,'output_schema');
  need(e.indexDigest===profile.indexDigest&&e.indexContentSha256===profile.indexContentSha256
   &&e.indexBytes===profile.indexDecodedBytes,'output_schema');
 }
 if(report.sizing!==null)need(exact(report.sizing,['canonicalBytes','canonicalSha256','gzipBytes','gzipSha256'])
  &&finiteInt(report.sizing.canonicalBytes)&&finiteInt(report.sizing.gzipBytes)
  &&hash64(report.sizing.canonicalSha256)&&hash64(report.sizing.gzipSha256),'output_schema');
 if(report.measurement!==null)sanitizeMeasurement(report.measurement);
 need(report.measurementFailure===null||ERROR_CODES.has(report.measurementFailure),'output_schema');
 if(report.annualRisk!==null){
  sanitizeAnnualRisk(report.annualRisk,profile);
  need(report.counts&&report.annualRisk.facts===report.counts.facts&&report.annualRisk.modelBuckets===report.counts.modelBuckets
   &&report.annualRisk.sourcePolicyYearTo===new Date(report.capturedAt).getUTCFullYear()+1,'output_schema');
 }
 need(report.annualRiskFailure===null||ERROR_CODES.has(report.annualRiskFailure),'output_schema');
 const diagnostic=report.schemaDiagnostics;
 need(exact(diagnostic,['version','scope','status','stage','category','rawBindingVerified','semanticDigestVerified','nativeProjectionVerified','counts'])
  &&diagnostic.version===1&&diagnostic.scope==='native-drive-and-annual-risk-inputs'
  &&['not_started','validated','rejected'].includes(diagnostic.status)&&SCHEMA_STAGES.includes(diagnostic.stage)
  &&(diagnostic.category===null||SCHEMA_CATEGORIES.includes(diagnostic.category))
  &&['rawBindingVerified','semanticDigestVerified','nativeProjectionVerified'].every(key=>typeof diagnostic[key]==='boolean')
  &&exact(diagnostic.counts,SCHEMA_COUNT_KEYS)&&Object.values(diagnostic.counts).every(value=>finiteInt(value))
  &&(!diagnostic.semanticDigestVerified||diagnostic.rawBindingVerified)
  &&(!diagnostic.nativeProjectionVerified||diagnostic.semanticDigestVerified)
  &&(diagnostic.status!=='rejected'||diagnostic.category!==null)
  &&(diagnostic.status!=='validated'||diagnostic.category===null&&diagnostic.rawBindingVerified&&diagnostic.semanticDigestVerified)
  &&(!report.countsComplete||diagnostic.status==='validated'&&diagnostic.nativeProjectionVerified
   &&diagnostic.counts.facts===report.counts?.facts&&diagnostic.counts.modelBuckets===report.counts?.modelBuckets),'output_schema');
 if(report.sourceAudit!==null){
  const a=report.sourceAudit;
  need(exact(a,AUDIT_KEYS)&&['moduleCount','sourceBytes','bundleBytes'].every(k=>finiteInt(a[k]))
   &&hash64(a.bundleSha256)&&hash64(a.sourceManifestSha256)&&a.measurementSourceSha256===PROFILE.measurementSourceSha256
   &&a.blockedIoAttempts===0&&a.nativeSourcesEqual===true&&a.acceptedModuleCount===a.moduleCount
   &&a.moduleCount===52&&a.acceptedSourceComparisonSha256===PROFILE.acceptedNativeSourceComparisonSha256,'output_schema');
 }
 need(!report.sourceVerified||report.sourceAudit!==null,'output_schema');
 const c=report.counters;
 need(exact(c,COUNTER_KEYS)&&c.objectGets<=LIMIT.objects&&COUNTER_KEYS.filter(k=>k!=='objectEvidence').every(k=>finiteInt(c[k]))
  &&['supplierRequests','hostRequests','storageWrites','bucketListings','historyReads'].every(k=>c[k]===0)
  &&Array.isArray(c.objectEvidence)&&c.objectEvidence.length<=c.objectGets,'output_schema');
 for(const [i,row] of c.objectEvidence.entries())need(exact(row,['role','contentSha256','lastModified','receivedBytes','decodedBytes'])
  &&OBJECTS[i]?.role===row.role&&hash64(row.contentSha256)&&Number.isFinite(at(row.lastModified))
  &&finiteInt(row.receivedBytes,LIMIT.indexBytes)&&finiteInt(row.decodedBytes,LIMIT.indexBytes),'output_schema');
 need(c.acceptedResponseBytes===c.objectEvidence.reduce((sum,row)=>sum+row.receivedBytes,0)
  &&c.decodedBytes===c.objectEvidence.reduce((sum,row)=>sum+row.decodedBytes,0),'output_schema');
 need(!report.completed||report.status==='complete'&&report.projectionComplete&&report.countsComplete&&report.snapshotStable
  &&report.sourceVerified&&report.counts&&report.evidence&&report.sizing&&report.sourceAudit&&c.objectGets===3
  &&report.releaseBindingSha256===assertAcceptedRelease()&&report.measurement&&report.annualRisk
  &&report.measurementFailure===null&&report.annualRiskFailure===null
  &&c.objectEvidence.length===3&&Object.values(report.counts.unsupported).every(v=>v===0),'output_schema');
 need(report.completed===(report.status==='complete')
  &&report.projectionComplete===['complete','counts_only_measurement_failed'].includes(report.status)
  &&(report.status!=='counts_only_measurement_failed'||report.measurementFailure!==null||report.annualRiskFailure!==null)
  &&(!report.countsComplete||report.snapshotStable&&report.counts&&report.evidence&&report.sizing&&report.sourceAudit
   &&report.sourceVerified&&report.releaseBindingSha256===assertAcceptedRelease()&&c.objectGets===3
   &&Boolean(report.annualRisk)!==Boolean(report.annualRiskFailure))
  &&(!report.projectionComplete||Boolean(report.measurement)!==Boolean(report.measurementFailure))
  &&(report.projectionComplete||report.measurement===null&&report.measurementFailure===null)
  &&(!report.measurement||report.countsComplete&&report.projectionComplete&&report.measurementFailure===null)
  &&(!report.annualRisk||report.countsComplete&&report.annualRiskFailure===null),'output_schema');
 if(report.evidence){
  need(c.objectEvidence.length===3&&c.objectEvidence[0].contentSha256===report.evidence.editorialContentSha256
   &&c.objectEvidence[2].contentSha256===report.evidence.editorialContentSha256
   &&c.objectEvidence[1].contentSha256===report.evidence.indexContentSha256,'output_schema');
 }
 need(Buffer.byteLength(JSON.stringify(report))<=LIMIT.reportBytes,'output_limit');
 return report;
}
export function emptyDriveRulesReport(now=Date.now()){
 return {version:1,kind:'japan-drive-rules-readonly-v1',researchRuntimeSha:PROFILE.researchRuntimeSha,researchRuntimeTree:PROFILE.researchRuntimeTree,
  acceptedRuntimeSha:PROFILE.acceptedRuntimeSha,acceptedRuntimeTree:PROFILE.acceptedRuntimeTree,
  acceptedReleaseCode:PROFILE.acceptedReleaseCode,acceptedBindingHistorical:true,installedRuntimeClaimed:false,releaseBindingSha256:null,
  guardOrder:'workflow_pre_secret_and_worker_pre_network_repeat',
  capturedAt:new Date(now).toISOString(),completed:false,status:'compiler_failed',projectionComplete:false,countsComplete:false,
  snapshotStable:false,privateProjectionExported:false,rawObjectsExported:false,vehicleCountEstablished:false,
  scope:'japan-chassis-consensus-and-default-drive-admission-editorial',sourceVerified:false,
  counts:null,evidence:null,sizing:null,measurement:null,measurementFailure:null,annualRisk:null,annualRiskFailure:null,
  schemaDiagnostics:emptySchemaDiagnostics(),sourceAudit:null,counters:newCounters()};
}
export async function snapshotJapanDriveRules(runtimeRoot,{environment=process.env,fetcher=globalThis.fetch,now=Date.now}={}){
 const report=emptyDriveRulesReport(now()),deadline=now()+LIMIT.totalMs,credentials=takeDriveRulesCredentials(environment);
 try{
  report.releaseBindingSha256=assertAcceptedRelease();
  try{verifyJapanDriveRulesInvocation({environment});}catch{throw new DriveRulesError('invocation_invalid');}
  const compiler=await prepareDriveRulesRuntime(runtimeRoot,{deadline,now});report.sourceVerified=true;report.sourceAudit=compiler.sourceAudit;
  const readObject=createDriveRulesReader({environment:credentials,fetcher,now,deadline,counters:report.counters});
  Object.assign(report,await collectDriveRules({readObject,compiler,now,deadline,schemaDiagnostics:report.schemaDiagnostics}));
 }catch(error){report.status=safeCode(error);}
 return boundDriveRulesReport(report);
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 try{
  if(process.argv.length===4&&process.argv[2]==='--verify-native'){
   noCredentialEnvironment();assertAcceptedRelease();verifyJapanDriveRulesInvocation();
   const compiler=await prepareDriveRulesRuntime(path.resolve(process.argv[3]));
   process.stdout.write(JSON.stringify({verified:true,researchRuntimeSha:PROFILE.researchRuntimeSha,researchRuntimeTree:PROFILE.researchRuntimeTree,
    acceptedRuntimeSha:PROFILE.acceptedRuntimeSha,acceptedRuntimeTree:PROFILE.acceptedRuntimeTree,
    acceptedBindingHistorical:true,installedRuntimeClaimed:false,
    sourceAudit:compiler.sourceAudit})+'\n');
  }else{
   need(process.argv.length===3,'arguments');
   const report=await snapshotJapanDriveRules(path.resolve(process.argv[2]));
   process.stdout.write(JSON.stringify(report)+'\n');if(!report.completed)process.exitCode=1;
  }
 }catch(error){
  const report=emptyDriveRulesReport();report.status=safeCode(error);
  process.stdout.write(JSON.stringify(boundDriveRulesReport(report))+'\n');process.exitCode=1;
 }
}
