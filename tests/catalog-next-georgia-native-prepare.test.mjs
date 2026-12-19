import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {archiveGeorgiaPricingContext,validateGeorgiaPreparationPlan,validateGeorgiaSourceReference,readGeorgiaPreparationPlan} from '../scripts/catalog-next/georgia-native-prepare.mjs';
import {georgiaNormalizerPins} from '../scripts/catalog-next/georgia-prepare.mjs';

const execute=promisify(execFile),root=path.resolve(new URL('..',import.meta.url).pathname);
test('actual complete preparation pins the JSON MyAuto adapter and its observed enum dictionary before source replay',async()=>{
 const pins=await georgiaNormalizerPins('complete');
 for(const file of ['scripts/catalog-next/georgia-myauto-json.mjs','scripts/catalog-next/georgia-myauto-enums.mjs','scripts/catalog-next/georgia-myauto-saved-source.mjs']){
  const pin=pins.find(row=>row.file===file);assert.ok(pin,file);
  const bytes=await fs.readFile(path.join(root,file));assert.equal(pin.bytes,bytes.length);
  assert.equal(pin.sha256,createHash('sha256').update(bytes).digest('hex'));
 }
 assert.equal(pins.some(pin=>pin.file.endsWith('georgia-myauto-html.mjs')),false);
 assert.deepEqual(pins,await georgiaNormalizerPins('complete'));
 assert.equal((await georgiaNormalizerPins('provider')).some(pin=>pin.file.includes('georgia-myauto-')),false);
});
test('every source mode pins the actual saved-field extractor bytes alongside all prior normalization dependencies',async()=>{
 const common=['georgia-normalized-source.mjs','georgia-normalized-source-v2.mjs','georgia-saved-field-values.mjs','georgia-autopapa-html.mjs',
  'georgia-saved-source.mjs','georgia-source-observation.mjs','parser-source-storage.mjs','private-storage.mjs']
  .map(file=>'scripts/catalog-next/'+file).concat('scripts/lib/catalog-raw-gc-s3.mjs');
 const complete=['georgia-complete-source.mjs','georgia-provider-capture.mjs','georgia-source-replay.mjs',
  'georgia-source-immutable-write.mjs','georgia-autopapa-provider-source.mjs','georgia-myauto-json.mjs',
  'georgia-myauto-enums.mjs','georgia-myauto-saved-source.mjs'].map(file=>'scripts/catalog-next/'+file);
 const preserving=['georgia-provider-preserving-source.mjs','georgia-provider-preserving-schema.mjs',
  'georgia-detail-specs.mjs','georgia-retained-gallery.mjs','georgia-retained-provider.mjs'].map(file=>'scripts/catalog-next/'+file);
 const helper='scripts/catalog-next/georgia-saved-field-values.mjs';
 const helperBytes=await fs.readFile(path.join(root,helper));
 for(const [mode,expected]of [['provider',common],['complete',[...common,...complete]],
  ['preserving',[...common,...complete,...preserving]]]){
  const pins=await georgiaNormalizerPins(mode),pin=pins.find(row=>row.file===helper);
  assert.ok(pin,mode+' must bind the actual supplementary extractor used by its normalizer');
  assert.deepEqual(pin,{file:helper,bytes:helperBytes.length,sha256:createHash('sha256').update(helperBytes).digest('hex')});
  assert.deepEqual(pins.map(row=>row.file),[...expected].sort(),mode+' preserves all prior dependencies without duplicates');
  for(const entry of pins){const bytes=await fs.readFile(path.join(root,entry.file));
   assert.deepEqual(entry,{file:entry.file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
  }
  assert.deepEqual(await georgiaNormalizerPins(mode),pins,mode+' retains the same before/after normalization pins');
 }
});
async function fixture(t) {
 const parent=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-private-archive-'));t.after(()=>fs.rm(parent,{recursive:true,force:true}));
 const directory=path.join(parent,'context');await fs.mkdir(directory,{mode:0o700});
 const files={'GEORGIA_RUNTIME_INPUTS.json':'{"baseline":"immutable exact sources"}',
  'GEORGIA_PRICING_CONTEXT.json':'{"private":"sealed receipt"}',
  'evidence/baseline/current.json':'{"updatedAt":"old actual date","editorial":"private synthetic"}',
  'evidence/fx/cbr.xml.bin':'<ValCurs Date="05.12.2026">raw fixture</ValCurs>',
  'evidence/objects/first.bin':'{"actualSavedInput":true}',
  'data/markets/markets.json':'[{"id":"japan","privateSavedConfiguration":true}]',
  'NORMALIZATION.ndjson':'{"id":"georgia-1","disposition":"unpriced"}\n'};
 for(const [name,bytes] of Object.entries(files)){await fs.mkdir(path.dirname(path.join(directory,name)),{recursive:true,mode:0o700});
  await fs.writeFile(path.join(directory,name),bytes,{mode:0o600});}
 return {parent,directory,files,filename:path.join(parent,'PRICING_CONTEXT.tar.gz')};
}
test('full private context archive keeps baseline, source evidence, XML and normalized decisions byte for byte',async t=>{
 const f=await fixture(t),checked=[];
 const result=await archiveGeorgiaPricingContext({...f,verifyContext:async directory=>{
  checked.push(directory);for(const [name,bytes] of Object.entries(f.files))assert.equal(await fs.readFile(path.join(directory,name),'utf8'),bytes);
 }});
 assert.equal(result.files.length,Object.keys(f.files).length);assert.equal(checked.length,2);assert.equal(checked[0],f.directory);assert.notEqual(checked[1],f.directory);
 assert.equal((await fs.stat(f.filename)).mode&0o777,0o600);
 const listing=(await execute('/bin/tar',['-tzf',f.filename])).stdout;
 for(const name of Object.keys(f.files))assert.ok(listing.includes('./'+name+'\n'));
 assert.deepEqual((await fs.readdir(f.parent)).sort(),['PRICING_CONTEXT.tar.gz','context']);
 await assert.rejects(archiveGeorgiaPricingContext(f),{code:'EEXIST'});
});
test('context archive rejects symlinks, missing raw evidence and failed authority before upload',async t=>{
 await t.test('symlink',async t=>{const f=await fixture(t);await fs.symlink('GEORGIA_PRICING_CONTEXT.json',path.join(f.directory,'alias'));
  await assert.rejects(archiveGeorgiaPricingContext(f),/archive_symlink/);});
 await t.test('missing XML',async t=>{const f=await fixture(t);await fs.unlink(path.join(f.directory,'evidence/fx/cbr.xml.bin'));
  await assert.rejects(archiveGeorgiaPricingContext(f),/archive_evidence/);});
 await t.test('authority lost',async t=>{const f=await fixture(t);await assert.rejects(archiveGeorgiaPricingContext({...f,assertAuthority:async()=>{throw Error('owner_off');}}),/owner_off/);
  await assert.rejects(fs.stat(f.filename),{code:'ENOENT'});});
});
const sourceReference=()=>({identity:{runId:'31',attempt:'1',revision:'a'.repeat(40)},collectionSha256:'b'.repeat(64),
 sourceObservedAt:'2026-12-05T14:00:00.000Z',sourceCount:51,providerReferences:[
 {sourceId:'autopapa_georgia_open',identity:{runId:'32',attempt:'1',revision:'c'.repeat(40)},sourceRoot:'catalog/market-rebuild/v1/georgia/runs/32/1/source/',collectionSha256:'d'.repeat(64)},
 {sourceId:'myauto_georgia_list',identity:{runId:'33',attempt:'1',revision:'e'.repeat(40)},sourceRoot:'catalog/market-rebuild/v1/georgia/runs/33/1/source/',collectionSha256:'f'.repeat(64)}]});
test('preparation keeps fixed2015 and accepted pricing; unbound bootstrap cannot authorize source preparation',async()=>{
 const plan=await readGeorgiaPreparationPlan(root);
 assert.equal(plan.runtimeSha,'1d5bb7455c162a65bf06e1b20f392122badfad66');assert.equal(plan.minimumYear,2015);
 assert.throws(()=>validateGeorgiaPreparationPlan({...plan,runtimeSha:'a'.repeat(40)}),/plan/);
 assert.throws(()=>validateGeorgiaPreparationPlan({...plan,minimumYear:2020}),/plan/);
 assert.throws(()=>validateGeorgiaPreparationPlan({...plan,encyclopedia:{...plan.encyclopedia,expectedIndexDigest:'b'.repeat(64)}}),/plan/);
 const ref=sourceReference();assert.equal(validateGeorgiaSourceReference(ref),ref);
 const completePlan={...plan,bootstrapSource:ref};delete completePlan.sourceMode;
 assert.equal(validateGeorgiaPreparationPlan(completePlan).bootstrapSource,ref);
 for(const patch of [{providerReferences:ref.providerReferences.slice(0,1)},
  {providerReferences:[ref.providerReferences[1],ref.providerReferences[0]]},
  {providerReferences:[ref.providerReferences[0],{...ref.providerReferences[1],sourceRoot:ref.providerReferences[0].sourceRoot}]},
  {providerReferences:[ref.providerReferences[0],{...ref.providerReferences[1],collectionSha256:'missing'}]},
  {sourceCount:-1},{identity:{...ref.identity,runId:'../other'}}])
  assert.throws(()=>validateGeorgiaSourceReference({...ref,...patch}),/(source_reference|provider_reference|provider_source_scope|identity)/);
});
test('preparation accepts each explicit source mode and rejects both mismatched reference pairs',async()=>{
 const plan=await readGeorgiaPreparationPlan(root),complete={...plan,bootstrapSource:sourceReference()};delete complete.sourceMode;
 const provider=complete.bootstrapSource.providerReferences[0];
 const preserving={...plan,sourceMode:'provider-preserving',bootstrapSource:{...complete.bootstrapSource,
  version:2,kind:'georgia-provider-preserving-reference-v2',providerReferences:[{...provider,
   sourceRoot:provider.sourceRoot+'providers/'+provider.sourceId+'/'}]}};
 assert.equal(validateGeorgiaPreparationPlan(complete),complete);
 assert.equal(validateGeorgiaPreparationPlan(preserving),preserving);
 assert.throws(()=>validateGeorgiaPreparationPlan({...complete,sourceMode:'provider-preserving'}),/plan_source_mode/);
 const missingMode={...preserving};delete missingMode.sourceMode;
 assert.throws(()=>validateGeorgiaPreparationPlan(missingMode),/plan_source_mode/);
 assert.throws(()=>validateGeorgiaPreparationPlan({...preserving,sourceMode:'complete'}),/plan_source_mode/);
});
