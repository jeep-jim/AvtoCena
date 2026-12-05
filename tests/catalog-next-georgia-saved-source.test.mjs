import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {collectGeorgiaSavedSource,openGeorgiaSavedSource,georgiaSavedSourceRoot} from '../scripts/catalog-next/georgia-saved-source.mjs';
import {parseAutoPapaSavedPage,autoPapaSourceUrl,AUTOPAPA_HEADERS} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {openGeorgiaNormalizedSource} from '../scripts/catalog-next/georgia-normalized-source.mjs';
import {autoPapaHtml,pageUrl} from './helpers/georgia-saved-source-fixtures.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
function deps(htmls=[autoPapaHtml({page:1}),autoPapaHtml({page:2})]) {
  const identity={runId:'911',attempt:'1',revision:'a'.repeat(40)},root=georgiaSavedSourceRoot(identity),objects=new Map(),events=[],requests=[];
  let tick=Date.parse('2026-12-05T20:00:00.000Z');
  const storage={root,assertPrivateBucket:async()=>events.push('private'),read:async key=>{events.push('read:'+key);return objects.get(key)??null;},
    create:async(key,bytes,condition)=>{assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));events.push('create:'+key);}};
  return {identity,storage,objects,events,requests,now:()=>new Date(tick++).toISOString(),pause:async ms=>{assert.equal(ms,250);},
    assertAuthority:async id=>{assert.equal(id,'autopapa_georgia_open');events.push('owner');return true;},
    request:async(url,options)=>{const page=requests.length+1;assert.equal(url,autoPapaSourceUrl(page));assert.equal(options.method,'GET');
      assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.deepEqual(options.headers,AUTOPAPA_HEADERS);
      if(page>1){assert.ok(events.includes('read:'+root+'raw/autopapa-list/'+(page-1)+'.bin'));
        assert.ok(events.includes('read:'+root+'response-receipts/autopapa-list/'+(page-1)+'.json'));}
      requests.push(url);events.push('get:'+page);const spec=htmls[page-1];assert.notEqual(spec,undefined,'no additional source request');
      return new Response(typeof spec==='string'?spec:spec.body,{status:typeof spec==='string'?200:spec.status,headers:{'content-type':'text/html'}});
    }};
}
test('actual article/pager decoder retains pre2015, unknown-year and two missing-price cards independent of old parser caps',()=>{
  const markup=autoPapaHtml({rows:[{id:'100001',year:2014,price:499},{id:'100002',year:2015,price:5000001},
    {id:'100003',year:2019,price:null},{id:'100004',year:2020,price:null},{id:'100005',year:null,price:1000}]});
  const value=parseAutoPapaSavedPage(Buffer.from(markup),autoPapaSourceUrl(1));assert.equal(value.items.length,5);
  assert.deepEqual(value.items.map(row=>row.facts.year.value),[2014,2015,2019,2020,null]);
  assert.deepEqual(value.items.map(row=>row.facts.sourcePrice.value),[499,5000001,null,null,1000]);
  assert.ok(value.items.every(row=>row.imageUrls.length===1));assert.equal(value.pagination.nextPage,2);
});
test('bound Car/Product schema augments its exact canonical article without admitting unrelated structured cars',()=>{
  const markup=autoPapaHtml({rows:[{id:'100001',year:2021,price:null}],jsonRows:[
    {'@type':['Car','Product'],url:'https://autopapa.ge/en/usd/toyota/camry/100001',brand:{name:'Toyota'},model:'Camry',vehicleModelDate:'2021',
      offers:{'@type':'Offer',price:'1',priceCurrency:'USD'},image:['https://autopapa.ge/a.jpg','https://autopapa.ge/b.jpg']},
    {'@type':'Car',url:'https://foreign.invalid/en/usd/toyota/camry/100001',vehicleModelDate:'2099',offers:{price:'9999999',priceCurrency:'XXX'}},
  ]});
  const value=parseAutoPapaSavedPage(Buffer.from(markup),autoPapaSourceUrl(1));assert.equal(value.items.length,1);
  assert.equal(value.items[0].facts.sourcePrice.value,1);assert.equal(value.items[0].facts.year.value,2021);
  assert.equal(value.items[0].imageUrls.length,3);assert.equal(value.diagnostics.structuredBoundIds,1);
});
test('USD fractional text preserves its decimal value and ambiguous dot grouping never multiplies a price',async()=>{
  const values=['10000.25','10,000.25','10 000.25','0.25','10,000','10 000','0.125','100.250','10.000','1.234.567'];
  const markup=autoPapaHtml({last:1,rows:values.map((price,index)=>({id:String(710001+index),year:2015,price}))});
  const decoded=parseAutoPapaSavedPage(Buffer.from(markup),autoPapaSourceUrl(1));
  assert.deepEqual(decoded.items.map(row=>row.facts.sourcePrice.value),[10000.25,10000.25,10000.25,0.25,10000,10000,null,null,null,null]);
  assert.ok(decoded.items.slice(6).every(row=>row.facts.sourcePrice.status==='ambiguous'&&row.facts.sourcePrice.rawValues.length===1));
  const f=deps([markup]),saved=await collectGeorgiaSavedSource(f),normalized=await openGeorgiaNormalizedSource({...f,expectedCollectionSha256:saved.collection.sha256,baseline:null}),rows=[];
  for await(const row of normalized.rows)rows.push(row);assert.equal(saved.sourceCount,10);assert.equal(rows.length,10);
  assert.equal(rows[0].offer.sourcePrice,10000.25);assert.equal(rows[3].offer.sourcePrice,0.25);assert.equal(normalized.getCompletion().unpriced,4);
  assert.deepEqual(f.objects.get(f.storage.root+'raw/autopapa-list/1.bin'),Buffer.from(markup));
});
test('an ambiguous display token cannot override independently bound structured fractional USD evidence',()=>{
  const markup=autoPapaHtml({last:1,rows:[{id:'710001',year:2015,price:'0.125'}],jsonRows:[{'@type':'Car',url:'https://autopapa.ge/en/usd/toyota/camry/710001',
    brand:'Toyota',model:'Camry',vehicleModelDate:'2015',offers:{'@type':'Offer',price:0.125,priceCurrency:'USD'}}]});
  const row=parseAutoPapaSavedPage(Buffer.from(markup),autoPapaSourceUrl(1)).items[0];assert.equal(row.facts.sourcePrice.status,'exact');assert.equal(row.facts.sourcePrice.value,0.125);
  assert.match(row.rawCard.html,/0\.125/);
});
test('unknown pager/current/next scope, gaps, empty responses and premature terminal are never complete pages',()=>{
  for(const html of [autoPapaHtml().replace('class="pager"','class="unknown"'),autoPapaHtml({active:2}),autoPapaHtml({next:3}),
    autoPapaHtml().replace(pageUrl(2),'/en/usd/search?page=2'),autoPapaHtml({rows:[]}),'<html>captcha</html>',
    autoPapaHtml({page:1,last:2,next:null})])assert.throws(()=>parseAutoPapaSavedPage(Buffer.from(html),autoPapaSourceUrl(1)),/georgia_autopapa_html_/);
});
test('complete observed-next traversal archives every page and reopens as an explicitly AutoPapa-only source',async()=>{
  const f=deps(),saved=await collectGeorgiaSavedSource(f);assert.equal(f.requests.length,2);assert.equal(f.objects.size,6);
  assert.equal(saved.sourceCount,2);assert.equal(saved.captureComplete,true);assert.equal(saved.marketCoverageComplete,false);
  assert.equal(saved.providers[0].sourceCount,2);assert.equal(saved.providers[1].status,'not_collected');assert.equal(saved.providers[1].sourceCount,null);
  assert.equal(saved.providers[0].paginationProof.terminalPage,2);assert.equal(saved.providers[0].paginationProof.upstreamAtomicSnapshot,false);
  const opened=await openGeorgiaSavedSource({...f,expectedCollectionSha256:saved.collection.sha256}),pages=[];
  for await(const page of opened.pages)pages.push(page);assert.equal(pages.length,2);assert.equal(pages[0].items.length,1);
  assert.equal(opened.sourceObservedAt,saved.sourceObservedAt);assert.equal(opened.sourceCompleteness,false);assert.equal(opened.withdrawalAuthority,false);
  assert.equal(f.requests.length,2);await assert.rejects(collectGeorgiaSavedSource(f),/capture_exists/);assert.equal(f.requests.length,2);
});
test('raw bytes are read back before decoding and every continuation is bound to retained previous receipt',async()=>{
  const f=deps(),native=TextDecoder.prototype.decode;let decoded=0;
  TextDecoder.prototype.decode=function(bytes,...rest){if(Buffer.from(bytes).includes(Buffer.from('<html>'))){decoded++;
    const page=f.requests.length;assert.ok(f.events.includes('read:'+f.storage.root+'raw/autopapa-list/'+page+'.bin'));}
    return native.call(this,bytes,...rest);};
  try{await collectGeorgiaSavedSource(f);assert.equal(decoded,2);}finally{TextDecoder.prototype.decode=native;}
});
test('all duplicate appearances are retained and the latest observed canonical ID is normalized once',async()=>{
  const f=deps([autoPapaHtml({page:1,rows:[{id:'100001',year:2015,price:10000},{id:'100002',year:null,price:null}]}),
    autoPapaHtml({page:2,rows:[{id:'100001',year:2015,price:20000}]})]);
  const saved=await collectGeorgiaSavedSource(f),proof=saved.providers[0].paginationProof;
  assert.equal(proof.rawRows,3);assert.equal(proof.uniqueSourceIds,2);assert.equal(proof.duplicateRows,1);assert.equal(saved.sourceCount,2);
  const normalized=await openGeorgiaNormalizedSource({...f,expectedCollectionSha256:saved.collection.sha256,baseline:null}),rows=[];
  for await(const row of normalized.rows)rows.push(row);
  assert.equal(rows.length,2);assert.equal(rows.find(row=>row.sourceOfferId==='100001').offer.sourcePrice,20000);
  assert.equal(rows.find(row=>row.sourceOfferId==='100001').rawRef.pageNumber,2);assert.equal(normalized.getCompletion().rows,2);
  assert.equal(normalized.getCompletion().unknownYear,1);assert.equal(f.requests.length,2);
});
test('403/302/unknown-body failures are archived once and cannot seal a complete collection or issue subsequent pages',async()=>{
  for(const spec of [{status:403,body:'PRIVATE_403'},{status:302,body:'PRIVATE_REDIRECT'},{status:200,body:'PRIVATE_UNKNOWN'}]) {
    const f=deps([autoPapaHtml(),spec]);await assert.rejects(collectGeorgiaSavedSource(f),/georgia_/);assert.equal(f.requests.length,2);
    assert.equal(f.objects.has(f.storage.root+'collection.json'),false);assert.ok(f.objects.has(f.storage.root+'raw/autopapa-list/2.bin'));
    const receipt=JSON.parse(f.objects.get(f.storage.root+'response-receipts/autopapa-list/2.json'));assert.notEqual(receipt.failure,null);
    assert.equal(receipt.raw.sha256,hash(Buffer.from(spec.body)));assert.equal(receipt.response.httpStatus,spec.status);
  }
});
test('terminal earlier than a page actually advertised by the chain stays incomplete without guessing a total',async()=>{
  const f=deps([autoPapaHtml({page:1,last:1472,next:2}),autoPapaHtml({page:2,last:2,next:null})]);
  await assert.rejects(collectGeorgiaSavedSource(f),/terminal_before_advertised_page/);assert.equal(f.requests.length,2);
  assert.equal(f.objects.has(f.storage.root+'collection.json'),false);
});
test('raw/receipt/proof changes and mutations after reopen fail before yielding trusted rows',async()=>{
  for(const target of ['raw/autopapa-list/1.bin','response-receipts/autopapa-list/2.json','collection.json']) {
    const f=deps(),saved=await collectGeorgiaSavedSource(f);f.objects.set(f.storage.root+target,Buffer.from('PRIVATE_CHANGED'));
    await assert.rejects(openGeorgiaSavedSource({...f,expectedCollectionSha256:saved.collection.sha256}),/georgia_saved_source_/);
  }
  const f=deps(),saved=await collectGeorgiaSavedSource(f),opened=await openGeorgiaSavedSource({...f,expectedCollectionSha256:saved.collection.sha256});
  f.objects.set(f.storage.root+'raw/autopapa-list/1.bin',Buffer.from('PRIVATE_CHANGED'));
  await assert.rejects(opened.pages.next(),/raw_changed/);
});
test('owner disablement and private readback failure stop before the next source request',async()=>{
  for(const mode of ['owner','readback']) {
    const f=deps(),create=f.storage.create;let disabled=false;
    f.assertAuthority=async()=>!disabled;
    f.storage.create=async(key,bytes,condition)=>{await create(key,bytes,condition);
      if(key.endsWith('response-receipts/autopapa-list/1.json')){
        if(mode==='owner')disabled=true;else f.objects.set(key,Buffer.from('PRIVATE_CHANGED'));
      }};
    await assert.rejects(collectGeorgiaSavedSource(f),/authority|immutable_readback/);assert.equal(f.requests.length,1);
    assert.equal(f.objects.has(f.storage.root+'collection.json'),false);
  }
});
