import {attachCatalogSavedPreviews} from '@/lib/catalog/catalog-saved-previews';
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readGreenCornerSelection, publicGreenOffer } from "@/lib/catalog/green-corner";
export const dynamic="force-dynamic";
export async function GET(request:Request) {
 const url=new URL(request.url);
  if(!url.searchParams.has("city")){const city=(await cookies()).get("avtocena_city")?.value;if(city)url.searchParams.set("city",city);}
 const page=Number(url.searchParams.get("page")||1);
 if(!Number.isInteger(page)||page<1||page>10000)return NextResponse.json({error:"invalid_green_page"},{status:400});
 const pageSize=Math.max(1,Math.min(48,Math.floor(Number(url.searchParams.get('pageSize'))||24)));
 let result:Awaited<ReturnType<typeof readGreenCornerSelection>>;
 try{result=await readGreenCornerSelection(Object.fromEntries(url.searchParams),false,pageSize);}
 catch{return NextResponse.json({ok:false,error:'green_catalog_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
 const items=url.searchParams.get('countOnly')==='1'?[]:await attachCatalogSavedPreviews(result.items.map(publicGreenOffer));
 return NextResponse.json({ok:true,items,total:result.total,page,pageSize,hasMore:page*pageSize<result.total,...('preparedGreen' in result?{generationId:result.preparedGreen.generationId,preparedGreen:result.preparedGreen}:{})},{headers:{"Cache-Control":"private, no-store",...('preparedGreen' in result?{
  'x-avtocena-green-generation':result.preparedGreen.generationId,'x-avtocena-green-manifest':result.preparedGreen.manifestSha256}: {})}});
}
