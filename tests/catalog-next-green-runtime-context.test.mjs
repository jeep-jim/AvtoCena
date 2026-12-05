import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {beginGreenRuntimeContext,captureGreenPricingFx,createGreenRuntimeReader,createGreenBundledReader,inspectGreenBundledKnowledge,greenRuntimeObjectLimit} from '../scripts/catalog-next/green-runtime-context.mjs';
import {inspectGreenPricingInputs} from '../scripts/catalog-next/green-pricing-context.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex'),json=value=>Buffer.from(JSON.stringify(value));
const blobHash=body=>createHash('sha1').update('blob '+body.length+'\0').update(body).digest('hex');
const order=value=>Array.isArray(value)?value.map(order):value!==null&&typeof value==='object'
 ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,order(value[key])])):value;
const isFilesystem=key=>/^catalog\/(?:vehicle-encyclopedia-v2|knowledge-core)\//.test(key);
const seedKeys=['catalog/power-reference/30-minute-power.json','catalog/power-knowledge/vehicles.json'];
const SOURCE='akebono_green_japan_open',at='2026-12-05T15:00:00.000Z',sourceAt='2026-12-05T14:47:58.129Z';
const id='green-44',version='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const encyclopedia={bindingReleaseSha:'a'.repeat(40),expectedIndexDigest:hash('{}')};
const source={version:1,updatedAt:sourceAt,sourceCount:1,items:[{id,sourceOfferId:'44',market:'japan',sourceId:SOURCE,offerType:'fixed',year:1929,sourcePrice:null}]};
function fx() {
 const rates=Object.fromEntries(Object.entries({JPY:[66,100],EUR:[95,1],USD:[90,1],RUB:[1,1]}).map(([currency,[cbrRate,nominal]])=>
  [currency,{currency,cbrRate,nominal,effectiveRate:cbrRate/nominal,rateDate:'2026-12-05',rateSource:'cbr',fetchedAt:at}]));
 const receipt={version:1,market:'japan',runId:version,pricingAsOf:at,observedAt:at,rates};return {receipt,receiptSha256:hash(json(receipt))};
}
async function fixture(t,change={}) {
 const parent=await fs.mkdtemp(path.join(os.tmpdir(),'green-materializer-'));t.after(()=>fs.rm(parent,{recursive:true,force:true}));
 const directory=path.join(parent,'context'),donor={offerId:'legacy-donor',key:'honda:fit',year:1929,version,
  values:{vehicleCategory:'N1',grossVehicleWeightKg:'unknown'}};
 const values={
  'markets/markets.json':[{id:'japan',versions:[{id:'japan-saved',status:'active',currency:'JPY'}]},{id:'uae',versions:[{private:'not-green'}]}],
  'catalog-editorial/current.json':{revision:'actual-revision',entries:{[id]:{id,sourceOfferId:'44',market:'japan',sourceId:SOURCE,
   status:'visible',sellerPrice:{amount:12,currency:'EUR'}},foreign:{market:'uae',sourceId:'other',private:'other-editorial'}}},
  'catalog/green-corner/current.json':{version:1,updatedAt:'2026-12-01T00:00:00.000Z',sourceCount:1,items:source.items},
  'offer-calculation-previews/current.json':{version:1,entries:{[id]:{market:'japan',sourceId:SOURCE,sourceOfferId:'44'},foreign:{market:'uae'}}},
  ['offer-calculations/'+hash(id)+'.json']:{offerId:id,version,identity:hash(json([id,'japan',SOURCE,'44'])),draft:{fuel:'petrol',currency:'USD'}},
  'knowledge/management-vehicle-parameters/v1/current.json':{version:1,revision:'actual-manual-revision',models:{'honda:fit':{[donor.offerId]:donor}}},
  ['knowledge/encyclopedia/calculation-releases/'+encyclopedia.bindingReleaseSha+'.json']:{version:1,release:encyclopedia.bindingReleaseSha,
   digest:encyclopedia.expectedIndexDigest,key:'knowledge/encyclopedia/calculation-indexes/'+encyclopedia.expectedIndexDigest+'.json'},
  ['knowledge/encyclopedia/calculation-indexes/'+encyclopedia.expectedIndexDigest+'.json']:{version:1,models:{},digest:encyclopedia.expectedIndexDigest},
  'catalog/vehicle-encyclopedia-v2/manifest.json':{schemaVersion:2,workspace:'vehicle-encyclopedia-v2',collections:{brand:{chunks:1,records:0},model:{chunks:1,records:0},variant:{chunks:1,records:0}}},
  'catalog/vehicle-encyclopedia-v2/chunks/brands-0001.json':{schemaVersion:2,entityType:'brand',records:[]},
  'catalog/vehicle-encyclopedia-v2/chunks/models-0001.json':{schemaVersion:2,entityType:'model',records:[]},
  'catalog/vehicle-encyclopedia-v2/chunks/variants-0001.json':{schemaVersion:2,entityType:'variant',records:[]},
  'catalog/knowledge-core/manifest.json':{schemaVersion:1,status:'ready',runtimeContract:{power30Min:'actual-saved-contract'},
   counts:{compiledCanonicalModels:0,compiledSourceVariants:0},files:{models:['chunks/models-0001.json'],variants:['chunks/variants-0001.json']}},
  'catalog/knowledge-core/chunks/models-0001.json':{schemaVersion:1,entityType:'compiled_model',records:[]},
  'catalog/knowledge-core/chunks/variants-0001.json':{schemaVersion:1,entityType:'compiled_variant',records:[]},
  'catalog/power-reference/30-minute-power.json':[], 'catalog/power-knowledge/vehicles.json':[],
  ...change,
 };
 const calls=[],counts=new Map();let hook;
 const seedValues=Object.fromEntries(seedKeys.map(key=>[key,structuredClone(values[key])])),bundledCalls=[];
 const bundled={runtimeSha:'c'.repeat(40),runtimeTree:'d'.repeat(40),
  keys:[...Object.keys(values).filter(isFilesystem),...seedKeys].sort(),async verify(){},
  async inventory() {
   const files=this.keys.map(key=>{const body=json(isFilesystem(key)?values[key]:seedValues[key]);
    return {path:'data/'+key,gitBlobSha1:blobHash(body),bytes:body.length,sha256:hash(body)};});
   const receipt={version:1,kind:'green-bundled-knowledge-v1',runtimeSha:this.runtimeSha,runtimeTree:this.runtimeTree,files};
   return {receipt,receiptSha256:hash(json(order(receipt)))};
  },
  async read({key,maxBytes}) {
   bundledCalls.push(key);assert.equal(maxBytes,greenRuntimeObjectLimit(key));
   const value=isFilesystem(key)?values[key]:seedValues[key];
   if(value===undefined)throw Error('green_runtime_context_bundled_file_missing');
   const body=json(value);return {body,provenance:{source:'accepted-runtime-git',runtimeSha:bundled.runtimeSha,runtimeTree:bundled.runtimeTree,
    path:'data/'+key,gitBlobSha1:blobHash(body),bytes:body.length,sha256:hash(body)}};
  }};
 const readObject=async input=>{
  assert.ok(!isFilesystem(input.key),'filesystem knowledge must never be read from REG');
  calls.push(input);assert.equal(input.maxBytes,greenRuntimeObjectLimit(input.key));
  const tag=input.method+':'+input.key,n=(counts.get(tag)??0)+1;counts.set(tag,n);
  let value=values[input.key];if(hook)value=hook({...input,n,value});
  if(value===undefined)return null;if(value instanceof Error)throw value;
  const body=json(value),metadata={etag:'"'+hash(body)+'"',bytes:body.length,encoding:'identity'};
  return input.method==='HEAD'?metadata:{...metadata,body};
 };
 return {directory,parent,values,calls,readObject,bundled,bundledCalls,seedValues,setHook(value){hook=value;},begin:()=>beginGreenRuntimeContext({outputDirectory:directory,readObject,bundled,
  encyclopedia,sourceOfferIds:[id],now:()=>at}),donorKey:'offer-calculation-scenarios/'+hash(donor.offerId)+'/'+version+'.json'};
}
const finish=context=>context.finish({verifiedNormalizedSnapshot:source,modelYears:[{key:'honda:fit',year:1929}],fxBatch:fx()});

test('captures real saved inputs, keeps baseline separate, scopes Green records and rechecks every required object',async t=>{
 const f=await fixture(t),context=await f.begin();
 await assert.rejects(fs.stat(path.join(f.directory,'data/catalog/green-corner/current.json')),{code:'ENOENT'});
 assert.equal(JSON.parse(context.baseline.bytes).updatedAt,'2026-12-01T00:00:00.000Z');assert.equal(hash(context.baseline.bytes),context.baseline.expectedSha256);
 assert.deepEqual(context.requiredCurrencies,['EUR','JPY','RUB','USD']);
 assert.deepEqual(JSON.parse(await fs.readFile(path.join(f.directory,'data/markets/markets.json'))),[f.values['markets/markets.json'][0]]);
 const result=await finish(context),inspection=await inspectGreenPricingInputs(f.directory);
 assert.equal(result.receipt.storageWrites,0);assert.equal(result.receipt.supplierRequests,0);assert.equal(result.receipt.globalAtomicSnapshot,false);
 assert.equal(result.receipt.effectiveInputsRechecked,true);assert.equal(inspection.counts.savedCalculations,1);assert.equal(inspection.counts.savedDonorScenarios,1);
 assert.equal(result.receipt.bundledAuthority,'accepted-runtime-git');assert.equal(result.receipt.hostFilesystemEqualityClaim,false);
 assert.equal(result.receipt.bundledObjects.length,9);assert.ok(!f.calls.some(call=>isFilesystem(call.key)));
 const inventory=JSON.parse(await fs.readFile(path.join(f.directory,'GREEN_BUNDLED_KNOWLEDGE.json')));
 assert.equal(result.receipt.greenBundledKnowledgeReceiptSha256,inventory.receiptSha256);
 assert.equal(context.greenBundledKnowledgeReceiptSha256,inventory.receiptSha256);
 assert.equal(inventory.receiptSha256,hash(json(order(inventory.receipt))));assert.equal(inventory.receipt.files.length,9);
 for(const row of result.receipt.bundledObjects) {
  const body=await fs.readFile(path.join(f.directory,row.evidenceFile));
  assert.equal(row.gitBlobSha1,blobHash(body));assert.equal(row.sha256,hash(body));assert.equal(row.recheckedSha256,row.sha256);
  assert.equal(row.runtimeSha,f.bundled.runtimeSha);assert.equal(row.runtimeTree,f.bundled.runtimeTree);
  assert.equal(row.path,'data/'+row.key);assert.equal(row.use,isFilesystem(row.key)?'filesystem':'not-used-reg-precedence');
  if(isFilesystem(row.key))assert.deepEqual(await fs.readFile(path.join(f.directory,row.path)),body);
  assert.equal(f.bundledCalls.filter(key=>key===row.key).length,2);
 }
 assert.deepEqual(JSON.parse(await fs.readFile(path.join(f.directory,'data/catalog/green-corner/current.json'))),source);
 assert.equal(JSON.parse(await fs.readFile(path.join(f.directory,'evidence/baseline/current.json'))).updatedAt,'2026-12-01T00:00:00.000Z');
 assert.deepEqual(Object.keys(JSON.parse(await fs.readFile(path.join(f.directory,'data/catalog-editorial/current.json'))).entries),[id]);
 assert.equal(JSON.parse(await fs.readFile(path.join(f.directory,'data',f.donorKey))),null);
 for(const observation of result.receipt.objects) {
  assert.equal(f.calls.filter(call=>call.key===observation.key&&call.method==='HEAD').length,2);
  assert.equal(f.calls.filter(call=>call.key===observation.key&&call.method==='GET').length,2);
  if(observation.first){assert.equal(hash(await fs.readFile(path.join(f.directory,observation.first.file))),observation.first.sha256);
   assert.equal(observation.first.sha256,observation.rechecked.sha256);}
 }
 assert.ok(f.calls.every(call=>['HEAD','GET'].includes(call.method)&&!call.key.includes('crm')));
 await assert.rejects(finish(context),/already_finished/);
});

test('reference chunks use only named scoped files and reconcile actual rows',async t=>{
 const f=await fixture(t,{'catalog/power-knowledge/vehicles-index.json':{version:1,collection:'vehicles',maxRecordsPerChunk:100,total:2,
  chunks:[{file:'vehicles-0001-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.json',count:2}]},
  'catalog/power-knowledge/vehicles-0001-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.json':[{id:'a'},{id:'b'}]});
 const context=await f.begin();await finish(context);const inspection=await inspectGreenPricingInputs(f.directory);
 assert.equal(inspection.counts.powerKnowledge,2);assert.ok(inspection.absentPaths.includes('catalog/power-knowledge/vehicles.json'));
 assert.ok(!f.calls.some(call=>call.key==='catalog/power-knowledge/vehicles.json'));
});

test('missing preview-linked manual calculation fails instead of discarding a manager scenario',async t=>{
 const f=await fixture(t);delete f.values['offer-calculations/'+hash(id)+'.json'];
 await assert.rejects(f.begin(),/required_object_missing/);await assert.rejects(fs.stat(path.join(f.directory,'GREEN_RUNTIME_INPUTS.json')),{code:'ENOENT'});
});

test('read failure never becomes an empty saved collection or an optional absence',async t=>{
 const f=await fixture(t);f.setHook(({key,value})=>key==='catalog/power-knowledge/vehicles-index.json'?Error('private credentials must not appear'):value);
 await assert.rejects(f.begin(),error=>error.message==='green_runtime_context_read_failed');
});

test('a changed Green edit or changed stable chunk prevents sealing the mixed snapshot',async t=>{
 for(const key of ['catalog-editorial/current.json','catalog/knowledge-core/chunks/models-0001.json'])await t.test(key,async t=>{
  const f=await fixture(t),context=await f.begin();
  if(key.includes('editorial'))f.values[key].entries[id].sellerPrice.amount=99;
  else f.values[key].records.push({id:'changed'});
  await assert.rejects(finish(context),/inputs_changed|bundled_inventory_binding/);await assert.rejects(fs.stat(path.join(f.directory,'GREEN_RUNTIME_INPUTS.json')),{code:'ENOENT'});
 });
});

test('changes outside the selected market projection are recorded without mixing target inputs',async t=>{
 const f=await fixture(t),context=await f.begin();f.values['markets/markets.json'][1].versions=[];
 f.values['catalog-editorial/current.json'].entries.foreign.private='changed-neighbor';f.values['catalog-editorial/current.json'].revision='neighbor-new-revision';
 f.values['offer-calculation-previews/current.json'].entries.foreign.other='neighbor-edit';
 const result=await finish(context);assert.equal(result.receipt.objects.filter(row=>row.sharedObjectChanged).length,3);
 assert.equal(JSON.parse(await fs.readFile(path.join(f.directory,'data/catalog-editorial/current.json'))).revision,'actual-revision');
});

test('HEAD/GET disagreement, chunk holes and escaped reference paths fail closed',async t=>{
 await t.test('metadata race',async t=>{const f=await fixture(t);f.setHook(({method,key,value})=>method==='GET'&&key==='markets/markets.json'?[]:value);
  await assert.rejects(f.begin(),/object_changed_during_read/);});
 await t.test('missing declared chunk',async t=>{const f=await fixture(t);f.values['catalog/vehicle-encyclopedia-v2/manifest.json'].collections.brand.chunks=2;
  await assert.rejects(f.begin(),/bundled_file_missing/);});
 await t.test('escape',async t=>{const f=await fixture(t,{'catalog/power-reference/30-minute-power-index.json':{version:1,collection:'30-minute-power',
  maxRecordsPerChunk:100,total:1,chunks:[{file:'../../crm/customers.json',count:1}]}});
  await assert.rejects(f.begin(),/reference_chunk/);assert.ok(!f.calls.some(call=>call.key.includes('/crm/')));});
});

test('changed local data after capture cannot get a successful materialization receipt',async t=>{
 const f=await fixture(t),context=await f.begin();await fs.writeFile(path.join(f.directory,'data/markets/markets.json'),'[]');
 await assert.rejects(finish(context),/local_input_changed/);
});

test('REG reference base and named chunks take precedence over the bundled seed',async t=>{
 for(const chunked of [false,true])await t.test(chunked?'stored index':'stored base',async t=>{
  const key=seedKeys[0],base=key.slice(0,-5),f=await fixture(t);f.seedValues[key]=[{id:'seed-must-not-replace-stored'}];
  f.values[key]=[{id:'stored-base'}];
  if(chunked) {
   f.values[base+'-index.json']={version:1,collection:'30-minute-power',maxRecordsPerChunk:100,total:1,
    chunks:[{file:'30-minute-power-0001.json',count:1}]};
   f.values[base+'-0001.json']=[{id:'stored-chunk'}];
  }
  const context=await f.begin(),result=await finish(context);
  assert.ok(f.bundledCalls.includes(key));assert.equal(result.receipt.bundledObjects.find(row=>row.key===key).use,'not-used-reg-precedence');
  const inventory=JSON.parse(await fs.readFile(path.join(f.directory,'GREEN_BUNDLED_KNOWLEDGE.json')));
  assert.equal(inventory.receipt.files.find(row=>row.path==='data/'+key).sha256,hash(json(f.seedValues[key])));
  const actual=JSON.parse(await fs.readFile(path.join(f.directory,'data',chunked?base+'-0001.json':key)));
  assert.deepEqual(actual,[{id:chunked?'stored-chunk':'stored-base'}]);
 });
});

test('only confirmed REG index and base absence permits the exact Git seed with explicit evidence',async t=>{
 const f=await fixture(t),key=seedKeys[0],indexKey=key.replace('.json','-index.json');
 f.seedValues[key]=[{id:'actual-bundled-seed',powerKw:37}];delete f.values[key];
 const context=await f.begin();assert.ok(context.discoveryAbsentPaths.includes(indexKey));assert.ok(!context.discoveryAbsentPaths.includes(key));
 assert.deepEqual(JSON.parse(await fs.readFile(path.join(f.directory,'data',key))),f.seedValues[key]);
 const result=await finish(context),saved=result.receipt.bundledObjects.find(row=>row.key===key);
 assert.equal(saved.use,'seed-after-confirmed-object-absence');assert.equal(saved.sha256,hash(json(f.seedValues[key])));
 assert.equal(saved.gitBlobSha1,blobHash(json(f.seedValues[key])));
 for(const missing of [indexKey,key]) {
  const row=result.receipt.objects.find(row=>row.key===missing);assert.equal(row.first,null);assert.equal(row.rechecked,null);
  assert.equal(f.calls.filter(call=>call.key===missing&&call.method==='HEAD').length,2);
  assert.equal(f.calls.filter(call=>call.key===missing&&call.method==='GET').length,2);
 }
});

test('a previously absent reference appearing before seal cannot retain the seed fallback',async t=>{
 for(const which of ['base','index'])await t.test(which,async t=>{
  const f=await fixture(t),key=seedKeys[0];delete f.values[key];const context=await f.begin();
  f.values[which==='base'?key:key.replace('.json','-index.json')]=[];
  await assert.rejects(finish(context),/inputs_changed/);
 });
});

test('reference transport errors and HEAD GET absence disagreement never use a Git fallback',async t=>{
 for(const mode of ['error','disagreement'])await t.test(mode,async t=>{
  const f=await fixture(t),key=seedKeys[0];delete f.values[key];
  f.setHook(({method,key:requested,value})=>requested===key
   ?mode==='error'?Error('private transport error'):method==='HEAD'?undefined:[]:value);
  await assert.rejects(f.begin(),mode==='error'?/read_failed/:/object_changed_during_read/);
  await assert.rejects(fs.stat(path.join(f.directory,'data',key)),{code:'ENOENT'});
 });
});

test('Git provenance, missing blobs and extra runtime chunks must reconcile before a successful capture',async t=>{
 await t.test('bad provenance',async t=>{
  const f=await fixture(t),read=f.bundled.read;f.bundled.read=async input=>{
   const saved=await read(input);saved.provenance.gitBlobSha1='0'.repeat(40);return saved;};
  await assert.rejects(f.begin(),/bundled_provenance/);
 });
 await t.test('extra undeclared chunk',async t=>{
  const f=await fixture(t,{'catalog/vehicle-encyclopedia-v2/chunks/brands-0002.json':{schemaVersion:2,entityType:'brand',records:[]}});
  await assert.rejects(f.begin(),/bundled_files_incomplete/);
 });
 await t.test('removed blob',async t=>{
  const f=await fixture(t),context=await f.begin();delete f.values['catalog/knowledge-core/chunks/models-0001.json'];
  await assert.rejects(finish(context),/bundled_file_missing/);
 });
});

const execute=promisify(execFile);
async function gitFixture(t,{omit,symlink,extra}={}) {
 const runtimeRoot=await fs.mkdtemp(path.join(os.tmpdir(),'green-bundled-git-'));t.after(()=>fs.rm(runtimeRoot,{recursive:true,force:true}));
 const git=async args=>(await execute('/usr/bin/git',args,{cwd:runtimeRoot,encoding:'utf8',env:{PATH:'/usr/bin:/bin',GIT_TERMINAL_PROMPT:'0',
  GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1'}})).stdout.trim();
 const values={
  'catalog/vehicle-encyclopedia-v2/manifest.json':{fixture:'identity'},
  'catalog/vehicle-encyclopedia-v2/chunks/brands-0001.json':{records:[{id:'synthetic-brand'}]},
  'catalog/vehicle-encyclopedia-v2/chunks/models-0001.json':{records:[]},
  'catalog/knowledge-core/manifest.json':{fixture:'core'},
  'catalog/knowledge-core/chunks/variants-0001.json':{records:[]},
  [seedKeys[0]]:[{id:'synthetic-reference'}],[seedKeys[1]]:[{id:'synthetic-knowledge'}],
  'catalog/vehicle-encyclopedia-v2/chunks/_template.json':{fixture:'not-consumed-by-readers'},
  ...extra,
 };
 for(const [key,value] of Object.entries(values))if(key!==omit) {
  const file=path.join(runtimeRoot,'data',key);await fs.mkdir(path.dirname(file),{recursive:true});
  if(key===symlink)await fs.symlink('not-a-regular-blob',file);else await fs.writeFile(file,json(value));
 }
 await git(['init','--quiet']);await git(['add','--','data']);
 await git(['-c','user.name=Offline fixture','-c','user.email=fixture@example.invalid','commit','--quiet','--no-gpg-sign','-m','Synthetic fixture']);
 return {runtimeRoot,runtimeSha:await git(['rev-parse','HEAD']),runtimeTree:await git(['rev-parse','HEAD^{tree}']),values,git};
}

test('accepted Git reader proves exact blobs independently of checkout contents and exports the shared canonical inventory',async t=>{
 const f=await gitFixture(t),reader=await createGreenBundledReader(f),key=seedKeys[0],original=json(f.values[key]);
 await fs.writeFile(path.join(f.runtimeRoot,'data',key),'[{"id":"uncommitted-change"}]');
 await fs.rm(path.join(f.runtimeRoot,'data/catalog/knowledge-core'),{recursive:true});
 const saved=await reader.read({key,maxBytes:greenRuntimeObjectLimit(key)});
 assert.deepEqual(saved.body,original);assert.equal(saved.provenance.gitBlobSha1,blobHash(original));
 assert.equal(saved.provenance.source,'accepted-runtime-git');assert.equal(saved.provenance.runtimeSha,f.runtimeSha);
 const first=await reader.inventory(),second=await inspectGreenBundledKnowledge(f);
 assert.deepEqual(first,second);assert.equal(first.receipt.kind,'green-bundled-knowledge-v1');
 assert.equal(first.receipt.files.length,7);assert.equal(reader.keys.length,7);
 assert.deepEqual(first.receipt.files.map(row=>row.path),[...first.receipt.files.map(row=>row.path)].sort());
 for(const row of first.receipt.files) {
  const body=json(f.values[row.path.slice(5)]);assert.equal(row.bytes,body.length);assert.equal(row.sha256,hash(body));assert.equal(row.gitBlobSha1,blobHash(body));
 }
 assert.equal(first.receiptSha256,hash(json(order(first.receipt))));
 assert.ok(!first.receipt.files.some(row=>row.path.endsWith('_template.json')));
 await assert.rejects(reader.read({key:'crm/customers.json',maxBytes:1024}),/bundled_read_scope/);
 await assert.rejects(reader.read({key,maxBytes:1}),/bundled_read_scope/);
});

test('wrong runtime bindings, missing accepted blobs, symlinks and unsupported reader-matching chunk names fail closed',async t=>{
 await t.test('runtime identity',async t=>{const f=await gitFixture(t);
  await assert.rejects(createGreenBundledReader({...f,runtimeSha:'0'.repeat(40)}),/bundled_runtime_changed/);
  await assert.rejects(createGreenBundledReader({...f,runtimeTree:'0'.repeat(40)}),/bundled_runtime_changed/);});
 await t.test('absent seed in commit',async t=>{const f=await gitFixture(t,{omit:seedKeys[0]});
  await assert.rejects(createGreenBundledReader(f),/bundled_files_missing/);});
 await t.test('symlink in commit',async t=>{const f=await gitFixture(t,{symlink:seedKeys[0]});
  await assert.rejects(createGreenBundledReader(f),/bundled_file/);});
 await t.test('unsupported matching file',async t=>{const f=await gitFixture(t,{extra:{'catalog/vehicle-encyclopedia-v2/chunks/variants-1.json':{records:[]}}});
  await assert.rejects(createGreenBundledReader(f),/bundled_chunk_name/);});
 await t.test('unavailable local blob',async t=>{const f=await gitFixture(t),reader=await createGreenBundledReader(f),key=seedKeys[0];
  const oid=blobHash(json(f.values[key]));await fs.rm(path.join(f.runtimeRoot,'.git/objects',oid.slice(0,2),oid.slice(2)));
  await assert.rejects(reader.read({key,maxBytes:greenRuntimeObjectLimit(key)}),error=>error.message==='green_runtime_context_bundled_git_unavailable');});
});

const xml=(extra='')=>'<?xml version="1.0" encoding="windows-1251"?><ValCurs Date="04.12.2026" name="Foreign Currency Market">'
 +'<Valute ID="JPY"><CharCode>JPY</CharCode><Nominal>100</Nominal><Value>66,1234</Value></Valute>'
 +'<Valute ID="EUR"><CharCode>EUR</CharCode><Nominal>1</Nominal><Value>95,5000</Value></Valute>'
 +'<Valute ID="USD"><CharCode>USD</CharCode><Nominal>1</Nominal><Value>90,2500</Value></Valute>'+extra+'</ValCurs>';
async function fxFixture(t) {
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'green-cbr-unit-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 let tick=Date.parse(at),calls=0;const bytes=Buffer.from(xml());
 const input={directory,sourceObservedAt:sourceAt,requiredCurrencies:['JPY','EUR','USD','RUB'],now:()=>new Date(tick++).toISOString(),
  request:async(url,options)=>{calls++;assert.equal(url,'https://www.cbr.ru/scripts/XML_daily.asp');assert.equal(options.method,'GET');
   assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');return new Response(bytes,{headers:{'content-type':'application/xml'}});}};
 return {directory,input,bytes,calls:()=>calls};
}
test('one official XML GET retains raw before decode and preserves actual quote date/JPY nominal math',async t=>{
 const f=await fxFixture(t),Original=globalThis.TextDecoder;
 t.mock.method(globalThis,'TextDecoder',class extends Original{decode(bytes,options){
  assert.deepEqual(readFileSync(path.join(f.directory,'evidence/fx/cbr.xml.bin')),Buffer.from(bytes));return super.decode(bytes,options);}});
 const result=await captureGreenPricingFx(f.input);
 assert.equal(f.calls(),1);assert.equal(result.receipt.market,'japan');assert.equal(result.receipt.rates.JPY.nominal,100);
 assert.equal(result.receipt.rates.JPY.cbrRate,66.1234);assert.equal(result.unitRate.effectiveRate,66.1234/100);
 assert.equal(result.unitRate.sourcePrice,1);assert.equal(result.unitRate.sourcePriceRub,66.1234/100);
 assert.equal(result.receipt.rates.JPY.rateDate,'2026-12-04');assert.equal(result.receipt.rates.RUB.rateDate,'2026-12-05');
 assert.equal(result.receipt.pricingAsOf,at);assert.equal(result.receipt.observedAt,'2026-12-05T15:00:00.001Z');
 assert.equal(result.receiptSha256,hash(json(result.receipt)));assert.equal(result.evidence.storedFallbackUsed,false);
 await assert.rejects(captureGreenPricingFx(f.input),{code:'EEXIST'});assert.equal(f.calls(),1);
});

test('required extra currency comes from saved inputs and must exist in the one captured XML',async t=>{
 const f=await fxFixture(t);await assert.rejects(captureGreenPricingFx({...f.input,requiredCurrencies:[...f.input.requiredCurrencies,'AED']}),/fx_currency_missing/);
 assert.equal(f.calls(),1);assert.deepEqual(await fs.readFile(path.join(f.directory,'evidence/fx/cbr.xml.bin')),f.bytes);
});

test('HTTP failure, absent quote date, zero nominal and duplicated quotes cannot produce a rate receipt',async t=>{
 for(const [name,body,status,code] of [
  ['refusal','access denied',403,'fx_http'],['missing date',xml().replace(' Date="04.12.2026"',''),200,'fx_date'],
  ['zero nominal',xml().replace('<Nominal>100</Nominal>','<Nominal>0</Nominal>'),200,'fx_quote'],
  ['duplicated quote',xml('<Valute><CharCode>JPY</CharCode><Nominal>100</Nominal><Value>66,00</Value></Valute>'),200,'fx_quote'],
 ])await t.test(name,async t=>{const f=await fxFixture(t);let calls=0;
  await assert.rejects(captureGreenPricingFx({...f.input,request:async()=>{calls++;return new Response(body,{status});}}),new RegExp(code));
  assert.equal(calls,1);assert.equal((await fs.readFile(path.join(f.directory,'evidence/fx/cbr.xml.bin'))).toString(),body);
  await assert.rejects(fs.stat(path.join(f.directory,'evidence/fx/receipt.json')),{code:'ENOENT'});
 });
});

test('configured REG reader exposes only fixed/derived HEAD GET and never treats service failure as absence',async()=>{
 const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',
  YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'synthetic-key',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret'};
 const calls=[];let status=200;
 const reader=createGreenRuntimeReader({environment,fetcher:async(url,options)=>{calls.push({url,options});return new Response(options.method==='HEAD'?null:'{}',
  {status,headers:{etag:'"fixture"','content-length':'2'}});}});
 const args={key:'markets/markets.json',maxBytes:greenRuntimeObjectLimit('markets/markets.json')};
 assert.equal((await reader({...args,method:'HEAD'})).bytes,2);assert.equal((await reader({...args,method:'GET'})).body.toString(),'{}');
 assert.ok(calls.every(call=>call.url==='https://s3.regru.cloud/avtocena-staging-8120751/migration-staging/full-20261011/markets/markets.json'
  &&call.options.redirect==='error'&&!call.url.includes('synthetic')));
 await assert.rejects(reader({...args,method:'PUT'}),/read_scope/);await assert.rejects(reader({...args,key:'crm/customers.json',method:'GET'}),/read_scope/);
 status=503;await assert.rejects(reader({...args,method:'GET'}),error=>error.message==='green_runtime_context_transport_failed');
 status=404;assert.equal(await reader({...args,method:'GET'}),null);
 assert.throws(()=>createGreenRuntimeReader({environment:{...environment,YC_OBJECT_STORAGE_ENDPOINT:'https://other.example'}}),/configuration/);
});
