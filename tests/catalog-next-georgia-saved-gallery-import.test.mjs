import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {importGeorgiaSavedGallery,GEORGIA_SAVED_GALLERY_900410,checkedGeorgiaSavedGalleryInput} from '../scripts/catalog-next/georgia-saved-gallery-import.mjs';
import {isVerifiedAutoPapaGallery} from '../scripts/catalog-next/georgia-autopapa-gallery.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const body=await fs.readFile(new URL('./fixtures/catalog-next/autopapa-gallery-900410.html',import.meta.url));
const input={owner:{runId:'81',attempt:'1',revision:'a'.repeat(40)},
  key:'catalog/market-rebuild/v1/georgia/runs/81/1/source/raw/autopapa-detail/900410.bin'};
async function fixture(t){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-saved-gallery-import-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const events=[],objects=new Map();
  const expectedGallery={...structuredClone(GEORGIA_SAVED_GALLERY_900410),body:{bytes:body.length,sha256:hash(body)}};
  const storage={root:'catalog/market-rebuild/v1/georgia/runs/82/1/generation',
    assertPrivateBucket:async()=>{events.push('journal_privacy');return {verified:true};},
    putBinary:async(key,bytes,type,condition)=>{events.push('put');assert.equal(type,'application/octet-stream');assert.deepEqual(condition,{ifNoneMatch:'*'});
      assert.match(key,/\/82\/1\/generation\/files\/GALLERY_SOURCE\.ndjson\/0-[a-f0-9]{64}$/);
      if(objects.has(key))throw Error('already_exists');objects.set(key,Buffer.from(bytes));},
    getBinary:async key=>{events.push('readback');if(!objects.has(key))throw Error('parser_private_read_missing');return {data:Buffer.from(objects.get(key))};}};
  const inputStorage={assertPrivateBucket:async()=>{events.push('input_privacy');return {verified:true};},
    read:async key=>{events.push('input_read');assert.equal(key,input.key);return {found:true,data:Buffer.from(body)};}};
  return {directory,events,objects,args:{input:structuredClone(input),expectedGallery,inputStorage,storage,directory,
    assertAuthority:async()=>{events.push('guard');return true;}}};
}

test('trimmed real 18-image fixture is retained privately before returning the genuine gallery brand and original observation date',async t=>{
  const f=await fixture(t),result=await importGeorgiaSavedGallery(f.args);
  assert.equal(result.inputReadbackVerified,true);assert.equal(result.imageCount,18);assert.equal(result.gallerySha256,GEORGIA_SAVED_GALLERY_900410.gallerySha256);
  assert.equal(result.sourceRequests,0);assert.equal(result.historicalFxRequests,0);assert.equal(result.importedRows,1);
  assert.equal(isVerifiedAutoPapaGallery(result.galleryRecords[0].gallery),true);
  assert.equal(result.galleryRecords[0].observedAt,GEORGIA_SAVED_GALLERY_900410.observedAt);
  assert.equal(result.galleryRecords[0].httpStatus,200);
  const part=result.gallerySourceFile.parts[0],encoded=f.objects.get(part.key);
  assert.equal(hash(encoded),part.sha256);const journal=part.encoding==='gzip'?gunzipSync(encoded):encoded;
  assert.deepEqual(journal,await fs.readFile(result.gallerySourceFile.filename));assert.equal(hash(journal),result.gallerySourceFile.sha256);
  const raw=JSON.parse(journal.toString('utf8'));assert.deepEqual(Buffer.from(raw.body.base64,'base64'),body);
  assert.equal(f.events.filter(event=>event==='input_read').length,1);assert.equal(f.events.filter(event=>event==='put').length,1);
  assert.ok(f.events.indexOf('input_privacy')<f.events.indexOf('input_read'));assert.ok(f.events.indexOf('put')<f.events.indexOf('readback'));
  assert.equal(Object.isFrozen(result.gallerySourceFile.parts[0]),true);
});

test('the native full-body pin never accepts the trimmed test fixture as the 54708-byte observation',async t=>{
  const f=await fixture(t);f.args.expectedGallery=GEORGIA_SAVED_GALLERY_900410;
  await assert.rejects(importGeorgiaSavedGallery(f.args),/input_checksum/);
  assert.equal(f.objects.size,0);assert.equal(f.events.includes('put'),false);
});

test('wrong key, missing raw, privacy, hash and selected gallery pin fail closed',async t=>{
  for(const mode of ['foreign_key','other_id','attempt2','missing','input_privacy','journal_privacy','body','gallery_count','gallery_hash'])await t.test(mode,async t=>{
    const f=await fixture(t);
    if(mode==='foreign_key')f.args.input.key=f.args.input.key.replace('/81/','/99/');
    if(mode==='other_id')f.args.input.key=f.args.input.key.replace('900410.bin','951653.bin');
    if(mode==='attempt2')f.args.input.owner.attempt='2';
    if(mode==='missing')f.args.inputStorage.read=async()=>({found:false});
    if(mode==='input_privacy')f.args.inputStorage.assertPrivateBucket=async()=>({verified:false});
    if(mode==='journal_privacy')f.args.storage.assertPrivateBucket=async()=>({verified:false});
    if(mode==='body')f.args.inputStorage.read=async()=>({found:true,data:Buffer.from('changed')});
    if(mode==='gallery_count')f.args.expectedGallery.imageCount=17;
    if(mode==='gallery_hash')f.args.expectedGallery.gallerySha256='0'.repeat(64);
    await assert.rejects(importGeorgiaSavedGallery(f.args),/georgia_saved_gallery_/);
    if(!['gallery_count','gallery_hash'].includes(mode))assert.equal(f.events.includes('put'),false);
    else assert.equal(f.objects.size,1); // Preserve the raw body even when parsing/proof fails.
  });
});

test('bad immutable readback and lost authority cannot expose a parsed import',async t=>{
  for(const mode of ['readback','authority'])await t.test(mode,async t=>{
    const f=await fixture(t);
    if(mode==='readback')f.args.storage.getBinary=async()=>({data:Buffer.from('other')});
    else{let n=0;f.args.assertAuthority=async()=>++n<3;}
    await assert.rejects(importGeorgiaSavedGallery(f.args),/(?:parser_immutable_|georgia_saved_gallery_)/);
    if(mode==='authority')assert.equal(f.objects.size,0);
  });
});

test('parser failure occurs only after the exact malformed saved body has been retained',async t=>{
  const f=await fixture(t),bad=Buffer.from('<html><title>Not a gallery</title></html>');
  f.args.expectedGallery.body={bytes:bad.length,sha256:hash(bad)};f.args.inputStorage.read=async()=>({found:true,data:bad});
  await assert.rejects(importGeorgiaSavedGallery(f.args),/georgia_autopapa_gallery_/);
  assert.equal(f.objects.size,1);assert.ok(f.events.includes('readback'));
});

test('caller changes after the first asynchronous boundary do not repin selected bytes or source identity',async t=>{
  const f=await fixture(t);f.args.inputStorage.assertPrivateBucket=async()=>{
    f.args.expectedGallery.sourceOfferId='951653';f.args.expectedGallery.body.sha256='0'.repeat(64);f.args.input.key='foreign';return {verified:true};};
  const result=await importGeorgiaSavedGallery(f.args);
  assert.equal(result.expectedGallery.sourceOfferId,'900410');assert.equal(result.expectedGallery.body.sha256,hash(body));
  assert.equal(result.input.key,input.key);
});

test('fixed native target and ingress key remain immutable and grant no collection authority',()=>{
  assert.equal(Object.isFrozen(GEORGIA_SAVED_GALLERY_900410.body),true);
  assert.deepEqual(checkedGeorgiaSavedGalleryInput(input,GEORGIA_SAVED_GALLERY_900410),input);
  assert.equal(GEORGIA_SAVED_GALLERY_900410.body.bytes,54708);assert.equal(GEORGIA_SAVED_GALLERY_900410.imageCount,18);
  assert.equal(Object.hasOwn(GEORGIA_SAVED_GALLERY_900410,'captureComplete'),false);
});
