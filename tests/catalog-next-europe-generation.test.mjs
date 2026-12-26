import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {europeGenerationFixture,europeSyntheticRow,europeSyntheticPrepared} from './fixtures/catalog-next-europe-generation-fixture.mjs';
import {openEuropeQueryIndex} from '../scripts/catalog-next/europe-query-index.mjs';
import {normalizeSavedEuropeOffer,europeOfferId} from '../scripts/catalog-next/europe-offer.mjs';

async function directory(t) {const root=await fs.mkdtemp(path.join(os.tmpdir(),'europe-generation-test-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));return path.join(root,'generation');}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

test('full source keeps old, unknown-year, unpriced and unphotographed EUROPE cars with stable identities and prepared city indexes',async t=>{
  const rows=[europeSyntheticRow('1001',{year:1900}),europeSyntheticRow('1002',{year:2014}),
    europeSyntheticRow('1003',{year:2020,price_eur:null,images:[]}),europeSyntheticRow('1004',{year:null,mark:'',model:'',price_eur:null})];
  const f=await europeGenerationFixture({outputDirectory:await directory(t),rows}),result=await f.build();
  assert.equal(result.manifest.minimumYear,null);assert.equal(result.manifest.rows,4);
  assert.equal(result.reconciliation.sourceRows,4);assert.equal(result.reconciliation.excludedRows,0);
  assert.equal(result.reconciliation.unknownYearRows,1);assert.equal(result.reconciliation.missingMakeModelRows,1);
  assert.equal(result.reconciliation.unpricedRows,2);assert.equal(result.reconciliation.allInputRowsAccountedFor,true);
  assert.equal(result.reconciliation.sourceApiCalls,0);assert.equal(result.reconciliation.otherMarketsWritten,false);
  assert.equal(result.manifestSha256,digest(await fs.readFile(result.manifestPath)));
  assert.deepEqual(Object.keys(result.manifest.source.identity.scope).sort(),['endpoint','platform']);
  assert.equal(result.paths.reports,undefined);
  for(const file of Object.values(result.manifest.files))assert.equal(digest(await fs.readFile(path.join(f.args.outputDirectory,file.name))),file.sha256);
  const db=new DatabaseSync(result.paths.details,{readOnly:true});t.after(()=>db.close());
  const stored=db.prepare('SELECT full_json,projection_json FROM offers ORDER BY id').all();assert.equal(stored.length,4);
  for(const raw of stored){const full=JSON.parse(raw.full_json);assert.equal(full.id,europeOfferId(full.sourceOfferId));assert.equal(full.operational.provider,'auto_api_mobilede');assert.equal(full.engineCc,1591);assert.equal(full.powerHp,132);}
  const unknown=JSON.parse(stored.find(raw=>JSON.parse(raw.full_json).sourceOfferId==='1004').full_json);
  assert.equal(unknown.year,0);assert.equal(unknown.operational.semanticEvidence.year.status,'missing');
  const query=await openEuropeQueryIndex({filename:result.paths.query,manifest:result.queryIndex});t.after(()=>query.close());
  assert.equal((await query.query({page:1,pageSize:10})).total,4);
  assert.equal((await query.query({yearTo:2014,page:1,pageSize:10})).total,2);
  assert.equal((await query.query({yearFrom:1886,yearTo:2014,page:1,pageSize:10})).total,2);
  assert.equal((await query.query({hasPrice:'yes',page:1,pageSize:10})).total,2);
  assert.equal((await query.query({cityKey:'synthetic_city',budgetFrom:1005000,budgetTo:1015000,page:1,pageSize:10})).total,2);
  f.fixture.assertProtected();
});

test('only explicit withdrawals, editorial exclusions and exact duplicates have counted dispositions',async t=>{
  const one=europeSyntheticRow('1001'),two=europeSyntheticRow('1002',{for_sale:0}),three=europeSyntheticRow('1003');
  const f=await europeGenerationFixture({outputDirectory:await directory(t),rows:[one,structuredClone(one),two,three],
    prepareOffer:(row,ctx)=>row.sourceOfferId==='1003'?{excluded:'editorial_hidden'}:europeSyntheticPrepared(row,ctx)});
  const result=await f.build();assert.equal(result.reconciliation.admittedRows,1);assert.equal(result.reconciliation.identicalDuplicateRows,1);
  assert.deepEqual(result.reconciliation.exclusions,{supplier_removed:1,editorial_hidden:1});
  assert.equal(result.reconciliation.sourceRows,4);assert.equal(result.reconciliation.allInputRowsAccountedFor,true);
});

test('removed events for absent offers with empty or missing data are skipped without creating details',async t=>{
  const rows=[europeSyntheticRow('1001'),{inner_id:'9999',change_type:'removed',data:{}},
    {inner_id:'9998',change_type:'removed'}];
  const f=await europeGenerationFixture({outputDirectory:await directory(t),rows}),result=await f.build();
  assert.equal(result.manifest.rows,1);assert.equal(result.reconciliation.sourceRows,3);
  assert.deepEqual(result.reconciliation.exclusions,{supplier_removed:2});
  const query=await openEuropeQueryIndex({filename:result.paths.query,manifest:result.queryIndex});t.after(()=>query.close());
  assert.equal((await query.query({page:1,pageSize:10})).total,1);
  assert.equal(await query.get(europeOfferId('9999')),null);
});

test('prepared search keeps the complete supplier gallery count while the detail stores every photo',async t=>{
  const photos=Array.from({length:44},(_,index)=>({url:'https://img.classistatic.de/api/v1/mo-prod/images/fixture-'+index+'?rule=mo-1600'}));
  const f=await europeGenerationFixture({outputDirectory:await directory(t),rows:[europeSyntheticRow('1001',{image_urls:JSON.stringify(photos)})]});
  const result=await f.build(),db=new DatabaseSync(result.paths.details,{readOnly:true});t.after(()=>db.close());
  const row=db.prepare('SELECT full_json,projection_json FROM offers').get();
  const full=JSON.parse(row.full_json),projection=JSON.parse(row.projection_json);
  assert.deepEqual(full.images.map(image=>image.url),photos.map(image=>image.url));
  assert.equal(projection.galleryImageCount,44);assert.equal(projection.cardImageUrl,photos[0].url);
  const query=await openEuropeQueryIndex({filename:result.paths.query,manifest:result.queryIndex});t.after(()=>query.close());
  assert.equal((await query.get(full.id)).projection.galleryImageCount,44);
});

test('exact saved G 450 d wording adds a search term while preserving display, facts and city price',async t=>{
  const diesel={mark:'Mercedes-Benz',model:'G 450',year:2025,first_registration:'01/2025',full_fuel_type:'diesel',engine_type:'diesel',horse_power:367,
    displacement_orig:'2989',displacement:'3.0',drive_type:'Four-wheel drive'};
  const rows=[
    europeSyntheticRow('1001',{...diesel,title:'Mercedes-Benz G 450 d Professional',sub_title:'d Professional',price_eur:128950}),
    europeSyntheticRow('1002',{...diesel,sub_title:'G450d*AHK*SHD'}),
    europeSyntheticRow('1003',{...diesel,title:'Mercedes-Benz G 450',description:'see the G 450 d'}),
    europeSyntheticRow('1004',{...diesel,sub_title:'G 450 d',full_fuel_type:'petrol'}),
    europeSyntheticRow('1005',{...diesel,sub_title:'G 450 d',title:'Mercedes-Benz G 500 V8'}),
    europeSyntheticRow('1006',{...diesel,mark:'Other make',sub_title:'G 450 d'}),
    europeSyntheticRow('1007',{...diesel,model:'G 63',sub_title:'G 63 AMG'}),
    europeSyntheticRow('1008',{...diesel,model:'G 500',sub_title:'G 500'}),
    europeSyntheticRow('1009',{...diesel,sub_title:'G 450 d2'}),
    europeSyntheticRow('1010',{...diesel,title:'Mercedes-Benz G 450',sub_title:'d Professional'}),
    europeSyntheticRow('1011',{...diesel,title:'Mercedes-Benz G 450 d',sub_title:'e Professional'}),
    europeSyntheticRow('1012',{...diesel,sub_title:'d Professional'}),
  ];
  const f=await europeGenerationFixture({outputDirectory:await directory(t),rows}),generation=await f.build();
  const query=await openEuropeQueryIndex({filename:generation.paths.query,manifest:generation.queryIndex});
  t.after(()=>query.close());
  const terms=model=>[JSON.stringify(['mercedes-benz',model])];
  const result=await query.query({makeKeys:['mercedes-benz'],modelTerms:terms('g 450 d'),cityKey:'synthetic_city',pageSize:10});
  const count=await query.query({makeKeys:['mercedes-benz'],modelTerms:terms('g 450 d'),cityKey:'synthetic_city',countOnly:true});
  assert.equal(result.total,4);assert.equal(count.total,result.total);assert.deepEqual(count.items,[]);
  assert.deepEqual(new Set(result.items.map(item=>item.id)),new Set(['1001','1002','1010','1012'].map(europeOfferId)));
  assert.ok(result.items.every(row=>row.projection.model==='G 450'&&row.projection.powerHp===367&&row.projection.totalRub===1000000&&row.queryRub===1010000));
  const cityQuery={modelTerms:terms('g 450 d'),cityKey:'synthetic_city',pageSize:10};
  assert.equal((await query.query({...cityQuery,budgetTo:1005000})).total,0);
  assert.equal((await query.query({...cityQuery,budgetTo:1010000,powerFrom:367})).total,4);
  assert.deepEqual((await query.query({...cityQuery,powerTo:160})).items,[]);
  assert.equal((await query.query({modelTerms:terms('g 450')})).total,9);
  assert.equal((await query.query({modelTerms:terms('g 63')})).total,1);
  assert.equal((await query.query({modelTerms:terms('g 500')})).total,1);
  const semantics=JSON.parse(await fs.readFile(generation.paths.semantics));
  assert.equal(semantics.modelPairs.filter(pair=>pair.make==='Mercedes-Benz'&&pair.model==='G 450 d').length,1);
  const db=new DatabaseSync(generation.paths.details,{readOnly:true});t.after(()=>db.close());
  const card=JSON.parse(db.prepare('SELECT full_json FROM offers WHERE id=?').get(europeOfferId('1001')).full_json);
  assert.equal(card.model,'G 450');assert.equal(card.sourcePrice,128950);assert.equal(card.engineCc,2989);
  assert.equal(card.drive,'awd');assert.equal(card.trim,'d Professional');
  assert.equal(card.calculationSnapshot.totalRub,1000000);assert.equal(card.sourceTitle,'Mercedes-Benz G 450 d Professional');
});

test('conflicting duplicates, source changes and missing city preparations never create a completed manifest',async t=>{
  for(const kind of ['duplicate','source','city'])await t.test(kind,async t=>{
    const rows=kind==='duplicate'?[europeSyntheticRow('1001'),europeSyntheticRow('1001',{price_eur:15000})]:[europeSyntheticRow('1001')];
    const f=await europeGenerationFixture({outputDirectory:await directory(t),rows});
    await assert.rejects(()=>f.build({prepareOffer:(row,ctx)=>{
      const result=europeSyntheticPrepared(row,ctx);
      if(kind==='source')f.fixture.change('complete',undefined,value=>{value.completedAt='2026-12-03T06:01:00.000Z';});
      if(kind==='city')delete result.cityPatches.synthetic_city;
      return result;
    }}),kind==='duplicate'?/conflicting_source_duplicate/:kind==='source'?/complete_changed/:/prepared_identity/);
    await assert.rejects(()=>fs.stat(path.join(f.args.outputDirectory,'GENERATION.json')),/ENOENT/);f.fixture.assertProtected();
  });
});

test('streamed preparation spans batches without a vehicle quota',async t=>{
  const rows=Array.from({length:130},(_,index)=>europeSyntheticRow(String(2000+index),{year:1900+index%120})),sizes=[];
  const f=await europeGenerationFixture({outputDirectory:await directory(t),rows,prepareOffers:(inputs,ctx)=>{
    sizes.push(inputs.length);return inputs.map(row=>europeSyntheticPrepared(row,ctx));
  }});
  const result=await f.build();assert.deepEqual(sizes,[64,64,2]);assert.equal(result.manifest.rows,130);
  assert.equal(result.reconciliation.cityPriceRows,260);assert.equal(result.reconciliation.excludedRows,0);
});

test('gallery policy counts distinct valid photos and restores the same listing after refresh',async t=>{
  const pics=[1,2,3].map(n=>'https://img.classistatic.de/api/v1/mo-prod/images/'+n);
  const complete=europeSyntheticRow('1001',{image_urls:pics});
  for(const ready of [false,true]){
    const rows=[complete,...[[],[pics[0]],[pics[0],pics[1],pics[1],'bad']].map((urls,i)=>
      europeSyntheticRow(String(1002+i),{image_urls:JSON.stringify(ready?pics:urls)}))];
    const f=await europeGenerationFixture({outputDirectory:await directory(t),rows,requireGallery:true});
    const result=await f.build();
    assert.equal(result.reconciliation.sourceRows,4);
    assert.equal(result.reconciliation.exclusions.awaiting_gallery??0,ready?0:3);
    const query=await openEuropeQueryIndex({filename:result.paths.query,manifest:result.queryIndex});
    try{
      assert.equal((await query.query({page:1,pageSize:10})).total,ready?4:1);
      assert.equal(Boolean(await query.get(europeOfferId('1004'))),ready);
    }finally{await query.close();}
  }
});
