"use client";
import {useEffect,useState} from 'react';
import {PublicHeader} from '@/components/layout/PublicHeader';
import {claimPageRecovery} from '@/lib/public-page-recovery';

export default function OfferError() {
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
   const url=new URL(window.location.href);
   if(url.pathname.includes('/cars/offer/')){
     try{
       if(claimPageRecovery(sessionStorage,url.pathname,'offer-load')){
         window.location.replace(url.href);
         return;
       }
     }catch{/* Storage can be disabled. Never retry without a guard. */}
   }
   setFailed(true);
 },[]);
 return <main className="ac-catalog-page min-h-screen text-[var(--ac-text)]">
  <PublicHeader backHref="/cars" backLabel="К каталогу"/>
  <div role="status" className="mx-auto w-full max-w-[1500px] px-4 py-16 md:px-8">
   {failed?<><h1 className="font-bold">Не удалось открыть автомобиль</h1>
    <div className="mt-4 flex items-center gap-5">
     <button type="button" className="avto-button rounded-xl px-4 py-3" onClick={()=>window.location.reload()}>Повторить</button>
     <a href="/cars" className="underline">К каталогу</a>
    </div></>:<p>Открываем автомобиль…</p>}
  </div>
 </main>;
}
