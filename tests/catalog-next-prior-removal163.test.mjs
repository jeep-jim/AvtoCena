import test from 'node:test';
import assert from 'node:assert/strict';
import {priorRemoval163,requireAbsent163,verificationRoot163} from '../scripts/catalog-next/prior-removal163.mjs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const witness='3f5823aed8739bf6d745687ae7b7ece6ce75aca6bc229a194f4702535df4f98d';
const intent={status:'aborted',transition:'code-update',resolution:{kind:'rolled_back'},candidate:{runtimeSha:'d0e857bc69feb20ae8e552f4cd8a72baf1be95c3',imageId:'sha256:deccde1f399e193cf523d624f8cc9fa1bbcc67ad5dd1829e313e35d3bf477298'}};
test('163 only accepts the exact historical rolled-back publication',()=>{
  assert.equal(priorRemoval163(witness,intent),true);
  assert.equal(priorRemoval163('0'.repeat(64),intent),false);
  for(const delta of [{status:'committed'},{transition:'generation-update'},{resolution:null},{candidate:{}},{candidate:{...intent.candidate,imageId:'other'}}])
    assert.equal(priorRemoval163(witness,{...intent,...delta}),false);
});
test('163 refuses even a valid prepare or removal result',()=>{
  const result={kind:'china-terminal-app-image-cleanup-v1',completed:true,status:'already_absent',reason:'already_absent',uncertain:false,imagesRemoved:0};
  requireAbsent163(result);
  for(const delta of [{kind:'china-terminal-app-image-prepared-v1'},{status:'removed'},{imagesRemoved:1},{uncertain:true},{completed:false},{reason:'other'}])
    assert.throws(()=>requireAbsent163({...result,...delta}));
});
test('163 rejects substituted host bytes',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'verify163-'));
  try {
    await fs.mkdir(path.join(dir,'scripts/catalog-next/history'),{recursive:true});
    await fs.writeFile(path.join(dir,'scripts/catalog-next/history/release163-host.py'),'invalid');
    await assert.rejects(verificationRoot163(dir,dir),/history_integrity/);
  } finally {await fs.rm(dir,{recursive:true,force:true});}
});
