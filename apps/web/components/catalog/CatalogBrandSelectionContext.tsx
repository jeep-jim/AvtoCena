'use client';
import {createContext,useContext,useLayoutEffect,useMemo,useState,type Dispatch,type ReactNode,type SetStateAction} from 'react';

export type CatalogBrandSelectionChange=string[]|((current:string[])=>string[]);
type BrandSelection={make:string;select:(change:CatalogBrandSelectionChange)=>void};
const Context=createContext<{selection:BrandSelection|null;setSelection:Dispatch<SetStateAction<BrandSelection|null>>}|null>(null);

/** The rail edits the mounted filter draft. Its existing debounce, city,
 * transition, navigation deduplication and scroll restoration stay in charge. */
export function CatalogBrandSelectionProvider({children}:{children:ReactNode}){
 const [selection,setSelection]=useState<BrandSelection|null>(null);
 const value=useMemo(()=>({selection,setSelection}),[selection]);
 return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useCatalogBrandSelection(){return useContext(Context)?.selection;}

export function usePublishCatalogBrandSelection(make:string,select:BrandSelection['select']){
 const setSelection=useContext(Context)?.setSelection;
 useLayoutEffect(()=>{
  if(!setSelection)return;
  const selection={make,select};setSelection(selection);
  return()=>setSelection(current=>current===selection?null:current);
 },[make,select,setSelection]);
}
