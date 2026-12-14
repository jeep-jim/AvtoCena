import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {cachedJapanCountSummary,japanCountQueryKey,readJapanCountSummary,rememberJapanCountSummary,subscribeJapanCount} from '../apps/web/components/catalog/japan-count-request';
import {createAjesSourceCountSummary} from '../apps/web/lib/catalog/ajes-source-count';
import {ajesVisibleCount} from '../apps/web/lib/catalog/ajes-count-display';

const observedAt='2026-11-28T08:00:00Z';
const freshNow=Date.parse('2026-11-28T08:05:00Z');
const hash=(text:string)=>createHash('sha256').update(text).digest('hex');
const turn=()=>new Promise(resolve=>setImmediate(resolve));
function summary(canonicalQuery:Record<string,string>,total:number,sourceObservedAt=observedAt){
 return createAjesSourceCountSummary({total,stale:false,observedAt:sourceObservedAt},{
  requestedQueryHash:hash(JSON.stringify(canonicalQuery)),sourceQueryHash:hash('controlled scalar SQL'),
  evidenceEpoch:hash('controlled local evidence'),sourceScopeComplete:true,directoryComplete:true,
 });
}
const response=(countSummary:unknown)=>new Response(JSON.stringify({ok:true,total:null,countSummary}),{status:200});

test('count identity retains every actual filter and city while canonicalizing aliases and page presentation',()=>{
 const params={brand:[' Audi ','ignored'],model:'A4',body:'sedan',budget:'2000000',budgetFrom:'500000',city:'Новокузнецк',powerTo:'160',
  yearFrom:'2020',yearTo:'2025',fuel:'petrol',drive:'awd',transmission:'automatic',engineFrom:'1000',engineTo:'2000',color:'white',
  grade:'4',hasPrice:'1',page:'7',pageSize:'24',after:'cursor',marketPage:'2',sort:'totalRubDesc',view:'list',source:'ajes',countOnly:'1'};
 const expected={bodyType:'sedan',budgetFrom:'500000',budgetTo:'2000000',city:'Новокузнецк',color:'white',drive:'awd',engineFrom:'1000',engineTo:'2000',
  fuel:'petrol',grade:'4',hasPrice:'1',make:'Audi',market:'japan',model:'A4',powerTo:'160',transmission:'automatic',yearFrom:'2020',yearTo:'2025'};
 assert.equal(japanCountQueryKey(params),JSON.stringify(expected));
 assert.equal(japanCountQueryKey({...expected,sort:'totalRub',page:'2',after:'next'}),JSON.stringify(expected));
 for(const [key,value] of Object.entries(expected).filter(([key])=>key!=='market'))
  assert.notEqual(japanCountQueryKey({...expected,[key]:value+'-changed'}),JSON.stringify(expected),key+' is part of the full selection');
 assert.equal(japanCountQueryKey({brand:'Honda',make:'Audi',body:'van',bodyType:'sedan',budget:'9',budgetTo:'10'}),
  JSON.stringify({bodyType:'sedan',budgetTo:'10',make:'Audi',market:'japan'}),'explicit canonical filters take precedence over aliases');
});

test('the general Japan page shares one independent COUNT through append and sort without making a LIST read',async t=>{
 t.mock.method(Date,'now',()=>freshNow);
 const canonical={city:'Новокузнецк',market:'japan'},source=summary(canonical,654060);
 const requests:URL[]=[];let finish!:(value:Response)=>void;
 t.mock.method(globalThis,'fetch',async(input,options)=>{
  requests.push(new URL(String(input),'https://avtocena.com'));assert.equal(options?.cache,'no-store');assert.ok(options?.signal);
  return new Promise<Response>(resolve=>{finish=resolve;});
 });
 const first=readJapanCountSummary({city:'Новокузнецк',page:'1',sort:'totalRubDesc'});
 const duplicate=readJapanCountSummary({city:'Новокузнецк',page:'2',after:'next',sort:'totalRub'});
 assert.equal(first,duplicate,'two consumers of the same membership share the in-flight scalar');
 assert.equal(requests.length,1);assert.equal(requests[0].pathname,'/api/catalog/search');
 assert.deepEqual(Object.fromEntries(requests[0].searchParams),{city:'Новокузнецк',market:'japan',countOnly:'1'});
 finish(response(source));assert.deepEqual(await first,source);
 const retained=await readJapanCountSummary({city:'Новокузнецк',page:'3',after:'another',sort:'totalRubDesc'});
 assert.equal(requests.length,1,'append/page/sort changes do not reread a fresh aggregate or LIST');
 assert.equal(retained.total,654060);assert.equal(retained.observedAt,observedAt);
 for(const loaded of [24,48]){
  const visible=ajesVisibleCount(retained,loaded);assert.equal(visible.total,undefined);assert.equal(visible.loadedCount,loaded);
  assert.equal(visible.status,'bounded','the source count stays distinct from an admitted exact total');
 }
});

test('a drive count-only request sends all conditions but rejects the unrelated source aggregate',async t=>{
 t.mock.method(Date,'now',()=>freshNow);
 const canonical={bodyType:'sedan',budgetTo:'1800000',city:'Казань',drive:'awd',fuel:'petrol',make:'Audi',market:'japan',model:'A4',powerTo:'160',yearFrom:'2020'};
 let reads=0;
 t.mock.method(globalThis,'fetch',async input=>{
  reads++;const query=new URL(String(input),'https://avtocena.com').searchParams;
  assert.deepEqual(Object.fromEntries(query),{...canonical,countOnly:'1'});
  return response(summary(canonical,592));
 });
 await assert.rejects(readJapanCountSummary({brand:'Audi',body:'sedan',budget:'1800000',city:'Казань',drive:'awd',fuel:'petrol',model:'A4',powerTo:'160',yearFrom:'2020',page:'2',after:'old'}),/japan_count_unavailable/);
 assert.equal(reads,1);
 assert.equal(cachedJapanCountSummary(japanCountQueryKey(canonical)),null);
});

test('retained drive source totals cannot reappear, while a genuine complete SSR count is kept',async t=>{
 t.mock.method(Date,'now',()=>freshNow);
 const params={city:'Кемерово',market:'japan',drive:'awd'},key=japanCountQueryKey(params);
 const source=summary(JSON.parse(key),600000);
 assert.equal(rememberJapanCountSummary(key,source),null);
 assert.equal(cachedJapanCountSummary(key),null);
 const exact={total:3,stale:false,observedAt,upperBound:false};
 assert.deepEqual(rememberJapanCountSummary(key,exact),exact);
 assert.deepEqual(rememberJapanCountSummary(key,source),exact,'an unrelated late source total cannot replace admitted evidence');
 t.mock.method(globalThis,'fetch',async()=>assert.fail('fresh complete SSR count needs no extra scalar'));
 assert.deepEqual(await readJapanCountSummary(params),exact);
});

test('a late response from an obsolete filter cannot publish into the new filter, and identical subscribers share a read',async t=>{
 t.mock.method(Date,'now',()=>freshNow);
 const a={city:'Томск',make:'Audi',market:'japan'},b={city:'Томск',make:'Honda',market:'japan'};
 const requests=new Map<string,(value:Response)=>void>(),published:string[]=[];
 t.mock.method(globalThis,'fetch',async input=>{
  const make=new URL(String(input),'https://avtocena.com').searchParams.get('make')!;
  assert.equal(requests.has(make),false,'one scalar per same-query concurrent subscribers');
  return new Promise<Response>(resolve=>requests.set(make,resolve));
 });
 const stopA=subscribeJapanCount(a,value=>published.push('old:'+value.total));
 const readA=readJapanCountSummary(a);stopA();
 const stopB=subscribeJapanCount(b,value=>published.push('new:'+value.total));
 const stopB2=subscribeJapanCount({...b,sort:'totalRubDesc'},value=>published.push('same:'+value.total));
 const readB=readJapanCountSummary(b);
 assert.equal(requests.size,2);
 requests.get('Honda')!(response(summary(b,200)));await readB;await turn();
 assert.deepEqual(published,['new:200','same:200']);
 requests.get('Audi')!(response(summary(a,300)));await readA;await turn();
 assert.deepEqual(published,['new:200','same:200'],'the cancelled selection never replaces the new aggregate');
 assert.equal(cachedJapanCountSummary(japanCountQueryKey(a))?.total,300,'an obsolete response belongs only to its own filter cache');
 assert.equal(cachedJapanCountSummary(japanCountQueryKey(b))?.total,200);
 stopB();stopB2();
});

test('a response for another query and an unproved page-size total never become an aggregate',async t=>{
 t.mock.method(Date,'now',()=>freshNow);
 const canonical={city:'Омск',make:'Toyota',market:'japan'};
 let reads=0;
 t.mock.method(globalThis,'fetch',async()=>{
  reads++;
  return response(reads===1?summary({city:'Омск',make:'Honda',market:'japan'},900):{total:24,stale:false,observedAt,upperBound:false});
 });
 await assert.rejects(readJapanCountSummary(canonical),/japan_count_query_mismatch/);
 assert.equal(cachedJapanCountSummary(japanCountQueryKey(canonical)),null);
 await assert.rejects(readJapanCountSummary(canonical),/japan_count_query_mismatch/);
 assert.equal(cachedJapanCountSummary(japanCountQueryKey(canonical)),null);
 assert.equal(ajesVisibleCount(null,24).total,undefined);assert.equal(reads,2);
 await turn();assert.equal(reads,2,'a failure does not start an automatic retry loop');
});

test('an expired count survives one failed refresh with its original date and then ages out without becoming zero',async t=>{
 let now=freshNow;t.mock.method(Date,'now',()=>now);
 const canonical={city:'Иркутск',market:'japan'},source=summary(canonical,654060);let reads=0;
 t.mock.method(globalThis,'fetch',async()=>++reads===1?response(source):new Response('{}',{status:503}));
 await readJapanCountSummary(canonical);now=Date.parse('2026-11-28T08:30:01Z');
 await assert.rejects(readJapanCountSummary(canonical),/japan_count_unavailable/);
 const retained=cachedJapanCountSummary(japanCountQueryKey(canonical));
 assert.equal(retained?.total,654060);assert.equal(retained?.stale,true);assert.equal(retained?.observedAt,observedAt);
 assert.equal(ajesVisibleCount(retained,48).status,'stale');assert.equal(ajesVisibleCount(retained,48).total,undefined);
 await turn();await turn();assert.equal(reads,2,'expiry and a failed request never create recursive refreshes');
 now=Date.parse('2026-12-05T08:00:00Z');
 assert.equal(cachedJapanCountSummary(japanCountQueryKey(canonical)),null);
 assert.equal(ajesVisibleCount(cachedJapanCountSummary(japanCountQueryKey(canonical)),48).total,undefined);
});

test('a valid SSR aggregate is reused without a second client COUNT and without renewing its observation',async t=>{
 t.mock.method(Date,'now',()=>freshNow);
 const canonical={city:'Красноярск',market:'japan',powerTo:'160'},source=summary(canonical,654060);
 rememberJapanCountSummary(japanCountQueryKey(canonical),source);
 t.mock.method(globalThis,'fetch',async()=>{assert.fail('a fresh SSR count must be reused');});
 const result=await readJapanCountSummary({...canonical,sort:'totalRubDesc',page:'2'});
 assert.equal(result.total,654060);assert.equal(result.observedAt,observedAt);assert.equal(result.stale,false);
});

const minute=60_000,lifecycleStart=Date.parse('2026-12-14T00:00:00Z');
const exactSummary=(total:number,at:number)=>({total,observedAt:new Date(at).toISOString(),stale:false,upperBound:false});
const exactResponse=(params:Record<string,string>,total:number,at:number)=>new Response(JSON.stringify({
 ok:true,total,countIncomplete:false,countSummary:exactSummary(total,at),requestedQueryHash:hash(japanCountQueryKey(params)),
}),{status:200});

/** Execute the real counter and COUNT validator through a mounted hook/effect
 * lifecycle, including cleanup and rerenders. No DOM/browser or server producer
 * is substituted for the public response: only context and React scheduling are
 * controlled, following the existing home-japan-preview hook fixture. */
async function mountedCount(t:any,initialProps:any,fetcher:(input:any,options:any)=>Promise<Response>){
 const state={slots:[] as any[],effects:[] as any[],pending:[] as Array<()=>void>,cursor:0,effectCursor:0,
  dirty:false,mounted:true,streamed:null as any,lateUpdates:0};
 (globalThis as any).__japanCountLifecycle=state;
 const mocks:Record<string,string>={
  react:`export const useState=initial=>{const s=globalThis.__japanCountLifecycle,i=s.cursor++;if(!(i in s.slots))s.slots[i]=typeof initial==='function'?initial():initial;return [s.slots[i],value=>{if(!s.mounted){s.lateUpdates++;return;}const next=typeof value==='function'?value(s.slots[i]):value;if(!Object.is(s.slots[i],next)){s.slots[i]=next;s.dirty=true;}}];};export const useEffect=(fn,deps)=>{const s=globalThis.__japanCountLifecycle,i=s.effectCursor++,before=s.effects[i];if(!before||deps.length!==before.deps.length||deps.some((value,index)=>!Object.is(value,before.deps[index])))s.pending.push(()=>{before?.cleanup?.();s.effects[i]={deps,cleanup:fn()};});};`,
  CatalogSelectionContext:`export const useCatalogLoadedCount=()=>null;export const useCatalogResultCount=key=>{const row=globalThis.__japanCountLifecycle.streamed;return row?.queryKey===key?row:null;};export const CatalogResultCountUpdate='CountUpdate';`,
 };
 const bundle=await build({entryPoints:['apps/web/components/catalog/JapanCatalogCount.tsx'],bundle:true,platform:'node',format:'cjs',
  jsx:'automatic',write:false,packages:'external',tsconfig:'apps/web/tsconfig.json',plugins:[{name:'count-lifecycle',setup(b){
   b.onResolve({filter:/.*/},a=>{const name=a.path.split('/').at(-1)!;return mocks[name]?{path:name,namespace:'lifecycle'}:undefined;});
   b.onLoad({filter:/.*/,namespace:'lifecycle'},a=>({contents:mocks[a.path]}));
  }}]});
 const mod={exports:{} as any};new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports);
 let clock=lifecycleStart,nextTimer=0,props=initialProps,tree:any;
 const timers=new Map<number,{at:number;run:()=>void}>();
 const later=(fn:()=>void,delay:number)=>{const id=++nextTimer;timers.set(id,{at:clock+Math.max(0,Number(delay)||0),run:fn});return id;};
 const clear=(id:number)=>{timers.delete(id);};
 t.mock.method(Date,'now',()=>clock);
 t.mock.method(globalThis,'setTimeout',later);
 t.mock.method(globalThis,'clearTimeout',clear);
 t.mock.method(globalThis,'fetch',fetcher);
 // Keep the same SHA-256 query check while avoiding an unrelated worker-pool
 // clock in the deterministic effect scheduler.
 t.mock.method(globalThis.crypto.subtle,'digest',async(_algorithm:any,data:any)=>new Uint8Array(createHash('sha256').update(Buffer.from(data)).digest()).buffer);
 const priorWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
 Object.defineProperty(globalThis,'window',{configurable:true,value:{setTimeout:later,clearTimeout:clear}});
 function render(){
  state.cursor=0;state.effectCursor=0;state.pending=[];state.dirty=false;
  tree=mod.exports.JapanCatalogCount(props);
  for(const effect of state.pending)effect();state.pending=[];
 }
 async function flush(){
  for(let i=0;i<5;i++){
   await turn();
   let renders=0;while(state.mounted&&state.dirty){assert.ok(++renders<20,'effects must settle');render();}
  }
 }
 async function advance(at:number){
  assert.ok(at>=clock);
  let callbacks=0;
  for(;;){
   const next=[...timers].filter(([,timer])=>timer.at<=at).sort((a,b)=>a[1].at-b[1].at||a[0]-b[0])[0];
   if(!next)break;
   assert.ok(++callbacks<100,'timer work is bounded');clock=next[1].at;timers.delete(next[0]);next[1].run();await flush();
  }
  clock=at;await flush();
 }
 function unmount(){if(!state.mounted)return;for(const effect of state.effects)effect?.cleanup?.();state.mounted=false;}
 t.after(()=>{unmount();delete (globalThis as any).__japanCountLifecycle;
  if(priorWindow)Object.defineProperty(globalThis,'window',priorWindow);else delete (globalThis as any).window;});
 render();await flush();
 return {state,advance,flush,unmount,now:()=>clock,timers:()=>timers.size,
  update:async(next:any,streamed?:any)=>{props=next;if(streamed!==undefined)state.streamed=streamed;render();await flush();},
  view:()=>({status:tree.props['data-japan-count-status'],observedAt:tree.props['data-japan-count-observed-at'],
   total:tree.props.children[1].props.total,label:tree.props.children[1].props.children.props.children.props.children,
   published:tree.props.children[0]?.props}),
 };
}

const renewalParams={market:'japan',drive:'awd',powerTo:'160',hideSanctioned:'1',city:'Новокузнецк'};
const renewalProps=(params=renewalParams,summary:any=null)=>({queryKey:JSON.stringify(params),request:params,summary,initialCount:24,serverPending:true});
function checkCountRequest(input:any,options:any,params=renewalParams){
 const url=new URL(String(input),'https://avtocena.com');assert.equal(url.pathname,'/api/catalog/search');
 assert.deepEqual(Object.fromEntries(url.searchParams),{...JSON.parse(japanCountQueryKey(params)),countOnly:'1'});
 assert.equal(options.cache,'no-store');assert.ok(options.signal);
}

test('a mounted pending stream renews received exact evidence across three freshness windows without LIST reads',async t=>{
 let reads=0;
 const props=renewalProps(),f=await mountedCount(t,props,async(input,options)=>{
  checkCountRequest(input,options);reads++;
  return exactResponse(renewalParams,42162+reads,lifecycleStart+reads*15*minute);
 });
 await f.advance(lifecycleStart+minute);assert.equal(reads,0,'an unresolved initial stream never starts a polling loop');
 await f.update(props,{queryKey:props.queryKey,summary:exactSummary(42162,lifecycleStart),total:42162});
 assert.equal(f.view().total,42162);
 await f.advance(lifecycleStart+15*minute-1);assert.equal(reads,0);
 for(let i=1;i<=6;i++){
  await f.advance(lifecycleStart+i*15*minute);
  assert.equal(reads,i);assert.equal(f.view().status,'exact');assert.equal(f.view().total,42162+i);
  assert.equal(f.view().observedAt,new Date(lifecycleStart+i*15*minute).toISOString(),'only the real new source date renews the count');
 }
 await f.advance(lifecycleStart+90*minute);assert.equal(reads,6);assert.equal(f.view().status,'exact');
 f.unmount();assert.equal(f.timers(),0);await f.advance(lifecycleStart+150*minute);assert.equal(reads,6);
});

test('a mounted count recovers after a failed pre-expiry read even while its original serverPending prop remains true',async t=>{
 let reads=0;
 const f=await mountedCount(t,renewalProps(renewalParams,exactSummary(42162,lifecycleStart)),async(input,options)=>{
  checkCountRequest(input,options);reads++;
  return reads===1?new Response('{}',{status:503}):exactResponse(renewalParams,42163,lifecycleStart+15*minute);
 });
 await f.advance(lifecycleStart+15*minute);assert.equal(reads,1);assert.equal(f.view().total,42162);
 assert.equal(f.view().observedAt,new Date(lifecycleStart).toISOString());
 await f.advance(lifecycleStart+25*minute);assert.equal(reads,2);assert.equal(f.view().total,42163);
 assert.equal(f.view().status,'exact');assert.equal(f.view().observedAt,new Date(lifecycleStart+15*minute).toISOString());
});

test('failed or unchanged renewal dates keep one bounded recovery timer and never keep expired drive evidence exact',async t=>{
 let reads=0;const readTimes:number[]=[];
 const f=await mountedCount(t,renewalProps(renewalParams,exactSummary(42162,lifecycleStart)),async(input,options)=>{
  checkCountRequest(input,options);reads++;readTimes.push(Date.now());
  return reads===1?exactResponse(renewalParams,42162,lifecycleStart):new Response('{}',{status:503});
 });
 await f.advance(lifecycleStart+15*minute);assert.equal(reads,1);assert.equal(f.view().total,42162);
 await f.advance(lifecycleStart+30*minute+1);assert.equal(reads,3);assert.equal(f.view().total,undefined);
 assert.equal(f.view().label,'');assert.equal(f.view().status,'partial');
 assert.equal(f.view().published.summary.observedAt,new Date(lifecycleStart).toISOString());
 assert.equal(f.view().published.summary.stale,true,'pagination receives the expired original proof');
 await f.advance(lifecycleStart+31*minute+1);assert.equal(reads,4);
 await f.advance(lifecycleStart+60*minute);assert.equal(reads,32);assert.equal(f.view().total,undefined);assert.equal(f.timers(),1);
 assert.ok(readTimes.slice(1).every((at,i)=>at-readTimes[i]>=minute),'recovery never starts more than one read per minute');
 f.unmount();assert.equal(f.timers(),0);await f.advance(lifecycleStart+120*minute);assert.equal(reads,32);
});

test('a mounted exact AWD count recovers a server result ready at minute 34 without reloading',async t=>{
 let reads=0;
 const props={...renewalProps(renewalParams,exactSummary(42162,lifecycleStart)),serverPending:false,skipInitialRead:true};
 const f=await mountedCount(t,props,async(input,options)=>{
  checkCountRequest(input,options);reads++;
  if(Date.now()<lifecycleStart+30*minute)return exactResponse(renewalParams,42162,lifecycleStart);
  if(Date.now()<lifecycleStart+34*minute)return new Response('{}',{status:503});
  return exactResponse(renewalParams,42163,lifecycleStart+27*minute);
 });
 assert.equal(reads,0,'a ready AWD page does not duplicate its initial scalar');
 await f.advance(lifecycleStart+30*minute+1);assert.equal(reads,3);assert.equal(f.view().total,undefined);
 assert.equal(f.view().label,'');assert.equal(f.view().published.summary.observedAt,new Date(lifecycleStart).toISOString());
 await f.advance(lifecycleStart+31*minute+1);assert.equal(reads,4);assert.equal(f.timers(),1);
 await f.advance(lifecycleStart+34*minute);assert.equal(reads,6);assert.equal(f.view().total,undefined);
 await f.advance(lifecycleStart+34*minute+1);assert.equal(reads,7);assert.equal(f.view().status,'exact');
 assert.equal(f.view().total,42163);assert.equal(f.view().observedAt,new Date(lifecycleStart+27*minute).toISOString());
 await f.advance(lifecycleStart+41*minute);assert.equal(reads,7,'the fresh source date rearms its own pre-expiry window');
});

test('a ticket-owned initial unknown count starts no reads and later recovers a fresh result beyond minute 90',async t=>{
 let reads=0;
 const props={...renewalProps(),serverPending:false,skipInitialRead:true};
 const f=await mountedCount(t,props,async(input,options)=>{
  checkCountRequest(input,options);reads++;
  return Date.now()<lifecycleStart+95*minute?new Response('{}',{status:503}):exactResponse(renewalParams,42164,lifecycleStart+90*minute);
 });
 await f.advance(lifecycleStart+3*minute);assert.equal(reads,0,'a completed empty ticket boundary preserves the initial scalar suppression');
 await f.update(props,{queryKey:props.queryKey,summary:exactSummary(42162,lifecycleStart),total:42162});
 assert.equal(f.view().total,42162);
 await f.advance(lifecycleStart+90*minute);assert.equal(reads,62);assert.equal(f.view().total,undefined);assert.equal(f.timers(),1);
 assert.equal(f.view().published.summary.observedAt,new Date(lifecycleStart).toISOString(),'failed reads never stamp a new observation');
 await f.advance(lifecycleStart+95*minute+1);assert.equal(reads,68);assert.equal(f.view().total,42164);
 assert.equal(f.view().status,'exact');assert.equal(f.view().observedAt,new Date(lifecycleStart+90*minute).toISOString());
 f.unmount();await f.advance(lifecycleStart+200*minute);assert.equal(reads,68);assert.equal(f.timers(),0);
});

test('non-AWD exact counts retain their three-read limit instead of starting sustained supplier-backed reads',async t=>{
 const params={...renewalParams,drive:'fwd'};let reads=0;
 const f=await mountedCount(t,renewalProps(params,exactSummary(12345,lifecycleStart)),async(input,options)=>{
  checkCountRequest(input,options,params);reads++;return new Response('{}',{status:503});
 });
 await f.advance(lifecycleStart+31*minute+1);assert.equal(reads,3);assert.equal(f.view().total,undefined);
 assert.equal(f.timers(),0);await f.advance(lifecycleStart+120*minute);assert.equal(reads,3);
});

test('query switches and unmount detach an in-flight renewal without publishing its result into the new selection',async t=>{
 const other={...renewalParams,powerTo:'80',city:'Иркутск'};let finish!:(value:Response)=>void,reads=0;
 const f=await mountedCount(t,renewalProps(renewalParams,exactSummary(42162,lifecycleStart)),async(input,options)=>{
  reads++;checkCountRequest(input,options,reads===1?renewalParams:other);
  if(reads===1||reads===3)return new Promise<Response>(resolve=>{finish=resolve;});
  return exactResponse(other,12346,lifecycleStart+40*minute);
 });
 await f.advance(lifecycleStart+25*minute);assert.equal(reads,1);
 await f.update(renewalProps(other,exactSummary(12345,lifecycleStart+25*minute)));
 finish(exactResponse(renewalParams,42163,lifecycleStart+15*minute));await f.flush();
 assert.equal(f.view().total,12345);assert.equal(f.view().observedAt,new Date(lifecycleStart+25*minute).toISOString());
 await f.advance(lifecycleStart+40*minute);assert.equal(reads,2);assert.equal(f.view().total,12346);
 await f.advance(lifecycleStart+55*minute);assert.equal(reads,3);
 f.unmount();assert.equal(f.timers(),0);finish(exactResponse(other,12347,lifecycleStart+55*minute));await f.flush();
 await f.advance(lifecycleStart+120*minute);assert.equal(reads,3);assert.equal(f.state.lateUpdates,0);
});

test('a mounted initial COUNT failure remains a single recovery attempt until exact evidence exists',async t=>{
 let reads=0;
 const f=await mountedCount(t,{...renewalProps(),serverPending:false},async(input,options)=>{
  checkCountRequest(input,options);reads++;return new Response('{}',{status:503});
 });
 assert.equal(reads,1);await f.advance(lifecycleStart+120*minute);assert.equal(reads,1);assert.equal(f.view().total,undefined);
});

test('explicit COUNT refresh bypasses only the client cache and shares its in-flight query-bound request',async t=>{
 t.mock.method(Date,'now',()=>lifecycleStart+25*minute);
 const params={...renewalParams,city:'Абакан'},key=japanCountQueryKey(params),original=exactSummary(17,lifecycleStart);
 rememberJapanCountSummary(key,original);let reads=0,finish!:(value:Response)=>void;
 t.mock.method(globalThis,'fetch',async(input,options)=>{
  checkCountRequest(input,options,params);reads++;return new Promise<Response>(resolve=>{finish=resolve;});
 });
 const first=readJapanCountSummary(params,{refresh:true}),second=readJapanCountSummary({...params,page:'2'},{refresh:true});
 assert.equal(first,second);assert.equal(reads,1);
 assert.deepEqual(await readJapanCountSummary(params),original,'ordinary consumers retain the still-fresh evidence');
 finish(exactResponse(params,18,lifecycleStart+15*minute));assert.equal((await first).total,18);
 assert.equal(cachedJapanCountSummary(key)?.observedAt,new Date(lifecycleStart+15*minute).toISOString());
});

test('derived renewal reads share their own request without joining an ordinary supplier-backed COUNT',async t=>{
 t.mock.method(Date,'now',()=>freshNow);
 const params={market:'japan',city:'Курган',powerFrom:'81',powerTo:'155'},key=japanCountQueryKey(params);
 const requests:Array<{query:URLSearchParams;finish:(value:Response)=>void}>=[];
 t.mock.method(globalThis,'fetch',async input=>new Promise<Response>(finish=>{
  requests.push({query:new URL(String(input),'https://avtocena.com').searchParams,finish});
 }));
 const ordinary=readJapanCountSummary(params,{refresh:true});
 const derived=readJapanCountSummary(params,{refresh:true,derivedOnly:true});
 const shared=readJapanCountSummary({...params,page:'2',derivedOnly:'1'},{refresh:true,derivedOnly:true});
 assert.notEqual(ordinary,derived);assert.equal(derived,shared);assert.equal(requests.length,2);
 assert.equal(requests[0].query.get('derivedOnly'),null);assert.equal(requests[1].query.get('derivedOnly'),'1');
 assert.equal(japanCountQueryKey({...params,derivedOnly:'1'}),key);
 const unavailable=assert.rejects(derived,/japan_count_unavailable/);
 requests[1].finish(Response.json({ok:true,total:null,countSummary:null,countIncomplete:true,items:[],requestedQueryHash:hash(key)}));
 await unavailable;
 requests[0].finish(response(summary(JSON.parse(key),999)));
 assert.equal((await ordinary).total,999);
 assert.equal(requests.length,2,'the local miss neither retries nor starts a LIST or scalar read');
});
