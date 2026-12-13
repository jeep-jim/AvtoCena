import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JAPAN_NATIONAL_RUNTIME as runtimeSha,JAPAN_NATIONAL_RETAINED_RUNTIME as retained} from '../scripts/catalog-next/japan-national-code-scope.mjs';
import {japanDriveCatalogUrl,japanDriveScalarCountApiUrl} from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {createJapanNationalDelivery,nationalDeliveryWindow,checkJapanNationalCount,checkJapanNationalFirstPage,checkedJapanDriveSearch} from '../scripts/catalog-next/japan-drive-live.mjs';

// Synthetic protocol fixtures only. These tests never contact a site or produce live acceptance.
const ticket='b'.repeat(32),endpoint='https://avtocena.com/api/catalog/japan-drive-status?ticket=';
const query=japanDriveCatalogUrl('awd',runtimeSha);
const transport={httpStatus:200,mimeCategory:'json',bodySha256:'c'.repeat(64)};
function fixture(){
 const summary={total:98,observedAt:new Date().toISOString(),stale:false,upperBound:false};
 const value={ok:true,countSummary:summary,countIncomplete:false,items:[],total:98};
 const heading={total:'98',observedAt:summary.observedAt};
 const navigation={total:98,pageCount:5,cursors:{2:'bound',5:'j5.7.0.5.'+'a'.repeat(64)+'.-.'+'f'.repeat(64)}};
 const first={...value,page:1,pageSize:24,sourceScopeComplete:true,hasMore:true,nextCursor:'bound',japanNavigation:navigation,
  items:Array.from({length:24},(_,i)=>({id:'ajes-stats-'+i,market:'japan',drive:'awd'})),reads:1,partial:false,stale:false,interrupted:false,scanLimited:false,
  sourceReceipts:[{version:1,requestId:'11111111-1111-4111-8111-111111111111',queryHash:'d'.repeat(64),table:'stats',kind:'list',page:1,pageSize:48,
   startedAt:summary.observedAt,finishedAt:summary.observedAt,stage:'storage',supplierAttempted:false,outcome:'fresh'}]};
 const warm={...first,total:null,countSummary:null,japanNavigation:undefined};
 const frame={},page={mainFrame:()=>frame,url:()=>query};
 const request={url:()=>endpoint+ticket,frame:()=>frame,method:()=>'GET',resourceType:()=>'fetch',redirectedFrom:()=>null,redirectedTo:()=>null};
 const update={ticket,update:{summary,navigation}};
 const reply=(status=200,payload=status===202?'':JSON.stringify(update))=>({url:request.url,request:()=>request,status:()=>status,
  headers:()=>({'content-type':'application/json'}),body:async()=>Buffer.from(payload)});
 let now=0,reads=0,sent=0;
 const delivery=createJapanNationalDelivery({runtimeSha,now:()=>now});
 const options={page,phase:'national_delivery',hold:async ms=>{now+=ms;},send:async()=>{sent++;return reply();}};
 const check=()=>checkJapanNationalCount(async (url,verify)=>{reads++;assert.equal(url,japanDriveScalarCountApiUrl());return verify(value,transport);},heading);
 return {check,heading,value,first,warm,update,delivery,options,request,reply,reads:()=>reads,sent:()=>sent,advance:ms=>{now+=ms;}};
}
test('the SSR and actual late ticket paths require the same independent count, timestamp, ordered LIST and last cursor',async()=>{
 for(const late of [false,true]){
  const v=fixture(),{delivery,request,options,reply}=v;
  if(late){
   await delivery.forward(request,{...options,send:async()=>reply(202)});
   await delivery.forward(request,options);
  }
  assert.equal(v.reads(),0);
  delivery.finish();
  const count=await v.check();
  assert.equal(count.probes,1);assert.equal(v.reads(),1);
  const warm=checkedJapanDriveSearch(v.warm,'awd',{runtimeSha,warm:true});
  const first=checkedJapanDriveSearch(v.first,'awd',{runtimeSha,nationalCount:count});
  checkJapanNationalFirstPage(warm,first,count);
  delivery.reconcile(count,first);
  assert.equal(delivery.stats.ready,late);assert.equal(JSON.stringify(delivery.stats).includes(ticket),false);
  for(const alter of [x=>x.items.reverse(),x=>x.items[4].id='ajes-stats-new',x=>x.nextCursor='other']){
   const bad=structuredClone(first);alter(bad);
   assert.throws(()=>checkJapanNationalFirstPage(warm,bad,count),/membership/);
  }
  const changed=structuredClone(first);changed.japanNavigation.cursors[5]=changed.japanNavigation.cursors[5].replace('.7.','.8.');
  assert.throws(()=>checkJapanNationalFirstPage(first,changed,count),/tail_changed/);
  if(late)assert.throws(()=>delivery.reconcile(count,changed),/national_update/);
 }
});
test('no ticket route for prior releases, wrong origin, extra params, foreign frame, redirect, unrelated page or two tickets',async()=>{
 assert.throws(()=>createJapanNationalDelivery({runtimeSha:retained}),/national_runtime/);
 for(const alternate of [endpoint+ticket+'&extra=1',endpoint+ticket+'&ticket='+ticket,endpoint+ticket+'#x',endpoint+'a'.repeat(31),
  endpoint+ticket.toUpperCase(),'http://avtocena.com/api/catalog/japan-drive-status?ticket='+ticket,endpoint.replace('avtocena.com','other.invalid')+ticket]){
  const v=fixture();
  await assert.rejects(v.delivery.forward({...v.request,url:()=>alternate},v.options),/national_ticket/);
  assert.equal(v.sent(),0);
 }
 for(const patch of [{frame:()=>({})},{method:()=>'POST'},{method:()=>'HEAD'},{resourceType:()=>'document'},{redirectedFrom:()=>({})}]){
  const v=fixture();await assert.rejects(v.delivery.forward({...v.request,...patch},v.options),/national_ticket/);assert.equal(v.sent(),0);
 }
 for(const patch of [{phase:'fwd_navigation'},{page:{url:()=>query+'&after=x'}},{page:{url:()=>query.replace('awd','fwd')}}]){
  const v=fixture(),options={...v.options,...patch,page:{...v.options.page,...patch.page}};
  await assert.rejects(v.delivery.forward(v.request,options),/national_ticket/);assert.equal(v.sent(),0);
 }
 const v=fixture();
 await v.delivery.forward(v.request,{...v.options,send:async()=>v.reply(202)});
 await assert.rejects(v.delivery.forward({...v.request,url:()=>endpoint+'e'.repeat(32)},v.options),/national_ticket/);
 assert.equal(v.sent(),0);assert.throws(()=>v.delivery.finish());
});
test('pending, missing, wrong and rejected responses cannot turn into acceptance or another poll',async()=>{
 for(const response of [v=>null,v=>v.reply(404),v=>v.reply(503),v=>v.reply(202,'false'),v=>v.reply(200,'{}'),
  v=>v.reply(200,'no'),v=>v.reply(200,'x'.repeat(4*1024**2+1)),v=>({...v.reply(),headers:()=>({'content-type':'text/plain'})}),
  v=>({...v.reply(),url:()=>endpoint+'d'.repeat(32)}),v=>v.reply(200,JSON.stringify({...v.update,ticket:'d'.repeat(32)}))]){
  const v=fixture();
  await assert.rejects(v.delivery.forward(v.request,{...v.options,send:async()=>response(v)}));
  assert.throws(()=>v.delivery.finish());await assert.rejects(v.delivery.forward(v.request,v.options));assert.equal(v.sent(),0);
 }
 const v=fixture();
 await v.delivery.forward(v.request,{...v.options,send:async()=>v.reply(202)});
 assert.throws(()=>v.delivery.finish(),/national_delivery/);assert.equal(v.reads(),0);
});
test('a slow fifth status read and its DOM projection share the original deadline, never reset it',async()=>{
 const v=fixture();let time=0;
 const remaining=nationalDeliveryWindow(580000,()=>time);
 for(const wait of [1200,2400,4800,9600]){
  time+=wait;v.advance(wait);
  await v.delivery.forward(v.request,{...v.options,send:async()=>v.reply(202)});
 }
 time+=12000;v.advance(12000);
 await v.delivery.forward(v.request,{...v.options,send:async()=>{
  assert.equal(v.delivery.stats.heldMs,0);
  time+=95000;v.advance(95000);
  assert.equal(remaining(),325000);
  return v.reply();
 }});
 v.delivery.finish();
 v.delivery.reconcile(await v.check(),v.first);
 assert.equal(v.delivery.stats.stage,'ready');assert.equal(v.delivery.stats.httpStatus,200);
 assert.equal(v.delivery.stats.polls,5);assert.equal(v.delivery.stats.pending,4);
 assert.deepEqual(v.delivery.stats.statusReads,[...Array(4).fill({ms:0,status:202}),{ms:95000,status:200}]);
 assert.equal(JSON.stringify(v.delivery.stats).includes(ticket),false);
 time=449999;assert.equal(remaining(),1);
 time++;assert.throws(remaining,/national_status_timeout/);
 const bounded=nationalDeliveryWindow(450017,()=>time);
 assert.equal(bounded(),17);time+=17;assert.throws(bounded,/national_status_timeout/);
});
test('real pending polls alone can be delayed, never duplicated; limit includes every 202',async()=>{
 const v=fixture();let requests=0;
 for(let i=1;i<=10;i++){
  await v.delivery.forward(v.request,{...v.options,send:async()=>{requests++;return v.reply(202);}});
  assert.equal(v.delivery.stats.heldMs,Math.max(i-6,0)*81000);
  v.advance(12000);
 }
 assert.equal(requests,10);assert.equal(v.delivery.stats.pending,10);
 assert.deepEqual(v.delivery.stats.statusReads,Array(10).fill({ms:0,status:202}));
 await assert.rejects(v.delivery.forward(v.request,v.options),/national_ticket/);
 assert.equal(v.sent(),0);assert.throws(()=>v.delivery.finish());
});
test('never retry or trust a failed, missing, stale, contradictory or non-exact count',async()=>{
 for(const change of [v=>v.heading.total='24',v=>v.heading.observedAt='wrong',v=>v.value.total=97,v=>v.value.countSummary.stale=true,
  v=>v.value.countSummary.upperBound=true,v=>v.value.countIncomplete=true,v=>v.value.items.push({}),v=>v.value.ok=false,
  v=>v.value.countSummary.observedAt=v.heading.observedAt=new Date(Date.now()-1800000).toISOString(),
  v=>Object.assign(v.value,{countIncomplete:true,total:null,countSummary:null})]){
  const v=fixture();change(v);await assert.rejects(v.check(),/national_api/);assert.equal(v.reads(),1);
 }
 const v=fixture();
 const invalid=structuredClone(v.update);invalid.update.summary.total=97;
 await v.delivery.forward(v.request,{...v.options,send:async()=>v.reply(200,JSON.stringify(invalid))});
 v.delivery.finish();const count=await v.check();assert.throws(()=>v.delivery.reconcile(count,v.first));
});
test('live order measures the actual filter before waiting for the heading and checking independent APIs',async()=>{
 const code=await readFile(new URL('../scripts/catalog-next/japan-drive-live.mjs',import.meta.url),'utf8');
 let at=0;
 for(const marker of ["phase='national_warm'","phase='browser'","phase='owner_unfiltered_navigation'","phase='owner_awd_filter'",
  'const filterStart=performance.now()', "name:'Полный',exact:true", "const rows=await waitForCorrectCards('awd')",
  "timing('awd','filter-click-to-correct-visible-cards'", "phase='national_delivery'","phase='national_count'","await checkJapanNationalCount(json,heading)",
  "await readSelections();","await both('awd','awd')","phase='fwd_navigation'","phase='back_navigation'","phase='awd_append'","phase='national_tail'","phase='final_health'"]){
  const index=code.indexOf(marker,at);assert.ok(index>=at,marker);at=index+marker.length;
 }
 assert.doesNotMatch(code,/route\.(?:fetch|fulfill)\(|waitForNationalCount/);
 const ticketHandler=code.slice(code.indexOf('if(status){'),code.indexOf('const page=await context.newPage'));
 assert.match(ticketHandler,/deliveryRemaining\(\)/);
 assert.doesNotMatch(ticketHandler,/90000/);
 assert.match(code,/timeout:deliveryRemaining\(\)/);
});

test('a separate FWD poll during Back must come from the exact FWD document and cannot be used for the AWD proof',async()=>{
 const v=fixture(),d=v.delivery,token='d'.repeat(32);
 const url=japanDriveCatalogUrl('fwd',runtimeSha),ref=()=>({referer:url});
 const page={...v.options.page,url:()=>url};
 const request={...v.request,headers:ref,url:()=>endpoint+token};
 const response={status:()=>200,url:()=>url,headers:()=>({'content-type':'text/html; charset=utf-8'})};
 const body=JSON.stringify(JSON.stringify({driveTicket:token}));
 assert.equal(d.isFwdRead(request,page,'fwd_browser'),false);
 assert.throws(()=>d.bindFwd(response,body));
 await d.forward(v.request,v.options);d.finish();d.reconcile(await v.check(),v.first);
 const snapshot=JSON.stringify(d.stats);
 assert.throws(()=>d.bindFwd(response,body.replace(token,ticket)));
 assert.throws(()=>d.bindFwd(response,body+body.replace(token,'a'.repeat(32))));
 assert.throws(()=>d.bindFwd({...response,url:()=>query},body));
 assert.throws(()=>d.bindFwd({...response,status:()=>302},body));
 assert.throws(()=>d.bindFwd({...response,headers:()=>({'content-type':'application/json'})},body));
 d.bindFwd(response,body);
 assert.throws(()=>d.bindFwd(response,body));
 for(const phase of ['national_delivery','back_browser','owner_awd_filter','national_count','awd_append'])
  assert.equal(d.isFwdRead(request,page,phase),false);
 for(const referer of [query,url+'&after=2',url.replace(/city=.*/,'city=A'),''])
  assert.equal(d.isFwdRead({...request,headers:()=>({referer})},page,'back_navigation'),false);
 for(const patch of [{url:()=>endpoint+ticket},{url:()=>endpoint+'a'.repeat(32)},{url:()=>endpoint+token+'&x=1'},
  {url:()=>endpoint.replace('avtocena.com','example.com')+token},{frame:()=>({})},{resourceType:()=>'xhr'},
  {method:()=>'POST'},{method:()=>'HEAD'},{redirectedFrom:()=>({})}])
  assert.equal(d.isFwdRead({...request,...patch},page,'back_navigation'),false);
 assert.equal(d.isFwdRead(request,v.options.page,'fwd_browser'),false);
 assert.equal(d.isFwdRead(request,page,'fwd_browser'),true);
 assert.equal(d.isFwdRead(request,v.options.page,'back_navigation'),true);
 assert.equal(d.isFwdRead(request,page,'back_navigation'),false);
 assert.equal(JSON.stringify(d.stats),snapshot);assert.equal(v.sent(),1);
 await assert.rejects(d.forward(request,v.options),/national_ticket/);
});
