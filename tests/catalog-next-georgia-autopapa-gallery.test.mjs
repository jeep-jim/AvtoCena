import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {parseAutoPapaSavedGallery,isVerifiedAutoPapaGallery,isAutoPapaDecorativeImageUrl} from '../scripts/catalog-next/georgia-autopapa-gallery.mjs';
import {georgiaStableOfferId,normalizeGeorgiaSavedRow,GEORGIA_RAW_ROW_KIND} from '../scripts/catalog-next/georgia-normalized-source.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const at='2026-12-07T01:24:11.350Z',id='900410',offerId='e9d3c1484e17b816f8a8be2a';
const url='https://autopapa.ge/en/usd/chevrolet/trailblazer/'+id;
const fixture=fs.readFileSync(new URL('./fixtures/catalog-next/autopapa-gallery-900410.html',import.meta.url),'utf8');
const fixtureMeta=JSON.parse(fs.readFileSync(new URL('./fixtures/catalog-next/autopapa-gallery-900410.json',import.meta.url)));
function input(html=fixture,changes={}) {
  const bytes=Buffer.from(html);return {sourceOfferId:id,offerId,sourceUrl:url,responseUrl:url,httpStatus:200,
    contentType:'text/html; charset=utf-8',observedAt:at,expectedBytes:bytes.length,expectedSha256:hash(bytes),bytes,...changes};
}
function synthetic(count=2,{thumbs=true}={}) {
  const urls=Array.from({length:count},(_,i)=>`https://autopapa.ge/system/car/photos/001/000/${String(i+1).padStart(3,'0')}/original.jpg?1`);
  const ld={'@type':['Car','Product'],url,offers:{url},image:urls};
  const buttons=urls.map((value,i)=>`<button aria-label="${i+1}" data-src="${value.replace('original.jpg','medium.jpg')}" data-full="${value}"><img src="${value.replace('original.jpg','thumb.jpg')}"></button>`).join('');
  return `<html><head><link rel="canonical" href="${url.replace('/usd/','/')}"><meta property="og:url" content="${url}"><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body>`
    +`<div data-gallery><div><img data-gallery-main src="${urls[0].replace('original.jpg','medium.jpg')}" data-full="${urls[0]}"></div>`
    +`<span data-gallery-count>1 / ${count}</span>${thumbs?`<div data-gallery-thumbs>${buttons}</div>`:''}</div></body></html>`;
}

test('trimmed real 900410 gallery preserves all 18 original URLs in source slide order',()=>{
  assert.equal(Buffer.byteLength(fixture),fixtureMeta.fixtureBytes);assert.equal(hash(fixture),fixtureMeta.fixtureSha256);
  assert.equal(georgiaStableOfferId('autopapa_georgia_open',id),offerId);
  const value=parseAutoPapaSavedGallery(input());
  assert.equal(value.declaredPhotoCount,18);assert.equal(value.images.length,18);assert.equal(value.gallerySha256,fixtureMeta.galleryUrlsSha256);
  assert.equal(value.gallerySha256,'ed7970a33ac5322f44340c224cfc64aac20a65d56d20788a94cb76c7794558a8');
  assert.equal(value.imageUrls[0],'https://autopapa.ge/system/car/photos/008/613/855/original.jpg?1749760374');
  assert.equal(value.imageUrls.at(-1),'https://autopapa.ge/system/car/photos/008/613/870/original.jpg?1749760402');
  for(const image of value.images)assert.deepEqual(image,{id:hash(image.url),url:image.url,objectKey:'',checksum:'',size:0,mimeType:''});
  assert.equal(value.observedAt,at);assert.deepEqual(value.body,{bytes:Buffer.byteLength(fixture),sha256:hash(fixture)});
  assert.equal(value.galleryComplete,true);assert.equal('sourcePrice' in value,false);assert.equal('pricingAsOf' in value,false);
});

test('gallery proof is deeply frozen, independent of caller bytes and cannot be forged by serialization',()=>{
  const request=input(),value=parseAutoPapaSavedGallery(request);request.bytes.fill(0);request.sourceOfferId='999999';
  assert.equal(isVerifiedAutoPapaGallery(value),true);assert.equal(value.images.length,18);assert.equal(value.sourceOfferId,id);
  assert.equal(isVerifiedAutoPapaGallery({...value}),false);assert.equal(isVerifiedAutoPapaGallery(JSON.parse(JSON.stringify(value))),false);
  for(const item of [value,value.body,value.images,value.imageUrls,...value.images])assert.equal(Object.isFrozen(item),true);
  assert.throws(()=>{value.images[0].url='https://example.test/foreign.jpg';},TypeError);
});

test('actual gallery extraction has no old thirty-photo limit',()=>{
  const value=parseAutoPapaSavedGallery(input(synthetic(47)));assert.equal(value.images.length,47);
  assert.equal(value.declaredPhotoCount,47);assert.equal(new Set(value.imageUrls).size,47);
  assert.match(value.imageUrls.at(-1),/\/047\/original\.jpg\?1$/);
});

test('a complete single-photo gallery can omit the thumbnails strip',()=>{
  const value=parseAutoPapaSavedGallery(input(synthetic(1,{thumbs:false})));
  assert.equal(value.images.length,1);assert.equal(value.declaredPhotoCount,1);
});

test('HTTP refusals, redirects and wrong MIME never yield an empty or complete gallery',()=>{
  for(const httpStatus of [301,403,404,429,503])assert.throws(()=>parseAutoPapaSavedGallery(input(fixture,{httpStatus})),/gallery_http/);
  for(const contentType of ['application/json','text/plain',''])assert.throws(()=>parseAutoPapaSavedGallery(input(fixture,{contentType})),/gallery_http/);
  assert.throws(()=>parseAutoPapaSavedGallery(input(fixture,{responseUrl:url+'/other'})),/response_binding/);
});

test('body bytes, hash and original observation date are mandatory pins',()=>{
  assert.throws(()=>parseAutoPapaSavedGallery(input(fixture,{expectedBytes:1})),/body_pin/);
  assert.throws(()=>parseAutoPapaSavedGallery(input(fixture,{expectedSha256:'0'.repeat(64)})),/body_pin/);
  assert.throws(()=>parseAutoPapaSavedGallery(input(fixture,{observedAt:'2026-12-07'})),/gallery_date/);
  const invalid=Buffer.from([0xc3,0x28]);assert.throws(()=>parseAutoPapaSavedGallery(input('',{bytes:invalid,expectedBytes:2,expectedSha256:hash(invalid)})),/gallery_encoding/);
});

test('source offer identity and the exact original HTTPS response URL cannot be substituted',()=>{
  assert.throws(()=>parseAutoPapaSavedGallery(input(fixture,{offerId:'f'.repeat(24)})),/gallery_identity/);
  assert.throws(()=>parseAutoPapaSavedGallery(input(fixture,{sourceOfferId:'900411'})),/gallery_identity/);
  for(const bad of ['https://example.test/en/usd/chevrolet/trailblazer/900410',url+'?page=1',url+'#x',url.replace('https:','http:')])
    assert.throws(()=>parseAutoPapaSavedGallery(input(fixture,{sourceUrl:bad,responseUrl:bad})),/response_binding/);
});

test('body canonical and OpenGraph identity must agree with the captured listing',()=>{
  assert.throws(()=>parseAutoPapaSavedGallery(input(fixture.replace('/en/chevrolet/trailblazer/900410','/en/chevrolet/trailblazer/900411'))),/document_identity/);
  const noBindings=synthetic().replace(/<link[^>]+>/,'').replace(/<meta[^>]+>/,'');
  assert.throws(()=>parseAutoPapaSavedGallery(input(noBindings)),/document_identity/);
});

test('ordinary contact-form reCAPTCHA script is not mistaken for a challenge page',()=>{
  const normal=synthetic().replace('</head>','<script src="https://www.google.com/recaptcha/api.js"></script></head>');
  assert.equal(parseAutoPapaSavedGallery(input(normal)).images.length,2);
  for(const refusal of ['<title>Just a moment</title>','<title>CAPTCHA verification</title>','<form id="challenge-form"></form>'])
    assert.throws(()=>parseAutoPapaSavedGallery(input(normal.replace('<head>','<head>'+refusal))),/gallery_challenge/);
});

test('missing thumbnails, changed declared total and truncated gallery cannot certify completion',()=>{
  assert.throws(()=>parseAutoPapaSavedGallery(input(synthetic(2,{thumbs:false}))),/gallery_thumbs/);
  assert.throws(()=>parseAutoPapaSavedGallery(input(synthetic().replace('1 / 2','1 / 3'))),/gallery_slides/);
  assert.throws(()=>parseAutoPapaSavedGallery(input(synthetic().replace('</div></body>','</body>'))),/gallery_boundary/);
  assert.throws(()=>parseAutoPapaSavedGallery(input(synthetic().replace('aria-label="2"','aria-label="1"'))),/gallery_slides/);
});

test('one body cannot smuggle a second gallery or unrelated recommendations into this listing',()=>{
  const base=synthetic(),foreign='https://autopapa.ge/system/car/photos/009/999/999/original.jpg';
  const unrelated={'@type':'Car',url:url.replace('900410','900411'),image:[foreign]};
  const extra=`<img src="${foreign}"><script type="application/ld+json">${JSON.stringify(unrelated)}</script>`;
  assert.equal(parseAutoPapaSavedGallery(input(base.replace('</body>',extra+'</body>'))).images.length,2);
  assert.throws(()=>parseAutoPapaSavedGallery(input(base.replace('</body>','<div data-gallery></div></body>'))),/gallery_boundary/);
});

test('decorative flags and a conflicting photo identity cannot become gallery slides',()=>{
  const base=synthetic();
  assert.throws(()=>parseAutoPapaSavedGallery(input(base.replace('data-full="https://autopapa.ge/system/car/photos/001/000/002/original.jpg?1"','data-full="https://autopapa.ge/system/flags/2.jpg"'))),/gallery_slides/);
  assert.throws(()=>parseAutoPapaSavedGallery(input(base.replace('/002/thumb.jpg','/099/thumb.jpg'))),/slide_identity/);
  assert.throws(()=>parseAutoPapaSavedGallery(input(base.replaceAll('/002/','/001/'))),/gallery_reconciliation/);
});

test('missing first emitted original is never synthesized from the labeled cover or thumbnail',()=>{
  const removed=fixture.replace('"https://autopapa.ge/system/car/photos/008/613/855/original.jpg?1749760374",','');
  assert.throws(()=>parseAutoPapaSavedGallery(input(removed)),/missing_or_conflicting_original/);
});

test('conflicting originals for a labeled slide and contradictory structured identity fail closed',()=>{
  const first='https://autopapa.ge/system/car/photos/008/613/855/original.jpg?1749760374';
  const conflict=fixture.replace('"'+first+'"','"'+first+'","'+first.replace('1749760374','9999999999')+'"');
  assert.throws(()=>parseAutoPapaSavedGallery(input(conflict)),/missing_or_conflicting_original/);
  const mixed=synthetic().replace('"offers":{"url":"'+url+'"}','"offers":{"url":"'+url.replace('900410','900411')+'"}');
  assert.throws(()=>parseAutoPapaSavedGallery(input(mixed)),/structured_identity/);
});

const exact=value=>({status:'exact',value,rawValues:[String(value)]});
function rawRow(imageUrls,sourceId='autopapa_georgia_open') {return {version:1,kind:GEORGIA_RAW_ROW_KIND,sourceId,sourceOfferId:id,
  detailUrl:sourceId==='autopapa_georgia_open'?url:'https://www.myauto.ge/en/pr/'+id,listingStatus:'present',imageUrls,
  facts:{make:exact('Chevrolet'),model:exact('Trail Blazer'),year:exact(2022),sourcePrice:exact(16500),sourceCurrency:exact('USD')}};}
const car='https://autopapa.ge/system/car/photos/008/613/855/medium.jpg?1749760374',flag='https://autopapa.ge/system/flags/2.jpg';
test('normalization rejects the actual AutoPapa decorative flag while preserving raw provenance and all car photos',()=>{
  const raw=rawRow([car,flag,flag.replace('/flags/','/%66lags/')]),before=JSON.stringify(raw);
  const result=normalizeGeorgiaSavedRow(raw,at);
  assert.deepEqual(result.offer.images.map(x=>x.url),[car]);assert.equal(JSON.stringify(raw),before);
  assert.equal(result.offer.id,offerId);assert.equal(result.offer.sourcePrice,16500);assert.equal(result.offer.updatedAt,at);
  assert.ok(result.reasons.includes('unusable_source_photo_urls'));assert.equal(result.reasons.includes('missing_photos'),false);
  assert.equal(isAutoPapaDecorativeImageUrl(flag),true);assert.equal(isAutoPapaDecorativeImageUrl(car),false);
  const many=parseAutoPapaSavedGallery(input(synthetic(47))).imageUrls;
  assert.equal(normalizeGeorgiaSavedRow(rawRow([...many,flag]),at).offer.images.length,47);
});

test('flag-only baselines cannot restore a fake photograph and other provider normalization is unchanged',()=>{
  const base=structuredClone(normalizeGeorgiaSavedRow(rawRow([car]),at).offer);
  base.images=[{id:hash(flag),url:flag}];
  const empty=normalizeGeorgiaSavedRow(rawRow([]),at,{baselineOffer:base});
  assert.equal(empty.offer.images.length,0);assert.ok(empty.reasons.includes('missing_photos'));
  base.images.push({id:hash(car),url:car});assert.deepEqual(normalizeGeorgiaSavedRow(rawRow([]),at,{baselineOffer:base}).offer.images.map(x=>x.url),[car]);
  assert.equal(normalizeGeorgiaSavedRow(rawRow([flag],'myauto_georgia_list'),at).offer.images.length,1);
});
