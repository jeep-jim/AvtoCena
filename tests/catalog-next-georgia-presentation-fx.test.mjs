import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {historicalGeorgiaFxRequest,createGeorgiaHistoricalFx,verifyGeorgiaHistoricalFx,
  parseGeorgiaHistoricalCbrXml} from '../scripts/catalog-next/georgia-presentation-fx.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const receipt={market:'georgia',rates:{USD:{currency:'USD',cbrRate:83.3782,nominal:1,effectiveRate:83.3782,rateDate:'2026-12-05',rateSource:'cbr_live'}}};
const batch=()=>({receipt:structuredClone(receipt),receiptSha256:hash(JSON.stringify(receipt))});
const xml=(date='04.12.2026',nominal='1',value='82,0000')=>Buffer.from(`<?xml version="1.0"?><ValCurs Date="${date}"><Valute ID="R01235"><CharCode>USD</CharCode><Nominal>${nominal}</Nominal><Value>${value}</Value></Valute></ValCurs>`);
const make=(changes={})=>{const currentFxBatch=batch(),request=historicalGeorgiaFxRequest(currentFxBatch);
  return createGeorgiaHistoricalFx({currentFxBatch,...request,responseUrl:request.requestUrl,httpStatus:200,
    contentType:'text/xml; charset=windows-1251',observedAt:'2026-12-07T01:30:00.000Z',bytes:xml(),...changes});};

test('a prior publication becomes explicit display metadata without mutating the current frozen rate',()=>{
  const before=batch(),snapshot=JSON.stringify(before),request=historicalGeorgiaFxRequest(before);
  assert.equal(request.requestedDate,'2026-12-04');assert.match(request.requestUrl,/date_req=04%2F12%2F2026$/);
  const proof=make(),checked=verifyGeorgiaHistoricalFx({currentFxBatch:before,historicalFx:proof});
  assert.equal(checked.previousRates.USD.effectiveRate,82);assert.equal(checked.previousRates.USD.rateDate,'2026-12-04');
  assert.equal(checked.currentRateDate,'2026-12-05');assert.equal(JSON.stringify(before),snapshot);
  assert.equal(proof.observations[0].sha256,hash(xml()));assert.equal(proof.parentFxReceiptSha256,before.receiptSha256);
});
test('nominal and actual publication date are retained across an earlier weekend date',()=>{
  const value=make({bytes:xml('03.12.2026','10','820,0000')});
  assert.equal(value.previousRates.USD.nominal,10);assert.equal(value.previousRates.USD.effectiveRate,82);
  assert.equal(value.previousRates.USD.rateDate,'2026-12-03');
});
test('raw hash, declared historical rate and original FX receipt must all agree',()=>{
  for(const mutate of [p=>{p.observations[0].sha256='0'.repeat(64);},p=>{p.previousRates.USD.effectiveRate=1;},
    p=>{p.parentFxReceiptSha256='0'.repeat(64);},p=>{p.observations[0].bodyBase64+='!';}]){
    const proof=make();mutate(proof);assert.throws(()=>verifyGeorgiaHistoricalFx({currentFxBatch:batch(),historicalFx:proof}),/georgia_presentation_fx_/);
  }
});
test('same-day/future, missing currency, invalid nominal and XML entities cannot create a color',()=>{
  for(const bytes of [xml('05.12.2026'),xml('06.12.2026'),xml('04.12.2026','0'),xml('04.12.2026','1','0'),
    Buffer.from(xml().toString().replace('USD','EUR')),Buffer.from('<!DOCTYPE x [<!ENTITY e SYSTEM "file:///x">]>'+xml())])
    assert.throws(()=>make({bytes}),/georgia_presentation_fx_/);
  assert.throws(()=>make({observedAt:'invalid'}),/georgia_presentation_fx_observation_date/);
});
test('only the exact prior official HTTPS request and successful XML response are accepted',()=>{
  for(const change of [{httpStatus:403},{contentType:'text/html'},{responseUrl:'https://example.test/'},
    {requestUrl:'https://www.cbr.ru/scripts/XML_daily.asp'},{requestedDate:'2026-12-05'}])assert.throws(()=>make(change),/georgia_presentation_fx_/);
  const invalid=batch();invalid.receipt.rates.USD.effectiveRate=1;
  assert.throws(()=>historicalGeorgiaFxRequest(invalid),/parent_receipt/);
  invalid.receiptSha256=hash(JSON.stringify(invalid.receipt));assert.throws(()=>historicalGeorgiaFxRequest(invalid),/current_quotes/);
  assert.throws(()=>parseGeorgiaHistoricalCbrXml(Buffer.from(xml().toString().replace('</ValCurs>','')),
    historicalGeorgiaFxRequest(batch())),/document/);
});
