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
  georgiaSavedGalleryAccessRefusal} from '../scripts/catalog-next/georgia-presentation-capture.mjs';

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

test('photo-only capture accounts for every saved identity across batches and preserves every parsed photo without FX',async t=>{
  const {args,objects,requests,events}=await setup(t),before=JSON.stringify(args.offers);
  const result=await captureGeorgiaGallerySources(args);
  assert.equal(result.census,9);assert.equal(result.sourceRequests,9);assert.equal(new Set(requests).size,9);
  assert.equal(result.historicalFxRequests,0);assert.equal(result.historicalFx,null);
  assert.equal(result.progress.completed,9);assert.equal(JSON.stringify(args.offers),before);
  assert.ok(events.includes('write'));assert.ok(events.includes('read'));
  const rows=[];for await(const row of verifiedGeorgiaGalleryRecords(result.gallerySourceFile))rows.push(row);
  assert.deepEqual(rows.map(row=>row.offerId),args.offers.map(row=>row.id));
  assert.ok(rows.every(row=>row.gallery.galleryComplete&&row.gallery.images.length===18&&row.errorCode===null));
  const journal=await fs.readFile(result.gallerySourceFile.filename);
  const restored=Buffer.concat(result.gallerySourceFile.parts.map(part=>{
    const value=objects.get(part.key);assert.equal(hash(value),part.sha256);
    return part.encoding==='gzip'?gunzipSync(value):value;
  }));
  assert.ok(restored.equals(journal));assert.equal(hash(journal),result.gallerySourceFile.sha256);
  await assert.rejects(async()=>{
    for await(const row of verifiedGeorgiaGalleryRecords({...result.gallerySourceFile}))assert.fail('forged journal');
  },/journal_authority/);
});

test('an access refusal stops the current batch, retains evidence and never claims a complete or price-authorized census',async t=>{
  const {args,requests,objects}=await setup(t),original=args.request;
  args.request=async(url,options)=>{
    if(url===args.offers[1].operational.sourceUrl){requests.push(url);return response('<title>Just a moment</title>',url,403);}
    return original(url,options);
  };
  let failure;try{await captureGeorgiaGallerySources(args);assert.fail('refusal');}catch(error){failure=error;}
  assert.match(failure.message,/http_status/);assert.equal(requests.length,4);assert.ok(objects.size>0);
  const result=georgiaGalleryCaptureFailure(failure);
  assert.equal(result.completed,false);assert.equal(result.census,9);assert.equal(result.attemptedRows,4);
  assert.equal(result.unattemptedRows,5);assert.equal(result.refusedRows,1);assert.equal(result.sourceRequests,4);
  assert.equal(result.historicalFxRequests,0);assert.equal(georgiaSavedGalleryAccessRefusal(failure),null);
  assert.equal(georgiaGalleryCaptureFailure(Error(failure.message)),null);assert.ok(Object.isFrozen(result));
  await assert.rejects(async()=>{for await(const row of verifiedGeorgiaGalleryRecords(result.gallerySourceFile))void row;},/record/);
});

test('a successful HTTP challenge is stopped before requesting subsequent batches',async t=>{
  const {args,requests}=await setup(t),original=args.request;
  args.request=async(url,options)=>{
    if(url===args.offers[0].operational.sourceUrl){requests.push(url);return response('<title>Just a moment</title>',url);}
    return original(url,options);
  };
  let failure;try{await captureGeorgiaGallerySources(args);assert.fail('challenge');}catch(error){failure=error;}
  assert.equal(requests.length,4);assert.equal(georgiaGalleryCaptureFailure(failure).completed,false);
  assert.equal(georgiaGalleryCaptureFailure(failure).progress.completed,3);
  assert.equal(georgiaSavedGalleryAccessRefusal(failure),null);
});

test('failed private readback and authority loss cannot produce successful gallery evidence',async t=>{
  await t.test('readback',async t=>{
    const {args}=await setup(t,1);args.storage.getBinary=async()=>({data:Buffer.from('changed')});
    let failure;try{await captureGeorgiaGallerySources(args);assert.fail('readback');}catch(error){failure=error;}
    assert.equal(georgiaGalleryCaptureFailure(failure),null);assert.equal(georgiaSavedGalleryAccessRefusal(failure),null);
  });
  await t.test('authority',async t=>{
    const {args,requests}=await setup(t,1);args.assertAuthority=async()=>{throw Error('accepted_changed');};
    await assert.rejects(captureGeorgiaGallerySources(args),/accepted_changed/);assert.equal(requests.length,0);
  });
});

test('a refusal in the same batch stops an already waiting exact-queue request before any retry',async t=>{
  // The source queue body is private. An isolated bundle substitutes only its
  // digest for an explicit fixture; the production file and policy stay exact.
  const filename=path.resolve('scripts/catalog-next/georgia-presentation-capture.mjs');
  const original=await fs.readFile(filename,'utf8');
  const actual='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4';
  const queue=Buffer.from('EXPLICIT OFFLINE GALLERY QUEUE FIXTURE'.padEnd(189,'.'));
  assert.equal(original.split(actual).length,2);assert.notEqual(hash(queue),actual);
  let replacements=0;
  const bundled=await build({entryPoints:[filename],bundle:true,platform:'node',format:'esm',target:'node24',write:false,
    logLevel:'silent',plugins:[{name:'offline-queue-body-digest-only',setup(builder){
      builder.onLoad({filter:/georgia-presentation-capture\.mjs$/},args=>{
        assert.equal(args.path,filename);replacements++;
        return {contents:original.replace(actual,hash(queue)),loader:'js',resolveDir:path.dirname(filename)};
      });
    }}]});
  assert.equal(replacements,1);assert.equal(await fs.readFile(filename,'utf8'),original);
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-gallery-queue-fixture-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const bundle=path.join(directory,'capture.mjs');await fs.writeFile(bundle,bundled.outputFiles[0].contents);
  const runtime=await import(pathToFileURL(bundle).href);
  for(const status of [403,429,200])await t.test(String(status),async t=>{
    const {args,requests}=await setup(t),originalRequest=args.request;
    let unblock;const queued=new Promise(resolve=>{unblock=resolve;});
    args.request=async(url,options)=>{
      if(url===args.offers[0].operational.sourceUrl){requests.push(url);return response(queue,url,503);}
      if(url===args.offers[1].operational.sourceUrl){requests.push(url);await queued;return response('<title>Just a moment</title>',url,status);}
      return originalRequest(url,options);
    };
    args.onProgress=async value=>{if(value.phase==='georgia_gallery_queue_wait')unblock();};
    args.sleep=async()=>new Promise(resolve=>setTimeout(resolve,5));
    let failure;try{await runtime.captureGeorgiaGallerySources(args);assert.fail('denial');}catch(error){failure=error;}
    assert.equal(requests.length,4);assert.equal(new Set(requests).size,4);
    const result=runtime.georgiaGalleryCaptureFailure(failure);
    assert.equal(result.sourceRequests,4);assert.equal(result.unattemptedRows,5);assert.equal(result.completed,false);
    const journal=(await fs.readFile(result.gallerySourceFile.filename,'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(journal[0].httpStatus,503);assert.equal(journal[0].attempts,undefined);
  });
});
