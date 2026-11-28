import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {ajesQuery,ajesCatalogQuery,AjesInputError,AjesCursorRefreshRequired} from '../apps/web/lib/catalog/ajes-query';
import {AjesUnavailable} from '../apps/web/lib/catalog/ajes-client';
const require=createRequire(import.meta.url);
test('ready cards do not wait for optional brand/model directories; exact selected controls survive',async t=>{
 t.mock.method(Date,'now',()=>Date.parse('2026-11-28T00:15:00Z'));
 let directoryCalls=0,countCalls=0,pageCalls=0;const order:string[]=[];const never=new Promise(()=>{});
 let readyCount:any={total:1,stale:false,upperBound:false,observedAt:'2026-11-28T00:00:00Z'},countResult:any=never,readOptions:any,countKey='';
 let items:any[]=[{id:'car1',make:'Toyota',model:'COROLLA'}],pageFlags:Record<string,boolean>={};
 (globalThis as any).__ajesTest={readAjesCatalogPage:async(_q:any,_measure:any,options:any)=>{pageCalls++;order.push('page');readOptions=options;return {countSummary:readyCount,page:1,total:items.length,items,hasMore:false,...pageFlags};},readAjesMakes:()=>{directoryCalls++;return never;},readAjesDirectory:()=>{directoryCalls++;return never;},readAjesCountSummary:(key:string)=>{countCalls++;order.push('count');countKey=key;return countResult;}};
 try{
  const built=await build({entryPoints:['apps/web/components/catalog/AjesCatalog.tsx'],bundle:true,platform:'node',format:'cjs',write:false,jsx:'automatic',external:['react','react/jsx-runtime'],plugins:[{name:'dependencies',setup(b){
   b.onResolve({filter:/.*/},args=>args.path==='node:crypto'?{path:args.path,external:true}:args.kind==='entry-point'||args.path==='react'||args.path==='react/jsx-runtime'?undefined:{path:args.path,namespace:'fixture'});
   b.onLoad({filter:/.*/,namespace:'fixture'},args=>{
    if(args.path.endsWith('/ajes-ssr-read-evidence'))return {contents:readFileSync('apps/web/lib/catalog/ajes-ssr-read-evidence.ts','utf8'),loader:'ts'};
    if(args.path.endsWith('/ajes-read-receipt'))return {contents:readFileSync('apps/web/lib/catalog/ajes-read-receipt.ts','utf8'),loader:'ts'};
    if(args.path.endsWith('/ajes-access-policy'))return {contents:readFileSync('apps/web/lib/catalog/ajes-access-policy.ts','utf8'),loader:'ts'};
    if(args.path.endsWith('/catalog-routes'))return {contents:readFileSync('apps/web/lib/catalog/catalog-routes.ts','utf8'),loader:'ts'};
    if(args.path.endsWith('/ajes-catalog'))return {contents:`export const {readAjesCatalogPage,readAjesMakes,readAjesDirectory,readAjesCountSummary}=globalThis.__ajesTest;export class AjesFilterUnavailable extends Error {}`};
    if(args.path.endsWith('/ajes-client'))return {contents:'export class AjesUnavailable extends Error {}'};
    if(args.path.endsWith('/ajes-query'))return {contents:'export class AjesInputError extends Error {};export class AjesCursorRefreshRequired extends AjesInputError {}'};
    if(args.path.endsWith('/ajes-count-display'))return {contents:readFileSync('apps/web/lib/catalog/ajes-count-display.ts','utf8'),loader:'ts'};
    if(args.path.endsWith('/ajes-source-count'))return {contents:readFileSync('apps/web/lib/catalog/ajes-source-count.ts','utf8'),loader:'ts'};
    if(args.path.endsWith('/count-format'))return {contents:readFileSync('apps/web/lib/catalog/count-format.ts','utf8'),loader:'ts'};
    if(args.path.endsWith('/japan-source-power'))return {contents:readFileSync('apps/web/lib/catalog/japan-source-power.ts','utf8'),loader:'ts'};
    if(args.path.endsWith('/powertrain-safety'))return {contents:readFileSync('apps/web/lib/catalog/powertrain-safety.ts','utf8'),loader:'ts'};
    if(args.path.endsWith('/japan-owner-specifications'))return {contents:'export const isOwnerStepwgnNonHybrid=()=>false;'};
    if(args.path.endsWith('/CatalogSelectionContext'))return {contents:'export const CatalogResultCountUpdate=props=>null;'};
    if(args.path.endsWith('/ajes-runtime'))return {contents:'export const readSavedAjesFacets=()=>new Promise(()=>{});'};
    const name=args.path.split('/').pop();const exported=name==='DealerBrowsingContext'?'DealerLink':name;
    return {contents:`export const ${exported}=props=>null;`};
   });
  }}]});
  const mod={exports:{} as any};new Function('require','module','exports',built.outputFiles[0].text)(require,mod,mod.exports);
  let timer:ReturnType<typeof setTimeout>;
  const root:any=await Promise.race([mod.exports.AjesCatalog({params:{market:'japan',make:'Toyota',city:'Новокузнецк'}}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('ready cards blocked by directory')),300);})]).finally(()=>clearTimeout(timer!));
  assert.equal(directoryCalls,0,'metadata must begin in a separate streamed boundary, not ahead of list');
  assert.equal(countCalls,1,'the independent scalar starts without waiting for LIST');
  assert.deepEqual(order,['count','page'],'COUNT and LIST start together; ready cards do not await the unresolved count');
  assert.deepEqual(readOptions,{includeCount:false},'ready cards do not wait for the independent count; a complete single-LIST summary is still shared');
  const walk=(node:any):any[]=>!node||typeof node!=='object'?[]:[node,...Object.values(node.props||{}).flatMap(v=>Array.isArray(v)?v.flatMap(walk):walk(v))];
  const nodes=walk(root),filters=nodes.find(n=>n.props?.auctionResults);
  assert.ok(nodes.some(n=>n.props?.queryKey===JSON.stringify(filters.props.initial)&&n.props?.text==='1'),'ready aggregate is shared under the exact filter query');
  assert.equal(filters.props.initial.city,'Новокузнецк');assert.equal(filters.props.initial.make,'Toyota');
  assert.ok(filters.props.facets.makes.includes('Toyota'));assert.ok(nodes.some(n=>n.props?.initialCount===1));
  readyCount=null;
  items=[
   {id:'ajes-stats-local',market:'japan',make:'Toyota',model:'COROLLA',powerHp:150},
   {id:'ajes-stats-supplier',market:'japan',make:'Toyota',model:'COROLLA',japanSupplierPower:{offerId:'ajes-stats-supplier',hp:160,unit:'hp',source:'ajes_pw'}},
   {id:'ajes-stats-unknown',market:'japan',make:'Toyota',model:'COROLLA',japanPowerUnknown:true},
  ];
  let resolveCount!:(value:any)=>void;countResult=new Promise(resolve=>{resolveCount=resolve;});
  const lateRoot=await mod.exports.AjesCatalog({params:{market:'japan',powerTo:'160',city:'Новокузнецк'}});
  assert.equal(directoryCalls,0,'late metadata does not precede ready cards');
  assert.equal(countCalls,2,'each selection starts one independent count without holding cards');
  const lateNodes=walk(lateRoot),late=lateNodes.find(n=>n.type?.name==='AjesIndependentCount');assert.ok(late);
  assert.equal(lateNodes.some(n=>n.props?.['data-japan-power-summary-page']!==undefined),false,'the removed page warning must not be rendered');
  assert.ok(lateNodes.some(n=>n.type?.name==='JapanCatalogCount'&&n.props.initialCount===3),'the visible partial count includes the three actually loaded cars');
  assert.equal(lateNodes.find(n=>n.props?.initialCount===3)?.props.resultCountLabel,undefined,'no uncertain count label is passed to the footer');
  assert.ok(lateNodes.some(n=>n.props?.initialCount===3),'all three actual cards, including unknown power, remain visible');
  assert.ok(lateNodes.some(n=>n.props?.initialCards?.some?.((card:any)=>card.props.offer.japanPowerUnknown===true)));
  assert.ok(lateNodes.some(n=>n.type?.name==='JapanCatalogCount'&&n.props.serverPending===true&&n.props.request.powerTo==='160'),'the pending server fallback reuses the same-filter cache without duplicating the in-flight count');
  resolveCount({total:42,stale:false,upperBound:false,observedAt:'2026-11-28T00:00:00Z'});
  const counterNodes=walk(await late.type(late.props));
  assert.ok(counterNodes.some(n=>n.props?.text==='42'&&n.props?.total===42),'late aggregate includes the numeric pagination value');
  assert.ok(lateNodes.some(n=>n.props?.resultQueryKey===countKey),'pagination and independent aggregate use the identical query identity');
  assert.deepEqual(JSON.parse(countKey),lateNodes.find(n=>n.props?.auctionResults).props.initial);
  assert.deepEqual(counterNodes.find(n=>n.type?.name==='JapanCatalogCount')?.props.request,JSON.parse(countKey),'a finished SSR boundary supplies the full filter for bounded client recovery');
  assert.equal(countCalls,2,'resolving the boundary reuses the already started scalar');
  assert.equal(pageCalls,2,'count completion never rereads the page');
  const broadNodes=walk(await mod.exports.AjesCatalog({params:{city:'Казань'}}));
  const broad=broadNodes.find(n=>n.type?.name==='AjesIndependentCount');assert.ok(broad);
  assert.deepEqual(JSON.parse(countKey),{city:'Казань',market:'japan'},'the general Japan page starts COUNT without requiring a make/model');
  assert.deepEqual(walk(await broad.type(broad.props)).find(n=>n.type?.name==='JapanCatalogCount')?.props.request,{city:'Казань',market:'japan'});
  assert.equal(pageCalls,3);assert.equal(countCalls,3);
  readyCount={total:0,stale:false,upperBound:true,observedAt:'2026-11-28T00:00:00Z'};
  const partialNodes=walk(await mod.exports.AjesCatalog({params:{market:'japan',powerTo:'160',sort:'totalRubDesc',city:'Новокузнецк'}}));
  assert.ok(partialNodes.some(n=>n.type?.name==='JapanCatalogCount'&&n.props.initialCount===3&&n.props.summary===readyCount));
  assert.equal(partialNodes.find(n=>n.props?.auctionResults).props.resultCount,undefined,'upper bound never reaches numeric filter total');
  items=[];
  for(const failure of ['partial','stale','interrupted']){
   pageFlags={hasMore:true,scanLimited:true,[failure]:true};
   const failedNodes=walk(await mod.exports.AjesCatalog({params:{market:'japan',powerTo:'160',sort:'totalRubDesc',city:'Новокузнецк'}}));
   assert.match(failedNodes.find(n=>n.props?.resultScope)?.props.resultError,/Не удалось обновить/,'empty failed selection activates retained results and retry');
  }
  pageFlags={hasMore:true,scanLimited:true};
  const scanning=walk(await mod.exports.AjesCatalog({params:{market:'japan',powerTo:'160',sort:'totalRubDesc',city:'Новокузнецк'}}));
  assert.equal(scanning.find(n=>n.props?.resultScope)?.props.resultError,undefined,'fresh scan continuation is not mislabelled as a source failure');
  assert.equal(scanning.find(n=>n.type?.name==='CatalogLoadMore')?.props.initialHasMore,true);
 }finally{delete (globalThis as any).__ajesTest;}
});

/** Actual catalogue, public snapshot/read, pagination, failure annotation and
 * response projection. Only dependency I/O and card calculations are controlled. */
async function failureStageFixture(){
 const state={failAt:'',failOnRead:1,error:Error('private-config 203.0.113.19 select secret'),
  editorialReads:0,indexReads:0,sourceReads:0,rateReads:0,pricingReads:0,selectionReads:0,
  fullFirstPage:false,changeRevisionAt:0,receipts:[] as any[],nullRate:false,
  ajesQuery,ajesCatalogQuery,AjesInputError,AjesCursorRefreshRequired,AjesUnavailable,
  read:async(query:any)=>{
   state.sourceReads++;
   const observedAt=new Date().toISOString();
   const sourceReceipt={version:1,requestId:'00000000-0000-4000-8000-'+String(state.sourceReads).padStart(12,'0'),
    queryHash:createHash('sha256').update(ajesQuery(query).sql).digest('hex'),table:'stats',kind:'list',page:query.page||1,pageSize:24,
    startedAt:observedAt,finishedAt:observedAt,stage:'storage',supplierAttempted:false,outcome:'fresh',observedAt};
   state.receipts.push(sourceReceipt);
   if(state.failAt==='source_read'&&state.sourceReads===state.failOnRead)throw state.error;
   return {items:[{id:'ajes-stats-fixture-'+state.sourceReads,market:'japan',make:'TOYOTA',model:'AQUA',
    finalPriceJpy:100000,sourcePrice:100000,currency:'JPY',powerHp:150,operational:{raw:{finalPriceJpy:100000}}}],
    page:query.page||1,pageSize:24,received:state.fullFirstPage&&state.sourceReads===1?24:1,stale:false,partial:false,observedAt,sourceReceipt};
  }};
 (globalThis as any).__ajesFailureStage=state;
 const stubs:Record<string,string>={
  'server-only':'','next/headers':"export const headers=async()=>new Map([['x-real-ip','203.0.113.19']]);",
  './ajes-census':'export const AJES_CENSUS_PREDICATE_VERSION="fixture";export const ajesSourceScopeSupportsExactCount=()=>true;export const ajesRequestedCountQuery=x=>x;export const ajesRequestedCountQueryHash=()=>"a".repeat(64);export const readAjesCensusCount=()=>{throw Error("unexpected census");};',
  './ajes-count-pricing-context':'export const captureAjesCountPricingContext=async()=>{throw Error("unexpected budget pricing");};',
  './ajes-query':'export const {ajesQuery,ajesCatalogQuery,AjesInputError,AjesCursorRefreshRequired}=globalThis.__ajesFailureStage;export class AjesFilterUnavailable extends Error{};',
  './ajes-client':'export const {AjesUnavailable}=globalThis.__ajesFailureStage;export const readAjesModelDirectory=()=>{throw Error("unexpected models read");};export const readAjesMakeDirectory=()=>{throw Error("unexpected makes read");};',
  './ajes-runtime':'const state=globalThis.__ajesFailureStage;export const ajesClient={read:query=>state.read(query)};',
  './ajes-model-resolution':'const state=globalThis.__ajesFailureStage;export const resolveAjesQueryModels=async query=>{if(state.failAt==="query_resolution")throw state.error;return {query,modelDirectoryUnavailable:false};};',
  './ajes-source-selection':'const state=globalThis.__ajesFailureStage;export const readAjesSourceSelection=async query=>{state.selectionReads++;if(state.failAt==="source_selection")throw state.error;return {query,selectionIncomplete:false,sourceScopeComplete:true};};',
  './editorial':'const state=globalThis.__ajesFailureStage;export const readCatalogEditorial=async()=>{state.editorialReads++;if(state.failAt==="editorial")throw state.error;return {revision:state.changeRevisionAt&&state.editorialReads>=state.changeRevisionAt?"changed":"fixture",entries:{}};};export const withCatalogEditorialSnapshot=async(_index,work)=>work();export const matchingEditorial=()=>undefined;',
  '../encyclopedia/calculation-index':'const state=globalThis.__ajesFailureStage;export const readCalculationIndex=()=>{state.indexReads++;if(state.failAt==="calculation_index")throw state.error;return null;};',
  './rates':'const state=globalThis.__ajesFailureStage;export const convertToRub=async()=>{state.rateReads++;if(state.failAt==="rate_conversion")throw state.error;return state.nullRate?null:{currency:"JPY",sourcePrice:100000,effectiveRate:0.6,sourcePriceRub:60000};};',
  './ajes-admission':'const state=globalThis.__ajesFailureStage;export const applyAjesLotAdmission=lot=>{if(state.failAt==="admission")throw state.error;return lot;};',
  './live-business-pricing':'const state=globalThis.__ajesFailureStage;export const applyActiveBusinessPricingBatch=async rows=>{state.pricingReads++;if(state.failAt==="pricing"&&state.sourceReads===state.failOnRead)throw state.error;return rows;};',
  './japan-preview-parameters':'export const japanPreviewParameters=()=>({powerHp:150});',
  '../encyclopedia/calculation-evidence':'export const hasEncyclopediaCalculationEvidence=()=>false;',
  './storage':'const state=globalThis.__ajesFailureStage;export const publicOffer=offer=>{if(state.failAt==="projection")throw state.error;return offer;};',
  './collection-controls':'export const assertCollectionEnabled=async()=>{};export class CollectionDisabledError extends Error{};',
 };
 const built=await build({stdin:{contents:`
  export {readAjesCatalogPage as read} from './apps/web/lib/catalog/ajes-catalog';
  export {readAjesPublic as readPublic} from './apps/web/lib/catalog/ajes-public';
  export {ajesErrorResponse as format} from './apps/web/lib/catalog/ajes-error-response';
 `,resolveDir:process.cwd(),loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false,external:['react'],
  define:{'process.env.AVTOCENA_RELEASE_SHA':'"'+ 'b'.repeat(40)+'"'},plugins:[{name:'catalog-failure-io',setup(b){
   b.onResolve({filter:/.*/},args=>args.path in stubs?{path:args.path,namespace:'catalog-failure-io'}:undefined);
   b.onLoad({filter:/.*/,namespace:'catalog-failure-io'},args=>({contents:stubs[args.path]}));
  }}]});
 const mod={exports:{} as any};
 new Function('require','module','exports',built.outputFiles[0].text)((id:string)=>id==='react'?{cache:(fn:any)=>fn}:require(id),mod,mod.exports);
 delete (globalThis as any).__ajesFailureStage;
 return {state,...mod.exports,read:(params:any={market:'japan'})=>mod.exports.read(params,undefined,{includeCount:false})};
}
const safeStageResponse=(value:unknown)=>assert.doesNotMatch(JSON.stringify(value),/private-config|203\.0\.113\.19|select secret|"sql"|"stack"|"message"/);

test('catalogue failures before source access keep the original error and the exact setup stage without extra reads',async t=>{
 for(const stage of ['editorial','calculation_index','query_resolution','source_selection'])await t.test(stage,async()=>{
  const f=await failureStageFixture();f.state.failAt=stage;
  let caught:unknown;try{await f.read();}catch(error){caught=error;}
  assert.equal(caught,f.state.error);assert.equal(f.state.sourceReads,0);
  const result=f.format(caught);assert.equal(result.status,503);
  assert.equal(result.body.catalogFailureDiagnostic?.stage,stage);
  assert.equal(result.body.reason,'operation_failed');assert.deepEqual(result.body.sourceReceipts??[],[]);safeStageResponse(result);
 });
});

test('post-source rate, admission, pricing and projection failures retain the successful read without another AJ attempt',async t=>{
 for(const stage of ['rate_conversion','admission','pricing','projection'])await t.test(stage,async()=>{
  const f=await failureStageFixture();f.state.failAt=stage;
  let caught:unknown;try{await f.read();}catch(error){caught=error;}
  assert.equal(caught,f.state.error);assert.equal(f.state.sourceReads,1);
  const result=f.format(caught);assert.equal(result.status,503);assert.equal(result.body.catalogFailureDiagnostic?.stage,stage);
  assert.deepEqual(result.body.sourceReceipts,f.state.receipts);assert.equal(result.body.sourceReceipts[0].outcome,'fresh');
  assert.equal(result.body.sourceReceipts[0].supplierAttempted,false);safeStageResponse(result);
 });
});

test('a later pricing failure preserves both actual page receipts and stops pagination immediately',async()=>{
 const f=await failureStageFixture();f.state.fullFirstPage=true;f.state.failAt='pricing';f.state.failOnRead=2;
 let caught:unknown;try{await f.read();}catch(error){caught=error;}
 assert.equal(caught,f.state.error);assert.equal(f.state.sourceReads,2);assert.equal(f.state.pricingReads,2);
 const result=f.format(caught);assert.equal(result.body.catalogFailureDiagnostic?.stage,'pricing');
 assert.deepEqual(result.body.sourceReceipts,f.state.receipts);safeStageResponse(result);
});

test('evidence changes still return 409 and invalid queries 400 while their diagnostics remain nonauthoritative',async()=>{
 const changed=await failureStageFixture();changed.state.changeRevisionAt=3;
 let caught:unknown;try{await changed.read();}catch(error){caught=error;}
 assert.ok(caught instanceof AjesCursorRefreshRequired);assert.equal(changed.state.sourceReads,1);
 const response=changed.format(caught);assert.equal(response.status,409);assert.equal(response.body.error,'japan_cursor_refresh_required');
 const invalid=await failureStageFixture();
 await assert.rejects(invalid.read({market:'japan',page:'private-config'}),(error:unknown)=>{
  assert.ok(error instanceof AjesInputError);const result=invalid.format(error);assert.equal(result.status,400);safeStageResponse(result);return true;
 });
 assert.equal(invalid.state.sourceReads,0);
});

test('successful plain reads keep their original result and do not add failure diagnostics or source calls',async()=>{
 const f=await failureStageFixture(),result=await f.read();
 assert.equal(f.state.sourceReads,1);assert.equal(result.items.length,1);assert.equal(result.partial,false);assert.equal(result.stale,false);
 assert.deepEqual(result.sourceReceipts,f.state.receipts);assert.equal('catalogFailureDiagnostic' in result,false);
});
