import test from 'node:test';
import assert from 'node:assert/strict';
import {applyEncyclopediaCalculation,compileModelFacts,checksum,modelKey,type CalculationIndex} from '../apps/web/lib/encyclopedia/calculation-index';

const trim='40 TDI S tronic';
const variant={id:'v1',year:2023,trim,status:'observed',markets:['europe'],fuel:'diesel',powertrainKind:'combustion',
 engineCc:1968,powerHp:204,powerKw:150,transmission:'dct',drive:'fwd',sourcePrice:44,sourceCurrency:'GBP',totalRub:1000000,mileageKm:1000};
function index(variants:any[]):CalculationIndex{
 const models={[modelKey('Audi','A6')]:compileModelFacts({id:'model',make:'Audi',model:'A6',revision:'r1',variants})};
 return {version:1,digest:checksum(models),createdAt:'2026-10-22',manifestDigest:'x',models};
}
const original={make:'Audi',model:'A6',year:2023,trim,market:'georgia',sourceId:'autopapa_georgia_open',sourceOfferId:'1',
 id:'1',fuel:'diesel',transmission:'dct',drive:'fwd',sourcePrice:16500,sourceCurrency:'USD',totalRub:null,mileageKm:20800,operational:{}};
const inputs=[['georgia','autopapa_georgia_open'],['georgia','myauto_georgia_list'],['korea','ajes_korea_feed'],
 ['china','che168_feed'],['uae','dubicars_feed'],['europe','mobile_de_open'],['japan','ajes_japan_feed'],['japan','akebono_green_japan_open']];
for(const [market,sourceId] of inputs)test(sourceId+' rejects conflicting units before supplementing another field',()=>{
 const row={...original,market,sourceId};
 for(const [source,donor] of [
  [{powerHp:204},{powerHp:undefined,powerKw:110}],
  [{powerKw:110},{powerKw:undefined,powerHp:204}],
  [{},{powerHp:204,powerKw:110}],
  [{powerHp:204,powerKw:110},{powerKw:undefined,powerHp:204}],
  [{drive:'awd'},{}],[{engineCc:2448},{}]
 ]){
  const input:any={...row,...source},copy=structuredClone(input);
  const result=applyEncyclopediaCalculation(input,index([{...variant,...donor}]));
  assert.deepEqual(input,copy);
  for(const key of ['engineCc','powerHp','powerKw','drive','sourcePrice','sourceCurrency','totalRub','mileageKm'])
   assert.equal(result[key],copy[key],key);
 }
 const valid:any=applyEncyclopediaCalculation({...row,powerHp:204},index([{...variant,powerHp:undefined}]));
 assert.deepEqual([valid.powerHp,valid.powerKw,valid.engineCc,valid.sourcePrice,valid.sourceCurrency,valid.totalRub,valid.mileageKm],
  [204,150,1968,16500,'USD',null,20800]);
});
test('an AutoPapa nominal volume can veto a mismatched donor but cannot supply exact cc',()=>{
 const withLitres=(label:string)=>({...original,operational:{semanticEvidence:{engineCc:{
  source:'autopapa_listing_card_engine',status:'ambiguous',value:null,rawValues:[label]}}}});
 const wrong:any=applyEncyclopediaCalculation(withLitres('1.3 l'),index([variant]));
 assert.equal(wrong.powerHp,undefined);assert.equal(wrong.powerKw,undefined);assert.equal(wrong.engineCc,undefined);
 const nominal:any=applyEncyclopediaCalculation(withLitres('2,0 l'),index([variant]));
 assert.equal(nominal.engineCc,undefined);assert.equal(nominal.powerHp,204);
});
test('a rounding tolerance for matching is not exact power consensus between distinct variants',()=>{
 const variants=[variant,{...variant,id:'v2',powerHp:205,powerKw:151}];
 for(const order of [variants,[...variants].reverse()]){
  const result:any=applyEncyclopediaCalculation(original,index(order));
  assert.equal(result.powerHp,undefined);assert.equal(result.powerKw,undefined);
 }
});

test('the combustion veto does not compare a hybrid system rating with ICE-only or certified power',()=>{
 const hybrid={...variant,fuel:'hybrid',powertrainKind:'other_hybrid',icePowerKw:110};
 const row={...original,fuel:'hybrid',powertrainKind:'other_hybrid',powerHp:204,icePowerKw:110};
 const result:any=applyEncyclopediaCalculation(row,index([hybrid]));
 assert.deepEqual([result.engineCc,result.powerHp,result.powerKw,result.icePowerKw,result.power30MinKw],[1968,204,150,110,undefined]);
});
