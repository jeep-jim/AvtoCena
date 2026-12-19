import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAutoPapaSavedPage,autoPapaSourceUrl} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {MYAUTO_ENUM_EVIDENCE} from '../scripts/catalog-next/georgia-myauto-enums.mjs';
import {myAutoSourceUrl,parseMyAutoSavedPage} from '../scripts/catalog-next/georgia-myauto-json.mjs';
import {normalizeGeorgiaSavedRow} from '../scripts/catalog-next/georgia-normalized-source-v2.mjs';
import {georgiaSourceLabels,georgiaDeclaredFuel,georgiaQuoteConflicts} from '../scripts/catalog-next/georgia-pricing-input.mjs';

function myAuto(fuel_type_id,app_data_version=MYAUTO_ENUM_EVIDENCE.listingAppDataVersion){
 const payload={statusCode:1,statusMessage:'statusSuccess',versioning:{app_data_version},
  data:{meta:{total:1,per_page:1,current_page:1,last_page:1},items:[{car_id:123456,prod_year:2022,
   man_name:'Toyota',model_name:'Camry',price_usd:16500,car_run_km:0,engine_volume:2.5,
   fuel_type_id,for_rent:false,vehicle_type:0}]}};
 return parseMyAutoSavedPage(Buffer.from(JSON.stringify(payload)),myAutoSourceUrl(1)).items[0];
}
const autoPapa=extra=>parseAutoPapaSavedPage(Buffer.from(autoPapaHtml({last:1,rows:[
 {id:'123456',year:2022,price:16500,extra}
]})),autoPapaSourceUrl(1)).items[0];
const normalize=raw=>normalizeGeorgiaSavedRow(raw,'2026-12-19T06:03:54.634Z').offer;
test('plug-in label is retained while the calculator gets its supported hybrid category',()=>{
 for(const raw of [autoPapa('2.5 l plug-in hybrid'),myAuto(10)]){
  const before=JSON.stringify(raw),offer=normalize(raw),proof=offer.operational.semanticEvidence.fuel;
  assert.equal(offer.fuel,'hybrid');
  assert.equal(offer.powertrainKind,'other_hybrid');
  assert.equal(proof.sourceLabel,raw.facts.fuel.value);
  assert.deepEqual(proof.rawValues,raw.facts.fuel.rawValues);
  assert.equal(proof.value,offer.fuel);
  assert.equal(offer.power30MinKw,undefined);assert.equal(offer.powerHp,undefined);
  assert.equal(offer.engineCc,undefined);assert.equal(offer.totalRub,null);
  assert.ok(!georgiaQuoteConflicts(offer,offer,offer).includes('fuel'));
  assert.equal(JSON.stringify(raw),before);
 }
});
test('observed MyAuto fuel dictionary is bound to its own version, not a fallback',()=>{
 for(const [id,expected] of [[2,'petrol'],[3,'diesel'],[7,'electric'],[11,'hybrid'],[9,'lpg'],[8,'cng']]){
  const raw=myAuto(id),row=normalize(raw);
  assert.equal(row.fuel,expected);assert.equal(row.operational.semanticEvidence.fuel.sourceLabel,raw.facts.fuel.value);
  assert.equal(row.mileageKm,0);assert.equal(row.sourcePrice,16500);
 }
 for(const raw of [myAuto(2,'another'),myAuto(999)]){
  const row=normalize(raw);
  assert.equal(row.fuel,undefined);assert.equal(row.operational.fuelDefaultBlocked,true);
 }
});
test('no reduction of dual-fuel listings to a guessed single fuel and no inferred hydrogen powertrain',()=>{
 for(const raw of [myAuto(5),myAuto(12),autoPapa('2.5 l petrol/gas')]){
  const row=normalize(raw);
  assert.equal(row.fuel,raw.facts.fuel.value);
  assert.equal(row.totalRub,null);
 }
});

test('blocked fuel preserves a provider-bound declaration without a guessed calculator value',()=>{
 for(const [raw,label] of [[myAuto(5),'petrol_gas'],[myAuto(12),'hydrogen'],[autoPapa('2.5 l petrol/gas'),'petrol_gas']]){
  const row=normalize(raw),before=structuredClone(row);
  const blocked={...row,fuel:undefined,powertrainKind:undefined,operational:{...row.operational,fuelDefaultBlocked:true}};
  assert.equal(georgiaDeclaredFuel(row,blocked),label);
  assert.deepEqual(row,before);assert.equal(blocked.fuel,undefined);assert.equal(blocked.powertrainKind,undefined);
  assert.ok(georgiaQuoteConflicts(row,blocked,blocked).includes('fuel'));
  for(const patch of [{id:'other'},{sourceOfferId:'other'},{updatedAt:null},{fuel:'petrol'},{operational:{}}])
   assert.equal(georgiaDeclaredFuel(row,{...blocked,...patch}),undefined);
  for(const patch of [{status:'conflict'},{value:'diesel'},{rawValues:[]},{rawValues:['<script>']},
    {rawValues:['fuel_type_id=5;appdata_sha256='+'0'.repeat(64)]}]){
   const other=structuredClone(row);Object.assign(other.operational.semanticEvidence.fuel,patch);
   assert.equal(georgiaDeclaredFuel(other,blocked),undefined);
  }
 }
 const unknown=normalize(myAuto(5,'unverified'));
 assert.equal(georgiaDeclaredFuel(unknown,unknown),undefined);
});

test('only freshly derived display labels survive reuse of a card',()=>{
 const original=normalize(autoPapa('2.5 l petrol/gas'));
 const card={...original,fuel:undefined,operational:{...original.operational,fuelDefaultBlocked:true},
  sourceEngineLitres:'8.5',sourceFuelDeclaration:'hydrogen'};
 const annotated=georgiaSourceLabels(original,card);
 assert.equal(annotated.sourceFuelDeclaration,'petrol_gas');
 assert.equal(annotated.sourceEngineLitres,'2.5');
 const rebound=georgiaSourceLabels(original,{...card,id:'other'});
 assert.equal(rebound.sourceEngineLitres,undefined);assert.equal(rebound.sourceFuelDeclaration,undefined);
 assert.equal(annotated.fuel,undefined);assert.equal(annotated.engineCc,undefined);
 assert.equal(annotated.totalRub,null);assert.equal(annotated.sourcePrice,16500);
});
