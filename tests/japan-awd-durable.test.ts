import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createJapanAwdPersistence,type JapanDerivedObservation} from '../apps/web/lib/catalog/japan-awd-persistence';
import {createNationalDriveObservation} from '../apps/web/lib/catalog/japan-awd-observation';
import {createFilteredDriveObservation} from '../apps/web/lib/catalog/japan-awd-filtered';
import {createJapanAwdRenewal} from '../apps/web/lib/catalog/japan-awd-renewal';
import {ajesRequestedCountQuery,ajesRequestedCountQueryHash,ajesSourceScopeSupportsExactCount,readAjesCensusCount,AJES_CENSUS_PREDICATE_VERSION} from '../apps/web/lib/catalog/ajes-census';
import {ajesCatalogQuery,ajesQuery,type AjesQuery} from '../apps/web/lib/catalog/ajes-query';
import {AjesUnavailable} from '../apps/web/lib/catalog/ajes-access-policy';
import {normalizeJapanCatalogParams} from '../apps/web/lib/catalog/catalog-filter-query';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {ajesPowerEvidenceEpoch} from '../apps/web/lib/catalog/ajes-filtered-page';
import {DetailReadCache} from '../apps/web/lib/catalog/detail-read-cache';
import {readAjesScalarCount} from '../apps/web/lib/catalog/ajes-count-unavailable';
import {createAjesSourceCountSummary,isAjesSourceCountSummary,AJES_SOURCE_COUNT_PREDICATE_VERSION} from '../apps/web/lib/catalog/ajes-source-count';

const minute=60_000,start=Date.parse('2026-12-14T10:00:00.000Z');
const epoch='a'.repeat(64),otherEpoch='b'.repeat(64),ip='192.0.2.44';
const base={market:'japan',drive:'awd',city:'Новокузнецк'};
const triple={...base,powerTo:'160',hideSanctioned:'1'};
type Snapshot={policyHash:string;chassisHash:string;chinaGeneration?:string};
const snapshot:Snapshot={policyHash:'c'.repeat(64),chassisHash:'d'.repeat(64),chinaGeneration:'gen_china_before'};
const bins=[
 {hp:150,visible:true,visiblePowered:true,clear:true,clearPowered:true,weight:7},
 {hp:200,visible:true,visiblePowered:true,clear:true,clearPowered:true,weight:4},
 {hp:null,visible:true,visiblePowered:true,clear:true,clearPowered:true,weight:2},
 {hp:155,visible:true,visiblePowered:true,clear:false,clearPowered:false,weight:3},
];
const copy=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function observation(at:number,filtered=false):JapanDerivedObservation {
 return {total:16,sourceTotal:31,pages:3,groupCount:4,coverageHash:'e'.repeat(64),queryHash:'f'.repeat(64),
  sourceObservedAt:new Date(at).toISOString(),sourceCompletedAt:new Date(at).toISOString(),
  ...(filtered?{bins:copy(bins)}:{})};
}

/** A durable backend shared by otherwise independent native instances. Reads
 * cross a JSON serialization boundary, and writes enforce the real ETag CAS. */
function storage(){
 let sequence=0;
 const records=new Map<string,{value:any;etag:string}>(),reads:string[]=[],writes:any[]=[];
 const store={records,reads,writes,readFailure:false,writeFailure:false,
  beforeRead:null as null|((key:string)=>Promise<void>),beforeWrite:null as null|((key:string,value:any)=>Promise<void>),
  force(key:string,value:any){records.set(key,{value:copy(value),etag:'"offline-'+(++sequence)+'"'});},
  async readJsonWithMeta<T>(key:string,fallback:T):Promise<{value:T;found:boolean;etag?:string}>{
   reads.push(key);if(store.readFailure)throw Error('offline storage read failure');
   const record=records.get(key),captured=record?copy(record):null;
   await store.beforeRead?.(key);
   return captured?{...captured,found:true}:{value:fallback,found:false};
  },
  async writeJson(key:string,value:unknown,condition?:{ifMatch?:string;ifNoneMatch?:'*'}){
   writes.push({key,value:copy(value),condition:copy(condition)});
   await store.beforeWrite?.(key,value);
   if(store.writeFailure)throw Error('offline storage write failure');
   const current=records.get(key);
   if(condition?.ifMatch&&condition.ifMatch!==current?.etag||condition?.ifNoneMatch==='*'&&current)
    throw Error('offline storage conflict');
   store.force(key,value);
  },
 };
 return store;
}
function clock(at=start){
 let time=at,sequence=0;
 const tasks=new Map<number,{at:number;run:()=>void}>();
 const now=()=>time;
 const renewal=createJapanAwdRenewal({now,timer:(run,delay)=>{
  const id=++sequence;tasks.set(id,{at:time+delay,run});return()=>{tasks.delete(id);};
 }});
 renewal.useEpoch(epoch);
 return {now,renewal,tasks,set:(value:number)=>{time=value;},async to(value:number){
  for(let count=0;count<100;count++){
   const task=[...tasks].filter(([,row])=>row.at<=value).sort((a,b)=>a[1].at-b[1].at)[0];
   if(!task){time=value;return;}
   time=task[1].at;tasks.delete(task[0]);task[1].run();await renewal.settled();
  }
  assert.fail('unbounded restored renewal');
 }};
}
function persistence(store:ReturnType<typeof storage>,c:ReturnType<typeof clock>,isCurrent?:(e:string,s:Snapshot)=>boolean|Promise<boolean>){
 return createJapanAwdPersistence<Snapshot>({storage:()=>store,now:c.now,
  authority:value=>({policyHash:value.policyHash,chassisHash:value.chassisHash}),isCurrent});
}
function national(p:ReturnType<typeof persistence>,c:ReturnType<typeof clock>,observe:(e:string,s:Snapshot,address:string,automatic?:boolean)=>Promise<JapanDerivedObservation>,renew=false,source:()=>number|undefined=()=>undefined){
 return createNationalDriveObservation<Snapshot>({normalize:ajesRequestedCountQuery,requestedHash:ajesRequestedCountQueryHash,
  now:c.now,source,persistence:p.national,observe,...(renew?{renewal:c.renewal}:{})});
}
function filtered(p:ReturnType<typeof persistence>,c:ReturnType<typeof clock>,observe:(e:string,s:Snapshot,address:string,q:AjesQuery,params:Record<string,unknown>,automatic?:boolean)=>Promise<JapanDerivedObservation>,renew=false){
 return createFilteredDriveObservation<Snapshot>({now:c.now,source:()=>undefined,persistence:p.filtered,observe,...(renew?{renewal:c.renewal}:{})});
}
const noSource=async():Promise<JapanDerivedObservation>=>assert.fail('cold durable recovery must not perform AJ COUNT or LIST');
async function seedNational(store:ReturnType<typeof storage>,c:ReturnType<typeof clock>){
 const p=persistence(store,c),producer=national(p,c,async()=>observation(c.now()));
 await producer.schedule(base,epoch,snapshot,ip);
 assert.equal(producer.get(base,epoch)?.total,16);assert.equal(store.records.size,1);
 return p;
}

test('a new national instance restores the exact completed count and original source date without AJ or a write',async()=>{
 const c=clock(),store=storage();let passes=0;
 const first=national(persistence(store,c),c,async()=>{passes++;return observation(c.now());});
 await first.schedule(base,epoch,snapshot,ip);
 assert.equal(passes,1);assert.equal(store.records.size,1);
 const before=copy([...store.records]);const writes=store.writes.length;
 c.set(start+5*minute);
 const restarted=national(persistence(store,c),c,noSource,true);
 assert.equal(restarted.get(base,epoch),null);
 await restarted.restore(base,epoch,snapshot);
 const result=restarted.get({...base,city:'Иркутск'},epoch);
 assert.equal(result?.total,16);assert.equal(result?.observedAt,new Date(start).toISOString());
 assert.equal(result?.driveProof.sourceCompletedAt,new Date(start).toISOString());
 assert.equal(result?.driveProof.requestedQueryHash,ajesRequestedCountQueryHash({...base,city:'Иркутск'}));
 assert.equal(c.tasks.size,0,'COUNT-only restore cannot manufacture a visitor or arm source renewal');
 assert.equal(store.writes.length,writes);assert.deepEqual([...store.records],before);
 assert.doesNotMatch(JSON.stringify([...store.records]),/192\.0\.2\.44|Новокузнецк|select count|driveGroups|sourceReceipt/);
});

test('cold filtered aggregates retain all seven AWD, power and sanctions projections without a source read',async()=>{
 const c=clock(),store=storage(),p=persistence(store,c);let passes=0;
 const producer=filtered(p,c,async()=>{passes++;return observation(c.now(),true);});
 for(const request of [triple,{market:'japan',powerTo:'160'}])
  await producer.schedule(request,epoch,snapshot,ip,ajesCatalogQuery(request));
 assert.equal(passes,2);
 const saved=copy([...store.records]),writes=store.writes.length;
 c.set(start+7*minute);
 const restarted=filtered(persistence(store,c),c,noSource,true);
 const variants=[{drive:'awd'},{powerTo:'160'},{hideSanctioned:'1'},{drive:'awd',powerTo:'160'},
  {drive:'awd',hideSanctioned:'1'},{powerTo:'160',hideSanctioned:'1'},{drive:'awd',powerTo:'160',hideSanctioned:'1'}];
 for(const extra of variants){
  const request={market:'japan',city:'Омск',...extra};
  await restarted.restore(request,epoch,snapshot,ajesCatalogQuery(request));
  const result=restarted.get(request,epoch,ajesCatalogQuery(request));
  assert.equal(result?.total,extra.powerTo?(extra.hideSanctioned?9:12):(extra.hideSanctioned?13:16),JSON.stringify(extra));
  assert.equal(result?.observedAt,new Date(start).toISOString());
 }
 assert.equal(c.tasks.size,0);assert.equal(store.writes.length,writes);assert.deepEqual([...store.records],saved);
});

test('restored observations expire exactly at the original thirty-minute boundary',async()=>{
 const c=clock(),store=storage();await seedNational(store,c);
 const saved=copy([...store.records]);c.set(start+30*minute-1);
 const before=national(persistence(store,c),c,noSource);await before.restore(base,epoch,snapshot);
 assert.equal(before.get(base,epoch)?.total,16);
 c.set(start+30*minute);assert.equal(before.get(base,epoch),null);
 const atBoundary=national(persistence(store,c),c,noSource);await atBoundary.restore(base,epoch,snapshot);
 assert.equal(atBoundary.get(base,epoch),null);
 c.set(start-1);
 const future=national(persistence(store,c),c,noSource);await future.restore(base,epoch,snapshot);
 assert.equal(future.get(base,epoch),null);
 assert.deepEqual([...store.records],saved,'reads and expiry never restamp or rewrite the old source observation');
});

test('runtime, policy, chassis and exact query mismatches cannot restore a count',async()=>{
 const c=clock(),store=storage(),p=await seedNational(store,c);
 const q={table:'stats',drive:'awd'} as const;
 assert.equal((await p.national.read(epoch,snapshot,q))?.total,16);
 for(const [differentEpoch,differentSnapshot,differentQuery] of [
  [otherEpoch,snapshot,q],
  [epoch,{...snapshot,policyHash:'1'.repeat(64)},q],
  [epoch,{...snapshot,chassisHash:'2'.repeat(64)},q],
  [epoch,snapshot,{...q,make:'HONDA'}],
  [epoch,snapshot,{...q,drive:'fwd'}],
 ] as const)assert.equal(await p.national.read(differentEpoch,differentSnapshot,differentQuery),null);
 assert.equal(await p.filtered.read(epoch,snapshot,q),null,'a national total is not a filtered weighted profile');
 assert.equal((await p.national.read(epoch,{...snapshot,chinaGeneration:'gen_china_after'},q))?.total,16,
  'an unrelated China generation is not part of the Japanese source evidence');
});

test('corrupt and semantically invalid durable JSON is rejected even if a checksum is recomputed',async()=>{
 const c=clock(),store=storage(),p=persistence(store,c),query=ajesCatalogQuery(triple);
 const producer=filtered(p,c,async()=>observation(c.now(),true));await producer.schedule(triple,epoch,snapshot,ip,query);
 assert.equal(store.records.size,1);
 const [key,original]=[...store.records][0];
 const change:Array<(value:any)=>void>=[
  v=>{v.result.total++;},v=>{v.result.bins[0].weight++;},
  v=>{v.result.sourceObservedAt=new Date(start+minute).toISOString();},
  v=>{v.binding.epoch=otherEpoch;},v=>{v.binding.sourceHash='0'.repeat(64);},
  v=>{v.rawRows=[{ID:'not-allowed'}];},v=>{v.result.sourceReceipt={supplierAttempted:true};},
  v=>{v.result.bins[0].visible='true';},v=>{v.result.bins[0].hp=-1;},
  v=>{v.result.bins[0].extra='not-allowed';},v=>{v.result.bins.push({...v.result.bins[0]});},
  v=>{v.result.groupCount=0;},v=>{v.result.pages=97;},
 ];
 for(let i=0;i<change.length;i++){
  const value=copy(original.value);change[i](value);
  // The first two mutations keep the old checksum: a storage corruption
  // cannot gain an internally consistent exact-count certificate.
  if(i>=2)value.sha256=digest([value.binding,value.result]);
  store.force(key,value);
  const restarted=filtered(persistence(store,c),c,noSource);
  await restarted.restore(triple,epoch,snapshot,query);
  assert.equal(restarted.get(triple,epoch,query),null,'mutation '+i);
 }
 assert.equal(store.writes.length,1,'invalid cache inputs never authorize repair writes or supplier reads');
});

test('failed durable writes leave a real live count usable but cannot claim restart recovery',async()=>{
 const c=clock(),store=storage();store.writeFailure=true;
 let passes=0;const live=national(persistence(store,c),c,async()=>{passes++;return observation(c.now());});
 await live.schedule(base,epoch,snapshot,ip);
 assert.equal(passes,1);assert.equal(live.get(base,epoch)?.total,16);
 assert.equal(store.records.size,0);assert.equal(store.writes.length,1);
 const restarted=national(persistence(store,c),c,noSource);await restarted.restore(base,epoch,snapshot);
 assert.equal(restarted.get(base,epoch),null);
 store.readFailure=true;
 await restarted.restore(base,epoch,snapshot);assert.equal(restarted.get(base,epoch),null);
 assert.equal(passes,1);assert.equal(store.writes.length,1);
});

test('a late storage response cannot rehydrate after its authority changed',async()=>{
 const c=clock(),store=storage();await seedNational(store,c);
 let allowed=true,release!:()=>void,entered!:()=>void;
 const held=new Promise<void>(resolve=>{release=resolve;}),started=new Promise<void>(resolve=>{entered=resolve;});
 store.beforeRead=async()=>{entered();await held;};
 const restarted=national(persistence(store,c,()=>allowed),c,noSource,true);
 const restoring=restarted.restore(base,epoch,snapshot);await started;
 allowed=false;c.renewal.useEpoch(otherEpoch);release();await restoring;
 assert.equal(restarted.get(base,epoch),null);assert.equal(restarted.get(base,otherEpoch),null);
 assert.equal(c.renewal.current(otherEpoch),true);assert.equal(c.tasks.size,0);assert.equal(store.writes.length,1);
});

test('an older save and a losing CAS race cannot overwrite a newer completed observation',async()=>{
 const c=clock(),store=storage(),p=persistence(store,c),query={table:'stats',drive:'awd'} as const;
 c.set(start+2*minute);await p.national.save(epoch,snapshot,query,observation(start+2*minute));
 const newer=copy([...store.records]),attempts=store.writes.length;
 await p.national.save(epoch,snapshot,query,observation(start+minute));
 assert.deepEqual([...store.records],newer);assert.equal(store.writes.length,attempts);

 const racingStore=storage(),racing=persistence(racingStore,c);
 await racing.national.save(epoch,snapshot,query,observation(start));
 const [key,newerRecord]=newer[0];
 racingStore.beforeWrite=async()=>{racingStore.beforeWrite=null;racingStore.force(key,newerRecord.value);};
 await racing.national.save(epoch,snapshot,query,observation(start+minute));
 assert.deepEqual(racingStore.records.get(key)?.value,newerRecord.value);
 assert.equal((await racing.national.read(epoch,snapshot,query))?.sourceObservedAt,new Date(start+2*minute).toISOString());
});

test('a fresh scalar mismatch still vetoes a restored national observation',async()=>{
 const c=clock(),store=storage();await seedNational(store,c);
 const restarted=national(persistence(store,c),c,noSource,false,()=>32);
 await restarted.restore(base,epoch,snapshot);
 assert.equal(restarted.get(base,epoch),null);
 assert.equal(store.writes.length,1,'the mismatch must not rewrite evidence to match the new scalar');
});

test('an ordinary visit rearms restored national renewal at the original deadline, while COUNT-only restore is inert',async()=>{
 const c=clock(),store=storage();await seedNational(store,c);c.set(start+5*minute);
 let passes=0;
 const restarted=national(persistence(store,c),c,async(e,s,address,automatic)=>{
  assert.equal(e,epoch);assert.equal(s,snapshot);assert.equal(address,ip);assert.equal(automatic,true);
  passes++;return observation(c.now());
 },true);
 await restarted.restore(base,epoch,snapshot);assert.equal(c.tasks.size,0);assert.equal(passes,0);
 await restarted.schedule(base,epoch,snapshot,ip);
 assert.equal(passes,0);assert.equal(c.tasks.size,1);assert.equal([...c.tasks.values()][0].at,start+15*minute);
 await c.to(start+15*minute);assert.equal(passes,1);
 assert.equal(restarted.get(base,epoch)?.observedAt,new Date(start).toISOString(),'an active original cursor retains its source proof');
 await c.to(start+30*minute);assert.equal(passes,2);
 assert.equal(restarted.get(base,epoch)?.observedAt,new Date(start+15*minute).toISOString());
});

test('restored filtered renewal keeps the real visitor and stops on refusal without extending source freshness',async()=>{
 const c=clock(),store=storage(),p=persistence(store,c),query=ajesCatalogQuery(triple);
 const first=filtered(p,c,async()=>observation(c.now(),true));await first.schedule(triple,epoch,snapshot,ip,query);
 c.set(start+5*minute);let attempts=0;
 const restarted=filtered(persistence(store,c),c,async(_e,_s,address)=>{
  attempts++;assert.equal(address,ip);throw new AjesUnavailable('visitor_restricted');
 },true);
 await restarted.restore(triple,epoch,snapshot,query);
 assert.equal(c.tasks.size,0);assert.equal(restarted.get(triple,epoch,query)?.total,9);
 await restarted.schedule(triple,epoch,snapshot,ip,query);
 assert.equal(attempts,0);assert.equal([...c.tasks.values()][0].at,start+15*minute);
 await c.to(start+15*minute);assert.equal(attempts,1);assert.equal(c.tasks.size,0);
 assert.equal(restarted.get(triple,epoch,query)?.observedAt,new Date(start).toISOString());
 await c.to(start+90*minute);
 assert.equal(attempts,1);assert.equal(restarted.get(triple,epoch,query),null);assert.equal(store.writes.length,1);
});

/** Execute the production count-reader body with real durable/native count
 * implementations. Only framework context and supplier transport are replaced. */
async function countReaderFixture(c:ReturnType<typeof clock>,seed=true){
 const store=storage(),runtime='9'.repeat(40);
 const evidence={...snapshot,editorial:{revision:'offline-editorial',entries:{}},
  calculationIndex:{version:1 as const,digest:'4'.repeat(64),manifestDigest:'5'.repeat(64),createdAt:new Date(start).toISOString(),models:{}}};
 const nativeEpoch=ajesPowerEvidenceEpoch({runtimeSha:runtime,editorialRevision:evidence.editorial.revision,calculationDigest:evidence.calculationIndex.digest});
 if(seed){
  const p=persistence(store,c),n=national(p,c,async()=>observation(c.now())),f=filtered(p,c,async()=>observation(c.now(),true));
  await n.schedule(base,nativeEpoch,evidence,ip);
  for(const request of [triple,{market:'japan',powerTo:'160'}])await f.schedule(request,nativeEpoch,evidence,ip,ajesCatalogQuery(request));
  assert.equal(store.records.size,3);
 }
 // These are different instances from the producing process; no ready Map,
 // renewal entry, source scalar or provider result survives the restart.
 const p=persistence(store,c),n=national(p,c,noSource),f=filtered(p,c,noSource);
 const calls={source:0,restore:0,owner:0};let enabled=true,scalarCache:any=null;
 const dependencies={
  normalizeJapanCatalogParams,readAjesScalarCount,ajesResultFilter,DetailReadCache,createHash,
  cache:(run:any)=>run,process:{env:{AVTOCENA_RELEASE_SHA:runtime}},
  createAjesSourceCountSummary,isAjesSourceCountSummary,AJES_SOURCE_COUNT_PREDICATE_VERSION,AJES_CENSUS_PREDICATE_VERSION,
  ajesRequestedCountQuery,ajesRequestedCountQueryHash,ajesSourceScopeSupportsExactCount,ajesPowerEvidenceEpoch,ajesQuery,ajesCatalogQuery,
  assertAjesJapanMarket:(market:string)=>assert.equal(market,'japan'),
  assertCollectionEnabled:async()=>{calls.owner++;if(!enabled)throw Error('offline owner disabled');},
  readAjesPublicEvidenceSnapshot:async()=>evidence,
  resolvedCatalogQuery:async(key:string)=>({query:ajesCatalogQuery(JSON.parse(key)),makeDirectoryUnavailable:false,modelDirectoryUnavailable:false}),
  restoreJapanAwdSummary:async(params:Record<string,unknown>,e:string,s:Snapshot,resolved?:AjesQuery)=>{
   calls.restore++;await n.restore(params,e,s);await f.restore(params,e,s,resolved);
  },
  getJapanAwdSummary:(params:Record<string,unknown>,e:string,resolved?:AjesQuery)=>n.get(params,e)??f.get(params,e,resolved),
  scheduleJapanAwdSummary:()=>assert.fail('countOnly must never schedule supplier work'),
  headers:async()=>new Map([['x-real-ip',ip]]),cappedAjesQuery:async(q:AjesQuery)=>q,AjesUnavailable,
  AjesCursorRefreshRequired:class extends Error{},
  ajesClient:{localAwd:{get:()=>null,hasRows:()=>false},peekScalar:()=>scalarCache,
   read:async()=>{calls.source++;return scalarCache??{total:31,stale:false,observedAt:new Date(c.now()).toISOString()};}},
  readAjesCensusCount,
 };
 const text=readFileSync(new URL('../apps/web/lib/catalog/ajes-catalog.ts',import.meta.url),'utf8');
 const body=text.slice(text.indexOf('type AjesAvailableCountSummary='),text.indexOf('export const readAjesCount='));
 assert.ok(body.includes('export const readAjesCountSummary='));
 const source=stripTypeScriptTypes(body,{mode:'transform'}).replace(/\bexport\s+/g,'');
 const read=new Function(...Object.keys(dependencies),source+'\nreturn readAjesCountSummary;')(...Object.values(dependencies));
 return {store,calls,disable:()=>{enabled=false;},setScalar:(value:any)=>{scalarCache=value;},
  read:(params:Record<string,unknown>)=>read(JSON.stringify({market:'japan',...params}))};
}

test('the actual countOnly reader restores national and all single/combined exact filters after a cold process',async t=>{
 const c=clock();t.mock.method(Date,'now',c.now);
 const f=await countReaderFixture(c),written=f.store.writes.length;c.set(start+5*minute);
 const variants=[{drive:'awd'},{powerTo:'160'},{hideSanctioned:'1'},{drive:'awd',powerTo:'160'},
  {drive:'awd',hideSanctioned:'1'},{powerTo:'160',hideSanctioned:'1'},{drive:'awd',powerTo:'160',hideSanctioned:'1'}];
 for(const extra of variants){
  const result=await f.read({...extra,city:'Омск'});
  assert.deepEqual(result,{total:extra.powerTo?(extra.hideSanctioned?9:12):(extra.hideSanctioned?13:16),
   observedAt:new Date(start).toISOString(),stale:false,upperBound:false},JSON.stringify(extra));
 }
 assert.equal(f.calls.source,0);assert.ok(f.calls.restore>0);assert.equal(f.store.writes.length,written);
 f.disable();await assert.rejects(f.read(triple),/offline owner disabled/);
 assert.equal(f.calls.source,0,'a ready derived observation does not bypass the current owner switch');

 c.set(start);const delayed=await countReaderFixture(c);c.set(start+5*minute);
 let entered!:()=>void,release!:()=>void;
 const reading=new Promise<void>(resolve=>{entered=resolve;}),held=new Promise<void>(resolve=>{release=resolve;});
 delayed.store.beforeRead=async()=>{entered();await held;};
 const pending=delayed.read(base);await reading;delayed.disable();release();
 await assert.rejects(pending,/offline owner disabled/);
 assert.equal(delayed.calls.source,0,'owner authority is checked again after the asynchronous durable read');
});

test('AWD cache misses remain source-free while non-AWD misses retain the existing scalar upper-bound path',async t=>{
 const c=clock();t.mock.method(Date,'now',c.now);
 for(const seeded of [false,true]){
  c.set(start);const f=await countReaderFixture(c,seeded);c.set(start+(seeded?30:5)*minute);
  const variants=[{drive:'awd'},{powerTo:'160'},{hideSanctioned:'1'},{drive:'awd',powerTo:'160'},
   {drive:'awd',hideSanctioned:'1'},{powerTo:'160',hideSanctioned:'1'},{drive:'awd',powerTo:'160',hideSanctioned:'1'}];
  for(const extra of variants){
   const before=f.calls.source,result=await f.read(extra);
   if(extra.drive==='awd'){
    assert.equal(result,null,JSON.stringify({seeded,...extra}));assert.equal(f.calls.source,before);
   }else{
    if(extra.hideSanctioned==='1')assert.equal(result,null,'the retained sanctions guard must not expose a positive supplier upper bound');
    else {
     assert.equal(result.total,31);assert.equal(result.upperBound,true);
     assert.equal(result.observedAt,new Date(c.now()).toISOString());
    }
    assert.ok(f.calls.source>=before,'the existing scalar reader may coalesce equivalent source requests');
   }
  }
  assert.ok(f.calls.source>0,'non-AWD misses retain the native scalar fallback rather than changing existing semantics');
  // The scalar response is fresh in its own ordinary path; its semantics,
  // source upper-bound label and real observation date remain unchanged.
  c.set(start+5*minute);
  const before=f.calls.source;
  for(const request of [{},{yearFrom:'2020'}]){
   const scalar=await f.read(request);
   assert.equal(scalar.total,31);assert.equal(scalar.upperBound,true);assert.equal(scalar.observedAt,new Date(c.now()).toISOString());
  }
  assert.equal(f.calls.source,before+2);
 }
});

test('existing exact-zero proofs retain their dates through AWD recovery and the ordinary non-AWD scalar path',async t=>{
 const c=clock();t.mock.method(Date,'now',c.now);
 const f=await countReaderFixture(c,false);c.set(start+5*minute);
 const original={total:0,stale:false,observedAt:new Date(start).toISOString()};
 f.setScalar(original);
 for(const params of [{drive:'awd'},{powerTo:'160'},{hideSanctioned:'1'},{powerTo:'160',hideSanctioned:'1'}]){
  const result=await f.read(params);
  assert.equal(result.total,0,JSON.stringify(params));assert.equal(result.upperBound,false);
  assert.equal(result.observedAt,original.observedAt);assert.equal(result.countProof.sourceTotal,0);
  if(params.drive==='awd')assert.equal(f.calls.source,0);
 }
 assert.ok(f.calls.source>0,'non-AWD zero reuses the existing scalar/count-proof path');assert.equal(f.store.writes.length,0);
 const before=f.calls.source;
 for(const invalid of [{...original,stale:true},{...original,total:31},{...original,upperBound:true}]){
  f.setScalar(invalid);assert.equal(await f.read({drive:'awd'}),null);
 }
 f.setScalar(original);c.set(start+30*minute);
 await assert.rejects(f.read({drive:'awd'}),/census_source_count_unavailable/);
 assert.equal(f.calls.source,before,'an expired AWD zero is not refreshed by COUNT-only');
});

test('a late cached alias cannot replace a different alias whose real pass completed during the storage read',async()=>{
 const c=clock(),store=storage(),p=persistence(store,c),selected={...triple,make:'TOYOTA'};
 const first=ajesCatalogQuery(selected),second={...first,make:'HONDA'};
 let finish!: (value:JapanDerivedObservation)=>void,sourceEntered!:()=>void;
 const sourceStarted=new Promise<void>(resolve=>{sourceEntered=resolve;});
 const restarted=filtered(p,c,async()=>{sourceEntered();return new Promise(resolve=>{finish=resolve;});});
 const live=restarted.schedule(selected,epoch,snapshot,ip,second);await sourceStarted;
 c.set(start+2*minute);
 const otherProcess=filtered(persistence(store,c),c,async()=>observation(c.now(),true));
 await otherProcess.schedule(selected,epoch,snapshot,ip,first);
 let entered!:()=>void,release!:()=>void;
 const reading=new Promise<void>(resolve=>{entered=resolve;}),held=new Promise<void>(resolve=>{release=resolve;});
 store.beforeRead=async()=>{store.beforeRead=null;entered();await held;};
 const oldRestore=restarted.restore(selected,epoch,snapshot,first);await reading;
 c.set(start+5*minute);
 finish({...observation(start+minute,true),sourceCompletedAt:new Date(c.now()).toISOString()});await live;
 assert.equal(restarted.get(selected,epoch,second)?.total,9);
 release();await oldRestore;
 assert.equal(restarted.get(selected,epoch,first),null);
 assert.equal(restarted.get(selected,epoch,second)?.total,9);
 assert.equal(restarted.get(selected,epoch,second)?.observedAt,new Date(start+minute).toISOString(),
  'the completed current alias wins even when its first source page predates the cached different alias');
});

test('literal process exit and a second Node process restore all seven exact projections from durable JSON with zero AJ',()=>{
 const directory=mkdtempSync(path.join(os.tmpdir(),'japan-derived-process-'));
 const root=fileURLToPath(new URL('../',import.meta.url));
 const code=String.raw`
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createJapanAwdPersistence} from './apps/web/lib/catalog/japan-awd-persistence.ts';
import {createNationalDriveObservation} from './apps/web/lib/catalog/japan-awd-observation.ts';
import {createFilteredDriveObservation} from './apps/web/lib/catalog/japan-awd-filtered.ts';
import {ajesRequestedCountQuery,ajesRequestedCountQueryHash} from './apps/web/lib/catalog/ajes-census.ts';
import {ajesCatalogQuery} from './apps/web/lib/catalog/ajes-query.ts';
const [directory,mode]=process.argv.slice(1),start=Date.parse('2026-12-14T10:00:00.000Z');
const now=()=>start+(mode==='restore'?5*60000:0),epoch='a'.repeat(64),snapshot={policyHash:'c'.repeat(64),chassisHash:'d'.repeat(64)};
const hash=raw=>createHash('sha256').update(raw).digest('hex');let sourceCalls=0,writes=0;
const filename=key=>{if(!/^catalog\/partner-cache\/ajes\/queries\/counts\/derived-[0-9]+\.json$/.test(key))throw Error('unexpected storage key');return path.join(directory,path.basename(key));};
const storage={
 async readJsonWithMeta(key,fallback){try{const raw=fs.readFileSync(filename(key));return {found:true,value:JSON.parse(raw),etag:hash(raw)};}catch(error){if(error.code==='ENOENT')return {found:false,value:fallback};throw error;}},
 async writeJson(key,value,condition){
  const previous=await this.readJsonWithMeta(key,null);
  if(condition?.ifMatch&&condition.ifMatch!==previous.etag||condition?.ifNoneMatch==='*'&&previous.found)throw Error('offline CAS conflict');
  fs.writeFileSync(filename(key),JSON.stringify(value));writes++;
 },
};
const bins=[{hp:150,visible:true,visiblePowered:true,clear:true,clearPowered:true,weight:7},
 {hp:200,visible:true,visiblePowered:true,clear:true,clearPowered:true,weight:4},
 {hp:null,visible:true,visiblePowered:true,clear:true,clearPowered:true,weight:2},
 {hp:155,visible:true,visiblePowered:true,clear:false,clearPowered:false,weight:3}];
const observe=async filtered=>{if(mode!=='save')throw Error('AJ callback during cold process restore');sourceCalls++;
 return {total:16,sourceTotal:31,pages:3,groupCount:4,coverageHash:'e'.repeat(64),queryHash:'f'.repeat(64),
 sourceObservedAt:new Date(start).toISOString(),sourceCompletedAt:new Date(start).toISOString(),...(filtered?{bins}:{})};};
const p=createJapanAwdPersistence({storage:()=>storage,authority:s=>s,now});
const national=createNationalDriveObservation({normalize:ajesRequestedCountQuery,requestedHash:ajesRequestedCountQueryHash,source:()=>undefined,now,persistence:p.national,observe:()=>observe(false)});
const filtered=createFilteredDriveObservation({source:()=>undefined,now,persistence:p.filtered,observe:()=>observe(true)});
const base={market:'japan',drive:'awd'},triple={...base,powerTo:'160',hideSanctioned:'1'},power={market:'japan',powerTo:'160'};
if(mode==='save'){
 await national.schedule(base,epoch,snapshot,'192.0.2.44');
 for(const params of [triple,power])await filtered.schedule(params,epoch,snapshot,'192.0.2.44',ajesCatalogQuery(params));
}else{
 await national.restore(base,epoch,snapshot);
 for(const params of [triple,power])await filtered.restore(params,epoch,snapshot,ajesCatalogQuery(params));
}
const variants=[{drive:'awd'},{powerTo:'160'},{hideSanctioned:'1'},{drive:'awd',powerTo:'160'},
 {drive:'awd',hideSanctioned:'1'},{powerTo:'160',hideSanctioned:'1'},{drive:'awd',powerTo:'160',hideSanctioned:'1'}];
const summaries=variants.map(extra=>{const params={market:'japan',...extra};return national.get(params,epoch)??filtered.get(params,epoch,ajesCatalogQuery(params));});
process.stdout.write(JSON.stringify({pid:process.pid,sourceCalls,writes,values:summaries.map(v=>v?.total??null),dates:summaries.map(v=>v?.observedAt??null)})+'\n');
`;
 const run=(mode:string)=>{
  const result=spawnSync(process.execPath,['--import','tsx','--input-type=module','-e',code,directory,mode],
   {cwd:root,encoding:'utf8',timeout:20_000,maxBuffer:64*1024});
  assert.equal(result.status,0,result.stderr||result.stdout);assert.equal(result.error,undefined);
  return JSON.parse(result.stdout);
 };
 try{
  const first=run('save');assert.equal(first.sourceCalls,3);assert.equal(first.writes,3);
  const saved=readdirSync(directory).sort().map(name=>[name,readFileSync(path.join(directory,name),'utf8')]);
  assert.equal(saved.length,3);
  const second=run('restore');assert.notEqual(second.pid,first.pid);assert.equal(second.sourceCalls,0);assert.equal(second.writes,0);
  assert.deepEqual(second.values,[16,12,13,12,13,9,9]);
  assert.deepEqual(second.dates,Array(7).fill(new Date(start).toISOString()));
  assert.deepEqual(readdirSync(directory).sort().map(name=>[name,readFileSync(path.join(directory,name),'utf8')]),saved);
 }finally{rmSync(directory,{recursive:true,force:true});}
});

test('the native coordinator restores plain AWD from only persisted filtered bins and rearms that same proof without a national pass',async()=>{
 const c=clock(),store=storage(),p=persistence(store,c);
 const producer=filtered(p,c,async()=>observation(c.now(),true));
 await producer.schedule(triple,epoch,snapshot,ip,ajesCatalogQuery(triple));
 assert.equal(store.records.size,1,'only the combined AWD bins have been persisted');
 const saved=copy([...store.records]),writes=store.writes.length;
 let nationalCalls=0;
 const filteredCalls:Array<{address:string;automatic?:boolean;query:AjesQuery;params:Record<string,unknown>}> = [];
 const n=national(persistence(store,c),c,async()=>{nationalCalls++;return observation(c.now());},true);
 const f=filtered(persistence(store,c),c,async(_e,_s,address,query,params,automatic)=>{
  filteredCalls.push({address,automatic,query,params});return observation(c.now(),true);
 },true);
 // Execute the real coordinator routing. Inject native instances only, so a
 // test stub cannot silently restore both stores instead of following it.
 const text=readFileSync(new URL('../apps/web/lib/catalog/japan-awd-summary.ts',import.meta.url),'utf8');
 const body=text.slice(text.indexOf('export function getJapanAwdSummary'));
 assert.ok(body.includes('export async function restoreJapanAwdSummary'));
 const dependencies={national:n,filtered:f,renewal:c.renewal,currentEpoch:async()=>epoch,
  ajesRequestedCountQuery,ajesCatalogQuery};
 const source=stripTypeScriptTypes(body,{mode:'transform'}).replace(/\bexport\s+/g,'');
 const api=new Function(...Object.keys(dependencies),source+
  '\nreturn {get:getJapanAwdSummary,restore:restoreJapanAwdSummary,schedule:scheduleJapanAwdSummary};')(...Object.values(dependencies));
 c.set(start+5*minute);
 assert.equal(await api.restore(base,epoch,snapshot,ajesCatalogQuery(base)),true);
 assert.equal(await api.restore(base,epoch,snapshot,ajesCatalogQuery(base)),true,
  'a COUNT-first restore cannot consume the future ordinary LIST renewal subscription');
 assert.equal(n.get(base,epoch),null,'there is no independent national observation to restore');
 const ready=api.get(base,epoch,ajesCatalogQuery(base));
 assert.equal(ready?.total,16);assert.equal(ready?.observedAt,new Date(start).toISOString());
 assert.deepEqual(ready,f.get(base,epoch,ajesCatalogQuery(base)));
 assert.equal(c.tasks.size,0,'COUNT-only restore must remain inert');
 assert.equal(nationalCalls,0);assert.equal(filteredCalls.length,0);
 assert.equal(store.writes.length,writes);assert.deepEqual([...store.records],saved);
 for(const extra of [{powerTo:'160'},{hideSanctioned:'1'},{powerTo:'160',hideSanctioned:'1'}]){
  const request={...base,...extra};
  assert.equal(api.get(request,epoch,ajesCatalogQuery(request))?.total,extra.powerTo?(extra.hideSanctioned?9:12):13);
 }
 const scoped={...base,make:'TOYOTA'};
 await api.restore(scoped,epoch,snapshot,ajesCatalogQuery(scoped));
 assert.equal(api.get(scoped,epoch,ajesCatalogQuery(scoped)),null,'a broad cache is not a make-specific count');
 assert.equal(api.get({market:'japan',powerTo:'160'},epoch),null,'AWD bins cannot stand in for the no-drive scope');
 await api.schedule(base,epoch,snapshot,ip,ajesCatalogQuery(base));
 assert.equal(nationalCalls,0,'a ready broad filtered proof must not launch a redundant national pass');
 assert.equal(filteredCalls.length,0,'young restored bins need only their original renewal subscription');
 assert.equal(c.tasks.size,1);assert.equal([...c.tasks.values()][0].at,start+15*minute);
 assert.equal(await api.restore(base,epoch,snapshot,ajesCatalogQuery(base)),false,
  'the original source date is already retained by its native renewal after the ordinary visit');
 assert.deepEqual(api.get(base,epoch,ajesCatalogQuery(base)),ready,'rearming preserves the original cursor proof');
 await c.to(start+15*minute);
 assert.equal(nationalCalls,0);assert.equal(filteredCalls.length,1);
 assert.equal(filteredCalls[0].address,ip);assert.equal(filteredCalls[0].automatic,true);
 assert.equal(filteredCalls[0].query.drive,'awd');
 assert.deepEqual(filteredCalls[0].params,{market:'japan',drive:'awd'});
 assert.equal(api.get(base,epoch,ajesCatalogQuery(base))?.observedAt,new Date(start+15*minute).toISOString());
});
