import assert from 'node:assert/strict';
import test from 'node:test';
import {createSourceTitleIdentityResolver} from '../apps/web/lib/catalog/source-title-identity';
import {isCatalogBrandPlaceholder, publicCatalogIdentityFacets} from '../apps/web/lib/catalog/brands';
import {catalogOfferTitle} from '../apps/web/lib/catalog/presentation';
import {createModelSuggestionSearch} from '../apps/web/lib/catalog/model-suggestion-search';

export const models = [
  {make:'Fiat',model:'500',aliases:[],makeAliases:[]},
  {make:'Fiat',model:'500 X',aliases:[],makeAliases:[]},
  {make:'Fiat',model:'500 L',aliases:[],makeAliases:[]},
  {make:'Fiat',model:'500 Abarth',aliases:[],makeAliases:[]},
  {make:'Toyota',model:'Yaris Cross',aliases:[],makeAliases:[]},
];
const resolve = createSourceTitleIdentityResolver(models);
const observed = {id:'541b3819536348dc6d16b1c7',sourceOfferId:'60564485047520',market:'europe',
  make:'Other',model:'Other',year:2023,engineCc:1248,powerHp:95,mileageKm:99000,
  sourceTitle:'Other Fiat 500X 1.3 MJet Telecamera'};

test('observed Europe Other card recovers Fiat 500 X only from its saved title and exact directory',()=>{
  const before=structuredClone(observed);
  assert.deepEqual(resolve(observed),{make:'Fiat',model:'500 X'});
  assert.deepEqual(observed,before);
  assert.equal(catalogOfferTitle({...observed,...resolve(observed)}),'Fiat 500 X');
  assert.equal(resolve({...observed,sourceTitle:'Other 2023 1248cc 95hp'}),null);
});

test('verified market spelling merges the two Fiat 500X headlines and handles a repeated Fiat before Doblo',()=>{
  const recover=createSourceTitleIdentityResolver(models,[{make:'Fiat',model:'500X'},{make:'Fiat',model:'NotInDirectory'}]);
  for(const sourceTitle of [observed.sourceTitle,'Other Fiat 500X 1.3 MultiJet 2022'])
    assert.deepEqual(recover({...observed,sourceTitle}),{make:'Fiat',model:'500X'});
  const partial={make:'Fiat',model:'Other',sourceTitle:'Fiat FIAT Doblo Doblò MAXI 1.6 MJT 105CV N1'};
  assert.deepEqual(recover(partial),{make:'Fiat',model:'Doblo'});
  assert.deepEqual(recover({...partial,sourceTitle:'Fiat Doblò MAXI'}),{make:'Fiat',model:'Doblo'});
  for(const sourceTitle of ['Fiat NotInDirectory','Fiat Ford Doblo','Fiat FIAT FIAT Doblo','Fiat Doblo или Toyota Yaris Cross'])
    assert.equal(recover({...partial,sourceTitle}),null,sourceTitle);
});

test('title identity recovery preserves filled fields and rejects source contradictions',()=>{
  assert.deepEqual(resolve({...observed,make:'FIAT'}),{make:'FIAT',model:'500 X'});
  assert.equal(resolve({...observed,make:'Toyota'}),null);
  assert.equal(resolve({...observed,model:'500'}),null);
  assert.equal(resolve({...observed,make:'Toyota',model:'Yaris Cross'}),null);
  assert.equal(resolve({...observed,operational:{sourceTitle:'Other Fiat 500 L 1.3'}}),null);
});

test('only an anchored unambiguous complete model name can fill placeholders',()=>{
  for(const sourceTitle of ['Buy a Fiat 500X now','Other Fiat 500XX 1.3','Other Fiat 500X / Fiat 500 L','Other Fiat 500X or Toyota Yaris Cross','Other Unknown'])
    assert.equal(resolve({...observed,sourceTitle}),null,sourceTitle);
  assert.deepEqual(resolve({...observed,sourceTitle:'Others Fiat 500 Abarth 1.4'}),{make:'Fiat',model:'500 Abarth'});
  const ambiguous=createSourceTitleIdentityResolver([...models,{make:'Fiat',model:'Different model',aliases:['500X'],makeAliases:[]}]);
  assert.equal(ambiguous(observed),null);
});

test('Prius and Prius+ stay distinct and conflicting aliases never depend on directory order',()=>{
  const rows=[{make:'Toyota',model:'Prius',aliases:[],makeAliases:[]},{make:'Toyota',model:'Prius+',aliases:[],makeAliases:[]}];
  const input={make:'Other',model:'Other',sourceTitle:'Toyota Prius+ 1.8'};
  const resolver=createSourceTitleIdentityResolver(rows);
  assert.deepEqual(resolver(input),{make:'Toyota',model:'Prius+'});
  assert.equal(resolver({...input,model:'Prius'}),null);
  assert.equal(createSourceTitleIdentityResolver(rows.slice(0,1))(input),null,'an unknown plus suffix is not the base model');
  assert.equal(resolver({...input,sourceTitle:'Toyota Prius + 1.8'}),null,'a spaced unresolved plus suffix is not the base model');
  const conflicting=[{...rows[0],aliases:['Prius+']},rows[1]];
  assert.equal(createSourceTitleIdentityResolver(conflicting)(input),null);
  assert.equal(createSourceTitleIdentityResolver(conflicting.toReversed())(input),null);
});

test('unknown identity labels stay neutral without dropping a vehicle or inventing a brand',()=>{
  for(const value of ['Other','Others','UNKNOWN','UEBRIGE (SIEHE TYP)','ETC.','Прочее','Другое','—',''])assert(isCatalogBrandPlaceholder(value),value);
  for(const value of ['Fiat','Abarth','Smart','Great Wall','Think'])assert(!isCatalogBrandPlaceholder(value),value);
  for(const market of ['china','europe','korea','uae','japan','georgia'])
    assert.doesNotMatch(catalogOfferTitle({...observed,market,sourceTitle:'Other',trim:'Other'}),/Other|Прочее оснащение/i);
  assert.equal(catalogOfferTitle({market:'uae',make:'Others',model:'Vespa Sprint Sport 50 Justin Bieber Edition',trim:'Others'}),'Vespa Sprint Sport 50 Justin Bieber Edition');
  const facets={makes:['Fiat','Other','Others'],models:[{make:'Fiat',model:'500 X'},{make:'Fiat',model:'Other'},{make:'Other',model:'Other'}],total:3};
  assert.deepEqual(publicCatalogIdentityFacets(facets),{makes:['Fiat'],models:[{make:'Fiat',model:'500 X'}],total:3});
  assert.equal(facets.models.length,3);
  const search=createModelSuggestionSearch({version:1,models:[['Fiat','500 X',[],1],['Other','Other',[],1],['Fiat','Others',[],1]],brands:[]});
  assert.deepEqual(search('','',10).map(row=>[row.make,row.model]),[['Fiat','500 X']]);
});
