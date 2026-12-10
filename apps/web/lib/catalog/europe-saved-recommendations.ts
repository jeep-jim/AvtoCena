import {koreaLocalRuntimeConfigured,searchLocalKorea} from './korea-local-reader';
import {europeLocalOfferGuard, searchLocalEurope, withEuropeOfferSnapshot} from './europe-local-reader';
import {chinaLocalRuntimeConfigured, searchLocalChina} from './china-local-reader';
import {readSavedNeighborRecommendationCandidates} from './storage';
import {selectRelatedOfferGroups, isRenderableRelatedOffer} from './related-offer-selection';
import {presentCatalogOffer} from './presentation';
import {PUBLIC_CATALOG_MARKETS} from './runtime-config';
import {isCatalogBrandPlaceholder} from './brands';
import type {RelatedRecommendations} from '../../components/catalog/recommendation-types';
import type {VehicleOffer} from './types';

type SavedResult = {items:any[];total?:number|null;partial?:boolean};
export type SavedEuropeRecommendationDependencies = {
  own:(query:{make?:string;model?:string;city?:string})=>Promise<SavedResult>;
  neighbor:(query:{market:string;make:string;model:string;city?:string})=>Promise<SavedResult>;
};

/** The dependencies expose saved projections only. There is deliberately no
 * supplier, price callback, FX lookup, or cross-market refresh capability. */
export async function selectSavedEuropeRecommendations(current:VehicleOffer,markets:string[]|undefined,deps:SavedEuropeRecommendationDependencies):Promise<RelatedRecommendations>{
  const make=String(current.make||'').trim(),familyModel=String(current.model||'').trim();
  const knownMake=!isCatalogBrandPlaceholder(make),knownModel=knownMake&&!isCatalogBrandPlaceholder(familyModel);
  const crossMarketScope=knownModel?'model':knownMake?'make':'market';
  const city=(current as any).preparedEuropeSelection?.city||current.deliveryCity||undefined;
  let partial=false;
  const safe=async(work:()=>Promise<SavedResult>):Promise<SavedResult>=>{
    try{const result=await work();partial ||= result.partial===true;return result;}
    catch{partial=true;return {items:[],total:null};}
  };
  const [model,market]=await Promise.all([
    knownModel?safe(()=>deps.own({make,model:familyModel,city})):Promise.resolve({items:[]}),safe(()=>deps.own({city})),
  ]);
  // Other models of the same make remain useful even when this model alone
  // fills the rail. Read its saved make index and keep the existing diversity
  // selection. Placeholder identities never become a make/model match.
  const makeRows=knownMake?await safe(()=>deps.own({make,city})):null;
  const crossResults:Array<{market:string;items:any[]}>=[];
  // Keep at most one saved neighbor read in flight. Failure retains all other
  // accepted groups and never asks a provider to fill the missing group.
  for(const name of PUBLIC_CATALOG_MARKETS.filter(name=>name!=='europe'&&(!markets||markets.includes(name)))){
    const value=await safe(()=>deps.neighbor({market:name,make:knownMake?make:'',model:knownModel?familyModel:'',city}));
    crossResults.push({market:name,items:value.items});
  }
  const groups=await selectRelatedOfferGroups({current,modelRows:[...model.items,...(makeRows?.items||[])],marketRows:market.items,
    crossResults,greenModels:[],greenRows:[],price:async rows=>rows,renderable:isRenderableRelatedOffer});
  const presented=presentCatalogOffer(current);
  const makeScope=makeRows&&groups.sameModel.some(row=>String(row.model||'').trim().toLocaleLowerCase('ru-RU')!==familyModel.toLocaleLowerCase('ru-RU'));
  return {kind:'related',current:{id:current.id,market:'europe'},make,familyModel,greenCurrent:false,
    ...(makeScope?{sameModelScope:'make' as const,sameModelTitle:presented.makeLabel}:{}),
    ...(crossMarketScope!=='model'?{crossMarketScope}:{}),
    modelTitle:[presented.makeLabel,familyModel].filter(Boolean).join(' '),marketLabel:String(presented.marketLabel||'Европы'),
    marketTotal:market.total===undefined||market.total===null?null:market.total,
    stockModels:[],sameModel:groups.sameModel,crossMarketGroups:groups.crossMarketGroups,marketRows:groups.marketRows,partial};
}

export async function loadPreparedEuropeRecommendations(current:VehicleOffer,markets?:string[]):Promise<RelatedRecommendations>{
  if(!europeLocalOfferGuard(current))throw Error('europe_recommendation_unverified_offer');
  return withEuropeOfferSnapshot(current,()=>selectSavedEuropeRecommendations(current,markets,{
    own:query=>searchLocalEurope({market:'europe',...query,pageSize:48}).then(value=>value!),
    neighbor:async query=>{
      if(query.market==='china'&&chinaLocalRuntimeConfigured())return (await searchLocalChina({...query,pageSize:24}))!;
      if(query.market==='korea'&&koreaLocalRuntimeConfigured())return (await searchLocalKorea({...query,pageSize:24}))!;
      return readSavedNeighborRecommendationCandidates({...query,limit:24});
    },
  }));
}
