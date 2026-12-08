import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {parserGenerationRoot} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {validateGeorgiaGalleryPreparationCaptureReference,restoreGeorgiaGalleryPreparationCapture}
  from '../scripts/catalog-next/georgia-gallery-preparation-capture.mjs';

const PART=8*1024**2,hash=value=>createHash('sha256').update(value).digest('hex');
const owner={runId:'47999990001',attempt:'1',revision:'a'.repeat(40)};
const parent={generationId:'gen_georgia_47780624586_1',manifestSha256:'b'.repeat(64),
  sourceObservedAt:'2026-12-07T01:00:00.000Z',
  owner:{runId:'47780624586',attempt:'1',revision:'c'.repeat(40)}};
const root=parserGenerationRoot('georgia',owner);
const rawFixture=Buffer.from('{"version":1,"offlineFixture":true,"images":["source evidence only"]}\n');

async function fixture(t,{rawParts=[rawFixture],encodings=['identity'],completed=true}={}){
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'ga-gallery-restore-'));
  t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
  const outputDirectory=path.join(temporary,'capture'),objects=new Map(),events=[];
  const parts=rawParts.map((raw,index)=>{
    const encoding=encodings[index]??'identity',bytes=encoding==='gzip'?gzipSync(raw):Buffer.from(raw);
    const sha256=hash(bytes),key=root+'/files/GALLERY_SOURCE.ndjson/'+index+'-'+sha256;
    objects.set(key,bytes);
    return {key,bytes:bytes.length,sha256,encoding,rawBytes:raw.length,rawSha256:hash(raw)};
  });
  const raw=Buffer.concat(rawParts),file={name:'GALLERY_SOURCE.ndjson',bytes:raw.length,sha256:hash(raw),parts};
  const receipt={version:1,kind:'georgia-private-gallery-capture-v1',market:'georgia',
    scope:'saved_autopapa_full_census_photos_only',sourceTransport:'pinned_reg_host',
    owner:structuredClone(owner),parent:structuredClone(parent),parentRows:14600,census:14600,nonTargetRows:0,
    completed,captureComplete:completed,fullCensus:completed,galleryCoverageComplete:false,transportCloseVerified:true,
    published:false,publicationAuthority:false,sourceRequests:completed?14600:4,
    hostSourceRequests:completed?14600:4,hostSessions:4,targetBindingsSha256:'d'.repeat(64),
    historicalFxRequests:0,officialFxRequests:0,liveCatalogWrites:0,pricingCalculations:0,generationWrites:0,
    marketStateWrites:0,hostCatalogRequests:0,otherMarketWrites:0,encyclopediaWrites:0,deletions:0,files:[file]};
  const capture={owner:structuredClone(owner),manifestSha256:'e'.repeat(64),rawJournalSha256:hash(raw),
    rawBytes:raw.length,storedBytes:parts.reduce((sum,part)=>sum+part.bytes,0),parts:parts.length};
  const commitReceipt=()=>{const bytes=Buffer.from(JSON.stringify(receipt));objects.set(root+'/complete.json',bytes);capture.manifestSha256=hash(bytes);};
  commitReceipt();
  const storage={
    assertPrivateBucket:async()=>{events.push('privacy');return {verified:true};},
    read:async key=>{events.push({read:key});return objects.has(key)?{found:true,data:Buffer.from(objects.get(key))}:{found:false,data:null};},
    write:async()=>assert.fail('capture restore cannot write storage'),
    list:async()=>assert.fail('capture restore cannot discover another capture'),
    remove:async()=>assert.fail('capture restore cannot delete storage'),
  };
  const args={capture,parent:structuredClone(parent),expectedRows:14600,storage,outputDirectory,
    assertAuthority:async()=>{events.push('authority');return true;},
    onProgress:async value=>{events.push({progress:value});}};
  return {temporary,outputDirectory,objects,events,raw,receipt,file,capture,storage,args,commitReceipt,
    run:overrides=>restoreGeorgiaGalleryPreparationCapture({...args,...overrides})};
}
const absent=async filename=>assert.rejects(fs.lstat(filename),error=>error.code==='ENOENT');
const reads=f=>f.events.filter(value=>typeof value==='object'&&value.read).map(value=>value.read);

test('a pinned capture restores exact bytes privately using only its receipt and declared parts',async t=>{
  const f=await fixture(t),before=structuredClone(f.capture),result=await f.run();
  assert.deepEqual(await fs.readFile(result.gallerySourceFile.filename),f.raw);
  assert.equal(result.gallerySourceFile.durableReadbackVerified,true);
  assert.equal(result.captureReceiptSha256,f.capture.manifestSha256);
  assert.deepEqual(result.captureReceipt,f.receipt);assert.deepEqual(f.capture,before);
  assert.equal(result.captureReceipt.published,false);assert.equal(result.captureReceipt.publicationAuthority,false);
  assert.equal((await fs.stat(f.outputDirectory)).mode&0o777,0o700);
  assert.equal((await fs.stat(result.gallerySourceFile.filename)).mode&0o777,0o600);
  assert.equal((await fs.stat(result.gallerySourceFile.filename)).nlink,1);
  assert.deepEqual(reads(f),[root+'/complete.json',f.file.parts[0].key]);
  assert.ok(Object.isFrozen(result.captureReceipt));assert.ok(Object.isFrozen(result.captureReceipt.parent.owner));
  assert.ok(Object.isFrozen(result.gallerySourceFile.parts[0]));
  assert.deepEqual(f.events.filter(row=>row?.progress).map(row=>row.progress),[
    {phase:'restore_gallery_capture',parts:1,totalParts:1},
  ]);
});

test('multipart identity and gzip segments reassemble in exact declared order with independent stored and raw checksums',async t=>{
  const f=await fixture(t,{rawParts:[Buffer.alloc(PART,0x67),Buffer.from('final journal bytes\n')],encodings:['gzip','identity']});
  const result=await f.run(),bytes=await fs.readFile(result.gallerySourceFile.filename);
  assert.equal(bytes.length,PART+20);assert.equal(hash(bytes),f.capture.rawJournalSha256);
  assert.ok(f.capture.storedBytes<f.capture.rawBytes);
  assert.deepEqual(reads(f),[root+'/complete.json',...f.file.parts.map(part=>part.key)]);
  assert.deepEqual(f.events.filter(row=>row?.progress).map(row=>row.progress.parts),[1,2]);
});

test('an explicitly incomplete source capture stays incomplete after durable restoration',async t=>{
  const f=await fixture(t,{completed:false}),result=await f.run();
  assert.equal(result.captureReceipt.completed,false);assert.equal(result.captureReceipt.captureComplete,false);
  assert.equal(result.captureReceipt.fullCensus,false);assert.equal(result.captureReceipt.galleryCoverageComplete,false);
  assert.equal(result.captureReceipt.publicationAuthority,false);assert.equal(result.captureReceipt.published,false);
  assert.equal(result.captureReceipt.sourceRequests,4);
  assert.deepEqual(await fs.readFile(result.gallerySourceFile.filename),f.raw);
});

test('a failed transport close is restorable only as explicit incomplete evidence with a sanitized typed cause',async t=>{
  const f=await fixture(t,{completed:false});f.receipt.transportCloseVerified=false;
  f.receipt.transportCloseErrorCode='georgia_gallery_capture_ssh_timeout';f.commitReceipt();
  const result=await f.run();assert.equal(result.captureReceipt.completed,false);
  assert.equal(result.captureReceipt.fullCensus,false);assert.equal(result.captureReceipt.transportCloseVerified,false);
  assert.equal(result.captureReceipt.transportCloseErrorCode,'georgia_gallery_capture_ssh_timeout');
  assert.equal(result.captureReceipt.publicationAuthority,false);
});

test('the reviewed reference is cloned and rejects malformed digests, part counts, sizes and owners',()=>{
  const good={owner:structuredClone(owner),manifestSha256:'1'.repeat(64),rawJournalSha256:'2'.repeat(64),rawBytes:PART+1,storedBytes:55,parts:2};
  const result=validateGeorgiaGalleryPreparationCaptureReference(good);assert.deepEqual(result,good);assert.notEqual(result,good);
  good.owner.runId='99';assert.equal(result.owner.runId,owner.runId);assert.ok(Object.isFrozen(result.owner));
  for(const patch of [
    {manifestSha256:'A'.repeat(64)},{rawJournalSha256:'x'},{rawBytes:0},{rawBytes:-1},{rawBytes:1.5},
    {rawBytes:Number.MAX_SAFE_INTEGER+1},{storedBytes:0},{storedBytes:NaN},{parts:1},{parts:3},{parts:'2'},
    {owner:{...owner,runId:'../77'}},{owner:{...owner,revision:'0'.repeat(40)}},{owner:null},{marker:'override'},
  ])assert.throws(()=>validateGeorgiaGalleryPreparationCaptureReference({...result,...patch}),/georgia_gallery_preparation_capture_reference|parser_market_scope_owner/);
});

test('a parent/capture namespace collision and invalid destination stop before any storage access',async t=>{
  for(const change of [
    f=>({capture:{...f.capture,owner:structuredClone(parent.owner)}}),
    ()=>({expectedRows:0}),()=>({expectedRows:1.5}),()=>({outputDirectory:'relative'}),
    f=>({outputDirectory:f.outputDirectory+'/../other'}),
  ]){
    const f=await fixture(t);await assert.rejects(f.run(change(f)),/owner_scope|arguments/);
    assert.equal(f.events.length,0);await absent(f.outputDirectory);
  }
});

test('lost authority and an unverified bucket prevent the first read and local file creation',async t=>{
  const f=await fixture(t);
  await assert.rejects(f.run({assertAuthority:async()=>false}),/authority/);assert.equal(f.events.length,0);
  f.storage.assertPrivateBucket=async()=>({verified:false});
  await assert.rejects(f.run(),/private_bucket/);assert.deepEqual(reads(f),[]);await absent(f.outputDirectory);
});

test('a missing or changed completion receipt cannot select any journal part',async t=>{
  for(const mode of ['missing','wrong-bytes','not-buffer','empty','oversized']){
    const f=await fixture(t);
    if(mode==='missing')f.objects.delete(root+'/complete.json');
    if(mode==='wrong-bytes')f.objects.set(root+'/complete.json',Buffer.from('different private receipt'));
    if(mode==='empty')f.objects.set(root+'/complete.json',Buffer.alloc(0));
    if(mode==='oversized')f.objects.set(root+'/complete.json',Buffer.alloc(PART+1));
    if(mode==='not-buffer')f.storage.read=async key=>{f.events.push({read:key});return {found:true,data:new Uint8Array(f.objects.get(key))};};
    await assert.rejects(f.run(),/manifest_checksum/);assert.deepEqual(reads(f),[root+'/complete.json']);await absent(f.outputDirectory);
  }
});

test('even a hash-pinned receipt must match the requested lineage, full census and source-only authority',async t=>{
  const mutations=[
    r=>{r.kind='generation-receipt';},r=>{r.market='korea';},r=>{r.scope='finite_four';},r=>{r.sourceTransport='ordinary_runner';},
    r=>{r.owner.runId='47999990002';},r=>{r.parent.manifestSha256='9'.repeat(64);},r=>{r.parentRows--;},r=>{r.census--;},
    r=>{r.nonTargetRows=1;},r=>{r.completed='true';},r=>{r.captureComplete=false;},r=>{r.fullCensus=false;},r=>{r.galleryCoverageComplete=null;},
    r=>{r.transportCloseVerified=false;r.transportCloseErrorCode='georgia_gallery_capture_ssh_timeout';},
    r=>{r.transportCloseVerified=undefined;},r=>{r.transportCloseVerified='true';},
    r=>{r.transportCloseErrorCode='georgia_gallery_capture_ssh_timeout';},
    r=>{r.published=true;},r=>{r.publicationAuthority=true;},r=>{r.sourceRequests=0;},r=>{r.hostSourceRequests--;},
    r=>{r.hostSessions=3;},r=>{r.targetBindingsSha256='unknown';},r=>{r.files.push(structuredClone(r.files[0]));},
    ...['historicalFxRequests','officialFxRequests','liveCatalogWrites','pricingCalculations','generationWrites','marketStateWrites',
      'hostCatalogRequests','otherMarketWrites','encyclopediaWrites','deletions'].map(key=>r=>{r[key]=1;}),
  ];
  for(const mutate of mutations){
    const f=await fixture(t);mutate(f.receipt);f.commitReceipt();
    await assert.rejects(f.run(),/manifest_binding/);assert.deepEqual(reads(f),[root+'/complete.json']);await absent(f.outputDirectory);
  }
});

test('an incomplete close failure cannot hide a missing or arbitrary error message in its pinned receipt',async t=>{
  for(const errorCode of [undefined,'PRIVATE_HTTP_BODY','other_namespace_timeout','georgia_gallery_capture_ssh_TIMEOUT']){
    const f=await fixture(t,{completed:false});f.receipt.transportCloseVerified=false;f.receipt.transportCloseErrorCode=errorCode;f.commitReceipt();
    await assert.rejects(f.run(),/manifest_binding/);await absent(f.outputDirectory);
  }
});

test('a foreign file, changed raw journal identity or substituted part count is rejected before part reads',async t=>{
  for(const mutate of [
    f=>{f.file.name='details.sqlite';},f=>{f.file.bytes++;},f=>{f.file.sha256='8'.repeat(64);},
    f=>{f.file.parts=[];},f=>{f.file.extra='unreviewed';},
  ]){
    const f=await fixture(t);mutate(f);f.commitReceipt();await assert.rejects(f.run(),/journal_binding/);
    assert.deepEqual(reads(f),[root+'/complete.json']);await absent(f.outputDirectory);
  }
});

test('part traversal, another generation, reordered indices and undeclared encodings cannot read outside the selected capture',async t=>{
  for(const mutate of [
    p=>{p.key=p.key.replace('/generation/','/source/');},p=>{p.key=p.key.replace('/47999990001/','/47999990002/');},
    p=>{p.key=p.key.replace('/0-','/1-');},p=>{p.key=root+'/files/../complete.json';},
    p=>{p.encoding='br';},p=>{p.bytes=0;},p=>{p.bytes=PART+1;},p=>{p.rawBytes--;},
    p=>{p.rawSha256='x';},p=>{p.sha256='x';},p=>{p.extra=true;},
  ]){
    const f=await fixture(t);mutate(f.file.parts[0]);f.commitReceipt();await assert.rejects(f.run(),/part_binding/);
    assert.deepEqual(reads(f),[root+'/complete.json']);await absent(f.outputDirectory);
  }
});

test('missing, truncated or corrupt stored segments remove the owned partial directory and never return evidence',async t=>{
  for(const mode of ['missing','truncated','corrupt']){
    const f=await fixture(t),part=f.file.parts[0],stored=f.objects.get(part.key);
    if(mode==='missing')f.objects.delete(part.key);
    if(mode==='truncated')f.objects.set(part.key,stored.subarray(0,stored.length-1));
    if(mode==='corrupt'){const changed=Buffer.from(stored);changed[0]^=1;f.objects.set(part.key,changed);}
    await assert.rejects(f.run(),/part_checksum/);await absent(f.outputDirectory);
    assert.deepEqual(reads(f),[root+'/complete.json',part.key]);
  }
});

test('a checksum-correct compressed object must still decode to the exact bounded raw segment',async t=>{
  for(const mode of ['wrong-raw-hash','wrong-raw-length','invalid-gzip','gzip-overflow']){
    const raw=mode==='gzip-overflow'?Buffer.alloc(PART,0x61):rawFixture;
    const f=await fixture(t,{rawParts:[raw],encodings:['gzip']}),part=f.file.parts[0];
    if(mode==='wrong-raw-hash')part.rawSha256='1'.repeat(64);
    if(mode==='wrong-raw-length'||mode==='invalid-gzip'||mode==='gzip-overflow'){
      const stored=mode==='invalid-gzip'?Buffer.from('not a gzip object'):gzipSync(mode==='gzip-overflow'?Buffer.alloc(PART+1,0x61):Buffer.concat([raw,Buffer.from('extra')]));
      part.bytes=stored.length;part.sha256=hash(stored);part.key=root+'/files/GALLERY_SOURCE.ndjson/0-'+part.sha256;
      f.objects.set(part.key,stored);f.capture.storedBytes=stored.length;
    }
    f.commitReceipt();await assert.rejects(f.run());await absent(f.outputDirectory);
  }
});

test('the aggregate stored length and complete raw journal digest are checked after all individual segments',async t=>{
  for(const mode of ['stored-total','raw-total-hash']){
    const f=await fixture(t);
    if(mode==='stored-total')f.capture.storedBytes++;
    else{f.capture.rawJournalSha256='f'.repeat(64);f.file.sha256=f.capture.rawJournalSha256;f.commitReceipt();}
    await assert.rejects(f.run(),/journal_checksum/);await absent(f.outputDirectory);
  }
});

test('authority loss after a part read prevents writing and removes the owned destination',async t=>{
  const f=await fixture(t);let calls=0;
  await assert.rejects(f.run({assertAuthority:async()=>++calls<3}),/authority/);
  assert.equal(calls,3);assert.deepEqual(reads(f),[root+'/complete.json',f.file.parts[0].key]);await absent(f.outputDirectory);
});

test('authority loss before a later segment prevents further storage reads and clears earlier bytes',async t=>{
  const f=await fixture(t,{rawParts:[Buffer.alloc(PART,0x61),Buffer.from('last')],encodings:['gzip','identity']});let calls=0;
  await assert.rejects(f.run({assertAuthority:async()=>++calls<4}),/authority/);
  assert.equal(calls,4);assert.deepEqual(reads(f),[root+'/complete.json',f.file.parts[0].key]);await absent(f.outputDirectory);
});

test('the last authority check is required after local readback before any proof is returned',async t=>{
  const f=await fixture(t);let calls=0;
  await assert.rejects(f.run({assertAuthority:async()=>++calls<4}),/authority/);
  assert.equal(calls,4);await absent(f.outputDirectory);
});

test('local modification between streaming and final readback cannot return a verified source file',async t=>{
  for(const mode of ['append','hardlink']){
    const f=await fixture(t),filename=path.join(f.outputDirectory,'GALLERY_SOURCE.ndjson');
    await assert.rejects(f.run({onProgress:async()=>{
      if(mode==='append')await fs.appendFile(filename,'changed');
      else await fs.link(filename,path.join(f.temporary,'second-link'));
    }}),/journal_file|journal_readback/);
    await absent(f.outputDirectory);
  }
});

test('an existing directory or symlink destination remains untouched when restoration refuses it',async t=>{
  for(const mode of ['directory','symlink']){
    const f=await fixture(t),existing=path.join(f.temporary,'existing');await fs.mkdir(existing);
    await fs.writeFile(path.join(existing,'sentinel'),'preserved');
    if(mode==='directory'){f.args.outputDirectory=existing;}
    else await fs.symlink(existing,f.outputDirectory);
    await assert.rejects(f.run(),error=>error.code==='EEXIST');
    assert.equal(await fs.readFile(path.join(existing,'sentinel'),'utf8'),'preserved');
    if(mode==='symlink')assert.equal((await fs.lstat(f.outputDirectory)).isSymbolicLink(),true);
  }
});

test('a symlink in the destination ancestry cannot create a verified path outside the intended directory',async t=>{
  const f=await fixture(t),real=path.join(f.temporary,'real'),link=path.join(f.temporary,'link');
  await fs.mkdir(real);await fs.writeFile(path.join(real,'sentinel'),'preserved');await fs.symlink(real,link);
  await assert.rejects(f.run({outputDirectory:path.join(link,'capture')}),/directory/);
  await absent(path.join(real,'capture'));assert.equal(await fs.readFile(path.join(real,'sentinel'),'utf8'),'preserved');
});
