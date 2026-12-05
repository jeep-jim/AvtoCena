import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {archiveGreenPricingContext,validateGreenPreparationPlan,validateGreenSourceReference,readGreenPreparationPlan} from '../scripts/catalog-next/green-native-prepare.mjs';

const execute=promisify(execFile),root=path.resolve(new URL('..',import.meta.url).pathname);
async function fixture(t) {
 const parent=await fs.mkdtemp(path.join(os.tmpdir(),'green-private-archive-'));t.after(()=>fs.rm(parent,{recursive:true,force:true}));
 const directory=path.join(parent,'context');await fs.mkdir(directory,{mode:0o700});
 const files={'GREEN_PRICING_CONTEXT.json':'{"private":"sealed receipt"}',
  'evidence/baseline/current.json':'{"updatedAt":"old actual date","editorial":"private synthetic"}',
  'evidence/fx/cbr.xml.bin':'<ValCurs Date="05.12.2026">raw fixture</ValCurs>',
  'evidence/objects/first.bin':'{"actualSavedInput":true}',
  'data/markets/markets.json':'[{"id":"japan","privateSavedConfiguration":true}]',
  'NORMALIZATION.ndjson':'{"id":"green-1","disposition":"unpriced"}\n'};
 for(const [name,bytes] of Object.entries(files)){await fs.mkdir(path.dirname(path.join(directory,name)),{recursive:true,mode:0o700});
  await fs.writeFile(path.join(directory,name),bytes,{mode:0o600});}
 return {parent,directory,files,filename:path.join(parent,'PRICING_CONTEXT.tar.gz')};
}
test('full private context archive keeps baseline, source evidence, XML and normalized decisions byte for byte',async t=>{
 const f=await fixture(t),checked=[];
 const result=await archiveGreenPricingContext({...f,verifyContext:async directory=>{
  checked.push(directory);for(const [name,bytes] of Object.entries(f.files))assert.equal(await fs.readFile(path.join(directory,name),'utf8'),bytes);
 }});
 assert.equal(result.files.length,Object.keys(f.files).length);assert.equal(checked.length,2);assert.equal(checked[0],f.directory);assert.notEqual(checked[1],f.directory);
 assert.equal((await fs.stat(f.filename)).mode&0o777,0o600);
 const listing=(await execute('/bin/tar',['-tzf',f.filename])).stdout;
 for(const name of Object.keys(f.files))assert.ok(listing.includes('./'+name+'\n'));
 assert.deepEqual((await fs.readdir(f.parent)).sort(),['PRICING_CONTEXT.tar.gz','context']);
 await assert.rejects(archiveGreenPricingContext(f),{code:'EEXIST'});
});
test('context archive rejects symlinks, missing raw evidence and failed authority before upload',async t=>{
 await t.test('symlink',async t=>{const f=await fixture(t);await fs.symlink('GREEN_PRICING_CONTEXT.json',path.join(f.directory,'alias'));
  await assert.rejects(archiveGreenPricingContext(f),/archive_symlink/);});
 await t.test('missing XML',async t=>{const f=await fixture(t);await fs.unlink(path.join(f.directory,'evidence/fx/cbr.xml.bin'));
  await assert.rejects(archiveGreenPricingContext(f),/archive_evidence/);});
 await t.test('authority lost',async t=>{const f=await fixture(t);await assert.rejects(archiveGreenPricingContext({...f,assertAuthority:async()=>{throw Error('owner_off');}}),/owner_off/);
  await assert.rejects(fs.stat(f.filename),{code:'ENOENT'});});
});
test('reviewed preparation plan pins accepted runtime/encyclopedia and the exact already captured source',async()=>{
 const plan=await readGreenPreparationPlan(root);
 assert.equal(plan.runtimeSha,'1d5bb7455c162a65bf06e1b20f392122badfad66');
 assert.equal(plan.bootstrapSource.identity.runId,'47532366244');assert.equal(plan.bootstrapSource.sourceCount,524);assert.equal(plan.bootstrapSource.pageCount,11);
 assert.equal(plan.bootstrapSource.collectionSha256,'9c9ca6ca5b7d0475fa36b426f45e704638fdde5dd90fe861aea18673f8a32cbe');
 assert.throws(()=>validateGreenPreparationPlan({...plan,runtimeSha:'a'.repeat(40)}),/plan/);
 assert.throws(()=>validateGreenPreparationPlan({...plan,encyclopedia:{...plan.encyclopedia,expectedIndexDigest:'b'.repeat(64)}}),/plan/);
 assert.throws(()=>validateGreenSourceReference({...plan.bootstrapSource,pageCount:10}),/source_reference/);
 assert.throws(()=>validateGreenSourceReference({...plan.bootstrapSource,identity:{...plan.bootstrapSource.identity,runId:'../other'}}),/identity/);
});
