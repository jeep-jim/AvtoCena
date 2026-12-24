import {useEffect,useState} from 'react';
import {filterSelections} from '../../lib/catalog/filter-selections';
import {catalogFilterOptions,type CatalogFilterOption} from '../../lib/catalog/filter-options';

export type MarketInventory={
 makes:string[];models:Array<{make:string;model:string;aliases?:string[]}>;
 bodyTypes?:string[];transmissions?:string[];fuels?:string[];drives?:string[];
};
export function inventoryScope(market:string,stock:string){
 if(stock==='green')return 'green';
 const parts=filterSelections(market);
 return parts.every(key=>['china','korea','europe','uae','georgia','green'].includes(key))?parts.sort().join('|'):'';
}
export function combineInventory(parts:MarketInventory[]):MarketInventory {
 const values=(key:'makes'|'bodyTypes'|'transmissions'|'fuels'|'drives')=>[...new Set(parts.flatMap(p=>p[key]||[]))];
 const models=new Map(parts.flatMap(p=>p.models.map(row=>[row.make+'\0'+row.model,row] as const)));
 return {models:[...models.values()],makes:values('makes'),bodyTypes:values('bodyTypes'),transmissions:values('transmissions'),fuels:values('fuels'),drives:values('drives')};
}
export function inventoryOptions(options:CatalogFilterOption[],values:string[]|undefined){
 const known=new Set(options.map(o=>o.value));
 const extra=[...new Set(values)].filter(v=>v&&!known.has(v)).map(value=>({value,label:value==='schaltgetriebe'?'Механика (Schaltgetriebe)':value}));
 return catalogFilterOptions([...options,...extra],values||[]);
}
export function useMarketInventory(scope:string){
 const [result,setResult]=useState<{key:string;data?:MarketInventory;failed?:boolean}>();
 const [attempt,retry]=useState(0);
 useEffect(()=>{
  if(!scope)return;
  const controller=new AbortController();
  let current=true;
  const timer=setTimeout(()=>controller.abort(),12000);
  setResult({key:scope});
  Promise.all(scope.split('|').map(async market=>{
   const response=await fetch('/api/catalog/models?'+new URLSearchParams({scope:'facets',market}),{cache:'no-store',signal:controller.signal});
   if(!response.ok)throw Error('inventory_unavailable');
   const {facets}=await response.json();
   if(!Array.isArray(facets?.models)||!Array.isArray(facets?.makes))throw Error('inventory_invalid');
   return facets as MarketInventory;
  })).then(parts=>{if(current)setResult({key:scope,data:combineInventory(parts)});})
    .catch(()=>{if(current)setResult({key:scope,failed:true});}).finally(()=>clearTimeout(timer));
  return ()=>{current=false;clearTimeout(timer);controller.abort();};
 },[scope,attempt]);
 return {data:result?.key===scope?result.data:undefined,failed:result?.key===scope&&result.failed,retry:()=>retry(n=>n+1)};
}
