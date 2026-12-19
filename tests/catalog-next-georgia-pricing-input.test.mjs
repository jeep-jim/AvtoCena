import test from 'node:test';
import assert from 'node:assert/strict';
import {georgiaManagementInput,changedGeorgiaFacts,georgiaQuoteConflicts} from '../scripts/catalog-next/georgia-pricing-input.mjs';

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

const nominal=token=>({semanticEvidence:{engineCc:{status:'ambiguous',value:null,
 source:'autopapa_listing_card_engine',rawValues:[token]}}});
const mazda={...original,id:'test-951653',sourceOfferId:'951653',make:'Mazda',model:'CX-5',year:2026,
 sourcePrice:34500,mileageKm:0,drive:'awd',fuel:'petrol',powertrainKind:'combustion',powerHp:156,
 transmission:'automatic',operational:nominal('2.0 l')};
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
 const car={...original,drive:'awd',transmission:'automatic',fuel:'petrol',operational:nominal('1,3 L')};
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
