import {aleadoIdentity,upcomingAleado} from './aleado-identity';
import {getPreparedManagementCalculation} from './prepared-management-calculation';
import {readPreparedEditorialIndex,matchingDetailEditorial,editorialCalculationOffer} from './prepared-editorial-detail';
import {withCatalogEditorialSnapshot} from './editorial';
import {hasPreparedGeorgiaPresentation} from './georgia-prepared-guard';
import {socialImageMetadata,socialImageUrl} from './social-image';
import {offerParameterDraft} from './offer-parameter-draft';
import {sharedOfferScenario} from './shared-offer-scenario';
import {isGreenCornerOffer} from './green-corner-contract';
import {encodeShareDraft,decodeShareDraft} from './offer-share';
import type {Metadata} from 'next';
import {readOfferDetailForPage} from './offer-page-data';
import {getSavedOfferCalculation,getSavedOfferEditForEditor} from './saved-offer-calculation';
import {getPreparedSavedCalculation} from './prepared-saved-calculation';
import {resolveOfferDisplay} from './offer-display-data';
import {offerPath,offerRouteId} from './offer-url';
import {offerShareTitle,offerShareUrl} from './offer-share';
import {presentCatalogOffer} from './presentation';
import {rankedCatalogImageUrls} from './image-quality';
import {protectedPhotoUrl} from './photo-proxy-policy';
import {absoluteAvtocenaUrl} from '../ai-discovery';
import {parseSpecialId,specialTitle,calculateSpecial} from '../dealers/showcase-model';
import {getSpecialOffer} from '../dealers/public-showcase';

type Query={market?:string;city?:string;preparedCut?:string;calculation?:string;powerHp?:string;modificationId?:string;preview?:string;estimate?:string;share?:string;dealer?:string};
function metadata(title:string,description:string,url:string,images:string[],index=true,canonical=url):Metadata {
 images=images.map(socialImageUrl);
 return {title,description,alternates:{canonical},openGraph:{type:'website',siteName:'АвтоЦена',locale:'ru_RU',title,description,url,images:images.map(url=>socialImageMetadata(url,title))},twitter:{card:'summary_large_image',title,description,images},robots:{index,follow:index,'max-image-preview':'large'}};
}
export async function generateOfferMetadata({params,searchParams}:{params:Promise<{id:string}>;searchParams?:Promise<Query>}):Promise<Metadata>{
 const route=(await params).id;let id=offerRouteId(route);try{id=offerRouteId(decodeURIComponent(route));}catch{}
 const q=await searchParams || {};
 if(parseSpecialId(id)){
  const found=await getSpecialOffer(id);
  if(!found)return {title:'Автомобиль — АвтоЦена',robots:{index:false,follow:false}};
  const {showcase,offer}=found;const calculation=calculateSpecial(showcase,offer,q.estimate?decodeShareDraft(q.estimate)?.deliveryCity||"":"");
  const title=offerShareTitle({title:specialTitle(offer),year:offer.year,engineCc:offer.engineCc,fuel:offer.fuel,totalRub:calculation.totalRub});
  return metadata(q.share==='3'?title.replace(/ — (?:[\d ]+ ₽|Цена уточняется)$/,''):title,`${calculation.city?'Доставка: '+calculation.city+'. ':''}Фотографии, комплектация и условия покупки — в карточке автомобиля.`,absoluteAvtocenaUrl(`/cars/offer/${id}`),offer.photos.slice(0,3).map(p=>absoluteAvtocenaUrl(p.url)),!q.preview);
 }
 const power=Number(q.powerHp||0);const safePower=Number.isFinite(power)&&power>=20&&power<=2500?Math.round(power):0;
 const detail=await readOfferDetailForPage(id,!Boolean(q.calculation||q.estimate||q.modificationId||safePower),{market:q.market,city:q.city,preparedCut:q.preparedCut});
 let stored=detail.offer;
 if(!stored)return {title:'Автомобиль — АвтоЦена',robots:{index:false,follow:true}};
 const editorialIndex=await readPreparedEditorialIndex(),entry=matchingDetailEditorial(stored,editorialIndex);
 if(entry&&entry.status!=='visible')return {title:'Автомобиль — АвтоЦена',robots:{index:false,follow:true}};
 if(!detail.prepared){const explicit=await editorialCalculationOffer(stored);if(explicit.sourceResetPending||!explicit.offer)return {title:'Автомобиль — АвтоЦена',robots:{index:false,follow:true}};stored=explicit.offer;}
 const [display,client]=await withCatalogEditorialSnapshot(editorialIndex,()=>Promise.all([resolveOfferDisplay(stored!,safePower,q.modificationId||''),q.calculation?getSavedOfferCalculation(stored!,q.calculation):Promise.resolve(null)]));
 if(display.preparedEditorial?.hidden)return {title:'Автомобиль — АвтоЦена',robots:{index:false,follow:true}};
 const saved=aleadoIdentity(stored)&&upcomingAleado(stored)?null:detail.prepared?await getPreparedSavedCalculation(display.offer,q.city??stored.deliveryCity??'',!display.preparedEditorial?.sourceResetPending):await withCatalogEditorialSnapshot(editorialIndex,()=>getSavedOfferEditForEditor(stored!));
 const explicit=q.estimate?await withCatalogEditorialSnapshot(editorialIndex,()=>sharedOfferScenario(stored!,q.estimate!)):null;
 const learned=detail.prepared&&!client&&!saved&&!display.preparedEditorial?.quoteInvalidated&&!q.estimate
  ?await withCatalogEditorialSnapshot(editorialIndex,()=>getPreparedManagementCalculation(stored!,display.offer,q.city??stored!.deliveryCity??'',undefined,display.raw)).catch(()=>null):null;
 const automatic=!detail.prepared&&!client&&!saved&&display.sellerPricing&&!display.selectionRequired ? await withCatalogEditorialSnapshot(editorialIndex,()=>sharedOfferScenario(stored!,encodeShareDraft(offerParameterDraft(display.offer,display.raw)))) : null;
 const scenario=explicit||client||saved||learned||automatic;
 const {offer,raw,pricedOffer,visibleRub,sellerPricing,selectionRequired}=display;
 const presented=presentCatalogOffer(raw);
 const totalRub=scenario?scenario.calculation?.totalRub||null:(sellerPricing?null:visibleRub);
 const title=offerShareTitle({title:presented.title,year:scenario?.draft.year||offer.year,engineCc:scenario?.draft.engineCc||offer.engineCc,fuel:scenario?.draft.fuel||offer.fuel,totalRub});
 const description=aleadoIdentity(stored)&&upcomingAleado(stored)?`Аукцион в Японии · ${stored.auctionDate?.split("-").reverse().join(".")}. Фотографии и характеристики лота.`:`${scenario?.draft.deliveryCity?`Доставка: ${scenario.draft.deliveryCity}. `:''}Фотографии, характеристики и состав стоимости — в карточке автомобиля.`;
 const query=new URLSearchParams();for(const key of ['calculation','powerHp','modificationId','estimate','share','dealer'] as const)if(q[key])query.set(key,q[key]!);
 if(detail.prepared)for(const key of ['market','preparedCut','city'] as const)if(q[key])query.set(key,q[key]!);
 if(stored.market==='georgia'){
  for(const key of ['market','preparedCut','city'] as const)if(q[key])query.set(key,q[key]!);
  const prepared=detail.prepared?(stored as any).preparedGeorgiaSelection:null;
  if(prepared){query.set('market','georgia');query.set('preparedCut',prepared.generationId);if(prepared.city)query.set('city',prepared.city);}
 }
 if(isGreenCornerOffer(stored)){
  for(const key of ['market','preparedCut','city'] as const)if(q[key])query.set(key,q[key]!);
  const prepared=detail.prepared?(stored as any).preparedGreenSelection:null;
  if(prepared){query.set('market','green');query.set('preparedCut',prepared.generationId);if(prepared.city)query.set('city',prepared.city);}
 }
 const url=offerShareUrl(absoluteAvtocenaUrl(offerPath(stored))+(query.size?'?'+query:''),offerPath(stored));
 // The share message already contains the calculated price; avoid repeating it in its preview.
 const previewTitle=q.share==='3'?title.replace(/ — (?:[\d ]+ ₽|Цена уточняется)$/,''):title;
 const images=rankedCatalogImageUrls(pricedOffer).slice(0,3).map(u=>absoluteAvtocenaUrl(protectedPhotoUrl(u,offer.market)));
 const privateScenario=Boolean(q.preview||q.dealer||q.calculation||q.estimate||q.powerHp||q.modificationId);
 return metadata(previewTitle,description,url,images,!privateScenario&&Boolean(scenario||visibleRub||selectionRequired||sellerPricing),absoluteAvtocenaUrl(offerPath(stored)));
}
