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

const key='markets/rates/vtb-online-cny.json';
type History={version:1; quotes:Quote[]};
const empty:History={version:1,quotes:[]};
type Store={
 read:()=>Promise<History>;
 update:(merge:(old:History)=>History)=>Promise<History>;
};
const storage:Store={
 async read(){return (await import('../data')).readDataJson(key,empty)},
 async update(merge){return (await import('../data')).mutateDataJson(key,empty,merge)}
};
function latest(history:History){
 if(history.version!==1||!Array.isArray(history.quotes))throw Error('vtb_history_invalid');
 const q=history.quotes[0];
 if(q&&!(q.rateSource==='vtb_online'&&q.provider===endpoint&&Number.isFinite(q.effectiveRate)&&q.effectiveRate>0
   &&Date.parse(q.rateDate)<=Date.parse(q.collected)&&Date.parse(q.collected)<=Date.now()+5*minute))
   throw Error('vtb_history_invalid');
 return q;
}
function mergeQuote(history:History,q:Quote):History{
 const last=latest(history);
 if(!last)return {version:1,quotes:[q]};
 if(Date.parse(q.rateDate)<Date.parse(last.rateDate)||Date.parse(q.collected)<Date.parse(last.collected))return history;
 const same=last.effectiveRate===q.effectiveRate;
 const next={...q,previousEffectiveRate:same?last.previousEffectiveRate:last.effectiveRate,
   previousRateDate:same?last.previousRateDate:last.rateDate};
 return {version:1,quotes:[next,...history.quotes.slice(same?1:0, same?512:511)]};
}
function fresh(q:Quote|undefined){
 return q&&Date.now()-Date.parse(q.collected)<720*minute&&Date.now()-Date.parse(q.rateDate)<4320*minute?q:undefined;
}
export function createVtbReader(store?:Store){
 let history=empty,next=0,pending:Promise<Quote|undefined>|undefined;
 return async function read():Promise<Quote|undefined>{
  if(Date.now()<next)return fresh(latest(history));
  if(!pending)pending=(async()=>{
   if(store&&!history.quotes.length){
    try{const saved=await store.read();latest(saved);history=saved}
    catch{console.warn('china_vtb_history_read_unavailable')}
   }
   try{
    const r=await fetch(endpoint,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw Error('china_vtb_response');
    const quote=readVtbOnline(await r.json());
    const old=latest(history);
    if(old&&Date.parse(old.rateDate)>Date.parse(quote.rateDate))throw Error('china_vtb_regression');
    const local=mergeQuote(history,quote);
    if(store){
     try{
      const saved=await store.update(existing=>mergeQuote(existing,quote));
      latest(saved);history=saved;
     }catch{
      console.warn('china_vtb_history_write_unavailable');
      history=local;next=Date.now()+5*minute;return fresh(latest(history));
     }
    }else history=local;
    next=Date.now()+30*minute;
   }catch{next=Date.now()+5*minute}
   return fresh(latest(history));
  })().finally(()=>{pending=undefined});
  return pending;
 };
}
export const vtbOnline=createVtbReader(process.env.JSON_STORAGE_DRIVER==='object'?storage:undefined);
