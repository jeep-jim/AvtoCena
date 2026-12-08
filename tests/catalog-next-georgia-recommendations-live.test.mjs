import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {relatedSavedSelection,relatedSavedRub,relatedDetailUrlMatches,checkedGeorgiaRelatedResponse,
 relatedCardPriceMatches,relatedSavedForeignCandidates,sameGeorgiaRelatedOwnSnapshot,runGeorgiaRecommendationsLive} from '../scripts/catalog-next/georgia-recommendations-live.mjs';
import {GEORGIA_RECOMMENDATIONS_LIVE_FLAGS,georgiaRecommendationsObservationPassed,
 georgiaRecommendationsLiveAcceptancePassed} from '../scripts/catalog-next/georgia-recommendations-browser.mjs';

const CITY='Владивосток',ORIGIN='https://avtocena.com',clone=structuredClone;
const hash=value=>createHash('sha256').update(value).digest('hex');
const target={generationId:'gen_georgia_987654321_1',manifestSha256:'b'.repeat(64)};
const runtime='a'.repeat(40),nonce='c'.repeat(32),generationManifestSha256='d'.repeat(64),oracleSha256='e'.repeat(64);
const at='2026-12-08T03:00:00.000Z';
function row(n,market='georgia',rub=2123456.4){
 const sourceOfferId=String(n),own=market==='georgia',prefix={georgia:'Georgia',china:'China',korea:'Korea',uae:'Uae'}[market];
 const generationId=own?target.generationId:'gen_'+market+'_987654322_1';
 return {id:own?hash('autopapa_georgia_open:'+sourceOfferId).slice(0,24):market+'-'+sourceOfferId,
  sourceOfferId,market,make:'Chevrolet',model:'Trail Blazer',offerType:'fixed',year:2021,mileageKm:n===4?null:n*1000,
  images:[],...(prefix?{
   ['prepared'+prefix+'Selection']:{version:1,generationId,city:CITY},
   ['prepared'+prefix+'CityPrices']:{version:1,generationId,values:{[CITY]:rub}},
  }:{})};
}
const current=row(1);
function responseData(){return {kind:'related',current:{id:current.id,market:'georgia'},make:'Chevrolet',familyModel:'Trail Blazer',
 stockModels:[],sameModel:[row(2)],marketRows:[row(3)],crossMarketGroups:[{market:'china',items:[row(4,'china')]}],marketTotal:14600,partial:false};}
function urlFor(offer,{slug=true}={}){
 const selection=relatedSavedSelection(offer),query=new URLSearchParams({city:CITY,...(selection?{market:offer.market,preparedCut:selection.generationId}:{})});
 return '/cars/offer/'+offer.id+(slug?'/chevrolet-trail-blazer-2021':'')+'?'+query;
}
function observation(width){return {width,currentId:current.id,sameModelIds:[row(2).id],marketIds:[row(3).id],
 crossMarketGroups:[{market:'china',itemsIds:[row(4,'china').id]}],pricesChecked:3,mileageChecked:2,pageErrors:0,browserResponses:1,
 crossMarketCase:'available_saved',savedCrossNavigationCandidates:1,ownCardNavigationPassed:true,crossCardNavigationPassed:true,
 backPassed:true,pricePassed:true,cityPassed:true,identityPassed:true};}
function binding(){return {runtimeSha:runtime,nonce,generationManifestSha256,oracleSha256,georgiaTarget:clone(target),
 startedAt:'2026-12-08T02:59:00.000Z',finishedAt:'2026-12-08T03:01:00.000Z'};}
function report(){return {version:1,kind:'georgia-recommendations-live-v1',release:runtime,nonce,generationManifestSha256,oracleSha256,
 georgiaTarget:clone(target),city:CITY,viewports:[390,1440],passed:true,
 ...Object.fromEntries(GEORGIA_RECOMMENDATIONS_LIVE_FLAGS.map(key=>[key,true])),
 crossMarketCase:'available_saved',otherMarketsPassed:true,
 timingObserved:true,speedGateRequired:false,speedPassed:null,productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,
 apiRequests:6,siteRequests:30,elapsedMs:60000,checkedAt:at,observations:[observation(390),observation(1440)],
 allowedRequests:Array.from({length:30},(_,index)=>({origin:ORIGIN,method:'GET',api:index<6,
  path:index<2?'/api/health':index<3?'/api/catalog/georgia':index<6?'/api/catalog/recommendations':'/_next/static/fixture.js'})),
 screenshots:[390,1440].map(width=>({name:width+'-recommendations.png',width,bytes:1000,sha256:'f'.repeat(64)}))};}

test('saved totals belong to the exact market generation and city; unknown is not zero or a guessed price',()=>{
 for(const market of ['georgia','china','korea','uae']){
  const offer=row(2,market);assert.equal(relatedSavedSelection(offer).city,CITY);assert.equal(relatedSavedRub(offer),2123456.4);
  const prefix={georgia:'Georgia',china:'China',korea:'Korea',uae:'Uae'}[market],prices=offer['prepared'+prefix+'CityPrices'];
  prices.values[CITY]=null;assert.equal(relatedSavedRub(offer),null);
  for(const invalid of [0,-1,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,'1000000',undefined]){
   prices.values[CITY]=invalid;assert.equal(relatedSavedRub(offer),undefined);
  }
  prices.values[CITY]=123;prices.generationId='gen_'+market+'_222_1';assert.equal(relatedSavedRub(offer),undefined);
 }
 assert.equal(relatedSavedRub(row(2),'Москва'),undefined);assert.equal(relatedSavedRub(row(2,'europe')),undefined);
 const bad=row(2);bad.preparedGeorgiaSelection.version=2;assert.equal(relatedSavedRub(bad),undefined);
});

test('detail links preserve the own or foreign saved cut and city without accepting quote-changing query parameters',()=>{
 for(const market of ['georgia','china','korea','uae','europe'])for(const slug of [false,true]){
  const offer=row(2,market),href=urlFor(offer,{slug});assert.equal(relatedDetailUrlMatches(href,offer),true);
  assert.equal(relatedDetailUrlMatches(ORIGIN+href,offer),true);
  for(const suffix of ['&city=Москва','&city='+encodeURIComponent(CITY),'&preparedCut=gen_georgia_222_1',
   '&powerHp=160','&estimate=untrusted','&calculation=private','&edit=1','&market=china','&unknown=1','#other'])
   assert.equal(relatedDetailUrlMatches(href+suffix,offer),false,market+' '+suffix);
  assert.equal(relatedDetailUrlMatches('https://example.invalid'+href,offer),false);
  assert.equal(relatedDetailUrlMatches('https://user@avtocena.com'+href,offer),false);
  assert.equal(relatedDetailUrlMatches(href.replace('/cars/offer/'+offer.id,'/cars/offer/not-the-same-id'),offer),false);
  assert.equal(relatedDetailUrlMatches(href,offer,'Москва'),false);
 }
 const foreign=row(4,'china');assert.equal(relatedDetailUrlMatches(urlFor(foreign).replace(relatedSavedSelection(foreign).generationId,target.generationId),foreign),false);
 assert.equal(relatedDetailUrlMatches(urlFor(row(2))+'/extra',row(2)),false);
});

test('legal retro offers retain their on-request display and do not become priced foreign-navigation candidates',()=>{
 const modern=row(4,'uae'),older=row(5,'uae');
 for(const year of [1886,1960,1989,'1989']){
  older.year=year;
  assert.equal(relatedSavedRub(older),2123456.4,'the accepted ledger is not mutated or hidden');
  assert.equal(relatedCardPriceMatches(older,'Цена по запросу'),true);
  assert.equal(relatedCardPriceMatches(older,'2 123 456 ₽'),false);
  assert.deepEqual(relatedSavedForeignCandidates({crossMarketGroups:[{market:'uae',items:[older,modern]}]}),[modern]);
 }
 for(const year of [1885,1990,2021,null]){
  older.year=year;
  assert.equal(relatedCardPriceMatches(older,'2 123 456 ₽'),true);
  assert.deepEqual(relatedSavedForeignCandidates({crossMarketGroups:[{market:'uae',items:[older]}]}),[older]);
 }
});

test('the public response accepts complete or explicitly partial independent groups without mutating evidence',()=>{
 for(const partial of [false,true]){
  const data=responseData();data.partial=partial;const before=JSON.stringify(data);
  assert.equal(checkedGeorgiaRelatedResponse(data,current,target),data);assert.equal(JSON.stringify(data),before);
 }
 const ownOnly=responseData();ownOnly.crossMarketGroups=[];ownOnly.partial=true;
 assert.equal(checkedGeorgiaRelatedResponse(ownOnly,current,target),ownOnly,'an unavailable saved neighbor does not erase valid own groups');
});

test('warm and browser responses pin every own field while permitting independent saved neighbor updates',()=>{
 const before=responseData();assert.equal(sameGeorgiaRelatedOwnSnapshot(before,clone(before)),true);
 const neighborMutations=[
  data=>{data.crossMarketGroups=[];data.partial=true;},
  data=>{data.crossMarketGroups=[{market:'korea',items:[row(9,'korea')]}];},
  data=>{data.crossMarketGroups[0].items=[row(9,'china',3000000)];data.partial=true;},
 ];
 for(const change of neighborMutations){
  const after=clone(before);change(after);checkedGeorgiaRelatedResponse(after,current,target);
  assert.equal(sameGeorgiaRelatedOwnSnapshot(before,after),true);
 }
 const ownMutations=[
  data=>{data.current.id=row(99).id;},data=>{data.make='Toyota';},data=>{data.familyModel='Camry';},
  data=>{data.marketTotal++;},data=>{data.stockModels=['Other'];},data=>{data.sameModel=[row(9)];},
  data=>{data.marketRows=[row(8)];},data=>{data.sameModel[0].images=['/different-image.jpg'];},
  data=>{data.marketRows[0].mileageKm++;},
  data=>{data.sameModel[0].preparedGeorgiaCityPrices.values[CITY]++;},
  data=>{data.marketRows[0].preparedGeorgiaSelection.generationId='gen_georgia_222_1';},
 ];
 for(const change of ownMutations){const after=clone(before);change(after);assert.equal(sameGeorgiaRelatedOwnSnapshot(before,after),false);}
 const invalidNeighbor=clone(before);invalidNeighbor.crossMarketGroups[0].items[0].vin='private';
 assert.equal(sameGeorgiaRelatedOwnSnapshot(before,invalidNeighbor),true);
 assert.throws(()=>checkedGeorgiaRelatedResponse(invalidNeighbor,current,target),/identity_or_private/,
  'independent neighbors still undergo complete DTO validation before own snapshot comparison');
});

test('the API response rejects private fields, current/duplicate IDs and incorrect group membership',()=>{
 for(const privateKey of ['operational','vin','frameNumber','sourceId'])for(const slot of ['sameModel','marketRows','cross']){
  const data=responseData(),offer=slot==='cross'?data.crossMarketGroups[0].items[0]:data[slot][0];offer[privateKey]=null;
  assert.throws(()=>checkedGeorgiaRelatedResponse(data,current,target),/identity_or_private/,slot+' '+privateKey);
 }
 const mutations=[
  data=>{data.sameModel[0]=clone(current);},
  data=>{data.marketRows[0]=clone(data.sameModel[0]);},
  data=>{data.crossMarketGroups[0].items[0].id=data.sameModel[0].id;},
  data=>{data.crossMarketGroups[0].items[0].market='korea';},
  data=>{data.crossMarketGroups.push(clone(data.crossMarketGroups[0]));},
  data=>{data.crossMarketGroups[0].market='georgia';},
  data=>{data.crossMarketGroups[0].items=[];},
  data=>{data.crossMarketGroups[0].items=Array.from({length:5},(_,index)=>row(20+index,'china'));},
  data=>{data.crossMarketGroups[0].items[0].preparedGeorgiaSelection=clone(current.preparedGeorgiaSelection);},
 ];
 for(const change of mutations){const data=responseData();change(data);assert.throws(()=>checkedGeorgiaRelatedResponse(data,current,target),/georgia_recommendations_live_/);}
});

test('own recommendations require verified source ID derivation and exact city/cut; response totals remain numeric',()=>{
 const mutations=[
  data=>{data.kind='alternatives';},data=>{data.current.id=row(99).id;},data=>{data.current.market='china';},
  data=>{data.make='Toyota';},data=>{data.familyModel='';},data=>{data.marketTotal=null;},data=>{data.marketTotal='14600';},
  data=>{data.marketTotal=1.5;},data=>{data.partial='false';},data=>{data.stockModels=[row(5)];},
  data=>{data.sameModel=[];},data=>{data.marketRows=[];},data=>{data.sameModel=Array.from({length:5},(_,index)=>row(10+index));},
  data=>{data.sameModel[0].sourceOfferId='999';},data=>{data.sameModel[0].id='not-a-derived-source-id';},
  data=>{data.sameModel[0].preparedGeorgiaSelection.generationId='gen_georgia_555_1';},
  data=>{data.sameModel[0].preparedGeorgiaSelection.city='Москва';},
  data=>{data.sameModel[0].preparedGeorgiaCityPrices.generationId='gen_georgia_555_1';},
  data=>{delete data.sameModel[0].preparedGeorgiaCityPrices.values[CITY];},
  data=>{data.sameModel[0].preparedGeorgiaCityPrices.values[CITY]=Infinity;},
 ];
 for(const change of mutations){const data=responseData();change(data);assert.throws(()=>checkedGeorgiaRelatedResponse(data,current,target),/georgia_recommendations_live_/);}
 const unknown=responseData();unknown.sameModel[0].preparedGeorgiaCityPrices.values[CITY]=null;
 assert.equal(checkedGeorgiaRelatedResponse(unknown,current,target),unknown);
});

test('visible price matching distinguishes prepared totals, retained seller prices, selection and unknown',()=>{
 const priced=row(2);assert.equal(relatedCardPriceMatches(priced,'2 123 456 ₽'),true);
 assert.equal(relatedCardPriceMatches(priced,'2\u00a0123\u202f456₽'),true);
 for(const wrong of ['2 123 457 ₽','2 123 456 USD','Цена по запросу','2 123 456'])assert.equal(relatedCardPriceMatches(priced,wrong),false);
 const seller={...row(2,'georgia',null),catalogPricingMode:'seller',calculationStatus:'needs_data',sellerPriceRub:901234};
 assert.equal(relatedCardPriceMatches(seller,'901 234 ₽'),true);assert.equal(relatedCardPriceMatches(seller,'2 123 456 ₽'),false);
 const selection={...row(2,'georgia',null),modificationSelection:{status:'selection_required'}};
 assert.equal(relatedCardPriceMatches(selection,'Выбрать модификацию'),true);assert.equal(relatedCardPriceMatches(selection,'Цена по запросу'),false);
 assert.equal(relatedCardPriceMatches(row(2,'georgia',null),'Цена по запросу'),true);
 assert.equal(relatedCardPriceMatches(row(2,'georgia',null),'0 ₽'),false);
 assert.equal(relatedCardPriceMatches(row(2,'europe'),'1 234 ₽'),null,'absence of a saved ledger does not manufacture verified pricing');
});

test('live acceptance requires exact runtime, nonce, oracle, own generation, city, timing bounds and every functional verdict',()=>{
 assert.equal(georgiaRecommendationsLiveAcceptancePassed(report(),binding()),true);
 const patches=[{version:2},{kind:'different'},{passed:false},{release:'f'.repeat(40)},{nonce:'f'.repeat(32)},
  {generationManifestSha256:'f'.repeat(64)},{oracleSha256:'f'.repeat(64)},{georgiaTarget:{...target,generationId:'gen_georgia_222_1'}},
  {georgiaTarget:{...target,manifestSha256:'f'.repeat(64)}},{city:'Москва'},{viewports:[1440,390]},
  {timingObserved:false},{speedGateRequired:true},{speedPassed:true},{productionMutations:1},{directSupplierApiRequests:1},{unexpectedRequests:1},
  {apiRequests:5},{apiRequests:33},{siteRequests:257},{siteRequests:5},{elapsedMs:-1},{elapsedMs:240001},{elapsedMs:NaN},
  {checkedAt:'invalid'},{checkedAt:'2026-12-08T02:58:59.000Z'},{checkedAt:'2026-12-08T03:01:01.000Z'},
  {failure:{phase:'browser',code:'georgia_recommendations_live_observation_failed'}},{failureDiagnostic:{}},
 ];
 for(const patch of patches)assert.equal(georgiaRecommendationsLiveAcceptancePassed({...report(),...patch},binding()),false,JSON.stringify(patch));
 for(const flag of GEORGIA_RECOMMENDATIONS_LIVE_FLAGS)assert.equal(georgiaRecommendationsLiveAcceptancePassed({...report(),[flag]:false},binding()),false,flag);
});

test('both real viewport observations require disjoint own/foreign IDs, successful navigation and zero page errors',()=>{
 assert.equal(georgiaRecommendationsObservationPassed(observation(390),390),true);
 const mutations=[
  value=>{value.currentId=value.sameModelIds[0];},value=>{value.marketIds=[...value.sameModelIds];},
  value=>{value.crossMarketGroups[0].itemsIds=[...value.marketIds];},value=>{value.crossMarketGroups=[];},
  value=>{value.crossMarketGroups.push(clone(value.crossMarketGroups[0]));},
  value=>{value.crossMarketGroups[0].market='unrelated';},value=>{value.sameModelIds=[];},
  value=>{value.pageErrors=1;},value=>{value.browserResponses=0;},value=>{value.browserResponses=NaN;},
  value=>{value.ownCardNavigationPassed=false;},value=>{value.crossCardNavigationPassed=false;},value=>{value.backPassed=false;},
 ];
 for(const change of mutations){const value=observation(390);change(value);assert.equal(georgiaRecommendationsObservationPassed(value,390),false);}
 for(const observations of [[observation(390)],[observation(1440),observation(390)],[observation(390),observation(390)]])
  assert.equal(georgiaRecommendationsLiveAcceptancePassed({...report(),observations},binding()),false);
});

test('unavailable saved neighbors produce explicit nullable outcomes without weakening mandatory own-market checks',()=>{
 for(const availableCount of [0,1,2])for(const retainedGroups of [false,true]){
  const value=report();
  value.observations=value.observations.map((observed,index)=>index<availableCount?observed:{...observed,
   crossMarketGroups:retainedGroups?observed.crossMarketGroups:[],crossMarketCase:'no_available_saved_offer',savedCrossNavigationCandidates:0,crossCardNavigationPassed:null});
  value.crossMarketCase=['no_available_saved_offer','partially_available_saved','available_saved'][availableCount];
  value.otherMarketsPassed=availableCount===2?true:null;
  assert.equal(georgiaRecommendationsLiveAcceptancePassed(value,binding()),true,JSON.stringify({availableCount,retainedGroups}));
  for(const flag of GEORGIA_RECOMMENDATIONS_LIVE_FLAGS)
   assert.equal(georgiaRecommendationsLiveAcceptancePassed({...value,[flag]:false},binding()),false,flag);
  for(const otherMarketsPassed of availableCount===2?[null,false]:[true,false])
   assert.equal(georgiaRecommendationsLiveAcceptancePassed({...value,otherMarketsPassed},binding()),false);
  const incorrectCase=availableCount===0?'available_saved':'no_available_saved_offer';
  assert.equal(georgiaRecommendationsLiveAcceptancePassed({...value,crossMarketCase:incorrectCase},binding()),false);
 }
 const absent={...observation(390),crossMarketCase:'no_available_saved_offer',savedCrossNavigationCandidates:0,crossCardNavigationPassed:null,crossMarketGroups:[]};
 assert.equal(georgiaRecommendationsObservationPassed(absent,390),true);
 for(const patch of [{crossMarketCase:null},{crossMarketCase:'partially_available_saved'},{crossCardNavigationPassed:true},
  {crossCardNavigationPassed:false},{crossCardNavigationPassed:undefined},{ownCardNavigationPassed:null},
  {savedCrossNavigationCandidates:1},{savedCrossNavigationCandidates:null},{savedCrossNavigationCandidates:undefined},
  {sameModelIds:[]},{marketIds:[]},{backPassed:false},{pageErrors:1},{browserResponses:0}])
  assert.equal(georgiaRecommendationsObservationPassed({...absent,...patch},390),false,JSON.stringify(patch));
 for(const crossCardNavigationPassed of [null,false,undefined])
  assert.equal(georgiaRecommendationsObservationPassed({...observation(390),crossCardNavigationPassed},390),false);
 for(const savedCrossNavigationCandidates of [0,21,-1,1.5,null,undefined])
  assert.equal(georgiaRecommendationsObservationPassed({...observation(390),savedCrossNavigationCandidates},390),false);
});

test('the live read-only verdict is bound to the complete same-origin GET/HEAD journal and API allowlist',()=>{
 const valid=report();valid.allowedRequests[6].method='HEAD';assert.equal(georgiaRecommendationsLiveAcceptancePassed(valid,binding()),true);
 const mutations=[
  value=>{delete value.allowedRequests;},value=>{value.allowedRequests.pop();},
  value=>{value.allowedRequests[0].method='POST';},value=>{value.allowedRequests[0].origin='https://supplier.example.invalid';},
  value=>{value.allowedRequests[0].path='/api/crm/settings';},value=>{value.allowedRequests[0].api=false;},
  value=>{value.allowedRequests[6].api=true;},
 ];
 for(const change of mutations){const value=report();change(value);assert.equal(georgiaRecommendationsLiveAcceptancePassed(value,binding()),false);}
});

test('live screenshot declarations preserve both observed widths and exact file identities for subsequent byte verification',()=>{
 const mutations=[
  value=>{delete value.screenshots;},value=>{value.screenshots.pop();},value=>{value.screenshots.reverse();},
  value=>{value.screenshots[0].name='../390-recommendations.png';},value=>{value.screenshots[0].width=1440;},
  value=>{value.screenshots[0].bytes=24;},value=>{value.screenshots[0].bytes=Infinity;},value=>{value.screenshots[0].sha256='not-a-digest';},
 ];
 for(const change of mutations){const value=report();change(value);assert.equal(georgiaRecommendationsLiveAcceptancePassed(value,binding()),false);}
});

async function environmentFor(t){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-recommendations-live-test-'));
 t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const oraclePath=path.join(directory,'oracle.json');await fs.writeFile(oraclePath,JSON.stringify({runtimeSha:runtime,generationManifestSha256}));
 return {EXPECTED_RELEASE_SHA:runtime,VERIFICATION_NONCE:nonce,GEORGIA_GENERATION_ID:target.generationId,
  GEORGIA_MANIFEST_SHA256:target.manifestSha256,ORACLE_PATH:oraclePath,OUTPUT:path.join(directory,'report.json')};
}
function checkRead(url,options){assert.equal(url.origin,ORIGIN);assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');}

test('controlled health failures stay failed and never start Chromium or leak an underlying private error',async t=>{
 for(const failure of ['wrong-release','private-error']){
  const environment=await environmentFor(t),reads=[];
  const value=await runGeorgiaRecommendationsLive({environment,fetcher:async(url,options)=>{
   checkRead(url,options);reads.push(url.pathname);
   if(failure==='private-error')throw Error('PRIVATE-TOKEN https://private.example.invalid/secret');
   return Response.json({ok:true,releaseSha:'f'.repeat(40),calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'});
  }});
  assert.deepEqual(reads,['/api/health']);assert.equal(value.passed,false);assert.equal(value.healthBeforePassed,false);
  assert.equal(value.failure.phase,'health_before');assert.equal(value.observations.length,0);assert.equal(value.screenshots.length,0);
  assert.equal(georgiaRecommendationsLiveAcceptancePassed(value,binding()),false);
  assert.doesNotMatch(JSON.stringify(value),/PRIVATE-TOKEN|private\.example/);
  assert.deepEqual(JSON.parse(await fs.readFile(environment.OUTPUT,'utf8')),value);
 }
});

test('bounded discovery stops after two empty saved-model searches without provider or browser fallback',async t=>{
 const environment=await environmentFor(t),reads=[];
 const value=await runGeorgiaRecommendationsLive({environment,fetcher:async(url,options)=>{
  checkRead(url,options);reads.push(url);
  if(url.pathname==='/api/health')return Response.json({ok:true,releaseSha:runtime,calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'});
  assert.equal(url.pathname,'/api/catalog/georgia');assert.equal(url.searchParams.get('city'),CITY);assert.equal(url.searchParams.get('preparedCut'),target.generationId);
  return Response.json({ok:true,generationId:target.generationId,preparedGeorgia:{...target,sourceObservedAt:at,pricingAsOf:at},
   page:1,pageSize:24,total:0,items:[]},{headers:{'x-avtocena-georgia-generation':target.generationId,'x-avtocena-georgia-manifest':target.manifestSha256}});
 }});
 assert.equal(value.passed,false);assert.equal(value.healthBeforePassed,true);assert.equal(value.apiPassed,false);
 assert.equal(value.failure.code,'georgia_recommendations_live_available_own_market');assert.equal(value.apiRequests,3);
 assert.deepEqual(reads.slice(1).map(url=>[url.searchParams.get('make'),url.searchParams.get('model')]),[['Chevrolet','Trail Blazer'],['Toyota','Camry']]);
 assert.equal(value.discovery.length,2);assert.equal(value.observations.length,0);assert.equal(value.directSupplierApiRequests,0);
});

test('invalid release binding is rejected before any controlled public read',async()=>{
 let reads=0;await assert.rejects(runGeorgiaRecommendationsLive({environment:{EXPECTED_RELEASE_SHA:'bad',VERIFICATION_NONCE:nonce},fetcher:async()=>{reads++;throw Error('must_not_read');}}),/georgia_recommendations_live_binding/);
 assert.equal(reads,0);
});
