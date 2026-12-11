import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {getJsonStorage} from '../apps/web/lib/data';
import {attachCatalogPreviewGroups,attachCatalogSavedPreviews} from '../apps/web/lib/catalog/catalog-saved-previews';
import {GET} from '../apps/web/app/api/catalog/saved-previews/route';
import {savedCalculationContext,savedOfferIdentity} from '../apps/web/lib/catalog/saved-offer-calculation';
import {MANAGEMENT_KNOWLEDGE_PATH} from '../apps/web/lib/catalog/management-knowledge';
import {SAVED_PREVIEW_PATH,savedPreviewEntry} from '../apps/web/lib/catalog/saved-calculation-previews';
import {priceCardForCity} from '../apps/web/lib/catalog/card-city-delivery';
import {validateCustomerParameters} from '../apps/web/lib/catalog/customer-parameters';
import {savedFixtureDraft,savedFixtureCalculation,savedFixtureKey} from './helpers/prepared-saved-calculation-fixture';
import {fixture,row} from './helpers/china-pricing-worker-fixture.mjs';
import {buildChinaPricingGeneration} from '../scripts/catalog-next/pricing-generation.mjs';
import {europeFixture} from './helpers/europe-local-reader-fixture.mjs';
import {koreaFixture} from './helpers/korea-local-reader-fixture.mjs';
import {uaeFixture} from './helpers/uae-local-reader-fixture.mjs';
import {writeGreenFixtureGeneration,acceptGreenFixture} from './helpers/green-local-reader-fixture.mjs';
import {writeGeorgiaFixtureGeneration,acceptGeorgiaFixture} from './helpers/georgia-local-reader-fixture.mjs';
import {searchLocalChina,readLocalChinaOffer,resetLocalChinaReaderForTests} from '../apps/web/lib/catalog/china-local-reader';
import {searchLocalKorea,readLocalKoreaOffer,resetLocalKoreaReaderForTests} from '../apps/web/lib/catalog/korea-local-reader';
import {searchLocalEurope,readLocalEuropeOffer,resetLocalEuropeReaderForTests} from '../apps/web/lib/catalog/europe-local-reader';
import {searchLocalUae,readLocalUaeOffer,resetLocalUaeReaderForTests} from '../apps/web/lib/catalog/uae-local-reader';
import {searchLocalGeorgia,readLocalGeorgiaOffer,resetLocalGeorgiaReaderForTests} from '../apps/web/lib/catalog/georgia-local-reader';
import {searchLocalGreen,readLocalGreenOffer,resetLocalGreenReaderForTests} from '../apps/web/lib/catalog/green-local-reader';

function env(t:any,key:string,value:string) {
 const old=process.env[key];process.env[key]=value;
 t.after(()=>{if(old===undefined)delete process.env[key];else process.env[key]=old;});
}

async function preparedCards(t:any){
 const china=await fixture(t,{offers:[row('70')]});
 china.options.generationId='gen_china_45349439965_1';
 const built=await buildChinaPricingGeneration(china.options);
 env(t,'CATALOG_CHINA_LOCAL_GENERATION_DIR',china.options.outputDirectory);
 env(t,'CATALOG_CHINA_LOCAL_MANIFEST_SHA256',built.manifestSha256);
 env(t,'CATALOG_CHINA_LOCAL_RUNTIME_SHA',built.manifest.runtimeSha);
 const [europe,korea,uae,green,georgia]=await Promise.all([
  europeFixture(t),koreaFixture(t),uaeFixture(t),writeGreenFixtureGeneration(t,{count:5}),writeGeorgiaFixtureGeneration(t,{count:6}),
 ]);
 await Promise.all([acceptGreenFixture(green.root,green),acceptGeorgiaFixture(georgia.root,georgia)]);
 for(const [lane,config] of Object.entries({korea,uae,europe,green,georgia}))env(t,'CATALOG_'+lane.toUpperCase()+'_LOCAL_ROOT',config.root);
 const lanes=[
  ['china',searchLocalChina,readLocalChinaOffer,resetLocalChinaReaderForTests],
  ['korea',searchLocalKorea,readLocalKoreaOffer,resetLocalKoreaReaderForTests],
  ['uae',searchLocalUae,readLocalUaeOffer,resetLocalUaeReaderForTests],
  ['europe',searchLocalEurope,readLocalEuropeOffer,resetLocalEuropeReaderForTests],
  ['green',searchLocalGreen,readLocalGreenOffer,resetLocalGreenReaderForTests],
  ['georgia',searchLocalGeorgia,readLocalGeorgiaOffer,resetLocalGeorgiaReaderForTests],
 ] as const;
 return Promise.all(lanes.map(async([lane,search,read,reset])=>{
  t.after(reset);
  const market=lane==='green'?'japan':lane;
  const cards=await search({market,city:'Москва',pageSize:24});
  const card=cards!.items.find((v:any)=>v.sourcePrice>0)! as any;
  assert.ok(card,lane);
  const offer=(await read(card.id))!.offer!;
  const context=savedCalculationContext(offer)!;
  assert.ok(context,lane);
  return {lane,card,offer,context};
 }));
}

function store(t:any){
 const index:any={version:1,entries:{},editRevisions:{}},reads:string[]=[];
 const records=new Map<string,any>([[SAVED_PREVIEW_PATH,index]]);
 const counters={network:0,writes:0};
 t.mock.method(getJsonStorage(),'readJsonWithMeta',async(path:string,fallback:any)=>{
  reads.push(path);const value=records.get(path);
  if(value instanceof Error)throw value;
  return {found:records.has(path),value:value??fallback};
 });
 t.mock.method(getJsonStorage(),'writeJson',async()=>{counters.writes++;throw Error('unexpected_write');});
 t.mock.method(globalThis,'fetch',async()=>{counters.network++;throw Error('unexpected_fetch');});
 return {index,reads,records,counters};
}
const request=(market:string,preparedCut:string,ids:string)=>GET(new Request('https://example.test/api/catalog/saved-previews?'+
 new URLSearchParams({mode:'catalog',market,preparedCut,ids})));

test('six prepared catalogs use the same saved ledger in listings and refreshes and never mutate the frozen quote',async t=>{
 const cards=await preparedCards(t),{index,reads,records,counters}=store(t);
 const before=JSON.stringify(cards);
 for(const {offer,context,lane} of cards){
  const draft={...savedFixtureDraft,deliveryCity:lane==='europe'?'Новокузнецк':''};
  const calculation=savedFixtureCalculation(offer,validateCustomerParameters(draft));
  const record:any={offerId:offer.id,identity:savedOfferIdentity(offer),version:randomUUID(),editRevision:3,
   savedBy:'PRIVATE-USER',savedByName:'PRIVATE-NAME',draft,quoteContext:context,calculation};
  calculation.currencyRate.privateField='PRIVATE-RATE';
  records.set(savedFixtureKey(offer.id),record);
  index.editRevisions[offer.id]={revision:record.editRevision,identity:record.identity,version:record.version};
  if(!draft.deliveryCity)index.entries[offer.id]=savedPreviewEntry(record,offer);
 }
 const groups=await attachCatalogPreviewGroups([...cards.map(({card})=>[card]),[cards[0].card]]);
 assert.equal(reads.filter(key=>key===SAVED_PREVIEW_PATH).length,1);
 assert.equal(reads.filter(key=>key==='catalog-editorial/current.json').length,1);
 assert.equal(reads.filter(key=>key.startsWith('offer-calculations/')).length,6);
 assert.equal(reads.filter(key=>key===MANAGEMENT_KNOWLEDGE_PATH).length,1);
 assert.equal(reads.length,9);
 for(const [i,{lane,card,offer,context}] of cards.entries()){
  const [shown]=groups[i],preview=shown.catalogSavedPreview;
  assert.equal(preview?.catalogSaved,true,lane);
  assert.equal(preview.deliveryCity,'');assert.equal(preview.deliveryPricingBasis.deliveryRub,0);
  assert.equal(preview.totalRub,savedFixtureCalculation(offer,validateCustomerParameters({...savedFixtureDraft,deliveryCity:''})).totalRub);
  const reply=await request(offer.market,context.generationId,card.id+','+card.id);
  assert.equal(reply.status,200);assert.match(reply.headers.get('cache-control')!,/no-store/);
  const raw=await reply.text();assert.doesNotMatch(raw,/PRIVATE-|savedBy|identity|breakdown|sourceId|quoteContext|draft|editRevision/);
  const entry=JSON.parse(raw).previews[card.id];
  assert.equal(entry.sourceGroup,lane);assert.equal(entry.market,offer.market);
  assert.equal(entry.preparedCut,context.generationId);
  assert.deepEqual(entry.preview,JSON.parse(JSON.stringify(preview)));
  for(const city of ['Москва','Владивосток','Новокузнецк']){
   const priced=priceCardForCity({...shown,savedCalculationPreview:preview},city);
   const expected=savedFixtureCalculation(offer,validateCustomerParameters({...savedFixtureDraft,deliveryCity:city}));
   assert.equal(priced.offer.totalRub,expected.totalRub,lane+' '+city);
  }
 }
 assert.equal(JSON.stringify(cards),before);
 const {card,offer,context}=cards.find(item=>item.lane==='europe')!;
 const saved=records.get(savedFixtureKey(offer.id));
 const check=async()=>((await (await request(offer.market,context.generationId,card.id)).json()).previews[card.id]);
 index.editRevisions[offer.id].revision++;assert.equal(await check(),null);index.editRevisions[offer.id].revision--;
 const editorial={id:offer.id,market:offer.market,sourceId:offer.sourceId,sourceOfferId:offer.sourceOfferId,status:'hidden'};
 records.set('catalog-editorial/current.json',{entries:{[offer.id]:editorial}});
 assert.equal(await check(),null);
 Object.assign(editorial,{status:'visible',sellerPrice:{amount:offer.sourcePrice+1,currency:offer.sourceCurrency}});
 assert.equal(await check(),null);
 records.delete('catalog-editorial/current.json');
 saved.calculation=null;assert.equal(await check(),null);
 assert.deepEqual(counters,{network:0,writes:0});
});

test('an empty catalog batch reads only its two small indexes, malformed scopes are rejected and outages permit a retry',async t=>{
 const {records,reads}=store(t),cut='gen_europe_1_1';
 const cards=Array.from({length:48},(_,i)=>({market:'europe',id:i.toString(16).padStart(24,'0'),preparedEuropeSelection:{version:1,generationId:cut}}));
 const checked=await attachCatalogSavedPreviews(cards);
 assert(checked.every((card:any)=>card.catalogSavedPreview===null));
 assert.deepEqual(reads,[SAVED_PREVIEW_PATH,MANAGEMENT_KNOWLEDGE_PATH]);
 await attachCatalogSavedPreviews([]);await attachCatalogSavedPreviews([{market:'japan',id:'ajes-stats-123'}]);
 for(const [market,id] of [['europe','ajes-stats-123'],['china',cards[0].id],['japan','green-123'],['','green-123']])
  assert.equal((await request(market,cut,id)).status,400);
 assert.deepEqual(reads,[SAVED_PREVIEW_PATH,MANAGEMENT_KNOWLEDGE_PATH]);
 records.set(SAVED_PREVIEW_PATH,new Error('private outage'));
 const [card]:any[]=await attachCatalogSavedPreviews(cards);
 assert.equal(card.catalogSavedPreviewPending,true);assert.equal(card.catalogSavedPreview,undefined);
 const response=await request('europe',cut,cards[0].id);
 assert.equal(response.status,503);assert.doesNotMatch(await response.text(),/private outage/);
});
