import {europeLocalRuntimeConfigured,localEuropeFacets} from '@/lib/catalog/europe-local-reader';
import {georgiaLocalRuntimeConfigured,localGeorgiaFacets} from '@/lib/catalog/georgia-local-reader';
import {greenLocalRuntimeConfigured,localGreenFacets} from '@/lib/catalog/green-local-reader';
import {uaeLocalRuntimeConfigured,localUaeFacets} from '@/lib/catalog/uae-local-reader';
import {koreaLocalRuntimeConfigured,localKoreaFacets} from '@/lib/catalog/korea-local-reader';
import {selectedCatalogMarkets} from "@/lib/catalog/market-selection";
import {NextResponse} from 'next/server';
import {headers} from 'next/headers';
import {PUBLIC_CATALOG_MARKETS} from '@/lib/catalog/runtime-config';
import {usesAjesMarket} from '@/lib/catalog/ajes-market-selection';
import {ajesClient} from '@/lib/catalog/ajes-runtime';
import {readAjesColorDirectory} from '@/lib/catalog/ajes-client';
import {readGreenCorner} from '@/lib/catalog/green-corner';
import {localCatalogColors,colorName} from '@/lib/catalog/catalog-color-index';
import {chinaLocalRuntimeConfigured,localChinaFacets} from '@/lib/catalog/china-local-reader';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const p=new URL(request.url).searchParams,market=p.get('market')||'',green=p.get('stock')==='green';
 const requested=selectedCatalogMarkets(market);
 const selected=PUBLIC_CATALOG_MARKETS.filter(m=>!market||market==='any'||requested.includes(m));
 if(!selected.length&&!requested.includes('green'))return NextResponse.json({ok:false},{status:400});
 const ip=(await headers()).get('x-real-ip')||'';let partial=false;
 const parts=await Promise.all(selected.map(async m=>{
  try{
   if(m==='georgia'&&georgiaLocalRuntimeConfigured())return (await localGeorgiaFacets({...Object.fromEntries(p),market:'georgia'}))!.colors;
   if(m==='europe'&&europeLocalRuntimeConfigured())return (await localEuropeFacets())!.colors;
   if(m==='uae'&&uaeLocalRuntimeConfigured())return (await localUaeFacets())!.colors;
   if(m==='korea'&&koreaLocalRuntimeConfigured())return (await localKoreaFacets())!.colors;
   if(m==='china'&&chinaLocalRuntimeConfigured())return (await localChinaFacets())!.colors;
   if(green&&m==='japan')return greenLocalRuntimeConfigured()?(await localGreenFacets())!.colors:(await readGreenCorner()).items.map(row=>colorName(row.color)).filter(Boolean);
   if(await usesAjesMarket(m)){const result=await readAjesColorDirectory(ajesClient,{table:m==='japan'?'stats':m},ip);partial ||= result.stale;return result.colors.map(colorName);}
   return await localCatalogColors([m]);
  }catch{partial=true;return [];}
 }));
 if(!market||requested.includes('green')){try{parts.push(greenLocalRuntimeConfigured()?(await localGreenFacets())!.colors:(await readGreenCorner()).items.map(row=>colorName(row.color)).filter(Boolean));}catch{partial=true;}}
 return NextResponse.json({ok:true,colors:[...new Set(parts.flat())].filter(color=>color&&!/^[-–—\s]+$/.test(color)).sort((a,b)=>a.localeCompare(b,'ru')),partial},{headers:{'Cache-Control':'private, max-age=30'}});
}
