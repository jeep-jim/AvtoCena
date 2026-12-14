import {JAPAN_NATIONAL_RUNTIME} from '../scripts/catalog-next/japan-national-code-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {checkedJapanSharedLinksCardHref,japanSharedLinksStoredCityMatches,waitForJapanSharedLinksCityAdoption}
 from '../scripts/catalog-next/japan-shared-links-live.mjs';
import {japanDriveLiveCity,japanDriveCatalogUrl} from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF as exact}
 from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';

const legacy='Владивосток',owner='Новокузнецк',id='ajes-stats-city_regression';
const bare='/cars/offer/'+id,href=city=>bare+'?city='+encodeURIComponent(city);
const state=city=>({storedCity:city,cookie:'avtocena_city='+encodeURIComponent(city)});
function browserState(states){
 let now=0,reads=0;const waits=[];
 return {now:()=>now,reads:()=>reads,waits,
  page:{evaluate:async()=>states[Math.min(reads++,states.length-1)],waitForTimeout:async value=>{waits.push(value);now+=value;}}};
}

test('the legacy default remains Vladivostok while the exact successor explicitly uses Novokuznetsk',()=>{
 assert.equal(japanDriveLiveCity(exact.runtimeSha),owner);
 assert.equal(japanDriveLiveCity(exact.retainedRuntime),legacy);
 assert.equal(japanDriveLiveCity(JAPAN_NATIONAL_RUNTIME),owner);
 for(const runtimeSha of [JAPAN_NATIONAL_RUNTIME,exact.runtimeSha,exact.retainedRuntime]){
  const expectedCity=japanDriveLiveCity(runtimeSha);
  assert.equal(new URL(japanDriveCatalogUrl('awd',runtimeSha)).searchParams.get('city'),expectedCity);
  assert.equal(japanSharedLinksStoredCityMatches(state(expectedCity),{expectedCity}),true);
  assert.equal(checkedJapanSharedLinksCardHref(href(expectedCity),id,{expectedCity}),id);
 }
 assert.equal(japanSharedLinksStoredCityMatches(state(legacy)),true);
 assert.equal(japanSharedLinksStoredCityMatches(state(owner)),false);
 assert.equal(checkedJapanSharedLinksCardHref(href(legacy),id),id);
 assert.throws(()=>checkedJapanSharedLinksCardHref(href(owner),id),/japan_shared_links_live_city/);
});

test('explicit owner city requires both storage values and rejects foreign or duplicate cookies',()=>{
 const options={expectedCity:owner};
 assert.equal(japanSharedLinksStoredCityMatches(state(owner),options),true);
 assert.equal(japanSharedLinksStoredCityMatches({...state(owner),cookie:'other=1; '+state(owner).cookie},options),true);
 for(const value of [state(legacy),state('Москва'),null,
  {...state(owner),storedCity:legacy},{...state(owner),storedCity:' '+owner},
  {...state(owner),cookie:state(legacy).cookie},{...state(owner),cookie:'avtocena_city='},
  {...state(owner),cookie:state(owner).cookie+'; '+state(owner).cookie},
  {...state(owner),cookie:state(owner).cookie+'; '+state(legacy).cookie},
  {...state(owner),cookie:'avtocena_city=%E0%A4%A'}])
  assert.equal(japanSharedLinksStoredCityMatches(value,options),false);
});

test('explicit owner hrefs preserve exact identity, origin and unambiguous city checks',()=>{
 const options={expectedCity:owner};
 for(const value of [bare,bare+'/subaru-forester',href(owner),'https://avtocena.com'+href(owner)])
  assert.equal(checkedJapanSharedLinksCardHref(value,id,options),id);
 for(const query of ['city='+encodeURIComponent(legacy),'city=Москва','city=','city=%E0%A4%A',
  'city='+encodeURIComponent(owner)+'&city='+encodeURIComponent(owner),
  'city='+encodeURIComponent(owner)+'&city='+encodeURIComponent(legacy)])
  assert.throws(()=>checkedJapanSharedLinksCardHref(bare+'?'+query,id,options),/japan_shared_links_live_city/);
 for(const value of ['https://foreign.example'+href(owner),'https://user:password@avtocena.com'+href(owner),href(owner)+'#fragment'])
  assert.throws(()=>checkedJapanSharedLinksCardHref(value,id,options),/japan_shared_links_live_card_href/);
 assert.throws(()=>checkedJapanSharedLinksCardHref(href(owner),id+'wrong',options),/japan_shared_links_live_card_identity/);
});

test('the owner adoption wait observes stale city becoming the URL city without writing storage',async()=>{
 const b=browserState([state('Москва'),state(owner)]);
 await waitForJapanSharedLinksCityAdoption(b.page,{expectedCity:owner,timeoutMs:500,now:b.now});
 assert.equal(b.reads(),2);assert.deepEqual(b.waits,[100]);
});

test('legacy adoption still succeeds and the reproduced owner mismatch still fails under legacy default',async()=>{
 const good=browserState([state(legacy)]);
 await waitForJapanSharedLinksCityAdoption(good.page,{timeoutMs:200,now:good.now});
 assert.equal(good.reads(),1);assert.deepEqual(good.waits,[]);
 const mismatch=browserState([state(owner)]);
 await assert.rejects(waitForJapanSharedLinksCityAdoption(mismatch.page,{timeoutMs:200,now:mismatch.now}),
  /japan_shared_links_live_city_persistence/);
 assert.equal(mismatch.now(),200);assert.equal(mismatch.reads(),3);
});

test('explicit owner waits reject wrong and duplicate persisted cities within their original budget',async()=>{
 for(const value of [state(legacy),state('Москва'),{...state(owner),cookie:state(owner).cookie+'; '+state(owner).cookie}]){
  const b=browserState([value]);
  await assert.rejects(waitForJapanSharedLinksCityAdoption(b.page,{expectedCity:owner,timeoutMs:250,now:b.now}),
   /japan_shared_links_live_city_persistence/);
  assert.equal(b.now(),250);assert.deepEqual(b.waits,[100,100,50]);
 }
 for(const timeoutMs of [0,-1,10001,Infinity,NaN]){
  const b=browserState([state(owner)]);
  await assert.rejects(waitForJapanSharedLinksCityAdoption(b.page,{expectedCity:owner,timeoutMs,now:b.now}),
   /japan_shared_links_live_city_persistence/);assert.equal(b.reads(),0);
 }
});

test('an invalid configured city cannot make empty persistence or href city count as a match',async()=>{
 for(const expectedCity of ['',null,42,' '+owner,owner+' ']){
  assert.equal(japanSharedLinksStoredCityMatches(state(''),{expectedCity}),false);
  assert.throws(()=>checkedJapanSharedLinksCardHref(bare,id,{expectedCity}),/japan_shared_links_live_city/);
  const b=browserState([state('')]);
  await assert.rejects(waitForJapanSharedLinksCityAdoption(b.page,{expectedCity,timeoutMs:200,now:b.now}),
   /japan_shared_links_live_city_persistence/);assert.equal(b.reads(),0);
 }
});

test('all drive observer card and persistence boundaries receive the runtime-selected city',async()=>{
 const source=await fs.readFile(new URL('../scripts/catalog-next/japan-drive-live.mjs',import.meta.url),'utf8');
 const calls=source.split('\n').filter(line=>/checkedJapanSharedLinksCardHref\(|waitForJapanSharedLinksCityAdoption\(/.test(line));
 const cards=calls.filter(line=>line.includes('checkedJapanSharedLinksCardHref('));
 // Three original card boundaries plus the combined-filter initial and
 // continuation lists must all receive the same explicit owner city.
 assert.equal(cards.filter(line=>!line.includes('national_tail_identity')).length,5);
 assert.equal(cards.filter(line=>line.includes('national_tail_identity')).length,1);
 assert.equal(calls.filter(line=>line.includes('waitForJapanSharedLinksCityAdoption(')).length,2);
 for(const line of calls)assert.match(line,/expectedCity:CITY/,line);
 assert.match(source,/CITY=japanDriveLiveCity\(runtimeSha\)/);
});
