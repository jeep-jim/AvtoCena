import {DealerLink as Link} from '@/components/dealers/DealerBrowsingContext';
import {japanSectionLinks} from '@/lib/catalog/aleado-tabs';

export function JapanSectionTabs({active,params={},tradesReady=false}:{
 active:'all'|'auction'|'trades'|'green';params?:Record<string,string|undefined>;tradesReady?:boolean
}){
 const href=japanSectionLinks(params);
 const current=active==='all'?'auction':active;
 const sections=tradesReady?(['auction','trades','green'] as const):(['auction','green'] as const);
 const labels={auction:tradesReady?'Завершённые':'Аукционы Японии',trades:'Предстоящие',green:'В наличии'};
 return <nav aria-label="Автомобили из Японии" className="flex w-full min-w-0 flex-nowrap items-center gap-1 rounded-2xl bg-[var(--ac-surface-2)] p-1 sm:w-auto">
  {sections.map(section=><Link key={section} href={href[section]}
    aria-current={current===section?'page':undefined}
    className="inline-flex min-h-10 flex-auto items-center justify-center whitespace-nowrap rounded-xl px-1 font-black sm:px-3"
    style={{fontSize:'clamp(10px,3.05vw,14px)',background:current===section?'#fff':'transparent',color:current===section?'#171c25':'var(--ac-muted)'}}>
    {labels[section]}
  </Link>)}
 </nav>;
}
