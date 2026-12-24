import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogTypedModelSelection} from '../apps/web/lib/catalog/catalog-model-text-selection';
import {matchingCatalogModelPairs} from '../apps/web/lib/catalog/model-discovery-query';
import {matchesCatalogModel} from '../apps/web/lib/catalog/model-filter';

const make='Mercedes-Benz';
const directory=[{make,model:'G-Class',aliases:['G 450 d','G 63 AMG','G 500','G-Klasse']}];
const pairs=['G 63 AMG','G 450','G 450 d','G500','G-Class','GLC 63','GLE 450 d','GLA 500','GLS 450','G 6300','G 5000'].map(model=>Object.freeze({make,model}));
const all=[...pairs,{make:'Other',model:'G 500'}];
const search=(term:string)=>matchingCatalogModelPairs(all,directory,term,[make]).map(row=>row.model);

test('the family filter includes individually listed badges without matching GL models or other makes',()=>{
 for(const query of ['G-Class','G Klasse','G-Class|G 63']){
  assert.deepEqual(search(query),['G 63 AMG','G 450','G 450 d','G500','G-Class']);
  assert.equal(matchingCatalogModelPairs(all,[],query).some(row=>row.make==='Other'),false);
 }
 assert.equal(matchesCatalogModel('G 63 AMG','G-Class',make),false,'technical identity does not change');
});
test('a badge cannot expand to all siblings through a shared directory alias',()=>{
 assert.deepEqual(search('G 63'),['G 63 AMG']);
 assert.deepEqual(search('G 63 AMG'),['G 63 AMG']);
 assert.deepEqual(search('G 500'),['G500']);
 assert.deepEqual(search('G 450 d'),['G 450 d']);
 assert.deepEqual(search('G450d|G 63'),['G 63 AMG','G 450 d']);
 assert.deepEqual(search('G 450'),['G 450','G 450 d']);
 assert.deepEqual(search('G 450 d|GLC 63'),['G 450 d','GLC 63']);
});
test('Apply keeps the badge instead of replacing it with a generic G-Class suggestion',()=>{
 const suggestions=[...directory,{make,model:'G 450'}];
 assert.deepEqual(catalogTypedModelSelection('G 450 d',suggestions,true),{model:'G 450 d',make:''});
 assert.deepEqual(catalogTypedModelSelection('G 450 d',[...suggestions,{make,model:'G 450 d'}],true),{model:'G 450 d',make});
 assert.deepEqual(catalogTypedModelSelection('G 63 AMG, G 450 d',suggestions,true,true,['G 63 AMG']),{model:'G 63 AMG|G 450 d',make:''});
});

import {createModelSuggestionSearch} from '../apps/web/lib/catalog/model-suggestion-search';
test('selected Mercedes series agree in picker and saved inventory, without sibling models',()=>{
 const models=['C 300','C350e','C-Class','CLA 250','CLK 320','AMG G63','G 500','GLC 300','GLE 350','G 5000','S 350','E220d'];
 const find=createModelSuggestionSearch({version:1,brands:[],models:models.map(model=>[make,model,[],1])});
 for(const [queries,expected] of [
  [['C','c','С','С-класс','C Class'],models.slice(0,3)],
  [['G','г','G-Klasse','Джи класс'],models.slice(5,7)],
  [['S'],['S 350']],[['Е'],['E220d']]
 ]){
  for(const query of queries){
   assert.deepEqual(find(query,make).map(row=>row.model).sort(),[...expected].sort(),query);
   assert.deepEqual(matchingCatalogModelPairs(models.map(model=>({make,model})),directory,query,[make]).map(row=>row.model),expected,query);
  }
 }
});

test('Mercedes G nicknames and one letter narrow the all-market picker and inventory identically',()=>{
 const expected=['G-Class','G 500','G 63 AMG','G-Klasse','AMG G63'];
 const models=['GL','ML','SL','AMG','CLA','CLE','CLS','GLA','GLB','GLC','GLE','GLS',...expected];
 const find=createModelSuggestionSearch({version:1,brands:[],models:models.map(model=>[make,model,[],1])});
 for(const query of ['g','г','Гелик','гелики','Гелендваген','геленваген','Geländewagen','G-Wagen']){
  assert.deepEqual(find(query,make).map(row=>row.model).sort(),[...expected].sort(),query);
  assert.deepEqual(matchingCatalogModelPairs(models.map(model=>({make,model})),directory,query,[make]).map(row=>row.model),expected,query);
  assert.deepEqual(matchingCatalogModelPairs([{make,model:'GLC'}],directory,query,[make]),[],query);
 }
});
