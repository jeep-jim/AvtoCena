import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {createRequire} from "node:module";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {priceCardForCity} from "../apps/web/lib/catalog/card-city-delivery";
import {validateCustomerParameters} from "../apps/web/lib/catalog/customer-parameters";
import {offerCardPath} from "../apps/web/lib/catalog/offer-url";
import {savedFixtureOffer,savedFixtureCalculation,savedFixtureDraft} from "./helpers/prepared-saved-calculation-fixture";

const lanes=["china","korea","europe","uae","georgia","green","japan"];
const parameters=validateCustomerParameters({...savedFixtureDraft,deliveryCity:""});
const preparedKey=(lane:string)=>"prepared"+lane[0].toUpperCase()+lane.slice(1);
function fixture(lane:string,city:string){
 const offer=savedFixtureOffer(lane);
 const prefix=preparedKey(lane);
 const generationId=offer[prefix+"Selection"].generationId;
 if(lane==="japan"){
  delete offer.preparedJapanSelection;
  Object.assign(offer,{id:"ajes-stats-900001",deliveryCity:city,offerType:"auction",catalogKind:"auction_result",
   auctionResult:"sold",auctionPriceKind:"published_result",auctionDate:"2026-12-01",status:"sold",sourceCurrency:"JPY"});
 }else{
  if(city)offer[prefix+"Selection"].city=city;
  offer[prefix+"CityPrices"]={version:1,generationId,baseRub:1234567,values:{[city]:2345678,__unquoted__:1234567},quoteStatuses:{[city]:"estimated"}};
 }
 if(lane!=="green")delete offer.sourceId;
 const {totalRub,deliveryPricingBasis,currencyRate}=savedFixtureCalculation(offer,parameters);
 const preview={version:"saved",parameters,totalRub,deliveryPricingBasis,currencyRate,deliveryCity:""};
 const row={...offer,calculationStatus:"needs_data",catalogPricingMode:"seller",totalRub:null,sellerPriceRub:2250000,
  calculationSnapshot:{currencyRate:{...currencyRate,rateSource:"cbr"}},deliveredCalculationPreview:{totalRub:1987654},
  ...(lane==="japan"?{japanDeliveredPreview:{totalRub:1654321},savedCalculationPreview:preview}:{catalogSavedPreview:{...preview,catalogSaved:true}})};
 if(lane==="green"||lane==="georgia")row.savedCalculationPreview={...preview,version:"frozen",totalRub:1234567};
 return row;
}
async function renderer(t:any){
 const state={view:"grid",dealer:null as any};
 (globalThis as any).__catalogSavedUi=state;
 t.after(()=>{delete (globalThis as any).__catalogSavedUi;});
 // Keep the actual hook, prices, city lookup, parameters, links and cards.
 const mocks:Record<string,string>={
  CatalogSelectionContext:"export const useCatalogView=()=>globalThis.__catalogSavedUi.view;",
  DealerBrowsingContext:"export const useDealerBrowsing=()=>globalThis.__catalogSavedUi.dealer;",
  FavoriteToggle:"export const FavoriteToggle=()=>null;",
  CatalogCover:"export const CatalogCover=()=>null;",
  IntentPrefetchLink:"import {createElement} from 'react';export const IntentPrefetchLink=({children,href})=>createElement('a',{href},children);",
  "RecyclingPower.module.css":"export default {};",
 };
 const result=await build({entryPoints:["apps/web/components/catalog/CatalogCard.tsx"],bundle:true,platform:"node",packages:"external",format:"cjs",write:false,jsx:"automatic",loader:{".css":"empty"},plugins:[{name:"contexts",setup(builder){
  builder.onResolve({filter:/.*/},args=>{const name=args.path.split("/").at(-1)!;if(name in mocks)return {path:name,namespace:"context"};});
  builder.onLoad({filter:/.*/,namespace:"context"},args=>({contents:mocks[args.path],loader:"js",resolveDir:process.cwd()}));
 }}]});
 const mod={exports:{} as any};
 new Function("require","module","exports",result.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports);
 return (offer:any,view="grid",deliveryCity?:string,dealer:any=null)=>{
  state.view=view;
  state.dealer=dealer;
  const html=renderToStaticMarkup(createElement(mod.exports.CatalogCard,{offer,deliveryCity,dense:true}));
  return {html,text:html.replace(/<[^>]*>/g,"").replace(/\s/g,"")};
 };
}

test("all seven catalog lanes render the saved total and parameters on the first card and list render",async t=>{
 const render=await renderer(t);
 for(const lane of lanes)for(const city of ["","Владивосток","Новокузнецк","Неизвестный город"]){
  const offer=fixture(lane,city);
  const original=structuredClone(offer);
  const expected=savedFixtureCalculation(offer,{...parameters,deliveryCity:city}).totalRub;
  for(const view of ["grid","list"]){
   const {html,text}=render(offer,view);
   assert.equal((html.match(/class="ac-price /g)||[]).length,1,lane);
   assert.ok(text.includes(Math.round(expected)+"₽"),[lane,view,city,expected,text].join(" / "));
   assert.doesNotMatch(text,/Ценапродавца|Бездоставкииплатежей|Выбратьмодификацию/);
   assert.match(text,/1498см³/);
   const url=new URL(offerCardPath(offer),"https://fixture.invalid");
   if(city)url.searchParams.set("city",city);
   assert.ok(html.replace(/&amp;/g,"&").includes('href="'+url.pathname+url.search+'"'),lane+" retains the source link, prepared generation and city");
   for(const next of ["Санкт-Петербург",""]){
    const changed=render(offer,view,next,{id:"test-dealer",preview:true});
    const total=savedFixtureCalculation(offer,{...parameters,deliveryCity:next}).totalRub;
    assert.ok(changed.text.includes(Math.round(total)+"₽"),lane+" updates the displayed quote after a city change");
    const links=[...changed.html.matchAll(/<a href="([^"]+)"/g)];
    assert.ok(links.length);
    for(const [,href] of links){
     const target=new URL(href.replace(/&amp;/g,"&"),url);
     assert.equal(target.pathname,url.pathname);
     for(const field of ["market","preparedCut"])assert.equal(target.searchParams.get(field),url.searchParams.get(field));
     assert.equal(target.searchParams.get("city"),next||null);
     assert.equal(target.searchParams.get("dealer"),"test-dealer");
     assert.equal(target.searchParams.get("preview"),"1");
    }
   }
  }
  assert.deepEqual(offer,original,lane+" keeps the original supplier and prepared prices");
 }
});

test("a manual price supersedes frozen tables exactly once, and a missing or invalid overlay restores the native price",async t=>{
 const render=await renderer(t);
 for(const lane of lanes.filter(lane=>lane!=="japan")){
  const city="Новокузнецк",offer=fixture(lane,city),preview=offer.catalogSavedPreview;
  const expected=savedFixtureCalculation(offer,{...parameters,deliveryCity:city}).totalRub;
  const once=priceCardForCity({...offer,savedCalculationPreview:preview},city).offer;
  assert.equal(once.totalRub,expected);
  assert.equal(priceCardForCity(once,city).offer.totalRub,expected,"a second render is not a second delivery");
  assert.equal(priceCardForCity(once,"").offer.totalRub,preview.totalRub);
  assert.equal(priceCardForCity(once,"Москва").offer.totalRub,savedFixtureCalculation(offer,{...parameters,deliveryCity:"Москва"}).totalRub);
  for(const catalogSavedPreview of [null,undefined,{...preview,totalRub:-1},{...preview,deliveryCity:city},{...preview,catalogSaved:false},{...preview,deliveryPricingBasis:undefined}]){
   const row={...offer,catalogSavedPreview};
   assert.equal(priceCardForCity(row,city).offer.totalRub,2345678);
   assert.ok(render(row).text.includes("2345678₽"),lane+" should use the original prepared price");
  }
 }
});

test("retracted learned previews cannot restore frozen totals, city prices or power on catalog cards",async t=>{
 const render=await renderer(t);
 for(const lane of lanes.filter(lane=>lane!=="japan")){
  const base=fixture(lane,"Новокузнецк"),own=base.catalogSavedPreview;
  const frozen={...own,managementLearned:true,catalogSaved:undefined,totalRub:7654321,
   parameters:{...own.parameters,power30MinKw:10},managementSource:{fields:["power30MinKw"],values:{}}};
  const offer={...base,power30MinKw:10,savedCalculationPreview:frozen,catalogSavedPreview:null,totalRub:7654321,
   publicVisibleRub:7654321,calculationStatus:"ready",catalogPricingMode:undefined,sellerPriceRub:undefined};
  const original=structuredClone(offer);
  for(const view of ["grid","list"]){
   const {text}=render(offer,view);
   assert.ok(text.includes("2250000₽"),lane+" restores only the recipient's seller amount");
   assert.doesNotMatch(text,/7654321₽|2345678₽|1234567₽|10кВт/);
   const quoted=render({...offer,catalogSavedPreview:own},view);
   assert.ok(quoted.text.includes(Math.round(savedFixtureCalculation(base,{...parameters,deliveryCity:"Новокузнецк"}).totalRub)+"₽"),lane+" keeps a current own saved scenario");
  }
  assert.deepEqual(offer,original,lane+" does not mutate the frozen generation");
 }
});

test("browser refresh is bound to market, source, cut and latest request; SSR and pinned favourites stay quiet",async t=>{
 const listeners:Function[]=[],updates:any[]=[],requests:URL[]=[];
 const runtime={
  useState:()=>[undefined,(value:any)=>updates.push(value)],
  useEffect:(effect:Function)=>{const stop=effect();if(stop)listeners.push(stop);},
 };
 const globals=globalThis as any,oldWindow=globals.window,oldFetch=globals.fetch;
 globals.__savedRuntime=runtime;
 globals.window=new EventTarget();
 t.after(()=>{for(const stop of listeners)stop();globals.fetch=oldFetch;globals.window=oldWindow;delete globals.__savedRuntime;});
 const bundle=await build({entryPoints:["apps/web/components/catalog/useSavedCalculationPreview.ts"],bundle:true,format:"cjs",platform:"node",packages:"external",write:false,plugins:[{name:"browser",setup(builder){
  builder.onResolve({filter:/^(react|.*public-rates-client)$/},args=>({path:args.path,namespace:"mock"}));
  builder.onLoad({filter:/.*/,namespace:"mock"},args=>({contents:args.path==="react"
   ?"export const {useEffect,useState}=globalThis.__savedRuntime;"
   :"export const subscribePublicRates=()=>()=>{};"}));
 }}]});
 const mod={exports:{} as any};
 new Function("require","module","exports",bundle.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports);
 const {useSavedCalculationPreview:usePreview,invalidateSavedCalculationPreviews:invalidate}=mod.exports;
 const row=fixture("green","Москва"),cut=row.preparedGreenSelection.generationId;
 const valid={market:"japan",sourceGroup:"green",preparedCut:cut,preview:{...row.catalogSavedPreview,version:"latest"}};
 let resolveOld!:(data:any)=>void;
 let response:any=new Promise(resolve=>{resolveOld=resolve;});
 globals.fetch=async(path:string)=>{
  requests.push(new URL(path,"https://fixture.invalid"));
  return {ok:true,json:async()=>({previews:{[row.id]:await response}})};
 };
 const flush=()=>new Promise(resolve=>setTimeout(resolve,10));
 assert.equal(usePreview(row,true),row.catalogSavedPreview);
 const sibling={...row,id:'green-900002'};
 assert.equal(usePreview(sibling,true),sibling.catalogSavedPreview);
 const pinned={...row,catalogSavedPreview:undefined};
 assert.equal(usePreview(pinned),row.savedCalculationPreview);
 await flush();assert.equal(requests.length,0);
 invalidate('edited-donor-in-another-market');await flush();
 assert.equal(requests.length,1);
 assert.deepEqual(Object.fromEntries(requests[0].searchParams),{mode:"catalog",market:"japan",preparedCut:cut,ids:row.id+','+sibling.id});
 response=valid;invalidate(row.id);await flush();
 assert.equal(updates.length,1);assert.equal(updates[0].preview.version,"latest");
 resolveOld(null);await flush();assert.equal(updates.length,1,"late deletion cannot clear a more recent save");
 for(const patch of [{market:"korea"},{sourceGroup:"japan"},{preparedCut:cut+"1"},{preview:{...valid.preview,deliveryCity:"Москва"}}]){
  response={...valid,...patch};invalidate(row.id);await flush();
  assert.equal(updates.length,1,"reject an unrelated or malformed quote");
 }
 response=null;
 globals.window.dispatchEvent(Object.assign(new Event("storage"),{key:"avtocena:calculation-saved"}));await flush();
 assert.equal(updates.length,2);assert.equal(updates[1].preview,row.savedCalculationPreview,"a partial save restores the original frozen preview");
 for(const stop of listeners.splice(0))stop();
 const before=requests.length;
 usePreview(row,true);await flush();
 assert.equal(requests.length,before+1,"returning to a cached React page rechecks the edited row");
 const failed={...fixture("europe",""),catalogSavedPreview:undefined,catalogSavedPreviewPending:true};
 usePreview(failed,true);await flush();
 assert.equal(requests.at(-1)?.searchParams.get("preparedCut"),failed.preparedEuropeSelection.generationId);
 assert.equal(requests.length,before+2,"retry an omitted server result only once");
 const related={...fixture("georgia",""),catalogSavedPreview:undefined};
 usePreview(related,true);await flush();
 assert.equal(requests.length,before+3,"a recipient mounted after a model-knowledge save refreshes even without an own edit");
 usePreview({...related,catalogSavedPreviewPending:true},true);await flush();
 assert.equal(requests.length,before+4,"immutable recommendations fetch their saved overlay in one client batch");
 assert.equal(requests.at(-1)?.searchParams.get("preparedCut"),related.preparedGeorgiaSelection.generationId);
 for(const stop of listeners.splice(0))stop();
 const learned={...fixture("europe",""),catalogSavedPreview:null,savedCalculationPreview:{...valid.preview,managementLearned:true}};
 globals.fetch=async()=>({ok:true,json:async()=>({previews:{[learned.id]:null}})});
 assert.equal(usePreview(learned,true),undefined,"SSR explicit absence cannot restore frozen learned knowledge");
 await flush();
 assert.equal(updates.at(-1)?.owner,learned);
 assert.equal(updates.at(-1)?.preview,undefined,"a null refresh clears learned knowledge instead of restoring its frozen preview");
 assert.equal(usePreview(learned),learned.savedCalculationPreview,"pinned immutable favourite snapshots retain their own scenario");
});
