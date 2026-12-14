import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createJapanAwdRenewal} from '../apps/web/lib/catalog/japan-awd-renewal';
import {createNationalDriveObservation,type Observation} from '../apps/web/lib/catalog/japan-awd-observation';
import {createFilteredDriveObservation} from '../apps/web/lib/catalog/japan-awd-filtered';
import {ajesRequestedCountQuery,ajesRequestedCountQueryHash} from '../apps/web/lib/catalog/ajes-census';
import {ajesCatalogQuery,ajesQuery,AJES_CENSUS_REQUIRED_FIELDS} from '../apps/web/lib/catalog/ajes-query';
import {ajesPowerEvidenceEpoch} from '../apps/web/lib/catalog/ajes-filtered-page';
import {AjesUnavailable} from '../apps/web/lib/catalog/ajes-access-policy';

const minute=60_000,start=Date.parse('2026-12-14T00:00:00Z'),epoch='a'.repeat(64),other='b'.repeat(64),ip='192.0.2.44';
const base={market:'japan',drive:'awd',city:'Новокузнецк'},triple={...base,powerTo:'160',hideSanctioned:'1'};
function clock(){
 let time=start,next=0;
 const tasks=new Map<number,{at:number;run:()=>void}>();
 const now=()=>time;
 const timer=(run:()=>void,delay:number)=>{const id=++next;tasks.set(id,{at:time+delay,run});return()=>{tasks.delete(id);};};
 const renewal=createJapanAwdRenewal({now,timer});renewal.useEpoch(epoch);
 async function to(minutes:number){
  const target=start+minutes*minute;
  for(let limit=0;limit<500;limit++){
   const next=[...tasks].filter(([,task])=>task.at<=target).sort((a,b)=>a[1].at-b[1].at)[0];
   if(!next){time=target;return;}
   time=next[1].at;tasks.delete(next[0]);next[1].run();await renewal.settled();
  }
  throw Error('unbounded renewal timer');
 }
 function fire(minutes:number){time=start+minutes*minute;const due=[...tasks].find(([,task])=>task.at<=time);assert.ok(due);tasks.delete(due[0]);due[1].run();}
 return {now,timer,renewal,to,fire,timers:()=>tasks.size,queued:()=>[...tasks.values()][0]?.run};
}
function result(now:()=>number):Observation{
 return {total:14,sourceTotal:20,pages:3,groupCount:4,coverageHash:epoch,queryHash:other,
  sourceObservedAt:new Date(now()).toISOString(),sourceCompletedAt:new Date(now()).toISOString()};
}
const bins=[
 {hp:150,visible:true,visiblePowered:true,clear:true,clearPowered:true,weight:5},
 {hp:180,visible:true,visiblePowered:true,clear:true,clearPowered:true,weight:3},
 {hp:null,visible:true,visiblePowered:true,clear:true,clearPowered:true,weight:2},
 {hp:155,visible:true,visiblePowered:true,clear:false,clearPowered:false,weight:4},
];

test('national renewal continues across three source lifetimes without a visit and keeps original cursor proof until expiry',async()=>{
 const c=clock();let calls=0;
 const snapshot={revision:1};
 const cache=createNationalDriveObservation({normalize:ajesRequestedCountQuery,requestedHash:ajesRequestedCountQueryHash,
  now:c.now,renewal:c.renewal,source:()=>undefined,async observe(e,s,visitor,automatic){
   calls++;assert.equal(e,epoch);assert.equal(s,snapshot);assert.equal(visitor,ip);assert.equal(automatic,calls>1);
   return result(c.now);
  }});
 await cache.schedule(base,epoch,snapshot,ip);
 const initial=cache.get(base,epoch)!;
 await c.to(15);assert.equal(calls,2);assert.deepEqual(cache.get(base,epoch),initial);
 // No get/schedule is needed to promote replacement or start the next pass.
 await c.to(90);
 assert.equal(calls,7);assert.equal(cache.get(base,epoch)?.observedAt,new Date(start+75*minute).toISOString());
 assert.equal(cache.get(base,epoch)?.total,14);assert.equal(c.timers(),1);
});

test('all seven filter combinations share their base bins through repeated expiry windows and never multiply by city or power',async()=>{
 const c=clock();let calls=0,active=0,maxActive=0;
 const cache=createFilteredDriveObservation({now:c.now,renewal:c.renewal,source:()=>undefined,
  async observe(e,s,visitor,q,p){
   calls++;active++;maxActive=Math.max(maxActive,active);
   assert.equal(visitor,ip);assert.equal(e,epoch);assert.deepEqual(s,{revision:1});
   assert.equal(p.city,undefined);assert.equal(p.powerTo,undefined);assert.equal(p.hideSanctioned,undefined);
   assert.equal(q.powerTo,undefined);await Promise.resolve();active--;return {...result(c.now),bins};
  }});
 const variants=[{drive:'awd'},{powerTo:'160'},{hideSanctioned:'1'},{drive:'awd',powerTo:'160'},
  {drive:'awd',hideSanctioned:'1'},{powerTo:'160',hideSanctioned:'1'},{drive:'awd',powerTo:'160',hideSanctioned:'1'}];
 for(const extra of variants){const p={market:'japan',...extra};await cache.schedule(p,epoch,{revision:1},ip,ajesCatalogQuery(p));}
 assert.equal(calls,2);
 for(let i=0;i<100;i++)await cache.schedule({...triple,city:'Город '+i},epoch,{revision:1},ip,ajesCatalogQuery(triple));
 assert.equal(calls,2);await c.to(91);
 for(const extra of variants){
  const p={market:'japan',...extra},expected=extra.powerTo?(extra.hideSanctioned?7:11):(extra.hideSanctioned?10:14);
  const current=cache.get(p,epoch,ajesCatalogQuery(p));assert.equal(current?.total,expected,JSON.stringify(extra));
  assert.ok(c.now()-Date.parse(current!.observedAt)<30*minute);
 }
 assert.equal(maxActive,1);assert.equal(calls,14);assert.equal(c.timers(),1);
});

test('two failed renewals stop, do not extend a source date, and an ordinary later visit may recover',async()=>{
 const c=clock();let calls=0,fail=false;
 const cache=createNationalDriveObservation({normalize:ajesRequestedCountQuery,requestedHash:ajesRequestedCountQueryHash,
  now:c.now,renewal:c.renewal,source:()=>undefined,async observe(){calls++;if(fail)throw Error('unavailable');return result(c.now);}});
 await cache.schedule(base,epoch,{},ip);fail=true;
 await c.to(29);assert.equal(calls,3);assert.equal(cache.get(base,epoch)?.observedAt,new Date(start).toISOString());assert.equal(c.timers(),0);
 await c.to(90);assert.equal(cache.get(base,epoch),null);assert.equal(calls,3);
 fail=false;await cache.schedule(base,epoch,{},ip);assert.equal(calls,4);assert.equal(cache.get(base,epoch)?.observedAt,new Date(c.now()).toISOString());
 await c.to(105);assert.equal(calls,5);
});

test('epoch changes cancel an in-flight renewal and its late completion cannot rearm or publish',async()=>{
 const c=clock();let calls=0,finish!:(value:Observation)=>void;
 const cache=createNationalDriveObservation({normalize:ajesRequestedCountQuery,requestedHash:ajesRequestedCountQueryHash,
  now:c.now,renewal:c.renewal,source:()=>undefined,async observe(){calls++;if(calls===2)return new Promise<Observation>(resolve=>{finish=resolve;});return result(c.now);}});
 await cache.schedule(base,epoch,{},ip);c.fire(15);
 for(let i=0;i<8&&!finish;i++)await Promise.resolve();assert.ok(finish);
 const pending=c.renewal.settled();c.renewal.useEpoch(other);finish(result(c.now));await pending;
 assert.equal(c.timers(),0);assert.equal(cache.get(base,other),null);
 await c.to(90);assert.equal(calls,2);assert.equal(cache.get(base,epoch),null);
 await cache.schedule(base,other,{},ip);assert.equal(cache.get(base,other)?.total,14);assert.equal(calls,3);
});

test('filtered cache eviction cancels obsolete timers and the retained dispatcher stays serial',async()=>{
 const c=clock(),calls=new Map<string,number>();let active=0,maxActive=0;
 const cache=createFilteredDriveObservation({now:c.now,renewal:c.renewal,source:()=>undefined,
  async observe(_e,_s,_ip,_q,p){const key=String(p.make);calls.set(key,(calls.get(key)||0)+1);active++;maxActive=Math.max(maxActive,active);
   await Promise.resolve();active--;return {...result(c.now),bins};}});
 for(let i=0;i<12;i++){const p={...triple,make:'MAKE'+i};await cache.schedule(p,epoch,{},ip,ajesCatalogQuery(p));}
 await c.to(16);
 for(let i=0;i<12;i++)assert.equal(calls.get('MAKE'+i),i<4?1:2);
 assert.equal(maxActive,1);assert.equal(c.timers(),1);
});

test('visitor refusal removes only that retained automatic job and does not deny a different visitor',async()=>{
 const c=clock();let calls=0;
 const cache=createFilteredDriveObservation({now:c.now,renewal:c.renewal,source:()=>undefined,async observe(_e,_s,visitor){
  calls++;if(calls>1&&visitor===ip)throw new AjesUnavailable('visitor_restricted');return {...result(c.now),bins};}});
 await cache.schedule(triple,epoch,{},ip,ajesCatalogQuery(triple));await c.to(15);
 assert.equal(calls,2);assert.equal(c.timers(),0);
 await cache.schedule(triple,epoch,{},'192.0.2.45',ajesCatalogQuery(triple));assert.equal(calls,3);assert.equal(c.timers(),1);
});

test('a superseded alias refusal and an old getter cannot cancel the admitted alias renewal',async()=>{
 const c=clock(),selected={...triple,make:'TOYOTA'},first=ajesCatalogQuery(selected),second={...first,make:'HONDA'};
 let calls=0,rejectOld!:(error:Error)=>void;
 const cache=createFilteredDriveObservation({now:c.now,renewal:c.renewal,source:()=>undefined,async observe(_e,_s,_ip,q,_p,automatic){
  calls++;
  if(automatic&&q.make==='TOYOTA')return new Promise<any>((_resolve,reject)=>{rejectOld=reject;});
  return {...result(c.now),bins};
 }});
 await cache.schedule(selected,epoch,{},ip,first);c.fire(15);
 for(let i=0;i<8&&!rejectOld;i++)await Promise.resolve();assert.ok(rejectOld);
 const old=c.renewal.settled();await cache.schedule(selected,epoch,{},ip,second);
 assert.equal(cache.get(selected,epoch,first),null);assert.equal(cache.get(selected,epoch,second)?.total,7);
 rejectOld(new AjesUnavailable('visitor_restricted'));await old;
 assert.equal(c.timers(),1);await c.to(31);assert.equal(calls,4);
 assert.equal(cache.get(selected,epoch,second)?.observedAt,new Date(start+30*minute).toISOString());
});

test('unavailable retained capacity has a finite defer budget, cancellation defeats a queued callback, and reads never arm work',async()=>{
 const c=clock();let calls=0;
 c.renewal.remember('busy',epoch,new Date(start).toISOString(),async()=>{calls++;return 'deferred';});
 await c.to(90);assert.equal(calls,6);assert.equal(c.timers(),0);
 c.renewal.remember('cancelled',epoch,new Date(c.now()).toISOString(),async()=>{calls++;return 'attempted';});
 const queued=c.queued();assert.ok(queued);c.renewal.cancel('cancelled',epoch);queued();
 c.renewal.remember('microtask',epoch,new Date(c.now()).toISOString(),async()=>{calls++;return 'attempted';});
 c.fire(105);const pending=c.renewal.settled();c.renewal.cancel('microtask',epoch);await pending;
 await c.to(120);assert.equal(calls,6);
 const cache=createNationalDriveObservation({normalize:ajesRequestedCountQuery,requestedHash:ajesRequestedCountQueryHash,
  now:c.now,renewal:c.renewal,source:()=>undefined,async observe(){throw Error('read started work');}});
 for(let i=0;i<50;i++)assert.equal(cache.get(base,epoch),null);assert.equal(c.timers(),0);
});

test('the actual summary renewal uses fresh authority outside ambient editorial state and stops before supplier work on revision change',async()=>{
 const c=clock(),snapshot={editorial:{revision:'old',entries:{}},calculationIndex:{digest:'c'.repeat(64),models:{}}};
 const e=ajesPowerEvidenceEpoch({runtimeSha:'d'.repeat(40),editorialRevision:'old',calculationDigest:snapshot.calculationIndex.digest});
 let freshRevision='old',freshReads=0,passes=0,settings=0,sourceReads=0;
 const modules:Record<string,unknown>={
  'server-only':{},'node:crypto':{createHash},'./ajes-census':{ajesRequestedCountQuery,ajesRequestedCountQueryHash},
  '../data':{getJsonStorage:()=>{throw Error('unexpected durable storage in the authority fixture');}},
  './japan-awd-persistence':{createJapanAwdPersistence:()=>({national:{read:async()=>null,save:async()=>{}},filtered:{read:async()=>null,save:async()=>{}}})},
  './ajes-drive-dictionary':{AJES_DRIVE_DICTIONARY_VERSION:'fixture-drive'},
  './ajes-source-count':{AJES_SOURCE_COUNT_PREDICATE_VERSION:'fixture-source'},
  '../encyclopedia/shared-chassis-drive':{additionalChassisRisks:()=>[]},
  '../encyclopedia/shared-chassis-revision.json':{default:{sha256:'e'.repeat(64)}},
  './ajes-runtime':{ajesClient:{peekScalar:()=>null,readSavedSourceFields:async()=>['ID','FINISH','AUCTION_TYPE',...AJES_CENSUS_REQUIRED_FIELDS],
   readGroupedCount:async()=>{sourceReads++;return {};}}},
  './ajes-filtered-page':{ajesPowerEvidenceEpoch},'./ajes-public':{readAjesPublicEvidenceSnapshot:async()=>snapshot},
  './ajes-query':{ajesCatalogQuery,ajesQuery,AJES_CENSUS_REQUIRED_FIELDS},
  './japan-awd-engine':{collectAwdGroups:async(input:any)=>{passes++;await input.assertCurrent();await input.read({});await input.assertCurrent();return result(c.now);}},
  './japan-awd-filtered':{createFilteredDriveObservation:(d:any)=>createFilteredDriveObservation({...d,now:c.now})},
  './japan-awd-observation':{createNationalDriveObservation:(d:any)=>createNationalDriveObservation({...d,now:c.now})},
  './japan-awd-renewal':{createJapanAwdRenewal:()=>c.renewal},
  './editorial':{readCatalogEditorialFresh:async()=>{freshReads++;return {revision:freshRevision,entries:{}};}},
  '../encyclopedia/calculation-index':{readCalculationIndex:()=>snapshot.calculationIndex},
  './ajes-settings':{withAjesPageSettings:async(run:()=>Promise<unknown>)=>{settings++;return run();}},
 };
 const source=readFileSync(new URL('../apps/web/lib/catalog/japan-awd-summary.ts',import.meta.url),'utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports:any={},context=vm.createContext({exports,require:(name:string)=>{assert.ok(name in modules,name);return modules[name];},process:{env:{AVTOCENA_RELEASE_SHA:'d'.repeat(40)}}});
 new vm.Script(compiled).runInContext(context);
 await exports.scheduleJapanAwdSummary(base,e,snapshot,ip);assert.equal(passes,1);assert.equal(sourceReads,1);
 const initialFreshReads=freshReads;assert.ok(initialFreshReads>0);
 freshRevision='new';await c.to(90);
 assert.equal(settings,1);assert.equal(freshReads,initialFreshReads+1);assert.equal(passes,1);assert.equal(sourceReads,1);assert.equal(c.timers(),0);
 const changed=ajesPowerEvidenceEpoch({runtimeSha:'d'.repeat(40),editorialRevision:'new',calculationDigest:snapshot.calculationIndex.digest});
 assert.equal(c.renewal.current(e),false);assert.equal(c.renewal.current(changed),true);
 await exports.scheduleJapanAwdSummary(base,changed,{...snapshot,editorial:{revision:'new',entries:{}}},ip);
 assert.equal(passes,2);assert.equal(c.timers(),1);
 // An earlier request/onReady can arrive after B was admitted. Neither its
 // COUNT read nor its obsolete schedule may reset B or remove B's timer.
 assert.equal(exports.getJapanAwdSummary(base,e),null);assert.equal(c.renewal.current(changed),true);assert.equal(c.timers(),1);
 await exports.scheduleJapanAwdSummary(base,e,snapshot,ip);assert.equal(c.renewal.current(changed),true);assert.equal(c.timers(),1);
 await c.to(120);assert.equal(passes,4);assert.equal(sourceReads,4);assert.equal(c.timers(),1);
});
