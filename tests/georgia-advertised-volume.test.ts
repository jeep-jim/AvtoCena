import assert from 'node:assert/strict';
import test from 'node:test';
import {georgiaAdvertisedVolume,georgiaAdvertisedFuel} from '../apps/web/lib/catalog/georgia-advertised-volume';

test('900410 display preserves advertised litres without changing the calculator input',()=>{
 const offer=Object.freeze({market:'georgia',fuel:'petrol',sourceEngineLitres:'1.3'});
 assert.equal(georgiaAdvertisedVolume(offer),'1,3 л');
 assert.equal('engineCc' in offer,false);
 assert.equal(georgiaAdvertisedVolume({...offer,sourceEngineLitres:'2.0'}),'2,0 л');
 for(const patch of [{engineCc:1297},{market:'japan'},{fuel:'electric'},{powertrainKind:'electric'}])
  assert.equal(georgiaAdvertisedVolume({...offer,...patch}),undefined);
 for(const sourceEngineLitres of [undefined,null,1.3,'0','1.3 l','1.3<img>','-1','1.300','1.3/1.5','1.3\n'])
  assert.equal(georgiaAdvertisedVolume({...offer,sourceEngineLitres}),undefined);
});

test('only provider-bound declarations appear separately from the editable fuel choice',()=>{
 const offer=Object.freeze({market:'georgia',sourceId:'autopapa_georgia_open',sourceFuelDeclaration:'petrol_gas'});
 assert.equal(georgiaAdvertisedFuel(offer),'Бензин / газ');
 const myAuto={...offer,sourceId:'myauto_georgia_list'};
 assert.equal(georgiaAdvertisedFuel(myAuto),'Бензин / газ');
 assert.equal(georgiaAdvertisedFuel({...myAuto,sourceFuelDeclaration:'hydrogen'}),'Водород');
 for(const patch of [{market:'japan'},{sourceId:'other'},{fuel:'lpg'},{powertrainKind:'electric'},
   {sourceFuelDeclaration:'hydrogen'},{sourceFuelDeclaration:'<img>'},{sourceFuelDeclaration:undefined}])
  assert.equal(georgiaAdvertisedFuel({...offer,...patch}),undefined);
 assert.equal(Object.hasOwn(offer,'fuel'),false);
});
