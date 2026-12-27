"use client";
import {copyShareField,shareMessage} from '../sharing/share-message';
import {SharePhoto} from '../sharing/SharePhoto';
import {useDealerBrowsing} from "@/components/dealers/DealerBrowsingContext";
import {copySelectionText} from "../../lib/dealers/selection-clipboard";
import {PublicSheet} from "../ui/PublicSheet";
import {useShareStatus} from "../ui/useShareStatus";
import {offerShareCity,offerShareTitle,offerShareUrl,preparedGreenShareContext,preparedGeorgiaShareContext} from "../../lib/catalog/offer-share";
import {useState,useRef,useEffect} from "react";
import {createPortal} from "react-dom";
import {offerIdFromPath} from "../../lib/catalog/offer-url";

type ShareSnapshot={key:string;context:string;title:string;inMini:boolean;offerId:string};
type ReadyShare={context:string;url:string;title:string};
function currentShare(dealerId?:string):ShareSnapshot {
  const page=document.querySelector<HTMLElement>("[data-offer-id]");
  const parameters=page?.querySelector<HTMLElement>(".ac-inline-parameters");
  // A missing or invalid calculation does not make the vehicle unshareable.
  // Send its original card without an unfinished estimate or a stale total.
  const unavailable=Boolean(parameters?.dataset.shareError||parameters?.dataset.sharePending);
  const savedVersion=unavailable?undefined:page?.dataset.offerSavedVersion || document.querySelector<HTMLElement>("[data-offer-saved-version]")?.dataset.offerSavedVersion;
  const target=new URL(offerShareUrl(window.location.href,document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href||null,savedVersion));
  const georgia=preparedGeorgiaShareContext(target.pathname,'georgia',parameters?.dataset.sharePreparedGeorgia);
  if(georgia)for(const [key,value] of Object.entries(georgia))target.searchParams.set(key,value);
  const green=preparedGreenShareContext(target.pathname,'green',parameters?.dataset.sharePreparedGreen);
  if(green)for(const [key,value] of Object.entries(green))target.searchParams.set(key,value);
  const draftCity=parameters?.dataset.shareCity;
  if(draftCity!==undefined){
    const city=offerShareCity(draftCity);
    if(city)target.searchParams.set('city',city);else target.searchParams.delete('city');
  }
  target.searchParams.set('share','3');
  const estimate=unavailable?undefined:parameters?.dataset.shareEstimate;
  if(unavailable){for(const key of ['estimate','calculation','direct','powerHp'])target.searchParams.delete(key);}
  else {
    if(savedVersion||(parameters&&!estimate))target.searchParams.delete('estimate');
    if(estimate&&!savedVersion){target.searchParams.delete('calculation');target.searchParams.delete('direct');target.searchParams.set('estimate',estimate);}
  }
  if(dealerId)target.searchParams.set('dealer',dealerId);
  const price=parameters?.querySelector('.ac-offer-price-panel .ac-price')?.textContent;
  const totalRub=unavailable?null:price?(price.includes('₽')?Number(price.replace(/[^\d,.-]/g,'').replace(',','.')):null):parameters?null:Number(page?.dataset.offerPriceRub);
  const title=page?.dataset.offerShareName?offerShareTitle({
    title:page.dataset.offerShareName,
    year:unavailable?undefined:parameters?.dataset.shareYear||page.dataset.offerShareYear,
    engineCc:unavailable?undefined:parameters?.dataset.shareEngineCc||page.dataset.offerShareEngineCc,
    fuel:unavailable?undefined:parameters?.dataset.shareFuel||page.dataset.offerShareFuel,totalRub,
  }):unavailable?'Автомобиль — цена уточняется':document.title;
  const inMini=document.documentElement.dataset.miniapp==='true';
  const offerId=page?.dataset.offerId||(target.pathname.startsWith('/cars/offer/')?offerIdFromPath(target.pathname):'');
  const key=JSON.stringify({path:target.pathname+target.search,mini:inMini});
  return {key,context:JSON.stringify([key,title]),title,inMini,offerId};
}

export function ShareLinkButton({className = "", compactMobile = false, iconOnly = false}: {className?: string; compactMobile?: boolean; iconOnly?: boolean}) {
  const dealer=useDealerBrowsing();
  const dealerId=dealer&&!dealer.preview?dealer.id:undefined;
  const [status,setStatus]=useShareStatus();
  const [ready,setReady]=useState<ReadyShare|null>(null);
  const [busy,setBusy]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  const sharing=useRef(false);
  const prepared=useRef<{key:string;url:string}|null>(null);
  useEffect(()=>{
    if(!ready)return;
    const changed=()=>{if(currentShare(dealerId).context!==ready.context){setReady(null);setStatus('');}};
    const observer=new MutationObserver(changed);
    const page=document.querySelector('[data-offer-id]');
    if(page)observer.observe(page,{attributes:true,childList:true,subtree:true,characterData:true});
    window.addEventListener('popstate',changed);
    return()=>{observer.disconnect();window.removeEventListener('popstate',changed);};
  },[ready,dealerId]);
  async function share(copyOnly=false,nativeFirst=false) {
    if(sharing.current)return;
    sharing.current=true;setBusy(true);
    try {
      const snapshot=currentShare(dealerId);
      const isCurrent=()=>Boolean(trigger.current?.isConnected)&&currentShare(dealerId).context===snapshot.context;
      const cached=prepared.current?.key===snapshot.key;
      setStatus('Готовим ссылку…');
      let url:string;
      if(cached)url=prepared.current!.url;
      else try {
        const response=await fetch('/api/share',{method:'POST',headers:{'Content-Type':'application/json'},body:snapshot.key,signal:AbortSignal.timeout(12000)});
        const result=await response.json();
        if(!response.ok||!/^\/s\/[A-Za-z0-9_-]{16}$/.test(result.path))throw Error('share_failed');
        url=new URL(result.path+"?v=6",window.location.origin).toString();
        prepared.current={key:snapshot.key,url};
      }catch{setStatus('Не удалось сократить ссылку. Нажмите ещё раз');return;}
      if(!isCurrent()){setReady(null);setStatus('Параметры изменились. Поделитесь ещё раз');return;}
      const message=shareMessage(snapshot.title,url);
      setReady({context:snapshot.context,url,title:snapshot.title});
      const copy=async()=>{
        const copied=await copySelectionText(message,{synchronousFirst:cached,isCurrent});
        if(isCurrent())setStatus(copied?'Ссылка и подпись скопированы':'Ссылка готова. Скопируйте её из поля или нажмите «Копировать» ещё раз');
        return copied;
      };
      const desktop=window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      if(copyOnly){await copy();return;}
      let copyAttempted=false;
      if(!nativeFirst&&(desktop||(snapshot.inMini&&snapshot.offerId))){copyAttempted=true;if(await copy()||!isCurrent())return;}
      if(navigator.share){
        try{await navigator.share({title:snapshot.title,text:message});if(isCurrent())setStatus('');return;}
        catch(error){
          if((error as Error).name==='AbortError'){if(isCurrent())setStatus('');return;}
          if(!isCurrent())return;
        }
      }
      if(!copyAttempted)await copy();
    }finally{sharing.current=false;setBusy(false);}
  }
  const button=iconOnly?<button ref={trigger} type="button" onClick={()=>void share()} className={className} aria-label="Поделиться автомобилем" title={status||'Поделиться автомобилем'}><svg width="23" height="23" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12v8h16v-8M12 16V3m-5 5 5-5 5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg><span className="sr-only" aria-live="polite">{status}</span></button>:
    <button ref={trigger} type="button" onClick={()=>void share()} className={`relative min-w-0 ${className}`}><svg className={`pointer-events-none absolute left-4 shrink-0 xl:left-5 ${compactMobile?'hidden md:block':'block'}`} width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12v8h16v-8M12 16V3m-5 5 5-5 5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg><span className={`min-w-0 text-center text-[13px] sm:text-sm md:text-base ${status?'':'whitespace-nowrap'}`} aria-live="polite">{status||(compactMobile?<><span className="md:hidden">Поделиться</span><span className="hidden md:inline">Поделиться ссылкой</span></>:'Поделиться ссылкой')}</span></button>;
  const readyContent=ready&&
    <div className="space-y-4 p-5">
      <p className="text-sm font-semibold">{ready.title}</p>
      <input aria-label="Ссылка на автомобиль" readOnly title="Копировать с подписью" onCopy={event=>copyShareField(event,ready.title)} value={ready.url} onFocus={e=>e.currentTarget.select()} onClick={e=>e.currentTarget.select()} className="w-full min-w-0 rounded-xl border border-[var(--ac-border)] bg-[var(--ac-surface-2)] p-3 text-base"/>
      <div className="flex flex-wrap gap-3"><button type="button" disabled={busy} onClick={()=>void share(true)} className="min-h-11 rounded-xl bg-[#00A2E8] px-5 font-bold text-white disabled:opacity-50">Копировать</button>{typeof navigator.share==='function'&&<button type="button" disabled={busy} onClick={()=>void share(false,true)} className="min-h-11 rounded-xl bg-[var(--ac-surface-2)] px-5 font-bold disabled:opacity-50">Отправить</button>}<SharePhoto key={ready.context} url={ready.url} title={ready.title}/></div>
      {status&&<p role="status" className="text-sm">{status}</p>}
    </div>;
  // The photo viewer owns its native dialog and its scroll lock. Keep this
  // panel in that top layer instead of opening a hidden, independently locked sheet.
  const ownerDialog=ready?trigger.current?.closest<HTMLDialogElement>('dialog'):null;
  return <>{button}{ready&&(ownerDialog?createPortal(
    <section role="region" aria-label="Ссылка на автомобиль" className="absolute inset-x-4 bottom-4 z-20 mx-auto max-h-[calc(100dvh-96px)] max-w-[620px] overflow-y-auto rounded-[24px] bg-[var(--ac-surface)] text-[var(--ac-text)] shadow-2xl">
      <header className="flex items-center justify-between gap-4 border-b border-[var(--ac-border)] px-5 py-3"><h2 className="font-bold">Ссылка на автомобиль</h2><button type="button" onClick={()=>setReady(null)} aria-label="Закрыть ссылку на автомобиль" className="min-h-11 min-w-11 rounded-full bg-[var(--ac-surface-2)] text-xl">×</button></header>
      {readyContent}
    </section>,ownerDialog):<PublicSheet title="Ссылка на автомобиль" onClose={()=>setReady(null)} maxWidth={620}>{readyContent}</PublicSheet>)}</>;
}
