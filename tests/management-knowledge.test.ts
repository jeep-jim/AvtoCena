import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {LocalJsonStorage} from '../apps/web/lib/data';
import {managementParameters,managementDraft,rememberManagementCalculation,readManagementKnowledge,MANAGEMENT_KNOWLEDGE_PATH,attachManagementKnowledge} from '../apps/web/lib/catalog/management-knowledge';
import {modelKey} from '../apps/web/lib/encyclopedia/calculation-index';
import {offerPrecedentParameterDraft} from '../apps/web/lib/catalog/power30-precedent';
import {calculateOfferWithCustomerParametersDetailed} from '../apps/web/lib/catalog/customs-pricing';
import {validateCustomerParameters} from '../apps/web/lib/catalog/customer-parameters';
import {resetCatalogRateCache} from '../apps/web/lib/catalog/rates';
const donor:any={id:'donor',make:'Honda',model:'Vezel',year:2025,fuel:'petrol',engineCc:1600,powerHp:150,drive:'fwd',powertrainKind:'combustion'};
const fact:any={offerId:donor.id,version:'one',savedAt:'2026-10-26',savedBy:'staff',key:modelKey(donor.make,donor.model),year:2025,values:donor};
const index:any={version:1,revision:'one',models:{[fact.key]:{donor:fact}}};
test('one management save fills both owner examples across every market and future IDs',()=>{
 for(const market of ['china','japan','korea','uae','europe','georgia']){
  const one=managementParameters({...donor,id:'future-'+market,market,powerHp:undefined},index);
  assert.equal(one.powerHp,150);
  const two=managementParameters({...donor,id:'other-'+market,market,engineCc:undefined},index);
  assert.equal(two.engineCc,1600);
 }
 assert.equal(donor.powerHp,150);
});
test('known values, year, mechanical conflicts, weak matches and model identities are preserved',()=>{
 for(const override of [{powerHp:160},{drive:'awd'},{fuel:'hybrid'},{year:2024},{model:'Vezel+'},{engineCc:2000},{powerKw:130}])assert.deepEqual(managementParameters({...donor,id:'new',powerHp:undefined,...override},index),{});
 assert.deepEqual(managementParameters({id:'new',make:'Honda',model:'Vezel',year:2025,fuel:'petrol'},index),{});
 const conflict=structuredClone(index);conflict.models[fact.key].second={...fact,offerId:'second',values:{...donor,powerHp:180}};
 assert.equal(managementParameters({...donor,id:'new',powerHp:undefined},conflict).powerHp,undefined);
 const draft=managementDraft({powerHp:170,operational:{managementKnowledge:{parameters:{powerHp:150}}}},{powerHp:'170'});
 assert.equal(draft.powerHp,'170');
});
test('confirmed knowledge is durable, revisioned and reaches the actual price engine with a new seller price',async()=>{
 const map=new Map<string,any>();const today=new Date().toISOString().slice(0,10);
 const original=LocalJsonStorage.prototype.readJsonWithMeta;
 const read=mock.method(LocalJsonStorage.prototype,'readJsonWithMeta',async function(this:LocalJsonStorage,key:string,fallback:any){
  if(key.startsWith('knowledge/management-vehicle-parameters/'))return {found:map.has(key),etag:map.has(key)?'etag':undefined,value:structuredClone(map.get(key)??fallback)};
  if(key==='fees/exchange-rates.json')return {found:true,value:{updatedAt:today,...Object.fromEntries(Object.entries({CNY:12,USD:90,EUR:100,KRW:0.06,AED:25}).map(([currency,cbrRate])=>[currency,{currency,cbrRate,nominal:1,rateDate:today,rateSource:'cbr'}]))}};
  return original.call(this,key,fallback);
 });
 const write=mock.method(LocalJsonStorage.prototype,'writeJson',async(key:string,value:any)=>{assert.ok(key.startsWith('knowledge/management-vehicle-parameters/'));map.set(key,structuredClone(value));});
 resetCatalogRateCache();
 try{
  const record={version:'save1',savedAt:'2026-10-26T10:00:00Z',savedBy:'staff',draft:{year:'2025',fuel:'petrol',engineCc:'1600',powerHp:'150',vehicleCategory:'M1',deliveryCity:'Новокузнецк'}};
  await rememberManagementCalculation(donor,record);
  const stored=await readManagementKnowledge();assert.equal(stored.revision,'save1');assert.ok(map.has(MANAGEMENT_KNOWLEDGE_PATH));assert.equal(map.size,2);
  assert.equal(stored.models[fact.key].donor.values.deliveryCity,undefined);
  // A later feed page has different IDs and seller amounts. Read the persisted revision again.
  const sources=[
    ['china','che168_feed','CNY'], ['japan','ajes_japan_feed','JPY'],
    ['japan','akebono_green_japan_open','JPY'], ['korea','ajes_korea_feed','KRW'],
    ['uae','dubicars_feed','AED'], ['europe','mobile_de_open','EUR'],
    ['georgia','autopapa_georgia_open','USD'], ['georgia','myauto_georgia_list','GEL']
  ];
  const batch=sources.map(([market,sourceId,sourceCurrency],i)=>({...donor,id:'renewed-'+i,sourceOfferId:'new-'+i,
    market,sourceId,sourceCurrency,sourcePrice:71000+i,mileageKm:82000+i,powerHp:undefined,
    operational:{},catalogPricingMode:'seller'}));
  const snapshot=structuredClone(batch);
  const views:any[]=await attachManagementKnowledge(batch,true);
  assert.deepEqual(batch,snapshot);
  assert.equal(views.length,sources.length);
  for(const [i,view] of views.entries()){
    const facts=view.operational?.managementKnowledge?.parameters;
    assert.equal(facts?.powerHp,150,view.sourceId);
    for(const key of ['sourceCurrency','sourcePrice','mileageKm','totalRub','deliveryCity']){
      assert.equal(facts[key],undefined);
      assert.equal(view[key],snapshot[i][key]);
    }
    for(const conflict of [{year:2024},{drive:'awd'},{engineCc:2000},{fuel:'diesel'}])
      assert.equal(managementParameters({...snapshot[i],...conflict},stored).powerHp,undefined,view.sourceId+JSON.stringify(conflict));
  }
  const target:any={...donor,id:'fresh',market:'china',sourceId:'fixture',sourceOfferId:'fresh',sourcePrice:80000,sourceCurrency:'CNY',powerHp:undefined,catalogPricingMode:'seller'};
  const parameters=managementParameters(target,stored);const enriched={...target,operational:{managementKnowledge:{revision:stored.revision,parameters}}};
  const draft=offerPrecedentParameterDraft(enriched);assert.equal(draft.powerHp,'150');
  const japan={...enriched,id:'ajes-stats-fixture',market:'japan',sourceId:'ajes_japan_feed',operational:{...enriched.operational,raw:{sourcePower:'100,150'}}};
  assert.equal(offerPrecedentParameterDraft(japan).powerHp,'150','confirmed compatible input beats the first unconfirmed supplier alternative');
  const result=await calculateOfferWithCustomerParametersDetailed(enriched,validateCustomerParameters(draft));assert.equal(result.ok,true);
  const later=await calculateOfferWithCustomerParametersDetailed({...enriched,sourcePrice:100000},validateCustomerParameters(draft));assert.ok(result.ok&&later.ok&&later.calculation.totalRub>result.calculation.totalRub);
  assert.equal(target.powerHp,undefined);
  const stale:any={...target,drive:'awd',operational:{managementKnowledge:{revision:'old',parameters:{powerHp:999}}}};
  assert.equal((await attachManagementKnowledge([stale]))[0].operational.managementKnowledge,undefined);
  assert.deepEqual(managementParameters({id:'weak',make:'Honda',model:'Vezel',year:2025,fuel:'petrol',vehicleCategory:'M1'},stored),{});
  await rememberManagementCalculation(donor,{...record,version:'save2',savedAt:'2026-10-26T11:00:00Z',draft:{...record.draft,powerHp:'160'}});
  assert.equal((await readManagementKnowledge()).models[fact.key].donor.values.powerHp,160);assert.equal(map.size,3);
 }finally{read.mock.restore();write.mock.restore();resetCatalogRateCache();}
});

test('encyclopedia changes feed the same compatibility engine, retract cleared facts and expose card learning',async()=>{
 const {rememberEncyclopediaModel,encyclopediaWithManagement}=await import('../apps/web/lib/catalog/management-knowledge');
 const map=new Map<string,any>();
 const read=mock.method(LocalJsonStorage.prototype,'readJsonWithMeta',async(key:string,fallback:any)=>({found:map.has(key),etag:map.has(key)?'etag':undefined,value:structuredClone(map.get(key)??fallback)}));
 const write=mock.method(LocalJsonStorage.prototype,'writeJson',async(key:string,value:any)=>{map.set(key,structuredClone(value));});
 const record:any={id:'model',make:'Honda',model:'Vezel',photo:'',revision:'ency-1',updatedAt:'2026-10-27T10:00:00Z',editedBy:'owner',variants:[{id:'v1',year:2025,engineCc:1496,fuel:'petrol',drive:'fwd',powerHp:150,manualEditedAt:'now',markets:[],status:'review',observedCount:0}]};
 try{
  await rememberEncyclopediaModel(record);
  const first=await readManagementKnowledge();
  assert.equal(managementParameters({id:'target',make:'Honda',model:'Vezel',year:2025,engineCc:1496,fuel:'petrol',drive:'fwd'},first).powerHp,150);
  assert.equal(managementParameters({id:'target',make:'Honda',model:'Vezel',year:2025,engineCc:1496,fuel:'petrol',drive:'awd'},first).powerHp,undefined);
  assert.equal(managementParameters({id:'target',make:'Honda',model:'Vezel',year:2025,engineCc:1496,fuel:'petrol',powerHp:151},first).powerHp,undefined);
  await rememberEncyclopediaModel({...record,revision:'ency-2',updatedAt:'2026-10-27T11:00:00Z',variants:[]});
  assert.equal(managementParameters({id:'target',make:'Honda',model:'Vezel',year:2025,engineCc:1496,fuel:'petrol'},await readManagementKnowledge()).powerHp,undefined);
  await rememberEncyclopediaModel(record);assert.equal(managementParameters({id:'target',make:'Honda',model:'Vezel',year:2025,engineCc:1496,fuel:'petrol'},await readManagementKnowledge()).powerHp,undefined,'an older save cannot resurrect cleared facts');
  const learned:any={version:1,revision:'card',models:{'honda:vezel':{donor:{offerId:'donor',key:'honda:vezel',year:2025,values:{engineCc:1496,fuel:'petrol',powerHp:150},savedAt:'2026-10-27',savedBy:'owner',version:'card'}}}};
  const viewed=encyclopediaWithManagement({...record,variants:[{...record.variants[0],powerHp:undefined}]},learned);
  assert.equal(viewed.variants[0].powerHp,150);assert.equal(record.variants[0].powerHp,150);
  assert.equal(encyclopediaWithManagement({...record,variants:[]},learned).variants.length,1);
 }finally{read.mock.restore();write.mock.restore();}
});

test('canonical encyclopedia corrections outrank older card defaults without changing filled recipient facts',()=>{
 const canonical={...fact,offerId:'encyclopedia:model:variant',values:{...donor,powerHp:160}};
 const knowledge:any={...index,models:{[fact.key]:{donor:fact,[canonical.offerId]:canonical}}};
 const recipient={...donor,id:'recipient',powerHp:undefined,sourcePrice:3200000};
 assert.equal(managementParameters(recipient,knowledge).powerHp,160);
 assert.equal(recipient.sourcePrice,3200000);
 assert.deepEqual(managementParameters({...recipient,powerHp:150},knowledge),{});
 assert.deepEqual(managementParameters({...recipient,drive:'awd'},knowledge),{});
 knowledge.models[fact.key]['encyclopedia:model:other']={...canonical,offerId:'encyclopedia:model:other',values:{...donor,powerHp:170}};
 assert.equal(managementParameters(recipient,knowledge).powerHp,undefined);
});


test('saved Hilux N1 mass reaches a compatible sibling and its real calculation',async()=>{
 const map=new Map<string,any>();const today=new Date().toISOString().slice(0,10);
 const original=LocalJsonStorage.prototype.readJsonWithMeta;
 const read=mock.method(LocalJsonStorage.prototype,'readJsonWithMeta',async function(this:LocalJsonStorage,key:string,fallback:any){
  if(key.startsWith('knowledge/management-vehicle-parameters/')||key.startsWith('offer-calculation-scenarios/'))return {found:map.has(key),value:structuredClone(map.get(key)??fallback)};
  if(key==='fees/exchange-rates.json')return {found:true,value:{updatedAt:today,USD:{currency:'USD',cbrRate:90,nominal:1,rateDate:today,rateSource:'cbr'},JPY:{currency:'JPY',cbrRate:60,nominal:100,rateDate:today,rateSource:'cbr'},EUR:{currency:'EUR',cbrRate:100,nominal:1,rateDate:today,rateSource:'cbr'}}};
  return original.call(this,key,fallback);
 });
 const write=mock.method(LocalJsonStorage.prototype,'writeJson',async(key:string,value:any)=>{map.set(key,structuredClone(value));});
 resetCatalogRateCache();
 try{
  const source:any={id:'hilux-donor',make:'Toyota',model:'Hilux',trim:'Z GR Sports 4WD',year:2024,fuel:'petrol',engineCc:2400,drive:'awd',bodyType:'pickup'};
  await rememberManagementCalculation(source,{version:'hilux-save',savedAt:'2026-10-28T10:39:00Z',savedBy:'staff',draft:{year:'2024',fuel:'petrol',engineCc:'2400',powerHp:'150',vehicleCategory:'N1',grossVehicleWeightKg:'2400',deliveryCity:'Новокузнецк'}});
  const target:any={...source,id:'ajes-stats-sibling',sourceId:'ajes_japan_feed',sourceOfferId:'sibling',market:'japan',sourcePrice:2000000,sourceCurrency:'JPY',catalogPricingMode:'seller'};
  const [enriched]=await attachManagementKnowledge([target]);
  const draft=offerPrecedentParameterDraft(enriched);
  assert.equal(draft.grossVehicleWeightKg,'2400');
  assert.equal(draft.vehicleCategory,'N1');assert.equal(draft.deliveryCity,undefined);
  const result=await calculateOfferWithCustomerParametersDetailed(enriched,validateCustomerParameters(draft));
  assert.equal(result.ok,true,JSON.stringify(result));if(result.ok)assert.ok(result.calculation.totalRub>0);
  assert.equal(target.grossVehicleWeightKg,undefined);
  const current=await readManagementKnowledge();
  assert.deepEqual(managementParameters({...target,grossVehicleWeightKg:3000},current),{},'known conflicting mass must not be replaced');
  assert.deepEqual(managementParameters({...target,year:2023},current),{});
  const passenger=structuredClone(current),passengerKey=modelKey('Toyota','Hilux');
  passenger.models[passengerKey][source.id].values.vehicleCategory='M1';
  assert.equal(managementParameters({...target,vehicleCategory:'M1',grossVehicleWeightKg:3000},passenger).powerHp,150,'N1-specific recovery must not change ordinary M1 matching');
  // Emulate an existing pre-fix contribution: the mass was omitted from memory,
  // but is still present in the exact immutable scenario confirmed by staff.
  const version='11111111-2222-4333-8444-555555555555';
  const legacyDraft={year:'2024',fuel:'petrol',engineCc:'2400',powerHp:'150',vehicleCategory:'N1',grossVehicleWeightKg:'2400',deliveryCity:'Новокузнецк'};
  await rememberManagementCalculation(source,{version,savedAt:'2026-10-28T10:40:00Z',savedBy:'staff',draft:legacyDraft});
  const stored=map.get(MANAGEMENT_KNOWLEDGE_PATH);const old=stored.models[modelKey('Toyota','Hilux')][source.id];
  delete old.calculationFieldsVersion;delete old.values.grossVehicleWeightKg;
  const {createHash}=await import('node:crypto');
  const path=`offer-calculation-scenarios/${createHash('sha256').update(source.id).digest('hex')}/${version}.json`;
  map.set(path,{offerId:source.id,version,draft:legacyDraft});
  const [restored]=await attachManagementKnowledge([target]);
  assert.equal(offerPrecedentParameterDraft(restored).grossVehicleWeightKg,'2400','old save works without re-entry');
  assert.equal(map.get(MANAGEMENT_KNOWLEDGE_PATH).models[modelKey('Toyota','Hilux')][source.id].values.grossVehicleWeightKg,undefined,'read recovery does not rewrite history');
  const restoredResult=await calculateOfferWithCustomerParametersDetailed(restored,validateCustomerParameters(offerPrecedentParameterDraft(restored)));
  assert.equal(restoredResult.ok,true,JSON.stringify(restoredResult));
  const {readSavedScenarioDraft}=await import('../apps/web/lib/catalog/saved-calculation-input');
  map.set(path,{offerId:'another-offer',version,draft:legacyDraft});
  assert.equal(await readSavedScenarioDraft(source.id,version),null,'wrong archived identity is never inherited');
  map.set(path,{offerId:source.id,version:'different-version',draft:legacyDraft});
  assert.equal(await readSavedScenarioDraft(source.id,version),null,'wrong archived revision is never inherited');
  const conflict=structuredClone(current),key=modelKey('Toyota','Hilux');
  conflict.models[key].other={...conflict.models[key][source.id],offerId:'other',values:{...conflict.models[key][source.id].values,grossVehicleWeightKg:3000}};
  assert.equal(managementParameters(target,conflict).grossVehicleWeightKg,undefined,'disagreeing donors leave mass unresolved');
  assert.deepEqual(managementParameters({id:'weak',make:'Toyota',model:'Hilux',year:2024,fuel:'petrol',vehicleCategory:'N1',grossVehicleWeightKg:2400},current),{},'mass/category do not substitute for independent matching attributes');


 }finally{read.mock.restore();write.mock.restore();resetCatalogRateCache();}
});


test('one-year encyclopedia read preserves matching facts without processing other years',async()=>{
 const {encyclopediaWithManagement}=await import('../apps/web/lib/catalog/management-knowledge');
 const record:any={id:'model',make:'Honda',model:'Vezel',revision:'one',variants:[{id:'2025',year:2025,engineCc:1600,fuel:'petrol'},{id:'2024',year:2024,engineCc:1600,fuel:'petrol'},{id:'unknown',engineCc:1500}]};
 const all=encyclopediaWithManagement(record,index);
 assert.deepEqual(encyclopediaWithManagement(record,index,2025).variants,all.variants.filter(v=>v.year===2025));
 assert.deepEqual(encyclopediaWithManagement(record,index,null).variants,all.variants.filter(v=>!v.year));
 assert.equal(record.variants[0].powerHp,undefined,'reading never modifies stored records');
 const expensive:any={id:'unrequested',year:2000,get fuel(){throw Error('unrequested year processed');}};
 assert.deepEqual(encyclopediaWithManagement({...record,variants:[...record.variants,expensive]},index,2025).variants,all.variants.filter(v=>v.year===2025));
});
