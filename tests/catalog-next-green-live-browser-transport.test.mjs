import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {fulfillGreenLocalBrowserRoute} from './helpers/green-live-browser-transport.mjs';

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
