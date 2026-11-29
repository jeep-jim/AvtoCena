import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {createHash,randomUUID} from 'node:crypto';
import {ajesCatalogQuery,ajesQuery} from '../apps/web/lib/catalog/ajes-query';
import {AjesUnavailable} from '../apps/web/lib/catalog/ajes-client';
import {buildJapanPowerCandidatePlan} from '../apps/web/lib/catalog/japan-source-selection';
import {japanLiteralSourceSelectionSql,japanBodyPartitionSql,JapanSourceSelectionTooLarge} from '../apps/web/lib/catalog/japan-source-selection-sql';
const require=createRequire(import.meta.url);
const now=Date.parse('2026-11-28T12:00:00Z');
const fact={modelId:'test',variantId:'one',revision:'one',year:2021,trims:['test'],constraints:{},
 values:{powerHp:150,bodyType:'suv'},sources:{powerHp:{kind:'manual'},bodyType:{kind:'manual'}}};
const snapshot={editorial:{revision:'one',entries:{}},calculationIndex:{version:1,digest:'a'.repeat(64),manifestDigest:'b'.repeat(64),createdAt:new Date(now).toISOString(),models:{'toyota:test':[fact]}}};

function directoryStorage(){
 const records=new Map<string,{value:any;etag:string}>(),reads:string[]=[],writes:any[]=[];
 let revision=0;
 const storage={records,reads,writes,readFailure:false,writeFailure:false,beforeWrite:null as null|(()=>void),beforeRead:null as null|(()=>Promise<void>),
  async readJsonWithMeta(key:string,fallback:any){
   reads.push(key);if(storage.readFailure)throw Error('offline storage unavailable');
   await storage.beforeRead?.();
   const saved=records.get(key);
   return saved?{found:true,value:structuredClone(saved.value),etag:saved.etag}:{found:false,value:fallback,etag:null};
  },
  async writeJson(key:string,value:any,condition?:{ifMatch?:string;ifNoneMatch?:string}){
   writes.push({key,value:structuredClone(value),condition:structuredClone(condition)});
   storage.beforeWrite?.();
   if(storage.writeFailure)throw Error('offline storage write unavailable');
   const prior=records.get(key);
   assert.ok(condition?.ifMatch||condition?.ifNoneMatch==='*','a cache write must be conditional');
   if(condition?.ifMatch&&prior?.etag!==condition.ifMatch||condition?.ifNoneMatch==='*'&&prior)throw Error('offline storage conflict');
   records.set(key,{value:structuredClone(value),etag:'"directory-'+ ++revision+'"'});
  },
  force(key:string,value:any){records.set(key,{value:structuredClone(value),etag:'"foreign-'+ ++revision+'"'});},
 };
 return storage;
}
const directoryHash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const settleDirectoryWrites=()=>new Promise(resolve=>setImmediate(resolve));

async function fixture(storage=directoryStorage()){
 const state={calls:[] as any[],savedReads:0,sourceFields:undefined as string[]|undefined,stale:false,
  partial:false,enabled:true,enabledChecks:0,pageObservedAt:{} as Record<number,string>,failOnPage:0,
  beforeReturn:null as null|(()=>Promise<void>),receiptTransform:null as null|((receipt:any)=>any),
  observedAt:new Date(now).toISOString(),models:[{make:'TOYOTA',model:'T E S T',total:100}],failure:null as Error|null};
 (globalThis as any).__selectionStorage=storage;(globalThis as any).__selectionState=state;
 (globalThis as any).__selectionClient={
  read:async(query:any)=>{state.calls.push(query);if(state.failure&&(!state.failOnPage||state.failOnPage===query.page))throw state.failure;
   assert.equal(query.aggregate,'models','selection planning reads names, never vehicle LISTs');
   const models=state.models.slice((query.page-1)*500,query.page*500);
   const observedAt=state.pageObservedAt[query.page]??state.observedAt;
   const sourceReceipt={version:1,requestId:randomUUID(),queryHash:createHash('sha256').update(ajesQuery(query,snapshot.calculationIndex as any).sql).digest('hex'),
    table:'stats',kind:'models',page:query.page,pageSize:500,startedAt:new Date(Date.now()).toISOString(),finishedAt:new Date(Date.now()).toISOString(),
    stage:'supplier',supplierAttempted:true,outcome:state.stale?'stale':state.partial?'partial':'fresh',observedAt};
   await state.beforeReturn?.();
   return {models,received:models.length,page:query.page,pageSize:500,stale:state.stale,partial:state.partial,
    observedAt,sourceReceipt:state.receiptTransform?state.receiptTransform(sourceReceipt):sourceReceipt};},
  readSavedSourceFields:async()=>{state.savedReads++;return state.sourceFields;},
 };
 const compiled=await build({entryPoints:['apps/web/lib/catalog/ajes-source-selection.ts'],bundle:true,platform:'node',format:'cjs',write:false,
  plugins:[{name:'offline-adapters',setup(b){
   b.onResolve({filter:/^\.\/ajes-client$/},()=>({path:process.cwd()+'/apps/web/lib/catalog/ajes-client.ts',external:true}));
   b.onResolve({filter:/^(server-only|next\/headers)$|^\.\/ajes-runtime$|^\.\.\/data$|^\.\/collection-controls$/},args=>({path:args.path,namespace:'fixture'}));
   b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path==='server-only'?'':args.path==='next/headers'
    ?"export const headers=async()=>({get:()=> '198.51.100.10'});"
    :args.path==='../data'?'const storage=globalThis.__selectionStorage;export const getJsonStorage=()=>storage;export const getDataRoot=()=>{throw Error("unexpected fixture filesystem read");};'
    :args.path==='./collection-controls'?'const state=globalThis.__selectionState;export const assertCollectionEnabled=async()=>{state.enabledChecks++;if(!state.enabled)throw Error("offline collection disabled");};'
    :'export const ajesClient=globalThis.__selectionClient;'}));
  }}]});
 const mod={exports:{} as any};new Function('require','module','exports',compiled.outputFiles[0].text)(require,mod,mod.exports);
 delete (globalThis as any).__selectionClient;delete (globalThis as any).__selectionStorage;delete (globalThis as any).__selectionState;
 return {state,read:mod.exports.readAjesSourceSelection,readDirectory:mod.exports.readAjesDirectorySourceSelection,api:mod.exports,storage};
}

test('source selection resolves the complete observed directory before compiling native literal candidates',async t=>{
 t.mock.method(Date,'now',()=>now);
 const {state,read,storage}=await fixture();
 state.models=[...Array.from({length:500},(_,i)=>({make:'TOYOTA',model:'OTHER '+i,total:1})),{make:'TOYOTA',model:'T E S T',total:100}];
 const query={table:'stats',powerTo:160,sort:'totalRubDesc',page:1,pageSize:24};
 const result=await read(query,{powerTo:'160'},snapshot);
 assert.equal(result.selectionIncomplete,false);assert.equal(result.sourceScopeComplete,true);
 await settleDirectoryWrites();
 assert.deepEqual(state.calls.map(row=>row.page),[1,2]);assert.equal(state.savedReads,0);
 assert.equal(storage.reads.length,1);assert.equal(storage.writes.length,1);assert.equal(result.diagnostic.reason,'directory_ready');
 assert.equal(result.query.sourceSelectionMode,'literal');assert.equal(result.query.sourceSelection.power.modelTokens,undefined);
 assert.deepEqual(result.query.sourceSelection.power.models,[{make:'TOYOTA',model:'T E S T',years:[2021]}]);
 const sql=ajesQuery({...result.query,sourcePhase:'k'}).sql;
 assert.doesNotMatch(sql,/\b(?:regexp|cast|replace|length|char_length|case)\b/i);
 assert.match(sql,/model_name like '%T E S T%'/);assert.match(sql,/year=2021/);assert.match(sql,/pw<=160/);assert.match(sql,/order by finish desc/);
 assert.equal(query.powerTo,160);assert.equal('sourceSelection' in query,false,'cached source query is never mutated');
 const again=await read(query,{powerTo:'160'},snapshot);
 assert.deepEqual(again.query,result.query);assert.equal(state.calls.length,2,'the complete directory is reused without repeating source metadata reads');
});

test('4425 annual cohorts with 55 observed models retain complete literal scope under the real query reserve',async t=>{
 t.mock.method(Date,'now',()=>now);
 const {state,read}=await fixture();
 const makes=['TOYOTA','HONDA','NISSAN','SUZUKI','MAZDA','SUBARU','MITSUBISHI','DAIHATSU'];
 const observed=Array.from({length:55},(_,i)=>({make:makes[i%makes.length],model:'MODEL '+String(i).padStart(2,'0')+' TOURING',
  years:Array.from({length:19},(_,j)=>2008+j).filter(year=>(year+i)%4!==0)}));
 const models:Record<string,any[]>={};
 for(const row of observed)models[row.make.toLowerCase()+':'+row.model.toLowerCase().replace(/ /g,'')]=row.years.map(year=>({...fact,year}));
 let cohorts=Object.values(models).reduce((total,rows)=>total+rows.length,0);
 for(let i=0;cohorts<4425;i++){
  const count=Math.min(19,4425-cohorts);models['absent:unobserved'+i]=Array.from({length:count},(_,j)=>({...fact,year:2008+j}));cohorts+=count;
 }
 const large={...snapshot,calculationIndex:{...snapshot.calculationIndex,models},editorial:{...snapshot.editorial,entries:{
  'ajes-stats-manual':{market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:'manual',status:'visible'},
 }}};
 assert.equal(buildJapanPowerCandidatePlan({powerTo:160,index:large.calculationIndex as any,editorial:large.editorial as any}).models.length,4425);
 state.models=[...observed.map(({make,model})=>({make,model,total:1})),{make:'HONDA',model:'STEP WGN',total:1},
  ...Array.from({length:194},(_,i)=>({make:'OTHER',model:'UNOBSERVED '+i,total:1}))];
 const result=await read({table:'stats',powerTo:160},{powerTo:'160'},large);
 assert.equal(result.selectionIncomplete,false);assert.equal(result.sourceScopeComplete,true);
 assert.equal(result.diagnostic.reason,'directory_ready');assert.equal(result.query.sourceSelectionMode,'literal');
 assert.equal(result.query.sourceSelection.power.models.length,55);assert.equal(result.query.sourceSelection.power.ownerModels.length,1);
 assert.deepEqual(result.query.sourceSelection.power.ids,['manual']);assert.deepEqual(state.calls.map(row=>row.page),[1]);
 const exact=japanLiteralSourceSelectionSql(result.query.sourceSelection,'k',30000);
 assert(new URLSearchParams({sql:exact}).toString().length-4>4010);
 const sql=ajesQuery({...result.query,sourcePhase:'k'}).sql;
 assert(new URLSearchParams({sql}).toString().length<=6000);
 assert.doesNotMatch(sql,/\b(?:regexp|cast|replace|length|char_length|case)\b/i);assert.doesNotMatch(sql,/1=1/);
});

test('a body selection without observed source schema leaves body filtering broad while retaining literal power exceptions',async t=>{
 t.mock.method(Date,'now',()=>now);
 const {state,read}=await fixture();
 const result=await read({table:'stats',powerTo:160,page:1,pageSize:24},{bodyType:'suv',powerTo:'160'},snapshot);
 assert.equal(result.sourceScopeComplete,false);
 assert.equal(result.query.sourceSelection.body,undefined);assert.equal(state.savedReads,1);
 assert.equal(result.query.sourceSelectionMode,'literal');assert.equal(state.calls.length,1);
 assert.equal(result.query.sourceBodyPriority,undefined);
 const sql=ajesQuery({...result.query,sourcePhase:'k'}).sql;
 assert.deepEqual(result.query.sourceSelection.power.models,[{make:'TOYOTA',model:'T E S T',years:[2021]}]);
 assert.match(sql,/year=2021/);assert.doesNotMatch(sql,/body_type|case when/);
 assert.match(sql,/order by auction_date desc, id asc limit 0,24$/);
});

test('an already observed body field opens the nonempty source body branch without a schema fetch',async t=>{
 t.mock.method(Date,'now',()=>now);
 const {state,read}=await fixture();state.sourceFields=['BODY_TYPE','PW'];
 const result=await read({table:'stats',page:1,pageSize:24},{bodyType:'suv'},snapshot);
 assert.equal(result.sourceScopeComplete,true);assert.equal(state.calls.length,1);assert.equal(state.savedReads,1);
 assert.equal(result.query.sourceSelectionMode,'literal');
 assert.match(ajesQuery(result.query).sql,/body_type is not null/);
});

test('cached source names are re-resolved against each supplied immutable evidence snapshot',async t=>{
 let clock=now;t.mock.method(Date,'now',()=>clock);
 const {state,read}=await fixture();state.observedAt=new Date(now-5*60000).toISOString();
 const query={table:'stats',powerTo:160,page:1,pageSize:24};
 const before=await read(query,{powerTo:'160'},snapshot);clock=now+60001;
 const changed={...snapshot,calculationIndex:{...snapshot.calculationIndex,digest:'c'.repeat(64),
  models:{'toyota:test':[{...fact,values:{...fact.values,powerHp:180}}]}}};
 const after=await read(query,{powerTo:'160'},changed);
 assert.notDeepEqual(after.query.sourceSelection,before.query.sourceSelection);
 assert.deepEqual(after.query.sourceSelection.power.models,[]);assert.equal(after.query.sourceSelection.power.modelTokens,undefined);
 assert.equal(state.calls.length,1,'reusing source names does not freeze older local power evidence');
});

test('a stale first names page cannot authorize a complete literal selection',async t=>{
 t.mock.method(Date,'now',()=>now);
 const {state,read}=await fixture();state.stale=true;
 const query={table:'stats',powerTo:160,page:1,pageSize:24};
 const result=await read(query,{powerTo:'160'},snapshot);
 assert.equal(result.selectionIncomplete,true);assert.equal(result.sourceScopeComplete,false);
 assert.equal(result.query,query);assert.equal(result.query.sourceSelection,undefined);
 assert.equal(state.calls.length,1);assert.equal(state.savedReads,0);
});

test('directory age and refusal cannot change candidate identity or manufacture card freshness',async t=>{
 let clock=now;t.mock.method(Date,'now',()=>clock);
 const {state,read}=await fixture();
 const query={table:'stats',powerTo:160,page:1,pageSize:24};
 const fresh=await read(query,{powerTo:'160'},snapshot);
 clock+=31*60000;state.stale=true;state.models=[];state.failure=Error('detail_cache_queue_timeout');
 const retained=await read(query,{powerTo:'160'},snapshot);
 assert.deepEqual(retained.query,fresh.query,'a metadata outage cannot silently change the K/U cursor selection');
 assert.equal(retained.selectionIncomplete,true);assert.equal(retained.sourceScopeComplete,false);
 clock=now+7*86400000;
 const expired=await read(query,{powerTo:'160'},snapshot);
 assert.equal(expired.query,query);assert.equal(expired.selectionIncomplete,true);assert.equal(expired.sourceScopeComplete,false);
 assert.equal(state.calls.length,3);
 assert.equal('observedAt' in expired,false,'metadata recovery never manufactures a vehicle observation');
});

test('an unrepresentable complete ID set stays an explicitly incomplete ordinary query',async t=>{
 t.mock.method(Date,'now',()=>now);
 const {state,read}=await fixture(),query={table:'stats',powerTo:160,page:1,pageSize:24};
 const entries=Object.fromEntries(Array.from({length:500},(_,i)=>{const id='manual-'+String(i).padStart(4,'0')+'-'.repeat(50);
  return ['ajes-stats-'+id,{market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:id,status:'visible',specifications:{powerHp:150}}];}));
 const result=await read(query,{powerTo:160},{...snapshot,editorial:{revision:'large',entries}});
 assert.equal(result.query,query);assert.equal(result.selectionIncomplete,true);assert.equal(result.sourceScopeComplete,false);
 assert.equal(state.calls.length,1,'the complete directory does not authorize dropping any oversized editorial ID set');
 assert.equal(state.calls[0].aggregate,'models');assert.equal(result.diagnostic.reason,'plan_unresolved','size refusal must retain the bounded ordinary query');
});

test('unfiltered Japan leaves source requests and metadata work unchanged',async()=>{
 const {state,read}=await fixture();const query={table:'stats',page:1,pageSize:24};
 const result=await read(query,{},snapshot);
 assert.equal(result.query,query);assert.equal(state.calls.length,0);assert.equal(state.savedReads,0);
});

test('the literal mode uses one native candidate WHERE for LIST continuation and scalar COUNT',async t=>{
 t.mock.method(Date,'now',()=>now);
 const f=await fixture(),query={table:'stats',powerTo:160,sort:'totalRubDesc',page:1,pageSize:24};
 const evidence={...snapshot,editorial:{revision:'literal-manual',entries:{'ajes-stats-manual':{
  market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:'manual',status:'visible',specifications:{powerHp:150},
 }}}};
 const result=await f.read(query,{powerTo:'160'},evidence);
 assert.equal(result.query.sourceSelectionMode,'literal');
 const list=ajesQuery({...result.query,sourcePhase:'k'}).sql;
 const next=ajesQuery({...result.query,sourcePhase:'k',page:2}).sql;
 const count=ajesQuery({...result.query,sourcePhase:'k',aggregate:'count'}).sql;
 const where=(sql:string)=>sql.split(' where ')[1].split(' order by ')[0];
 assert.equal(where(list),where(next));assert.equal(where(list),where(count));
 assert.match(list,/id in \('manual'\)/);assert.match(list,/model_name like '%T E S T%'/);
 for(const sql of [list,next,count])assert.doesNotMatch(sql,/\b(?:cast|regexp|replace|length|char_length|case)\b/i);
 assert.match(next,/limit 24,24$/);assert.match(count,/^select count\(\*\) from stats where /);
 assert.equal(f.state.calls.length,1,'native SQL generation itself performs no extra source reads');
});

test('literal mode is internal, requires its descriptor and rejects normalized token descriptors',()=>{
 const power={to:160,models:[],ids:[],ownerModels:[]};
 for(const input of [
  {table:'stats',sourceSelectionMode:'literal'},
  {table:'stats',sourceSelectionMode:'other',sourceSelection:{version:1,power},sourcePhase:'k'},
  {table:'stats',sourceSelectionMode:'literal',sourceSelection:{version:1,power:{...power,modelTokens:[]}},sourcePhase:'k'},
 ])assert.throws(()=>ajesQuery(input),/ajes_invalid_query/);
 const publicQuery=ajesCatalogQuery({market:'japan',sourceSelectionMode:'literal',sourceSelection:{version:1,power}});
 assert.equal('sourceSelectionMode' in publicQuery,false);assert.equal('sourceSelection' in publicQuery,false);
});

test('body-only selection without observed schema preserves ordinary SQL without narrowing or claiming source completeness',async t=>{
 t.mock.method(Date,'now',()=>now);
 const bodyOnly=await fixture(),query={table:'stats',page:1,pageSize:24};
 const broad=await bodyOnly.read(query,{bodyType:'suv'},snapshot);
 assert.equal(broad.sourceScopeComplete,false);assert.equal(broad.selectionIncomplete,false);
 assert.equal(broad.query,query);assert.equal(broad.query.sourceBodyPriority,undefined);
 assert.equal(broad.query.sourceSelection,undefined);assert.doesNotMatch(ajesQuery(broad.query).sql,/body_type/);
 assert.equal(ajesQuery(broad.query).sql,ajesQuery(query).sql);
 assert.match(ajesQuery(broad.query).sql,/order by auction_date desc, id asc limit 0,24$/);
 assert.equal(ajesQuery({...broad.query,aggregate:'count'}).sql,ajesQuery({...query,aggregate:'count'}).sql);
 assert.equal('sourceBodyPriority' in query,false);
 assert.equal(bodyOnly.state.calls.length,1);assert.equal(bodyOnly.state.savedReads,1);
 for(const sort of ['updatedAt','totalRub','totalRubDesc','auctionDateAsc','auctionDateDesc','year','yearAsc','mileage','mileageDesc']){
  const explicit={...query,sort},result=await bodyOnly.read(explicit,{bodyType:'suv'},snapshot);
  assert.equal(result.query,explicit,'explicit sorting keeps its existing broad query');
 }
});

test('unsupported relevant raw names cannot create a false empty scope',async t=>{
 t.mock.method(Date,'now',()=>now);
 const query={table:'stats',page:1,pageSize:24};
 const unsupported=await fixture();unsupported.state.models=[{make:'TOYOTA',model:'T&amp;#69;ST',total:1}];
 const powered={...query,powerTo:160};
 const unresolved=await unsupported.read(powered,{powerTo:'160'},snapshot);
 assert.equal(unresolved.query,powered);assert.equal(unresolved.selectionIncomplete,true);
 assert.equal(unresolved.sourceScopeComplete,false);assert.equal(unresolved.diagnostic.reason,'plan_unresolved');
});

test('default SUV partitions preserve ordinary base membership while explicit sorts and public counts stay unchanged',async t=>{
 t.mock.method(Date,'now',()=>now);
 const {read}=await fixture(),query={table:'stats',powerTo:160,page:1,pageSize:24};
 const edited={...snapshot,editorial:{...snapshot.editorial,entries:{
  'ajes-stats-manual':{market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:'manual',status:'visible',specifications:{bodyType:'suv'}},
 }}};
 for(const sort of [undefined,'updatedAt','totalRub','totalRubDesc','auctionDateAsc','auctionDateDesc','year','yearAsc','mileage','mileageDesc']){
  const requested={...query,...(sort?{sort}:{})};
  const independentCount=ajesQuery({...requested,aggregate:'count'}).sql;
  const plain=await read(requested,{powerTo:160},edited),body=await read(requested,{powerTo:160,bodyType:'suv'},edited);
  const {sourceBodyPartition,...unchanged}=body.query;
  assert.deepEqual(unchanged,plain.query,'the partition never recompiles or discards a base power candidate');
  assert.equal(Boolean(sourceBodyPartition),sort===undefined||sort==='updatedAt');
  assert.equal(body.query.sourceBodyPriority,undefined);assert.equal(body.sourceScopeComplete,false);assert.equal(body.selectionIncomplete,false);
  for(const phase of ['k','u'] as const)for(const bounds of [{page:1,pageSize:24},{page:1000000,pageSize:48}]){
   const baseline={...plain.query,...bounds,sourcePhase:phase};
   for(const lane of sourceBodyPartition?['p','t'] as const:[undefined]){
    const selected={...body.query,...bounds,sourcePhase:phase,...(lane?{sourceBodyPartitionLane:lane}:{})};
    const sql=ajesQuery(selected).sql,base=ajesQuery(baseline).sql;
    const where=(value:string)=>value.split(' where ')[1].split(' order by ')[0];
    assert.equal(where(sql),where(base)+(lane?' and '+japanBodyPartitionSql(sourceBodyPartition,lane):''));
    assert.equal(sql.split(' order by ')[1],base.split(' order by ')[1]);assert.doesNotMatch(sql,/case when/);
    for(const countIdentity of [undefined,true]){
     const count=ajesQuery({...selected,aggregate:'count',...(countIdentity?{countIdentity}:{})}).sql;
     assert.equal(where(count),where(sql),'empty-page and identity COUNT inherit exactly the selected lane');
     assert(new URLSearchParams({sql:count}).toString().length<=6000);
    }
    assert(new URLSearchParams({sql}).toString().length<=6000);
   }
  }
  assert.equal(ajesQuery({...requested,aggregate:'count'}).sql,independentCount,'selection planning does not mutate the independent count input');
 }
 const parsed=ajesCatalogQuery({market:'japan',sourceBodyPriority:{version:1,models:['T E S T'],ids:['manual']},
  sourceBodyPartition:{version:1,registryDigest:'b'.repeat(64),chassisCodes:['GACHZ']},sourceBodyPartitionLane:'t'});
 assert.equal('sourceBodyPriority' in parsed,false);
 assert.equal('sourceBodyPartition' in parsed,false);assert.equal('sourceBodyPartitionLane' in parsed,false);
});

test('a large known body subset cannot consume the working power query budget or manufacture an outage',async t=>{
 t.mock.method(Date,'now',()=>now);
 const {state,read}=await fixture();
 state.models=Array.from({length:80},(_,i)=>({make:'TOYOTA',model:'COMPLETE MODEL '+String(i).padStart(3,'0')+' LONG ORIGINAL SUPPLIER SPELLING TOURING',total:1}));
 const models=Object.fromEntries(state.models.map(row=>['toyota:'+row.model.toLowerCase().replace(/ /g,''),
  [{...fact,values:{...fact.values,powerHp:220}}]]));
 const large={...snapshot,calculationIndex:{...snapshot.calculationIndex,models}},query={table:'stats',powerTo:160};
 const plain=await read(query,{powerTo:160},large),body=await read(query,{powerTo:160,bodyType:'suv'},large);
 assert(plain.query.sourceSelection,'the original power membership fits');
 const {sourceBodyPartition,...unchanged}=body.query;
 assert.deepEqual(unchanged,plain.query,'body references cannot drop or recompile the working power descriptor');
 assert.equal(sourceBodyPartition.chassisCodes.length,17,'only the reviewed type forms are priorities, not the large annual subset');
 assert.equal(body.query.sourceBodyPriority,undefined);assert.equal(body.selectionIncomplete,false);
 assert.equal(body.sourceScopeComplete,false);assert.equal(body.diagnostic.reason,'directory_ready');
 assert.equal(state.calls.length,1,'body filtering does not retry the source directory or issue a LIST');
 const empty=await read({table:'stats'},{bodyType:'suv'},{...snapshot,calculationIndex:{...snapshot.calculationIndex,models:{}}});
 assert.equal(empty.query.sourceBodyPriority,undefined,'an empty known subset cannot manufacture a useful priority');
 assert.equal(empty.sourceScopeComplete,false);
});

test('a partition budget overflow falls back as one whole stream without changing any base power predicate',async t=>{
 t.mock.method(Date,'now',()=>now);
 const {read}=await fixture(),query={table:'stats',powerTo:160};
 const template=await read(query,{powerTo:160,bodyType:'suv'},snapshot);
 assert(template.query.sourceBodyPartition);
 let oversized:typeof query&{resolvedModels:{exact:string[];families:string[]}}|undefined;
 for(let count=1;count<=64&&!oversized;count++){
  const resolvedModels={exact:['T E S T',...Array.from({length:count},(_,i)=>'MODEL '+String(i).padStart(2,'0')+' '+ 'X'.repeat(65))],families:[]};
  const base={...template.query,resolvedModels};delete base.sourceBodyPartition;
  try{
   for(const sourcePhase of ['k','u'] as const)ajesQuery({...base,sourcePhase});
   let rejected=false;
   for(const sourcePhase of ['k','u'] as const)try{ajesQuery({...base,sourcePhase,sourceBodyPartition:template.query.sourceBodyPartition});}
    catch(error){assert(error instanceof JapanSourceSelectionTooLarge);rejected=true;}
   if(rejected)oversized={...query,resolvedModels};
  }catch(error){if(!(error instanceof JapanSourceSelectionTooLarge))throw error;}
 }
 assert(oversized,'the finite fixture must reach a valid base query with insufficient space for both lanes');
 const plain=await read(oversized,{powerTo:160},snapshot),body=await read(oversized,{powerTo:160,bodyType:'suv'},snapshot);
 assert(plain.query.sourceSelection);assert.deepEqual(body.query,plain.query);
 assert.equal(body.query.sourceBodyPartition,undefined);assert.equal(body.selectionIncomplete,false);
 assert.equal(body.sourceScopeComplete,false);
 for(const sourcePhase of ['k','u'] as const)assert.equal(ajesQuery({...body.query,sourcePhase}).sql,ajesQuery({...plain.query,sourcePhase}).sql);
});

test('private body partitions reject unproved descriptors, SQL characters and incompatible source operations',()=>{
 const descriptor={version:1 as const,registryDigest:'b'.repeat(64),chassisCodes:['GACHZ','ABA-GACHZ']};
 const input={table:'stats',powerTo:160,sourceSelectionMode:'literal',sourceSelection:{version:1,power:{to:160,models:[],ids:[],ownerModels:[]}},
  sourceBodyPartition:descriptor,sourceBodyPartitionLane:'p'};
 for(const sourceBodyPartition of [null,{...descriptor,version:2},{...descriptor,registryDigest:'invalid'},
  {...descriptor,chassisCodes:[]},{...descriptor,chassisCodes:["GACHZ' OR 1=1"]},{...descriptor,chassisCodes:[' GACHZ']},
  {...descriptor,privateSql:'kuzov is not null'}])assert.throws(()=>ajesQuery({...input,sourceBodyPartition}),/ajes_invalid_query/);
 for(const patch of [{sourceBodyPartitionLane:'other'},{sourceSelection:undefined},{sourceSelection:{version:1}},
  {table:'main'},{aggregate:'models'},{sourceModelCandidates:true},{sort:'totalRub'},{sort:'auctionDateDesc'},
  {sourceBodyPriority:{version:1,models:['Q2'],ids:[]}}])assert.throws(()=>ajesQuery({...input,...patch}),/ajes_invalid_query/);
 assert.throws(()=>ajesQuery({table:'stats',sourceBodyPartitionLane:'p'}),/ajes_invalid_query/);
});

test('a large local index resolves only actual source spellings and reuses the exact completed directory after restart',async t=>{
 t.mock.method(Date,'now',()=>now);
 const alphabet='abcdefghijklmnopqrstuvwxyz0123456789',models:Record<string,any[]>={...snapshot.calculationIndex.models};let number=0;
 for(const a of alphabet)for(const b of alphabet){
  const seed=(a.charCodeAt(0)*911+b.charCodeAt(0)*719)>>>0;
  if((Math.imul(seed^seed>>>4,2654435761)>>>0)%3)models['toyota:'+a+b+'cohort'+number++]=[fact];
 }
 const crowded={...snapshot,calculationIndex:{...snapshot.calculationIndex,models,digest:'c'.repeat(64)}};
 const query={table:'stats' as const,powerTo:160,page:1,pageSize:24},params={powerTo:160,bodyType:'suv'};
 const storage=directoryStorage(),first=await fixture(storage);first.state.sourceFields=['BODY_TYPE'];
 const selected=await first.read(query,params,crowded);await settleDirectoryWrites();
 assert.equal(first.state.calls.length,1);assert.equal(first.state.calls[0].sourceModelCandidates,true);
 assert.equal(selected.selectionIncomplete,false);assert.equal(selected.sourceScopeComplete,true);
 assert.equal(selected.diagnostic.reason,'directory_ready');assert.equal(selected.query.sourceSelectionMode,'literal');
 assert.equal(selected.query.sourceSelection.power.modelTokens,undefined);
 assert.deepEqual(selected.query.sourceSelection.power.models,[{make:'TOYOTA',model:'T E S T',years:[2021]}]);
 assert.doesNotMatch(ajesQuery({...selected.query,sourcePhase:'k'}).sql,/\(1=1\)/);
 assert.equal(storage.writes.length,1);const saved=structuredClone([...storage.records.values()][0]);
 const restarted=await fixture(storage);restarted.state.sourceFields=['BODY_TYPE'];restarted.state.failure=new AjesUnavailable('request_timeout');
 const reused=await restarted.read(query,params,crowded);await settleDirectoryWrites();
 assert.deepEqual(reused.query,selected.query);assert.equal(restarted.state.calls.length,0);
 assert.equal(reused.diagnostic.reason,'completed_cache_fresh');assert.equal(storage.writes.length,1);
 assert.deepEqual([...storage.records.values()][0],saved,'directory reuse cannot renew the original observation');
});

test('invalid or unresolved local input cannot authorize a false-complete directory selection',async t=>{
 t.mock.method(Date,'now',()=>now);
 const f=await fixture(),query={table:'stats',powerTo:160,page:1,pageSize:24};
 const invalid={...snapshot,calculationIndex:{...snapshot.calculationIndex,models:{'toyota:TEST':[fact]}}};
 const unresolved=await f.read(query,{powerTo:160},invalid);
 assert.equal(unresolved.query,query);assert.equal(unresolved.selectionIncomplete,true);assert.equal(unresolved.sourceScopeComplete,false);
 await assert.rejects(f.read({...query,yearFrom:2025,yearTo:2010},{powerTo:160},snapshot),/ajes_invalid_query/);
 assert.deepEqual(f.state.calls,[]);assert.deepEqual(f.storage.reads,[]);assert.deepEqual(f.storage.writes,[]);
});

test('invalid late query fields cannot spend metadata work even when the editorial literal set is oversized',async t=>{
 t.mock.method(Date,'now',()=>now);
 const entries=Object.fromEntries(Array.from({length:500},(_,i)=>{const id='manual-'+String(i).padStart(4,'0')+'-'.repeat(50);
  return ['ajes-stats-'+id,{market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:id,status:'visible',specifications:{powerHp:150}}];}));
 const oversized={...snapshot,calculationIndex:null,editorial:{revision:'large-valid-ids',entries}};
 const query={table:'stats' as const,powerTo:160,page:1,pageSize:24};
 const power=buildJapanPowerCandidatePlan({powerTo:160,index:null,editorial:oversized.editorial as any});
 const literal={version:1 as const,power:{to:160,models:[],ownerModels:[],ids:power.ids}};
 assert.throws(()=>japanLiteralSourceSelectionSql(literal,'k'),JapanSourceSelectionTooLarge);
 for(const patch of [{sort:'INVALID_SORT'},{countIdentity:true},{countIdentity:false},{censusFields:['ID']}])await t.test(JSON.stringify(patch),async()=>{
  const f=await fixture();let failure:unknown;
  try{await f.read({...query,...patch},{powerTo:160,bodyType:'suv'},oversized);}catch(error){failure=error;}
  await settleDirectoryWrites();
  assert.equal(f.state.calls.length,0,'invalid input must fail before any private MODELS request');
  assert.deepEqual(f.storage.reads,[],'invalid input must not inspect the durable directory cache');
  assert.deepEqual(f.storage.writes,[]);assert.equal(f.state.savedReads,0,'validation also precedes saved source-field lookup');
  assert(failure instanceof Error);assert.match(failure.message,/ajes_invalid_query/);
 });
});

test('a complete names observation survives a process restart and preserves the final directory page without an AJ read',async t=>{
 t.mock.method(Date,'now',()=>now);
 const storage=directoryStorage(),first=await fixture(storage);
 first.state.models=[...Array.from({length:500},(_,i)=>({make:'TOYOTA',model:'OTHER '+i,total:1})),
  {make:'TOYOTA',model:'T E S T',total:100}];
 first.state.pageObservedAt={1:new Date(now-10*60000).toISOString(),2:new Date(now-5*60000).toISOString()};
 const query={table:'stats',powerTo:160,sort:'totalRubDesc',page:1,pageSize:24};
 const selected=await first.readDirectory(query,{powerTo:'160'},snapshot);
 await settleDirectoryWrites();
 assert.deepEqual(first.state.calls.map(row=>row.page),[1,2]);
 assert.equal(storage.writes.length,1);assert.deepEqual(storage.writes[0].condition,{ifNoneMatch:'*'});
 const sql=ajesQuery(first.state.calls[0],snapshot.calculationIndex).sql;
 const location=first.api.ajesCompletedModelDirectoryLocation(sql),saved=storage.records.get(location.key)!.value;
 assert.equal(saved.models.length,501);assert.deepEqual(saved.pages.map((page:any)=>page.received),[500,1]);
 assert.deepEqual(saved.pages.map((page:any)=>page.queryHash),first.state.calls.map(query=>createHash('sha256').update(ajesQuery(query,snapshot.calculationIndex as any).sql).digest('hex')));
 assert.equal(saved.observedAt,first.state.pageObservedAt[1]);
 assert.equal(saved.queryHash,location.hash);
 assert.equal('sourceModelCandidates' in selected.query,false,'the private metadata flag never enters the vehicle LIST query');
 assert.match(ajesQuery({...selected.query,sourcePhase:'k'}).sql,/model_name like '%T E S T%'/);
 const restarted=await fixture(storage);restarted.state.failure=new AjesUnavailable('request_timeout');
 const restored=await restarted.readDirectory(query,{powerTo:'160'},snapshot);
 assert.deepEqual(restored.query,selected.query);assert.equal(restored.selectionIncomplete,false);
 assert.equal(restored.sourceScopeComplete,true);assert.equal(restarted.state.calls.length,0);
 assert.equal(restored.diagnostic.reason,'completed_cache_fresh');
 assert.equal(storage.records.get(location.key)!.value.observedAt,saved.observedAt);
 assert.equal(storage.writes.length,1,'loading a saved observation must not refresh its date or rewrite it');
});

test('a restarted reader refreshes an aged complete directory and retains its original date only as incomplete recovery',async t=>{
 let clock=now;t.mock.method(Date,'now',()=>clock);
 const storage=directoryStorage(),first=await fixture(storage),query={table:'stats',powerTo:160,page:1,pageSize:24};
 const selected=await first.readDirectory(query,{powerTo:'160'},snapshot);await settleDirectoryWrites();
 const [key,saved]=[...storage.records][0];assert(saved);
 clock+=31*60000;
 const restarted=await fixture(storage);restarted.state.failure=new AjesUnavailable('request_timeout');
 const retained=await restarted.readDirectory(query,{powerTo:'160'},snapshot);
 assert.equal(restarted.state.calls.length,1,'an aged directory is not a fresh cache hit');
 assert.deepEqual(retained.query,selected.query);assert.equal(retained.selectionIncomplete,true);
 assert.equal(retained.sourceScopeComplete,false);assert.equal(retained.diagnostic.reason,'retained_directory_stale');
 assert.deepEqual(storage.records.get(key),saved);assert.equal(storage.writes.length,1);
 clock=now+7*86400000;
 const expired=await fixture(storage);expired.state.failure=new AjesUnavailable('request_timeout');
 const unavailable=await expired.readDirectory(query,{powerTo:'160'},snapshot);
 assert.equal(unavailable.query,query);assert.equal(unavailable.selectionIncomplete,true);
 assert.equal(unavailable.sourceScopeComplete,false);assert.equal(expired.state.calls.length,1);
 assert.deepEqual(storage.records.get(key),saved,'expiry must not invent a later source date');
});

test('a stale or partial 500-name page and an interrupted directory cannot become a durable completion',async t=>{
 t.mock.method(Date,'now',()=>now);
 for(const mode of ['stale','partial','interrupted']){
  const storage=directoryStorage(),f=await fixture(storage);
  f.state.models=Array.from({length:500},(_,i)=>({make:'TOYOTA',model:'OTHER '+i,total:1}));
  if(mode==='stale')f.state.stale=true;
  if(mode==='partial')f.state.partial=true;
  if(mode==='interrupted'){f.state.failOnPage=2;f.state.failure=new AjesUnavailable('request_timeout');}
  const query={table:'stats',powerTo:160,page:1,pageSize:24};
  const result=await f.readDirectory(query,{powerTo:'160'},snapshot);await settleDirectoryWrites();
  assert.equal(result.query,query,mode);assert.equal(result.selectionIncomplete,true,mode);
  assert.equal(result.sourceScopeComplete,false,mode);assert.equal(storage.records.size,0,mode);
  assert.equal(storage.writes.length,0,mode);
  assert.deepEqual(f.state.calls.map(row=>row.page),mode==='interrupted'?[1,2]:[1],mode);
 }
});

test('an exact multiple of 500 names requires the real empty terminal page before durable completion',async t=>{
 t.mock.method(Date,'now',()=>now);
 const f=await fixture();f.state.models=Array.from({length:500},(_,i)=>({make:'TOYOTA',model:i===499?'T E S T':'OTHER '+i,total:1}));
 const result=await f.readDirectory({table:'stats',powerTo:160,page:1,pageSize:24},{powerTo:'160'},snapshot);
 await settleDirectoryWrites();assert.equal(result.selectionIncomplete,false);
 assert.deepEqual(f.state.calls.map(row=>row.page),[1,2]);
 const saved=f.storage.writes[0].value;
 assert.deepEqual(saved.pages.map((row:any)=>row.received),[500,0]);
 const sql=ajesQuery(f.state.calls[0],snapshot.calculationIndex).sql;
 assert.equal(f.api.readCheckedAjesCompletedModelDirectory(sql,{...saved,pages:saved.pages.slice(0,1)},now),null);
});

test('completed directory records bind policy, SQL, every original page and the entire names membership',async t=>{
 t.mock.method(Date,'now',()=>now);
 const f=await fixture(),sql=ajesQuery({table:'stats',aggregate:'models',sourceModelCandidates:true} as any,snapshot.calculationIndex).sql;
 const models=[{make:'TOYOTA',model:'T E S T',total:10},{make:'HONDA',model:'STEP WGN',total:5}];
 const observedAt=new Date(now-5*60000).toISOString();
 const proof={page:1,pageSize:500,received:models.length,observedAt,stale:false,partial:false,modelsSha256:directoryHash(models),queryHash:createHash('sha256').update(sql).digest('hex')};
 const saved=f.api.createAjesCompletedModelDirectory(sql,{models,observedAt,stale:false},[proof],now);
 assert(saved);assert.deepEqual(f.api.readCheckedAjesCompletedModelDirectory(sql,saved,now),saved);
 assert.equal(saved.queryHash,directoryHash([f.api.AJES_COMPLETED_MODEL_DIRECTORY_POLICY,sql]));
 const mutations:Array<[string,(value:any)=>void]>=[
  ['policy',v=>{v.policy='previous-policy';}],
  ['SQL hash',v=>{v.queryHash='f'.repeat(64);}],
  ['extra record field',v=>{v.partial=false;}],
  ['missing page',v=>{v.pages=[];}],
  ['page sequence',v=>{v.pages[0].page=2;}],
  ['page length',v=>{v.pages[0].received=1;}],
  ['page checksum',v=>{v.pages[0].modelsSha256='0'.repeat(64);}],
  ['page SQL hash',v=>{v.pages[0].queryHash='0'.repeat(64);}],
  ['extra page field',v=>{v.pages[0].pageSize=500;}],
  ['torn membership',v=>{v.models.pop();}],
  ['oldest date mismatch',v=>{v.observedAt=new Date(now-60000).toISOString();}],
  ['future',v=>{v.observedAt=v.pages[0].observedAt=new Date(now+1).toISOString();}],
  ['expired',v=>{v.observedAt=v.pages[0].observedAt=new Date(now-7*86400000).toISOString();}],
  ['duplicate identity with valid checksum',v=>{v.models[1]={...v.models[0]};v.pages[0].modelsSha256=directoryHash(v.models);}],
  ['invalid count with valid checksum',v=>{v.models[0].total=-1;v.pages[0].modelsSha256=directoryHash(v.models);}],
  ['blank name with valid checksum',v=>{v.models[0].model=' ';v.pages[0].modelsSha256=directoryHash(v.models);}],
  ['unrecognized model field with valid checksum',v=>{v.models[0].source='extra';v.pages[0].modelsSha256=directoryHash(v.models);}],
 ];
 for(const [name,mutate]of mutations)await t.test(name,()=>{
  const value=structuredClone(saved);mutate(value);
  assert.equal(f.api.readCheckedAjesCompletedModelDirectory(sql,value,now),null);
 });
 const changedSql=ajesQuery({table:'stats',aggregate:'models',yearFrom:2010,sourceModelCandidates:true} as any,snapshot.calculationIndex).sql;
 assert.notEqual(changedSql,sql);assert.equal(f.api.readCheckedAjesCompletedModelDirectory(changedSql,saved,now),null);
 for(const patch of [{stale:true},{partial:true},{pageSize:499}])
  assert.equal(f.api.createAjesCompletedModelDirectory(sql,{models,observedAt,stale:false},[{...proof,...patch}],now),null);
 assert.equal(f.api.createAjesCompletedModelDirectory(sql,{models,observedAt,stale:true},[proof],now),null);
 assert.equal(f.api.createAjesCompletedModelDirectory(sql,{models:[],observedAt,stale:false},
  [{...proof,received:0,modelsSha256:directoryHash([])}],now),null,'an empty first directory requires its independent COUNT proof and cannot enter this cache');
 const empty={...saved,models:[],pages:[{...saved.pages[0],received:0,modelsSha256:directoryHash([])}]};
 assert.equal(f.api.readCheckedAjesCompletedModelDirectory(sql,empty,now),null);
 const oversizedModels=[{make:'TOYOTA',model:'X'.repeat(256*1024),total:1}];
 assert.equal(f.api.createAjesCompletedModelDirectory(sql,{models:oversizedModels,observedAt,stale:false},
  [{...proof,received:1,modelsSha256:directoryHash(oversizedModels)}],now),null);
 const locations=Array.from({length:512},(_,i)=>f.api.ajesCompletedModelDirectoryLocation(sql+' '+i));
 assert.equal(new Set(locations.map(value=>value.key)).size,16);
 assert.equal(new Set(locations.map(value=>value.hash)).size,locations.length);
 assert(locations.every(value=>!value.key.includes(sql)));
});

test('a bad durable record is ignored after restart and cannot authorize a narrow selection during an outage',async t=>{
 t.mock.method(Date,'now',()=>now);
 const first=await fixture(),query={table:'stats',powerTo:160,page:1,pageSize:24};
 await first.readDirectory(query,{powerTo:'160'},snapshot);await settleDirectoryWrites();
 const [key,entry]=[...first.storage.records][0];assert(entry);
 const mutations:Array<[string,(value:any)=>void]>=[
  ['foreign query',v=>{v.queryHash='f'.repeat(64);}],
  ['foreign policy',v=>{v.policy='old';}],
  ['torn record',v=>{v.pages=[];}],
  ['future record',v=>{v.observedAt=v.pages[0].observedAt=new Date(now+1).toISOString();}],
  ['expired record',v=>{v.observedAt=v.pages[0].observedAt=new Date(now-7*86400000).toISOString();}],
 ];
 for(const [name,mutate]of mutations)await t.test(name,async()=>{
  const storage=directoryStorage(),value=structuredClone(entry.value);mutate(value);storage.force(key,value);
  const f=await fixture(storage);f.state.failure=new AjesUnavailable('request_timeout');
  const result=await f.readDirectory(query,{powerTo:'160'},snapshot);
  assert.equal(result.query,query);assert.equal(result.selectionIncomplete,true);assert.equal(result.sourceScopeComplete,false);
  assert.equal(f.state.calls.length,1);assert.equal(storage.writes.length,0);
  assert.deepEqual(storage.records.get(key)!.value,value);
 });
});

test('cache transport failure and a failed conditional write never replace live validity or authorize later recovery',async t=>{
 t.mock.method(Date,'now',()=>now);
 const query={table:'stats',powerTo:160,page:1,pageSize:24},storage=directoryStorage();
 storage.readFailure=true;storage.writeFailure=true;
 const live=await fixture(storage),selected=await live.readDirectory(query,{powerTo:'160'},snapshot);
 await settleDirectoryWrites();assert.equal(selected.selectionIncomplete,false);assert.equal(selected.sourceScopeComplete,true);
 assert.equal(live.state.calls.length,1);assert.equal(storage.writes.length,1);assert.equal(storage.records.size,0);
 const cold=await fixture(storage);cold.state.failure=new AjesUnavailable('request_timeout');
 const unavailable=await cold.readDirectory(query,{powerTo:'160'},snapshot);
 assert.equal(unavailable.query,query);assert.equal(unavailable.selectionIncomplete,true);
 assert.equal(unavailable.sourceScopeComplete,false);assert.equal(cold.state.calls.length,1);
 assert.equal(storage.writes.length,1,'a refusal must not persist invented metadata');
});

test('a racing storage writer is preserved without a retry while the valid source directory remains usable',async t=>{
 let clock=now;t.mock.method(Date,'now',()=>clock);
 const storage=directoryStorage(),query={table:'stats',powerTo:160,page:1,pageSize:24},first=await fixture(storage);
 await first.readDirectory(query,{powerTo:'160'},snapshot);await settleDirectoryWrites();
 const [key,entry]=[...storage.records][0];assert(entry);clock+=31*60000;
 const racing={...entry.value,observedAt:new Date(clock).toISOString(),pages:entry.value.pages.map((page:any)=>({...page,observedAt:new Date(clock).toISOString()}))};
 storage.beforeWrite=()=>{storage.beforeWrite=null;storage.force(key,racing);};
 const refreshed=await fixture(storage);refreshed.state.observedAt=new Date(clock).toISOString();
 const result=await refreshed.readDirectory(query,{powerTo:'160'},snapshot);await settleDirectoryWrites();
 assert.equal(result.selectionIncomplete,false);assert.equal(result.sourceScopeComplete,true);
 assert.equal(refreshed.state.calls.length,1);assert.equal(storage.writes.length,2,'exactly one refresh write was attempted');
 assert.deepEqual(storage.writes[1].condition,{ifMatch:entry.etag});
 assert.deepEqual(storage.records.get(key)!.value,racing);
});

test('a fresh durable directory does not bypass the Japan collection switch',async t=>{
 t.mock.method(Date,'now',()=>now);
 const storage=directoryStorage(),query={table:'stats',powerTo:160,page:1,pageSize:24},first=await fixture(storage);
 await first.readDirectory(query,{powerTo:'160'},snapshot);await settleDirectoryWrites();
 const restart=await fixture(storage);restart.state.enabled=false;
 await assert.rejects(restart.readDirectory(query,{powerTo:'160'},snapshot),/offline collection disabled/);
 assert.equal(restart.state.calls.length,0);assert.equal(storage.writes.length,1);
});

test('an unbound or inconsistent page receipt cannot authorize a selection or populate memory and durable directories',async t=>{
 t.mock.method(Date,'now',()=>now);
 const mutations:Array<[string,(receipt:any)=>any]>=[
  ['missing receipt',()=>undefined],
  ['different actual SQL',r=>({...r,queryHash:'f'.repeat(64)})],
  ['different page',r=>({...r,page:2})],
  ['different page size',r=>({...r,pageSize:24})],
  ['different aggregate',r=>({...r,kind:'list'})],
  ['different table',r=>({...r,table:'main'})],
  ['stale result',r=>({...r,outcome:'stale'})],
  ['different observation',r=>({...r,observedAt:new Date(now-1).toISOString()})],
 ];
 for(const [name,transform]of mutations)await t.test(name,async()=>{
  const storage=directoryStorage(),f=await fixture(storage),query={table:'stats',powerTo:160,page:1,pageSize:24};
  f.state.receiptTransform=transform;
  const live=await f.readDirectory(query,{powerTo:'160'},snapshot);await settleDirectoryWrites();
  assert.equal(live.query,query,'unverified source membership cannot authorize a narrowed selection');
  assert.equal(live.selectionIncomplete,true);assert.equal(live.sourceScopeComplete,false);
  assert.equal(storage.writes.length,0);assert.equal(storage.records.size,0);
  f.state.failure=new AjesUnavailable('request_timeout');
  const sameProcess=await f.readDirectory(query,{powerTo:'160'},snapshot);
  assert.equal(sameProcess.query,query);assert.equal(sameProcess.selectionIncomplete,true);
  assert.equal(sameProcess.sourceScopeComplete,false);assert.equal(f.state.calls.length,2,'the invalid receipt populated neither fresh nor retained memory');
  const restarted=await fixture(storage);restarted.state.failure=new AjesUnavailable('request_timeout');
  const failed=await restarted.readDirectory(query,{powerTo:'160'},snapshot);
  assert.equal(failed.query,query);assert.equal(failed.selectionIncomplete,true);
  assert.equal(failed.sourceScopeComplete,false);assert.equal(restarted.state.calls.length,1);
 });
});

test('disabling the collection during a pending durable read rejects the fresh cached selection',async t=>{
 t.mock.method(Date,'now',()=>now);
 const storage=directoryStorage(),query={table:'stats',powerTo:160,page:1,pageSize:24},first=await fixture(storage);
 await first.readDirectory(query,{powerTo:'160'},snapshot);await settleDirectoryWrites();
 let release!:()=>void,started!:()=>void;
 const held=new Promise<void>(resolve=>release=resolve),reading=new Promise<void>(resolve=>started=resolve);
 storage.beforeRead=async()=>{started();await held;};
 const restarted=await fixture(storage),pending=restarted.readDirectory(query,{powerTo:'160'},snapshot);
 try{
  await reading;restarted.state.enabled=false;release();
  await assert.rejects(pending,/offline collection disabled/);
  assert.equal(restarted.state.calls.length,0);assert.equal(storage.writes.length,1);
  assert.ok(restarted.state.enabledChecks>=2,'authorization is checked again after awaiting cached metadata');
 }finally{release();storage.beforeRead=null;await Promise.allSettled([pending]);}
});

test('disabling the collection before an in-flight fresh directory completes cannot return a selection',async t=>{
 t.mock.method(Date,'now',()=>now);
 const f=await fixture(),query={table:'stats',powerTo:160,page:1,pageSize:24};
 let release!:()=>void,started!:()=>void;
 const held=new Promise<void>(resolve=>release=resolve),reading=new Promise<void>(resolve=>started=resolve);
 f.state.beforeReturn=async()=>{started();await held;};
 const pending=f.readDirectory(query,{powerTo:'160'},snapshot);
 try{
  await reading;f.state.enabled=false;release();
  await assert.rejects(pending,/offline collection disabled/);
  assert.ok(f.state.enabledChecks>=2,'a pending source or memory-cache result cannot outlive collection authorization');
  await assert.rejects(f.readDirectory(query,{powerTo:'160'},snapshot),/offline collection disabled/);
  assert.equal(f.state.calls.length,1);
 }finally{release();await Promise.allSettled([pending]);}
});
