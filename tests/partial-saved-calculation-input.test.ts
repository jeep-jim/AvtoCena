import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {cleanPartialSavedDraft} from '../apps/web/lib/catalog/partial-saved-calculation-input';
import {validateCustomerParameters} from '../apps/web/lib/catalog/customer-parameters';
import {offerParameterDraft} from '../apps/web/lib/catalog/offer-parameter-draft';

const fields=['year','productionMonth','productionDay','customsCalculationDate','fuel','engineCc','powerHp','powerKw',
  'hybridKind','power30MinKw','icePowerKw','vehicleCategory','grossVehicleWeightKg','n1IceFuel','transportToBorderRub','deliveryCity'];

test('the owner screenshot draft keeps preliminary 92 hp and rounded 67.67 kW while unknown hybrid measurements stay blank',()=>{
  // Read from the supplied screenshot by the owner-facing review. These are
  // displayed preliminary inputs, not a claim of documentary certification.
  const input={year:'2023',engineCc:'1490',powerHp:'92',powerKw:'67.67',fuel:'hybrid',
    hybridKind:'',icePowerKw:'',power30MinKw:''};
  const draft=cleanPartialSavedDraft(input);
  assert.deepEqual(Object.keys(draft),fields);
  for(const [key,value]of Object.entries(input))assert.equal(draft[key],value);
  assert.equal(draft.productionMonth,'');assert.equal(draft.productionDay,'');assert.equal(draft.vehicleCategory,'');
  assert.equal(draft.power30MinKw,'');assert.equal(draft.icePowerKw,'');assert.equal(draft.hybridKind,'');
  assert.equal(draft.powerKw,'67.67','the rounded displayed value is not recomputed from hp');
  assert.equal((draft as any).certified,undefined);assert.equal((draft as any).productionDate,undefined);assert.equal((draft as any).totalRub,undefined);
  assert.throws(()=>validateCustomerParameters(draft),'a storable partial edit does not make the strict calculation complete');
});

test('empty, absent and null measurements remain explicit empty strings without source or UI metadata',()=>{
  const draft=cleanPartialSavedDraft({year:null,power30MinKw:'  ',sourcePrice:21995,sourceCurrency:'EUR',
    id:'43a5981cebeaf7b761e939e8',power30MinHp:'170',_power30EstimateKw:'125',totalRub:5000000,certified:true});
  assert.deepEqual(draft,Object.fromEntries(fields.map(key=>[key,''])));
  assert.deepEqual(cleanPartialSavedDraft({}),draft);
});

test('the actual offer-to-editor path keeps source unknown fuel unknown while allowing a known year edit',()=>{
  const initial=offerParameterDraft({id:'unknown-fuel-fixture',sourceId:'mobile_de_open',sourceOfferId:'91003',
    market:'europe',make:'Fixture',model:'Unknown',year:2022,fuel:'unknown',images:[]} as any);
  assert.equal(initial.fuel,'unknown','the existing editor forwards the source sentinel');
  const saved=cleanPartialSavedDraft({...initial,year:'2023'});
  assert.equal(saved.year,'2023');assert.equal(saved.fuel,'');assert.equal(saved.engineCc,'');
  assert.equal(saved.powerHp,'');assert.equal(saved.power30MinKw,'');assert.equal(saved.icePowerKw,'');
  assert.throws(()=>validateCustomerParameters(saved),/тип топлива/);
});

test('canonical values preserve explicit independent powers and the existing engine-volume input convention',()=>{
  const input=Object.freeze({year:' 2023.0 ',engineCc:'1,490 л',powerHp:92,powerKw:'67.6700',icePowerKw:'53,2',
    power30MinKw:'',transportToBorderRub:0,deliveryCity:' г.  Новокузнецк ',fuel:'hybrid'});
  const before=JSON.stringify(input),draft=cleanPartialSavedDraft(input);
  assert.equal(draft.year,'2023');assert.equal(draft.engineCc,'1490');assert.equal(draft.powerHp,'92');assert.equal(draft.powerKw,'67.67');
  assert.equal(draft.icePowerKw,'53.2');assert.equal(draft.power30MinKw,'');assert.equal(draft.hybridKind,'');
  assert.equal(draft.transportToBorderRub,'0');assert.equal(draft.deliveryCity,'Новокузнецк');assert.equal(JSON.stringify(input),before);
  assert.equal(cleanPartialSavedDraft({powerHp:'92'}).powerKw,'');
  assert.equal(cleanPartialSavedDraft({powerKw:'67.67'}).powerHp,'');
  assert.equal(cleanPartialSavedDraft({icePowerKw:'53.2'}).power30MinKw,'');
});

test('known electric, combustion and commercial subsets need no invented engine or certified power',()=>{
  for(const input of [{fuel:'electric',year:'2024',powerHp:'64'},
    {fuel:'petrol',engineCc:'1998'},
    {vehicleCategory:'N1',grossVehicleWeightKg:'3500',n1IceFuel:'diesel'},
    {fuel:'hybrid',hybridKind:'series_hybrid',icePowerKw:'110'}]){
    const draft=cleanPartialSavedDraft(input);
    for(const [key,value]of Object.entries(input))assert.equal(draft[key],value);
    assert.equal(draft.power30MinKw,'');
  }
});

test('an otherwise complete synthetic hybrid draft still cannot calculate without its separate 30-minute measurement',()=>{
  const draft=cleanPartialSavedDraft({year:'2023',fuel:'hybrid',hybridKind:'other_hybrid',engineCc:'1490',
    powerHp:'92',powerKw:'67.67',icePowerKw:'67',power30MinKw:'',vehicleCategory:'M1'});
  assert.equal(draft.power30MinKw,'');
  assert.throws(()=>validateCustomerParameters(draft),/power30MinKw/);
});

test('supplied numeric limits and integer requirements remain enforced independently of completeness',()=>{
  const maxYear=new Date().getUTCFullYear()+1;
  const boundaries=[['year',1990,maxYear,true],['productionMonth',1,12,true],['productionDay',1,31,true],
    ['engineCc',300,10000,true],['powerHp',1,2500,false],['powerKw',0.1,2000,false],['icePowerKw',0.1,2000,false],
    ['power30MinKw',0.1,2000,false],['grossVehicleWeightKg',1,3500,true],['transportToBorderRub',0,10000000,false]] as const;
  for(const [key,min,max,integer]of boundaries){
    for(const value of [min,max])assert.equal(cleanPartialSavedDraft({[key]:value})[key],String(value));
    for(const value of [min-0.1,max+1,Infinity,NaN,'not-a-number','1,2,3'])assert.throws(()=>cleanPartialSavedDraft({[key]:value}),undefined,key+':'+String(value));
    if(integer)assert.throws(()=>cleanPartialSavedDraft({[key]:min+0.5}),undefined,key+' must be integral');
  }
});

test('supplied enum values must be recognized while all enum blanks remain unknown',()=>{
  const enums={fuel:['petrol','diesel','lpg','cng','electric','hybrid'],hybridKind:['series_hybrid','other_hybrid'],
    vehicleCategory:['M1','N1'],n1IceFuel:['petrol','diesel']};
  for(const [key,values]of Object.entries(enums)){
    for(const value of values)assert.equal(cleanPartialSavedDraft({[key]:value})[key],value);
    for(const value of [...(key==='fuel'?['unknown-fuel']:['unknown']),'M2','false'])assert.throws(()=>cleanPartialSavedDraft({[key]:value}),undefined,key);
    assert.equal(cleanPartialSavedDraft({[key]:''})[key],'');
  }
});

test('partial production dates preserve known components and reject impossible combinations without choosing an unknown year',()=>{
  assert.equal(cleanPartialSavedDraft({productionDay:'31'}).productionMonth,'');
  const leapUnknown=cleanPartialSavedDraft({productionMonth:'02',productionDay:'29'});
  assert.equal(leapUnknown.year,'');assert.equal(leapUnknown.productionMonth,'2');assert.equal(leapUnknown.productionDay,'29');
  assert.equal(cleanPartialSavedDraft({year:'2024',productionMonth:'2',productionDay:'29'}).productionDay,'29');
  for(const input of [{year:'2023',productionMonth:'2',productionDay:'29'},
    {productionMonth:'2',productionDay:'30'},{productionMonth:'4',productionDay:'31'},
    {productionMonth:'11',productionDay:'31'}])assert.throws(()=>cleanPartialSavedDraft(input),/существующий день/);
  assert.equal((leapUnknown as any).productionDate,undefined);
});

test('explicit calculation dates are validated but a missing date stays missing',()=>{
  assert.equal(cleanPartialSavedDraft({customsCalculationDate:'2024-02-29'}).customsCalculationDate,'2024-02-29');
  assert.equal(cleanPartialSavedDraft({year:'2023'}).customsCalculationDate,'');
  for(const date of ['2023-02-29','2024-02-30','2024-13-01','2024-2-1','2024-02-29T00:00:00Z','today'])
    assert.throws(()=>cleanPartialSavedDraft({customsCalculationDate:date}),/существующую дату/);
});

test('malformed objects, supplied non-scalars and oversized or control-character fields are rejected',()=>{
  for(const input of [null,undefined,[],new Date(),false,'2023',Object.create({year:'2023'})])assert.throws(()=>cleanPartialSavedDraft(input));
  for(const input of [{year:true},{powerHp:[]},{fuel:{}},{deliveryCity:'x'.repeat(101)},{deliveryCity:'Москва\u0000'},
    {engineCc:'1\n490'},{power30MinKw:'NaN'}])assert.throws(()=>cleanPartialSavedDraft(input));
  const nullPrototype=Object.assign(Object.create(null),{year:'2023'});assert.equal(cleanPartialSavedDraft(nullPrototype).year,'2023');
});

test('the validator dependency graph contains only the two pure input helpers and performs no network calls',async t=>{
  let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('network_forbidden');});
  assert.equal(cleanPartialSavedDraft({year:'2023',fuel:'hybrid',engineCc:'1490'}).power30MinKw,'');assert.equal(calls,0);
  const root=fileURLToPath(new URL('..',import.meta.url));
  const result=await build({absWorkingDir:root,entryPoints:['apps/web/lib/catalog/partial-saved-calculation-input.ts'],
    platform:'node',format:'esm',bundle:true,write:false,metafile:true,logLevel:'silent'});
  const inputs=Object.keys(result.metafile!.inputs).map(name=>path.relative(root,path.resolve(root,name)).replaceAll(path.sep,'/')).sort();
  assert.deepEqual(inputs,['apps/web/lib/catalog/city-delivery.ts','apps/web/lib/catalog/engine-input.ts','apps/web/lib/catalog/partial-saved-calculation-input.ts']);
});
