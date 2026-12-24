"use client";
import {europeCoverRetry} from '../../lib/catalog/europe-cover';

import {useEffect, useRef, useState, type ImgHTMLAttributes, type KeyboardEvent, type MouseEvent} from "react";
import {ajesImageUrl} from "@/lib/catalog/ajes-query";
import {cancelProtectedPhotoRetry, retryPhotoManually, retryProtectedPhotoImage} from "./protected-photo-retry";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "onError" | "onLoad"> & {
  src: string;
  /** A medium rendition already decoded by this gallery, never another photo. */
  decodedFallbackSrc?: string;
  naturalHeight?: boolean;
  compact?: boolean;
  onDecoded?: (src: string) => void;
  onExhausted?: () => void;
};

function sameAjesPhoto(first: string, second: string) {
  const original = ajesImageUrl(first, "original");
  return Boolean(original && original === ajesImageUrl(second, "original"));
}

export function RecoverablePhoto({src:originalSrc, decodedFallbackSrc, naturalHeight = false, compact = false,
  onDecoded, onExhausted, alt = "", style, ...imageProps}: Props) {
  const [smallPhoto,setSmallPhoto]=useState({src:"",width:0,height:0});
  const [smallerFor,setSmallerFor]=useState("");
  const src=smallerFor===originalSrc?(europeCoverRetry(originalSrc)||originalSrc):originalSrc;
  const imageRef = useRef<HTMLImageElement>(null);
  const callbacks = useRef({onDecoded, onExhausted});
  callbacks.current = {onDecoded, onExhausted};
  const [failure, setFailure] = useState({src: "", retrying: false});
  const [decodedSrc, setDecodedSrc] = useState("");
  const [failedBackup, setFailedBackup] = useState("");
  const failed = failure.src === src;
  const candidate = decodedFallbackSrc || decodedSrc;
  const backup = candidate && candidate !== src && candidate !== failedBackup && sameAjesPhoto(candidate, src) ? candidate : "";
  const ready = decodedSrc === src && !failed;
  const sources = backup ? [backup, src] : [src];

  function loaded(image: HTMLImageElement) {
    if (image.getAttribute("src") !== src || image.naturalWidth === 0) return;
    if (src.startsWith("https://i.aleado.ru/pic/?") && image.naturalWidth<320)
      setSmallPhoto({src,width:image.naturalWidth,height:image.naturalHeight});
    cancelProtectedPhotoRetry(image);
    setFailure({src: "", retrying: false});
    setDecodedSrc(src);
    callbacks.current.onDecoded?.(src);
  }

  function failedImage(image: HTMLImageElement) {
    if (image.getAttribute("src") !== src) return;
    if(src===originalSrc&&europeCoverRetry(src)){setSmallerFor(src);return;}
    const retrying = retryProtectedPhotoImage(image);
    setFailure({src, retrying});
    if (!retrying) callbacks.current.onExhausted?.();
  }

  useEffect(() => {
    const image = imageRef.current;
    // SSR images can finish or fail before React attaches their event handlers.
    if (image?.complete) {
      if (image.naturalWidth > 0) loaded(image);
      else failedImage(image);
    }
    return () => { if (image) cancelProtectedPhotoRetry(image); };
  }, [src]);

  function retry(event: MouseEvent<HTMLSpanElement> | KeyboardEvent<HTMLSpanElement>) {
    event.preventDefault();
    event.stopPropagation();
    if(src!==originalSrc){setSmallerFor("");return;}
    const image = imageRef.current;
    if (image?.getAttribute("src") === src && retryPhotoManually(image)) setFailure({src, retrying: true});
  }

  const tiny=smallPhoto.src===src && smallPhoto.width>0;
  const limited=tiny && !naturalHeight && !failed;
  return <span data-recoverable-photo data-photo-state={failed ? failure.retrying ? "retrying" : "unavailable" : ready ? "loaded" : "loading"}
    style={{position: "relative", isolation: "isolate", ...(limited?{overflow:"hidden",backgroundColor:"#202631"}:{}), display: naturalHeight ? "block" : "flex", width: "100%", height: naturalHeight ? "auto" : "100%",
      alignItems: "center", justifyContent: "center", ...(naturalHeight && failed ? {minHeight: "8rem"} : {})}}>
    {limited&&<span aria-hidden="true" style={{position:"absolute",inset:"-12%",backgroundImage:"url("+JSON.stringify(src)+")",backgroundPosition:"center",backgroundSize:"cover",filter:"blur(18px)",opacity:0.42,pointerEvents:"none"}}/>}
    {sources.map(source => source === src ? <img {...imageProps} key={source} ref={imageRef} src={source} alt={alt}
      data-photo-primary="true" style={{...style,...(limited?{position:"relative" as const,objectFit:"contain" as const,width:"100%",height:"100%",maxWidth:smallPhoto.width*2,maxHeight:smallPhoto.height*2,borderRadius:8}:{}), visibility: failed || (backup && !ready) ? "hidden" : style?.visibility}}
      onLoad={event => loaded(event.currentTarget)} onError={event => failedImage(event.currentTarget)} />
      : <img key={source} src={source} alt="" aria-hidden="true" data-photo-decoded-preview="true" className={imageProps.className}
        width={imageProps.width} height={imageProps.height} draggable={false} decoding="async"
        style={{...style, position: "absolute", inset: 0, width: "100%", height: "100%", visibility: ready ? "hidden" : "visible"}}
        onError={() => setFailedBackup(source)} />)}
    {failed ? <span data-photo-failure className={backup
      ? "absolute inset-x-2 bottom-2 z-30 flex flex-wrap items-center justify-center gap-2 rounded-xl bg-black/75 p-2 text-center text-xs text-white"
      : "absolute inset-0 z-30 flex flex-col items-center justify-center gap-1 bg-[var(--ac-surface-2,#e7eaf0)] p-2 text-center text-xs leading-tight text-[var(--ac-muted,#68758a)]"}>
      <span role="status" className={compact ? "sr-only" : undefined}>{backup ? "Показана миниатюра" : "Фото временно недоступно"}</span>
      <span role="button" tabIndex={0} aria-label="Повторить фото" title="Повторить фото" className={`inline-flex min-h-8 cursor-pointer items-center justify-center rounded-lg border border-current font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${compact ? "h-8 w-8 shrink-0 p-0 text-xl leading-none" : "px-2 py-1 text-xs"}`}
        onPointerDown={event => event.stopPropagation()} onClick={retry}
        onKeyDown={event => { if (event.key === "Enter" || event.key === " ") retry(event); }}>{compact ? <span aria-hidden="true">↻</span> : "Повторить фото"}</span>
    </span> : null}
  </span>;
}
