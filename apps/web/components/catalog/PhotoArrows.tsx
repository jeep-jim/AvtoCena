import { ChevronLeft, ChevronRight } from "lucide-react";

export function PhotoArrows({previous,next,small=false}:{previous:()=>void;next:()=>void;small?:boolean}) {
  return <>{[ChevronLeft,ChevronRight].map((Icon,index)=>(
    <button key={index} type="button" aria-label={index?"Следующее фото":"Предыдущее фото"}
      data-photo-arrow={index?"next":"previous"}
      onClick={event=>{event.preventDefault();event.stopPropagation();(index?next:previous)()}}
      className={"pointer-events-auto absolute top-1/2 z-20 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg bg-transparent p-0 focus-visible:outline-white "+(index?"right-0 ":"left-0 ")+(small?"hidden h-10 w-8 md:flex md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100":"flex h-16 w-11 sm:h-24 sm:w-16")}
      style={{color:'#fff',filter:'drop-shadow(0 1px 3px #000a)'}}>
      <Icon aria-hidden className={(small?"size-7":"size-10 sm:size-16")+" transition-transform hover:scale-110"} strokeWidth={2} />
    </button>
  ))}</>
}
