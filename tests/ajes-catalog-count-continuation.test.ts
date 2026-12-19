import {trackJapanProjection} from '../apps/web/lib/catalog/japan-projection-ready';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {readFilteredAjesPage,readPowerOrderedAjesPage,ajesPowerEvidenceEpoch,assertAjesPowerCursorEpoch} from '../apps/web/lib/catalog/ajes-filtered-page';
import {AjesCursorRefreshRequired} from '../apps/web/lib/catalog/ajes-query';
import {AjesUnavailable} from '../apps/web/lib/catalog/ajes-client';
import {normalizeJapanCatalogParams} from '../apps/web/lib/catalog/catalog-filter-query';
import {createJapanAwdCoverage} from '../apps/web/lib/catalog/japan-awd-local-count';
import {createJapanAwdTail} from '../apps/web/lib/catalog/japan-awd-tail';

type Row={id:string;known:boolean;drive?:string;totalRub?:number;operational?:{raw:{finalPriceJpy:number}}};
type Page={items:Row[];received:number;observedAt:string;partial?:boolean;stale?:boolean};
const rows=(page:number,count=24,known=true):Row[]=>Array.from({length:count},(_,i)=>({id:`ajes-stats-${page}-${i}`,known}));
const summary=(total:number,upperBound=true,tag='a')=>({total,upperBound,stale:false,observedAt:new Date().toISOString(),
 ...(upperBound?{sourceCountProof:{requestedQueryHash:tag.repeat(64)}}:{countProof:{coverageHash:tag.repeat(64),evidenceEpoch:tag.repeat(64),sourceTotal:total,knownTotal:0}})});

// Exercise the actual catalog-page function with controlled source/count
// adapters. No application bootstrap, supplier request or copied reader logic.
function fixture(tracked?:{scalar:{total:number;observedAt:string};omitId?:boolean}){
 const state={pending:undefined as Promise<void>|undefined,driveSummary:null as any,needsRearm:false,schedules:0,count:null as any,countReads:0,reads:[] as number[],sourceWidths:[] as number[],sourceSorts:[] as (string|undefined)[],scopeComplete:true,revision:'editorial-1',calculationDigest:null as string|null,
  pricingDigest:'price-1',source:async(page:number,_size=24):Promise<Page>=>({items:rows(page),received:24,observedAt:new Date().toISOString()})};
 const query=(params:Record<string,unknown>)=>({table:'stats',make:'AUDI',model:'A4',page:Number(params.page||1),pageSize:24,
  ...(params.powerTo?{powerTo:Number(params.powerTo)}:{}),...(params.sort?{sort:String(params.sort)}:{}),...(params.drive?{drive:String(params.drive)}:{})});
 const bindings={trackJapanProjection,
  createJapanAwdTail,restoreJapanAwdSummary:async()=>state.needsRearm,getJapanAwdSummary:()=>state.driveSummary,headers:async()=>new Map([['x-real-ip','127.0.0.1']]),
  scheduleJapanAwdSummary:(_params:unknown,_epoch:string,_snapshot:unknown,ip:string)=>{
   assert.equal(ip,'127.0.0.1');state.schedules++;return state.pending;
  },
  normalizeJapanCatalogParams,
  ajesClient:{localAwd:createJapanAwdCoverage(source=>source==='saved'?tracked?.scalar:undefined)},
  ajesQuery:(q:{aggregate?:string})=>({sql:q.aggregate==='count'?'saved':'list'}),
  ajesRequestedCountQueryHash:()=> 'e'.repeat(64),
  process:{env:{AVTOCENA_RELEASE_SHA:'a'.repeat(40)}},
  assertAjesJapanMarket:(market:unknown)=>assert.equal(market,'japan'),
  ajesResultFilter:(params:Record<string,unknown>)=>({active:Boolean(params.powerTo||params.budgetTo),powerFilter:Boolean(params.powerTo),priceFilter:Boolean(params.budgetTo),hideSanctioned:params.hideSanctioned==='1',matchesSanctions:()=>true,matchesPower:()=>true,matches:()=>true}),
  readAjesSourceSelection:async(query:any)=>({query,selectionIncomplete:false,sourceScopeComplete:true}),
  readAjesPublicEvidenceSnapshot:async()=>({editorial:{revision:state.revision,entries:{}},calculationIndex:state.calculationDigest?{digest:state.calculationDigest}:null}),
  captureAjesCountPricingContext:async()=>({digest:state.pricingDigest,run:async(work:()=>Promise<any>)=>work(),price:async(items:Row[])=>items}),
  ajesPowerEvidenceEpoch,assertAjesPowerCursorEpoch,ajesCatalogQuery:query,AjesCursorRefreshRequired,
  japanLocalPowerHp:(row:Row)=>row.known?150:undefined,japanSupplierPower:()=>undefined,japanUnknownPower:(row:Row)=>!row.known,
  resolvedCatalogQuery:async(key:string)=>({query:query(JSON.parse(key)),modelDirectoryUnavailable:false,makeDirectoryUnavailable:false}),
  ajesSourceScopeSupportsExactCount:(q:any)=>state.scopeComplete&&!q.drive,parseCatalogSort:(value?:string)=>value?value.split(','):[],
  readAjesCountSummary:async()=>{state.countReads++;if(state.count===null)throw new AjesUnavailable('count_unavailable');return state.count;},
  readAjesPublic:async(q:{page:number;pageSize:number;sort?:string},opts:any)=>{
   state.reads.push(q.page);state.sourceWidths.push(q.pageSize);state.sourceSorts.push(q.sort);
   const result=await state.source(q.page,q.pageSize);
   if(!tracked)return result;
   const ids=result.items.map(row=>row.id);
   opts.onListIds(tracked.omitId?ids.slice(1):ids,()=>true);
   return {...result,page:q.page,pageSize:q.pageSize,sourceReceipt:{kind:'list',outcome:'fresh',page:q.page,pageSize:q.pageSize},
    items:result.items.map(row=>({...row,sourceOfferId:row.id}))};
  },
  safePublicPricing:(row:Row)=>row,hasEncyclopediaCalculationEvidence:()=>false,japanPreviewParameters:()=>({}),
  applyAjesAdmittedPricingBatch:async(items:Row[])=>items,readFilteredAjesPage,readPowerOrderedAjesPage,
  sortCatalogRows:(items:Row[],sort:string)=>[...items].sort((a,b)=>(sort==='totalRubDesc'?-1:1)*(Number(a.totalRub)-Number(b.totalRub))),withCatalogEditorialSnapshot:async(_index:unknown,work:()=>Promise<any>)=>work(),
  publicOffer:(row:Row)=>row,japanPowerFilterSummary:(items:Row[])=>({shown:items.length}),
 };
 const source=readFileSync(new URL('../apps/web/lib/catalog/ajes-catalog.ts',import.meta.url),'utf8');
 const start=source.indexOf('export async function readAjesCatalogPage('),end=source.indexOf('/** Add once to totals',start);
 assert(start>=0&&end>start);
 const body=stripTypeScriptTypes(source.slice(start,end).replace(/^export /,''),{mode:'transform'});
 const readPage=new Function(...Object.keys(bindings),body+'\nreturn readAjesCatalogPage;')(...Object.values(bindings));
 return {state,readPage};
}

test('one complete source response proves its locally selected drive count without substituting all received rows',async()=>{
 const {state,readPage}=fixture();
 const source=rows(1,7).map((row,index)=>({...row,drive:index<3?'awd':'fwd'}));
 state.source=async()=>({items:source,received:source.length,observedAt:new Date().toISOString()});
 const page=await readPage({market:'japan',drive:'awd'},undefined,{includeCount:false});
 assert.deepEqual(page.items,source.slice(0,3));
 assert.equal(page.total,3);assert.equal(page.countSummary.total,3);assert.equal(page.countSummary.upperBound,false);
 assert.equal(page.hasMore,false);assert.equal(page.sourceScopeComplete,true);assert.deepEqual(state.reads,[1]);assert.equal(state.countReads,0);
 state.scopeComplete=false;
 const restricted=await readPage({market:'japan',drive:'awd'},undefined,{includeCount:false});
 assert.equal(restricted.total,null);assert.equal(restricted.countSummary,null,'unproven neighboring restrictions still block an exact count');
});

test('a short LIST cannot bypass the coverage veto or lose its cards on a conflicting saved count',async()=>{
 const observedAt=new Date().toISOString();
 for(const [total,omitId,expected] of [[47,false,null],[0,false,null],[7,true,null],[7,false,3]] as const){
  const {state,readPage}=fixture({scalar:{total,observedAt},omitId});
  const items=rows(1,7).map((row,i)=>({...row,drive:i<3?'awd':'fwd'}));
  state.source=async()=>({items,received:7,observedAt});
  const page=await readPage({market:'japan',drive:'awd'},undefined,{includeCount:false});
  assert.equal(page.items.length,3);assert.equal(page.total,expected);
  assert.equal(page.countSummary?.total??null,expected);
  if(expected===null)assert.equal(page.japanNavigation,undefined);
  assert.equal(state.countReads,0);assert.deepEqual(state.reads,[1]);
 }
});

test('a full terminal LIST and a later saved scalar yield local AWD page links without probing the next batch',async()=>{
 const now=Date.now(),observedAt=new Date(now-1000).toISOString();
 const {state,readPage}=fixture({scalar:{total:48,observedAt:new Date(now).toISOString()}});
 const items=rows(1,48).map(row=>({...row,drive:'awd'}));
 state.source=async page=>{assert.equal(page,1);return {items,received:48,observedAt};};
 const params={market:'japan',drive:'awd'};
 const first=await readPage(params,undefined,{includeCount:false});
 assert.equal(first.items.length,24);assert.equal(first.total,48);
 assert.equal(first.japanNavigation.pageCount,2);
 assert.equal(first.japanNavigation.cursors[2],first.nextCursor);
 const last=await readPage({...params,page:'2',after:first.nextCursor},undefined,{includeCount:false});
 assert.equal(last.items.length,24);assert.equal(last.total,48);
 assert.equal(last.hasMore,false);assert.equal(last.nextCursor,null);
 assert.equal(state.countReads,0);assert.deepEqual(state.reads,[1,1]);
});

test('multi-response drive filtering and retained pages never turn loaded matches into a full total',async()=>{
 for(const stale of [false,true]){
  const {state,readPage}=fixture();
  state.source=async(page)=>({items:rows(page,page===1?48:5).map((row,index)=>({...row,drive:index%4===0?'awd':'fwd'})),
   received:page===1?48:5,observedAt:new Date().toISOString(),...(stale?{stale:true,partial:true}:{})});
  const page=await readPage({market:'japan',drive:'awd'},undefined,{includeCount:false});
  assert.ok(page.items.length>0);assert.equal(page.total,null);assert.equal(page.countSummary,null);
  assert.deepEqual(state.reads,stale?[1]:[1,2]);
 }
});

test('drive reads raw48 while returning visible24 and resumes the same source batch',async()=>{
 const {state,readPage}=fixture();
 const source=rows(1,47).map(row=>({...row,drive:'awd'}));
 state.source=async(page,size)=>{const items=source.slice((page-1)*size,page*size);return {items,received:items.length,observedAt:new Date().toISOString()};};
 const first=await readPage({market:'japan',drive:'awd'},undefined,{includeCount:false});
 assert.deepEqual(first.items,source.slice(0,24));assert.equal(first.pageSize,24);assert.equal(first.total,47);assert.equal(first.countSummary.total,47);assert.equal(first.countSummary.upperBound,false);assert.equal(first.hasMore,true);
 const second=await readPage({market:'japan',drive:'awd',page:'2',after:first.nextCursor},undefined,{includeCount:false});
 assert.deepEqual(second.items,source.slice(24));assert.equal(second.pageSize,24);assert.equal(second.hasMore,false);
 assert.equal(second.total,47);assert.equal(second.countSummary.total,47);assert.equal(second.countSummary.upperBound,false);
 assert.deepEqual(state.reads,[1,1]);assert.deepEqual(state.sourceWidths,[48,48]);
 const before=state.reads.length;
 await assert.rejects(readPage({market:'japan',drive:'awd',page:'2'},undefined,{includeCount:false}),AjesCursorRefreshRequired);
 assert.equal(state.reads.length,before);
});

test('a direct AWD tail visit keeps only an exact first-batch total, never the size of the last batch',async()=>{
 const {state,readPage}=fixture();
 const params={market:'japan',drive:'awd'};
 const open=(query:any)=>readPage(query,undefined,{includeCount:false});
 for(const length of [25,31,46]){
  const items=rows(1,length).map(row=>({...row,drive:'awd'}));
  const observedAt=new Date().toISOString();
  state.source=async()=>({items,received:items.length,observedAt});
  const first=await open(params),link={...params,page:'2',after:first.nextCursor};
  const direct=await open(link);
  assert.equal(direct.items.length,length-24);assert.equal(direct.total,length);
  assert.equal(direct.countSummary.observedAt,observedAt);
  state.source=async()=>({items,received:items.length,observedAt,stale:true,partial:true});
  assert.equal((await open(link)).total,null);
  state.source=async()=>({items:items.slice(1),received:items.length-1,observedAt});
  await assert.rejects(open(link),AjesCursorRefreshRequired);
 }
 state.source=async page=>{
  const items=rows(page,page===1?48:7).map((row,index)=>({...row,drive:index<24?'awd':'fwd'}));
  return {items,received:items.length,observedAt:new Date().toISOString()};
 };
 const first=await open(params),last=await open({...params,page:'2',after:first.nextCursor});
 assert.equal(last.items.length,7);assert.equal(last.total,null);assert.equal(last.countSummary,null);
 assert.equal(state.countReads,0);
});

for(const power of [false,true])test(`count availability, value and observation metadata do not change ${power?'power':'ordinary'} continuation`,async()=>{
 const {state,readPage}=fixture();
 const params={market:'japan',make:'Audi',model:'A4',city:'Новокузнецк',...(power?{powerTo:'160'}:{})};
 const first=await readPage(params,undefined,{includeCount:false});
 assert.equal(state.countReads,0);assert.equal(first.items.length,24);assert.equal(first.total,null);assert(first.nextCursor);
 state.count=summary(24,false);
 const countedFirst=await readPage(params);
 assert.equal(countedFirst.nextCursor,first.nextCursor,'a later scalar observation is not a cursor epoch');
 assert.equal(countedFirst.hasMore,true,'a count equal to loaded rows cannot truncate the source continuation');
 for(const [total,upperBound,tag] of [[999,true,'b'],[0,true,'c'],[48,false,'d']] as const){
  state.count={...summary(total,upperBound,tag),observedAt:'2026-11-28T12:34:56.000Z'};
  const second=await readPage({...params,page:'2',after:first.nextCursor});
  assert.equal(second.items.length,24);assert.deepEqual(second.items,rows(2).map(row=>({...row,deliveryCity:params.city})));assert.equal(second.hasMore,true);
  assert(second.nextCursor);assert.equal(second.total,upperBound?null:48);
  assert.equal(second.countSummary,state.count,'source-scope metadata remains distinct from exact total');
 }
 assert.deepEqual(state.reads,[1,1,2,2,2]);
});

for(const sort of ['totalRub','totalRubDesc'])test(`auction ${sort} retains source order within known then unknown across the page boundary`,async()=>{
 const {state,readPage}=fixture();
 const source=Array.from({length:53},(_,i):Row=>({id:`ajes-stats-auction-${i}`,known:i%3!==0,
  totalRub:500000+((i*37)%53)*10000,operational:{raw:{finalPriceJpy:100000+i*1000}}}));
 if(sort==='totalRubDesc')source.reverse();
 state.source=async(page)=>{const items=source.slice((page-1)*24,page*24);return {items,received:items.length,observedAt:new Date().toISOString()};};
 const params={market:'japan',powerTo:'160',sort,city:'Новокузнецк'};
 const first=await readPage(params,undefined,{includeCount:false});
 const second=await readPage({...params,page:'2',after:first.nextCursor},undefined,{includeCount:false});
 const all=[...first.items,...second.items];
 const ordered=[...source.filter(row=>row.known),...source.filter(row=>!row.known)];
 assert.equal(first.items.length,24);assert.equal(second.items.length,24);
 assert.deepEqual(all.map(row=>row.id),ordered.slice(0,48).map(row=>row.id),'no independent re-sort of either page or power phase');
 assert.equal(new Set(all.map(row=>row.id)).size,48);
 assert.ok(state.sourceSorts.every(value=>value===sort),'source order is retained in both power phases');
 assert.ok(all.every(row=>row.deliveryCity===params.city),'appended Japan cards keep the requested city');
 assert.deepEqual(all.map(row=>row.totalRub),ordered.slice(0,48).map(row=>row.totalRub),'city calculations are preserved, not replaced by auction prices');
 assert.deepEqual(all.map(row=>row.japanAuctionPriceJpy),ordered.slice(0,48).map(row=>row.operational!.raw.finalPriceJpy));
 assert.ok(all.every(row=>row.japanCatalogPriceOrder==='auction'));
 assert.ok(first.items.every(row=>row.known));
 assert.ok(second.items.slice(0,11).every(row=>row.known));assert.ok(second.items.slice(11).every(row=>!row.known));
 assert.match(first.nextCursor,/^j2\.k\./);assert.match(second.nextCursor,/^j2\.u\./);
 assert.deepEqual(state.reads,[1,2,2,3,1,2],'the phase changes only after source exhaustion and retains the partial-page membership');
 const third=await readPage({...params,page:'3',after:second.nextCursor},undefined,{includeCount:false});
 assert.equal(third.items.length,5);assert.equal(third.nextCursor,null);assert.equal(third.hasMore,false);
 assert.deepEqual([...all,...third.items].map(row=>row.id),ordered.map(row=>row.id));
 assert.equal(new Set([...all,...third.items].map(row=>row.id)).size,53);
});

test('an already issued single-phase price cursor requests a fresh first page before source reads',async()=>{
 const {state,readPage}=fixture();
 const previous=await readFilteredAjesPage<Row>({page:1,pageSize:24,cursorKey:'previous single-phase price selection',itemKey:row=>row.id,read:state.source});
 assert.match(previous.nextCursor!,/^j1\./);
 await assert.rejects(readPage({market:'japan',powerTo:'160',sort:'totalRubDesc',page:'2',after:previous.nextCursor}),AjesCursorRefreshRequired);
 assert.deepEqual(state.reads,[]);assert.equal(state.countReads,0);
});

test('an older runtime two-phase price cursor refreshes before source reads',async()=>{
 const {state,readPage}=fixture();
 const epoch=ajesPowerEvidenceEpoch({runtimeSha:'b'.repeat(40),editorialRevision:'editorial-1',calculationDigest:null});
 const previous=await readPowerOrderedAjesPage<Row>({page:1,pageSize:24,evidenceEpoch:epoch,cursorKey:'previous power and price selection',
  itemKey:row=>row.id,known:row=>row.known,read:state.source});
 assert.match(previous.nextCursor!,/^j2\./);
 await assert.rejects(readPage({market:'japan',powerTo:'160',sort:'totalRubDesc',page:'2',after:previous.nextCursor}),AjesCursorRefreshRequired);
 assert.deepEqual(state.reads,[]);assert.equal(state.countReads,0);
});

test('zero counts do not erase fresh rows and large counts do not extend an exhausted list',async()=>{
 const {state,readPage}=fixture();state.count=summary(0,false);
 const first=await readPage({market:'japan'});
 assert.equal(first.items.length,24);assert.equal(first.total,null);assert.equal(first.hasMore,true);
 state.count=summary(1000,false);
 state.source=async(page)=>({items:rows(page,3),received:3,observedAt:new Date().toISOString()});
 const last=await readPage({market:'japan',page:'2',after:first.nextCursor});
 assert.equal(last.items.length,3);assert.equal(last.hasMore,false);assert.equal(last.nextCursor,null);
 const numbered=await readPage({market:'japan',page:'2'});
 assert.equal(numbered.items.length,3);assert.equal(numbered.hasMore,false,'a scalar count does not require a cursor for a normal numbered request');
});

test('source count scope cannot turn a successful filtered list into a transport failure',async()=>{
 const {state,readPage}=fixture();state.scopeComplete=false;
 state.source=async()=>({items:[],received:0,observedAt:new Date().toISOString()});
 const result=await readPage({market:'japan',fuel:'diesel'},undefined,{includeCount:false});
 assert.equal(result.partial,false);assert.equal(result.interrupted,false);assert.equal(result.hasMore,false);
 assert.equal(result.sourceScopeComplete,false);assert.equal(result.total,null,'no local exact count is manufactured');
});

test('positive counts preserve useful cards and the failed source offset on a later refusal',async()=>{
 const {state,readPage}=fixture();state.count=summary(999,false);
 state.source=async(page)=>{if(page===2)throw new AjesUnavailable('visitor_restricted');return {items:rows(1,1),received:24,observedAt:new Date().toISOString()};};
 const page=await readPage({market:'japan'});
 assert.deepEqual(page.items,rows(1,1));assert.equal(page.partial,true);assert.equal(page.interrupted,true);
 assert.equal(page.hasMore,true);assert.match(page.nextCursor,/^j1\.2\.0\.2\./);assert.deepEqual(state.reads,[1,2]);
});

test('positive counts cannot replace a retained stale-page retry with a nonexistent continuation',async()=>{
 const {state,readPage}=fixture();state.count=summary(999,false);
 state.source=async(page)=>({items:rows(page),received:24,observedAt:new Date().toISOString(),stale:true});
 const page=await readPage({market:'japan'});
 assert.equal(page.items.length,24);assert.equal(page.stale,true);assert.equal(page.hasMore,false);assert.equal(page.nextCursor,null);
 assert.deepEqual(state.reads,[1]);
});

for(const change of ['editorial','calculation','pricing'] as const)test(`${change} evidence remains bound independently of counts`,async()=>{
 const {state,readPage}=fixture();const params={market:'japan',...(change==='pricing'?{budgetTo:'2000000'}:{})};
 const first=await readPage(params,undefined,{includeCount:false});
 if(change==='editorial')state.revision='editorial-2';
 if(change==='calculation')state.calculationDigest='c'.repeat(64);
 if(change==='pricing')state.pricingDigest='price-2';
 const before=state.reads.length;
 await assert.rejects(readPage({...params,page:'2',after:first.nextCursor},undefined,{includeCount:false}),AjesCursorRefreshRequired);
 assert.equal(state.reads.length,before,'changed membership evidence is rejected before a source LIST read');
});

test('broad AWD page, last, previous and forward continuation use one exact summary even when SSR skips count',async()=>{
 const observedAt=new Date().toISOString();
 const {state,readPage}=fixture({scalar:{total:293,observedAt}});
 const raw=rows(1,293).map((r,i)=>({...r,drive:i%3===0?'awd':'fwd'}));
 const selected=raw.filter(row=>row.drive==='awd');
 state.source=async(page,size=48)=>{
  const items=raw.slice((page-1)*size,page*size);
  return {items,received:items.length,observedAt};
 };
 const params={market:'japan',drive:'awd',city:'Новокузнецк'};
 const open=(page=1,after?:string,extra={})=>readPage({...params,page:String(page),after,...extra},undefined,{includeCount:false});
 const cold=await open();
 assert.equal(cold.countSummary,null);assert.equal(cold.japanNavigation,undefined);
 assert.equal(state.schedules,1);
 const drive={total:selected.length,stale:false,upperBound:false,observedAt,
  driveProof:{sourceTotal:293,coverageHash:'d'.repeat(64),digest:'server-only-digest'},privateField:'server-only'};
 const publicCount={total:98,observedAt,upperBound:false,stale:false};
 state.driveSummary=drive;state.reads.length=0;
 const first=await open();
 assert.equal(first.total,98);assert.deepEqual(first.countSummary,publicCount);
 assert.doesNotMatch(JSON.stringify(first),/driveProof|coverageHash|server-only/);
 assert.equal(drive.driveProof.digest,'server-only-digest');
 assert.deepEqual(state.reads,[1,2]);assert.equal(first.japanNavigation.pageCount,5);
 assert.equal(first.japanNavigation.cursors[2],first.nextCursor);
 const lastToken=first.japanNavigation.cursors[5];
 assert.match(lastToken,/^j5\./);
 const last=await open(5,lastToken);
 assert.equal(last.total,98);assert.equal(last.hasMore,false);assert.equal(last.nextCursor,null);
 assert.deepEqual(last.countSummary,publicCount);
 assert.doesNotMatch(JSON.stringify(last),/driveProof|coverageHash|server-only/);
 assert.deepEqual(last.items.map((o:Row)=>o.id),selected.slice(96).map(o=>o.id));
 assert.deepEqual(state.reads,[1,2,7]);
 const previous=await open(4,last.japanNavigation.cursors[4]);
 assert.deepEqual(previous.items.map((o:Row)=>o.id),selected.slice(72,96).map(o=>o.id));
 assert.match(previous.nextCursor,/^j1\./);assert.equal(previous.total,98);
 const next=await open(5,previous.nextCursor);
 assert.deepEqual(next.items,last.items);assert.equal(next.hasMore,false);
 assert.equal(state.countReads,0);assert.equal(state.schedules,1);
 const n=state.reads.length;
 await assert.rejects(open(5,lastToken,{sort:'totalRubDesc'}),AjesCursorRefreshRequired);
 await assert.rejects(open(5,lastToken,{yearFrom:'2020'}),AjesCursorRefreshRequired);
 state.driveSummary=null;
 await assert.rejects(open(5,lastToken),AjesCursorRefreshRequired);
 assert.equal(state.reads.length,n);
});

test('broad proof never replaces complete local observations, missing identities, stale or changed raw windows',async()=>{
 const observedAt=new Date().toISOString();
 for(const mode of ['local','missing','stale','size','filtered'] as const){
  const {state,readPage}=fixture({scalar:{total:mode==='local'?48:300,observedAt},omitId:mode==='missing'});
  state.driveSummary={total:99,stale:false,upperBound:false,observedAt,
   driveProof:{sourceTotal:300,coverageHash:'d'.repeat(64)}};
  const items=rows(1,mode==='size'?40:48).map(row=>({...row,drive:'awd'}));
  state.source=async()=>({items,received:items.length,observedAt:new Date(Date.parse(observedAt)-1000).toISOString(),stale:mode==='stale'});
  const input={market:'japan',drive:'awd',...(mode==='filtered'?{chassis:'RE4'}:{})};
  const page=await readPage(input,undefined,{includeCount:false});
  assert.equal(page.items.length,24);
  assert.equal(page.total,mode==='local'?48:null);
  assert.equal(page.japanNavigation?.pageCount,mode==='local'?2:undefined);
  assert.equal(state.schedules,0);
 }
});

test('SSR streams a late drive count and bound last link without repeating the LIST or losing the delivery city',async()=>{
 const observedAt=new Date().toISOString(),city='Новокузнецк';
 const {state,readPage}=fixture({scalar:{total:293,observedAt}});
 const raw=rows(1,293).map((row,i)=>({...row,drive:i%3===0?'awd':'fwd'}));
 state.source=async(page,size=48)=>{
  const items=raw.slice((page-1)*size,page*size);
  return {items,received:items.length,observedAt};
 };
 let release!:()=>void;
 state.pending=new Promise<void>(done=>{release=done;});
 const params={market:'japan',city,drive:'awd'};
 const first=await readPage(params,undefined,{includeCount:false,streamDriveSummary:true});
 assert.equal(first.total,null);assert.equal(first.items.length,24);
 assert.equal(first.japanNavigation,undefined);assert.ok(first.pendingDrive);
 assert.equal(state.schedules,1);assert.deepEqual(state.reads,[1,2]);
 state.driveSummary={total:98,stale:false,upperBound:false,observedAt,
  driveProof:{sourceTotal:293,coverageHash:'b'.repeat(64),digest:'server-only-digest'},privateField:'server-only'};
 release();
 const update=await first.pendingDrive;
 const {summary,navigation}=update;
 assert.deepEqual(summary,{total:98,observedAt,stale:false,upperBound:false});
 assert.doesNotMatch(JSON.stringify(update),/driveProof|coverageHash|server-only/);
 assert.equal(summary.total,98);assert.equal(navigation.pageCount,5);
 assert.deepEqual(state.reads,[1,2]);assert.equal(state.countReads,0);
 assert.equal(navigation.cursors[2],first.nextCursor);assert.match(navigation.cursors[5],/^j5\./);
 const last=await readPage({...params,page:'5',after:navigation.cursors[5]},undefined,{includeCount:false});
 assert.equal(last.total,98);assert.equal(last.items.length,2);
 assert.equal(last.hasMore,false);assert.equal(last.nextCursor,null);
 assert.ok(last.items.every((row:any)=>row.deliveryCity===city));
 assert.deepEqual(state.reads,[1,2,7]);
});

test('no delayed update is published for a different source width, changed evidence, failure or API-only request',async()=>{
 for(const mode of ['width','epoch','unavailable','api'] as const){
  const observedAt=new Date().toISOString();
  const {state,readPage}=fixture({scalar:{total:293,observedAt}});
  state.source=async page=>({items:rows(page,48).map((row,i)=>({...row,drive:i%3===0?'awd':'fwd'})),received:48,observedAt});
  let release!:()=>void;
  state.pending=new Promise<void>(done=>{release=done;});
  const first=await readPage({market:'japan',drive:'awd'},undefined,{includeCount:false,streamDriveSummary:mode!=='api'});
  if(mode==='epoch')state.revision='editorial-2';
  if(mode!=='unavailable')state.driveSummary={total:54,stale:false,upperBound:false,observedAt,
   driveProof:{sourceTotal:mode==='width'?60:293,coverageHash:'a'.repeat(64)}};
  release();
  if(mode==='api')assert.equal(Object.hasOwn(first,'pendingDrive'),false);
  else assert.equal(await first.pendingDrive,null);
  assert.equal(first.total,null);assert.equal(first.items.length,24);
  assert.deepEqual(state.reads,[1,2]);assert.equal(state.schedules,1);
 }
});

test('only a complete broad AWD first page refreshes a nearing-expiry observation without delaying the response',async()=>{
 const observedAt=new Date(Date.now()-26*60000).toISOString();
 const {state,readPage}=fixture({scalar:{total:293,observedAt}});
 const raw=rows(1,293).map((row,i)=>({...row,drive:i%3===0?'awd':'fwd'}));
 state.source=async(page,width=48)=>{
  const items=raw.slice((page-1)*width,page*width);
  return {items,received:items.length,observedAt};
 };
 state.driveSummary={total:98,stale:false,upperBound:false,observedAt,driveProof:{sourceTotal:293,coverageHash:'a'.repeat(64)}};
 state.pending=new Promise<void>(()=>{});
 const options={includeCount:false,streamDriveSummary:true};
 const params={market:'japan',drive:'awd',city:'Новокузнецк'};
 const first=await readPage(params,undefined,options);
 assert.equal(first.total,98);assert.equal(first.items.length,24);
 assert.equal(first.japanNavigation.pageCount,5);assert.equal(first.pendingDrive,undefined);
 assert.equal(state.schedules,1);
 const last=await readPage({...params,page:'5',after:first.japanNavigation.cursors[5]},undefined,options);
 assert.equal(last.items.length,2);assert.equal(state.schedules,1);
 const narrow=await readPage({...params,yearFrom:'2020'},undefined,options);
 assert.equal(narrow.total,null,'the broad observation cannot be copied to a different year');
 assert.equal(narrow.japanNavigation,undefined);
 assert.equal(state.schedules,2,'the new selection has an independent observation');
});

test('AWD + 160 hp + hidden sanctions streams an independent exact total after a scan-limited page without reverse cursors',async()=>{
 const observedAt=new Date().toISOString();
 const params={market:'japan',city:'Новокузнецк',drive:'awd',powerTo:'160',hideSanctioned:'1'};
 const options={includeCount:false,streamDriveSummary:true};
 const {state,readPage}=fixture({scalar:{total:999,observedAt}});
 state.source=async pos=>({items:rows(pos,48).map((r,i)=>({...r,drive:i<(pos<=2?2:1)?'awd':'fwd'})),received:48,observedAt});
 let done!:()=>void;
 state.pending=new Promise<void>(resolve=>{done=resolve;});
 const page=await readPage(params,undefined,options);
 assert.equal(page.total,null);
 assert.equal(page.scanLimited,true);
 assert.equal(page.items.length,10);
 assert.equal(page.hasMore,true);
 assert.match(page.nextCursor,/^j2\./);
 assert.ok(page.pendingDrive);
 assert.equal(state.reads.length,8);
 assert.equal(state.schedules,1);
 const evidenceEpoch=ajesPowerEvidenceEpoch({runtimeSha:'a'.repeat(40),editorialRevision:state.revision,calculationDigest:state.calculationDigest});
 state.driveSummary={total:75,observedAt,stale:false,upperBound:false,driveProof:{
  complete:true,requestedQueryHash:'e'.repeat(64),sourceTotal:900,coverageHash:'c'.repeat(64),evidenceEpoch}};
 done();
 const update=await page.pendingDrive;
 assert.deepEqual(update.summary,{total:75,observedAt,stale:false,upperBound:false});
 assert.equal(update.navigation,undefined);
 assert.equal(state.reads.length,8);
 const immediate=await readPage(params,undefined,options);
 assert.equal(immediate.total,75);assert.equal(immediate.countSummary.total,75);
 assert.equal(immediate.japanNavigation,undefined);assert.equal(immediate.pendingDrive,undefined);
 assert.equal(immediate.nextCursor,page.nextCursor);
 assert.equal(state.schedules,1);
 for(const bad of [{total:9},{total:901},{driveProof:{...state.driveSummary.driveProof,requestedQueryHash:'f'.repeat(64)}},
   {driveProof:{...state.driveSummary.driveProof,complete:false}},{driveProof:{...state.driveSummary.driveProof,evidenceEpoch:'1'.repeat(64)}}]){
  const saved=state.driveSummary;state.driveSummary={...saved,...bad};
  const refused=await readPage(params,undefined,options);
  assert.equal(refused.total,null);
  assert.equal(await refused.pendingDrive??null,null);
  state.driveSummary=saved;
 }
});


test('a cold restored exact summary rearms only its verified first page and never a tail or mismatched LIST',async()=>{
 const observedAt=new Date(Date.now()-5*60000).toISOString();
 const {state,readPage}=fixture({scalar:{total:293,observedAt}});
 const raw=rows(1,293).map((row,i)=>({...row,drive:i%3===0?'awd':'fwd'}));
 state.source=async(page,width=48)=>{
  const items=raw.slice((page-1)*width,page*width);
  return {items,received:items.length,observedAt};
 };
 state.driveSummary={total:98,stale:false,upperBound:false,observedAt,
  driveProof:{sourceTotal:293,coverageHash:'a'.repeat(64)}};
 state.needsRearm=true;
 const params={market:'japan',drive:'awd',city:'Новокузнецк'},options={includeCount:false,streamDriveSummary:true};
 const first=await readPage(params,undefined,options);
 assert.equal(first.total,98);assert.equal(first.countSummary.observedAt,observedAt);assert.equal(state.schedules,1);
 // Even if another request still reports an unarmed retained observation,
 // only a verified first page may supply the ordinary renewal authority.
 const last=await readPage({...params,page:'5',after:first.japanNavigation.cursors[5]},undefined,options);
 assert.equal(last.items.length,2);assert.equal(last.total,98);assert.equal(state.schedules,1);
 state.source=async()=>({items:raw.slice(0,40),received:40,observedAt});
 const mismatch=await readPage(params,undefined,options);
 assert.equal(mismatch.total,null);assert.equal(state.schedules,1);assert.equal(state.countReads,0);
});
