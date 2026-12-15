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

import {createHash} from 'node:crypto';
import {projectPriorRemoval163,projectBoundedSshExitDailyRelease,projectJapanLifecycleDailyRelease,JAPAN_LIFECYCLE_DAILY_RETAINED_SHA256} from './helpers/japan-lifecycle-release-projection.mjs';
test('163 preserves frozen installers and detects damaged guard or historical code',async()=>{
  const sha=v=>createHash('sha256').update(v).digest('hex');
  const daily=await fs.readFile('scripts/catalog-next/daily-release.mjs','utf8');
  assert.equal(sha(projectBoundedSshExitDailyRelease(daily)),'2bd10d534b6ca1e039aacaf108118c993a78b0f47405cd2992abb906aaa795af');
  assert.equal(sha(projectJapanLifecycleDailyRelease(daily)),JAPAN_LIFECYCLE_DAILY_RETAINED_SHA256);
  assert.throws(()=>projectPriorRemoval163(daily.replace('if (historical) requireAbsent163(value);','')),/exact reviewed bytes/);
  assert.equal(sha(await fs.readFile('scripts/catalog-next/prior-removal163.mjs')),'e7cc16757ee5928c220df40c0478d01b829437a137e532dcb3665bcf7b9af05c');
  assert.equal(sha(await fs.readFile('scripts/catalog-next/history/release163-host.py')),'fa3ec840eabf9caff32c64a9205a5a0caafd13c9c6a220d30f19cb0aef7f607d');
});
