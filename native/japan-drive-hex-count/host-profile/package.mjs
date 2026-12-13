// Offline assembly from exact native Git objects; this module has no SSH path.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {groupedRuntimeProgram} from './runtime-program.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const scratchNativeRoot='/__verified_japan_release__';
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,reason)=>{if(!value)throw Error('group_package_'+reason);};
export const REVIEWED_FILES=Object.freeze(['grouped-count-prototype.ts','grouped-count-evaluator.ts','inherited-drive.ts',
 'inherited-brands.ts','single-request-observation.ts','compiler-diagnostic.ts','host-profile/guarded-runtime.ts',
 'host-profile/profile.template.json','host-profile/provider-response-diagnostic.ts'].sort());
const permittedExternals=new Set(['node:crypto','node:net','node:zlib','node:util','node:fs','node:path',
 'node:timers/promises','node:async_hooks','node:assert/strict','server-only','geoip-country','react']);

// Only the two data-only compiler modules can be candidates. Their original
// bytes are still read from the exact accepted tree; the client, executable
// observation engine and all other release imports remain pinned to Git.
const compilerFiles=Object.freeze(['ajes-drive-dictionary.ts','japan-awd-facets.ts']);
export function checkedCompilerModule(item,index,original,bytes){
 need(item&&Object.keys(item).sort().join(',')==='bytes,candidateSha256,file,nativeSha256'
  &&index>=0&&index<compilerFiles.length&&item.file===compilerFiles[index]
  &&hash(original)===item.nativeSha256&&item.candidateSha256!==item.nativeSha256
  &&Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=256*1024&&bytes.length===item.bytes
  &&hash(bytes)===item.candidateSha256&&hash(bytes.toString('utf8'))===item.candidateSha256,'candidate_binding');
 return bytes.toString('utf8');
}

export async function reviewGroupedObservation(nativeRoot){
 need(['SSH_PRIVATE_KEY','REGCLOUD_SSH_KEY','REGCLOUD_S3_ACCESS_KEY_ID','REGCLOUD_S3_SECRET_ACCESS_KEY',
  'AJES_API_PASSWORD','AUTH_SECRET','NEXTAUTH_SECRET'].every(key=>!Object.hasOwn(process.env,key)),'offline_credentials');
 nativeRoot=path.resolve(nativeRoot);
 const require=createRequire(path.join(nativeRoot,'package.json')),{build}=require('esbuild');
 const profile=JSON.parse(await fs.readFile(path.join(root,'host-profile/profile.template.json'),'utf8'));
 need(/^[a-f0-9]{40}$/.test(profile.nativeSha)&&profile.maxProviderAttempts===96&&profile.method==='POST'
  &&profile.maxWireBytes===524288&&profile.maxDecodedBytes===524288&&profile.maxGroupRowsIncludingRollup===500,'profile');
 need(JSON.stringify(profile.selection)===JSON.stringify({market:'japan',drive:'awd',city:'Новокузнецк',powerTo:'160',hideSanctioned:'1'})
  &&profile.remedyBinding==='reviewed-filtered-awd-compiler-v2'&&profile.maxHostSeconds===1200
  &&profile.nativeSha==='e0f2adac391f7ef09c0fb468a051154cfaf75671','fixed_selection');
 need(!profile.executionEnabled||/^sha256:[a-f0-9]{64}$/.test(profile.acceptedImageId)&&/^[a-f0-9]{64}$/.test(profile.acceptedReceiptSha256),'profile');
 const git=args=>execFileSync('/usr/bin/git',['--no-optional-locks','--no-replace-objects','-c','core.fsmonitor=false','-C',nativeRoot,...args],
  {encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:15000,maxBuffer:4*1024*1024,env:{PATH:'/usr/bin:/bin'}});
 const tree=git(['rev-parse',profile.nativeSha+'^{tree}']).trim();need(/^[a-f0-9]{40}$/.test(tree),'native');
 const files=new Set(git(['ls-tree','-r','--name-only',profile.nativeSha,'--','apps/web/lib','packages/engine/src',
  'data/catalog/research/public-quote-quarantine-20260916.json']).trim().split('\n'));
 const nativeCache=new Map();
 const nativeSource=file=>{need(files.has(file),'native_module');if(!nativeCache.has(file))nativeCache.set(file,git(['show',profile.nativeSha+':'+file]));return nativeCache.get(file);};
 need(Array.isArray(profile.reviewedCompiler)&&[1,2].includes(profile.reviewedCompiler.length),'candidate_count');
 const compiler=new Map(await Promise.all(profile.reviewedCompiler.map(async(item,index)=>{
  const filename=compilerFiles[index],file='apps/web/lib/catalog/'+filename;
  const local=path.join(root,'host-profile/reviewed-compiler',filename+'.txt');
  const stat=await fs.lstat(local);
  need(stat.isFile()&&stat.size<=256*1024&&stat.size===item.bytes,'candidate_file');
  return ['/native/'+file,checkedCompilerModule(item,index,nativeSource(file),await fs.readFile(local))];
 })));
 const chassis=JSON.parse(nativeSource('apps/web/lib/encyclopedia/shared-chassis-revision.json'));
 need(chassis.version===1&&chassis.sha256===profile.sharedChassisSha256
  &&chassis.sha256==='722e86d7286ae2c6dfa156ab958292d92f88a828e5096ca2e6f23c80b3a9af5f','native_shared_chassis');
 const base=JSON.parse(await fs.readFile(path.join(root,'native-client-base.json'),'utf8'));
 need(hash(nativeSource(base.path))===base.sha256&&Buffer.byteLength(nativeSource(base.path))===base.bytes,'native_client');
 const reviewed=new Map(await Promise.all(REVIEWED_FILES.map(async file=>['/count-prototype/'+file,await fs.readFile(path.join(root,file),'utf8')])));
 const drive=reviewed.get('/count-prototype/inherited-drive.ts').replaceAll(scratchNativeRoot+'/apps/web/lib/encyclopedia/','../encyclopedia/');
 const driveStart=drive.indexOf('/** The COUNT projection shares these fixed rules; it cannot add caller patterns. */\n');
 const driveEnd=drive.indexOf('type TextEvidence=',driveStart);
 need(driveStart>=0&&driveEnd>driveStart&&drive.slice(0,driveStart)+drive.slice(driveEnd)===nativeSource('apps/web/lib/catalog/japan-drive.ts'),'native_drive_adapter');
 const brands=reviewed.get('/count-prototype/inherited-brands.ts'),brandStart=brands.indexOf('\nexport function catalogBrandCanonicalSamples()');
 need(brandStart>=0&&brands.slice(0,brandStart)===nativeSource('apps/web/lib/catalog/brands.ts'),'native_brand_adapter');
 const sources=new Map(),externals=new Set();let sourceBytes=0;
 const built=await build({stdin:{contents:"export {runFixedGroupedObservation} from './count-prototype/host-profile/guarded-runtime';export {diagnoseGroupedProviderBody} from './count-prototype/host-profile/provider-response-diagnostic';",sourcefile:'/entry.ts',loader:'ts'},
  bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent',treeShaking:true,
  plugins:[{name:'fixed-native-group-observation',setup(b){
   b.onResolve({filter:/.*/},args=>{
    if(permittedExternals.has(args.path)){externals.add(args.path);return {path:args.path,external:true};}
    let requested=args.path;
    need(requested.startsWith('./')||requested.startsWith('../')||requested.startsWith('/native/'),'module_scope');
    const relative=requested.startsWith('/')?requested:path.posix.normalize(path.posix.join(path.posix.dirname(args.importer||'/entry.ts'),requested));
    const file=[relative,relative+'.ts',relative+'.tsx',relative+'.mjs',relative+'.js',relative+'.json',relative+'/index.ts']
     .find(value=>reviewed.has(value)||value.startsWith('/native/')&&files.has(value.slice('/native/'.length)));
    need(file&&!file.includes('\\'),'module_scope');
    need(!['/native/apps/web/lib/catalog/ajes-runtime.ts','/native/apps/web/lib/catalog/ajes-source-details.ts'].includes(file),'module_scope');
    return {path:file,namespace:'pinned'};
   });
   b.onLoad({filter:/.*/,namespace:'pinned'},args=>{
    if(!sources.has(args.path)){
     need(sources.size<192,'source_limit');const content=reviewed.has(args.path)
      ?reviewed.get(args.path).replaceAll(scratchNativeRoot+'/', '/native/')
      :compiler.get(args.path)??nativeSource(args.path.slice('/native/'.length));
     sourceBytes+=Buffer.byteLength(content);need(sourceBytes<=2*1024*1024,'source_limit');sources.set(args.path,content);
    }
    return {contents:sources.get(args.path),loader:args.path.endsWith('.json')?'json':args.path.endsWith('.tsx')?'tsx':args.path.endsWith('.mjs')?'js':'ts'};
   });
  }}]});
 const source=built.outputFiles[0].text,program=Buffer.from(groupedRuntimeProgram(source));
 need(program.length<=2*1024*1024&&!source.includes(scratchNativeRoot),'program_limit');
 const manifest=[...sources].map(([file,content])=>({file,bytes:Buffer.byteLength(content),sha256:hash(content),
  origin:reviewed.has(file)?'reviewed-isolated-extension':compiler.has(file)?'reviewed-native-candidate':'exact-native-git'})).sort((a,b)=>a.file.localeCompare(b.file,'en'));
 // No other native addition, removal or substitution, including a new dependency.
 const other=manifest.filter(row=>row.origin==='exact-native-git'
  &&!compilerFiles.some(name=>row.file==='/native/apps/web/lib/catalog/'+name));
 need(other.length===133&&hash(JSON.stringify(other))==='299f2d8c01a34bd5c6badc55bc9a1834ec106315ee96fa4876ce9eb6ec17abcc','native_closure');
 for(const name of compilerFiles){
  const file='apps/web/lib/catalog/'+name,key='/native/'+file;
  const origin=compiler.has(key)?'reviewed-native-candidate':'exact-native-git';
  need(manifest.some(item=>item.origin===origin&&item.file===key
   &&item.sha256===hash(compiler.get(key)??nativeSource(file))),'native_filtered_source');
 }
 const reviewedManifest=[...reviewed,...compiler].map(([file,content])=>({file,bytes:Buffer.byteLength(content),sha256:hash(content)}));
 let host=await fs.readFile(path.join(root,'host-profile/host-contract.template.py'),'utf8');
 const validation=await fs.readFile(path.join(root,'host-profile/runtime-report-validation.py'),'utf8');
 need(host.includes(validation),'host_validation');
 const binding={EXECUTION_ENABLED:profile.executionEnabled,DIAGNOSTIC_AGGREGATE_WEIGHT_ENABLED:profile.compilerRevision==='japan-awd-dictionaries-v1',ACCEPTED_RUNTIME:profile.nativeSha,ACCEPTED_IMAGE:profile.acceptedImageId,
  ACCEPTED_RECEIPT:profile.acceptedReceiptSha256,CALCULATION:profile.calculationVersion,SCOPE_SHA256:hash(JSON.stringify(profile)),EXPECTED_PROGRAM_SHA256:hash(program)};
 for(const [key,value] of Object.entries(binding)){
  const pattern=new RegExp('^'+key+' = .+$','m');need(pattern.test(host),'host_binding');
  host=host.replace(pattern,key+' = '+(value===null?'None':typeof value==='boolean'?value?'True':'False':JSON.stringify(value)));
 }
 const audit={nativeSha:profile.nativeSha,nativeTree:tree,executionEnabled:profile.executionEnabled,
  acceptedImageId:profile.acceptedImageId,acceptedReceiptSha256:profile.acceptedReceiptSha256,
  moduleCount:manifest.length,sourceBytes,sourceManifestSha256:hash(JSON.stringify(manifest)),
  reviewedSourcesSha256:hash(JSON.stringify(reviewedManifest)),profileSha256:hash(JSON.stringify(profile)),
  bundleBytes:Buffer.byteLength(source),bundleSha256:hash(source),programBytes:program.length,programSha256:hash(program),
  hostProgramBytes:Buffer.byteLength(host),hostProgramSha256:hash(host),
  esbuildVersion:require('esbuild/package.json').version,externals:[...externals].sort(),
  providerRequests:0,hostRequests:0,credentialReads:0,installedRuntimeClaimed:false};
 return {profile,source,program,host,audit,manifest,reviewedManifest};
}
