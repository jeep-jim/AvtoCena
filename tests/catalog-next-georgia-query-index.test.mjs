import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {buildGeorgiaQueryIndex,openGeorgiaQueryIndex,buildGeorgiaRowKeys,
  createGeorgiaQuerySemantics,openGeorgiaQuerySemantics} from '../scripts/catalog-next/georgia-query-index.mjs';
import {compareCatalogTerms} from '../apps/web/lib/catalog/catalog-sort.ts';
import {calculatedCatalogPrice} from '../apps/web/lib/catalog/calculated-price.ts';
import {compareCatalogDisplayOrder} from '../apps/web/lib/catalog/display-order.ts';

const sha=value=>createHash('sha256').update(value).digest('hex');
const at='2026-12-05T00:00:00.000Z';
function fixture(){
  const pairs=[['Toyota','Vitz'],['Toyota','Yaris'],['Tesla','Model 3'],['Tesla','Model 3'],['Ford','Focus'],['Ford','Focus']];
  const offers=pairs.map(([make,model],index)=>{
    const sourceId=index%2?'myauto_georgia_list':'autopapa_georgia_open',sourceOfferId=String(index+1);
    return {id:sha(sourceId+':'+sourceOfferId).slice(0,24),sourceId,sourceOfferId,market:'georgia',offerType:'fixed',
      status:'active',make,model,year:2015+index,mileageKm:index*10000,engineCc:index===2||index===3?0:1600,
      powerHp:index===2||index===3?500:90,fuel:index===2||index===3?'electric':'petrol',
      utilizationPowerKw:index===2?100:undefined,bodyType:index===2||index===3?'sedan':'hatchback',
      transmission:'automatic',drive:'fwd',color:index%2?'Белый':'Black',images:[],
      sourcePrice:10000,sourceCurrency:'USD',updatedAt:at,catalogPricingMode:index>=3?'seller':undefined,
      totalRub:index<3?1001000.4+index*1000:null,sellerPriceRub:index>=3?500000+index*1000:undefined};
  });
  const semantics=createGeorgiaQuerySemantics({pricingAsOf:at,modelPairs:offers,
    deliveryCities:['Владивосток','Москва'],deliveryTariffVersion:'synthetic-test-tariff',
    deliveryQuoteStatuses:{'Владивосток':'estimated','Москва':'estimated'},
    models:[{make:'Toyota',model:'Yaris',aliases:['Vitz'],makeAliases:[]},{make:'Tesla',model:'Model 3',aliases:[],makeAliases:[]}]});
  const binding={version:1,market:'georgia',minimumYear:2015,generationId:'gen_georgia_31_1',sourceObservedAt:at,pricingAsOf:at,
    sourceCollectionSha:'a'.repeat(64),contextReceiptSha256:'b'.repeat(64),pricingReceiptSha256:'c'.repeat(64),
    filterSemanticsSha256:semantics.receiptSha256,pricingRuntimeSha:'d'.repeat(40)};
  const rows=[...offers].sort(compareCatalogDisplayOrder).map((projection,canonicalOrdinal)=>{
    const totalRub=calculatedCatalogPrice(projection)||null;
    return {projection,keys:buildGeorgiaRowKeys(projection),canonicalOrdinal,detailLocator:{id:projection.id,file:'details.sqlite'},
      frozenPrice:{totalRub,ledgerSha256:totalRub?'e'.repeat(64):null},
      cityPrices:Object.fromEntries(semantics.cityKeys.map(key=>[key,{totalRub:totalRub===null?null:totalRub+(key==='Москва'?120000:0),
        ledgerSha256:totalRub?'f'.repeat(64):null}]))};
  });
  return {offers,semantics,binding,rows};
}
async function build(t,mutate=()=>{}){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-query-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const f=fixture();mutate(f);
  const filename=path.join(root,'query.sqlite');
  const manifest=await buildGeorgiaQueryIndex({filename,binding:f.binding,rows:f.rows,expectedRows:f.rows.length,cityKeys:f.semantics.cityKeys});
  const query=await openGeorgiaQueryIndex({filename,manifest});t.after(()=>query.close());
  return {...f,query,manifest,filename};
}

test('Georgia query keeps both stable source identities, exact fractional money, aliases and generic utilization-power filtering',async t=>{
  const f=await build(t),search=params=>f.query.query(f.semantics.compileRequest(params));
  assert.deepEqual(search({}).items.map(row=>row.id),[0,1,2,5,4,3].map(index=>f.offers[index].id));
  assert.equal(search({yearFrom:2015,yearTo:2015}).items[0].id,f.offers[0].id);
  assert.deepEqual(search({model:'Vitz'}).items.map(row=>row.id),f.offers.slice(0,2).map(row=>row.id));
  assert.equal(search({make:'Toyota',hasPrice:'yes'}).total,2);
  assert.equal(search({hasPrice:'no'}).total,3);
  assert.equal(search({budgetTo:1001000.39}).total,0);
  assert.equal(search({budgetFrom:1001000.4,budgetTo:1001000.4}).items[0].queryRub,1001000.4);
  assert.equal(search({city:'Москва',budgetFrom:1121000.4,budgetTo:1121000.4}).items[0].queryRub,1121000.4);
  assert.equal(search({fuel:'electric',powerTo:136}).items[0].id,f.offers[2].id);
  assert.equal(search({fuel:'electric',powerTo:1000}).total,1,'unknown certified power must not inherit peak hp');
  assert.equal(search({fuel:'electric',powerFrom:136}).total,0);
  assert.equal(search({mileageTo:100}).total,0,'accepted generic upper-mileage predicate does not treat missing/zero as positive');
  assert.equal(search({sort:'mileage'}).items[0].id,f.offers[0].id,'accepted sorting does retain explicit zero mileage');
  assert.equal(search({page:99,pageSize:2}).page,3);
  assert.equal(search({page:99,pageSize:2,clampPage:false}).items.length,0);
  for(const sort of ['totalRub','totalRubDesc','year','yearAsc','mileage','mileageDesc','totalRub,yearAsc']){
    const expected=[...f.offers].sort((a,b)=>compareCatalogTerms(a,b,sort.split(','),calculatedCatalogPrice)||a.id.localeCompare(b.id));
    assert.deepEqual(search({sort}).items.map(row=>row.id),expected.map(row=>row.id),sort);
  }
  const facets=f.query.facets();assert.deepEqual(facets.makes,['Ford','Tesla','Toyota']);
  assert.equal(facets.counts.Toyota,2);assert.equal(facets.models.find(row=>row.model==='Model 3').count,2);
  const semanticCopy=openGeorgiaQuerySemantics(f.semantics.receipt,f.semantics.receiptSha256);
  assert.deepEqual(semanticCopy.compileRequest({model:'Vitz'}),f.semantics.compileRequest({model:'Vitz'}));
});

test('Georgia index refuses foreign, misbound and inadmissible source identities rather than silently dropping rows',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-query-invalid-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const edits=[row=>row.market='japan',row=>row.sourceId='akebono_green_japan_open',row=>row.sourceOfferId='other',
    row=>row.year=2014,row=>row.year=null];
  for(const [index,edit] of edits.entries()){
    const f=fixture();edit(f.rows[0].projection);
    await assert.rejects(buildGeorgiaQueryIndex({filename:path.join(root,index+'.sqlite'),binding:f.binding,
      rows:f.rows,expectedRows:f.rows.length,cityKeys:f.semantics.cityKeys}),/georgia_query_row_identity/);
  }
});

test('default source balance is recomputed for the entire filtered subset before pagination; explicit sorts remain independent',async t=>{
  const f=await build(t,value=>{
    const baseline=value.offers[0];
    value.offers=Array.from({length:6},(_,index)=>{
      const sourceId=index<3?'autopapa_georgia_open':'myauto_georgia_list',sourceOfferId=String(index+1);
      return {...baseline,sourceId,sourceOfferId,id:sha(sourceId+':'+sourceOfferId).slice(0,24),year:2015+index,
        updatedAt:new Date(Date.parse(at)-index*1000).toISOString()};
    });
    value.rows=value.offers.map((projection,canonicalOrdinal)=>({...value.rows[0],projection,canonicalOrdinal,
      keys:buildGeorgiaRowKeys(projection),detailLocator:{id:projection.id,file:'details.sqlite'}}));
  });
  const search=params=>f.query.query(f.semantics.compileRequest(params)),ids=indexes=>indexes.map(index=>f.offers[index].id);
  assert.deepEqual(search({}).items.map(row=>row.id),ids([0,3,1,4,2,5]));
  assert.deepEqual(search({yearFrom:2016}).items.map(row=>row.id),ids([1,3,2,4,5]));
  assert.deepEqual(search({yearFrom:2016,page:2,pageSize:2}).items.map(row=>row.id),ids([2,4]));
  assert.deepEqual(search({yearFrom:2016,city:'Москва'}).items.map(row=>row.id),ids([1,3,2,4,5]));
  assert.deepEqual(search({yearFrom:2016,sort:'yearAsc'}).items.map(row=>row.id),ids([1,2,3,4,5]));
  assert.equal(search({yearFrom:2016}).total,5);
});

test('Georgia money validation rejects invalid values while a confirmed complete empty generation remains readable',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-query-money-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  for(const [index,value] of [NaN,Infinity,-Infinity,-1,0,'123',Number.MAX_SAFE_INTEGER+1].entries()){
    const f=fixture();f.rows[0].frozenPrice.totalRub=value;
    await assert.rejects(buildGeorgiaQueryIndex({filename:path.join(root,index+'.sqlite'),binding:f.binding,
      rows:f.rows,expectedRows:f.rows.length,cityKeys:f.semantics.cityKeys}),/georgia_query_frozen_price/);
  }
  const f=await build(t,value=>{value.rows=[];value.offers=[];});
  assert.equal(f.query.query().total,0);assert.deepEqual(f.query.query().items,[]);assert.deepEqual(f.query.facets().makes,[]);
});

test('Georgia read-only index detects byte mutation and never accepts asynchronous request callbacks',async t=>{
  const f=await build(t);
  await assert.rejects(openGeorgiaQueryIndex({filename:f.filename,manifest:f.manifest,assertAuthority:async()=>{}}),/async_request_authority/);
  await fs.chmod(f.filename,0o600);await fs.appendFile(f.filename,'changed');
  assert.throws(()=>f.query.query(),/file_changed/);
  await assert.rejects(openGeorgiaQueryIndex({filename:f.filename,manifest:f.manifest}),/file_checksum/);
});
