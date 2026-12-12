import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export async function restoreSharedChassis(storage,root){
 const pin=path.join(root,'apps/web/lib/encyclopedia/shared-chassis-revision.json');
 let meta;
 try{meta=JSON.parse(await fs.readFile(pin,'utf8'));}
 catch(error){if(error.code==='ENOENT')return null;throw error;}
 if(meta?.version!==1||!/^([0-9a-f]{64})$/.test(meta.sha256))throw Error('shared_chassis_pin_invalid');
 const snapshot=await storage.readJson('knowledge/encyclopedia/v1/shared-chassis-drive/revisions/'+meta.sha256+'.json',null);
 if(snapshot?.version!==1||snapshot.kind!=='shared-chassis-drive'||!Array.isArray(snapshot.rows)||hash(snapshot)!==meta.sha256)
  throw Error('shared_chassis_revision_invalid');
 // The private directory travels only with the local preparation/release.
 // Never include it in browser props, reports or a public checkout.
 const target=path.join(root,'data/knowledge/encyclopedia/shared-chassis-'+meta.sha256+'.json');
 await fs.mkdir(path.dirname(target),{recursive:true});
 const tmp=target+'.'+randomUUID()+'.tmp';
 try{
  await fs.writeFile(tmp,JSON.stringify(snapshot),{mode:0o600,flag:'wx'});
  if(hash(JSON.parse(await fs.readFile(tmp,'utf8')))!==meta.sha256)throw Error('shared_chassis_restore_failed');
  await fs.rename(tmp,target);
 }finally{await fs.rm(tmp,{force:true});}
 return meta.sha256;
}
