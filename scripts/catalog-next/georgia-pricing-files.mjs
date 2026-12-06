import fs from 'node:fs/promises';
import path from 'node:path';

const need=(value,code)=>{if(!value)throw Error('georgia_context_'+code);};
const fields=['dev','ino','mode','nlink','size','mtimeNs','ctimeNs'];
const stamp=stat=>fields.map(field=>stat[field]);
const equal=(left,right)=>left.length===right.length&&left.every((value,index)=>value===right[index]);

/** Metadata supplements the full cryptographic opens at both session ends.
 * The complete data/context tree and controlled runtime trees are recorded,
 * including directories: a new, removed or replaced entry cannot hide behind
 * a cache. Nanosecond ctime also catches equal-size edits with restored mtime.
 * No metadata observation is substituted for the initial/final hash proof. */
export async function createGeorgiaPricingFileGuard({directory,runtimeRoot,runtimePaths}={}){
 need(Array.isArray(runtimePaths)&&runtimePaths.length>0,'file_guard_scope');
 for(const root of [directory,runtimeRoot])need(typeof root==='string'&&path.isAbsolute(root)
  &&path.normalize(root)===root&&await fs.realpath(root)===root,'file_guard_scope');
 const entries=new Map(),absent=new Set(),boundaries=new Set([directory,runtimeRoot]);
 const exists=async filename=>{try{await fs.lstat(filename);return true;}catch(error){if(error?.code!=='ENOENT')throw error;absent.add(filename);return false;}};
 async function remember(filename,recursive){
  const info=await fs.lstat(filename,{bigint:true});
  need(!info.isSymbolicLink()&&(info.isFile()||info.isDirectory())&&(!info.isFile()||info.nlink===1n),'file_guard_type');
  const prior=entries.get(filename),current=stamp(info);need(!prior||equal(prior,current),'files_changed');
  entries.set(filename,current);
  if(recursive&&info.isDirectory())for(const name of (await fs.readdir(filename)).sort()){
   need(name!=='.'&&name!=='..'&&!name.includes('\\'),'file_guard_scope');await remember(path.join(filename,name),true);
  }
 }
 await remember(directory,true);await remember(runtimeRoot,false);
 for(const relative of runtimePaths){
  need(typeof relative==='string'&&relative.length>0&&!path.isAbsolute(relative)
   &&relative.split('/').every(part=>part!==''&&part!=='.'&&part!=='..')&&!relative.includes('\\'),'file_guard_scope');
  const filename=path.join(runtimeRoot,relative);
  let parent=path.dirname(filename);while(parent!==runtimeRoot){if(await exists(parent))await remember(parent,false);parent=path.dirname(parent);}
  if(await exists(filename)){need(await fs.realpath(filename)===filename,'file_guard_scope');boundaries.add(filename);await remember(filename,true);}
 }
 const expected=[...entries],observations=Object.freeze({entries:expected.length});
 async function assertUnchanged(){
  try{
   for(const filename of boundaries)need(await fs.realpath(filename)===filename,'files_changed');
   for(const filename of absent){try{await fs.lstat(filename);throw Error('georgia_context_files_changed');}catch(error){need(error?.code==='ENOENT','files_changed');}}
   let cursor=0;
   await Promise.all(Array.from({length:Math.min(16,expected.length)},async()=>{for(;;){
    const index=cursor++;if(index>=expected.length)return;const [filename,before]=expected[index];
    const current=await fs.lstat(filename,{bigint:true});need(!current.isSymbolicLink()&&equal(before,stamp(current)),'files_changed');
   }}));
  }catch{throw Error('georgia_context_files_changed');}
 }
 await assertUnchanged();return Object.freeze({assertUnchanged,observations});
}
