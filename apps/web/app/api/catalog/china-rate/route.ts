import {vtbOnline} from '../../../../lib/catalog/china-vtb-online';
export const dynamic='force-dynamic';
export async function GET(){
  const quote=await vtbOnline();
  if(!quote)return Response.json(null,{status:503});
  const {effectiveRate,rateDate,rateSource,previousEffectiveRate,previousRateDate}=quote;
  return Response.json({currency:'CNY',effectiveRate,rateDate,rateSource,previousEffectiveRate,previousRateDate},
    {headers:{'Cache-Control':'private, max-age=60'}});
}
