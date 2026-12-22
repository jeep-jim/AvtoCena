import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parseAutoPapaSavedFacts,isVerifiedAutoPapaSavedFacts} from '../scripts/catalog-next/georgia-autopapa-saved-facts.mjs';
import {georgiaStableOfferId} from '../scripts/catalog-next/georgia-normalized-source.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const at='2026-12-20T11:00:00.000Z',sourceOfferId='900410';
const sourceUrl='https://autopapa.ge/en/usd/chevrolet/trailblazer/900410';
const offerId=georgiaStableOfferId('autopapa_georgia_open',sourceOfferId);
function html({drive='four-wheel drive',power='156 hp',duplicate=false,duplicatePower=false,heading='Specifications'}={}){
  const row=drive===null?'':`<div><span class="k">Drive </span><span class="v">${drive}</span></div>`;
  const powerRow=power===null?'':`<div><span class="k">Power</span><span class="v">${power}</span></div>`;
  return `<html><head><link rel="canonical" href="${sourceUrl.replace('/usd/','/')}"><meta property="og:url" content="${sourceUrl}"></head><body><section class="box" aria-labelledby="h-specs"><h2 id="h-specs">${heading}</h2><div class="specs">${powerRow}${duplicatePower?powerRow:''}${row}${duplicate?row:''}</div></section></body></html>`;
}
function input(markup=html(),changes={}){
  const bytes=Buffer.from(markup);return {sourceOfferId,offerId,sourceUrl,responseUrl:sourceUrl,httpStatus:200,
    contentType:'text/html; charset=utf-8',observedAt:at,expectedBytes:bytes.length,expectedSha256:hash(bytes),bytes,...changes};
}
test('exact retained AutoPapa drive mappings are frozen and source-bound',()=>{
  for(const [raw,value] of [['four-wheel drive','awd'],['all-wheel drive','awd'],['front-wheel drive','fwd'],['rear-wheel drive','rwd']]){
    const result=parseAutoPapaSavedFacts(input(html({drive:raw})));
    assert.deepEqual(result.drive,{status:'exact',value,rawValue:raw,source:'autopapa_detail_spec_v1'});
    assert.equal(isVerifiedAutoPapaSavedFacts(result),true);assert.equal(Object.isFrozen(result.drive),true);
    assert.deepEqual(result.body,{bytes:Buffer.byteLength(html({drive:raw})),sha256:hash(Buffer.from(html({drive:raw})))});
  }
});
test('exact retained AutoPapa horsepower is numeric, frozen and never inferred from another label',()=>{
  const result=parseAutoPapaSavedFacts(input(html({power:'156 hp'})));
  assert.deepEqual(result.powerHp,{status:'exact',value:156,rawValue:'156 hp',source:'autopapa_detail_spec_v1'});
  assert.equal(Object.isFrozen(result.powerHp),true);
  for(const markup of [html({power:null}),html({power:'156 PS'}),html({power:'156-200 hp'}),html({power:'0 hp'}),html({power:'2501 hp'}),
    html({duplicatePower:true}),html().replace('>Power<','>Engine<')])
    assert.equal(parseAutoPapaSavedFacts(input(markup)).powerHp,null);
});
test('missing, unknown, duplicate or changed specification structure stays unknown',()=>{
  for(const markup of [html({drive:null}),html({drive:'4x4 maybe'}),html({duplicate:true}),html({heading:'Technical data'}),
    html().replace('class="specs"','class="other"')])
    assert.equal(parseAutoPapaSavedFacts(input(markup)).drive,null);
});
test('identity, response and immutable body pins cannot be substituted',()=>{
  assert.throws(()=>parseAutoPapaSavedFacts(input(html(),{offerId:'f'.repeat(24)})),/saved_facts_identity/);
  assert.throws(()=>parseAutoPapaSavedFacts(input(html(),{responseUrl:sourceUrl+'/other'})),/response_binding/);
  assert.throws(()=>parseAutoPapaSavedFacts(input(html(),{expectedSha256:'0'.repeat(64)})),/body_pin/);
  assert.throws(()=>parseAutoPapaSavedFacts(input(html().replace('900410','900411'))),/document_identity/);
  const value=parseAutoPapaSavedFacts(input());assert.equal(isVerifiedAutoPapaSavedFacts({...value}),false);
});
