import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {createElement,isValidElement} from 'react';
import {renderToString} from 'react-dom/server';
import {writeGeorgiaFixtureGeneration,acceptGeorgiaFixture,georgiaFixtureInputs,georgiaFixtureId} from './helpers/georgia-local-reader-fixture.mjs';
import {buildGeorgiaGeneration} from '../scripts/catalog-next/georgia-generation.mjs';
import {searchLocalGeorgia,readLocalGeorgiaOffer,georgiaLocalOfferGuard,rehydratePreparedGeorgiaOffer,resetLocalGeorgiaReaderForTests,localGeorgiaCounts,localGeorgiaFacets,withPinnedGeorgiaGeneration} from '../apps/web/lib/catalog/georgia-local-reader';
import {publicOffer,searchOffers,countCatalogOffers,readCatalogModelNames,readCatalogFacets,resetCatalogReadCachesForTests} from '../apps/web/lib/catalog/storage';
import {getJsonStorage} from '../apps/web/lib/data';
import {priceCardForCity} from '../apps/web/lib/catalog/card-city-delivery';
import {offerWithSavedPreview} from '../apps/web/lib/catalog/saved-calculation-preview';
import {calculatedCatalogPrice} from '../apps/web/lib/catalog/calculated-price';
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
import {georgiaPreparedInitialScenario} from '../apps/web/lib/catalog/georgia-detail-presentation';
import {offerShareUrl,decodeShareDraft,encodeShareDraft} from '../apps/web/lib/catalog/offer-share';
import {cleanShareTarget,createShortShare,readShortShare} from '../apps/web/lib/catalog/short-share';

async function setup(t:any,count=40){
 const f=await writeGeorgiaFixtureGeneration(t,{count});await acceptGeorgiaFixture(f.root,f);
 const old=process.env.CATALOG_GEORGIA_LOCAL_ROOT;process.env.CATALOG_GEORGIA_LOCAL_ROOT=f.root;
 t.after(async()=>{await resetLocalGeorgiaReaderForTests();resetCatalogReadCachesForTests();if(old===undefined)delete process.env.CATALOG_GEORGIA_LOCAL_ROOT;else process.env.CATALOG_GEORGIA_LOCAL_ROOT=old;});
 let mutable=0,network=0;
 t.mock.method(getJsonStorage(),'readJson',async()=>{mutable++;throw Error('georgia_mutable_read_forbidden');});
 t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('georgia_network_forbidden');});
 return {...f,reads:()=>({mutable,network})};
}
async function pageApi(){const require=createRequire(import.meta.url);require('react').cache=(fn:any)=>fn;require('next/cache').unstable_cache=(fn:any)=>fn;
 return {...await import('../apps/web/lib/catalog/offer-display-data'),...await import('../apps/web/lib/catalog/offer-page-data')};}
async function api(t:any,entry:string){
 await pageApi();await fs.mkdir(path.join(process.cwd(),'artifacts'),{recursive:true});const directory=await fs.mkdtemp(path.join(process.cwd(),'artifacts/georgia-api-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const outfile=path.join(directory,'route.cjs');await build({entryPoints:[entry],outfile,platform:'node',format:'cjs',bundle:true,packages:'external',tsconfig:'apps/web/tsconfig.json',logLevel:'silent',plugins:[{name:'request-headers-fixture',setup(b){
  b.onResolve({filter:/^next\/headers$/},()=>({path:'headers',namespace:'request-fixture'}));
  b.onLoad({filter:/.*/,namespace:'request-fixture'},()=>({contents:'export const headers=async()=>new Headers(),cookies=async()=>({get:()=>undefined});'}));
 }}]});
 return createRequire(import.meta.url)(outfile);
}
async function renderedModule(t:any,entry:string,{mocks={},expose=''}:{mocks?:Record<string,string>;expose?:string}={}){
 await pageApi();await fs.mkdir(path.join(process.cwd(),'artifacts'),{recursive:true});const directory=await fs.mkdtemp(path.join(process.cwd(),'artifacts/georgia-ui-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const outfile=path.join(directory,'module.cjs'),absolute=path.resolve(entry);
 const replacements:Record<string,string>={
  'next/link':`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`,
  'next/navigation':`export const useRouter=()=>({prefetch(){}}),usePathname=()=>'/cars',useSearchParams=()=>new URLSearchParams('market=georgia');export const redirect=value=>{throw Error('unexpected_redirect:'+value)},permanentRedirect=redirect,notFound=()=>{throw Error('unexpected_not_found')};`,
  ...mocks,
 };
 await build({entryPoints:[entry],outfile,platform:'node',format:'cjs',bundle:true,packages:'external',jsx:'automatic',
  tsconfig:'apps/web/tsconfig.json',loader:{'.css':'empty'},logLevel:'silent',plugins:[{name:'georgia-ui-transport',setup(b){
   b.onResolve({filter:/.*/},args=>replacements[args.path]?{path:args.path,namespace:'georgia-ui-fixture'}:undefined);
   b.onLoad({filter:/.*/,namespace:'georgia-ui-fixture'},args=>({contents:replacements[args.path],loader:'tsx',resolveDir:process.cwd()}));
   if(expose)b.onLoad({filter:/\.[tj]sx?$/},async args=>args.path===absolute?{contents:await fs.readFile(args.path,'utf8')+'\n'+expose,loader:'tsx',resolveDir:path.dirname(args.path)}:undefined);
  }}]});
 return createRequire(import.meta.url)(outfile);
}
function elements(value:any):any[]{
 if(Array.isArray(value))return value.flatMap(elements);
 if(!isValidElement(value))return [];
 return [value,...Object.values((value as any).props).flatMap(elements)];
}
function snapshotsIn(value:any){return elements(value).filter(node=>node.props.snapshot).map(node=>node.props.snapshot);}
async function changedGeorgiaFixture(t:any,root:string){
 const args=georgiaFixtureInputs(40),id=georgiaFixtureId(4),delta=25000,row=args.preparedBatch.offers.find((value:any)=>value.id===id)!;
 row.savedCalculationPreview.totalRub+=delta;row.savedCalculationPreview.deliveryPricingBasis.subtotalRub+=delta;
 const calculation=args.preparedBatch.calculations[id].calculation;
 calculation.totalRub+=delta;calculation.breakdown[0].amountRub+=delta;
 const prices=args.preparedBatch.cityPrices[id];prices.baseRub+=delta;
 for(const city of Object.keys(prices.values)){prices.values[city]+=delta;prices.patches[city].totalRub+=delta;prices.patches[city].deliveryPricingBasis.subtotalRub+=delta;}
 const generationId='gen_georgia_33_1',outputDirectory=path.join(root,'generations',generationId);
 return {...args,...await buildGeorgiaGeneration({...args,generationId,outputDirectory}),root,outputDirectory};
}

test('Georgia actual year control uses the fixed 2015 floor and retains Green historical and ordinary Japan limits',async t=>{
 const f=await setup(t);
 const filters=await renderedModule(t,'apps/web/components/catalog/CatalogFilters.tsx',{expose:'export {AdvancedFields as testAdvancedFields,DualRange as testDualRange,draftFromInitial as testDraftFromInitial,catalogQuery as testCatalogQuery};'});
 for(const [market,stock,year,expected,min] of [
  ['georgia','',2014,'2015',2015],['georgia','',2015,'2015',2015],['georgia','',2016,'2016',2015],
  ['japan','green',1929,'1929',1886],['japan','',1999,'2008',2008],
 ] as const){
  const draft=filters.testDraftFromInitial({market,stock,yearFrom:'',yearTo:String(year),preparedCut:market==='georgia'?f.manifest.generationId:undefined});
  const advanced=filters.testAdvancedFields({draft,setField(){},makeOptions:[],marketOptions:[],bodyOptions:[],transmissionOptions:[],fuelOptions:[],driveOptions:[],brandStatsContext:''});
  const range=elements(advanced).find((node:any)=>node.type===filters.testDualRange&&node.props.title==='Год');assert(range);
  let committed:any=null,blurred=false;
  function ActualYearField(){const field=filters.testDualRange({...range.props,onChange:(from:string,to:string)=>{committed={from,to};}});
   if(!blurred){blurred=true;const input=elements(field).find((node:any)=>node.props['aria-label']==='Год: до');assert(input);input.props.onBlur();}return field;}
  const html=renderToString(createElement(ActualYearField));assert.deepEqual(committed,{from:'',to:expected});
  const query=new URLSearchParams(filters.testCatalogQuery({...draft,yearFrom:committed.from,yearTo:committed.to},'default','asc'));
  assert.equal(query.get('yearTo'),expected);assert.equal(query.get('market'),market);assert.match(html,new RegExp('data-year-min="'+min+'"'));
 }
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia SQL serves every qualifying source ID without a photo or price quota through list, count, facets and API',async t=>{
 const f=await setup(t),pages=await Promise.all([1,2].map(page=>searchLocalGeorgia({market:'georgia',city:'Москва',page},{marketPage:true})));
 assert.equal(f.manifest.sourceRows,40);assert.equal(f.manifest.rows,38);assert.equal(pages[0]!.items.length,24);assert.equal(pages[1]!.items.length,14);
 const rows=pages.flatMap(value=>value!.items);assert.equal(new Set(rows.map(row=>row.id)).size,38);
 assert(rows.every(row=>row.market==='georgia'&&row.year>=2015&&row.images.length===0&&georgiaLocalOfferGuard(row)));
 assert(rows.some(row=>row.id===georgiaFixtureId(5)));assert(rows.some(row=>row.id===georgiaFixtureId(10)));
 assert.equal((await readLocalGeorgiaOffer(georgiaFixtureId(1)))!.offer,null);assert.equal((await readLocalGeorgiaOffer(georgiaFixtureId(2)))!.offer,null);
 const legacyInterface=await searchOffers({market:'georgia',page:1,pageSize:24,city:'Москва'});
 assert.deepEqual(legacyInterface.items.map(row=>row.id),pages[0]!.items.map(row=>row.id));assert.equal((await countCatalogOffers({market:'georgia'})).total,38);
 const facets=(await localGeorgiaFacets())!;assert.deepEqual(await readCatalogModelNames(undefined,'georgia'),facets.models);
 assert.deepEqual((await readCatalogFacets({market:'georgia'})).makes,facets.makes);
 const counts=(await localGeorgiaCounts())!;assert.equal(Object.values(counts.counts).reduce((sum:number,value:any)=>sum+value,0),38);
 const {GET}=await api(t,'apps/web/app/api/catalog/georgia/route.ts');
 const response=await GET(new Request('https://avtocena.com/api/catalog/georgia?page=1&pageSize=1&city=Москва'));
 const body=await response.json();assert.equal(response.status,200);assert.equal(body.items.length,1);assert.equal(body.total,38);
 assert.equal(body.preparedGeorgia.generationId,f.manifest.generationId);
 assert.equal(response.headers.get('x-avtocena-georgia-generation'),f.manifest.generationId);assert.equal(response.headers.get('x-avtocena-georgia-manifest'),f.manifestSha256);
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia complete empty publication is readable and an incomplete provider publication is rejected',async t=>{
 const f=await setup(t),{GET}=await api(t,'apps/web/app/api/catalog/georgia/route.ts');
 const empty=await writeGeorgiaFixtureGeneration(t,{count:0,root:f.root,generationId:'gen_georgia_34_1'});await acceptGeorgiaFixture(f.root,empty,f);
 const zero=await GET(new Request('https://avtocena.com/api/catalog/georgia?page=1&pageSize=1')),body=await zero.json();
 assert.equal(zero.status,200);assert.equal(body.total,0);assert.deepEqual(body.items,[]);assert.equal(body.preparedGeorgia.generationId,empty.manifest.generationId);
 const incomplete=await writeGeorgiaFixtureGeneration(t,{count:5,root:f.root,generationId:'gen_georgia_35_1',complete:false});await acceptGeorgiaFixture(f.root,incomplete,empty);
 const partial=await GET(new Request('https://avtocena.com/api/catalog/georgia?page=1&pageSize=1'));assert.equal(partial.status,503);assert.equal((await partial.json()).reason,'prepared_georgia_unavailable');
 await assert.rejects(searchLocalGeorgia(),/georgia_local_/);
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia saved active-business, manual and seller-preview ledgers match every city without new pricing or private serialization',async t=>{
 const f=await setup(t),pages=await pageApi();
 for(const n of [3,4,7])for(const city of ['',...f.preparedBatch.deliveryCities,'Unknown destination']){
  const id=georgiaFixtureId(n),offer=(await readLocalGeorgiaOffer(id,city))!.offer!,base=(await readLocalGeorgiaOffer(id))!.offer!;
  const expected=offer.preparedGeorgiaCalculation.calculation.totalRub;
  assert.equal(calculatedCatalogPrice(priceCardForCity(offerWithSavedPreview(base),city).offer),expected);
  assert.equal(offer.preparedGeorgiaCalculation.calculation.breakdown.reduce((sum:number,line:any)=>sum+line.amountRub,0),expected);
  assert.equal((await pages.resolveOfferDisplay(offer)).visibleRub,expected);
  const detail=await pages.readOfferDetailForPage(id,true,{market:'georgia',city,preparedCut:f.manifest.generationId});assert.equal(detail.prepared,true);assert.equal((detail.offer as any).preparedGeorgiaCalculation.calculation.totalRub,expected);
  assert.equal(await applyActiveBusinessPricing(offer),offer);
  for(const run of [applyActiveBusinessPriceBatch,applyActiveBusinessPricingBatch,applyEncyclopediaDisplayIdentityBatch,attachSavedCalculationPreviews,attachManagementKnowledge])assert.equal((await run([offer]))[0],offer);
  assert.equal((await attachJapanDeliveredPreviews([offer],{}))[0],offer);assert.equal((await attachManagementPreviews([offer],{}))[0],offer);
  assert.equal(applyEncyclopediaCalculation(offer),offer);assert.equal(safePublicPricing(offer),offer);
  const dto=publicOffer(offer);assert(georgiaLocalOfferGuard(dto));assert.equal((dto as any).operational,undefined);assert(!JSON.stringify(dto).includes('PRIVATE-'));
  assert.equal(georgiaPreparedInitialScenario(dto)!.calculation.totalRub,expected);
  const href=new URL(offerCardPath(dto),'https://avtocena.com');assert.equal(href.searchParams.get('preparedCut'),f.manifest.generationId);assert.equal(href.searchParams.get('market'),'georgia');
 }
 const unknown=(await readLocalGeorgiaOffer(georgiaFixtureId(40)))!.offer!;assert.equal(unknown.fuel,null);assert.equal(unknown.powerHp,null);assert.equal(unknown.sourcePrice,null);
 const presented=presentCatalogOffer(JSON.parse(JSON.stringify(publicOffer(unknown))));assert.equal(presented.fuel,null);assert.notEqual(presented.fuelLabel,'Бензин');
 const serialized=JSON.parse(JSON.stringify((await readLocalGeorgiaOffer(georgiaFixtureId(4),'Москва'))!.offer));serialized.preparedGeorgiaCalculation.calculation.totalRub=1;
 assert.equal(georgiaLocalOfferGuard(serialized),undefined);assert.notEqual((await rehydratePreparedGeorgiaOffer(serialized))!.preparedGeorgiaCalculation.calculation.totalRub,1);
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia SQL budget uses exact saved city money and every supported numeric and categorical filter changes the page',async t=>{
 const f=await setup(t),city='Москва',id=georgiaFixtureId(4),price=f.preparedBatch.cityPrices[id].values[city];
 assert.equal(Number.isInteger(price),false);
 const selected=await searchLocalGeorgia({market:'georgia',city,budgetFrom:price,budgetTo:price,yearFrom:2015,yearTo:2015,model:'Hatch',make:'Fixture',color:'black',fuel:'petrol',bodyType:'hatchback',transmission:'automatic',drive:'awd',mileageFrom:20000,mileageTo:20000,engineFrom:1600,engineTo:1600,powerFrom:104,powerTo:104});
 assert.deepEqual(selected!.items.map(row=>row.id),[id]);assert.equal(calculatedCatalogPrice(selected!.items[0]),price);
 assert.equal((await searchLocalGeorgia({city,budgetFrom:price+.01,budgetTo:price+.01}))!.total,0);
 assert.equal((await searchLocalGeorgia({yearTo:2014}))!.total,0);
 const years=await searchLocalGeorgia({yearFrom:2015,yearTo:2015});assert(years!.items.some(row=>row.id===id));assert(years!.items.every(row=>row.year===2015));
 const priced=await searchLocalGeorgia({city,hasPrice:'yes',pageSize:48});assert(priced!.items.every(row=>calculatedCatalogPrice(row)>0));assert(!priced!.items.some(row=>row.id===georgiaFixtureId(10)));
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia actual filter budget URL selects the same saved city rows in page, APIs, counts and facets',async t=>{
 const f=await setup(t),city='Москва',id=georgiaFixtureId(4),price=f.preparedBatch.cityPrices[id].values[city];
 const filters=await renderedModule(t,'apps/web/components/catalog/CatalogFilters.tsx',{expose:'export {draftFromInitial as testDraftFromInitial,catalogQuery as testCatalogQuery};'});
 const draft=filters.testDraftFromInitial({market:'georgia',budget:String(price)});
 const serialized=new URLSearchParams(filters.testCatalogQuery(draft,'','asc'));
 assert.equal(serialized.get('budget'),String(price));assert.equal(serialized.has('budgetTo'),false);
 const params={...Object.fromEntries(serialized),city,preparedCut:f.manifest.generationId};
 const expected=[georgiaFixtureId(3),id].sort(),ids=(rows:any[])=>rows.map(row=>row.id).sort();
 const selected=(await searchLocalGeorgia(params,{marketPage:true,includeFacets:true}))!;
 assert.equal(selected.total,2);assert.deepEqual(ids(selected.items),expected);
 assert(selected.items.every(row=>calculatedCatalogPrice(row)<=price&&row.preparedGeorgiaSelection.city===city));
 assert.equal((await searchLocalGeorgia(params,{countOnly:true}))!.total,2);
 assert.deepEqual((await localGeorgiaCounts(params))!.counts,{Fixture:2});
 assert.deepEqual((await localGeorgiaFacets(params))!.counts,{Fixture:2});
 const page=await renderedModule(t,'apps/web/components/catalog/GeorgiaCatalog.tsx');
 const content=await page.GeorgiaCatalog({params}),view=elements(content).find(node=>node.type.name==='GeorgiaCatalogView');
 assert(view);assert.equal(view.props.total,2);assert.deepEqual(ids(view.props.cards.map((node:any)=>node.props.offer)),expected);
 assert.equal(view.props.initial.budget,String(price));assert.equal(view.props.initial.preparedCut,f.manifest.generationId);
 for(const [entry,url] of [
  ['apps/web/app/api/catalog/georgia/route.ts','/api/catalog/georgia'],
  ['apps/web/app/(public)/api/catalog/search/route.ts','/api/catalog/search'],
  ['apps/web/app/api/catalog/brand-counts/route.ts','/api/catalog/brand-counts'],
 ] as const){
  const {GET}=await api(t,entry),response=await GET(new Request('https://avtocena.com'+url+'?'+new URLSearchParams(params)));
  assert.equal(response.status,200,url);const body=await response.json();
  if(url.endsWith('brand-counts')){assert.deepEqual(body.counts,{Fixture:2});assert.equal(body.generationId,f.manifest.generationId);}
  else {assert.equal(body.total,2,url);assert.deepEqual(ids(body.items),expected,url);assert.equal(body.preparedGeorgia.generationId,f.manifest.generationId);}
 }
 assert.deepEqual(ids((await searchLocalGeorgia({...params,budget:String(price-.01)}))!.items),[georgiaFixtureId(3)]);
 assert.deepEqual(ids((await searchLocalGeorgia({...params,budgetFrom:String(price)}))!.items),[id]);
 assert.deepEqual(ids((await searchLocalGeorgia({...params,budgetTo:String(price-.01)}))!.items),[georgiaFixtureId(3)],'an explicit canonical upper bound keeps precedence');
 assert.deepEqual(ids((await searchLocalGeorgia({...params,budgetTo:'',budget:price}))!.items),expected,'empty canonical input uses the form alias');
 for(const budget of ['',0,'0'])assert.equal((await searchLocalGeorgia({...params,budget}))!.total,38,'empty/zero upper bounds remain unset');
 for(const budget of ['not-a-number','-1',' ','Infinity'])await assert.rejects(searchLocalGeorgia({...params,budget}),/georgia_local_numeric_query/);
 await assert.rejects(searchLocalGeorgia({...params,budgetTo:'invalid'}),/georgia_local_numeric_query/);
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia actual filter query names independently select the saved rows and preserve the existing power selection',async t=>{
 const f=await setup(t),city='Москва',filters=await renderedModule(t,'apps/web/components/catalog/CatalogFilters.tsx',{expose:'export {draftFromInitial as testDraftFromInitial,catalogQuery as testCatalogQuery};'});
 const admitted=Array.from({length:38},(_,index)=>index+3),even=admitted.filter(n=>n%2===0),price=(n:number)=>String(f.preparedBatch.cityPrices[georgiaFixtureId(n)].values[city]);
 const cases:Array<[string,string,number[]]>=[
  ['make','Toyota',[]],['model','Hatch',even],['bodyType','hatchback',even],
  ['transmission','manual',admitted.filter(n=>n%3===0)],['fuel','diesel',[]],['drive','awd',even],['color','black',even],
  ['yearFrom','2026',[11,23,35]],['yearTo','2015',[3,4,12,24,36]],
  ['budgetFrom',price(38),[38,39]],['budget',price(4),[3,4]],
  ['mileageFrom','195000',[39,40]],['mileageTo','15000',[3]],
  ['engineFrom','1700',[]],['engineTo','1599',[]],['powerTo','160',admitted.filter(n=>n!==40)],
 ];
 for(const [field,value,expected] of cases){
  const draft=filters.testDraftFromInitial({market:'georgia',[field]:value}),query=new URLSearchParams(filters.testCatalogQuery(draft,'','asc'));
  assert.equal(query.get(field),value,field);
  const result=(await searchLocalGeorgia({...Object.fromEntries(query),city,preparedCut:f.manifest.generationId,pageSize:'48'}))!;
  assert.equal(result.total,expected.length,field);assert.deepEqual(result.items.map(row=>row.id).sort(),expected.map(georgiaFixtureId).sort(),field);
 }
 for(const [sort,expected] of [['mileage',admitted],['mileageDesc',[...admitted].reverse()]] as const){
  const query=new URLSearchParams(filters.testCatalogQuery(filters.testDraftFromInitial({market:'georgia'}),sort,'asc'));
  assert.equal(query.get('sort'),sort);
  const result=(await searchLocalGeorgia({...Object.fromEntries(query),city,preparedCut:f.manifest.generationId,pageSize:'48'}))!;
  assert.deepEqual(result.items.map(row=>row.id),expected.map(georgiaFixtureId),sort);
 }
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia dictionaries and scoped previews use saved rows and retain the requested generation and city',async t=>{
 const f=await setup(t),id=georgiaFixtureId(4),city='Москва';
 for(const [entry,url,check] of [
  ['saved-previews',`market=georgia&preparedCut=${f.manifest.generationId}&city=${city}&ids=${id},${georgiaFixtureId(10)}`,(body:any)=>{assert.equal(body.previews[id]?.preview.totalRub,f.preparedBatch.cityPrices[id].values[city]);assert.equal(body.previews[georgiaFixtureId(10)],null);}],
  ['models','market=georgia&scope=inventory',(body:any)=>assert.equal(body.models.length,2)],
  ['models',`market=georgia&scope=facets&city=${city}`,(body:any)=>assert.deepEqual(body.facets.makes,['Fixture'])],
  ['brand-counts',`market=georgia&city=${city}`,(body:any)=>assert.equal(body.counts.Fixture,38)],
  ['colors','market=georgia',(body:any)=>assert.equal(body.colors.length,2)],
 ] as const){const {GET}=await api(t,`apps/web/app/api/catalog/${entry}/route.ts`);const response=await GET(new Request(`https://avtocena.com/api/catalog/${entry}?${url}`));assert.equal(response.status,200,entry);check(await response.json());}
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia actual card and detail favorites retain fractional city prices after serialization and generation acceptance',async t=>{
 const f=await setup(t),id=georgiaFixtureId(4),city='Красноярск',offer=(await readLocalGeorgiaOffer(id,city))!.offer!;
 const expected=offer.preparedGeorgiaCalculation.calculation.totalRub,key='__georgiaFavoriteSnapshots';(globalThis as any)[key]=[];t.after(()=>delete (globalThis as any)[key]);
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
 const content=await page.testOfferPageContent({params:Promise.resolve({id,slug:location.pathname.split('/')[4]}),searchParams:Promise.resolve(Object.fromEntries(location.searchParams))});
 const detailSnapshots=snapshotsIn(content);assert(detailSnapshots.length>=3,'gallery, desktop and mobile receive the actual detail snapshot');
 const saved=JSON.parse(JSON.stringify([...cardSnapshots,...detailSnapshots]));
 for(const snapshot of saved){assert.equal(snapshot.totalRub,expected);assert.deepEqual(snapshot.preparedGeorgiaSelection,offer.preparedGeorgiaSelection);assert.deepEqual(snapshot.preparedGeorgiaCityPrices,offer.preparedGeorgiaCityPrices);
  const href=new URL(snapshot.href,'https://avtocena.com');assert.equal(href.searchParams.get('preparedCut'),f.manifest.generationId);assert.equal(href.searchParams.get('city'),city);}
 const second=await changedGeorgiaFixture(t,f.root);await acceptGeorgiaFixture(f.root,second,f);
 assert.equal((await readLocalGeorgiaOffer(id,city))!.offer.preparedGeorgiaCalculation.calculation.totalRub,expected+25000);
 const {GET}=await api(t,'apps/web/app/api/catalog/saved-previews/route.ts'),current=await (await GET(new Request('https://avtocena.com/api/catalog/saved-previews?ids='+id))).json();
 assert.equal(current.previews[id].preview.totalRub,1029000.4,'the unpinned ID endpoint now belongs to the next generation');
 const favorites=await renderedModule(t,'apps/web/app/(public)/favorites/page.tsx',{expose:'export {FavoritePrice as testFavoritePrice};'});
 const hook=await renderedModule(t,'apps/web/components/catalog/useSavedCalculationPreview.ts',{mocks:{
  react:'export const useState=value=>[value,()=>{throw Error("unexpected_preview_update")}],useEffect=run=>run();',
  '../../lib/catalog/public-rates-client':'export const subscribePublicRates=()=>{throw Error("unexpected_live_rates")};',
 }});
 for(const snapshot of saved){
  assert.equal(hook.useSavedCalculationPreview(snapshot),snapshot.savedCalculationPreview);
  const html=renderToString(createElement(favorites.testFavoritePrice,{item:snapshot})).replace(/<[^>]*>/g,'').replace(/\s/g,'');
  assert(html.includes(String(Math.round(expected))+'₽'));assert(!html.includes(String(Math.round(expected+25000))+'₽'));
  const url=new URL(snapshot.href,'https://avtocena.com'),detail=await (await pageApi()).readOfferDetailForPage(id,true,Object.fromEntries(url.searchParams));
  assert.equal(detail.offer.preparedGeorgiaCalculation.calculation.totalRub,expected);assert(georgiaLocalOfferGuard(detail.offer));
 }
 assert(originalHtml.replace(/<[^>]*>/g,'').replace(/\s/g,'').includes(String(Math.round(expected))+'₽'));
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia plain sharing preserves the saved city and generation while explicit user estimates remain detached',async t=>{
 const f=await setup(t),city='Красноярск',offer=(await readLocalGeorgiaOffer(georgiaFixtureId(4),city))!.offer!,scenario=georgiaPreparedInitialScenario(offer)!;
 assert.equal(scenario.calculation.totalRub,f.preparedBatch.cityPrices[offer.id].values[city]);assert.equal(Number.isInteger(scenario.calculation.totalRub),false);
 const inline=await renderedModule(t,'apps/web/components/catalog/InlineOfferParameters.tsx');
 const props={offerId:offer.id,deliveryMarket:'georgia',initial:scenario.draft,initialScenario:scenario,price:null,children:null,preparedGeorgiaCityContext:true,
  priceIdentity:{id:offer.id,market:offer.market,sourceId:offer.sourceId,offerType:offer.offerType,preparedGeorgiaSelection:offer.preparedGeorgiaSelection}};
 const html=renderToString(createElement(inline.InlineOfferParameters,props));assert.doesNotMatch(html,/data-share-estimate=/);assert(html.includes(`data-share-prepared-georgia="${f.manifest.generationId}"`));
 const initial=new URL(offerCardPath(offer),'https://avtocena.com');
 const shareButton=await renderedModule(t,'apps/web/components/catalog/ShareLinkButton.tsx',{expose:'export {currentShare as testCurrentShare};'});
 const parameters={dataset:{sharePreparedGeorgia:html.match(/data-share-prepared-georgia="([^"]+)"/)![1],shareCity:city,shareYear:scenario.draft.year,shareEngineCc:scenario.draft.engineCc,shareFuel:scenario.draft.fuel},querySelector:()=>({textContent:String(scenario.calculation.totalRub)+' ₽'})};
 const page={dataset:{offerId:offer.id,offerShareName:'Synthetic Georgia'},querySelector:()=>parameters};
 const priorWindow=(globalThis as any).window,priorDocument=(globalThis as any).document;
 let shared:URL;
 try{
  (globalThis as any).window={location:{href:initial.origin+initial.pathname}};
  (globalThis as any).document={documentElement:{dataset:{}},querySelector:(selector:string)=>selector==='[data-offer-id]'?page:selector.startsWith('link[')?{href:initial.origin+initial.pathname}:null};
  shared=new URL(JSON.parse(shareButton.testCurrentShare().key).path,initial.origin);
 }finally{
  if(priorWindow===undefined)delete (globalThis as any).window;else (globalThis as any).window=priorWindow;
  if(priorDocument===undefined)delete (globalThis as any).document;else (globalThis as any).document=priorDocument;
 }
 assert.equal(new URL(offerShareUrl(initial.href,initial.pathname)).searchParams.get('preparedCut'),f.manifest.generationId);
 assert.equal(shared.searchParams.get('market'),'georgia');assert.equal(shared.searchParams.get('preparedCut'),f.manifest.generationId);
 const records=new Map(),store:any={readJson:async(key:string,fallback:any)=>records.get(key)??fallback,writeJson:async(key:string,value:any)=>records.set(key,JSON.parse(JSON.stringify(value)))};
 const target=cleanShareTarget(shared.pathname+shared.search,false),short=await createShortShare(target,store),resolved=await readShortShare(short.slice(3),store);assert(resolved);
 const second=await changedGeorgiaFixture(t,f.root);await acceptGeorgiaFixture(f.root,second,f);
 const reopened=new URL(resolved.path,'https://avtocena.com'),detail=await (await pageApi()).readOfferDetailForPage(offer.id,true,Object.fromEntries(reopened.searchParams));
 assert.equal(detail.prepared,true);assert(georgiaLocalOfferGuard(detail.offer));assert.equal(detail.offer.preparedGeorgiaCalculation.calculation.totalRub,scenario.calculation.totalRub);
 assert.equal(reopened.searchParams.get('preparedCut'),f.manifest.generationId);assert.equal(reopened.searchParams.get('city'),city);assert.equal(reopened.searchParams.has('estimate'),false);
 const explicitHtml=renderToString(createElement(inline.InlineOfferParameters,{...props,preparedGeorgiaCityContext:false,priceIdentity:{...props.priceIdentity,preparedGeorgiaSelection:undefined}}));
 const encoded=explicitHtml.match(/data-share-estimate="([^"]+)"/)?.[1];assert(encoded);assert.deepEqual(decodeShareDraft(encoded),decodeShareDraft(encodeShareDraft(scenario.draft)));
 const explicit=new URL(shared);explicit.searchParams.set('estimate',encoded);
 const explicitTarget=cleanShareTarget(explicit.pathname+explicit.search,false),explicitQuery=new URL(explicitTarget.path,'https://avtocena.com').searchParams;
 assert.equal(explicitQuery.get('estimate'),encoded);
 const edited=await (await pageApi()).readOfferDetailForPage(offer.id,false,Object.fromEntries(explicitQuery));assert.equal(edited.prepared,undefined);assert.equal(georgiaLocalOfferGuard(edited.offer),undefined);
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia ordinary metadata never calculates seller-only or unpriced saved rows',async t=>{
 const f=await setup(t);await pageApi();const {generateOfferMetadata}=await import('../apps/web/lib/catalog/offer-metadata');
 for(const n of [3,4,5,40]){
  const result=await generateOfferMetadata({params:Promise.resolve({id:georgiaFixtureId(n)}),searchParams:Promise.resolve({market:'georgia',city:'Красноярск',preparedCut:f.manifest.generationId})});
  const url=new URL((result.openGraph as any).url);assert.equal(url.searchParams.get('preparedCut'),f.manifest.generationId);assert.equal(url.searchParams.get('market'),'georgia');assert.equal(url.searchParams.get('city'),'Красноярск');
  if(n===5||n===40)assert.match(String(result.title),/Цена уточняется/);
 }
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia startup corruption stays rejected and cannot be hidden by a fabricated serialized marker',async t=>{
 const f=await setup(t),id=georgiaFixtureId(4),original=(await readLocalGeorgiaOffer(id,'Москва'))!.offer!;
 const serialized=JSON.parse(JSON.stringify(original));serialized.totalRub=1;serialized.preparedGeorgiaCalculation.calculation.totalRub=1;
 assert.equal(georgiaLocalOfferGuard(serialized),undefined);assert.equal((await rehydratePreparedGeorgiaOffer(serialized))!.preparedGeorgiaCalculation.calculation.totalRub,original.preparedGeorgiaCalculation.calculation.totalRub);
 await fs.writeFile(path.join(f.root,'accepted.json'),JSON.stringify({version:1,kind:'georgia-local-accepted-v1',market:'uae',current:{generationId:f.manifest.generationId,manifestSha256:f.manifestSha256},rollback:null}));
 await assert.rejects(searchLocalGeorgia(),/georgia_local_accepted/);await assert.rejects(rehydratePreparedGeorgiaOffer(serialized),/georgia_local_accepted/);
 const {GET}=await api(t,'apps/web/app/api/catalog/saved-previews/route.ts');
 const result=await GET(new Request(`https://avtocena.com/api/catalog/saved-previews?market=georgia&preparedCut=${f.manifest.generationId}&ids=${id}`));assert.equal(result.status,503);
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});

test('Georgia failure never blocks a confirmed foreign saved preview or imports a legacy Georgia preview',async t=>{
 const f=await setup(t),id='f'.repeat(24),key='__georgiaForeignPreviews';
 const state={calls:0,market:'uae'};(globalThis as any)[key]=state;t.after(()=>delete (globalThis as any)[key]);
 const module=await renderedModule(t,'apps/web/app/api/catalog/saved-previews/route.ts',{mocks:{
  '../../../../lib/catalog/saved-calculation-previews':`export const savedPreviewEntry=()=>{throw Error('unexpected_saved_entry')};export const readSavedPreviewIndex=async()=>{const state=globalThis.${key};state.calls++;return {entries:{'${id}':{market:state.market,sourceId:'foreign-fixture',preview:{totalRub:2345678}}}};};`,
  '../../../../lib/catalog/management-knowledge':'export const readManagementKnowledge=async()=>({models:{}});',
 }});
 const ownMissing=await module.GET(new Request(`https://avtocena.com/api/catalog/saved-previews?market=georgia&preparedCut=${f.manifest.generationId}&ids=${id}`));
 assert.equal(ownMissing.status,200);assert.equal((await ownMissing.json()).previews[id],null);assert.equal(state.calls,0);
 await fs.writeFile(path.join(f.root,'accepted.json'),'invalid');
 for(const scope of ['market=uae&preparedCut=gen_uae_7_1&','']){
  const foreign=await module.GET(new Request(`https://avtocena.com/api/catalog/saved-previews?${scope}ids=${id}`));
  assert.equal(foreign.status,200);assert.equal((await foreign.json()).previews[id].preview.totalRub,2345678);
 }
 state.market='georgia';
 const stale=await module.GET(new Request(`https://avtocena.com/api/catalog/saved-previews?ids=${id}`));assert.equal(stale.status,200);assert.equal((await stale.json()).previews[id],null);
 const calls=state.calls,own=await module.GET(new Request(`https://avtocena.com/api/catalog/saved-previews?market=georgia&preparedCut=${f.manifest.generationId}&ids=${id}`));
 assert.equal(own.status,503);assert.equal(state.calls,calls,'an explicit Georgia failure cannot read the mutable preview index');
 assert.deepEqual(f.reads(),{mutable:0,network:0});
});
