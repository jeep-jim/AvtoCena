import React,{useEffect,useState} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {CatalogFilters} from '../../apps/web/components/catalog/CatalogFilters';
import {CatalogSidebar} from '../../apps/web/components/catalog/CatalogSidebar';
import {catalogRouteParams} from '../../apps/web/lib/catalog/catalog-routes';
import {selectionQuery,selectionTarget} from '../../apps/web/lib/dealers/selection-share';

function locationParams(){
 return {...Object.fromEntries(new URLSearchParams(location.search)),...catalogRouteParams(location.pathname)};
}

export function JapanSharedLinksFixture({initial:serverInitial}:{initial:Record<string,string>}){
 const [initial,setInitial]=useState(serverInitial);
 useEffect(()=>{
  const fixture=(window as any).__japanSharedLinks;
  fixture.acknowledge=()=>setInitial(locationParams());
  fixture.ready=true;
  window.addEventListener('popstate',fixture.acknowledge);
  return()=>window.removeEventListener('popstate',fixture.acknowledge);
 },[]);
 return <main id="catalog" className="ac-page-copy ac-catalog-page ac-catalog-shell">
  <CatalogSidebar header={<h1>Проверка восстановления подборки Японии</h1>} filters={<CatalogFilters initial={initial} auctionResults facets={{makes:['Honda'],models:[{make:'Honda',model:'STEP WAGON'},{make:'Honda',model:'FREED'}],bodyTypes:['minivan','van'],transmissions:['automatic','cvt'],fuels:['petrol','diesel'],drives:['fwd','awd']}} resultCount={24}/>}>
   <p>Проверка полей и ссылок без обращения к поставщику.</p>
  </CatalogSidebar>
 </main>;
}

if(typeof window!=='undefined'){
 const fixture={
  ready:false,
  calls:[] as string[],
  errors:[] as string[],
  acknowledge:()=>{},
  navigate(href:string){fixture.calls.push(href);history.pushState(null,'',href);queueMicrotask(()=>fixture.acknowledge());},
  parameters:locationParams,
  selection(){const query=selectionQuery(new URLSearchParams(locationParams()));return {query:Object.fromEntries(query),target:selectionTarget('fixture_dealer',query.toString())};},
 };
 (window as any).__japanSharedLinks=fixture;
 hydrateRoot(document.getElementById('root')!,<JapanSharedLinksFixture initial={(window as any).__japanSharedInitial}/>,{onRecoverableError:error=>fixture.errors.push(String(error))});
}
