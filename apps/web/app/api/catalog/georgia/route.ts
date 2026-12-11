import {attachCatalogSavedPreviews} from '@/lib/catalog/catalog-saved-previews';
import {NextResponse} from 'next/server';
import {searchLocalGeorgia} from '@/lib/catalog/georgia-local-reader';
import {publicOffer} from '@/lib/catalog/storage';
export const dynamic='force-dynamic';
export const revalidate=0;
export async function GET(request:Request){
 const params=new URL(request.url).searchParams,page=Number(params.get('page')||1);
 if(!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(page*48)||params.get('stock')||params.get('source')
   ||params.has('market')&&params.get('market')!=='georgia')return NextResponse.json({ok:false,reason:'invalid_georgia_query'},{status:400,headers:{'Cache-Control':'no-store'}});
 try{
  const result=await searchLocalGeorgia({...Object.fromEntries(params),market:'georgia'},
   {countOnly:params.get('countOnly')==='1',includeFacets:params.get('includeFacets')==='1',includeRates:params.get('includeRates')==='1',clampPage:false});
  if(!result)return NextResponse.json({ok:false,reason:'prepared_georgia_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});
  return NextResponse.json({ok:true,...result,items:await attachCatalogSavedPreviews(result.items.map(publicOffer))},
   {headers:{'Cache-Control':'private, no-store','x-avtocena-georgia-generation':result.preparedGeorgia.generationId,'x-avtocena-georgia-manifest':result.preparedGeorgia.manifestSha256}});
 }catch(error){
  const changed=error instanceof Error&&error.message==='georgia_local_cut_changed';
  return NextResponse.json({ok:false,reason:changed?'prepared_georgia_cut_changed':'prepared_georgia_unavailable'},
   {status:changed?409:503,headers:{'Cache-Control':'no-store'}});
 }
}
