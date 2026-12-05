// Mandatory real-runtime check, deliberately outside the ordinary *.test.mjs
// glob. Its explicit caller must provide the exact accepted 1d checkout.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {sealEuropePricingContext,openEuropePricingContext,runEuropePricingContextBatch}
  from '../scripts/catalog-next/europe-pricing-context.mjs';

const runtimeRoot = process.env.EUROPE_TEST_RUNTIME_ROOT;
assert.ok(runtimeRoot && path.isAbsolute(runtimeRoot), 'EUROPE_TEST_RUNTIME_ROOT is mandatory');
const runtimeSha = '1d5bb7455c162a65bf06e1b20f392122badfad66', runtimeTree = '7cd6380a11f4daf812974b06b44cc3aa0cb81248';
const at = '2026-11-24T11:00:00.000Z', sourceObservedAt = '2026-11-22T10:00:00.000Z';
const sha = value => createHash('sha256').update(value).digest('hex');
const digest = value => sha(JSON.stringify(value));
function offer(sourceOfferId, model, extra = {}) {
  return {id:sha('mobile_de_open:'+sourceOfferId).slice(0,24),sourceId:'mobile_de_open',sourceOfferId,market:'europe',
    make:'Fixture',model,year:2022,offerType:'fixed',status:'active',priceMode:'fixed',sourcePrice:10000,sourceCurrency:'EUR',
    fuel:'petrol',powertrainKind:'combustion',engineCc:1498,transmission:'automatic',drive:'fwd',bodyType:'sedan',vehicleCategory:'M1',
    images:[],totalRub:null,calculationStatus:'needs_data',firstSeenAt:sourceObservedAt,updatedAt:sourceObservedAt,
    operational:{semanticEvidence:{fuel:{status:'exact',source:'synthetic-fixture'},engineCc:{status:'exact',source:'synthetic-fixture'}}},...extra};
}
async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'europe-context-real-'));
  t.after(() => fs.rm(directory,{recursive:true,force:true}));
  // These are explicit synthetic evidence records, never observations of a
  // supplier or production knowledge. The actual unchanged runtime reads them.
  const variant = {id:'fixture-core-variant',modelId:'fixture/core',name:'Core documented variant',status:'verified',market:'europe',
    yearFrom:2021,yearTo:2023,engineCc:1498,fuel:'petrol',powertrainKind:'combustion',powerHp:150,powerKw:110.324812,
    icePowerKw:110.324812,transmission:'automatic',drive:'fwd',bodyType:'sedan',
    evidence:[{sourceId:'synthetic-official-fixture',status:'verified',confidence:'official',
      fields:['market','yearFrom','yearTo','fuel','powertrainKind','engineCc','powerHp','powerKw','icePowerKw','transmission','drive','bodyType']}]};
  const models = ['Core','Electric','Reference','Unknown'].map(name => ({id:'fixture/'+name.toLowerCase(),brandId:'fixture',canonicalName:name,aliases:[],sourceNames:[]}));
  const values = {
    'markets/markets.json':[{id:'europe',versions:[{id:'fixture-europe-settings',version:1,status:'active',active:true,effectiveFrom:'2020-01-01T00:00:00.000Z',currency:'EUR',
      securityDepositRub:160000,topAvtoCommissionRub:90000,logisticsRub:350000,brokerRub:35000,svhRub:35000,laboratoryRub:50000,
      sbktsRub:0,eptsRub:0,rfDeliveryRub:120000,otherFixedExpensesRub:0}]}],
    'catalog-editorial/current.json':{revision:'fixture-1',entries:{}},
    'knowledge/encyclopedia/calculation-v1.json':{version:1,models:{},digest:digest({}),manifestDigest:'synthetic',createdAt:sourceObservedAt},
    'catalog/vehicle-encyclopedia-v2/manifest.json':{schemaVersion:2,workspace:'vehicle-encyclopedia-v2',productionConnected:false,
      collections:{brand:{records:1},model:{records:models.length},variant:{records:1}}},
    'catalog/vehicle-encyclopedia-v2/chunks/brands-0001.json':{schemaVersion:2,entityType:'brand',records:[{id:'fixture',canonicalName:'Fixture',aliases:[]}]},
    'catalog/vehicle-encyclopedia-v2/chunks/models-0001.json':{schemaVersion:2,entityType:'model',records:models},
    'catalog/vehicle-encyclopedia-v2/chunks/variants-0001.json':{schemaVersion:2,entityType:'variant',records:[variant]},
    'catalog/knowledge-core/manifest.json':{schemaVersion:1,status:'ready',runtimeContract:{power30Min:'never infer'},counts:{compiledCanonicalModels:0,compiledSourceVariants:0}},
    'catalog/knowledge-core/chunks/models-0001.json':{schemaVersion:1,entityType:'compiled_model',records:[]},
    'catalog/knowledge-core/chunks/variants-0001.json':{schemaVersion:1,entityType:'compiled_variant',records:[]},
    'catalog/power-reference/30-minute-power.json':[{id:'fixture-certified',make:'Fixture',model:'Electric',yearFrom:2021,yearTo:2023,
      powertrainKind:'electric',peakPowerKw:150,power30MinKw:40,utilizationPowerKw:40,sourceDocumentType:'OTTS',
      sourceDocumentId:'SYNTHETIC-FIXTURE',verifiedAt:sourceObservedAt,verifiedBy:'fixture'}],
    'catalog/power-knowledge/vehicles.json':[{id:'fixture-knowledge',make:'Fixture',model:'Reference',yearFrom:2021,yearTo:2023,
      engineCc:1498,fuel:'petrol',powertrainKind:'combustion',powerHp:120,powerKw:88.26,icePowerKw:88.26,
      confidence:'manufacturer',sourceIds:['synthetic-fixture'],verifiedAt:sourceObservedAt}],
  };
  for (const [name,value] of Object.entries(values)) {
    const filename = path.join(directory,'data',name); await fs.mkdir(path.dirname(filename),{recursive:true});
    await fs.writeFile(filename,JSON.stringify(value));
  }
  const receipt = {version:1,market:'europe',runId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',pricingAsOf:at,observedAt:at,
    rates:Object.fromEntries(Object.entries({EUR:95,USD:85,RUB:1}).map(([currency,cbrRate]) => [currency,
      {currency,cbrRate,nominal:1,effectiveRate:cbrRate,rateDate:'2026-11-24',rateSource:'cbr',fetchedAt:at}]))};
  const context = await sealEuropePricingContext({directory,runtimeRoot,runtimeSha,runtimeTree,sourceObservedAt,
    fxBatch:{receipt,receiptSha256:digest(receipt)}});
  const offers = [offer('91001','Core',{operational:{knowledgeIdentity:{sourceOfferId:'91001',proof:'source_variant_id',variantId:variant.id},
      semanticEvidence:{fuel:{status:'exact',source:'synthetic-fixture'},engineCc:{status:'exact',source:'synthetic-fixture'}}}}),
    offer('91002','Electric',{fuel:'electric',powertrainKind:'electric',engineCc:undefined,powerKw:150,powerHp:203.94}),
    offer('91003','Reference'),offer('91004','Unknown',{engineCc:undefined,sourcePrice:null})];
  return {directory,context,offers};
}

test('actual1d Europe path uses all three sealed enrichment sources with no provider, FX or storage writes', async t => {
  const f = await fixture(t), args = {directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256,offers:f.offers};
  const result = await runEuropePricingContextBatch(args);
  assert.equal(result.runtimeSha,runtimeSha); assert.equal(result.sourceObservedAt,sourceObservedAt); assert.equal(result.pricingAsOf,at);
  assert.equal(result.calculationPath,'calculateOfferWithRussiaCustoms');
  assert.deepEqual(result.enrichment,{knowledgeCoreRows:1,certifiedPowerRows:1,powerKnowledgeRows:1});
  assert.equal(result.networkAttempts,0); assert.equal(result.storageWrites,0); assert.equal(result.unsealedReads,0);
  assert.deepEqual(result.offers.map(row => row.id),f.offers.map(row => row.id));
  assert.equal(result.offers[0].operational.knowledgeCore.variantId,'fixture-core-variant');
  assert.ok(Number.isSafeInteger(result.offers[0].totalRub) && result.offers[0].totalRub > 0);
  assert.equal(result.offers[0].calculationSnapshot.customsInput.importedAt,at);
  assert.equal(result.offers[0].calculationSnapshot.currencyRate.effectiveRate,95);
  assert.equal(result.offers[0].calculationSnapshot.currencyRate.rateDate,'2026-11-24');
  assert.equal(result.offers[0].calculationSnapshot.breakdown.reduce((sum,line) => sum + line.amountRub,0),result.offers[0].totalRub);
  assert.equal(result.offers[1].operational.raw.certifiedPowerReference.id,'fixture-certified');
  assert.equal(result.offers[1].power30MinKw,40);
  assert.equal(result.offers[2].operational.raw.powerKnowledgeReference.id,'fixture-knowledge');
  assert.equal(result.offers[3].engineCc,undefined); assert.equal(result.offers[3].powerHp,undefined);
  assert.equal(result.offers[3].totalRub,null); assert.equal(result.offers[3].sourcePrice,null);
  for (const row of result.offers) assert.equal(row.updatedAt,sourceObservedAt);
  const again = await runEuropePricingContextBatch(args);
  assert.deepEqual(again.offers,result.offers,'the frozen context must reproduce the same complete calculation output in a fresh process');
});

test('a sealed input change, wrong receipt, foreign market, or stale delivered quote cannot escape the context boundary', async t => {
  const f = await fixture(t), args = {directory:f.directory,runtimeRoot,expectedReceiptSha256:f.context.receiptSha256};
  await assert.rejects(openEuropePricingContext({...args,expectedReceiptSha256:'f'.repeat(64)}),/europe_context_receipt_binding/);
  await assert.rejects(runEuropePricingContextBatch({...args,offers:[{...f.offers[0],market:'korea'}]}),/europe_context_offer_scope/);
  const result = await runEuropePricingContextBatch({...args,offers:[{...f.offers[3],totalRub:1234567,
    calculationStatus:'ready',calculationSnapshot:{totalRub:1234567},publicVisibleRub:1234567}]});
  assert.equal(result.offers[0].totalRub,null);
  assert.equal(result.offers[0].publicVisibleRub,undefined);
  await fs.writeFile(path.join(f.directory,'data/catalog/power-knowledge/vehicles.json'),'[]');
  await assert.rejects(openEuropePricingContext(args),/europe_context_inputs_changed/);
});
