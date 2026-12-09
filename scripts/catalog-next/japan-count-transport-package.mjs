// Isolated GET/POST comparison over exact accepted d507 Git blobs.
import {build} from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fixedCountRuntimeProgram} from './japan-count-transport-runtime.mjs';
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('japan_count_transport_'+code);};
export const PROFILE=Object.freeze({
 kind:'japan-count-transport-review-v1',executionEnabled:true,
 nativeSha:'d507e2cf1b5821d47497023e79150a45ea57a8af',nativeTree:'0fa80e3bf6d2f17fdd519865a052a0434d705d81',
 originalClientSha256:'d7e4bb0461dd6b20f2aef0e0df37284697364945744346e37e8181a29bdb8a5c',
 reviewedModuleCount:90,reviewedSourcesSha256:'85ca6bdb4f987745c36a42f5f17a76e4e879f999af9488dbb49e93bf7ad91cd3',reviewedProgramSha256:'04e0a988c7fadb34b8f0ecc643ec42f419640096cbdbfe5a1d149f7c9e7933c4',reviewedRuntimeManifestSha256:'4495614b9c844b2f35653050c3b08a704b46ad02af8b17c102aa2db9befe1cb6',reviewedHostProgramSha256:'375dafdb38d880f5981808e5377c58848c8bb3b12541697cfdebbd76f9468785',
 ordinaryQuerySha256:'c67f816e676d6615764642df8051e222d615555cc8524f2322d7025a11fd88e0',scopeSha256:'228f93ab7d1c62502498a8bfca9e3e2f3c23fdbe8b154c74123f31a1bb65bad6',
 acceptedServingRuntime:'d507e2cf1b5821d47497023e79150a45ea57a8af',
 acceptedServingImage:'sha256:0411b94124e3a2dc9eb6235d8670b96e56246c14e0359d92a83228fbb9657d46',
 acceptedReleaseCode:'CODE134',acceptedRunId:'48277705652',
 acceptedReceiptSha256:'46fadf86c7a89f04c999efec20410fd87f34f6fd523e0d824f7e3f1cf799c9c9',
 calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90',
 knownRefusedUntilMs:1796799317540,knownRefusalScope:'reviewed-operation-evidence-only',
 knownHostsSha256:'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c',
 maxProviderAttempts:2,maxEncodedSqlParameterBytes:6000,maxWireBytesPerResponse:2*1024*1024,maxDecodedBytesPerResponse:2*1024*1024,
 providerTimeoutMs:20000,hostDeadlineMs:60000,maxReportBytes:16384,
 sharedPersistentUsage:true,sharedInstalledProcessCooldown:false,sharedInstalledProcessQueue:false,
});
const catalog='apps/web/lib/catalog/',prefix='native/japan-count-transport/';
export const REVIEWED_FILES=Object.freeze(['ajes-client.ts','ajes-count-transport-runtime.ts'].map(name=>catalog+name).sort());
const hex=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
function noCredentials(){need(['SSH_PRIVATE_KEY','REGCLOUD_SSH_KEY','REGCLOUD_S3_ACCESS_KEY_ID','REGCLOUD_S3_SECRET_ACCESS_KEY',
 'AJES_API_PASSWORD','AUTH_SECRET','NEXTAUTH_SECRET'].every(key=>!Object.hasOwn(process.env,key)),'offline_credentials');}
export function countExecutionBindingReady(){return PROFILE.executionEnabled===true&&
 ['reviewedSourcesSha256','reviewedProgramSha256','reviewedRuntimeManifestSha256','reviewedHostProgramSha256',
 'ordinaryQuerySha256','scopeSha256'].every(key=>hex(PROFILE[key]));}

async function compileFixedCount(runtimeRoot,{factory=false,reviewOnly=false}={}){
 noCredentials();
 const git=args=>execFileSync('/usr/bin/git',['--no-optional-locks','--no-replace-objects','-c','core.fsmonitor=false','-C',runtimeRoot,...args],
  {encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:15000,maxBuffer:4*1024*1024,env:{PATH:'/usr/bin:/bin'}});
 need(git(['rev-parse',PROFILE.nativeSha+'^{tree}']).trim()===PROFILE.nativeTree,'native_binding');
 const files=new Set(git(['ls-tree','-r','--name-only',PROFILE.nativeSha,'--','apps/web/lib','packages/engine/src',
  'data/catalog/research/public-quote-quarantine-20260916.json']).trim().split('\n'));
 need(hash(git(['show',PROFILE.nativeSha+':'+catalog+'ajes-client.ts']))===PROFILE.originalClientSha256,'native_binding');
 const reviewed=new Map();
 for(const file of REVIEWED_FILES)reviewed.set(file,await fs.readFile(path.join(ROOT,prefix,file),'utf8'));
 const reviewedManifest=[...reviewed].map(([file,source])=>({file,bytes:Buffer.byteLength(source),sha256:hash(source)}));
 const reviewedSourcesSha256=hash(JSON.stringify(reviewedManifest));
 if(!reviewOnly)need(reviewedSourcesSha256===PROFILE.reviewedSourcesSha256,'reviewed_binding');
 const sources=new Map(),externals=new Set();let sourceBytes=0;
 const permittedExternals=new Set(['node:crypto','node:net','node:zlib','node:util','node:fs','node:path',
  'node:timers/promises','node:async_hooks','node:assert/strict','server-only','geoip-country']);
 const entry=`export {runFixedCount,transportQueryMetadata} from './${catalog}ajes-count-transport-runtime';
 export {defaultCollectionControls} from './${catalog}collection-controls-schema';`+(factory?`
 export {createAjesClient} from './${catalog}ajes-client';export {ajesQuery} from './${catalog}ajes-query';`:'');
 const built=await build({stdin:{contents:entry,sourcefile:'atomic-count-diagnostic-entry.ts',loader:'ts'},
  bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent',treeShaking:true,
  plugins:[{name:'pinned-fixed-count',setup(b){
   b.onResolve({filter:/.*/},args=>{
    if(permittedExternals.has(args.path)){externals.add(args.path);return {path:args.path,external:true};}
    need(args.path.startsWith('./')||args.path.startsWith('../'),'module_scope');
    const relative=path.posix.normalize(path.posix.join(path.posix.dirname(args.importer||'.'),args.path));
    const file=[relative,relative+'.ts',relative+'.tsx',relative+'.mjs',relative+'.js',relative+'.json',relative+'/index.ts']
     .find(value=>reviewed.has(value)||files.has(value));
    need(file&&(file.startsWith('apps/web/lib/')||file.startsWith('packages/engine/src/')
     ||file==='data/catalog/research/public-quote-quarantine-20260916.json')&&!file.includes('\\'),'module_scope');
    need(!['apps/web/lib/catalog/ajes-runtime.ts','apps/web/lib/catalog/ajes-source-details.ts','apps/web/lib/catalog/ajes-query-cache.ts'].includes(file),'module_scope');
    return {path:file,namespace:'pinned'};
   });
   b.onLoad({filter:/.*/,namespace:'pinned'},args=>{
    if(!sources.has(args.path)){
     need(sources.size<192,'source_limit');const content=reviewed.get(args.path)??git(['show',PROFILE.nativeSha+':'+args.path]);
     sourceBytes+=Buffer.byteLength(content);need(sourceBytes<=2*1024*1024,'source_limit');sources.set(args.path,content);
    }
    return {contents:sources.get(args.path),loader:args.path.endsWith('.json')?'json':args.path.endsWith('.tsx')?'tsx':args.path.endsWith('.mjs')?'js':'ts'};
   });
  }}]});
 const source=built.outputFiles[0].text;need(Buffer.byteLength(source)<=2*1024*1024,'bundle_limit');
 const manifest=[...sources].map(([file,content])=>({file,bytes:Buffer.byteLength(content),sha256:hash(content),
  origin:reviewed.has(file)?'reviewed-isolated-extension':'exact-native-git'})).sort((a,b)=>a.file.localeCompare(b.file,'en'));
 const audit={nativeSha:PROFILE.nativeSha,nativeTree:PROFILE.nativeTree,installedRuntimeClaimed:false,moduleCount:manifest.length,
  sourceBytes,sourceManifestSha256:hash(JSON.stringify(manifest)),reviewedSourcesSha256,bundleSha256:hash(source),bundleBytes:Buffer.byteLength(source),
  providerRequests:0,hostRequests:0,credentialReads:0,deniedIo:0,externals:[...externals].sort()};
 return {source,audit,manifest,reviewedManifest};
}
export const prepareFixedCountFactory=runtimeRoot=>compileFixedCount(runtimeRoot,{factory:true});
/** Review-only assembly has no execution/SSH/credential path. Its products are
 * not accepted by the invocation worker until their exact hashes are reviewed. */
export const reviewFixedCountSources=(runtimeRoot,{factory=false}={})=>compileFixedCount(runtimeRoot,{reviewOnly:true,factory});
export async function prepareFixedCountRuntime(runtimeRoot){
 const compiled=await compileFixedCount(runtimeRoot),program=Buffer.from(fixedCountRuntimeProgram(compiled.source));
 need(program.length<=2*1024*1024&&hash(program)===PROFILE.reviewedProgramSha256
  &&compiled.audit.sourceManifestSha256===PROFILE.reviewedRuntimeManifestSha256
  &&compiled.audit.moduleCount===PROFILE.reviewedModuleCount,'reviewed_binding');
 need(hash(await fs.readFile(path.join(ROOT,'scripts/catalog-next/japan-count-transport-host-contract.py')))
  ===PROFILE.reviewedHostProgramSha256,'reviewed_binding');
 return {...compiled,program,audit:{...compiled.audit,programBytes:program.length,programSha256:hash(program)}};
}
