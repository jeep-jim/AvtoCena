import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogDiscoveryCandidates,matchesCatalogDiscoveryFamily,matchesCatalogDiscoveryModel,matchingCatalogModelPairs} from '../apps/web/lib/catalog/model-discovery-query';

const pairs=[
  {make:'Toyota',model:'Yaris'}, {make:'Toyota',model:'Yaris Cross'},
  {make:'Toyota',model:'Yaris L'}, {make:'Toyota',model:'GR Yaris'},
  {make:'Aixam',model:'Cross'}, {make:'Toyota',model:'Corolla Cross'},
  {make:'Citroen',model:'C3 Aircross'}, {make:'Opel',model:'Crossland'},
  {make:'DS',model:'DS 3 Crossback'}, {make:'Fixture Make',model:'InventoryOnly Cross'},
  {make:'Hyundai',model:'Avante'}, {make:'Audi',model:'A2'}, {make:'Audi',model:'A20'},
  {make:'BMW',model:'X5'}, {make:'BMW',model:'X50'}, {make:'BMW',model:'X5M'},
];
const directory=[
  {make:'Toyota',model:'Yaris',aliases:[],makeAliases:[]},
  {make:'Aixam',model:'Cross',aliases:[],makeAliases:[]},
  {make:'Hyundai',model:'Avante',aliases:['Elantra'],makeAliases:['Хендэ']},
];
const names=(rows:typeof pairs)=>rows.map(row=>row.make+':'+row.model);

test('all saved family names remain discoverable despite an exact shorter directory entry',()=>{
  for(const query of ['ярис','Yaris','YARIS'])assert.deepEqual(names(matchingCatalogModelPairs(pairs,directory,query)),names(pairs.slice(0,4)),query);
  for(const query of ['кросс','Cross','cross'])assert.deepEqual(names(matchingCatalogModelPairs(pairs,directory,query)),names([pairs[1],...pairs.slice(4,10)]),query);
  assert.deepEqual(names(matchingCatalogModelPairs(pairs,directory,'Cross',['Toyota'])),names([pairs[1],pairs[5]]));
  assert.deepEqual(names(matchingCatalogModelPairs(pairs,directory,'ярис|Cross',['Toyota','Aixam'])),names(pairs.slice(0,6)));
});

test('discovery and explicit alias families are different from technical identity or typo correction',()=>{
  assert(matchesCatalogDiscoveryModel('Yaris Cross','ярис кросс','Toyota'));
  assert(matchesCatalogDiscoveryModel('Ярис Кросс','Yaris Cross','Toyota'));
  assert(matchesCatalogDiscoveryModel('Yaris Cross','Cross Yaris','Toyota'));
  assert(matchesCatalogDiscoveryModel('Aircross','кросс','Citroen'));
  assert(matchesCatalogDiscoveryModel('Crossland','Cross','Opel'));
  assert(matchesCatalogDiscoveryModel('DS 3 Crossback','crossb','DS'));
  assert(!matchesCatalogDiscoveryModel('Corolla Cross','Corolla Z','Toyota'));
  assert(!matchesCatalogDiscoveryModel('Corolla','Corolxa','Toyota'));
  assert(!matchesCatalogDiscoveryFamily('Aircross','Cross','Citroen'));
  assert(matchesCatalogDiscoveryFamily('Ярис Кросс Hybrid','Yaris Cross','Toyota'));
  assert.deepEqual(names(matchingCatalogModelPairs(pairs,directory,'Элантра')),names([pairs[10]]));
  assert.deepEqual(matchingCatalogModelPairs(pairs,directory,'Элантра',['Toyota']),[]);
  assert(catalogDiscoveryCandidates(directory,'Элантра',['Хендэ']).some(row=>row.make==='Hyundai'&&row.model==='Avante'));
});

test('numeric token boundaries and recognized source names survive discovery normalization',()=>{
  for(const [model,query,expected] of [
    ['A2','A 2',true],['A2L','A2',true],['A20','A2',false],['A2Z4','A2',false],
    ['X5','х5',true],['X5M','X5',true],['X50','X5',false],['MX5','X5',false],
    ['3 Series','3',true],['330','3',false],['Q2 L','Q2',true],['Q20','Q2',false],
  ] as const)assert.equal(matchesCatalogDiscoveryModel(model,query),expected,model+' / '+query);
  assert(matchesCatalogDiscoveryModel('STEPWGN','STEP WAGON','Honda'));
  assert(matchesCatalogDiscoveryModel('First Love','Jolion','Haval'));
  assert.equal(matchingCatalogModelPairs(pairs,directory,'A2')[0].model,'A2');
  assert.equal(matchingCatalogModelPairs(pairs,directory,'A2').length,1);
  assert.deepEqual(names(matchingCatalogModelPairs(pairs,directory,'X5')),names([pairs[13],pairs[15]]));
});

test('queries cannot silently become an empty filter and complete inventory has no discovery cap',()=>{
  for(const query of ['',' ','|','---','%','不存在的车型'])assert.deepEqual(matchingCatalogModelPairs(pairs,directory,query),[],JSON.stringify(query));
  const all=Array.from({length:1205},(_,i)=>({make:i%2?'One':'Two',model:'Model'+i+' Cross',aliases:[],makeAliases:[]}));
  assert.equal(matchingCatalogModelPairs(all,all,'кросс').length,1205);
  assert.equal(matchingCatalogModelPairs(all,[],'Cross').length,1205,'inventory alone is sufficient');
  assert.equal(matchingCatalogModelPairs(all,all,'Cross',['One']).length,602);
  assert.equal(catalogDiscoveryCandidates(all,'Cross').length,1205);
});
