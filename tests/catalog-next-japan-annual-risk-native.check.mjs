import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {measureJapanAnnualAdmissionRisk} from '../scripts/catalog-next/japan-drive-count-atomic-measure.mjs';
import {prepareDriveRulesRuntime} from '../scripts/catalog-next/japan-drive-rules-snapshot.mjs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const ROOT=fileURLToPath(new URL('../',import.meta.url));
const runtime=process.env.JAPAN_DRIVE_RULES_TEST_RUNTIME??path.join(ROOT,'.japan-drive-rules-runtime');
// This explicit pre-secret gate must run against the exact native checkout.
// There is no missing-runtime skip or substitute implementation.
await prepareDriveRulesRuntime(runtime);
globalThis.fetch=()=>{throw Error('offline_network_forbidden');};
const {ajesLot}=await import(pathToFileURL(path.join(runtime,'apps/web/lib/catalog/ajes-query.ts')).href);
const {applyAjesLotAdmission}=await import(pathToFileURL(path.join(runtime,'apps/web/lib/catalog/ajes-admission.ts')).href);
const checksum=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const index=models=>({version:1,digest:checksum(models),models});
const options={indexComplete:true,yearFrom:2008,yearTo:2027};
const fact=(values,changes={})=>({make:'deliberately foreign label',model:'not used for annual key',year:2020,
 modelId:'private-model',variantId:'private-variant',revision:'private-revision',trims:['base'],
 constraints:{chassisCode:'NZE161'},values,sources:{bodyType:{kind:'manufacturer',markets:['europe']},
 grossVehicleWeightKg:{kind:'manufacturer',markets:['europe']}},...changes});
const row={ID:'fixture',YEAR:2020,AUCTION_TYPE:2,STATUS:'Sold',FINISH:100,MARKA_NAME:'TOYOTA',MODEL_NAME:'COROLLA',
 GRADE:'BASE',PRIV:'4WD',KUZOV:'NZE161',IMAGES:'',TIME:'P',ENG_V:1500};
function native(i,patch={}){const lot=ajesLot({...row,...patch},'stats',false);if(!lot)return false;
 return Boolean(applyAjesLotAdmission(lot,{currency:'JPY',rateSource:'cbr',sourcePrice:100,effectiveRate:1},
  '2026-12-09T00:00:00.000Z',{calculationIndex:i,editorial:{revision:'empty',entries:{}}})?.drive==='awd');}
test('all ordinary annual buckets contribute regardless of fact labels or source market',()=>{
 const i=index({'toyota:corolla':[fact({grossVehicleWeightKg:4000})]});
 assert.equal(native(null),true);assert.equal(native(i),false);
 const r=measureJapanAnnualAdmissionRisk(i,options);assert.equal(r.massRiskKeys,1);assert.equal(r.bodyRiskKeys,0);
 assert.equal(r.massRiskFacts,1);assert.equal(r.finalMembershipComplete,false);
});
test('pickup can rescue a truck while neutral annual bodies cannot change default admission',()=>{
 const pickup=index({'toyota:truck':[fact({bodyType:'pickup'})]});
 assert.equal(native(null,{MODEL_NAME:'TRUCK'}),false);assert.equal(native(pickup,{MODEL_NAME:'TRUCK'}),true);
 assert.equal(measureJapanAnnualAdmissionRisk(pickup,options).bodyRiskKeys,1);
 for(const body of ['sedan','saloon','седан','hatchback','хэтчбек','wagon','estate','универсал','suv','crossover',
  'кроссовер','offroad','minivan','coupe','convertible','van']){
  const i=index({'toyota:corolla':[fact({bodyType:body})]});assert.equal(native(i),true);
  assert.equal(measureJapanAnnualAdmissionRisk(i,options).bodyRiskKeys,0);
 }
});
test('dangerous body values and unknown body spellings remain conservative risk',()=>{
 for(const body of ['bus','coach','truck','motorcycle','трактор','unknown-private-body']){
  const r=measureJapanAnnualAdmissionRisk(index({'toyota:corolla':[fact({bodyType:body})]}),options);
  assert.equal(r.bodyRiskKeys,1);assert.equal(r.riskSemantics,'conservative-superset');
 }
});
test('missing siblings never manufacture exact donor consensus',()=>{
 const i=index({'toyota:corolla':[fact({grossVehicleWeightKg:4000}),fact({})]});
 assert.equal(native(i),true);assert.equal(measureJapanAnnualAdmissionRisk(i,options).massRiskKeys,1);
});
test('Astra year zero, out-of-scope years and unreachable technical buckets stay separate',()=>{
 const r=measureJapanAnnualAdmissionRisk(index({
  '@astra-power30:toyota:corolla':[fact({grossVehicleWeightKg:4500},{year:0})],
  'toyota:corolla':[fact({grossVehicleWeightKg:4500},{year:2007}),fact({grossVehicleWeightKg:4500},{year:2028})],
  '@technical:only':[fact({grossVehicleWeightKg:4500})],
  'тойота:королла':[fact({grossVehicleWeightKg:4500})],
  ':':[fact({grossVehicleWeightKg:4500})],
 }),options);
 assert.equal(r.facts,6);assert.equal(r.outsideYearFacts,3);assert.equal(r.unreachableBucketFacts,1);
 assert.equal(r.outsideAsciiRiskKeys,1);assert.equal(r.massRiskKeys,1);
});
test('strict positive finite mass boundary and normalized missing values are preserved',()=>{
 const r=measureJapanAnnualAdmissionRisk(index({'toyota:corolla':[
  fact({grossVehicleWeightKg:3500}),fact({grossVehicleWeightKg:'3500.01'}),fact({grossVehicleWeightKg:'4e3'}),
  fact({grossVehicleWeightKg:'not-known'}),fact({bodyType:'UNKNOWN'}),fact({bodyType:0}),
 ]}),options);
 assert.equal(r.massRiskFacts,2);assert.equal(r.massRiskKeys,1);assert.equal(r.bodyRiskKeys,0);
});
test('output is fixed aggregate metadata without private keys, facts or patterns',()=>{
 const r=measureJapanAnnualAdmissionRisk(index({'privatemake:privatemodel':[fact({bodyType:'private-body',grossVehicleWeightKg:4500})]}),options);
 const serialized=JSON.stringify(r);assert.doesNotMatch(serialized,/privatemake|privatemodel|private-body|private-model|private-variant|private-revision|\"patterns\"|\"sql\"/);
 assert.equal(r.providerRequests,0);assert.equal(r.privateProjectionExported,false);assert.equal(r.vehicleCountEstablished,false);
 assert.match(r.canonicalSha256,/^[a-f0-9]{64}$/);assert(r.compressedBytes>4);assert(r.patternChars>0);
});
test('missing completeness or unsupported private value shapes refuse explicitly',()=>{
 const i=index({'toyota:corolla':[fact({})]});
 assert.throws(()=>measureJapanAnnualAdmissionRisk(i,{...options,indexComplete:false}));
 assert.throws(()=>measureJapanAnnualAdmissionRisk(index({'toyota:corolla':[fact({bodyType:{unreviewed:true}})]}),options));
 assert.throws(()=>measureJapanAnnualAdmissionRisk({...i,digest:'x'.repeat(64)},options));
});

test('native noninteger years are unreachable and irrelevant values remain uninspected',()=>{
 const ignored=[undefined,null,'2020',2020.5,0,2007,2028,1e30];
 const rows=ignored.map(year=>fact(undefined,{year}));
 const i=index({'toyota:corolla':rows});
 assert.equal(native(i),true);
 const r=measureJapanAnnualAdmissionRisk(i,options);
 assert.equal(r.facts,ignored.length);assert.equal(r.outsideYearFacts,ignored.length);
 assert.equal(r.bodyRiskKeys,0);assert.equal(r.massRiskKeys,0);
 const unreachable=index({'@technical:only':[fact(undefined)]});
 assert.equal(native(unreachable),true);
 assert.equal(measureJapanAnnualAdmissionRisk(unreachable,options).unreachableBucketFacts,1);
 assert.throws(()=>measureJapanAnnualAdmissionRisk(index({'toyota:corolla':[fact(undefined)]}),options));
});
