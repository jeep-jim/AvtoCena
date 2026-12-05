import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {savePrivateParserGeneration,restorePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const owner={runId:'123',attempt:'1',revision:'a'.repeat(40)};
const names=['GENERATION.json','details.sqlite','query.sqlite','FILTER_SEMANTICS.json','FX_RECEIPT.json',
  'RECONCILIATION.json','DISPOSITIONS.ndjson','RUNTIME_CONTEXT.json','SOURCE.json'];
async function fixture(market,run) {
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'parser-private-generation-'));
  try {
    const scope=parserMarketScope(market),objects=new Map(),writes=[],hooks={afterWrite:null,onRead:null};
    const rawStorage={market,assertPrivateBucket:async()=>({verified:true}),
      async read(key){scope.key(key);await hooks.onRead?.(key);const value=objects.get(key);
        return value?{found:true,etag:'"saved"',data:Buffer.from(value)}:{found:false,etag:null,data:null};},
      async write(key,bytes,condition){scope.key(key);assert.deepEqual(condition,{ifNoneMatch:'*'});
        assert.equal(objects.has(key),false);writes.push(key);objects.set(key,Buffer.from(bytes));await hooks.afterWrite?.(key);}};
    const storage=createPrivateParserGenerationStorage({market,owner,storage:rawStorage}),files={};
    for(const name of names){files[name]=path.join(directory,name);await fs.writeFile(files[name],name==='DISPOSITIONS.ndjson'?'':JSON.stringify({synthetic:true,market,name})+'\n');}
    // Actual segmented storage/restore crosses the immutable 8 MiB part boundary.
    await fs.writeFile(files['details.sqlite'],Buffer.alloc(8*1024*1024+41,37));
    const binding={market,generationId:`gen_${market}_123_1`,runtimeSha:'b'.repeat(40),
      sourceDescriptorSha256:digest(await fs.readFile(files['SOURCE.json'])),
      generationManifestSha256:digest(await fs.readFile(files['GENERATION.json']))};
    await run({directory,scope,objects,writes,hooks,rawStorage,storage,files,binding});
  } finally {await fs.rm(directory,{recursive:true,force:true});}
}

for(const market of ['green','georgia']) {
  test(`${market}: private segmented generation restores exact bytes, including valid empty dispositions`,async()=>fixture(market,async f=>{
    const saved=await savePrivateParserGeneration({market,owner,storage:f.storage,files:f.files,binding:f.binding,assertAuthority:async()=>true});
    assert.equal(saved.receipt.market,market);assert.equal(saved.receipt.published,false);assert.equal(saved.receipt.liveCatalogWrites,0);
    const details=saved.receipt.files.find(row=>row.name==='details.sqlite');assert.equal(details.parts.length,2);
    const empty=saved.receipt.files.find(row=>row.name==='DISPOSITIONS.ndjson');assert.equal(empty.bytes,0);assert.deepEqual(empty.parts,[]);
    const canonicalOwner=JSON.parse(parserMarketStateModel(market).bytes({owner})).owner;
    assert.notDeepEqual(Object.keys(canonicalOwner),Object.keys(owner));
    const restored=await restorePrivateParserGeneration({market,owner:canonicalOwner,storage:f.storage,
      expectedReceiptSha256:saved.receiptSha256,outputDirectory:path.join(f.directory,'restored'),names});
    for(const name of names)assert.deepEqual(await fs.readFile(restored.paths[name]),await fs.readFile(f.files[name]));
    assert.ok(f.writes.every(key=>key.startsWith(f.scope.generationRoot(owner)+'/')));
    assert.equal(f.writes.some(key=>key.endsWith('/accepted.json')),false);
  }));
  test(`${market}: lost part acknowledgements settle by readback without replaying any create`,async()=>fixture(market,async f=>{
    f.hooks.afterWrite=()=>{throw Error('synthetic acknowledgement loss');};
    const saved=await savePrivateParserGeneration({market,owner,storage:f.storage,files:f.files,binding:f.binding,assertAuthority:async()=>true});
    assert.match(saved.receiptSha256,/^[a-f0-9]{64}$/);assert.equal(new Set(f.writes).size,f.writes.length);
  }));
  test(`${market}: corrupted part or foreign receipt cannot be exposed as restored files`,async()=>fixture(market,async f=>{
    const saved=await savePrivateParserGeneration({market,owner,storage:f.storage,files:f.files,binding:f.binding,assertAuthority:async()=>true});
    const part=saved.receipt.files.find(row=>row.name==='details.sqlite').parts[0];
    f.objects.set(part.key,Buffer.from('synthetic corruption'));
    await assert.rejects(restorePrivateParserGeneration({market,owner,storage:f.storage,
      expectedReceiptSha256:saved.receiptSha256,outputDirectory:path.join(f.directory,'bad'),names:['details.sqlite']}),/part_checksum/);
    await assert.rejects(fs.stat(path.join(f.directory,'bad')),error=>error.code==='ENOENT');
    await assert.rejects(restorePrivateParserGeneration({market,owner,storage:f.storage,
      expectedReceiptSha256:'c'.repeat(64),outputDirectory:path.join(f.directory,'foreign'),names:['SOURCE.json']}),/receipt_checksum/);
  }));
  test(`${market}: file/owner/binding scope and late authority loss block a completion receipt`,async()=>fixture(market,async f=>{
    const other=market==='green'?'georgia':'green';
    assert.throws(()=>createPrivateParserGenerationStorage({market:other,owner,storage:f.rawStorage}),/storage_market/);
    await assert.rejects(savePrivateParserGeneration({market,owner,storage:f.storage,files:f.files,
      binding:{...f.binding,market:other},assertAuthority:async()=>true}),/binding/);
    await assert.rejects(savePrivateParserGeneration({market,owner,storage:f.storage,files:{...f.files,'secret.json':f.files['SOURCE.json']},
      binding:f.binding,assertAuthority:async()=>true}),/file_set/);
    let checks=0;
    await assert.rejects(savePrivateParserGeneration({market,owner,storage:f.storage,files:f.files,binding:f.binding,
      assertAuthority:async()=>{if(++checks>3)throw Error('synthetic lease lost');return true;}}));
    assert.equal(f.objects.has(f.scope.generationRoot(owner)+'/complete.json'),false);
  }));
}
