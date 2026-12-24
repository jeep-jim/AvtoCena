import {availableShowcase} from "@/lib/dealers/program-store";
import {readDealers,readShowcase} from "@/lib/dealers/showcase-store";
import {publicDealerText} from "@/lib/dealers/public-profile";

export const dynamic = "force-dynamic";
export async function GET() {
  const dealers = (await readDealers()).filter(d=>d.status==="verified");
  const items = [];
  for(let i=0;i<dealers.length;i+=8){
    const batch = await Promise.all(dealers.slice(i,i+8).map(async d=>{
    const profile = await readShowcase(d.id);
    if (!profile || !profile.profileEnabled || !(await availableShowcase(profile)).profileEnabled) return null;
    return {id:d.id as string,name:publicDealerText(profile.name || d.name)};
  }));
    items.push(...batch.filter(Boolean));
  }
  return Response.json({items}, {headers:{"Cache-Control":"no-store"}});
}
