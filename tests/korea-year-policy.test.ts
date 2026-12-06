import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalogInventoryAgeDecision as age,catalogVehicleExcluded} from '../apps/web/lib/catalog/inventory-admission';
import {catalogMinYearForMarket,isCatalogYearAllowed} from '../apps/web/lib/catalog/offer-quality';
import {KOREA_MIN_MODEL_YEAR} from '../apps/web/lib/catalog/korea-year-policy';

const now=new Date('2026-12-03T17:30:00Z');

test('Korea 2015 boundary applies to publication and retained inventory independently of a rolling six-year window',()=>{
  assert.equal(KOREA_MIN_MODEL_YEAR,2015);
  assert.equal(catalogMinYearForMarket('korea'),2015);
  for(const year of [2015,2019,2020,2026]){
    assert.equal(isCatalogYearAllowed(year,'korea'),true);
    assert.deepEqual(age({market:'korea',year,productionDate:`${year}-01-01`},now),{eligible:true,basis:'korea_2015'});
  }
  for(const year of [2014,0,NaN,2015.5])assert.equal(age({market:'korea',year},now).eligible,false);
  assert.equal(age({market:'korea',year:2015},new Date('2027-12-03T17:30:00Z')).eligible,true);
});

test('the new Korea lower boundary does not admit future source years or dates',()=>{
  for(const row of [{year:2027},{year:2026,productionDate:'2026-12-05'},{year:2026,productionDate:'2027-01'}]){
    assert.equal(age({market:'korea',...row},now).eligible,false);
  }
  assert.equal(age({market:'korea',year:2026,productionDate:'2026-12-04'},now).eligible,true);
  assert.equal(age({market:'korea',year:2026,productionDate:'2026-12'},now).eligible,true);
});

test('China, Japan, other-market age and vehicle-type protections retain their boundaries',()=>{
  assert.equal(age({market:'china',year:2014},now).eligible,true);
  assert.equal(age({market:'china',year:2013},now).eligible,false);
  assert.equal(age({market:'japan',year:2008},now).eligible,true);
  assert.equal(age({market:'japan',year:2007},now).eligible,false);
  assert.equal(age({market:'europe',year:2015},now).eligible,false);
  assert.equal(age({market:'georgia',year:2014},now).eligible,false);
  assert.equal(age({market:'georgia',year:2015},now).eligible,true);
  assert.equal(catalogVehicleExcluded({market:'korea',year:2015,bodyType:'truck'}),true);
});

test('the existing Korea year filter uses the same lower boundary',()=>{
  const source=readFileSync('apps/web/components/catalog/CatalogFilters.tsx','utf8');
  assert.match(source,/draft\.market === "korea" \? KOREA_MIN_MODEL_YEAR/);
});
