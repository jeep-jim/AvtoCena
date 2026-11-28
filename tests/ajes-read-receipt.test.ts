import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createAjesClient,AjesUnavailable} from '../apps/web/lib/catalog/ajes-client';
import {ajesQuery,AjesInputError,AjesFilterUnavailable,AjesCursorRefreshRequired} from '../apps/web/lib/catalog/ajes-query';
import {ajesErrorResponse} from '../apps/web/lib/catalog/ajes-error-response';
import {publicAjesReadReceipt,noteAjesCatalogFailure,ajesCatalogFailureEvidence,startAjesReadTrace,finishAjesReadReceipt} from '../apps/web/lib/catalog/ajes-read-receipt';
import {CollectionDisabledError} from '../apps/web/lib/catalog/collection-controls';
import {sanitizeAjesResponseValidation,saveAjesRequestFailure,type AjesRequestDiagnostic} from '../apps/web/lib/catalog/ajes-request-diagnostic';

const row={ID:'receipt1',MARKA_NAME:'TOYOTA',MODEL_NAME:'AQUA',YEAR:'2021',AUCTION_TYPE:'2',STATUS:'Sold',FINISH:'100000',PW:'74',KPP:'AT',TIME:'P',RATE:'5'};
const base={password:()=> 'private-password',assertEnabled:async()=>{},reserve:async()=>{},endpoint:()=> 'https://private-provider.invalid/api/'};
const query={table:'stats' as const,auctionGrade:'5',transmission:'automatic',fuel:'petrol',powerTo:160};
const queryHash=createHash('sha256').update(ajesQuery(query).sql).digest('hex');
const safe=(value:any)=>assert.doesNotMatch(JSON.stringify(value),/private-password|private-provider|private body|203\.0\.113|select |marka_name|clientIp|endpoint|"sql"/);

test('fresh supplier and cache reads have separate bounded receipts without persisting request metadata',async()=>{
 const writes:any[]=[],ips:string[]=[];
 const client=createAjesClient({...base,saveQuery:async(_sql,value)=>{writes.push(structuredClone(value));},fetcher:async url=>{ips.push(new URL(String(url)).searchParams.get('ip')!);return Response.json([row]);}});
 const fresh=await client.read(query,'203.0.113.1'),cached=await client.read(query,'203.0.113.2');
 assert.equal(fresh.sourceReceipt.queryHash,queryHash);assert.equal(fresh.sourceReceipt.supplierAttempted,true);assert.equal(fresh.sourceReceipt.outcome,'fresh');
 assert.equal(cached.sourceReceipt.supplierAttempted,false);assert.equal(cached.sourceReceipt.outcome,'fresh');assert.notEqual(cached.sourceReceipt.requestId,fresh.sourceReceipt.requestId);
 assert.equal(cached.observedAt,fresh.observedAt);assert.equal(cached.sourceReceipt.observedAt,fresh.observedAt);assert.deepEqual(ips,['203.0.113.1']);
 await new Promise(resolve=>setTimeout(resolve,0));assert.equal(writes.length,1);assert.equal('sourceReceipt' in writes[0],false);
 assert.deepEqual(publicAjesReadReceipt(fresh.sourceReceipt),fresh.sourceReceipt);safe(fresh.sourceReceipt);safe(cached.sourceReceipt);
});

test('stale recovery identifies this failure and cooldown without refreshing the old observation',async()=>{
 const observedAt=new Date(Date.now()-3600000).toISOString();let attempts=0;
 const saved={schemaVersion:2,items:[{id:'old',table:'stats'}],page:1,pageSize:24,received:24,rejected:0,observedAt};
 const client=createAjesClient({...base,readQuery:async()=>saved,fetcher:async()=>{attempts++;return new Response('private body',{status:503});}});
 const failed=await client.read(query,'203.0.113.1'),cooldown=await client.read(query,'203.0.113.1');
 assert.equal(failed.sourceReceipt.queryHash,queryHash);assert.equal(failed.sourceReceipt.reason,'http_503');assert.equal(failed.sourceReceipt.outcome,'stale');assert.equal(failed.sourceReceipt.supplierAttempted,true);
 assert.equal(cooldown.sourceReceipt.stage,'cooldown');assert.equal(cooldown.sourceReceipt.reason,'http_503');assert.equal(cooldown.sourceReceipt.supplierAttempted,false);assert.equal(attempts,1);
 assert.equal(failed.observedAt,observedAt);assert.equal(cooldown.sourceReceipt.observedAt,observedAt);assert.equal('sourceReceipt' in saved,false);safe(failed.sourceReceipt);safe(cooldown.sourceReceipt);
});

test('public failures expose the exact safe reason and request hash without source text',async()=>{
 const client=createAjesClient({...base,fetcher:async()=>new Response('private body',{status:500})});
 let failed:unknown;try{await client.read(query,'203.0.113.1');}catch(error){failed=error;}
 const result=ajesErrorResponse(failed);
 assert.equal(result.status,503);assert.equal(result.body.reason,'http_500');assert.equal(result.body.sourceReceipt?.queryHash,queryHash);assert.equal(result.body.sourceReceipt?.outcome,'unavailable');assert.equal(result.body.sourceReceipt?.supplierAttempted,true);safe(result);
 const injected={...result.body.sourceReceipt,sql:'private body',clientIp:'203.0.113.1',endpoint:'private-provider',reason:'private-password'};
 const sanitized=publicAjesReadReceipt(injected);assert.equal(sanitized?.reason,'operation_failed');safe(sanitized);
 assert.equal(publicAjesReadReceipt({...injected,queryHash:'private body'}),undefined);
 for(const reason of ['empty_response','directory_unavailable','local_busy','query_too_large','http_429'])assert.equal(ajesErrorResponse(new AjesUnavailable(reason)).body.reason,reason);
 assert.equal(ajesErrorResponse(new AjesUnavailable('private-password')).body.reason,'operation_failed');
});

test('real IP and owner restrictions remain enforced before supplier access',async()=>{
 let calls=0;const denied=Error('owner source disabled');
 const client=createAjesClient({...base,fetcher:async()=>{calls++;return Response.json([row]);}});
 await assert.rejects(client.read(query,''),error=>error instanceof AjesUnavailable&&error.reason==='client_ip_missing');assert.equal(calls,0);
 const disabled=createAjesClient({...base,assertEnabled:async()=>{throw denied;},fetcher:async()=>{calls++;return Response.json([row]);}});
 await assert.rejects(disabled.read(query,'203.0.113.1'),error=>error===denied);assert.equal(calls,0);
});

test('catalog failure notes distinguish setup from post-source errors without changing frozen errors or fabricating reads',async()=>{
 let calls=0;
 const setupError=Object.freeze(Error('object_storage_GET_unreachable:private-password:path=private body'));
 const blocked=createAjesClient({...base,password:async()=>{throw setupError;},fetcher:async()=>{calls++;return Response.json([row]);}});
 let caught:unknown;try{await blocked.read(query,'203.0.113.1');}catch(error){caught=noteAjesCatalogFailure(error,'settings');}
 assert.equal(caught,setupError);assert.equal(calls,0);
 assert.equal(noteAjesCatalogFailure(caught,'query'),setupError);
 const before=ajesErrorResponse(caught);
 assert.equal(before.status,503);assert.equal(before.body.reason,'operation_failed');
 assert.deepEqual(before.body.catalogFailureDiagnostic,{version:1,kind:'japan-catalog-failure-v1',stage:'settings',code:'storage_unavailable'});
 assert.deepEqual(before.body.sourceReceipts,[]);assert.equal(before.body.sourceReceiptsLimited,false);safe(before);

 const client=createAjesClient({...base,fetcher:async()=>{calls++;return Response.json([row]);}});
 const source=await client.read(query,'203.0.113.1');
 const error=Object.freeze(new TypeError('private body private-password')),keys=Reflect.ownKeys(error);
 assert.equal(noteAjesCatalogFailure(error,'rate_conversion',[source.sourceReceipt]),error);
 assert.equal(noteAjesCatalogFailure(error,'pricing',[source.sourceReceipt]),error);
 const after=ajesErrorResponse(error);
 assert.equal(after.status,503);assert.equal(after.body.reason,'operation_failed');assert.equal(calls,1);
 assert.deepEqual(after.body.catalogFailureDiagnostic,{version:1,kind:'japan-catalog-failure-v1',stage:'rate_conversion',code:'type_error'});
 assert.deepEqual(after.body.sourceReceipts,[source.sourceReceipt]);assert.equal(after.body.sourceReceiptsLimited,false);
 assert.equal(after.body.sourceReceipts![0].outcome,'fresh','a downstream failure cannot rewrite a successful source observation');
 assert.equal(after.body.sourceReceipt,undefined);assert.deepEqual(Reflect.ownKeys(error),keys);safe(after);
 const snapshot=ajesCatalogFailureEvidence(error)!;snapshot.diagnostic.stage='query';snapshot.sourceReceipts[0].queryHash='f'.repeat(64);
 assert.deepEqual(ajesCatalogFailureEvidence(error)!.sourceReceipts,[source.sourceReceipt]);
 assert.equal(ajesCatalogFailureEvidence(error)!.diagnostic.stage,'rate_conversion');
});

test('catalog failure notes retain the typed failed receipt and earlier successful page without changing status or reasons',async()=>{
 let calls=0;const client=createAjesClient({...base,fetcher:async()=>++calls===1?Response.json([row]):new Response('private body',{status:500})});
 const first=await client.read({...query,page:1},'203.0.113.1');
 let caught:unknown;try{await client.read({...query,page:2},'203.0.113.1');}catch(error){caught=error;}
 assert(caught instanceof AjesUnavailable);const original=publicAjesReadReceipt((caught as any).sourceReceipt)!;
 Object.freeze(caught);noteAjesCatalogFailure(caught,'source_read');noteAjesCatalogFailure(caught,'pagination',[first.sourceReceipt,original]);
 const failure=ajesErrorResponse(caught);assert.equal(failure.status,503);assert.equal(failure.body.reason,'http_500');
 assert.deepEqual(failure.body.sourceReceipt,original);assert.equal(failure.body.sourceReceipts!.length,2);
 assert.deepEqual(failure.body.sourceReceipts!.map(receipt=>receipt.requestId),[first.sourceReceipt.requestId,original.requestId]);
 assert.equal(failure.body.catalogFailureDiagnostic!.stage,'source_read');assert.equal(failure.body.sourceReceiptsLimited,false);safe(failure);
 for(const [error,expected]of [
  [new AjesInputError(),{status:400,body:{ok:false,error:'invalid_japan_query'}}],
  [new AjesFilterUnavailable(),{status:400,body:{ok:false,error:'japan_filters_unavailable'}}],
  [new AjesCursorRefreshRequired(),{status:409,body:{ok:false,error:'japan_cursor_refresh_required'}}],
  [new CollectionDisabledError('ajes_japan_feed'),{status:503,body:{ok:false,error:'japan_search_unavailable',reason:'source_disabled'}}],
 ] as const){
  assert.deepEqual(ajesErrorResponse(error),expected);Object.freeze(error);
  assert.equal(noteAjesCatalogFailure(error,'query',[first.sourceReceipt]),error);
  assert.deepEqual(ajesCatalogFailureEvidence(error)!.sourceReceipts,[first.sourceReceipt],
   'the boundary test must contain a real note and successful read, not an unannotated error');
  const after=ajesErrorResponse(error);
  if(expected.status===503){
   assert.equal(after.status,503);assert.equal(after.body.error,expected.body.error);assert.equal(after.body.reason,'source_disabled');
   assert.equal(after.body.catalogFailureDiagnostic!.stage,'query');assert.deepEqual(after.body.sourceReceipts,[first.sourceReceipt]);
  }else assert.deepEqual(after,expected,'400/409 cannot acquire diagnostic fields or receipts');
  safe(after);
 }
});

test('catalog diagnostic codes are closed and primitive or unnoted errors disclose no arbitrary text',()=>{
 const cases:Array<[unknown,string]>=[
  [new SyntaxError('private body'),'invalid_json'],[new RangeError('private body'),'range_error'],
  [Error('encyclopedia_calculation_index_invalid'),'calculation_index_invalid'],[Error('invalid_collection_controls'),'controls_invalid'],
  [Error('ajes_configuration_unavailable'),'settings_unavailable'],[Error('object_storage_not_configured'),'storage_configuration'],
  [Error('object_storage_GET_unreachable:object_storage_read_deadline:path=private body'),'storage_timeout'],
  [Error('object_storage_response_timeout'),'storage_timeout'],[Error('object_storage_GET_403:private body'),'storage_unavailable'],
  [Error('ajes_currency_unavailable'),'rate_unavailable'],[Object.assign(Error('private body'),{code:'EIO'}),'local_read_failed'],
  [Object.assign(Error('private body'),{name:'AbortError'}),'abort'],[Object.assign(Error('private body'),{code:'ETIMEDOUT'}),'timeout'],
  [Error('private body'),'unclassified'],[Object.assign(Error('private body'),{cause:{code:'ETIMEDOUT'}}),'unclassified'],
  ['private-password','unclassified'],[null,'unclassified'],[17,'unclassified'],
 ];
 for(const [error,code]of cases){const noted=noteAjesCatalogFailure(error,'editorial'),evidence=ajesCatalogFailureEvidence(noted)!;
  assert.equal(evidence.diagnostic.code,code);assert.deepEqual(Object.keys(evidence.diagnostic),['version','kind','stage','code']);safe(evidence);
  if(error&&typeof error==='object')assert.equal(noted,error);else assert.equal((noted as Error).message,'ajes_catalog_operation_failed');
 }
 const forged=Object.assign(Error('private body'),{catalogFailureDiagnostic:{version:1,kind:'japan-catalog-failure-v1',stage:'settings',code:'type_error'}});
 assert.equal(ajesCatalogFailureEvidence(forged),undefined);assert.equal(ajesErrorResponse(forged).body.catalogFailureDiagnostic,undefined);
 assert.equal(ajesCatalogFailureEvidence(noteAjesCatalogFailure(forged,'private body' as any)),undefined);
});

const catalogReceipt=(index:number)=>finishAjesReadReceipt({...startAjesReadTrace(),
 query:{queryHash:queryHash,table:'stats',kind:'list',page:index+1,pageSize:24},
 startedAt:new Date(Date.parse('2026-11-28T01:00:00Z')+index*1000).toISOString()},
 {stale:false,partial:false,observedAt:'2026-11-28T00:59:00Z'})!;

test('catalog notes bound and deduplicate receipts while preserving a typed failure even after truncation',()=>{
 const receipts=Array.from({length:10},(_,index)=>catalogReceipt(index)),error=Error('private body');
 noteAjesCatalogFailure(error,'pricing',receipts);const first=ajesCatalogFailureEvidence(error)!;
 assert.equal(first.sourceReceipts.length,8);assert.equal(first.sourceReceiptsLimited,true);
 assert.deepEqual(first.sourceReceipts.map(receipt=>receipt.requestId),[...receipts.slice(0,7),receipts[9]].map(receipt=>receipt.requestId));
 noteAjesCatalogFailure(error,'projection',[receipts[0],receipts[9]]);assert.deepEqual(ajesCatalogFailureEvidence(error),first);
 const failed=Object.assign(new AjesUnavailable('http_500'),{sourceReceipt:{...receipts[8],outcome:'unavailable',reason:'http_500'}});
 noteAjesCatalogFailure(failed,'source_read',receipts);const result=ajesErrorResponse(failed);
 assert.equal(result.body.sourceReceipts!.length,8);assert.equal(result.body.sourceReceiptsLimited,true);
 assert(result.body.sourceReceipts!.some(receipt=>receipt.requestId===receipts[8].requestId));
 assert.deepEqual(result.body.sourceReceipt,(failed as any).sourceReceipt);safe(result);
 const conflicting=Object.assign(new AjesUnavailable('http_500'),{sourceReceipt:{...receipts[0],outcome:'unavailable',reason:'http_500'}});
 noteAjesCatalogFailure(conflicting,'source_read',[receipts[0]]);const conflict=ajesErrorResponse(conflicting);
 assert.deepEqual(conflict.body.sourceReceipts,[conflict.body.sourceReceipt]);assert.equal(conflict.body.sourceReceiptsLimited,true);
});

test('catalog notes and receipt projection never invoke getters, toJSON or inherited private fields',()=>{
 let invoked=0;const fail=()=>{invoked++;throw Error('private-password');};
 const error=Error('private body');for(const key of ['message','code','name','cause','sourceReceipt','toJSON'])Object.defineProperty(error,key,{get:fail});
 assert.equal(noteAjesCatalogFailure(error,'editorial'),error);const evidence=ajesCatalogFailureEvidence(error)!;
 assert.equal(evidence.diagnostic.code,'unclassified');assert.deepEqual(evidence.sourceReceipts,[]);safe(ajesErrorResponse(error));
 const inherited=Object.create({message:'encyclopedia_calculation_index_invalid',code:'EIO',toJSON:fail});
 noteAjesCatalogFailure(inherited,'calculation_index');assert.equal(ajesCatalogFailureEvidence(inherited)!.diagnostic.code,'unclassified');
 const receipt=catalogReceipt(0);
 for(const input of [Object.create(receipt),Object.assign(Object.create({toJSON:fail}),receipt),
  {...receipt,get queryHash(){return fail();}},{...receipt,get reason(){return fail();}},
  {...receipt,requestId:{toString:fail}},new Proxy(receipt,{getOwnPropertyDescriptor:fail})])assert.equal(publicAjesReadReceipt(input),undefined);
 const bad=Error('private body'),input=[receipt];Object.defineProperty(input,'1',{get:fail});
 noteAjesCatalogFailure(bad,'projection',input);assert.equal(ajesCatalogFailureEvidence(bad)!.sourceReceiptsLimited,true);
 assert.deepEqual(ajesCatalogFailureEvidence(bad)!.sourceReceipts,[receipt]);
 assert.equal(invoked,1,'only the explicitly supplied Proxy reflection trap may run; accessors and serializers are never called');
});

test('private invalid-response diagnostics distinguish JSON, row overflow and nested empty-page COUNT without changing recovery',async()=>{
 const observedAt=new Date(Date.now()-4*3600000).toISOString();
 const saved={schemaVersion:2,items:[{id:'old',table:'stats'}],page:3,pageSize:24,received:24,rejected:23,observedAt,partial:true};
 for(const kind of ['json','overflow','count'] as const){
  let attempts=0;const records:AjesRequestDiagnostic[]=[];
  const invalidJson='private body private-password 203.0.113.1 {not-json';
  const overflow=Array.from({length:25},()=>row);
  const client=createAjesClient({...base,readQuery:async sql=>sql.startsWith('select *')?saved:null,
   saveRequestFailure:async value=>{records.push(structuredClone(value));},fetcher:async url=>{
    attempts++;if(kind==='json')return new Response(invalidJson);
    if(kind==='overflow')return Response.json(overflow);
    const sql=new URL(String(url)).searchParams.get('sql')!;
    return Response.json(sql.startsWith('select count')?[{TAG0:'private body'}]:[]);
   }});
  const failed=await client.read({page:3},'203.0.113.1'),cooldown=await client.read({page:3},'203.0.113.1');
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(attempts,kind==='count'?2:1);assert.equal(failed.stale,true);assert.equal(failed.partial,true);
  assert.equal(failed.observedAt,observedAt);assert.equal(cooldown.observedAt,observedAt);
  assert.equal(failed.sourceReceipt.reason,'invalid_response');assert.equal(cooldown.sourceReceipt.reason,'invalid_response');
  assert.equal(cooldown.sourceReceipt.stage,'cooldown');assert.equal(cooldown.sourceReceipt.supplierAttempted,false);
  assert.equal('responseValidation' in failed,false);assert.equal('responseValidation' in failed.sourceReceipt,false);safe(failed.sourceReceipt);safe(cooldown.sourceReceipt);
  const record=records.find(value=>value.kind==='list'&&value.page===3)!;
  assert.equal(record.httpStatus,200);assert.equal(record.outcome,'invalid_response');
  if(kind==='json')assert.deepEqual(record.responseValidation,{version:1,phase:'decode',code:'json_invalid',wireBytes:Buffer.byteLength(invalidJson),decodedBytes:Buffer.byteLength(invalidJson)});
  if(kind==='overflow')assert.deepEqual(record.responseValidation,{version:1,phase:'page_shape',code:'row_limit_exceeded',
   wireBytes:Buffer.byteLength(JSON.stringify(overflow)),decodedBytes:Buffer.byteLength(JSON.stringify(overflow)),rootKind:'array',rowCount:25});
  if(kind==='count'){
   assert.equal(failed.sourceReceipt.stage,'empty_verification');
   assert.deepEqual(record.responseValidation,{version:1,phase:'empty_confirmation',code:'count_unavailable',wireBytes:2,decodedBytes:2,rootKind:'array',rowCount:0,originCode:'invalid_response'});
   const origin=records.find(value=>value.kind==='count')!;
   assert.equal(origin.responseValidation?.phase,'aggregate_shape');assert.equal(origin.responseValidation?.code,'total_invalid');
  }
  safe(record.responseValidation);assert.deepEqual(sanitizeAjesResponseValidation(record.responseValidation),record.responseValidation);
 }
});

test('private validation metadata separates bounded gzip/root/row/aggregate failures and does not expose provider text',async()=>{
 const cases:Array<{query:any;body:BodyInit;phase:string;code:string}>=[
  {query:{page:3},body:Buffer.from([0x1f,0x8b,0,0,0]),phase:'decode',code:'gzip_invalid'},
  {query:{page:3},body:JSON.stringify({private:'private body'}),phase:'page_shape',code:'root_not_array'},
  {query:{page:3},body:'[null]',phase:'page_shape',code:'row_not_object'},
  {query:{aggregate:'count'},body:'[]',phase:'aggregate_shape',code:'count_row_count'},
  {query:{aggregate:'makes'},body:JSON.stringify([{TAG1:1}]),phase:'aggregate_shape',code:'make_name_missing'},
 ];
 for(const fixture of cases){
  const records:AjesRequestDiagnostic[]=[];
  const client=createAjesClient({...base,saveRequestFailure:async value=>{records.push(value);},fetcher:async()=>new Response(fixture.body)});
  let thrown:unknown;try{await client.read(fixture.query,'203.0.113.1');}catch(error){thrown=error;}
  assert(thrown instanceof AjesUnavailable);assert.equal(thrown.reason,'invalid_response');
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(records[0].responseValidation?.phase,fixture.phase);assert.equal(records[0].responseValidation?.code,fixture.code);
  if(fixture.code==='gzip_invalid')assert.equal(records[0].responseValidation?.decodedBytes,undefined);
  safe(records[0].responseValidation);safe(ajesErrorResponse(thrown));
 }
});

test('empty confirmation distinguishes an unavailable COUNT from a completed count that cannot prove exhaustion',async()=>{
 const records:AjesRequestDiagnostic[]=[];let requests=0;
 const client=createAjesClient({...base,saveRequestFailure:async value=>{records.push(value);},fetcher:async url=>{
  requests++;return Response.json(new URL(String(url)).searchParams.get('sql')!.startsWith('select count')?[{TAG0:100}]:[]);
 }});
 await assert.rejects(client.read({page:3},'203.0.113.1'),error=>error instanceof AjesUnavailable&&error.reason==='empty_response');
 await new Promise(resolve=>setTimeout(resolve,0));assert.equal(requests,2);
 assert.deepEqual(records.find(value=>value.kind==='list')?.responseValidation,{version:1,phase:'empty_confirmation',code:'count_unverified',
  wireBytes:2,decodedBytes:2,rootKind:'array',rowCount:0,originCode:'empty_response'});
});

test('validation sanitizer rejects oversized counters, secrets, accessors and unknown schemas; legacy failure records remain intact',async()=>{
 const valid={version:1,phase:'page_shape',code:'row_limit_exceeded',wireBytes:100,decodedBytes:200,rootKind:'array',rowCount:25};
 assert.deepEqual(sanitizeAjesResponseValidation(valid),valid);
 const limit=2*1024*1024;
 assert.equal(sanitizeAjesResponseValidation({...valid,wireBytes:limit,decodedBytes:limit,rowCount:limit})?.wireBytes,limit);
 for(const field of ['wireBytes','decodedBytes','rowCount'])for(const number of [-1,limit+1,1.5,NaN,Infinity,'1',null])
  assert.equal(sanitizeAjesResponseValidation({...valid,[field]:number}),undefined);
 for(const changed of [{version:2},{phase:'private body'},{code:'private-password'},{phase:'decode'},{phase:['page_shape']},{code:['row_limit_exceeded']},
  {rootKind:'private body'},{sql:'select private'},{clientIp:'203.0.113.1'},{originCode:'http_500'},{rowCount:undefined}])
  assert.equal(sanitizeAjesResponseValidation({...valid,...changed}),undefined);
 const nested={version:1,phase:'empty_confirmation',code:'count_unavailable',originCode:'http_500'};
 assert.deepEqual(sanitizeAjesResponseValidation(nested),nested);
 for(const originCode of ['private body','http_200','http_5999',{},undefined])assert.equal(sanitizeAjesResponseValidation({...nested,originCode}),undefined);
 let read=false;assert.equal(sanitizeAjesResponseValidation({...valid,get decodedBytes(){read=true;throw Error('private body');}}),undefined);assert.equal(read,false);
 assert.equal(sanitizeAjesResponseValidation(Object.create(valid)),undefined);
 const legacy:AjesRequestDiagnostic={table:'stats',kind:'list',page:3,pageSize:24,startedAt:'2026-11-27T00:00:00.000Z',finishedAt:'2026-11-27T00:00:01.000Z',
  clientIp:'203.0.113.1',sql:'select * from stats limit 48,24',endpoint:'https://private-provider.invalid/api/',httpStatus:200,providerCode:null,outcome:'invalid_response'};
 const writes:any[]=[];const storage={writeJson:async(key:string,value:any)=>{writes.push({key,value});}};
 await saveAjesRequestFailure(storage,legacy);assert.equal(writes.length,2);assert.deepEqual(writes[0].value,legacy);
 assert.equal(writes[1].key,'integrations/ajes/catalog-failure-pages/stats-list-3.json');
 await saveAjesRequestFailure(storage,{...legacy,responseValidation:{...valid,body:'private body'} as any});assert.deepEqual(writes[2].value,legacy);
});

const idsHash=(ids:string[])=>createHash('sha256').update(JSON.stringify(ids)).digest('hex');
const expectedId=(i:number)=>i%3===0?String(i):`private-id-${i}`;
const rawId=(i:number)=>i%3===0?i:i%3===1?`  private-id-${i}  `:`private&#45;id-${i}`;
const windowRows=(start:number,count=50)=>Array.from({length:count},(_,i)=>({...row,ID:rawId(start+i),INFO:'private body private-password 203.0.113.1'}));

test('rejected 50-row LIST replies preserve private normalized ordered-window hashes without new reads or admitting rows',async()=>{
 const writes=new Map<string,AjesRequestDiagnostic>(),requests:URL[]=[],savedQueries:any[]=[];let reserves=0;
 const client=createAjesClient({...base,reserve:async()=>{reserves++;},saveQuery:async(_sql,value)=>{savedQueries.push(value);},
  saveRequestFailure:value=>saveAjesRequestFailure({writeJson:async(key,record)=>{writes.set(key,structuredClone(record));}},value),
  fetcher:async input=>{
   const url=new URL(String(input));requests.push(url);
   const offset=Number(/limit (\d+),24$/.exec(url.searchParams.get('sql')!)?.[1]);
   assert(Number.isSafeInteger(offset));return Response.json(windowRows(offset));
  }});
 for(const page of [1,2,3]){
  let thrown:unknown;try{await client.read({table:'stats',page},'203.0.113.1');}catch(error){thrown=error;}
  assert(thrown instanceof AjesUnavailable);assert.equal(thrown.reason,'invalid_response');
  const publicFailure=ajesErrorResponse(thrown);safe(publicFailure);
  assert.equal(publicFailure.body.sourceReceipt?.outcome,'unavailable');assert.equal(publicFailure.body.sourceReceipt?.supplierAttempted,true);
  assert.doesNotMatch(JSON.stringify(publicFailure),/listWindow|fingerprints|identityRowCount|private-id-/);
 }
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(requests.length,3);assert.equal(reserves,3);assert.equal(savedQueries.length,0,'rejected rows never become a query cache');
 const records=[1,2,3].map(page=>writes.get(`integrations/ajes/catalog-failure-pages/stats-list-${page}.json`)!);
 records.forEach((record,index)=>{
  const page=index+1,ids=Array.from({length:50},(_,i)=>expectedId(index*24+i));
  assert(record);assert.equal(record.kind,'list');assert.equal(record.pageSize,24);assert.equal(record.page,page);
  assert.equal(record.httpStatus,200);assert.equal(record.outcome,'invalid_response');
  assert.equal(record.responseValidation?.code,'row_limit_exceeded');assert.equal(record.responseValidation?.rowCount,50);
  assert.deepEqual(record.responseValidation?.listWindow,{windowSize:24,identityRowCount:50,uniqueIdCount:50,
   fingerprints:{orderedIdsSha256:idsHash(ids),firstWindowSha256:idsHash(ids.slice(0,24)),nextWindowSha256:idsHash(ids.slice(24,48))}});
  assert.deepEqual(sanitizeAjesResponseValidation(record.responseValidation),record.responseValidation);
  assert.equal(requests[index].searchParams.get('ip'),'203.0.113.1');
  assert.equal(requests[index].searchParams.get('sql'),ajesQuery({table:'stats',page}).sql);
  safe(record.responseValidation);assert.doesNotMatch(JSON.stringify(record.responseValidation),/private-id-|receipt1|INFO|MARKA_NAME|"ID"/);
 });
 for(const index of [0,1])assert.equal(records[index].responseValidation?.listWindow?.fingerprints?.nextWindowSha256,records[index+1].responseValidation?.listWindow?.fingerprints?.firstWindowSha256);
 assert.notEqual(records[0].responseValidation?.listWindow?.fingerprints?.orderedIdsSha256,records[1].responseValidation?.listWindow?.fingerprints?.orderedIdsSha256);
});

test('malformed or duplicate LIST identities retain counters only and preserve the overflow rejection',async()=>{
 const fixtures:Array<{name:string;change:(rows:any[])=>void;identityRowCount:number;uniqueIdCount:number}>=[
  {name:'missing',change:rows=>{delete rows[0].ID;},identityRowCount:49,uniqueIdCount:49},
  {name:'bad alphabet',change:rows=>{rows[0].ID='private body';},identityRowCount:49,uniqueIdCount:49},
  {name:'non-object',change:rows=>{rows[0]=null;},identityRowCount:49,uniqueIdCount:49},
  {name:'array row',change:rows=>{rows[0]=['private body'];},identityRowCount:49,uniqueIdCount:49},
  {name:'object ID',change:rows=>{rows[0].ID={toString:'private body'};},identityRowCount:49,uniqueIdCount:49},
  {name:'normalized duplicate',change:rows=>{rows[0].ID='private-id-1';rows[1].ID='  ｐｒｉｖａｔｅ-id-1  ';},identityRowCount:50,uniqueIdCount:49},
 ];
 for(const fixture of fixtures){
  const rows=windowRows(0);fixture.change(rows);const records:AjesRequestDiagnostic[]=[];let calls=0;
  const client=createAjesClient({...base,saveRequestFailure:async value=>{records.push(value);},fetcher:async()=>{calls++;return Response.json(rows);}});
  await assert.rejects(client.read({page:3},'203.0.113.1'),error=>error instanceof AjesUnavailable&&error.reason==='invalid_response');
  await new Promise(resolve=>setTimeout(resolve,0));assert.equal(calls,1,fixture.name);
  assert.equal(records[0].responseValidation?.code,'row_limit_exceeded');
  assert.deepEqual(records[0].responseValidation?.listWindow,{windowSize:24,identityRowCount:fixture.identityRowCount,uniqueIdCount:fixture.uniqueIdCount},fixture.name);
  safe(records[0].responseValidation);
 }
});

test('window observation stays bounded and never extends COUNT, detail or successful LIST admission',async()=>{
 for(const fixture of [{input:{page:3},size:97},{input:{page:3},size:47},{input:{aggregate:'count'},size:50},{input:{id:'receipt1'},size:50}]){
  const records:AjesRequestDiagnostic[]=[];let calls=0;
  const client=createAjesClient({...base,saveRequestFailure:async value=>{records.push(value);},fetcher:async()=>{calls++;return Response.json(windowRows(0,fixture.size));}});
  await assert.rejects(client.read(fixture.input,'203.0.113.1'),error=>error instanceof AjesUnavailable&&error.reason==='invalid_response');
  await new Promise(resolve=>setTimeout(resolve,0));assert.equal(calls,1);
  assert.equal(records[0].responseValidation?.code,'row_limit_exceeded');assert.equal(records[0].responseValidation?.listWindow,undefined);
 }
 const upperRecords:AjesRequestDiagnostic[]=[];
 const bounded=createAjesClient({...base,saveRequestFailure:async value=>{upperRecords.push(value);},fetcher:async()=>Response.json(windowRows(0,96))});
 await assert.rejects(bounded.read({pageSize:48},'203.0.113.1'),/invalid_response/);
 await new Promise(resolve=>setTimeout(resolve,0));assert.equal(upperRecords[0].responseValidation?.listWindow?.windowSize,48);
 assert.equal(upperRecords[0].responseValidation?.listWindow?.identityRowCount,96);assert(upperRecords[0].responseValidation?.listWindow?.fingerprints);
 const records:AjesRequestDiagnostic[]=[],saved:any[]=[];let calls=0;
 const ordinary=createAjesClient({...base,saveRequestFailure:async value=>{records.push(value);},saveQuery:async(_sql,value)=>{saved.push(value);},fetcher:async()=>{calls++;return Response.json(windowRows(0,24));}});
 const fresh=await ordinary.read({page:1},'203.0.113.1'),warm=await ordinary.read({page:1},'203.0.113.2');
 await new Promise(resolve=>setTimeout(resolve,0));assert.equal(calls,1);assert.equal(records.length,0);assert.equal(saved.length,1);
 assert.equal(fresh.received,24);assert.equal(fresh.pageSize,24);assert.equal(fresh.stale,false);assert.equal(fresh.sourceReceipt.outcome,'fresh');
 assert.deepEqual(fresh.items.map((item:any)=>item.id),Array.from({length:24},(_,i)=>expectedId(i)));
 assert.deepEqual(warm.items,fresh.items);assert.equal(warm.observedAt,fresh.observedAt);assert.equal(warm.sourceReceipt.supplierAttempted,false);
 assert.equal('responseValidation' in fresh,false);assert.equal('listWindow' in saved[0],false);assert.equal('responseValidation' in saved[0],false);
});

test('private window schema rejects incomplete hashes, unknown fields, unsafe prototypes and every inconsistent bound',async()=>{
 const fingerprints={orderedIdsSha256:'a'.repeat(64),firstWindowSha256:'b'.repeat(64),nextWindowSha256:'c'.repeat(64)};
 const listWindow={windowSize:24,identityRowCount:50,uniqueIdCount:50,fingerprints};
 const valid={version:1,phase:'page_shape',code:'row_limit_exceeded',rootKind:'array',rowCount:50,listWindow};
 assert.deepEqual(sanitizeAjesResponseValidation(valid),valid);
 const nullPrototype=Object.assign(Object.create(null),valid,{listWindow:Object.assign(Object.create(null),listWindow,{fingerprints:Object.assign(Object.create(null),fingerprints)})});
 assert.deepEqual(sanitizeAjesResponseValidation(nullPrototype),valid);
 for(const change of [{windowSize:0},{windowSize:49},{windowSize:26},{windowSize:'24'},{windowSize:1.5},
  {identityRowCount:-1},{identityRowCount:51},{identityRowCount:49},{identityRowCount:NaN},
  {uniqueIdCount:-1},{uniqueIdCount:51},{uniqueIdCount:49},{uniqueIdCount:Infinity},{private:'private body'},
  {fingerprints:undefined},{fingerprints:{}},{fingerprints:{...fingerprints,nextWindowSha256:undefined}},
  {fingerprints:{...fingerprints,firstWindowSha256:'A'.repeat(64)}},{fingerprints:{...fingerprints,orderedIdsSha256:['a'.repeat(64)]}},
  {fingerprints:{...fingerprints,body:'private body'}}])
  assert.equal(sanitizeAjesResponseValidation({...valid,listWindow:{...listWindow,...change}}),undefined);
 for(const change of [{rowCount:97},{rowCount:47},{rowCount:undefined},{rootKind:'object'},{code:'row_not_object'},{phase:'decode',code:'json_invalid'}])
  assert.equal(sanitizeAjesResponseValidation({...valid,...change}),undefined);
 const counters={windowSize:24,identityRowCount:49,uniqueIdCount:48};
 assert.deepEqual(sanitizeAjesResponseValidation({...valid,listWindow:counters})?.listWindow,counters);
 assert.equal(sanitizeAjesResponseValidation({...valid,listWindow:{...counters,uniqueIdCount:50}}),undefined);
 let reads=0;
 for(const level of ['validation','window','fingerprints'])for(const kind of ['getter','prototype','symbol']){
  const value:any=structuredClone(valid),target=level==='validation'?value:level==='window'?value.listWindow:value.listWindow.fingerprints;
  if(kind==='getter')Object.defineProperty(target,'private',{enumerable:true,get(){reads++;throw Error('private body');}});
  if(kind==='prototype')Object.setPrototypeOf(target,{private:'private body'});
  if(kind==='symbol')target[Symbol('private')]='private body';
  assert.equal(sanitizeAjesResponseValidation(value),undefined,`${level}/${kind}`);
 }
 assert.equal(reads,0);
 const legacy:AjesRequestDiagnostic={table:'stats',kind:'list',page:1,pageSize:24,startedAt:'2026-11-27T00:00:00.000Z',finishedAt:'2026-11-27T00:00:01.000Z',
  clientIp:'203.0.113.1',sql:'select * from stats limit 0,24',endpoint:'https://private-provider.invalid/api/',httpStatus:200,providerCode:null,outcome:'invalid_response'};
 const writes:AjesRequestDiagnostic[]=[],storage={writeJson:async(_key:string,value:AjesRequestDiagnostic)=>{writes.push(value);}};
 for(const change of [{kind:'count' as const},{pageSize:48}]){
  await saveAjesRequestFailure(storage,{...legacy,...change,responseValidation:valid as any});
  assert.equal(writes.at(-1)?.responseValidation,undefined,'saved window must bind to the actual LIST size');
 }
});
