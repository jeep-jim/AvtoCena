import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {AjesInputError,AJES_CENSUS_FIELDS,ajesCatalogQuery,ajesQuery} from '../apps/web/lib/catalog/ajes-query';
import {CATALOG_CHASSIS_SELECTION_LIMIT,catalogChassisSelections,normalizeCatalogFilterValue,normalizeJapanCatalogParams,japanCatalogSearchParams} from '../apps/web/lib/catalog/catalog-filter-query';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {findSavedAjesSearch} from '../apps/web/lib/catalog/ajes-saved-search';
import {ajesRequestedCountQueryHash} from '../apps/web/lib/catalog/ajes-census';
import {ajesQueryCacheLocation} from '../apps/web/lib/catalog/ajes-query-cache';
import {readFilteredAjesPage} from '../apps/web/lib/catalog/ajes-filtered-page';
import {selectionQuery,selectionTarget} from '../apps/web/lib/dealers/selection-share';
import {cleanShareTarget} from '../apps/web/lib/catalog/short-share';

const selection={market:'japan',make:'Honda',model:'STEP WAGON',chassis:'RP6|RP7',city:'Владивосток'};
const representations=['RP6|RP7',' rp7 | rp6 | RP7 ','RP7%7CRP6','RP6%257CRP7',['RP7','RP6'],['RP7%7CRP6','RP6']];

test('multiple chassis restore canonical OR selection from repeated and legacy encoded links',()=>{
 for(const chassis of representations){
  const input={...selection,chassis},normalized=normalizeJapanCatalogParams(input);
  assert.equal(normalized.chassis,'RP6|RP7');
  assert.deepEqual(ajesCatalogQuery(input),ajesCatalogQuery(selection));
  assert.equal(ajesRequestedCountQueryHash(input),ajesRequestedCountQueryHash(selection));
  assert.deepEqual(normalizeJapanCatalogParams(normalized),normalized);
 }
 const search=new URLSearchParams('market=japan&chassis=rp7&chassis=RP6%257CRP7&city='+encodeURIComponent(selection.city));
 assert.equal(japanCatalogSearchParams(search).chassis,'RP6|RP7');
 assert.equal(selectionQuery(search).get('chassis'),'RP6|RP7');
 const repeated={market:'japan',chassis:search.getAll('chassis')};
 assert.equal(normalizeJapanCatalogParams(repeated).chassis,japanCatalogSearchParams(search).chassis);
 for(const market of ['china','korea','uae','georgia','europe']){
  const input={market,chassis:'RP7%7CRP6'};assert.equal(normalizeJapanCatalogParams(input),input);
 }
 const green={market:'japan',stock:'green',chassis:'RP7%7CRP6'};
 assert.equal(normalizeJapanCatalogParams(green),green);
});

test('SQL list, counts and census retain exact per-code semantics and one cache identity',()=>{
 const canonical=ajesCatalogQuery(selection);
 const aggregates=[{}, {aggregate:'count' as const}, {aggregate:'census' as const,censusFields:[...AJES_CENSUS_FIELDS]}];
 for(const aggregate of aggregates){
  const expected=ajesQuery({...canonical,...aggregate}).sql;
  assert.match(expected,/kuzov in \('RP6','RP7'\)/);
  assert.doesNotMatch(expected,/kuzov like/);
  for(const chassis of representations){
   const sql=ajesQuery({...ajesCatalogQuery({...selection,chassis}),...aggregate}).sql;
   assert.equal(sql,expected);
   assert.deepEqual(ajesQueryCacheLocation(sql),ajesQueryCacheLocation(expected));
  }
 }
 assert.match(ajesQuery({chassis:'rp7|RP7'}).sql,/kuzov='RP7'/,'one distinct code retains its prior SQL/cache identity');
 assert.notEqual(ajesQueryCacheLocation(ajesQuery(canonical).sql).hash,ajesQueryCacheLocation(ajesQuery({...canonical,chassis:'RP7'}).sql).hash);
});

test('each selected chassis accepts only its exact source code in local results',()=>{
 const filter=ajesResultFilter({...selection,chassis:'RP7%7CRP6'});
 assert.equal(filter.active,true);
 const codes=['RP6','RP7',' rp7 ','RP8','RP60','6BA-RP6','RP6-1234567',''];
 assert.deepEqual(codes.map(code=>filter.matches({market:'japan',operational:{chassisCode:code}})),[true,true,true,false,false,false,false,false]);
 assert.equal(filter.matches({market:'japan',chassisCode:'RP6'}),true);
 const implicit=ajesResultFilter({chassis:'RP6%7CRP7'});
 assert.equal(implicit.matches({operational:{chassisCode:'RP6'}}),true);
 assert.equal(implicit.matches({operational:{chassisCode:'RP8'}}),false,'internal implicit-Japan callers retain the same chassis scope');
 assert.equal(filter.matches({market:'japan',chassisCode:'RP6',operational:{chassisCode:'RP8'}}),false,'the original source identity takes precedence over a display field');
 const combined=ajesResultFilter({...selection,fuel:'petrol',bodyType:'minivan',drive:'fwd'});
 assert.equal(combined.matches({market:'japan',chassisCode:'RP6',fuel:'petrol',bodyType:'minivan',drive:'fwd'}),true);
 assert.equal(combined.matches({market:'japan',chassisCode:'RP6',fuel:'hybrid',bodyType:'minivan',drive:'fwd'}),false,'other fields remain AND constraints');
});

test('saved fallback includes either selected chassis without turning partial evidence into a complete count',()=>{
 const now=Date.now(),observedAt=new Date(now).toISOString();
 const snapshots=Object.fromEntries(['RP6','RP7','RP8','6BA-RP6','RP60'].map((chassisCode,index)=>[String(index),{observedAt,
  items:[{id:String(index),table:'stats',make:'HONDA',model:'STEP WAGON',year:2023,status:'Sold',finalPriceJpy:100000,auctionDate:'2026-11-29',chassisCode}]}]));
 const result=findSavedAjesSearch(ajesCatalogQuery({...selection,chassis:['RP7','RP6','RP7']}),snapshots,now)!;
 assert.deepEqual(result.items.map(row=>row.chassisCode),['RP6','RP7']);
 assert.equal(result.partial,true);assert.equal(result.stale,true);assert.equal('total' in result,false);
 assert.equal(findSavedAjesSearch(ajesCatalogQuery({...selection,chassis:'OTHER'}),snapshots,now),null);
});

test('chassis limits and SQL rejection apply before malformed lists can be normalized away',()=>{
 assert.equal(CATALOG_CHASSIS_SELECTION_LIMIT,20);
 const limit=Array.from({length:20},(_,index)=>'RP'+index).join('|');
 assert.equal(catalogChassisSelections(limit)?.length,20);
 assert.doesNotThrow(()=>ajesQuery(ajesCatalogQuery({...selection,chassis:limit})));
 for(const chassis of ['RP6|','|RP7','RP6||RP7','RP6|RP7\' OR 1=1','RP6|*','RP6|RP_7','RP6|RP%7',
  'RP6%7C%00','RP6%7C%E0%A4%A','RP6|'+('R'.repeat(81)),Array(21).fill('RP7').join('|'),limit+'|EXTRA']){
  assert.throws(()=>ajesQuery(ajesCatalogQuery({...selection,chassis})),AjesInputError,chassis);
  assert.throws(()=>ajesResultFilter({...selection,chassis}),AjesInputError,chassis);
  assert.throws(()=>selectionQuery(new URLSearchParams({...selection,chassis})),/invalid_selection/,chassis);
 }
 let nested='RP6|RP7';for(let depth=0;depth<5;depth++)nested=encodeURIComponent(nested);
 assert.equal(normalizeCatalogFilterValue('chassis',nested),nested);
 assert.throws(()=>ajesQuery(ajesCatalogQuery({...selection,chassis:nested})),AjesInputError);
 assert.throws(()=>ajesQuery({chassis:['RP6','RP7']} as any),AjesInputError,'internal query input still requires a validated scalar');
 assert.equal(ajesResultFilter({...selection,chassis:''}).active,false);
});

test('all twenty safe codes survive sharing and the overall short-link limit rejects explicitly',()=>{
 const codes=Array.from({length:20},(_,index)=>String(index).padStart(2,'0')+'A'.repeat(78));
 const chassis=codes.join('|');assert.equal(chassis.length,1619);
 const target=selectionTarget('dealer_topavto',new URLSearchParams({...selection,chassis}).toString());
 const cleaned=cleanShareTarget(target,false);
 assert.equal(new URL(cleaned.path,'https://avtocena.com').searchParams.get('chassis'),chassis);
 assert.equal(catalogChassisSelections(new URL(cleaned.path,'https://avtocena.com').searchParams.get('chassis'))?.length,20);
 assert.throws(()=>selectionQuery(new URLSearchParams({market:'china',chassis})),/invalid_selection/);
 assert.throws(()=>selectionQuery(new URLSearchParams({...selection,model:'M'.repeat(301)})),/invalid_selection/);
 const longUnicode=Array.from({length:20},(_,index)=>String(index).padStart(2,'0')+'Я'.repeat(78)).join('|');
 const oversized=selectionTarget('dealer_topavto',new URLSearchParams({...selection,chassis:longUnicode}).toString());
 assert(oversized.length>4000);assert.throws(()=>cleanShareTarget(oversized,false),/invalid_share/,'no selected code may be silently truncated to fit');
});

test('a real generated query pages through both chassis and a shared canonical cursor rejects changed membership',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.function('regexp',(pattern:any,value:any)=>value==null?0:Number(new RegExp(String(pattern),'i').test(String(value))));
 db.exec('create table stats(id text,year integer,auction_type integer,status text,finish integer,marka_name text,model_name text,grade text,auction_date text,kuzov text)');
 const insert=db.prepare('insert into stats values(?,?,?,?,?,?,?,?,?,?)'),expected:string[]=[];
 for(let index=0;index<60;index++){
  const id='row-'+String(index).padStart(3,'0'),code=['RP6','RP7','RP8'][index%3];
  insert.run(id,2023,2,'Sold',100000,'HONDA','STEP WAGON','','2026-11-29',code);
  if(code!=='RP8')expected.push(id);
 }
 const pageSource=readFileSync(new URL('../apps/web/lib/catalog/ajes-catalog.ts',import.meta.url),'utf8');
 const start=pageSource.indexOf(' const cursorQuery='),end=pageSource.indexOf('\n const initial=',start);
 assert(start>0&&end>start);
 const productionCursor=new Function('query','params','evidenceEpoch','pricingContext','filter','const sourceQuery=query;\n'+pageSource.slice(start,end)+'\nreturn cursorQuery;');
 const cursorKey=(chassis:unknown)=>{
  const input=normalizeJapanCatalogParams({...selection,chassis});
  return productionCursor(ajesCatalogQuery(input),input,'e'.repeat(64),undefined,ajesResultFilter(input));
 };
 let reads=0;
 const read=async(page:number)=>{
  reads++;
  const query=ajesCatalogQuery({...selection,page:String(page)}),rows=db.prepare(ajesQuery(query).sql).all();
  const filter=ajesResultFilter(selection);
  return {received:rows.length,items:rows.map(row=>({id:String(row.id),market:'japan',operational:{chassisCode:row.kuzov}})).filter(filter.matches)};
 };
 const options={pageSize:24,itemKey:(row:{id:string})=>row.id,read};
 const first=await readFilteredAjesPage({...options,page:1,cursorKey:cursorKey('RP7%7CRP6')});
 assert.equal(first.items.length,24);assert(first.nextCursor);
 const second=await readFilteredAjesPage({...options,page:2,after:first.nextCursor,cursorKey:cursorKey(['RP6','RP7','RP6'])});
 assert.deepEqual([...first.items,...second.items].map(row=>row.id),expected);
 assert.equal(new Set([...first.items,...second.items].map(row=>row.id)).size,40);
 assert.equal(second.hasMore,false);assert.equal(second.nextCursor,null);
 const before=reads;
 await assert.rejects(readFilteredAjesPage({...options,page:2,after:first.nextCursor,cursorKey:cursorKey('RP7')}),AjesInputError);
 assert.equal(reads,before,'a different code selection cannot reuse the prior cursor or read its next page');
 const count=db.prepare(ajesQuery({...ajesCatalogQuery(selection),aggregate:'count'}).sql).get()!;
 assert.equal(count['count(*)'],40,'source count and the two-page result have the same exact OR predicate');
});
