"use client";
import {useEffect,useLayoutEffect,useRef} from 'react';
import {usePathname,useSearchParams} from 'next/navigation';
import {isCatalogSearchPath} from '@/lib/catalog/catalog-routes';

function routeKey(value:string){
 const url=new URL(value,location.origin);
 url.searchParams.sort();
 return url.pathname+url.search;
}

/** Fresh public car/catalog pages start at the top. In-place filters, explicit section anchors and
 * native Back/Forward keep their own scroll behavior. */
export function PublicRouteScroll(){
 const pathname=usePathname();
 const search=useSearchParams().toString();
 const previous=useRef<{key:string;pathname:string}|null>(null);
 const intent=useRef<{key:string;pathname:string;kind:'page'|'filter';at:number}|null>(null);
 const historyTarget=useRef<string|null>(null);
 useEffect(()=>{
  const click=(event:MouseEvent)=>{
   if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   const anchor=event.target instanceof Element?event.target.closest<HTMLAnchorElement>('a[href]'):null;
   if(!anchor||anchor.hasAttribute('download')||(anchor.target&&anchor.target!=='_self'))return;
   const url=new URL(anchor.href,location.href);
   if(url.origin!==location.origin||url.hash||routeKey(url.href)===routeKey(location.href))return;
   historyTarget.current=null;
   intent.current={key:routeKey(url.href),pathname:url.pathname,kind:'page',at:Date.now()};
  };
  const filter=(event:Event)=>{
   const href=(event as CustomEvent<{href?:string}>).detail?.href;
   if(href){const url=new URL(href,location.href);historyTarget.current=null;intent.current={key:routeKey(href),pathname:url.pathname,kind:'filter',at:Date.now()};}
  };
  const pop=()=>{historyTarget.current=routeKey(location.href);intent.current=null;};
  document.addEventListener('click',click,true);
  window.addEventListener('avtocena:catalog-navigation',filter);
  // A router subscriber can commit synchronously from this same event. The
  // deferred reset below checks the history target again after all listeners.
  window.addEventListener('popstate',pop,true);
  return()=>{
   document.removeEventListener('click',click,true);
   window.removeEventListener('avtocena:catalog-navigation',filter);
   window.removeEventListener('popstate',pop,true);
  };
 },[]);
 useLayoutEffect(()=>{
  const current={key:routeKey(location.href),pathname:location.pathname};
  const last=previous.current;
  if(last?.key===current.key)return;
  previous.current=current;
  const navigation=intent.current&&Date.now()-intent.current.at<60000?intent.current:null;
  const fromHistory=historyTarget.current===current.key;
  if(navigation?.kind!=='filter'||navigation.key===current.key)intent.current=null;
  historyTarget.current=null;
  if(!last||fromHistory||location.hash)return;
  if(current.pathname!=='/cars'&&!current.pathname.startsWith('/cars/')&&!/^\/dealers\/[^/]+\/?$/.test(current.pathname))return;
  // An older filtered response may arrive while a newer choice is pending.
  // It must not reset the reading position before that latest choice commits.
  if(navigation?.kind==='filter'&&(navigation.pathname===current.pathname||(isCatalogSearchPath(navigation.pathname)&&isCatalogSearchPath(current.pathname))))return;
  // Changing a calculation's query is not opening another page.
  if(last.pathname===current.pathname&&!(navigation?.key===current.key&&navigation.kind==='page'))return;
  const reset=()=>{
   if(historyTarget.current===current.key){historyTarget.current=null;return;}
   if(routeKey(location.href)===current.key&&document.body.style.position!=='fixed')window.scrollTo({top:0,behavior:'instant'});
  };
  // Only a fresh click is safe to reset before the event finishes. Back may
  // reach this commit before our popstate listener receives the same event.
  if(navigation?.kind==='page')reset();
  // A sheet opened on the old page may finish unlocking during this commit.
  const frame=requestAnimationFrame(reset);
  return()=>cancelAnimationFrame(frame);
 },[pathname,search]);
 return null;
}
