import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {inspectEuropePricingInputs} from '../scripts/catalog-next/europe-pricing-context.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'europe-context-unit-'));
  t.after(() => fs.rm(directory, {recursive:true, force:true}));
  const values = {
    'markets/markets.json':[{id:'europe',versions:[]}],
    'catalog-editorial/current.json':{revision:'0',entries:{}},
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

test('saved Europe inputs seal explicit empty collections, preserve bytes, and never fetch', async t => {
  const f = await fixture(t); let calls = 0;
  t.mock.method(globalThis,'fetch',async () => { calls++; throw Error('network'); });
  const result = await inspectEuropePricingInputs(f.directory);
  assert.equal(result.files.length,12); assert.equal(result.counts.certifiedPowerReferences,0);
  assert.deepEqual(result.absentPaths,['catalog/power-knowledge/vehicles-index.json','catalog/power-reference/30-minute-power-index.json']);
  for (const row of result.files) {
    const bytes = await fs.readFile(path.join(f.directory,'data',row.file));
    assert.equal(sha(bytes),row.sha256); assert.equal(bytes.length,row.bytes);
  }
  assert.equal(calls,0);
});

test('a missing saved reference file is not treated as an empty knowledge fallback', async t => {
  const f = await fixture(t); await fs.unlink(path.join(f.directory,'data/catalog/power-reference/30-minute-power.json'));
  await assert.rejects(inspectEuropePricingInputs(f.directory),/europe_context_required_input/);
});

test('chunked power references require every named chunk and reconcile exact row counts', async t => {
  const f = await fixture(t), base = 'catalog/power-reference/';
  await f.write(base+'30-minute-power-index.json',{version:1,collection:'30-minute-power',maxRecordsPerChunk:100,total:2,
    chunks:[{file:'30-minute-power.json',count:1},{file:'30-minute-power-0002.json',count:1}]});
  await f.write(base+'30-minute-power.json',[{id:'first'}]);
  await f.write(base+'30-minute-power-0002.json',[{id:'second'}]);
  assert.equal((await inspectEuropePricingInputs(f.directory)).counts.certifiedPowerReferences,2);
  await f.write(base+'30-minute-power-0002.json',[]);
  await assert.rejects(inspectEuropePricingInputs(f.directory),/europe_context_reference_chunk_count/);
});

test('a reference index cannot read another data namespace', async t => {
  const f = await fixture(t);
  await f.write('catalog/power-knowledge/vehicles-index.json',{version:1,collection:'vehicles',maxRecordsPerChunk:100,total:1,
    chunks:[{file:'../../markets/markets.json',count:1}]});
  await assert.rejects(inspectEuropePricingInputs(f.directory),/europe_context_reference_chunk_path/);
});

test('Europe context refuses other market settings and foreign editorial entries', async t => {
  const f = await fixture(t);
  await f.write('markets/markets.json',[{id:'europe',versions:[]},{id:'uae',versions:[]}]);
  await assert.rejects(inspectEuropePricingInputs(f.directory),/europe_context_market_scope/);
  await f.write('markets/markets.json',f.values['markets/markets.json']);
  await f.write('catalog-editorial/current.json',{revision:'1',entries:{foreign:{market:'uae',sourceId:'dubicars_uae_exact'}}});
  await assert.rejects(inspectEuropePricingInputs(f.directory),/europe_context_editorial_scope/);
});

test('identity and compiled knowledge counts cannot silently lose records', async t => {
  const f = await fixture(t), name = 'catalog/vehicle-encyclopedia-v2/manifest.json';
  await f.write(name,{...f.values[name],collections:{brand:{records:0},model:{records:1},variant:{records:0}}});
  await assert.rejects(inspectEuropePricingInputs(f.directory),/europe_context_identity_counts/);
  await f.write(name,f.values[name]);
  await f.write('catalog/knowledge-core/chunks/variants-0001.json',{schemaVersion:1,entityType:'compiled_variant',records:[{id:'unexpected'}]});
  await assert.rejects(inspectEuropePricingInputs(f.directory),/europe_context_core_counts/);
});

test('context refuses symlinked or unsealed files and does not disclose their contents', async t => {
  const f = await fixture(t), target = path.join(f.directory,'data/catalog/power-knowledge/vehicles.json');
  await fs.unlink(target); await fs.symlink('../../../../private-secret',target);
  await assert.rejects(inspectEuropePricingInputs(f.directory),/europe_context_file_type/);
  await fs.unlink(target); await f.write('catalog/power-knowledge/vehicles.json',[]);
  await f.write('unrelated.json',{private:'do-not-log'});
  await assert.rejects(inspectEuropePricingInputs(f.directory),error => error.message === 'europe_context_file_scope');
});

test('a changed compiled encyclopedia body cannot retain the old digest', async t => {
  const f = await fixture(t), name = 'knowledge/encyclopedia/calculation-v1.json';
  await f.write(name,{...f.values[name],models:{changed:[]}});
  await assert.rejects(inspectEuropePricingInputs(f.directory),/europe_context_encyclopedia_digest/);
});
