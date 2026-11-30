import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

const rate={currency:'JPY',sourcePrice:100000,effectiveRate:0.5,cbrRate:50,nominal:100,rateSource:'cbr',rateDate:'2026-11-30'};
const sourceOffer={
 id:'ajes-stats-price-display-fixture',sourceId:'ajes_japan_feed',market:'japan',offerType:'auction',
 status:'sold',catalogKind:'auction_result',auctionResult:'sold',auctionPriceKind:'published_result',
 make:'Toyota',model:'Corolla',year:2021,fuel:'petrol',engineCc:1500,powerHp:110,
 auctionGrade:'4',auctionDate:'2026-11-28',sourcePrice:100000,sourceCurrency:'JPY',
 catalogPricingMode:'seller',calculationStatus:'needs_data',sellerPriceRub:50000,totalRub:null,
 calculationSnapshot:{currencyRate:rate,sourcePriceRub:50000,pricingConfidence:'unavailable'},images:[],
};

async function cardFixture(t:any){
 const state={view:'grid',city:'Уссурийск'};
 (globalThis as any).__japanPriceDisplay=state;
 t.after(()=>{delete (globalThis as any).__japanPriceDisplay;});
 // Keep the real card, price selection, city adjustment and seller rendering.
 // Only app context and unrelated photo/navigation controls are replaced.
 const mocks:Record<string,string>={
  CatalogSelectionContext:'export const useCatalogView=()=>globalThis.__japanPriceDisplay.view;',
  DealerBrowsingContext:'export const useDealerBrowsing=()=>null;',
  useSavedCalculationPreview:'export const useSavedCalculationPreview=offer=>offer.savedCalculationPreview;',
  'selected-city':'export const useSelectedCity=()=>globalThis.__japanPriceDisplay.city;',
  FavoriteToggle:'export const FavoriteToggle=()=>null;',
  CatalogCover:'export const CatalogCover=()=>null;',
  IntentPrefetchLink:'export const IntentPrefetchLink=({children})=>children;',
  'RecyclingPower.module.css':'export default {};',
 };
 const bundle=await build({entryPoints:['apps/web/components/catalog/CatalogCard.tsx'],bundle:true,platform:'node',format:'cjs',write:false,jsx:'automatic',packages:'external',loader:{'.css':'empty'},plugins:[{name:'japan-price-display-context',setup(builder){
  builder.onResolve({filter:/.*/},args=>{const name=args.path.split('/').at(-1)!;return name in mocks?{path:name,namespace:'price-context'}:undefined;});
  builder.onLoad({filter:/.*/,namespace:'price-context'},args=>({contents:mocks[args.path],loader:'js',resolveDir:process.cwd()}));
 }}]});
 const module={exports:{} as any};
 new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
 return (offer:any,view:string,dense:boolean)=>{
  state.view=view;
  return renderToStaticMarkup(createElement(module.exports.CatalogCard,{offer,dense,compact:true}));
 };
}

const scenarios=[
 {name:'source-only auction price',extra:{},expectedRub:50000,sourceOnly:true},
 {name:'delivered preview',extra:{japanDeliveredPreview:{totalRub:1000000,currencyRate:rate,deliveryPricingBasis:{subtotalRub:1000000,deliveryRub:0,percents:[]},estimated:true}},expectedRub:1015000,sourceOnly:false},
 {name:'saved calculation',extra:{savedCalculationPreview:{version:'fixture',totalRub:1200000,deliveryCity:'Владивосток',parameters:{fuel:'petrol',engineCc:1500,powerHp:110},currencyRate:rate,deliveryPricingBasis:{subtotalRub:1200000,deliveryRub:0,percents:[]}}},expectedRub:1215000,sourceOnly:false},
];

for(const scenario of scenarios)test(`Japan ${scenario.name} keeps the same primary ruble price when auction sorting is selected`,async t=>{
 const render=await cardFixture(t);
 const offer={...sourceOffer,...scenario.extra};
 const original=JSON.stringify(offer);
 for(const [view,dense] of [['grid',true],['grid',false],['list',true]] as const){
  const ordinary=render(offer,view,dense);
  const sorted=render({...offer,japanCatalogPriceOrder:'auction',japanAuctionPriceJpy:offer.sourcePrice},view,dense);
  assert.match(sorted,new RegExp(`<article[^>]*data-japan-auction-price-jpy="${offer.sourcePrice}"`),'the real source-order amount remains on the card root');
  assert.doesNotMatch(ordinary,/data-japan-auction-price-jpy/,'ordinary cards do not claim auction-price ordering');
  assert.equal(sorted.replace(/ data-japan-auction-price-jpy="[^"]*"/,''),ordinary,`${view}/${dense}: sort metadata must not change visible prices or styles`);
  assert.equal((sorted.match(/class="ac-price /g)||[]).length,1,'one primary price remains');
  const text=sorted.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');
  assert.ok(text.includes(scenario.expectedRub.toLocaleString('ru-RU').replace(/\s+/g,' ')+' ₽'),`${view}: existing ruble amount and selected-city adjustment are preserved`);
  assert.doesNotMatch(text,/¥|Аукцион:/);
  if(scenario.sourceOnly){
   assert.match(sorted,/<p[^>]*>Без доставки и платежей<\/p>/,'source-only limitation is visible card text');
   assert.doesNotMatch(text,/под ключ/i);
  }else{
   assert.doesNotMatch(text,/Без доставки и платежей/,'a completed preview is not labelled as an auction-only conversion');
  }
 }
 assert.equal(JSON.stringify(offer),original,'rendering does not replace source prices, rates, or calculations');
});
