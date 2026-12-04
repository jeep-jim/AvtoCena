import {koreaLocalOfferGuard, searchLocalKorea, withKoreaOfferSnapshot} from './korea-local-reader';
import {chinaLocalRuntimeConfigured, searchLocalChina} from './china-local-reader';
import {readSavedNeighborRecommendationCandidates} from './storage';
import {selectRelatedOfferGroups, isRenderableRelatedOffer} from './related-offer-selection';
import {presentCatalogOffer} from './presentation';
import {PUBLIC_CATALOG_MARKETS} from './runtime-config';
import type {RelatedRecommendations} from '../../components/catalog/recommendation-types';
import type {VehicleOffer} from './types';

type SavedResult = {items:any[];total?:number|null;partial?:boolean};
export type SavedKoreaRecommendationDependencies = {
  own:(query:{make?:string;model?:string;city?:string})=>Promise<SavedResult>;
  neighbor:(query:{market:string;make:string;model:string;city?:string})=>Promise<SavedResult>;
};

/** The dependencies expose saved projections only. There is deliberately no
 * supplier, price callback, FX lookup, or cross-market refresh capability. */
export async function selectSavedKoreaRecommendations(current:VehicleOffer,markets:string[]|undefined,deps:SavedKoreaRecommendationDependencies):Promise<RelatedRecommendations>{
  const make=String(current.make||'').trim(),familyModel=String(current.model||'').trim();
  const city=(current as any).preparedKoreaSelection?.city||current.deliveryCity||undefined;
  let partial=false;
  const safe=async(work:()=>Promise<SavedResult>):Promise<SavedResult>=>{
    try{const result=await work();partial ||= result.partial===true;return result;}
    catch{partial=true;return {items:[],total:null};}
  };
  const [model,market]=await Promise.all([
    safe(()=>deps.own({make,model:familyModel,city})),safe(()=>deps.own({city})),
  ]);
  const crossResults:Array<{market:string;items:any[]}>=[];
  // Keep at most one saved neighbor read in flight. Failure retains all other
  // accepted groups and never asks a provider to fill the missing group.
  for(const name of PUBLIC_CATALOG_MARKETS.filter(name=>name!=='korea'&&(!markets||markets.includes(name)))){
    const value=await safe(()=>deps.neighbor({market:name,make,model:familyModel,city}));
    crossResults.push({market:name,items:value.items});
  }
  const groups=await selectRelatedOfferGroups({current,modelRows:model.items,marketRows:market.items,
    crossResults,greenModels:[],greenRows:[],price:async rows=>rows,renderable:isRenderableRelatedOffer});
  const presented=presentCatalogOffer(current);
  return {kind:'related',current:{id:current.id,market:'korea'},make,familyModel,greenCurrent:false,
    modelTitle:[presented.makeLabel,familyModel].filter(Boolean).join(' '),marketLabel:String(presented.marketLabel||'Кореи'),
    marketTotal:market.total===undefined||market.total===null?null:market.total,
    stockModels:[],sameModel:groups.sameModel,crossMarketGroups:groups.crossMarketGroups,marketRows:groups.marketRows,partial};
}

export async function loadPreparedKoreaRecommendations(current:VehicleOffer,markets?:string[]):Promise<RelatedRecommendations>{
  if(!koreaLocalOfferGuard(current))throw Error('korea_recommendation_unverified_offer');
  return withKoreaOfferSnapshot(current,()=>selectSavedKoreaRecommendations(current,markets,{
    own:query=>searchLocalKorea({market:'korea',...query,pageSize:48}).then(value=>value!),
    neighbor:async query=>{
      if(query.market==='china'&&chinaLocalRuntimeConfigured())return (await searchLocalChina({...query,pageSize:24}))!;
      return readSavedNeighborRecommendationCandidates({...query,limit:24});
    },
  }));
}
