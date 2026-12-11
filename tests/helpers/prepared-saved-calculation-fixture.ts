import './server-only-hook.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {calculateAvtocenaFromBusinessConfig} from '../../packages/engine/src/calculation/calculateAvtocena';
import {deliveryPricingBasis} from '../../apps/web/lib/catalog/card-city-delivery';
import {deliveryDescription,quoteCityDelivery} from '../../apps/web/lib/catalog/city-delivery';
import {validateCustomerParameters} from '../../apps/web/lib/catalog/customer-parameters';
import {offerPath} from '../../apps/web/lib/catalog/offer-url';

const require=createRequire(import.meta.url);
export const savedFixtureDraft={year:'2023',productionMonth:'3',productionDay:'12',fuel:'petrol',engineCc:'1498',powerHp:'120',vehicleCategory:'M1',deliveryCity:'Новокузнецк'};
const configs={securityDepositRub:100000,topAvtoCommissionRub:85000,logisticsRub:150000,brokerRub:25000,svhRub:15000,laboratoryRub:35000,sbktsRub:0,eptsRub:0,serviceBundleVersion:1,rfDeliveryRub:0,otherFixedExpensesRub:0,exchangeRateReservePercent:3,bankTransferPercent:1,percentExpenses:[{id:'fixture-service-percent',title:'Расчётный сервис',percent:2.5}],active:true,status:'active',effectiveFrom:'2026-01-01'};
export function savedFixtureCalculation(offer:any,parameters:any){
 const quote=quoteCityDelivery(parameters.deliveryCity,offer.market),rate={currency:offer.sourceCurrency,sourcePrice:offer.sourcePrice,effectiveRate:100,rateDate:'2026-12-09',rateSource:'fixture-explicit',sourcePriceRub:offer.sourcePrice*100};
 // Only the external customs result is synthetic. The business ledger,
 // delivery and percentage rounding are the real production functions.
 const result=calculateAvtocenaFromBusinessConfig({marketId:offer.market,marketConfig:configs,sourcePriceRub:rate.sourcePriceRub,
  customsRub:Math.round(Number(parameters.engineCc||0)*20),utilizationFeeRub:Math.round(Number(parameters.powerHp||0)*500),
  cityDeliveryRub:quote.amountRub,deliveryCity:quote.city} as any);
 return {totalRub:result.totalRub,currencyRate:rate,deliveryQuote:quote,deliveryPricingBasis:deliveryPricingBasis(result.snapshot),
  breakdown:result.breakdown,paymentPlan:result.paymentPlan,rateDate:rate.rateDate,customs:{status:'ready',vehicleCategory:parameters.vehicleCategory,productionReferenceBasis:'fixture_document'},warnings:[deliveryDescription(quote)]};
}
export function savedFixtureOffer(market='europe'){
 const lane=market==='green'?'green':market,actualMarket=market==='green'?'japan':market;
 const row:any={id:market==='green'?'green-900001':'bbbbbbbbbbbbbbbbbbbbbbbb',market:actualMarket,sourceId:market==='green'?'akebono_green_japan_open':market==='europe'?'mobile_de_open':'fixture_'+market,
  sourceOfferId:'900001',offerType:market==='green'?'fixed':'classified',make:'Toyota',model:'Yaris Cross',title:'Toyota Yaris Cross',year:2022,engineCc:1490,powerHp:110,fuel:'petrol',sourcePrice:22500,sourceCurrency:'EUR',
  updatedAt:'2026-12-09T06:38:31.106Z',images:[{id:'fixture',url:'https://fixture.invalid/car.webp',mimeType:'image/webp',size:0}],mileageKm:25000,transmission:'automatic',drive:'fwd',bodyType:'suv',
  operational:{provider:'auto_api_mobilede',sourceUrl:'https://suchen.mobile.de/fahrzeuge/details.html?id=900001'},
  ['prepared'+lane[0].toUpperCase()+lane.slice(1)+'Selection']:{version:1,generationId:`gen_${lane}_48250285356_1`}};
 const calculation=savedFixtureCalculation(row,validateCustomerParameters({...savedFixtureDraft,deliveryCity:''}));
 row.totalRub=calculation.totalRub;row.calculationStatus='ready';row.powertrainKind='combustion';row.calculationSnapshot={...calculation,priceIncludesAllCustoms:true,priceIncludesUtilizationFee:true,marketConfig:configs};
 return row;
}
export const savedFixtureKey=(id:string)=>'offer-calculations/'+createHash('sha256').update(id).digest('hex')+'.json';

/** Actual save route, storage CAS, snapshot reader and leaf/metadata wiring.
 * Authentication, current source and explicit customs computation use a small
 * synthetic fixture; no production inventory, network or credentials. */
export async function createPreparedSavedFixture({realKnowledge=false,realPricing=false}={}){
 const root=process.cwd(),artifacts=path.join(root,'artifacts');await fs.mkdir(artifacts,{recursive:true});
 const directory=await fs.mkdtemp(path.join(artifacts,'prepared-saved-runtime-'));
 await fs.mkdir(path.join(directory,'data'));
 const oldDriver=process.env.JSON_STORAGE_DRIVER,oldVersion=process.env.AVTOCENA_CALCULATION_VERSION;
 process.env.JSON_STORAGE_DRIVER='local';process.env.AVTOCENA_CALCULATION_VERSION='a'.repeat(64);
 const state:any={offer:savedFixtureOffer(),prepared:true,user:{id:'fixture-manager',role:'owner',companyId:'dealer_topavto',displayName:'Fixture manager'},pricingCalls:0,knowledgeSaves:0,activities:0,reads:[],writes:[],network:0};
 state.current=()=>{const offer=state.offer;if(!offer||!state.prepared)return offer||null;const lane=offer.market==='japan'&&offer.sourceId==='akebono_green_japan_open'?'green':offer.market;const key=Symbol.for(['green','georgia'].includes(lane)?`avtocena.${lane}.offer-guards.v1`:`avtocena.${lane}.local-offer-guards.v1`);const guards=(globalThis as any)[key] ||=new WeakMap();if(!guards.has(offer)){const original=JSON.stringify(offer);guards.set(offer,()=>{if(JSON.stringify(offer)!==original)throw Error('fixture_immutable_source_changed');});}return offer;};
 state.pricingInputs=[];state.calculate=(offer:any,parameters:any)=>{state.pricingCalls++;state.pricingInputs.push({sourcePrice:offer.sourcePrice,sourceCurrency:offer.sourceCurrency,bodyType:offer.bodyType});return {ok:true,calculation:savedFixtureCalculation(offer,parameters)};};
 (globalThis as any).__preparedSavedFixture=state;
 const page=path.join(root,'apps/web/app/(public)/cars/offer/[id]/page.tsx'),layout=path.join(root,'apps/web/app/(public)/cars/offer/[id]/layout.tsx');
 const actual=(relative:string)=>JSON.stringify(path.join(root,relative));
 const sources:Record<string,string>={
  'next/cache':'export const unstable_cache=fn=>fn,revalidatePath=()=>{};',
  'next/link':`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`,
  'next/navigation':`export const useRouter=()=>({prefetch(){},refresh(){}}),usePathname=()=>'/cars/europe',useSearchParams=()=>new URLSearchParams();export const permanentRedirect=value=>{throw Error('fixture_redirect:'+value)},notFound=()=>{throw Error('fixture_not_found')};`,
  '@/lib/auth':`export * from ${actual('apps/web/lib/auth.ts')};export const getCurrentUser=async()=>globalThis.__preparedSavedFixture.user;`,
  '@/lib/catalog/storage':`export * from ${actual('apps/web/lib/catalog/storage.ts')};export const getOfferFromCurrentShard=async()=>globalThis.__preparedSavedFixture.current();`,
  '@/lib/catalog/management-knowledge':`export * from ${actual('apps/web/lib/catalog/management-knowledge.ts')};export const rememberManagementCalculation=async()=>{globalThis.__preparedSavedFixture.knowledgeSaves++;};export const rememberManagementEditorial=async()=>{};`,
  '@/lib/crm-activity':`export * from ${actual('apps/web/lib/crm-activity.ts')};export const recordCrmActivity=async()=>{globalThis.__preparedSavedFixture.activities++;};`,
  '@/lib/catalog/offer-page-data':`export * from ${actual('apps/web/lib/catalog/offer-page-data.ts')};export const readOfferDetailForPage=async()=>({offer:globalThis.__preparedSavedFixture.current(),prepared:globalThis.__preparedSavedFixture.prepared});`,
  '@/lib/catalog/offer-display-data':`import {preparedEditorialDisplay} from ${actual('apps/web/lib/catalog/prepared-editorial-detail.ts')};export const resolveOfferDisplay=async()=>{const row=globalThis.__preparedSavedFixture.current();return preparedEditorialDisplay(row,{offer:row,sellerPricing:!(Number(row.totalRub)>0),selectionRequired:false,selectedModification:null,enrichedOffer:row,normalizedEnrichedOffer:row,initialPublic:row,pricedOffer:row,raw:row,visibleRub:row.totalRub});};`,
  '@/lib/catalog/specification-translation-storage':'export const translatedSpecificationGroups=async groups=>groups;',
  '@/lib/dealers/resolve-browsing-context':'export const resolveDealerBrowsingContext=async()=>null,browsingContextFromShowcase=()=>null;',
 };
 if(realKnowledge)delete sources['@/lib/catalog/management-knowledge'];
 if(realPricing)delete sources['@/lib/catalog/offer-display-data'];
 const entry=path.join(directory,'entry.ts'),outfile=path.join(directory,'server.cjs');
 await fs.writeFile(entry,`export {POST} from ${actual('apps/web/app/api/catalog/offer/[id]/save/route.ts')};
 export {POST as EDITORIAL_POST} from ${actual('apps/web/app/api/catalog/offer/[id]/editorial/route.ts')};
 export {POST as CALCULATE_POST} from ${actual('apps/web/app/api/catalog/offer/[id]/calculate/route.ts')};
 export {readCatalogEditorial,resetCatalogEditorialCache,applyCatalogEditorialPrice} from ${actual('apps/web/lib/catalog/editorial.ts')};
 export {getPreparedSavedCalculation,preparedSavedCalculation} from ${actual('apps/web/lib/catalog/prepared-saved-calculation.ts')};
 export {savedCalculationContext,savedOfferIdentity,getSavedOfferCalculation,getSavedOfferEdit,savedEditRevision,matchingSavedEdit} from ${actual('apps/web/lib/catalog/saved-offer-calculation.ts')};
 export {publishSavedCalculationPreview,invalidateSavedCalculationPreview} from ${actual('apps/web/lib/catalog/saved-calculation-previews.ts')};
 export {readPreparedEditorialDetail} from ${actual('apps/web/lib/catalog/prepared-editorial-detail.ts')};
 export {getJsonStorage} from ${actual('apps/web/lib/data.ts')};
 export {GET as CATALOG_PREVIEWS} from ${actual('apps/web/app/api/catalog/saved-previews/route.ts')};
 export {readLocalEuropeOffer,searchLocalEurope,resetLocalEuropeReaderForTests} from ${actual('apps/web/lib/catalog/europe-local-reader.ts')};
 export {getPreparedManagementCalculation} from ${actual('apps/web/lib/catalog/prepared-management-calculation.ts')};
 export {readManagementKnowledge,managementParameters} from ${actual('apps/web/lib/catalog/management-knowledge.ts')};
 export {fixtureOfferPage} from ${JSON.stringify(page)};export {default as layout} from ${JSON.stringify(layout)};
 export {generateOfferMetadata} from ${actual('apps/web/lib/catalog/offer-metadata.ts')};`);
 const cache=require('react').cache;require('react').cache=(fn:any)=>fn;
 try{
  await build({entryPoints:[entry],outfile,platform:'node',format:'cjs',bundle:true,packages:'external',jsx:'automatic',tsconfig:path.join(root,'apps/web/tsconfig.json'),loader:{'.css':'empty'},logLevel:'silent',plugins:[{name:'prepared-saved-boundaries',setup(b){
   b.onResolve({filter:/.*/},args=>{
    if(sources[args.path])return {path:args.path,namespace:'fixture'};
    if(['./offer-page-data','./offer-display-data'].includes(args.path)&&sources['@/lib/catalog/'+args.path.slice(2)])return {path:'@/lib/catalog/'+args.path.slice(2),namespace:'fixture'};
    if(!realPricing&&/(?:^|\/)customs-pricing$/.test(args.path))return {path:'fixture-pricing',namespace:'fixture'};
   });
   b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path==='fixture-pricing'?`export * from ${actual('apps/web/lib/catalog/customs-pricing.ts')};import {applyCatalogEditorialPrice,readCatalogEditorial} from ${actual('apps/web/lib/catalog/editorial.ts')};export const calculateOfferWithCustomerParametersDetailed=async(offer,parameters)=>globalThis.__preparedSavedFixture.calculate(applyCatalogEditorialPrice(offer,await readCatalogEditorial()),parameters);`:sources[args.path],loader:'tsx',resolveDir:root}));
   b.onLoad({filter:/page\.tsx$/},async args=>args.path===page?{contents:await fs.readFile(page,'utf8')+'\nexport {OfferPageContent as fixtureOfferPage};',loader:'tsx',resolveDir:path.dirname(page)}:undefined);
  }}]});
  const api=require(outfile),storage=api.getJsonStorage();
  const read=storage.readJsonWithMeta.bind(storage),write=storage.writeJson.bind(storage);
  storage.readJsonWithMeta=async(...args:any[])=>{state.reads.push(args[0]);return read(...args);};
  storage.writeJson=async(...args:any[])=>{state.writes.push(args[0]);return write(...args);};
  process.chdir(directory);
  const post=async(draft:any,version:string|null,worker=api)=>worker.POST(new Request('https://avtocena.com/api/catalog/offer/'+state.offer?.id+'/save',{method:'POST',headers:{origin:'https://avtocena.com','content-type':'application/json'},body:JSON.stringify({draft,version})}),{params:Promise.resolve({id:state.offer?.id})});
  let workerNumber=0;const newWorker=async()=>{const file=path.join(directory,`worker-${++workerNumber}.cjs`);await fs.copyFile(outfile,file);return require(file);};
  const editorialPost=async(input:any)=>api.EDITORIAL_POST(new Request('https://avtocena.com/api/catalog/offer/'+state.offer?.id+'/editorial',{method:'POST',headers:{origin:'https://avtocena.com','content-type':'application/json'},body:JSON.stringify(input)}),{params:Promise.resolve({id:state.offer?.id})});
  const calculatePost=async(draft:any)=>api.CALCULATE_POST(new Request('https://avtocena.com/api/catalog/offer/'+state.offer?.id+'/calculate',{method:'POST',headers:{origin:'https://avtocena.com','content-type':'application/json'},body:JSON.stringify(draft)}),{params:Promise.resolve({id:state.offer?.id})});
  const render=async(city='Новокузнецк')=>{
   const pathname=offerPath(state.offer),parts=pathname.split('/');
   const lane=state.offer.market==='japan'&&state.offer.sourceId==='akebono_green_japan_open'?'green':state.offer.market;
   const selection=state.offer['prepared'+lane[0].toUpperCase()+lane.slice(1)+'Selection'];
   const searchParams={market:state.offer.market,city,...(state.prepared&&selection?{preparedCut:selection.generationId}:{})};
   const content=await api.fixtureOfferPage({params:Promise.resolve({id:parts[3],slug:parts[4]}),searchParams:Promise.resolve(searchParams)});
   const metadata=await api.generateOfferMetadata({params:Promise.resolve({id:parts[3]}),searchParams:Promise.resolve(searchParams)});
   const layoutResult=await api.layout({params:Promise.resolve({id:parts[3]}),children:null});
   const walk=(node:any):any[]=>Array.isArray(node)?node.flatMap(walk):node?.props?[node,...walk(node.props.children)]:[];
   const editor=walk(content).find(node=>node.props.offerId===state.offer.id&&Object.hasOwn(node.props,'savedCalculation'));
   const gallery=walk(content).find(node=>node.props.editor?.props?.offerId===state.offer.id);
   return {content,metadata,layout:layoutResult,editor:editor?.props,editorialEditor:gallery?.props.editor.props};
  };
  return {root,directory,state,api,storage,post,newWorker,editorialPost,calculatePost,render,async cleanup(){process.chdir(root);require('react').cache=cache;delete (globalThis as any).__preparedSavedFixture;if(oldDriver===undefined)delete process.env.JSON_STORAGE_DRIVER;else process.env.JSON_STORAGE_DRIVER=oldDriver;if(oldVersion===undefined)delete process.env.AVTOCENA_CALCULATION_VERSION;else process.env.AVTOCENA_CALCULATION_VERSION=oldVersion;await fs.rm(directory,{recursive:true,force:true});}};
 }catch(error){process.chdir(root);require('react').cache=cache;delete (globalThis as any).__preparedSavedFixture;if(oldDriver===undefined)delete process.env.JSON_STORAGE_DRIVER;else process.env.JSON_STORAGE_DRIVER=oldDriver;if(oldVersion===undefined)delete process.env.AVTOCENA_CALCULATION_VERSION;else process.env.AVTOCENA_CALCULATION_VERSION=oldVersion;await fs.rm(directory,{recursive:true,force:true});throw error;}
}
