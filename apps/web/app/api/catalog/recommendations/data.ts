import {canonicalCatalogBrand} from '@/lib/catalog/brands';
import {seriesMatcher} from '@/lib/catalog/model-discovery-series';
import {matchesCatalogModel} from '@/lib/catalog/model-filter';
import {aleadoIdentity} from '@/lib/catalog/aleado-identity';
import {aleadoDetail,aleadoPublished,aleadoSelection} from '@/lib/catalog/aleado-local';
import {matchedSales,localComparables} from '@/lib/catalog/aleado-comparables';
import {GET as localSearch} from '@/app/(public)/api/catalog/search/route';
import {editorialHidden,readCatalogEditorial} from '@/lib/catalog/editorial';
import {europeLocalOfferGuard,europeLocalRuntimeConfigured,readLocalEuropeOffer} from '@/lib/catalog/europe-local-reader';
import {loadPreparedEuropeRecommendations} from '@/lib/catalog/europe-saved-recommendations';
import {georgiaLocalOfferGuard,georgiaLocalRuntimeConfigured,readLocalGeorgiaOffer} from '@/lib/catalog/georgia-local-reader';
import {loadPreparedGeorgiaRecommendations} from '@/lib/catalog/georgia-saved-recommendations';
import {greenLocalOfferGuard,greenLocalRuntimeConfigured,readLocalGreenOffer} from '@/lib/catalog/green-local-reader';
import {loadPreparedGreenRecommendations} from '@/lib/catalog/green-saved-recommendations';
import {uaeLocalOfferGuard,uaeLocalRuntimeConfigured,readLocalUaeOffer} from '@/lib/catalog/uae-local-reader';
import {loadPreparedUaeRecommendations} from '@/lib/catalog/uae-saved-recommendations';
import {koreaLocalOfferGuard,koreaLocalRuntimeConfigured,readLocalKoreaOffer} from '@/lib/catalog/korea-local-reader';
import {loadPreparedKoreaRecommendations} from '@/lib/catalog/korea-saved-recommendations';
import 'server-only';
import {getOfferDetailRecord} from '@/lib/catalog/offer-page-data';
import {getUnavailableOffer,publicOffer,searchOffers} from '@/lib/catalog/storage';
import {readAjesCountSummary,readAjesResolvedPublic} from '@/lib/catalog/ajes-catalog';
import {exactAjesCount} from '@/lib/catalog/ajes-count-display';
import {readRelatedModelFamily} from '@/lib/catalog/related-model-family';
import {selectRelatedOfferGroups,isRenderableRelatedOffer} from '@/lib/catalog/related-offer-selection';
import {readGreenCorner,readGreenCornerSelection,publicGreenOffer} from '@/lib/catalog/green-corner';
import {filterGreenCorner} from '@/lib/catalog/green-corner-search';
import {isGreenCornerOffer} from '@/lib/catalog/green-corner-contract';
import {japanRecommendationCardVisible} from '@/lib/catalog/related-card-visibility';
import {applyActiveBusinessPricingBatch} from '@/lib/catalog/live-business-pricing';
import {priceCandidatesUntil} from '@/lib/catalog/price-candidates';
import {presentCatalogOffer} from '@/lib/catalog/presentation';
import {japanMiniPresentation} from '@/lib/catalog/japan-mini-presentation';
import {PUBLIC_CATALOG_MARKETS} from '@/lib/catalog/runtime-config';
import type {RelatedRecommendations,AlternativeRecommendations} from '@/components/catalog/recommendation-types';

// Green Corner's public DTO retains its stock identity, which also binds its
// ATB invoice conversion. The generic DTO removes sourceId and breaks that
// existing price contract, leaving an empty recommendation rail in the browser.
export const publicRecommendationOffer=(offer:Parameters<typeof publicOffer>[0])=>isGreenCornerOffer(offer)?publicGreenOffer(offer):publicOffer(offer);
const recommendationRenderable=(offer:any)=>isRenderableRelatedOffer(offer)
  && (offer.market!=='japan'||japanRecommendationCardVisible(publicRecommendationOffer(offer)));

// Preserve the existing search, admission, pricing and grouping rules. Only
// request their UI when visible; limit each request to two concurrent searches.
async function bounded<T>(jobs:(()=>Promise<T>)[]):Promise<T[]> {
  const results:T[]=[];let next=0;
  await Promise.all(Array.from({length:Math.min(2,jobs.length)},async()=>{
    while(next<jobs.length){const index=next++;results[index]=await jobs[index]();}
  }));
  return results;
}

export async function loadRelatedRecommendations({id,markets,city,preparedCut}:{id:string;markets?:string[];city?:string;preparedCut?:string}):Promise<RelatedRecommendations> {
  // Only a trusted, visible current record supplies identity/provenance. The
  // browser never submits prices, source IDs, SQL, visitor IP or vehicle facts.
  if(preparedCut?.startsWith('gen_georgia_')){
    const scoped=georgiaLocalRuntimeConfigured()?await readLocalGeorgiaOffer(id,city,preparedCut):null;
    if(!scoped?.offer||!georgiaLocalOfferGuard(scoped.offer))throw Error('georgia_recommendation_cut_changed');
    return loadPreparedGeorgiaRecommendations(scoped.offer,markets);
  }
  if(preparedCut?.startsWith('gen_green_')){
    const scoped=greenLocalRuntimeConfigured()?await readLocalGreenOffer(id,city,preparedCut):null;
    if(!scoped?.offer||!greenLocalOfferGuard(scoped.offer))throw Error('green_recommendation_cut_changed');
    return loadPreparedGreenRecommendations(scoped.offer,markets);
  }
  if(preparedCut?.startsWith('gen_europe_')){
    const scoped=europeLocalRuntimeConfigured()?await readLocalEuropeOffer(id,city,preparedCut):null;
    if(!scoped?.offer||!europeLocalOfferGuard(scoped.offer))throw Error('europe_recommendation_cut_changed');
    return loadPreparedEuropeRecommendations(scoped.offer,markets);
  }
  if(preparedCut?.startsWith('gen_uae_')){
    const scoped=uaeLocalRuntimeConfigured()?await readLocalUaeOffer(id,city,preparedCut):null;
    if(!scoped?.offer||!uaeLocalOfferGuard(scoped.offer))throw Error('uae_recommendation_cut_changed');
    return loadPreparedUaeRecommendations(scoped.offer,markets);
  }
  if(preparedCut){
    const scoped=koreaLocalRuntimeConfigured()?await readLocalKoreaOffer(id,city,preparedCut):null;
    if(!scoped?.offer||!koreaLocalOfferGuard(scoped.offer))throw Error('korea_recommendation_cut_changed');
    return loadPreparedKoreaRecommendations(scoped.offer,markets);
  }
  const current=await getOfferDetailRecord(id);
  if(!current)throw Error('recommendation_offer_unavailable');
  if(georgiaLocalOfferGuard(current))return loadPreparedGeorgiaRecommendations(current,markets);
  if(greenLocalOfferGuard(current))return loadPreparedGreenRecommendations(current,markets);
  if(europeLocalOfferGuard(current))return loadPreparedEuropeRecommendations(current,markets);
  if(uaeLocalOfferGuard(current))return loadPreparedUaeRecommendations(current,markets);
  if(koreaLocalOfferGuard(current))return loadPreparedKoreaRecommendations(current,markets);
  const make=String(current.make||'').trim();
  if(aleadoIdentity(current)){
    if(markets&&!markets.includes('japan'))throw Error('outside_scope');
    const index=await readCatalogEditorial();
    if(editorialHidden(current,index))throw Error('hidden');
    const model=current.model,now=Date.now(),day=new Date(now+32400000).toISOString().slice(0,10);
    const raw=(current as any).encyclopediaDisplayIdentity;
    const base=[raw?.rawMake||make,raw?.rawModel||model].map(s=>s.toUpperCase());
    const brand=canonicalCatalogBrand(make);
    const family=seriesMatcher(brand,model);
    const rows=localComparables(current,db=>{
      const sample=matchedSales(db,id);
      const sales=sample?.ids||db.prepare("SELECT id FROM sales INDEXED BY recent WHERE section='sold' AND make=? AND model=? AND id<>? ORDER BY day DESC,id LIMIT 8").all(...base,id).map(x=>String(x.id));
      const trades=db.prepare("SELECT id FROM sales INDEXED BY recent WHERE section='trades' AND make=? AND model=? AND id<>? AND day>=? AND (expiry IS NULL OR expiry>?) ORDER BY day,id LIMIT 8").all(...base,id,day,now).map(x=>String(x.id));
      const others=db.prepare("SELECT id FROM sales INDEXED BY brand WHERE section='sold' AND make=? AND model<>? ORDER BY day DESC,id LIMIT 16").all(...base).map(x=>String(x.id));
      return {sales,trades,others,matched:Boolean(sample)};
    });
    const take=(ids:string[])=>{
      const items:ReturnType<typeof publicOffer>[]=[];
      for(const key of ids){
        const item=aleadoDetail(key);
        if(!item||item.id===id||editorialHidden(item,index))continue;
        items.push(publicOffer(item));
        if(items.length===4)break;
      }
      return items;
    };
    const other=PUBLIC_CATALOG_MARKETS.filter(m=>m!=='japan'&&(!markets||markets.includes(m)));
    const cross=await bounded(other.map(m=>async()=>{
      const q=new URLSearchParams({market:m,make:brand,model,...(city?{city}:{})});
      const r=await localSearch(new Request('https://avtocena.com/api/catalog/search?'+q));
      if(!r.ok)return {market:m,items:[],failed:true};
      const list=(await r.json()).items||[];
      return {market:m,items:list.filter((x:any)=>x.market===m&&canonicalCatalogBrand(x.make||'').toLowerCase()===brand.toLowerCase()&&(family?family(x.model||''):matchesCatalogModel(x.model,model,brand))).slice(0,4),failed:false};
    }).map(fn=>async()=>fn().catch(()=>({market:'',items:[],failed:true}))));
    const fallback=async(stock:string)=> (await aleadoSelection({make,model,stock})).items.filter(x=>x.id!==id).slice(0,4);
    return {kind:'related',current:{id,market:'japan'},make,familyModel:model,greenCurrent:false,modelTitle:make+' '+model,
      marketLabel:'Япония',marketTotal:null,aleado:true,matchedSales:rows?.matched||false,
      sameModel:rows?take(rows.sales):await fallback('auction'),stockModels:rows?take(rows.trades):await fallback('trades'),
      marketRows:rows?take(rows.others):[],
      crossMarketGroups:cross.filter(x=>x.items.length).map(({market,items})=>({market,items})),partial:cross.some(x=>x.failed)};
  }
  const familyModel=await readRelatedModelFamily(make,String(current.model||'').trim());
  const presented=presentCatalogOffer(current);
  let partial=false;
  const otherMarkets=PUBLIC_CATALOG_MARKETS.filter(market=>market!==current.market&&(!markets||markets.includes(market)));
  const empty=()=>({items:[],total:0 as number|null});
  const safeSearch=async(params:Parameters<typeof searchOffers>[0])=>{
    try {
      if(params.market!=='japan')return await searchOffers(params,48,'related');
      if(aleadoPublished()){const page=await aleadoSelection({market:'japan',make:String(params.make||''),model:String(params.model||'')});return {items:page.items,total:page.total};}
      const result=await readAjesResolvedPublic({...params,market:'japan',pageSize:24});
      if(result.partial||result.stale)partial=true;
      return {items:result.items,total:null};
    } catch {partial=true;return {items:[],total:null};}
  };
  const results=await bounded([
    ()=>familyModel&&make?safeSearch({market:current.market,make,model:familyModel,pageSize:48,sort:'updatedAt'}):Promise.resolve(empty()),
    ()=>safeSearch({market:current.market,pageSize:48,sort:'updatedAt'}),
    ...otherMarkets.map(market=>()=>familyModel&&make?safeSearch({market,make,model:familyModel,pageSize:24,sort:'updatedAt'}):Promise.resolve(empty())),
  ]);
  const [modelResult,marketResult]=results;
  const crossResults=otherMarkets.map((market,index)=>({market,...results[index+2]}));
  const green=current.market==='japan'||familyModel&&make&&(!markets||markets.includes('japan'))
    ? await (greenLocalRuntimeConfigured()?readGreenCornerSelection({city},true,48):readGreenCorner().then(value=>({...value,total:value.items.length}))).catch(()=>{partial=true;return null;}):null;
  const greenModels=green&&make&&familyModel?(greenLocalRuntimeConfigured()?(await readGreenCornerSelection({make,model:familyModel,city},true,48)).items:filterGreenCorner(green.items,{make,model:familyModel})).map(publicGreenOffer):[];
  const groups=await selectRelatedOfferGroups({
    current,modelRows:modelResult.items,marketRows:marketResult.items,crossResults,
    greenModels,greenRows:(green?.items||[]).map(publicGreenOffer),
    price:applyActiveBusinessPricingBatch,renderable:recommendationRenderable,
  });
  let crossMarketScope:'make'|undefined;
  const localGroups:RelatedRecommendations['crossMarketGroups']=[];
  if(current.market==='china' && make && !groups.crossMarketGroups.length){
    const brand=canonicalCatalogBrand(make);
    const neighbors=otherMarkets.filter(m=>m!=='japan');
    const alternatives=await bounded(neighbors.map(m=>async()=>{
      const read=async(model?:string)=>{
        const q=new URLSearchParams({market:m,make:brand,...(model?{model}:{}),...(city?{city}:{})});
        const response=await localSearch(new Request('https://avtocena.com/api/catalog/search?'+q));
        if(!response.ok)throw Error('neighbor_unavailable');
        const rows=(await response.json()).items||[];
        return rows.filter((x:any)=>x.market===m&&x.id!==id&&canonicalCatalogBrand(x.make||'').toLowerCase()===brand.toLowerCase()
          &&(!model||matchesCatalogModel(x.model,model,brand))).slice(0,4);
      };
      try{
        const exact=familyModel?await read(familyModel):[];
        return {market:m,exact:!!exact.length,items:exact.length?exact:await read()};
      }catch{partial=true;return {market:m,exact:false,items:[]};}
    }));
    const exact=alternatives.some(x=>x.exact);
    if(!exact)crossMarketScope='make';
    for(const {market,items,exact:match} of alternatives){
      if(items.length&&match===exact)localGroups.push({market,items});
    }
  }
  const japanCount=current.market==='japan'?await readAjesCountSummary(JSON.stringify({market:'japan'})).catch(()=>{partial=true;return null;}):null;
  const japanTotal=exactAjesCount(japanCount)??null;
  // The stock=all link includes both inventories. Keep the source aggregate's
  // proof separate from an exact total, and an unavailable stock read from zero.
  const greenMarketTotal=green?green.total:null;
  const combinedTotal=japanTotal===null||greenMarketTotal===null?null:japanTotal+greenMarketTotal;
  const marketTotal=current.market==='japan'?(Number.isSafeInteger(combinedTotal)?combinedTotal:null)
    :marketResult.total===null?null:Math.max(0,Number(marketResult.total||0));
  return {kind:'related',current:{id:current.id,market:current.market},make,familyModel,
    greenCurrent:isGreenCornerOffer(current),modelTitle:[presented.makeLabel,japanMiniPresentation(current)?presented.modelLabel:familyModel||presented.modelLabel].filter(Boolean).join(' '),
    marketLabel:String(presented.marketLabel||current.market||'рынка'),marketTotal,
    ...(current.market==='japan'?{japanMarketCount:japanCount,greenMarketTotal}:{}),
    stockModels:groups.stockModels.map(publicRecommendationOffer),sameModel:groups.sameModel.map(publicRecommendationOffer),
    ...(crossMarketScope?{crossMarketScope}:{}),
    crossMarketGroups:localGroups.length?localGroups:groups.crossMarketGroups.map(group=>({market:group.market,items:group.items.map(publicRecommendationOffer)})),
    marketRows:groups.marketRows.map(publicRecommendationOffer),partial};
}

export async function loadAlternativeRecommendations({id,markets}:{id:string;markets?:string[]}):Promise<AlternativeRecommendations> {
  const offer=id?await getUnavailableOffer(id)||await getOfferDetailRecord(id):null;
  let partial=false;
  const search=async(make?:string,market?:string)=>{
    try{return (await searchOffers({make,market,pageSize:12,sort:'updatedAt'})).items.filter(row=>row.id!==offer?.id&&(!markets||markets.includes(row.market)));}
    catch{partial=true;return [];}
  };
  const price=async(rows:any[])=>{
    try{return await priceCandidatesUntil(rows,applyActiveBusinessPricingBatch,recommendationRenderable,accepted=>accepted.length>=8);}
    catch{partial=true;return [];}
  };
  let rows=offer?.make?await price(await search(offer.make)):[];
  const sameMake=rows.length>0;
  if(!sameMake){
    const groups=await bounded(PUBLIC_CATALOG_MARKETS.filter(market=>market!==offer?.market&&(!markets||markets.includes(market))).map(market=>()=>search(undefined,market)));
    const candidates=Array.from({length:12},(_,i)=>groups.flatMap(group=>group[i]?[group[i]]:[])).flat();
    rows=await price(candidates);
  }
  const unique=[...new Map(rows.map(row=>[row.id,row])).values()].slice(0,8);
  return {kind:'alternatives',title:sameMake?`Другие автомобили ${offer?.make}`:'Посмотрите автомобили на других рынках',items:unique.map(publicRecommendationOffer),partial};
}
