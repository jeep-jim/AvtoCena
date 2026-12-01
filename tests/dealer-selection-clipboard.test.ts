import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const buildPromise=build({entryPoints:['apps/web/components/dealers/DealerSelectionShare.tsx'],bundle:true,platform:'node',format:'cjs',jsx:'automatic',write:false,external:['react','react/jsx-runtime'],tsconfig:'apps/web/tsconfig.json',plugins:[{name:'selection-draft-fixture',setup(builder){
 builder.onResolve({filter:/^@\/lib\/dealers\/selection-draft$/},()=>({path:'draft',namespace:'fixture'}));
 builder.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:"export const emptySelectionDraft={title:'Подборка для клиента',textOpen:true,dismissed:null,opened:true};export const readSelectionDraft=()=>emptySelectionDraft;export const saveSelectionDraft=()=>{};"}));
}}]});

function descendants(node:any):any[]{
 if(Array.isArray(node))return node.flatMap(descendants);
 if(!node||typeof node!=='object')return [];
 return [node,...descendants(node.props?.children)];
}
async function harness({touch=false,native,clipboard}:{touch?:boolean;native?:(value:any)=>Promise<void>;clipboard?:{writeText:(value:string)=>Promise<void>}}={}){
 const built=await buildPromise;
 const original=new Map<string,PropertyDescriptor|undefined>();
 const setGlobal=(key:string,value:unknown)=>{if(!original.has(key))original.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});};
 const requests:any[]=[],slots:any[]=[],frames:((time:number)=>void)[]=[];let cursor=0,tree:any;
 let requestGate:Promise<void>|null=null;
 setGlobal('window',{matchMedia:()=>({matches:!touch})});
 setGlobal('location',{origin:'https://avtocena.com'});
 setGlobal('navigator',{share:native,clipboard});
 setGlobal('requestAnimationFrame',(callback:(time:number)=>void)=>{frames.push(callback);return frames.length;});
 setGlobal('fetch',async(_url:unknown,init:any)=>{requests.push(JSON.parse(init.body));const index=requests.length;if(requestGate)await requestGate;return {ok:true,json:async()=>({path:'/s/'+String(index).padStart(16,'0')})};});
 const react={
  ...require('react'),
  useState:(initial:any)=>{const index=cursor++;if(!(index in slots))slots[index]=typeof initial==='function'?initial():initial;return [slots[index],(next:any)=>{slots[index]=typeof next==='function'?next(slots[index]):next;}];},
  useRef:(initial:any)=>{const index=cursor++;if(!(index in slots))slots[index]={current:initial};return slots[index];},
  useId:()=>{cursor++;return 'selection-title';},useEffect:()=>{},useLayoutEffect:()=>{}
 };
 const mod={exports:{} as any};
 new Function('require','module','exports',built.outputFiles[0].text)((id:string)=>id==='react'?react:require(id),mod,mod.exports);
 const render=()=>{cursor=0;tree=mod.exports.DealerSelectionShare({dealerId:'external',initialQuery:'make=Audi&city=Новокузнецк&budget=2500000'});return tree;};
 const nodes=()=>descendants(render());
 const send=()=>nodes().find(node=>node.type==='button'&&node.props.className==='dealer-selection-send');
 const copy=()=>nodes().find(node=>node.type==='button'&&node.props.children==='Копировать');
 const field=()=>nodes().find(node=>node.type==='input'&&node.props['aria-label']==='Ссылка на подборку');
 const status=()=>nodes().find(node=>node.props?.role==='status')?.props.children||'';
 const flush=async()=>{for(let tick=0;tick<100;tick++){await new Promise<void>(resolve=>setImmediate(resolve));if(!send().props.disabled)return;}throw Error('fixture_share_not_finished');};
 return {requests,render,send,copy,field,status,flush,nextFrame(){for(const callback of frames.splice(0))callback(0);},
  title(value:string){nodes().find(node=>node.type==='input'&&node.props['aria-label']==='Название подборки').props.onChange({target:{value}});render();},
  gate(value:Promise<void>|null){requestGate=value;},
  clipboard(value:any){(globalThis as any).navigator.clipboard=value;},
  restore(){for(const [key,descriptor] of original){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete (globalThis as any)[key];}}
 };
}

test('denied clipboard exposes only the prepared URL and retries without creating another link',async()=>{
 const attempts:string[]=[];
 const h=await harness({clipboard:{writeText:async url=>{attempts.push(url);throw new DOMException("Failed to execute 'writeText' on 'Clipboard': Write permission denied.",'NotAllowedError');}}});
 try{
  h.send().props.onClick();await h.flush();
  const url=h.field().props.value;assert.match(url,/^https:\/\/avtocena\.com\/s\/[A-Za-z0-9_-]{16}$/);assert.equal(h.field().props.readOnly,true);
  assert.deepEqual(attempts,[url]);assert.equal(h.requests.length,1);assert.equal(h.requests[0].title,'Подборка для клиента');assert.equal(h.requests[0].mini,false);
  const target=new URL(h.requests[0].path,'https://avtocena.com');assert.equal(target.searchParams.get('make'),'Audi');assert.equal(target.searchParams.get('city'),'Новокузнецк');assert.equal(target.searchParams.get('budget'),'2500000');assert.equal(target.hash,'#catalog');
  assert.doesNotMatch(h.status(),/writeText|Clipboard|permission|Ссылка скопирована/);
  h.copy().props.onClick();await h.flush();assert.equal(h.field().props.value,url);assert.equal(h.requests.length,1);assert.deepEqual(attempts,[url,url]);
  h.clipboard({writeText:async(value:string)=>{attempts.push(value);}});h.copy().props.onClick();await h.flush();
  assert.equal(h.field(),undefined);assert.equal(h.status(),'Ссылка скопирована');assert.deepEqual(attempts,[url,url,url]);assert.equal(h.requests.length,1);
 }finally{h.restore();}
});

test('missing clipboard stays usable and changing the custom title invalidates its prepared fallback',async()=>{
 const h=await harness();
 try{
  h.send().props.onClick();await h.flush();const previous=h.field().props.value;
  assert.doesNotMatch(h.status(),/TypeError|undefined|writeText|Ссылка скопирована/);
  h.title('Новая подпись');assert.equal(h.field(),undefined);
  h.send().props.onClick();await h.flush();assert.notEqual(h.field().props.value,previous);assert.equal(h.requests.length,2);assert.equal(h.requests[1].title,'Новая подпись');
 }finally{h.restore();}
});

test('native permission denial falls back on every attempt; native cancellation never copies',async()=>{
 const native:any[]=[],copied:string[]=[];let cancel=false;
 const h=await harness({touch:true,native:async value=>{native.push(value);throw new DOMException('Native error',cancel?'AbortError':'NotAllowedError');},clipboard:{writeText:async url=>{copied.push(url);throw new DOMException('Clipboard error','NotAllowedError');}}});
 try{
  h.send().props.onClick();await h.flush();const url=h.field().props.value;
  h.send().props.onClick();await h.flush();assert.deepEqual(native,[{url},{url}]);assert.deepEqual(copied,[url,url]);assert.equal(h.requests.length,1);
  h.copy().props.onClick();await h.flush();assert.deepEqual(native,[{url},{url}]);assert.deepEqual(copied,[url,url,url]);
  cancel=true;h.send().props.onClick();await h.flush();assert.deepEqual(native,[{url},{url},{url}]);assert.deepEqual(copied,[url,url,url]);assert.equal(h.status(),'');assert.equal(h.requests.length,1);
 }finally{h.restore();}
});

test('an in-flight link for an old custom title is neither copied nor exposed after the title changes',async()=>{
 const copied:string[]=[];const h=await harness({clipboard:{writeText:async url=>{copied.push(url);}}});
 try{
  let release!:()=>void;h.gate(new Promise<void>(resolve=>release=resolve));
  h.send().props.onClick();h.title('Изменённая подпись');release();h.gate(null);await h.flush();
  assert.deepEqual(copied,[]);assert.equal(h.field(),undefined);assert.equal(h.requests.length,1);
  h.send().props.onClick();await h.flush();assert.equal(copied.length,1);assert.equal(h.requests[1].title,'Изменённая подпись');assert.equal(h.status(),'Ссылка скопирована');
 }finally{h.restore();}
});

test('manual link selection waits for the next frame and ignores a removed or unfocused field',async()=>{
 const h=await harness();
 try{
  h.send().props.onClick();await h.flush();
  let selections=0;const document={activeElement:null as unknown};
  const field={isConnected:true,ownerDocument:document,select(){selections++;}};document.activeElement=field;
  const event:{currentTarget:typeof field|null}={currentTarget:field};
  h.field().props.onClick(event);event.currentTarget=null;
  assert.equal(selections,0);h.nextFrame();assert.equal(selections,1);
  h.field().props.onClick({currentTarget:field});document.activeElement={};
  h.nextFrame();assert.equal(selections,1);
  document.activeElement=field;h.field().props.onClick({currentTarget:field});field.isConnected=false;
  h.nextFrame();assert.equal(selections,1);
 }finally{h.restore();}
});
