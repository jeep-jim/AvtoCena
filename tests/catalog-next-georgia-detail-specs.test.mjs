import test from 'node:test';
import assert from 'node:assert/strict';
import {supplementAutoPapaSpecs} from '../scripts/catalog-next/georgia-detail-specs.mjs';

const sourceId='autopapa_georgia_open',origin={observedAt:'2026-12-06T03:41:13.000Z',bodySha256:'b'.repeat(64)};
function section(values){
 return '<section class="box" aria-labelledby="h-specs"><h2 id="h-specs">Specifications</h2><div class="specs">'+
 Object.entries(values).map(([key,value])=>'<div><span class="k">'+key+'</span><span class="v">'+value+'</span></div>').join('')+
 '</div></section>';
}
const mazda={Year:'2026',Mileage:'0 K. km <i>· 0 Miles</i>','Engine Type':'petrol',Power:'156 hp','Engine Vol':'2.0 l','Drive ':'four-wheel drive'};
const offer={year:2026,sourceId,sourceOfferId:'951653',sourcePrice:34500,sourceCurrency:'USD',mileageKm:0,
 powertrainKind:'unknown',operational:{fuelDefaultBlocked:true,semanticEvidence:{}}};
test('CX-5 source section only, exact power, original retail price, no fabricated cubic centimetres',()=>{
 const row=supplementAutoPapaSpecs(offer,section(mazda)+'<p>220 hp $2000</p>',origin);
 assert.equal(row.powerHp,156);assert.equal(row.engineCc,undefined);assert.equal(row.drive,'awd');
 assert.equal(row.operational.semanticEvidence.powerHp.bodySha256,origin.bodySha256);
 assert.equal(row.fuel,'petrol');assert.equal(row.powertrainKind,'combustion');assert.equal(row.sourcePrice,34500);
 assert.equal(row.mileageKm,0);assert.equal(row.totalRub,undefined);assert.equal(offer.powerHp,undefined);
});
test('Trailblazer detail does not invent power or replace the source mileage',()=>{
 const source={...offer,year:2022,sourceOfferId:'900410',sourcePrice:16500,mileageKm:20800};
 const {Power,...chevy}=mazda;
 const row=supplementAutoPapaSpecs(source,section({...chevy,Year:'2022',Mileage:'20 800 K. km <i>· 13 000 Miles</i>','Engine Vol':'1.3 l'}),origin);
 assert.equal(row.drive,'awd');assert.equal(row.fuel,'petrol');assert.equal(row.mileageKm,20800);
 assert.equal(row.powerHp,undefined);assert.equal(row.engineCc,undefined);assert.equal(row.sourcePrice,16500);
});
test('conflicts, duplicate sections and hidden or foreign content cannot fill specs',()=>{
 for(const change of [{mileageKm:4000},{year:2025},{engineCc:1499},{fuel:'diesel'},{powerHp:157},{drive:'fwd'},{powerKw:80},
   {operational:{semanticEvidence:{drive:{status:'conflict'}}}}]){
  const current={...offer,...change};assert.equal(supplementAutoPapaSpecs(current,section(mazda),origin),current);
 }
 const html=section(mazda);
 for(const invalid of [html+html,'<!--'+html+'-->','<script>'+html+'</script>',section({...mazda,Power:'156 hp / 200 hp'}),
   section({...mazda,Drive:'front-wheel drive'}),section({...mazda,'Engine Type':'hybrid'})])
  assert.equal(supplementAutoPapaSpecs(offer,invalid,origin),offer);
});

test('saved transmission and nominal litres constrain matching without overwriting fresh fields',()=>{
 const html=section({...mazda,Transmission:'automatic'});
 const next=supplementAutoPapaSpecs(offer,html,origin);
 assert.equal(next.transmission,'automatic');
 assert.equal(next.engineCc,undefined);
 assert.deepEqual(next.operational.semanticEvidence.engineCc,{status:'ambiguous',value:null,rawValues:['2.0 l'],
  source:'autopapa_listing_card_engine',...origin});
 for(const change of [{transmission:'manual'},{sourceId:'myauto_georgia_list'}]){
  const row={...offer,...change};assert.equal(supplementAutoPapaSpecs(row,html,origin),row);
 }
 const exact={...offer,engineCc:1998};
 assert.equal(supplementAutoPapaSpecs(exact,html,origin).engineCc,1998);
});
