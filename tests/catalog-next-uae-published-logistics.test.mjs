import assert from 'node:assert/strict';
import test from 'node:test';
import {verifyUaePublishedLogistics} from '../scripts/catalog-next/uae-local-live.mjs';

const pricingRuntimeSha='782f8ad661f1f2ba383231acf6600a404f5340f8';
const city='Новокузнецк',port='Астрахань',origin='https://avtocena.com';
const generationId='gen_uae_1234_1',manifestSha256='a'.repeat(64),pricingAsOf='2026-12-10T07:00:00.000Z';
const usd={currency:'USD',rateDate:'2026-12-10',effectiveRate:86.1234};
const logisticsRub=344494;

function fixture({override,redirect='http',zero=false}={}) {
  const freight=override??logisticsRub,delivery=90000;
  const prices={[port]:1000000+freight,[city]:1000000+freight+delivery};
  const item={id:'c'.repeat(24),market:'uae',paidDubicars:true,make:'Toyota',year:2022,totalRub:prices[city],
    ...(override===undefined?{}:{vehicleCategory:'N1',transportToBorderRub:override}),
    preparedUaeSelection:{version:1,generationId,city},preparedUaeCityPrices:{version:1,generationId,values:prices},
    calculationSnapshot:{deliveryQuote:{origin:port,city,amountRub:delivery,status:'estimated'}}};
  const search={ok:true,generationId,preparedUae:{generationId,manifestSha256,pricingAsOf,sourceObservedAt:'2026-12-09T07:00:00.000Z'},
    rates:[{currency:'AED',effectiveRate:24},{...usd}],ratesUpdatedAt:pricingAsOf,page:1,total:zero?0:1,items:zero?[]:[item]};
  const headers={'x-avtocena-uae-generation':generationId,'x-avtocena-uae-manifest':manifestSha256};
  const ledger={rateDate:usd.rateDate,rateRub:usd.effectiveRate,logisticsUsd:4000,logisticsRub,pricedRows:search.total};
  const html=body=>new Response(body,{headers:{'content-type':'text/html; charset=UTF-8'}});
  const row=(id,amount)=>amount?'<div data-price-line="'+id+'" data-price-amount-rub="'+amount+'"><span class="ac-cost-amount">'+amount.toLocaleString('ru-RU')+' ₽</span></div>':'';
  const requested=[];
  const f={search,item,headers,ledger,requested,changeMarkup:s=>s,changeLocation:s=>s,changeCityLocation:s=>s};
  const fetcher=async(url,options)=>{
    requested.push(url.href);
    assert.equal(url.origin,origin);assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'manual');assert.equal(options.cache,'no-store');assert.ok(options.signal);
    const p=url.searchParams,destination=p.get('city');
    if(url.pathname==='/api/catalog/search'){
      assert.equal(p.get('market'),'uae');assert.equal(p.get('hasPrice'),'yes');assert.equal(p.get('includeRates'),'1');
      assert.equal(p.has('preparedCut'),false);assert.equal(destination,city);
      return Response.json(search,{headers});
    }
    assert.equal(p.get('preparedCut'),generationId);
    const base='/cars/offer/'+item.id;
    const cityThenSlug=redirect==='city-then-slug';
    if(cityThenSlug&&[city,port].includes(destination)){
      const canonical=new URL(url);
      canonical.searchParams.set('city',destination===city?'novokuznetsk':'astrakhan');
      return new Response(null,{status:308,headers:{location:f.changeCityLocation(canonical.pathname+canonical.search)}});
    }
    const detailCity=cityThenSlug?{novokuznetsk:city,astrakhan:port}[destination]:destination;
    assert.ok([city,port].includes(detailCity));
    if(url.pathname===base&&redirect){
      const location=f.changeLocation(base+'/toyota-yaris'+url.search);
      return redirect==='http'?new Response(null,{status:308,headers:{location}}):
        html('<meta id="__next-page-redirect" http-equiv="refresh" content="0;url='+location.replaceAll('&','&amp;')+'"/>');
    }
    const total=prices[detailCity],schema={'@type':'Car',url:url.href,offers:{url:url.href,price:total,priceCurrency:'RUB'}};
    return html(f.changeMarkup('<main data-offer-id="'+item.id+'" data-offer-price-rub="'+total+'">'+
      '<script type="application/ld+json">'+JSON.stringify(schema)+'</script>'+
      '<div class="ac-inline-parameters"><div class="ac-original-calculation"><details class="ac-offer-breakdown">'+
      '<summary>'+row('car',1000000)+'</summary>'+row('logistics',freight)+row('rf-delivery',detailCity===city?delivery:0)+
      '</details></div></div></main>',detailCity));
  };
  f.fetcher=fetcher;
  f.run=extra=>verifyUaePublishedLogistics({pricingRuntimeSha,generationId,manifestSha256,pricingAsOf,ledger,fetcher,...extra});
  return f;
}

test('old or unbound workers do not run the public freight probe',async()=>{
  const f=fixture();
  for(const value of [undefined,'1d5bb7455c162a65bf06e1b20f392122badfad66','d6829545060101a69b6fa49aa456016ce28e9026'])
    assert.equal(await f.run({pricingRuntimeSha:value}),null);
  assert.deepEqual(f.requested,[]);
});

test('one accepted USD quote feeds two city ledgers across HTTP, streamed and direct SSR, with no vehicle identifiers in output',async()=>{
  for(const redirect of ['http','meta',false]){
    const f=fixture({redirect}),result=await f.run(redirect==='meta'?{ledger:undefined}:{});
    assert.equal(result.status,'verified');assert.equal(result.logisticsRub,344494);assert.equal(result.rateRub,86.1234);
    assert.equal(result.tariffVerified,true);assert.equal(result.checkedCities,2);assert.equal(result.requests,redirect?5:3);
    assert.equal(result.requests,f.requested.length);assert(!JSON.stringify(result).includes(f.item.id));
    assert(!JSON.stringify(result).includes('https://'));
  }
});

test('canonical city followed by a streamed vehicle slug preserves both UAE price checks',async()=>{
  const f=fixture({redirect:'city-then-slug'});
  const result=await f.run();
  assert.equal(result.status,'verified');
  assert.equal(result.checkedCities,2);
  assert.equal(result.requests,7);
  assert.deepEqual(f.requested.slice(1).map(url=>new URL(url).searchParams.get('city')),
    [city,'novokuznetsk','novokuznetsk',port,'astrakhan','astrakhan']);
});

test('a second redirect cannot change the city, the vehicle or the exact generation',async()=>{
  for(const alter of [
    location=>location.replace('novokuznetsk','astrakhan'),
    location=>location.replace('c'.repeat(24),'d'.repeat(24)),
    location=>location.replace(generationId,'gen_uae_4321_1'),
    location=>'https://example.invalid'+location,
  ]){
    const f=fixture({redirect:'city-then-slug'});f.changeLocation=alter;
    await assert.rejects(f.run(),/uae_local_live_detail_url/);
    assert.equal(f.requested.length,3);
  }
});

test('a verified N1 override cannot count as the standard USD tariff, and M1 cannot borrow it',async()=>{
  for(const override of [0,225000]){
    const f=fixture({override}),result=await f.run();
    assert.equal(result.customTransport,true);assert.equal(result.tariffVerified,false);assert.equal(result.checkedCities,2);
    f.item.vehicleCategory='M1';await assert.rejects(f.run(),/breakdown_logistics/);
  }
});

test('React streaming links two delayed segments only to the card that owns the price placeholder',async()=>{
  const stream=s=>s.replace(/(<div class="ac-original-calculation">)([\s\S]+?)(<\/details>)(<\/div>)/,
    '<template id="P:a"></template>')+
    '<div hidden id="S:a"><div class="ac-original-calculation"><template id="P:b"></template></div></div>'+
    '<div hidden id="S:b">'+s.match(/<details[\s\S]+?<\/details>/)[0]+'</div>'+
    '<script>$RS("S:b","P:b")</script><script>$RS=function(){};$RS("S:a","P:a")</script>';
  const valid=fixture();valid.changeMarkup=stream;
  assert.equal((await valid.run()).tariffVerified,true);
  for(const change of [s=>s.replace(',"P:a"',',"P:9"'),s=>s.replace('id="P:a"','id="P:7"'),
    s=>s.replace('id="S:b"','id="S:c"'),s=>s.replace('$RS("S:b"','other("S:b"'),
    s=>s+'<div hidden id="S:a"></div>',s=>s+'<script>$RS("S:a","P:a")</script>',
    s=>s.replace('data-price-line="logistics"','data-price-line="wrong"')]){
    const bad=fixture();bad.changeMarkup=s=>change(stream(s));
    await assert.rejects(bad.run(),/uae_local_live_(?:segment|breakdown)/);
  }
});

test('no priced inventory or only saved personal quotes do not claim tariff evidence',async()=>{
  const f=fixture({zero:true}),r=await f.run();
  assert.equal(r.status,'no_eligible_card');assert.equal(r.tariffVerified,false);assert.equal(r.requests,1);
  f.ledger.pricedRows=1;await assert.rejects(f.run(),/ledger/);
  const saved=fixture();saved.changeMarkup=s=>s.replace('ac-inline-parameters','ac-inline-parameters ac-personal-parameters');
  const skipped=await saved.run();assert.equal(skipped.status,'no_eligible_card');assert.equal(skipped.checkedCities,0);
});

test('a public quote gets a two-city check when earlier search results have saved previews',async()=>{
  const f=fixture({redirect:false});
  const saved=[];
  for(const prefix of ['1','2','3','4']){
    saved.push({...f.item,id:prefix.repeat(24),savedCalculationPreview:{totalRub:f.item.totalRub}});
  }
  f.search.items=[...saved,f.item];
  f.search.total=f.ledger.pricedRows=f.search.items.length;
  const personalReads=[];
  const fetcher=async(url,options)=>{
    const personal=saved.find(car=>url.pathname==='/cars/offer/'+car.id);
    if(!personal)return f.fetcher(url,options);
    personalReads.push(personal.id);
    return new Response('<main data-offer-id="'+personal.id+'"><div class="ac-inline-parameters ac-personal-parameters"></div></main>',
      {headers:{'content-type':'text/html; charset=UTF-8'}});
  };
  const result=await f.run({fetcher});
  assert.equal(result.status,'verified');
  assert.equal(result.tariffVerified,true);
  assert.equal(result.checkedCities,2);
  assert.equal(result.requests,3);
  assert.deepEqual(personalReads,[]);
});

test('a wrong generation, date, missing quote, ambiguous rate or wrong city index fails before card reads',async()=>{
  for(const change of [f=>f.headers['x-avtocena-uae-generation']='gen_uae_9_1',
    f=>f.search.preparedUae.manifestSha256='b'.repeat(64),f=>f.search.ratesUpdatedAt='2026-12-12',
    f=>f.search.rates.pop(),f=>f.search.rates.push({...usd}),f=>f.ledger.rateRub=90,
    f=>f.search.rates[1].rateDate='2026-12-11',f=>f.item.preparedUaeCityPrices.generationId='gen_uae_2_1',
    f=>f.ledger.rateDate=f.search.rates[1].rateDate='2026-12-02',
    f=>f.item.totalRub++,f=>f.item.calculationSnapshot.deliveryQuote.origin='Москва']){
    const f=fixture();change(f);await assert.rejects(f.run(),/uae_local_live_/);assert.equal(f.requested.length,1);
  }
});

test('a canonical redirect must keep origin, vehicle, city and cut, and may not acquire extra parameters',async()=>{
  for(const change of [s=>'https://elsewhere.invalid'+s,s=>s.replace('c'.repeat(24),'f'.repeat(24)),
    s=>s.replace(generationId,'gen_uae_99_1'),s=>s+'&city=x',s=>s+'&calculation=custom']){
    const f=fixture();f.changeLocation=change;await assert.rejects(f.run(),/detail_url/);assert.equal(f.requested.length,2);
  }
});

test('reject wrong city ledgers, altered visible amounts, duplicate freight and foreign structured data',async()=>{
  for(const change of [s=>s.replaceAll('344494','258370'),s=>s.replace('logistics','missing'),
    s=>s.replace('344\u00a0494','258\u00a0370'),s=>s.replace('data-price-line="car"','data-price-line="logistics"'),
    s=>s.replaceAll(generationId,'gen_uae_8_1'),s=>s.replace('data-offer-id=','data-fake-id='),
    s=>s.replace('data-price-amount-rub="1000000"','data-price-amount-rub="999999"'),
    (s,c)=>c===port?s.replace('data-offer-price-rub="','data-offer-price-rub="1'):s]){
    const f=fixture();f.changeMarkup=change;await assert.rejects(f.run(),/uae_local_live_/);
  }
});

const management='a10b2aed9dc8f2c60e80c7004515a24b66ed441d';
test('only the first management search gets cold-read time, both city checks and the unpinned search remain mandatory',async t=>{
  const delays=[];
  t.mock.method(AbortSignal,'timeout',ms=>{delays.push(ms);return new AbortController().signal;});
  const f=fixture(),result=await f.run({pricingRuntimeSha:management,ledger:undefined});
  assert.equal(result.status,'verified');assert.equal(result.checkedCities,2);
  assert.equal(result.pricingRuntimeSha,management);
  assert.equal(f.requested.length,5);
  assert.deepEqual(delays,[150000,90000,30000,30000,30000,30000]);
  f.headers['x-avtocena-uae-generation']='gen_uae_100_1';
  await assert.rejects(f.run({pricingRuntimeSha:management}),/uae_local_live_generation_headers/);
  assert.equal(f.requested.length,6);
});

test('freight probe reports only observed deadlines and the failing stage, with no second request',async t=>{
  const timers=[];
  t.mock.method(AbortSignal,'timeout',ms=>{
    const timer=new AbortController();timers.push(timer);return timer.signal;
  });
  for(const [step,phase] of [[1,'search'],[2,'city'],[3,'port']]){
    for(const reason of ['fetch','timeout','deadline','body']){
      const f=fixture({redirect:false});let calls=0; timers.length=0;
      const fail=async(url,options)=>{
        calls++;
        if(calls!==step)return f.fetcher(url,options);
        if(reason==='timeout')timers.at(-1).abort();
        if(reason==='deadline')timers[0].abort();
        if(reason==='body'){
          const stream=new ReadableStream({start(controller){controller.error(Error('secret'));}});
          return new Response(stream,{headers:{...f.headers,'content-type':step===1?'application/json':'text/html'}});
        }
        throw Error('uae_local_live_secret');
      };
      await assert.rejects(f.run({pricingRuntimeSha:management,fetcher:fail}),
        {message:'uae_local_live_freight_'+phase+'_'+reason});
      assert.equal(calls,step);
    }
  }
});

test('invalid search JSON and malformed public URLs cannot leak data through the diagnostic code',async()=>{
  const f=fixture();
  await assert.rejects(f.run({pricingRuntimeSha:management,fetcher:async()=>
    new Response('secret',{headers:{...f.headers,'content-type':'application/json'}})}),
    {message:'uae_local_live_freight_search_json'});
  f.changeLocation=()=> 'https://[private';
  await assert.rejects(f.run({pricingRuntimeSha:management}),{message:'uae_local_live_freight_city_failed'});
  assert.equal(f.requested.length,2);
});
