import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {restoreGeorgiaGalleryCapturePrefix,isVerifiedGeorgiaGalleryCapturePrefix}
  from '../scripts/catalog-next/georgia-gallery-capture-prefix.mjs';
import {restoreGeorgiaGalleryPreparationCapture} from '../scripts/catalog-next/georgia-gallery-preparation-capture.mjs';
import {GEORGIA_GALLERY_CAPTURE_MAX_ORIGINS} from '../scripts/catalog-next/georgia-gallery-capture-origin.mjs';
import {galleryFixtureHash as hash,galleryFixtureDigest as digest,galleryFixtureOwner as owner,
  galleryFixtureRecord, galleryFixtureCapture,galleryFixtureOrigin} from './helpers/georgia-gallery-capture-lineage-fixture.mjs';

const parent={generationId:'gen_georgia_47780624586_1',manifestSha256:'b'.repeat(64),
  sourceObservedAt:'2026-12-07T01:00:00.000Z',owner:{runId:'47780624586',attempt:'1',revision:'c'.repeat(40)}};
const targets=Array.from({length:7},(_,index)=>{const sourceOfferId=String(970001+index);return {
  sourceOfferId,offerId:hash('autopapa_georgia_open:'+sourceOfferId).slice(0,24),
  sourceUrl:'https://autopapa.ge/en/usd/toyota/prius/'+sourceOfferId};});
async function fixture(t,{records=targets.map((target,index)=>galleryFixtureRecord(target,index,{status:index===1?302:200})),count=4}={}){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'ga-capture-prefix-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const objects=new Map(),original=galleryFixtureCapture({parent,targets,records:records.slice(0,2),owner:owner(901),objects}),
    continued=galleryFixtureCapture({parent,targets,records:records.slice(0,count),owner:owner(902),
      originCapture:galleryFixtureOrigin(original),objects}),reads=[];
  const storage={assertPrivateBucket:async()=>({verified:true}),read:async key=>{
    reads.push(key);return objects.has(key)?{found:true,data:Buffer.from(objects.get(key))}:{found:false,data:null};},
    write:async()=>assert.fail('prefix restore cannot write remote storage'),list:async()=>assert.fail('prefix restore cannot list storage')};
  const args={capture:continued.capture,parent,targets:structuredClone(targets),storage,outputDirectory:path.join(directory,'restore'),assertAuthority:async()=>true};
  return {directory,objects,original,continued,records,reads,args,
    run:overrides=>restoreGeorgiaGalleryCapturePrefix({...args,...overrides})};
}
const absent=async filename=>assert.rejects(fs.lstat(filename),error=>error.code==='ENOENT');

test('exact source prefix restores as a branded immutable proof without altering redirect or observation dates',async t=>{
  const f=await fixture(t),result=await f.run({capture:f.original.capture});
  assert.deepEqual(await fs.readFile(result.gallerySourceFile.filename),f.original.raw);
  assert.equal(result.prefixRecords,2);assert.equal(result.inheritedSourceRequests,2);
  assert.equal(result.originCapture.receiptSha256,f.original.capture.manifestSha256);
  assert.equal(result.originCapture.receipt.files[0].sha256,f.original.file.sha256);
  assert.equal(isVerifiedGeorgiaGalleryCapturePrefix(result),true);
  assert.equal(isVerifiedGeorgiaGalleryCapturePrefix(structuredClone(result)),false);
  assert.equal(isVerifiedGeorgiaGalleryCapturePrefix({...result}),false);
  assert.ok(Object.isFrozen(result.originCapture.receipt.parent.owner));
  assert.deepEqual(f.reads,[f.original.root+'/complete.json',...f.original.file.parts.map(part=>part.key)]);
  const rows=(await fs.readFile(result.gallerySourceFile.filename,'utf8')).trimEnd().split('\n').map(JSON.parse);
  assert.deepEqual(rows,f.records.slice(0,2));assert.equal(rows[1].httpStatus,302);
});

test('two interrupted continuations authenticate every copied ancestor after all predecessor storage owners are removed',async t=>{
  const f=await fixture(t),latest=galleryFixtureCapture({parent,targets,records:f.records.slice(0,6),owner:owner(903),
    originCapture:galleryFixtureOrigin(f.continued),objects:f.objects});
  for(const key of f.objects.keys())if(!key.startsWith(latest.root+'/'))f.objects.delete(key);
  const result=await f.run({capture:latest.capture});
  assert.equal(result.prefixRecords,6);assert.equal(result.inheritedSourceRequests,6);
  assert.equal(result.originCapture.receipt.sourceRequests,2);
  assert.equal(result.originCapture.receipt.inheritedSourceRequests,4);
  assert.equal(result.originCapture.receipt.totalSourceRequests,6);
  assert.deepEqual(await fs.readFile(result.gallerySourceFile.filename),latest.raw);
  assert.deepEqual(f.reads,[latest.root+'/complete.json',...latest.file.parts.map(part=>part.key)]);
});

test('zero-progress shutdown receipts retain exactly the same prefix and remain resumable after predecessor deletion',async t=>{
  const f=await fixture(t),stopped=galleryFixtureCapture({parent,targets,records:f.records.slice(0,4),owner:owner(903),
    originCapture:galleryFixtureOrigin(f.continued),objects:f.objects});
  assert.equal(stopped.receipt.sourceRequests,0);assert.equal(stopped.receipt.currentSourceRequests,0);
  assert.equal(stopped.receipt.totalSourceRequests,4);assert.deepEqual(stopped.raw,f.continued.raw);
  for(const key of f.objects.keys())if(!key.startsWith(stopped.root+'/'))f.objects.delete(key);
  const retained=await f.run({capture:stopped.capture});assert.equal(retained.prefixRecords,4);assert.equal(retained.inheritedSourceRequests,4);
  assert.deepEqual(await fs.readFile(retained.gallerySourceFile.filename),stopped.raw);
  const next=galleryFixtureCapture({parent,targets,records:f.records.slice(0,6),owner:owner(904),
    originCapture:galleryFixtureOrigin(stopped),objects:f.objects});
  for(const key of f.objects.keys())if(!key.startsWith(next.root+'/'))f.objects.delete(key);
  const resumed=await f.run({capture:next.capture,outputDirectory:path.join(f.directory,'resumed')});
  assert.equal(resumed.prefixRecords,6);assert.equal(resumed.inheritedSourceRequests,6);assert.equal(next.receipt.sourceRequests,2);
  assert.deepEqual(await fs.readFile(resumed.gallerySourceFile.filename),next.raw);
});

test('a zero-progress receipt cannot change even equal-length raw bytes, target count or total attempts',async t=>{
  for(const change of ['raw','count','total','current'])await t.test(change,async t=>{
    const f=await fixture(t),records=structuredClone(f.records.slice(0,4));
    if(change==='raw')records[0].observedAt='2026-12-08T11:00:00.000Z';
    const stopped=galleryFixtureCapture({parent,targets,records,owner:owner(903),originCapture:galleryFixtureOrigin(f.continued),objects:f.objects});
    if(change==='raw')assert.equal(stopped.raw.length,f.continued.raw.length);
    if(change==='count'){stopped.receipt.coverage.attemptedRows--;stopped.receipt.coverage.unattemptedRows++;}
    if(change==='total')stopped.receipt.totalSourceRequests++;
    if(change==='current'){stopped.receipt.currentSourceRequests++;stopped.receipt.sourceRequests++;stopped.receipt.hostSourceRequests++;stopped.receipt.totalSourceRequests++;}
    stopped.commitReceipt();await assert.rejects(f.run({capture:stopped.capture}),/manifest_binding|origin_accounting/);
    await absent(f.args.outputDirectory);
  });
});

test('lineage is bounded to 64 immutable origin receipts and every serialized receipt stays within 8 MiB',async t=>{
  assert.equal(GEORGIA_GALLERY_CAPTURE_MAX_ORIGINS,64);
  const f=await fixture(t);let latest=f.original;
  for(let index=1;index<GEORGIA_GALLERY_CAPTURE_MAX_ORIGINS;index++)latest=galleryFixtureCapture({parent,targets,
    records:f.records.slice(0,2),owner:owner(910+index),originCapture:galleryFixtureOrigin(latest),objects:f.objects});
  for(const key of f.objects.keys())if(!key.startsWith(latest.root+'/'))f.objects.delete(key);
  const valid=await f.run({capture:latest.capture});assert.equal(valid.inheritedSourceRequests,2);assert.equal(valid.prefixRecords,2);
  const excessive=galleryFixtureCapture({parent,targets,records:f.records.slice(0,2),owner:owner(999),
    originCapture:galleryFixtureOrigin(latest),objects:f.objects});
  const outputDirectory=path.join(f.directory,'excessive');
  await assert.rejects(f.run({capture:excessive.capture,outputDirectory}),/origin_depth/);await absent(outputDirectory);
  excessive.receipt.padding='x'.repeat(8*1024**2);excessive.commitReceipt();
  await assert.rejects(f.run({capture:excessive.capture,outputDirectory}),/manifest_checksum/);await absent(outputDirectory);
});

test('each inherited exact queue retry contributes once to current, inherited and total request counts',async t=>{
  // The production queue body remains private. Replace only its exact digest
  // in an isolated test bundle, retaining all retry-shape and byte checks.
  const filename=path.resolve('scripts/catalog-next/georgia-presentation-capture.mjs'),original=await fs.readFile(filename,'utf8'),
    actual='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4',
    queue=Buffer.from('EXPLICIT OFFLINE PREFIX RETRY FIXTURE'.padEnd(189,'.'));
  assert.equal(original.split(actual).length,2);assert.notEqual(hash(queue),actual);let replacements=0;
  const bundled=await build({entryPoints:[path.resolve('scripts/catalog-next/georgia-gallery-capture-prefix.mjs')],bundle:true,
    platform:'node',format:'esm',target:'node24',write:false,logLevel:'silent',plugins:[{name:'offline-queue-digest-only',setup(builder){
      builder.onLoad({filter:/georgia-presentation-capture\.mjs$/},args=>{
        assert.equal(args.path,filename);replacements++;
        return {contents:original.replace(actual,hash(queue)),loader:'js',resolveDir:path.dirname(filename)};
      });
    }}]});
  assert.equal(replacements,1);assert.equal(await fs.readFile(filename,'utf8'),original);
  const records=targets.map((target,index)=>galleryFixtureRecord(target,index));
  for(const [index,count]of [[0,2],[2,1],[5,2]])records[index].attempts=Array.from({length:count},()=>({
    observedAt:records[index].observedAt,responseUrl:records[index].sourceUrl,httpStatus:503,contentType:'text/html',
    body:{bytes:queue.length,sha256:hash(queue),base64:queue.toString('base64')}}));
  const f=await fixture(t,{records}),latest=galleryFixtureCapture({parent,targets,records:records.slice(0,6),owner:owner(903),
    originCapture:galleryFixtureOrigin(f.continued),objects:f.objects});
  const bundle=path.join(f.directory,'isolated-prefix.mjs');await fs.writeFile(bundle,bundled.outputFiles[0].contents);
  const runtime=await import(pathToFileURL(bundle).href),result=await runtime.restoreGeorgiaGalleryCapturePrefix({...f.args,capture:latest.capture});
  assert.equal(runtime.isVerifiedGeorgiaGalleryCapturePrefix(result),true);assert.equal(result.prefixRecords,6);
  assert.equal(f.original.receipt.sourceRequests,4);assert.equal(f.continued.receipt.sourceRequests,3);
  assert.equal(latest.receipt.sourceRequests,4);assert.equal(latest.receipt.inheritedSourceRequests,7);
  assert.equal(latest.receipt.totalSourceRequests,11);assert.equal(result.inheritedSourceRequests,11);
  assert.deepEqual(await fs.readFile(result.gallerySourceFile.filename),latest.raw);
});

test('bounded streaming validates a prefix crossing independent private compressed parts',async t=>{
  const records=targets.map((target,index)=>galleryFixtureRecord(target,index,{body:'x'.repeat(2*1024**2)})),f=await fixture(t,{records});
  assert.ok(f.continued.file.parts.length>1);
  const result=await f.run();assert.equal(result.gallerySourceFile.bytes,f.continued.raw.length);
  assert.deepEqual(await fs.readFile(result.gallerySourceFile.filename),f.continued.raw);
  assert.deepEqual(f.reads,[f.continued.root+'/complete.json',...f.continued.file.parts.map(part=>part.key)]);
});

test('current, inherited and total request accounting is checked at every continued receipt',async t=>{
  for(const which of ['current','inherited','total','old-current'])await t.test(which,async t=>{
    const f=await fixture(t);let selected=f.continued;
    if(which==='old-current'){
      f.continued.receipt.currentSourceRequests++;f.continued.commitReceipt();
      selected=galleryFixtureCapture({parent,targets,records:f.records.slice(0,6),owner:owner(903),
        originCapture:galleryFixtureOrigin(f.continued),objects:f.objects});
    }else selected.receipt[which==='current'?'currentSourceRequests':which==='total'?'totalSourceRequests':'inheritedSourceRequests']++;
    selected.commitReceipt();await assert.rejects(f.run({capture:selected.capture}),/manifest_binding|origin_accounting/);
    assert.deepEqual(f.reads,[selected.root+'/complete.json']);await absent(f.args.outputDirectory);
  });
});

test('ancestor byte boundaries and hashes must match the current raw stream, even when all embedded receipt hashes are resealed',async t=>{
  for(const change of ['digest','length','request-count'])await t.test(change,async t=>{
    const f=await fixture(t),origin=f.continued.receipt.originCapture;
    if(change==='digest'){origin.prefixRawSha256='f'.repeat(64);origin.receipt.files[0].sha256=origin.prefixRawSha256;}
    if(change==='length'){
      origin.prefixRawBytes++;origin.receipt.files[0].bytes++;origin.receipt.files[0].parts[0].rawBytes++;
    }
    if(change==='request-count'){
      origin.receipt.sourceRequests++;origin.receipt.hostSourceRequests++;
      f.continued.receipt.inheritedSourceRequests++;f.continued.receipt.totalSourceRequests++;
    }
    origin.receiptSha256=digest(origin.receipt);f.continued.commitReceipt();
    await assert.rejects(f.run(),/ancestor_prefix/);await absent(f.args.outputDirectory);
  });
});

test('changed prefix rows, target reordering and duplicate IDs cannot become a new capture prefix',async t=>{
  for(const change of ['time','order','duplicate','body-sha','body-base64','extra','source-url'])await t.test(change,async t=>{
    const f=await fixture(t),records=structuredClone(f.records.slice(0,4));
    if(change==='time')records[0].observedAt='2026-12-08T10:01:00.000Z';
    if(change==='order')[records[0],records[1]]=[records[1],records[0]];
    if(change==='duplicate')records[1]=structuredClone(records[0]);
    if(change==='body-sha')records[0].body.sha256='f'.repeat(64);
    if(change==='body-base64')records[0].body.base64+='\n';
    if(change==='extra')records[0].unreviewed=true;
    if(change==='source-url')records[0].sourceUrl=records[1].sourceUrl;
    const forged=galleryFixtureCapture({parent,targets,records,owner:owner(904),
      originCapture:galleryFixtureOrigin(f.original),objects:f.objects});
    await assert.rejects(f.run({capture:forged.capture}),/prefix_(?:ancestor_prefix|record|body)/);
    await absent(f.args.outputDirectory);
  });
});

test('typed inherited transport failures remain unknown while source denial cannot authorize a continuation',async t=>{
  const records=targets.map((target,index)=>galleryFixtureRecord(target,index,index===2?{transportErrorCode:'unrecoverable_transport'}:{})),
    f=await fixture(t,{records}),result=await f.run();
  assert.equal(result.prefixRecords,4);
  const raw=(await fs.readFile(result.gallerySourceFile.filename,'utf8')).trimEnd().split('\n').map(JSON.parse);
  assert.equal(raw[2].transportErrorCode,'unrecoverable_transport');assert.equal(raw[2].body,undefined);
  for(const status of [401,403,429])await t.test(String(status),async t=>{
    const f=await fixture(t),records=structuredClone(f.records.slice(0,2));records[1].httpStatus=status;
    const denied=galleryFixtureCapture({parent,targets,records,owner:owner(905),objects:f.objects});
    await assert.rejects(f.run({capture:denied.capture}),/prefix_refused/);await absent(f.args.outputDirectory);
  });
});

test('a refusal or an unflagged HTTP200 challenge in any older ancestor stops source admission before a prefix proof exists',async t=>{
  for(const denied of [401,403,429,'challenge','unflagged-challenge'])await t.test(String(denied),async t=>{
    const records=targets.map((target,index)=>galleryFixtureRecord(target,index,index===1?
      {status:typeof denied==='number'?denied:200,body:typeof denied==='number'?'Access denied':'<html><title>Just a moment...</title></html>'}:{}));
    if(denied==='challenge')records[1].errorCode='gallery_access_challenge';
    const f=await fixture(t,{records}),latest=galleryFixtureCapture({parent,targets,records:records.slice(0,6),owner:owner(903),
      originCapture:galleryFixtureOrigin(f.continued),objects:f.objects});
    for(const key of f.objects.keys())if(!key.startsWith(latest.root+'/'))f.objects.delete(key);
    await assert.rejects(f.run({capture:latest.capture}),/prefix_refused/);await absent(f.args.outputDirectory);
    assert.ok(f.reads.every(key=>key.startsWith(latest.root+'/')));
  });
});

test('a changed owner, foreign segment, nonprogressing ancestry and reused owner are rejected before raw restore',async t=>{
  for(const change of ['parent','foreign-part','no-progress','owner-reuse'])await t.test(change,async t=>{
    const f=await fixture(t),origin=f.continued.receipt.originCapture;
    if(change==='parent')origin.receipt.parent.manifestSha256='f'.repeat(64);
    if(change==='foreign-part')origin.receipt.files[0].parts[0].key=f.continued.file.parts[0].key;
    if(change==='no-progress'){
      f.continued.receipt.coverage.attemptedRows=2;f.continued.receipt.coverage.unattemptedRows=5;
      f.continued.receipt.sourceRequests=0;f.continued.receipt.currentSourceRequests=0;
      f.continued.receipt.hostSourceRequests=0;f.continued.receipt.totalSourceRequests=2;
    }
    if(change==='owner-reuse'){
      f.continued.receipt.owner=structuredClone(origin.receipt.owner);f.continued.capture.owner=structuredClone(origin.receipt.owner);
      f.objects.set(f.original.root+'/complete.json',Buffer.from(JSON.stringify(f.continued.receipt)));
    }
    origin.receiptSha256=digest(origin.receipt);f.continued.commitReceipt();
    if(change==='owner-reuse')f.objects.set(f.original.root+'/complete.json',Buffer.from(JSON.stringify(f.continued.receipt)));
    await assert.rejects(f.run(),/manifest_binding|origin_accounting|origin_receipt/);await absent(f.args.outputDirectory);
  });
});

test('revoked authority and an existing output directory cannot return a branded prefix or erase previous files',async t=>{
  const f=await fixture(t);await assert.rejects(f.run({assertAuthority:async()=>false}),/authority/);
  assert.deepEqual(f.reads,[]);await absent(f.args.outputDirectory);
  await fs.mkdir(f.args.outputDirectory);await fs.writeFile(path.join(f.args.outputDirectory,'keep'),'previous');
  await assert.rejects(f.run(),/EEXIST/);assert.equal(await fs.readFile(path.join(f.args.outputDirectory,'keep'),'utf8'),'previous');
});

test('the preparation restorer admits an intact chained receipt and rejects a changed current request count before any part read',async t=>{
  const f=await fixture(t),result=await restoreGeorgiaGalleryPreparationCapture({...f.args,expectedRows:targets.length});
  assert.equal(result.captureReceipt.inheritedSourceRequests,2);
  assert.equal(result.captureReceipt.currentSourceRequests,2);
  assert.equal(result.captureReceipt.totalSourceRequests,4);
  assert.deepEqual(await fs.readFile(result.gallerySourceFile.filename),f.continued.raw);
  f.reads.length=0;f.continued.receipt.currentSourceRequests++;f.continued.commitReceipt();
  await assert.rejects(restoreGeorgiaGalleryPreparationCapture({...f.args,expectedRows:targets.length,outputDirectory:path.join(f.directory,'bad')}),/manifest_binding/);
  assert.deepEqual(f.reads,[f.continued.root+'/complete.json']);
});
