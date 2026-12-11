import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {isAjesGroupedCountSummary} from '../apps/web/lib/catalog/ajes-grouped-count-proof';
import {ajesRequestedCountQueryHash} from '../apps/web/lib/catalog/ajes-census';

const require=createRequire(import.meta.url);
const epoch='e'.repeat(64);
const params={market:'japan',drive:'awd',city:'Новокузнецк'};
const fields='ID MARKA_NAME MODEL_NAME YEAR GRADE KUZOV ENG_V PRIV KPP TIME PW STATUS COLOR BODY_TYPE VEHICLE_CATEGORY FUEL AUCTION_TYPE'.split(' ');
const schemaFields='ID MARKA_NAME MODEL_NAME YEAR AUCTION_TYPE GRADE PRIV KUZOV STATUS FINISH ENG_V PW KPP TIME COLOR'.split(' ');
function cohort(patch:Record<string,string>={}){
 const row:Record<string,string>={ID:'',MARKA_NAME:'HONDA',MODEL_NAME:'CR-V',YEAR:'2023',GRADE:'4WD 特別',KUZOV:'RE4',ENG_V:'2000',
  PRIV:'4WD',KPP:'AT',TIME:'P',PW:'150',STATUS:'Sold',COLOR:'WHITE',BODY_TYPE:'',VEHICLE_CATEGORY:'',FUEL:'',AUCTION_TYPE:'2',...patch};
 return 'U|'+fields.map(field=>Buffer.from(row[field]).toString('hex').toUpperCase()).join('|');
}
const knownLow=cohort({PRIV:'FF'}),knownHigh=cohort({PRIV:'4WD'});
const nativeA=cohort(),nativeB=cohort({COLOR:'RED'});
const extrema=(values:string[])=>[...values].sort((a,b)=>Buffer.compare(Buffer.from(a),Buffer.from(b)));
function sourceRows(){
 const known=extrema([knownLow,knownHigh]);
 return [
  {tag0:'4',tag1:'K0',tag2:known[0],tag3:known.at(-1)},
  {tag0:'8',tag1:'K1',tag2:known[0],tag3:known.at(-1)},
  {tag0:'3',tag1:nativeA,tag2:nativeA,tag3:nativeA},
  {tag0:'2',tag1:nativeB,tag2:nativeB,tag3:nativeB},
 ];
}
let compiled:Promise<string>|undefined;
function bundle(){
 return compiled??=(async()=>{
  const client=path.resolve('apps/web/lib/catalog/ajes-client.ts');
  const stubs:Record<string,string>={
   'server-only':'',
   './ajes-runtime':`import {createAjesClient} from ${JSON.stringify(client)};
    const state=globalThis.__japanGroupedReader;
    const client=createAjesClient(state.dependencies);
    export const ajesClient={...client,readGroupedCount:async(...args)=>{
     state.programs.push(args[0]);const result=await client.readGroupedCount(...args);state.receipts.push(result.sourceReceipt);return result;
    }};
    state.client=client;`,
   '../data':`const state=globalThis.__japanGroupedReader;
    export const getJsonStorage=()=>({readJson:async(key)=>{state.fxReads.push(key);if(key!=='fees/exchange-rates.json')throw Error('unexpected storage');return state.fx;}});
    export function getDataRoot(){throw Error('unexpected data root');}
    export async function readDataJson(){throw Error('unexpected data read');}
    export async function mutateDataJson(){throw Error('unexpected data mutation');}`,
  };
  const built=await build({stdin:{contents:`export {readJapanDriveGroupedCount} from './apps/web/lib/catalog/ajes-drive-grouped-count';
   export {unavailableAjesCountResult,readAjesScalarCount,readAjesGroupedCount} from './apps/web/lib/catalog/ajes-count-unavailable';`,
   resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',write:false,packages:'external',tsconfig:'apps/web/tsconfig.json',
   plugins:[{name:'grouped-reader-transports',setup(b){
    b.onResolve({filter:/.*/},args=>args.path in stubs?{path:args.path,namespace:'fixture'}:undefined);
    b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:stubs[args.path],resolveDir:process.cwd()}));
   }}]});
  return built.outputFiles[0].text;
 })();
}
async function fixture(){
 const snapshot={editorial:{revision:'fixture',entries:{}},calculationIndex:{models:{},digest:'d'.repeat(64)}};
 const state={fetches:0,reservations:0,persisted:0,schemaReads:[] as string[],programs:[] as any[],receipts:[] as any[],fxReads:[] as string[],
  fx:{rates:[{currency:'JPY',rateSource:'cbr',rateDate:'2026-12-10',cbrRate:60,nominal:100}]} as any,
  rows:sourceRows() as any,body:null as string|null,status:200,fields:schemaFields as string[]|null,enabled:true,
  snapshot,revision:'fixture',wait:null as Promise<void>|null,dependencies:{} as any,client:null as any};
 state.dependencies={
  calculationIndex:()=>snapshot.calculationIndex,password:()=> 'fixture-secret',assertEnabled:async()=>{if(!state.enabled)throw Error('owner_disabled');},
  reserve:async(table:string,kind:string)=>{assert.equal(table,'stats');assert.equal(kind,'count');state.reservations++;},
  endpoint:()=> 'https://fixture-provider.invalid/api/',
  readQuery:async(sql:string)=>{
   if(sql.startsWith('select count(*)'))return null;
   state.schemaReads.push(sql);const limit=/limit 0,(24|48)$/.exec(sql);
   assert.ok(limit,'only existing first-page 24/48 source metadata can be read');
   if(!state.fields)return null;
   return {schemaVersion:2,items:[{id:'schema-fixture',table:'stats'}],page:1,pageSize:Number(limit[1]),sourceFields:state.fields,
    received:1,rejected:0,stale:false,partial:false,observedAt:new Date().toISOString()};
  },
  saveQuery:async()=>{state.persisted++;},
  fetcher:async(input:URL,options:any)=>{
   state.fetches++;const url=new URL(String(input));
   assert.equal(url.origin,'https://fixture-provider.invalid');assert.deepEqual([...url.searchParams.keys()],['ip','json','code']);
   assert.equal(url.searchParams.get('code'),'fixture-secret');assert.equal(url.searchParams.get('ip'),'203.0.113.23');
   assert.equal(options.method,'POST');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');assert.ok(options.signal);
   const body=new URLSearchParams(options.body);assert.deepEqual([...body.keys()],['sql']);
   assert.match(body.get('sql')!,/^select count\(\*\),/);assert.match(body.get('sql')!,/group by bucket limit 500$/);
   assert.doesNotMatch(body.get('sql')!,/@@|select \*|\bjoin\b|\bunion\b/i);
   assert.ok(Buffer.byteLength(options.body)<=256*1024);
   await state.wait;
   return state.body===null?Response.json(state.rows,{status:state.status}):new Response(state.body,{status:state.status});
  },
 };
 const module={exports:{} as any};
 (globalThis as any).__japanGroupedReader=state;
 try{new Function('require','module','exports',await bundle())(require,module,module.exports);}
 finally{delete (globalThis as any).__japanGroupedReader;}
 const read=(input:Record<string,unknown>=params)=>module.exports.readJapanDriveGroupedCount(input,{table:'stats',drive:'awd'},snapshot,epoch,
  '203.0.113.23',async()=>{if(state.revision!==snapshot.editorial.revision)throw Error('evidence_changed');});
 return {state,read,api:module.exports};
}

test('real grouped reader uses one native POST, accepts warm receipts, and lazily reads stored JPY once per evaluation',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-11T03:00:00Z')});
 const {state,read}=await fixture();
 const first=await read();
 assert.ok(isAjesGroupedCountSummary(first));assert.equal(first.total,13);
 assert.equal(first.countProof.sourceTotal,17);assert.equal(first.countProof.sqlAdmittedTotal,8);assert.equal(first.countProof.nativeAdmittedTotal,5);
 assert.equal(first.countProof.groupingWitness,'binary-extrema');
 assert.deepEqual([first.countProof.coverage,first.countProof.sourceGroupLimit,first.countProof.observedGroups],['complete-single-group-response',500,4]);
 assert.equal(first.countProof.requestedQueryHash,ajesRequestedCountQueryHash(params));
 assert.equal(first.countProof.queryHash,createHash('sha256').update(state.programs[0].sql).digest('hex'));
 assert.equal(state.fetches,1);assert.equal(state.reservations,1);assert.equal(state.persisted,0);assert.equal(state.schemaReads.length,2);
 assert.deepEqual(state.fxReads,['fees/exchange-rates.json']);
 assert.equal(state.receipts[0].supplierAttempted,true);assert.equal(state.receipts[0].pageSize,500);
 const warm=await read();
 assert.deepEqual(warm,first);assert.equal(state.fetches,1);assert.equal(state.reservations,1);
 assert.equal(state.receipts[1].supplierAttempted,false);assert.equal(state.receipts[1].outcome,'fresh');assert.equal(state.receipts[1].observedAt,first.observedAt);
 const another=await read({...params,city:'Омск'});
 assert.equal(another.total,13);assert.equal(state.fetches,1);assert.equal(another.observedAt,first.observedAt);
 assert.equal(another.countProof.requestedQueryHash,ajesRequestedCountQueryHash({...params,city:'Омск'}));
 assert.notEqual(another.countProof.requestedQueryHash,first.countProof.requestedQueryHash);
 t.mock.timers.tick(30*60_000-1);await read();assert.equal(state.fetches,1);
 t.mock.timers.tick(1);const fresh=await read();assert.equal(state.fetches,2);assert.equal(state.reservations,2);assert.notEqual(fresh.observedAt,first.observedAt);
 state.enabled=false;await assert.rejects(read(),/owner_disabled/);assert.equal(state.fetches,2);
});

test('missing or conflicting stored schema and unsupported filters never start an aggregate or discovery request',async()=>{
 for(const fields of [null,schemaFields.filter(field=>field!=='KUZOV'),[...schemaFields,'BODY_TYPE']]){
  const {state,read}=await fixture();state.fields=fields;
  assert.equal(await read(),null);assert.equal(state.fetches,0);assert.equal(state.reservations,0);assert.equal(state.fxReads.length,0);
  assert.equal(state.schemaReads.length,2);
 }
 const {state,read}=await fixture();
 for(const extra of [{powerTo:'160'},{fuel:'petrol'},{stock:'green'},{make:'Honda'},{hideSanctioned:'1'},{drive:'fwd'},{market:'china'}])
  assert.equal(await read({...params,...extra}),null);
 assert.equal(state.fetches,0);assert.equal(state.schemaReads.length,0);
});

test('binary extrema detect hidden prefix collisions and a malformed cohort cannot publish a count or cause a source walk',async()=>{
 const mutations=[
  (rows:any[])=>{rows[2].tag3=cohort({COLOR:'BLUE'});},
  (rows:any[])=>{rows[2].tag1=cohort({COLOR:'BLUE'});},
  (rows:any[])=>{rows.push({...rows[0],tag0:'17',tag1:null});},
  (rows:any[])=>{rows.at(-1).tag2=cohort({COLOR:'BLUE'});},
  (rows:any[])=>{rows.splice(0);},
  (rows:any[])=>{rows.push(...Array(496).fill(rows[0]));},
  (rows:any[])=>{rows[1].tag0='-8';},
  (rows:any[])=>{rows[2].tag1='U|GG';rows[2].tag2='U|GG';rows[2].tag3='U|GG';},
 ];
 for(const mutate of mutations){
  const {state,read}=await fixture();mutate(state.rows);
  assert.equal(await read(),null);
  assert.equal(await read(),null);
  assert.equal(state.fetches,1,'a repeated failed proof reuses the bounded source observation');
  assert.equal(state.reservations,1);assert.equal(state.persisted,0);
 }
});

test('source refusal has a distinct recoverable grouped receipt and keeps the native visitor cooldown',async()=>{
 const {state,read,api}=await fixture();state.body='bot fixture-secret';
 let caught:any;
 try{await read();}catch(error){caught=error;}
 assert.ok(caught);const result=api.unavailableAjesCountResult(caught);
 assert.equal(result.total,null);assert.equal(result.countSummary,null);assert.equal(result.countIncomplete,true);
 assert.equal(result.reason,'visitor_restricted');assert.equal(result.sourceReceipt.pageSize,500);
 assert.equal(result.sourceReceipt.supplierAttempted,true);
 await assert.rejects(read(),error=>{
  const later=api.unavailableAjesCountResult(error);
  return later?.reason==='visitor_restricted'&&later.sourceReceipt.supplierAttempted===false;
 });
 assert.equal(state.fetches,1);assert.equal(state.reservations,1);
 assert.ok(!JSON.stringify(result).includes('fixture-secret'));
});

test('HTTP access failures and local evidence changes remain blocking, and a caller cannot forge an opaque program',async()=>{
 const denied=await fixture();denied.state.status=403;denied.state.body='access denied';
 await assert.rejects(denied.read(),error=>error.reason==='http_403'&&denied.api.unavailableAjesCountResult(error)===null);
 const changed=await fixture();let release!:()=>void;changed.state.wait=new Promise(resolve=>{release=resolve;});
 const pending=changed.read();await new Promise(resolve=>setImmediate(resolve));changed.state.revision='changed';release();
 await assert.rejects(pending,/evidence_changed/);assert.equal(changed.state.fetches,1);
 const valid=await fixture();await valid.read();const before=valid.state.fetches;
 await assert.rejects(valid.state.client.readGroupedCount({...valid.state.programs[0]},'203.0.113.23'),/ajes_invalid_query/);
 assert.equal(valid.state.fetches,before);
});

test('known-only counts need no FX request, while unavailable stored JPY cannot create a native cohort count',async()=>{
 const known=await fixture();const rows=sourceRows();
 known.state.rows=[rows[0],rows[1]];
 const count=await known.read();assert.equal(count.total,8);assert.equal(known.state.fxReads.length,0);
 const unknown=await fixture();unknown.state.fx=null;
 assert.equal(await unknown.read(),null);assert.equal(unknown.state.fetches,1);assert.deepEqual(unknown.state.fxReads,['fees/exchange-rates.json']);
});
