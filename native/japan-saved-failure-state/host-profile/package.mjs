// Offline assembly from exact native Git objects, with no credential or SSH IO.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {savedFailureRuntimeProgram} from './runtime-program.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(condition,code)=>{if(!condition)throw Error('saved_failure_package_'+code);};
export const REVIEWED_FILES=Object.freeze(['runtime.ts','failure-projection.ts','host-profile/profile.template.json']);
const permittedExternals=new Set(['node:crypto','node:net','node:zlib','node:path','node:fs','node:timers/promises','server-only']);
export async function reviewSavedFailureObservation(nativeRoot){
 need(['SSH_PRIVATE_KEY','REGCLOUD_SSH_KEY','REGCLOUD_S3_ACCESS_KEY_ID','REGCLOUD_S3_SECRET_ACCESS_KEY',
  'AJES_API_PASSWORD','AUTH_SECRET','NEXTAUTH_SECRET'].every(key=>!Object.hasOwn(process.env,key)),'offline_credentials');
 nativeRoot=path.resolve(nativeRoot);const require=createRequire(path.join(nativeRoot,'package.json')),{build}=require('esbuild');
 const profile=JSON.parse(await fs.readFile(path.join(root,'host-profile/profile.template.json'),'utf8'));
 const fixedObjects=[{slot:'latest_stats',key:'integrations/ajes/catalog-failure-stats.json'},
  {slot:'stats_count',key:'integrations/ajes/catalog-failure-pages/stats-count.json'}];
 need(profile.nativeSha==='4f8010b44e0f49dc1baa23ea083b2b37a5ce0b60'&&profile.maxStorageRequests===2
  &&profile.maxObjectBytes===65536&&profile.maxAcceptedBytes===131072&&profile.maxReportBytes===16384
  &&profile.storageRequestMs===5000&&profile.runtimeMs===15000&&profile.providerRequests===0&&profile.quotaReservations===0
  &&profile.storageWrites===0&&profile.objectListings===0&&JSON.stringify(profile.objects)===JSON.stringify(fixedObjects),'profile');
 need(!profile.executionEnabled||/^sha256:[a-f0-9]{64}$/.test(profile.acceptedImageId)&&/^[a-f0-9]{64}$/.test(profile.acceptedReceiptSha256),'profile');
 const git=args=>execFileSync('/usr/bin/git',['--no-optional-locks','--no-replace-objects','-c','core.fsmonitor=false','-C',nativeRoot,...args],
  {encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:15000,maxBuffer:1024*1024,env:{PATH:'/usr/bin:/bin'}});
 const tree=git(['rev-parse',profile.nativeSha+'^{tree}']).trim();need(tree==='0f93bbcf5c7b127b12ecabc372ed0697478e343f','native_tree');
 const nativeFiles=new Set(['apps/web/lib/data.ts','apps/web/lib/catalog-projection-parts.ts']);
 const reviewed=new Map(await Promise.all(REVIEWED_FILES.map(async file=>['/saved-failure/'+file,await fs.readFile(path.join(root,file),'utf8')])));
 const sources=new Map(),externals=new Set();let sourceBytes=0;
 const built=await build({stdin:{contents:"export {runSavedFailureObservation} from './saved-failure/runtime';export {projectSavedFailure,emptyFailureProjection} from './saved-failure/failure-projection';",sourcefile:'/entry.ts',loader:'ts'},
  bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent',treeShaking:true,
  plugins:[{name:'fixed-native-saved-failure',setup(b){
   b.onResolve({filter:/.*/},args=>{
    if(permittedExternals.has(args.path)){externals.add(args.path);return {path:args.path,external:true};}
    const relative=args.path.startsWith('/')?args.path:path.posix.normalize(path.posix.join(path.posix.dirname(args.importer||'/entry.ts'),args.path));
    const file=[relative,relative+'.ts',relative+'.json'].find(value=>reviewed.has(value)||value.startsWith('/native/')&&nativeFiles.has(value.slice(8)));
    need(file&&!file.includes('\\'),'module_scope');return {path:file,namespace:'pinned'};
   });
   b.onLoad({filter:/.*/,namespace:'pinned'},args=>{
    if(!sources.has(args.path)){
     need(sources.size<8,'source_limit');const content=reviewed.has(args.path)?reviewed.get(args.path):git(['show',profile.nativeSha+':'+args.path.slice(8)]);
     sourceBytes+=Buffer.byteLength(content);need(sourceBytes<=256*1024,'source_limit');sources.set(args.path,content);
    }
    return {contents:sources.get(args.path),loader:args.path.endsWith('.json')?'json':'ts'};
   });
  }}]});
 const source=built.outputFiles[0].text,program=Buffer.from(savedFailureRuntimeProgram(source));need(program.length<=512*1024,'program_limit');
 const manifest=[...sources].map(([file,content])=>({file,bytes:Buffer.byteLength(content),sha256:hash(content),origin:reviewed.has(file)?'reviewed-isolated-extension':'exact-native-git'})).sort((a,b)=>a.file.localeCompare(b.file,'en'));
 const reviewedManifest=[...reviewed].map(([file,content])=>({file,bytes:Buffer.byteLength(content),sha256:hash(content)}));
 let host=await fs.readFile(path.join(root,'host-profile/host-contract.template.py'),'utf8');
 const validation=await fs.readFile(path.join(root,'host-profile/runtime-report-validation.py'),'utf8');need(host.includes(validation),'host_validation');
 const binding={EXECUTION_ENABLED:profile.executionEnabled,ACCEPTED_RUNTIME:profile.nativeSha,ACCEPTED_IMAGE:profile.acceptedImageId,
  ACCEPTED_RECEIPT:profile.acceptedReceiptSha256,CALCULATION:profile.calculationVersion,SCOPE_SHA256:hash(JSON.stringify(profile)),EXPECTED_PROGRAM_SHA256:hash(program)};
 for(const [key,value]of Object.entries(binding)){const pattern=new RegExp('^'+key+' = .+$','m');need(pattern.test(host),'host_binding');
  host=host.replace(pattern,key+' = '+(value===null?'None':typeof value==='boolean'?value?'True':'False':JSON.stringify(value)));}
 const audit={nativeSha:profile.nativeSha,nativeTree:tree,executionEnabled:profile.executionEnabled,acceptedImageId:profile.acceptedImageId,
  acceptedReceiptSha256:profile.acceptedReceiptSha256,moduleCount:manifest.length,sourceBytes,sourceManifestSha256:hash(JSON.stringify(manifest)),
  reviewedSourcesSha256:hash(JSON.stringify(reviewedManifest)),profileSha256:hash(JSON.stringify(profile)),bundleBytes:Buffer.byteLength(source),bundleSha256:hash(source),
  programBytes:program.length,programSha256:hash(program),hostProgramBytes:Buffer.byteLength(host),hostProgramSha256:hash(host),
  esbuildVersion:require('esbuild/package.json').version,externals:[...externals].sort(),providerRequests:0,hostRequests:0,credentialReads:0,installedRuntimeClaimed:false};
 return {profile,source,program,host,audit,manifest,reviewedManifest};
}
