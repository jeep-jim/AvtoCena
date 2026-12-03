import React,{useMemo,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {usePathname,useSearchParams} from 'next/navigation';
import {CatalogCard} from '../../apps/web/components/catalog/CatalogCard';
import {CatalogFilters} from '../../apps/web/components/catalog/CatalogFilters';
import {CatalogSidebar} from '../../apps/web/components/catalog/CatalogSidebar';
import {CatalogFilterUiEnhancer} from '../../apps/web/components/catalog/CatalogFilterUiEnhancer';
import {DealerBrowsingProvider} from '../../apps/web/components/dealers/DealerBrowsingContext';

const makes=['Alfa Romeo','Audi','BMW','Chevrolet','Daihatsu','Fiat','Ford','Honda','Hyundai','Jaguar','Jeep','Kia','Lexus','Mazda','Mercedes-Benz','MINI','Mitsubishi','Nissan','Peugeot','Porsche','Renault','Skoda','Subaru','Suzuki','Toyota','Volkswagen','Volvo'];
const facets={makes,models:[{make:'Honda',model:'N BOX'},{make:'Honda',model:'FIT'},{make:'Toyota',model:'AQUA'}],bodyTypes:['suv','sedan','hatchback','minivan','van'],transmissions:['automatic','manual','cvt'],fuels:['petrol','diesel','hybrid'],drives:['fwd','awd']};
// These serialized offers came through the actual server publicOffer function.
// Reintroducing private sourceId here would conceal the production boundary bug.
const fixtureOffers=()=>(window as any).__japanChassisPublicOffers as any[];
function Fixture(){
 const [visible,setVisible]=useState(true);
 const [offers]=useState(fixtureOffers);
 (window as any).__chassisHideCards=()=>setVisible(false);

 const query=useSearchParams(),pathname=usePathname();
 const initial=useMemo(()=>{
  const parsed=Object.fromEntries([...query].filter(([key])=>!['theme'].includes(key)));
  if(!parsed.market&&pathname==='/cars/japan')parsed.market='japan';
  if(!parsed.market&&pathname==='/cars/china')parsed.market='china';
  if(pathname==='/cars/green'){parsed.market='japan';parsed.stock='green';}
  return parsed;
 },[query,pathname]);
 return <DealerBrowsingProvider profile dealer={{id:'fixture',name:'Тестовый дилер',href:'/dealers/fixture',logoLight:'',logoDark:'',preview:false,markets:['japan','china']}}><header style={{position:'fixed',top:0,height:64,width:'100%',zIndex:50,background:'var(--ac-surface)',padding:'18px 24px'}}>АвтоЦена · Проверка фильтров</header>
  <main className="ac-page-copy ac-catalog-page" style={{paddingTop:88}}>
   <section className="mx-auto max-w-[1500px] px-4 md:px-8">
    <CatalogSidebar dealerLayout header={<h1 className="text-3xl font-black md:text-5xl">Авто под заказ</h1>}
     filters={<CatalogFilters initial={initial} facets={facets} auctionResults={initial.market==='japan'&&initial.stock!=='green'}/>}
    ><div style={{minHeight:900}}><p>Проверка кодов из реальных компонентов карточек</p><div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3">{visible&&initial.case!=='no-cards'&&offers.map(offer=><CatalogCard key={offer.id} offer={offer} compact dense/>)}</div></div></CatalogSidebar>
    <CatalogFilterUiEnhancer/>
   </section>
  </main></DealerBrowsingProvider>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
