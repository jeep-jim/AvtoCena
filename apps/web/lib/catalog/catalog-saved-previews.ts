import {cache} from 'react';
import {readDataJson} from '../data';
import {withCatalogEditorialSnapshot} from './editorial';
import {readPreparedEditorialDetail,readPreparedEditorialIndex} from './prepared-editorial-detail';
import {getPreparedSavedCalculation,readSavedRecord} from './prepared-saved-calculation';
import {getPreparedManagementCalculation,readPreparedManagementKnowledge} from './prepared-management-calculation';
import type {ManagementKnowledge} from './management-knowledge';
import {SAVED_PREVIEW_PATH,savedPreviewEntry,type readSavedPreviewIndex} from './saved-calculation-previews';
import type {SavedCalculationPreview} from './saved-calculation-preview';
import type {VehicleOffer} from './types';
import {readLocalChinaOffer} from './china-local-reader';
import {readLocalKoreaOffer} from './korea-local-reader';
import {readLocalUaeOffer} from './uae-local-reader';
import {readLocalEuropeOffer} from './europe-local-reader';
import {readLocalGeorgiaOffer} from './georgia-local-reader';
import {readLocalGreenOffer} from './green-local-reader';

const readers={china:readLocalChinaOffer,korea:readLocalKoreaOffer,uae:readLocalUaeOffer,
 europe:readLocalEuropeOffer,georgia:readLocalGeorgiaOffer,green:readLocalGreenOffer};
type Lane=keyof typeof readers;
type Scope={id:string;market:string;sourceGroup:Lane;preparedCut:string};
type Entry=Omit<Scope,'id'>&{preview:SavedCalculationPreview};
type Index=Awaited<ReturnType<typeof readSavedPreviewIndex>>;
type Card={id?:string;market?:string;sourceId?:string;sourceOfferId?:string};
const key=({id,preparedCut}:Scope)=>preparedCut+':'+id;
const laneFor=(market:string)=>market==='japan'?'green':market;
function selection(card:Card,lane:string) {
 return (card as any)['prepared'+lane[0]?.toUpperCase()+lane.slice(1)+'Selection'];
}
export function catalogPreviewScope(id:string,market:string,preparedCut:string):Scope|null {
 const lane=laneFor(market);
 if(market==='green'||!Object.hasOwn(readers,lane)||preparedCut.length>80||
  !(lane==='green'?/^green-\d+$/:/^[a-f0-9]{24}$/).test(id)||
  !new RegExp('^gen_'+lane+'_[1-9]\\d*_[1-9]\\d*$').test(preparedCut))return null;
 return {id,market,sourceGroup:lane as Lane,preparedCut};
}

// Fresh once per rendered batch. The index only locates public edits. It is
// not an authority for the price, membership of a generation or the source.
async function loadIndex(){
 const index=await readDataJson<Index>(SAVED_PREVIEW_PATH,{version:1,entries:{}});
 if(index?.version!==1||!index.entries||typeof index.entries!=='object'||Array.isArray(index.entries)||
  Buffer.byteLength(JSON.stringify(index))>8*1024*1024)throw Error('catalog_preview_index');
 return index;
}
const readIndex=typeof cache==='function'?cache(loadIndex):loadIndex;

function publicPreview(preview:SavedCalculationPreview):SavedCalculationPreview {
 const {deliveryPricingBasis:basis,currencyRate:rate,power30Precedent:power}=preview;
 // Avoid spreading stored nested objects. Never serialize the complete edit,
 // its author, notes, source identifiers, ledger lines or an archived scenario.
 return {catalogSaved:true,...(preview.managementLearned?{managementLearned:true}:{}),version:preview.version,totalRub:preview.totalRub,deliveryCity:'',
  parameters:preview.parameters,depositCostIncluded:preview.depositCostIncluded,
  utilizationPowerKw:typeof preview.utilizationPowerKw==='number'?preview.utilizationPowerKw:undefined,
  deliveryPricingBasis:basis&&{subtotalRub:basis.subtotalRub,deliveryRub:basis.deliveryRub,percents:basis.percents},
  currencyRate:{currency:rate.currency,sourcePrice:rate.sourcePrice,effectiveRate:rate.effectiveRate,
   rateDate:typeof rate.rateDate==='string'?rate.rateDate:undefined,rateSource:typeof rate.rateSource==='string'?rate.rateSource:undefined},
  power30Precedent:power&&typeof power.kw==='number'&&typeof power.method==='string'
   ?{kw:power.kw,method:power.method,certified:false,requiresConfirmation:true}:undefined};
}

async function resolvePreview(scope:Scope,index:Index,snapshot:Awaited<ReturnType<typeof readPreparedEditorialIndex>>,knowledge:ManagementKnowledge):Promise<Entry|null>{
 const {id,market,sourceGroup,preparedCut}=scope;
 const record=await readSavedRecord(id);
 const hint=index.entries[id],barrier=index.editRevisions?.[id];
 if(barrier&&(!record||record.identity!==barrier.identity||record.version!==barrier.version||(record.editRevision??0)!==barrier.revision))return null;
 if(hint&&(!record||record.identity!==hint.identity||record.version!==hint.preview?.version))return null;
 // No generic offer lookup here: it may consult a supplier, a different
 // market or an unrelated current generation. Use the exact card's cut.
 const local=await readers[sourceGroup](id,'',preparedCut);
 const source:VehicleOffer|undefined=local?.offer;
 if(!source||source.market!==market||source.id!==id||selection(source,sourceGroup)?.generationId!==preparedCut||
   hint&&(hint.sourceId!==source.sourceId||hint.sourceOfferId!==source.sourceOfferId))return null;
 const view=await readPreparedEditorialDetail(source,snapshot);
 if(!view||view.hidden||view.sourceResetPending)return null;
 if(!record){
  if(view.quoteInvalidated)return null;
  const learned=await getPreparedManagementCalculation(source,view.offer,'',knowledge);
  local?.assertCurrent();
  return learned?{market,sourceGroup,preparedCut,preview:publicPreview(learned.preview)}:null;
 }
 // Any explicit edit, including a partial draft, remains authoritative over
 // model defaults. A stale saved ledger must not revive a learned quote.
 if(!record.calculation||record.offerId!==id)return null;
 const saved=await getPreparedSavedCalculation(view.offer,'',true,record);
 local?.assertCurrent();
 if(!saved?.calculation)return null;
 const entry=savedPreviewEntry({...saved,calculation:saved.calculation},view.offer);
 return entry?{market,sourceGroup,preparedCut,preview:publicPreview(entry.preview)}:null;
}

async function readBatch(scopes:Scope[],sellerKeys?:Set<string>){
 const result=new Map<string,Entry|null>();
 if(!scopes.length)return result;
 const [index,knowledge]=await Promise.all([readIndex(),readPreparedManagementKnowledge()]);
 const hasKnowledge=Object.keys(knowledge.models).length>0;
 const pending=scopes.filter(scope=>{
  const hint=index.entries[scope.id];
  if((hint?hint.market===scope.market:Object.hasOwn(index.editRevisions||{},scope.id))||hasKnowledge||!sellerKeys||sellerKeys.has(key(scope)))return true;
  result.set(key(scope),null);return false;
 });
 if(!pending.length)return result;
 const snapshot=await readPreparedEditorialIndex();
 let cursor=0;
 await withCatalogEditorialSnapshot(snapshot,()=>Promise.all(Array.from({length:Math.min(4,pending.length)},async()=>{
  while(cursor<pending.length){
   const scope=pending[cursor++];
   try{result.set(key(scope),await resolvePreview(scope,index,snapshot,knowledge));}
   catch{/* Omit only this key on transient errors; keep the last price on refresh. */}
  }
 })));
 return result;
}

/** Presentation boundary, after admission, pagination and DTO projection.
 * Keep the audited generation and its own fallback preview unchanged. */
export async function attachCatalogSavedPreviews<T extends Card>(items:T[]):Promise<T[]>{
 const selections=items.map(item=>{
  if(!item?.id||!item.market)return null;
  const marker=selection(item,laneFor(item.market));
  return marker?.version===1&&typeof marker.generationId==='string'?catalogPreviewScope(item.id,item.market,marker.generationId):null;
 });
 const unique=new Map<string,Scope>();
 for(const scope of selections)if(scope&&unique.size<96)unique.set(key(scope),scope);
 if(!unique.size)return items;
 try{
  const sellerKeys=new Set<string>();
  selections.forEach((scope,i)=>{
   const card=items[i] as Partial<VehicleOffer>;
   if(scope&&!(Number(card.totalRub)>0)&&(card.catalogPricingMode==='seller'||card.calculationStatus==='needs_data'))sellerKeys.add(key(scope));
  });
  const rows=await readBatch([...unique.values()],sellerKeys);
  return items.map((item,i)=>{
   const scope=selections[i],entry=scope&&rows.get(key(scope));
   if(!scope)return item;
   if(entry===undefined)return {...item,catalogSavedPreviewPending:true};
   return {...item,catalogSavedPreview:entry?.preview??null};
  });
 }catch{return items.map((item,i)=>selections[i]?{...item,catalogSavedPreviewPending:true}:item);}
}

export async function attachCatalogPreviewGroups<T extends Card>(groups:T[][]){
 const cards=groups.flat(),result=await attachCatalogSavedPreviews(cards);
 if(result===cards)return groups;
 let offset=0;
 return groups.map(group=>{
  const start=offset;offset+=group.length;
  return result.slice(start,offset);
 });
}

export async function catalogSavedPreviewResponse(keys:string[],market:string,preparedCut:string){
 const headers={'Cache-Control':'private, no-store'};
 const scopes=keys.map(id=>catalogPreviewScope(id,market,preparedCut));
 if(!keys.length||keys.length>50||scopes.some(scope=>!scope))return Response.json({error:'invalid_preview_scope'},{status:400,headers});
 try{
  const valid=scopes as Scope[],rows=await readBatch(valid);
  const previews=Object.fromEntries(valid.filter(scope=>rows.has(key(scope))).map(scope=>[scope.id,rows.get(key(scope))]));
  return Response.json({previews},{headers});
 }catch{return Response.json({error:'catalog_previews_unavailable'},{status:503,headers});}
}
