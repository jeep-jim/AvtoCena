import {greenLocalOfferGuard,searchLocalGreen,withGreenOfferSnapshot} from './green-local-reader';
import {chinaLocalRuntimeConfigured,searchLocalChina} from './china-local-reader';
import {koreaLocalRuntimeConfigured,searchLocalKorea} from './korea-local-reader';
import {uaeLocalRuntimeConfigured,searchLocalUae} from './uae-local-reader';
import {readSavedNeighborRecommendationCandidates} from './storage';
import {selectRelatedOfferGroups,isRenderableRelatedOffer} from './related-offer-selection';
import {publicGreenOffer} from './green-corner';
import {presentCatalogOffer} from './presentation';
import {PUBLIC_CATALOG_MARKETS} from './runtime-config';
import type {VehicleOffer} from './types';
import type {RelatedRecommendations} from '../../components/catalog/recommendation-types';

type SavedResult={items:any[];total?:number|null;partial?:boolean};
export type SavedGreenRecommendationDependencies={own:(query:Record<string,any>)=>Promise<SavedResult>;neighbor:(query:{market:string;make:string;model:string;city?:string})=>Promise<SavedResult>};
/** This boundary accepts saved readers only; there is no pricing/source/FX callback. */
export async function selectSavedGreenRecommendations(current:VehicleOffer,markets:string[]|undefined,deps:SavedGreenRecommendationDependencies):Promise<RelatedRecommendations>{
 const make=String(current.make||'').trim(),familyModel=String(current.model||'').trim(),city=(current as any).preparedGreenSelection?.city||undefined;
 let partial=false;
 const safe=async(work:()=>Promise<SavedResult>)=>{try{const value=await work();partial ||= value.partial===true;return value;}catch{partial=true;return {items:[],total:null};}};
 const [model,stock]=await Promise.all([safe(()=>deps.own({make,model:familyModel,city})),safe(()=>deps.own({city}))]);
 const crossResults:Array<{market:string;items:any[]}>=[];
 for(const market of PUBLIC_CATALOG_MARKETS.filter(value=>value!=='japan'&&(!markets||markets.includes(value)))){
  if(!make||!familyModel)continue;
  const value=await safe(()=>deps.neighbor({market,make,model:familyModel,city}));crossResults.push({market,items:value.items});
 }
 const groups=await selectRelatedOfferGroups({current,modelRows:[],marketRows:[],crossResults,greenModels:model.items,greenRows:stock.items,
  price:async rows=>rows,renderable:isRenderableRelatedOffer});
 const presented=presentCatalogOffer(current);
 return {kind:'related',current:{id:current.id,market:'japan'},make,familyModel,greenCurrent:true,
  modelTitle:[presented.makeLabel,familyModel].filter(Boolean).join(' '),marketLabel:String(presented.marketLabel||'Япония'),
  marketTotal:null,greenMarketTotal:stock.total??null,
  stockModels:groups.stockModels.map(publicGreenOffer),sameModel:groups.sameModel,
  crossMarketGroups:groups.crossMarketGroups,marketRows:groups.marketRows.map(publicGreenOffer),partial};
}
export async function loadPreparedGreenRecommendations(current:VehicleOffer,markets?:string[]):Promise<RelatedRecommendations>{
 if(!greenLocalOfferGuard(current))throw Error('green_recommendation_unverified_offer');
 return withGreenOfferSnapshot(current,()=>selectSavedGreenRecommendations(current,markets,{
  own:query=>searchLocalGreen({...query,pageSize:48}).then(value=>value!),
  neighbor:async query=>{
   if(query.market==='china'&&chinaLocalRuntimeConfigured())return (await searchLocalChina({...query,pageSize:24}))!;
   if(query.market==='korea'&&koreaLocalRuntimeConfigured())return (await searchLocalKorea({...query,pageSize:24}))!;
   if(query.market==='uae'&&uaeLocalRuntimeConfigured())return (await searchLocalUae({...query,pageSize:24}))!;
   return readSavedNeighborRecommendationCandidates({...query,limit:24});
  },
 }));
}
