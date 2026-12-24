"use client";
import {useEffect,useMemo,useRef,useState} from 'react';
import {CatalogChevron} from './CatalogChevron';
import {useObservedJapanChassisCodes} from './CatalogChassisContext';
import {CATALOG_PAGE_REQUEST_TIMEOUT_MS} from './page-request-error';
import {checkedJapanChassisOptions,japanChassisOptionsQuery,type JapanChassisOptions} from '@/lib/catalog/japan-chassis-options';
import {filterSelections} from '@/lib/catalog/filter-selections';
import {catalogChassisSelections,CATALOG_CHASSIS_SELECTION_LIMIT as MAX_SELECTED_CODES} from '@/lib/catalog/catalog-filter-query';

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
export function CatalogChassisSelect({value,make,model,stock,onChange}:{stock?:string;value:string;make:string;model:string;onChange:(value:string)=>void}){
 const root=useRef<HTMLDivElement>(null);
 const [open,setOpen]=useState(false),[search,setSearch]=useState(''),[retry,setRetry]=useState(0);
 const [manualValue,setManualValue]=useState(()=>value.replaceAll('|',', '));
 useEffect(()=>{setManualValue(value.replaceAll('|',', '));},[value,make,model]);
 const [state,setState]=useState<{query:string|null;loading:boolean;failed:boolean;result:JapanChassisOptions|null}>({query:null,loading:false,failed:false,result:null});
 const baseQuery=japanChassisOptionsQuery(make,model);
 const query=baseQuery&&stock==='trades'?baseQuery+'&stock=trades':baseQuery;
 const readObservedCodes=useObservedJapanChassisCodes(make,model);
 const observedCodes=readObservedCodes();
 const selected=useMemo(()=>filterSelections(value.toUpperCase()),[value]);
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
 const knownCodes=useMemo(()=>[...new Set([...(current?.result?.codes||[]),...observedCodes].map(code=>code.toUpperCase()))]
  .sort((a,b)=>a.localeCompare(b,'en',{numeric:true})),[current?.result,observedCodes]);
 const observedOnly=observedCodes.some(code=>!current?.result?.codes.some(known=>known.toUpperCase()===code.toUpperCase()));
 const codes=useMemo(()=>{
  const needle=search.trim().toUpperCase();
  return knownCodes.filter(code=>code.toUpperCase().includes(needle));
 },[knownCodes,search]);
 const choose=(code:string)=>{
  const commit=(next:string)=>{setManualValue(next.replaceAll('|',', '));onChange(next);};
  if(!code){commit('');return;}
  if(selected.includes(code)){commit(selected.filter(value=>value!==code).join('|'));return;}
  // A viewed-card fallback must still be within its original observation
  // window when chosen after an idle tab. Manual entry remains available.
  if(selected.length>=MAX_SELECTED_CODES||!current?.result?.codes.some(known=>known.toUpperCase()===code)&&!readObservedCodes().some(known=>known.toUpperCase()===code))return;
  commit([...selected,code].sort().join('|'));
 };
 return <div ref={root} className={`relative min-w-0 ${open?'z-[235]':'z-0'}`}>
  <input type="hidden" name="chassis" value={value}/>
  <div className="ac-filter-control flex h-13 min-w-0 w-full items-center rounded-[15px]">
   <input aria-label="Код кузова" value={manualValue} onChange={event=>{
    const text=event.target.value.toUpperCase(),next=text.replace(/,\s*/g,'|');
    setManualValue(text.replaceAll('|',', '));
    // A trailing comma is an unfinished edit, not a source filter request.
    if(!next.trim()||catalogChassisSelections(next))onChange(next.trim()?next:'');
   }} placeholder="Код кузова" maxLength={MAX_SELECTED_CODES*82-2} className="min-w-0 h-full w-full rounded-[15px] bg-transparent px-3 text-sm font-black outline-none"/>
   {query?<button type="button" aria-label="Выбрать код кузова" aria-expanded={open} onClick={()=>setOpen(current=>!current)} className="flex h-full w-10 shrink-0 items-center justify-center"><CatalogChevron open={open}/></button>:null}
  </div>
  {open&&query?<div className="ac-filter-dropdown absolute left-0 top-[calc(100%+7px)] z-[235] w-[calc(200%+10px)] overflow-hidden rounded-2xl p-2" data-japan-chassis-state={current?.loading?'loading':current?.failed?(knownCodes.length?'partial':'unavailable'):'ready'}>
   <p className="px-3 py-2 text-xs text-[var(--ac-muted)]">Можно выбрать несколько кодов{selected.length?` · Выбрано: ${selected.length}`:''}</p>
   <input aria-label="Найти код кузова" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Найти код кузова" className="ac-filter-search mb-1.5 h-10 w-full rounded-xl px-3 text-sm font-bold outline-none"/>
   <div className="ac-hide-scrollbar max-h-72 overflow-y-auto" role="group" aria-label="Коды кузова выбранной модели">
    <button type="button" aria-pressed={!selected.length} onClick={()=>choose('')} className="ac-filter-option flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-bold">Любой код кузова{!selected.length?<span aria-hidden="true">✓</span>:null}</button>
    {codes.map(code=><label key={code} style={{color:'var(--ac-text)',WebkitTextFillColor:'var(--ac-text)',...(selected.includes(code)?{background:'var(--ac-surface-2)',border:'1px solid var(--ac-public-accent, #ff4650)'}:{})}} className={`ac-filter-option flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm font-bold ${selected.includes(code)?'is-active':''}`}><input type="checkbox" className="h-4 w-4 accent-red-500" checked={selected.includes(code)} disabled={!selected.includes(code)&&selected.length>=MAX_SELECTED_CODES} onChange={()=>choose(code)}/><span>{code}</span></label>)}
    {current?.loading?<p role="status" className="px-3 py-3 text-sm text-[var(--ac-muted)]">Загружаем коды кузова…</p>:null}
    {current?.failed?<button type="button" onClick={()=>setRetry(value=>value+1)} className="ac-filter-option min-h-11 w-full rounded-xl px-3 py-3 text-left text-sm font-bold">{knownCodes.length?'Загрузить полный список':'Не удалось загрузить. Повторить'}</button>:null}
    {!current?.loading&&!current?.failed&&current?.result&&!codes.length?<p className="px-3 py-3 text-sm text-[var(--ac-muted)]">{search.trim()?'Поиск не дал результатов. Можно ввести код вручную.':current.result.complete?'Коды не найдены. Можно ввести код вручную.':'Полный список пока недоступен. Можно ввести код вручную.'}</p>:null}
   </div>
   {selected.length>=MAX_SELECTED_CODES?<p role="status" className="px-3 py-2 text-xs text-[var(--ac-muted)]">Можно выбрать до {MAX_SELECTED_CODES} кодов кузова.</p>:null}
   {observedOnly?<p className="px-3 py-2 text-xs text-[var(--ac-muted)]">Доступны коды из загруженных автомобилей. Полный список может быть шире.</p>:null}
   {current?.failed||current?.result&&!current.result.complete?<p className="px-3 py-2 text-xs text-[var(--ac-muted)]">Можно ввести код кузова вручную.</p>:null}
   <button type="button" onClick={()=>setOpen(false)} className="ac-filter-option min-h-11 w-full rounded-xl px-3 py-2 text-sm font-bold">Готово</button>
  </div>:null}
 </div>;
}
