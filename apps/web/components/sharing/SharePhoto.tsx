'use client';

import {useEffect,useState} from 'react';

export function SharePhoto({url,title}:{url:string;title:string}) {
  const [file,setFile]=useState<File>();
  const [download,setDownload]=useState(false);
  const token=/^\/s\/([\w-]{16})$/.exec(new URL(url).pathname)?.[1];
  const src='/share-card/'+token+'.jpg?v=6';
  useEffect(()=>{
    if(!token)return;
    const controller=new AbortController();
    fetch(src,{signal:controller.signal}).then(async response=>{
      if(!response.ok)return;
      const blob=await response.blob();
      if(!controller.signal.aborted && blob.type==='image/jpeg' && blob.size)
        setFile(new File([blob],'avtocena-'+token+'.jpg',{type:blob.type}));
    }).catch(()=>{ /* The regular link remains available. */ });
    return ()=>controller.abort();
  },[src,token]);
  if(!file || !file.name.includes('-'+token+'.jpg'))return null;
  const data={files:[file],text:title+'\n'+url};
  const style='inline-flex items-center min-h-11 rounded-xl bg-[var(--ac-surface-2)] px-4 font-bold';
  if(download || !navigator.share || !navigator.canShare?.(data))
    return <a className={style} href={src} download={file.name}>Скачать фото</a>;
  return <button type="button" className={style} onClick={async()=>{
    try{await navigator.share(data);}
    catch(error){if((error as Error).name!=='AbortError')setDownload(true);}
  }}>Отправить с фото</button>;
}
