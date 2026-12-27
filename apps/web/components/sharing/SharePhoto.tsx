'use client';

import {useEffect,useState} from 'react';
import {shareMessage} from './share-message';

async function captionPhoto(blob:Blob,title:string) {
  const photo=await createImageBitmap(blob);
  try {
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d');
    if(!ctx)return blob;
    const width=photo.width;
    const parts=title.split(' — ');
    const price=parts.length>1 && /(?:₽|Цена уточняется)$/.test(title)?parts.pop():'';
    const label=parts.join(' — ').trim();
    const font='bold 36px Arial, sans-serif';
    ctx.font=font;
    const lines:string[]=[];
    let line='';
    for(const word of label.split(/\s+/)){
      const next=line?line+' '+word:word;
      if(line && ctx.measureText(next).width>width-88){lines.push(line);line=word;}
      else line=next;
    }
    if(line)lines.push(line);
    canvas.width=width;
    canvas.height=photo.height+80+lines.length*46+(price?68:0);
    ctx.fillStyle='#171e29';
    ctx.fillRect(0,0,width,canvas.height);
    ctx.drawImage(photo,0,0);
    ctx.font=font;
    ctx.fillStyle='white';
    lines.forEach((text,i)=>ctx.fillText(text,44,photo.height+60+i*46,width-88));
    if(price){
      ctx.font='bold 52px Arial, sans-serif';
      ctx.fillStyle='#55dfa3';
      ctx.fillText(price,44,canvas.height-42,width-88);
    }
    return await new Promise<Blob>(resolve=>canvas.toBlob(b=>resolve(b||blob),'image/jpeg',0.89));
  } finally {photo.close();}
}

export function SharePhoto({url,title}:{url:string;title:string}) {
  const [card,setCard]=useState<{file:File;href:string;captioned:boolean}>();
  const [download,setDownload]=useState(false);
  const token=/^\/s\/([\w-]{16})$/.exec(new URL(url).pathname)?.[1];
  const src='/share-card/'+token+'.jpg?v=6';
  useEffect(()=>{
    if(!token)return;
    const controller=new AbortController();
    let href='';
    fetch(src,{signal:controller.signal}).then(async response=>{
      if(!response.ok)return;
      const blob=await response.blob();
      if(controller.signal.aborted || blob.type!=='image/jpeg' || !blob.size)return;
      const image=await captionPhoto(blob,title).catch(()=>blob);
      if(controller.signal.aborted)return;
      const file=new File([image],'avtocena-'+token+'.jpg',{type:blob.type});
      href=URL.createObjectURL(file);
      setCard({file,href,captioned:image!==blob});
    }).catch(()=>{ /* The regular link remains available. */ });
    return ()=>{controller.abort();if(href)URL.revokeObjectURL(href);};
  },[src,token,title]);
  if(!card || card.file.name!=='avtocena-'+token+'.jpg')return null;
  const data={files:[card.file],text:shareMessage(title,url)};
  const style='inline-flex items-center min-h-11 rounded-xl bg-[var(--ac-surface-2)] px-4 font-bold';
  if(download || !navigator.share || !navigator.canShare?.(data))
    return <a className={style} href={card.href} download={card.file.name}>{card.captioned?'Скачать карточку':'Скачать фото'}</a>;
  return <button type="button" className={style} onClick={async()=>{
    try{await navigator.share(data);}
    catch(error){if((error as Error).name!=='AbortError')setDownload(true);}
  }}>{card.captioned?'Отправить карточку':'Отправить с фото'}</button>;
}
