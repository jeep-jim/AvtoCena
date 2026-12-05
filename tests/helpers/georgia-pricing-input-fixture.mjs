import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {georgiaRuntimeObjectLimit} from '../../scripts/catalog-next/georgia-runtime-context.mjs';

export const georgiaInputAt='2026-12-05T18:00:00.000Z',georgiaSourceAt='2026-12-05T17:00:00.000Z';
export const georgiaTestRuntimeSha='1d5bb7455c162a65bf06e1b20f392122badfad66';
export const georgiaTestRuntimeTree='7cd6380a11f4daf812974b06b44cc3aa0cb81248';
export const hash=value=>createHash('sha256').update(value).digest('hex'),json=value=>Buffer.from(JSON.stringify(value));
const blobHash=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const order=value=>Array.isArray(value)?value.map(order):value!==null&&typeof value==='object'
 ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,order(value[key])])):value;
export const georgiaTestSources=['autopapa_georgia_open','myauto_georgia_list'];
export const sourceId=(source,n)=>hash(source+':'+n).slice(0,24);
const filesystem=key=>/^catalog\/(?:vehicle-encyclopedia-v2|knowledge-core|vehicle-knowledge)\//.test(key);
const seeds=['catalog/power-reference/30-minute-power.json','catalog/power-knowledge/vehicles.json'];
export const georgiaTestEncyclopedia={bindingReleaseSha:'a'.repeat(40),expectedIndexDigest:hash('{}')};
export const georgiaManualVersion='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
export function syntheticGeorgiaOffer(source=georgiaTestSources[0],n='70001',fields={}){
 return {id:sourceId(source,n),market:'georgia',sourceId:source,sourceOfferId:n,offerType:'fixed',status:'active',make:'Toyota',model:'Camry',
  year:2020,sourcePrice:10000.25,sourceCurrency:'USD',fuel:'petrol',engineCc:1598,powerHp:122,images:[],updatedAt:georgiaSourceAt,...fields};
}
export function syntheticGeorgiaFx(){
 const rates=Object.fromEntries(Object.entries({USD:[90.01,1],EUR:[95.23,1],GEL:[32,1],RUB:[1,1]}).map(([currency,[cbrRate,nominal]])=>
  [currency,{currency,cbrRate,nominal,effectiveRate:cbrRate/nominal,rateDate:'2026-12-05',rateSource:'cbr',fetchedAt:georgiaInputAt}]));
 const receipt={version:1,market:'georgia',runId:georgiaManualVersion,pricingAsOf:georgiaInputAt,observedAt:georgiaInputAt,rates};
 return {receipt,receiptSha256:hash(json(receipt))};
}
export const syntheticCbrXml='<?xml version="1.0" encoding="UTF-8"?><ValCurs Date="05.12.2026">'
 +'<Valute><CharCode>USD</CharCode><Nominal>1</Nominal><Value>90,01</Value></Valute>'
 +'<Valute><CharCode>EUR</CharCode><Nominal>1</Nominal><Value>95,23</Value></Valute>'
 +'<Valute><CharCode>GEL</CharCode><Nominal>10</Nominal><Value>320,01</Value></Valute></ValCurs>';

/** Deliberately synthetic fixtures. Production capture must use accepted Git
 * inventory and actual readObject observations; this helper never uses network. */
export async function georgiaInputFixture(t,{offers=[syntheticGeorgiaOffer(),syntheticGeorgiaOffer(georgiaTestSources[1],'80001')],
 values:changes={},includeManual=true,seedValues:seedChanges={}}={}){
 const parent=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-materializer-'));t.after(()=>fs.rm(parent,{recursive:true,force:true}));
 const directory=path.join(parent,'context'),first=offers[0],id=first?.id,version=georgiaManualVersion;
 const donor={offerId:'legacy-georgia-donor',key:'toyota:camry',year:2020,version,values:{vehicleCategory:'N1',grossVehicleWeightKg:'unknown'}};
 const chunks=Object.fromEntries(georgiaTestSources.map(source=>['catalog/internal/offers/'+source+'/saved-generation-0001.json',offers.filter(row=>row.sourceId===source)]));
 const market={id:'georgia',versions:[{id:'fixture-georgia',version:1,status:'active',active:true,effectiveFrom:'2020-01-01T00:00:00.000Z',
  currency:'USD',serviceBundleVersion:1,securityDepositRub:160000,topAvtoCommissionRub:90000,logisticsRub:130000,
  brokerRub:35000,svhRub:35000,laboratoryRub:50000,sbktsRub:0,eptsRub:0,rfDeliveryRub:120000,otherFixedExpensesRub:0,
  percentExpenses:[{id:'synthetic-percent',title:'Synthetic percent',percent:1.5}],exchangeRateReservePercent:2,bankTransferPercent:1}]};
 const values={
  'catalog/internal/manifest.json':{generationId:'saved-generation',updatedAt:'2026-12-01T00:00:00.000Z',sources:Object.fromEntries(
   georgiaTestSources.map(source=>[source,{count:offers.filter(row=>row.sourceId===source).length,
    chunks:['catalog/internal/offers/'+source+'/saved-generation-0001.json'],updatedAt:'2026-12-01T00:00:00.000Z'}]))},...chunks,
  'markets/markets.json':[market,{id:'japan',versions:[{private:'not-georgia'}]}],
  'catalog-editorial/current.json':{revision:'fixture-editorial',entries:{foreign:{market:'japan',private:'not-georgia'}}},
  'offer-calculation-previews/current.json':{version:1,entries:includeManual&&first?{[id]:{market:'georgia',sourceId:first.sourceId,sourceOfferId:first.sourceOfferId}}:{}},
  ...(includeManual&&first?{['offer-calculations/'+hash(id)+'.json']:{offerId:id,identity:hash(json([id,'georgia',first.sourceId,first.sourceOfferId])),
   version,savedAt:'2026-12-01T00:00:00.000Z',draft:{year:'2020',fuel:'petrol',engineCc:'1598',powerHp:'130',currency:'GEL',deliveryCity:''}}}:{}),
  'knowledge/management-vehicle-parameters/v1/current.json':{version:1,revision:'fixture-management',models:includeManual?{'toyota:camry':{[donor.offerId]:donor}}:{}},
  ['knowledge/encyclopedia/calculation-releases/'+georgiaTestEncyclopedia.bindingReleaseSha+'.json']:{version:1,release:georgiaTestEncyclopedia.bindingReleaseSha,
   digest:georgiaTestEncyclopedia.expectedIndexDigest,key:'knowledge/encyclopedia/calculation-indexes/'+georgiaTestEncyclopedia.expectedIndexDigest+'.json'},
  ['knowledge/encyclopedia/calculation-indexes/'+georgiaTestEncyclopedia.expectedIndexDigest+'.json']:{version:1,models:{},digest:georgiaTestEncyclopedia.expectedIndexDigest},
  'catalog/vehicle-encyclopedia-v2/manifest.json':{schemaVersion:2,workspace:'vehicle-encyclopedia-v2',collections:{brand:{chunks:1,records:0},model:{chunks:1,records:0},variant:{chunks:1,records:0}}},
  'catalog/vehicle-encyclopedia-v2/chunks/brands-0001.json':{schemaVersion:2,entityType:'brand',records:[]},
  'catalog/vehicle-encyclopedia-v2/chunks/models-0001.json':{schemaVersion:2,entityType:'model',records:[]},
  'catalog/vehicle-encyclopedia-v2/chunks/variants-0001.json':{schemaVersion:2,entityType:'variant',records:[]},
  'catalog/knowledge-core/manifest.json':{schemaVersion:1,status:'ready',runtimeContract:{power30Min:'synthetic-saved-contract'},
   counts:{compiledCanonicalModels:0,compiledSourceVariants:0},files:{models:['chunks/models-0001.json'],variants:['chunks/variants-0001.json']}},
  'catalog/knowledge-core/chunks/models-0001.json':{schemaVersion:1,entityType:'compiled_model',records:[]},
  'catalog/knowledge-core/chunks/variants-0001.json':{schemaVersion:1,entityType:'compiled_variant',records:[]},
  'catalog/vehicle-knowledge/models.json':[{id:'synthetic-camry',make:'Toyota',model:'Camry',aliases:'Camry XV',makeAliases:'Тойота'}],
  'catalog/vehicle-knowledge/variants.json':[],'catalog/vehicle-knowledge/v2-bridge-models.json':[],
  'catalog/vehicle-knowledge/v2-bridge-variants.json':[],
  'catalog/power-reference/30-minute-power.json':[],'catalog/power-knowledge/vehicles.json':[],...changes,
 };
 const seedValues=Object.fromEntries(seeds.map(key=>[key,structuredClone(seedChanges[key]??values[key]??[])]));
 const calls=[],bundledCalls=[],counts=new Map();let hook;
 const bundled={runtimeSha:georgiaTestRuntimeSha,runtimeTree:georgiaTestRuntimeTree,
  keys:[...Object.keys(values).filter(key=>filesystem(key)&&values[key]!==undefined),...seeds].sort(),async verify(){},
  async inventory(){
   const files=this.keys.map(key=>{const body=json(filesystem(key)?values[key]:seedValues[key]);
    return {path:'data/'+key,gitBlobSha1:blobHash(body),bytes:body.length,sha256:hash(body)};});
   const receipt={version:1,kind:'georgia-bundled-knowledge-v1',runtimeSha:this.runtimeSha,runtimeTree:this.runtimeTree,files};
   return {receipt,receiptSha256:hash(json(order(receipt)))};
  },async read({key,maxBytes}){
   assert.equal(maxBytes,georgiaRuntimeObjectLimit(key));bundledCalls.push(key);
   const value=filesystem(key)?values[key]:seedValues[key];if(value===undefined)throw Error('synthetic_bundled_missing');
   const body=json(value);return {body,provenance:{source:'accepted-runtime-git',runtimeSha:this.runtimeSha,runtimeTree:this.runtimeTree,
    path:'data/'+key,gitBlobSha1:blobHash(body),bytes:body.length,sha256:hash(body)}};
  }};
 const readObject=async input=>{
  calls.push(input);assert.equal(input.maxBytes,georgiaRuntimeObjectLimit(input.key));assert.equal(filesystem(input.key),false);
  const tag=input.method+':'+input.key,n=(counts.get(tag)??0)+1;counts.set(tag,n);
  let value=values[input.key];if(hook)value=hook({...input,n,value});if(value instanceof Error)throw value;if(value===undefined)return null;
  const body=json(value),meta={etag:'"'+hash(body)+'"',bytes:body.length,encoding:'identity'};
  return input.method==='HEAD'?meta:{...meta,body};
 };
 const snapshot={version:1,updatedAt:georgiaSourceAt,sourceCount:offers.length,items:offers};
 const sourceDescriptor={version:1,kind:'georgia-generation-source-v1',market:'georgia',sourceCount:offers.length,
  sourceObservedAt:georgiaSourceAt,sourceCollectionSha:'9'.repeat(64),captureComplete:true,marketCoverageComplete:false};
 return {parent,directory,values,offers,snapshot,sourceDescriptor,bundled,calls,bundledCalls,readObject,donor,
  start:{outputDirectory:directory,readObject,bundled,encyclopedia:georgiaTestEncyclopedia,sourceOfferIds:offers.map(row=>row.id),now:()=>georgiaInputAt},
  finish:{verifiedNormalizedSnapshot:snapshot,modelYears:[{key:'toyota:camry',year:2020}],fxBatch:syntheticGeorgiaFx(),
   semanticModels:[{id:'synthetic-camry',make:'Toyota',model:'Camry',aliases:['Camry XV'],makeAliases:['Тойота']}],sourceDescriptor},
  setHook:value=>{hook=value;}};
}
