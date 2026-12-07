import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {checkedJapanSharedLinksCardHref,japanSharedLinksStoredCityMatches,waitForJapanSharedLinksCityAdoption,initializeJapanSharedLinksTheme} from '../scripts/catalog-next/japan-shared-links-live.mjs';
import {JAPAN_SHARED_LINKS_CITY as city} from '../scripts/catalog-next/japan-shared-links-code-browser.mjs';

const id='ajes-stats-abc_123--opaque',bare='/cars/offer/'+id;
const stored=()=>({storedCity:city,cookie:'avtocena_city='+encodeURIComponent(city)});

test('ordinary Japan card identity permits the existing bare URL and an explicit matching city',()=>{
 for(const href of [bare,bare+'/honda-step-wagon-2022','https://avtocena.com'+bare,bare+'?city='+encodeURIComponent(city)])
  assert.equal(checkedJapanSharedLinksCardHref(href,id),id);
});

test('a Japan card with an explicit false, blank, ambiguous or malformed city is rejected',()=>{
 for(const query of ['city=Москва','city=','city=%E0%A4%A','city='+encodeURIComponent(city)+'&city=Москва',
  'city='+encodeURIComponent(city)+'&city='+encodeURIComponent(city)])
  assert.throws(()=>checkedJapanSharedLinksCardHref(bare+'?'+query,id),/japan_shared_links_live_city/);
});

test('the card observer rejects foreign origins, credentials and fragment navigation',()=>{
 for(const href of ['https://example.com'+bare,'//example.com'+bare,'http://avtocena.com'+bare,
  'https://user:password@avtocena.com'+bare,bare+'#other',' '+bare,null])
  assert.throws(()=>checkedJapanSharedLinksCardHref(href,id),/japan_shared_links_live_card_href/);
});

test('the card observer requires the exact independent API identity in the real detail route',()=>{
 for(const href of ['/cars/japan/'+id,'/cars/offer/ajes-stats-other',bare+'/slug/extra','/cars/offer/'+id+'%2Fextra',
  '/cars/offer/%E0%A4%A',bare+'/'])
  assert.throws(()=>checkedJapanSharedLinksCardHref(href,id),/japan_shared_links_live_card_identity/);
 assert.throws(()=>checkedJapanSharedLinksCardHref(bare,'not-a-Japan-id'),/japan_shared_links_live_card_identity/);
});

test('Japan delivery city requires the actual matching cookie and localStorage pair',()=>{
 assert.equal(japanSharedLinksStoredCityMatches(stored()),true);
 assert.equal(japanSharedLinksStoredCityMatches({...stored(),cookie:'other=1; '+stored().cookie+'; another=value'}),true);
 for(const change of [{storedCity:null},{storedCity:''},{storedCity:'Москва'},{cookie:''},{cookie:'avtocena_city=Москва'},
  {cookie:'avtocena_city=%E0%A4%A'},{cookie:'prefix_avtocena_city='+encodeURIComponent(city)},
  {cookie:stored().cookie+'; avtocena_city=Москва'},{cookie:stored().cookie+'; '+stored().cookie}])
  assert.equal(japanSharedLinksStoredCityMatches({...stored(),...change}),false,JSON.stringify(change));
 assert.equal(japanSharedLinksStoredCityMatches(null),false);
});

function browserState(states){
 let clock=0,reads=0;const waits=[];
 return {page:{async evaluate(){const state=states[Math.min(reads,states.length-1)];reads++;return state;},
  async waitForTimeout(ms){waits.push(ms);clock+=ms;}},now:()=>clock,reads:()=>reads,waits,elapsed:()=>clock};
}

test('city adoption waits for the real matching state instead of seeding a successful city',async()=>{
 const b=browserState([{storedCity:'Москва',cookie:'avtocena_city=Москва'},stored()]);
 await waitForJapanSharedLinksCityAdoption(b.page,{timeoutMs:500,now:b.now});
 assert.ok(b.reads()>1);assert.ok(b.elapsed()>0&&b.elapsed()<=500);
 assert.ok(b.waits.every(ms=>ms>0&&ms<=100));
});

test('missing or wrong persisted city fails within the bounded adoption wait',async()=>{
 for(const state of [{storedCity:null,cookie:''},{storedCity:city,cookie:'avtocena_city=Москва'},
  {storedCity:'Москва',cookie:stored().cookie}]){
  const b=browserState([state]);
  await assert.rejects(waitForJapanSharedLinksCityAdoption(b.page,{timeoutMs:200,now:b.now}),/japan_shared_links_live_city_persistence/);
  assert.equal(b.elapsed(),200);assert.ok(b.reads()>=1&&b.reads()<=4);
 }
});

test('the adoption helper cannot extend its maximum wait or accept invalid budgets',async()=>{
 for(const timeoutMs of [0,-1,10001,Infinity,NaN]){
  const b=browserState([stored()]);
  await assert.rejects(waitForJapanSharedLinksCityAdoption(b.page,{timeoutMs,now:b.now}),/japan_shared_links_live_city_persistence/);
  assert.equal(b.reads(),0);
 }
});

test('serialized theme initialization never accesses storage on opaque or foreign origins',()=>{
 const source='('+initializeJapanSharedLinksTheme.toString()+')()';
 for(const origin of ['null','https://example.com','http://avtocena.com']){
  let reads=0;const context={location:{origin},onStorageRead:()=>reads++};
  runInNewContext("Object.defineProperty(globalThis,'localStorage',{get(){onStorageRead();throw Error('opaque storage must not be accessed');}});"+source,context);
  assert.equal(reads,0);
 }
});

test('serialized theme initialization writes light on the target origin and preserves its storage errors',()=>{
 const source='('+initializeJapanSharedLinksTheme.toString()+')()',writes=[];
 runInNewContext(source,{location:{origin:'https://avtocena.com'},localStorage:{setItem:(...args)=>writes.push(args)}});
 assert.deepEqual(writes,[['avtocena_theme','light']]);
 for(const phase of ['access','write']){
  const failure=Error('target storage failure'),context={location:{origin:'https://avtocena.com'},failure,phase};
  const storage="Object.defineProperty(globalThis,'localStorage',{get(){if(phase==='access')throw failure;return {setItem(){throw failure;}};}});";
  assert.throws(()=>runInNewContext(storage+source,context),error=>error===failure);
 }
});
