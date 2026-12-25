import {normalizeCitySearch as key,searchRussianCities} from '@/lib/location/cities';
function resolveCity(name:string){
 const values=searchRussianCities(name,100);
 return values.find(c=>key(c.value)===key(name))||values.find(c=>key(c.city)===key(name));
}
function km(a:{lat:number;lon:number},b:{lat:number;lon:number}){
 const rad=Math.PI/180;
 const h=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2;
 return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
}
import {availableShowcase} from "@/lib/dealers/program-store";
import {readDealers,readShowcase} from "@/lib/dealers/showcase-store";
import {publicDealerText} from "@/lib/dealers/public-profile";

export const dynamic = "force-dynamic";
export async function GET(req:Request) {
  const city=new URL(req.url).searchParams.get('city')?.trim()||'';
  const origin=city&&city.length<=120?resolveCity(city):undefined;
  const response=(items:unknown[],valid=true)=>Response.json({items,valid},{headers:{'Cache-Control':'no-store'}});
  if(!origin)return response([],false);
  const dealers = (await readDealers()).filter(d=>d.status==="verified");
  const items = [];
  for(let i=0;i<dealers.length;i+=8){
    const batch = await Promise.all(dealers.slice(i,i+8).map(async d=>{
    const profile = await readShowcase(d.id);
    if (!profile || !profile.profileEnabled || !(await availableShowcase(profile)).profileEnabled) return null;
    const offices=profile.offices.flatMap(o=>{
      const city=publicDealerText(o.city||'').trim();
      if(!city)return [];
      const town=resolveCity(city);
      const local=key(city)===key(origin.value)||key(city)===key(origin.city);
      const point=typeof o.lat==='number'&&typeof o.lon==='number'&&o.lat>0&&o.lat<=90&&Math.abs(o.lon)<=180?{lat:o.lat,lon:o.lon}:town;
      if(!local&&!point)return [];
      return [{city,local,distance:local?0:km(origin,point!)}];
    }).sort((a,b)=>Number(b.local)-Number(a.local)||a.distance-b.distance);
    const office=offices[0];
    if(!office)return null;
    return {id:d.id as string,name:publicDealerText(profile.name || d.name),logo:profile.logoLight||profile.logoDark||profile.headerIcon||'',...office};
  }));
    items.push(...batch.filter(Boolean));
  }
  const ranked=items.filter((x):x is NonNullable<typeof x>=>!!x).sort((a,b)=>a.distance-b.distance||a.name.localeCompare(b.name,'ru'));
  return response(ranked.filter(x=>!ranked[0]?.local||x.local).map(x=>({...x,distance:Math.round(x.distance)})));
}
