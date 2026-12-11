import {georgiaLocalRuntimeConfigured,readLocalGeorgiaOffer,withPinnedGeorgiaGeneration} from '../../../../lib/catalog/georgia-local-reader';
import {greenLocalRuntimeConfigured,readLocalGreenOffer,withPinnedGreenGeneration} from '../../../../lib/catalog/green-local-reader';
import {readManagementKnowledge} from '../../../../lib/catalog/management-knowledge';
import {attachManagementPreviews} from '../../../../lib/catalog/management-previews';
import {NextResponse} from "next/server";
import {getGreenCornerOffer} from "../../../../lib/catalog/green-corner";
import {getSavedOfferCalculation} from "../../../../lib/catalog/saved-offer-calculation";
import {savedPreviewEntry,readSavedPreviewIndex} from "../../../../lib/catalog/saved-calculation-previews";
export const dynamic="force-dynamic";
export async function GET(request:Request) {
 const params=new URL(request.url).searchParams;
 const ids=params.get("ids")||"";
 const keys=[...new Set(ids.split(",").filter(Boolean))];
 if(ids.length>6000||keys.length>50||keys.some(id=>!/^[a-zA-Z0-9_-]{1,120}$/.test(id)))return NextResponse.json({error:"invalid_ids"},{status:400});
 if(params.get('mode')==='catalog'){
  const {catalogSavedPreviewResponse}=await import('../../../../lib/catalog/catalog-saved-previews');
  return catalogSavedPreviewResponse(keys,params.get('market')||'',params.get('preparedCut')||'');
 }
 const greenKeys=greenLocalRuntimeConfigured()?keys.filter(id=>/^green-\d+$/.test(id)):[];
 let legacyKeys=keys.filter(id=>!greenKeys.includes(id));
 const frozen=new Map<string,any>();
 if(greenKeys.length)try{await withPinnedGreenGeneration(async()=>{for(const id of greenKeys){const saved=await readLocalGreenOffer(id);const offer=saved?.offer;frozen.set(id,offer?.savedCalculationPreview?{market:'japan',sourceGroup:'akebono_green_japan_open',preview:offer.savedCalculationPreview}:null);}});}catch{return NextResponse.json({error:'green_previews_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
 const requestedMarket=params.get('market'),requestedCut=params.get('preparedCut');
 const ownGeorgiaScope=requestedMarket==='georgia'||Boolean(requestedCut?.startsWith('gen_georgia_'));
 const probeGeorgia=ownGeorgiaScope||(!requestedMarket&&!requestedCut);
 const georgiaKeys=georgiaLocalRuntimeConfigured()&&probeGeorgia?legacyKeys.filter(id=>/^[a-f0-9]{24}$/.test(id)):[];
 if(georgiaKeys.length)try{await withPinnedGeorgiaGeneration(async()=>{for(const id of georgiaKeys){const saved=await readLocalGeorgiaOffer(id,params.get('city')||undefined);const offer=saved?.offer;if(offer||ownGeorgiaScope)frozen.set(id,offer?.savedCalculationPreview?{market:'georgia',sourceGroup:offer.sourceId,preview:offer.savedCalculationPreview}:null);}},ownGeorgiaScope?requestedCut:undefined);}catch{for(const id of georgiaKeys)frozen.delete(id);if(ownGeorgiaScope)return NextResponse.json({error:'georgia_previews_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
 legacyKeys=legacyKeys.filter(id=>!frozen.has(id));
 const index=legacyKeys.length?await readSavedPreviewIndex(legacyKeys,true):null;
 const knowledge=legacyKeys.length?await readManagementKnowledge().catch(()=>null):null;
 const learned=new Map<string,any>();
 if(knowledge&&Object.keys(knowledge.models).length){
  const {getOfferForPage}=await import('../../../../lib/catalog/offer-page-data');
  let cursor=0;
  await Promise.all(Array.from({length:Math.min(4,legacyKeys.length)},async()=>{while(cursor<legacyKeys.length){const id=legacyKeys[cursor++];if(index?.entries[id])continue;try{const offer=await getOfferForPage(id);if(!offer)continue;const [enriched]=await attachManagementPreviews([offer],null);const preview=(enriched as any).savedCalculationPreview;if(preview)learned.set(id,{market:offer.market,sourceGroup:offer.sourceId,preview});}catch{}}}));
 }
 const previews=Object.fromEntries(await Promise.all(keys.map(async id=>{
  if(frozen.has(id))return [id,frozen.get(id)];
  let e=index?.entries[id];
  if(georgiaLocalRuntimeConfigured()&&e?.market==='georgia')return [id,null];
  if(e && /^green-\d+$/.test(id)){
   const offer=await getGreenCornerOffer(id);
   const saved=offer?await getSavedOfferCalculation(offer):null;
   e=offer&&saved?savedPreviewEntry(saved,offer)||undefined:undefined;
  }
  return [id,e?{market:e.market,sourceGroup:e.sourceId,preview:e.preview}:learned.get(id)||null];
 })));
 return NextResponse.json({previews},{headers:{"Cache-Control":"no-store"}});
}
