"use client";
import {useEffect,useMemo,useRef,useState} from 'react';
import {CatalogChevron} from './CatalogChevron';
import {useObservedJapanChassisCodes} from './CatalogChassisContext';
import {CATALOG_PAGE_REQUEST_TIMEOUT_MS} from './page-request-error';
import {checkedJapanChassisOptions,japanChassisOptionsQuery,type JapanChassisOptions} from '@/lib/catalog/japan-chassis-options';

const requests=new Map<string,{at:number;pending:boolean;promise:Promise<JapanChassisOptions>}>();
function loadOptions(query:string){
 const known=requests.get(query);
 if(known&&(known.pending||Date.now()-known.at<30_000))return known.promise;
 // A cold source directory can outlive twelve seconds. Use the catalogue's
 // existing bounded request deadline while already viewed codes stay usable.
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),CATALOG_PAGE_REQUEST_TIMEOUT_MS);
 const promise=fetch(`/api/catalog/source-chassis?${query}`,{cache:'no-store',signal:controller.signal})
  .then(async response=>{
   if(!response.ok)throw Error('chassis_directory_unavailable');
   const result=checkedJapanChassisOptions(await response.json());
   if(!result)throw Error('chassis_directory_invalid');
   if((result.stale||!result.complete)&&requests.get(query)?.promise===promise)requests.delete(query);
   return result;
  }).catch(error=>{if(requests.get(query)?.promise===promise)requests.delete(query);throw error;}).finally(()=>{
   clearTimeout(timer);
   const current=requests.get(query);if(current?.promise===promise)current.pending=false;
  });
 requests.set(query,{at:Date.now(),pending:true,promise});
 while(requests.size>24)requests.delete(requests.keys().next().value!);
 return promise;
}

/** Preserve manual chassis entry while adding source-backed choices only when
 * a Japanese model is selected. No catalogue/list read is performed here. */
export function CatalogChassisSelect({value,make,model,onChange}:{value:string;make:string;model:string;onChange:(value:string)=>void}){
 const root=useRef<HTMLDivElement>(null);
 const [open,setOpen]=useState(false),[search,setSearch]=useState(''),[retry,setRetry]=useState(0);
 const [state,setState]=useState<{query:string|null;loading:boolean;failed:boolean;result:JapanChassisOptions|null}>({query:null,loading:false,failed:false,result:null});
 const query=japanChassisOptionsQuery(make,model);
 const readObservedCodes=useObservedJapanChassisCodes(make,model);
 const observedCodes=readObservedCodes();
 useEffect(()=>{setOpen(false);setSearch('');setState({query,loading:false,failed:false,result:null});},[query]);
 useEffect(()=>{
  if(!open||!query)return;
  let cancelled=false;
  setState({query,loading:true,failed:false,result:null});
  loadOptions(query).then(result=>{if(!cancelled)setState({query,loading:false,failed:false,result});})
   .catch(()=>{if(!cancelled)setState({query,loading:false,failed:true,result:null});});
  return()=>{cancelled=true;};
 },[open,query,retry]);
 useEffect(()=>{
  if(!open)return;
  const pointer=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false);};
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape')setOpen(false);};
  document.addEventListener('pointerdown',pointer);window.addEventListener('keydown',key);
  return()=>{document.removeEventListener('pointerdown',pointer);window.removeEventListener('keydown',key);};
 },[open]);
 const current=state.query===query?state:null;
 const knownCodes=useMemo(()=>[...new Set([...(current?.result?.codes||[]),...observedCodes])]
  .sort((a,b)=>a.localeCompare(b,'en',{numeric:true})),[current?.result,observedCodes]);
 const observedOnly=observedCodes.some(code=>!current?.result?.codes.includes(code));
 const codes=useMemo(()=>{
  const needle=search.trim().toUpperCase();
  return knownCodes.filter(code=>code.toUpperCase().includes(needle));
 },[knownCodes,search]);
 const choose=(code:string)=>{
  // A viewed-card fallback must still be within its original observation
  // window when chosen after an idle tab. Manual entry remains available.
  if(code&&!current?.result?.codes.includes(code)&&!readObservedCodes().includes(code)){setOpen(false);return;}
  onChange(code);setOpen(false);setSearch('');
 };
 return <div ref={root} className={`relative min-w-0 ${open?'z-[235]':'z-0'}`}>
  <div className="ac-filter-control flex h-13 min-w-0 w-full items-center rounded-[15px]">
   <input aria-label="Код кузова" name="chassis" value={value} onChange={event=>onChange(event.target.value.toUpperCase())} placeholder="Код кузова" maxLength={80} className="min-w-0 h-full w-full rounded-[15px] bg-transparent px-3 text-sm font-black outline-none"/>
   {query?<button type="button" aria-label="Выбрать код кузова" aria-expanded={open} onClick={()=>setOpen(current=>!current)} className="flex h-full w-10 shrink-0 items-center justify-center"><CatalogChevron open={open}/></button>:null}
  </div>
  {open&&query?<div className="ac-filter-dropdown absolute left-0 top-[calc(100%+7px)] z-[235] w-[calc(200%+10px)] overflow-hidden rounded-2xl p-2" data-japan-chassis-state={current?.loading?'loading':current?.failed?(knownCodes.length?'partial':'unavailable'):'ready'}>
   <input aria-label="Найти код кузова" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Найти код кузова" className="ac-filter-search mb-1.5 h-10 w-full rounded-xl px-3 text-sm font-bold outline-none"/>
   <div className="ac-hide-scrollbar max-h-72 overflow-y-auto" role="group" aria-label="Коды кузова выбранной модели">
    <button type="button" aria-pressed={!value} onClick={()=>choose('')} className="ac-filter-option flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-bold">Любой код кузова{!value?<span aria-hidden="true">✓</span>:null}</button>
    {codes.map(code=><button key={code} type="button" aria-pressed={value===code} onClick={()=>choose(code)} className={`ac-filter-option flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-bold ${value===code?'is-active':''}`}>{code}{value===code?<span aria-hidden="true">✓</span>:null}</button>)}
    {current?.loading?<p role="status" className="px-3 py-3 text-sm text-[var(--ac-muted)]">Загружаем коды кузова…</p>:null}
    {current?.failed?<button type="button" onClick={()=>setRetry(value=>value+1)} className="ac-filter-option min-h-11 w-full rounded-xl px-3 py-3 text-left text-sm font-bold">{knownCodes.length?'Загрузить полный список':'Не удалось загрузить. Повторить'}</button>:null}
    {!current?.loading&&!current?.failed&&current?.result&&!codes.length?<p className="px-3 py-3 text-sm text-[var(--ac-muted)]">{search.trim()?'Поиск не дал результатов. Можно ввести код вручную.':current.result.complete?'Коды не найдены. Можно ввести код вручную.':'Полный список пока недоступен. Можно ввести код вручную.'}</p>:null}
   </div>
   {observedOnly?<p className="px-3 py-2 text-xs text-[var(--ac-muted)]">Доступны коды из загруженных автомобилей. Полный список может быть шире.</p>:null}
   {current?.failed||current?.result&&!current.result.complete?<p className="px-3 py-2 text-xs text-[var(--ac-muted)]">Можно ввести код кузова вручную.</p>:null}
  </div>:null}
 </div>;
}
