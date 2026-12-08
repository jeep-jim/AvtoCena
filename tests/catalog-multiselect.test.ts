import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogSearchProjectionMatches} from '../apps/web/lib/catalog/storage';
import {filterGreenCorner} from '../apps/web/lib/catalog/green-corner-search';
import {ajesQuery} from '../apps/web/lib/catalog/ajes-query';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {catalogFilterOptions} from '../apps/web/lib/catalog/filter-options';
import {matchesFuelFilter,isElectrifiedFilter} from '../apps/web/lib/catalog/fuel-filter';
const selection={bodyType:'sedan|hatchback',transmission:'automatic|cvt',fuel:'petrol|diesel',drive:'fwd|awd'};
const first:any={id:'green-123',market:'japan',make:'Honda',model:'STEPWGN',year:2024,bodyType:'sedan',transmission:'automatic',fuel:'petrol',drive:'fwd'};
const second:any={...first,id:'green-124',bodyType:'hatchback',transmission:'cvt',fuel:'diesel',drive:'awd'};
test('all six projection markets and Green Corner OR each field and AND across fields',()=>{
 for(const market of ['japan','china','korea','uae','europe','georgia']){
  for(const row of [first,second])assert.equal(catalogSearchProjectionMatches({...row,market},selection),true,market);
  for(const change of [{bodyType:'coupe'},{transmission:'manual'},{fuel:'electric'},{drive:'rwd'}])assert.equal(catalogSearchProjectionMatches({...first,...change,market},selection),false,market+JSON.stringify(change));
 }
 assert.deepEqual(filterGreenCorner([first,second,{...first,id:'green-125',drive:'rwd'}],selection).map(x=>x.id),['green-123','green-124']);
});
test('both Japan AJ tables expand validated unions and reject invalid gearbox codes',()=>{
 for(const table of ['stats','main'] as const){
  const sql=ajesQuery({table,fuel:selection.fuel,transmission:selection.transmission,drive:selection.drive}).sql;
  assert.match(sql,/time in \('P','D'\)/);assert.match(sql,/kpp in \('AT','CVT'\)/);
  assert.equal(sql,ajesQuery({table,fuel:selection.fuel,transmission:selection.transmission}).sql,'a drive union keeps all ordinary candidates for local classification');
  assert.doesNotMatch(sql,/\bpriv\b/i);
  assert.throws(()=>ajesQuery({table,drive:'fwd|unknown'}),/ajes_invalid_query/);
  assert.doesNotMatch(sql,/grade regexp/,'text classification is independent of supplier regular-expression semantics');
  assert.throws(()=>ajesQuery({table,fuel:"petrol|x' OR 1=1"}),/ajes_invalid_query/);
  assert.throws(()=>ajesQuery({table,transmission:'IAT'}),/ajes_invalid_query/,'source-specific Green code is not a normalized gearbox type');
 }
 for(const table of ['china','korea'])assert.throws(()=>ajesQuery({table,fuel:selection.fuel,transmission:selection.transmission,drive:selection.drive}),/ajes_invalid_query/);
 const filter=ajesResultFilter({bodyType:selection.bodyType});assert.equal(filter.matches(first),true);assert.equal(filter.matches(second),true);assert.equal(filter.matches({...first,bodyType:'coupe'}),false);
});
test('option lists retain separate selected values, scalar links and combined electric choices',()=>{
 assert.deepEqual(catalogFilterOptions([{value:'',label:'Любая'},{value:'automatic',label:'Автомат'},{value:'cvt',label:'Вариатор'}],[],selection.transmission).map(x=>x.value),['','automatic','cvt']);
 assert.equal(matchesFuelFilter('hybrid','petrol|electrified'),true);assert.equal(matchesFuelFilter('diesel','petrol|electrified'),false);
 assert.equal(isElectrifiedFilter('electric|hybrid'),true);assert.equal(isElectrifiedFilter('petrol|electric'),false);
 assert.equal(catalogSearchProjectionMatches(first,{transmission:'automatic'}),true);
});
