import test from 'node:test';
import assert from 'node:assert/strict';
import {inventoryScope,inventoryOptions,combineInventory} from '../apps/web/components/catalog/MarketFilterInventory';
import {inventorySpellings} from '../apps/web/lib/catalog/model-discovery-spelling';
import {createModelSuggestionSearch,marketModelChoices} from '../apps/web/lib/catalog/model-suggestion-search';
import {matchesCatalogDiscoveryModel} from '../apps/web/lib/catalog/model-discovery-query';

test('market controls expose only inventory values and never fill an empty list from defaults',()=>{
 const any={value:'',label:'Все'}, diesel={value:'diesel',label:'Дизель'};
 const data=combineInventory([{makes:['Lexus'],models:[{make:'Lexus',model:'NX'}],fuels:['gasoline']}]);
 assert.deepEqual(inventoryOptions([any,diesel],data.fuels).map(o=>o.value),['','gasoline']);
 assert.deepEqual(inventoryOptions([any,diesel],data.drives),[any]);
 assert.equal(inventoryScope('korea|china',''),'china|korea');
 assert.equal(inventoryScope('','green'),'green');
});
test('local model aliases retain original identities, including accents and plus badges',()=>{
 const models=['NX','GLA','P7','P7+','Coupé','黄海·大牛'];
 const search=createModelSuggestionSearch({allowSingleLetter:true,version:1,brands:[],models:models.map(model=>['Example',model,inventorySpellings(model),1])});
 for(const [query,name] of [['никс','NX'],['Coupe','Coupé'],['huang hai da niu','黄海·大牛'],['P7+','P7+']]){
  assert.equal(marketModelChoices(search(query,''),query)[0]?.model,name,query);
  assert.ok(matchesCatalogDiscoveryModel(name,query,'Example'),query);
 }
 assert.equal(search('G-Class','').length,0);
});
