import test from 'node:test';
import assert from 'node:assert/strict';
import {JAPAN_NATIONAL_RUNTIME as current} from '../scripts/catalog-next/japan-national-successor-scope.mjs';
import {JAPAN_NATIONAL_RUNTIME as historical} from '../scripts/catalog-next/japan-national-code-scope.mjs';
import {japanDriveCatalogUrl,japanCombinedCatalogUrl,japanDriveDeliveryPassed} from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {createJapanNationalDelivery,createJapanCombinedDelivery,nationalDeliveryWindow} from '../scripts/catalog-next/japan-drive-live.mjs';

// Offline protocol fixtures. No HTTP, source access or fabricated live report.
function fixture(kind,runtimeSha=current){
 let clock=0,sends=0;
 const token='b'.repeat(32),frame={},endpoint='https://avtocena.com/api/catalog/japan-drive-status?ticket='+token;
 const page={mainFrame:()=>frame,url:()=>kind==='national'?japanDriveCatalogUrl('awd',runtimeSha):japanCombinedCatalogUrl()};
 const delivery=(kind==='national'?createJapanNationalDelivery:createJapanCombinedDelivery)({runtimeSha,now:()=>clock});
 const summary={total:98,observedAt:new Date().toISOString(),stale:false,upperBound:false};
 const update={ticket:token,update:{summary,navigation:{total:98,pageCount:5,cursors:{2:'bound',5:'j5.7.0.5.'+'a'.repeat(64)+'.-.'+'f'.repeat(64)}}}};
 const remaining=nationalDeliveryWindow(580000,()=>clock);
 async function poll(status,{ms=1,body,mime,requestPatch,phase}={}){
  remaining();
  const request={url:()=>endpoint,frame:()=>frame,method:()=>'GET',resourceType:()=>'fetch',redirectedFrom:()=>null,
   redirectedTo:()=>null,...requestPatch};
  return delivery.forward(request,{page,phase:phase??(kind==='national'?'national_delivery':'combined_delivery'),
   hold:async ms=>{clock+=ms;remaining();},send:async()=>{
    remaining();sends++;clock+=ms;remaining();
    return {url:request.url,request:()=>request,status:()=>status,
     headers:()=>({'content-type':mime??(status===200?'application/json':'text/html; charset=utf-8')}),
     body:async()=>Buffer.from(body??(status===200?JSON.stringify(update):status===202?'':'<html>Gateway error</html>'))};
   }});
 }
 return {delivery,poll,update,page,remaining,advance:ms=>clock+=ms,sends:()=>sends};
}

for(const kind of ['national','combined']){
 test(kind+': four 202s, a real 504 and the next browser poll can deliver a checked 200',async()=>{
  const v=fixture(kind);
  for(const wait of [1200,2400,4800,9600]){v.advance(wait);await v.poll(202);}
  v.advance(12000);await v.poll(504,{ms:120000});
  assert.equal(v.sends(),5);assert.equal(v.delivery.stats.ready,false);assert.equal(v.delivery.stats.transientFailures,1);
  assert.equal(v.delivery.stats.pending,4);assert.equal(v.delivery.stats.heldMs,0);
  // Returning from forward must not create its own retry or mark success.
  await Promise.resolve();assert.equal(v.sends(),5);assert.equal(japanDriveDeliveryPassed(v.delivery.stats),false);
  v.advance(12000);await v.poll(200);
  v.delivery.finish();assert.equal(v.sends(),6);assert.equal(v.delivery.stats.ready,true);
  assert.equal(japanDriveDeliveryPassed(v.delivery.stats),true);
  assert.deepEqual(v.delivery.stats.statusReads.map(row=>row.status),[202,202,202,202,504,200]);
  assert.equal(JSON.stringify(v.delivery.stats).includes('b'.repeat(32)),false);
 });
 test(kind+': repeated 504s cannot become success or exceed the original ten real polls',async()=>{
  const v=fixture(kind);let delay=1200;
  for(let i=0;i<10;i++){
   v.advance(delay);delay=Math.min(delay*2,12000);await v.poll(504);
  }
  assert.equal(v.sends(),10);assert.equal(v.delivery.stats.transientFailures,10);
  assert.equal(japanDriveDeliveryPassed(v.delivery.stats),false);
  await assert.rejects(v.poll(200),/_(national|combined)_ticket/);assert.equal(v.sends(),10);
  assert.throws(()=>v.delivery.finish(),/_(national|combined)_delivery/);
 });
 test(kind+': slow repeated 504s exhaust the original absolute window without resetting it',async()=>{
  const v=fixture(kind);
  for(let i=0;i<3;i++)await v.poll(504,{ms:120000});
  assert.equal(v.remaining(),90000);
  await assert.rejects(v.poll(504,{ms:90000}),/national_status_timeout/);
  assert.equal(v.sends(),4);assert.throws(()=>v.delivery.finish());
 });
 test(kind+': recovery never admits a different ticket, query, frame, refusal or invalid proof',async()=>{
  for(const options of [
   {status:404},{status:429},{status:500},
   {status:503,body:'{"error":"visitor_restricted"}',mime:'application/json'},
   {status:504,body:'visitor_restricted',mime:'text/plain'},
   {status:504,body:'x'.repeat(65537)},
   {status:200,body:'{}'},{status:200,body:'broken',mime:'application/json'},
   {status:200,requestPatch:{url:()=>'https://avtocena.com/api/catalog/japan-drive-status?ticket='+'c'.repeat(32)}},
   {status:200,requestPatch:{frame:()=>({})}},{status:200,requestPatch:{redirectedFrom:()=>({})}},
  ]){
   const v=fixture(kind);await v.poll(504);
   const {status,...rest}=options;await assert.rejects(v.poll(status,rest));
   assert.throws(()=>v.delivery.finish());assert.equal(v.delivery.stats.ready,false);
  }
  const v=fixture(kind);await v.poll(504);v.page.url=()=>japanCombinedCatalogUrl()+'&make=BMW';
  await assert.rejects(v.poll(200),/_ticket/);assert.equal(v.sends(),1);
 });
}
test('historical national runtime keeps terminal handling of 502/503/504',async()=>{
 for(const status of [502,503,504]){
  const v=fixture('national',historical);await assert.rejects(v.poll(status),/national_status/);
  assert.equal(Object.hasOwn(v.delivery.stats,'transientFailures'),false);assert.throws(()=>v.delivery.finish());
 }
});
test('reported recovery requires exact status accounting, a final 200 and the original measured time bound',()=>{
 const good={polls:3,pending:1,transientFailures:1,heldMs:0,ready:true,statusReads:[{ms:1,status:202},{ms:120000,status:504},{ms:1,status:200}]};
 assert.equal(japanDriveDeliveryPassed(good),true);
 for(const mutate of [v=>v.transientFailures=0,v=>v.pending=2,v=>v.polls=4,v=>v.ready=false,v=>v.statusReads[2].status=504,
  v=>v.statusReads[0].status=404,v=>v.statusReads[0].status=200,v=>v.statusReads[1].ms=450000,v=>v.heldMs=450001,
  v=>v.statusReads[0].ms=NaN,v=>delete v.transientFailures]){
  const bad=structuredClone(good);mutate(bad);assert.equal(japanDriveDeliveryPassed(bad),false);
 }
});
