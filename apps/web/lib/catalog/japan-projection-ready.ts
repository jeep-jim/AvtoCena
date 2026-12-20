// A LIST may already be preparing the same projection when a derived-only
// COUNT restores an empty cache. Share a completion signal across Next bundles.
// Never forward a result: the reader still verifies the current proof itself.
type Signal={until:number;listeners:Set<()=>void>};
const host=globalThis as typeof globalThis&{__acJapanProjectionSignalsV1?:Map<string,Signal>};
const signals=host.__acJapanProjectionSignalsV1??=new Map<string,Signal>();
const valid=(s:string)=>/^[0-9a-f]{64}$/.test(s);
const waitMs=1200;

export function trackJapanProjection(epoch:string,hash:string,work:Promise<unknown>){
 if(!valid(epoch)||!valid(hash))return;
 const key=epoch+hash,now=Date.now();
 for(const [id,signal] of signals)if(signal.until<=now)signals.delete(id);
 // Notification bookkeeping alone is optional. Never evict a live waiter,
 // start a computation, or change the underlying concurrency policy.
 if(!signals.has(key)&&signals.size>=32)return;
 const entry:Signal={until:now+waitMs,listeners:signals.get(key)?.listeners??new Set()};
 signals.set(key,entry);
 const finish=()=>{
  if(signals.get(key)!==entry)return;
  signals.delete(key);
  for(const notify of entry.listeners)notify();
 };
 void work.then(finish,finish);
}

export function waitForJapanProjection(epoch:string,hash:string,started:number):Promise<void>|undefined{
 if(!valid(epoch)||!valid(hash))return;
 const entry=signals.get(epoch+hash);
 if(!entry)return;
 const now=Date.now(),remaining=Math.min(entry.until-now,waitMs-(now-started));
 if(!(remaining>0&&remaining<=waitMs))return;
 return new Promise<void>(resolve=>{
  const finish=()=>{
   clearTimeout(timer);
   entry.listeners.delete(finish);
   resolve();
  };
  const timer=setTimeout(finish,remaining);
  entry.listeners.add(finish);
 });
}
