"use client";
import {useEffect,useState} from "react";
import {usePathname} from "next/navigation";

const key="avtocena.catalog.motion.v1";
const change="ac-motion-change";
const reduced="(prefers-reduced-motion: reduce)";
function enabled(){
  try{return localStorage.getItem(key)!=="off"}catch{return true}
}
export function MotionToggle(){
  const [on,setOn]=useState(true);
  const [quiet,setQuiet]=useState(false);
  useEffect(()=>{
    const media=matchMedia(reduced);
    const sync=()=>{setQuiet(media.matches);setOn(enabled())};
    sync();
    media.addEventListener("change",sync);
    window.addEventListener("storage",sync);
    return ()=>{media.removeEventListener("change",sync);window.removeEventListener("storage",sync)};
  },[]);
  return <button type="button" role="switch" aria-checked={on&&!quiet} disabled={quiet}
    className="col-span-2 flex min-h-11 items-center gap-2 text-[var(--ac-text)]"
    onClick={()=>{
      try{localStorage.setItem(key,on?"off":"on")}catch{}
      window.dispatchEvent(new CustomEvent(change,{detail:!on}));
      setOn(!on);
    }}>Анимации <span aria-hidden="true" className="text-[var(--ac-muted)]">{quiet?"выкл. в системе":on?"вкл.":"выкл."}</span></button>
}

type Trip={from:string;to:string;rect:DOMRect;gallery?:DOMRect;time:number};
let trip:Trip|undefined;
const offer='/cars/offer/';
const gallery='.ac-offer-page button[aria-label="Открыть фотографии автомобиля"]';
const active=new Set<Animation>();
function fly(el:HTMLElement,from:DOMRect,to:DOMRect){
  if(!el.animate||!from.width||!to.width||to.bottom<0||to.top>innerHeight)return;
  const dx=from.left+from.width/2-to.left-to.width/2;
  const dy=from.top+from.height/2-to.top-to.height/2;
  const scale=Math.min(2.4,Math.max(.32,from.width/to.width));
  const a=el.animate([
    {transform:'translate('+dx+'px,'+dy+'px) scale('+scale+')',opacity:.4},
    {transform:'none',opacity:1}
  ],{duration:180,easing:'cubic-bezier(.2,.78,.24,1)'});
  a.id='ac-card-motion';
  active.add(a);
  a.onfinish=a.oncancel=()=>active.delete(a);
}
export function CatalogMotion(){
  const path=usePathname();
  useEffect(()=>{
    const root=document.documentElement;
    const media=matchMedia(reduced);
    const sync=(ev?:Event)=>{
      const allow=ev instanceof CustomEvent?ev.detail:enabled();
      if(allow&&!media.matches)root.dataset.acMotion="on";
      else{delete root.dataset.acMotion;trip=undefined;active.forEach(a=>a.cancel())}
    };
    sync();
    const click=(e:MouseEvent)=>{
      if(!root.dataset.acMotion||e.button||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||!(e.target instanceof Element))return;
      const link=e.target.closest<HTMLAnchorElement>('article a[href*="/cars/offer/"]');
      if(!link||link.target==="_blank"||link.origin!==location.origin)return;
      const box=link.closest('article')||link;
      trip={from:location.pathname,to:link.pathname,rect:box.getBoundingClientRect(),time:Date.now()};
    };
    // Only observe the direct parent of a visible panel, never the catalog tree.
    let origin:{x:number;y:number;time:number}|undefined;
    const point=(e:PointerEvent)=>{origin={x:e.clientX,y:e.clientY,time:Date.now()}};
    const watchers=new Set<MutationObserver>();
    const entering=(e:AnimationEvent)=>{
      if(e.animationName!=="ac-open-panel"||!(e.target instanceof HTMLElement))return;
      const panel=e.target;
      const host=panel.parentElement;
      if(!host)return;
      const box=panel.getBoundingClientRect();
      const anchor=origin&&Date.now()-origin.time<400?
        Math.round(origin.x-box.left)+"px "+Math.round(origin.y-box.top)+"px":"50% 0";
      panel.style.transformOrigin=anchor;
      const wrapper=host.matches('[data-model-picker],[data-city-picker],[aria-label="Выбор марки"],.ac-mobile-filter-backdrop')?host:panel;
      if(!wrapper.parentElement)return;
      if(watchers.size>12){watchers.forEach(o=>o.disconnect());watchers.clear()}
      const observer=new MutationObserver(()=>{
        if(wrapper.isConnected)return;
        observer.disconnect();watchers.delete(observer);
        if(!root.dataset.acMotion||!document.body.animate||!box.width||!box.height)return;
        // Feedback only: no data, images, handlers or focus targets survive dismissal.
        const surface=document.createElement("div");
        surface.setAttribute("aria-hidden","true");
        Object.assign(surface.style,{position:"fixed",left:box.left+"px",top:box.top+"px",width:box.width+"px",height:box.height+"px",
          borderRadius:"18px",background:"var(--ac-surface)",pointerEvents:"none",zIndex:"25001",transformOrigin:anchor});
        document.body.appendChild(surface);
        const a=surface.animate([{opacity:.44,transform:"scale(1)"},{opacity:0,transform:"scale(.85)"}],{duration:110,easing:"ease-out"});
        active.add(a);
        a.onfinish=a.oncancel=()=>{surface.remove();active.delete(a)};
      });
      observer.observe(wrapper.parentElement,{childList:true});
      watchers.add(observer);
    };
    document.addEventListener("pointerdown",point,true);
    document.addEventListener("animationstart",entering);
    document.addEventListener("click",click,true);
    window.addEventListener(change,sync);
    window.addEventListener("storage",sync);
    media.addEventListener("change",sync);
    return ()=>{
      watchers.forEach(o=>o.disconnect());
      document.removeEventListener("pointerdown",point,true);
      document.removeEventListener("animationstart",entering);
      document.removeEventListener("click",click,true);
      window.removeEventListener(change,sync);
      window.removeEventListener("storage",sync);
      media.removeEventListener("change",sync);
      delete root.dataset.acMotion;
    };
  },[]);
  useEffect(()=>{
    const state=trip;
    if(!state||!path||!document.documentElement.dataset.acMotion)return;
    const back=path===state.from?state.gallery:undefined;
    if(!back&&(!path.includes(offer)||path.split(offer)[1].split('/')[0]!==state.to.split(offer)[1]?.split('/')[0]||Date.now()-state.time>20000)){trip=undefined;return}
    let frame=0,timer=0;
    const deadline=performance.now()+12000;
    const retry=()=>{
      if(performance.now()<deadline)timer=window.setTimeout(()=>{frame=requestAnimationFrame(play)},80);
    };
    const play=()=>{
      if(trip!==state)return;
      const link=back?document.querySelector<HTMLAnchorElement>('article a[href^="'+CSS.escape(state.to)+'"]'):null;
      const el=back?link?.closest<HTMLElement>("article"):document.querySelector<HTMLElement>(gallery);
      if(!el){retry();return}
      const rect=el.getBoundingClientRect();
      if(!rect.width||!rect.height||rect.bottom<0||rect.top>innerHeight){retry();return}
      if(back){trip=undefined;fly(el,back,rect)}
      else{state.gallery=rect;fly(el,state.rect,rect)}
    };
    frame=requestAnimationFrame(play);
    return()=>{cancelAnimationFrame(frame);clearTimeout(timer)};
  },[path]);
  return null;
}
