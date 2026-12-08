import test from 'node:test';import assert from 'node:assert/strict';
import {japanChassisCode,lookupJapanChassisDrive,type ChassisDriveRow} from '../apps/web/lib/encyclopedia/japan-chassis-drive';
const table:ChassisDriveRow[]=[{make:'Honda',chassisCode:'RE4',drives:['awd']},{make:'Suzuki',chassisCode:'HA36S',drives:['fwd','awd']},{make:'Mazda',chassisCode:'RE4',drives:['fwd']}];
test('official type lookup qualifies make, preserves conflicting drive and handles emission prefix',()=>{
 assert.equal(lookupJapanChassisDrive('HONDA','DBA-RE4',table),'awd');
 assert.equal(lookupJapanChassisDrive('Mazda','RE4',table),'fwd');
 assert.equal(lookupJapanChassisDrive('Toyota','RE4',table),undefined);
 assert.equal(lookupJapanChassisDrive('Suzuki','5BA-HA36S',table),undefined);
 assert.equal(lookupJapanChassisDrive('Honda','RE3',table),undefined);
 assert.equal(japanChassisCode(' LDA-DJ5AS '),'DJ5AS');
});
test('known make aliases share evidence and an unclassified sibling blocks a singleton',()=>{
 assert.equal(lookupJapanChassisDrive('Honda of Thailand','RE4',table),'awd');
 assert.equal(lookupJapanChassisDrive('NISSAN MT','X1',[{make:'Nissan',chassisCode:'X1',drives:['awd']}]),'awd');
 const incomplete=[...table,{make:'Honda',chassisCode:'RE4',drives:['awd'],complete:false}];
 assert.equal(lookupJapanChassisDrive('Honda','RE4',incomplete),undefined);
 assert.equal(lookupJapanChassisDrive('Honda','RE4',[{make:'Honda',chassisCode:'RE4',drives:['awd'],complete:false}]),undefined);
});
import {enrichJapanDrive} from '../apps/web/lib/catalog/japan-drive';
test('older official tables and electric manufacturer types resolve the displayed drivetrain',()=>{
 for(const [make,code,drive] of [['BMW','ZAA-72AW44','rwd'],['BMW','ABA-VA20','rwd'],['AUDI','ABA-4LBHKS','awd'],['Audi','8KCAB','fwd'],['Honda','RM7','fwd'],['Honda','CL9','fwd'],['Nissan','DBA-E11','fwd'],['Ford','ABA-WF0SFJ','fwd'],['Mitsubishi','ZAA-HD4W','rwd'],['Citroën','B75F01S','fwd'],['Renault','DZF4R','fwd'],['Citroen','ABA-A55F01','fwd'],['Citroen','ABA-A5HM01','fwd']] as const){
  assert.equal(lookupJapanChassisDrive(make,code),drive);
  assert.equal(enrichJapanDrive({market:'japan',make,chassisCode:code}).drive,drive);
 }
 assert.equal(lookupJapanChassisDrive('Suzuki','CBA-HA24S'),undefined);
});
test('reviewed CR-V codes enrich saved offers without guessing the shared Alto code',()=>{
 const o={market:'japan',make:'Honda',model:'CR-V',year:2009,chassisCode:'DBA-RE4'};
 assert.equal(enrichJapanDrive(o).drive,'awd');
 assert.equal(enrichJapanDrive({...o,chassisCode:'RE3'}).drive,'fwd');
 assert.equal(enrichJapanDrive({...o,trim:'4WD FWD'}).drive,undefined);
 assert.equal(enrichJapanDrive({...o,trim:'2WD'}).drive,undefined);
 assert.equal(enrichJapanDrive({...o,drive:'rwd'}).drive,'rwd');
 assert.equal(enrichJapanDrive({...o,operational:{raw:{sourceDrive:'FF'}}}).drive,'fwd');
 assert.equal(lookupJapanChassisDrive('Honda','ZAA-ZC7'),'rwd');
});

test('full Alfa variant suffixes and factory drivetrains are preserved in lookup and classification',()=>{
 for(const [make,code,drive] of [['Alfa Romeo','939EXB1B 19','fwd'],['Alfa Romeo','939EXG2B 28','awd'],['Alfa Romeo','949AXP1A','rwd'],['Alfa Romeo','949AXN1A','rwd'],['Alfa Romeo','949AXM2A','awd'],['Alfa Romeo','949AXL2A','awd'],['ISUZU','LDF-JVWE25','rwd'],['PEUGEOT','3LA-P545G06H','fwd']] as const){
  assert.equal(lookupJapanChassisDrive(make,code),drive);
  assert.equal(enrichJapanDrive({market:'japan',make,chassisCode:code}).drive,drive);
 }
 for(const code of ['939EXB1B','939EXG2B','949AXH2A','949AXA2A']) assert.equal(lookupJapanChassisDrive('Alfa Romeo',code),undefined);
});

test('new factory and CEV types enrich the displayed drivetrain',()=>{
 for(const [make,code,drive] of [['Alpina','3CA-3U40','awd'],['Alpina','5U20','awd'],['Alpina','5U40','awd'],['Maserati','MGR20A','awd'],['Maserati','MGR20C','awd'],['Maserati','MGR30','awd'],['Alfa Romeo','939EXN1B 57','fwd'],['Maserati','7AA-MG20','rwd'],['Maserati','MG30A','rwd'],['Maserati','MG30C','rwd'],['Maserati','MG30D','rwd'],['Maserati','MG30AA','awd'],['Ford','ABA-1FMHK9','fwd'],['Tesla','ZAA-YL1YT','rwd'],['BMW','DLA-8E20','rwd'],['Audi','8EALT','fwd'],['Lamborghini','ZLDHU','awd']] as const){
  assert.equal(lookupJapanChassisDrive(make,code),drive);
  assert.equal(enrichJapanDrive({market:'japan',make,chassisCode:code}).drive,drive);
 }
 assert.equal(lookupJapanChassisDrive('Maserati','MGR20'),undefined);
 assert.equal(lookupJapanChassisDrive('Tesla','YL3YT'),undefined);
});
