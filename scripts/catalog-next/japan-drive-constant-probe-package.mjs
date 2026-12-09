// Exact accepted native objects plus the reviewed isolated diagnostic extension.
import {build} from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {types} from 'node:util';
import {isIP} from 'node:net';
import {gunzipSync} from 'node:zlib';
import vm from 'node:vm';
import {fixedProbeRuntimeProgram} from './japan-drive-constant-probe-runtime.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const PROFILE=Object.freeze({
 kind:'japan-drive-constant-probe-review-v1',executionEnabled:true,
 nativeSha:'cddbf8b56612f71b4a18f55417adde16704109ad',nativeTree:'6bf127fe2e950022ab0827ad425acb79845d3261',
 originalClientSha256:'d7e4bb0461dd6b20f2aef0e0df37284697364945744346e37e8181a29bdb8a5c',
 reviewedClientSha256:'daa676e6c86ab6a3122ac72d7662413a0d3e365b4c24866ad3399144effd4d11',
 reviewedHelperSha256:'54b0faa013c773c4cb044d9b0b45faac22321e0bbec0b4be8bf4b4be64ff65d6',
 reviewedRuntimeSha256:'704d2674ee81f064ce70f081fe5b77e7ca78b7e57c0a24d806c2158ed86c8d1d',
 reviewedProgramSha256:'07463426aaa9bd7e3b4ec8cfbdc3add171d8d080e372ef7ec81fd271cf2c3c28',
 reviewedRuntimeManifestSha256:'a66fc64ec67924a0005759c5dd770b81e7f645e9f0826ebd1d76163d8c0c3119',
 reviewedHostProgramSha256:'ea9404ac2525a7f38c3a9b55671927d6aa5f42893a816e1eb2c5b85e92243a28',
 querySha256:'31fd34a2565a445610a6e950d9e0a8bf1c0dd357aea1c07a7d42f88e3cb44cd2',
 acceptedServingRuntime:'cddbf8b56612f71b4a18f55417adde16704109ad',
 acceptedServingImage:'sha256:97c51cdbbb1543d18f05f8ab7ac36dbc772d653b73c28ef27600b773b6793693',
 acceptedReleaseCode:'CODE131',acceptedRunId:'48200130860',
 acceptedReceiptSha256:'1a5b9ec474fbe019a6257b2dfe7ca40d0d869503f74eae4fdcf06131e8e40c89',
 calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90',
 knownRefusedUntilMs:null,knownRefusalScope:'reviewed-operation-evidence-only',
 knownHostsSha256:'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c',
 maxProviderAttempts:1,maxWireBytes:2*1024*1024,maxDecodedBytes:2*1024*1024,
 providerTimeoutMs:20000,hostDeadlineMs:60000,maxReportBytes:16384,
 sharedPersistentUsage:true,sharedInstalledProcessCooldown:false,sharedInstalledProcessQueue:false,
});
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('japan_constant_probe_'+code);};
const CLIENT='apps/web/lib/catalog/ajes-client.ts',HELPER='apps/web/lib/catalog/ajes-constant-probe.ts';
const RUNTIME='apps/web/lib/catalog/ajes-constant-probe-runtime.ts';
function noCredentials(){
 need(['SSH_PRIVATE_KEY','REGCLOUD_SSH_KEY','REGCLOUD_S3_ACCESS_KEY_ID','REGCLOUD_S3_SECRET_ACCESS_KEY','AJES_API_PASSWORD',
  'AUTH_SECRET','NEXTAUTH_SECRET'].every(key=>!process.env[key]),'offline_credentials');
}
async function compileFixedProbe(runtimeRoot,{runtime=false}={}){
 noCredentials();
 const git=args=>execFileSync('/usr/bin/git',['--no-optional-locks','--no-replace-objects','-c','core.fsmonitor=false','-C',runtimeRoot,...args],
  {encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:15000,maxBuffer:4*1024*1024,env:{PATH:'/usr/bin:/bin'}});
 need(git(['rev-parse',PROFILE.nativeSha+'^{tree}']).trim()===PROFILE.nativeTree,'native_binding');
 const files=new Set(git(['ls-tree','-r','--name-only',PROFILE.nativeSha,'--','apps/web/lib']).trim().split('\n'));
 const original=git(['show',PROFILE.nativeSha+':'+CLIENT]);need(hash(original)===PROFILE.originalClientSha256,'native_binding');
 const reviewedClient=await fs.readFile(path.join(ROOT,'native',CLIENT),'utf8');
 const reviewedHelper=await fs.readFile(path.join(ROOT,'native',HELPER),'utf8');
 need(hash(reviewedClient)===PROFILE.reviewedClientSha256&&hash(reviewedHelper)===PROFILE.reviewedHelperSha256,'reviewed_binding');
 const reviewedRuntime=runtime?await fs.readFile(path.join(ROOT,'native',RUNTIME),'utf8'):null;
 if(runtime)need(hash(reviewedRuntime)===PROFILE.reviewedRuntimeSha256,'reviewed_binding');
 const extra=new Set(runtime?['node:fs','node:path','node:timers/promises','server-only','geoip-country']:[]);
 const sources=new Map(),externals=new Set();let sourceBytes=0;
 const built=await build({stdin:{contents:runtime?`export {runFixedProbe} from './${RUNTIME}'; export {defaultCollectionControls} from './apps/web/lib/catalog/collection-controls-schema';`:
  `export {createAjesClient} from './${CLIENT}'; export * from './${HELPER}';`,
  sourcefile:'constant-probe-entry.ts',loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent',treeShaking:true,
  plugins:[{name:'pinned-fixed-probe',setup(b){
   b.onResolve({filter:/.*/},args=>{
    if(['node:crypto','node:net','node:zlib','node:util'].includes(args.path)||extra.has(args.path)){externals.add(args.path);return {path:args.path,external:true};}
    need(args.path.startsWith('./')||args.path.startsWith('../'),'module_scope');
    const relative=path.posix.normalize(path.posix.join(path.posix.dirname(args.importer||'.'),args.path));
    const file=[relative,relative+'.ts',relative+'.tsx',relative+'.mjs',relative+'.json',relative+'/index.ts']
     .find(value=>value===HELPER||runtime&&value===RUNTIME||files.has(value));
    need(file&&file.startsWith('apps/web/lib/')&&!file.includes('\\'),'module_scope');
    need(!['apps/web/lib/catalog/ajes-runtime.ts','apps/web/lib/catalog/ajes-query-cache.ts',
     'apps/web/lib/catalog/ajes-source-details.ts'].includes(file),'module_scope');
    return {path:file,namespace:'pinned'};
   });
   b.onLoad({filter:/.*/,namespace:'pinned'},args=>{
    if(!sources.has(args.path)){
     need(sources.size<160,'source_limit');
     const content=args.path===CLIENT?reviewedClient:args.path===HELPER?reviewedHelper:
      args.path===RUNTIME?reviewedRuntime:git(['show',PROFILE.nativeSha+':'+args.path]);
     sourceBytes+=Buffer.byteLength(content);need(sourceBytes<=2*1024*1024,'source_limit');sources.set(args.path,content);
    }
    return {contents:sources.get(args.path),loader:args.path.endsWith('.json')?'json':args.path.endsWith('.tsx')?'tsx':'ts'};
   });
  }}]});
 const source=built.outputFiles[0].text;need(Buffer.byteLength(source)<=2*1024*1024,'bundle_limit');
 const manifest=[...sources].map(([file,content])=>({file,bytes:Buffer.byteLength(content),sha256:hash(content),
  origin:[CLIENT,HELPER,RUNTIME].includes(file)?'reviewed-isolated-extension':'exact-native-git'})).sort((a,b)=>a.file.localeCompare(b.file,'en'));
 const audit={nativeSha:PROFILE.nativeSha,nativeTree:PROFILE.nativeTree,
  installedRuntimeClaimed:false,moduleCount:manifest.length,sourceBytes,sourceManifestSha256:hash(JSON.stringify(manifest)),
  bundleSha256:hash(source),bundleBytes:Buffer.byteLength(source),querySha256:PROFILE.querySha256,
  providerRequests:0,hostRequests:0,credentialReads:0,deniedIo:0,externals:[...externals].sort()};
 return {source,audit,manifest};
}

export async function prepareFixedProbeFactory(runtimeRoot){
 const {source,audit,manifest}=await compileFixedProbe(runtimeRoot);
 const modules={
  'node:crypto':Object.freeze({createHash,randomUUID}),'node:net':Object.freeze({isIP}),'node:zlib':Object.freeze({gunzipSync}),
  'node:util':Object.freeze({types:Object.freeze({isProxy:types.isProxy})}),
 };
 let deniedIo=0;
 const denied=()=>{deniedIo++;throw Error('japan_constant_probe_offline_io');};
 const module={exports:{}},context=vm.createContext({module,exports:module.exports,Buffer,URL,URLSearchParams,
  setTimeout,clearTimeout,AbortController,performance,fetch:denied,
  require:name=>modules[name]??denied(),console:{log:denied,warn:denied,error:denied}},
  {codeGeneration:{strings:false,wasm:false}});
 new vm.Script(source,{filename:'reviewed-fixed-ajes-probe'}).runInContext(context,{timeout:5000});
 need(deniedIo===0&&typeof module.exports.createAjesClient==='function','bundle_scope');
 return {exports:module.exports,audit:{...audit,deniedIo},manifest};
}

export async function prepareFixedProbeRuntime(runtimeRoot){
 const compiled=await compileFixedProbe(runtimeRoot,{runtime:true});
 const program=Buffer.from(fixedProbeRuntimeProgram(compiled.source));
 need(program.length<=2*1024*1024,'bundle_limit');
 need(hash(program)===PROFILE.reviewedProgramSha256&&compiled.audit.sourceManifestSha256===PROFILE.reviewedRuntimeManifestSha256,'reviewed_binding');
 need(hash(await fs.readFile(path.join(ROOT,'scripts/catalog-next/japan-drive-constant-probe-host-contract.py')))
  ===PROFILE.reviewedHostProgramSha256,'reviewed_binding');
 return {...compiled,program,audit:{...compiled.audit,programBytes:program.length,programSha256:hash(program)}};
}
