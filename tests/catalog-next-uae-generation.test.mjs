import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {uaeGenerationFixture,uaeSyntheticRow,uaeSyntheticPrepared} from './fixtures/catalog-next-uae-generation-fixture.mjs';
import {openUaeQueryIndex} from '../scripts/catalog-next/uae-query-index.mjs';
import {normalizeSavedUaeOffer,uaeOfferId} from '../scripts/catalog-next/uae-offer.mjs';

async function directory(t) {const root=await fs.mkdtemp(path.join(os.tmpdir(),'uae-generation-test-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));return path.join(root,'generation');}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

test('full source keeps old, unknown-year, unpriced and unphotographed UAE cars with stable identities and prepared city indexes',async t=>{
  const rows=[uaeSyntheticRow('1001',{year:1900}),uaeSyntheticRow('1002',{year:2014}),
    uaeSyntheticRow('1003',{year:2020,price:null,images:[]}),uaeSyntheticRow('1004',{year:null,mark:'',model:'',price:null})];
  const f=await uaeGenerationFixture({outputDirectory:await directory(t),rows}),result=await f.build();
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
  for(const raw of stored){const full=JSON.parse(raw.full_json);assert.equal(full.id,uaeOfferId(full.sourceOfferId));assert.equal(full.operational.provider,'auto-api.com');assert.equal(full.engineCc,undefined);assert.equal(full.powerHp,undefined);}
  const unknown=JSON.parse(stored.find(raw=>JSON.parse(raw.full_json).sourceOfferId==='1004').full_json);
  assert.equal(unknown.year,0);assert.equal(unknown.operational.semanticEvidence.year.status,'missing');
  const query=await openUaeQueryIndex({filename:result.paths.query,manifest:result.queryIndex});t.after(()=>query.close());
  assert.equal((await query.query({page:1,pageSize:10})).total,4);
  assert.equal((await query.query({yearTo:2014,page:1,pageSize:10})).total,2);
  assert.equal((await query.query({yearFrom:1886,yearTo:2014,page:1,pageSize:10})).total,2);
  assert.equal((await query.query({hasPrice:'yes',page:1,pageSize:10})).total,2);
  assert.equal((await query.query({cityKey:'synthetic_city',budgetFrom:1005000,budgetTo:1015000,page:1,pageSize:10})).total,2);
  f.fixture.assertProtected();
});

test('normalization retains source-only unknowns and never imports seller horsepower/displacement',()=>{
  const raw=uaeSyntheticRow('000012',{year:1980,price:1,displacement_cc:1998,power:300,power_ice_hp:300});
  const offer=normalizeSavedUaeOffer(raw,'2026-12-05T00:00:00.000Z');
  assert.equal(offer.year,1980);assert.equal(offer.sourcePrice,1);assert.equal(offer.sourceCurrency,'AED');
  assert.equal(offer.sourceOfferId,'000012');assert.notEqual(offer.id,uaeOfferId('12'));
  for(const field of ['engineCc','powerHp','powerKw','utilizationPowerKw'])assert.equal(offer[field],undefined);
  assert.equal(normalizeSavedUaeOffer(uaeSyntheticRow('1',{year:2099}),'2026-12-05T00:00:00.000Z').year,0);
  for(const extra of [{inner_id:'2'},{url:'https://www.dubicars.com/synthetic-2.html'},{url:'https://other.example/synthetic-1.html'},{currency:'USD'}])
    assert.throws(()=>normalizeSavedUaeOffer(uaeSyntheticRow('1',extra),'2026-12-05T00:00:00.000Z'),/^Error: uae_offer_/);
});

test('only explicit withdrawals, editorial exclusions and exact duplicates have counted dispositions',async t=>{
  const one=uaeSyntheticRow('1001'),two=uaeSyntheticRow('1002',{for_sale:0}),three=uaeSyntheticRow('1003');
  const f=await uaeGenerationFixture({outputDirectory:await directory(t),rows:[one,structuredClone(one),two,three],
    prepareOffer:(row,ctx)=>row.sourceOfferId==='1003'?{excluded:'editorial_hidden'}:uaeSyntheticPrepared(row,ctx)});
  const result=await f.build();assert.equal(result.reconciliation.admittedRows,1);assert.equal(result.reconciliation.identicalDuplicateRows,1);
  assert.deepEqual(result.reconciliation.exclusions,{supplier_removed:1,editorial_hidden:1});
  assert.equal(result.reconciliation.sourceRows,4);assert.equal(result.reconciliation.allInputRowsAccountedFor,true);
});

test('conflicting duplicates, source changes and missing city preparations never create a completed manifest',async t=>{
  for(const kind of ['duplicate','source','city'])await t.test(kind,async t=>{
    const rows=kind==='duplicate'?[uaeSyntheticRow('1001'),uaeSyntheticRow('1001',{price:15000})]:[uaeSyntheticRow('1001')];
    const f=await uaeGenerationFixture({outputDirectory:await directory(t),rows});
    await assert.rejects(()=>f.build({prepareOffer:(row,ctx)=>{
      const result=uaeSyntheticPrepared(row,ctx);
      if(kind==='source')f.fixture.change('complete',undefined,value=>{value.completedAt='2026-12-03T06:01:00.000Z';});
      if(kind==='city')delete result.cityPatches.synthetic_city;
      return result;
    }}),kind==='duplicate'?/conflicting_source_duplicate/:kind==='source'?/complete_changed/:/prepared_identity/);
    await assert.rejects(()=>fs.stat(path.join(f.args.outputDirectory,'GENERATION.json')),/ENOENT/);f.fixture.assertProtected();
  });
});

test('streamed preparation spans batches without a vehicle quota',async t=>{
  const rows=Array.from({length:130},(_,index)=>uaeSyntheticRow(String(2000+index),{year:1900+index%120})),sizes=[];
  const f=await uaeGenerationFixture({outputDirectory:await directory(t),rows,prepareOffers:(inputs,ctx)=>{
    sizes.push(inputs.length);return inputs.map(row=>uaeSyntheticPrepared(row,ctx));
  }});
  const result=await f.build();assert.deepEqual(sizes,[64,64,2]);assert.equal(result.manifest.rows,130);
  assert.equal(result.reconciliation.cityPriceRows,260);assert.equal(result.reconciliation.excludedRows,0);
});
