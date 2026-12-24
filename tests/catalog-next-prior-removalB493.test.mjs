import {requireAbsent163} from '../scripts/catalog-next/prior-removal163.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {priorRemovalB493,verificationRootB493} from '../scripts/catalog-next/prior-removalB493.mjs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const witness='8e43194fbdb2e11dba7ef791e41c0d865ca11b8cc897e836cc80552167c1bad4';
const intent={status:'aborted',transition:'code-update',resolution:{kind:'rolled_back'},candidate:{runtimeSha:'b493a575093ab7ade1dafb6022cecd8853879e02',imageId:'sha256:fee9b37b61acf048ef465167263eb03c20b6a4858ad4ee35df7ec424623ce2ad'}};
test('B493 only accepts the exact historical rolled-back publication',()=>{
  assert.equal(priorRemovalB493(witness,intent),true);
  assert.equal(priorRemovalB493('0'.repeat(64),intent),false);
  for(const delta of [{status:'committed'},{transition:'generation-update'},{resolution:null},{candidate:{}},{candidate:{...intent.candidate,imageId:'other'}}])
    assert.equal(priorRemovalB493(witness,{...intent,...delta}),false);
});
test('B493 refuses even a valid prepare or removal result',()=>{
  const result={kind:'china-terminal-app-image-cleanup-v1',completed:true,status:'already_absent',reason:'already_absent',uncertain:false,imagesRemoved:0};
  requireAbsent163(result);
  for(const delta of [{kind:'china-terminal-app-image-prepared-v1'},{status:'removed'},{imagesRemoved:1},{uncertain:true},{completed:false},{reason:'other'}])
    assert.throws(()=>requireAbsent163({...result,...delta}));
});
test('B493 rejects substituted host bytes',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'verifyB493-'));
  try {
    await fs.mkdir(path.join(dir,'scripts/catalog-next/history'),{recursive:true});
    await fs.writeFile(path.join(dir,'scripts/catalog-next/history/release-b493-host.py'),'invalid');
    await assert.rejects(verificationRootB493(dir,dir),/history_integrity/);
  } finally {await fs.rm(dir,{recursive:true,force:true});}
});


test('B493 reads the pinned host in an isolated folder',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'b493-'));
 try {
   const out=await verificationRootB493(process.cwd(),dir);
   assert.deepEqual(await fs.readFile(path.join(out,'scripts/catalog-next/release-host.py')),await fs.readFile('scripts/catalog-next/history/release-b493-host.py'));
 } finally {await fs.rm(dir,{recursive:true,force:true});}
});
