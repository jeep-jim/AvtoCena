import {readOfferDetailForPage} from '@/lib/catalog/offer-page-data';
import {offerPath} from '@/lib/catalog/offer-url';
export const dynamic='force-dynamic';
// Resolve legacy URLs before React starts streaming, so crawlers receive a real
// HTTP 308 rather than a redirect embedded in a streamed 200 response.
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 const {offer}=await readOfferDetailForPage(id);
 if(!offer)return new Response(null,{status:307,headers:{location:`/cars/offer/avtomobil--${encodeURIComponent(id)}`+new URL(request.url).search,'cache-control':'no-store','x-robots-tag':'noindex'}});
 const headers=new Headers({location:offerPath(offer)+new URL(request.url).search,'cache-control':'no-store'});
 if(/^ajes-stats-[A-Za-z0-9_-]{1,64}$/.test(id)&&offer.id===id){
  // Observation only. A redirect never proves that the storage write completed.
  const age=Date.now()-Date.parse(String(offer.firstSeenAt));
  if(Number.isFinite(age)&&age>=0)headers.set('x-avtocena-detail-age',age<30*60000?'recent':'retained');
 }
 return new Response(null,{status:308,headers});
}
