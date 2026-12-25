import './helpers/server-only-hook.mjs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadAleadoReference} from '../apps/web/lib/encyclopedia/aleado-reference';
test('reference requires a complete snapshot and a unique compatible engine',()=>{
 const db=new DatabaseSync(':memory:');
 try{
 db.exec(`create table meta(source,expected,status);insert into meta values('https://cabinet.aleado.com/autocatalog/',1,'verified_groups');
 create table facts(id,model_date,company,model_name,model_grade,model_type,output,drive_system,trans_type,displacement,fuel_use,engine_model);`);
 assert.throws(()=>loadAleadoReference(db),/incomplete/);
 db.exec("insert into facts values(1,'2018-08','Test','Example','15S','DBA-AB12','100','FF','CVT','1498','petrol','XYZ')");
 const match=loadAleadoReference(db);
 const v={market:'japan' as const,year:2019,make:'Test',model:'Example',trim:'15S',chassisCode:'AB12',engineCc:1500};
 assert.equal(match(v)?.powerHp,100);
 const auto={...v,transmission:'automatic',sourceId:'aleado_japan',id:'aleado-sold-2026-12-23-23-11'};
 assert.equal(match(auto)?.powerHp,100);
 assert.equal(auto.transmission,'automatic');
 assert.equal(match({...auto,transmission:'manual'}),undefined);
 assert.equal(match({...auto,sourceId:'other'}),undefined);
 assert.equal(match({...auto,operational:{semanticEvidence:{transmission:{status:'exact'}}}}),undefined);
 for(const patch of [{power30MinKw:20},{power30MinKwByMotor:[22]},{powerHp:80},{year:2017},{chassisCode:'ABA-AB12'},{trim:'15'},{engineCc:1700},{drive:'awd'},{fuel:'diesel'},{engineCode:'OTHER'},{fuel:'hybrid'}])assert.equal(match({...v,...patch}),undefined);
 assert.equal(match({...v,market:'china'}),undefined);
 assert.equal(match({...v,market:'china',engineCc:1498,engineCode:'XYZ',fuel:'petrol'})?.powerHp,100);
 db.exec("insert into facts select 2,'2019-02',company,model_name,model_grade,model_type,'110',drive_system,trans_type,displacement,fuel_use,engine_model from facts;update meta set expected=2");
 assert.equal(loadAleadoReference(db)(v),undefined);
 assert.equal(loadAleadoReference(db)(auto),undefined);
 db.exec("update facts set trans_type='MT' where id=2");
 assert.equal(loadAleadoReference(db)(auto)?.powerHp,100);
 assert.equal(loadAleadoReference(db)({...auto,transmission:'manual'})?.powerHp,110);
 db.exec("update facts set trans_type='CVT',output='100',model_type='5BA-AB12' where id=2");
 assert.equal(loadAleadoReference(db)(auto)?.powerHp,100);
 db.exec("update facts set output='105' where id=2");
 assert.equal(loadAleadoReference(db)(auto),undefined);
 db.exec("update facts set model_type='DAA-AB12' where id=2;delete from facts where id=1;update meta set expected=1");
 assert.equal(loadAleadoReference(db)(auto),undefined);
 }finally{db.close()}
});

import {admitAleadoLot} from '../apps/web/lib/catalog/aleado-admission';
import {safePublicPricing} from '../apps/web/lib/catalog/safe-public-pricing';
import {japanSupplierPower} from '../apps/web/lib/catalog/japan-source-power';
import {japanPreviewParameters} from '../apps/web/lib/catalog/japan-preview-parameters';
test('reference survives price validation as a bound editable estimate, never a certified output',()=>{
 const offer=admitAleadoLot({section:'sold',confirmedSold:true,endJpy:97000,day:'2026-12-23',auctionId:'23',auction:'Test',lot:'11',make:'Test',model:'Example',trim:'15S',chassisCode:'AB12',engineCc:1500,year:2019,photoNumbers:[1],sheet:false},
 '2026-12-24T00:00:00Z',{editorial:{revision:'test',entries:{}},calculationIndex:null,reference:()=>({ids:[1],fuel:'petrol',powerHp:100,engineCode:'XYZ'})},
 {currency:'JPY',cbrRate:50,nominal:100,effectiveRate:0.5,rateDate:'2026-12-24',rateSource:'cbr'})!;
 const checked=safePublicPricing(offer);
 assert.equal(checked.powerHp,undefined);
 assert.equal(checked.power30MinKw,undefined);
 assert.equal(japanSupplierPower(checked)?.hp,100);
 assert.equal(Number(japanPreviewParameters(checked).powerHp),100);
 const renamed={...checked,make:"TEST",model:"Example II",encyclopediaDisplayIdentity:{version:1,rawMake:"Test",rawModel:"Example",canonicalMake:"TEST",canonicalModel:"Example II"}};
 assert.equal(japanSupplierPower(renamed)?.hp,100);
 assert.equal(japanSupplierPower({...renamed,model:"Example III"}),undefined);
 assert.equal(japanSupplierPower({...checked,make:"TEST",model:"EXAMPLE"})?.hp,100);
 for(const patch of [{id:'aleado-sold-2026-12-23-23-99'},{year:2017},{powerHp:155},{engineCc:1800},{fuel:'hybrid'},{power30MinKw:40}])assert.equal(japanSupplierPower({...checked,...patch}),undefined);
});

test('Aleado diesel spelling and rounded displacement require matching mechanical data',()=>{
 const db=new DatabaseSync(':memory:');
 try{
 db.exec(`create table meta(source,expected,status);insert into meta values('https://cabinet.aleado.com/autocatalog/',2,'verified_groups');
 create table facts(id,model_date,company,model_name,model_grade,model_type,output,drive_system,trans_type,displacement,fuel_use,engine_model);
 insert into facts values(1,'2020-08','MERCEDES BENZ','G CLASS','G350d','3DA-463349','286','FULL4WD','AT','2924','disel','656'),
 (2,'2021-01','MERCEDES BENZ','G CLASS','G350d','3DA-463349','286','FULL4WD','AT','2924','disel','OM656');`);
 const lot={market:'japan' as const,sourceId:'aleado_japan',id:'aleado-sold-2026-12-19-36-175',year:2021,make:'Mercedes-Benz',model:'G-Class',trim:'G 350D AMG LINE LUXURY P',engineCc:2920,chassisCode:'463349'};
 const match=loadAleadoReference(db)(lot);
 assert.equal(match?.fuel,'diesel');assert.equal(match?.powerHp,286);assert.equal(match?.displacement,2924);
 db.exec("update facts set output='300' where id=2");
 assert.equal(loadAleadoReference(db)(lot),undefined);
 }finally{db.close()}
});
