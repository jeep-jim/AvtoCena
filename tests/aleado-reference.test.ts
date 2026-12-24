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
 for(const patch of [{power30MinKw:20},{power30MinKwByMotor:[22]},{powerHp:80},{year:2017},{chassisCode:'ABA-AB12'},{trim:'15'},{engineCc:1700},{drive:'awd'},{fuel:'diesel'},{engineCode:'OTHER'},{fuel:'hybrid'}])assert.equal(match({...v,...patch}),undefined);
 assert.equal(match({...v,market:'china'}),undefined);
 assert.equal(match({...v,market:'china',engineCc:1498,engineCode:'XYZ',fuel:'petrol'})?.powerHp,100);
 db.exec("insert into facts select 2,'2019-02',company,model_name,model_grade,model_type,'110',drive_system,trans_type,displacement,fuel_use,engine_model from facts;update meta set expected=2");
 assert.equal(loadAleadoReference(db)(v),undefined);
 }finally{db.close()}
});
