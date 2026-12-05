import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildEuropeSearchRequest,buildEuropeDetailRequest} from '../scripts/catalog-next/europe-source-request.mjs';
import {EUROPE_SOURCE_POLICY_PATH,europeSourcePolicySha256} from '../scripts/catalog-next/europe-source-policy.mjs';
import {europeSourceScopeSha256} from '../scripts/catalog-next/europe-source-contract.mjs';

const policy = () => JSON.parse(readFileSync(new URL('../' + EUROPE_SOURCE_POLICY_PATH,import.meta.url),'utf8'));
function nested(request,kind) {
  const outer = new URL(request.url);
  assert.equal(outer.origin,'https://www.mobile.de');
  assert.equal(outer.pathname,'/consumer/api/search/' + kind);
  assert.deepEqual([...outer.searchParams.keys()],['url']);
  assert.equal(outer.username,'');assert.equal(outer.password,'');assert.equal(outer.hash,'');
  const inner = new URL(outer.searchParams.get('url'));
  assert.equal(inner.origin,'https://suchen.mobile.de');
  assert.equal(inner.username,'');assert.equal(inner.password,'');assert.equal(inner.hash,'');
  return inner;
}

test('Europe search serializes the exact2015+ first-registration request and binds the checked owner policy', () => {
  const p=policy(),request=buildEuropeSearchRequest({policy:p,pageNumber:1});
  const classic='https://suchen.mobile.de/fahrzeuge/search.html?isSearchRequest=true&vc=Car&fr=2015%3A&pageNumber=1';
  assert.deepEqual(request,{kind:'srp',routeId:'first-registration-2015-plus',pageNumber:1,
    url:'https://www.mobile.de/consumer/api/search/srp?url=' + encodeURIComponent(classic),
    scopeSha256:europeSourceScopeSha256(p.scope),policySha256:europeSourcePolicySha256(p)});
  const inner=nested(request,'srp');
  assert.equal(inner.href,classic);assert.equal(inner.pathname,'/fahrzeuge/search.html');
  assert.deepEqual([...inner.searchParams],[['isSearchRequest','true'],['vc','Car'],['fr','2015:'],['pageNumber','1']]);
  for(const key of ['pw','cc','dam','year','age','priceFrom','priceTo']) assert.equal(inner.searchParams.has(key),false);
  assert.equal(Object.isFrozen(request),true);
});

test('pagination has no arbitrary page quota, and no date lookup introduces an age or upper-year cap', () => {
  const p=policy(),OriginalDate=globalThis.Date;
  globalThis.Date=class {constructor(){throw Error('request_builder_clock_forbidden');}static now(){throw Error('request_builder_clock_forbidden');}};
  try {
    for(const pageNumber of [1,26,100,50001,Number.MAX_SAFE_INTEGER]) {
      const request=buildEuropeSearchRequest({policy:p,pageNumber}),inner=nested(request,'srp');
      assert.equal(request.pageNumber,pageNumber);assert.equal(inner.searchParams.get('pageNumber'),String(pageNumber));
      assert.equal(inner.searchParams.get('fr'),'2015:');
      assert.equal(request.scopeSha256,europeSourceScopeSha256(p.scope));
    }
  } finally {globalThis.Date=OriginalDate;}
});

test('missing, coerced, negative, fractional and unsafe page numbers cannot create a request', () => {
  for(const pageNumber of [undefined,null,0,-1,1.5,'1',true,NaN,Infinity,-Infinity,Number.MAX_SAFE_INTEGER+1,1n]) {
    assert.throws(()=>buildEuropeSearchRequest({policy:policy(),pageNumber}),/europe_source_request_page_number/);
  }
  assert.throws(()=>buildEuropeSearchRequest({policy:policy()}),/europe_source_request_input/);
});

test('a scope change, inherited old filter, quota or unapproved execution authority is rejected', () => {
  for(const change of [p=>{p.scope.years.min=2020;},p=>{p.scope.years.max=2026;},
    p=>{p.scope.years.max=2099;},p=>{p.scope.powerHp={mode:'range',min:1,max:null};},
    p=>{p.scope.engineCc={mode:'range',min:null,max:3000};},p=>{p.damage.mode='exclude_damaged';},
    p=>{p.limits.maximumPages=100;},p=>{p.limits.maximumSourceRows=50000;},
    p=>{p.sourceId='autoscout_europe_open';},p=>{p.authority.collection=true;}]) {
    const p=policy();change(p);
    assert.throws(()=>buildEuropeSearchRequest({policy:p,pageNumber:1}),/europe_(?:policy|source)_/);
  }
});

test('request wrappers reject arbitrary URLs, credentials, parameters, accessors and proxies without invoking them', () => {
  const input={policy:policy(),pageNumber:1};let accessed=0;
  const accessor={policy:policy(),get pageNumber(){accessed++;throw Error('untrusted_getter');}};
  const proxy=new Proxy(input,{ownKeys(){accessed++;throw Error('untrusted_proxy');}});
  const symbol={...input,[Symbol('extra')]:true};
  for(const extra of [{url:'https://other.invalid/'},{headers:{authorization:'private'}},{dam:false},
    {powerFrom:1},{engineTo:3000},{yearTo:2026},{routeId:'other'},{fetch:()=>{accessed++;}}]) {
    assert.throws(()=>buildEuropeSearchRequest({...input,...extra}),/europe_source_request_input/);
  }
  for(const value of [undefined,null,[],accessor,proxy,symbol,Object.create(input)]) {
    assert.throws(()=>buildEuropeSearchRequest(value),/europe_source_request_input/);
  }
  assert.equal(accessed,0);
});

test('canonical policy key order does not change a request and later input edits cannot alter its descriptor', () => {
  const p=policy(),before=JSON.stringify(p),request=buildEuropeSearchRequest({policy:p,pageNumber:2});
  assert.equal(JSON.stringify(p),before);
  const reversed=Object.fromEntries(Object.entries(p).reverse());
  assert.deepEqual(buildEuropeSearchRequest({policy:reversed,pageNumber:2}),request);
  p.scope.years.min=2020;p.damage.mode='exclude_damaged';
  assert.equal(nested(request,'srp').searchParams.get('fr'),'2015:');
  assert.equal(Object.isFrozen(request),true);
  assert.throws(()=>{request.url='https://other.invalid/';},TypeError);
});

test('detail requests use only the canonical mobile.de positive decimal ID with exact historical encoding', () => {
  for(const sourceOfferId of ['1','462337527','90071992547409931234567890']) {
    const request=buildEuropeDetailRequest({sourceOfferId});
    const classic='https://suchen.mobile.de/fahrzeuge/details.html?id=' + sourceOfferId;
    assert.deepEqual(request,{kind:'vip',sourceOfferId,
      url:'https://www.mobile.de/consumer/api/search/vip?url=' + encodeURIComponent(classic)});
    const inner=nested(request,'vip');assert.equal(inner.href,classic);
    assert.deepEqual([...inner.searchParams],[['id',sourceOfferId]]);
    assert.equal(Object.isFrozen(request),true);
  }
});

test('unsafe, noncanonical and injected detail IDs are rejected without coercion', () => {
  for(const sourceOfferId of [undefined,null,0,1,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,1n,
    '', '0','00','01','-1','+1','1.0','1e3',' 1','1 ','１','1&foo=bar','1%26foo=bar','1#fragment',
    'https://suchen.mobile.de/fahrzeuge/details.html?id=1',{toString(){throw Error('coercion_forbidden');}}]) {
    assert.throws(()=>buildEuropeDetailRequest({sourceOfferId}),/europe_source_request_source_offer_id/);
  }
  for(const input of [undefined,null,{},[],{sourceOfferId:'1',url:'https://other.invalid/'},
    {sourceOfferId:'1',sourceId:'autoscout_europe_open'}]) {
    assert.throws(()=>buildEuropeDetailRequest(input),/europe_source_request_input/);
  }
});
