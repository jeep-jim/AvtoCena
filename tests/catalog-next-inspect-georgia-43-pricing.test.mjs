import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {labelCoverage,checkedInventory,evidenceCoverage,galleryKey,facts,readPinnedPredecessor,changeKind,reviewFields,freshSource} from '../scripts/catalog-next/inspect-georgia-43-pricing.mjs';
const root='catalog/market-rebuild/v1/georgia/runs/48038561152/1/generation/';
test('prior generation and file capability are both mandatory',()=>{
 const names=['GENERATION.json'],key=root+'files/GENERATION.json/0-'+'a'.repeat(64);
 assert.ok(galleryKey(root+'complete.json',names));assert.ok(galleryKey(key,names));
 for(const other of [root+'accepted.json',key+'?acl=',key.slice(0,-1),key.replace('48038561152','50369168866'),
  key.replace('GENERATION.json','details.sqlite'),key.replace('/0-','/../0-')])assert.equal(galleryKey(other,names),false);
});
test('audit samples retain zero mileage and unknown power, no source HTML or arbitrary strings',()=>{
 const sample=facts({year:2026,sourcePrice:34500,mileageKm:0,images:['private'],drive:'awd',fuel:'private',
  operational:{secret:'private'},sourceCurrency:'USD'});
 assert.equal(sample.mileageKm,0);assert.equal(sample.powerHp,null);assert.equal(sample.images,1);
 assert.equal(sample.usd,true);assert.equal(sample.drive,'awd');assert.equal(JSON.stringify(sample).includes('private'),false);
});

test('verify bucket privacy before each accepted pointer read, fail closed on an unverified bucket',async()=>{
 const calls=[];
 const storage={
  assertPrivateBucket:async()=>{calls.push('privacy');return {verified:true};},
  read:async key=>{calls.push(key);return {found:false,etag:null,data:null};}
 };
 for(let attempt=0;attempt<2;attempt++)await assert.rejects(readPinnedPredecessor(storage),/georgia_dry_predecessor/);
 assert.deepEqual(calls,['privacy','catalog/market-rebuild/v1/georgia/accepted.json',
  'privacy','catalog/market-rebuild/v1/georgia/accepted.json']);
 storage.assertPrivateBucket=async()=>({verified:false});
 await assert.rejects(readPinnedPredecessor(storage),/georgia_dry_privacy/);
 assert.equal(calls.length,4);
});

test('separate explicit safety evidence from saved overlays and unexplained loss',()=>{
 assert.equal(changeKind('fuel',{operational:{fuelDefaultBlocked:true}}),'blockedFuel');
 assert.equal(changeKind('powerHp',{operational:{powerSanity:{rejected:true}}}),'blockedPower');
 assert.equal(changeKind('powerHp',{powerHp:150,savedCalculationPreview:{parameters:{powerHp:150}}}),'scenario');
 assert.equal(changeKind('fuel',{operational:{fuelDefaultBlocked:true},fuel:'hybrid'}),'otherReplacement');
 assert.equal(changeKind('powerHp',{}),'otherMissing');
 assert.equal(changeKind('powerHp',{editorialSpecifications:{powerHp:156}}),'editorial');
});

test('only fixed field and step names leave the dry run',()=>{
 assert.deepEqual(reviewFields({operational:{georgiaPricingReview:{
  knowledge:['powerHp','powerHp','private','scenarioEvidence'],private:['year'],saved_scenario:'fuel'
 }}}),{knowledge:['powerHp','scenarioEvidence']});
});

test('source age uses observation, never the start time of a later pricing check',()=>{
 const at=Date.parse('2026-12-19T06:03:54.634Z');
 assert.equal(freshSource(at-1),false);
 assert.equal(freshSource(at),true);
 assert.equal(freshSource(at+48*3600000-1),true);
 assert.equal(freshSource(at+48*3600000),false);
});

test('diagnostics bind the inventory and only count matching annual manufacturer pairs, never infer a specification',()=>{
 const source={kind:'manufacturer',batchId:'private'};
 const variant={year:2022,values:{powerHp:155,engineCc:1297},sources:{engineCc:source,powerHp:source}};
 const key='chevrolet:trailblazer',models={[key]:[variant,{...variant,year:2023},{...variant,values:{powerHp:150,engineCc:1500}}]};
 const digest=createHash('sha256').update(JSON.stringify(models)).digest('hex');
 assert.equal(checkedInventory({version:1,models,digest},digest),models);
 assert.throws(()=>checkedInventory({version:1,models:{},digest},digest),/inventory/);
 const row={sourceId:'autopapa_georgia_open',make:'Chevrolet',model:'Trail Blazer',year:2022,
  operational:{semanticEvidence:{engineCc:{source:'autopapa_listing_card_engine',status:'ambiguous',rawValues:['1,3 L']}}}};
 const full={sourceEngineLitres:'1.3'};
 const result=evidenceCoverage(row,full,full,models);
 assert.ok(result.missingBoth&&result.annualFactoryPair&&result.factoryPairInRange&&!result.multipleInRange&&result.displayedLitres);
 assert.equal(JSON.stringify(result).includes('private'),false);
 assert.equal(row.engineCc,undefined);
 assert.equal(evidenceCoverage({...row,year:2019},full,full,models).annualModel,false);
 const duplicates=evidenceCoverage(row,full,full,{[key]:[variant,variant]});
 assert.ok(duplicates.multipleInRange&&duplicates.singlePairInRange&&!duplicates.singleVariantInRange);
 const distinct=evidenceCoverage(row,full,full,{[key]:[variant,{...variant,values:{engineCc:1297,powerHp:160}}]});
 assert.ok(distinct.multiplePairsInRange&&!distinct.singlePairInRange);
 assert.throws(()=>evidenceCoverage(row,full,{},models),/volume_parity/);
 for(const change of [{sourceEngineLitres:'1.4'},{sourceEngineLitres:'1.3 l'},{...full,engineCc:1300}])
  assert.throws(()=>evidenceCoverage(row,change,change,models),/volume_label/);
});

test('dual fuel must be bound to an exact AutoPapa label in both views without becoming a fuel input',()=>{
 const row={sourceId:'autopapa_georgia_open',fuel:'petrol/gas',operational:{semanticEvidence:{
  fuel:{status:'exact',value:'petrol/gas',rawValues:['Petrol/Gas']}}}};
 const full={sourceFuelDeclaration:'petrol_gas',operational:{fuelDefaultBlocked:true}};
 const preview={sourceFuelDeclaration:'petrol_gas'};
 const result=labelCoverage(row,full,preview);
 assert.ok(result.dualDeclared&&result.blockedDual&&!result.blockedWithoutLabel);
 assert.throws(()=>labelCoverage(row,full,{}),/fuel_parity/);
 for(const patch of [{fuel:'petrol'},{sourceFuelDeclaration:'other'},{operational:{}}])
  assert.throws(()=>labelCoverage(row,{...full,...patch},{...preview,...patch}),/fuel_label/);
 assert.throws(()=>labelCoverage({...row,sourceId:'other'},full,preview),/fuel_label/);
 assert.throws(()=>labelCoverage({...row,operational:{}},full,preview),/fuel_label/);
});
test('rejections and missing nominal labels stay in fixed non-identifying buckets',()=>{
 const row={fuel:'lpg',powerHp:100,operational:{semanticEvidence:{engineCc:{source:'autopapa_listing_card_engine',status:'ambiguous'}}}};
 const full={operational:{powerSanity:{rejected:true,reason:'private'},fuelDefaultBlocked:true}};
 const result=labelCoverage(row,full,{});
 assert.ok(result.volumeOmittedOther&&result.powerRejectedOther&&result.blockedLpg&&result.blockedWithoutLabel);
 assert.equal(JSON.stringify(result).includes('private'),false);
 assert.ok(labelCoverage(row,{...full,engineCc:1297},{}).volumeOmittedExact);
 assert.ok(labelCoverage(row,{...full,fuel:'electric'},{}).volumeOmittedElectric);
 full.operational.powerSanity.reason='unproven_exact_100_hp';
 assert.ok(labelCoverage(row,full,{}).rejected_unproven_exact_100_hp);
});
