import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const minute=60_000,start=Date.parse('2026-12-14T00:00:00Z');
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
const selection={market:'japan',drive:'awd',powerTo:'160',hideSanctioned:'1',city:'Новокузнецк'};
const exact=(at=start,total=42162)=>({total,observedAt:new Date(at).toISOString(),stale:false,upperBound:false});
const props=(params:any=selection,summary:any=exact(),initialCount=48)=>({
 queryKey:JSON.stringify(params),request:params,summary,initialCount,serverPending:true,skipInitialRead:true,
});
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status});
type Call={url:URL;options:RequestInit;at:number;count:boolean};
function envelope(call:Call,summary:any=null){
 const p=new URLSearchParams(call.url.searchParams);p.delete('countOnly');p.delete('derivedOnly');
 const key=JSON.stringify(Object.fromEntries([...p].sort(([a],[b])=>a.localeCompare(b))));
 return {ok:true,total:summary?.total??null,countSummary:summary,countIncomplete:summary===null,items:[],requestedQueryHash:sha(key)};
}

/** Real component, request validator and shared token pool; only React effect
 * scheduling, time and HTTP responses are controlled. The loaded 48-card
 * selection belongs to context and is never replaced by a recovery payload. */
async function fixture(t:any,respond:(call:Call)=>Promise<Response>|Response,grid=false){
 const mocks:Record<string,string>={
  link:"export default 'a'",DealerBrowsingContext:"export const useDealerBrowsing=()=>({id:1})","browsing-context":"export const dealerBrowsingHref=x=>x",CatalogPagination:"export const CatalogPagination='pages'",CatalogCard:"export const CatalogCard='card'","green-corner-load-more-action":"export const loadMoreGreenCorner=()=>{}",
  react:`export function useLayoutEffect(f,d){useEffect(f,d)}export function useRef(x){return useState(()=>({current:x}))[0]}export const useState=initial=>{const s=globalThis.__japanMountedRecovery,i=s.cursor++;if(!(i in s.slots))s.slots[i]=typeof initial==='function'?initial():initial;return [s.slots[i],value=>{if(!s.mounted){s.lateUpdates++;return;}const next=typeof value==='function'?value(s.slots[i]):value;if(!Object.is(s.slots[i],next)){s.slots[i]=next;s.dirty=true;}}];};export const useEffect=(fn,deps)=>{const s=globalThis.__japanMountedRecovery,i=s.effectCursor++,before=s.effects[i];if(!before||deps.length!==before.deps.length||deps.some((value,index)=>!Object.is(value,before.deps[index])))s.pending.push(()=>{before?.cleanup?.();s.effects[i]={deps,cleanup:fn()};});};`,
  CatalogSelectionContext:`export const CatalogLoadedCountUpdate='loaded';export const useCatalogLoadedCount=()=>{const s=globalThis.__japanMountedRecovery;return {queryKey:s.props.queryKey,count:s.props.initialCount};};export const useCatalogResultCount=key=>{const s=globalThis.__japanMountedRecovery;return s.streamed?.queryKey===key?s.streamed:null;};export const CatalogResultCountUpdate='CountUpdate';`,
 };
 const bundle=await build({entryPoints:[grid?'apps/web/components/catalog/CatalogLoadMore.tsx':'apps/web/components/catalog/JapanCatalogCount.tsx'],bundle:true,platform:'node',format:'cjs',
  jsx:'automatic',write:false,packages:'external',tsconfig:'apps/web/tsconfig.json',plugins:[{name:'mounted-recovery',setup(b){
   b.onResolve({filter:/.*/},a=>{const name=a.path.split('/').at(-1)!;return mocks[name]?{path:name,namespace:'recovery'}:undefined;});
   b.onLoad({filter:/.*/,namespace:'recovery'},a=>({contents:mocks[a.path]}));
  }}]});
 const mod={exports:{} as any};new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports);
 let clock=start,nextTimer=0;const instances:any[]=[],calls:Call[]=[];
 const timers=new Map<number,{at:number;run:()=>void}>();
 const later=(run:()=>void,delay:number)=>{const id=++nextTimer;timers.set(id,{at:clock+Math.max(0,Number(delay)||0),run});return id;};
 const clear=(id:number)=>{timers.delete(id);};
 t.mock.method(Date,'now',()=>clock);t.mock.method(globalThis,'setTimeout',later);t.mock.method(globalThis,'clearTimeout',clear);
 t.mock.method(globalThis.crypto.subtle,'digest',async(_algorithm:any,data:any)=>new Uint8Array(createHash('sha256').update(Buffer.from(data)).digest()).buffer);
 t.mock.method(globalThis,'fetch',async(input:any,options:RequestInit={})=>{
  const url=new URL(String(input),'https://avtocena.com'),call={url,options,at:clock,count:url.searchParams.get('countOnly')==='1'};
  calls.push(call);return respond(call);
 });
 const priorWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
 Object.defineProperty(globalThis,'window',{configurable:true,value:{addEventListener(){},removeEventListener(){},setTimeout:later,clearTimeout:clear}});
 function render(s:any){
  (globalThis as any).__japanMountedRecovery=s;s.cursor=0;s.effectCursor=0;s.pending=[];s.dirty=false;
  s.tree=grid?mod.exports.CatalogLoadMore(s.props):mod.exports.JapanCatalogCount(s.props);for(const effect of s.pending)effect();s.pending=[];
 }
 async function flush(){
  for(let i=0;i<5;i++){
   await turn();for(const s of instances){let renders=0;while(s.mounted&&s.dirty){assert.ok(++renders<20);render(s);}}
  }
 }
 async function advance(at:number){
  assert.ok(at>=clock);let callbacks=0;
  for(;;){
   const next=[...timers].filter(([,timer])=>timer.at<=at).sort((a,b)=>a[1].at-b[1].at||a[0]-b[0])[0];
   if(!next)break;assert.ok(++callbacks<300,'bounded timer work');clock=next[1].at;timers.delete(next[0]);next[1].run();await flush();
  }
  clock=at;await flush();
 }
 function unmount(s:any){if(!s.mounted)return;for(const effect of s.effects)effect?.cleanup?.();s.mounted=false;}
 t.after(()=>{for(const s of instances)unmount(s);delete (globalThis as any).__japanMountedRecovery;
  if(priorWindow)Object.defineProperty(globalThis,'window',priorWindow);else delete (globalThis as any).window;});
 return {calls,advance,flush,unmount,timers:()=>timers.size,
  async mount(p:any){const s={props:p,slots:[],effects:[],pending:[],cursor:0,effectCursor:0,dirty:false,mounted:true,lateUpdates:0,streamed:null,tree:null};instances.push(s);render(s);await flush();return s;},
  async update(s:any,p:any,streamed?:any){s.props=p;if(streamed!==undefined)s.streamed=streamed;render(s);await flush();},
  async strictReplay(s:any){for(const effect of s.effects)effect?.cleanup?.();s.effects=[];render(s);await flush();},
  view:(s:any)=>({status:s.tree.props['data-japan-count-status'],loaded:s.tree.props['data-japan-loaded-count'],
   total:s.tree.props.children[1].props.total,observedAt:s.tree.props['data-japan-count-observed-at'],published:s.tree.props.children[0]?.props}),
 };
}
function checkedList(call:Call,params:any=selection){
 assert.equal(call.url.origin,'https://avtocena.com');assert.equal(call.url.pathname,'/api/catalog/search');
 const {page,pageSize,after,countOnly,sort,view,source,...filters}=params;
 assert.deepEqual(Object.fromEntries(call.url.searchParams),{...filters,page:'1',pageSize:'24'});
 assert.equal(call.options.method,'GET');assert.equal(call.options.credentials,'same-origin');assert.equal(call.options.cache,'no-store');
 assert.equal(call.options.headers,undefined,'the browser does not fabricate a visitor IP');assert.ok(call.options.signal);
}

test('mounted restart recovery uses one ordinary full-query LIST and accepts the minute-34 COUNT without replacing 48 cards',async t=>{
 const params={...selection,make:'Toyota',model:'Vitz',yearFrom:'2010',fuel:'petrol',bodyType:'hatchback',engineTo:'1800',
  page:'2',after:'already-appended-cursor',sort:'totalRubDesc'};
 let listJsonReads=0,listCancels=0;
 const f=await fixture(t,call=>{
  if(call.count){
   const value=call.at<start+30*minute?exact():call.at<start+34*minute?null:exact(start+27*minute,42163);
   return json(envelope(call,value));
  }
  checkedList(call,params);
  const response=json({ok:true,total:999,items:[{id:'must-not-replace-48-cards'}],nextCursor:'must-not-replace-cursor'});
  t.mock.method(response,'json',async()=>{listJsonReads++;return {total:999};});
  t.mock.method(response.body!,'cancel',async()=>{listCancels++;});return response;
 });
 const s=await f.mount(props(params));
 await f.advance(start+15*minute-1);assert.equal(f.calls.length,0);
 await f.advance(start+15*minute);assert.deepEqual(f.calls.map(c=>c.count),[true,false]);
 assert.equal(f.view(s).total,42162);assert.equal(f.view(s).loaded,48);assert.equal(listJsonReads,0);assert.equal(listCancels,1);
 assert.equal(f.view(s).observedAt,exact().observedAt);
 await f.advance(start+30*minute+1);assert.equal(f.view(s).total,undefined);assert.equal(f.view(s).loaded,48);
 assert.equal(f.view(s).published.summary.observedAt,exact().observedAt);assert.equal(f.view(s).published.summary.stale,true);
 await f.advance(start+34*minute+1);assert.equal(f.view(s).total,42163);assert.equal(f.view(s).status,'exact');
 assert.equal(f.view(s).observedAt,exact(start+27*minute).observedAt);assert.equal(f.view(s).loaded,48);
 assert.equal(f.calls.filter(c=>!c.count).length,1);assert.equal(listJsonReads,0);
 f.unmount(s);await f.advance(start+100*minute);assert.equal(f.calls.filter(c=>!c.count).length,1);assert.equal(f.timers(),0);
});

test('initial unknown starts no LIST and a previously exact mounted selection recovers beyond minute 90',async t=>{
 const f=await fixture(t,call=>call.count?json(envelope(call,call.at<start+95*minute?null:exact(start+90*minute,42164))):json({ok:true,items:[]}));
 const p=props(selection,null),s=await f.mount(p);
 await f.advance(start+3*minute);
 assert.ok(f.calls.length>0&&f.calls.every(c=>c.count&&c.url.searchParams.get('derivedOnly')==='1'));
 await f.update(s,p,{queryKey:p.queryKey,summary:exact(),total:42162});
 await f.advance(start+90*minute);assert.equal(f.calls.filter(c=>!c.count).length,1);assert.equal(f.view(s).total,undefined);
 assert.equal(f.view(s).published.summary.observedAt,exact().observedAt);
 await f.advance(start+95*minute+1);assert.equal(f.view(s).total,42164);assert.equal(f.view(s).observedAt,exact(start+90*minute).observedAt);
 assert.equal(f.calls.filter(c=>!c.count).length,1);
});

test('a renewed source ready at minute 22 is adopted by COUNT at minute 25 before the original proof expires',async t=>{
 const f=await fixture(t,call=>call.count?json(envelope(call,call.at<start+22*minute?exact():exact(start+15*minute,42163))):json({ok:true,items:[]}));
 const s=await f.mount(props());
 await f.advance(start+15*minute);assert.equal(f.calls.filter(c=>!c.count).length,1);assert.equal(f.view(s).total,42162);
 await f.advance(start+25*minute);assert.equal(f.view(s).total,42163);assert.equal(f.view(s).observedAt,exact(start+15*minute).observedAt);
 assert.equal(f.calls.filter(c=>c.count).length,2);assert.equal(f.calls.filter(c=>!c.count).length,1);
 await f.advance(start+30*minute+1);assert.equal(f.view(s).status,'exact');assert.equal(f.view(s).total,42163);
 assert.deepEqual(f.calls.filter(c=>!c.count).map(c=>c.at),[start+15*minute,start+30*minute],
  'the newly adopted O+15 proof has its own single attempt; the original proof was not retried');
});

test('invalid, denied, refused or failed COUNT responses never authorize an ordinary LIST',async t=>{
 const cases:Record<string,(c:Call)=>Response>={
  http_denial:c=>json(envelope(c),403),
  invalid_json:()=>new Response('{'),
  wrong_query:c=>json({...envelope(c),requestedQueryHash:'0'.repeat(64)}),
  refusal:c=>json({...envelope(c),reason:'visitor_restricted',sourceReceipt:{stage:'cooldown'}}),
  unknown_reason:c=>json({...envelope(c),reason:'unknown'}),
  invalid_null:c=>json({...envelope(c),countIncomplete:false}),
  failed:()=>{throw Error('failed');},
  timeout:()=>{throw new DOMException('deadline','TimeoutError');},
  cancelled:()=>{throw new DOMException('cancelled','AbortError');},
 };
 for(const [name,response] of Object.entries(cases))await t.test(name,async t=>{
  const f=await fixture(t,call=>response(call)),s=await f.mount(props());
  await f.advance(start+31*minute+1);assert.equal(f.calls.length,4);assert.ok(f.calls.every(c=>c.count));
  assert.equal(f.view(s).total,undefined);assert.equal(f.view(s).published.summary.observedAt,exact().observedAt);
 });
});

test('two subscribers and StrictMode share a consumed recovery attempt, including unsubscribe abort and remount',async t=>{
 let listSignal:AbortSignal|undefined;
 const f=await fixture(t,call=>{
  if(call.count)return json(envelope(call,call.at<start+30*minute?exact():null));
  checkedList(call);listSignal=call.options.signal as AbortSignal;
  return new Promise<Response>((_resolve,reject)=>listSignal!.addEventListener('abort',()=>reject(new DOMException('cancelled','AbortError')),{once:true}));
 });
 const a=await f.mount(props()),b=await f.mount(props());
 await f.strictReplay(a);await f.strictReplay(b);
 await f.advance(start+15*minute);assert.equal(f.calls.filter(c=>!c.count).length,1);
 f.unmount(a);assert.equal(listSignal?.aborted,false,'the second subscriber still owns the shared request');
 f.unmount(b);assert.equal(listSignal?.aborted,true);await f.flush();
 const c=await f.mount(props()),d=await f.mount(props());await f.strictReplay(c);await f.strictReplay(d);
 await f.advance(start+31*minute+1);assert.equal(f.calls.filter(call=>!call.count).length,1,'a consumed token survives all subscribers detaching before expiry');
 assert.equal(f.view(c).total,undefined);assert.equal(f.view(d).total,undefined);assert.equal(a.lateUpdates+b.lateUpdates,0);
});

test('query switches discard late COUNT authorization and unmount aborts the current LIST without accepting its data',async t=>{
 const other={...selection,city:'Иркутск',powerTo:'80'};
 let finish!:(response:Response)=>void,old:Call|undefined,listSignal:AbortSignal|undefined;
 const f=await fixture(t,call=>{
  if(call.count&&call.url.searchParams.get('city')===selection.city){old=call;return new Promise<Response>(resolve=>{finish=resolve;});}
  if(call.count)return json(envelope(call));
  checkedList(call,other);listSignal=call.options.signal as AbortSignal;
  return new Promise<Response>((_resolve,reject)=>listSignal!.addEventListener('abort',()=>reject(new DOMException('cancelled','AbortError')),{once:true}));
 });
 const s=await f.mount(props());await f.advance(start+15*minute);
 await f.update(s,props(other,exact(start+15*minute,12345)));
 finish(json(envelope(old!)));await f.flush();assert.equal(f.calls.filter(c=>!c.count).length,0);assert.equal(f.view(s).total,12345);
 await f.advance(start+30*minute);assert.equal(f.calls.filter(c=>!c.count).length,1);
 f.unmount(s);assert.equal(listSignal?.aborted,true);await f.flush();
 const before=f.calls.length;await f.advance(start+100*minute);assert.equal(f.calls.length,before);assert.equal(s.lateUpdates,0);
});

test('a LIST denial, refusal, synchronous failure or timeout consumes its only attempt and exact zero remains eligible',async t=>{
 for(const outcome of ['http_denial','refusal','failed','timeout'])await t.test(outcome,async t=>{
  let listSignal:AbortSignal|undefined;
  const f=await fixture(t,call=>{
   if(call.count)return json(envelope(call,call.at<start+30*minute?exact(start,0):null));
   checkedList(call);listSignal=call.options.signal as AbortSignal;
   if(outcome==='http_denial')return json({ok:false},403);
   if(outcome==='refusal')return json({ok:false,reason:'visitor_restricted'});
   if(outcome==='failed')throw Error('failed');
   return new Promise<Response>((_resolve,reject)=>listSignal!.addEventListener('abort',()=>reject(new DOMException('deadline','AbortError')),{once:true}));
  });
  const s=await f.mount(props(selection,exact(start,0),0));assert.equal(f.view(s).total,0);
  await f.advance(start+15*minute);assert.equal(f.calls.filter(c=>!c.count).length,1);assert.equal(f.view(s).total,0);
  await f.advance(start+17*minute);if(outcome==='timeout')assert.equal(listSignal?.aborted,true);
  await f.advance(start+31*minute+1);assert.equal(f.calls.filter(c=>!c.count).length,1);assert.equal(f.view(s).total,undefined);
  assert.equal(f.view(s).published.summary.observedAt,exact().observedAt);
 });
});

test('recovery token storage fails closed at six selections and does not evict a consumed live-proof token',async t=>{
 const f=await fixture(t,call=>call.count?json(envelope(call)):json({ok:true,items:[]}));
 const instances=[];
 for(let i=0;i<7;i++)instances.push(await f.mount(props({...selection,city:'Город '+i})));
 await f.advance(start+15*minute);assert.equal(f.calls.filter(c=>!c.count).length,6);
 for(const s of instances)f.unmount(s);
 const again=await f.mount(props({...selection,city:'Город 0'}));
 const overflow=await f.mount(props({...selection,city:'Город 7'}));
 await f.advance(start+16*minute);assert.equal(f.calls.filter(c=>!c.count).length,6);
 f.unmount(again);f.unmount(overflow);await f.advance(start+31*minute);
 const fresh=await f.mount(props({...selection,city:'Новый'},exact(start+31*minute)));
 await f.advance(start+46*minute);assert.equal(f.calls.filter(c=>!c.count).length,7,'expired detached tokens release bounded capacity');
 assert.equal(f.view(fresh).total,42162);
});

test('Green AWD keeps its original COUNT timing and never enters auction LIST recovery',async t=>{
 const f=await fixture(t,call=>json(envelope(call)));
 await f.mount(props({...selection,stock:'green'}));
 await f.advance(start+25*minute-1);assert.equal(f.calls.length,0);
 await f.advance(start+25*minute);assert.equal(f.calls.length,1);assert.ok(f.calls[0].count);
 await f.advance(start+31*minute+1);assert.equal(f.calls.length,3);assert.ok(f.calls.every(c=>c.count));
});

test('mounted non-AWD power and sanctions selections recover a cold server after original expiry without replacing loaded cards',async t=>{
 const cases=[
  ['power only',{market:'japan',city:'Новокузнецк',powerTo:'160'}],
  ['sanctions only',{market:'japan',city:'Новокузнецк',hideSanctioned:'1'}],
  ['power and sanctions',{market:'japan',city:'Новокузнецк',powerTo:'160',hideSanctioned:'1'}],
 ] as const;
 for(const [name,params] of cases)await t.test(name,async t=>{
  let ordinaryLists=0,listJsonReads=0;
  const f=await fixture(t,call=>{
   if(call.count){
    const summary=call.at<start+30*minute?exact(start,60)
     :ordinaryLists&&call.at>=start+34*minute?exact(start+27*minute,61):null;
    return json(envelope(call,summary));
   }
   ordinaryLists++;checkedList(call,params);
   const response=json({ok:true,total:999,items:[{id:'must-not-replace-loaded-cards'}],nextCursor:'must-not-replace-cursor'});
   t.mock.method(response,'json',async()=>{listJsonReads++;throw Error('recovery must not consume LIST data');});
   return response;
  });
  const s=await f.mount(props(params,exact(start,60),48));
  await f.advance(start+25*minute);
  assert.equal(f.view(s).total,60);assert.equal(f.view(s).observedAt,exact(start,60).observedAt);
  assert.equal(f.view(s).loaded,48);
  await f.advance(start+30*minute+1);
  assert.equal(f.view(s).total,undefined,'an expired original count must not remain exact while renewal is pending');
  assert.equal(f.view(s).loaded,48);assert.equal(f.view(s).published.summary.observedAt,exact(start,60).observedAt);
  await f.advance(start+34*minute+1);
  assert.equal(ordinaryLists,1,'one ordinary first-page request must reattach the server renewal');
  assert.equal(f.view(s).status,'exact');assert.equal(f.view(s).total,61);
  assert.equal(f.view(s).observedAt,exact(start+27*minute,61).observedAt);
  assert.equal(f.view(s).loaded,48);assert.equal(listJsonReads,0);
  assert.ok(f.calls.filter(call=>call.count).every(call=>call.url.searchParams.get('derivedOnly')==='1'),
   'mounted non-AWD recovery must never poll the ordinary supplier-backed COUNT path');
  assert.ok(f.calls.filter(call=>!call.count).every(call=>!call.url.searchParams.has('derivedOnly')),
   'the transport control is not a selection filter and never enters the ordinary LIST');
  f.unmount(s);const reads=f.calls.length;
  await f.advance(start+100*minute);assert.equal(f.calls.length,reads);assert.equal(f.timers(),0);
 });
});


test('a mounted exact selection renews before expiry when the serving process restarts after its first LIST attempt',async t=>{
 const cases=[['AWD',{market:'japan',city:'Новокузнецк',drive:'awd'}],
  ['power and sanctions',{market:'japan',city:'Новокузнецк',powerTo:'160',hideSanctioned:'1'}]] as const;
 for(const [name,params] of cases)await t.test(name,async t=>{
  const a='a'.repeat(32),b='b'.repeat(32),groupDuration=6*minute;
  const work=new Map<string,number>(),lists:Array<{instance:string;at:number}>=[];
  const evidence:Array<any>=[];let persisted=exact(start,60);
  const f=await fixture(t,call=>{
   const instance=call.at<start+17*minute?a:b;
   if(call.count){
    const started=work.get(instance),fresh=started!==undefined&&call.at>=started+groupDuration;
    if(fresh&&started!>=Date.parse(persisted.observedAt))persisted=exact(started!,61);
    const value=call.at-Date.parse(persisted.observedAt)<30*minute?persisted:null;
    const response=json(envelope(call,value));response.headers.set('X-Japan-Count-Instance',instance);return response;
   }
   checkedList(call,params);lists.push({instance,at:call.at});work.set(instance,call.at);
   return json({ok:true,items:[{id:'must-not-replace-loaded-cards'}]});
  });
  const s=await f.mount(props(params,exact(start,60),48));
  for(const offset of [15,17,25,30,31,34]){
   await f.advance(start+offset*minute+(offset>=30?1:0));
   evidence.push({minute:offset,status:f.view(s).status,total:f.view(s).total??null,
    observedAt:f.view(s).observedAt??null,loaded:f.view(s).loaded,lists:lists.map(x=>({instance:x.instance,minute:(x.at-start)/minute}))});
  }
  console.log('RESTART_WINDOW_EVIDENCE '+JSON.stringify({name,evidence}));
  assert.equal(lists.filter(x=>x.instance===a).length,1,'one ordinary LIST belongs to the first actual serving instance');
  const restarted=lists.filter(x=>x.instance===b);
  assert.equal(restarted.filter(x=>x.at<start+30*minute).length,1,
   'a real new serving instance gets one recovery LIST for the original observation after losing in-flight work');
  assert.ok(restarted.length<=2&&restarted.slice(1).every(x=>x.at>=restarted[0].at+15*minute),
   'a later LIST belongs only to the newly adopted observation, never a retry of the old proof');
  assert.ok(lists.find(x=>x.instance===b)!.at<=start+18*minute,'cache-only polling must notice restart before the old thirty-minute proof expires');
  assert.equal(evidence.find(x=>x.minute===25)!.status,'exact');
  assert.equal(evidence.find(x=>x.minute===25)!.total,61);
  assert.equal(evidence.find(x=>x.minute===30)!.status,'exact');
  assert.equal(f.view(s).status,'exact');assert.equal(f.view(s).total,61);assert.equal(f.view(s).loaded,48);
  assert.ok(Date.parse(f.view(s).observedAt)>=start+17*minute);
  f.unmount(s);
 });
});


test('serving-instance recovery never repeats a consumed instance and bounds the history for one original observation',async t=>{
 const cases=[
  {name:'same instance',hint:(at:number)=>'a'.repeat(32),expected:1},
  {name:'A then B then A',hint:(at:number)=>(at>=start+17*minute&&at<start+20*minute?'b':'a').repeat(32),expected:2},
  {name:'more than six distinct instances',hint:(at:number)=>Math.max(1,Math.floor((at-start)/minute)-14).toString(16).padStart(32,'0'),expected:6},
 ];
 for(const scenario of cases)await t.test(scenario.name,async t=>{
  const instances:string[]=[];
  const f=await fixture(t,call=>{
   const instance=scenario.hint(call.at);
   if(call.count){const r=json(envelope(call,call.at<start+30*minute?exact():null));r.headers.set('X-Japan-Count-Instance',instance);return r;}
   checkedList(call);instances.push(instance);return json({ok:false},403);
  });
  const s=await f.mount(props());await f.advance(start+34*minute+1);
  assert.equal(instances.length,scenario.expected);
  assert.equal(new Set(instances).size,instances.length,'an instance cannot recover twice even after a denied LIST or A-to-B-to-A alternation');
  assert.equal(f.view(s).total,undefined);assert.equal(f.view(s).loaded,48);
  f.unmount(s);const reads=f.calls.length;await f.advance(start+100*minute);assert.equal(f.calls.length,reads);assert.equal(f.timers(),0);
 });
});

test('a consumed headerless attempt binds its first known instance without replaying the ordinary LIST',async t=>{
 const lists:number[]=[];
 const f=await fixture(t,call=>{
  if(call.count){
   const r=json(envelope(call,call.at<start+30*minute?exact():null));
   if(call.at>=start+25*minute)r.headers.set('X-Japan-Count-Instance',(call.at<start+27*minute?'a':'b').repeat(32));
   return r;
  }
  checkedList(call);lists.push(call.at);return json({ok:true,items:[]});
 });
 await f.mount(props());await f.advance(start+31*minute+1);
 assert.deepEqual(lists.map(at=>(at-start)/minute),[15,27],
  'first known A consumes the unknown legacy identity; only independently observed new B gets a new LIST');
});

test('missing or malformed instance hints preserve the legacy cadence and cannot create another LIST',async t=>{
 for(const hint of [null,'','a'.repeat(31),'a'.repeat(33),'A'.repeat(32),'not-a-server-instance'])await t.test(String(hint),async t=>{
  const f=await fixture(t,call=>{
   if(call.count){const r=json(envelope(call,call.at<start+30*minute?exact():null));if(hint!==null)r.headers.set('X-Japan-Count-Instance',hint);return r;}
   checkedList(call);return json({ok:true,items:[]});
  });
  await f.mount(props());await f.advance(start+31*minute+1);
  assert.deepEqual(f.calls.filter(c=>c.count).map(c=>c.at-start),[15*minute,25*minute,30*minute+1,31*minute+1]);
  assert.equal(f.calls.filter(c=>!c.count).length,1);
 });
});

test('an instance header on a denied mismatched or refused COUNT never authorizes recovery or fast polling',async t=>{
 const cases:Record<string,(call:Call)=>Response>={
  denied:call=>json(envelope(call),403),
  wrong_query:call=>json({...envelope(call),requestedQueryHash:'0'.repeat(64)}),
  refusal:call=>json({...envelope(call),reason:'visitor_restricted'}),
  unknown_field:call=>json({...envelope(call),extra:true}),
 };
 for(const [name,reply] of Object.entries(cases))await t.test(name,async t=>{
  const f=await fixture(t,call=>{const r=reply(call);r.headers.set('X-Japan-Count-Instance','a'.repeat(32));return r;});
  await f.mount(props());await f.advance(start+31*minute+1);
  assert.deepEqual(f.calls.filter(c=>c.count).map(c=>c.at-start),[15*minute,25*minute,30*minute+1,31*minute+1]);
  assert.equal(f.calls.filter(c=>!c.count).length,0);
 });
});

test('instance hints do not expand Green FWD unfiltered or unsupported selections into automatic LIST recovery',async t=>{
 const cases=[
  ['Green',{...selection,stock:'green'}],
  ['FWD',{...selection,drive:'fwd'}],
  ['unfiltered',{market:'japan',city:'Новокузнецк'}],
  ['unsupported membership',{market:'japan',city:'Новокузнецк',powerTo:'160',budgetTo:'5000000'}],
 ] as const;
 for(const [name,params] of cases)await t.test(name,async t=>{
  const f=await fixture(t,call=>{
   const r=json(envelope(call,call.at<start+30*minute?exact():null));r.headers.set('X-Japan-Count-Instance','a'.repeat(32));return r;
  });
  const s=await f.mount(props(params));await f.advance(start+31*minute+1);
  assert.ok(f.calls.every(c=>c.count));assert.equal(f.calls.length,3,'other selections retain their prior first three COUNT times');
  assert.ok(f.calls.every(c=>!c.url.searchParams.has('derivedOnly')));
  assert.deepEqual(f.calls.map(c=>c.at-start),[25*minute,30*minute+1,31*minute+1]);
  assert.equal(f.view(s).total,undefined);assert.equal(f.view(s).loaded,48);
 });
});

test('late Toyota count reaches a mounted fourth filter without additional LIST or supplier reads',async t=>{
 const f=await fixture(t,call=>{
  assert.equal(call.url.searchParams.get('derivedOnly'),'1');
  return json(envelope(call,call.at<start+5000?null:exact(start,13328)));
 });
 const s=await f.mount(props(selection,exact(start,42036)));
 await f.update(s,props({...selection,make:'Toyota'},null,17));
 assert.equal(f.view(s).total,undefined);
 await f.advance(start+12000);
 assert.equal(f.view(s).total,13328);
 assert.equal(f.view(s).loaded,17);
 assert.ok(f.calls.length>=2&&f.calls.every(c=>c.count&&c.url.searchParams.get('make')==='Toyota'));
 const n=f.calls.length;await f.advance(start+3*minute);assert.equal(f.calls.length,n);
});

test('switching model cancels the old wait and accepts only a matching exact result',async t=>{
 const f=await fixture(t,c=>json(envelope(c,c.url.searchParams.get('model')==='Vitz'?exact(start,321):null)));
 const s=await f.mount(props({...selection,make:'Toyota'},null));
 await f.advance(start+2000);
 await f.update(s,props({...selection,make:'Toyota',model:'Vitz',yearFrom:'2015'},null));
 await f.advance(start+30000);
 assert.equal(f.view(s).total,321);
 assert.ok(f.calls.every(c=>c.count&&c.url.searchParams.get('derivedOnly')==='1'));
 assert.equal(f.calls.filter(c=>!c.url.searchParams.has('model')).length,1);
});

test('narrow count recovery stops on a mismatched response or exhausted retries',async t=>{
 const f=await fixture(t,c=>json({...envelope(c),...(c.url.searchParams.has('model')?{requestedQueryHash:'0'.repeat(64)}:{})}));
 const s=await f.mount(props({...selection,make:'Toyota',model:'Vitz'},null));
 await f.advance(start+minute);assert.equal(f.calls.length,1);
 await f.update(s,props({...selection,make:'Honda'},null));
 await f.advance(start+5*minute);assert.equal(f.calls.length,8);
 assert.equal(f.view(s).total,undefined);assert.equal(f.timers(),0);
});

import {needsJapanFirstCards} from '../apps/web/components/catalog/japan-count-request';
test('C-HR: 532 matches, two empty windows then cards stop the search',()=>{
 const pages=Array.from({length:4},(_,i)=>({page:i+1,cursor:i?'pos'+i:undefined,nextCursor:'pos'+(i+1),cleanScan:true,hasMore:true}));
 const need=(n:number,rows=0)=>needsJapanFirstCards(true,1,532,rows,pages.slice(0,n));
 assert.equal(need(1),true);assert.equal(need(2),true);assert.equal(need(3,24),false);assert.equal(need(4),true);
 for(const change of [{cleanScan:false},{hasMore:false},{nextCursor:''},{cursor:'pos1'}])
  assert.equal(needsJapanFirstCards(true,1,532,0,[{...pages[0],...change}]),false);
 assert.equal(needsJapanFirstCards(true,1,null,0,pages.slice(0,1)),true);
 assert.equal(needsJapanFirstCards(true,1,0,0,pages.slice(0,1)),false);
 assert.equal(needsJapanFirstCards(false,1,532,0,pages.slice(0,1)),false);
 assert.equal(needsJapanFirstCards(true,2,532,0,pages.slice(0,1)),false);
});


for(const mode of ['normal','partial','stale','interrupted','selectionIncomplete','limit','error'])test('Japan empty grid continuation '+mode,async t=>{
 const prior=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{configurable:true,value:{addEventListener(){},removeEventListener(){}}});
 const f=await fixture(t,call=>{
 const page=Number(call.url.searchParams.get('page'));
 return Response.json({page,items:mode==='normal'&&page===3?[{id:'chr'}]:[],total:null,scanLimited:true,hasMore:true,nextCursor:'pos'+page,[mode]:true},{status:mode==='error'?503:200});
 },true);
 t.after(()=>{if(prior)Object.defineProperty(globalThis,"document",prior);else delete (globalThis as any).document;});
 const s=await f.mount({query:{...selection,make:'Toyota',model:'C-HR'},initialPage:1,initialCount:0,initialTotal:532,initialCards:[],initialNextCursor:'pos1',initialScanLimited:true,initialHasMore:true,initialPageKey:'key'});
 await f.advance(start+5000);
 assert.deepEqual(f.calls.map(c=>c.url.searchParams.get('after')),mode==='normal'?['pos1','pos2']:mode==='limit'?Array.from({length:8},(_,i)=>'pos'+(i+1)):['pos1']);
 assert.equal(s.tree.props['data-catalog-loaded-count'],mode==='normal'?1:0);
});

for(const query of [
 {market:'japan',make:'Honda',model:'Fit',yearFrom:'2018',drive:'awd'},
 {market:'japan',make:'Subaru',powerTo:'160',hideSanctioned:'1'},
 {market:'japan',drive:'awd',fuel:'hybrid',yearTo:'2024'},
 {market:'japan',make:'Nissan',model:'Note',after:'prior',page:'2'},
 {market:'japan',make:'Suzuki',model:'Jimny',chassis:'JB64W'},
])test('Japan first results without waiting for COUNT '+JSON.stringify(query),async t=>{
 const prior=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{configurable:true,value:{addEventListener(){},removeEventListener(){}}});
 const first=Number(query.page||1);
 const f=await fixture(t,call=>{
  const page=Number(call.url.searchParams.get('page'));
  return Response.json({page,items:page===first+5?[{id:'match'}]:[],total:null,scanLimited:true,hasMore:true,nextCursor:'pos'+page});
 },true);
 t.after(()=>{if(prior)Object.defineProperty(globalThis,'document',prior);else delete (globalThis as any).document;});
 const s=await f.mount({query,initialPage:first,initialCount:0,initialTotal:null,initialCards:[],initialNextCursor:'pos'+first,initialScanLimited:true,initialHasMore:true,initialPageKey:'key'});
 await f.advance(start+5000);
 assert.equal(f.calls.length,5);
 for(const [i,call] of f.calls.entries()){
  for(const [k,v] of Object.entries(query))if(k!=='after'&&k!=='page')assert.equal(call.url.searchParams.get(k),v);
  assert.equal(call.url.searchParams.get('after'),'pos'+(first+i));
 }
 assert.equal(s.tree.props['data-catalog-loaded-count'],1);
});

for(const params of [selection,{...selection,hideSanctioned:undefined},{market:'japan',drive:'awd'},{market:'japan',powerTo:'160',hideSanctioned:'1'}]){
 test('nationwide Japan COUNT after delayed first result '+JSON.stringify(params),async t=>{
  const f=await fixture(t,c=>json(envelope(c,c.at>=start+2000?exact(start,42036):null)));
  const s=await f.mount(props(params,null,17));
  await f.advance(start+1000);
  assert.equal(f.view(s).total,undefined);
  await f.advance(start+2500);
  assert.equal(f.view(s).total,42036);assert.equal(f.view(s).loaded,17);
  assert.equal(f.calls.length,2);
  assert.ok(f.calls.every(c=>c.count&&c.url.searchParams.get('derivedOnly')==='1'&&!c.url.searchParams.has('make')));
 });
}
test('nationwide delayed count cannot replace a newer selection and does not issue LIST',async t=>{
 const f=await fixture(t,c=>json(envelope(c,c.at>start+3*minute?exact(c.at,41022):null)));
 const s=await f.mount(props(selection,null));
 await f.advance(start+4*minute);
 assert.equal(f.view(s).total,41022);
 await f.update(s,props({...selection,make:'Honda'},null));
 assert.equal(f.view(s).total,undefined);
 f.unmount(s);const n=f.calls.length;await f.advance(start+10*minute);
 assert.equal(f.calls.length,n);assert.ok(f.calls.every(c=>c.count&&c.url.searchParams.get('derivedOnly')==='1'));
});
