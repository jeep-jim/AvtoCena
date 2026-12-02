"use client";
import {useEffect,useRef,useState} from 'react';

export const COPIED_STATUS='Ссылка скопирована';
export const COPY_NOTICE_MS=2500;

/** Only the success notice expires. The prepared URL and actionable errors
 * belong to their own state and stay available to the user. */
export function useShareStatus(){
 const [status,setValue]=useState('');
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const setStatus=(value:string)=>{
  if(timer.current!==null)clearTimeout(timer.current);
  timer.current=null;
  setValue(value);
  if(value===COPIED_STATUS)timer.current=setTimeout(()=>{timer.current=null;setValue('');},COPY_NOTICE_MS);
 };
 useEffect(()=>()=>{if(timer.current!==null)clearTimeout(timer.current);},[]);
 return [status,setStatus] as const;
}
