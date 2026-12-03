"use client";

import {createContext,useCallback,useContext,useLayoutEffect,useMemo,useState,useSyncExternalStore,type ReactNode,type SetStateAction} from "react";
import {usePathname} from "next/navigation";
import {isCatalogSearchPath} from "@/lib/catalog/catalog-routes";

type Disclosure={expanded:boolean;mobileOpen:boolean};
function createStore(){
 let current:{scope:string;pathname:string;value:Disclosure}|null=null;
 const listeners=new Set<()=>void>();
 const notify=()=>listeners.forEach(listener=>listener());
 return {
  subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};},
  read(scope:string){return current?.scope===scope?current.value:null;},
  claim(scope:string,pathname:string,initial:Disclosure){
   if(current?.scope===scope){current.pathname=pathname;return;}
   current={scope,pathname,value:initial};notify();
  },
  set(scope:string,pathname:string,initial:Disclosure,field:keyof Disclosure,next:SetStateAction<boolean>){
   const previous=current?.scope===scope?current.value:initial;
   const value=typeof next==="function"?next(previous[field]):next;
   if(current?.scope===scope&&previous[field]===value)return;
   current={scope,pathname,value:{...previous,[field]:value}};notify();
  },
  close(scope:string){
   if(current?.scope!==scope||!current.value.mobileOpen)return false;
   current={...current,value:{...current.value,mobileOpen:false}};notify();return true;
  },
  leave(pathname:string){
   // Canonical market/make/model paths share one catalog. A dealer's own
   // profile also remains the same catalog while its query changes.
   if(current&&!isCatalogSearchPath(pathname)&&current.pathname!==pathname){current=null;notify();}
  },
 };
}
const Context=createContext<ReturnType<typeof createStore>|null>(null);
// Registered only by mounted browser providers. There is no process-wide
// server state, browser storage, query flag or retained vehicle/filter data.
const mountedStores=new Set<ReturnType<typeof createStore>>();
export function catalogFilterRemainsOpen(scope:string){return Array.from(mountedStores).some(store=>store.read(scope)?.mobileOpen);}
export function closeCatalogFilterDisclosure(scope:string){return Array.from(mountedStores).some(store=>store.close(scope));}

/** Lives above route/market branches. Only disclosure state survives a new
 * results tree; queries, drafts, cards and counts keep their existing owners. */
export function CatalogFilterDisclosureProvider({children}:{children:ReactNode}){
 const [store]=useState(createStore);
 const pathname=usePathname();
 useLayoutEffect(()=>{mountedStores.add(store);return()=>{mountedStores.delete(store);};},[store]);
 useLayoutEffect(()=>store.leave(pathname),[store,pathname]);
 return <Context.Provider value={store}>{children}</Context.Provider>;
}

export function useCatalogFilterDisclosure(scope:string,expandedInitially:boolean){
 const shared=useContext(Context);
 const [local]=useState(createStore);
 const store=shared??local;
 const pathname=usePathname();
 // A new server result must not override a deliberate collapse. A new
 // dealer/public context starts with its own original default instead.
 const initial=useMemo<Disclosure>(()=>({expanded:expandedInitially,mobileOpen:false}),[scope]);
 const value=useSyncExternalStore(store.subscribe,()=>store.read(scope)??initial,()=>initial);
 useLayoutEffect(()=>store.claim(scope,pathname,initial),[store,scope,pathname,initial]);
 const setExpanded=useCallback((next:SetStateAction<boolean>)=>store.set(scope,pathname,initial,"expanded",next),[store,scope,pathname,initial]);
 const setMobileOpen=useCallback((next:SetStateAction<boolean>)=>store.set(scope,pathname,initial,"mobileOpen",next),[store,scope,pathname,initial]);
 return {...value,setExpanded,setMobileOpen};
}
