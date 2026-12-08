import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {VehicleGallery} from '../../apps/web/components/catalog/VehicleGallery';
import {rankedCatalogImageUrls} from '../../apps/web/lib/catalog/image-quality';

const query=new URLSearchParams(location.search),market=query.get('market')==='korea'?'korea':'georgia';
function GalleryFixture(){
 const [count,setCount]=useState(37);
 const originals=Array.from({length:count},(_,index)=>({id:'fixture-'+index,url:location.origin+'/photos/'+(index+1)+'.jpg',
  width:1280,height:853,size:0,mimeType:'image/jpeg'}));
 const images=rankedCatalogImageUrls({market,images:[...originals.slice(0,5),{...originals[1],url:originals[1].url+'?width=400'},
  {id:'decoration',url:location.origin+'/banner/promo.jpg',width:1280,height:853,size:0,mimeType:'image/jpeg'},...originals.slice(5)]});
 return <main className="ac-offer-page mx-auto max-w-5xl p-4 text-white" data-fixture-market={market} data-fixture-count={count}>
  <h1 className="mb-4 text-2xl font-bold">Проверка полной галереи</h1>
  <VehicleGallery images={images} market={market} title="Контрольный автомобиль"/>
  <button className="mt-4 rounded-lg border px-4 py-2" onClick={()=>setCount(41)}>Обновить до 41 фото</button>
 </main>;
}
createRoot(document.getElementById('root')!).render(location.pathname==='/cars/georgia'
 ? <main className="p-4 text-white"><a href={'/cars/offer/gallery-fixture/control?'+query.toString()}>Открыть автомобиль</a></main>
 : <GalleryFixture/>);
