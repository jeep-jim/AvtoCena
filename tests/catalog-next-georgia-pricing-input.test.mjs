import test from 'node:test';
import assert from 'node:assert/strict';
import {georgiaManagementInput,georgiaSavedScenarioCompatible} from '../scripts/catalog-next/georgia-pricing-input.mjs';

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

test('saved Georgia scenario is rejected when verified source fields changed',()=>{
 const offer={...original,engineCc:1332,powerHp:156,fuel:'petrol',drive:'awd',bodyType:'suv',transmission:'automatic'};
 const exact={year:2022,engineCc:1332,powerHp:156,fuel:'PETROL',drive:'AWD',bodyType:'SUV',transmission:'AUTOMATIC',deliveryCity:''};
 assert.equal(georgiaSavedScenarioCompatible(offer,exact),true);
 for(const [field,value] of [['powerHp',180],['engineCc',1500],['drive','fwd'],['bodyType','offroad'],['transmission','manual'],['year',2021]]){
  assert.equal(georgiaSavedScenarioCompatible(offer,{...exact,[field]:value}),false,field);
 }
 assert.equal(georgiaSavedScenarioCompatible(offer,{year:2022,powerHp:156,fuel:'petrol'}),true,
  'missing optional display parameters do not override the verified offer');
 assert.equal(georgiaSavedScenarioCompatible(null,exact),false);
 assert.equal(georgiaSavedScenarioCompatible(offer,null),false);
});
