import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogInventoryAgeDecision as age,catalogVehicleExcluded} from '../apps/web/lib/catalog/inventory-admission';
import {catalogMinYearForMarket,isCatalogYearAllowed} from '../apps/web/lib/catalog/offer-quality';
import {GEORGIA_MIN_MODEL_YEAR} from '../apps/web/lib/catalog/georgia-year-policy';

const now=new Date('2026-12-05T00:00:00Z');
test('Georgia retains every known year from 2015 independently of a rolling six-year window',()=>{
 assert.equal(GEORGIA_MIN_MODEL_YEAR,2015);assert.equal(catalogMinYearForMarket('georgia'),2015);
 for(const year of [2015,2016,2019,2020,2026]){
  assert.equal(isCatalogYearAllowed(year,'georgia'),true);
  assert.deepEqual(age({market:'georgia',year,productionDate:`${year}-01-01`},now),{eligible:true,basis:'georgia_2015'});
 }
 for(const year of [2014,0,NaN,2015.5])assert.equal(age({market:'georgia',year},now).eligible,false);
 assert.equal(age({market:'georgia',year:2015},new Date('2030-12-05T00:00:00Z')).eligible,true);
});
test('Georgia fixed lower year does not make future, missing or commercial vehicle records eligible',()=>{
 for(const row of [{year:2027},{year:2026,productionDate:'2026-12-06'},{year:2026,productionDate:'2027-01'},{year:null},{}])assert.equal(age({market:'georgia',...row},now).eligible,false);
 assert.equal(age({market:'georgia',year:2026,productionDate:'2026-12-05'},now).eligible,true);
 assert.equal(catalogVehicleExcluded({market:'georgia',year:2015,bodyType:'truck'}),true);
});
test('Georgia year policy leaves accepted China, Japan, Korea and rolling Europe boundaries intact',()=>{
 for(const [market,minimum] of [['china',2014],['japan',2008],['korea',2015]] as const){
  assert.equal(age({market,year:minimum},now).eligible,true);assert.equal(age({market,year:minimum-1},now).eligible,false);
 }
 assert.equal(age({market:'europe',year:2015},now).eligible,false);
 assert.equal(age({market:'uae',year:2015},now).eligible,false);
});
