import React,{useEffect,useState} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {CatalogFilters} from '../../apps/web/components/catalog/CatalogFilters';
import {CatalogSidebar} from '../../apps/web/components/catalog/CatalogSidebar';
import {catalogRouteParams} from '../../apps/web/lib/catalog/catalog-routes';
import {selectionQuery,selectionTarget} from '../../apps/web/lib/dealers/selection-share';
import {enrichJapanDrive} from '../../apps/web/lib/catalog/japan-drive';

// Synthetic listing identities; the actual runtime classifier and reviewed
// reference determine drive. These cards are not live supplier observations.
export const driveFixtures=[
 {id:'rp7',make:'Honda',model:'STEP WAGON',chassisCode:'RP7'},
 {id:'rp6',make:'Honda',model:'STEP WAGON',chassisCode:'RP6'},
 {id:'rp8',make:'Honda',model:'STEP WAGON',chassisCode:'RP8'},
 {id:'unknown',make:'Example',model:'Fixture',chassisCode:'UNKNOWN7'},
 {id:'two-wheel',make:'Honda',model:'STEP WAGON',chassisCode:'RP7',operational:{raw:{sourceDrive:'2WD'}}},
 {id:'ambiguous',make:'Suzuki',model:'EVERY',chassisCode:'DA17V'},
 {id:'named',make:'Example',model:'Fixture',sourceTitle:'Fixture 4WD'},
 {id:'description',make:'Example',model:'Fixture',sourceText:'Полный привод'},
 {id:'manual',make:'Honda',model:'STEP WAGON',chassisCode:'RP7',drive:'fwd'},
 {id:'explicit',make:'Suzuki',model:'EVERY',chassisCode:'DA17V',operational:{raw:{sourceDrive:'4WD'}}},
 {id:'conflict',make:'Honda',model:'STEP WAGON',chassisCode:'RP7',trim:'2WD / 4WD'},
].map(({sourceText,...row})=>enrichJapanDrive({market:'japan',year:2023,...row},null,sourceText));
const locationParams=()=>({...Object.fromEntries(new URLSearchParams(location.search)),...catalogRouteParams(location.pathname)});
export function JapanDriveFixture({initial:serverInitial}:{initial:Record<string,string>}){
 const [initial,setInitial]=useState(serverInitial);
 useEffect(()=>{
  const fixture=(window as any).__japanDrive;
  fixture.acknowledge=()=>setInitial(locationParams());fixture.ready=true;
  window.addEventListener('popstate',fixture.acknowledge);
  return()=>window.removeEventListener('popstate',fixture.acknowledge);
 },[]);
 const selected=initial.drive?.split('|');
 const rows=driveFixtures.filter(row=>!selected||selected.includes(row.drive||''));
 return <main id="catalog" className="ac-page-copy ac-catalog-page ac-catalog-shell">
  <CatalogSidebar header={<h1>Проверка привода Японии</h1>} filters={<CatalogFilters initial={initial} auctionResults
   facets={{makes:['Honda','Suzuki','Example'],models:[{make:'Honda',model:'STEP WAGON'},{make:'Suzuki',model:'EVERY'}],bodyTypes:['minivan','van'],transmissions:['automatic','cvt'],fuels:['petrol','diesel'],drives:['fwd','rwd','awd']}} resultCount={rows.length}/>}>
   <section aria-label="Контрольные автомобили" data-drive-selection={initial.drive||''}>
    <p>Контрольные данные для проверки фильтра. Обращений к поставщику нет.</p>
    {rows.map(row=><article key={row.id} data-drive-id={row.id} data-drive={row.drive||''} className="my-3 rounded-xl border p-4">
     {row.make} {row.model} — {row.drive||'Привод не подтверждён'}
    </article>)}
   </section>
  </CatalogSidebar>
 </main>;
}
if(typeof window!=='undefined'){
 const fixture={ready:false,calls:[] as string[],errors:[] as string[],acknowledge:()=>{},
  navigate(href:string){fixture.calls.push(href);history.pushState(null,'',href);queueMicrotask(()=>fixture.acknowledge());},
  selection(){const query=selectionQuery(new URLSearchParams(locationParams()));return {query:Object.fromEntries(query),target:selectionTarget('fixture_dealer',query.toString())};},
  classification:driveFixtures.map(({id,drive})=>({id,drive:drive||null})),
 };
 (window as any).__japanDrive=fixture;
 hydrateRoot(document.getElementById('root')!,<JapanDriveFixture initial={(window as any).__japanDriveInitial}/>,{onRecoverableError:error=>fixture.errors.push(String(error))});
}
