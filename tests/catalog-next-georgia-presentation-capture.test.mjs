import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {captureGeorgiaPresentationSources,captureGeorgiaHistoricalComparison,verifiedGeorgiaGalleryRecords,checkedGeorgiaGalleryTarget,
  exactGeorgiaGalleryQueueResponse,georgiaGalleryCaptureFailure,georgiaSavedGalleryAccessRefusal,isVerifiedGeorgiaGalleryAccessRefusal} from '../scripts/catalog-next/georgia-presentation-capture.mjs';
import {isVerifiedAutoPapaGallery} from '../scripts/catalog-next/georgia-autopapa-gallery.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const id='900410',url='https://autopapa.ge/en/usd/chevrolet/trailblazer/'+id;
const offer={id:'e9d3c1484e17b816f8a8be2a',sourceId:'autopapa_georgia_open',sourceOfferId:id,operational:{sourceUrl:url}};
const fxReceipt={market:'georgia',rates:{USD:{currency:'USD',cbrRate:83.3782,nominal:1,effectiveRate:83.3782,rateDate:'2026-12-05',rateSource:'cbr_live'}}};
const currentFxBatch={receipt:fxReceipt,receiptSha256:hash(JSON.stringify(fxReceipt))};
const raw=await fs.readFile(new URL('./fixtures/catalog-next/autopapa-gallery-900410.html',import.meta.url));
const fx=Buffer.from('<ValCurs Date="04.12.2026"><Valute><CharCode>USD</CharCode><Nominal>1</Nominal><Value>82,0000</Value></Valute></ValCurs>');
function response(body,responseUrl,status=200,type='text/html'){const result=new Response(body,{status,headers:{'content-type':type}});
  Object.defineProperty(result,'url',{value:responseUrl});return result;}
async function setup(t){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'ga-presentation-capture-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const objects=new Map(),events=[];
  const storage={root:'catalog/market-rebuild/v1/georgia/runs/77/1/generation',
    getBinary:async key=>{events.push('read');if(!objects.has(key))throw Error('parser_private_read_missing');return {data:Buffer.from(objects.get(key))};},
    putBinary:async(key,bytes,type,condition)=>{assert.equal(condition.ifNoneMatch,'*');assert.equal(type,'application/octet-stream');
      assert.equal(objects.has(key),false);assert.match(key,/\/files\/GALLERY_SOURCE\.ndjson\//);objects.set(key,Buffer.from(bytes));events.push('write');}};
  return {directory,storage,objects,events,offers:[structuredClone(offer)],currentFxBatch,
    now:()=> '2026-12-07T01:30:00.000Z',assertAuthority:async()=>{events.push('guard');},
    request:async value=>{events.push(value===url?'source':'fx');return value===url?response(raw,value):response(fx,value,200,'text/xml');}};
}
test('whole raw response is privately durable before verified 18-photo results are exposed',async t=>{
  const args=await setup(t),before=JSON.stringify(args.offers),result=await captureGeorgiaPresentationSources(args);
  assert.equal(result.census,1);assert.equal(result.sourceRequests,1);assert.equal(result.historicalFxRequests,1);
  assert.ok(args.events.indexOf('fx')<args.events.indexOf('source'));assert.ok(args.events.includes('write'));assert.equal(JSON.stringify(args.offers),before);
  const journal=await fs.readFile(result.gallerySourceFile.filename),part=result.gallerySourceFile.parts[0];
  const stored=args.objects.get(part.key),decoded=part.encoding==='gzip'?gunzipSync(stored):stored;assert.ok(decoded.equals(journal));
  const records=[];for await(const record of verifiedGeorgiaGalleryRecords(result.gallerySourceFile))records.push(record);
  assert.equal(records.length,1);assert.equal(records[0].gallery.images.length,18);assert.equal(records[0].errorCode,null);
  assert.equal(isVerifiedAutoPapaGallery(records[0].gallery),true);assert.equal('base64' in records[0].body,false);
});
test('unavailable source retains an explicit failed gallery record without inventing photos',async t=>{
  const args=await setup(t);args.request=async value=>value===url?response('gone',value,404):response(fx,value,200,'text/xml');
  const result=await captureGeorgiaPresentationSources(args);let record;for await(const row of verifiedGeorgiaGalleryRecords(result.gallerySourceFile))record=row;
  assert.equal(record.gallery,null);assert.equal(record.errorCode,'gallery_source_unavailable');assert.equal(record.httpStatus,404);
});
test('a 200 challenge is saved but cannot become a complete gallery',async t=>{
  for(const html of ['<title>Just a moment</title>',raw.toString().replace(/<title>[^<]+<\/title>/i,'<title>Access check</title>')]){
    const args=await setup(t);let requests=0,proof;
    args.request=async value=>value===url?(requests++,response(html,value)):response(fx,value,200,'text/xml');
    await assert.rejects(captureGeorgiaPresentationSources(args),error=>{
      assert.equal(error.message,'georgia_presentation_capture_challenge');
      assert.equal(georgiaSavedGalleryAccessRefusal(error),null);
      proof=georgiaGalleryCaptureFailure(error);return true;
    });
    assert.equal(requests,1);assert.equal(proof.completed,false);assert.equal(proof.challengeRows,1);
    assert.equal(proof.progress.http200,0);assert.equal(args.objects.size,1);
    const journal=proof.gallerySourceFile,part=journal.parts[0],stored=args.objects.get(part.key);
    const decoded=part.encoding==='gzip'?gunzipSync(stored):stored;
    assert.deepEqual(decoded,await fs.readFile(journal.filename));
    assert.equal(JSON.parse(decoded.toString()).body.sha256,hash(html));
    const records=[];for await(const row of verifiedGeorgiaGalleryRecords(journal))records.push(row);
    assert.equal(records.length,1);assert.equal(records[0].gallery,null);
    assert.equal(records[0].errorCode,'georgia_autopapa_gallery_challenge');
  }
});
test('refusals and unknown 503 bodies stop without retries or a successful empty census',async t=>{
  for(const status of [403,429,503])await t.test(String(status),async t=>{
    const args=await setup(t);let requests=0;args.request=async value=>{if(value!==url)return response(fx,value,200,'text/xml');requests++;return response('different refusal',value,status);};
    let failure;try{await captureGeorgiaPresentationSources(args);assert.fail('refusal must fail the full capture');}catch(error){failure=error;}
    assert.match(failure.message,/http_status/);assert.equal(requests,1);assert.equal(args.objects.size,1);
    const proof=georgiaSavedGalleryAccessRefusal(failure);
    if(status===403){assert.equal(isVerifiedGeorgiaGalleryAccessRefusal(proof),true);assert.equal(proof.attemptedRows,1);
      assert.equal(proof.refusedRows,1);assert.equal(proof.unattemptedRows,0);assert.equal(Object.isFrozen(proof.historicalFx),true);
      assert.equal(isVerifiedGeorgiaGalleryAccessRefusal(structuredClone(proof)),false);
    }else assert.equal(proof,null);
    assert.equal(georgiaSavedGalleryAccessRefusal(Error(failure.message)),null);
  });
});
test('standalone historical comparison performs no supplier or storage requests',async t=>{
  const args=await setup(t),result=await captureGeorgiaHistoricalComparison(args);
  assert.equal(result.historicalFxRequests,1);assert.equal(result.sourceRequests,0);assert.equal(args.objects.size,0);
  assert.deepEqual(args.events.filter(value=>value==='source'||value==='fx'),['fx']);
  assert.deepEqual(await fs.readFile(path.join(args.directory,'historical-cbr.xml')),fx);
});
test('only durable refusal evidence can authorize independent price completion',async t=>{
  const args=await setup(t);args.request=async value=>value===url?response('refused',value,403):response(fx,value,200,'text/xml');
  args.storage.putBinary=async()=>{throw Error('private_write_failed');};
  let failure;try{await captureGeorgiaPresentationSources(args);assert.fail();}catch(error){failure=error;}
  assert.equal(georgiaSavedGalleryAccessRefusal(failure),null);
});
test('only the established exact queue body grants a bounded retry',()=>{
  const record={httpStatus:503,contentType:'text/html; charset=UTF-8',body:{bytes:189,sha256:'f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4'}};
  assert.equal(exactGeorgiaGalleryQueueResponse(record),true);
  for(const change of [{httpStatus:429},{contentType:'application/json'},{body:{...record.body,bytes:188}},
    {body:{...record.body,sha256:'0'.repeat(64)}}])assert.equal(exactGeorgiaGalleryQueueResponse({...record,...change}),false);
});
test('cross-listing/foreign URL authority and a changed saved journal are rejected',async t=>{
  for(const sourceUrl of ['https://example.test/x',url.replace(id,'900411'),url+'?next=evil',url.replace('https:','http:')])
    assert.throws(()=>checkedGeorgiaGalleryTarget({...offer,operational:{sourceUrl}}),/url/);
  assert.throws(()=>checkedGeorgiaGalleryTarget({...offer,id:'0'.repeat(24)}),/identity/);
  const args=await setup(t),result=await captureGeorgiaPresentationSources(args);
  await assert.rejects(async()=>{for await(const row of verifiedGeorgiaGalleryRecords({...result.gallerySourceFile}))assert.fail();},/journal_authority/);
  await fs.appendFile(result.gallerySourceFile.filename,' ');
  await assert.rejects(async()=>{for await(const row of verifiedGeorgiaGalleryRecords(result.gallerySourceFile))assert.fail();},/journal_hash/);
});
