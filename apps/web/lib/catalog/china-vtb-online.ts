const endpoint = "https://pervyschet.ru/kurs/banki.json";
const minute = 60000;
export type Quote = {previousEffectiveRate?:number; previousRateDate?:string; effectiveRate:number; rateDate:string; collected:string; rateSource:"vtb_online"; provider:string};

export function readVtbOnline(payload:any, now=Date.now()):Quote {
  const banks=payload?.banks?.filter((bank:any)=>bank?.id==="vtb");
  const online=banks?.length===1 ? banks[0]?.kinds?.online : null;
  const rate=online?.rates?.CNY;
  const collected=Date.parse(payload?.collected), at=Date.parse(online?.at);
  if(online?.label!=="В ВТБ Онлайн, без подписок" || !Number.isFinite(rate?.sell) ||
     !Number.isFinite(rate?.buy) || rate.buy<=0 || rate.sell<rate.buy ||
     !(at<=collected && collected<=now+5*minute && now-collected<12*60*minute && now-at<72*60*minute))
    throw Error("china_vtb_invalid_quote");
  return Object.freeze({effectiveRate:rate.sell,rateDate:online.at,collected:payload.collected,rateSource:"vtb_online",provider:endpoint} as const);
}

let current:Quote|undefined, next=0, pending:Promise<Quote|undefined>|undefined;
export async function vtbOnline(){
  const now=Date.now();
  if(current && (now-Date.parse(current.collected)>=720*minute || now-Date.parse(current.rateDate)>=4320*minute)) {
    current=undefined;
    next=0;
  }
  if(now<next) return current;
  if(!pending) pending=(async()=>{
    try{
      const r=await fetch(endpoint,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
      if(!r.ok) throw Error("china_vtb_response");
      const quote=readVtbOnline(await r.json());
      if(current && Date.parse(current.rateDate)>Date.parse(quote.rateDate)) throw Error("china_vtb_regression");
      current=!current ? quote : current.effectiveRate===quote.effectiveRate
        ? Object.freeze({...quote,previousEffectiveRate:current.previousEffectiveRate,previousRateDate:current.previousRateDate})
        : Object.freeze({...quote,previousEffectiveRate:current.effectiveRate,previousRateDate:current.rateDate});
      next=Date.now()+30*minute;
    }catch{
      next=Date.now()+5*minute;
      if(current && (Date.now()-Date.parse(current.collected)>=12*60*minute || Date.now()-Date.parse(current.rateDate)>=72*60*minute)) current=undefined;
    }
    return current;
  })().finally(()=>{pending=undefined});
  return pending;
}
