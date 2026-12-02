'use client';
import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {japanObservedChassis,observedJapanChassisCodes,type JapanObservedChassis} from '@/lib/catalog/japan-observed-chassis';

type Observations={rows:ReadonlyMap<symbol,JapanObservedChassis>;put:(key:symbol,row:JapanObservedChassis|null)=>void};
const Context=createContext<Observations|null>(null);

/** Local to mounted catalogue cards. No storage, cross-visit history or I/O. */
export function CatalogChassisProvider({children}:{children:ReactNode}){
 const [rows,setRows]=useState<ReadonlyMap<symbol,JapanObservedChassis>>(()=>new Map());
 const put=useCallback((key:symbol,row:JapanObservedChassis|null)=>setRows(current=>{
  if(!row&&!current.has(key))return current;
  const next=new Map(current);if(row)next.set(key,row);else next.delete(key);return next;
 }),[]);
 const value=useMemo(()=>({rows,put}),[rows,put]);
 return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useObserveJapanChassis(offer:unknown){
 const put=useContext(Context)?.put;
 const key=useRef(Symbol('visible-japan-card')).current;
 const row=japanObservedChassis(offer),identity=JSON.stringify(row);
 useEffect(()=>{
  if(!put||!row)return;
  put(key,row);return()=>put(key,null);
 },[put,key,identity]);
}

export function useObservedJapanChassisCodes(make:string,model:string){
 const rows=useContext(Context)?.rows;
 // Recheck both on render and on selection, including an idle open menu.
 return useCallback(()=>observedJapanChassisCodes(rows?.values()||[],make,model),[rows,make,model]);
}
