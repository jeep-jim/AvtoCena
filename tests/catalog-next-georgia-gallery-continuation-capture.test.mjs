import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {captureGeorgiaGallerySources,verifiedGeorgiaGalleryRecords,georgiaGalleryCaptureFailure,
  georgiaSavedGalleryAccessRefusal,GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY} from '../scripts/catalog-next/georgia-presentation-capture.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const fixture=await fs.readFile(new URL('./fixtures/catalog-next/autopapa-gallery-900410.html',import.meta.url),'utf8');
function response(body,url,status=200){
  const value=new Response(body,{status,headers:{'content-type':'text/html; charset=utf-8'}});
  Object.defineProperty(value,'url',{value:url});return value;
}
async function setup(t,count=9){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-gallery-only-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const offers=Array.from({length:count},(_,i)=>{
    const sourceOfferId=String(900410+i);
    return {id:hash('autopapa_georgia_open:'+sourceOfferId).slice(0,24),sourceId:'autopapa_georgia_open',sourceOfferId,
      operational:{sourceUrl:'https://autopapa.ge/en/usd/chevrolet/trailblazer/'+sourceOfferId}};
  });
  const targets=new Map(offers.map(value=>[value.operational.sourceUrl,value]));
  const objects=new Map(),requests=[],events=[];
  const storage={root:'catalog/market-rebuild/v1/georgia/runs/88/1/generation',
    getBinary:async key=>{events.push('read');if(!objects.has(key))throw Error('parser_private_read_missing');return {data:Buffer.from(objects.get(key))};},
    putBinary:async(key,bytes,type,condition)=>{
      assert.equal(condition.ifNoneMatch,'*');assert.equal(type,'application/octet-stream');assert.equal(objects.has(key),false);
      assert.match(key,/\/files\/GALLERY_SOURCE\.ndjson\//);objects.set(key,Buffer.from(bytes));events.push('write');
    }};
  const args={directory,offers,storage,assertAuthority:async()=>events.push('guard'),
    now:()=> '2026-12-08T02:30:00.000Z',request:async(url,options)=>{
      assert.ok(targets.has(url),'only the bound saved identities can be requested');
      assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');
      assert.equal(options.body,undefined);requests.push(url);
      return response(fixture.replaceAll('900410',targets.get(url).sourceOfferId),url);
    }};
  return {args,targets,objects,requests,events};
}


const policy=GEORGIA_GALLERY_PHOTO_OUTCOME_POLICY;
const ownPrefix=async(args,{failedTransport=false}={})=>{
  const request=args.request;
  args.request=async(url,options)=>{
    if(url===args.offers[1].operational.sourceUrl){
      if(failedTransport)throw Error('georgia_gallery_capture_ssh_cancelled');
      return response('moved',url,302);
    }
    return request(url,options);
  };
  let failure;
  try{await captureGeorgiaGallerySources({...args,...(failedTransport?{outcomePolicy:policy,transportIsOperational:()=>true}:{})});}
  catch(error){failure=error;}
  const proof=georgiaGalleryCaptureFailure(failure);assert.equal(proof.attemptedRows,4);
  const file=proof.gallerySourceFile,receipt={sourceRequests:proof.sourceRequests,coverage:{attemptedRows:4}};
  return {gallerySourceFile:file,prefixRecords:4,inheritedSourceRequests:proof.sourceRequests,
    originCapture:{version:1,kind:'georgia-gallery-capture-origin-v1',receipt,receiptSha256:hash(JSON.stringify(receipt)),
      prefixRawBytes:file.bytes,prefixRawSha256:file.sha256,prefixRecords:4}};
};
const typedRows=async file=>{const rows=[];for await(const row of verifiedGeorgiaGalleryRecords(file,{outcomePolicy:policy}))rows.push(row);return rows;};
const dispatch=request=>async requests=>requests.map(({url,options})=>request(url,options));

test('best-effort explicitly records all unknown HTTP outcomes without following them or calling them unavailable',async t=>{
  const statuses=[200,204,301,302,303,304,307,308,400,402,405,409,418,500,502,503,504,404,410],f=await setup(t,statuses.length),seen=[];
  const request=async(url,options)=>{seen.push(url);assert.equal(options.redirect,'error');const status=statuses[f.args.offers.findIndex(row=>row.operational.sourceUrl===url)],
    body=Buffer.from(status===200?fixture.replaceAll('900410',url.split('/').at(-1)):'unknown HTTP result');
    return {url,status,redirected:false,headers:new Headers({'content-type':'text/html'}),body:(async function*(){yield body;})()};};
  const result=await captureGeorgiaGallerySources({...f.args,outcomePolicy:policy,requestBatch:dispatch(request),transportIsOperational:()=>true});
  assert.equal(result.census,statuses.length);assert.equal(result.sourceRequests,statuses.length);assert.equal(seen.length,statuses.length);
  assert.equal(result.progress.completed,statuses.length);assert.equal(result.progress.http200,1);assert.equal(result.progress.unavailable,2);
  assert.equal(result.progress.httpUnverified,statuses.length-3);assert.equal(result.historicalFxRequests,0);
  const rows=await typedRows(result.gallerySourceFile);assert.deepEqual(rows.map(row=>row.httpStatus),statuses);
  assert.equal(rows.filter(row=>row.gallery).length,1);assert.equal(rows.filter(row=>row.errorCode==='gallery_source_unavailable').length,2);
  assert.equal(rows.filter(row=>row.errorCode==='gallery_http_unverified').length,statuses.length-3);
  await assert.rejects(async()=>{for await(const row of verifiedGeorgiaGalleryRecords(result.gallerySourceFile))void row;},/journal_policy/);
});

test('a sealed failed prefix is copied byte for byte with old dates and only its remaining identities cause GETs',async t=>{
  const prior=await setup(t),prefix=await ownPrefix(prior.args),old=await fs.readFile(prefix.gallerySourceFile.filename),fresh=await setup(t);
  const result=await captureGeorgiaGallerySources({...fresh.args,outcomePolicy:policy,inheritedPrefix:prefix,
    now:()=> '2026-12-08T04:30:00.000Z',requestBatch:dispatch(fresh.args.request),transportIsOperational:()=>true});
  assert.deepEqual(fresh.requests,fresh.args.offers.slice(4).map(row=>row.operational.sourceUrl));
  assert.equal(result.sourceRequests,5);assert.equal(result.inheritedSourceRequests,4);assert.equal(result.totalSourceRequests,9);
  assert.equal(result.prefixRecords,4);assert.equal(result.progress.completed,9);assert.equal(result.progress.httpUnverified,1);
  const raw=await fs.readFile(result.gallerySourceFile.filename);assert.ok(raw.subarray(0,old.length).equals(old));
  const rows=await typedRows(result.gallerySourceFile);assert.equal(rows.length,9);
  assert.ok(rows.slice(0,4).every(row=>row.observedAt==='2026-12-08T02:30:00.000Z'));
  assert.ok(rows.slice(4).every(row=>row.observedAt==='2026-12-08T04:30:00.000Z'));
  assert.equal(rows.filter(row=>row.gallery).length,8);
});

test('an inherited unrecoverable transport observation remains unknown while its fresh suffix is actually fetched',async t=>{
  const prior=await setup(t),prefix=await ownPrefix(prior.args,{failedTransport:true}),fresh=await setup(t),old=await fs.readFile(prefix.gallerySourceFile.filename);
  const result=await captureGeorgiaGallerySources({...fresh.args,outcomePolicy:policy,inheritedPrefix:prefix,
    requestBatch:dispatch(fresh.args.request),transportIsOperational:()=>true});
  assert.equal(result.sourceRequests,5);assert.equal(result.progress.completed,9);assert.equal(result.progress.transportFailed,1);
  assert.ok((await fs.readFile(result.gallerySourceFile.filename)).subarray(0,old.length).equals(old));
  const rows=await typedRows(result.gallerySourceFile),failed=rows.find(row=>row.errorCode==='gallery_transport_failed');
  assert.equal(failed.transportErrorCode,'unrecoverable_transport');assert.equal(failed.gallery,null);
});

test('refusal or a successful-HTTP challenge still stops a typed capture after its settled four-request batch',async t=>{
  for(const status of [401,403,429,200])await t.test(String(status),async t=>{
    const f=await setup(t),request=async(url,options)=>{
      if(url===f.args.offers[1].operational.sourceUrl){f.requests.push(url);return response(status===200?'<title>Just a moment</title>':'denied',url,status);}
      return f.args.request(url,options);
    };
    let failure;try{await captureGeorgiaGallerySources({...f.args,outcomePolicy:policy,requestBatch:dispatch(request),transportIsOperational:()=>true});}
    catch(error){failure=error;}
    const proof=georgiaGalleryCaptureFailure(failure);assert.equal(proof.sourceRequests,4);assert.equal(proof.attemptedRows,4);
    assert.equal(proof.unattemptedRows,5);assert.equal(f.requests.length,4);assert.equal(proof.completed,false);
  });
});

test('only a live-pool remote request error can be a fresh unknown row; SSH death never generates later synthetic attempts',async t=>{
  for(const mode of ['remote','ssh','body'])await t.test(mode,async t=>{
    const f=await setup(t);let alive=true;
    const request=async(url,options)=>{if(url===f.args.offers[1].operational.sourceUrl){f.requests.push(url);
      if(mode==='ssh')alive=false;
      throw Error(mode==='remote'?'georgia_gallery_capture_host_request_failed':mode==='body'?'georgia_gallery_capture_host_response_size':'georgia_gallery_capture_ssh_cancelled');}
      return f.args.request(url,options);};
    const args={...f.args,outcomePolicy:policy,requestBatch:dispatch(request),transportIsOperational:()=>alive};
    if(mode==='remote'){
      const result=await captureGeorgiaGallerySources(args);assert.equal(result.sourceRequests,9);assert.equal(result.progress.transportFailed,1);
      const rows=await typedRows(result.gallerySourceFile);assert.equal(rows.filter(row=>row.gallery).length,8);
      assert.equal(rows.find(row=>row.errorCode==='gallery_transport_failed').transportErrorCode,'georgia_gallery_capture_host_request_failed');
    }else{
      let failure;try{await captureGeorgiaGallerySources(args);}catch(error){failure=error;}
      const proof=georgiaGalleryCaptureFailure(failure);assert.equal(proof.sourceRequests,4);assert.equal(proof.attemptedRows,4);
      assert.equal(proof.progress.transportFailed,1);assert.equal(f.requests.length,4);
      assert.equal((await fs.readFile(proof.gallerySourceFile.filename,'utf8')).trim().split('\n').length,4);
    }
  });
});

test('pool shutdown during the next fresh batch guard preserves prefix with zero fictitious dispatches or rows',async t=>{
  const prior=await setup(t),prefix=await ownPrefix(prior.args),f=await setup(t);let alive=true,batches=0,dispatched=0;
  const requestBatch=async requests=>{
    await Promise.resolve();if(++batches===2)alive=false;
    if(!alive)throw Error('georgia_gallery_host_continuation_native_transport_unavailable');
    return requests.map(({url,options})=>{dispatched++;return f.args.request(url,options);});
  };
  let failure;try{await captureGeorgiaGallerySources({...f.args,outcomePolicy:policy,inheritedPrefix:prefix,requestBatch,
    transportIsOperational:()=>alive});}catch(error){failure=error;}
  const proof=georgiaGalleryCaptureFailure(failure);assert.equal(dispatched,4);assert.equal(proof.sourceRequests,4);
  assert.equal(proof.totalSourceRequests,8);assert.equal(proof.attemptedRows,8);assert.equal(proof.unattemptedRows,1);
  const raw=await fs.readFile(proof.gallerySourceFile.filename,'utf8');assert.equal(raw.trim().split('\n').length,8);
  assert.equal(raw.includes('gallery_transport_failed'),false);
});

test('soft source budget stops before the next dispatch and keeps every inherited raw byte',async t=>{
  const prior=await setup(t),prefix=await ownPrefix(prior.args),f=await setup(t),old=await fs.readFile(prefix.gallerySourceFile.filename);
  let failure;try{await captureGeorgiaGallerySources({...f.args,outcomePolicy:policy,inheritedPrefix:prefix,
    requestBatch:dispatch(f.args.request),transportIsOperational:()=>true,canContinueCapture:()=>false});}catch(error){failure=error;}
  const proof=georgiaGalleryCaptureFailure(failure);assert.equal(proof.sourceRequests,0);assert.equal(proof.totalSourceRequests,4);
  assert.equal(proof.attemptedRows,4);assert.equal(f.requests.length,0);
  assert.ok((await fs.readFile(proof.gallerySourceFile.filename)).equals(old));
});

test('changed prefix hashes, identities, body bytes and symlinks fail before any fresh source request',async t=>{
  for(const mode of ['digest','order','body','symlink'])await t.test(mode,async t=>{
    const prior=await setup(t),prefix=await ownPrefix(prior.args),f=await setup(t);
    if(mode==='digest')prefix.gallerySourceFile={...prefix.gallerySourceFile,sha256:'f'.repeat(64)};
    else if(mode==='symlink'){const name=prefix.gallerySourceFile.filename;await fs.rename(name,name+'.original');await fs.symlink(name+'.original',name);}
    else{
      const rows=(await fs.readFile(prefix.gallerySourceFile.filename,'utf8')).trim().split('\n').map(JSON.parse);
      if(mode==='order')[rows[0],rows[1]]=[rows[1],rows[0]];else rows[0].body.base64=Buffer.from('different body').toString('base64');
      const bytes=Buffer.from(rows.map(row=>JSON.stringify(row)+'\n').join(''));await fs.chmod(prefix.gallerySourceFile.filename,0o600);await fs.writeFile(prefix.gallerySourceFile.filename,bytes);
      prefix.gallerySourceFile={...prefix.gallerySourceFile,bytes:bytes.length,sha256:hash(bytes)};
      prefix.originCapture.prefixRawBytes=bytes.length;prefix.originCapture.prefixRawSha256=hash(bytes);
    }
    await assert.rejects(captureGeorgiaGallerySources({...f.args,outcomePolicy:policy,inheritedPrefix:prefix,
      requestBatch:dispatch(f.args.request),transportIsOperational:()=>true}),/prefix_|record_hash/);
    assert.equal(f.requests.length,0);
  });
});

async function queueModule(t){
  const filename=path.resolve('scripts/catalog-next/georgia-presentation-capture.mjs'),original=await fs.readFile(filename,'utf8'),
    actual='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4',queue=Buffer.from('OFFLINE EXACT QUEUE FIXTURE'.padEnd(189,'.'));
  assert.equal(original.split(actual).length,2);
  const bundled=await build({entryPoints:[filename],bundle:true,platform:'node',format:'esm',target:'node24',write:false,logLevel:'silent',
    plugins:[{name:'only-queue-fixture-hash',setup(builder){builder.onLoad({filter:/georgia-presentation-capture\.mjs$/},()=>
      ({contents:original.replace(actual,hash(queue)),loader:'js',resolveDir:path.dirname(filename)}));}}]});
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'gallery-best-effort-queue-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const out=path.join(directory,'capture.mjs');await fs.writeFile(out,bundled.outputFiles[0].contents);
  return {module:await import(pathToFileURL(out)),queue};
}

test('the exact queue still allows only five attempts; exhausted 503 remains unknown without stopping the other identities',async t=>{
  const f=await setup(t),{module,queue}=await queueModule(t),counts=new Map(),request=async(url,options)=>{
    counts.set(url,(counts.get(url)??0)+1);
    return url===f.args.offers[0].operational.sourceUrl?response(queue,url,503):f.args.request(url,options);
  };
  const result=await module.captureGeorgiaGallerySources({...f.args,outcomePolicy:policy,requestBatch:dispatch(request),transportIsOperational:()=>true,sleep:async()=>{}});
  assert.equal(result.sourceRequests,13);assert.equal(result.progress.completed,9);assert.equal(result.progress.httpUnverified,1);
  assert.equal(counts.get(f.args.offers[0].operational.sourceUrl),5);assert.equal(counts.size,9);
  const rows=[];for await(const row of module.verifiedGeorgiaGalleryRecords(result.gallerySourceFile,{outcomePolicy:policy}))rows.push(row);
  assert.equal(rows[0].httpStatus,503);assert.equal(rows[0].attempts.length,4);assert.equal(rows[0].gallery,null);
});

test('shutdown during the exact-queue retry guard keeps the last real 503 and does not count an unissued retry',async t=>{
  const f=await setup(t),{module,queue}=await queueModule(t);let alive=true,batches=0,dispatched=0;
  const requestBatch=async requests=>{
    await Promise.resolve();if(++batches===2)alive=false;
    if(!alive)throw Error('georgia_gallery_host_continuation_native_transport_unavailable');
    return requests.map(({url,options})=>{dispatched++;return url===f.args.offers[0].operational.sourceUrl?response(queue,url,503):f.args.request(url,options);});
  };
  let failure;try{await module.captureGeorgiaGallerySources({...f.args,outcomePolicy:policy,requestBatch,
    transportIsOperational:()=>alive,sleep:async()=>{}});}catch(error){failure=error;}
  const proof=module.georgiaGalleryCaptureFailure(failure);assert.equal(dispatched,4);assert.equal(proof.sourceRequests,4);
  const records=(await fs.readFile(proof.gallerySourceFile.filename,'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(records.length,4);assert.equal(records[0].httpStatus,503);assert.equal(records[0].attempts,undefined);
  assert.equal(records.some(row=>row.errorCode==='gallery_transport_failed'),false);
});


test('the full 14600-target census inherits exactly 828 durable rows across part boundaries and GETs only the remaining 13772',async t=>{
  const prior=await setup(t,14600),priorByUrl=new Map(prior.args.offers.map((row,index)=>[row.operational.sourceUrl,index]));let oldRequests=0;
  prior.args.request=async url=>{oldRequests++;const index=priorByUrl.get(url);return response(index===825?'moved':('<html>ordinary saved page '+index+'</html>').padEnd(9600,'.'),url,index===825?302:200);};
  let failure;try{await captureGeorgiaGallerySources(prior.args);}catch(error){failure=error;}
  const stopped=georgiaGalleryCaptureFailure(failure);assert.equal(oldRequests,828);assert.equal(stopped.attemptedRows,828);
  const old=await fs.readFile(stopped.gallerySourceFile.filename);assert.ok(old.length>8*1024**2);assert.ok(stopped.gallerySourceFile.parts.length>1);
  const receipt={sourceRequests:828,coverage:{attemptedRows:828}},prefix={gallerySourceFile:stopped.gallerySourceFile,prefixRecords:828,inheritedSourceRequests:828,
    originCapture:{version:1,kind:'georgia-gallery-capture-origin-v1',receipt,receiptSha256:hash(JSON.stringify(receipt)),
      prefixRecords:828,prefixRawBytes:old.length,prefixRawSha256:hash(old)}};
  const fresh=await setup(t,14600),remaining=new Set(fresh.args.offers.slice(828).map(row=>row.operational.sourceUrl));let newRequests=0;
  const request=async url=>{assert.ok(remaining.delete(url),'each remaining target is fetched once');newRequests++;return response('<html>ordinary observed page</html>',url);};
  const result=await captureGeorgiaGallerySources({...fresh.args,outcomePolicy:policy,inheritedPrefix:prefix,
    requestBatch:dispatch(request),transportIsOperational:()=>true,now:()=> '2026-12-08T04:30:00.000Z'});
  assert.equal(newRequests,13772);assert.equal(remaining.size,0);assert.equal(result.sourceRequests,13772);
  assert.equal(result.inheritedSourceRequests,828);assert.equal(result.totalSourceRequests,14600);assert.equal(result.progress.completed,14600);
  const raw=await fs.readFile(result.gallerySourceFile.filename);assert.ok(raw.subarray(0,old.length).equals(old));
  assert.equal(raw.toString().trim().split('\n').length,14600);assert.ok(result.gallerySourceFile.parts.length>1);
  const restored=Buffer.concat(result.gallerySourceFile.parts.map(part=>part.encoding==='gzip'?gunzipSync(fresh.objects.get(part.key)):fresh.objects.get(part.key)));
  assert.ok(restored.equals(raw));assert.equal(hash(restored),result.gallerySourceFile.sha256);
});
