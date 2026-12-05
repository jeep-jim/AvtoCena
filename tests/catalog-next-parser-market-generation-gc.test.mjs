import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {parserMarketGenerationCollector} from '../scripts/catalog-next/parser-market-generation-gc.mjs';
import {savePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {collectGreenSavedSource,greenSavedSourceRoot} from '../scripts/catalog-next/green-saved-source.mjs';
import {greenSavedSourceInventory} from '../scripts/catalog-next/green-source-inventory.mjs';

const digest=value=>createHash('sha256').update(value).digest('hex');
async function fixture(work){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'parser-gc-'));
 try{
  const market='green',scope=parserMarketScope(market),model=parserMarketStateModel(market),objects=new Map(),deleted=[],events=[];
  const owner={runId:'101',attempt:'1',revision:'a'.repeat(40)},sourceIdentity={runId:'100',attempt:'1',revision:'b'.repeat(40)};
  let sequence=0,clock=Date.parse('2026-12-05T10:00:00.000Z'),retired=false;
  const hooks={remove:null,guard:null},sourceRoot=greenSavedSourceRoot(sourceIdentity),generationRoot=scope.generationRoot(owner)+'/';
  const storage={market,async assertPrivateBucket(){return {verified:true};},
   async read(key){scope.key(key);const row=objects.get(key);return row?{found:true,etag:row.etag,data:Buffer.from(row.data)}:{found:false,etag:null,data:null};},
   async write(key,bytes,condition){scope.key(key);const prior=objects.get(key);assert.ok(condition.ifNoneMatch==='*'&&!prior||condition.ifMatch===prior?.etag);
    objects.set(key,{data:Buffer.from(bytes),etag:'"e'+(++sequence)+'"'});events.push({op:'write',key});},
   async list(prefix){scope.prefix(prefix);return [...objects].filter(([key])=>key.startsWith(prefix)).map(([key,row])=>({key,size:row.data.length,etag:row.etag}));},
   async remove(key,condition){scope.immutable(key);await hooks.remove?.(key);const row=objects.get(key);assert.equal(condition.ifMatch,row?.etag);
    objects.delete(key);deleted.push(key);return {removed:true,absent:true};}};
  const sourceStorage={root:sourceRoot,assertPrivateBucket:()=>storage.assertPrivateBucket(),
   async read(key){return (await storage.read(key)).data;},create:(...args)=>storage.write(...args)};
  const source=await collectGreenSavedSource({identity:sourceIdentity,storage:sourceStorage,assertAuthority:async()=>true,
   now:()=>new Date(clock++).toISOString(),pause:async()=>{},request:async url=>{
    const value=url.includes('/auto/calculator')?{data:{params:{nodes:[{parameter:'automobile_freight',constant:'74000',paramGroupConditions:[]}]}}}
      :url.includes('/exchange-rate/')?{data:{exchangeRate:{sell:'56.7',nominal:'100'}}}
      :{data:{lotsPaginatedList:{totalCount:1,items:[{id:1,isSold:false,location:'japan',subgroup:'auto'}]}}};
    return new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});
   }});
  const descriptor={version:1,kind:'green-generation-source-v1',market,sourceIdentity,sourceRoot,
   sourceCollectionSha:source.collection.sha256,sourceObservedAt:source.sourceObservedAt,captureComplete:true,paginationProof:source.paginationProof};
  const files={};for(const name of ['GENERATION.json','details.sqlite','query.sqlite','FILTER_SEMANTICS.json','FX_RECEIPT.json',
   'RECONCILIATION.json','DISPOSITIONS.ndjson','RUNTIME_CONTEXT.json','SOURCE.json']){
   files[name]=path.join(directory,name);await fs.writeFile(files[name],name==='SOURCE.json'?JSON.stringify(descriptor):name==='DISPOSITIONS.ndjson'?'':'synthetic '+name);
  }
  const binding={market,generationId:'gen_green_101_1',runtimeSha:'c'.repeat(40),
   sourceDescriptorSha256:digest(await fs.readFile(files['SOURCE.json'])),generationManifestSha256:digest(await fs.readFile(files['GENERATION.json']))};
  const saved=await savePrivateParserGeneration({market,owner,files,binding,
   storage:createPrivateParserGenerationStorage({market,owner,storage}),assertAuthority:async()=>true});
  const reference={generationId:binding.generationId,manifestSha256:binding.generationManifestSha256,owner,runtimeSha:binding.runtimeSha,
   sourceRoot,sourceObservedAt:source.sourceObservedAt,sourceReceiptSha256:source.collection.sha256,receiptSha256:saved.receiptSha256};
  const witness={syntheticAcceptedWitness:true,reference};
  const foreign='catalog/market-rebuild/v1/georgia/runs/101/1/source/collection.json';objects.set(foreign,{data:Buffer.from('protected'),etag:'"foreign"'});
  const host={runtimeSha:'d'.repeat(40),async call(method,params){events.push({op:'host',method});
   if(method==='observe')return {pointer:{current:{generationId:'gen_green_103_1'},rollback:{generationId:'gen_green_102_1'}},pointerSha256:'d'.repeat(64)};
   assert.equal(method,'retire');const result={generation:params.generation,removed:!retired,alreadyAbsent:retired};retired=true;return result;}};
  const assertUnreferenced=async()=>{await hooks.guard?.();return {sourceRoots:[],generationIds:['gen_green_102_1','gen_green_103_1']};};
  const input={storage,reference,witness,host,assertUnreferenced,readSourceInventory:greenSavedSourceInventory};
  const sourceInventoryKey=scope.root+'gc/source-inventories/'+model.digest({market,sourceRoot,sourceCollectionSha:source.collection.sha256})+'.json';
  const sibling=async()=>{
   const siblingOwner={runId:'104',attempt:'1',revision:'e'.repeat(40)},generationId='gen_green_104_1';
   const filename=path.join(directory,'sibling-generation.json');
   await fs.writeFile(filename,JSON.stringify({version:1,kind:'green-local-generation-v1',market,generationId,rows:1,sourceRows:1}));
   const nextBinding={...binding,generationId,generationManifestSha256:digest(await fs.readFile(filename))};
   const saved=await savePrivateParserGeneration({market,owner:siblingOwner,files:{...files,'GENERATION.json':filename},binding:nextBinding,
    storage:createPrivateParserGenerationStorage({market,owner:siblingOwner,storage}),assertAuthority:async()=>true});
   const next={...reference,generationId,manifestSha256:nextBinding.generationManifestSha256,owner:siblingOwner,receiptSha256:saved.receiptSha256};
   return {...input,reference:next,witness:{syntheticAcceptedWitness:true,reference:next}};
  };
  await work({input,storage,objects,deleted,events,hooks,scope,model,sourceRoot,generationRoot,reference,witness,sourceInventoryKey,sibling});
  assert.equal(objects.get(foreign).data.toString(),'protected');
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}
const collect=parserMarketGenerationCollector('green').collect;

test('exact full source traversal supplies the retirement inventory; host retirement precedes private deletion',async()=>fixture(async f=>{
 const report=await collect(f.input);assert.equal(report.completed,true);assert.ok(report.deletedObjects>0);
 assert.equal([...f.objects.keys()].some(key=>key.startsWith(f.sourceRoot)||key.startsWith(f.generationRoot)),false);
 const planKey=f.scope.root+'gc/plans/'+f.model.digest(f.witness)+'.json';assert.ok(f.objects.has(planKey));
 assert.ok(f.events.findIndex(row=>row.op==='write'&&row.key===planKey)<f.events.findIndex(row=>row.op==='host'&&row.method==='retire'));
 assert.ok(f.events.findIndex(row=>row.op==='write'&&row.key===f.sourceInventoryKey)<f.events.findIndex(row=>row.op==='write'&&row.key===planKey));
 assert.ok(f.objects.has(f.sourceInventoryKey));assert.equal(f.deleted.includes(f.sourceInventoryKey),false);
 const complete=f.deleted.indexOf(f.generationRoot+'complete.json');assert.ok(complete>0);
 assert.ok(f.deleted.slice(complete).every(key=>key.endsWith('/complete.json')||key.endsWith('/collection.json')));
}));
test('a source root shared by a protected current generation survives the whole retirement pass',async()=>fixture(async f=>{
 const before=new Map([...f.objects].filter(([key])=>key.startsWith(f.sourceRoot)).map(([key,row])=>[key,Buffer.from(row.data)]));
 const report=await collect({...f.input,assertUnreferenced:async()=>({sourceRoots:[f.sourceRoot],generationIds:[]})});
 assert.equal(report.completed,true);assert.equal(report.protectedSourceObjectsSkipped,before.size);
 for(const [key,bytes]of before)assert.deepEqual(f.objects.get(key)?.data,bytes);
 assert.equal(f.deleted.some(key=>key.startsWith(f.sourceRoot)),false);
}));
test('two unreferenced generations sharing one source finish without rereading raw already retired by the first',async()=>fixture(async f=>{
 const second=await f.sibling(),sourceObjects=[...f.objects.keys()].filter(key=>key.startsWith(f.sourceRoot));
 const first=await collect(f.input);assert.equal(first.completed,true);
 assert.equal(sourceObjects.some(key=>f.objects.has(key)),false);
 const cached=Buffer.from(f.objects.get(f.sourceInventoryKey).data);
 const report=await collect({...second,readSourceInventory:()=>{throw Error('retired source must use its verified immutable cache');}});
 assert.equal(report.completed,true);assert.equal(report.alreadyAbsentObjects,sourceObjects.length);
 assert.equal([...f.objects.keys()].some(key=>key.startsWith(f.scope.generationRoot(second.reference.owner)+'/')),false);
 assert.deepEqual(f.objects.get(f.sourceInventoryKey).data,cached);
 assert.equal(new Set(f.deleted).size,f.deleted.length,'no physical object is deleted twice');
}));
test('a cached source inventory permits a matching partial remainder but rejects new or mutated source objects',async t=>{
 for(const mode of ['partial','extra','changed_etag','changed_size'])await t.test(mode,async()=>fixture(async f=>{
  const second=await f.sibling();
  await collect({...f.input,assertUnreferenced:async()=>({sourceRoots:[f.sourceRoot],generationIds:[]})});
  const key=f.sourceRoot+'raw/green-stock/1.bin',row=f.objects.get(key);
  if(mode==='partial')f.objects.delete(key);
  if(mode==='extra')f.objects.set(f.sourceRoot+'raw/green-stock/2.bin',{data:Buffer.from('unknown extra'),etag:'"extra"'});
  if(mode==='changed_etag')f.objects.set(key,{...row,etag:'"different"'});
  if(mode==='changed_size')f.objects.set(key,{...row,data:Buffer.concat([row.data,Buffer.from('changed')])});
  const before=f.events.length,deleted=f.deleted.length;
  const input={...second,readSourceInventory:()=>{throw Error('cached inventory must not reread source');}};
  if(mode==='partial'){
   const result=await collect(input);assert.equal(result.completed,true);assert.equal(result.alreadyAbsentObjects,1);
  }else{
   await assert.rejects(collect(input),/source_inventory_listing/);assert.equal(f.deleted.length,deleted);
   assert.equal(f.events.slice(before).some(row=>row.op==='host'),false);
  }
 }));
});
test('uncached missing raw and a verifier/listing ETag race never create a source cache or start retirement',async t=>{
 for(const mode of ['missing','etag_race'])await t.test(mode,async()=>fixture(async f=>{
  const key=f.sourceRoot+'raw/green-stock/1.bin';
  let readSourceInventory=greenSavedSourceInventory;
  if(mode==='missing')f.objects.delete(key);
  else readSourceInventory=async input=>{
   const verified=await greenSavedSourceInventory(input),row=f.objects.get(key);
   f.objects.set(key,{...row,etag:'"changed-after-verification"'});return verified;
  };
  await assert.rejects(collect({...f.input,readSourceInventory}),/raw_missing_or_changed|source_inventory_listing/);
  assert.equal(f.objects.has(f.sourceInventoryKey),false);assert.equal(f.deleted.length,0);
  assert.equal(f.events.some(row=>row.op==='host'),false);
 }));
});
test('a cached inventory bound to another source descriptor is rejected before host or deletion',async()=>fixture(async f=>{
 const second=await f.sibling();
 await collect({...f.input,assertUnreferenced:async()=>({sourceRoots:[f.sourceRoot],generationIds:[]})});
 const saved=f.objects.get(f.sourceInventoryKey),value=JSON.parse(saved.data);value.sourceDescriptorSha256='f'.repeat(64);
 f.objects.set(f.sourceInventoryKey,{...saved,data:f.model.bytes(value)});
 const before=f.events.length,deleted=f.deleted.length;
 await assert.rejects(collect(second),/source_inventory_cache/);assert.equal(f.deleted.length,deleted);
 assert.equal(f.events.slice(before).some(row=>row.op==='host'),false);
}));
test('partial deletion resumes its durable exact plan without rereading removed source or private descriptors',async()=>fixture(async f=>{
 let count=0;f.hooks.remove=()=>{if(++count===3)throw Error('synthetic delete outcome unknown');};
 await assert.rejects(collect(f.input),/delete outcome/);assert.ok(f.deleted.length>0);
 assert.ok(f.objects.has(f.generationRoot+'complete.json'));assert.ok(f.objects.has(f.sourceRoot+'collection.json'));
 f.hooks.remove=null;
 const result=await collect({...f.input,readSourceInventory:()=>{throw Error('must reuse durable plan');}});
 assert.equal(result.completed,true);assert.ok(result.alreadyAbsentObjects>0);
 assert.equal(new Set(f.deleted).size,f.deleted.length);
}));
test('unknown extra immutable objects prevent any retirement, leaving the original generation intact',async()=>fixture(async f=>{
 const extra=f.sourceRoot+'raw/green-stock/2.bin';f.objects.set(extra,{data:Buffer.from('unknown'),etag:'"extra"'});
 await assert.rejects(collect(f.input),/source_inventory/);assert.equal(f.deleted.length,0);
 assert.equal(f.events.some(row=>row.op==='host'),false);
}));
test('foreign paths in a saved retirement plan never reach host or delete capability',async()=>fixture(async f=>{
 const key=f.scope.root+'gc/plans/'+f.model.digest(f.witness)+'.json';
 const value={version:1,kind:'green-immutable-retirement-plan-v1',market:'green',reference:f.reference,
  witnessSha256:f.model.digest(f.witness),objects:[{key:'catalog/market-rebuild/v1/georgia/runs/1/1/source/collection.json',etag:'"a"',bytes:1}]};
 f.objects.set(key,{data:f.model.bytes(value),etag:'"plan"'});
 await assert.rejects(collect(f.input),/scope/);assert.equal(f.deleted.length,0);assert.equal(f.events.some(row=>row.op==='host'),false);
}));
