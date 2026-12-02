import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ShareLinkButton} from '../../apps/web/components/catalog/ShareLinkButton';
function NativePhotoDialog({onClose}:{onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const overflow=document.body.style.overflow;document.body.style.overflow='hidden';dialog.current?.showModal();return()=>{document.body.style.overflow=overflow;};},[]);
 return <dialog ref={dialog} aria-label="Просмотр фотографий" style={{position:'fixed',inset:0,margin:0,width:'100%',height:'100%',maxWidth:'none',maxHeight:'none',background:'#111318',color:'white'}}>
  <button type="button" onClick={onClose}>Закрыть просмотр</button><ShareLinkButton iconOnly/>
 </dialog>;
}
function Fixture(){
 const gallery=new URLSearchParams(location.search).has('gallery');
 const [open,setOpen]=useState(true);
 return <main data-offer-id="car" data-offer-share-name="Chevrolet Trax Turbo 1.2" data-offer-share-year="2024" data-offer-share-engine-cc="1199" data-offer-saved-version="11111111-1111-1111-1111-111111111111">
  <div className="ac-inline-parameters" data-share-city="Новокузнецк" data-share-year="2023" data-share-engine-cc="1496" data-share-fuel="petrol"><div className="ac-offer-price-panel"><span className="ac-price">1 800 000 ₽</span></div></div>
  {gallery?(open?<NativePhotoDialog onClose={()=>setOpen(false)}/>:null):<ShareLinkButton/>}
 </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
