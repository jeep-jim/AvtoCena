import {partitionGeorgiaPreparedRows} from './georgia-prepared-guard';
import {georgiaPreparedOfferGuard} from './georgia-prepared-guard';
import {greenPreparedOfferGuard,partitionGreenPreparedRows} from './green-prepared-guard';
import {readManagementKnowledge} from './management-knowledge';
import {applyCatalogEditorial,readCatalogEditorial} from './editorial';
import {isGreenCornerOffer} from "./green-corner-contract";
import {getSavedOfferCalculation} from "./saved-offer-calculation";
import {getJsonStorage,mutateDataJson,readDataJson} from "../data";
import {validateCustomerParameters} from "./customer-parameters";
import {matchingSavedCalculation,matchingSavedEdit,getSavedOfferEditFresh,savedEditRevision,type SavedOfferCalculation,type SavedOfferEdit} from "./saved-offer-calculation";
import type {VehicleOffer} from "./types";
import type {SavedCalculationPreview} from "./saved-calculation-preview";
import {DetailReadCache} from "./detail-read-cache";

export const SAVED_PREVIEW_PATH="offer-calculation-previews/current.json";
type Entry={market:string;sourceId:string;sourceOfferId:string;identity:string;savedAt:string;preview:SavedCalculationPreview};
type EditBarrier={identity:string;revision:number;version:string};
type Index={version:1;entries:Record<string,Entry>;editRevisions?:Record<string,EditBarrier>};
// One compact read per rendered batch, shared across simultaneous rails. No per-card reads.
const cache=new DetailReadCache<Index>({maxEntries:1,maxBytes:8*1024*1024,ttlMs:60000,concurrency:1});
export function savedPreviewEntry(record:SavedOfferCalculation,offer:VehicleOffer):Entry|null {
 if(record.draft.deliveryCity || !matchingSavedCalculation(record,offer) || !Number.isFinite(record.calculation.totalRub))return null;
 try {
  const parameters=validateCustomerParameters(record.draft);
  return {market:offer.market,sourceId:offer.sourceId,sourceOfferId:offer.sourceOfferId,identity:record.identity,savedAt:record.savedAt,
   preview:{power30Precedent:record.calculation.power30Precedent,depositCostIncluded:record.calculation.breakdown?.some(line=>line.id==="contract-services"),version:record.version,totalRub:record.calculation.totalRub!,parameters,
    deliveryPricingBasis:record.calculation.deliveryPricingBasis,currencyRate:record.calculation.currencyRate,utilizationPowerKw:record.calculation.customs?.utilizationPowerKw,deliveryCity:record.draft.deliveryCity||""}};
 } catch {return null;}
}
export async function rebuildSavedPreviewIndex():Promise<Index> {
 const storage=getJsonStorage();
 if(!storage.listObjects)throw Error("saved_preview_listing_unavailable");
 const files=(await storage.listObjects("offer-calculations")).filter(x=>/^offer-calculations\/[a-f0-9]{64}\.json$/.test(x.key));
 const entries:Record<string,Entry>={};
 const {getOfferFromCurrentShard}=await import("./storage");
 const green=files.length?await storage.readJson<{items:VehicleOffer[]}>("catalog/green-corner/current.json",{items:[]}):{items:[]};
 let cursor=0;
 await Promise.all(Array.from({length:Math.min(4,files.length)},async()=>{
  while(cursor<files.length){
   const file=files[cursor++];
   const record=await storage.readJson<SavedOfferCalculation|null>(file.key,null);
   if(!record?.offerId)continue;
   const offer=/^green-\d+$/.test(record.offerId)?green.items.find(o=>o.id===record.offerId):await getOfferFromCurrentShard(record.offerId);
   const publicRecord=offer?await getSavedOfferCalculation(offer):null;
   const entry=offer && publicRecord?savedPreviewEntry(publicRecord,offer):null;
   if(entry)entries[record.offerId]=entry;
  }
 }));
 // A concurrent save wins over older records seen during the one-time migration.
 return mutateDataJson<Index>(SAVED_PREVIEW_PATH,{version:1,entries:{}},current=>{
  const merged={...entries,...current.entries};
  for(const [id,entry]of Object.entries(merged)){const barrier=current.editRevisions?.[id];if(barrier&&(barrier.identity!==entry.identity||barrier.version!==entry.preview.version))delete merged[id];}
  return {version:1,entries:merged,...(current.editRevisions?{editRevisions:current.editRevisions}:{})};
 });
}
const refreshedEntries=new DetailReadCache<Entry|null>({maxEntries:512,maxBytes:4*1024*1024,ttlMs:60000,concurrency:4});
/** Internal candidate lookup only. Never use a stored amount until its saved
 * record has been matched to the already admitted, complete auction row. */
export const readCompactSavedPreviewIndex=()=>cache.get("current",()=>readDataJson<Index>(SAVED_PREVIEW_PATH,{version:1,entries:{}}));
export async function readSavedPreviewIndex(requestedIds?:string[],freshKnowledge=false) {
 const [editorial,knowledge]=await Promise.all([readCatalogEditorial(),readManagementKnowledge(freshKnowledge)]);
 const index=await readCompactSavedPreviewIndex();
 const ids=[...new Set(requestedIds||Object.keys(index.entries))].filter(id=>index.entries[id]);
 const entries:Record<string,Entry>={};
 if(ids.length){
  const {getOfferFromCurrentShard}=await import("./storage");
  const {getGreenCornerOffer}=await import("./green-corner");
  let cursor=0;
  await Promise.all(Array.from({length:Math.min(4,ids.length)},async()=>{
   while(cursor<ids.length){
    const id=ids[cursor++],original=index.entries[id];
    const entry=await refreshedEntries.get(id+':'+original.savedAt+':'+editorial.revision+':'+knowledge.revision,async()=>{
     const source=/^green-\d+$/.test(id)?await getGreenCornerOffer(id):await getOfferFromCurrentShard(id);
     if(!source)return null;
     const offer=applyCatalogEditorial(source,editorial);
     const record=await getSavedOfferCalculation(offer,undefined,knowledge);
     return record?savedPreviewEntry(record,offer):null;
    });
    if(entry)entries[id]=entry;
   }
  }));
 }
 return {...index,entries};
}
export async function publishSavedCalculationPreview(record:SavedOfferCalculation,offer:VehicleOffer) {
 const entry=savedPreviewEntry(record,offer);if(!entry)throw Error("invalid_saved_preview");
 if((await getSavedOfferEditFresh(offer))?.version!==record.version)return;
 await mutateDataJson<Index>(SAVED_PREVIEW_PATH,{version:1,entries:{}},current=>{
  const barrier=nextBarrier(current,record,offer);if(!barrier)return current;
  const prior=current.entries[offer.id];
  if(prior&&prior.identity!==record.identity)return current;
  return withBarrier(current,{...current.entries,[offer.id]:entry},offer.id,barrier);
 });
 cache.clear();
 refreshedEntries.clear();
}
function nextBarrier(current:Index,record:SavedOfferEdit,offer:VehicleOffer):EditBarrier|null{
 if(!matchingSavedEdit(record,offer)||!/^[a-f0-9-]{36}$/i.test(record.version))throw Error('saved_preview_identity');
 if(current.editRevisions!==undefined&&(!current.editRevisions||typeof current.editRevisions!=='object'||Array.isArray(current.editRevisions)))throw Error('saved_preview_revision');
 const revision=savedEditRevision(record),prior=current.editRevisions?.[offer.id];
 if(current.editRevisions&&Object.hasOwn(current.editRevisions,offer.id)){
  if(!prior||typeof prior!=='object'||!/^[a-f0-9]{64}$/.test(prior.identity)||!/^[a-f0-9-]{36}$/i.test(prior.version)||!Number.isSafeInteger(prior.revision)||prior.revision<0)throw Error('saved_preview_revision');
  // Different source identities never share or order their revision counters.
  if(prior.identity!==record.identity||prior.revision>revision||prior.revision===revision&&prior.version!==record.version)return null;
 }
 return {identity:record.identity,revision,version:record.version};
}
function withBarrier(current:Index,entries:Record<string,Entry>,id:string,barrier:EditBarrier):Index{
 const next:Index={version:1,entries,editRevisions:{...current.editRevisions,[id]:barrier}};
 if(Buffer.byteLength(JSON.stringify(next))>8*1024*1024)throw Error('saved_preview_capacity');
 return next;
}
/** One revision barrier per offer prevents a delayed older price publication
 * from reviving the quote after a newer partial save. No history list grows. */
export async function invalidateSavedCalculationPreview(record:SavedOfferEdit,offer:VehicleOffer){
 if(record.calculation!==null||!matchingSavedEdit(record,offer))throw Error('saved_preview_draft');
 if((await getSavedOfferEditFresh(offer))?.version!==record.version)return;
 await mutateDataJson<Index>(SAVED_PREVIEW_PATH,{version:1,entries:{}},current=>{
  const barrier=nextBarrier(current,record,offer);if(!barrier)return current;
  const prior=current.entries[offer.id];
  if(prior&&prior.identity!==record.identity)return current;
  const entries={...current.entries};delete entries[offer.id];return withBarrier(current,entries,offer.id,barrier);
 });
 cache.clear();refreshedEntries.clear();
}
export function attachSavedPreviewEntries<T extends Partial<VehicleOffer>>(offers:T[],index:Index):T[] {
 return offers.map(offer=>{
  const guard=(greenPreparedOfferGuard(offer)||georgiaPreparedOfferGuard(offer));if(guard){guard();return offer;}
  const entry=offer.id?index.entries[offer.id]:undefined;
  const source=offer.sourceId||(offer as any).sourceGroup;
  if(!entry || offer.market!==entry.market || source&&source!==entry.sourceId
   || offer.sourceOfferId&&offer.sourceOfferId!==entry.sourceOfferId)return offer;
  return {...offer,savedCalculationPreview:entry.preview};
 });
}
export async function attachSavedCalculationPreviews<T extends Partial<VehicleOffer>>(offers:T[]):Promise<T[]> {
 const georgiaSplit=partitionGeorgiaPreparedRows(offers);if(georgiaSplit)return georgiaSplit.merge(georgiaSplit.ordinary.length?await attachSavedCalculationPreviews(georgiaSplit.ordinary):[]);
 const split=partitionGreenPreparedRows(offers);if(split)return split.merge(split.ordinary.length?await attachSavedCalculationPreviews(split.ordinary):[]);
 if(!offers.length)return offers;
 const index=await readSavedPreviewIndex(offers.flatMap(offer=>offer.id?[offer.id]:[]));
 const attached=attachSavedPreviewEntries(offers,index);
 return Promise.all(attached.map(async offer=>{
  if(!isGreenCornerOffer(offer) || !(offer as any).savedCalculationPreview)return offer;
  const record=await getSavedOfferCalculation(offer as VehicleOffer);
  return {...offer,savedCalculationPreview:record?savedPreviewEntry(record,offer as VehicleOffer)?.preview:undefined};
 }));
}
