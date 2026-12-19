import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {siblingCoverage,labelCoverage,checkedInventory,evidenceCoverage,galleryKey,facts,readPinnedPredecessor,changeKind,reviewFields,freshSource} from '../scripts/catalog-next/inspect-georgia-43-pricing.mjs';
const root='catalog/market-rebuild/v1/georgia/runs/48038561152/1/generation/';
test('prior generation and file capability are both mandatory',()=>{
 const names=['GENERATION.json'],key=root+'files/GENERATION.json/0-'+'a'.repeat(64);
 assert.ok(galleryKey(root+'complete.json',names));assert.ok(galleryKey(key,names));
 for(const other of [root+'accepted.json',key+'?acl=',key.slice(0,-1),key.replace('48038561152','50406916203'),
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
 const at=Date.parse('2026-12-19T16:41:11.210Z');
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

test('sibling inventory preserves unknown variants and never joins a foreign price',()=>{
 const fact={source:'autopapa_listing_card_engine',status:'ambiguous',rawValues:['1,3 L']};
 const layout={drive:'awd',fuel:'petrol',transmission:'automatic',bodyType:'suv'};
 const row={...layout,year:2022,sourceId:'autopapa_georgia_open',sourcePrice:16500,operational:{semanticEvidence:{engineCc:fact}}};
 const values={...layout,engineCc:1341,powerHp:155,powerKw:114,sourcePrice:34500};
 const manufacturer={kind:'manufacturer',batchId:'private'};
 const v={values,sources:{engineCc:manufacturer,powerHp:manufacturer}};
 const original=structuredClone(row);
 const check=(...rows)=>siblingCoverage(row,{sourceEngineLitres:'1.3'},rows);
 const hit=check(v);
 assert.ok(hit.oneWithManufacturerPair&&hit.oneWithUnknownPower&&hit.oneDocumentedRow);
 assert.equal(hit.oneWithKnownPower,false);
 assert.ok(check(v,{values:layout}).incompleteSibling);
 assert.equal(check(v,{values:layout}).oneDocumentedRow,false);
 assert.ok(check(v,v).sharedOutput);
 assert.ok(check(v,{values:{...values,powerHp:160,powerKw:118}}).multipleOutputs);
 assert.ok(check(v,{values:{...values,powerKw:60}}).incompleteSibling);
 for(const change of [{drive:'fwd'},{engineCc:1350},{engineCc:1968},{fuel:'diesel'},{transmission:'manual'}])
  assert.equal(check({values:{...values,...change}}).layoutCompatible,false);
 assert.ok(check({values,sources:{engineCc:{kind:'owner_reference'},powerHp:{kind:'owner_reference'}}}).oneWithOwnerPair);
 assert.deepEqual(row,original);
 assert.equal(Object.values(hit).every(v=>typeof v==='boolean'),true);
});

test('omission buckets separate zero, malformed, conflicting and valid decimal tokens',()=>{
 for(const [rawValues,key] of [[[0],'unshownMalformed'],[['0.0 l'],'unshownZero'],[['1.3 l','1.4 l'],'unshownConflict'],[['1.3 l'],'unshownValid']]){
  const row={operational:{semanticEvidence:{engineCc:{source:'autopapa_listing_card_engine',status:'ambiguous',rawValues}}}};
  const result=siblingCoverage(row,{},[]);
  assert.deepEqual(Object.keys(result).filter(k=>k.startsWith('unshown')&&result[k]),[key]);
  for(const full of [{fuel:'electric'},{engineCc:1341},{sourceEngineLitres:'1.3'}])
   assert.equal(siblingCoverage(row,full,[])[key],false);
 }
});

import {mkdtempSync,rmSync,readdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {gzipSync} from 'node:zlib';
import {captureInputs,offlineInputs,compareDatabase,pairTotals} from '../scripts/catalog-next/georgia-pricing-comparison.mjs';

function scratch(t){
 const dir=mkdtempSync(join(tmpdir(),'geo-control-test-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 return dir;
}
test('offline replay is byte-bound, allows no new dependency and never puts a key in a filename',t=>{
 const dir=scratch(t),inputs=captureInputs(dir),key=['source','private'];
 const raw=Buffer.from([0,45,255,17]);
 inputs.save(key,raw);inputs.save(key,Buffer.from(raw));
 assert.throws(()=>inputs.save(key,Buffer.from('changed')),/pair_changed/);
 const files=readdirSync(dir);
 assert.equal(files.length,1);assert.match(files[0],/^[a-f0-9]{64}$/);
 const arg=['runtime','private','GET',1024],meta={etag:'example',body:raw};
 inputs.save(arg,meta);inputs.save(['absent'],null);
 const read=offlineInputs(dir,inputs.seal());
 raw.fill(1);
 assert.deepEqual(read(key),Buffer.from([0,45,255,17]));
 assert.deepEqual(read(arg).body,read(key));assert.equal(read(['absent']),null);
 assert.throws(()=>read(['runtime','private','HEAD',1024]),/pair_uncaptured/);
 assert.throws(()=>read(['source','other']),/pair_uncaptured/);
 writeFileSync(join(dir,files[0]),Buffer.from('changed'));
 assert.throws(()=>read(key),/pair_digest/);
});
const identity={market:'georgia',sourceId:'autopapa_georgia_open',sourceOfferId:'900410',id:'internal'};
const example={source:{...identity,drive:'awd',mileageKm:20800,sourcePrice:16500,sourceCurrency:'USD',
 operational:{semanticEvidence:{engineCc:{status:'ambiguous'}}}},
 previous:{...identity,drive:'fwd',engineCc:1300,mileageKm:19000},parameters:{drive:'fwd'},rate:{currency:'EUR',sourcePrice:5000},
 oldRoute:'management_scenario',oldBase:111,oldCity:113,newRoute:'none',newBase:null,newCity:null,
 review:{knowledge:['scenarioEvidence','engineCc','private'],unknown:['secret']}};
test('pairing separates losses, additions, price changes and missing quotes without publishing a draft',()=>{
 const p=pairTotals();
 p.record(example);
 p.record({...example,source:{...example.source,sourceOfferId:'unlisted'},previous:{...example.previous,sourceOfferId:'unlisted'},
  newRoute:'active_business',newBase:111,newCity:115});
 const missing={...example,source:{...example.source,sourceOfferId:'other'},previous:{...example.previous,sourceOfferId:'other'},
  oldRoute:'none',oldBase:null,oldCity:null};
 p.record(missing);p.record({...missing,newRoute:'saved_scenario',newBase:555,newCity:551});
 const r=p.result;
 assert.deepEqual([r.rows,r.oldPriced,r.newPriced,r.both,r.gained,r.lost,r.neither,r.changedBase,r.changedCity],[4,2,2,1,1,1,1,0,1]);
 assert.equal(r.samples['900410'].state,'lost');assert.equal(r.lostByRoute.management_scenario,1);
 for(const reason of ['ratePriceConflict','rateCurrencyConflict','parameter_drive','changed_mileageKm','changed_drive','nominalWithPriorCc'])
  assert.equal(r.lostEvidence[reason],1);
 assert.equal(r.lostByReview.knowledge_engineCc,1);
 assert.doesNotMatch(JSON.stringify(r),/unknown|secret|private|other|unlisted|internal|16500|20800/);
 for(const change of [{previous:{...identity,sourceOfferId:'other'}},{oldRoute:'private'},{newCity:9},{oldCity:0}]){
  assert.throws(()=>p.record({...example,...change}),/pair_identity|pair_quote/);
 }
});
test('control database checks ledger, quote, identity, unique coverage and both price counts',t=>{
 const file=join(scratch(t),'control.sqlite');
 const db=new DatabaseSync(file);
 db.exec('CREATE TABLE offers(id TEXT,full_json TEXT,full_sha256 TEXT);CREATE TABLE calculations(id TEXT,json TEXT,sha256 TEXT);CREATE TABLE city_ledgers(id TEXT,prices_gzip BLOB,sha256 TEXT)');
 const full=JSON.stringify(example.previous),ledger=Buffer.from(JSON.stringify({baseRub:111,values:{'Новокузнецк':113}}));
 const quote=JSON.stringify({path:example.oldRoute,parameters:example.parameters,calculation:{totalRub:111,currencyRate:example.rate}});
 const digest=b=>createHash('sha256').update(b).digest('hex');
 db.prepare('INSERT INTO offers VALUES(?,?,?)').run(identity.id,full,digest(full));
 db.prepare('INSERT INTO city_ledgers VALUES(?,?,?)').run(identity.id,gzipSync(ledger),digest(ledger));
 db.prepare('INSERT INTO calculations VALUES(?,?,?)').run(identity.id,quote,digest(quote));
 const visit=callback=>callback(example.source,'none',{baseRub:null,values:{'Новокузнецк':null}},example.review);
 assert.equal(compareDatabase(file,1,0,visit).lost,1);
 assert.throws(()=>compareDatabase(file,1,1,visit),/pair_census/);
 assert.throws(()=>compareDatabase(file,2,0,visit),/pair_census/);
 assert.throws(()=>compareDatabase(file,1,0,cb=>{visit(cb);visit(cb);}),/pair_duplicate/);
 db.exec("UPDATE city_ledgers SET sha256='changed'");db.close();
 assert.throws(()=>compareDatabase(file,1,0,visit),/pair_ledger/);
});

test('unreviewed losses classify prior cc separately without using the label as exact evidence',()=>{
 const p=pairTotals();
 for(const [cc,rawValues] of [[1250,['1,3 L']],[1349,['1.3 l']],[1350,['1.3 L']],[1295,['1.30 l']],[1305,['1.30 l']],
  [1300,['secret']],[1300,['1.2 L','1.3 L']],[null,['1.3 L']]]){
  const fact={source:'autopapa_listing_card_engine',status:'ambiguous',rawValues};
  const source={...example.source,operational:{semanticEvidence:{engineCc:fact}}};
  p.record({...example,source,previous:{...example.previous,engineCc:cc},review:{untrusted:['secret']}});
  assert.equal(source.engineCc,undefined);
 }
 assert.deepEqual(p.result.lostDisplacement,{priorCcWithinLabel:3,priorCcOutsideLabel:2,noComparableLabel:2,priorCcMissing:1});
 assert.deepEqual(p.result.unreviewedByRoute,{management_scenario:8});
 assert.equal(p.result.unreviewedEvidence.priorCcOutsideLabel,2);
 assert.equal(p.result.unreviewedEvidence.changed_drive,8);
 assert.equal(p.result.lostWithoutReview,8);
 assert.doesNotMatch(JSON.stringify(p.result),/secret|untrusted|1250|1305/);
});

import {allowedKey as allowedResponse} from '../scripts/catalog-next/inspect-georgia-45-replay.mjs';
test('the paired control can replay both retry receipts but never a different census or provider',()=>{
 const root='catalog/market-rebuild/v1/georgia/runs/50406916203/1/source/providers/autopapa_georgia_open/';
 const key=root+'raw/autopapa-list/1466.bin';
 assert.ok(allowedResponse(key));
 assert.ok(allowedResponse(root+'response-receipts/autopapa-list/1465.json'));
 for(const other of [key.replace('50406916203','50369168866'),key.replace('1466','1467'),
  key.replace('autopapa_georgia_open','myauto_georgia_list'),key+'?v=1',key.replace('.bin','.json')])
  assert.equal(allowedResponse(other),false);
});
