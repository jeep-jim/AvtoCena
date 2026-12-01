import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {RelatedOffersView} from '../../apps/web/components/catalog/RelatedOffersView';
import type {RelatedRecommendations} from '../../apps/web/components/catalog/recommendation-types';
import {createAjesSourceCountSummary} from '../../apps/web/lib/catalog/ajes-source-count';
import {presentCatalogOffer} from '../../apps/web/lib/catalog/presentation';
import {offerPath,offerBrandPath} from '../../apps/web/lib/catalog/offer-url';

const mini={id:'ajes-stats-mini_fixture',sourceId:'ajes_japan_feed',market:'japan',make:'BMW',model:'MINI',trim:'ワン',year:2013,engineCc:1600,sellerPriceRub:37699,totalRub:null,images:[]};
const sourceBefore=JSON.stringify(mini);
const observedAt=new Date(Date.now()-60_000).toISOString();
const binding={requestedQueryHash:'a'.repeat(64),sourceQueryHash:'b'.repeat(64),evidenceEpoch:'c'.repeat(64),sourceScopeComplete:true,directoryComplete:true};
const modes=['source','stale','zero','unknown','unproven','stock-unavailable'] as const;
type Mode=typeof modes[number];
const rows=Array.from({length:4},(_,i)=>({
 id:`ajes-stats-count_fixture_${i}`,market:'japan',make:'Mazda',model:'Biante',year:2010,
 images:[],catalogPricingMode:'seller',calculationStatus:'needs_data',totalRub:null,sellerPriceRub:50000,
 sourcePrice:100000,sourceCurrency:'JPY',calculationSnapshot:{currencyRate:{currency:'JPY',rateSource:'cbr',sourcePrice:100000,effectiveRate:0.5}},
}));

function Fixture(){
 const [mode,setMode]=useState<Mode>('source');
 const summary=mode==='unknown'?null:mode==='unproven'?{total:639014,stale:false,upperBound:true,observedAt}
  :mode==='zero'?{total:0,stale:false,upperBound:false,observedAt}
  :createAjesSourceCountSummary({total:639014,stale:mode==='stale',observedAt:mode==='stale'?new Date(Date.now()-86400000).toISOString():observedAt},binding);
 const data:RelatedRecommendations={kind:'related',current:{id:mini.id,market:'japan'},make:'BMW',familyModel:'MINI',greenCurrent:false,
  modelTitle:'MINI',marketLabel:'Япония',marketTotal:mode==='zero'?0:null,japanMarketCount:summary,
  greenMarketTotal:mode==='stock-unavailable'?null:mode==='zero'?0:3,
  stockModels:[],sameModel:[],crossMarketGroups:[],marketRows:(mode==='zero'?[]:rows) as any[],partial:mode==='unknown'||mode==='stock-unavailable'};
 const display=presentCatalogOffer(mini);
 const bmw={...mini,id:'ajes-stats-bmw_fixture',model:'3 SERIES',trim:''};
 const china={...mini,id:'china-mini_fixture',market:'china'};
 useEffect(()=>{document.documentElement.dataset.ready='true';},[]);
 return <main>
  <section aria-label="Карточка MINI">
   <nav aria-label="Марка"><a data-mini-brand href={offerBrandPath(mini)}>{display.makeLabel}</a>{display.modelLabel&&<span data-mini-model>{display.modelLabel}</span>}</nav>
   <h1 data-mini-title>{display.title}</h1><a data-mini-offer href={offerPath(mini)}>Открыть карточку</a>
   <output data-source-preserved>{String(JSON.stringify(mini)===sourceBefore)}</output>
   <p data-bmw-title>{presentCatalogOffer(bmw).title}</p><a data-bmw-brand href={offerBrandPath(bmw)}>BMW</a>
   <p data-china-title>{presentCatalogOffer(china).title}</p>
  </section>
  <div className="fixture-modes" aria-label="Состояние счётчика">{modes.map(value=><button key={value} data-count-mode={value} aria-pressed={mode===value} onClick={()=>setMode(value)}>{value}</button>)}</div>
  <RelatedOffersView data={data}/>
 </main>;
}

createRoot(document.getElementById('root')!).render(<Fixture/>);
