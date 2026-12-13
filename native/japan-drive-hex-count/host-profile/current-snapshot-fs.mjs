/** Narrow variant of the existing guarded COUNT filesystem bridge. The first
 * read establishes the current index hash, rather than pinning yesterday's
 * contents; every subsequent check must match those exact bytes and path. */
export function createCurrentSnapshotFs(fs,path,crypto,cwd){
 const maxIndexBytes=128*1024*1024;
 // The accepted calculation reader needs both immutable components.
 // Only the exact reviewed sibling can be opened, within the original
 // combined byte ceiling and before/after consistency checks.
 const chassisSha='722e86d7286ae2c6dfa156ab958292d92f88a828e5096ca2e6f23c80b3a9af5f';
 const counters={chassisReads:0,chassisBytesRead:0,seedConfigReads:0,indexReads:0,indexBytesRead:0,blockedFilesystemAttempts:0};
 const denied=()=>{counters.blockedFilesystemAttempts++;throw Error('group_observation_filesystem_scope');};
 const roots=new Set([path.join(cwd,'data'),path.join(cwd,'..','..','data'),path.join(cwd,'..','data'),
  path.join(cwd,'apps','web','..','..','data')].map(value=>path.resolve(value)));
 const seeds=new Set([...roots].map(root=>path.join(root,'integrations','ajes','config.json')));
 const indexes=new Set([...roots].map(root=>path.join(root,'knowledge','encyclopedia','calculation-v1.json')));
 let chassisPath=null,chassisLoaded=false;
 const scope=value=>{if(typeof value!=='string'||!path.isAbsolute(value))denied();const target=path.resolve(value);
  if(!roots.has(target)&&!seeds.has(target)&&!indexes.has(target)&&target!==chassisPath)denied();return target;};
 const existsSync=value=>{
  const target=scope(value);let info;
  try{info=fs.lstatSync(target);}catch(error){if(error?.code==='ENOENT'||error?.code==='ENOTDIR')return false;throw error;}
  if(info.isSymbolicLink()||roots.has(target)&&!info.isDirectory()||!roots.has(target)&&!info.isFile()||fs.realpathSync(target)!==target)denied();return true;
 };
 const readBounded=(target,max,index)=>{
  if(!existsSync(target)){const error=Error('missing_bound_file');error.code='ENOENT';throw error;}
  let fd;try{
   fd=fs.openSync(target,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);const before=fs.fstatSync(fd);
   if(!before.isFile()||before.size>max||target===chassisPath&&(before.mode&0o077||before.nlink!==1))denied();
   const buffer=Buffer.alloc(before.size+1);let bytes=0;
   while(bytes<buffer.length){const n=fs.readSync(fd,buffer,bytes,buffer.length-bytes,null);if(!n)break;bytes+=n;if(index==='chassis')counters.chassisBytesRead+=n;else if(index)counters.indexBytesRead+=n;}
   const after=fs.fstatSync(fd);
   if(bytes!==before.size||before.ino!==after.ino||before.size!==after.size||before.mtimeMs!==after.mtimeMs||before.ctimeMs!==after.ctimeMs)denied();
   return buffer.subarray(0,bytes);
  }finally{if(fd!==undefined)fs.closeSync(fd);}
 };
 let binding=null,indexPath=null;
 const checkedChassis=target=>{
  if(!binding||target!==chassisPath||counters.chassisReads>=counters.indexReads||counters.chassisReads>=3)denied();
  counters.chassisReads++;
  const body=readBounded(target,maxIndexBytes-binding.bytes,'chassis');
  if(crypto.createHash('sha256').update(body).digest('hex')!==chassisSha)throw Error('group_observation_chassis_changed');
  chassisLoaded=true;
  return body;
 };
 const checkedIndex=target=>{
  if(counters.indexReads>=3)denied();counters.indexReads++;
  const body=readBounded(target,maxIndexBytes,true),next={bytes:body.length,rawSha256:crypto.createHash('sha256').update(body).digest('hex')};
  if(binding&&(indexPath!==target||next.bytes!==binding.bytes||next.rawSha256!==binding.rawSha256))throw Error('group_observation_index_changed');
  if(!binding){
   binding=Object.freeze(next);indexPath=target;
   chassisPath=path.join(path.dirname(indexPath),'shared-chassis-'+chassisSha+'.json');
  }else if(chassisLoaded)checkedChassis(chassisPath);
  return body;
 };
 const readFile=async(value,options)=>{const target=scope(value);if(!seeds.has(target)||!['utf8','utf-8'].includes(options))denied();
  counters.seedConfigReads++;if(counters.seedConfigReads>8)denied();return readBounded(target,65536,false).toString('utf8');};
 const readFileSync=(value,options)=>{const target=scope(value);
  if(!['utf8','utf-8'].includes(options))denied();
  if(target===chassisPath&&!chassisLoaded)return checkedChassis(target).toString('utf8');
  if(!indexes.has(target)||indexPath!==null)denied();
  return checkedIndex(target).toString('utf8');};
 const guarded=Object.fromEntries(Object.keys(fs).map(key=>[key,denied]));
 guarded.existsSync=existsSync;guarded.readFileSync=readFileSync;guarded.constants=Object.freeze({...fs.constants});
 guarded.promises=Object.freeze({...Object.fromEntries(Object.keys(fs.promises).map(key=>[key,denied])),readFile});
 return {fs:Object.freeze(guarded),assertClean:()=>{if(counters.blockedFilesystemAttempts)throw Error('group_observation_filesystem_scope');},
  assertIndexCurrent:()=>{if(!indexPath)throw Error('group_observation_index_changed');checkedIndex(indexPath);},
  chassisLoaded:()=>chassisLoaded,binding:()=>binding,counters:()=>({...counters})};
}
