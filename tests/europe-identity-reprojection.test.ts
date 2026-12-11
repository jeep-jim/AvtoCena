import './helpers/server-only-hook.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {europeFixture,europeRow,prepareFixtureOffer,acceptEuropeFixture,hash,jsonHash} from './helpers/europe-local-reader-fixture.mjs';
import {reprojectEuropeIdentity} from '../scripts/catalog-next/europe-identity-reprojection.mjs';
import {searchLocalEurope,readLocalEuropeOffer,resetLocalEuropeReaderForTests} from '../apps/web/lib/catalog/europe-local-reader';
import {getJsonStorage} from '../apps/web/lib/data';

async function completeFixture(t:any){
  const offers=[europeRow('60564485047520',{make:'Other',model:'Other',year:2023,sourceTitle:'Other Fiat 500X 1.3 MJet Telecamera'}),
    europeRow('60564485047521',{make:'Fiat',model:'500 L'}),europeRow('60564485047522',{make:'Other',model:'Other',sourceTitle:'Other'})];
  const models=[{make:'Fiat',model:'500 X',aliases:[],makeAliases:[]},{make:'Fiat',model:'500 L',aliases:[],makeAliases:[]}];
  const fixture=await europeFixture(t,{offers,models,prepareOffer:(offer:any,cities:any)=>{
    const result=prepareFixtureOffer(offer,cities);delete result.projection.sourceTitle;return result;
  }});
  const manifest:any={...fixture.manifest,rows:3,sourceRows:3,prepared:true,pricingRuntimeSha:'a'.repeat(40),
    reconciliation:{version:1,market:'europe',generationId:fixture.manifest.generationId,sourceRows:3,admittedRows:3,excludedRows:0,missingMakeModelRows:0}};
  const db=new DatabaseSync(path.join(fixture.directory,'details.sqlite'),{readOnly:true});
  const dispositions=offers.map(offer=>{
    const row=db.prepare('SELECT full_sha256,projection_sha256 FROM offers WHERE id=?').get(offer.id)!;
    return JSON.stringify({id:offer.id,sourceOfferId:offer.sourceOfferId,sourceSha256:'1'.repeat(64),decision:'admitted',detailSha256:row.full_sha256,projectionSha256:row.projection_sha256});
  }).join('\n')+'\n';db.close();
  for(const [key,name,text]of [['context','RUNTIME_CONTEXT.json',JSON.stringify({receipt:{calculationVersion:manifest.calculationVersion},receiptSha256:manifest.contextReceiptSha256})],
    ['source','SOURCE.json',JSON.stringify(manifest.source)],['dispositions','DISPOSITIONS.ndjson',dispositions],
    ['reconciliation','RECONCILIATION.json',JSON.stringify(manifest.reconciliation)]]){
    const filename=path.join(fixture.directory,name);await fs.writeFile(filename,text,{mode:0o400});
    manifest.files[key]={name,bytes:Buffer.byteLength(text),sha256:hash(text)};
  }
  const raw=JSON.stringify(manifest),filename=path.join(fixture.directory,'GENERATION.json');
  await fs.chmod(filename,0o600);await fs.writeFile(filename,raw);await fs.chmod(filename,0o400);
  const reference={generationId:manifest.generationId,manifestSha256:hash(raw)};
  await acceptEuropeFixture(fixture.root,reference);
  return {...fixture,manifest,manifestSha256:hash(raw),reference};
}

test('offline identity repair reindexes current Europe Fiat/model filters and preserves every accepted price and source date',async t=>{
  const f=await completeFixture(t),before=await fs.readFile(path.join(f.directory,'GENERATION.json'));
  let network=0,storage=0;
  t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('provider_or_fx_forbidden');});
  t.mock.method(getJsonStorage(),'readJson',async()=>{storage++;throw Error('mutable_storage_forbidden');});
  const outputDirectory=path.join(f.root,'generations','gen_europe_47000000002_1');
  const result=await reprojectEuropeIdentity({directory:f.directory,expectedManifestSha256:f.manifestSha256,
    outputDirectory,generationId:'gen_europe_47000000002_1'});
  assert.equal(result.repair.recoveredRows,1);assert.equal(result.repair.unchangedRows,2);
  assert.equal(result.manifest.sourceObservedAt,f.manifest.sourceObservedAt);assert.equal(result.manifest.pricingAsOf,f.manifest.pricingAsOf);
  assert.equal(result.manifest.pricingRuntimeSha,f.manifest.pricingRuntimeSha);
  assert.equal(result.manifest.queryIndex.frozenPricesSha256,f.manifest.queryIndex.frozenPricesSha256);
  for(const key of ['source','context','fx'])assert.deepEqual(result.manifest.files[key],f.manifest.files[key]);
  assert.deepEqual(await fs.readFile(path.join(f.directory,'GENERATION.json')),before);
  const oldDb=new DatabaseSync(path.join(f.directory,'details.sqlite'),{readOnly:true});
  const newDb=new DatabaseSync(path.join(outputDirectory,'details.sqlite'),{readOnly:true});
  try{
    assert.deepEqual(newDb.prepare('SELECT * FROM city_ledgers ORDER BY id').all(),oldDb.prepare('SELECT * FROM city_ledgers ORDER BY id').all());
    for(const offer of f.offers){
      const old=JSON.parse(String(oldDb.prepare('SELECT full_json FROM offers WHERE id=?').get(offer.id)!.full_json));
      const updated=JSON.parse(String(newDb.prepare('SELECT full_json FROM offers WHERE id=?').get(offer.id)!.full_json));
      assert.deepEqual({...updated,make:old.make,model:old.model},old);
    }
  }finally{oldDb.close();newDb.close();}
  const previous=process.env.CATALOG_EUROPE_LOCAL_ROOT;await resetLocalEuropeReaderForTests();process.env.CATALOG_EUROPE_LOCAL_ROOT=f.root;
  t.after(async()=>{await resetLocalEuropeReaderForTests();if(previous===undefined)delete process.env.CATALOG_EUROPE_LOCAL_ROOT;else process.env.CATALOG_EUROPE_LOCAL_ROOT=previous;});
  assert.equal((await searchLocalEurope({market:'europe',make:'Fiat'}))!.total,1);
  await acceptEuropeFixture(f.root,{generationId:result.manifest.generationId,manifestSha256:result.manifestSha256},f.reference);
  const exact=(await searchLocalEurope({market:'europe',make:'Fiat',model:'500X',city:'Москва'}))!;
  assert.equal(exact.total,1);assert.equal(exact.items[0].id,f.offers[0].id);assert.equal(exact.items[0].model,'500 X');
  assert.equal((await searchLocalEurope({market:'europe',make:'Fiat'}))!.total,2);
  assert.equal((await searchLocalEurope({market:'europe'}))!.total,3);
  const detail=(await readLocalEuropeOffer(f.offers[0].id,'Москва',result.manifest.generationId))!.offer!;
  assert.equal(detail.totalRub,exact.items[0].totalRub);assert.equal(detail.make,'Fiat');
  assert.equal((await searchLocalEurope({market:'europe',make:'Fiat',model:'500X',city:'Москва',budgetFrom:detail.totalRub!,budgetTo:detail.totalRub!}))!.total,1);
  assert.deepEqual({network,storage},{network:0,storage:0});
});

test('identity reprojection rejects a wrong immutable parent without creating a candidate',async t=>{
  const f=await completeFixture(t),outputDirectory=path.join(f.root,'generations','gen_europe_47000000003_1');
  await assert.rejects(reprojectEuropeIdentity({directory:f.directory,expectedManifestSha256:'0'.repeat(64),
    outputDirectory,generationId:'gen_europe_47000000003_1'}),/manifest_checksum/);
  await assert.rejects(fs.stat(outputDirectory),{code:'ENOENT'});
  assert.equal(jsonHash(JSON.parse(await fs.readFile(path.join(f.directory,'GENERATION.json'),'utf8'))),f.manifestSha256);
});

test('identity reprojection rejects a manifest replaced between its first hash check and later file pin',async t=>{
  const f=await completeFixture(t),manifestPath=path.join(f.directory,'GENERATION.json');
  const outputDirectory=path.join(f.root,'generations','gen_europe_47000000004_1');
  const lstat=fs.lstat.bind(fs);let replaced=false;
  t.mock.method(fs,'lstat',async(filename:any,...args:any[])=>{
    if(String(filename)===manifestPath&&!replaced){
      replaced=true;await fs.chmod(manifestPath,0o600);
      await fs.appendFile(manifestPath,' ');await fs.chmod(manifestPath,0o400);
    }
    return lstat(filename,...args);
  });
  await assert.rejects(reprojectEuropeIdentity({directory:f.directory,expectedManifestSha256:f.manifestSha256,
    outputDirectory,generationId:'gen_europe_47000000004_1'}),/manifest_changed/);
  assert.equal(replaced,true);await assert.rejects(fs.stat(outputDirectory),{code:'ENOENT'});
});
