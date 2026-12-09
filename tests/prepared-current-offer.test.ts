import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fixture,row,editorialEntry} from './helpers/china-pricing-worker-fixture.mjs';
import {buildChinaPricingGeneration} from '../scripts/catalog-next/pricing-generation.mjs';
import {writeGreenFixtureGeneration,acceptGreenFixture} from './helpers/green-local-reader-fixture.mjs';
import {getOfferFromCurrentShard,resetCatalogReadCachesForTests} from '../apps/web/lib/catalog/storage';
import {chinaLocalOfferGuard,resetLocalChinaReaderForTests} from '../apps/web/lib/catalog/china-local-reader';
import {greenLocalOfferGuard,resetLocalGreenReaderForTests} from '../apps/web/lib/catalog/green-local-reader';
import {applyCatalogEditorial} from '../apps/web/lib/catalog/editorial';
import {savedCalculationContext} from '../apps/web/lib/catalog/saved-offer-calculation';
import {getJsonStorage} from '../apps/web/lib/data';

const chinaEnv=['CATALOG_CHINA_LOCAL_GENERATION_DIR','CATALOG_CHINA_LOCAL_MANIFEST_SHA256','CATALOG_CHINA_LOCAL_RUNTIME_SHA'];
const envKeys=[...chinaEnv,...['KOREA','UAE','EUROPE','GEORGIA','GREEN'].map(market=>'CATALOG_'+market+'_LOCAL_ROOT'),'AVTOCENA_CALCULATION_VERSION'];
async function isolatedReaders(t:any){
  const previous=envKeys.map(key=>process.env[key]);
  envKeys.forEach(key=>delete process.env[key]);
  process.env.AVTOCENA_CALCULATION_VERSION='b'.repeat(64);
  await resetLocalChinaReaderForTests();await resetLocalGreenReaderForTests();resetCatalogReadCachesForTests();
  t.after(async()=>{
    await resetLocalChinaReaderForTests();await resetLocalGreenReaderForTests();resetCatalogReadCachesForTests();
    envKeys.forEach((key,index)=>{if(previous[index]===undefined)delete process.env[key];else process.env[key]=previous[index];});
  });
}
async function china(t:any,offers:any[]){
  await isolatedReaders(t);
  const f=await fixture(t,{offers});f.options.generationId='gen_china_314159_1';
  const built=await buildChinaPricingGeneration(f.options);
  process.env.CATALOG_CHINA_LOCAL_GENERATION_DIR=f.options.outputDirectory;
  process.env.CATALOG_CHINA_LOCAL_MANIFEST_SHA256=built.manifestSha256;
  process.env.CATALOG_CHINA_LOCAL_RUNTIME_SHA=built.manifest.runtimeSha;
  return {...f,built};
}

test('the authoritative save lookup hands the real current China row, seller and generation to the saved quote stamp',async t=>{
  const source=row('7001',{sourcePrice:87654}),f=await china(t,[source]);
  let mutableReads=0;
  t.mock.method(getJsonStorage(),'readJsonWithMeta',async()=>{mutableReads++;throw Error('mutable_inventory_forbidden');});
  const current=await getOfferFromCurrentShard(source.id);assert(current);
  assert.equal(current.id,source.id);assert.equal(current.sourceOfferId,source.sourceOfferId);
  assert.equal(current.sourcePrice,87654);assert.equal(current.sourceCurrency,'CNY');
  assert(chinaLocalOfferGuard(current));chinaLocalOfferGuard(current)!();
  const unchanged=applyCatalogEditorial(current,{revision:'0',entries:{}});
  assert.strictEqual(unchanged,current);
  const quote=savedCalculationContext(unchanged);
  assert.deepEqual(quote,{version:1,generationId:f.built.manifest.generationId,
    calculationVersion:'b'.repeat(64),sourcePrice:87654,sourceCurrency:'CNY'});

  const changed=applyCatalogEditorial(current,{revision:'edited',entries:{[current.id]:editorialEntry(source,
    {sellerPrice:{amount:12345,currency:'USD'}})}});
  assert.equal(changed.sourcePrice,12345);assert.equal(changed.sourceCurrency,'USD');
  assert.equal(changed.calculationSnapshot,undefined);assert.equal(changed.totalRub,null);
  assert.notDeepEqual(savedCalculationContext(changed),quote,'a seller override cannot reuse the old seller/currency quote context');
  assert.deepEqual(savedCalculationContext(current),quote,'the saved reader object is not mutated by editorial presentation');
  assert.equal(mutableReads,0);assert.equal(f.reads().networkCalls,0);assert.equal(f.reads().storageWrites,0);
});

test('configured China never revives a missing or invalid current row from legacy shards and preserves other markets',async t=>{
  const present=row('7002'),removed=row('7003',{sourcePrice:45000}),f=await china(t,[present]);
  const other={...row('7004'),id:createHash('sha256').update('autopapa_georgia_open:9199').digest('hex').slice(0,24),
    market:'georgia',sourceId:'autopapa_georgia_open',sourceOfferId:'9199',year:2024};
  const legacyRows=[removed,{...present,sourcePrice:1},other];let legacyReads=0;
  t.mock.method(getJsonStorage(),'readJsonWithMeta',async(key:string)=>{
    legacyReads++;
    if(key==='catalog/manifest.json')return {found:true,value:{version:2,generationId:'legacy-current',markets:{}}};
    if(/^catalog\/public\/offers\/[a-f0-9]{2}\.json$/.test(key))return {found:true,value:{generationId:'legacy-current',items:legacyRows}};
    throw Error('unexpected_mutable_read');
  });
  assert.equal(await getOfferFromCurrentShard(removed.id),null,'absence from the current accepted SQLite is authoritative');
  assert.deepEqual(await getOfferFromCurrentShard(other.id),other,'an unrelated legacy market is unchanged');
  assert.equal((await getOfferFromCurrentShard(present.id))!.sourcePrice,present.sourcePrice,'current SQLite beats a stale seller price');
  assert(legacyReads>0);

  process.env.CATALOG_CHINA_LOCAL_MANIFEST_SHA256='f'.repeat(64);await resetLocalChinaReaderForTests();resetCatalogReadCachesForTests();
  assert.equal(await getOfferFromCurrentShard(present.id),null,'invalid local receipt must not expose the stale China row');
  assert.deepEqual(await getOfferFromCurrentShard(other.id),other);
  chinaEnv.forEach(key=>delete process.env[key]);await resetLocalChinaReaderForTests();resetCatalogReadCachesForTests();
  assert.deepEqual(await getOfferFromCurrentShard(removed.id),removed,'an unconfigured local reader keeps the existing legacy contract');
  assert.equal(f.reads().networkCalls,0);assert.equal(f.reads().storageWrites,0);
});

test('the unchanged Green current lookup keeps its actual saved marker and never chooses a rollback-only offer',async t=>{
  await isolatedReaders(t);
  const prior=await writeGreenFixtureGeneration(t,{count:3,generationId:'gen_green_314158_1'});
  const current=await writeGreenFixtureGeneration(t,{count:1,root:prior.root,generationId:'gen_green_314159_1'});
  await acceptGreenFixture(prior.root,current,prior);process.env.CATALOG_GREEN_LOCAL_ROOT=prior.root;
  let mutableReads=0,network=0,writes=0;
  t.mock.method(getJsonStorage(),'readJsonWithMeta',async()=>{mutableReads++;throw Error('green_mutable_inventory_forbidden');});
  for(const method of ['writeJson','putBinary','deleteJson','deleteBinary'] as const)
    t.mock.method(getJsonStorage(),method,async()=>{writes++;throw Error('green_storage_write_forbidden');});
  t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('green_network_forbidden');});
  const found=await getOfferFromCurrentShard('green-1');assert(found);assert(greenLocalOfferGuard(found));
  const after=applyCatalogEditorial(found,{revision:'0',entries:{}});assert.strictEqual(after,found);
  assert.deepEqual(savedCalculationContext(after),{version:1,generationId:current.manifest.generationId,
    calculationVersion:'b'.repeat(64),sourcePrice:1000000,sourceCurrency:'JPY'});
  assert.equal(await getOfferFromCurrentShard('green-2'),null);
  assert.deepEqual({mutableReads,network,writes},{mutableReads:0,network:0,writes:0});
});
