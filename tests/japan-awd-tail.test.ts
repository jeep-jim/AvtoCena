import test from 'node:test';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import assert from 'node:assert/strict';
import {createJapanAwdTail} from '../apps/web/lib/catalog/japan-awd-tail';
import {readFilteredAjesPage} from '../apps/web/lib/catalog/ajes-filtered-page';

const stamp='2026-12-11T16:00:00.000Z',at=Date.parse(stamp),itemKey=(item:{id:string})=>item.id;
function fixture(sourceTotal=293,keep=(n:number)=>n%3===0){
 const raw=Array.from({length:sourceTotal},(_,i)=>({id:'offer-'+i,admit:keep(i)}));
 const admitted=raw.filter(o=>o.admit);
 const proof={total:admitted.length,sourceTotal,coverageHash:'a'.repeat(64),observedAt:stamp};
 const pages:number[]=[];
 const read=async(page:number)=>{
  pages.push(page);
  const part=raw.slice((page-1)*48,page*48);
  return {items:part.filter(o=>o.admit),received:part.length,page,pageSize:48,observedAt:stamp,
   sourceReceipt:{kind:'list',outcome:'fresh',page,pageSize:48}};
 };
 const config=(page:number,after?:string)=>({proof,page,after,cursorKey:'awd-sort-1-epoch-2',pageSize:24,sourcePageSize:48,
  now:()=>at,refresh:()=>Error('refresh')});
 const normal=async(page:number,after?:string)=>{
  const options=config(page,after);
  const value=await readFilteredAjesPage({...options,itemKey,read,fillRequestedPage:true});
  const count=pages.length,plan=createJapanAwdTail(options)!;
  assert.equal(plan.reverse,false);
  const nav=plan.navigation(value)!;
  assert.equal(pages.length,count);
  return {value,nav,plan};
 };
 const reverse=(page:number,after:string)=>createJapanAwdTail(config(page,after))!.read({read,itemKey});
 return {proof,config,normal,reverse,raw,admitted,pages,read};
}

test('real 24/48 LIST and direct last, previous, next cover every admitted row once',async()=>{
 for(const f of [fixture(),fixture(48*4,()=>true),fixture(48*4,i=>i<163),fixture(48*12+5,i=>i%7<2),fixture(48*8+1,i=>i%2===0)]){
  const first=await f.normal(1);
  let {cursors,pageCount}=first.nav;
  assert.equal(pageCount,Math.ceil(f.admitted.length/24));
  assert.equal(cursors[2],first.value.nextCursor);
  assert.match(cursors[pageCount],/^j5\./);
  const rows=[...first.value.items];
  for(let page=pageCount;page>1;page--){
   f.pages.length=0;
   const batch=await f.reverse(page,cursors[page]);
   assert.ok(batch.reads<=8);
   if(page===pageCount)assert.equal(f.pages[0],Math.ceil(f.raw.length/48));
   assert.deepEqual(batch.items,f.admitted.slice((page-1)*24,page*24));
   assert.equal(batch.hasMore,page<pageCount);
   if(batch.nextCursor){
    assert.match(batch.nextCursor,/^j1\./);
    const next=await f.normal(page+1,batch.nextCursor);
    assert.deepEqual(next.value.items,f.admitted.slice(page*24,(page+1)*24));
    assert.ok(next.nav);
    if(page>1)assert.deepEqual((await f.reverse(page,next.nav.cursors[page])).items,batch.items);
   }
   rows.splice(24,0,...batch.items);
   cursors=batch.japanNavigation.cursors;
  }
  assert.deepEqual(rows,f.admitted);
 }
});

test('two pages preserve original forward cursor and incomplete data never creates links',async()=>{
 const f=fixture(39,()=>true);
 const {value,nav,plan}=await f.normal(1);
 assert.match(nav.cursors[2],/^j1\./);
 assert.equal(nav.cursors[2],value.nextCursor);
 for(const mutation of [{partial:true},{stale:true},{scanLimited:true},{interrupted:true},{items:[]},{hasMore:false},{nextCursor:null}]){
  assert.equal(plan.navigation({...value,...mutation}),undefined);
 }
 assert.equal(createJapanAwdTail({...f.config(1),proof:null}),undefined);
 assert.equal(createJapanAwdTail({...f.config(1),sourcePageSize:24}),undefined);
 assert.equal(createJapanAwdTail({...f.config(1),pageSize:48}),undefined);
});

test('token binds exact selection, ordering, proof, target and membership',async()=>{
 const f=fixture(144,()=>true);
 const {nav}=await f.normal(1);
 const after=nav.cursors[6],opts=f.config(6,after);
 const n=f.pages.length;
 for(const mutation of [{cursorKey:'changed'},{proof:null},{page:5},{proof:{...f.proof,coverageHash:'b'.repeat(64)}},
  {proof:{...f.proof,sourceTotal:145}},{proof:{...f.proof,total:143}},{now:()=>at+30*60000},
  {now:()=>at-1},{after:after.replace('j5.3.','j5.2.')},{after:after.slice(0,-1)}]){
  assert.throws(()=>createJapanAwdTail({...opts,...mutation}),/refresh/);
 }
 assert.equal(f.pages.length,n);
 const last=await f.reverse(6,after);
 f.raw[143].id='different';
 await assert.rejects(f.reverse(5,last.japanNavigation.cursors[5]),/refresh/);
});

test('a changed LIST with extra admitted rows cannot be clamped to a stale last page',async()=>{
 const f=fixture(145,i=>i<120);
 let next:string|undefined;
 for(let page=1;page<=4;page++)next=(await f.normal(page,next)).value.nextCursor!;
 f.raw[120].admit=true;
 const {value,nav}=await f.normal(5,next);
 assert.equal(value.items.length,24);
 assert.equal(value.hasMore,true);
 assert.equal(nav,undefined);
});

test('no partial or stale tail, no duplicate accepted identity, no swallowed supplier error',async()=>{
 const f=fixture();
 const {nav}=await f.normal(1);
 const plan=createJapanAwdTail(f.config(nav.pageCount,nav.cursors[nav.pageCount]))!;
 for(const mutation of [{stale:true},{partial:true},{page:2},{pageSize:24},{received:42},{sourceReceipt:undefined},
  {sourceReceipt:{page:7,pageSize:48,kind:'count',outcome:'fresh'}},{observedAt:'bad'}]){
  await assert.rejects(plan.read({itemKey,read:async page=>({...await f.read(page),...mutation})}),/refresh/);
 }
 const fail=Error('unavailable');
 await assert.rejects(plan.read({itemKey,read:async()=>{throw fail;}}),e=>e===fail);
 await assert.rejects(plan.read({itemKey:()=> 'same',read:f.read}),/refresh/);
});

test('sparse tail requests at most eight real windows, never fabricates an offset',async()=>{
 const f=fixture(48*15,i=>i<97);
 const {nav}=await f.normal(1);
 f.pages.length=0;
 await assert.rejects(f.reverse(nav.pageCount,nav.cursors[nav.pageCount]),/refresh/);
 assert.deepEqual(f.pages,[15,14,13,12,11,10,9,8]);
});

test('catalog UI accepts bound j1 and j5 links together, rejecting another query or a missing tail seal',async()=>{
 const source=readFileSync(new URL('../apps/web/components/catalog/CatalogLoadMore.tsx',import.meta.url),'utf8');
 const start=source.indexOf('function checkedJapanNavigation('),end=source.indexOf('// React nodes',start);
 assert.ok(start>0&&end>start);
 const check=new Function(stripTypeScriptTypes(source.slice(start,end),{mode:'transform'})+'\nreturn checkedJapanNavigation;')();
 const f=fixture(),{value,nav}=await f.normal(1);
 const first={...value,count:value.items.length,page:1,japanNavigation:nav};
 assert.equal(check(first,nav.total,24),nav);
 const cursor=nav.cursors[nav.pageCount];
 const tail=await f.reverse(nav.pageCount,cursor);
 const last={...tail,count:tail.items.length,page:nav.pageCount,cursor};
 assert.equal(check(last,nav.total,24),tail.japanNavigation);
 const previousToken=tail.japanNavigation.cursors[nav.pageCount-1];
 const prev=await f.reverse(nav.pageCount-1,previousToken);
 const back={...prev,count:prev.items.length,page:nav.pageCount-1,cursor:previousToken};
 assert.equal(check(back,nav.total,24),prev.japanNavigation);
 const fields=cursor.split('.');
 for(const invalid of [fields.slice(0,-1).join('.'),fields.map((v,i)=>i===4?'f'.repeat(64):v).join('.'),cursor.replace(/^j5\./,'j1.')]){
  const links={...nav,cursors:{...nav.cursors,[nav.pageCount]:invalid}};
  assert.equal(check({...first,japanNavigation:links},nav.total,24),undefined);
 }
});
