import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {fulfillGreenLocalBrowserRoute,createGreenBrowserRouteLifetime,greenBrowserTransportDiagnostic} from './helpers/green-live-browser-transport.mjs';

const PUBLIC='https://avtocena.com',QUERY='?market=green&city=%D0%9A%D1%80%D0%B0%D1%81%D0%BD%D0%BE%D1%8F%D1%80%D1%81%D0%BA&preparedCut=gen_green_48100000041_1';
const INITIAL='/cars/offer/green-27',CANONICAL=INITIAL+'/bmw-x5m-2025';
const BODY=Buffer.from('<!doctype html><main data-offer-id="green-27">explicit synthetic body</main>');

async function fixture(t,handler,{url=PUBLIC+INITIAL+QUERY,method='GET',navigation=true}={}){
  const calls=[],wire=[];let fulfilled=null;
  const server=http.createServer((req,res)=>{wire.push(req.url);handler(req,res);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
  t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
  const route={request:()=>({url:()=>url,method:()=>method,isNavigationRequest:()=>navigation}),
    fetch:async options=>{
      calls.push(options);assert.equal(new URL(options.url).origin,origin,'every physical request must stay on actual loopback');
      assert.equal(options.maxRedirects,0);assert.equal(options.maxRetries,0);assert(options.timeout>0&&options.timeout<=30000);
      return new Promise((resolve,reject)=>{
        const request=http.get(options.url,{signal:AbortSignal.timeout(Math.ceil(options.timeout))},response=>{
          const chunks=[];response.on('data',chunk=>chunks.push(chunk));response.once('error',reject);
          response.once('end',()=>{const bytes=Buffer.concat(chunks);resolve({status:()=>response.statusCode,
            headers:()=>response.headers,body:async()=>bytes,dispose:async()=>{}});});
        });request.once('error',reject);
      });
    },
    fulfill:async({response,status,headers})=>{fulfilled={status,headers,bytes:await response.body()};}};
  return {route,origin,calls,wire,result:()=>fulfilled};
}
test('local actual308 resolves to same-ID200 without exposing a public redirect or changing body bytes',async t=>{
  const f=await fixture(t,(req,res)=>{
    if(req.url===INITIAL+QUERY){res.writeHead(308,{location:CANONICAL+QUERY});res.end();}
    else{assert.equal(req.url,CANONICAL+QUERY);res.writeHead(200,{'content-type':'text/html'});res.end(BODY);}
  });
  assert.deepEqual(await fulfillGreenLocalBrowserRoute(f),{status:200,redirects:1});
  assert.deepEqual(f.wire,[INITIAL+QUERY,CANONICAL+QUERY]);assert.deepEqual(f.result().bytes,BODY);
  assert.equal(f.result().status,200);assert.equal(f.result().headers.location,undefined);
});
test('same-public-origin canonical Location is resolved through loopback only',async t=>{
  const f=await fixture(t,(req,res)=>{
    if(req.url===INITIAL+QUERY){res.writeHead(307,{location:PUBLIC+CANONICAL+QUERY});res.end();}
    else{res.writeHead(200);res.end(BODY);}
  });
  assert.deepEqual(await fulfillGreenLocalBrowserRoute(f),{status:200,redirects:1});
  assert.equal(f.calls.length,2);assert.deepEqual(f.result().bytes,BODY);
});
test('nonredirect catalog and asset bodies retain their actual status and bytes',async t=>{
  const f=await fixture(t,(_req,res)=>{res.writeHead(200);res.end(BODY);},{url:PUBLIC+'/cars/green'+QUERY});
  assert.deepEqual(await fulfillGreenLocalBrowserRoute(f),{status:200,redirects:0});assert.deepEqual(f.result().bytes,BODY);
});
test('foreign destination, wrongID, changedcity/cut/query and credentials refuse before the next wire request',async t=>{
  const cases=[
    ['https://foreign.invalid'+CANONICAL+QUERY,'redirect_origin'],
    ['/cars/offer/green-28/bmw-x5m-2025'+QUERY,'redirect_identity'],
    [CANONICAL+QUERY.replace('city=','city=other'),'redirect_query'],
    [CANONICAL+QUERY.replace('48100000041','48100000042'),'redirect_query'],
    [CANONICAL+QUERY+'&extra=1','redirect_query'],
    ['https://user:password@avtocena.com'+CANONICAL+QUERY,'redirect_origin'],
    [CANONICAL+QUERY+'#fragment','redirect_origin']
  ];
  for(const [location,code]of cases)await t.test(code+':'+cases.findIndex(row=>row[0]===location),async t=>{
    const f=await fixture(t,(_req,res)=>{res.writeHead(308,{location});res.end();});
    await assert.rejects(fulfillGreenLocalBrowserRoute(f),{message:'green_live_browser_transport_'+code});
    assert.equal(f.calls.length,1);assert.equal(f.wire.length,1);assert.equal(f.result(),null);
  });
});
test('only exact detail navigation may use the bounded redirect transport',async t=>{
  const f=await fixture(t,(_req,res)=>{res.writeHead(308,{location:CANONICAL+QUERY});res.end();},
    {url:PUBLIC+'/api/catalog/green'+QUERY,navigation:false});
  await assert.rejects(fulfillGreenLocalBrowserRoute(f),{message:'green_live_browser_transport_redirect_scope'});
  assert.equal(f.calls.length,1);assert.equal(f.result(),null);
});
test('a redirect loop stops after at most three hops and does not fulfill a redirect',async t=>{
  const f=await fixture(t,(_req,res)=>{res.writeHead(308,{location:CANONICAL+QUERY});res.end();});
  await assert.rejects(fulfillGreenLocalBrowserRoute(f),{message:'green_live_browser_transport_redirect_limit'});
  assert.equal(f.calls.length,4);assert.equal(f.wire.length,4);assert.equal(f.result(),null);
});
test('a non-GET/HEAD or foreign initial request performs no wire operation',async t=>{
  for(const options of [{method:'POST'},{url:'https://foreign.invalid'+INITIAL+QUERY}])await t.test(JSON.stringify(options),async t=>{
    const f=await fixture(t,()=>assert.fail('unexpected wire request'),options);
    await assert.rejects(fulfillGreenLocalBrowserRoute(f),{message:'green_live_browser_transport_request'});
    assert.equal(f.calls.length,0);assert.equal(f.wire.length,0);
  });
});

const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
test('actual delayed loopback response finishes before context close and new routes cannot start during drain',async t=>{
  const entered=deferred(),release=deferred(),events=[];let closed=false;
  const f=await fixture(t,async(_req,res)=>{entered.resolve();await release.promise;res.writeHead(200);res.end(BODY);});
  const fulfill=f.route.fulfill;f.route.fulfill=async args=>{assert.equal(closed,false);await fulfill(args);events.push('fulfilled');};
  const lifetime=createGreenBrowserRouteLifetime();
  const operation=lifetime.run(f.route,()=>fulfillGreenLocalBrowserRoute(f));await entered.promise;
  const closing=lifetime.close(async()=>{closed=true;events.push('closed');});assert.equal(closed,false);
  let aborted=0;await lifetime.run({abort:async code=>{assert.equal(code,'blockedbyclient');aborted++;}},()=>assert.fail('late handler started'));
  assert.equal(aborted,1);release.resolve();await Promise.all([operation,closing]);
  assert.deepEqual(events,['fulfilled','closed']);assert.deepEqual(f.result().bytes,BODY);
  assert.deepEqual(lifetime.snapshot(),{started:1,settled:1,pending:0,closing:true,closed:true,blockedAfterClose:1,drainTimedOut:false,firstFailure:null});
});
test('a genuine actual fetch reset before close is preserved even if later close also fails',async t=>{
  const f=await fixture(t,req=>req.socket.destroy()),lifetime=createGreenBrowserRouteLifetime();
  const failure=await lifetime.run(f.route,()=>fulfillGreenLocalBrowserRoute(f)).catch(error=>error);
  assert.deepEqual(greenBrowserTransportDiagnostic(failure),{errorCode:'green_live_browser_transport_operation_failed',phase:'fetch',classification:'connection_reset'});
  const closingFailure=await lifetime.close(async()=>{throw Error('PRIVATE_LATER_CLOSE_FAILURE');}).catch(error=>error);
  assert.equal(closingFailure,failure);assert.equal(lifetime.snapshot().firstFailure.phase,'fetch');
  assert.doesNotMatch(JSON.stringify(lifetime.snapshot()),/PRIVATE_|localhost|127\.0\.0\.1/);
});
test('a genuine fulfill failure during drain is not mistaken for expected closure',async t=>{
  const entered=deferred(),release=deferred();let closed=false;
  const f=await fixture(t,async(_req,res)=>{entered.resolve();await release.promise;res.writeHead(200);res.end(BODY);});
  f.route.fulfill=async()=>{assert.equal(closed,false);throw Error('PRIVATE_REAL_FULFILL_FAILURE');};
  const lifetime=createGreenBrowserRouteLifetime();
  const operation=lifetime.run(f.route,()=>fulfillGreenLocalBrowserRoute(f)).catch(error=>error);await entered.promise;
  const closing=lifetime.close(async()=>{closed=true;}).catch(error=>error);release.resolve();
  const failure=await operation;assert.equal(await closing,failure);assert.equal(closed,true);
  assert.deepEqual(greenBrowserTransportDiagnostic(failure),{errorCode:'green_live_browser_transport_operation_failed',phase:'fulfill',classification:'other'});
  assert.doesNotMatch(JSON.stringify(greenBrowserTransportDiagnostic(failure)),/PRIVATE_/);
});
test('a real stalled loopback response fails bounded drain, closes the context, and retains timeout as first failure',async t=>{
  const entered=deferred();let socket,closed=false;
  const f=await fixture(t,req=>{socket=req.socket;entered.resolve();}),lifetime=createGreenBrowserRouteLifetime({timeoutMs:40});
  const operation=lifetime.run(f.route,()=>fulfillGreenLocalBrowserRoute(f)).catch(error=>error);await entered.promise;
  const failure=await lifetime.close(async()=>{closed=true;socket.destroy();}).catch(error=>error);
  assert.equal(closed,true);assert.deepEqual(greenBrowserTransportDiagnostic(failure),
    {errorCode:'green_live_browser_transport_drain_timeout',phase:'drain',classification:'timeout'});
  assert.equal(await operation,failure);assert.equal(lifetime.snapshot().drainTimedOut,true);
  assert.equal(lifetime.snapshot().pending,0);assert.equal(lifetime.snapshot().firstFailure.phase,'drain');
});
test('transport diagnostics admit only finite codes, phases and classes',()=>{
  const error=Error('green_live_browser_transport_private_value');
  Object.defineProperty(error,'greenBrowserTransport',{value:{phase:'private_phase',classification:'private_class',private:'value'}});
  assert.deepEqual(greenBrowserTransportDiagnostic(error),
    {errorCode:'green_live_browser_transport_operation_failed',phase:'handler',classification:'other'});
});
