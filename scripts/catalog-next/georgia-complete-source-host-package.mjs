import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {GEORGIA_HOST_NODE_VERSION,GEORGIA_HOST_FILE_NAMES,GEORGIA_HOST_FILE_LIMITS,GEORGIA_HOST_WORKFLOW,GEORGIA_HOST_OPERATION,
 GEORGIA_HOST_CYCLE_PROFILE,GEORGIA_HOST_AUTOPAPA_PROFILE,GEORGIA_HOST_AUTOPAPA_CYCLE_MODE,validateGeorgiaHostBinding,georgiaHostNeed as need,georgiaHostSame as same,georgiaHostHash as hash}
 from './georgia-complete-source-host-contract.mjs';

const WORKER='scripts/catalog-next/georgia-complete-source-host-worker.mjs';
const SUPERVISOR='scripts/catalog-next/georgia-complete-source-host.py';
const PROVIDERS=['scripts/catalog-next/georgia-autopapa-provider-host.py','scripts/catalog-next/georgia-myauto-source-host.py'];
const EXTRA=[SUPERVISOR,'scripts/catalog-next/georgia-complete-source-host-controller.mjs',
 'scripts/catalog-next/georgia-complete-source-host-ssh.mjs','scripts/catalog-next/georgia-complete-source-host-package.mjs',
 'scripts/catalog-next/georgia-complete-source-entry.mjs','scripts/lib/readonly-marker-invocation.mjs',
 'docs/operations/regcloud-staging-known-hosts','package.json','package-lock.json'];
const BUILTINS=new Set(['node:assert/strict','node:crypto','node:fs/promises','node:child_process','node:url','node:path',
 'node:readline','node:perf_hooks','node:fs','node:zlib','node:timers/promises']);
const json=value=>Buffer.from(JSON.stringify(value)+'\n');

export async function hashGeorgiaHostFile(filename,limit){
 const stat=await fs.lstat(filename);need(stat.isFile()&&!stat.isSymbolicLink()&&stat.size>0&&stat.size<=limit,'file_shape');
 const digest=createHash('sha256');let bytes=0;
 for await(const chunk of createReadStream(filename)){bytes+=chunk.length;need(bytes<=limit,'file_size');digest.update(chunk);}
 need(bytes===stat.size,'file_changed');return {bytes,sha256:digest.digest('hex')};
}

/** Compile only immutable regular Git blobs from the caller's actual native
 * revision. The build runs before launching SSH and has no network capability.
 * The returned object remains in this one native process until it is streamed;
 * an editable manifest on disk is never accepted as compilation authority. */
export async function sealGeorgiaHostPackage({root,directory,identity,invocation,profile,assertNativeAuthority,
 nodePath=process.execPath}={}){
 need(['complete-source','cycle','autopapa-source','autopapa-cycle'].includes(profile)&&typeof assertNativeAuthority==='function','package_profile');
 const cycle=profile==='cycle'||profile==='autopapa-cycle',autopapa=profile==='autopapa-source'||profile==='autopapa-cycle',
  providerFiles=autopapa?PROVIDERS.slice(0,1):PROVIDERS;
 need(typeof root==='string'&&path.isAbsolute(root)&&await fs.realpath(root)===root
  &&typeof directory==='string'&&path.isAbsolute(directory)&&await fs.realpath(directory)===directory,'package_directory');
 const mode=await fs.lstat(directory);need(mode.isDirectory()&&!mode.isSymbolicLink()&&(mode.mode&0o777)===0o700,'package_directory');
 need(process.version===GEORGIA_HOST_NODE_VERSION,'runner_node_version');
 need(same(await assertNativeAuthority(),invocation),'native_invocation');
 const sourceFiles=new Map(),buffers=new Map();
 const git=args=>{try{return execFileSync('git',['--no-optional-locks','--no-replace-objects','-c','core.fsmonitor=false',...args],
  {cwd:root,stdio:['ignore','pipe','pipe'],maxBuffer:16*1024*1024});}catch{throw Error('georgia_host_source_git_blob');}};
 const read=relative=>{
  need(typeof relative==='string'&&/^[A-Za-z0-9_.\/-]+$/.test(relative)&&!relative.startsWith('/')
   &&!relative.split('/').some(part=>['','..','.'].includes(part))&&!relative.startsWith('node_modules/'),'module_scope');
  if(buffers.has(relative))return buffers.get(relative);
  const entry=git(['ls-tree','-z',identity.revision,'--',relative]).toString('utf8');
  const match=/^(100644|100755) blob ([a-f0-9]{40})\t([^\0]+)\0$/.exec(entry);need(match&&match[3]===relative,'git_regular_file');
  const bytes=git(['show',identity.revision+':'+relative]);need(bytes.length>0&&bytes.length<=8*1024*1024,'module_size');
  need(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')===match[2],'git_blob_digest');
  buffers.set(relative,bytes);sourceFiles.set(relative,{path:relative,gitBlob:match[2],bytes:bytes.length,sha256:hash(bytes)});return bytes;
 };
 const compiled=await build({entryPoints:[path.join(root,WORKER)],absWorkingDir:root,bundle:true,platform:'node',format:'esm',
  target:'node24',write:false,metafile:true,treeShaking:true,logLevel:'silent',tsconfigRaw:{},plugins:[{name:'native-immutable-source',setup(builder){
   builder.onResolve({filter:/^[^./]/},args=>{
    if(path.isAbsolute(args.path)){need(args.path===path.join(root,WORKER),'entry_scope');return {path:args.path};}
    need(BUILTINS.has(args.path),'module_dependency');return {path:args.path,external:true};
   });
   builder.onLoad({filter:/\.(?:mjs|js|ts)$/},args=>{
    const relative=path.relative(root,args.path).split(path.sep).join('/');
    need(relative.startsWith('scripts/catalog-next/')||relative.startsWith('scripts/lib/')||relative.startsWith('apps/web/lib/'),'module_scope');
    return {contents:new TextDecoder('utf-8',{fatal:true}).decode(read(relative)),loader:relative.endsWith('.ts')?'ts':'js',resolveDir:path.dirname(args.path)};
   });
  }}]});
 need(compiled.outputFiles?.length===1&&compiled.outputFiles[0].contents.length<=GEORGIA_HOST_FILE_LIMITS[1]
  &&Object.values(compiled.metafile.outputs).every(output=>output.imports.every(row=>row.external&&BUILTINS.has(row.path))),'bundle_shape');
 for(const relative of [...EXTRA,...providerFiles])read(relative);
 read(cycle?'.github/workflows/catalog-next-georgia-cycle.yml':autopapa?'.github/workflows/catalog-next-georgia-autopapa-source.yml':'.github/workflows/catalog-next-georgia-complete-source.yml');
 if(cycle)read('scripts/catalog-next/georgia-cycle-entry.mjs');
 if(profile==='autopapa-source')read('scripts/catalog-next/georgia-autopapa-source-entry.mjs');
 const nativeNode=await fs.realpath(nodePath);need(nativeNode===await fs.realpath(process.execPath),'runner_node_path');
 const node=await hashGeorgiaHostFile(nativeNode,GEORGIA_HOST_FILE_LIMITS[0]);
 let version;try{version=execFileSync(nativeNode,['--version'],{env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:10000});}
 catch{throw Error('georgia_host_source_runner_node_version');}need(version===GEORGIA_HOST_NODE_VERSION+'\n','runner_node_version');
 const bodies=[null,Buffer.from(compiled.outputFiles[0].contents),...providerFiles.map(read)];
 const files=GEORGIA_HOST_FILE_NAMES.slice(0,bodies.length).map((name,index)=>({name,...(index===0?node:{bytes:bodies[index].length,sha256:hash(bodies[index])})}));
 const sources=[...sourceFiles.values()].sort((a,b)=>a.path.localeCompare(b.path));
 const binding=validateGeorgiaHostBinding({version:profile==='autopapa-cycle'?2:1,
  ...(profile==='autopapa-cycle'?{captureMode:GEORGIA_HOST_AUTOPAPA_CYCLE_MODE}:{}),identity:structuredClone(identity),invocation:structuredClone(invocation),
  workflow:cycle?GEORGIA_HOST_CYCLE_PROFILE.workflow:autopapa?GEORGIA_HOST_AUTOPAPA_PROFILE.workflow:GEORGIA_HOST_WORKFLOW,
  job:cycle?GEORGIA_HOST_CYCLE_PROFILE.job:'collect',operation:cycle?GEORGIA_HOST_CYCLE_PROFILE.operation:autopapa?GEORGIA_HOST_AUTOPAPA_PROFILE.operation:GEORGIA_HOST_OPERATION,
  nodeVersion:GEORGIA_HOST_NODE_VERSION,sourceManifestSha256:hash(json(sources)),files});
 const paths=[nativeNode];
 for(let index=1;index<files.length;index++){
  const filename=path.join(directory,files[index].name);await fs.writeFile(filename,bodies[index],{mode:0o400,flag:'wx'});paths.push(filename);
 }
 const supervisor=Buffer.from(read(SUPERVISOR)),packageSha256=hash(json(binding));
 need(same(await assertNativeAuthority(),invocation),'native_invocation');
 return Object.freeze({binding:Object.freeze(binding),packageSha256,paths:Object.freeze(paths),supervisor,
  supervisorSha256:hash(supervisor),sourceFiles:Object.freeze(sources)});
}
