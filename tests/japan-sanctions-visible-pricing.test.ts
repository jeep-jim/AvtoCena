import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import * as query from '../apps/web/lib/catalog/ajes-query';
import * as paging from '../apps/web/lib/catalog/ajes-filtered-page';
import * as power from '../apps/web/lib/catalog/japan-source-power';
import * as errors from '../apps/web/lib/catalog/ajes-error-response';
import {normalizeJapanCatalogParams} from '../apps/web/lib/catalog/catalog-filter-query';
import {applyAjesLotAdmission} from '../apps/web/lib/catalog/ajes-admission';
import {safePublicPricing} from '../apps/web/lib/catalog/safe-public-pricing';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {japanPreviewParameters} from '../apps/web/lib/catalog/japan-preview-parameters';
import {hasEncyclopediaCalculationEvidence} from '../apps/web/lib/encyclopedia/calculation-evidence';
import {AjesUnavailable} from '../apps/web/lib/catalog/ajes-client';

// Run the catalogue entry with real AJ admission, power, badge, cursor and
// preview eligibility. Replace network, timestamped evidence and price I/O.
const source=readFileSync(new URL('../apps/web/lib/catalog/ajes-catalog.ts',import.meta.url),'utf8');
const begin=source.indexOf('export async function readAjesCatalogPage('),end=source.indexOf('/** Add once to totals',begin);
assert.ok(begin>=0&&end>begin);
const body=stripTypeScriptTypes(source.slice(begin,end).replace(/^export /,''),{mode:'transform'});
const selection={market:'japan',drive:'awd',powerTo:'160',hideSanctioned:'1',city:'Новокузнецк',pageSize:'24'};
const row=(i:number)=>({ID:'mixed-'+i,MARKA_NAME:'HONDA',MODEL_NAME:'CR-V',YEAR:2022,KUZOV:'RE4',GRADE:'X',
 STATUS:'Sold',FINISH:2_000_000+i,AUCTION_TYPE:2,PW:'150',TIME:'P',ENG_V:1500,KPP:'AT',PRIV:'4WD'});
const ids=(items:any[])=>items.map(item=>item.id);
const id=(raw:ReturnType<typeof row>)=>'ajes-stats-'+raw.ID;

function fixture(raw:ReturnType<typeof row>[]){
 const calls={windows:[] as number[],previews:[] as string[][],priceFilter:[] as string[][]};
 const now=new Date().toISOString(),snapshot={editorial:{revision:'original',entries:{}},calculationIndex:null};
 let changed=false;
 const hooks={refuse:0,epochChange:false,price:(offer:any)=>offer};
 const bindings={...query,...errors,...paging,...power,normalizeJapanCatalogParams,ajesResultFilter,safePublicPricing,
  hasEncyclopediaCalculationEvidence,japanPreviewParameters,assertAjesJapanMarket:()=>{},parseCatalogSort:()=>[],
  process:{env:{AVTOCENA_RELEASE_SHA:'1'.repeat(40)}},headers:async()=>new Map(),
  readAjesPublicEvidenceSnapshot:async()=>changed?{...snapshot,editorial:{...snapshot.editorial,revision:'later'}}:snapshot,
  resolvedCatalogQuery:async(key:string)=>({query:query.ajesCatalogQuery(JSON.parse(key)),makeDirectoryUnavailable:false,modelDirectoryUnavailable:false}),
  readAjesSourceSelection:async(value:unknown)=>({query:value,selectionIncomplete:false,sourceScopeComplete:true}),
  ajesSourceScopeSupportsExactCount:()=>true,readAjesCountSummary:()=>assert.fail('No blocking COUNT'),
  restoreJapanAwdSummary:async()=>{},getJapanAwdSummary:()=>null,scheduleJapanAwdSummary:()=>{},readAjesPublic:async(q:query.AjesQuery)=>{
   const page=q.page||1,width=q.pageSize||24;
   calls.windows.push(page);
   if(hooks.refuse===page)throw new AjesUnavailable('request_timeout');
   const rows=raw.slice((page-1)*width,page*width);
   const items=rows.map(input=>applyAjesLotAdmission(query.ajesLot(input,'stats',false)!,
    {currency:'JPY',cbrRate:150,nominal:100,effectiveRate:1.5,rateDate:now.slice(0,10),rateSource:'cbr',
     sourcePrice:input.FINISH,sourcePriceRub:input.FINISH*1.5} as any,now,snapshot as any)).filter(Boolean);
   return {page,pageSize:width,received:rows.length,items,observedAt:now,partial:false,stale:false};
  },
  captureAjesCountPricingContext:async()=>({digest:'fixture',run:(work:()=>unknown)=>work(),
   price:(items:any[])=>{calls.priceFilter.push(ids(items));return items;}}),
  applyAjesAdmittedPricingBatch:async(items:any[])=>{
   calls.previews.push(ids(items));
   if(hooks.epochChange)changed=true;
   return items.map(hooks.price);
  },
  withCatalogEditorialSnapshot:async(_value:unknown,work:()=>Promise<unknown>)=>work(),publicOffer:(v:any)=>v};
 const entry=new Function(...Object.keys(bindings),body+'\nreturn readAjesCatalogPage;')(...Object.values(bindings));
 return {calls,hooks,read:(params:Record<string,unknown>={})=>entry({...selection,...params},undefined,{includeCount:false})};
}

test('AWD, 160 hp and sanctions price one visible batch per click with a bound cursor and no repeated prefix',async()=>{
 const raw=Array.from({length:135},(_,i)=>({...row(i),ENG_V:i%3?2000:1500,PRIV:i===3?'FF':'4WD',PW:i===6?'170':'150'}));
 const expected=raw.filter(v=>v.ENG_V===1500&&v.PRIV==='4WD'&&v.PW==='150').map(id);
 const {read,calls}=fixture(raw);
 const first=await read();
 assert.deepEqual(ids(first.items),expected.slice(0,24));
 assert.deepEqual(calls.windows,[1,2]);
 assert.deepEqual(calls.previews,[expected.slice(0,24)]);
 assert.ok(first.items.every((v:any)=>v.deliveryCity===selection.city));
 assert.match(first.nextCursor,/^j2\.k\.2\./);
 for(const patch of [{hideSanctioned:''},{powerTo:'159'},{city:'Омск'}])
  await assert.rejects(read({...patch,page:'2',after:first.nextCursor}),query.AjesCursorRefreshRequired);
 assert.deepEqual(calls.windows,[1,2]);
 const second=await read({page:'2',after:first.nextCursor});
 assert.deepEqual(ids(second.items),expected.slice(24));
 assert.deepEqual(calls.previews,[expected.slice(0,24),expected.slice(24)]);
 assert.equal(second.hasMore,false);
 assert.equal(new Set([...ids(first.items),...ids(second.items)]).size,expected.length);
});

test('unknown power follows the last known row and never enters an earlier preview batch',async()=>{
 const raw=Array.from({length:28},(_,i)=>({...row(i),PW:i<3?'':'150'}));
 const {read,calls}=fixture(raw);
 const first=await read(),second=await read({page:'2',after:first.nextCursor});
 assert.deepEqual(ids(first.items),raw.slice(3,27).map(id));
 assert.deepEqual(ids(second.items),[raw[27],...raw.slice(0,3)].map(id));
 assert.deepEqual(calls.previews,[raw.slice(3,27).map(id),[id(raw[27])]]);
 assert.equal(second.hasMore,false);
});

test('a later refusal prices only the surviving rows and keeps the pending source position',async()=>{
 const raw=Array.from({length:96},(_,i)=>({...row(i),ENG_V:i%3?2000:1500}));
 const {read,hooks,calls}=fixture(raw);hooks.refuse=2;
 const first=await read();
 assert.equal(first.interrupted,true);assert.equal(first.partial,true);
 assert.match(first.nextCursor,/^j2\.k\.2\.0\./);
 assert.deepEqual(calls.previews,[raw.slice(0,48).filter(v=>v.ENG_V===1500).map(id)]);
});

test('a price predicate still checks the entire input window under the price context',async()=>{
 const raw=Array.from({length:48},(_,i)=>row(i));
 const {read,calls}=fixture(raw);
 const first=await read({hasPrice:'no',city:''});
 assert.equal(first.items.length,24);
 assert.deepEqual(calls.priceFilter,[raw.map(id)]);
 assert.deepEqual(calls.previews,[]);
});

test('the price path refuses a changed badge, drive, precise power, row identity or evidence epoch',async()=>{
 for(const mutate of [
  (v:any)=>({...v,engineCc:2200}),
  (v:any)=>({...v,drive:'fwd'}),
  (v:any)=>({...v,operational:{...v.operational,raw:{...v.operational.raw,sourcePower:'149'}}}),
  (v:any)=>({...v,id:'ajes-stats-different'}),
 ]){
  const {hooks,read}=fixture([row(1)]);
  hooks.price=mutate;
  await assert.rejects(read(),query.AjesCursorRefreshRequired);
 }
 const {hooks,read}=fixture([row(1)]);hooks.epochChange=true;
 await assert.rejects(read(),query.AjesCursorRefreshRequired);
});
