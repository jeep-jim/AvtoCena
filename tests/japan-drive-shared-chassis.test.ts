import test from 'node:test';
import assert from 'node:assert/strict';
import {sharedOfferChassis,sharedChassisDecision} from '../apps/web/lib/encyclopedia/shared-chassis-drive';
import {japanChassisDriveRows,lookupJapanChassisDrive} from '../apps/web/lib/encyclopedia/japan-chassis-drive';
import {applyEncyclopediaCalculation,compileModelFacts,checksum,type CalculationIndex} from '../apps/web/lib/encyclopedia/calculation-index';
import {enrichJapanDrive} from '../apps/web/lib/catalog/japan-drive';
import {GREEN_CORNER_SOURCE} from '../apps/web/lib/catalog/green-corner-contract';

const targets=[...['china','korea','uae','europe','georgia'].map(market=>({market,sourceId:'ordinary'})),
 {market:'japan',sourceId:GREEN_CORNER_SOURCE},{market:'japan',sourceId:'ajes_japan_feed'}];
const resolve=(o:any,index:CalculationIndex|null=null)=>o.sourceId==='ajes_japan_feed'
 ?applyEncyclopediaCalculation(enrichJapanDrive(o,index),index):applyEncyclopediaCalculation(o,index);
const base={make:'Honda',model:'CR-V',year:2016,chassisCode:'DBA-RE4',totalRub:1000000};
test('reviewed type codes fill all seven markets without moving the price or changing the source offer',()=>{
 for(const target of targets){
  const input={...base,...target};
  const result=resolve(input);
  assert.equal(result.drive,'awd',target.sourceId+target.market);
  assert.equal(result.totalRub,input.totalRub);
  assert.ok(!Object.hasOwn(input,'drive'));
  assert.equal(resolve({...input,drive:'fwd'}).drive,'fwd');
  assert.equal(resolve({...input,chassisCode:'RE3'}).drive,'fwd');
  assert.equal(resolve({...input,make:'Toyota',model:'Yaris Cross',year:2022,chassisCode:'MXPJ10'}).drive,'fwd');
  assert.equal(resolve({...input,make:'Toyota',model:'Yaris Cross',year:2022,chassisCode:'MXPJ15'}).drive,'awd');
  assert.equal(resolve({...input,make:'Audi',chassisCode:'FU20'}).drive,undefined);
  assert.equal(resolve({...input,make:'Mazda',chassisCode:'RE4'}).drive,undefined);
  assert.equal(resolve({...input,chassisCode:'ABC-RE4'}).drive,undefined);
  assert.equal(resolve({...input,chassisCode:'RE4-1201452'}).drive,undefined);
  assert.equal(resolve({...input,trim:'2WD'}).drive,undefined);
  assert.equal(resolve({...input,editorialSpecifications:{drive:'rwd'}}).drive,undefined);
 }
});
test('the complete reviewed registry remains usable with flags for incomplete and conflicting types',()=>{
 let checked=0;
 for(const row of japanChassisDriveRows()){
  const expected=lookupJapanChassisDrive(row.make,row.chassisCode);
  assert.equal(sharedChassisDecision(row,null).drive,expected,row.make+' '+row.chassisCode);
  if(expected)checked++;
 }
 assert.equal(checked,2510);
});
test('only a named chassis qualifies, and conflicting codes or contradictory input stop propagation',()=>{
 const green={...base,market:'japan',sourceId:GREEN_CORNER_SOURCE,chassisCode:undefined};
 const specs=(name:string,value:string)=>({sourceSpecifications:{groups:[{items:[{name,value}]}]}});
 assert.equal(resolve({...green,operational:specs('Код кузова','DBA-RE4')}).drive,'awd');
 for(const name of ['VIN','Код модели','Номер рамы'])assert.equal(resolve({...green,operational:specs(name,'RE4')}).drive,undefined);
 assert.equal(sharedOfferChassis({...base,operational:specs('Код кузова','RE3')}),'');
 for(const op of [{sourceDriveEvidence:{status:'ambiguous',rawValue:'2WD'}},{semanticEvidence:{drive:{status:'conflict'}}},{raw:{sourceDrive:'2WD'}}])
  assert.equal(resolve({...base,market:'korea',operational:op}).drive,undefined);
});
function facts(values:Array<string|undefined>,markets=['korea']):CalculationIndex{
 const models={x:compileModelFacts({id:'m',make:'Fixture',model:'Car',revision:'r',variants:values.map((drive,i)=>({
  id:String(i),year:2023,trim:'T'+i,chassisCode:'X59Z',drive,status:'review',
  researchEvidence:{checkedIdentity:{make:'Fixture',model:'Car',year:2023,trim:'T'+i},fields:['drive'],values:{drive},
   source:{type:'manufacturer',url:'https://example.invalid/drive',markets}},
 }))})};
 return {version:1,digest:checksum(models),manifestDigest:'m',createdAt:'now',models};
}
test('exact annual identity can be shared but an unknown sibling, mismatch or conflict cannot',()=>{
 for(const target of targets){
  const o={...target,make:'Fixture',model:'Car',year:2023,chassisCode:'X59Z'};
  assert.equal(resolve(o,facts(['rwd','rwd'])).drive,'rwd');
  assert.equal(resolve(o,facts(['rwd','awd'])).drive,undefined);
  assert.equal(resolve(o,facts(['rwd',undefined])).drive,undefined);
  for(const patch of [{make:'Other'},{model:'Other'},{year:2024},{chassisCode:'X59'}])
   assert.equal(resolve({...o,...patch},facts(['rwd'])).drive,undefined);
 }
});

test('private review conflicts override an otherwise known registry code in all seven markets',async()=>{
 const {bindSharedChassis}=await import('../apps/web/lib/encyclopedia/shared-chassis-drive');
 const index=facts(['awd']);
 const row={make:'Honda',model:'CR-V',year:2016,chassisCode:'RE4',drive:null,status:'review'};
 bindSharedChassis(index,{version:1,kind:'shared-chassis-drive',manifestDigest:'m',rows:[row]});
 for(const target of targets){
  assert.equal(resolve({...base,...target},index).drive,undefined);
  assert.equal(resolve({...base,...target,year:2017},index).drive,'awd');
  assert.equal(resolve({...base,...target,drive:'rwd'},index).drive,'rwd');
 }
});

test('a lone saved observation cannot turn an ambiguous type into a drivetrain via the ordinary pricing bridge',async()=>{
 const {modelKey}=await import('../apps/web/lib/encyclopedia/calculation-index');
 const make='Suzuki',model='Alto',year=2023,chassisCode='HA37S';
 const models={[modelKey(make,model)]:compileModelFacts({id:'model',revision:'r',make,model,
  variants:[{id:'single',year,trim:'S',chassisCode,drive:'fwd',markets:['europe'],status:'observed'}]})};
 const index={version:1 as const,models,digest:checksum(models),createdAt:'now',manifestDigest:'a'};
 for(const target of targets)assert.equal(resolve({...target,make,model,year,operational:{chassisCode}},index).drive,undefined);
});
