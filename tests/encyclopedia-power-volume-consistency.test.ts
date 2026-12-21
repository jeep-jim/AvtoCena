import {catalogPowerSanity} from '../apps/web/lib/catalog/power-sanity';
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

for(const [market,sourceId] of inputs)test(sourceId+' keeps confirmed field provenance through index replacement',()=>{
 const semanticEvidence=Object.fromEntries(Object.entries({fuel:'diesel',drive:'fwd',powerHp:204,transmission:'dct'}).map(([field,value])=>
  [field,{source:sourceId,status:'exact',value,rawValues:[String(value)]}]));
 const row={...original,market,sourceId,powerHp:204,powerDataSource:sourceId,powerDataConfidence:'source_exact',
  operational:{semanticEvidence}};
 const before=structuredClone(row);
 const enriched:any=applyEncyclopediaCalculation(row,index([variant]));
 assert.equal(enriched.engineCc,1968);
 assert.equal(enriched.powerKw,150);
 assert.ok(enriched.operational.encyclopediaCalculation.filledFields.includes('powerKw'));
 const retired:any=applyEncyclopediaCalculation(enriched,index([]));
 for(const data of [enriched,retired]){
  for(const key of Object.keys(semanticEvidence))assert.deepEqual(data.operational.semanticEvidence[key],semanticEvidence[key],key);
  assert.equal(data.powerHp,204);assert.equal(data.powerDataSource,sourceId);
  assert.equal(data.powerDataConfidence,'source_exact');
  assert.deepEqual([data.sourcePrice,data.sourceCurrency,data.mileageKm],[16500,'USD',20800]);
 }
 assert.equal(retired.engineCc,undefined);assert.equal(retired.powerKw,undefined);
 assert.deepEqual(row,before);
});

test('a coincident annual value must not make rejected supplier power pass the publication guard',()=>{
 for(const powerDataSource of ['kcar_exact_detail_rvo_hrspow','power_scenario:source_peak_estimate','vehicle-knowledge:unconfirmed']){
  const row:any={...original,market:'korea',sourceId:'kcar_korea_open',powerDataSource,powerHp:204};
  const denied=catalogPowerSanity(row);
  assert.equal(denied.suspicious,true);
  const enriched=applyEncyclopediaCalculation(row,index([variant]));
  assert.deepEqual(catalogPowerSanity(enriched),denied);
  assert.equal(enriched.powerDataSource,powerDataSource);
 }
});

test('later independent confirmation of a previously inferred value survives retirement',()=>{
 const earlier:any=applyEncyclopediaCalculation(original,index([variant]));
 const evidence={source:'autopapa_saved_detail',status:'exact',value:204,rawValues:['204 hp']};
 const current={...earlier,powerDataSource:original.sourceId,powerDataConfidence:'source_exact',
  operational:{...earlier.operational,semanticEvidence:{...earlier.operational.semanticEvidence,powerHp:evidence}}};
 const retired:any=applyEncyclopediaCalculation(current,index([]));
 assert.equal(retired.powerHp,204);
 assert.deepEqual(retired.operational.semanticEvidence.powerHp,evidence);
 assert.equal(retired.powerKw,undefined);
 assert.equal(retired.engineCc,undefined);
 for(const change of [{value:203},{status:'conflict'},{source:'permanent_encyclopedia:old'}]){
  const invalid=structuredClone(current);
  Object.assign(invalid.operational.semanticEvidence.powerHp,change);
  assert.equal(applyEncyclopediaCalculation(invalid,index([])).powerHp,undefined);
 }
});

for(const [market,sourceId] of inputs)test(sourceId+' rechecks inferred siblings and price after supplier corrects the drive',()=>{
 const annual=index([variant]);
 const previous:any=applyEncyclopediaCalculation({...original,market,sourceId},annual);
 assert.equal(previous.engineCc,1968);
 const drive={source:sourceId,status:'exact',value:'awd',rawValues:['AWD']};
 const current={...previous,drive:'awd',totalRub:3000000,calculationSnapshot:{totalRub:3000000},
  operational:{...previous.operational,semanticEvidence:{...previous.operational.semanticEvidence,drive}}};
 const before=structuredClone(current);
 for(const facts of [annual,index([])]){
  const result:any=applyEncyclopediaCalculation(current,facts);
  assert.deepEqual([result.engineCc,result.powerHp,result.powerKw,result.totalRub,result.calculationSnapshot],
   [undefined,undefined,undefined,null,undefined]);
  assert.deepEqual(result.operational.semanticEvidence.drive,drive);
  assert.equal(result.operational.encyclopediaCalculation,undefined);
  assert.equal(result.encyclopediaCalculation,undefined);
  assert.deepEqual([result.drive,result.mileageKm,result.sourcePrice,result.sourceCurrency],['awd',20800,16500,'USD']);
 }
 assert.deepEqual(current,before);
});

test('replacing inferred power with a different supplier reading retires only the other inferred fields',()=>{
 const earlier:any=applyEncyclopediaCalculation(original,index([variant]));
 const fact={source:'autopapa_saved_detail',status:'exact',value:150,rawValues:['150 hp']};
 const current={...earlier,powerHp:150,powerDataSource:original.sourceId,powerDataConfidence:'source_exact',
  operational:{...earlier.operational,semanticEvidence:{...earlier.operational.semanticEvidence,powerHp:fact}}};
 const retired:any=applyEncyclopediaCalculation(current,index([]));
 assert.deepEqual([retired.powerHp,retired.powerKw,retired.engineCc],[150,undefined,undefined]);
 assert.deepEqual(retired.operational.semanticEvidence.powerHp,fact);
 assert.equal(retired.powerDataSource,original.sourceId);
});

test('AJ drive remains supplier-owned in the compact proof and changes invalidate the old price',()=>{
 const annual=index([variant]);
 const prior:any=applyEncyclopediaCalculation({...original,market:'japan',sourceId:'ajes_japan_feed'},annual);
 assert.equal(prior.encyclopediaCalculation.values.drive,undefined);
 assert.equal(prior.encyclopediaCalculation.sourceDrive,'fwd');
 const compact={...prior,operational:undefined,drive:'rwd',totalRub:3000000,japanDeliveredPreview:{totalRub:3000000},
  deliveredCalculationPreview:{totalRub:3000000}};
 const result:any=applyEncyclopediaCalculation(compact,annual);
 assert.deepEqual([result.drive,result.engineCc,result.totalRub,result.deliveredCalculationPreview,result.japanDeliveredPreview],
  ['rwd',undefined,null,undefined,undefined]);
});

test('retirement only reads technical keys recorded for the same lot',()=>{
 const earlier:any=applyEncyclopediaCalculation(original,index([variant]));
 for(const malformed of [{filledFields:['sourcePrice','mileageKm']},{sourceIdentity:'other'}]){
  const row={...earlier,operational:undefined,drive:'awd',encyclopediaCalculation:{...earlier.encyclopediaCalculation,...malformed}};
  const result:any=applyEncyclopediaCalculation(row,index([]));
  assert.deepEqual([result.mileageKm,result.sourcePrice,result.sourceCurrency],[20800,16500,'USD']);
 }
});

test('a supplier power correction also invalidates a quote when the index only corroborated the measurement',()=>{
 const annual=index([variant]);
 const row={...original,powerHp:204,powerKw:150,engineCc:1968,powertrainKind:'combustion'};
 const prior:any=applyEncyclopediaCalculation(row,annual);
 assert.deepEqual(prior.encyclopediaCalculation.filledFields,[]);
 const corrected={...prior,powerHp:150,powerKw:110,totalRub:3000000,calculationSnapshot:{totalRub:3000000}};
 const result:any=applyEncyclopediaCalculation(corrected,annual);
 assert.deepEqual([result.powerHp,result.powerKw,result.engineCc,result.totalRub,result.calculationSnapshot],
  [150,110,1968,null,undefined]);
 assert.equal(result.encyclopediaCalculation,undefined);
});

for(const [market,sourceId] of inputs)test(sourceId+' never substitutes another engine when a direct fact is lost or disputed',()=>{
 for(const [field,value] of [['drive','awd'],['engineCc',2448],['powerHp',156],['powerKw',110]] as const){
  for(const status of ['conflict','exact','verified']){
   const proof={source:sourceId,status,value:status==='conflict'?null:value,rawValues:[String(value)]};
   const row:any={...original,market,sourceId,[field]:undefined,operational:{semanticEvidence:{[field]:proof}}};
   const before=structuredClone(row);
   const result=applyEncyclopediaCalculation(row,index([variant]));
   assert.deepEqual(row,before);
   assert.deepEqual(result,before,field+' '+status);
  }
 }
});

test('new conflicting evidence retires derived specifications and price even without an index change',()=>{
 const i=index([variant]),prior:any=applyEncyclopediaCalculation(original,i);
 assert.equal(prior.powerHp,204);
 const conflict={source:original.sourceId,status:'conflict',value:null,rawValues:['204','156']};
 const row={...prior,totalRub:900000,calculationSnapshot:{totalRub:900000},deliveredCalculationPreview:{totalRub:900000},
  operational:{...prior.operational,semanticEvidence:{...prior.operational.semanticEvidence,powerHp:conflict}}};
 const result:any=applyEncyclopediaCalculation(row,i);
 assert.deepEqual([result.engineCc,result.powerHp,result.powerKw,result.totalRub,result.calculationSnapshot,result.deliveredCalculationPreview],
   [undefined,undefined,undefined,null,undefined,undefined]);
 assert.deepEqual(result.operational.semanticEvidence.powerHp,conflict);
 assert.deepEqual([result.drive,result.sourcePrice,result.sourceCurrency,result.mileageKm],['fwd',16500,'USD',20800]);
});

test('same annual label and engine figures on two distinct variants cannot identify a modification',()=>{
 const twin={...variant,id:'other',drive:'awd'};
 for(const [market,sourceId] of inputs){
  const missingDrive={...original,market,sourceId,drive:undefined};
  for(const choices of [[variant,twin],[twin,variant],[variant,{...variant,id:'other'}]]){
   const row:any=applyEncyclopediaCalculation(missingDrive,index(choices));
   assert.deepEqual([row.drive,row.engineCc,row.powerHp,row.powerKw,row.sourcePrice,row.sourceCurrency,row.mileageKm],
    [undefined,undefined,undefined,undefined,16500,'USD',20800],sourceId);
  }
  const established:any=applyEncyclopediaCalculation({...original,market,sourceId},index([variant,twin]));
  assert.deepEqual([established.drive,established.engineCc,established.powerHp,established.powerKw],['fwd',1968,204,150]);
 }
});

test('only a fully attributed reference copy can accompany the original modification',()=>{
 const makePair=()=>{
  const i=index([variant,{...variant,id:'copy'}]);
  const [donor,row]=i.models[modelKey('Audi','A6')];
  for(const source of Object.values(row.sources))Object.assign(source!,{modelId:donor.modelId,variantId:donor.variantId,
   revision:donor.revision,reusedFromIndex:'a'.repeat(64)});
  return {i,row};
 };
 for(const reverse of [true,false]){
  for(const patch of [null,{variantId:'other'},{revision:'old'},{reusedFromIndex:''},{reusedFromIndex:'b'.repeat(64)},{modelId:'other'}]){
   const {i,row}=makePair();
   if(patch)Object.assign(row.sources.powerHp!,patch);
   if(reverse)i.models[modelKey('Audi','A6')].reverse();
   i.digest=checksum(i.models);
   const result:any=applyEncyclopediaCalculation(original,i);
   assert.equal(result.engineCc,patch?undefined:1968);
   assert.equal(result.powerHp,patch?undefined:204);
   assert.equal(result.sourcePrice,16500);
  }
 }
});

test('peak quarantine does not let a mixed or disputed certificate authenticate the calculation',async()=>{
 const {hasEncyclopediaCalculationEvidence: valid}=await import('../apps/web/lib/encyclopedia/calculation-evidence');
 const id='isolated',year=2026;
 const proof={version:1,indexDigest:'digest',sourceIdentity:JSON.stringify([id,year]),values:{power30MinKw:134},filledFields:['power30MinKw']};
 const peak={powerHp:{status:'conflict'},powerKw:{status:'conflict'}};
 const row={id,year,power30MinKw:134,operational:{semanticEvidence:peak},encyclopediaCalculation:proof};
 assert.equal(valid(row),true);
 for(const evidence of [{drive:{status:'conflict'}},{power30MinKw:{status:'ambiguous'}},{engineCc:{status:'conflict'}}])
  assert.equal(valid({...row,operational:{semanticEvidence:{...peak,...evidence}}}),false);
 assert.equal(valid({...row,powerHp:204}),false);
 assert.equal(valid({...row,encyclopediaCalculation:{...proof,filledFields:['power30MinKw','powerHp']}}),false);
});

import {offerWithSavedPreview} from '../apps/web/lib/catalog/saved-calculation-preview';
import {calculatedCatalogPrice} from '../apps/web/lib/catalog/calculated-price';
for(const [market,sourceId] of inputs)test(sourceId+' cannot reapply stale vehicle facts or a delivered amount after a source correction',()=>{
 const annual=index([variant]);
 const previous:any=applyEncyclopediaCalculation({...original,market,sourceId},annual);
 const preview={version:'v1',deliveryCity:'',totalRub:3000000,parameters:{drive:'fwd',engineCc:1968,powerHp:204},
  currencyRate:{sourcePrice:15000,currency:'EUR'}};
 const prior={...previous,savedCalculationPreview:preview};
 assert.equal(applyEncyclopediaCalculation(prior,annual).savedCalculationPreview,preview);
 const corrected={...prior,drive:'awd',totalRub:3000000,previousTotalRub:2900000,priceDeltaRub:100000,
  priceChangedAt:'2026-12-18T08:00:00.000Z',sellerPriceRub:1400000};
 for(const row of [corrected,{...corrected,operational:undefined}]){
  const result:any=applyEncyclopediaCalculation(row,annual);
  const card=offerWithSavedPreview(result);
  assert.equal(calculatedCatalogPrice(result),0);
  assert.deepEqual([card.drive,card.powerHp,card.engineCc,card.sourcePrice,card.sourceCurrency,card.sellerPriceRub],
   ['awd',undefined,undefined,16500,'USD',1400000]);
  assert.deepEqual([card.savedCalculationPreview,card.previousTotalRub,card.priceDeltaRub,card.priceChangedAt],
   [undefined,null,null,undefined]);
  assert.equal(row.savedCalculationPreview,preview);
 }
});

test('a later independent kW reading invalidates inferred hp even when the variant digest did not change',()=>{
 const annual=index([{...variant,powerKw:undefined}]);
 for(const [market,sourceId] of inputs){
  const prior:any=applyEncyclopediaCalculation({...original,market,sourceId},annual);
  assert.equal(prior.powerHp,204);
  assert.equal(prior.powerKw,undefined);
  for(const row of [prior,{...prior,operational:undefined}]){
   const changed:any=applyEncyclopediaCalculation({...row,powerKw:110,totalRub:1000000},annual);
   assert.deepEqual([changed.powerKw,changed.powerHp,changed.engineCc,changed.totalRub],[110,undefined,undefined,null]);
   const agreeing:any=applyEncyclopediaCalculation({...row,powerKw:150},annual);
   assert.deepEqual([agreeing.powerKw,agreeing.powerHp,agreeing.engineCc],[150,204,1968]);
  }
 }
});
test('a new nominal label must still admit the old modification before the same-index shortcut',()=>{
 const annual=index([variant]);
 const prior:any=applyEncyclopediaCalculation(original,annual);
 const label={source:'autopapa_listing_card_engine',status:'ambiguous',value:null,rawValues:['1.3 L']};
 const changed:any=applyEncyclopediaCalculation({...prior,totalRub:1000000,
  operational:{...prior.operational,semanticEvidence:{...prior.operational.semanticEvidence,engineCc:label}}},annual);
 assert.deepEqual([changed.engineCc,changed.powerHp,changed.totalRub],[undefined,undefined,null]);
 assert.deepEqual(changed.operational.semanticEvidence.engineCc,label);
});

for(const [market,sourceId] of inputs)test('keeps source drive ownership on '+sourceId,()=>{
 const lot={...original,market,sourceId};
 const enriched:any=applyEncyclopediaCalculation(lot,index([variant]));
 assert.equal(enriched.drive,'fwd');
 assert.equal(enriched.encyclopediaCalculation?.values.drive,undefined);
 assert.equal(enriched.encyclopediaCalculation?.sourceDrive,'fwd');
 assert.equal(enriched.engineCc,1968);
 assert.deepEqual([enriched.mileageKm,enriched.sourcePrice,enriched.sourceCurrency],[20800,16500,'USD']);
 const changed:any=applyEncyclopediaCalculation({...enriched,drive:'awd',totalRub:1200000},index([variant]));
 assert.equal(changed.drive,'awd');
 assert.notEqual(changed.totalRub,1200000);
 assert.equal(changed.engineCc,undefined);
});
