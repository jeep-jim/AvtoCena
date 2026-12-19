import test from 'node:test';
import assert from 'node:assert/strict';
import {georgiaDisplayVolume,georgiaManagementInput,georgiaScenarioAllowed,changedGeorgiaFacts,georgiaQuoteConflicts} from '../scripts/catalog-next/georgia-pricing-input.mjs';

const original={id:'test-900410',market:'georgia',sourceId:'autopapa_georgia_open',sourceOfferId:'900410',
 updatedAt:'2026-12-06T03:38:53.000Z',make:'Chevrolet',model:'Trailblazer',year:2022,sourcePrice:16500,
 sourceCurrency:'USD',mileageKm:20800};
const knowledge={revision:'fixture',parameters:{drive:'awd'}};
test('Georgia management quote keeps enriched inputs but no previous calculation',()=>{
 const enriched={...original,fuel:'petrol',transmission:'automatic',drive:'awd',
   operational:{managementKnowledge:knowledge,encyclopediaCalculation:{indexDigest:'fixture'}},
   totalRub:999,deliveredCalculationPreview:{totalRub:999},calculationSnapshot:{city:'fixture'}};
 const detail=georgiaManagementInput(original,enriched);
 assert.equal(detail.fuel,'petrol');assert.equal(detail.transmission,'automatic');assert.equal(detail.drive,'awd');
 assert.deepEqual(detail.operational,enriched.operational);assert.equal(detail.sourcePrice,16500);
 assert.equal(detail.mileageKm,20800);assert.equal(detail.totalRub,null);
 assert.equal(detail.calculationSnapshot,undefined);assert.equal(detail.deliveredCalculationPreview,undefined);
 assert.equal(enriched.totalRub,999);assert.equal(original.fuel,undefined);
 assert.equal(detail.powerHp,undefined);assert.equal(detail.engineCc,undefined);
});
test('verified values survive on both providers and cannot cross offer or generation boundaries',()=>{
 for(const sourceId of ['autopapa_georgia_open','myauto_georgia_list']){
  const base={...original,sourceId,sourceOfferId:'fixture',model:'Fixture'};
  const offer={...base,operational:{managementKnowledge:knowledge},engineCc:1501,powerHp:105};
  const detail=georgiaManagementInput(base,offer);
  assert.equal(detail.engineCc,1501);assert.equal(detail.powerHp,105);
  for(const key of ['updatedAt','market','id','sourceId','sourceOfferId'])
    assert.throws(()=>georgiaManagementInput(base,{...offer,[key]:'different'}),/calculation_identity/);
 }
});

const nominal={...original,fuel:'petrol',powertrainKind:'combustion',drive:'awd',transmission:'automatic',
 operational:{semanticEvidence:{engineCc:{status:'ambiguous',source:'autopapa_listing_card_engine',rawValues:['1.3 l']}}}};
test('900410: nominal displacement and model memory do not prove cc or power',()=>{
 const draft={year:2022,fuel:'petrol',powertrainKind:'combustion',engineCc:1300,powerHp:155};
 assert.equal(georgiaScenarioAllowed(nominal,nominal,draft),false);
 assert.equal(georgiaScenarioAllowed(nominal,nominal,{engineCc:1300}),false);
 assert.equal(georgiaScenarioAllowed(nominal,nominal,{powerHp:155}),false);
});
test('951653: reject the whole scenario before a 150 hp overlay can replace 156 hp',()=>{
 const mazda={...nominal,sourceOfferId:'951653',year:2026,mileageKm:0,sourcePrice:34500,powerHp:156};
 assert.equal(georgiaScenarioAllowed(mazda,mazda,{powerHp:150,powerKw:110.3248125}),false);
 assert.equal(georgiaScenarioAllowed(mazda,mazda,{powerHp:156,powerKw:110.3248125}),false);
 assert.equal(georgiaScenarioAllowed(mazda,mazda,{powerHp:undefined}),false);
 assert.equal(georgiaScenarioAllowed(mazda,mazda,{mileageKm:1}),false);
});
test('both providers: preserve explicit kW, verified enrichment, identity and currency',()=>{
 for(const sourceId of ['autopapa_georgia_open','myauto_georgia_list']){
  const fact={...nominal,sourceId,powerHp:160,engineCc:1998};
  const draft={year:2022,powerHp:160,powerKw:160*0.73549875,engineCc:1998,fuel:'petrol',powertrainKind:'combustion'};
  assert.ok(georgiaScenarioAllowed(fact,{...fact},draft,{sourcePrice:16500,currency:'USD'}));
  const explicit={...fact,powerKw:118};
  assert.equal(georgiaScenarioAllowed(explicit,explicit,draft),false);
  assert.ok(georgiaScenarioAllowed(explicit,explicit,{...draft,powerKw:118}));
  for(const change of [{engineCc:2000},{drive:'fwd'},{transmission:'manual'},{fuel:'diesel'},{year:2021},{sourcePrice:16000}])
   assert.equal(georgiaScenarioAllowed(fact,fact,{...draft,...change}),false);
  for(const rate of [{sourcePrice:16501,currency:'USD'},{sourcePrice:16500,currency:'EUR'}])
   assert.equal(georgiaScenarioAllowed(fact,fact,draft,rate),false);
  for(const change of [{id:'other'},{fuel:undefined},{powerHp:undefined},{fuel:'hybrid'}])
   assert.equal(georgiaScenarioAllowed(fact,{...fact,...change},draft),false);
 }
});

const nominalToken=token=>({semanticEvidence:{engineCc:{status:'ambiguous',value:null,
 source:'autopapa_listing_card_engine',rawValues:[token]}}});
const mazda={...original,id:'test-951653',sourceOfferId:'951653',make:'Mazda',model:'CX-5',year:2026,
 sourcePrice:34500,mileageKm:0,drive:'awd',fuel:'petrol',powertrainKind:'combustion',powerHp:156,
 transmission:'automatic',operational:nominalToken('2.0 l')};
test('951653 cannot silently become 150 hp in the draft, learned values or effective preview',()=>{
 const wrong={powerHp:150,powerKw:110.3248125,engineCc:2000};
 for(const [card,parameters] of [[mazda,wrong],[{...mazda,...wrong},{}],[{...mazda,...wrong},wrong]]){
  const errors=georgiaQuoteConflicts(mazda,mazda,card,parameters);
  assert.ok(errors.includes('powerHp'));assert.ok(errors.includes('engineCc'));
 }
 assert.deepEqual(changedGeorgiaFacts(mazda,{...mazda,powerHp:undefined}),['powerHp']);
 assert.equal(mazda.powerHp,156);
});
test('900410 nominal 1.3 l does not certify 1300 cc. Independent displacement must also match the label',()=>{
 const car={...original,drive:'awd',transmission:'automatic',fuel:'petrol',operational:nominalToken('1,3 L')};
 const estimate={engineCc:1300,powerHp:155,powerKw:114.00230625};
 assert.deepEqual(georgiaQuoteConflicts(car,car,{...car,...estimate},estimate),['engineCc']);
 for(const engineCc of [1297,1500]){
  const enriched={...car,engineCc,operational:{...car.operational,encyclopediaCalculation:{
   filledFields:['engineCc'],values:{engineCc}}}};
  assert.deepEqual(georgiaQuoteConflicts(car,enriched,enriched,{engineCc}),engineCc===1297?[]:['engineCc']);
 }
});
test('no reset of zero mileage, price, exact mechanical fields or public safety rejections',()=>{
 for(const sourceId of ['autopapa_georgia_open','myauto_georgia_list']){
  const car={...mazda,sourceId,engineCc:1998,operational:{}};
  for(const [key,value] of Object.entries({mileageKm:1,year:2025,sourceCurrency:'EUR',sourcePrice:30000,
   drive:'fwd',engineCc:2000,fuel:'diesel',transmission:'manual',powerHp:undefined})){
   assert.ok(georgiaQuoteConflicts(car,car,car,{[key]:value}).includes(key));
   assert.ok(georgiaQuoteConflicts(car,car,{...car,[key]:value}).includes(key));
  }
  assert.deepEqual(georgiaQuoteConflicts(car,car,car,{}, {currency:'USD',sourcePrice:33000}),['sourcePrice']);
  assert.deepEqual(georgiaQuoteConflicts(car,car,car,{}, {currency:'EUR',sourcePrice:34500}),['sourceCurrency']);
  assert.deepEqual(georgiaQuoteConflicts(car,car,car,{powerKw:115}),[]);
  assert.deepEqual(georgiaQuoteConflicts(car,car,car,{powerKw:110.3248125}),['powerUnits']);
  const blocked={...car,powerHp:undefined,fuel:undefined,operational:{powerSanity:{rejected:true},fuelDefaultBlocked:true}};
  const issues=georgiaQuoteConflicts(car,blocked,car,car);
  assert.ok(issues.includes('fuelSafety'));assert.ok(issues.includes('powerSafety'));
 }
});

test('a draft cannot disagree with a saved preview even when source power is missing',()=>{
 const car={...original,fuel:'petrol'};
 assert.deepEqual(georgiaQuoteConflicts(car,car,{...car,powerHp:155},{powerHp:150}),['powerHp']);
 const noPrice={...car,sourcePrice:null};
 assert.deepEqual(georgiaQuoteConflicts(noPrice,noPrice,{...car},{sourcePrice:16500}),['sourcePrice']);
});

test('900410 keeps only the advertised litres for display without manufacturing a customs input',()=>{
 const row={...original,operational:nominalToken('1,3 L')};
 const before=JSON.stringify(row);
 assert.equal(georgiaDisplayVolume(row,row),'1.3');
 assert.equal(JSON.stringify(row),before);
 assert.equal(row.engineCc,undefined);
 for(const patch of [{id:'wrong'},{sourceId:'myauto_georgia_list'},{year:2023},{engineCc:1297},{fuel:'electric'}])
  assert.equal(georgiaDisplayVolume(row,{...row,...patch}),undefined);
 for(const values of [['1.3 l','1.4 l'],['0 l'],['1.3 l 1300'],['1.3 l<script>'],['1.3 l',null],[]]){
  const next=structuredClone(row);
  next.operational.semanticEvidence.engineCc.rawValues=values;
  assert.equal(georgiaDisplayVolume(next,next),undefined);
 }
 const conflict=structuredClone(row);
 conflict.operational.semanticEvidence.engineCc.status='conflict';
 assert.equal(georgiaDisplayVolume(conflict,conflict),undefined);
});
