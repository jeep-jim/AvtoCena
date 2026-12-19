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
