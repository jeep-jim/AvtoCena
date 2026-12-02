import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {ajesQuery,ajesSourceCacheSql,AjesInputError} from '../apps/web/lib/catalog/ajes-query';
import {createAjesClient} from '../apps/web/lib/catalog/ajes-client';
import {AjesUnavailable} from '../apps/web/lib/catalog/ajes-access-policy';
import {readAjesChassisDirectory} from '../apps/web/lib/catalog/ajes-chassis-directory';
import {checkedAjesChassisCodes} from '../apps/web/lib/catalog/ajes-chassis-protocol';
import {parseAjesChassisCodes} from '../apps/web/lib/catalog/ajes-chassis-parser';
import {checkedJapanChassisOptions,changedJapanChassisScope,japanChassisOptionsQuery} from '../apps/web/lib/catalog/japan-chassis-options';
import {ajesQueryCacheLocation} from '../apps/web/lib/catalog/ajes-query-cache';
import {publicAjesReadReceipt} from '../apps/web/lib/catalog/ajes-read-receipt';

const selection={make:'HONDA',model:'N BOX'};
const now=()=>new Date().toISOString();
const page=(codes:string[],number=1,extra={})=>({items:[],chassis:codes.map(code=>({code,total:1})),page:number,pageSize:500,received:codes.length,rejected:0,stale:false,observedAt:now(),...extra});

test('chassis projection requires a bounded selected make and model and preserves the existing listing SQL',()=>{
 const q=ajesQuery({...selection,aggregate:'chassis'});
 assert.equal(q.kind,'chassis');assert.equal(q.table,'stats');assert.equal(q.pageSize,500);
 assert.match(q.sql,/^select kuzov, count\(\*\) from stats where /);
 assert.match(q.sql,/marka_name='HONDA' and \(model_name='N BOX'\)/);
 assert.match(q.sql,/ group by kuzov order by kuzov limit 0,500$/);
 assert.doesNotMatch(q.sql,/select \*/);
 for(const input of [{aggregate:'chassis'},{aggregate:'chassis',make:'HONDA'},{aggregate:'chassis',model:'N BOX'},
  {...selection,aggregate:'chassis',table:'main'},{...selection,aggregate:'chassis',chassis:'JF1'},
  {...selection,aggregate:'chassis',model:"N BOX' OR 1=1"},{...selection,aggregate:'chassis',model:Array.from({length:21},(_,i)=>'MODEL '+i).join('|')}]){
  assert.throws(()=>ajesQuery(input),AjesInputError);
 }
 const listing=ajesQuery({...selection,chassis:'DBA-JF1'});
 assert.equal(listing.kind,'list');assert.match(listing.sql,/kuzov='DBA-JF1'/);
 const resolved=ajesQuery({make:'HONDA',resolvedModels:{exact:['N BOX','N BOX PLUS'],families:[]},aggregate:'chassis'});
 assert.match(resolved.sql,/model_name in \('N BOX','N BOX PLUS'\)/);
});

test('source chassis parser preserves real code spellings and validates unknown, duplicate and malformed rows',()=>{
 assert.deepEqual(parseAjesChassisCodes([{KUZOV:'DBA-JF1','COUNT(*)':'4'},{kuzov:'JF2',count:2},{KUZOV:null,TAG1:1}]),[
  {code:'DBA-JF1',total:4},{code:'JF2',total:2},{code:'',total:1,sourceCode:null},
 ]);
 for(const rows of [[{KUZOV:'JF1',count:-1}],[{KUZOV:'JF1',count:1.5}],[{count:1}],[{KUZOV:{bad:'shape'},count:1}],
  [{KUZOV:[],count:1}],[{KUZOV:'JF1',count:1},{KUZOV:'JF1',count:2}]])assert.throws(()=>parseAjesChassisCodes(rows));
 assert.equal(checkedAjesChassisCodes([{code:'JF1',total:1,extra:true}],1),false);
 assert.equal(checkedAjesChassisCodes([{code:'JF1',total:1}],2),false);
});

test('source group identity validates optional provenance and retains the legacy cache format',()=>{
 assert.equal(checkedAjesChassisCodes([{code:'JF1',total:1},{code:'',total:2}],2),true);
 assert.equal(checkedAjesChassisCodes([{code:'',total:1,sourceCode:null},{code:'',total:2},
  {code:'JF1',total:3},{code:'JF1',total:4,sourceCode:' JF1 '}],4),true);
 for(const sourceCode of [123,undefined,{},'JF2',"JF1' OR 1=1",null]){
  assert.equal(checkedAjesChassisCodes([{code:'JF1',total:1,sourceCode}],1),false);
 }
 assert.equal(checkedAjesChassisCodes([{code:'JF1',total:1},{code:'JF1',total:2,sourceCode:'JF1'}],2),false);
 assert.equal(checkedAjesChassisCodes([{code:'',total:1,sourceCode:null},{code:'',total:2,sourceCode:null}],2),false);
 assert.equal(checkedAjesChassisCodes([{code:'JF1',total:1,sourceCode:' JF1 ',extra:true}],1),false);
});

test('actual shared client keeps visitor IP, quota, exact names, receipt and warm-cache behavior',async()=>{
 let reads=0,reserves=0,enabled=0;
 const client=createAjesClient({password:()=> 'private-fixture',assertEnabled:async()=>{enabled++;},reserve:async(table,kind)=>{assert.equal(table,'stats');assert.equal(kind,'chassis');reserves++;},fetcher:async url=>{
  reads++;const u=new URL(String(url));assert.equal(u.searchParams.get('ip'),'203.0.113.6');assert.match(u.searchParams.get('sql')!,/select kuzov, count\(\*\)/);
  return Response.json([{KUZOV:'JF1',TAG1:'1'},{KUZOV:'DBA-JF2',TAG1:'2'},{KUZOV:null,TAG1:'3'}]);
 }});
 const first=await client.read({...selection,aggregate:'chassis'},'203.0.113.6');
 assert.equal(first.chassis.length,3);assert.deepEqual(first.items,[]);assert.equal(first.sourceReceipt.kind,'chassis');assert.ok(publicAjesReadReceipt(first.sourceReceipt));
 const result=await readAjesChassisDirectory(client,selection,'203.0.113.6');
 assert.deepEqual(result.codes,['DBA-JF2','JF1']);assert.equal(result.complete,true);assert.equal(result.stale,false);
 assert.equal(reads,1);assert.equal(reserves,1);assert.ok(enabled>1);
 assert.equal(publicAjesReadReceipt({...first.sourceReceipt,table:'main'}),undefined);
 assert.equal(publicAjesReadReceipt({...first.sourceReceipt,pageSize:24}),undefined);
});

// Synthetic source-shape regressions, not captured FIT supplier responses.
// Exercise the real parser, source client, cache and directory together: a
// rendered card's code cannot be used as proof that this directory is complete.
test('source normalization regression: null and distinct blank groups retain valid GS6 and raw cache proof',async()=>{
 const input={make:'HONDA',model:'FIT'},raw=[
  {KUZOV:null,TAG1:'1'},{KUZOV:'',TAG1:'2'},{KUZOV:' ',TAG1:'3'},{KUZOV:'\t',TAG1:'4'},
  {KUZOV:'GS6',TAG1:'5'},{KUZOV:' GS6 ',TAG1:'6'},{KUZOV:'\tGS6\t',TAG1:'7'},
 ];
 let reads=0,reserves=0;const saved=new Map<string,any>();
 const client=createAjesClient({password:()=> 'fixture',assertEnabled:async()=>{},reserve:async(table,kind)=>{
  assert.equal(table,'stats');assert.equal(kind,'chassis');reserves++;
 },readQuery:async sql=>saved.get(sql)??null,saveQuery:async(sql,value)=>{saved.set(sql,JSON.parse(JSON.stringify(value)));},fetcher:async url=>{
  reads++;const query=new URL(String(url));assert.equal(query.searchParams.get('ip'),'203.0.113.6');
  assert.equal(query.searchParams.get('sql'),ajesQuery({...input,aggregate:'chassis'}).sql);
  return Response.json(raw);
 }});
 const first=await client.read({...input,aggregate:'chassis'},'203.0.113.6');
 assert.equal(first.received,raw.length);assert.equal(first.chassis.length,raw.length);assert.equal(first.rejected,0);
 assert.deepEqual(first.chassis.map((row:any)=>row.code),['','','','','GS6','GS6','GS6']);
 assert.equal(checkedAjesChassisCodes(first.chassis,first.received),true);
 const receipt=publicAjesReadReceipt(first.sourceReceipt)!;
 assert.ok(receipt);assert.equal(receipt.kind,'chassis');assert.equal(receipt.table,'stats');assert.equal(receipt.page,1);
 assert.equal(receipt.pageSize,500);assert.equal(receipt.supplierAttempted,true);assert.equal(receipt.outcome,'fresh');
 const result=await readAjesChassisDirectory(client,input,'203.0.113.7');
 assert.deepEqual(result,{codes:['GS6'],observedAt:first.observedAt,stale:false,complete:true});
 assert.equal(reads,1);assert.equal(reserves,1);
 await new Promise<void>(resolve=>setImmediate(resolve));
 const stored=saved.get(ajesSourceCacheSql(ajesQuery({...input,aggregate:'chassis'}).sql));
 assert.ok(stored);assert.equal(stored.received,raw.length);assert.equal(stored.chassis.length,raw.length);
 assert.equal(checkedAjesChassisCodes(stored.chassis,stored.received),true);
 let cachedReads=0,cachedReserves=0;
 const restored=createAjesClient({password:()=> 'fixture',assertEnabled:async()=>{},reserve:async()=>{cachedReserves++;},
  readQuery:async sql=>saved.get(sql)??null,fetcher:async()=>{cachedReads++;throw Error('unexpected_supplier_read');}});
 const cached=await restored.read({...input,aggregate:'chassis'},'203.0.113.8');
 assert.equal(cached.received,raw.length);assert.equal(cached.observedAt,first.observedAt);
 assert.equal(publicAjesReadReceipt(cached.sourceReceipt)?.supplierAttempted,false);
 assert.deepEqual(await readAjesChassisDirectory(restored,input,'203.0.113.8'),result);
 assert.equal(cachedReads,0);assert.equal(cachedReserves,0);
});

test('source normalization regression: a full raw page continues despite blank and trim-equivalent option groups',async()=>{
 const input={make:'HONDA',model:'FIT'},raw=[
  {KUZOV:null,count:1},{KUZOV:'',count:2},{KUZOV:' ',count:3},{KUZOV:' GS6 ',count:4},
  ...Array.from({length:496},(_,i)=>({KUZOV:`CODE${String(i).padStart(4,'0')}`,count:1})),
 ];
 const calls:string[]=[];let reserves=0;
 const client=createAjesClient({password:()=> 'fixture',assertEnabled:async()=>{},reserve:async()=>{reserves++;},fetcher:async url=>{
  const sql=new URL(String(url)).searchParams.get('sql')!;calls.push(sql);
  assert.ok(calls.length<=2,'directory must stay within these two requested pages');
  assert.equal(sql,ajesQuery({...input,aggregate:'chassis',page:calls.length}).sql);
  return Response.json(calls.length===1?raw:[{KUZOV:'GS6',count:5},{KUZOV:'\t',count:1},{KUZOV:'Z-END',count:1}]);
 }});
 const first=await client.read({...input,aggregate:'chassis'},'203.0.113.6');
 assert.equal(first.received,500);assert.equal(first.chassis.length,500);
 const result=await readAjesChassisDirectory(client,input,'203.0.113.6');
 assert.equal(result.codes.length,498);assert.equal(new Set(result.codes).size,result.codes.length);
 assert.equal(result.codes.filter(code=>code==='GS6').length,1);assert.ok(result.codes.includes('Z-END'));
 assert.ok(result.codes.every(Boolean));assert.equal(result.complete,true);assert.equal(result.stale,false);
 assert.equal(calls.length,2);assert.equal(reserves,2);
});

test('source normalization regression: repeated raw groups across pages still fail through the real client',async()=>{
 const raw=[{KUZOV:null,count:1},{KUZOV:'',count:2},{KUZOV:' GS6 ',count:3},
  ...Array.from({length:497},(_,i)=>({KUZOV:`CODE${String(i).padStart(4,'0')}`,count:1}))];
 let reads=0;
 const client=createAjesClient({password:()=> 'fixture',assertEnabled:async()=>{},reserve:async()=>{},fetcher:async()=>{
  reads++;assert.ok(reads<=2);return Response.json(raw);
 }});
 await assert.rejects(()=>readAjesChassisDirectory(client,{make:'HONDA',model:'FIT'},'203.0.113.6'),/directory_page_repeated/);
 assert.equal(reads,2);
});

test('source normalization regression: malformed or repeated raw groups cannot become a cached successful subset',async()=>{
 for(const bad of [{bad:'shape'},[],undefined,'GS6']){
  let reads=0,saves=0;const failures:any[]=[];
  const client=createAjesClient({password:()=> 'fixture',assertEnabled:async()=>{},reserve:async()=>{},
   saveQuery:async()=>{saves++;},saveRequestFailure:async value=>{failures.push(value);},fetcher:async()=>{
    reads++;return Response.json([{KUZOV:'GS6',count:1},{KUZOV:bad,count:2}]);
   }});
  await assert.rejects(()=>client.read({make:'HONDA',model:'FIT',aggregate:'chassis'},'203.0.113.6'),(error:any)=>{
   assert.ok(error instanceof AjesUnavailable);assert.equal(error.reason,'invalid_response');
   const receipt=publicAjesReadReceipt(error.sourceReceipt)!;assert.ok(receipt);
   assert.equal(receipt.kind,'chassis');assert.equal(receipt.supplierAttempted,true);assert.equal(receipt.outcome,'unavailable');return true;
  });
  await new Promise<void>(resolve=>setImmediate(resolve));
  assert.equal(reads,1);assert.equal(saves,0);assert.equal(failures.length,1);
  assert.equal(failures[0].responseValidation.phase,'aggregate_shape');
 }
});

test('an unselected chassis directory fails before client, credentials or quota access',async()=>{
 let reads=0;const client={read:async()=>{reads++;return page([]);}};
 await assert.rejects(()=>readAjesChassisDirectory(client,{},'203.0.113.1'),AjesInputError);
 await assert.rejects(()=>readAjesChassisDirectory(client,{make:'Honda'},'203.0.113.1'),AjesInputError);
 assert.equal(reads,0);
});

test('chassis names continue past 500 only for the same selection and reject repeated directory pages',async()=>{
 const calls:any[]=[];
 const first=Array.from({length:500},(_,i)=>`CODE${String(i).padStart(4,'0')}`);
 const result=await readAjesChassisDirectory({read:async input=>{calls.push(input);return input.page===1?page(first):page(['Z-END'],2);}},selection,'203.0.113.1');
 assert.equal(result.codes.length,501);assert.equal(result.complete,true);assert.deepEqual(calls.map(x=>x.page),[1,2]);
 assert.ok(calls.every(x=>x.make==='HONDA'&&x.model==='N BOX'&&x.aggregate==='chassis'));
 await assert.rejects(()=>readAjesChassisDirectory({read:async input=>page(first,input.page)},selection,'203.0.113.1'),/directory_page_repeated/);
});

test('a stale or partial names page retains its source date and cannot trigger a further supplier page',async()=>{
 for(const extra of [{stale:true},{partial:true}]){
  let reads=0;const date=new Date(Date.now()-3600_000).toISOString();
  const result=await readAjesChassisDirectory({read:async()=>{reads++;return page(Array.from({length:500},(_,i)=>'C'+i),1,{...extra,observedAt:date});}},selection,'203.0.113.1');
  assert.equal(reads,1);assert.equal(result.stale,true);assert.equal(result.complete,false);assert.equal(result.observedAt,date);
 }
});

test('chassis directory stops explicitly at its finite names budget without claiming a complete list',async()=>{
 let reads=0;
 await assert.rejects(()=>readAjesChassisDirectory({read:async input=>{reads++;return page(Array.from({length:500},(_,i)=>`C${input.page}-${i}`),input.page);}},selection,'203.0.113.1'),/directory_too_large/);
 assert.equal(reads,10);
});

test('empty first chassis page still requires the existing zero COUNT proof and cannot cache a false absence',async()=>{
 let reads=0;
 const client=createAjesClient({password:()=> 'fixture',assertEnabled:async()=>{},reserve:async()=>{},fetcher:async url=>{
  reads++;return Response.json(new URL(String(url)).searchParams.get('sql')!.startsWith('select count(*)')?[{TAG0:4}]:[]);
 }});
 await assert.rejects(()=>client.read({...selection,aggregate:'chassis'},'203.0.113.1'),/empty_response/);assert.equal(reads,2);
 const zero=createAjesClient({password:()=> 'fixture',assertEnabled:async()=>{},reserve:async()=>{},fetcher:async url=>Response.json(new URL(String(url)).searchParams.get('sql')!.startsWith('select count(*)')?[{TAG0:0}]:[])});
 const result=await zero.read({...selection,aggregate:'chassis'},'203.0.113.1');assert.equal(result.emptyPageEvidence.kind,'chassis');assert.deepEqual(result.chassis,[]);
});

test('chassis cache uses sixteen fixed names slots and cannot evict vehicle pages or counts',()=>{
 const names=ajesQuery({...selection,aggregate:'chassis'}).sql;
 const location=ajesQueryCacheLocation(names);
 assert.match(location.key,/\/directories\/chassis-(?:[0-9]|1[0-5])\.json$/);
 assert.notEqual(location.key,location.legacy);
 assert.notEqual(location.key,ajesQueryCacheLocation(ajesQuery(selection).sql).key);
 assert.notEqual(location.key,ajesQueryCacheLocation(ajesQuery({...selection,aggregate:'count'}).sql).key);
 assert.notEqual(location.hash,ajesQueryCacheLocation(ajesQuery({...selection,model:'FIT',aggregate:'chassis'}).sql).hash);
});

test('public chassis options keep literal codes and query scope while rejecting invalid responses',()=>{
 const valid={version:1,codes:['JF1','DBA-JF2'],observedAt:now(),stale:false,complete:true};
 assert.deepEqual(checkedJapanChassisOptions(valid),valid);
 for(const bad of [{...valid,codes:['JF1','JF1']},{...valid,codes:['']},{...valid,stale:true},{...valid,observedAt:'no'}])assert.equal(checkedJapanChassisOptions(bad),null);
 assert.equal(japanChassisOptionsQuery('Honda',''),null);assert.equal(japanChassisOptionsQuery('','N BOX'),null);
 const q=new URLSearchParams(japanChassisOptionsQuery('Honda','N BOX|FIT')!);assert.equal(q.get('market'),'japan');assert.equal(q.get('model'),'N BOX|FIT');
 const base={make:'Honda',model:'N BOX',market:'japan',stock:'',chassis:'JF1',city:'Test',budget:'1000000'};
 for(const next of [{...base,make:'Toyota'},{...base,model:'FIT'},{...base,market:'china'},{...base,stock:'green'}])assert.deepEqual(changedJapanChassisScope(base,next),{...next,chassis:''});
 assert.equal(changedJapanChassisScope(base,base),base);
 assert.equal(changedJapanChassisScope(base,{...base,budget:'2000000'}).chassis,'JF1');
});

const require=createRequire(import.meta.url);
async function route(){
 const stubs:Record<string,string>={
  'next/server':"export const NextResponse={json:(body,init)=>Response.json(body,init)};",
  '@/lib/catalog/ajes-catalog':"export const readAjesChassis=async params=>{globalThis.__chassisRoute.calls.push(params);if(globalThis.__chassisRoute.fail)throw globalThis.__chassisRoute.fail;return globalThis.__chassisRoute.result;};",
 };
 const built=await build({entryPoints:['apps/web/app/api/catalog/source-chassis/route.ts'],bundle:true,platform:'node',format:'cjs',write:false,tsconfig:'apps/web/tsconfig.json',plugins:[{name:'source-chassis-route',setup(b){b.onResolve({filter:/.*/},a=>a.path in stubs?{path:a.path,namespace:'stub'}:undefined);b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:stubs[a.path]}));}}]});
 const module={exports:{} as any};new Function('require','module','exports',built.outputFiles[0].text)(require,module,module.exports);return module.exports;
}
test('public endpoint rejects missing/other-market selection before reads and passes only make/model',async()=>{
 const state={calls:[] as unknown[],result:{codes:['JF1'],observedAt:now(),stale:false,complete:true}};(globalThis as any).__chassisRoute=state;
 try{
  const api=await route();
  for(const query of ['market=china&make=Honda&model=N+BOX','market=japan','market=japan&make=Honda','market=japan&make=Honda&model=N+BOX&stock=green','market=japan&make=Honda&model=%27']){
   const response=await api.GET(new Request('https://fixture.invalid/api/catalog/source-chassis?'+query));assert.equal(response.status,400);
  }
  assert.equal(state.calls.length,0);
  const response=await api.GET(new Request('https://fixture.invalid/api/catalog/source-chassis?market=japan&make=Honda&model=N+BOX&city=Private&budget=20&table=main'));
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(state.calls,[{market:'japan',make:'Honda',model:'N BOX'}]);
  assert.deepEqual(await response.json(),{version:1,...state.result});
 }finally{delete (globalThis as any).__chassisRoute;}
});
