import test from 'node:test';
import assert from 'node:assert/strict';
import {parserSourceRoot,parserProviderSourceRoot} from '../scripts/catalog-next/parser-source-storage.mjs';
import {collectCompleteGeorgiaSavedSource,openCompleteGeorgiaSavedSource} from '../scripts/catalog-next/georgia-complete-source.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {myAutoJson} from './helpers/georgia-myauto-source-fixture.mjs';

const IDS=['autopapa_georgia_open','myauto_georgia_list'],AP=IDS[0],MA=IDS[1];
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({pages=2}={}){
  const identity={runId:'984',attempt:'1',revision:'a'.repeat(40)},events=[],stores=new Map(),fatal=deferred();
  const requests=Object.fromEntries(IDS.map(id=>[id,0])),inFlight={...requests},maximum={...requests};
  let time=Date.parse('2026-12-05T20:00:00.000Z');
  const f={identity,events,stores,requests,inFlight,maximum,fatal,firstFailure:null,
    beforeRequest:async()=>{},beforeCreate:async()=>{},beforeRead:async()=>{},afterRead:async()=>{},beforeGuardedCreate:async()=>{},
    now:()=>new Date(time++).toISOString(),pause:async(ms,{signal}={})=>{signal?.throwIfAborted();time+=ms;events.push({kind:'pause',ms});},
    assertAuthority:async sourceId=>{assert.ok(IDS.includes(sourceId));events.push({kind:'authority',sourceId});return true;},
    onFatal:error=>{assert.equal(f.firstFailure,null);f.firstFailure=error;events.push({kind:'fatal',error});fatal.resolve(error);}
  };
  const storageFor=sourceId=>{
    const root=sourceId?parserProviderSourceRoot('georgia',identity,sourceId):parserSourceRoot('georgia',identity),objects=new Map();
    const storage={root,
      assertPrivateBucket:async options=>{options?.signal?.throwIfAborted();events.push({kind:'private',sourceId,options});},
      read:async(key,options)=>{assert.ok(key.startsWith(root));options?.signal?.throwIfAborted();await f.beforeRead(sourceId,key,options);
        const bytes=objects.get(key)??null;events.push({kind:'read',sourceId,key,options});await f.afterRead(sourceId,key,bytes,options);return bytes;},
      create:async(key,bytes,condition,options)=>{assert.ok(key.startsWith(root));assert.deepEqual(condition,{ifNoneMatch:'*'});
        options?.signal?.throwIfAborted();assert.equal(Number.isSafeInteger(options?.deadlineAt),true);
        events.push({kind:'create-start',sourceId,key,options});await f.beforeCreate(sourceId,key,bytes,options);
        assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));events.push({kind:'create-done',sourceId,key});},
      createAuthorized:async(key,bytes,condition,options)=>{
        await f.beforeGuardedCreate(sourceId,key,options);options?.signal?.throwIfAborted();
        if(sourceId)await f.assertAuthority(sourceId);else for(const id of IDS)await f.assertAuthority(id);
        options?.signal?.throwIfAborted();return storage.create(key,bytes,condition,options);
      }
    };
    const result={storage,objects,root};if(sourceId)stores.set(sourceId,result);return result;
  };
  f.aggregate=storageFor(null);f.storage=f.aggregate.storage;
  f.createProviderStorage=async({sourceId,identity:owner,sourceRoot})=>{assert.deepEqual(owner,identity);const child=storageFor(sourceId);assert.equal(child.root,sourceRoot);return child.storage;};
  f.request=async()=>assert.fail('the unguarded transport must not be used');
  f.requestAuthorized=async(sourceId,url,options)=>{
    options.signal.throwIfAborted();assert.equal(await f.assertAuthority(sourceId),true);options.signal.throwIfAborted();
    const page=++requests[sourceId];assert.ok(page<=pages);assert.equal(inFlight[sourceId],0);inFlight[sourceId]++;
    maximum[sourceId]=Math.max(maximum[sourceId],inFlight[sourceId]);events.push({kind:'get-start',sourceId,page});
    if(page>1){const route=sourceId===AP?'autopapa-list':'myauto-list';
      assert.ok(events.some(value=>value.kind==='read'&&value.key===stores.get(sourceId).root+'response-receipts/'+route+'/'+(page-1)+'.json'));}
    try{
      const value=await f.beforeRequest(sourceId,page,options);options.signal.throwIfAborted();
      return value??new Response(sourceId===AP?autoPapaHtml({page,last:pages}):myAutoJson({page,total:pages}),
        {headers:{'content-type':sourceId===AP?'text/html':'application/json'}});
    }finally{inFlight[sourceId]--;events.push({kind:'get-done',sourceId,page});}
  };
  return f;
}
const route=id=>id===AP?'autopapa-list':'myauto-list';
const rawKey=(f,id,page=1)=>f.stores.get(id).root+'raw/'+route(id)+'/'+page+'.bin';
const receiptKey=(f,id,page=1)=>f.stores.get(id).root+'response-receipts/'+route(id)+'/'+page+'.json';
function noNewOperationsAfterFailure(f){
  const at=f.events.findIndex(value=>value.kind==='fatal');assert.ok(at>=0);
  assert.deepEqual(f.events.slice(at+1).filter(value=>['get-start','create-start'].includes(value.kind)),[]);
  assert.equal(f.aggregate.objects.size,0);assert.deepEqual(f.inFlight,{[AP]:0,[MA]:0});
}
function watch(promise){let settled=false;const outcome=promise.then(value=>{settled=true;return {value};},error=>{settled=true;return {error};});return {outcome,isSettled:()=>settled};}

test('independent provider requests overlap, each next page waits for its own receipt, and faster MyAuto still seals canonical source order',{timeout:20_000},async()=>{
  const f=fixture(),myAutoComplete=deferred();
  f.beforeRequest=async(id,page)=>{if(id===AP&&page===1)await myAutoComplete.promise;};
  f.afterRead=async(id,key,bytes)=>{if(id===MA&&key.endsWith('/collection.json')&&bytes)myAutoComplete.resolve();};
  const source=await collectCompleteGeorgiaSavedSource(f);
  const event=(kind,id,page)=>f.events.findIndex(value=>value.kind===kind&&value.sourceId===id&&(page===undefined||value.page===page));
  assert.ok(event('get-start',MA,1)<event('get-done',AP,1));
  assert.ok(f.events.findIndex(value=>value.kind==='read'&&value.key===f.stores.get(MA).root+'collection.json')<event('get-done',AP,1));
  assert.deepEqual(f.maximum,{[AP]:1,[MA]:1});assert.deepEqual(f.requests,{[AP]:2,[MA]:2});
  assert.deepEqual(source.providerReferences.map(row=>row.sourceId),IDS);assert.deepEqual(source.providers.map(row=>row.sourceId),IDS);
  assert.equal(source.sourceCount,4);assert.equal(source.totalPageCount,4);assert.equal(source.marketCoverageComplete,true);
  for(const id of IDS)for(const page of [1,2]){
    const rawRead=f.events.findIndex(value=>value.kind==='read'&&value.key===rawKey(f,id,page));
    const receiptWrite=f.events.findIndex(value=>value.kind==='create-start'&&value.key===receiptKey(f,id,page));
    assert.ok(rawRead>=0&&rawRead<receiptWrite);
  }
  const opened=await openCompleteGeorgiaSavedSource({identity:f.identity,storage:f.storage,expectedCollectionSha256:source.collection.sha256,
    openProviderStorage:async reference=>f.stores.get(reference.sourceId).storage}),order=[];
  for await(const page of opened.pages)order.push(page.sourceId);assert.deepEqual(order,[AP,AP,MA,MA]);
  const mutationOptions=f.events.filter(value=>value.kind==='create-start').map(value=>value.options);
  assert.ok(mutationOptions.every(value=>value.signal instanceof AbortSignal&&Number.isSafeInteger(value.deadlineAt)));
});

test('a retained supplier refusal aborts a pending sibling GET, drains it and creates no aggregate',{timeout:20_000},async()=>{
  const f=fixture({pages:1}),myAutoStarted=deferred(),drain=deferred();let aborted=false;
  f.beforeRequest=async(id,page,{signal})=>{
    if(id===AP){await myAutoStarted.promise;return new Response('supplier forbidden',{status:403,headers:{'content-type':'text/html'}});}
    myAutoStarted.resolve();await new Promise(resolve=>{if(signal.aborted)resolve();else signal.addEventListener('abort',resolve,{once:true});});
    aborted=true;await drain.promise;throw Error('sibling abort is secondary');
  };
  const run=watch(collectCompleteGeorgiaSavedSource(f)),first=await f.fatal.promise;await tick();
  assert.equal(first.message,'georgia_provider_capture_http_status');assert.equal(aborted,true);assert.equal(run.isSettled(),false);
  assert.equal(f.stores.get(AP).objects.get(rawKey(f,AP)).toString(),'supplier forbidden');
  assert.equal(JSON.parse(f.stores.get(AP).objects.get(receiptKey(f,AP))).retry.allowed,false);
  drain.resolve();assert.equal((await run.outcome).error,first);noNewOperationsAfterFailure(f);
  assert.equal(f.stores.get(MA).objects.size,1);
});

test('a finite storage/readback failure remains primary while an already-started sibling PUT is drained',{timeout:20_000},async()=>{
  const f=fixture({pages:1}),myAutoPut=deferred(),drain=deferred();
  f.beforeRequest=async id=>{if(id===AP)await myAutoPut.promise;};
  f.beforeCreate=async(id,key)=>{
    if(!key.includes('/raw/'))return;
    if(id===MA){myAutoPut.resolve();await drain.promise;return;}
    const error=Error('parser_source_storage_create');Object.defineProperty(error,'storageDiagnostic',{
      value:{method:'PUT',area:'source',part:'body',attempts:1,httpStatus:503}});throw error;
  };
  f.beforeRead=async(id,key)=>{
    if(id!==AP||!key.includes('/raw/'))return;
    const error=Error('parser_source_storage_read');Object.defineProperty(error,'storageDiagnostic',{
      value:{method:'GET',area:'source',part:'body',attempts:1,httpStatus:403}});throw error;
  };
  const run=watch(collectCompleteGeorgiaSavedSource(f)),first=await f.fatal.promise;await tick();
  assert.equal(first.message,'georgia_source_immutable_readback_failed');assert.equal(first.storageDiagnostic.httpStatus,403);
  assert.equal(first.immutableDiagnostic.writeDiagnostic.httpStatus,503);assert.equal(first.immutableDiagnostic.phase,'readback');
  assert.equal(run.isSettled(),false);drain.resolve();assert.equal((await run.outcome).error,first);noNewOperationsAfterFailure(f);
  assert.equal(f.stores.get(MA).objects.has(rawKey(f,MA)),true);
  assert.equal(f.stores.get(MA).objects.has(receiptKey(f,MA)),false);
});

test('a sibling guard waiting for fresh authority cannot begin its PUT after the terminal refusal',{timeout:20_000},async()=>{
  const f=fixture({pages:1}),apReceiptWritten=deferred(),myAutoGuard=deferred(),releaseGuard=deferred();
  f.beforeRequest=async id=>id===AP?new Response('rate limited',{status:429,headers:{'content-type':'text/html'}}):void await apReceiptWritten.promise;
  f.beforeCreate=async(id,key)=>{if(id===AP&&key.includes('/response-receipts/'))apReceiptWritten.resolve();};
  f.beforeRead=async(id,key)=>{if(id===AP&&key.includes('/response-receipts/'))await myAutoGuard.promise;};
  f.beforeGuardedCreate=async(id,key)=>{if(id===MA&&key.includes('/raw/')){myAutoGuard.resolve();await releaseGuard.promise;}};
  const run=watch(collectCompleteGeorgiaSavedSource(f)),first=await f.fatal.promise;await tick();
  assert.equal(first.message,'georgia_provider_capture_http_status');assert.equal(run.isSettled(),false);
  releaseGuard.resolve();assert.equal((await run.outcome).error,first);noNewOperationsAfterFailure(f);
  assert.equal(f.events.some(value=>value.kind==='create-start'&&value.key===rawKey(f,MA)),false);
});

test('an external abort before capture performs no request, storage mutation or aggregate seal',async()=>{
  const f=fixture(),stop=new AbortController(),reason=Error('georgia_complete_source_cancelled');stop.abort(reason);
  await assert.rejects(collectCompleteGeorgiaSavedSource({...f,signal:stop.signal}),error=>error===reason);
  assert.equal(f.firstFailure,reason);assert.equal(f.stores.size,0);noNewOperationsAfterFailure(f);
});
