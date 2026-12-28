import {searchRussianCities,cityParam,readCityParam} from '../apps/web/lib/location/cities.ts';
import {swapKeys,nearPrefix} from '../apps/web/lib/search-layout.ts';
import {createModelSuggestionSearch,typedModelSelection} from '../apps/web/lib/catalog/model-suggestion-search.ts';
import {catalogBrandMatches} from '../apps/web/lib/catalog/brands.ts';
import assert from 'node:assert/strict';
for(const q of ['Novokuznetsk','yjdjrepu','новокузнецк','Новокузнец','Novokuznetsk','Novokuznesk']){
 console.log(q, searchRussianCities(q)[0]?.city);
 assert.equal(searchRussianCities(q)[0]?.city,'Новокузнецк');
}
assert.equal(cityParam('Новокузнецк'),'novokuznetsk');
assert.equal(readCityParam('novokuznetsk'),'Новокузнецк');
assert.equal(readCityParam('Новокузнецк'),'Новокузнецк');
assert.ok(catalogBrandMatches("Toyota",swapKeys('ещнщеф')));
assert.equal(swapKeys('ещнщеф'),'toyota');
assert.ok(nearPrefix('toyota','toytoa'));
const find=createModelSuggestionSearch({version:1,brands:[],models:[['Toyota','Camry',[],1],['Toyota','Celica',[],1]]});
for(const q of ['сфькн','camry','camri'])assert.equal(find(q)[0]?.model,'Camry');
assert.equal(typedModelSelection('сфькн',find('сфькн'),false,true),'Camry');
console.log('passed');