import {randomBytes} from 'node:crypto';
import type {AjesCountSummary} from './ajes-count-display';
type Update={summary:AjesCountSummary;navigation?:{total:number;pageCount:number;cursors:Record<string,string>}};
type Entry={expires:number;update?:Update|null};
const shared=globalThis as typeof globalThis & {__acAwdUpdatesV1?:Map<string,Entry>};
const entries=shared.__acAwdUpdatesV1??=new Map<string,Entry>();
const lifetime=30*60_000;

// The input is the public projection after page membership and epoch checks.
// No request, supplier response, raw IDs or private evidence is kept here.
export function handoffAwdUpdate(work:Promise<Update|null>,wait=350){
 const ticket=randomBytes(16).toString('hex'),now=Date.now();
 for(const [key,entry] of entries)if(entry.expires<=now)entries.delete(key);
 while(entries.size>=512)entries.delete(entries.keys().next().value!);
 const entry:Entry={expires:now+lifetime};
 entries.set(ticket,entry);
 const stream=new Promise<Update|null>(resolve=>{
  const timer=setTimeout(()=>resolve(null),wait);
  const done=(result:Update|null)=>{
   clearTimeout(timer);
   if(result){
    const {total,observedAt,stale,upperBound}=result.summary;
    const at=Date.parse(observedAt);
    if(!Number.isSafeInteger(total)||total<0||stale!==false||upperBound!==false||!Number.isFinite(at)||at>Date.now()||at+lifetime<=Date.now()){
     result=null;
    }else{
     const navigation=result.navigation;
     result={summary:{total,observedAt,stale:false,upperBound:false},...(navigation?{navigation:{
      total:navigation.total,pageCount:navigation.pageCount,cursors:{...navigation.cursors},
     }}:{})};
     // A background tab may not poll again within two minutes. Keep the
     // completed result for the remaining lifetime of its original evidence.
     // Neither delivery nor a later read extends that evidence's freshness.
     entry.expires=Math.min(entry.expires,at+lifetime);
    }
   }
   entry.update=result;
   if(!result)entries.delete(ticket);
   resolve(result);
  };
  void work.then(done,()=>done(null)).catch(()=>done(null));
 });
 return {stream,ticket};
}

export function readAwdUpdate(ticket:string){
 if(!/^[0-9a-f]{32}$/.test(ticket))return null;
 const entry=entries.get(ticket);
 if(!entry||entry.expires<=Date.now()){entries.delete(ticket);return null;}
 return entry.update;
}
