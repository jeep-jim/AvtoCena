import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {applyJapanBodyEvidence,japanBodyEvidence,JAPAN_BODY_REFERENCE_REGISTRY,type JapanBodyReference,type JapanBodyReferenceRegistry} from '../apps/web/lib/catalog/japan-body-evidence';
import {catalogBodyType} from '../apps/web/lib/catalog/pickup-body';
import {applyEncyclopediaCalculation,checksum,modelKey,type CalculationIndex} from '../apps/web/lib/encyclopedia/calculation-index';
import {hasEncyclopediaCalculationEvidence} from '../apps/web/lib/encyclopedia/calculation-evidence';
import {applyAjesLotAdmission} from '../apps/web/lib/catalog/ajes-admission';
import {evaluateAjesCensusGroup} from '../apps/web/lib/catalog/ajes-census';
import {ajesLot} from '../apps/web/lib/catalog/ajes-query';
import {publicOffer} from '../apps/web/lib/catalog/storage';
import {safePublicPricing} from '../apps/web/lib/catalog/safe-public-pricing';

const reference:JapanBodyReference={id:'offline-crossover-type',make:'Toyota',models:['BODY FIXTURE'],
 chassisCodes:['DBA-TEST1','TEST1'],yearScope:'years',yearFrom:2021,yearTo:2024,bodyType:'suv',
 identitySource:{kind:'manufacturer',url:'https://manufacturer.example/fixture-type',locator:'Synthetic type/model table; not a real vehicle claim'},
 bodySource:{kind:'manufacturer',url:'https://manufacturer.example/fixture-body',locator:'Synthetic crossover/body statement; not a real vehicle claim'}};
const registry:JapanBodyReferenceRegistry={version:1,revision:'offline-fixture-r1',references:[reference]};
const base=()=>({id:'ajes-stats-body-fixture',sourceId:'ajes_japan_feed',sourceOfferId:'body-fixture',market:'japan',
 make:'TOYOTA',model:'BODY FIXTURE',year:2023,trim:'SOURCE GRADE',engineCc:2000,fuel:'petrol',
 totalRub:123456,sourcePrice:100000,calculationSnapshot:{currencyRate:{currency:'JPY',sourcePrice:100000,effectiveRate:.6}},
 operational:{chassisCode:'DBA-TEST1',raw:{chassisCode:'DBA-TEST1',sourceBody:'',sourcePower:'150'},
  semanticEvidence:{engineCc:{status:'exact',value:2000,source:'offline-source'},fuel:{status:'exact',value:'petrol',source:'offline-source'}}}} as any);
const withoutOwn=(value:any)=>{
 const result=structuredClone(value);delete result.operational.japanBodyEvidence;delete result.operational.semanticEvidence.bodyType;return result;
};

test('an exact checked type supplies private body evidence without changing any source, numeric or pricing field',()=>{
 const input=base(),saved=structuredClone(input),value=applyJapanBodyEvidence(input,registry);
 assert.equal(value.bodyType,undefined);assert.equal(japanBodyEvidence(value,registry),'suv');assert.equal(catalogBodyType(value),'','fixture proof is not a reviewed production reference');
 assert.deepEqual(withoutOwn(value),saved);assert.deepEqual(input,saved);
 assert.equal(value.operational.encyclopediaCalculation,undefined);assert.equal(value.encyclopediaCalculation,undefined);
 assert.equal(hasEncyclopediaCalculationEvidence(value),false);assert.equal(value.powerHp,undefined);
 assert.equal(value.operational.japanBodyEvidence.referenceRevision,registry.revision);
 assert.equal(value.operational.japanBodyEvidence.references[0].bodySource.url,reference.bodySource.url);
 assert.equal(catalogBodyType({...value,bodyType:'sedan'}),'sedan');
 assert.equal(catalogBodyType({...value,editorialSpecifications:{bodyType:'minivan'}}),'minivan');
});

test('every reviewed production type is bound to its own make and model without manufacturing specifications',()=>{
 for(const ref of JAPAN_BODY_REFERENCE_REGISTRY.references)for(const model of ref.models)for(const code of ref.chassisCodes){
  const value={...base(),make:ref.make,model,operational:{chassisCode:code,raw:{sourceBody:''},semanticEvidence:{}}};
  const result=applyJapanBodyEvidence(value);
  assert.equal(catalogBodyType(result),ref.bodyType,`${ref.id}/${code}`);
  assert.equal(result.bodyType,undefined);assert.equal(result.powerHp,undefined);assert.deepEqual(withoutOwn(result),value);
  assert.equal(japanBodyEvidence({...result,make:'UNRELATED MAKE'}),undefined);
  assert.equal(japanBodyEvidence({...result,model:model+' UNREVIEWED'}),undefined);
  assert.equal(Object.isFrozen(ref),true);assert.equal(Object.isFrozen(ref.identitySource),true);assert.equal(Object.isFrozen(ref.bodySource),true);
 }
});

test('actual display identity and public projection preserve checked Japan body across equivalent source spellings',async()=>{
 // Only the identity dataset is synthetic. The real display resolver, central
 // admission, safety policies (including the checked-in quarantine) and public
 // projection run unchanged. Unit FX is a fixture, not a delivered-price claim.
 const bundle=await build({entryPoints:['apps/web/lib/catalog/display-identity.ts'],bundle:true,
  platform:'node',format:'cjs',write:false,plugins:[{name:'offline-body-display-dataset',setup(builder){
   builder.onResolve({filter:/^\.\/encyclopedia-identity-data$/},args=>args.importer.endsWith('/display-identity.ts')
    ?{path:'synthetic-body-display-dataset',namespace:'body-display-fixture'}:undefined);
   builder.onLoad({filter:/.*/,namespace:'body-display-fixture'},()=>({loader:'js',contents:`
    export async function readEncyclopediaIdentityDataset(){return {
     brands:[{id:'audi',canonicalName:'Audi'}],models:[
      {id:'audi/q2',brandId:'audi',canonicalName:'Q2',aliases:[],sourceNames:[]},
      {id:'audi/q3-sportback',brandId:'audi',canonicalName:'Q3 Sportback',aliases:[],sourceNames:[]}
     ],searchEntries:[]};}
   `}));
  }}]});
 const module={exports:{} as {applyEncyclopediaDisplayIdentityBatch:(offers:any[])=>Promise<any[]>}};
 new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
 const specimens=[{model:'Q2',type:'GACHZ'},{model:'Q3 SPORTBACK',type:'F3DFGF'}];
 for(const [index,specimen] of specimens.entries()){
  const raw={ID:'body-display-fixture-'+index,MARKA_NAME:'AUDI',MODEL_NAME:specimen.model,YEAR:2023,
   STATUS:'Sold',FINISH:100000,AUCTION_TYPE:2,PW:'150',TIME:'P',ENG_V:2000,KUZOV:specimen.type,
   BODY_TYPE:'',AUCTION_DATE:'2026-11-28'};
  const rate={currency:'JPY',cbrRate:100,nominal:100,effectiveRate:1,rateDate:'2026-11-28',
   rateSource:'cbr',sourcePrice:100000,sourcePriceRub:100000} as const;
  const snapshot={editorial:{revision:'offline-display-fixture',entries:{}},calculationIndex:null};
  const admitted=applyAjesLotAdmission(ajesLot(raw,'stats',false)!,rate,'2026-11-28T17:00:00Z',snapshot)!;
  const original=structuredClone(admitted),safe=safePublicPricing(admitted),before=structuredClone(safe);
  assert.equal(catalogBodyType(admitted),'suv');assert.equal(catalogBodyType(safe),'suv');
  const [displayed]=await module.exports.applyEncyclopediaDisplayIdentityBatch([safe]);
  assert.equal(displayed.make,'Audi');assert.equal(displayed.encyclopediaDisplayIdentity.match,'exact');
  assert.equal(displayed.model,index===0?'Q2':'Q3 Sportback');
  assert.equal(catalogBodyType(displayed),'suv','a verified spelling change is not a different source vehicle');
  const {make:_make,model:_model,encyclopediaDisplayIdentity:_identity,...rest}=displayed;
  const {make:_rawMake,model:_rawModel,...prior}=safe;
  assert.deepEqual(rest,prior,'display keeps all raw, mechanical, price and private evidence fields');
  assert.equal(displayed.bodyType,undefined);assert.equal(displayed.operational.encyclopediaCalculation,undefined);
  const safeAgain=safePublicPricing(displayed),projected=publicOffer(safeAgain);
  assert.equal(catalogBodyType(safeAgain),'suv');assert.equal(projected.bodyType,'suv');
  assert.equal('operational' in projected,false);assert.doesNotMatch(JSON.stringify(projected),/japanBodyEvidence|audi-press\.jp/);
  assert.deepEqual(admitted,original);assert.deepEqual(safe,before);
  const equivalent={...displayed,make:'ＡＵＤＩ',model:displayed.model==='Q2'?'Ｑ２':'Ｑ３ ＳＰＯＲＴＢＡＣＫ'};
  assert.equal(japanBodyEvidence(equivalent),'suv');
  for(const patch of [{make:'BMW'},{model:'UNRELATED MODEL'},{year:2024},{trim:'DIFFERENT SOURCE GRADE'},
   {operational:{...displayed.operational,chassisCode:'UNREVIEWED-TYPE'}}]){
   assert.equal(japanBodyEvidence({...displayed,...patch}),undefined,'real identity changes still invalidate the proof');
  }
  assert.equal(japanBodyEvidence(displayed,{...JAPAN_BODY_REFERENCE_REGISTRY,references:[]}),undefined,
   'equivalent presentation never bypasses registry withdrawal');
 }
});

test('all exact source identity dimensions and explicitly reviewed chassis forms are required',()=>{
 const patches=[{market:'china'},{sourceId:'another-feed'},{id:'ajes-stats-other'},{sourceOfferId:'other'},
  {make:'Honda'},{model:'BODY FIXTURE SPORT'},{year:2020},{year:2025},{year:2023.5},
  {operational:{raw:{sourceBody:''}}},{operational:{chassisCode:'CBA-TEST1',raw:{sourceBody:''}}},
  {chassisCode:'OTHER-TYPE'},{operational:{chassisCode:'TEST1-SUFFIX',raw:{sourceBody:''}}}];
 for(const patch of patches){const value={...base(),...patch};assert.strictEqual(applyJapanBodyEvidence(value,registry),value,JSON.stringify(patch));}
 const canonical={...base(),make:'Toyota',model:'ＢＯＤＹ ＦＩＸＴＵＲＥ',operational:{chassisCode:' test1 ',raw:{sourceBody:''}}};
 assert.equal(japanBodyEvidence(applyJapanBodyEvidence(canonical,registry),registry),'suv');
});

test('type-scoped proof does not invent calendar coverage and still binds the source year',()=>{
 const {yearFrom:_from,yearTo:_to,...typed}=reference;
 const typeRegistry:JapanBodyReferenceRegistry={...registry,references:[{...typed,yearScope:'type'}]};
 const input={...base(),year:2020},value=applyJapanBodyEvidence(input,typeRegistry);
 assert.equal(japanBodyEvidence(value,typeRegistry),'suv');assert.equal(value.year,2020);
 assert.equal(japanBodyEvidence({...value,year:2023},typeRegistry),undefined);
 assert.strictEqual(applyJapanBodyEvidence(input,{...registry,references:[{...reference,yearScope:'type'}]}),input,'mixed type/calendar scope fails closed');
});

test('existing certified measurements, calculation evidence and completed prices remain byte-identical',()=>{
 const value={...base(),powerHp:150,powerKw:110.3,icePowerKw:110.3,power30MinKw:75,power30MinKwByMotor:[25,50],
  utilizationPowerKw:75,powertrainKind:'other_hybrid',grossVehicleWeightKg:2345,powerDataSource:'permanent_encyclopedia:fixture',
  powerDataConfidence:'documented',sellerPriceRub:60000,publicVisibleRub:123456,publicSpecificationVerified:true,
  calculationSnapshot:{currencyRate:{currency:'JPY',sourcePrice:100000,effectiveRate:.6},customs:{status:'ready',dutyRub:12345}},
  encyclopediaCalculation:{version:1,indexDigest:'fixture',sourceIdentity:JSON.stringify(['ajes-stats-body-fixture',2023]),values:{powerHp:150},filledFields:['powerHp']}};
 value.operational.encyclopediaCalculation={...value.encyclopediaCalculation,provenance:{powerHp:[{kind:'manufacturer',url:'https://manufacturer.example/fixture-power'}]}};
 const before=JSON.stringify(value),result=applyJapanBodyEvidence(value,registry);
 assert.equal(JSON.stringify(withoutOwn(result)),before);
 assert.equal(JSON.stringify(value),before);assert.equal(hasEncyclopediaCalculationEvidence(result),true);
 assert.equal(result.operational.encyclopediaCalculation,value.operational.encyclopediaCalculation);
 assert.equal(result.calculationSnapshot,value.calculationSnapshot);
});

test('explicit source, editorial, manual and unresolved semantic body evidence remain authoritative',()=>{
 const patches=[{bodyType:'sedan'},{bodyType:'unknown'},{editorialSpecifications:{bodyType:'wagon'}},
  {manualEditedAt:'2026-11-29'},{powerDataSource:'customer_input'},{powerDataSource:'manual:owner'},
  {calculationSnapshot:{modificationScenario:{id:'manual'}}}];
 for(const patch of patches){const value={...base(),...patch};assert.strictEqual(applyJapanBodyEvidence(value,registry),value);}
 for(const body of ['SUV','unknown','SUV, sedan',{},1]){
  const value=base();value.operational.raw.sourceBody=body;assert.strictEqual(applyJapanBodyEvidence(value,registry),value);
 }
 for(const status of ['exact','ambiguous','conflict','missing']){
  const value=base();value.operational.semanticEvidence.bodyType={status,source:'original-source'};
  assert.strictEqual(applyJapanBodyEvidence(value,registry),value);
 }
});

test('conflicting complete reference matches and incomplete or cross-market donor claims cannot invent a body',()=>{
 const value=base();
 assert.strictEqual(applyJapanBodyEvidence(value,{...registry,references:[]}),value);
 assert.strictEqual(applyJapanBodyEvidence(value,{...registry,references:[reference,{...reference,id:'conflict',bodyType:'offroad'}]}),value);
 const invalid=[{bodyType:'SUV / van'},{bodySource:undefined},{identitySource:undefined},
  {bodySource:{kind:'owner_reference',markets:['china','europe']}},{bodySource:{...reference.bodySource,url:'http://manufacturer.example/fixture'}},
  {bodySource:{...reference.bodySource,locator:''}},{yearFrom:2025,yearTo:2021},{chassisCodes:[]}];
 for(const patch of invalid)assert.strictEqual(applyJapanBodyEvidence(value,{...registry,references:[{...reference,...patch} as any]}),value);
});

test('same registry is idempotent and changed registry retires only its private evidence',()=>{
 const input=base(),value=applyJapanBodyEvidence(input,registry);
 assert.strictEqual(applyJapanBodyEvidence(value,registry),value);
 const serialized=JSON.parse(JSON.stringify(value));
 assert.strictEqual(applyJapanBodyEvidence(serialized,registry),serialized);
 assert.equal(japanBodyEvidence(value,{...registry,references:[]}),undefined,'withdrawal is checked by the getter before another admission pass');
 assert.deepEqual(applyJapanBodyEvidence(value,{...registry,revision:'offline-fixture-r2',references:[]}),input);
 const changed=applyJapanBodyEvidence(value,{...registry,revision:'offline-fixture-r2',references:[{...reference,bodyType:'offroad'}]});
 assert.equal(japanBodyEvidence(changed,{...registry,revision:'offline-fixture-r2',references:[{...reference,bodyType:'offroad'}]}),'offroad');assert.equal(changed.bodyType,undefined);assert.deepEqual(withoutOwn(changed),input);
 const manual={...value,bodyType:'sedan',operational:{...value.operational,semanticEvidence:{...value.operational.semanticEvidence,
  bodyType:{status:'exact',value:'sedan',source:'manual-body'}}}};
 const retired=applyJapanBodyEvidence(manual,{...registry,references:[]});
 assert.equal(retired.bodyType,'sedan');assert.deepEqual(retired.operational.semanticEvidence.bodyType,manual.operational.semanticEvidence.bodyType);
 assert.equal(retired.operational.japanBodyEvidence,undefined);assert.equal(retired.totalRub,manual.totalRub);
});

test('stale identity and mutated private attestations fail closed without trusting copied source identifiers',()=>{
 const value=applyJapanBodyEvidence(base(),registry);
 for(const patch of [{id:'ajes-stats-other'},{model:'OTHER'},{year:2022},{trim:'CHANGED'},{chassisCode:'OTHER'}]){
  assert.equal(japanBodyEvidence({...value,...patch},registry),undefined);
 }
 for(const mutate of [
  (v:any)=>{v.operational.japanBodyEvidence.bodyType='sedan';},
  (v:any)=>{v.operational.japanBodyEvidence.references[0].bodySource.url='https://different.example/';},
  (v:any)=>{v.operational.japanBodyEvidence.referenceRevision='changed';},
  (v:any)=>{v.operational.semanticEvidence.bodyType.source='foreign';},
  (v:any)=>{v.operational.raw.sourceBody='unknown';},
  (v:any)=>{const e=v.operational.japanBodyEvidence;e.references[0].bodySource.url='https://changed.example/';
   e.referenceKey=JSON.stringify([e.referenceRevision,e.references]);v.operational.semanticEvidence.bodyType.referenceKey=e.referenceKey;},
 ]){const copy=structuredClone(value);mutate(copy);assert.equal(japanBodyEvidence(copy,registry),undefined);}
 const mutable=structuredClone(registry),saved=applyJapanBodyEvidence(base(),mutable);
 mutable.references[0].bodySource.url='https://changed.example/';assert.equal(japanBodyEvidence(saved,registry),'suv','attestation copied its reviewed source records');assert.equal(japanBodyEvidence(saved,mutable),undefined,'changed current reference withdraws the old attestation');
});

test('a later shared annual calculation cannot use display body as a new mechanical power anchor',()=>{
 const input=base(),models={
  [modelKey(input.make,input.model)]:[{modelId:'synthetic-model',variantId:'synthetic-variant',revision:'r1',year:2023,trims:[],
   constraints:{fuel:'petrol',engineCc:2000,bodyType:'suv'},values:{fuel:'petrol',engineCc:2000,bodyType:'suv',powerHp:150},
   sources:{bodyType:{kind:'manufacturer' as const,url:reference.bodySource.url},powerHp:{kind:'manufacturer' as const,url:'https://manufacturer.example/synthetic-power'}}}],
 };
 const index:CalculationIndex={version:1,digest:checksum(models),manifestDigest:'fixture',createdAt:'2026-11-29',models};
 assert.strictEqual(applyEncyclopediaCalculation(input,index),input);
 assert.equal(applyEncyclopediaCalculation({...input,bodyType:'suv'},index).powerHp,150,'control demonstrates the real layout-anchor hazard');
 const value=applyJapanBodyEvidence(input,registry),replayed=applyEncyclopediaCalculation(value,index);
 assert.deepEqual(replayed,value);assert.equal(replayed.powerHp,undefined);assert.equal(hasEncyclopediaCalculationEvidence(replayed),false);
 assert.equal(japanBodyEvidence(replayed,registry),'suv');assert.deepEqual(withoutOwn(replayed),input);
});

test('ordinary LIST and internal census representatives use the same central type/body evidence',async()=>{
 const raw={ID:'body-fixture',MARKA_NAME:'AUDI',MODEL_NAME:'Q2',YEAR:2023,STATUS:'Sold',FINISH:100000,AUCTION_TYPE:2,
  PW:'150',TIME:'P',ENG_V:2000,KUZOV:'GACHZ',BODY_TYPE:'',AUCTION_DATE:'2026-11-28'};
 const rate=(amount:number)=>({currency:'JPY',cbrRate:60,nominal:100,effectiveRate:.6,rateDate:'2026-11-28',rateSource:'cbr',sourcePrice:amount,sourcePriceRub:Math.round(amount*.6)} as const);
 const snapshot={editorial:{revision:'fixture',entries:{}},calculationIndex:null};
 const listed=applyAjesLotAdmission(ajesLot(raw,'stats',false)!,rate(raw.FINISH),'2026-11-28T17:00:00Z',snapshot)!;
 assert.equal(listed.bodyType,undefined);assert.equal(catalogBodyType(listed),'suv');assert.equal(listed.powerHp,undefined);
 const projected=publicOffer(listed);
 assert.equal(projected.bodyType,'suv');assert.equal(projected.powerHp,undefined);assert.equal(projected.encyclopediaCalculation,undefined);
 assert.equal('operational' in projected,false);assert.doesNotMatch(JSON.stringify(projected),/japanBodyEvidence|audi-press\.jp/);
 const representative=await evaluateAjesCensusGroup({values:raw,total:1,validIds:1,validFinishes:1} as any,
  {params:{market:'japan',bodyType:'suv',powerTo:160},snapshot,observedAt:'2026-11-28T17:00:00Z',rate:async amount=>rate(amount)});
 assert.deepEqual(representative,{admitted:true,known:true});
});

test('the shared body accessor bundles for browsers without private encyclopedia or Node modules',async()=>{
 assert.equal(Object.isFrozen(JAPAN_BODY_REFERENCE_REGISTRY),true);assert.equal(Object.isFrozen(JAPAN_BODY_REFERENCE_REGISTRY.references),true);
 const result=await build({entryPoints:['apps/web/lib/catalog/pickup-body.ts'],bundle:true,platform:'browser',format:'esm',write:false,metafile:true});
 assert.equal(result.errors.length,0);
 assert(Object.keys(result.metafile!.inputs).every(path=>!path.includes('encyclopedia/')&&!path.includes('server-only')));
 assert.doesNotMatch(result.outputFiles[0].text,/node:(?:crypto|fs|path)|readFileSync|readCalculationIndex/);
});
