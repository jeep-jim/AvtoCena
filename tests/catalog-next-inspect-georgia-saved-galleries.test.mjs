import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {SAVED_GALLERY_PINS,MARKER,OPERATION,WORKFLOW,MAX_GETS,createGeorgiaSavedGalleryReader,
  readGeorgiaSavedGalleryCensus,projectGeorgiaSavedGalleryCensus,projectSavedGalleryHttp200,
  verifyGeorgiaSavedGalleryInvocation,georgiaSavedGalleryMain} from '../scripts/catalog-next/inspect-georgia-saved-galleries.mjs';
import {captureGeorgiaRetainedMyAuto} from '../scripts/catalog-next/georgia-retained-provider.mjs';
import {assembleGeorgiaProviderPreservingSource} from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {preservingMemory} from './helpers/georgia-preserving-source-fixture.mjs';

const AUTO='autopapa_georgia_open',MY='myauto_georgia_list',CANARY='PRIVATE_GALLERY_CENSUS_CANARY';
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const json=value=>Buffer.from(JSON.stringify(value)),canonical=value=>Buffer.from(JSON.stringify(value)+'\n');
const PHYSICAL='/avtocena-staging-8120751/migration-staging/full-20261011/',PART=8*1024**2;
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'offline-access',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:CANARY};
const acl=owner=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const clock=()=>Date.parse('2026-12-07T02:40:00.000Z');
const photo=n=>'https://autopapa.ge/system/car/photos/008/111/'+String(n).padStart(3,'0')+'/original.jpg';
function offer(id,{old=false}={}){return {id:hash(AUTO+':'+id).slice(0,24),sourceId:AUTO,sourceOfferId:id,market:'georgia',offerType:'fixed',
  updatedAt:old?SAVED_GALLERY_PINS.baseline.snapshotUpdatedAt:SAVED_GALLERY_PINS.parent.sourceObservedAt,
  images:[{url:photo(1)},...(old?[{url:photo(2)},{url:photo(3)}]:[]),{url:'https://autopapa.ge/system/flags/2.jpg'}],
  operational:{sourceUrl:'https://autopapa.ge/en/usd/fixture/model/'+id},privateNotes:CANARY};}

// Synthetic saved bytes only. The baseline capture, immutable assembly, closed
// schema, signed REG adapter and selected-file restorer are the real modules.
// Fresh-provider transport is deliberately a fixture: this inspector must
// never open the 3,164-object listing archive or claim a new source capture.
async function fixture(){
  const pins=structuredClone(SAVED_GALLERY_PINS),ids=[...pins.targets,...Array.from({length:14600-pins.targets.length},(_,i)=>String(2000000+i))];
  const currentRows=ids.map(id=>offer(id));
  const legacyRows=[...ids.slice(0,1000),...Array.from({length:123},(_,i)=>String(3000000+i))].map(id=>offer(id,{old:true}));
  legacyRows[2].operational.sourceUrl=legacyRows[2].operational.sourceUrl.replace('/model/','/different-model/');
  const old=pins.baseline.snapshotUpdatedAt,original=new Map([
    ['catalog/internal/manifest.json',json({updatedAt:old,sources:{}})],
    ['catalog/manifest.json',json({version:2,generationId:'gen_old_saved',updatedAt:old,
      markets:{georgia:{count:1123,chunks:['chunk-0001','chunk-0002','chunk-0003'],updatedAt:old}}})],
    ...[0,1,2].map(i=>['catalog/generations/gen_old_saved/offers/georgia/chunk-000'+(i+1)+'.json',json(legacyRows.slice(i*400,(i+1)*400))]),
  ]);
  const captured=await captureGeorgiaRetainedMyAuto({now:()=>pins.baseline.verifiedAt,storage:{
    assertPrivateBucket:async()=>({verified:true}),read:async key=>original.has(key)?{bytes:original.get(key),etag:'"'+hash(original.get(key))+'"'}:null}});
  pins.baseline.publicManifestSha256=captured.summary.publishedManifestSha256;pins.baseline.inventorySha256=captured.summary.objectInventorySha256;
  const providerOwner={runId:'47616667691',attempt:'1',revision:'42fe569da49a0bee45ace9f80d66a1d5aeb47c30'};
  const providerRoot='catalog/market-rebuild/v1/georgia/runs/47616667691/1/source/providers/'+AUTO+'/';
  const provider=preservingMemory(providerRoot);
  for(const name of ['invocation.json','collection.json','raw/autopapa-list/1.bin','response-receipts/autopapa-list/1.json'])provider.objects.set(providerRoot+name,Buffer.from('synthetic-provider-'+name));
  const reference={sourceId:AUTO,identity:providerOwner,sourceRoot:providerRoot,collectionSha256:hash(provider.objects.get(providerRoot+'collection.json'))};
  const proof={version:1,kind:'autopapa-observed-next-chain-proof-v2',scopeSha256:'1'.repeat(64),pageCount:1,requestCount:1,
    rawRows:14600,uniqueSourceIds:14600,duplicateRows:0,firstPage:1,terminalPage:1,terminalReceiptSha256:'2'.repeat(64),
    highestAdvertisedPage:1,terminalReachedAllAdvertisedPages:true,fixedRequestScope:true,continuousObservedNext:true,
    terminalPagerProven:true,allCanonicalRowsAccountedFor:true,canonicalSelection:'latest_source_observation',upstreamAtomicSnapshot:false};
  const openProvider=async({storage})=>{
    for(const key of provider.objects.keys())await storage.read(key);
    return {market:'georgia',identity:providerOwner,sourceRoot:providerRoot,collection:{sha256:reference.collectionSha256},
      captureComplete:true,marketCoverageComplete:false,sourceCount:14600,canonicalSourceIds:ids,
      sourceStartedAt:pins.parent.sourceObservedAt,sourceObservedAt:pins.parent.sourceObservedAt,sourceFinishedAt:pins.parent.sourceObservedAt,
      providers:[{sourceId:AUTO,status:'captured_complete',sourceCount:14600,pageCount:1,rawRows:14600,paginationProof:proof},
        {sourceId:MY,status:'not_collected'}],pages:(async function*(){})()};
  };
  const memory=preservingMemory(pins.baseline.root);
  const source=await assembleGeorgiaProviderPreservingSource({identity:pins.baseline.identity,storage:memory,
    autoPapaReference:reference,openProviderStorage:async()=>provider,openProvider,retainedCapture:captured,
    assertAuthority:async()=>true,now:()=>pins.baseline.verifiedAt});
  pins.baseline.collectionSha256=source.collection.sha256;
  const snapshot={version:1,sourceCount:14600,updatedAt:pins.parent.sourceObservedAt,items:currentRows};
  const normalized=json({version:1,kind:'georgia-normalized-source-v1',market:'georgia',sourceCollectionSha:source.collection.sha256,
    sourceSnapshotSha256:digest(snapshot),snapshot});
  const fileBuffers=new Map([['SOURCE.json',json(source)],['NORMALIZED.json',normalized]]);
  const filePin=name=>({name,bytes:fileBuffers.get(name).length,sha256:hash(fileBuffers.get(name))});
  const manifest={version:1,kind:'georgia-local-generation-v1',generationId:pins.parent.generationId,source,
    sourceObservedAt:pins.parent.sourceObservedAt,pricingAsOf:pins.parent.pricingAsOf,pricingRuntimeSha:pins.parent.runtimeSha,
    sourceSnapshotSha256:digest(snapshot),sourceRows:14600,rows:14600,files:{source:filePin('SOURCE.json'),normalized:filePin('NORMALIZED.json')}};
  fileBuffers.set('GENERATION.json',json(manifest));pins.parent.manifestSha256=hash(fileBuffers.get('GENERATION.json'));
  for(const name of ['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','PRICING_CONTEXT.tar.gz',
    'RECONCILIATION.json','RUNTIME_CONTEXT.json','details.sqlite','query.sqlite'])fileBuffers.set(name,Buffer.from(CANARY+'-unselected-'+name));
  const objects=new Map(memory.objects),files=[];
  for(const [name,raw]of fileBuffers){const parts=[];
    for(let offset=0;offset<raw.length;offset+=PART){const piece=raw.subarray(offset,offset+PART),bytes=gzipSync(piece);
      const pin={key:pins.parent.root+'/files/'+name+'/'+parts.length+'-'+hash(bytes),bytes:bytes.length,sha256:hash(bytes),
        encoding:'gzip',rawBytes:piece.length,rawSha256:hash(piece)};parts.push(pin);objects.set(pin.key,bytes);}
    files.push({name,bytes:raw.length,sha256:hash(raw),parts});
  }
  const receipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner:pins.parent.owner,root:pins.parent.root,
    binding:{market:'georgia',generationId:pins.parent.generationId,runtimeSha:pins.parent.runtimeSha,
      sourceDescriptorSha256:hash(fileBuffers.get('SOURCE.json')),generationManifestSha256:pins.parent.manifestSha256},
    files,totalBytes:files.reduce((n,f)=>n+f.bytes,0),storedBytes:files.flatMap(f=>f.parts).reduce((n,p)=>n+p.bytes,0),
    published:false,liveCatalogWrites:0,deletions:0};
  const receiptBytes=json(receipt);pins.parent.receiptSha256=hash(receiptBytes);
  pins.parent.totalBytes=receipt.totalBytes;pins.parent.storedBytes=receipt.storedBytes;objects.set(pins.parent.root+'/complete.json',receiptBytes);
  const html=await fs.readFile(new URL('./fixtures/catalog-next/autopapa-gallery-900410.html',import.meta.url),'utf8');
  const rows=['951653','951659','951664','900410'].map((id,i)=>{const body=Buffer.from(i===3?html+'<script src="/cdn-cgi/challenge-platform/normal-page.js"></script>':'<title>Just a moment</title>'+CANARY);
    const sourceUrl=i===3?'https://autopapa.ge/en/usd/chevrolet/trailblazer/900410':'https://autopapa.ge/en/usd/fixture/model/'+id;
    return {version:1,sourceOfferId:id,offerId:hash(AUTO+':'+id).slice(0,24),sourceUrl,observedAt:'2026-12-07T02:00:10.000Z',responseUrl:sourceUrl,
      httpStatus:i===3?200:403,contentType:'text/html',body:{bytes:body.length,sha256:hash(body),base64:body.toString('base64')}};});
  const raw=Buffer.from(rows.map(row=>JSON.stringify(row)+'\n').join('')),packed=gzipSync(raw);
  pins.failed={key:'catalog/market-rebuild/v1/georgia/runs/47732495393/1/generation/files/GALLERY_SOURCE.ndjson/0-'+hash(packed),
    bytes:packed.length,sha256:hash(packed),rawBytes:raw.length,rawSha256:hash(raw)};objects.set(pins.failed.key,packed);
  return {pins,objects,source,receipt,manifest,snapshot,fileBuffers,legacyRows,currentRows,rows};
}
let shared;
async function setup(options={}){
  shared??=await fixture();const f={...shared,pins:structuredClone(shared.pins),objects:new Map(shared.objects),calls:[],bodyCounts:new Map()};
  options.change?.(f);
  const fetcher=async(url,init)=>{const u=new URL(url),key=u.pathname.startsWith(PHYSICAL)?u.pathname.slice(PHYSICAL.length):null;
    assert.equal(u.origin,'https://s3.regru.cloud');assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
    assert.match(init.headers.authorization,/^AWS4-HMAC-SHA256 /);f.calls.push({key,query:[...u.searchParams]});
    if(options.transportError)throw Object.assign(Error(CANARY),{cause:{code:'ECONNRESET'}});
    if(u.searchParams.has('acl'))return new Response(acl(options.foreignAcl&&key!==null?'foreign':'owner'));
    if(u.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    assert.ok(key,'no list capability');const count=(f.bodyCounts.get(key)??0)+1;f.bodyCounts.set(key,count);
    let bytes=f.objects.get(key);
    if(options.missing===key)bytes=undefined;
    if(options.changeOnSecond===key&&count===2)bytes=Buffer.concat([bytes.subarray(0,-1),Buffer.from('!')]);
    return new Response(bytes??'missing',{status:bytes?200:404,headers:{etag:'"fixture-etag"'}});
  };
  f.reader=createGeorgiaSavedGalleryReader({environment,fetcher,clock,pins:f.pins});return f;
}

test('exact native owners, original receipt pins and target list are frozen',()=>{
  assert.equal(SAVED_GALLERY_PINS.baseline.collectionSha256,'529c79fba5114414338da3631f606d58eeda453a450761ed081592bc35e2250a');
  assert.equal(SAVED_GALLERY_PINS.parent.receiptSha256,'561ee6a488706efca86094eb43beaaa540d90d3829a82d89611a0d49f50dbc0c');
  assert.equal(SAVED_GALLERY_PINS.parent.totalBytes,313429967);assert.equal(SAVED_GALLERY_PINS.parent.storedBytes,77351704);
  assert.deepEqual(SAVED_GALLERY_PINS.targets,['951653','951659','951664','951645','900410','913483']);
  assert.equal(Object.isFrozen(SAVED_GALLERY_PINS.parent.owner),true);
});

test('real saved baseline replay and selected private restore census all1123 vs14600 without provider or other files',async()=>{
  const f=await setup(),result=await readGeorgiaSavedGalleryCensus({reader:f.reader,clock});
  assert.equal(result.completed,true,JSON.stringify(result.failure));assert.equal(result.census.legacy.rows,1123);
  assert.equal(result.census.currentNormalized.rows,14600);assert.equal(result.census.overlap.nativeIdentityRows,1000);
  assert.equal(result.census.overlap.sourceUrlIdentityRows,999);assert.equal(result.census.overlap.oldOnlyRows,123);
  assert.equal(result.census.overlap.currentOnlyRows,13600);
  assert.deepEqual(result.census.legacy.carImageCountDistribution,{'3':1123});
  assert.deepEqual(result.census.currentNormalized.carImageCountDistribution,{'1':14600});
  assert.equal(result.census.legacy.decorativeImageEntries,1123);assert.equal(result.census.currentNormalized.decorativeImageEntries,14600);
  assert.equal(result.census.targets.find(row=>row.sourceOfferId==='900410').legacyImages.autoPapaCarImages,3);
  const parsed=result.savedCapture.successfulResponses[0];assert.equal(parsed.galleryParsed,true);assert.equal(parsed.imageCount,18);
  assert.deepEqual(parsed.matchedDiagnosticTargets,['900410']);assert.equal(parsed.errorCode,null);
  assert.equal(result.census.legacy.snapshotUpdatedAt,'2026-11-13T22:57:29.333Z');assert.equal(result.census.legacy.staleProvenance,true);
  assert.equal(result.census.legacy.galleryCompletenessProven,false);assert.equal(result.census.legacy.freshnessProven,false);
  assert.equal(result.census.legacy.offerDates.photoObservationDateProven,false);
  assert.equal(result.census.legacyRestoreAuthorized,false);assert.equal(result.census.publicationAuthority,false);
  for(const key of ['sourceRequests','hostRequests','stateReads','controlReads','remoteWrites','listRequests'])assert.equal(result.scope[key],0);
  assert.ok(result.requests.totalGets<MAX_GETS);assert.equal(f.bodyCounts.get(f.pins.parent.root+'/complete.json'),2);
  assert.equal(f.bodyCounts.get(f.pins.baseline.root+'collection.json'),2);
  for(const key of f.bodyCounts.keys())assert.equal(/\/providers\/|details\.sqlite|query\.sqlite|PRICING_CONTEXT|accepted\.json|intent\.json/.test(key),false,key);
  const text=JSON.stringify(result);for(const forbidden of [CANARY,'https://','catalog/','base64','privateNotes',currentUnreportedId(f)])assert.equal(text.includes(forbidden),false,forbidden);
});
function currentUnreportedId(f){return f.currentRows[100].id;}

test('read capability rejects unreferenced files, state, other owner, provider and listing before HTTP',async()=>{
  const f=await setup();await f.reader.assertPrivateBucket();const before=f.calls.length;
  for(const key of ['catalog/market-rebuild/v1/georgia/accepted.json',f.pins.baseline.root+'providers/'+AUTO+'/collection.json',
    f.pins.parent.root+'/files/details.sqlite/0-'+'a'.repeat(64),f.pins.parent.root.replace('47642613918','47642613919')+'/complete.json',
    'https://autopapa.ge/en/usd/search'])await assert.rejects(f.reader.read(key),/unreferenced_key/);
  assert.equal(f.calls.length,before);assert.equal(f.reader.write,undefined);assert.equal(f.reader.list,undefined);
});

test('native request errors never retry a GET or print arbitrary private exception text',async()=>{
  const f=await setup({transportError:true}),result=await readGeorgiaSavedGalleryCensus({reader:f.reader,clock});
  assert.equal(result.completed,false);assert.equal(f.calls.length,1);assert.equal(JSON.stringify(result).includes(CANARY),false);
  assert.equal(result.census,undefined);
});

test('private ACL, selected body checksum and stable404 each fail closed',async t=>{
  for(const scenario of ['acl','404','body_hash'])await t.test(scenario,async()=>{
    const options=scenario==='acl'?{foreignAcl:true}:scenario==='404'?{missing:shared.pins.failed.key}
      :{change:f=>f.objects.set(f.pins.failed.key,Buffer.from('corrupt'))};
    const f=await setup(options),result=await readGeorgiaSavedGalleryCensus({reader:f.reader,clock});
    assert.equal(result.completed,false);assert.equal(result.failure.phase,'saved_http_200');assert.equal(result.census,undefined);
  });
});

test('collection and parent receipt pins are checked before their referenced private parts',async t=>{
  for(const type of ['collection','receipt'])await t.test(type,async()=>{
    const f=await setup({change:f=>{const key=type==='collection'?f.pins.baseline.root+'collection.json':f.pins.parent.root+'/complete.json';
      const bytes=f.objects.get(key);f.objects.set(key,Buffer.concat([bytes.subarray(0,-1),Buffer.from('!')]));}});
    const result=await readGeorgiaSavedGalleryCensus({reader:f.reader,clock});assert.equal(result.completed,false);
    assert.equal(result.failure.phase,type==='collection'?'legacy_baseline':'current_normalized');
    const forbidden=type==='collection'?'/retained-myauto/':'/files/NORMALIZED.json/';
    assert.equal(f.calls.some(call=>call.key?.includes(forbidden)),false);
  });
});

test('even a correctly hashed supplied descriptor cannot widen baseline or selected-file paths',async t=>{
  for(const type of ['baseline','private'])await t.test(type,async()=>{
    const f=await setup({change:f=>{
      const key=type==='baseline'?f.pins.baseline.root+'collection.json':f.pins.parent.root+'/complete.json',value=JSON.parse(f.objects.get(key));
      if(type==='baseline')value.retainedObjects[0].raw.key=f.pins.baseline.root+'raw/autopapa-detail/1.bin';
      else value.files.find(row=>row.name==='NORMALIZED.json').parts[0].key=f.pins.parent.root+'/files/details.sqlite/0-'+'a'.repeat(64);
      const bytes=type==='baseline'?canonical(value):json(value);f.objects.set(key,bytes);
      if(type==='baseline')f.pins.baseline.collectionSha256=hash(bytes);else f.pins.parent.receiptSha256=hash(bytes);
    }});
    const result=await readGeorgiaSavedGalleryCensus({reader:f.reader,clock});assert.equal(result.completed,false);
    assert.match(result.failure.errorCode,/scope/);assert.equal(f.calls.some(call=>/autopapa-detail|details\.sqlite/.test(call.key??'')),false);
  });
});

test('changed collection on final reread and changed parent receipt on restorer reread never complete',async t=>{
  for(const type of ['collection','receipt'])await t.test(type,async()=>{
    const key=type==='collection'?shared.pins.baseline.root+'collection.json':shared.pins.parent.root+'/complete.json';
    const f=await setup({changeOnSecond:key}),result=await readGeorgiaSavedGalleryCensus({reader:f.reader,clock});
    assert.equal(result.completed,false);assert.equal(result.failure.phase,type==='collection'?'final_immutable_check':'current_normalized');
    assert.equal(result.scope.publicationAuthority,false);assert.equal(f.bodyCounts.get(key),2);
  });
});

test('duplicate native identities or missing census rows cannot be described as a complete ID comparison',async()=>{
  const f=await setup();
  assert.throws(()=>projectGeorgiaSavedGalleryCensus({legacyRows:f.legacyRows,currentRows:f.currentRows.slice(1),pins:f.pins}),/row_counts/);
  const rows=[...f.currentRows];rows[rows.length-1]=rows[0];
  assert.throws(()=>projectGeorgiaSavedGalleryCensus({legacyRows:f.legacyRows,currentRows:rows,pins:f.pins}),/row_identity/);
  const legacy=[...f.legacyRows];legacy[0]={...legacy[0],sourceId:MY};
  assert.throws(()=>projectGeorgiaSavedGalleryCensus({legacyRows:legacy,currentRows:f.currentRows,pins:f.pins}),/row_identity/);
});

test('HTTP200 is parsed from verified raw bytes, not accepted or refused because of one Cloudflare script',async()=>{
  const f=await setup(),result=projectSavedGalleryHttp200(f.objects.get(f.pins.failed.key),{pins:f.pins});
  assert.equal(result.successfulResponses[0].imageCount,18);assert.equal(result.successfulResponses[0].galleryParsed,true);
  assert.equal(result.cloudflareScriptAloneProvesRefusal,false);assert.deepEqual(result.httpStatuses,[403,403,403,200]);
  const pins=structuredClone(f.pins);pins.failed.rawSha256='f'.repeat(64);
  assert.throws(()=>projectSavedGalleryHttp200(f.objects.get(f.pins.failed.key),{pins}),/failed_part_pin/);
  const rows=structuredClone(f.rows),body=Buffer.from('<html><title>Just a moment</title>'+CANARY+'</html>');
  rows[3].body={bytes:body.length,sha256:hash(body),base64:body.toString('base64')};
  const raw=Buffer.from(rows.map(row=>JSON.stringify(row)+'\n').join('')),encoded=gzipSync(raw);
  pins.failed={key:pins.failed.key.slice(0,-64)+hash(encoded),bytes:encoded.length,sha256:hash(encoded),rawBytes:raw.length,rawSha256:hash(raw)};
  const rejected=projectSavedGalleryHttp200(encoded,{pins}).successfulResponses[0];
  assert.equal(rejected.galleryParsed,false);assert.equal(rejected.imageCount,null);assert.equal(rejected.errorCode,'georgia_autopapa_gallery_challenge');
});

test('native marker requires exact main parent and only its fixed marker; environment cannot repin saved owners',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'gallery-census-marker-'));
  const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  try{git(['init','-b','main']);git(['config','user.email','offline@example.invalid']);git(['config','user.name','Offline']);
    await fs.writeFile(path.join(root,'controller'),'fixed');git(['add','.']);git(['commit','-m','base']);const parent=git(['rev-parse','HEAD']);
    await fs.mkdir(path.dirname(path.join(root,MARKER)),{recursive:true});await fs.writeFile(path.join(root,MARKER),JSON.stringify({version:1,operation:OPERATION,approvedSourceSha:parent}));
    git(['add',MARKER]);git(['commit','-m','marker']);const head=git(['rev-parse','HEAD']),eventPath=path.join(root,'event.json');
    await fs.writeFile(eventPath,JSON.stringify({before:parent,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
    const env={GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'inspect',
      GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:head,GITHUB_EVENT_PATH:eventPath};
    assert.equal(verifyGeorgiaSavedGalleryInvocation({root,environment:env}).approvedSourceSha,parent);
    for(const change of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_JOB:'publish'},{GITHUB_REF:'refs/heads/other'}])
      assert.throws(()=>verifyGeorgiaSavedGalleryInvocation({root,environment:{...env,...change}}));
    const outputs=[];let calls=0;
    assert.equal(await georgiaSavedGalleryMain({root,environment:env,argv:['--inspect','--owner=other'],fetcher:async()=>{calls++;},output:v=>outputs.push(v)}),1);
    assert.equal(calls,0);assert.equal(outputs[0].completed,false);
    await fs.writeFile(path.join(root,'controller'),'changed');assert.throws(()=>verifyGeorgiaSavedGalleryInvocation({root,environment:env}));
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
