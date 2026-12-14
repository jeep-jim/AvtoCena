import {JAPAN_NATIONAL_RUNTIME as JAPAN_SUCCESSOR_RUNTIME} from '../scripts/catalog-next/japan-national-successor-scope.mjs';
// Controlled observer/validator inputs only; none is production evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readEuropePublicDetailState,checkedEuropePublicDetailState,europeSavedDetailWitnessesPassed,europeSavedDetailFailureReason}
  from '../scripts/catalog-next/europe-saved-detail-live-proof.mjs';
import {europeLocalLiveAcceptancePassed,EUROPE_MODEL_SEARCH_LIVE_QUERIES}
  from '../scripts/catalog-next/europe-local-code-browser.mjs';
import {EUROPE_LOCAL_CODE_SCOPE,EUROPE_LOCAL_TIMING_POLICY} from '../scripts/catalog-next/europe-local-code-scope.mjs';
import {CATALOG_RECOVERY_RUNTIME} from '../scripts/catalog-next/catalog-recovery-code-scope.mjs';
import {EUROPE_MODEL_SEARCH_SPEED_RUNTIME} from '../scripts/catalog-next/europe-model-search-speed-code-scope.mjs';
import {plan as brandModelPlan} from './helpers/catalog-brand-model-fixture.mjs';

const CITY='Новокузнецк',car={id:'a'.repeat(24),paidMobilede:true,totalRub:2000000,galleryImageCount:14};
const fields=['year','productionMonth','productionDay','customsCalculationDate','fuel','engineCc','powerHp','powerKw',
  'hybridKind','power30MinKw','icePowerKw','vehicleCategory','grossVehicleWeightKg','n1IceFuel','transportToBorderRub','deliveryCity'];
const draft=()=>({...Object.fromEntries(fields.map(key=>[key,''])),year:'2023',productionMonth:'1',fuel:'diesel',
  engineCc:'1248',powerHp:'95',deliveryCity:CITY});
function snapshot(state='null'){
  const d=draft(),controls={...d};delete controls.deliveryCity;controls.powerKw='69.87238';
  const saved=state==='pristine'?null:{version:'c1d8b333-6c71-4c97-912d-c1f46c647998',draft:d,calculation:state==='null'?null:
    {totalRub:1800000,deliveryCity:CITY,breakdown:[{id:'car',amountRub:1705000},{id:'rf-delivery',amountRub:95000}]}};
  return {valid:true,policy:{offerId:car.id,identity:{id:car.id,market:'europe',sourceId:'mobile_de_open',offerType:'fixed'},
    initialScenarioNull:true,canSave:false,autoCalculate:false,calculationUnavailable:false},saved,
    dom:{attrs:{city:CITY,error:state==='null'?'saved_quote_requires_calculation':null,estimate:state==='priced'?'encoded-draft':null,
      year:d.year,'engine-cc':d.engineCc,fuel:d.fuel,pending:null},controls,
      mainAmount:state==='null'?null:String(state==='priced'?1800000:car.totalRub),
      priceText:state==='null'?'Характеристики сохранены. Для актуальной цены выполните расчёт.\nРассчитать стоимость':state==='priced'?'1 800 000 ₽':'2 000 000 ₽',
      primaryPriceText:state==='priced'?'1 800 000 ₽':null,priceVisible:true,cityVisible:true,statusRole:state==='null'?'status':null,recalculateButton:state==='null',
      ledger:state==='priced'?[{id:'rf-delivery',amount:'95000'},{id:'car',amount:'1705000'}]:[]}};
}
const checked=value=>checkedEuropePublicDetailState(value,car,CITY);
const finish=value=>({...checked(value),galleryImageCount:14,viewports:[390,1440],galleryPassed:true,navigationPassed:true,backPassed:true});
function report(){const cases=['null','priced','pristine'].map((state,index)=>({...finish(snapshot(state)),identitySha256:String(index+1).repeat(64)}));
  return {detailWitnesses:{version:1,kind:'europe-saved-detail-witnesses-v1',candidateLimit:3,cases},
    detailClickAttempts:3,detailHttpResponses:3,detailHttpFailures:0,backNavigationPassed:true,galleryImageCount:14};}

// Small DOM/fiber boundary fixture only. The separate Chrome regression imports
// the actual native SyncedInlineOfferParameters and its inner component.
function publicDom(){
  const value=snapshot(),props={preparedEuropeCityContext:true,deliveryMarket:'europe',offerId:car.id,
    priceIdentity:value.policy.identity,initialScenario:null,canSave:false,autoCalculate:false,
    calculationUnavailable:false,savedCalculation:value.saved};
  const attr=name=>name.startsWith('data-share-')?value.dom.attrs[name.slice(11)]??null:null;
  const visible={clientWidth:200,clientHeight:50};
  const price={...visible,innerText:value.dom.priceText,getAttribute:name=>name==='role'?'status':null,
    querySelectorAll:selector=>selector==='button'?[{textContent:'Рассчитать стоимость',disabled:false}]:[]};
  const outer={getAttribute:attr,querySelectorAll(selector){
    if(selector==='.ac-offer-price-panel')return [price];
    if(selector==='[data-city-delivery]')return [{...visible,innerText:CITY}];
    if(selector==='[data-parameter-fuel-choices] button[aria-pressed="true"]')return [{textContent:'Дизель'}];
    if(selector.includes('aria-label='))return [{value:''}];
    return [];
  }};
  const wrapper={type:function Synced(){},memoizedProps:{...props},return:null};
  const owner={type:function Inline(){},memoizedProps:{...props,onKnowledgeRefresh:()=>{}},return:wrapper};
  outer.__reactFiber$fixture={type:'div',memoizedProps:{},return:owner};
  const main={querySelectorAll:selector=>selector==='.ac-inline-parameters[data-share-city]'?[outer]:[],
    getAttribute:name=>name==='data-offer-price-rub'?value.dom.mainAmount:null};
  return {main,outer,owner,wrapper,props};
}

test('the public reader accepts the real transparent wrapper and binds the nearest DOM owner',()=>{
  const dom=publicDom(),value=readEuropePublicDetailState(dom.main);
  assert.equal(value.valid,true);assert.deepEqual(value.policy.identity,dom.props.priceIdentity);
  assert.deepEqual(value.saved,dom.props.savedCalculation);
  const direct=publicDom();direct.owner.return=null;assert.equal(readEuropePublicDetailState(direct.main).valid,true);
  for(const key of ['preparedEuropeCityContext','deliveryMarket','offerId','priceIdentity','savedCalculation',
    'initialScenario','canSave','autoCalculate','calculationUnavailable']){
    const changed=publicDom();changed.wrapper.memoizedProps[key]=key==='offerId'?'b'.repeat(24):
      key==='priceIdentity'?{...changed.props.priceIdentity,id:'b'.repeat(24)}:
      key==='savedCalculation'?{...changed.props.savedCalculation,version:'854e665a-6da9-456d-bc89-eacfd2285c7e'}:
      key==='initialScenario'?{}:key==='preparedEuropeCityContext'?false:key==='deliveryMarket'?'china':true;
    assert.deepEqual(readEuropePublicDetailState(changed.main),{valid:false,reason:'component_wrapper'},key);
  }
  const wrongOwner=publicDom();wrongOwner.owner.memoizedProps={};
  assert.equal(readEuropePublicDetailState(wrongOwner.main).valid,false,'cannot skip an unrelated nearest owner');
  const tooDeep=publicDom();let parent=tooDeep.owner;
  for(let i=0;i<32;i++)parent={type:'div',memoizedProps:{},return:parent};
  tooDeep.outer.__reactFiber$fixture=parent;
  assert.equal(readEuropePublicDetailState(tooDeep.main).valid,false,'owner beyond fixed bound is refused');
});

test('saved detail failure diagnostics expose only fixed reasons from an actual failed check',()=>{
  const changed=publicDom();changed.wrapper.memoizedProps.canSave=true;
  assert.throws(()=>checked(readEuropePublicDetailState(changed.main)),error=>{
    assert.equal(error.message,'europe_local_live_saved_detail');
    assert.equal(europeSavedDetailFailureReason(error),'component_wrapper');return true;
  });
  assert.throws(()=>checked({valid:false,reason:'PRIVATE_SAVED_AUTHOR_AND_PARAMETERS'}),error=>{
    assert.equal(europeSavedDetailFailureReason(error),'policy');return true;
  });
  for(const unrelated of [null,{},'PRIVATE_VALUE',Object.assign(Error('PRIVATE_MESSAGE'),
    {savedDetailReason:'component_wrapper',reason:'PRIVATE_SAVED_AUTHOR'})])
    assert.equal(europeSavedDetailFailureReason(unrelated),null);
});

test('saved month is proved without treating an absent old quote as a numeric price',()=>{
  const result=checked(snapshot());assert.equal(result.state,'restored_saved_edit_requires_quote');
  assert.equal(result.displayedTotalRub,null);assert.equal(result.listTotalRub,2000000);
  assert.equal(result.ledgerRows,0);assert.match(result.draftSha256,/^[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(result).includes('2023'),false);
  for(const mutate of [v=>v.saved=null,v=>v.saved.version='not-a-version',v=>v.saved.draft.extra='PRIVATE',
    v=>v.dom.mainAmount='0',v=>v.dom.mainAmount='2000000',v=>v.dom.attrs.error=null,v=>v.dom.attrs.estimate='stale',
    v=>v.dom.attrs.pending='true',v=>v.dom.controls.productionMonth='',v=>v.dom.controls.year='2024',
    v=>v.dom.controls.engineCc='1500',v=>v.dom.controls.powerHp='100',v=>v.dom.attrs.city='Москва',
    v=>v.dom.recalculateButton=false,v=>v.dom.priceVisible=false,v=>v.dom.cityVisible=false,
    v=>v.dom.priceText='Временная ошибка',v=>v.saved.draft.productionMonth='13',v=>v.saved.draft.fuel='other',
    v=>v.policy.offerId='b'.repeat(24),v=>v.policy.identity.sourceId='other',v=>v.policy.identity.market='china',
    v=>v.policy.initialScenarioNull=false,v=>v.policy.canSave=true,v=>v.policy.autoCalculate=true]){
    const value=snapshot();mutate(value);assert.throws(()=>checked(value),/europe_local_live_saved_detail/);
  }
});

test('a saved priced quote proves its own full ledger and city independently of the immutable catalog amount',()=>{
  const value=snapshot('priced'),result=checked(value);
  assert.equal(result.state,'restored_saved_quote');assert.equal(result.displayedTotalRub,1800000);
  assert.notEqual(result.displayedTotalRub,result.listTotalRub);assert.equal(result.ledgerRows,2);
  for(const mutate of [v=>v.saved.calculation.totalRub=2000000,v=>v.dom.mainAmount='2000000',
    v=>v.dom.priceText='2 000 000 ₽',v=>v.dom.primaryPriceText='18 000 001 ₽',v=>v.saved.calculation.deliveryCity='Москва',v=>v.dom.attrs.error='error',
    v=>v.dom.attrs.estimate=null,v=>v.saved.calculation.breakdown[0].amountRub++,
    v=>v.saved.calculation.breakdown.push({...v.saved.calculation.breakdown[0]}),
    v=>v.dom.ledger.pop(),v=>v.dom.ledger[0].amount='95001',v=>v.dom.ledger[0].id='unrelated',
    v=>v.saved.calculation.breakdown=[],v=>v.saved.calculation.totalRub=Number.NaN]){
    const changed=structuredClone(value);mutate(changed);assert.throws(()=>checked(changed),/europe_local_live_saved_detail/);
  }
});

test('the mandatory pristine witness keeps the original exact numeric equality and refuses generic unavailability',()=>{
  assert.equal(checked(snapshot('pristine')).state,'pristine');
  for(const mutate of [v=>v.dom.mainAmount=null,v=>v.dom.mainAmount='1999999',v=>v.dom.priceText='Цена по запросу',
    v=>v.policy.calculationUnavailable=true,v=>v.dom.attrs.error='saved_quote_requires_calculation']){
    const value=snapshot('pristine');mutate(value);assert.throws(()=>checked(value),/europe_local_live_saved_detail/);
  }
});

test('JS and host require a final distinct pristine witness, bounded saved cases and both full galleries',()=>{
  const good=report(),mutations=[v=>delete v.detailWitnesses,v=>v.detailWitnesses.cases.pop(),
    v=>v.detailWitnesses.cases.reverse(),v=>v.detailWitnesses.cases.push({...v.detailWitnesses.cases[2]}),
    v=>v.detailWitnesses.candidateLimit=4,v=>v.detailWitnesses.extra='PRIVATE',
    v=>v.detailWitnesses.cases[0].identitySha256=v.detailWitnesses.cases[2].identitySha256,
    v=>v.detailWitnesses.cases[0].state='generic_unavailable',v=>v.detailWitnesses.cases[0].displayedTotalRub=0,
    v=>v.detailWitnesses.cases[0].versionSha256=null,v=>v.detailWitnesses.cases[0].draftSha256=null,
    v=>v.detailWitnesses.cases[1].ledgerSha256=null,v=>v.detailWitnesses.cases[1].ledgerRows=129,
    v=>v.detailWitnesses.cases[1].displayedTotalRub=0,v=>v.detailWitnesses.cases[2].displayedTotalRub--,
    v=>v.detailWitnesses.cases[2].versionSha256='1'.repeat(64),v=>v.detailWitnesses.cases[2].galleryImageCount++,
    v=>v.detailClickAttempts=2,v=>v.detailHttpResponses='3',v=>v.detailHttpResponses=257,v=>v.detailHttpResponses=2,
    v=>v.detailHttpFailures=1,v=>v.backNavigationPassed=false];
  for(let i=0;i<3;i++)for(const key of ['parametersPassed','galleryPassed','navigationPassed','backPassed'])
    mutations.push(v=>v.detailWitnesses.cases[i][key]=false);
  mutations.push(v=>v.detailWitnesses.cases[0].viewports=[390]);
  const values=[good,...mutations.map(mutate=>{const value=structuredClone(good);mutate(value);return value;})];
  const pristine=structuredClone(good);pristine.detailWitnesses.cases=pristine.detailWitnesses.cases.slice(-1);
  pristine.detailClickAttempts=1;values.push(pristine);
  const expected=[true,...mutations.map(()=>false),true];
  assert.deepEqual(values.map(europeSavedDetailWitnessesPassed),expected);
  const script=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*args,**kwargs):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
print(json.dumps([bool(m.europe_saved_detail_witnesses_passed(value)) for value in json.load(sys.stdin)]))`;
  const result=spawnSync('python3',['-I','-B','-c',script,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
    {encoding:'utf8',timeout:20000,input:JSON.stringify(values)});
  assert.equal(result.status,0,result.stderr);assert.deepEqual(JSON.parse(result.stdout),expected);
});

test('the added live proof is mandatory for recovery and does not alter historical speed acceptance',()=>{
  const target={generationId:'gen_europe_123_1',manifestSha256:'a'.repeat(64)};
  const preserved=Object.fromEntries(['Korea','Uae','Green','Georgia'].map(name=>['preserved'+name+'Target',
    {generationId:'gen_'+name.toLowerCase()+'_456_1',manifestSha256:'e'.repeat(64)}]));
  const binding={runtimeSha:CATALOG_RECOVERY_RUNTIME,nonce:'b'.repeat(32),generationManifestSha256:'c'.repeat(64),oracleSha256:'d'.repeat(64),europeTarget:target,...preserved};
  const value={version:1,kind:'europe-local-browser-v1',codeScope:EUROPE_LOCAL_CODE_SCOPE,timingPolicy:EUROPE_LOCAL_TIMING_POLICY,
    speedGateRequired:false,speedPassed:null,timingObserved:true,passed:true,release:binding.runtimeSha,...binding,
    ...Object.fromEntries(['catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed','identityPassed','readOnlyBrowserFence','generationPinnedPassed','allPhotosPassed'].map(key=>[key,true])),
    galleryImageCount:14,galleryViewports:[390,1440],productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,
    apiRequests:12,siteRequests:100,elapsedMs:10000,checkedAt:new Date().toISOString(),
    modelSearchRequired:true,modelSearchPassed:true,modelSearchCases:EUROPE_MODEL_SEARCH_LIVE_QUERIES.map((query,index)=>
      ({query,total:index<2?24:48,matchedRows:24,identitySha256:(index<2?'1':'2').repeat(64)})),
    recommendationsRequired:true,recommendationsPassed:true,recommendationCounts:{sameModel:4,marketRows:4,crossMarketGroups:0,crossMarketRows:0,marketTotal:48,partial:false}};
  assert.equal(europeLocalLiveAcceptancePassed(value,binding),false);
  const complete={...value,...report()};assert.equal(europeLocalLiveAcceptancePassed(complete,binding),true);
  const childBinding={...brandModelPlan,...binding,runtimeSha:brandModelPlan.runtimeSha};
  const childMissing={...value,release:brandModelPlan.runtimeSha},childComplete={...complete,release:brandModelPlan.runtimeSha};
  assert.equal(europeLocalLiveAcceptancePassed(childMissing,childBinding),false);
  assert.equal(europeLocalLiveAcceptancePassed(childComplete,childBinding),true);
  for(const key of ['modelSearchPassed','recommendationsPassed'])
    assert.equal(europeLocalLiveAcceptancePassed({...childComplete,[key]:false},childBinding),false,key);
  const successorBinding={...binding,runtimeSha:JAPAN_SUCCESSOR_RUNTIME};
  const successorComplete={...complete,release:JAPAN_SUCCESSOR_RUNTIME};
  assert.equal(europeLocalLiveAcceptancePassed({...value,release:JAPAN_SUCCESSOR_RUNTIME},successorBinding),false);
  assert.equal(europeLocalLiveAcceptancePassed(successorComplete,successorBinding),true);
  for(const key of ['modelSearchRequired','modelSearchPassed','recommendationsRequired','recommendationsPassed'])
    assert.equal(europeLocalLiveAcceptancePassed({...successorComplete,[key]:false},successorBinding),false,key);
  assert.equal(europeLocalLiveAcceptancePassed({...value,release:EUROPE_MODEL_SEARCH_SPEED_RUNTIME},
    {...binding,runtimeSha:EUROPE_MODEL_SEARCH_SPEED_RUNTIME}),true);
  const script=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
v=json.load(sys.stdin);print(json.dumps([bool(m.europe_live_passed(report,plan,plan['oracleSha256'])) for report,plan in v]))`;
  const result=spawnSync('python3',['-I','-B','-c',script,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
    {encoding:'utf8',timeout:20000,input:JSON.stringify([[value,binding],[complete,binding],[childMissing,childBinding],[childComplete,childBinding],
      [{...value,release:EUROPE_MODEL_SEARCH_SPEED_RUNTIME},{...binding,runtimeSha:EUROPE_MODEL_SEARCH_SPEED_RUNTIME}]])});
  assert.equal(result.status,0,result.stderr);assert.deepEqual(JSON.parse(result.stdout),[false,true,false,true,true]);
});
