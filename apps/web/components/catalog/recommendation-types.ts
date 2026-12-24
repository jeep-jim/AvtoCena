import type {PublicVehicleOffer} from '@/lib/catalog/types';
import type {AjesCountSummary} from '@/lib/catalog/ajes-count-display';

export type RelatedRecommendations = {
  kind: 'related';aleado?:boolean;matchedSales?:boolean;
  current: {id:string;market:string};
  make:string; familyModel:string; greenCurrent:boolean;
  modelTitle:string; marketLabel:string; marketTotal:number|null;
  sameModelScope?:'make'; sameModelTitle?:string;
  crossMarketScope?:'make'|'market';
  japanMarketCount?:AjesCountSummary|null; greenMarketTotal?:number|null;
  stockModels:PublicVehicleOffer[]; sameModel:PublicVehicleOffer[];
  crossMarketGroups:{market:string;items:PublicVehicleOffer[]}[];
  marketRows:PublicVehicleOffer[];
  partial:boolean;
};
export type AlternativeRecommendations = {
  kind:'alternatives'; title:string; items:PublicVehicleOffer[]; partial:boolean;
};
export type OfferRecommendations = RelatedRecommendations | AlternativeRecommendations;
