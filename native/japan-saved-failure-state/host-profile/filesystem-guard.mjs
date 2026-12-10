/** This operation requires no local data, seed, index or filesystem write. */
export function createDeniedFilesystem(fs){
 const counters={filesystemReads:0,filesystemWrites:0,blockedFilesystemAttempts:0};
 const deny=()=>{counters.blockedFilesystemAttempts++;throw Error('saved_failure_filesystem_scope');};
 const guarded=Object.fromEntries(Object.keys(fs).map(key=>[key,deny]));
 guarded.constants=Object.freeze({...fs.constants});
 guarded.promises=Object.freeze(Object.fromEntries(Object.keys(fs.promises).map(key=>[key,deny])));
 return {fs:Object.freeze(guarded),assertClean:()=>{if(counters.blockedFilesystemAttempts)throw Error('saved_failure_filesystem_scope');},
  counters:()=>({...counters})};
}
