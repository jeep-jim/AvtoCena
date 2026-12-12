import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {LocalJsonStorage} from '../apps/web/lib/data';
import {managementParameters,managementDraft,rememberManagementCalculation,readManagementKnowledge,MANAGEMENT_KNOWLEDGE_PATH,attachManagementKnowledge,managementCorrections,managementKnowledgeOffer,managementSavedDraft,encyclopediaWithManagement,managementModelKey} from '../apps/web/lib/catalog/management-knowledge';
import {modelKey} from '../apps/web/lib/encyclopedia/calculation-index';
import {offerPrecedentParameterDraft} from '../apps/web/lib/catalog/power30-precedent';
import {calculateOfferWithCustomerParametersDetailed} from '../apps/web/lib/catalog/customs-pricing';
import {validateCustomerParameters} from '../apps/web/lib/catalog/customer-parameters';
import {resetCatalogRateCache} from '../apps/web/lib/catalog/rates';
const donor:any={id:'donor',make:'Honda',model:'Vezel',year:2025,fuel:'petrol',engineCc:1600,powerHp:150,drive:'fwd',powertrainKind:'combustion'};
const fact:any={offerId:donor.id,version:'one',savedAt:'2026-10-26',savedBy:'staff',key:modelKey(donor.make,donor.model),year:2025,values:donor};
const index:any={version:1,revision:'one',models:{[fact.key]:{donor:fact}}};
test('manual saves retain a verified source chassis without teaching an inherited drive back to the encyclopedia',async()=>{
 const {rememberManagementEditorial}=await import('../apps/web/lib/catalog/management-knowledge');
 const map=new Map<string,any>();
 const read=mock.method(LocalJsonStorage.prototype,'readJsonWithMeta',async(key:string,fallback:any)=>({found:map.has(key),etag:map.has(key)?'etag':undefined,value:structuredClone(map.get(key)??fallback)}));
 const write=mock.method(LocalJsonStorage.prototype,'writeJson',async(key:string,value:any)=>{assert.ok(key.startsWith('knowledge/management-vehicle-parameters/'));map.set(key,structuredClone(value));});
 const record={version:'chassis-draft',savedAt:'2026-12-11T11:00:00Z',savedBy:'staff',draft:{year:'2024',fuel:'petrol',engineCc:'1500',powerHp:'150'}};
 const base:any={id:'source',make:'Honda',model:'Vezel',year:2024,fuel:'petrol',engineCc:1500,drive:'awd',market:'japan',sourceId:'ajes_japan_feed',
  operational:{chassisCode:'DBA-RU2',driveEvidence:{source:'source_priv_explicit_drive'}}};
 const key=managementModelKey(base.make,base.model);
 const saved=async(id:string)=>(await readManagementKnowledge(true)).models[key][id];
 try{
  await rememberManagementCalculation(base,record);
  const original=await saved(base.id);
  assert.equal(original.values.chassisCode,'RU2');assert.equal(original.values.drive,'awd');
  assert.equal(original.previousValues?.[0].chassisCode,'RU2');
  assert.equal(base.operational.chassisCode,'DBA-RU2');assert.equal(base.chassisCode,undefined);
  for(const source of ['encyclopedia_chassis_drive_consensus','encyclopedia_official_chassis_drive']){
   const vehicle={...base,id:source,operational:{chassisCode:'RU2',driveEvidence:{source}}};
   await rememberManagementCalculation(vehicle,{...record,version:source},record.draft);
   const result=await saved(vehicle.id);
   assert.equal(result.values.chassisCode,'RU2');assert.equal(result.values.powerHp,150);
   assert.ok(!Object.hasOwn(result.values,'drive'));assert.ok(result.previousValues?.every(v=>!Object.hasOwn(v,'drive')));
   const entry={version:source+'-editor',updatedAt:'2026-12-11T12:00:00Z',updatedBy:'staff'};
   await rememberManagementEditorial(vehicle,{...entry,specifications:{transmission:'cvt'}});
   const updated=await saved(vehicle.id);
   assert.equal(updated.values.drive,undefined);assert.equal(updated.values.chassisCode,'RU2');
   assert.equal(updated.values.transmission,'cvt');assert.equal(updated.values.powerHp,150);
   await rememberManagementEditorial(vehicle,{...entry,version:source+'-manual',updatedAt:'2026-12-11T13:00:00Z',specifications:{drive:'fwd'}});
   assert.equal((await saved(vehicle.id)).values.drive,'fwd');
   await rememberManagementCalculation({...vehicle,editorialSpecifications:{drive:'fwd'}},{...record,version:source+'-again',savedAt:'2026-12-11T14:00:00Z'});
   assert.equal((await saved(vehicle.id)).values.drive,'fwd');
  }
  const ambiguous={...base,id:'ambiguous',operational:{chassisCode:'RU2',raw:{chassisCode:'RU1'}}};
  await rememberManagementCalculation(ambiguous,{...record,version:'mismatch'});
  assert.equal((await saved(ambiguous.id)).values.chassisCode,undefined);
  const green={...base,id:'green',sourceId:'akebono_green_japan_open',operational:{sourceSpecifications:{groups:[{items:[{name:'Код кузова',value:'RU2'}]}]}}};
  await rememberManagementEditorial(green,{version:'green-edit',updatedAt:'2026-12-11T14:00:00Z',updatedBy:'staff',specifications:{bodyType:'suv'}});
  assert.equal((await saved('green')).values.chassisCode,'RU2');
 }finally{read.mock.restore();write.mock.restore();}
});
test('chassis-bound staff facts cannot infer a code or drive from common engine parameters',()=>{
 const row={...fact,values:{fuel:'petrol',engineCc:1600,chassisCode:'RU2',drive:'awd',powerHp:150},
  previousValues:[{fuel:'petrol',engineCc:1600}]};
 const knowledge:any={...index,models:{[fact.key]:{donor:row}}};
 const target={id:'other',market:'korea',make:donor.make,model:donor.model,year:donor.year,fuel:'petrol',engineCc:1600};
 for(const operational of [{},{chassisCode:'RU1'},{chassisCode:'RU2',sourceDriveEvidence:{status:'ambiguous',rawValue:'2WD'}}]){
  for(const select of [managementParameters,managementCorrections]){
   const values=select({...target,operational},knowledge);
   assert.equal(values.drive,undefined);assert.equal(values.chassisCode,undefined);
   assert.equal(values.powerHp,150,'unrelated compatible staff corrections remain available');
  }
 }
 assert.equal(managementParameters({...target,operational:{chassisCode:'DBA-RU2'}},knowledge).drive,'awd');
});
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

const placeholderMechanics={fuel:'hybrid',engineCc:1497};
const placeholderRecipient=(make:any,model:any)=>({id:'recipient',market:'europe',make,model,year:2025,...placeholderMechanics});
function placeholderKnowledge(make:any,model:any,factPatch:any={}){
 const key=managementModelKey(make,model),offerId=factPatch.offerId||'foreign-card';
 const fact={offerId,key,year:2025,version:'synthetic-save',savedAt:'2026-12-11T01:00:00Z',savedBy:'fixture',
  values:{...placeholderMechanics,power30MinKw:45},previousValues:[{...placeholderMechanics,power30MinKw:20}],...factPatch};
 return {version:1,revision:'synthetic-index',models:{[key]:{[offerId]:fact}}} as any;
}

test('placeholder identities cannot inherit or correct unrelated card power across matching mechanics',()=>{
 const names:any[]=['Other','Others','etc','etc.','ｅｔｃ．','Unknown','Ｕｎｋｎｏｗｎ',' Ｏｔｈｅｒｓ ','UNBEKANNT','UEBRIGE  (SIEHE TYP)','N/A','Неизвестно','ПРОЧИЕ','—','',null,undefined];
 for(const name of names)for(const [make,model] of [[name,name],[name,'Yaris Cross'],['Toyota',name]]){
  const target=placeholderRecipient(make,model),before=JSON.stringify(target);
  const knowledge=placeholderKnowledge(make,model),knowledgeBefore=JSON.stringify(knowledge);
  assert.deepEqual(managementParameters(target,knowledge),{},JSON.stringify([make,model]));
  assert.deepEqual(managementCorrections({...target,power30MinKw:20},knowledge),{});
  assert.equal((managementKnowledgeOffer(target,knowledge) as any).operational?.managementKnowledge,undefined);
  assert.equal(JSON.stringify(target),before);assert.equal(JSON.stringify(knowledge),knowledgeBefore);
 }
});

test('placeholder encyclopedia views preserve own variants and exclude unrelated staff contributions',()=>{
 const own={id:'own',year:2025,...placeholderMechanics,power30MinKw:20,status:'verified',manualEditedAt:'2026-12-10T01:00:00Z'};
 const otherYear={...own,id:'older',year:2024,power30MinKw:30};
 const record:any={id:'unknown-model',make:'Other',model:'Other',variants:[own,otherYear]},before=JSON.stringify(record);
 const knowledge=placeholderKnowledge('Other','Other');
 assert.deepEqual(encyclopediaWithManagement(record,knowledge).variants,[own,otherYear]);
 assert.deepEqual(encyclopediaWithManagement(record,knowledge,2025).variants,[own]);
 assert.deepEqual(encyclopediaWithManagement({...record,variants:[]},knowledge).variants,[]);
 assert.equal(JSON.stringify(record),before);
});

test('placeholder own saved drafts and editorial fields survive unrelated canonical knowledge',()=>{
 const target=placeholderRecipient('Other','Other'),knowledge=placeholderKnowledge('Other','Other',{offerId:'encyclopedia:unrelated:variant'});
 const draft={year:'2025',fuel:'hybrid',engineCc:'1497',powerHp:'98',hybridKind:'other_hybrid',icePowerKw:'72',power30MinKw:'20',deliveryCity:'Новокузнецк'},before=JSON.stringify(draft);
 assert.deepEqual(managementSavedDraft(target,draft,'2026-12-10T00:00:00Z',knowledge),draft);
 const edited={...target,power30MinKw:55,editorialSpecifications:{power30MinKw:'55'}};
 const viewed:any=managementKnowledgeOffer(edited,knowledge);
 assert.equal(viewed.power30MinKw,55);assert.deepEqual(viewed.editorialSpecifications,{power30MinKw:'55'});
 assert.equal(viewed.operational?.managementKnowledge,undefined);
 assert.equal(managementDraft(viewed,{...draft,power30MinKw:'55'}).power30MinKw,'55');
 assert.equal(JSON.stringify(draft),before);
});

test('placeholder canonical corrections remain bound to their exact target offer',()=>{
 const target=placeholderRecipient('Other','Other');
 const knowledge=placeholderKnowledge('Other','Other',{offerId:'encyclopedia:linked:variant',targetOfferId:target.id});
 assert.equal(managementParameters(target,knowledge).power30MinKw,45);
 assert.equal(managementCorrections({...target,power30MinKw:20},knowledge).power30MinKw,45);
 assert.equal(managementSavedDraft(target,{year:'2025',fuel:'hybrid',engineCc:'1497',powerHp:'98',hybridKind:'other_hybrid',icePowerKw:'72',power30MinKw:'20'},'2026-12-10T00:00:00Z',knowledge).power30MinKw,'45');
 assert.deepEqual(managementParameters({...target,id:'unrelated-recipient'},knowledge),{});
 assert.deepEqual(managementCorrections({...target,id:'unrelated-recipient',power30MinKw:20},knowledge),{});
 assert.deepEqual(managementParameters({...target,power30MinKw:55,editorialSpecifications:{power30MinKw:'55'}},knowledge),{});
 const foreign=placeholderKnowledge('Other','Other',{offerId:'encyclopedia:foreign:variant',targetOfferId:'another-card'});
 assert.deepEqual(managementParameters(target,foreign),{});
 const noncanonical=placeholderKnowledge('Other','Other',{targetOfferId:target.id});
 assert.deepEqual(managementParameters(target,noncanonical),{});
});

test('placeholder linked encyclopedia variant follows only its originating card',()=>{
 const own=placeholderKnowledge('Other','Other',{offerId:'own-card'}),foreign=placeholderKnowledge('Other','Other',{offerId:'foreign-card',values:{...placeholderMechanics,power30MinKw:60}});
 own.models['other:other']={...own.models['other:other'],...foreign.models['other:other']};
 const variant={id:'own-variant',managementOfferId:'own-card',year:2025,...placeholderMechanics,power30MinKw:20};
 const record:any={id:'linked-model',make:'Other',model:'Other',variants:[variant]},before=JSON.stringify(record);
 const viewed=encyclopediaWithManagement(record,own);
 assert.equal(viewed.variants.length,1);assert.equal(viewed.variants[0].power30MinKw,45);
 assert.deepEqual(encyclopediaWithManagement({...record,variants:[{...variant,managementOfferId:'unrelated-card'}]},own).variants,[{...variant,managementOfferId:'unrelated-card'}]);
 assert.equal(JSON.stringify(record),before);
});

test('known Toyota identities retain compatible cross-card knowledge without a directory whitelist',()=>{
 for(const [make,model] of [['Toyota','Yaris Cross'],['Synthetic independent maker','Unlisted fixture model']]){
  const target=placeholderRecipient(make,model),knowledge=placeholderKnowledge(make,model);
  assert.equal(managementParameters(target,knowledge).power30MinKw,45);
  assert.equal(managementCorrections({...target,power30MinKw:20},knowledge).power30MinKw,45);
 }
});

test('placeholder direct management save keeps its original key and immutable history',async()=>{
 const map=new Map<string,any>();
 const read=mock.method(LocalJsonStorage.prototype,'readJsonWithMeta',async(key:string,fallback:any)=>({found:map.has(key),value:structuredClone(map.get(key)??fallback)}));
 const write=mock.method(LocalJsonStorage.prototype,'writeJson',async(key:string,value:any)=>{assert.ok(key.startsWith('knowledge/management-vehicle-parameters/'));map.set(key,structuredClone(value));});
 try{
  const own:any={...placeholderRecipient('Other','Other'),id:'own-card'};
  const record={version:'placeholder-own-save',savedAt:'2026-12-11T01:00:00Z',savedBy:'fixture',draft:{year:'2025',fuel:'hybrid',engineCc:'1497',powerHp:'98',hybridKind:'other_hybrid',icePowerKw:'72',power30MinKw:'55'}};
  await rememberManagementCalculation(own,record);
  const current=await readManagementKnowledge(true),key=managementModelKey(own.make,own.model);
  assert.equal(key,'other:other');assert.equal(current.models[key]['own-card'].values.power30MinKw,55);
  assert.equal(map.size,2);assert.equal([...map.keys()].filter(key=>key.includes('/history/')).length,1);
  const archived=JSON.stringify([...map.entries()].find(([key])=>key.includes('/history/'))![1]);
  assert.deepEqual(managementParameters({...own,id:'different-card'},current),{});
  assert.equal(JSON.stringify([...map.entries()].find(([key])=>key.includes('/history/'))![1]),archived);
  assert.equal(own.power30MinKw,undefined);assert.equal(record.draft.power30MinKw,'55');
 }finally{read.mock.restore();write.mock.restore();}
});
