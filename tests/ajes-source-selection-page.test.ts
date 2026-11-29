import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {createHash,randomUUID} from 'node:crypto';
import {ajesQuery,ajesLot,AjesCursorRefreshRequired,type AjesQuery} from '../apps/web/lib/catalog/ajes-query';
import {applyAjesLotAdmission} from '../apps/web/lib/catalog/ajes-admission';
import {ajesResultFilter} from '../apps/web/lib/catalog/ajes-result-filter';
import {readPowerOrderedAjesPage,readFilteredAjesPage,ajesPowerEvidenceEpoch} from '../apps/web/lib/catalog/ajes-filtered-page';
import {buildJapanPowerCandidatePlan,resolveJapanSourceSelection,type AjesSourceSelection} from '../apps/web/lib/catalog/japan-source-selection';
import {JapanSourceSelectionTooLarge,type AjesSourceBodyPartitionLane} from '../apps/web/lib/catalog/japan-source-selection-sql';
import {createAjesClient} from '../apps/web/lib/catalog/ajes-client';
import {JAPAN_BODY_REFERENCE_REGISTRY} from '../apps/web/lib/catalog/japan-body-evidence';
import {buildJapanBodyCandidatePlan} from '../apps/web/lib/catalog/japan-body-selection';
import {japanUnknownPower,japanLocalPowerHp,japanSupplierPower} from '../apps/web/lib/catalog/japan-source-power';
import {safePublicPricing} from '../apps/web/lib/catalog/safe-public-pricing';
import {checksum,modelKey,type CalculationIndex,type CalculationFact} from '../apps/web/lib/encyclopedia/calculation-index';
import type {CatalogEditorialIndex} from '../apps/web/lib/catalog/editorial';
import {catalogBodyType} from '../apps/web/lib/catalog/pickup-body';

const observedAt='2026-11-28T17:00:00.000Z';
const raw=(id:string,patch:Record<string,unknown>={})=>({ID:id,YEAR:2023,AUCTION_TYPE:2,STATUS:'Sold',FINISH:950000,
 MARKA_NAME:'TOYOTA',MODEL_NAME:'SOURCE ONLY',AUCTION_DATE:'2026-11-28',PW:'150',TIME:'P',FUEL:'',
 ENG_V:2000,GRADE:'2.0 G',KUZOV:'',PRIV:'FF',KPP:'AT',BODY_TYPE:'',IMAGES:'',...patch});
type WireRow=ReturnType<typeof raw>;
function fact(make:string,model:string,powerHp:number,bodyType='suv'):CalculationFact {
 return {make,model,modelId:make+'/'+model,variantId:model+'-2.0-g',revision:'r1',year:2023,trims:['20g'],
  constraints:{engineCc:2000,fuel:'petrol',powerHp,bodyType},values:{engineCc:2000,fuel:'petrol',powerHp,bodyType},
  sources:{powerHp:{kind:'manufacturer',url:'https://example.com/offline-fixture'},bodyType:{kind:'manufacturer',url:'https://example.com/offline-fixture'}}};
}
function knowledge(facts:CalculationFact[]):CalculationIndex {
 const models:CalculationIndex['models']={};
 for(const value of facts)(models[modelKey(value.make,value.model)]||=[]).push(value);
 return {version:1,digest:checksum(models),manifestDigest:'offline-fixture',createdAt:observedAt,models};
}
const emptyEditorial:CatalogEditorialIndex={revision:'e1',entries:{}};
const require=createRequire(import.meta.url);

async function directorySourceSelection(clock:{now:number},models:Array<{make:string;model:string;total:number}>,
 wireRead:(query:AjesQuery)=>unknown,sourceFields:string[]|undefined=['BODY_TYPE','PW']){
 const calls:any[]=[];const state={wireRead,rate};
 (globalThis as any).__directorySelectionState=state;
 (globalThis as any).__directorySelectionClient={
  read:async(query:any)=>{
   calls.push(query);
   if(query.aggregate!=='models')return state.wireRead(query);
   const startedAt=new Date(clock.now).toISOString();clock.now+=4000;
   const page=Number(query.page),items=models.slice((page-1)*500,page*500);
   return {models:items,received:items.length,page,pageSize:500,stale:false,partial:false,observedAt,
    sourceReceipt:{version:1,requestId:randomUUID(),queryHash:createHash('sha256').update(ajesQuery(query).sql).digest('hex'),
     table:'stats',kind:'models',page,pageSize:500,startedAt,finishedAt:new Date(clock.now).toISOString(),
     stage:'supplier',supplierAttempted:true,outcome:'fresh',observedAt}};
  },
  readSavedSourceFields:async()=>sourceFields,
 };
 const compiled=await build({stdin:{contents:"export {readAjesSourceSelection} from './apps/web/lib/catalog/ajes-source-selection'; export {readAjesPublic,cappedAjesQuery} from './apps/web/lib/catalog/ajes-public';",resolveDir:process.cwd()},
  bundle:true,platform:'node',format:'cjs',write:false,plugins:[{name:'directory-selection-adapters',setup(b){
   b.onResolve({filter:/^(server-only|next\/headers)$|^\.\/ajes-runtime$|^\.\.\/data$|^\.\/collection-controls$|^\.\/rates$/},args=>({path:args.path,namespace:'fixture'}));
   b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path==='server-only'?'':args.path==='next/headers'
    ?"export const headers=async()=>({get:()=> '198.51.100.10'});"
    :args.path==='../data'?'export const getJsonStorage=()=>{throw Error("offline directory cache unavailable");};export const getDataRoot=()=>{throw Error("unexpected fixture filesystem read");};export const readDataJson=()=>{throw Error("unexpected snapshot read");};export const mutateDataJson=()=>{throw Error("unexpected snapshot write");};'
    :args.path==='./collection-controls'?'export class CollectionDisabledError extends Error{};export const assertCollectionEnabled=async()=>{};'
    :args.path==='./rates'?'const state=globalThis.__directorySelectionState;export const convertToRub=async value=>state.rate(value);'
    :'export const ajesClient=globalThis.__directorySelectionClient;'}));
  }}]});
 const mod={exports:{} as any};new Function('require','module','exports',compiled.outputFiles[0].text)(require,mod,mod.exports);
 delete (globalThis as any).__directorySelectionClient;delete (globalThis as any).__directorySelectionState;
 return {calls,read:mod.exports.readAjesSourceSelection,readPublic:mod.exports.readAjesPublic,cap:mod.exports.cappedAjesQuery};
}
const rate=(price:number)=>({currency:'JPY',sourcePrice:price,effectiveRate:.6,cbrRate:60,nominal:100,
 rateDate:'2026-11-28',rateSource:'cbr',sourcePriceRub:Math.round(price*.6)} as const);

/** Execute the actual native WHERE/ORDER/LIMIT; only numeric PW affinity is
 * adapted for SQLite. No normalized expression or regex substitute is allowed.
 * This finite fixture does not prove the external supplier's SQL behavior. */
function oracle(rows:WireRow[],index:CalculationIndex|null,editorial=emptyEditorial){
 const db=new DatabaseSync(':memory:');
 db.exec('create table stats(ID text,YEAR integer,AUCTION_TYPE integer,STATUS text,FINISH real,MARKA_NAME text collate nocase,MODEL_NAME text collate nocase,AUCTION_DATE text,PW text,TIME text,FUEL text,ENG_V integer,GRADE text,KUZOV text,PRIV text,KPP text,BODY_TYPE text,IMAGES text)');
 const columns=Object.keys(rows[0]??raw('schema')),insert=db.prepare(`insert into stats (${columns.join(',')}) values (${columns.map(()=>'?').join(',')})`);
 for(const row of rows)insert.run(...columns.map(key=>(row as any)[key]??null));
 const admit=(row:Record<string,unknown>)=>{
  const lot=ajesLot(row,'stats',false);if(!lot)return null;
  const admitted=applyAjesLotAdmission(lot,rate(Number(row.FINISH)),observedAt,{calculationIndex:index,editorial});
  return admitted?safePublicPricing(admitted):null;
 };
 const calls:Array<{page:number;phase?:string;lane?:AjesSourceBodyPartitionLane;mode?:string;rawIds:string[];sql:string}>=[];
 const execute=(sql:string)=>db.prepare(sql.replace(/\bpw\s*(>=|<=|>|<)\s*(\d+)/g,'cast(pw as real)$1$2')).all();
 return {calls,admit,close:()=>db.close(),sourceModels:[...new Map(rows.map(row=>[JSON.stringify([row.MARKA_NAME,row.MODEL_NAME]),{make:String(row.MARKA_NAME),model:String(row.MODEL_NAME),total:1}])).values()],
  execute,
  read(query:AjesQuery,rawLots=false){
   const sql=ajesQuery(query,index).sql;
   assert.doesNotMatch(sql.split(' order by ')[0],/\b(?:regexp|cast|replace|length|char_length|case)\b/i,'candidate membership must retain native literals');
   assert.doesNotMatch(sql.split(' order by ')[1]??'',/\b(?:regexp|cast|replace|length|char_length|case)\b/i,'active source reads retain the ordinary column order');
   const selected=execute(sql);calls.push({page:query.page||1,phase:query.sourcePhase,lane:query.sourceBodyPartitionLane,mode:query.sourceSelectionMode,rawIds:selected.map(row=>String(row.ID)),sql});
   const items:any[]=selected.map(row=>rawLots?ajesLot(row,'stats',false):admit(row)).filter(Boolean);
   return {items,received:selected.length,observedAt,stale:false,partial:false};
  }};
}

for(const body of [false,true])test(`cold ${body?'SUV + ':''}power selection resolves source names and fills native 24→48 before unknown rows`,async t=>{
 const clock={now:Date.parse(observedAt)};t.mock.method(Date,'now',()=>clock.now);
 const index=knowledge([fact('Toyota','LOCAL',150)]),snapshot={calculationIndex:index,editorial:emptyEditorial};
 const rows=[
  ...Array.from({length:240},(_,i)=>raw('expensive-'+i,{MODEL_NAME:'UNRELATED',PW:'400',BODY_TYPE:'SUV',FINISH:30_000_000-i})),
  ...Array.from({length:48},(_,i)=>raw('known-'+i,{MODEL_NAME:'L O C A L',PW:'400',FINISH:1_000_000-i})),
  ...Array.from({length:5},(_,i)=>raw('unknown-'+i,{MODEL_NAME:'MYSTERY',PW:'',BODY_TYPE:'SUV',FINISH:100_000-i})),
 ];
 const source=oracle(rows,index);t.after(source.close);
 const query:AjesQuery={table:'stats',powerTo:160,sort:'totalRubDesc',page:1,pageSize:24};
 const params={market:'japan',powerTo:160,...(body?{bodyType:'suv'}:{})};
 const ordinaryCount=ajesQuery({...query,aggregate:'count'},index).sql;
 const client=await directorySourceSelection(clock,source.sourceModels,query=>source.read(query,true)),selected=await client.read(query,params,snapshot);
 assert.equal(selected.query.sourceSelectionMode,'literal');
 assert.equal(await client.cap(selected.query),selected.query,'the public query cap preserves the literal descriptor and mode');
 const filter=ajesResultFilter(params),epoch=ajesPowerEvidenceEpoch({runtimeSha:'f'.repeat(40),editorialRevision:emptyEditorial.revision,calculationDigest:index.digest});
 let after:string|undefined,finished=false;const actual:any[]=[];
 for(let page=1;page<=8;page++){
  const before=source.calls.length,started=clock.now;
  const result=await readPowerOrderedAjesPage({page,pageSize:24,after,evidenceEpoch:epoch,startedAt:started,
   sourceSelection:selected.query.sourceSelection,sourceSelectionMode:selected.query.sourceSelectionMode,cursorKey:JSON.stringify(selected.query),itemKey:offer=>offer.id,
   known:offer=>!japanUnknownPower(offer),read:async(sourcePage,phase)=>{
    clock.now+=4000;
    const value=await client.readPublic({...selected.query,page:sourcePage,sourcePhase:phase},{evidenceSnapshot:snapshot});
    return {...value,items:value.items.filter((offer:any)=>filter.matches(offer)&&japanUnknownPower(offer)===(phase==='u'))};
   }});
  if(page<=2){
   assert.equal(result.items.length,24,'a complete source directory retains the local known-power cohort before LIMIT');
   assert.equal(result.scanLimited,false);assert(clock.now-started<30_000);
   assert(result.items.every(offer=>!japanUnknownPower(offer)));
  }
  if(page===1){
   const changedMode={...selected.query};delete changedMode.sourceSelectionMode;
   const callsBeforeRefreshCheck=source.calls.length;
   await assert.rejects(()=>readPowerOrderedAjesPage({page:2,pageSize:24,after:result.nextCursor,evidenceEpoch:epoch,
    sourceSelection:changedMode.sourceSelection,cursorKey:JSON.stringify(changedMode),itemKey:offer=>offer.id,known:offer=>!japanUnknownPower(offer),
    read:async()=>{throw Error('changed mode must stop before another source read');}}),AjesCursorRefreshRequired);
   assert.equal(source.calls.length,callsBeforeRefreshCheck,'a literal cursor cannot be resumed under the normalized query mode');
  }
  assert.equal(result.partial,false);assert.equal(result.stale,false);assert(source.calls.length-before<=8);
  actual.push(...result.items);after=result.nextCursor!;
  if(!result.hasMore){finished=true;break;}
 }
 assert(finished);assert.equal(new Set(actual.map(offer=>offer.id)).size,53);
 assert.deepEqual(actual.map(offer=>offer.id),[...Array.from({length:48},(_,i)=>'ajes-stats-known-'+i),...Array.from({length:5},(_,i)=>'ajes-stats-unknown-'+i)]);
 const firstUnknown=actual.findIndex(japanUnknownPower);assert.equal(firstUnknown,48);
 assert(actual.slice(firstUnknown).every(japanUnknownPower),'no known match may appear after the unknown phase');
 assert.equal(selected.selectionIncomplete,false);assert.equal(selected.sourceScopeComplete,true);
 assert.equal(client.calls.filter(query=>query.aggregate==='models').length,1,'the complete cold source directory is read once before paging');
 assert.equal(client.calls[0].aggregate,'models');
 assert(source.calls.every(call=>call.mode==='literal'),'readAjesPublic passes the literal mode to every actual LIST reader call');
 assert.equal(ajesQuery({...query,aggregate:'count'},index).sql,ordinaryCount,'ordinary source count scope stays independent');
 assert.equal('sourceSelection' in query,false,'selection planning cannot mutate the independent source/count query');
});
const price=(offer:any)=>Number(offer.operational.raw.finalPriceJpy);
const order=(sort:'totalRub'|'totalRubDesc')=>(a:any,b:any)=>(sort==='totalRub'?price(a)-price(b):price(b)-price(a))||a.id.localeCompare(b.id);

test('the active default query uses checked private body evidence to fill 24→48 with source-only SUVs and known power before unknown',async t=>{
 const clock={now:Date.parse(observedAt)};t.mock.method(Date,'now',()=>clock.now);
 const index=knowledge([]);
 const rows=[
  ...Array.from({length:48},(_,i)=>raw('reference-'+i,{MARKA_NAME:'AUDI',MODEL_NAME:'Q2',KUZOV:'GACHZ',ENG_V:1500,FINISH:1000000-i})),
  raw('source-body',{MODEL_NAME:'SOURCE ONLY',BODY_TYPE:'SUV',FINISH:900000}),
  raw('wrong-type',{MARKA_NAME:'AUDI',MODEL_NAME:'Q2',KUZOV:'UNREVIEWED',FINISH:2000000}),
  raw('source-conflict',{MARKA_NAME:'AUDI',MODEL_NAME:'Q2',KUZOV:'GACHZ',BODY_TYPE:'sedan',FINISH:2100000}),
  ...Array.from({length:2},(_,i)=>raw('unknown-reference-'+i,{MARKA_NAME:'AUDI',MODEL_NAME:'Q2',KUZOV:'GACHZ',PW:'',FINISH:800000-i})),
 ];
 const source=oracle(rows,index,emptyEditorial);t.after(source.close);
 const query:AjesQuery={table:'stats',powerTo:160,pageSize:24};
 const countSql=ajesQuery({...query,aggregate:'count'},index).sql;
 const client=await directorySourceSelection(clock,source.sourceModels,query=>source.read(query,true),['ID','MODEL_NAME','PW']);
 const selected=await client.read(query,{market:'japan',powerTo:160,bodyType:'suv'},{calculationIndex:index,editorial:emptyEditorial});
 assert(selected.query.sourceSelection);assert.equal(selected.query.sourceSelection.body,undefined);
 assert.equal(selected.query.sourceBodyPriority,undefined);assert.equal(selected.selectionIncomplete,false);assert.equal(selected.sourceScopeComplete,false);
 const filter=ajesResultFilter({market:'japan',powerTo:160,bodyType:'suv'});
 const result=await drainPowerPages(source,rows,selected.query,selected.query.sourceSelection,filter,index);
 assert.deepEqual(result.pages.slice(0,2).map(page=>page.items.length),[24,24]);
 assert.equal(result.actual.length,51);assert.equal(new Set(result.actual.map(offer=>offer.id)).size,51);
 assert.equal(result.actual.findIndex(japanUnknownPower),49);
 assert(result.actual.some(offer=>offer.id==='ajes-stats-source-body'));
 for(const offer of result.actual){
  assert.equal(catalogBodyType(offer),'suv');assert.equal(offer.powerHp,undefined);
  if(offer.id!=='ajes-stats-source-body')assert.equal(offer.bodyType,undefined,'private classification is not a mechanical body input');
 }
 assert.equal(ajesQuery({...query,aggregate:'count'},index).sql,countSql,'independent source count scope remains unchanged');
 assert(source.calls.every(call=>/order by auction_date desc, id asc limit /.test(call.sql)));
 assert.equal(client.calls.length,1,'the active body adapter adds no supplier LIST or second directory request');
});

async function drainPowerPages(source:ReturnType<typeof oracle>,rows:WireRow[],query:AjesQuery,selection:AjesSourceSelection|undefined,
 filter:ReturnType<typeof ajesResultFilter>,index:CalculationIndex){
 const epoch=ajesPowerEvidenceEpoch({runtimeSha:'f'.repeat(40),editorialRevision:emptyEditorial.revision,calculationDigest:index.digest});
 const selected:AjesQuery={...query,...(selection?{sourceSelection:selection,sourceSelectionMode:'literal' as const}:{})};
 let after:string|undefined,finished=false;const actual:any[]=[],pages:any[]=[];
 for(let page=1;page<=Math.ceil(rows.length/24)*2+4;page++){
  const previous=after,before=source.calls.length;
  const result=await readPowerOrderedAjesPage({page,pageSize:24,after,evidenceEpoch:epoch,cursorKey:JSON.stringify(selected),
   itemKey:offer=>offer.id,known:offer=>!japanUnknownPower(offer),fillRequestedPage:true,sourceSelection:selection,sourceSelectionMode:selected.sourceSelectionMode,sourceBodyPartition:selected.sourceBodyPartition,
   read:async(sourcePage,phase,lane)=>{
    const value=source.read({...selected,page:sourcePage,pageSize:24,...(selection?{sourcePhase:phase}:{}),...(lane?{sourceBodyPartitionLane:lane}:{})});
    return {...value,items:value.items.filter(offer=>filter.matches(offer)&&japanUnknownPower(offer)===(phase==='u'))};
   }});
  assert(source.calls.length-before<=8);assert.equal(result.stale,false);assert.equal(result.partial,false);
  pages.push(result);actual.push(...result.items);after=result.nextCursor??undefined;
  if(!result.hasMore){finished=true;break;}
  assert(after&&after!==previous,'a bounded broad unknown scan keeps a progressing continuation');
 }
 assert(finished,'the finite K/U source must eventually exhaust without dropping unknown rows');
 return {actual,pages};
}

test('factory-type priority fills 24→48 after a five-of-192 broad prefix and retains the complete disjoint tail',async t=>{
 const clock={now:Date.parse(observedAt)};t.mock.method(Date,'now',()=>clock.now);
 const index=knowledge([]),reference=(ID:string,patch:Record<string,unknown>={})=>raw(ID,{MARKA_NAME:'AUDI',MODEL_NAME:'Q2',KUZOV:'GACHZ',...patch});
 const rows=[...Array.from({length:192},(_,i)=>i<5?reference('a'+String(i).padStart(3,'0'))
   :raw('a'+String(i).padStart(3,'0'),{BODY_TYPE:'sedan'})),
  ...Array.from({length:48},(_,i)=>reference('r'+String(i).padStart(3,'0'),{KUZOV:i%2?'ABA-GACHZ':'GACHZ'})),
  raw('tail-null',{KUZOV:null,BODY_TYPE:'SUV'}),raw('tail-other-code',{KUZOV:'FOREIGN-TYPE',BODY_TYPE:'SUV'}),
  reference('wrong-make',{MARKA_NAME:'TOYOTA'}),reference('body-conflict',{BODY_TYPE:'sedan'}),
  reference('wrong-type',{KUZOV:'UNREVIEWED'}),
  reference('unknown-preferred-1',{PW:''}),reference('unknown-preferred-2',{PW:''}),
  raw('unknown-tail',{PW:'',KUZOV:null,BODY_TYPE:'SUV'}),
 ];
 const source=oracle(rows,index);t.after(source.close);
 const query:AjesQuery={table:'stats',powerTo:160,page:1,pageSize:24},params={market:'japan',powerTo:160,bodyType:'suv'};
 const client=await directorySourceSelection(clock,source.sourceModels,query=>source.read(query,true),['ID','MODEL_NAME','PW']);
 const selected=await client.read(query,params,{calculationIndex:index,editorial:emptyEditorial}),filter=ajesResultFilter(params);
 const partition=selected.query.sourceBodyPartition!;
 assert.deepEqual(partition.chassisCodes,[...new Set(JAPAN_BODY_REFERENCE_REGISTRY.references.flatMap(x=>x.chassisCodes))].sort());
 assert.equal(partition.chassisCodes.length,17);assert.match(partition.registryDigest,/^[a-f0-9]{64}$/);
 const baseline={...selected.query};delete baseline.sourceBodyPartition;
 const epoch=ajesPowerEvidenceEpoch({runtimeSha:'f'.repeat(40),editorialRevision:emptyEditorial.revision,calculationDigest:index.digest});
 const firstBroad=await readPowerOrderedAjesPage({page:1,pageSize:24,evidenceEpoch:epoch,cursorKey:JSON.stringify(baseline),
  fillRequestedPage:true,sourceSelection:baseline.sourceSelection,sourceSelectionMode:baseline.sourceSelectionMode,
  itemKey:offer=>offer.id,known:offer=>!japanUnknownPower(offer),read:async(page,phase)=>{
   const value=source.read({...baseline,page,sourcePhase:phase});return {...value,items:value.items.filter(filter.matches)};
  }});
 assert.equal(firstBroad.reads,8);assert.equal(firstBroad.items.length,5);assert.equal(firstBroad.scanLimited,true);
 source.calls.length=0;
 const result=await drainPowerPages(source,rows,selected.query,selected.query.sourceSelection,filter,index);
 assert.deepEqual(result.pages.slice(0,2).map(x=>x.items.length),[24,24]);
 assert(result.pages.slice(0,2).every(x=>x.reads<=2&&!x.scanLimited));
 assert.match(result.pages[0].nextCursor,/^j3\.k\.p\./);
 const admitted=rows.map(source.admit).filter(offer=>offer&&filter.matches(offer));
 const preferred=new Set(partition.chassisCodes);
 const lane=(offer:any)=>preferred.has(offer.operational.raw.chassisCode)?'p':'t';
 const expected=['kp','kt','up','ut'].flatMap(key=>admitted.filter(offer=>(japanUnknownPower(offer)?'u':'k')+lane(offer)===key)
  .sort((a,b)=>a!.id.localeCompare(b!.id)));
 assert.deepEqual(result.actual.map(x=>x.id),expected.map(x=>x!.id));assert.equal(result.actual.length,58);
 assert.equal(new Set(result.actual.map(x=>x.id)).size,result.actual.length);
 assert.equal(result.actual.findIndex(japanUnknownPower),55);
 assert(result.actual.some(x=>x.id==='ajes-stats-tail-null')&&result.actual.some(x=>x.id==='ajes-stats-tail-other-code'));
 for(const id of ['wrong-make','body-conflict','wrong-type'])assert(!result.actual.some(x=>x.id==='ajes-stats-'+id));
 const transitions=source.calls.map(x=>x.phase!+x.lane!).filter((value,i,all)=>i===0||value!==all[i-1]);
 assert.deepEqual(transitions,['kp','kt','up','ut']);
 for(const phase of ['k','u'] as const){
  const all=source.execute(ajesQuery({...baseline,pageSize:48,sourcePhase:phase},index).sql.replace(/ limit \d+,\d+$/,''));
  const parts=(['p','t'] as const).map(sourceBodyPartitionLane=>source.execute(ajesQuery({...selected.query,sourcePhase:phase,sourceBodyPartitionLane},index).sql.replace(/ limit \d+,\d+$/,'')));
  const ids=(items:Record<string,unknown>[])=>items.map(x=>String(x.ID)).sort();
  assert.deepEqual(ids(parts.flat()),ids(all),'P and tail union retains the exact original native membership');
  assert.equal(new Set(ids(parts.flat())).size,all.length,'P and NULL-safe tail never overlap');
 }
 assert.equal(client.calls.length,1,'planning performs only the already permitted model directory read');
});

test('an empty preferred first page confirms COUNT on its own partition before entering the nonempty tail',async t=>{
 const index=knowledge([]),rows=[raw('tail-only',{KUZOV:null,BODY_TYPE:'SUV'})],source=oracle(rows,index);t.after(source.close);
 const input:AjesQuery={table:'stats',powerTo:160,sourcePhase:'k',sourceSelectionMode:'literal',
  sourceSelection:{version:1,power:{to:160,models:[],ids:[],ownerModels:[]}},
  sourceBodyPartition:{version:1,registryDigest:'b'.repeat(64),chassisCodes:['GACHZ']},sourceBodyPartitionLane:'p'};
 const calls:string[]=[];
 const client=createAjesClient({password:()=> 'offline-fixture',assertEnabled:async()=>{},reserve:async()=>{},fetcher:async url=>{
  const sql=new URL(String(url)).searchParams.get('sql')!;calls.push(sql);return Response.json(source.execute(sql));
 }});
 const first=await client.read(input,'198.51.100.10');
 assert.equal(first.received,0);assert.equal(first.stale,false);assert.equal(first.emptyPageEvidence?.countTotal,0);
 assert.equal(calls.length,2);assert.match(calls[1],/^select count\(\*\)/);
 const where=(sql:string)=>sql.split(' where ')[1].split(' order by ')[0];
 assert.equal(where(calls[0]),where(calls[1]),'empty-page COUNT cannot use the nonempty broad total');
 const tail=await client.read({...input,sourceBodyPartitionLane:'t'},'198.51.100.10');
 assert.equal(tail.received,1);assert.equal(tail.items[0].id,'tail-only');
 assert.match(calls[2],/kuzov is null or kuzov not in/);
 const publicCount=await client.read({table:'stats',powerTo:160,aggregate:'count'},'198.51.100.10');
 assert.equal(publicCount.total,1);assert.doesNotMatch(calls[3],/kuzov/);
});

for(const sort of ['totalRubDesc','totalRub'] as const)test(`source ${sort} skips a long unrelated window and fills 24→48 before the unknown lane`,async t=>{
 const manual=fact('Toyota','MANUAL',120);manual.sources.powerHp={kind:'manual',url:'https://example.com/offline-manual-fixture'};
 const index=knowledge([fact('Toyota','LOCAL',150),fact('Toyota','STRONG',180),manual]);
 const editorial=emptyEditorial;
 const rows=[
  ...Array.from({length:240},(_,i)=>raw('expensive-unknown-'+i,{PW:'',FINISH:30000000-i*1000})),
  ...Array.from({length:240},(_,i)=>raw('expensive-zero-'+i,{PW:'0',FINISH:29000000-i*1000})),
  ...Array.from({length:240},(_,i)=>raw('expensive-composite-'+i,{PW:'133,136',FINISH:28000000-i*1000})),
  ...Array.from({length:240},(_,i)=>raw('expensive-over-'+i,{PW:'280',FINISH:20000000-i*1000})),
  // These PW matches are rejected by the higher-priority local 180 hp fact.
  ...Array.from({length:27},(_,i)=>raw('local-over-'+i,{MODEL_NAME:'STRONG',FINISH:14000000-i*1000})),
  // This annual model is a candidate, but conflicting volume prevents a local
  // hp assertion. Its rows must eventually remain in the unknown lane.
  ...Array.from({length:30},(_,i)=>raw('local-unmatched-'+i,{MODEL_NAME:'L O C A L',PW:'',ENG_V:1000,FINISH:10000000-i*1000})),
  ...Array.from({length:68},(_,i)=>raw('known-'+i,{FINISH:1000000-i*1000})),
  raw('local-override',{MODEL_NAME:'ＬＯＣＡＬ',PW:'350',FINISH:12000000}),
  raw('manual-hp',{MODEL_NAME:'MANUAL',PW:'400',FINISH:13000000}),
  raw('owner-override',{MARKA_NAME:'HONDA',MODEL_NAME:'STEP WGN',PW:'200',FINISH:11000000}),
  raw('fullwidth-power',{PW:'１５０',FINISH:2000000}),
  raw('entity-power',{PW:'&#49;50',FINISH:2001000}),
  raw('space-power',{PW:'\t150\t',FINISH:2002000}),
  raw('malformed-power',{PW:'150,200',FINISH:900000}),
 ];
 const source=oracle(rows,index,editorial);t.after(source.close);
 const power=buildJapanPowerCandidatePlan({powerTo:160,index,editorial});
 const resolved=resolveJapanSourceSelection({power,sourceModels:source.sourceModels,directoryComplete:true});
 assert.equal(resolved.complete,true);assert(resolved.selection);
 const filter=ajesResultFilter({market:'japan',powerTo:160});
 const all=rows.map(source.admit).filter((offer):offer is NonNullable<ReturnType<typeof source.admit>>=>Boolean(offer)&&filter.matches(offer));
 const expected=[...all.filter(offer=>!japanUnknownPower(offer)).sort(order(sort)),...all.filter(japanUnknownPower).sort(order(sort))];
 assert.equal(japanLocalPowerHp(all.find(row=>row.id==='ajes-stats-local-override')),150);
 assert.equal(japanLocalPowerHp(all.find(row=>row.id==='ajes-stats-manual-hp')),120);
 for(const id of ['fullwidth-power','entity-power','space-power'])assert.equal(japanSupplierPower(all.find(row=>row.id==='ajes-stats-'+id))?.hp,150);
 let clock=0,after:string|undefined;const actual:any[]=[],pages:any[]=[];
 const epoch=ajesPowerEvidenceEpoch({runtimeSha:'f'.repeat(40),editorialRevision:editorial.revision,calculationDigest:index.digest});
 for(let page=1;page<=Math.ceil(rows.length/24)*2+4;page++){
  const before=source.calls.length;
  const result=await readPowerOrderedAjesPage({page,pageSize:24,after,evidenceEpoch:epoch,cursorKey:JSON.stringify({sort,selection:resolved.selection,sourceSelectionMode:'literal'}),
   itemKey:offer=>offer.id,known:offer=>!japanUnknownPower(offer),sourceSelection:resolved.selection!,sourceSelectionMode:'literal',minimumReads:2,fillRequestedPage:true,now:()=>clock,
   read:async(sourcePage,phase)=>{
    clock+=9000;const selected=source.read({table:'stats',sort,powerTo:160,page:sourcePage,pageSize:24,sourceSelection:resolved.selection!,sourceSelectionMode:'literal',sourcePhase:phase});
    return {...selected,items:selected.items.filter(offer=>filter.matches(offer)&&japanUnknownPower(offer)===(phase==='u'))};
   }});
  assert(source.calls.length-before<=8,'the ordinary per-request source admission budget remains bounded');
  assert.equal(result.partial,false);assert.equal(result.stale,false);
  if(page<=2){assert.equal(result.scanLimited,false);assert.equal(result.items.length,24,'fill the known page despite a slow previous source read');}
  // U intentionally retains the broad source. A long run of rejected known
  // values may consume one bounded request, but cannot imply exhaustion.
  if(result.scanLimited){assert.equal(result.hasMore,true);assert(result.nextCursor);}
  pages.push(result);actual.push(...result.items);after=result.nextCursor??undefined;if(!result.hasMore)break;
 }
 assert.equal(pages[0].items.length,24);assert.equal(pages[1].items.length,24);
 assert.equal(pages.at(-1).hasMore,false,'the complete finite unknown lane reaches real exhaustion');
 assert.deepEqual(actual.map(row=>row.id),expected.map(row=>row.id));assert.equal(new Set(actual.map(row=>row.id)).size,actual.length);
 assert.equal(actual.filter(row=>row.id.includes('expensive-over')||row.id.includes('local-over-')).length,0);
 const firstUnknown=actual.findIndex(japanUnknownPower);assert(firstUnknown>=48);assert(actual.slice(firstUnknown).every(japanUnknownPower));
 assert.equal(actual.filter(row=>row.id==='ajes-stats-local-override').length,1);
 assert(source.calls.filter(call=>call.phase==='k').every(call=>!call.rawIds.some(id=>['expensive-unknown-','expensive-zero-','expensive-composite-','expensive-over-'].some(prefix=>id.startsWith(prefix)))));
 for(const prefix of ['expensive-unknown-','expensive-zero-','expensive-composite-'])assert.equal(actual.filter(row=>row.id.startsWith('ajes-stats-'+prefix)).length,240);
 if(sort==='totalRubDesc')assert(pages[0].reads>=3,'slow locally rejected candidate pages are refilled before returning visible page one');
 assert(source.calls.some(call=>call.phase==='u'));
});

for(const sort of ['totalRubDesc','totalRub'] as const)test(`source ${sort} preserves normalized hp below the numeric prefix bound and all later unknown forms`,async t=>{
 const index=knowledge([]);
 const normalized=[['fullwidth','１５０'],['entity','&#49;50'],['mixed-width','1５０'],['circled','①⑤⓪'],
  ['superscript','¹⁵⁰'],['math-digits','𝟙𝟝𝟘'],['unicode-space','\u00a0\u2003150\u3000'],['zero-prefix','0１５０'],
  ['mixed-entity','1&#53;0'],['ascii-space','\t150\n'],['ascii-zero','000150']];
 const unknown=[['positive-prefix','150PS'],['internal-space','150 180'],['exponent','1e2'],['decimal','150.0'],
  ['composite','133,136'],['large-composite','250,150'],['large-prefix','250hp'],['unavailable','N/A'],['zero','0'],['blank','']];
 const rows=[...Array.from({length:52},(_,i)=>raw('range-known-'+i,{FINISH:1000000-i*1000})),
  ...normalized.map(([id,PW],i)=>raw(id,{PW,FINISH:2000000+i*1000})),
  ...unknown.map(([id,PW],i)=>raw(id,{PW,FINISH:4000000+i*1000})),
  raw('below',{PW:'99',FINISH:5000000}),raw('above',{PW:'161',FINISH:5001000}),
  raw('normalized-below',{PW:'０９９',FINISH:5002000}),raw('normalized-above',{PW:'１７０',FINISH:5003000})];
 const source=oracle(rows,index);t.after(source.close);
 const power=buildJapanPowerCandidatePlan({powerFrom:100,powerTo:160,index,editorial:emptyEditorial});
 const resolved=resolveJapanSourceSelection({power,sourceModels:source.sourceModels,directoryComplete:true});assert(resolved.selection);assert(resolved.complete);
 const query:AjesQuery={table:'stats',sort,powerFrom:100,powerTo:160},filter=ajesResultFilter({market:'japan',powerFrom:100,powerTo:160});
 const expectedKnown=rows.filter(row=>row.ID.startsWith('range-known-')||normalized.some(([id])=>id===row.ID)).map(row=>source.admit(row)!);
 const expectedUnknown=unknown.map(([id])=>source.admit(rows.find(row=>row.ID===id)!)!);
 for(const offer of expectedKnown)assert.equal(japanSupplierPower(offer)?.hp,150);
 for(const offer of expectedUnknown)assert.equal(japanUnknownPower(offer),true);
 const {actual,pages}=await drainPowerPages(source,rows,query,resolved.selection,filter,index);
 assert.equal(pages[0].items.length,24);assert.equal(pages[1].items.length,24);
 const expected=[...expectedKnown.sort(order(sort)),...expectedUnknown.sort(order(sort))];
 assert.deepEqual(actual.map(row=>row.id),expected.map(row=>row.id));assert.equal(new Set(actual.map(row=>row.id)).size,actual.length);
 const kIds=new Set(source.calls.filter(call=>call.phase==='k').flatMap(call=>call.rawIds));
 for(const [id] of normalized)assert(kIds.has(id),'normalization must not lose a real 150 hp row before local filtering');
 assert(!kIds.has('composite'));assert(!kIds.has('large-composite'));
 const uIds=new Set(source.calls.filter(call=>call.phase==='u').flatMap(call=>call.rawIds));
 for(const [id] of unknown)assert(uIds.has(id),'unknown PW remains reachable even with a positive or out-of-range numeric prefix');
 assert(actual.slice(expectedKnown.length).every(japanUnknownPower));
});

test('coarse heavy-family SQL preserves passenger pages while exact and suffix trucks and buses are rejected',async t=>{
 const index=knowledge([]);
 const families=[['TOYOTA','COASTER'],['TOYOTA','DYNA'],['TOYOTA','TOYOACE'],['ISUZU','ELF'],['ISUZU','FORWARD'],
  ['MITSUBISHI','CANTER'],['MITSUBISHI','ROSA'],['MITSUBISHI FUSO','SUPER GREAT'],['FUSO','AERO QUEEN'],
  ['UD','QUON'],['UD TRUCKS','CONDOR'],['NISSAN DIESEL','CONDOR']];
 const exact=families.flatMap(([MARKA_NAME,MODEL_NAME],i)=>Array.from({length:16},(_,j)=>raw(`heavy-exact-${i}-${j}`,{MARKA_NAME,MODEL_NAME,FINISH:30000000-i*100-j})));
 const suffix=families.flatMap(([MARKA_NAME,model],i)=>[' WORK','-WORK','/WORK'].map((ending,j)=>raw(`heavy-suffix-${i}-${j}`,{MARKA_NAME,MODEL_NAME:model+ending,FINISH:20000000-i*100-j})));
 const otherExcluded=[raw('hino-bus',{MARKA_NAME:'HINO',MODEL_NAME:'SELEGA WORK',FINISH:19000000}),
  raw('explicit-bus',{MODEL_NAME:'GENERIC',BODY_TYPE:'bus',FINISH:19000001}),raw('explicit-coach',{MODEL_NAME:'GENERIC',BODY_TYPE:'coach',FINISH:19000002})];
 const passengers=[raw('passenger-ranger',{MARKA_NAME:'FORD',MODEL_NAME:'RANGER',FINISH:2000000}),
  raw('passenger-suv',{MARKA_NAME:'ISUZU',MODEL_NAME:'MU-X',FINISH:2000001}),
  raw('passenger-minivan',{MARKA_NAME:'MITSUBISHI',MODEL_NAME:'DELICA',FINISH:2000002}),
  raw('passenger-van',{MODEL_NAME:'HIACE',FINISH:2000003}),
  ...Array.from({length:56},(_,i)=>raw('passenger-'+i,{FINISH:1000000-i*1000}))];
 const rows=[...exact,...suffix,...otherExcluded,...passengers],source=oracle(rows,index);t.after(source.close);
 for(const row of [...exact,...suffix,...otherExcluded])assert.equal(source.admit(row),null,'the unchanged local admission rejects the protected vehicle');
 const expected=passengers.map(row=>source.admit(row));assert(expected.every(Boolean));
 const power=buildJapanPowerCandidatePlan({powerTo:160,index,editorial:emptyEditorial});
 const resolved=resolveJapanSourceSelection({power,sourceModels:source.sourceModels,directoryComplete:true});assert(resolved.selection);
 const query:AjesQuery={table:'stats',sort:'totalRubDesc',powerTo:160},filter=ajesResultFilter({market:'japan',powerTo:160});
 const {actual,pages}=await drainPowerPages(source,rows,query,resolved.selection,filter,index);
 assert.equal(pages[0].items.length,24);assert.equal(pages[1].items.length,24);assert(pages[0].reads>=3,'local suffix rejection must refill the passenger page');
 assert.deepEqual(actual.map(row=>row.id),expected.sort(order('totalRubDesc')).map(row=>row!.id));
 assert.equal(new Set(actual.map(row=>row.id)).size,60);
 const rawIds=new Set(source.calls.flatMap(call=>call.rawIds));
 assert(exact.every(row=>!rawIds.has(row.ID)),'exact protected families are removed before LIMIT');
 assert(suffix.every(row=>rawIds.has(row.ID)),'the finite source fixture exercises conservative suffix candidates');
 assert(rawIds.has('explicit-bus')&&rawIds.has('explicit-coach'));
});

test('a literal body descriptor excludes an old SUV fact and preserves modern known/unknown 24→48 pages',async t=>{
 const old={...fact('Toyota','SUV COHORT',150),year:1999};
 const modern={...fact('Toyota','SUV COHORT',150),year:2020};
 const index=knowledge([old,modern]);
 const id=(prefix:string,i:number)=>prefix+String(i).padStart(3,'0');
 const nonSuv=Array.from({length:240},(_,i)=>raw(id('sedan-',i),{
  YEAR:2020,MODEL_NAME:'SEDAN ONLY',BODY_TYPE:'sedan',PW:'150',AUCTION_DATE:'2026-11-28',FINISH:30000000-i}));
 // A matching source model/year is only a candidate: its conflicting engine
 // volume cannot certify the body or hp of this different modification.
 const unmatched=Array.from({length:8},(_,i)=>raw(id('unmatched-',i),{
  YEAR:2020,MODEL_NAME:'SUV COHORT',ENG_V:1000,PW:'150',AUCTION_DATE:'2026-11-27',FINISH:20000000-i}));
 const known=Array.from({length:60},(_,i)=>raw(id('suv-known-',i),{
  YEAR:2020,MODEL_NAME:'SUV COHORT',PW:'280',AUCTION_DATE:'2026-11-25',FINISH:1000000-i}));
 // These newer rows have an explicit source body but no matching local hp
 // donor. They must remain reachable in U after every known modern SUV.
 const unknown=Array.from({length:12},(_,i)=>raw(id('suv-unknown-',i),{
  YEAR:2020,MODEL_NAME:'SUV COHORT',BODY_TYPE:'suv',ENG_V:1000,PW:'',AUCTION_DATE:'2026-11-26',FINISH:2000000-i}));
 const rows=[...nonSuv,...unmatched,...known,...unknown,raw('old-suv',{YEAR:1999,MODEL_NAME:'SUV COHORT'})];
 const source=oracle(rows,index);t.after(source.close);
 const power=buildJapanPowerCandidatePlan({powerTo:160,index,editorial:emptyEditorial});
 const body=buildJapanBodyCandidatePlan({selection:'suv',index,editorial:emptyEditorial,observedSourceFields:[]});
 const resolved=resolveJapanSourceSelection({power,body,sourceModels:source.sourceModels,directoryComplete:true});
 assert(resolved.selection,'an inadmissible old annual fact must not turn the whole combined selection into broad fallback');
 assert.equal(resolved.complete,false,'unobserved source body coverage remains explicitly incomplete');
 assert.deepEqual(resolved.unresolved,['body_source_schema_unobserved']);
 assert.deepEqual(resolved.selection.body?.models,[{make:'TOYOTA',model:'SUV COHORT',years:[2020]}]);
 const filter=ajesResultFilter({market:'japan',bodyType:'suv',powerTo:160});
 for(const row of [...nonSuv,...unmatched]){
  const admitted=source.admit(row);assert(admitted);assert.equal(filter.matches(admitted),false);
 }
 assert.equal(source.admit(rows.at(-1)!),null);
 for(const row of known){const admitted=source.admit(row)!;assert.equal(admitted.bodyType,'suv');assert.equal(japanLocalPowerHp(admitted),150);}
 for(const row of unknown){const admitted=source.admit(row)!;assert.equal(admitted.bodyType,'suv');assert(japanUnknownPower(admitted));}
 const query:AjesQuery={table:'stats',powerTo:160};
 const {actual,pages}=await drainPowerPages(source,rows,query,resolved.selection,filter,index);
 for(const page of pages.slice(0,2)){assert.equal(page.items.length,24);assert.equal(page.scanLimited,false);}
 assert.deepEqual(pages[0].items.map((offer:any)=>offer.id),known.slice(0,24).map(row=>'ajes-stats-'+row.ID));
 assert.deepEqual(pages[1].items.map((offer:any)=>offer.id),known.slice(24,48).map(row=>'ajes-stats-'+row.ID));
 assert.deepEqual(actual.map(offer=>offer.id),[...known,...unknown].map(row=>'ajes-stats-'+row.ID));
 assert.equal(new Set(actual.map(offer=>offer.id)).size,72);
 assert(actual.slice(0,known.length).every(offer=>!japanUnknownPower(offer)));
 assert(actual.slice(known.length).every(japanUnknownPower));
 const sourceIds=new Set(source.calls.flatMap(call=>call.rawIds));
 assert(nonSuv.every(row=>!sourceIds.has(row.ID)),'the long unrelated 150 hp prefix is removed before LIMIT');
 assert(unmatched.every(row=>sourceIds.has(row.ID)),'the fixture exercises final local body admission, not just source cohort membership');
 assert(source.calls.some(call=>call.phase==='u'));
 assert(source.calls.every(call=>call.sql.includes('order by auction_date desc, id asc')));
});

test('a literal body descriptor retains encyclopedia/editorial candidates while its unobserved schema stays incomplete',async t=>{
 const index=knowledge([fact('Toyota','LOCAL',150)]);
 const editorial={revision:'body-e1',entries:{'ajes-stats-manual-body':{id:'ajes-stats-manual-body',market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:'manual-body',status:'visible',specifications:{bodyType:'suv'}}}} as unknown as CatalogEditorialIndex;
 const rows=[...Array.from({length:240},(_,i)=>raw('body-unknown-'+i,{PW:'',FINISH:10000000-i})),
  ...Array.from({length:50},(_,i)=>raw('body-local-'+i,{MODEL_NAME:i%2?'ＬＯＣＡＬ':'L O C A L',FINISH:1000000-i})),raw('manual-body')];
 const source=oracle(rows,index,editorial);t.after(source.close);
 const body=buildJapanBodyCandidatePlan({selection:'suv',index,editorial,observedSourceFields:['ID','MODEL_NAME','PW']});
 const resolved=resolveJapanSourceSelection({body,sourceModels:source.sourceModels,directoryComplete:true});
 assert.equal(resolved.complete,false);assert(resolved.selection);assert(resolved.unresolved.includes('body_source_schema_unobserved'));
 const filter=ajesResultFilter({market:'japan',bodyType:'suv'});const expected=rows.map(source.admit).filter(offer=>offer&&filter.matches(offer)).sort(order('totalRubDesc'));
 let after:string|undefined,finished=false;const actual:any[]=[];
 for(let page=1;page<=Math.ceil(rows.length/24)+2;page++){
  const before=source.calls.length,previous=after;
  const result=await readFilteredAjesPage({page,pageSize:24,after,cursorKey:JSON.stringify({selection:resolved.selection,sourceSelectionMode:'literal'}),itemKey:offer=>offer.id,sourceSelection:resolved.selection!,sourceSelectionMode:'literal',
   read:async sourcePage=>{const value=source.read({table:'stats',sort:'totalRubDesc',page:sourcePage,pageSize:24,sourceSelection:resolved.selection!,sourceSelectionMode:'literal'});return {...value,items:value.items.filter(filter.matches)};}});
  assert(source.calls.length-before<=8);assert.equal(result.partial,false);assert.equal(result.stale,false);
  assert.equal(Object.hasOwn(result,'total'),false);
  if(page===1){assert.equal(result.items.length,24);assert.equal(result.scanLimited,false);assert.equal(result.hasMore,true);}
  actual.push(...result.items);after=result.nextCursor??undefined;
  if(!result.hasMore){finished=true;break;}
  assert(after&&after!==previous,'manual body fallback must retain a progressing bounded continuation');
 }
 assert(finished,'the finite body selection reaches real source exhaustion');
 assert.equal(actual.length,51);assert.deepEqual(actual.map(row=>row.id),expected.map(row=>row!.id));
 assert(source.calls.every(call=>call.rawIds.every(id=>!id.startsWith('body-unknown-'))),'unrelated canonical IDs do not bypass the source body candidate selection');
 assert(actual.every(row=>!row.id.startsWith('ajes-stats-body-unknown-')),'actual body admission still decides visibility');
});

test('the active directory path keeps unknown-schema body filtering broad and fills slow 24→48 pages without losing source-only SUV rows',async t=>{
 const clock={now:Date.parse(observedAt)};t.mock.method(Date,'now',()=>clock.now);
 const index=knowledge([fact('Toyota','LOCAL',150)]);
 const editorial={revision:'body-broad',entries:{'ajes-stats-manual-body':{id:'ajes-stats-manual-body',market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:'manual-body',status:'visible',specifications:{bodyType:'suv'}}}} as unknown as CatalogEditorialIndex;
 const snapshot={calculationIndex:index,editorial};
 const rows=[...Array.from({length:120},(_,i)=>raw('unfilled-body-'+i,{PW:'',FINISH:10000000-i})),
  ...Array.from({length:50},(_,i)=>raw('local-body-'+i,{MODEL_NAME:i%2?'ＬＯＣＡＬ':'L O C A L',FINISH:1000000-i})),
  raw('manual-body',{FINISH:900000}),raw('source-only-suv',{MODEL_NAME:'SUPPLIER ONLY SUV',BODY_TYPE:'SUV',FINISH:800000})];
 const source=oracle(rows,index,editorial);t.after(source.close);
 const client=await directorySourceSelection(clock,source.sourceModels,query=>source.read(query,true),['ID','MODEL_NAME','PW']);
 const query:AjesQuery={table:'stats',sort:'totalRubDesc'},params={market:'japan',bodyType:'suv'};
 const selected=await client.read(query,params,snapshot),filter=ajesResultFilter(params);
 assert.equal(selected.query,query,'incomplete body coverage cannot narrow the supplier scope to encyclopedia names');
 assert.equal(selected.query.sourceSelection,undefined);assert.equal(selected.query.sourceSelectionMode,undefined);
 assert.equal(selected.selectionIncomplete,false);assert.equal(selected.sourceScopeComplete,false);
 let after:string|undefined,finished=false;const actual:any[]=[],pages:any[]=[];
 for(let page=1;page<=8;page++){
  const before=source.calls.length;
  const result=await readFilteredAjesPage({page,pageSize:24,after,fillRequestedPage:true,minimumReads:2,
   cursorKey:JSON.stringify(selected.query),itemKey:offer=>offer.id,sourceSelection:selected.query.sourceSelection,sourceSelectionMode:selected.query.sourceSelectionMode,
   read:async sourcePage=>{clock.now+=9000;const value=await client.readPublic({...selected.query,page:sourcePage,pageSize:24},{evidenceSnapshot:snapshot});
    return {...value,items:value.items.filter(filter.matches)};}});
  assert(source.calls.length-before<=8);assert.equal(result.partial,false);assert.equal(result.stale,false);
  assert.equal(Object.hasOwn(result,'total'),false);
  pages.push(result);actual.push(...result.items);after=result.nextCursor??undefined;
  if(!result.hasMore){finished=true;break;}
 }
 assert(finished);assert.equal(pages[0].items.length,24);assert.equal(pages[1].items.length,24);
 assert(pages[0].reads>2,'slow broad reads still fill the requested page within the existing eight-read ceiling');
 const expected=rows.map(source.admit).filter(offer=>offer&&filter.matches(offer)).sort(order('totalRubDesc'));
 assert.equal(actual.length,52);assert.equal(new Set(actual.map(offer=>offer.id)).size,52);
 assert.deepEqual(actual.map(offer=>offer.id),expected.map(offer=>offer!.id));
 assert(actual.some(offer=>offer.id==='ajes-stats-source-only-suv'),'filled supplier body remains available outside local donor cohorts');
 assert(source.calls.some(call=>call.rawIds.some(id=>id.startsWith('unfilled-body-'))));
 assert(source.calls.every(call=>call.mode===undefined),'broad fallback never silently invokes the normalized descriptor compiler');
});

for(const powered of [false,true])test(`default unknown-schema SUV ${powered?'with power160':'body-only'} preserves source order and resumes after an eight-read nonmatching window`,async t=>{
 const clock={now:Date.parse(observedAt)};t.mock.method(Date,'now',()=>clock.now);
 const index=knowledge([fact('Toyota','LOCAL',150),fact('Toyota','SEDAN',150,'sedan')]);
 const editorial={revision:'body-priority',entries:{'ajes-stats-manual-body':{id:'ajes-stats-manual-body',market:'japan',
  sourceId:'ajes_japan_feed',sourceOfferId:'manual-body',status:'visible',specifications:{bodyType:'suv'}}}} as unknown as CatalogEditorialIndex;
 const snapshot={calculationIndex:index,editorial};
 const rows=[...Array.from({length:240},(_,i)=>raw('sedan-'+String(i).padStart(3,'0'),{MODEL_NAME:'SEDAN',AUCTION_DATE:'2026-11-28'})),
  ...Array.from({length:48},(_,i)=>raw('known-'+String(i).padStart(2,'0'),{MODEL_NAME:'L O C A L',AUCTION_DATE:'2026-11-27'})),
  raw('manual-body',{AUCTION_DATE:'2026-11-26'}),
  raw('source-only-suv',{MODEL_NAME:'SOURCE ONLY SUV',BODY_TYPE:'SUV',AUCTION_DATE:'2026-11-25'}),
  raw('source-override-suv',{MODEL_NAME:'SEDAN',BODY_TYPE:'SUV',AUCTION_DATE:'2026-11-24'}),
  raw('unknown-power-suv',{MODEL_NAME:'MYSTERY',PW:'',BODY_TYPE:'SUV',AUCTION_DATE:'2026-11-23'}),
  raw('unknown-body',{AUCTION_DATE:'2026-11-22'}),
 ];
 const source=oracle(rows,index,editorial);t.after(source.close);
 const client=await directorySourceSelection(clock,source.sourceModels,query=>source.read(query,true),['ID','MODEL_NAME','PW']);
 const query:AjesQuery={table:'stats',page:1,pageSize:24,...(powered?{powerTo:160}:{})};
 const params={market:'japan',bodyType:'suv',...(powered?{powerTo:160}:{})},filter=ajesResultFilter(params);
 const selected=await client.read(query,params,snapshot);
 assert.equal(selected.sourceScopeComplete,false);assert.equal(selected.selectionIncomplete,false);
 assert.equal(selected.query.sourceSelection?.body,undefined,'incomplete body evidence cannot restrict the supplier set');
 assert.equal(selected.query.sourceBodyPriority,undefined);
 assert.equal(await client.cap(selected.query),selected.query,'the existing reader retains ordinary membership and order');
 const epoch=ajesPowerEvidenceEpoch({runtimeSha:'f'.repeat(40),editorialRevision:editorial.revision,calculationDigest:index.digest});
 const read=async(sourcePage:number,phase?:'k'|'u',lane?:AjesSourceBodyPartitionLane)=>{
  clock.now+=9000;
  const result=await client.readPublic({...selected.query,page:sourcePage,...(phase?{sourcePhase:phase}:{}),...(lane?{sourceBodyPartitionLane:lane}:{})},{evidenceSnapshot:snapshot});
  return {...result,items:result.items.filter((offer:any)=>filter.matches(offer)&&(!phase||japanUnknownPower(offer)===(phase==='u')))};
 };
 let after:string|undefined,finished=false;const actual:any[]=[],pages:any[]=[];
 for(let page=1;page<=40;page++){
  const before=source.calls.length;
  const common={page,pageSize:24,after,fillRequestedPage:true,cursorKey:JSON.stringify(selected.query),itemKey:(offer:any)=>offer.id,
   sourceSelection:selected.query.sourceSelection,sourceSelectionMode:selected.query.sourceSelectionMode,sourceBodyPartition:selected.query.sourceBodyPartition};
  const result=powered?await readPowerOrderedAjesPage({...common,evidenceEpoch:epoch,known:offer=>!japanUnknownPower(offer),read})
   :await readFilteredAjesPage({...common,read:sourcePage=>read(sourcePage)});
  assert(source.calls.length-before<=8,'a long nonmatching window cannot increase the existing read ceiling');
  assert.equal(result.partial,false);assert.equal(result.stale,false);assert.equal(Object.hasOwn(result,'total'),false);
  if(page===1){
   assert.equal(result.items.length,0,'ordinary source order is preserved across all 240 newer sedans');
   assert.equal(result.scanLimited,true);assert.equal(result.hasMore,true);assert(result.nextCursor,'a bounded empty window is not exhaustion');
  }
  if(page===2||page===3){assert.equal(result.items.length,24,'the exact continuation reaches both 24-row SUV pages');assert.equal(result.scanLimited,false);}
  if(page===1){
   const changed={...selected.query,sort:'totalRub'};
   const forbidden=async()=>{throw Error('a changed-order cursor must reject before reading');};
   const changedOptions={...common,page:2,after:result.nextCursor,cursorKey:JSON.stringify(changed),read:forbidden};
   if(powered)await assert.rejects(()=>readPowerOrderedAjesPage({...changedOptions,evidenceEpoch:epoch,known:offer=>!japanUnknownPower(offer)}),AjesCursorRefreshRequired);
   else await assert.rejects(()=>readFilteredAjesPage(changedOptions),AjesCursorRefreshRequired);
  }
  pages.push(result);actual.push(...result.items);after=result.nextCursor??undefined;
  if(!result.hasMore){finished=true;break;}
 }
 assert.equal(selected.query.sourceBodyPriority,undefined);
 assert(finished);assert.equal(actual.length,52);assert.equal(new Set(actual.map(offer=>offer.id)).size,52);
 for(const id of ['manual-body','source-only-suv','source-override-suv','unknown-power-suv'])
  assert(actual.some(offer=>offer.id==='ajes-stats-'+id),'the broad tail retains '+id);
 assert(!actual.some(offer=>offer.id==='ajes-stats-unknown-body'),'unproved body is not admitted as SUV');
 if(powered){const firstUnknown=actual.findIndex(japanUnknownPower);assert.equal(firstUnknown,51);assert(actual.slice(firstUnknown).every(japanUnknownPower));}
 const where=(sql:string)=>sql.split(' where ')[1].split(' order by ')[0];
 for(const call of source.calls){
  const plain={...selected.query,page:call.page,...(call.phase?{sourcePhase:call.phase}:{}),...(call.lane?{sourceBodyPartitionLane:call.lane}:{})};delete plain.sourceBodyPriority;
  assert.equal(where(call.sql),where(ajesQuery(plain,index).sql),'every actual source read keeps identical membership');
  assert.match(call.sql,/order by auction_date desc, id asc limit /);
 }
 assert.equal(client.calls.filter(query=>query.aggregate==='models').length,1,'local body filtering adds no directory or supplier request');
 assert(source.calls.some(call=>call.rawIds.some(id=>id.startsWith('sedan-'))),'unsuitable known cohorts remain in the broad tail');
});

test('observed raw body candidates preserve fullwidth and repeated-space labels before final filtering',t=>{
 const index=knowledge([]),rows=[raw('suv-width',{BODY_TYPE:'ＣＲＯＳＳＯＶＥＲ'}),raw('wagon-space',{BODY_TYPE:'station  wagon'}),raw('sedan',{BODY_TYPE:'sedan'}),raw('body-empty')];
 const source=oracle(rows,index);t.after(source.close);
 for(const [selection,id] of [['suv','suv-width'],['wagon','wagon-space']]){
  const body=buildJapanBodyCandidatePlan({selection,index,editorial:emptyEditorial,observedSourceFields:['BODY_TYPE']});
  const result=resolveJapanSourceSelection({body,sourceModels:source.sourceModels,directoryComplete:true});assert(result.selection);assert(result.complete);
  const filter=ajesResultFilter({market:'japan',bodyType:selection});
  const read=source.read({table:'stats',sourceSelection:result.selection as AjesSourceSelection,sourceSelectionMode:'literal'});
  assert.deepEqual(read.items.filter(filter.matches).map(row=>row.id),['ajes-stats-'+id]);
 }
});

test('a manual body ID retains a local horsepower override outside every body donor cohort',async t=>{
 const powerFact=fact('Toyota','POWER ONLY',120);delete powerFact.values.bodyType;delete powerFact.constraints.bodyType;delete powerFact.sources.bodyType;
 const index=knowledge([powerFact]),editorial={revision:'body-manual',entries:{'ajes-stats-body-edited':{
  id:'ajes-stats-body-edited',market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:'body-edited',status:'visible',specifications:{bodyType:'suv'},
 }}} as unknown as CatalogEditorialIndex;
 const rows=[raw('body-edited',{MODEL_NAME:'POWER ONLY',PW:'400'}),raw('unedited-same-model',{MODEL_NAME:'POWER ONLY',PW:'400'}),raw('supplier-only')];
 const source=oracle(rows,index,editorial);t.after(source.close);
 const power=buildJapanPowerCandidatePlan({powerTo:160,index,editorial}),body=buildJapanBodyCandidatePlan({selection:'suv',index,editorial,observedSourceFields:[]});
 assert(!body.models.some(cohort=>cohort.modelKey===modelKey('Toyota','POWER ONLY')));assert.deepEqual(body.ids,['body-edited']);
 const resolved=resolveJapanSourceSelection({power,body,sourceModels:source.sourceModels,directoryComplete:true});assert(resolved.selection);
 const filter=ajesResultFilter({market:'japan',bodyType:'suv',powerTo:160});
 const result=source.read({table:'stats',powerTo:160,sourceSelection:resolved.selection!,sourceSelectionMode:'literal',sourcePhase:'k'});
 const accepted=result.items.filter(filter.matches);assert.deepEqual(accepted.map(row=>row.id),['ajes-stats-body-edited']);
 assert.equal(japanLocalPowerHp(accepted[0]),120);assert.equal(resolved.complete,false);
 assert.deepEqual(source.calls[0].rawIds,['body-edited'],'only the edited canonical identity needs the manual body exception');
});

test('a small Mazda 3 donor keeps its source make scope and cannot assign local power to an unrelated BMW M3',t=>{
 const index=knowledge([fact('Mazda','3',150)]);
 const mazda=raw('mazda-local',{MARKA_NAME:'MAZDA',MODEL_NAME:'3',PW:'400'});
 const bmw=raw('bmw-short-token',{MARKA_NAME:'BMW',MODEL_NAME:'M3',PW:'400'});
 const source=oracle([mazda,bmw],index);t.after(source.close);
 const filter=ajesResultFilter({market:'japan',powerTo:160});
 const local=source.admit(mazda),unrelated=source.admit(bmw);assert(local);assert(unrelated);
 assert.equal(japanLocalPowerHp(local),150);assert.equal(filter.matches(local),true);
 assert.equal(japanSupplierPower(unrelated)?.hp,400);assert.equal(filter.matches(unrelated),false);
 const power=buildJapanPowerCandidatePlan({powerTo:160,index,editorial:emptyEditorial});
 const resolved=resolveJapanSourceSelection({power,sourceModels:source.sourceModels,directoryComplete:true});assert(resolved.selection);assert(resolved.complete);
 const result=source.read({table:'stats',powerTo:160,sourceSelection:resolved.selection,sourceSelectionMode:'literal',sourcePhase:'k'});
 assert.deepEqual(source.calls[0].rawIds,[mazda.ID],'a short model token must retain its source make while that complete predicate fits');
 assert.deepEqual(result.items.filter(filter.matches).map(offer=>offer.id),[local.id]);
});

for(const count of [25,50,100])test(`${count} mixed-make annual cohorts stay complete under literal selection or its bounded size fallback`,async t=>{
 const makes=['TOYOTA','HONDA','NISSAN','SUZUKI','MAZDA','SUBARU','MITSUBISHI','DAIHATSU','AUDI','BMW'];
 const facts=Array.from({length:count},(_,i)=>({...fact(makes[i%makes.length],'MODEL '+Math.floor(i/makes.length),150),year:2008+i%19}));
 const index=knowledge(facts),rows=facts.flatMap((entry,i)=>[
  raw('cohort-'+i,{MARKA_NAME:entry.make,MODEL_NAME:entry.model,YEAR:entry.year,PW:'350',FINISH:1000000-i}),
  // A broad size fallback may contain the same raw model/year under another
  // make. Its lack of matching local evidence must still reject PW350.
  raw('foreign-'+i,{MARKA_NAME:'LEXUS',MODEL_NAME:entry.model,YEAR:entry.year,PW:'350',FINISH:2000000-i}),
 ]);
 const source=oracle(rows,index);t.after(source.close);
 const power=buildJapanPowerCandidatePlan({powerTo:160,index,editorial:emptyEditorial});
 const resolved=resolveJapanSourceSelection({power,sourceModels:source.sourceModels,directoryComplete:true});assert(resolved.selection);assert(resolved.complete);
 const clock={now:Date.parse(observedAt)};t.mock.method(Date,'now',()=>clock.now);
 const query:AjesQuery={table:'stats',sort:'totalRubDesc',powerTo:160};
 const client=await directorySourceSelection(clock,source.sourceModels,query=>source.read(query,true));
 const selected=await client.read(query,{market:'japan',powerTo:160},{calculationIndex:index,editorial:emptyEditorial});
 if(selected.query.sourceSelection){
  assert.equal(selected.query.sourceSelectionMode,'literal');assert.equal(selected.sourceScopeComplete,true);assert.equal(selected.selectionIncomplete,false);
 }else{
  assert.throws(()=>ajesQuery({...query,sourceSelection:resolved.selection,sourceSelectionMode:'literal',sourcePhase:'k'},index),JapanSourceSelectionTooLarge,
   'only the unchanged encoded-size boundary may trigger this fixture fallback');
  assert.equal(selected.query,query);assert.equal(selected.sourceScopeComplete,false);assert.equal(selected.selectionIncomplete,true);
  assert.equal(selected.diagnostic?.reason,'plan_unresolved');
 }
 const filter=ajesResultFilter({market:'japan',powerTo:160});
 const {actual}=await drainPowerPages(source,rows,selected.query,selected.query.sourceSelection,filter,index);
 const candidateIds=new Set(source.calls.flatMap(call=>call.rawIds));
 for(let i=0;i<count;i++)assert(candidateIds.has('cohort-'+i),'no size fallback may truncate an original exact make/model/year candidate');
 for(const row of rows.filter(row=>row.ID.startsWith('foreign-')))assert.equal(filter.matches(source.admit(row)!),false,'a broad candidate cannot assign donor power to an unrelated make');
 const expected=rows.map(source.admit).filter((row):row is NonNullable<ReturnType<typeof source.admit>>=>Boolean(row)&&filter.matches(row)).sort(order('totalRubDesc'));
 assert.equal(actual.length,count);assert.deepEqual(actual.map(row=>row.id),expected.map(row=>row.id));
 const selectedMake=source.read({...selected.query,make:'TOYOTA',pageSize:48,...(selected.query.sourceSelection?{sourcePhase:'k' as const}:{})});
 assert(selectedMake.items.every(row=>row.make==='TOYOTA'),'the explicit outer make filter is preserved');
 assert(source.calls[source.calls.length-1].sql.includes("marka_name='TOYOTA'"));
});
