type Outcome='attempted'|'deferred'|'stopped';
type Entry={epoch:string;observed:number;due:number;failures:number;deferrals:number;run:()=>Promise<Outcome>};
const windowMs=30*60_000,renewAfterMs=15*60_000,retryAfterMs=5*60_000;

/** Refresh only previously completed observations, using their original scope
 * and visitor. One timer and one automatic pass serve the bounded ready cache.
 * A timer never renews evidence: only a newly admitted observation can rearm it.
 */
export function createJapanAwdRenewal(d:{now?:()=>number;timer?:(run:()=>void,delay:number)=>()=>void}={}){
 const now=d.now??Date.now;
 const timer=d.timer??((run:()=>void,delay:number)=>{const handle=setTimeout(run,delay);handle.unref?.();return()=>clearTimeout(handle);});
 const entries=new Map<string,Entry>();
 let epoch:string|undefined,cancelTimer:(()=>void)|undefined,running:Promise<void>|undefined;
 function arm(){
  cancelTimer?.();cancelTimer=undefined;
  if(running||!entries.size)return;
  const [key,entry]=[...entries].sort((a,b)=>a[1].due-b[1].due)[0];
  cancelTimer=timer(()=>{
   cancelTimer=undefined;
   if(entries.get(key)!==entry||entry.epoch!==epoch){arm();return;}
   let outcome:Outcome='attempted';
   running=Promise.resolve().then<Outcome>(()=>entries.get(key)===entry&&entry.epoch===epoch?entry.run():'stopped')
    .then(value=>{outcome=value;},()=>{}).finally(()=>{
    running=undefined;
    // Success replaces this entry with the new source date in remember().
    // An evicted or superseded operation cannot restore its old timer.
    if(entries.get(key)===entry){
     if(outcome==='stopped'||outcome==='attempted'&&++entry.failures>=2||outcome==='deferred'&&++entry.deferrals>=6)entries.delete(key);
     else entry.due=now()+retryAfterMs;
    }
    arm();
   });
  },Math.max(1,entry.due-now()));
 }
 function useEpoch(value:string){
  if(value===epoch)return;
  epoch=value;entries.clear();arm();
 }
 function current(value:string){return value===epoch;}
 function retained(key:string,value:string,observedAt:string){
  const entry=entries.get(key);
  return current(value)&&entry?.epoch===value&&entry.observed>=Date.parse(observedAt);
 }
 function remember(key:string,value:string,observedAt:string,run:()=>Promise<Outcome>){
  const observed=Date.parse(observedAt),time=now();
  if(!current(value)||!Number.isFinite(observed)||observed>time||time-observed>=windowMs)return;
  const previous=entries.get(key);
  if(previous&&observed<=previous.observed)return;
  entries.delete(key);entries.set(key,{epoch:value,observed,due:observed+renewAfterMs,failures:0,deferrals:0,run});
  while(entries.size>9)entries.delete(entries.keys().next().value!);
  arm();
 }
 function cancel(key:string,value?:string){
  if(value!==undefined&&entries.get(key)?.epoch!==value)return;
  entries.delete(key);arm();
 }
 return {useEpoch,current,retained,remember,cancel,epoch:()=>epoch,settled:()=>running};
}
export type JapanAwdRenewal=ReturnType<typeof createJapanAwdRenewal>;
