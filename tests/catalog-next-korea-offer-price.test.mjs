import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {EncarDirectAdapter} from '../apps/web/lib/catalog/adapters.ts';
import {normalizePaidEncarOffer} from '../scripts/lib/paid-encar-offer.mjs';
import {attachKoreaPaidPrice} from '../scripts/catalog-next/korea-offer-price.mjs';
import {koreaGenerationFixture,koreaSyntheticRow,koreaSyntheticPrepared} from './fixtures/catalog-next-korea-generation-fixture.mjs';
import {START} from './fixtures/catalog-next-korea-source-fixture.mjs';

const adapter=new EncarDirectAdapter();
const normalize=data=>normalizePaidEncarOffer(data,{id:data.inner_id,observedAt:START,adapter});

test('paid KRW price matches the actual legacy restorer assignment at 99999, 100000 and 20000000 without changing normalization or currencies',async()=>{
  const legacy=await fs.readFile(new URL('../scripts/catalog-restore-encar-snapshot.mjs',import.meta.url),'utf8');
  const declaration=legacy.split('\n').find(line=>line.trim()==='const price = Number(d.price);');
  const assignment=legacy.split('\n').find(line=>line.trim()==='offer.sourcePrice = price;');
  assert(declaration&&assignment);
  const applyLegacy=new Function('offer','d',declaration+'\n'+assignment);
  for(const price of [99999,100000,20000000,'99999']){
    const data=koreaSyntheticRow('41000001',{price}).data,before=structuredClone(data);
    const actual=normalize(data),old=structuredClone(actual);
    assert.equal(actual.sourcePrice,Number(price)<100000?Number(price)*10000:Number(price),'the generic legacy magnitude rule is reproduced');
    applyLegacy(old,data);assert.equal(attachKoreaPaidPrice(actual,data),actual);
    assert.equal(actual.sourcePrice,Number(price));assert.equal(actual.sourceCurrency,'KRW');
    assert.deepEqual(actual,old);assert.deepEqual(data,before);
  }
});

test('actual generation sends whole KRW to pricing and stores zero/missing distinctly while retaining the sourceDecision exclusions',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'korea-paid-price-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const samples=[
    ['51000001',99999],['51000002',100000],['51000003',20000000],['51000004',0],
    ['51000005',null],['51000006',undefined],['51000007',''],
  ];
  const rows=samples.map(([id,price])=>{const row=koreaSyntheticRow(id,{price});if(price===undefined)delete row.data.price;return row;});
  rows.push(koreaSyntheticRow('51000008',{price:-1}),koreaSyntheticRow('51000009',{price:1.5}),
    koreaSyntheticRow('51000010',{price:99999,currency:'USD'}));
  const received=new Map();
  const fixture=await koreaGenerationFixture({outputDirectory:path.join(root,'generation'),rows,
    prepareOffer:(offer,context)=>{received.set(offer.sourceOfferId,offer.sourcePrice);return koreaSyntheticPrepared(offer,context);}});
  const result=await fixture.build();assert.equal(result.reconciliation.admittedRows,7);
  assert.equal(result.reconciliation.pricedRows,3);assert.equal(result.reconciliation.unpricedRows,4);
  assert.deepEqual(result.reconciliation.exclusions,{invalid_cash_price:2,currency_not_krw:1});
  const expected=new Map(samples.map(([id,price])=>[id,price===undefined||price===null||price===''?null:price]));
  assert.deepEqual(received,expected,'the corrected units reach the unchanged pricing callback');
  const database=new DatabaseSync(result.paths.details,{readOnly:true});t.after(()=>database.close());
  const saved=database.prepare('SELECT full_json FROM offers').all().map(row=>JSON.parse(row.full_json));
  assert.equal(saved.length,7);
  for(const offer of saved){
    assert.equal(offer.sourcePrice,expected.get(offer.sourceOfferId));
    if(!(offer.sourcePrice>0)){assert.equal(offer.totalRub,null);assert.equal(offer.sourceCurrency,null);}
  }
  assert.equal(result.reconciliation.sourceApiCalls,0);fixture.fixture.assertProtected();
});

test('price helper rejects foreign identity, currency and invalid numeric values before mutation',()=>{
  const data=koreaSyntheticRow('41000001',{price:99999}).data;
  for(const change of [{market:'china'},{sourceId:'other'},{sourceOfferId:'41000002'},{operational:{provider:'other'}}]){
    const value={...normalize(data),...change},before=structuredClone(value);
    assert.throws(()=>attachKoreaPaidPrice(value,data),/price_identity/);assert.deepEqual(value,before);
  }
  for(const change of [{currency:'USD'},{price:-1},{price:0.5},{price:Infinity},{price:NaN},{price:Number.MAX_SAFE_INTEGER+1}]){
    const value=normalize(data),before=structuredClone(value);
    assert.throws(()=>attachKoreaPaidPrice(value,{...data,...change}),/price_(?:currency|value)/);assert.deepEqual(value,before);
  }
});
