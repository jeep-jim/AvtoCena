import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {AjesChassisParseError,parseAjesChassisCodes} from '../apps/web/lib/catalog/ajes-chassis-parser';
import {ajesChassisGroupKey,checkedAjesChassisCodes,type AjesChassisFailure} from '../apps/web/lib/catalog/ajes-chassis-protocol';
import {createAjesClient} from '../apps/web/lib/catalog/ajes-client';
import {readAjesChassisDirectory} from '../apps/web/lib/catalog/ajes-chassis-directory';
import {ajesQuery,ajesSourceCacheSql} from '../apps/web/lib/catalog/ajes-query';
import {publicAjesChassisFailure,publicAjesReadReceipt} from '../apps/web/lib/catalog/ajes-read-receipt';
import {sanitizeAjesResponseValidation,saveAjesRequestFailure,type AjesRequestDiagnostic} from '../apps/web/lib/catalog/ajes-request-diagnostic';

// All response bodies below are synthetic. The saved release93 failure did not
// retain its bad KUZOV value; these examples are not a reconstruction of it.
const selection={make:'HONDA',model:'FIT'};
const ip='203.0.113.31';
const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
const clone=(value:any)=>JSON.parse(JSON.stringify(value));
const now=()=>new Date().toISOString();
const codeRow=(code:unknown,total:unknown=1)=>({KUZOV:code,TAG1:total});
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
function clientFor(fetcher:any,extra:Record<string,unknown>={}){
 return createAjesClient({password:()=> 'synthetic-private-password',assertEnabled:async()=>{},reserve:async()=>{},
  endpoint:()=> 'https://chassis-parser.fixture.invalid/',fetcher,...extra});
}
function caught(rows:unknown[],code:AjesChassisFailure['code'],processedRows:number){
 assert.throws(()=>parseAjesChassisCodes(rows),(error:any)=>{
  assert.ok(error instanceof AjesChassisParseError);
  assert.equal(error.message,'invalid_chassis_directory');
  assert.deepEqual(error.diagnostic,{version:1,code,rawRows:rows.length,processedRows});
  assert.deepEqual(publicAjesChassisFailure(error.diagnostic),error.diagnostic);
  return true;
 });
}

test('mixed scalar quarantine preserves every source group, exact counts and safe/null/blank/trim semantics',()=>{
 const values=['GS6',' GS6 ',null,'',' ','synthetic#private',' synthetic#private ','X'.repeat(81),1,true,0,-0];
 const parsed=parseAjesChassisCodes(values.map((code,index)=>codeRow(code,String(index))));
 assert.equal(parsed.length,values.length);assert.ok(checkedAjesChassisCodes(parsed,values.length));
 assert.deepEqual(parsed.slice(0,5),[{code:'GS6',total:0},{code:'GS6',total:1,sourceCode:' GS6 '},
  {code:'',total:2,sourceCode:null},{code:'',total:3},{code:'',total:4,sourceCode:' '}]);
 assert.deepEqual(parsed.map(row=>row.total),values.map((_,index)=>index));
 for(const row of parsed.slice(5)){
  assert.deepEqual(Object.keys(row).sort(),['code','sourceCodeSha256','total']);
  assert.equal(row.code,'');assert.match(row.sourceCodeSha256!,/^[a-f0-9]{64}$/);
 }
 assert.equal(parsed[5].sourceCodeSha256,digest(JSON.stringify(['ajes-chassis-unknown-scalar-v1','string','synthetic#private'])));
 assert.equal(parsed[8].sourceCodeSha256,digest(JSON.stringify(['ajes-chassis-unknown-scalar-v1','number','1'])));
 assert.equal(parsed[9].sourceCodeSha256,digest(JSON.stringify(['ajes-chassis-unknown-scalar-v1','boolean',true])));
 assert.equal(parsed[10].sourceCodeSha256,digest(JSON.stringify(['ajes-chassis-unknown-scalar-v1','number','0'])));
 assert.equal(parsed[11].sourceCodeSha256,digest(JSON.stringify(['ajes-chassis-unknown-scalar-v1','number','-0'])));
 assert.equal(new Set(parsed.map(ajesChassisGroupKey)).size,values.length);
 assert.ok(!JSON.stringify(parsed).includes('synthetic#private'));
 assert.ok(!JSON.stringify(parsed).includes('X'.repeat(81)));
});

test('opaque typed identities separate scalar types and original spellings while exact repeats remain fatal',()=>{
 const values=[1,'1',true,'true',false,'false',0,-0,'0','-0','synthetic#same',' synthetic#same ','synthetic#same '];
 const parsed=parseAjesChassisCodes(values.map(code=>codeRow(code)));
 assert.equal(new Set(parsed.map(ajesChassisGroupKey)).size,values.length);
 assert.ok(parsed.filter(row=>row.sourceCodeSha256).every(row=>ajesChassisGroupKey(row).startsWith('opaque:')));
 assert.ok(parsed.filter(row=>!row.sourceCodeSha256).every(row=>ajesChassisGroupKey(row).startsWith('literal:')));
 for(const value of values)caught([codeRow(value),codeRow(value,2)],'group_repeated',1);
});

test('cache schema accepts old literal groups and only the exact nonselectable opaque extension',()=>{
 const known={code:'GS6',total:1},unknown={code:'',total:2,sourceCodeSha256:'a'.repeat(64)};
 assert.ok(checkedAjesChassisCodes([known,{code:'',total:1,sourceCode:null},{code:'',total:1},unknown],4));
 for(const row of [
  {...unknown,code:'GS6'},{...unknown,sourceCode:null},{...unknown,sourceCode:''},{...unknown,sourceCode:undefined},
  {...unknown,sourceCodeSha256:'A'.repeat(64)},{...unknown,sourceCodeSha256:'a'.repeat(63)},
  {...unknown,sourceCodeSha256:undefined},{...unknown,sourceCodeSha256:1},{...unknown,rawCode:'private'},
  {...unknown,total:[2]},{...unknown,total:'2'},{...unknown,total:NaN},{...unknown,total:-1},
 ])assert.equal(checkedAjesChassisCodes([row],1),false);
 assert.equal(checkedAjesChassisCodes([unknown,{...unknown,total:3}],2),false);
 assert.equal(checkedAjesChassisCodes([unknown],0),false);
});

test('typed parser failures describe only the processed prefix and reject malformed groups and scalar counts',()=>{
 const prefix=codeRow('GS6',3);
 for(const value of [null,[],true,'private'])caught([prefix,value],'row_shape',1);
 caught([prefix,{TAG1:1}],'code_missing',1);
 for(const value of [undefined,{},[],[1],()=>1])caught([prefix,codeRow(value)],'code_type',1);
 for(const value of [NaN,Infinity,-Infinity])caught([prefix,codeRow(value)],'code_nonfinite',1);
 caught([prefix,{KUZOV:'synthetic#private'}],'count_missing',1);
 for(const value of [undefined,null,true,false,{},[],[1],['1']])caught([prefix,{KUZOV:'synthetic#private',TAG1:value}],'count_type',1);
 for(const value of [-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,'',' 1','1 ','+1','1.5','1e3','9007199254740992']){
  caught([prefix,codeRow('synthetic#private',value)],'count_invalid',1);
 }
 assert.deepEqual(parseAjesChassisCodes([codeRow('A','01'),codeRow('B',0),codeRow('C',Number.MAX_SAFE_INTEGER)]),
  [{code:'A',total:1},{code:'B',total:0},{code:'C',total:Number.MAX_SAFE_INTEGER}]);
 assert.throws(()=>parseAjesChassisCodes(Array.from({length:501},(_,index)=>codeRow('A'+index))),/invalid_chassis_directory/);
});

test('actual client persists all quarantined groups and restores fresh exact cache without supplier reads or quota reservations',async()=>{
 const raw=[codeRow('GS6',4),codeRow(' GS6 ',5),codeRow(null,2),codeRow('synthetic#private',3),codeRow(123,6),codeRow(false,7)];
 const saved=new Map<string,any>();let fetches=0,reserves=0;
 const client=clientFor(async(url:any)=>{
  fetches++;const request=new URL(String(url));assert.equal(request.searchParams.get('ip'),ip);
  assert.equal(request.searchParams.get('sql'),ajesQuery({...selection,aggregate:'chassis'}).sql);
  return Response.json(raw);
 },{reserve:async()=>{reserves++;},saveQuery:async(sql:string,value:any)=>{saved.set(sql,clone(value));}});
 const page=await client.read({...selection,aggregate:'chassis'},ip);
 assert.equal(page.received,raw.length);assert.equal(page.chassis.length,raw.length);assert.equal(page.rejected,0);
 assert.equal('chassisFailure' in page.sourceReceipt,false);
 assert.deepEqual(await readAjesChassisDirectory(client,selection,ip),{codes:['GS6'],observedAt:page.observedAt,stale:false,complete:true});
 await flush();assert.equal(fetches,1);assert.equal(reserves,1);
 const key=ajesSourceCacheSql(ajesQuery({...selection,aggregate:'chassis'}).sql),stored=saved.get(key);
 assert.ok(stored);assert.ok(checkedAjesChassisCodes(stored.chassis,stored.received));
 assert.equal('sourceReceipt' in stored,false);assert.equal('emptyPageEvidence' in stored,false);
 assert.ok(!JSON.stringify(stored).includes('synthetic#private'));
 let nextFetches=0,nextReserves=0;
 const restored=clientFor(async()=>{nextFetches++;throw Error('unexpected_source');},
  {readQuery:async(sql:string)=>saved.get(sql)??null,reserve:async()=>{nextReserves++;}});
 const read=await restored.read({...selection,aggregate:'chassis'},ip);
 assert.equal(read.observedAt,page.observedAt);assert.equal(read.received,raw.length);
 assert.equal(read.sourceReceipt.supplierAttempted,false);assert.equal('chassisFailure' in read.sourceReceipt,false);
 assert.deepEqual(await readAjesChassisDirectory(restored,selection,ip),{codes:['GS6'],observedAt:page.observedAt,stale:false,complete:true});
 assert.equal(nextFetches,0);assert.equal(nextReserves,0);
});

test('a positive raw page containing only unknown scalars is not an empty source page and never starts COUNT',async()=>{
 let calls=0;const raw=[codeRow('synthetic#one',1),codeRow(true,2),codeRow(123,3)];
 const client=clientFor(async(url:any)=>{calls++;assert.match(new URL(String(url)).searchParams.get('sql')!,/^select kuzov,/);return Response.json(raw);});
 const first=await client.read({...selection,aggregate:'chassis'},ip);
 assert.equal(first.received,3);assert.equal(first.chassis.length,3);assert.equal('emptyPageEvidence' in first,false);
 const result=await readAjesChassisDirectory(client,selection,ip);
 assert.deepEqual(result.codes,[]);assert.equal(result.complete,true);assert.equal(result.stale,false);assert.equal(calls,1);
});

test('500 raw groups including quarantined values continue to the next page independent of visible option count',async()=>{
 const first=[codeRow('GS6',2),...Array.from({length:499},(_,index)=>codeRow('synthetic#'+index,1))];
 let calls=0;const client=clientFor(async(url:any)=>{
  calls++;assert.ok(calls<=2);assert.equal(new URL(String(url)).searchParams.get('sql'),ajesQuery({...selection,aggregate:'chassis',page:calls}).sql);
  return Response.json(calls===1?first:[codeRow('GS7',3)]);
 });
 const result=await readAjesChassisDirectory(client,selection,ip);
 assert.deepEqual(result.codes,['GS6','GS7']);assert.equal(result.complete,true);assert.equal(calls,2);
});

test('repeated opaque raw identity across two pages fails rather than accepting a deduplicated subset',async()=>{
 const first=[codeRow('synthetic#repeated',1),...Array.from({length:499},(_,index)=>codeRow('SAFE'+index,1))];
 let calls=0;const client=clientFor(async()=>{calls++;return Response.json(calls===1?first:[codeRow('synthetic#repeated',5)]);});
 await assert.rejects(()=>readAjesChassisDirectory(client,selection,ip),/directory_page_repeated/);
 assert.equal(calls,2);
});

test('ten full unknown pages keep the existing finite directory limit and cannot claim completion',async()=>{
 let calls=0;const client=clientFor(async()=>{calls++;return Response.json(Array.from({length:500},(_,index)=>codeRow('synthetic#'+calls+'#'+index)));});
 await assert.rejects(()=>readAjesChassisDirectory(client,selection,ip),/directory_too_large/);
 assert.equal(calls,10);
});

test('raw empty chassis requires a genuine scalar zero COUNT; coerced arrays and malformed counts cannot prove absence',async()=>{
 for(const value of [[0],['0'],false,null,{},'',-1,1.5,'0 ',Number.MAX_SAFE_INTEGER+1,1]){
  let calls=0,saves=0;
  const client=clientFor(async(url:any)=>{
   calls++;return Response.json(new URL(String(url)).searchParams.get('sql')!.startsWith('select count(*)')?[{TAG0:value}]:[]);
  },{saveQuery:async()=>{saves++;}});
  await assert.rejects(()=>client.read({...selection,aggregate:'chassis'},ip),/empty_response|invalid_response/);
  await flush();assert.equal(calls,2);assert.equal(saves,value===1?1:0);
 }
 for(const value of [0,'0']){
  let calls=0;const client=clientFor(async(url:any)=>{calls++;return Response.json(new URL(String(url)).searchParams.get('sql')!.startsWith('select count(*)')?[{TAG0:value}]:[]);});
  const page=await client.read({...selection,aggregate:'chassis'},ip);
  assert.equal(page.received,0);assert.equal(page.emptyPageEvidence.countTotal,0);assert.equal(calls,2);
 }
});

test('real failed chassis read exports only its exact parser category and counts to receipt and private diagnostic',async()=>{
 const saved:any[]=[],failures:any[]=[];
 const client=clientFor(async()=>Response.json([codeRow('GS6'),codeRow('synthetic#private',[1])]),{
  saveQuery:async(_:string,value:any)=>{saved.push(value);},saveRequestFailure:async(value:any)=>{failures.push(value);},
 });
 let receipt:any;
 await assert.rejects(()=>client.read({...selection,aggregate:'chassis'},ip),(error:any)=>{
  assert.equal(error.reason,'invalid_response');receipt=publicAjesReadReceipt(error.sourceReceipt);
  assert.deepEqual(receipt.chassisFailure,{version:1,code:'count_type',rawRows:2,processedRows:1});
  assert.equal(receipt.supplierAttempted,true);assert.equal(receipt.outcome,'unavailable');return true;
 });
 await flush();assert.equal(saved.length,0);assert.equal(failures.length,1);
 assert.deepEqual(failures[0].responseValidation.chassisFailure,receipt.chassisFailure);
 assert.equal(failures[0].responseValidation.rowCount,2);
 assert.equal(failures[0].responseValidation.phase,'aggregate_shape');assert.equal(failures[0].responseValidation.code,'total_invalid');
 for(const value of ['synthetic#private','synthetic-private-password',ip,'select kuzov','chassis-parser.fixture.invalid']){
  assert.ok(!JSON.stringify(receipt).includes(value));
 }
 assert.ok(!JSON.stringify(failures).includes('synthetic#private'));
});

test('public failure block is finite, accessor-free and failure-only; invalid optional evidence keeps the original receipt',()=>{
 const failure={version:1,code:'count_type',rawRows:2,processedRows:1} as const;
 const receipt={version:1,requestId:'00000000-0000-4000-8000-000000000000',queryHash:'a'.repeat(64),table:'stats',kind:'chassis',page:1,pageSize:500,
  startedAt:'2026-12-02T13:00:00.000Z',finishedAt:'2026-12-02T13:00:01.000Z',stage:'supplier',supplierAttempted:true,outcome:'unavailable',reason:'invalid_response'};
 assert.deepEqual(publicAjesReadReceipt({...receipt,chassisFailure:failure}),{...receipt,chassisFailure:failure});
 const invalid=[null,{}, {...failure,version:2},{...failure,code:'private#text'}, {...failure,code:'row_limit'},
  {...failure,rawRows:0},{...failure,rawRows:501},{...failure,rawRows:2.5},{...failure,processedRows:-1},
  {...failure,processedRows:2},{...failure,processedRows:0.5},{...failure,code:'group_repeated',processedRows:0},
  {...failure,rawCode:'private'}, {...failure,sourceCodeSha256:'b'.repeat(64)},Object.create(failure),
  {...failure,[Symbol('private')]:'private'}];
 let touched=0;
 invalid.push({...failure,get code(){touched++;throw Error('private');}} as any);
 invalid.push(new Proxy(failure,{get(){touched++;throw Error('private');},ownKeys(){touched++;throw Error('private');}}));
 for(const value of invalid){assert.equal(publicAjesChassisFailure(value),undefined);assert.deepEqual(publicAjesReadReceipt({...receipt,chassisFailure:value}),receipt);}
 assert.equal(touched,0);
 const accessor={...receipt,get chassisFailure(){touched++;throw Error('private');}};
 assert.deepEqual(publicAjesReadReceipt(accessor),receipt);assert.equal(touched,0);
 for(const change of [{outcome:'fresh'},{outcome:'stale'},{outcome:'partial'},{supplierAttempted:false},{reason:'visitor_restricted'},{stage:'cooldown'},{stage:'storage'},
  {kind:'list',pageSize:24},{kind:'models'}]){
  const projected=publicAjesReadReceipt({...receipt,...change,chassisFailure:failure})!;
  assert.ok(projected);assert.equal('chassisFailure' in projected,false);
 }
});

test('private chassis classification remains bound to aggregate shape and the original chassis request context',async()=>{
 const block={version:1,phase:'aggregate_shape',code:'total_invalid',rootKind:'array',rowCount:2,
  chassisFailure:{version:1,code:'count_invalid',rawRows:2,processedRows:1}};
 assert.deepEqual(sanitizeAjesResponseValidation(block),block);
 for(const change of [{rowCount:3},{rootKind:'object'},{phase:'page_shape',code:'root_not_array'},
  {chassisFailure:{...block.chassisFailure,extra:'private'}},{chassisFailure:{...block.chassisFailure,processedRows:2}}]){
  assert.equal(sanitizeAjesResponseValidation({...block,...change}),undefined);
 }
 const record={table:'stats',kind:'chassis',page:1,pageSize:500,startedAt:now(),finishedAt:now(),clientIp:ip,
  sql:'private-fixture-query',endpoint:'private-fixture-endpoint',httpStatus:200,providerCode:null,outcome:'invalid_response',responseValidation:block} as AjesRequestDiagnostic;
 for(const change of [{},{table:'main'},{kind:'list'},{pageSize:24},{outcome:'request_failed'},{httpStatus:null},{httpStatus:199},{httpStatus:300},{httpStatus:500}]){
  const rows:any[]=[];
  await saveAjesRequestFailure({writeJson:async(_key,value)=>{rows.push(value);}}, {...record,...change} as AjesRequestDiagnostic);
  assert.equal(rows.length,2);
  assert.equal('responseValidation' in rows[0],Object.keys(change).length===0);
 }
});

test('coalesced caller and cooldown never inherit another actual supplier request parser classification', {timeout:5000},async()=>{
 let entered!:()=>void,release!:()=>void;
 const ready=new Promise<void>(resolve=>{entered=resolve;}),waiting=new Promise<void>(resolve=>{release=resolve;});
 let calls=0;const client=clientFor(async()=>{calls++;entered();await waiting;return Response.json([codeRow('GS6'),codeRow({},1)]);});
 const first=client.read({...selection,aggregate:'chassis'},ip).catch(error=>error);
 await ready;
 const second=client.read({...selection,aggregate:'chassis'},ip).catch(error=>error);
 await flush();release();
 const [actual,coalesced]=await Promise.all([first,second]);
 assert.equal(actual.reason,'invalid_response');assert.equal(coalesced.reason,'invalid_response');assert.equal(calls,1);
 assert.deepEqual(actual.sourceReceipt.chassisFailure,{version:1,code:'code_type',rawRows:2,processedRows:1});
 assert.equal(actual.sourceReceipt.supplierAttempted,true);
 assert.equal(coalesced.sourceReceipt.supplierAttempted,false);assert.equal('chassisFailure' in coalesced.sourceReceipt,false);
 const cooldown=await client.read({...selection,aggregate:'chassis'},ip).catch(error=>error);
 assert.equal(cooldown.sourceReceipt.supplierAttempted,false);assert.equal('chassisFailure' in cooldown.sourceReceipt,false);assert.equal(calls,1);
});

test('expired unknown cache recovery retains source time and incompleteness without carrying a fresh failure block',async()=>{
 const observedAt=new Date(Date.now()-3_600_000).toISOString();
 const saved={items:[],chassis:parseAjesChassisCodes([codeRow('synthetic#private',2)]),page:1,pageSize:500,received:1,rejected:0,stale:false,observedAt};
 let calls=0;const client=clientFor(async()=>{calls++;return Response.json([codeRow('GS6',[1])]);},{readQuery:async()=>clone(saved)});
 const page=await client.read({...selection,aggregate:'chassis'},ip);
 assert.equal(page.stale,true);assert.equal(page.observedAt,observedAt);assert.equal(page.received,1);
 assert.equal(page.sourceReceipt.reason,'invalid_response');assert.equal(page.sourceReceipt.supplierAttempted,true);
 assert.equal(page.sourceReceipt.outcome,'stale');assert.equal('chassisFailure' in page.sourceReceipt,false);
 assert.deepEqual(await readAjesChassisDirectory(client,selection,ip),{codes:[],observedAt,stale:true,complete:false});
 assert.equal(calls,1);assert.equal(saved.observedAt,observedAt);assert.equal(saved.stale,false);
});

test('opaque cache rows cannot refresh a future observation or turn a malformed entry into an offered code',async()=>{
 for(const extra of [{observedAt:new Date(Date.now()+60_000).toISOString()},
  {chassis:[{code:'GS6',total:1,sourceCodeSha256:'a'.repeat(64)}]}]){
  const saved={items:[],chassis:parseAjesChassisCodes([codeRow('synthetic#private')]),page:1,pageSize:500,received:1,rejected:0,stale:false,observedAt:now(),...extra};
  let calls=0;const client=clientFor(async()=>{calls++;return Response.json([codeRow('GS7')]);},{readQuery:async()=>clone(saved)});
  const result=await readAjesChassisDirectory(client,selection,ip);
  assert.deepEqual(result.codes,['GS7']);assert.equal(result.stale,false);assert.equal(calls,1);
 }
});

test('shared chassis protocol still bundles for the browser without server hashing or node builtins',async()=>{
 const result=await build({entryPoints:['apps/web/lib/catalog/ajes-chassis-protocol.ts'],bundle:true,platform:'browser',format:'esm',write:false,metafile:true});
 assert.equal(Object.keys(result.metafile!.inputs).length,1);
 assert.doesNotMatch(result.outputFiles[0].text,/node:crypto|createHash|ajes-chassis-parser/);
});
