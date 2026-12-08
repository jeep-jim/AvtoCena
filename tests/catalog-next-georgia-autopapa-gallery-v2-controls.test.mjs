// Strict control profile:19 saved structures proved by V5; complete native replay remains required.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {parseAutoPapaSavedGallery,isVerifiedAutoPapaGallery} from '../scripts/catalog-next/georgia-autopapa-gallery.mjs';
import {parseAutoPapaSavedGalleryV2,isVerifiedAutoPapaGalleryV2} from '../scripts/catalog-next/georgia-autopapa-gallery-v2-controls.mjs';

import {parseAutoPapaSavedGalleryV2 as parseOriginalV2,isVerifiedAutoPapaGalleryV2 as isOriginalV2} from '../scripts/catalog-next/georgia-autopapa-gallery-v2.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex'),id='900410',offerId='e9d3c1484e17b816f8a8be2a';
const sourceUrl='https://autopapa.ge/en/usd/fixture/model/'+id,observedAt='2026-12-08T07:00:00.000Z';
const fixtures=new URL('./fixtures/catalog-next/',import.meta.url);
const video=fs.readFileSync(new URL('autopapa-gallery-v2-video-tail.synthetic.html',fixtures),'utf8');
const singleton=fs.readFileSync(new URL('autopapa-gallery-v2-singleton.synthetic.html',fixtures),'utf8');
const one='https://autopapa.ge/system/car/photos/001/000/001/original.jpg?1',two=one.replace('/001/original','/002/original'),
  three=one.replace('/001/original','/003/original'),embed='https://www.youtube.com/embed/abcDEF123_-';
const input=(html,changes={})=>{const bytes=Buffer.from(html);return {sourceOfferId:id,offerId,sourceUrl,responseUrl:sourceUrl,
  httpStatus:200,contentType:'text/html; charset=utf-8',observedAt,bytes,expectedBytes:bytes.length,expectedSha256:hash(bytes),...changes};};
const parse=html=>parseAutoPapaSavedGalleryV2(input(html));
const changes=(html,from,to)=>{assert.ok(html.includes(from),'fixture mutation must match');return html.replace(from,to);};
const noLD=html=>html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/,'');

test('frozen V1 module and its existing successful18-photo archive remain unchanged and separately branded',()=>{
  const old=fs.readFileSync(new URL('../scripts/catalog-next/georgia-autopapa-gallery.mjs',import.meta.url));
  assert.equal(hash(old),'40ff0d42814c4664df3854fff97e7dcba39051de42797a6e4f61cebaa0298519');
  const real=fs.readFileSync(new URL('autopapa-gallery-900410.html',fixtures),'utf8'),url='https://autopapa.ge/en/usd/chevrolet/trailblazer/'+id;
  const request=input(real,{sourceUrl:url,responseUrl:url,observedAt:'2026-12-07T01:24:11.350Z'}),v1=parseAutoPapaSavedGallery(request);
  assert.equal(v1.version,1);assert.equal(v1.images.length,18);assert.equal(v1.gallerySha256,'ed7970a33ac5322f44340c224cfc64aac20a65d56d20788a94cb76c7794558a8');
  assert.equal(isVerifiedAutoPapaGallery(v1),true);assert.equal(isVerifiedAutoPapaGalleryV2(v1),false);
  assert.throws(()=>parseAutoPapaSavedGalleryV2(request),/georgia_autopapa_gallery_v2_video_tail/);
  const numericSingle=changes(singleton,'</div>','<span data-gallery-count>1 / 1</span></div>');
  assert.equal(parseAutoPapaSavedGallery(input(numericSingle)).images.length,1);
  assert.throws(()=>parse(numericSingle),/georgia_autopapa_gallery_v2_format/);
});
test('V1 retains its previous rejection for both newly supported structural fixtures',()=>{
  assert.throws(()=>parseAutoPapaSavedGallery(input(video)),/georgia_autopapa_gallery_gallery_slides/);
  assert.throws(()=>parseAutoPapaSavedGallery(input(singleton)),/georgia_autopapa_gallery_gallery_count/);
});
test('V2 distinguishes declared media from the two original photos and one explicit video',()=>{
  const value=parse(video);assert.equal(value.version,2);assert.equal(value.kind,'autopapa-saved-gallery-v2');assert.equal(value.format,'photo-video-tail-v1');
  assert.deepEqual(value.imageUrls,[one,two]);assert.equal(value.gallerySha256,hash(JSON.stringify([one,two])));
  assert.equal(value.photoCount,2);assert.equal(value.mediaCount,3);assert.equal(value.videoCount,1);assert.equal(value.declaredMediaCount,3);
  assert.equal(value.countKind,'declared-media');assert.equal(value.galleryComplete,true);
  assert.equal(value.videoBinding.kind,'single-youtube-embed-v1');assert.equal(value.videoBinding.identitySha256,hash('youtube:abcDEF123_-'));
  assert.deepEqual(value.videoBinding.observedUrlSha256,[hash(embed)]);assert.equal(value.observedAt,observedAt);
  assert.deepEqual(value.body,{bytes:Buffer.byteLength(video),sha256:hash(video)});
});
test('V2 singleton has an observed media/photo count but does not invent a supplier-declared count',()=>{
  const value=parse(singleton);assert.equal(value.format,'counterless-single-photo-v1');assert.deepEqual(value.imageUrls,[one]);
  assert.equal(value.photoCount,1);assert.equal(value.mediaCount,1);assert.equal(value.videoCount,0);assert.equal(value.videoBinding,null);
  assert.equal(value.declaredMediaCount,null);assert.equal(value.countKind,'single-photo-structure');assert.equal(Object.hasOwn(value,'declaredPhotoCount'),false);
});
test('V2 authority is deep-frozen, independent of V1 and cannot be acquired by serialized or copied flags',()=>{
  const request=input(video),value=parseAutoPapaSavedGalleryV2(request);request.bytes.fill(0);request.sourceUrl='changed';
  assert.equal(isVerifiedAutoPapaGalleryV2(value),true);assert.equal(isVerifiedAutoPapaGallery(value),false);
  assert.equal(isVerifiedAutoPapaGalleryV2({...value}),false);assert.equal(isVerifiedAutoPapaGalleryV2(JSON.parse(JSON.stringify(value))),false);
  assert.throws(()=>value.imageUrls.push(three),TypeError);assert.throws(()=>value.images[0].url='changed',TypeError);
  assert.throws(()=>value.videoBinding.observedUrlSha256.push('x'),TypeError);assert.equal(value.sourceUrl,sourceUrl);
  for(const key of ['sourcePrice','pricingAsOf','price','specs','mileageKm','runtimeSha'])assert.equal(Object.hasOwn(value,key),false);
});
test('exact final Video marker/type/empty flag and absence of a photo are all mandatory',()=>{
  for(const [from,to]of [
    ['data-video aria-label="Video"','aria-label="Video"'],['data-video aria-label="Video"','data-video="true" aria-label="Video"'],
    ['aria-label="Video"','aria-label="video"'],['type="button" data-video','type="submit" data-video'],
    ['data-video aria-label="Video"','data-video data-full="'+one+'" aria-label="Video"'],
    ['<svg></svg>','<img src="'+one+'">'],
  ])assert.throws(()=>parse(changes(video,from,to)),/georgia_autopapa_gallery_v2_video_tail/);
});
test('label-only, outside frames, unrecognized media, two frames or conflicting video identities cannot establish a video tail',()=>{
  const frame='<iframe data-src="'+embed+'" allowfullscreen></iframe>';
  for(const html of [changes(video,frame,''),changes(video,frame,'')+frame,
    changes(video,embed,'https://unrecognized.invalid/watch'),changes(video,frame,frame+frame),
    changes(video,'data-src="'+embed+'"','src="https://www.youtube.com/embed/otherAB12_-" data-src="'+embed+'"'),
    changes(video,embed,embed+'?token=PRIVATE_CANARY'),changes(video,embed,embed.replace('https:','http:')),
    changes(video,frame,frame+'<video src="https://autopapa.ge/fixture.mp4"></video>'),
  ])assert.throws(()=>parse(html),/georgia_autopapa_gallery_v2_video_(?:scope|binding)/);
  assert.equal(parse(changes(video,'data-src="'+embed+'"','src="about:blank" data-src="'+embed+'"')).photoCount,2);
});
test('media count, sequential photo ordinals and selected main photo remain strict',()=>{
  for(const [from,to]of [['1 / 3','1 / 2'],['aria-label="2"','aria-label="1"'],['1 / 3','3 / 3'],['1 / 3','2 / 3'],
    ['data-full="'+two+'"','data-full="https://autopapa.ge/system/flags/2.jpg"']])assert.throws(()=>parse(changes(video,from,to)),/georgia_autopapa_gallery_v2_/);
  const selectedSecond=changes(changes(video,'1 / 3','2 / 3'),'src="'+one.replace('original.jpg','medium.jpg')+'" data-gallery-main',
    'src="'+two.replace('original.jpg','medium.jpg')+'" data-gallery-main');assert.equal(parse(selectedSecond).photoCount,2);
});
test('unknown non-photo controls cannot be silently removed from the middle or appended after the video',()=>{
  const button='<button type="button" data-video aria-label="Video"><svg></svg></button>';
  const moved=changes(changes(video,button,''),'<div data-gallery-thumbs>','<div data-gallery-thumbs>'+button);
  assert.throws(()=>parse(moved),/video_tail/);
  assert.throws(()=>parse(changes(video,button,button+'<button aria-label="Other"></button>')),/media_count/);
});
test('own JSON-LD identity, unique observed originals and no extra own family are mandatory',()=>{
  const own='"url":"'+sourceUrl+'"',foreign='"url":"'+sourceUrl.replace('900410','900411')+'"';
  const noFirst=changes(video,'"'+one+'",','');
  for(const html of [noLD(video),video.replaceAll(own,foreign),changes(video,'"offers":{'+own+'}','"offers":{'+foreign+'}'),
    noFirst,changes(video,'"'+one+'"','"'+one+'","'+one+'?conflict=1"'),
    changes(video,'"'+two+'"]','"'+two+'","'+three+'"]'),
    changes(video,'"'+two+'"]','"'+two+'?conflict=1"]'),
  ])assert.throws(()=>parse(html),/georgia_autopapa_gallery_v2_(?:own_structured_identity|structured_identity|missing_or_conflicting_original|extra_photo_family)/);
  assert.ok(!parse(video).imageUrls.includes(one.replace('original.jpg','medium.jpg')));
});
test('foreign recommendation images and JSON-LD cannot fill an original missing from this listing',()=>{
  const removed=changes(video,'"'+one+'",',''),other={'@type':'Car',url:sourceUrl.replace('900410','900411'),image:[one]};
  const unrelated='<script type="application/ld+json">'+JSON.stringify(other)+'</script><img src="'+one+'">';
  assert.throws(()=>parse(removed+unrelated),/missing_or_conflicting_original/);
  assert.deepEqual(parse(video+unrelated).imageUrls,[one,two]);
});
test('singleton rejects foreign/missing/ambiguous originals, another family, controls or other media',()=>{
  const foreign=sourceUrl.replace('900410','900411');
  for(const html of [noLD(singleton),singleton.replaceAll(sourceUrl,foreign),changes(singleton,'"'+one+'"','"'+one+'","'+three+'"'),
    changes(singleton,'"'+one+'"','"'+one+'","'+one+'?conflict=1"'),
    changes(singleton,'</div>','<img src="'+three+'"></div>'),changes(singleton,'</div>','<button>Unknown</button></div>'),
    changes(singleton,'</div>','<iframe src="'+embed+'"></iframe></div>'),
    changes(singleton,'data-gallery-main/>','data-gallery-main/><img data-gallery-main src="'+one+'">'),
    changes(singleton,one.replace('original.jpg','medium.jpg'),'https://autopapa.ge/system/flags/2.jpg'),
    changes(singleton,'</div>','<div data-gallery-thumbs></div></div>'),
  ])assert.throws(()=>parse(html),/georgia_autopapa_gallery_v2_/);
});
test('saved body checksum, source identity, response binding and real challenge guards stay mandatory',()=>{
  for(const alteration of [{expectedSha256:'0'.repeat(64)},{expectedBytes:1},{sourceOfferId:'900411'},{offerId:'0'.repeat(24)},
    {responseUrl:sourceUrl+'/redirect'},{httpStatus:302},{contentType:'application/json'},{observedAt:'not-a-date'}]){
    assert.throws(()=>parseAutoPapaSavedGalleryV2(input(video,alteration)),/georgia_autopapa_gallery_v2_/);}
  assert.throws(()=>parse(changes(video,'Synthetic fixture','Access denied')),/challenge/);
  assert.throws(()=>parse(video+'<div data-gallery></div>'),/gallery_boundary/);
});
test('the V2 photo sequence has no thirty-photo truncation',()=>{
  const urls=Array.from({length:84},(_,i)=>'https://autopapa.ge/system/car/photos/001/001/'+String(i+1).padStart(3,'0')+'/original.jpg?1');
  const ld={'@type':'Car',url:sourceUrl,image:urls},buttons=urls.map((url,i)=>'<button aria-label="'+(i+1)+'" data-full="'+url+'"><img src="'+url+'"></button>').join('');
  const body='<html><head><link rel="canonical" href="'+sourceUrl+'"><script type="application/ld+json">'+JSON.stringify(ld)+'</script></head><body>'+
    '<div data-gallery><img data-gallery-main src="'+urls[0]+'"><span data-gallery-count>1 / 85</span><div data-gallery-thumbs>'+buttons+
    '<button type="button" data-video aria-label="Video"></button></div><iframe src="'+embed+'"></iframe></div></body></html>';
  const value=parse(body);assert.equal(value.photoCount,84);assert.equal(value.mediaCount,85);assert.deepEqual(value.imageUrls,urls);
});

const fullscreen=/<button\b[^>]*data-gallery-full[^>]*>[\s\S]*?<\/button>/.exec(fs.readFileSync(new URL('autopapa-gallery-900410.html',fixtures),'utf8'))[0];
const withControl=(control=fullscreen)=>singleton.replace('</div></body>',control+'</div></body>');

test('the exact empty fullscreen control observed in V5 preserves the single observed original and the actual body binding',()=>{
  const html=withControl(),value=parse(html);assert.deepEqual(value.imageUrls,[one]);assert.equal(value.photoCount,1);
  assert.equal(value.mediaCount,1);assert.equal(value.videoCount,0);assert.equal(value.declaredMediaCount,null);assert.equal(value.videoBinding,null);
  assert.deepEqual(value.body,{bytes:Buffer.byteLength(html),sha256:hash(html)});
  assert.equal(value.gallerySha256,hash(JSON.stringify([one])));
  assert.throws(()=>parseOriginalV2(input(html)),/singleton_media/);
  assert.throws(()=>parseAutoPapaSavedGallery(input(html)),/gallery_count/);
});
test('new profile WeakSet cannot be acquired from V1, original V2, serialized objects or copied flags',()=>{
  const old=parseOriginalV2(input(video)),next=parse(video);assert.equal(isOriginalV2(old),true);assert.equal(isVerifiedAutoPapaGalleryV2(old),false);
  assert.equal(isVerifiedAutoPapaGalleryV2(next),true);assert.equal(isOriginalV2(next),false);assert.equal(isVerifiedAutoPapaGallery(next),false);
  assert.equal(isVerifiedAutoPapaGalleryV2(JSON.parse(JSON.stringify(next))),false);assert.equal(isVerifiedAutoPapaGalleryV2({...next}),false);
  assert.deepEqual(next,old,'the prior successful format fields remain exactly identical across independent authorities');
});
test('only one exact fullscreen control is allowed; label, class, type, marker and cardinality are all mandatory',()=>{
  const variants=[fullscreen+fullscreen,fullscreen.replace('data-gallery-full','data-gallery-full="true"'),
    fullscreen.replace('data-gallery-full',''),fullscreen.replace('Fullscreen','Zoom'),fullscreen.replace('type="button"','type="submit"'),
    fullscreen.replace('gallery__round gallery__full','gallery__round'),fullscreen.replace('gallery__round gallery__full','gallery__round gallery__full extra'),
    fullscreen.replace('data-gallery-full','data-gallery-full data-gallery-full'),fullscreen+'<div data-gallery-full></div>'];
  for(const control of variants)assert.throws(()=>parse(withControl(control)),/singleton_media/);
});
test('a fullscreen-looking button with text, a photo, URL-bearing child, handler or non-SVG child remains rejected',()=>{
  const variants=[fullscreen.replace('data-gallery-full','onclick="PRIVATE_CANARY" data-gallery-full'),
    fullscreen.replace('<svg','<svg onclick="PRIVATE_CANARY"'),fullscreen.replace('<path','<path href="https://private.invalid/PRIVATE_CANARY"'),
    fullscreen.replace('<svg','<img src="'+one+'"><svg'),fullscreen.replace('<svg','<span></span><svg'),
    fullscreen.replace('</button>','PRIVATE_CANARY</button>'),fullscreen.replace('<svg','<iframe></iframe><svg'),
    fullscreen.replace('<path','<path data-video'),fullscreen.replace('</svg>',''),
    fullscreen.replace('</svg>','<path d="M0 0h1"></path></svg>'),
    fullscreen.replace(/<svg[\s\S]*?<\/svg>/,'<svg></svg><path d="M0 0h1"></path>'),
    fullscreen.replace(/<svg[\s\S]*?<\/svg>/,'<path d="M0 0h1"></path><svg></svg>')];
  for(const control of variants)assert.throws(()=>parse(withControl(control)),/georgia_autopapa_gallery_v2_/);
});
test('known fullscreen chrome cannot compensate for foreign, ambiguous, extra or missing own photo evidence',()=>{
  const html=withControl();
  for(const broken of [noLD(html),html.replaceAll('"url":"'+sourceUrl+'"','"url":"'+sourceUrl.replace('900410','900411')+'"'),
    html.replace('"'+one+'"','"'+one+'","'+three+'"'),html.replace('"'+one+'"','"'+one+'","'+one+'?conflict=1"')])
    assert.throws(()=>parse(broken),/georgia_autopapa_gallery_v2_/);
});
