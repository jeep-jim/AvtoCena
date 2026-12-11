import {attachCatalogPreviewGroups,attachCatalogSavedPreviews} from '@/lib/catalog/catalog-saved-previews';
import {createRecommendationsHandler} from './handler';
import {loadRelatedRecommendations,loadAlternativeRecommendations} from './data';

export const dynamic='force-dynamic';
export const revalidate=0;
export const GET=createRecommendationsHandler({
 async related(query){
  const data=await loadRelatedRecommendations(query);
  const [stockModels,sameModel,marketRows,...groups]=await attachCatalogPreviewGroups([
   data.stockModels,data.sameModel,data.marketRows,...data.crossMarketGroups.map(group=>group.items),
  ]);
  return {...data,stockModels,sameModel,marketRows,crossMarketGroups:data.crossMarketGroups.map((group,i)=>({...group,items:groups[i]}))};
 },
 async alternatives(query){
  const data=await loadAlternativeRecommendations(query);
  return {...data,items:await attachCatalogSavedPreviews(data.items)};
 },
});
