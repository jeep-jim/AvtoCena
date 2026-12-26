"use client";
import { useState } from "react";
import { catalogCoverThumbnail } from "@/lib/catalog/cover-image";
import { RecoverablePhoto } from "./RecoverablePhoto";
export function CatalogCover({src, alt, eager, compact = false}: {src:string; alt:string; eager:boolean; compact?:boolean}) {
  const [failure, setFailure] = useState({src:"",stage:0});
  const stage = failure.src === src ? failure.stage : 0;
  const thumbnail = catalogCoverThumbnail(src);
  const [shown,setShown]=useState("");
  const next=stage===1?src:thumbnail;
  return <span className="relative block h-full w-full overflow-hidden">
    {(shown && shown!==next?[shown,next]:[next]).map(url=><span key={url} className="absolute inset-0" style={{opacity:!shown||shown===url?1:0}}>
    <RecoverablePhoto fillCover src={url} onDecoded={()=>{if(url===next)setShown(next)}} alt={alt} compact={compact} width={400} height={300} className="h-full w-full object-cover object-[center_42%]" loading={eager ? "eager" : "lazy"} decoding="async" fetchPriority={eager ? "auto" : "low"}
    onExhausted={() => { if (stage === 0 && thumbnail !== src && !src.startsWith('/api/catalog/photo/')) setFailure({src, stage: 1}); }} /></span>)}</span>;
}
