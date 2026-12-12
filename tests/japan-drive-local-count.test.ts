import test from 'node:test';
import assert from 'node:assert/strict';
import {createJapanAwdCoverage} from '../apps/web/lib/catalog/japan-awd-local-count';

const key='a'.repeat(64),epoch='b'.repeat(64),request='c'.repeat(64);
const at=Date.parse('2026-12-11T15:29:00Z'),stamp=new Date(at).toISOString();
function fixture(total:number){
 let time=at;
 const scalar={total,observedAt:stamp,stale:false,partial:false};
 const cache=createJapanAwdCoverage(source=>source==='saved'?scalar:undefined,()=>time);
 const get=()=>cache.get(key,epoch,request);
 const page=(number:number,length:number,selected:number)=>{
  const ids=Array.from({length},(_,i)=>'id-'+number+'-'+i);
  return {current:()=>true,ids,received:length,page:number,observedAt:stamp,matches:ids.slice(0,selected).map((id,i)=>({id,unknownPower:i%2===0}))};
 };
 const add=(p:ReturnType<typeof page>,order='order')=>cache.observe(key,epoch,'saved',order,p);
 return {get,page,add,scalar,cache,advance:(ms:number)=>{time+=ms;}};
}

test('all site batches are counted before visible slicing, including the unused tail',()=>{
 const {get,add,page,cache}=fixture(103);
 const a=page(1,48,10),b=page(2,48,16),c=page(3,7,6);
 add(a);add(b);assert.equal(get(),null);
 add(b);add(c);
 const summary=get()!;
 assert.equal(summary.total,32);assert.equal(summary.upperBound,false);
 assert.equal(summary.countProof.knownTotal+summary.countProof.unknownTotal,32);
 assert.equal(summary.countProof.sourceDistinctTotal,103);
 assert.equal(summary.countProof.requestedQueryHash,request);
 assert.equal(JSON.stringify(summary).includes('id-1-'),false);
 assert.equal(cache.get(key,epoch,'d'.repeat(64))?.countProof.requestedQueryHash,'d'.repeat(64));
 assert.equal(cache.get(key,'0'.repeat(64),request),null);
 assert.equal(cache.get('e'.repeat(64),epoch,request),null);
 add(a);assert.equal(get()?.total,32);
});

test('a positive scalar, a gap, an overlapping ID, a changed order or a missing identity cannot prove coverage',()=>{
 for(const reason of ['gap','overlap','order','missing','partial','expired','bad-size','future','unknown-target','duplicated-match','wrong-count']){
  const {get,add,page,scalar}=fixture(103);
  assert.equal(get(),null);
  const a=page(1,48,7),b=page(2,48,0),c=page(3,7,5);
  if(reason==='overlap')b.ids[0]=a.ids[1];
  if(reason==='missing')b.ids.pop();
  if(reason==='partial')Object.assign(b,{partial:true});
  if(reason==='expired')b.observedAt=new Date(at-1800000).toISOString();
  if(reason==='future')b.observedAt=new Date(at+1).toISOString();
  if(reason==='bad-size'){b.ids.pop();b.received--;}
  if(reason==='unknown-target')c.matches[0].id='another-filter';
  if(reason==='duplicated-match')c.matches.push(c.matches[0]);
  if(reason==='wrong-count')scalar.total++;
  add(a);if(reason!=='gap')add(b,reason==='order'?'other':'order');add(c);
  assert.equal(get(),null,reason);
 }
});

test('honest zero, a full final batch, stale scalar, expired and refreshed observations',()=>{
 const {get,add,page,scalar,advance}=fixture(96);
 const first=page(1,48,0);
 add(first);add(page(2,48,0));assert.equal(get(),null);
 add(page(3,0,0));assert.equal(get()?.total,0);
 scalar.stale=true;assert.equal(get(),null);scalar.stale=false;
 scalar.partial=true;assert.equal(get(),null);scalar.partial=false;
 scalar.total=97;assert.equal(get(),null);scalar.total=96;
 advance(1);add({...first,observedAt:new Date(at+1).toISOString()});
 assert.equal(get(),null,'a replacement cannot inherit another series');
 add(page(2,48,0));add(page(3,0,0));assert.equal(get()?.total,0);
 advance(1799999);assert.equal(get(),null,'oldest page expires at 30 minutes');
});

test('a later saved scalar can close a full last batch only with complete distinct LIST coverage',()=>{
 const {get,page,add,advance,scalar}=fixture(96);
 const first=page(1,48,9),last=page(2,48,25);
 add(last);advance(1);scalar.observedAt=new Date(at+1).toISOString();
 assert.equal(get(),null,'missing first batch');
 add(first);
 assert.equal(get()?.total,34);assert.equal(get()?.countProof.sourceDistinctTotal,96);
 assert.equal(get()?.observedAt,stamp,'confirmation does not refresh the LIST');
 scalar.total=97;assert.equal(get(),null);scalar.total=96;
 scalar.observedAt=stamp;assert.equal(get(),null,'no independently later confirmation');
 scalar.observedAt=new Date(at+1).toISOString();scalar.stale=true;assert.equal(get(),null);
 scalar.stale=false;scalar.partial=true;assert.equal(get(),null);scalar.partial=false;
 const duplicate=page(2,48,25);duplicate.ids[47]=first.ids[47];
 add(duplicate);add(first);assert.equal(get(),null,'repeated raw identity');
 const unconfirmed=createJapanAwdCoverage(()=>undefined,()=>at);
 unconfirmed.observe(key,epoch,'saved','order',first);
 unconfirmed.observe(key,epoch,'saved','order',last);
 assert.equal(unconfirmed.get(key,epoch,request),null,'full windows alone cannot prove exhaustion');
});

test('a large Japan-sized input uses page metadata only and never returns a partial total',()=>{
 const count=649795;
 const {get,add,page}=fixture(count);
 for(let i=0;i<count;i+=48){
  const size=Math.min(48,count-i);
  add(page(i/48+1,size,Math.ceil(size/3)));
  if(i+size<count)assert.equal(get(),null);
 }
 assert.equal(get()?.total,Math.ceil(count/3));
 assert.equal(get()?.countProof.pages,Math.ceil(count/48));
});

test('same scalar and fresh timestamps cannot revive retired website pages',()=>{
 const {add,get,page}=fixture(49);
 let current=true;
 add({...page(1,48,48),current:()=>current});add(page(2,1,0));
 assert.equal(get()?.total,48);
 current=false;assert.equal(get(),null);
 add(page(2,1,1));assert.equal(get(),null);
});

test('compact observation versions survive unrelated page churn but reject superseded or conflicting content',()=>{
 const {cache,advance}=fixture(100);
 const original=cache.recordVersion(key,stamp,request);
 for(let i=0;i<14000;i++)cache.recordVersion(i.toString(16).padStart(64,'0'),stamp,epoch);
 assert.ok(original());
 assert.ok(cache.recordVersion(key,stamp,request)());
 advance(1);
 const newer=new Date(at+1).toISOString();
 const replacement=cache.recordVersion(key,newer,request);
 assert.ok(!original());assert.ok(replacement());assert.ok(!cache.recordVersion(key,stamp,request)());
 assert.ok(!cache.recordVersion(key,newer,epoch)());assert.ok(!replacement());
});

test('a truncated middle page must not generate a false last link',()=>{
 const {cache,add,page,get}=fixture(9*48+5);
 for(let i=1;i<=10;i++)add(page(i,i===10?5:48,i===1?24:i===10?5:0));
 assert.equal(get()?.total,29);
 assert.equal(cache.navigation(key,epoch,request,{page:1,tag:'j1',visible:24,after:undefined,
  pageSize:24,cursorKey:'query',nextCursor:'j1.2.0.2.'+key+'.-'}),undefined);
});

test('the complete ordinary LIST alone proves a total and a direct last link, never an isolated or empty tail',()=>{
 const {page}=fixture(0);
 const cache=createJapanAwdCoverage(()=>undefined,()=>at);
 const add=(n:number,raw:number,accepted:number)=>{
  const batch=page(n,raw,accepted);
  cache.observe(key,epoch,'site','order',{...batch,matches:batch.matches.map(m=>({...m,offerId:'offer-'+m.id}))});
 };
 const get=()=>cache.get(key,epoch,request);
 add(3,10,7);assert.equal(get(),null);
 add(1,48,31);assert.equal(get(),null);
 add(2,48,27);assert.equal(get()?.total,65);
 const last=cache.navigation(key,epoch,request,{cursorKey:'same',tag:'j1',pageSize:24,page:1,
  after:undefined,visible:24,nextCursor:'wrong-query'});
 assert.equal(last,undefined);
 add(3,0,0);add(1,48,31);add(2,48,27);assert.equal(get(),null);
});
