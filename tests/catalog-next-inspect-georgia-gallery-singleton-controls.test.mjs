import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {georgiaSingletonControlFacts,inspectGeorgiaSingletonControlRecord,projectGeorgiaSingletonControls,singletonControlsMain,MARKER}
  from '../scripts/catalog-next/inspect-georgia-gallery-singleton-controls.mjs';
import {PLAN,checkedGeorgiaGalleryV2ReplayPlan} from '../scripts/catalog-next/inspect-georgia-gallery-v2-replay.mjs';
import {PINS,MAX_ELAPSED_MS} from '../scripts/catalog-next/inspect-georgia-gallery-unknown.mjs';
import {parseAutoPapaSavedGalleryV2} from '../scripts/catalog-next/georgia-autopapa-gallery-v2.mjs';

const ROOT=path.resolve(new URL('..',import.meta.url).pathname),hash=value=>createHash('sha256').update(value).digest('hex');
const sourceUrl='https://autopapa.ge/en/usd/fixture/model/900410',CANARY='PRIVATE_SINGLETON_CANARY';
const single=await fs.readFile(path.join(ROOT,'tests/fixtures/catalog-next/autopapa-gallery-v2-singleton.synthetic.html'),'utf8');
const control='<button class="gallery__round gallery__full" type="button" aria-label="Fullscreen" data-gallery-full><svg viewBox="0 0 24 24"><path d="M0 0h4v4"/></svg></button>';
const markup=(extra=control)=>single.replace('</div></body>\n','</div></body>\n').replace('</div></body>',extra+'</div></body>');
function record(html=markup()){
  const bytes=Buffer.from(html),row={version:1,sourceOfferId:'900410',offerId:hash('autopapa_georgia_open:900410').slice(0,24),sourceUrl,
    responseUrl:sourceUrl,observedAt:'2026-12-08T07:00:00.000Z',httpStatus:200,contentType:'text/html',body:{bytes:bytes.length,sha256:hash(bytes),base64:bytes.toString('base64')}};
  const line=JSON.stringify(row),pin={offerId:row.offerId,sourceOfferId:row.sourceOfferId,observedAt:row.observedAt,
    body:{bytes:bytes.length,sha256:hash(bytes)},journalLineSha256:hash(line),format:'counterless-single-photo-v1',photoCount:1,mediaCount:1,
    videoCount:0,declaredMediaCount:null,gallerySha256:'a'.repeat(64)};
  return {row,line,pin,bytes};
}

test('the diagnostic selector remains the exact19 singleton body pins from the reviewed79 plan',async()=>{
  const plan=checkedGeorgiaGalleryV2ReplayPlan(JSON.parse(await fs.readFile(path.join(ROOT,PLAN))));
  const selected=plan.candidates.filter(row=>row.format==='counterless-single-photo-v1');assert.equal(selected.length,19);
  assert.equal(new Set(selected.map(row=>row.offerId)).size,19);assert.ok(selected.every(row=>row.photoCount===1&&row.videoCount===0));
});
test('bare fullscreen marker and closed svg/path children are finite facts without parser or photo authority',()=>{
  const r=record(),facts=georgiaSingletonControlFacts({bytes:r.bytes,sourceUrl});
  assert.equal(facts.forbiddenNodeCount,1);assert.equal(facts.knownEmptyFullscreenControlCount,1);
  const node=facts.nodes.find(row=>row.tag==='button');assert.equal(node.ariaLabelClass,'Fullscreen');assert.equal(node.typeClass,'button');
  assert.equal(node.dataGalleryFullEmpty,true);assert.equal(node.relatedPhotoFamilies,0);assert.deepEqual(node.descendantTags,['path','svg']);
  assert.equal(facts.photoAuthority,false);assert.equal(facts.publicationAuthority,false);assert.equal(facts.parserUnchanged,true);
  assert.throws(()=>parseAutoPapaSavedGalleryV2({...r.row,bytes:r.bytes,expectedBytes:r.bytes.length,expectedSha256:r.row.body.sha256}),/singleton_media/);
});
test('the existing full-gallery fixture can describe a known fullscreen control but does not establish the19 actual rows',async()=>{
  const bytes=await fs.readFile(path.join(ROOT,'tests/fixtures/catalog-next/autopapa-gallery-900410.html'));
  const facts=georgiaSingletonControlFacts({bytes,sourceUrl:'https://autopapa.ge/en/usd/chevrolet/trailblazer/900410'});
  assert.equal(facts.knownEmptyFullscreenControlCount,1);assert.ok(facts.forbiddenNodeCount>1);assert.equal(facts.photoAuthority,false);
});
test('label alone, changed action, handler, another photo and unclosed descendants never establish the known control predicate',()=>{
  for(const change of [x=>x.replace(' data-gallery-full',''),x=>x.replace('Fullscreen','Video'),x=>x.replace('type="button"','type="submit"'),
    x=>x.replace(' data-gallery-full',' onclick="'+CANARY+'" data-gallery-full'),x=>x.replace(' data-gallery-full',' data-gallery-full="opaque"'),
    x=>x.replace('<svg','<img src="https://autopapa.ge/system/car/photos/001/999/888/original.jpg"><svg'),x=>x.replace('</svg>',''),
    x=>x.replace('data-gallery-full','data-gallery-full data-gallery-full')]){
    const facts=georgiaSingletonControlFacts({bytes:Buffer.from(markup(change(control))),sourceUrl});assert.equal(facts.knownEmptyFullscreenControlCount,0);}
});
test('every current singleton forbidden tag or data-video marker is separately counted without inferring a video',()=>{
  for(const tag of ['button','iframe','video','audio','source','object','embed']){
    const extra=['source','embed'].includes(tag)?'<'+tag+'/>':'<'+tag+'></'+tag+'>';
    const facts=georgiaSingletonControlFacts({bytes:Buffer.from(markup(extra)),sourceUrl});assert.equal(facts.forbiddenNodeCount,1);
    assert.equal(facts.knownEmptyFullscreenControlCount,0);assert.equal(facts.tagCounts[tag],1);}
  const facts=georgiaSingletonControlFacts({bytes:Buffer.from(markup('<div data-video></div>')),sourceUrl});
  assert.equal(facts.forbiddenNodeCount,1);assert.equal(facts.nodes.find(row=>row.dataVideoEmpty===true).tag,'div');
});
test('comments, script/style strings and foreign gallery siblings cannot become scoped controls',()=>{
  const extra='<!--<button data-video>'+CANARY+'</button>--><script>"<iframe></iframe>"</script><style>x{content:"<video></video>"}</style>';
  const html=markup(control+extra).replace('</body>','<button data-video></button></body>');
  const facts=georgiaSingletonControlFacts({bytes:Buffer.from(html),sourceUrl});assert.equal(facts.forbiddenNodeCount,1);assert.equal(facts.knownEmptyFullscreenControlCount,1);
});
test('arbitrary attribute names/values, labels, visible text, image URLs and raw markup never enter the report',()=>{
  const html=markup('<button data-'+CANARY+'="https://private.invalid/'+CANARY+'" aria-label="'+CANARY+'">'+CANARY+'</button>');
  const r=record(html),result=inspectGeorgiaSingletonControlRecord(r.line,r.pin),text=JSON.stringify(result);
  for(const forbidden of [CANARY,'https://','<button','base64','sourceUrl','imageUrls'])assert.ok(!text.includes(forbidden));
  const node=result.facts.nodes.find(row=>row.tag==='button');assert.equal(node.ariaLabelClass,'other');assert.equal(node.unrecognizedAttributeCount,1);
  assert.equal(node.knownEmptyFullscreenControl,false);assert.equal(node.visibleTextBytes,Buffer.byteLength(CANARY));
});
test('diagnostic requires exact body/line/identity and the actual existing singleton_media rejection',()=>{
  const r=record();assert.equal(inspectGeorgiaSingletonControlRecord(r.line,r.pin).parserErrorCode,'georgia_autopapa_gallery_v2_singleton_media');
  for(const mutate of [p=>p.sourceOfferId='900411',p=>p.body.bytes++,p=>p.journalLineSha256=hash('changed'),p=>p.format='photo-video-tail-v1']){
    const pin=structuredClone(r.pin);mutate(pin);assert.throws(()=>inspectGeorgiaSingletonControlRecord(r.line,pin),/pin/);}
  const valid=record(single);assert.throws(()=>inspectGeorgiaSingletonControlRecord(valid.line,valid.pin),/expected_parser_rejection/);
});
test('streamed local selection checks its exact whole raw pin, duplicates, selected census and deadline',async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'singleton-controls-test-')),filename=path.join(directory,'PHOTO_GALLERY_SOURCE.ndjson');
  try{const r=record(),raw=Buffer.from(r.line+'\n'),plan={candidates:[r.pin]},pins={...PINS,rows:1,photoSource:{name:'PHOTO_GALLERY_SOURCE.ndjson',bytes:raw.length,sha256:hash(raw)}};
    await fs.writeFile(filename,raw);const report=await projectGeorgiaSingletonControls({filename,plan,pins});assert.equal(report.selectedRows,1);assert.equal(report.knownEmptyFullscreenRows,1);
    await assert.rejects(()=>projectGeorgiaSingletonControls({filename,plan,pins,clock:()=>MAX_ELAPSED_MS,started:0}),/deadline/);
    await assert.rejects(()=>projectGeorgiaSingletonControls({filename,plan,pins:{...pins,photoSource:{...pins.photoSource,sha256:hash('wrong')}}}),/raw_census/);
    await fs.writeFile(filename,raw.toString()+raw);await assert.rejects(()=>projectGeorgiaSingletonControls({filename,plan,pins}),/duplicate/);
  }finally{await fs.rm(directory,{recursive:true,force:true});}
});
test('unapproved invocation cannot read objects or expose failure messages, and new workflow has a separate marker',async()=>{
  let calls=0;const out=[],status=await singletonControlsMain({argv:['--inspect'],environment:{},fetcher:async()=>{calls++;throw Error(CANARY);},output:value=>out.push(value)});
  assert.equal(status,1);assert.equal(calls,0);assert.equal(out[0].completed,false);assert.ok(!JSON.stringify(out).includes(CANARY));
  const workflow=await fs.readFile(path.join(ROOT,'.github/workflows/inspect-georgia-gallery-singleton-controls.yml'),'utf8');assert.ok(workflow.includes(MARKER));
  for(const value of ['contents: read','timeout-minutes: 30','fetch-depth: 2','persist-credentials: false','georgia-gallery-singleton-controls-readonly-v5.json'])assert.ok(workflow.includes(value));
  for(const value of ['workflow_dispatch','npm ','curl ','ssh ','contents: write'])assert.ok(!workflow.includes(value));
});
