import {readPreparedEditorialIndex,matchingDetailEditorial,editorialCalculationOffer} from '@/lib/catalog/prepared-editorial-detail';
import {retiredAjesOffer} from '@/lib/catalog/ajes-access-policy';
import {readOfferDetailForPage} from '@/lib/catalog/offer-page-data';
import { protectedPhotoUrl } from "@/lib/catalog/photo-proxy-policy";
import { rankedCatalogImageUrls, catalogAuctionSheetUrls } from "@/lib/catalog/image-quality";
export const dynamic='force-dynamic';
export async function GET(req:Request){
 const id=new URL(req.url).searchParams.get('id')||'';
 const empty=()=>Response.json([],{headers:{'Cache-Control':'no-store'}});
 if(!/^[a-zA-Z0-9_.:-]{1,200}$/.test(id))return empty();
 const detail=await readOfferDetailForPage(id,true,{market:undefined,city:undefined,preparedCut:undefined});
 if(detail.unavailable||detail.withdrawn||!detail.offer)return empty();
 let o=detail.offer;
 if(retiredAjesOffer(o.id,o.sourceId)||o.id!==id)return empty();
 const edit=matchingDetailEditorial(o,await readPreparedEditorialIndex());
 if(edit&&edit.status!=='visible')return empty();
 if(!detail.prepared){
  const explicit=await editorialCalculationOffer(o);
  if(explicit.sourceResetPending)return empty();
  if(explicit.offer)o=explicit.offer;
 }
 return Response.json(rankedCatalogImageUrls(o).slice(0,30).map(url=>protectedPhotoUrl(url,o.market)).filter(Boolean),{headers:{'Cache-Control':'private, max-age=60'}});
}