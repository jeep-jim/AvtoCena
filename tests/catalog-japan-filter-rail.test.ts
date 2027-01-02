import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {renderToStaticMarkup} from 'react-dom/server';
import {createAjesSourceCountSummary} from '../apps/web/lib/catalog/ajes-source-count';
const require=createRequire(import.meta.url);
test('all-market filtered results retain Japan, filtered stock and navigation conditions',async()=>{
 const mocks:Record<string,string>={
 'china-public-aggregate':`export const omitLegacyChinaAggregate=()=>false;export const withChinaAggregateAuthority=(_market,run)=>run();`,
 'prepared-china-http-fixture':`export const hasIndependentChinaHttpFixture=()=>Boolean(globalThis.__independentChinaSsrFixture);export const readPreparedChinaCompatibility=(q,options)=>globalThis.__independentChinaSsrFixture(q,options);export const readPreparedChinaHomeCards=()=>{throw Error('unexpected China request');};export class PreparedChinaFixtureUnavailable extends Error{}`,
 'editorial-overview':`export const readPublicCatalogOverview=async()=>null;`,
 'ajes-market-selection':`export const usesAjesMarket=async market=>market==='japan';`,
 'ajes-catalog':`export const withAjesCount=async x=>x;`,
 'green-corner-search':`export const filterGreenCorner=(items,params)=>items.filter(x=>x.make===params.make&&x.powerHp<=Number(params.powerTo));export const greenCornerFacets=()=>({makes:[],models:[],bodyTypes:[],fuels:[],transmissions:[],drives:[]});`,
 'green-corner':`import {greenCornerFacets} from './green-corner-search';export const readGreenCorner=async()=>({items:[{id:'match',make:'Volkswagen',powerHp:150},{id:'too-powerful',make:'Volkswagen',powerHp:200},{id:'wrong-brand',make:'Toyota',powerHp:100}]});export const publicGreenOffer=x=>x;export const readGreenCornerPage=async(items,params,clampPage,pageSize)=>{if(pageSize!==6)throw Error('preview must price six cards');const rows=items.filter(x=>x.make===params.make&&x.powerHp<=Number(params.powerTo));return {items:rows,total:rows.length}};export const readGreenCornerSelection=async(params,clampPage,pageSize)=>{const snapshot=await readGreenCorner();return {...await readGreenCornerPage(snapshot.items,params,clampPage,pageSize),facets:greenCornerFacets(snapshot.items)}};`,
 'storage':`export const readCatalogFacets=async()=>({});export const readCatalogNavigationFacets=async()=>{if(globalThis.__catalogFixtureFail)throw Error('fixture outage');return {}};export const searchOffers=async({market})=>({total:globalThis.__catalogFixtureMarketCounts?.[market]??0,items:[],page:1,pageSize:10});export const publicOffer=()=>{throw Error('unexpected local offer projection');};`,
 'market-facets':`export const readGroupedCatalogFacets=async()=>({});`,
 'overview':`export const readCatalogOverview=async()=>null;`,
 'market-page':`export const readCatalogMarketPage=async()=>({total:0,items:[]});export const balanceBusinessRows=x=>x;export const businessOrder=()=>0;export const sortCatalogRows=x=>x;`,
 'live-business-pricing':`export const applyActiveBusinessPricingBatch=async x=>x;`,
 'offer-quality':`export const isRenderablePublicCatalogOffer=()=>true;`,
 'DealerBrowsingContext':`export const DealerLink=({children})=>children;export const useDealerBrowsing=()=>null;`,
 'navigation':`export const redirect=()=>{throw Error('unexpected redirect')};export const useRouter=()=>({refresh:()=>{}});export const usePathname=()=>'/cars';export const useSearchParams=()=>new URLSearchParams();`,
 };
 const ui=['GreenCornerCatalog','AjesCatalog','AjesRail','JapanSectionTabs','GreenCornerRail','PublicHeader','BrandLogoRail','CatalogLoadMore','CatalogCard','CatalogMarketFlag','CatalogFilters','CurrencyRatesStrip'];
 for(const name of ui)mocks[name]=`export function ${name}(){return null;}`;
 // A positive supplier aggregate currently has no coherent admitted proof.
 // The late rail counter therefore remains unavailable, independently of cards.
 mocks.AjesRail+=`export const readAjesRailData=async()=>({count:globalThis.__catalogFixtureInitialCount??null,items:globalThis.__catalogFixtureRailItems??[{id:"one"}]});export const readAjesRailCount=async(market,params)=>{const expected=globalThis.__catalogFixtureExpectedParams??{make:"Volkswagen",city:"Новокузнецк",powerTo:"160",sort:"totalRub"};if(market!=="japan"||Object.entries(expected).some(([key,value])=>params[key]!==value))throw Error("lost filter or unexpected market");globalThis.__catalogFixtureCountReads=(globalThis.__catalogFixtureCountReads??0)+1;return globalThis.__catalogFixtureCount??null;};export function CatalogEmptyResults(){return null;}`;
 const output=await build({entryPoints:['apps/web/components/catalog/CatalogContent.tsx'],bundle:true,platform:'node',format:'cjs',write:false,loader:{'.css':'empty'},jsx:'automatic',packages:'external',plugins:[{name:'fixtures',setup(b){b.onResolve({filter:/.*/},a=>{const n=a.path.split('/').at(-1)!;if(mocks[n])return {path:n,namespace:'fixtures'};});b.onLoad({filter:/.*/,namespace:'fixtures'},a=>({contents:mocks[a.path],loader:'js'}));}}]});
 const m={exports:{} as any};new Function('require','module','exports',output.outputFiles[0].text)(require,m,m.exports);
 const params={make:'Volkswagen',powerTo:'160',sort:'totalRub',city:'Новокузнецк'};
 const tree=await m.exports.CatalogContent({params});const elements:any[]=[];
 const walk=(node:any)=>{if(Array.isArray(node)){node.forEach(walk);return;}if(!node||typeof node!=='object')return;elements.push(node);walk(node.props?.children);walk(node.props?.header);walk(node.props?.brandRail);walk(node.props?.headerAfterBrands);};walk(tree);
 assert.equal(elements.filter(x=>x.type?.name==='ResolvedCatalogCount').length,1,'one public counter across layout slots');
 assert.equal(elements.filter(x=>x.type?.name==='BrandLogoRail').length,1,'one complete public brand rail');
 const counter=elements.find(x=>x.type?.name==='ResolvedCatalogCount');
 const summary=await counter.props.summary;assert.deepEqual(summary,{total:1,countIncomplete:true,countPrecision:'unknown'});
 const label=await counter.type(counter.props);assert.equal(renderToStaticMarkup(label).replace(/<[^>]*>/g,''),'');
 assert.match(renderToStaticMarkup(label),/data-catalog-count-precision="unknown"/);
 assert.doesNotMatch(renderToStaticMarkup(label),/data-catalog-result-value/,'the confirmed stock subset is not a full inventory count');
 const dealer={id:'test',markets:['japan'],href:'/dealers/test',preview:false};
 elements.length=0;walk(await m.exports.CatalogContent({params,dealer,embedded:true}));
 assert.deepEqual(await elements.find(x=>x.type?.name==='ResolvedCatalogCount').props.summary,{total:1,countIncomplete:true,countPrecision:'unknown'});
 const fixture=globalThis as any,observedAt=new Date().toISOString();
 const binding={requestedQueryHash:'a'.repeat(64),sourceQueryHash:'b'.repeat(64),evidenceEpoch:'c'.repeat(64),sourceScopeComplete:true,directoryComplete:true};
 const source=createAjesSourceCountSummary({total:147867,stale:false,observedAt},binding);
 const audiParams={make:'Audi',city:'Новокузнецк'};
 try{
  fixture.__catalogFixtureExpectedParams=audiParams;
  fixture.__catalogFixtureMarketCounts={china:120,korea:40,uae:15,europe:7,georgia:0};
  for(const [count,precision,expectedTotal] of [
   [source,'source-upper-bound',148049],
   [createAjesSourceCountSummary({total:147867,stale:false,observedAt},{...binding,sourceScopeComplete:false}),'source-candidates',148049],
   [{total:73,stale:false,observedAt,upperBound:false},'exact',255],
  ] as const){
   fixture.__catalogFixtureCount=count;fixture.__catalogFixtureCountReads=0;
   elements.length=0;walk(await m.exports.CatalogContent({params:audiParams}));
   const aggregate=elements.find(x=>x.type?.name==='ResolvedCatalogCount'),value=await aggregate.props.summary;
   assert.equal(value.total,expectedTotal,'the global Audi number sums actual market aggregates, not the six visible cards');
   assert.equal(value.countIncomplete,false);assert.equal(value.countPrecision,precision);
   const markup=renderToStaticMarkup(await aggregate.type(aggregate.props));
   assert.match(markup,/data-catalog-result-value/);assert.match(markup,new RegExp(`data-catalog-count-precision="${precision}"`));
   assert.equal(markup.replace(/<[^>]*>/g,''),expectedTotal.toLocaleString('ru-RU'),'one numeric result label retains the actual aggregate and precision');
   assert.doesNotMatch(markup,/уточняется|базе аукционов|Найдено|Показано| авто/);
   assert.equal(fixture.__catalogFixtureCountReads,1,'reuse the existing independent scalar; do not scan cards for a total');
  }
  for(const count of [null,{...source,stale:true},{...source,observedAt:new Date(Date.now()-1800001).toISOString()},
   {total:147867,stale:false,observedAt,upperBound:true}, {...source,total:0}]){
   fixture.__catalogFixtureCount=count;
   elements.length=0;walk(await m.exports.CatalogContent({params:audiParams}));
   const aggregate=elements.find(x=>x.type?.name==='ResolvedCatalogCount'),value=await aggregate.props.summary;
   assert.equal(value.countIncomplete,true);assert.equal(value.countPrecision,'unknown');
   const markup=renderToStaticMarkup(await aggregate.type(aggregate.props));
   assert.equal(markup.replace(/<[^>]*>/g,''),'');assert.match(markup,/data-catalog-count-precision="unknown"/);assert.doesNotMatch(markup,/data-catalog-result-value/);
  }
  fixture.__catalogFixtureCount=source;fixture.__catalogFixtureInitialCount={...source,stale:true};
  elements.length=0;walk(await m.exports.CatalogContent({params:audiParams}));
  assert.equal((await elements.find(x=>x.type?.name==='ResolvedCatalogCount').props.summary).total,148049,
   'a fresh independently streamed counter supersedes stale rail data just as it does in the section');
  fixture.__catalogFixtureInitialCount=null;fixture.__catalogFixtureRailItems=[];
  fixture.__catalogFixtureCount=createAjesSourceCountSummary({total:0,stale:false,observedAt},binding);
  elements.length=0;walk(await m.exports.CatalogContent({params:audiParams}));
  assert.deepEqual(await elements.find(x=>x.type?.name==='ResolvedCatalogCount').props.summary,
   {total:182,countIncomplete:false,countPrecision:'source-upper-bound'},'a genuine zero remains a known market count');
 }finally{
  for(const key of ['__catalogFixtureExpectedParams','__catalogFixtureMarketCounts','__catalogFixtureCount','__catalogFixtureCountReads','__catalogFixtureInitialCount','__catalogFixtureRailItems'])delete fixture[key];
 }
 elements.length=0;walk(tree);
 const rails=elements.filter(x=>x.type?.name==='AjesRail');
 assert.equal(rails.length,1);assert.deepEqual(rails.find(x=>!x.props.market).props.params,params);
 const green=elements.find(x=>x.type?.name==='GreenCornerRail');assert.equal(green.props.total,1);assert.equal(green.props.items[0].id,'match');
 const link=new URL(green.props.href,'https://avtocena.com');for(const [key,value] of Object.entries(params))assert.equal(link.searchParams.get(key),key==="city"?"novokuznetsk":value);assert.equal(link.searchParams.get('stock'),'green');
 (globalThis as any).__catalogFixtureFail=true;
 try{
  const failed=await m.exports.CatalogContent({params});elements.length=0;walk(failed);
  const sidebar=elements.find(x=>x.type?.name==='CatalogSidebar');
  assert.match(sidebar.props.resultError,/Выбранные условия сохранены/);
  assert.deepEqual(sidebar.props.filters.props.initial,params);
  assert.ok(elements.some(x=>x.type?.name==='PublicHeader'),'catalog outage retains navigation');
 }finally{delete (globalThis as any).__catalogFixtureFail;}
 const independentCalls:any[]=[];
 (globalThis as any).__independentChinaSsrFixture=async(q:any,options:any)=>{
  independentCalls.push({q,options});if(options.unsupported)throw Error('prepared_china_unavailable');
  return {generationId:'gen_independent_fixture',items:[{id:'current-che168',market:'china'}],total:120,page:2,pageSize:24,
   facets:{makes:['Volkswagen'],models:[],markets:['china'],bodyTypes:[],fuels:[],transmissions:[],drives:[]}};
 };
 try{
  for(const source of ['ajes','existing']){
   elements.length=0;walk(await m.exports.CatalogContent({params:{...params,market:'china',source,page:'2'}}));
   const cards=elements.find(x=>x.type?.name==='CatalogLoadMore');assert.ok(cards,source);assert.equal(cards.props.initialCount,1);
   assert.equal(cards.props.query.market,'china');assert.equal(cards.props.query.powerTo,160);
   assert.equal(elements.some(x=>x.type?.name==='AjesRail'),false);
   const {q,options}=independentCalls.at(-1);assert.equal(options.unsupported,false);assert.equal(q.city,'Новокузнецк');assert.equal(q.page,2);
  }
  assert.equal(independentCalls.length,2);
  elements.length=0;walk(await m.exports.CatalogContent({params:{market:'japan',source:'existing',stock:'all'}}));
  assert.equal(elements.find(x=>x.type?.name==='AjesCatalog').props.params.source,'existing');
 }finally{delete (globalThis as any).__independentChinaSsrFixture;}


});
