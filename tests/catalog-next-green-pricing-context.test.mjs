import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {inspectGreenPricingInputs,greenPricingLinkedInputs,checkedGreenBundledKnowledge} from '../scripts/catalog-next/green-pricing-context.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const ordered=value=>Array.isArray(value)?value.map(ordered):value!==null&&typeof value==='object'
 ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'green-context-unit-'));
  t.after(() => fs.rm(directory, {recursive:true, force:true}));
  const values = {
    'markets/markets.json':[{id:'japan',versions:[]}],
    'catalog-editorial/current.json':{revision:'0',entries:{}},
    'catalog/green-corner/current.json':{version:1,updatedAt:'2026-12-05T00:00:00.000Z',sourceCount:0,items:[]},
    'offer-calculation-previews/current.json':{version:1,entries:{}},
    'knowledge/management-vehicle-parameters/v1/current.json':{version:1,revision:'fixture-empty',models:{}},
    'fees/exchange-rates.json':{updatedAt:'2026-12-05T00:00:00.000Z'},
    'knowledge/encyclopedia/calculation-v1.json':{version:1,models:{},digest:sha('{}')},
    'catalog/vehicle-encyclopedia-v2/manifest.json':{schemaVersion:2,workspace:'vehicle-encyclopedia-v2',
      collections:{brand:{records:0},model:{records:0},variant:{records:0}}},
    'catalog/vehicle-encyclopedia-v2/chunks/brands-0001.json':{schemaVersion:2,entityType:'brand',records:[]},
    'catalog/vehicle-encyclopedia-v2/chunks/models-0001.json':{schemaVersion:2,entityType:'model',records:[]},
    'catalog/vehicle-encyclopedia-v2/chunks/variants-0001.json':{schemaVersion:2,entityType:'variant',records:[]},
    'catalog/knowledge-core/manifest.json':{schemaVersion:1,status:'ready',runtimeContract:{power30Min:'saved'},
      counts:{compiledCanonicalModels:0,compiledSourceVariants:0}},
    'catalog/knowledge-core/chunks/models-0001.json':{schemaVersion:1,entityType:'compiled_model',records:[]},
    'catalog/knowledge-core/chunks/variants-0001.json':{schemaVersion:1,entityType:'compiled_variant',records:[]},
    'catalog/power-reference/30-minute-power.json':[],
    'catalog/power-knowledge/vehicles.json':[],
  };
  const write = async (name, value) => {
    const filename = path.join(directory,'data',name); await fs.mkdir(path.dirname(filename), {recursive:true});
    await fs.writeFile(filename, JSON.stringify(value));
  };
  for (const [name,value] of Object.entries(values)) await write(name,value);
  return {directory,values,write};
}

test('saved Green inputs seal explicit empty collections, preserve bytes, and never fetch', async t => {
  const f = await fixture(t); let calls = 0;
  t.mock.method(globalThis,'fetch',async () => { calls++; throw Error('network'); });
  const result = await inspectGreenPricingInputs(f.directory);
  assert.equal(result.files.length,16); assert.equal(result.counts.certifiedPowerReferences,0);
  assert.deepEqual(result.absentPaths,['catalog/power-knowledge/vehicles-index.json','catalog/power-reference/30-minute-power-index.json']);
  for (const row of result.files) {
    const bytes = await fs.readFile(path.join(f.directory,'data',row.file));
    assert.equal(sha(bytes),row.sha256); assert.equal(bytes.length,row.bytes);
  }
  assert.equal(calls,0);
});

test('bundled knowledge receipt binds both seeds, exact runtime, canonical path set and every file digest',async t=>{
 const f=await fixture(t),runtimeSha='a'.repeat(40),runtimeTree='b'.repeat(40);
 const files=Object.keys(f.values).filter(key=>/^catalog\/(?:vehicle-encyclopedia-v2|knowledge-core)\//.test(key)
  ||['catalog/power-reference/30-minute-power.json','catalog/power-knowledge/vehicles.json'].includes(key)).sort().map(key=>{
   const body=Buffer.from(JSON.stringify(f.values[key]));return {path:'data/'+key,bytes:body.length,sha256:sha(body),
    gitBlobSha1:createHash('sha1').update('blob '+body.length+'\0').update(body).digest('hex')};});
 const receipt={version:1,kind:'green-bundled-knowledge-v1',runtimeSha,runtimeTree,files};
 const value={receipt,receiptSha256:sha(JSON.stringify(ordered(receipt)))};
 assert.equal(checkedGreenBundledKnowledge(value,{runtimeSha,runtimeTree}),value);
 for(const change of [v=>{v.receiptSha256='0'.repeat(64);},v=>{v.receipt.runtimeSha='c'.repeat(40);},
  v=>{v.receipt.files=v.receipt.files.filter(row=>!row.path.endsWith('30-minute-power.json'));},
  v=>{v.receipt.files[0].path='data/crm/customers.json';},v=>{v.receipt.files.reverse();},
  v=>{v.receipt.files[0].sha256='bad';},v=>{v.receipt.files[0].bytes=0;},
  v=>{v.receipt.files.push(v.receipt.files[0]);}]) {
  const copy=structuredClone(value);change(copy);assert.throws(()=>checkedGreenBundledKnowledge(copy,{runtimeSha,runtimeTree}),/green_context_bundled_/);
 }
});

test('a missing saved reference file is not treated as an empty knowledge fallback', async t => {
  const f = await fixture(t); await fs.unlink(path.join(f.directory,'data/catalog/power-reference/30-minute-power.json'));
  await assert.rejects(inspectGreenPricingInputs(f.directory),/green_context_required_input/);
});

test('chunked power references require every named chunk and reconcile exact row counts', async t => {
  const f = await fixture(t), base = 'catalog/power-reference/';
  await f.write(base+'30-minute-power-index.json',{version:1,collection:'30-minute-power',maxRecordsPerChunk:100,total:2,
    chunks:[{file:'30-minute-power.json',count:1},{file:'30-minute-power-0002.json',count:1}]});
  await f.write(base+'30-minute-power.json',[{id:'first'}]);
  await f.write(base+'30-minute-power-0002.json',[{id:'second'}]);
  assert.equal((await inspectGreenPricingInputs(f.directory)).counts.certifiedPowerReferences,2);
  await f.write(base+'30-minute-power-0002.json',[]);
  await assert.rejects(inspectGreenPricingInputs(f.directory),/green_context_reference_chunk_count/);
});

test('a reference index cannot read another data namespace', async t => {
  const f = await fixture(t);
  await f.write('catalog/power-knowledge/vehicles-index.json',{version:1,collection:'vehicles',maxRecordsPerChunk:100,total:1,
    chunks:[{file:'../../markets/markets.json',count:1}]});
  await assert.rejects(inspectGreenPricingInputs(f.directory),/green_context_reference_chunk_path/);
});

test('Green context refuses other market settings and foreign editorial entries', async t => {
  const f = await fixture(t);
  await f.write('markets/markets.json',[{id:'japan',versions:[]},{id:'uae',versions:[]}]);
  await assert.rejects(inspectGreenPricingInputs(f.directory),/green_context_market_scope/);
  await f.write('markets/markets.json',f.values['markets/markets.json']);
  await f.write('catalog-editorial/current.json',{revision:'1',entries:{foreign:{market:'uae',sourceId:'dubicars_uae_exact'}}});
  await assert.rejects(inspectGreenPricingInputs(f.directory),/green_context_editorial_scope/);
});

test('identity and compiled knowledge counts cannot silently lose records', async t => {
  const f = await fixture(t), name = 'catalog/vehicle-encyclopedia-v2/manifest.json';
  await f.write(name,{...f.values[name],collections:{brand:{records:0},model:{records:1},variant:{records:0}}});
  await assert.rejects(inspectGreenPricingInputs(f.directory),/green_context_identity_counts/);
  await f.write(name,f.values[name]);
  await f.write('catalog/knowledge-core/chunks/variants-0001.json',{schemaVersion:1,entityType:'compiled_variant',records:[{id:'unexpected'}]});
  await assert.rejects(inspectGreenPricingInputs(f.directory),/green_context_core_counts/);
});

test('context refuses symlinked or unsealed files and does not disclose their contents', async t => {
  const f = await fixture(t), target = path.join(f.directory,'data/catalog/power-knowledge/vehicles.json');
  await fs.unlink(target); await fs.symlink('../../../../private-secret',target);
  await assert.rejects(inspectGreenPricingInputs(f.directory),/green_context_file_type/);
  await fs.unlink(target); await f.write('catalog/power-knowledge/vehicles.json',[]);
  await f.write('unrelated.json',{private:'do-not-log'});
  await assert.rejects(inspectGreenPricingInputs(f.directory),error => error.message === 'green_context_file_scope');
});

test('a changed compiled encyclopedia body cannot retain the old digest', async t => {
  const f = await fixture(t), name = 'knowledge/encyclopedia/calculation-v1.json';
  await f.write(name,{...f.values[name],models:{changed:[]}});
  await assert.rejects(inspectGreenPricingInputs(f.directory),/green_context_encyclopedia_digest/);
});

test('manual state must be explicitly captured, and every Green preview requires its exact saved record',async t=>{
  const f=await fixture(t),id='green-44',sourceOfferId='44';
  await fs.unlink(path.join(f.directory,'data/knowledge/management-vehicle-parameters/v1/current.json'));
  await assert.rejects(inspectGreenPricingInputs(f.directory),/green_context_required_input/);
  await f.write('knowledge/management-vehicle-parameters/v1/current.json',f.values['knowledge/management-vehicle-parameters/v1/current.json']);
  await f.write('catalog/green-corner/current.json',{version:1,updatedAt:'2026-12-05T00:00:00.000Z',sourceCount:1,
    items:[{id,sourceOfferId,market:'japan',sourceId:'akebono_green_japan_open',offerType:'fixed',year:1951,sourcePrice:null}]});
  await f.write('offer-calculation-previews/current.json',{version:1,entries:{[id]:{market:'japan',sourceId:'akebono_green_japan_open',sourceOfferId}}});
  await assert.rejects(inspectGreenPricingInputs(f.directory),/green_context_required_input/);
  await f.write('offer-calculations/'+sha(id)+'.json',null);
  await assert.rejects(inspectGreenPricingInputs(f.directory),/green_context_saved_record_binding/);
  await f.write('offer-calculations/'+sha(id)+'.json',{offerId:id,version:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',draft:{},
    identity:sha(JSON.stringify([id,'japan','akebono_green_japan_open',sourceOfferId]))});
  const result=await inspectGreenPricingInputs(f.directory);
  assert.equal(result.counts.sourceOffers,1);assert.equal(result.counts.savedCalculations,1);
  await f.write('offer-calculations/'+sha(id)+'.json',{offerId:'green-45',version:'a'.repeat(36),draft:{}});
  await assert.rejects(inspectGreenPricingInputs(f.directory),/green_context_saved_record_binding/);
});

test('legacy donor capture selects exact Green model-years and derives paths from identities',()=>{
  const version='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',donor={offerId:'legacy-donor-1',key:'fixture:van',year:2020,version,
    values:{vehicleCategory:'N1',grossVehicleWeightKg:'unknown'}};
  const args={offerIds:['green-7'],savedPreviewIndex:{version:1,entries:{'green-7':{}}},
    managementKnowledge:{version:1,models:{'fixture:van':{[donor.offerId]:donor},'other:van':{other:{...donor,key:'other:van',offerId:'other'}}}},
    modelYears:[{key:'fixture:van',year:2020}]};
  assert.deepEqual(greenPricingLinkedInputs(args),[
    {file:'offer-calculation-scenarios/'+sha(donor.offerId)+'/'+version+'.json',offerId:donor.offerId,version},
    {file:'offer-calculations/'+sha('green-7')+'.json',offerId:'green-7'},
  ].sort((a,b)=>a.file.localeCompare(b.file)));
  assert.deepEqual(greenPricingLinkedInputs({...args,modelYears:[{key:'fixture:van',year:2021}]}),[
    {file:'offer-calculations/'+sha('green-7')+'.json',offerId:'green-7'}]);
});
