import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {writeGreenFixtureGeneration,acceptGreenFixture,greenFixtureInputs} from './helpers/green-local-reader-fixture.mjs';
import {buildGreenGeneration} from '../scripts/catalog-next/green-generation.mjs';
import {createElement,isValidElement} from 'react';
import {renderToString} from 'react-dom/server';
import {searchLocalGreen,readLocalGreenOffer,greenLocalOfferGuard,rehydratePreparedGreenOffer,resetLocalGreenReaderForTests,localGreenCounts,localGreenFacets} from '../apps/web/lib/catalog/green-local-reader';
import {readGreenCornerSelection,getGreenCornerOffer,currentGreenCornerPrices,publicGreenOffer} from '../apps/web/lib/catalog/green-corner';
import {getJsonStorage} from '../apps/web/lib/data';
import {priceCardForCity} from '../apps/web/lib/catalog/card-city-delivery';
import {offerWithSavedPreview} from '../apps/web/lib/catalog/saved-calculation-preview';
import {offerCardPath} from '../apps/web/lib/catalog/offer-url';
import {applyActiveBusinessPricing,applyActiveBusinessPriceBatch,applyActiveBusinessPricingBatch} from '../apps/web/lib/catalog/live-business-pricing';
import {applyEncyclopediaDisplayIdentityBatch} from '../apps/web/lib/catalog/display-identity';
import {applyEncyclopediaCalculation} from '../apps/web/lib/encyclopedia/calculation-index';
import {safePublicPricing} from '../apps/web/lib/catalog/safe-public-pricing';
import {attachSavedCalculationPreviews} from '../apps/web/lib/catalog/saved-calculation-previews';
import {attachManagementKnowledge} from '../apps/web/lib/catalog/management-knowledge';
import {attachManagementPreviews} from '../apps/web/lib/catalog/management-previews';
import {attachJapanDeliveredPreviews} from '../apps/web/lib/catalog/japan-delivered-preview';
import {presentCatalogOffer} from '../apps/web/lib/catalog/presentation';
import {greenPreparedInitialScenario} from '../apps/web/lib/catalog/green-detail-presentation';
import {offerShareUrl,decodeShareDraft,encodeShareDraft} from '../apps/web/lib/catalog/offer-share';
import {cleanShareTarget,createShortShare,readShortShare} from '../apps/web/lib/catalog/short-share';

async function setup(t:any,count=40,fractionalRub=0){
 const f=await writeGreenFixtureGeneration(t,{count,fractionalRub});await acceptGreenFixture(f.root,f);
 const old=process.env.CATALOG_GREEN_LOCAL_ROOT;process.env.CATALOG_GREEN_LOCAL_ROOT=f.root;
 t.after(async()=>{await resetLocalGreenReaderForTests();if(old===undefined)delete process.env.CATALOG_GREEN_LOCAL_ROOT;else process.env.CATALOG_GREEN_LOCAL_ROOT=old;});
 let mutable=0,network=0;
 t.mock.method(getJsonStorage(),'readJson',async()=>{mutable++;throw Error('green_mutable_read_forbidden');});
 t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('green_network_forbidden');});
 return {...f,reads:()=>({mutable,network})};
}
async function pageApi(){const require=createRequire(import.meta.url);require('react').cache=(fn:any)=>fn;require('next/cache').unstable_cache=(fn:any)=>fn;
 return {...await import('../apps/web/lib/catalog/offer-display-data'),...await import('../apps/web/lib/catalog/offer-page-data')};}
async function api(t:any,entry:string){
 await pageApi();await fs.mkdir(path.join(process.cwd(),'artifacts'),{recursive:true});const directory=await fs.mkdtemp(path.join(process.cwd(),'artifacts/green-api-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const outfile=path.join(directory,'route.cjs');await build({entryPoints:[entry],outfile,platform:'node',format:'cjs',bundle:true,packages:'external',tsconfig:'apps/web/tsconfig.json',logLevel:'silent'});
 return createRequire(import.meta.url)(outfile);
}
async function renderedModule(t:any,entry:string,{mocks={},expose=''}:{mocks?:Record<string,string>;expose?:string}={}){
 await pageApi();await fs.mkdir(path.join(process.cwd(),'artifacts'),{recursive:true});const directory=await fs.mkdtemp(path.join(process.cwd(),'artifacts/green-ui-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const outfile=path.join(directory,'module.cjs'),absolute=path.resolve(entry);
 const replacements:Record<string,string>={
  'next/link':`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`,
  'next/navigation':`export const useRouter=()=>({prefetch(){}}),usePathname=()=>'/cars/green',useSearchParams=()=>new URLSearchParams();export const permanentRedirect=value=>{throw Error('unexpected_redirect:'+value)},notFound=()=>{throw Error('unexpected_not_found')};`,
  ...mocks,
 };
 await build({entryPoints:[entry],outfile,platform:'node',format:'cjs',bundle:true,packages:'external',jsx:'automatic',
  tsconfig:'apps/web/tsconfig.json',loader:{'.css':'empty'},logLevel:'silent',plugins:[{name:'green-ui-transport',setup(b){
   b.onResolve({filter:/.*/},args=>replacements[args.path]?{path:args.path,namespace:'green-ui-fixture'}:undefined);
   b.onLoad({filter:/.*/,namespace:'green-ui-fixture'},args=>({contents:replacements[args.path],loader:'tsx',resolveDir:process.cwd()}));
   if(expose)b.onLoad({filter:/\.[tj]sx?$/},async args=>args.path===absolute?{contents:await fs.readFile(args.path,'utf8')+'\n'+expose,loader:'tsx',resolveDir:path.dirname(args.path)}:undefined);
  }}]});
 return createRequire(import.meta.url)(outfile);
}
function snapshotsIn(element:any):any[]{
 if(Array.isArray(element))return element.flatMap(snapshotsIn);
 if(!isValidElement(element))return [];
 const props=(element as any).props;
 return [...(props.snapshot?[props.snapshot]:[]),...Object.values(props).flatMap(snapshotsIn)];
}
async function changedGreenFixture(t:any,root:string,fractionalRub=0){
 const args=greenFixtureInputs(5,{fractionalRub}),id='green-4',delta=25000,row=args.preparedBatch.offers.find((value:any)=>value.id===id)!;
 row.savedCalculationPreview.totalRub+=delta;row.savedCalculationPreview.deliveryPricingBasis.subtotalRub+=delta;
 const calculation=args.preparedBatch.calculations[id].calculation;
 calculation.totalRub+=delta;calculation.breakdown[0].amountRub+=delta;
 const prices=args.preparedBatch.cityPrices[id];prices.baseRub+=delta;
 for(const city of Object.keys(prices.values)){prices.values[city]+=delta;prices.legacyBudgetValues[city]+=delta;
  prices.patches[city].totalRub+=delta;prices.patches[city].deliveryPricingBasis.subtotalRub+=delta;}
 const generationId='gen_green_20_1',built=await buildGreenGeneration({...args,generationId,outputDirectory:path.join(root,'generations',generationId)});
 return {...built,root};
}

test('Actual Green year input keeps historical years on blur and query serialization while Japan auctions retain 2008',async t=>{
 const f=await setup(t),filters=await renderedModule(t,'apps/web/components/catalog/CatalogFilters.tsx',{
  expose:'export {AdvancedFields as testAdvancedFields,DualRange as testDualRange,draftFromInitial as testDraftFromInitial,catalogQuery as testCatalogQuery};',
 });
 const elements=(node:any):any[]=>Array.isArray(node)?node.flatMap(elements):isValidElement(node)
  ?[node,...elements((node as any).props.children)]:[];
 for(const [stock,year,expected]of [['green','2007','2007'],['green','1999','1999'],['green','1929','1929'],['','2007','2008'],['auction','1999','2008']] as const){
  const draft=filters.testDraftFromInitial({market:'japan',stock,yearTo:year});
  const advanced=filters.testAdvancedFields({draft,setField(){},makeOptions:[],marketOptions:[],bodyOptions:[],transmissionOptions:[],fuelOptions:[],driveOptions:[],brandStatsContext:''});
  const range=elements(advanced).find((node:any)=>node.type===filters.testDualRange&&node.props.title==='Год');assert(range);
  let committed:any=null,blurred=false;
  function ActualYearField(){
   const field=filters.testDualRange({...range.props,onChange:(from:string,to:string)=>{committed={from,to};}});
   if(!blurred){blurred=true;const input=elements(field).find((node:any)=>node.props['aria-label']==='Год: до');assert(input);input.props.onBlur();}
   return field;
  }
  const html=renderToString(createElement(ActualYearField));
  assert.deepEqual(committed,{from:'',to:expected},`stock=${stock||'auction default'} year=${year}`);
  const query=new URLSearchParams(filters.testCatalogQuery({...draft,yearFrom:committed.from,yearTo:committed.to},'default','asc'));
  assert.equal(query.get('yearTo'),expected);assert.equal(query.get('market'),'japan');assert.equal(query.get('stock'),stock||null);
  assert.match(html,new RegExp('data-year-min="'+(stock==='green'?1886:2008)+'"'));
 }
 const filtered=await searchLocalGreen({stock:'green',market:'japan',yearTo:'2007',preparedCut:f.manifest.generationId});
 assert(filtered!.items.some((row:any)=>row.id==='green-1'&&row.year===1999));
 assert(filtered!.items.every((row:any)=>Number.isInteger(row.year)&&row.year<=2007));
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Green serving pages, all filter dictionaries, pagination and complete empty health use frozen SQL only',async t=>{
 const f=await setup(t),admitted=f.preparedBatch.dispositions.filter((row:any)=>row.admitted).length;
 const first=await readGreenCornerSelection({city:'Москва'},false,24),second=await readGreenCornerSelection({city:'Москва',page:'2'},false,24);
 assert.equal(first.total,admitted);assert.equal(new Set([...first.items,...second.items].map(row=>row.id)).size,admitted);
 assert(first.items.every(row=>greenLocalOfferGuard(row)));
 const counts=(await localGreenCounts())!;assert.equal(Object.values(counts.counts).reduce((sum:number,value:any)=>sum+value,0),admitted);
 assert((await localGreenFacets())!.models.length>0);
 const {GET}=await api(t,'apps/web/app/api/catalog/green/route.ts');
 const response=await GET(new Request('https://avtocena.com/api/catalog/green?city=Москва&page=1&pageSize=1'));
 const body=await response.json();assert.equal(response.status,200);assert.equal(body.items.length,1);assert.equal(body.total,admitted);
 assert.equal(response.headers.get('x-avtocena-green-generation'),f.manifest.generationId);assert.equal(response.headers.get('x-avtocena-green-manifest'),f.manifestSha256);
 const empty=await writeGreenFixtureGeneration(t,{count:0,root:f.root,generationId:'gen_green_20_1'});await acceptGreenFixture(f.root,empty,f);
 const zero=await GET(new Request('https://avtocena.com/api/catalog/green?city=Москва&page=1&pageSize=1'));const zeroBody=await zero.json();
 assert.equal(zero.status,200);assert.equal(zeroBody.total,0);assert.deepEqual(zeroBody.items,[]);assert.equal(zeroBody.preparedGreen.generationId,empty.manifest.generationId);
 await fs.writeFile(path.join(f.root,'accepted.json'),JSON.stringify({version:1,kind:'green-local-accepted-v1',market:'uae',current:{generationId:empty.manifest.generationId,manifestSha256:empty.manifestSha256},rollback:null}));
 const invalid=await GET(new Request('https://avtocena.com/api/catalog/green?city=Москва&page=1&pageSize=1'));assert.equal(invalid.status,503);assert.equal((await invalid.json()).error,'green_catalog_unavailable');
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Green actual detail/display and every preparation entry preserve frozen per-city scenarios and manual priority',async t=>{
 const f=await setup(t),pages=await pageApi();
 for(const id of ['green-1','green-4'])for(const city of ['', 'Москва','Красноярск','Unknown destination']){
  const offer=(await readLocalGreenOffer(id,city))!.offer!,base=(await readLocalGreenOffer(id))!.offer!;
  const expected=offer.preparedGreenCalculation.calculation.totalRub;
  assert.equal(priceCardForCity(offerWithSavedPreview(base),city).offer.totalRub,expected);
  assert.equal(offer.preparedGreenCalculation.calculation.breakdown.reduce((sum:number,line:any)=>sum+line.amountRub,0),expected);
  assert.equal((await pages.resolveOfferDisplay(offer)).visibleRub,expected);
  const detail=await pages.readOfferDetailForPage(id,true,{market:'green',city,preparedCut:f.manifest.generationId});assert.equal(detail.prepared,true);assert.equal((detail.offer as any).preparedGreenCalculation.calculation.totalRub,expected);
  assert.equal(await applyActiveBusinessPricing(offer),offer);
  for(const run of [currentGreenCornerPrices,applyActiveBusinessPriceBatch,applyActiveBusinessPricingBatch,applyEncyclopediaDisplayIdentityBatch,attachSavedCalculationPreviews,attachManagementKnowledge])assert.equal((await run([offer]))[0],offer);
  assert.equal((await attachJapanDeliveredPreviews([offer],{}))[0],offer);assert.equal((await attachManagementPreviews([offer],{}))[0],offer);
  assert.equal(applyEncyclopediaCalculation(offer),offer);assert.equal(safePublicPricing(offer),offer);
  const dto=publicGreenOffer(offer);assert(greenLocalOfferGuard(dto));assert.equal(dto.sourceId,'akebono_green_japan_open');assert.equal((dto as any).operational,undefined);
  const scenario=greenPreparedInitialScenario(dto)!;assert.equal(scenario.calculation.totalRub,expected);
  const href=new URL(offerCardPath(dto),'https://avtocena.com');assert.equal(href.searchParams.get('preparedCut'),f.manifest.generationId);assert.equal(href.searchParams.get('market'),'green');
 }
 assert.equal((await getGreenCornerOffer('green-10'))!.sourcePrice,null);
 const unknown=(await getGreenCornerOffer('green-40'))!;assert.equal(unknown.year,null);assert.equal(unknown.fuel,null);
 const presented=presentCatalogOffer(JSON.parse(JSON.stringify(publicGreenOffer(unknown))));assert.equal(presented.fuel,null);assert.notEqual(presented.fuelLabel,'Бензин');
 const serialized=JSON.parse(JSON.stringify((await readLocalGreenOffer('green-4','Москва'))!.offer));serialized.preparedGreenCalculation.calculation.totalRub=1;
 assert.equal(greenLocalOfferGuard(serialized),undefined);assert.notEqual((await rehydratePreparedGreenOffer(serialized))!.preparedGreenCalculation.calculation.totalRub,1);
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Green saved-preview and dictionary endpoints do not read mutable previews or encyclopedia',async t=>{
 const f=await setup(t);
 for(const [entry,url,check] of [
  ['saved-previews','ids=green-4,green-10',(body:any)=>{assert(body.previews['green-4']?.preview);assert.equal(body.previews['green-10'],null);}],
  ['models','market=japan&stock=green&scope=inventory',(body:any)=>assert(body.models.length>0)],
  ['models','market=japan&stock=green&scope=facets&city=Москва',(body:any)=>assert(body.facets.makes.length>0)],
  ['brand-counts','market=japan&stock=green&city=Москва',(body:any)=>assert(Object.keys(body.counts).length>0)],
 ] as const){
  const {GET}=await api(t,`apps/web/app/api/catalog/${entry}/route.ts`);const response=await GET(new Request(`https://avtocena.com/api/catalog/${entry}?${url}`));assert.equal(response.status,200,entry);check(await response.json());
 }
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

for(const fractionalRub of [0,0.4])test(`Green favorites keep actual card and mobile/detail snapshots through JSON and a new accepted generation (${fractionalRub ? 'fractional ledger' : 'integer ledger'})`,async t=>{
 const f=await setup(t,5,fractionalRub),city='Красноярск',offer=(await readLocalGreenOffer('green-4',city))!.offer!;
 const expected=offer.preparedGreenCalculation.calculation.totalRub,key='__greenFavoriteSnapshots';(globalThis as any)[key]=[];t.after(()=>delete (globalThis as any)[key]);
 const card=await renderedModule(t,'apps/web/components/catalog/CatalogCard.tsx',{mocks:{
  '@/components/catalog/FavoriteToggle':`export const FavoriteToggle=({snapshot})=>{globalThis.${key}.push(snapshot);return null;};`,
 }});
 const originalHtml=renderToString(createElement(card.CatalogCard,{offer}));
 const cardSnapshots=(globalThis as any)[key];assert.equal(cardSnapshots.length,1);
 const page=await renderedModule(t,'apps/web/app/(public)/cars/offer/[id]/page.tsx',{expose:'export {OfferPageContent as testOfferPageContent};',mocks:{
  '@/lib/auth':'export const getCurrentUser=async()=>null,isCrmRole=()=>false;',
  '@/lib/dealers/resolve-browsing-context':'export const resolveDealerBrowsingContext=async()=>null,browsingContextFromShowcase=()=>null;',
  '@/lib/catalog/specification-translation-storage':'export const translatedSpecificationGroups=async groups=>groups;',
 }});
 const location=new URL(offerCardPath(offer),'https://avtocena.com');
 const content=await page.testOfferPageContent({params:Promise.resolve({id:offer.id,slug:location.pathname.split('/')[4]}),searchParams:Promise.resolve(Object.fromEntries(location.searchParams))});
 const detailSnapshots=snapshotsIn(content);assert(detailSnapshots.length>=3,'gallery, desktop and mobile all receive the real detail snapshot');
 const saved=JSON.parse(JSON.stringify([...cardSnapshots,...detailSnapshots]));
 for(const snapshot of saved){assert.equal(snapshot.totalRub,expected,'serialized favorite preserves the exact saved number');assert.deepEqual(snapshot.preparedGreenSelection,offer.preparedGreenSelection);assert.deepEqual(snapshot.preparedGreenCityPrices,offer.preparedGreenCityPrices);
  const href=new URL(snapshot.href,'https://avtocena.com');assert.equal(href.searchParams.get('preparedCut'),f.manifest.generationId);assert.equal(href.searchParams.get('city'),city);}
 const second=await changedGreenFixture(t,f.root,fractionalRub);await acceptGreenFixture(f.root,second,f);
 assert.equal((await readLocalGreenOffer('green-4',city))!.offer.preparedGreenCalculation.calculation.totalRub,expected+25000);
 const {GET}=await api(t,'apps/web/app/api/catalog/saved-previews/route.ts'),current=await (await GET(new Request('https://avtocena.com/api/catalog/saved-previews?ids=green-4'))).json();
 assert.equal(current.previews['green-4'].preview.totalRub,1004000+25000+fractionalRub,'the mutable ID-only endpoint has a different generation price');
 const favorites=await renderedModule(t,'apps/web/app/(public)/favorites/page.tsx',{expose:'export {FavoritePrice as testFavoritePrice};'});
 const hook=await renderedModule(t,'apps/web/components/catalog/useSavedCalculationPreview.ts',{mocks:{
  react:'export const useState=value=>[value,()=>{throw Error("unexpected_preview_update")}],useEffect=run=>run();',
  '../../lib/catalog/public-rates-client':'export const subscribePublicRates=()=>{throw Error("unexpected_live_rates")};',
 }});
 for(const snapshot of saved){
  assert.equal(hook.useSavedCalculationPreview(snapshot),snapshot.savedCalculationPreview,'actual hook stays on the stored preview without subscribing');
  const html=renderToString(createElement(favorites.testFavoritePrice,{item:snapshot})).replace(/<[^>]*>/g,'').replace(/\s/g,'');
  assert(html.includes(String(Math.round(expected))+'₽'));assert(!html.includes(String(Math.round(expected+25000))+'₽'));
  const url=new URL(snapshot.href,'https://avtocena.com'),detail=await (await pageApi()).readOfferDetailForPage(snapshot.id,true,Object.fromEntries(url.searchParams));
  assert.equal(detail.offer.preparedGreenCalculation.calculation.totalRub,expected);assert(greenLocalOfferGuard(detail.offer));
 }
 assert(originalHtml.replace(/<[^>]*>/g,'').replace(/\s/g,'').includes(String(Math.round(expected))+'₽'));
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Green ordinary metadata never calculates a saved seller-only or unpriced row',async t=>{
 const f=await setup(t,40);await pageApi();const {generateOfferMetadata}=await import('../apps/web/lib/catalog/offer-metadata');
 for(const id of ['green-4','green-5','green-40']){
  const result=await generateOfferMetadata({params:Promise.resolve({id}),searchParams:Promise.resolve({market:'green',city:'Красноярск',preparedCut:f.manifest.generationId})});
  const url=new URL((result.openGraph as any).url);assert.equal(url.searchParams.get('preparedCut'),f.manifest.generationId);assert.equal(url.searchParams.get('market'),'green');assert.equal(url.searchParams.get('city'),'Красноярск');
  if(id!=='green-4')assert.match(String(result.title),/Цена уточняется/);
 }
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

for(const fractionalRub of [0,0.4])test(`Green plain sharing preserves its saved generation through the real inline UI, shortening and reopening (${fractionalRub ? 'fractional ledger' : 'integer ledger'})`,async t=>{
 const f=await setup(t,5,fractionalRub),city='Красноярск',offer=(await readLocalGreenOffer('green-4',city))!.offer!,scenario=greenPreparedInitialScenario(offer)!;
 assert.equal(scenario.calculation.totalRub,f.preparedBatch.cityPrices[offer.id].values[city]);
 assert.equal(Number.isInteger(scenario.calculation.totalRub),fractionalRub===0);
 const inline=await renderedModule(t,'apps/web/components/catalog/InlineOfferParameters.tsx');
 const props={offerId:offer.id,deliveryMarket:'japan',initial:scenario.draft,initialScenario:scenario,price:null,children:null,preparedGreenCityContext:true,
  priceIdentity:{id:offer.id,market:offer.market,sourceId:offer.sourceId,offerType:offer.offerType,preparedGreenSelection:offer.preparedGreenSelection}};
 const html=renderToString(createElement(inline.InlineOfferParameters,props));assert.doesNotMatch(html,/data-share-estimate=/);assert(html.includes(`data-share-prepared-green="${f.manifest.generationId}"`));
 const initial=new URL(offerCardPath(offer),'https://avtocena.com');
 const shareButton=await renderedModule(t,'apps/web/components/catalog/ShareLinkButton.tsx',{expose:'export {currentShare as testCurrentShare};'});
 const parameters={dataset:{sharePreparedGreen:html.match(/data-share-prepared-green="([^"]+)"/)![1],shareCity:city,shareYear:scenario.draft.year,shareEngineCc:scenario.draft.engineCc,shareFuel:scenario.draft.fuel},querySelector:()=>({textContent:String(scenario.calculation.totalRub)+' ₽'})};
 const page={dataset:{offerId:offer.id,offerShareName:'Synthetic Green'},querySelector:()=>parameters};
 const priorWindow=(globalThis as any).window,priorDocument=(globalThis as any).document;
 let shared:URL;
 try{
  // Start from a direct detail URL with no generation query. The real button
  // takes its bound generation from the saved inline component's DOM metadata.
  (globalThis as any).window={location:{href:initial.origin+initial.pathname}};
  (globalThis as any).document={documentElement:{dataset:{}},querySelector:(selector:string)=>selector==='[data-offer-id]'?page:selector.startsWith('link[')?{href:initial.origin+initial.pathname}:null};
  shared=new URL(JSON.parse(shareButton.testCurrentShare().key).path,initial.origin);
 }finally{
  if(priorWindow===undefined)delete (globalThis as any).window;else (globalThis as any).window=priorWindow;
  if(priorDocument===undefined)delete (globalThis as any).document;else (globalThis as any).document=priorDocument;
 }
 const queryPinned=new URL(offerShareUrl(initial.href,initial.pathname));assert.equal(queryPinned.searchParams.get('preparedCut'),f.manifest.generationId);
 assert.equal(shared.searchParams.get('market'),'green');assert.equal(shared.searchParams.get('preparedCut'),f.manifest.generationId);
 const records=new Map(),store:any={readJson:async(key:string,fallback:any)=>records.get(key)??fallback,writeJson:async(key:string,value:any)=>records.set(key,JSON.parse(JSON.stringify(value)))};
 const target=cleanShareTarget(shared.pathname+shared.search,false),short=await createShortShare(target,store),resolved=await readShortShare(short.slice(3),store);assert(resolved);
 const second=await changedGreenFixture(t,f.root,fractionalRub);await acceptGreenFixture(f.root,second,f);
 const reopened=new URL(resolved.path,'https://avtocena.com'),detail=await (await pageApi()).readOfferDetailForPage(offer.id,true,Object.fromEntries(reopened.searchParams));
 assert.equal(detail.prepared,true);assert(greenLocalOfferGuard(detail.offer));assert.equal(detail.offer.preparedGreenCalculation.calculation.totalRub,scenario.calculation.totalRub);
 assert.equal(reopened.searchParams.get('preparedCut'),f.manifest.generationId);assert.equal(reopened.searchParams.get('city'),city);assert.equal(reopened.searchParams.has('estimate'),false);
 const explicitHtml=renderToString(createElement(inline.InlineOfferParameters,{...props,preparedGreenCityContext:false,priceIdentity:{...props.priceIdentity,preparedGreenSelection:undefined}}));
 const encoded=explicitHtml.match(/data-share-estimate="([^"]+)"/)?.[1];assert(encoded);assert.deepEqual(decodeShareDraft(encoded),decodeShareDraft(encodeShareDraft(scenario.draft)));
 const explicit=new URL(shared);explicit.searchParams.set('estimate',encoded);
 const explicitTarget=cleanShareTarget(explicit.pathname+explicit.search,false),explicitQuery=new URL(explicitTarget.path,'https://avtocena.com').searchParams;
 assert.equal(explicitQuery.get('estimate'),encoded);
 const edited=await (await pageApi()).readOfferDetailForPage(offer.id,false,Object.fromEntries(explicitQuery));assert.equal(edited.prepared,undefined);assert.equal(greenLocalOfferGuard(edited.offer),undefined);
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});


test('Green fractional saved ledgers keep exact SQL budgets, ordering, API values, city and detail amounts',async t=>{
 const f=await setup(t,12,0.4),pages=await pageApi();
 for(const id of ['green-1','green-4']){
  const row=f.preparedBatch.offers.find((value:any)=>value.id===id)!;
  const base=f.preparedBatch.cityPrices[id].baseRub;
  assert.equal(Number.isInteger(base),false);
  for(const city of ['', 'Красноярск','Москва','Unknown destination']){
   const offer=(await readLocalGreenOffer(id,city))!.offer!;
   const expected=city?(f.preparedBatch.cityPrices[id].values[city]??f.preparedBatch.cityPrices[id].values.__unquoted__):base;
   const json=JSON.parse(JSON.stringify(offer));
   assert.equal(json.preparedGreenCalculation.calculation.totalRub,expected);
   assert.equal(json.preparedGreenCalculation.calculation.breakdown.reduce((sum:number,line:any)=>sum+line.amountRub,0),expected);
   assert.equal(priceCardForCity(offerWithSavedPreview(offer),city).offer.totalRub,expected);
   assert.equal((await pages.resolveOfferDisplay(offer)).visibleRub,expected);
   const exact=(await searchLocalGreen({city,budgetFrom:expected,budgetTo:expected}))!;
   assert(exact.items.some((value:any)=>value.id===id));
   assert(!(await searchLocalGreen({city,budgetTo:expected-0.1}))!.items.some((value:any)=>value.id===id));
  }
  assert.equal(row.savedCalculationPreview?.totalRub||row.japanDeliveredPreview?.totalRub,base);
 }
 const asc=(await searchLocalGreen({sort:'totalRub',city:'Красноярск'}))!;
 const totals=asc.items.map((row:any)=>row.preparedGreenCityPrices.values['Красноярск']).filter((value:any)=>value!==null);
 assert.deepEqual(totals,[...totals].sort((a:number,b:number)=>a-b));
 const {GET}=await api(t,'apps/web/app/api/catalog/green/route.ts');
 const expected=f.preparedBatch.cityPrices['green-4'].values['Красноярск'];
 const response=await GET(new Request('https://avtocena.com/api/catalog/green?city=Красноярск&budgetFrom='+expected+'&budgetTo='+expected));
 assert.equal(response.status,200);const body=await response.json();assert.deepEqual(body.items.map((row:any)=>row.id),['green-4']);
 assert.equal(body.items[0].savedCalculationPreview.totalRub,expected);
 const original=(await readLocalGreenOffer('green-4','Красноярск'))!.offer!;
 for(const invalid of [NaN,Infinity,-Infinity,-1,0,Number.MAX_SAFE_INTEGER+1,'1204000.4']){
  const malformed={...original,preparedGreenCityPrices:{...original.preparedGreenCityPrices,baseRub:invalid,values:{...original.preparedGreenCityPrices.values,'Красноярск':invalid}}};
  assert.equal(priceCardForCity(malformed,'Красноярск').offer.totalRub,null,'invalid money must never be shown as a valid saved quote');
 }
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});
