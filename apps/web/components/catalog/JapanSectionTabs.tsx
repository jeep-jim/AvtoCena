import {DealerLink as Link} from '@/components/dealers/DealerBrowsingContext';
import {japanSectionLinks} from '@/lib/catalog/aleado-tabs';

export function JapanSectionTabs({active,params={},tradesReady=false}:{
 active:'all'|'auction'|'trades'|'green';params?:Record<string,string|undefined>;tradesReady?:boolean
}){
 const href=japanSectionLinks(params);
 const current=active==='all'?'auction':active;
 const sections=tradesReady?(['auction','trades','green'] as const):(['auction','green'] as const);
 const labels={auction:tradesReady?'Завершённые аукционы':'Аукционы Японии',trades:'Текущие аукционы',green:'В наличии'};
 return <nav aria-label="Автомобили из Японии" className="flex flex-wrap gap-2 text-xs sm:text-sm font-black">
  {sections.map(section=><Link key={section} href={href[section]}
    aria-current={current===section?'page':undefined}
    className={'inline-flex items-center justify-center '+(current===section?'':'ac-market-all-link ')+(section==='green'?'ac-green-button ':'')+'shrink-0 whitespace-nowrap rounded-xl px-3 py-3 sm:px-4'}
    style={current===section?{background:section==='green'?'#1db65d':'#ff353d',color:'#fff'}:undefined}>
    {labels[section]}
  </Link>)}
 </nav>;
}
