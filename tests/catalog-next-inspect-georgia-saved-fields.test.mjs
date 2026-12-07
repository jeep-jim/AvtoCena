import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {SAVED_FIELD_PINS,MARKER,OPERATION,WORKFLOW,MAX_GETS,MAX_SAMPLE_ROWS,createGeorgiaSavedFieldReader,
  readGeorgiaSavedFieldCensus,projectGeorgiaFieldCoverage,projectGeorgiaRawFieldSignals,sampledSequences,
  verifyGeorgiaSavedFieldInvocation,georgiaSavedFieldMain} from '../scripts/catalog-next/inspect-georgia-saved-fields.mjs';
import {collectAutoPapaProviderSource} from '../scripts/catalog-next/georgia-autopapa-provider-source.mjs';
import {autoPapaSourceUrl,parseAutoPapaSavedPage} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {captureGeorgiaRetainedMyAuto} from '../scripts/catalog-next/georgia-retained-provider.mjs';
import {assembleGeorgiaProviderPreservingSource} from '../scripts/catalog-next/georgia-provider-preserving-source.mjs';
import {autoPapaHtml} from './helpers/georgia-saved-source-fixtures.mjs';
import {preservingMemory} from './helpers/georgia-preserving-source-fixture.mjs';

const AUTO='autopapa_georgia_open',CANARY='PRIVATE_FIELD_CENSUS_CANARY',PART=8*1024**2;
const hash=value=>createHash('sha256').update(value).digest('hex'),digest=value=>hash(JSON.stringify(value));
const json=value=>Buffer.from(JSON.stringify(value)),canonical=value=>Buffer.from(JSON.stringify(value)+'\n');
const PHYSICAL='/avtocena-staging-8120751/migration-staging/full-20261011/';
const environment={YC_OBJECT_STORAGE_ENDPOINT:'https://s3.regru.cloud',YC_OBJECT_STORAGE_REGION:'us-east-1',
  YC_OBJECT_STORAGE_BUCKET:'avtocena-staging-8120751',YC_OBJECT_STORAGE_PREFIX:'migration-staging/full-20261011/',
  YC_OBJECT_STORAGE_ACCESS_KEY_ID:'offline-access',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:CANARY};
const acl=owner=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant><Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee><Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';
const clock=()=>Date.parse('2026-12-07T07:00:00.000Z');
const offer=id=>({id:hash(AUTO+':'+id).slice(0,24),sourceId:AUTO,sourceOfferId:id,market:'georgia',offerType:'fixed',year:2022,
  updatedAt:SAVED_FIELD_PINS.generation.sourceObservedAt,operational:{privateNote:CANARY,sourceUrl:'https://autopapa.ge/en/usd/toyota/camry/'+id},privateNotes:CANARY});

// Transport, list parser/receipt producer, source descriptor assembler and
// selected-file restorer are real modules. Fixture source totals represent the
// full normalized set; five small sample pages do NOT prove a complete replay.
async function fixture(){
  const pins=structuredClone(SAVED_FIELD_PINS),ids=[...pins.targets,...Array.from({length:14600-pins.targets.length},(_,i)=>String(2000000+i))];
  const rows=ids.map(offer);
  rows[1].mileageKm=0;rows[1].bodyType='sedan';rows[1].operational.semanticEvidence={mileageKm:{status:'exact',value:0}};
  rows[2].mileageKm='12000';rows[2].bodyType='';rows[2].operational.semanticEvidence={mileageKm:{status:'ambiguous',value:null}};
  rows[3].mileageKm=20800;rows[3].bodyType='SUV';rows[5].mileageKm=10;
  const provider=preservingMemory(pins.provider.root),now=()=>pins.generation.sourceObservedAt;
  const htmls=Array.from({length:5},(_,index)=>{const page=index+1,a=ids[index*2],b=ids[index*2+1];
    const jsonRows=[{'@type':'Car',url:'https://autopapa.ge/en/usd/toyota/camry/'+a,bodyType:'SUV',vehicleTransmission:'automatic',
      mileageFromOdometer:{value:index===1?'12000':index===2?0:20800,unitCode:'KMT'}}];
    return autoPapaHtml({page,last:5,rows:[{id:a,year:2022,price:10000},{id:b,year:2022,price:10000,extra:'2.5 l petrol 40 000 km sedan'}],jsonRows})
      .replace('class="source-card"','class="source-card" data-mileage="20800"')+'<!-- '+CANARY+' -->';});
  const saved=await collectAutoPapaProviderSource({identity:pins.provider.identity,storage:provider,assertAuthority:async()=>true,now,
    pause:async()=>{},request:async url=>new Response(htmls[Number(new URL(url).searchParams.get('page'))-1],{headers:{'content-type':'text/html'}})});
  const collection=JSON.parse(provider.objects.get(pins.provider.root+'collection.json'));
  const proof={...collection.providers[0].paginationProof,rawRows:14600,uniqueSourceIds:14600,duplicateRows:0};
  collection.providers[0]={...collection.providers[0],sourceCount:14600,rawRows:14600,paginationProof:proof};
  collection.paginationProof={...collection.paginationProof,rawRows:14600,uniqueSourceIds:14600,providers:collection.providers};
  provider.objects.set(pins.provider.root+'collection.json',canonical(collection));pins.provider.collectionSha256=hash(canonical(collection));
  const old='2026-11-13T22:57:29.333Z',original=new Map([
    ['catalog/internal/manifest.json',json({updatedAt:old,sources:{}})],
    ['catalog/manifest.json',json({version:2,generationId:'gen_fixture_old',updatedAt:old,
      markets:{georgia:{count:1,chunks:['chunk-0001'],updatedAt:old}}})],
    ['catalog/generations/gen_fixture_old/offers/georgia/chunk-0001.json',json([rows[0]])],
  ]);
  const retained=await captureGeorgiaRetainedMyAuto({now,storage:{assertPrivateBucket:async()=>({verified:true}),
    read:async key=>original.has(key)?{bytes:original.get(key),etag:'"'+hash(original.get(key))+'"'}:null}});
  const reference={sourceId:AUTO,identity:pins.provider.identity,sourceRoot:pins.provider.root,collectionSha256:pins.provider.collectionSha256};
  const source=await assembleGeorgiaProviderPreservingSource({identity:pins.source.identity,storage:preservingMemory(pins.source.root),
    autoPapaReference:reference,openProviderStorage:async()=>provider,retainedCapture:retained,assertAuthority:async()=>true,now,
    openProvider:async({storage})=>{for(const key of provider.objects.keys())await storage.read(key);
      return {...saved,sourceCount:14600,collection:{key:pins.provider.root+'collection.json',bytes:canonical(collection).length,sha256:pins.provider.collectionSha256},
        canonicalSourceIds:ids,providers:collection.providers,paginationProof:collection.paginationProof,pages:(async function*(){})()};}});
  pins.source.collectionSha256=source.collection.sha256;
  const snapshot={version:1,sourceCount:14600,updatedAt:now(),items:rows};
  const buffers=new Map([['SOURCE.json',json(source)],['NORMALIZED.json',json({version:1,kind:'georgia-normalized-source-v1',market:'georgia',
    sourceCollectionSha:pins.source.collectionSha256,sourceSnapshotSha256:digest(snapshot),snapshot})]]);
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'field-query-fixture-'));
  try{const filename=path.join(temp,'query.sqlite'),db=new DatabaseSync(filename);
    db.exec('CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL); CREATE TABLE cards(id TEXT PRIMARY KEY,canonical_ordinal INTEGER,body_key TEXT,transmission_key TEXT,drive_key TEXT,mileage_filter REAL,mileage_sort REAL); CREATE TABLE card_payloads(id TEXT PRIMARY KEY,projection_json TEXT NOT NULL); BEGIN;');
    const card=db.prepare('INSERT INTO cards VALUES(?,?,?,?,?,?,?)'),payload=db.prepare('INSERT INTO card_payloads VALUES(?,?)');
    for(const [index,row]of rows.entries()){const projected={...row,...(index<100?{bodyType:'suv',transmission:'automatic',drive:index%2?'fwd':'rwd'}:{})};
      const mileage=typeof projected.mileageKm==='number'?projected.mileageKm:null;
      card.run(row.id,index,projected.bodyType??'',projected.transmission??'',projected.drive??'',mileage>0?mileage:null,mileage);
      payload.run(row.id,JSON.stringify(projected));}
    db.prepare('INSERT INTO metadata VALUES(?,?)').run('manifest',JSON.stringify({version:1,kind:'georgia-query-index-v1',
      layout:'filter-columns-with-separate-payloads-v3',rows:14600,binding:{generationId:pins.generation.generationId,sourceCollectionSha:pins.source.collectionSha256}}));
    db.exec('COMMIT;');db.close();buffers.set('query.sqlite',await fs.readFile(filename));
  }finally{await fs.rm(temp,{recursive:true,force:true});}
  const pin=name=>({name,bytes:buffers.get(name).length,sha256:hash(buffers.get(name))});
  const manifest={version:1,kind:'georgia-local-generation-v1',generationId:pins.generation.generationId,source,
    sourceObservedAt:now(),pricingAsOf:pins.generation.pricingAsOf,pricingRuntimeSha:pins.generation.runtimeSha,
    sourceSnapshotSha256:digest(snapshot),sourceRows:14600,rows:14600,
    files:{source:pin('SOURCE.json'),normalized:pin('NORMALIZED.json'),query:pin('query.sqlite')}};
  buffers.set('GENERATION.json',json(manifest));pins.generation.manifestSha256=hash(buffers.get('GENERATION.json'));
  for(const name of ['DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','PRICING_CONTEXT.tar.gz','RECONCILIATION.json',
    'RUNTIME_CONTEXT.json','details.sqlite','PRESENTATION.json','GALLERY_SOURCE.ndjson'])buffers.set(name,Buffer.from(CANARY+'-unselected-'+name));
  const objects=new Map(provider.objects),files=[];
  for(const [name,raw]of buffers){const parts=[];for(let offset=0;offset<raw.length;offset+=PART){const piece=raw.subarray(offset,offset+PART),bytes=gzipSync(piece);
    const part={key:pins.generation.root+'/files/'+name+'/'+parts.length+'-'+hash(bytes),bytes:bytes.length,sha256:hash(bytes),encoding:'gzip',rawBytes:piece.length,rawSha256:hash(piece)};
    parts.push(part);objects.set(part.key,bytes);}files.push({name,bytes:raw.length,sha256:hash(raw),parts});}
  const receipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner:pins.generation.owner,root:pins.generation.root,
    binding:{market:'georgia',generationId:pins.generation.generationId,runtimeSha:pins.generation.runtimeSha,
      sourceDescriptorSha256:hash(buffers.get('SOURCE.json')),generationManifestSha256:pins.generation.manifestSha256},files,
    totalBytes:files.reduce((n,f)=>n+f.bytes,0),storedBytes:files.flatMap(f=>f.parts).reduce((n,p)=>n+p.bytes,0),published:false,liveCatalogWrites:0,deletions:0};
  const bytes=json(receipt);pins.generation.receiptSha256=hash(bytes);objects.set(pins.generation.root+'/complete.json',bytes);
  pins.generation.totalBytes=receipt.totalBytes;pins.generation.storedBytes=receipt.storedBytes;pins.generation.parts=files.reduce((n,file)=>n+file.parts.length,0);
  return {pins,objects,receipt,manifest,rows,source,collection,htmls,buffers};
}
let shared;
async function setup(options={}){
  shared??=await fixture();const f={...shared,pins:structuredClone(shared.pins),objects:new Map(shared.objects),calls:[],bodyCounts:new Map()};options.change?.(f);
  const fetcher=async(url,init)=>{const u=new URL(url),key=u.pathname.startsWith(PHYSICAL)?u.pathname.slice(PHYSICAL.length):null;
    assert.equal(u.origin,'https://s3.regru.cloud');assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
    assert.match(init.headers.authorization,/^AWS4-HMAC-SHA256 /);f.calls.push({key,query:[...u.searchParams]});
    if(options.transportError)throw Object.assign(Error(CANARY),{cause:{code:'ECONNRESET'}});
    if(u.searchParams.has('acl'))return new Response(acl(options.foreignAcl&&key!==null?'foreign':'owner'));
    if(u.searchParams.has('policy'))return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});
    assert.ok(key,'no list capability');const count=(f.bodyCounts.get(key)??0)+1;f.bodyCounts.set(key,count);let bytes=f.objects.get(key);
    if(options.missing===key)bytes=undefined;
    if(options.changeOnSecond===key&&count===2)bytes=Buffer.concat([bytes.subarray(0,-1),Buffer.from('!')]);
    return options.respond?.({key,count,bytes})??new Response(bytes??'missing',{status:bytes?200:404,headers:{etag:'"fixture-etag"'}});
  };
  f.reader=createGeorgiaSavedFieldReader({environment,fetcher,clock:options.clock??clock,pins:f.pins});return f;
}
function repinReceipt(f,mutate){const key=f.pins.generation.root+'/complete.json',r=JSON.parse(f.objects.get(key));mutate(r);
  const bytes=json(r);f.pins.generation.receiptSha256=hash(bytes);f.objects.set(key,bytes);}

test('current accepted generation, source and provider pins cannot be repointed by caller scope',async()=>{
  assert.equal(SAVED_FIELD_PINS.generation.manifestSha256,'0a2847c351b3185b27c319c0f4a1a5257da416236228acb53d13e3db02c6b759');
  assert.equal(SAVED_FIELD_PINS.generation.receiptSha256,'ba9b5134172d2c28ca538a17a608d556dedaf2a72301f3727b3d54dc95765918');
  assert.equal(SAVED_FIELD_PINS.generation.totalBytes,313603349);assert.equal(SAVED_FIELD_PINS.generation.storedBytes,79463469);assert.equal(SAVED_FIELD_PINS.generation.parts,47);
  assert.equal(Object.isFrozen(SAVED_FIELD_PINS.provider.identity),true);
  for(const change of [p=>p.generation.owner.runId='99',p=>p.provider.root=p.source.root,p=>p.generation.rows=1,p=>p.targets.push('99999')]){
    const pins=structuredClone(SAVED_FIELD_PINS);change(pins);assert.throws(()=>createGeorgiaSavedFieldReader({pins,environment}),/pin_/);}
  for(const key of ['totalBytes','storedBytes','parts']){const pins=structuredClone(SAVED_FIELD_PINS);pins.generation[key]--;
    assert.throws(()=>createGeorgiaSavedFieldReader({pins,environment}),/native_total_pin/);}
});
test('full saved coverage separates missing body from SUV and numeric zero from missing/string mileage',async()=>{
  const f=await setup(),result=await readGeorgiaSavedFieldCensus({reader:f.reader,clock});
  assert.equal(result.completed,true,JSON.stringify(result.failure));assert.equal(result.normalized.rows,14600);
  assert.equal(result.normalized.fields.mileageKm.known,3);assert.equal(result.normalized.fields.mileageKm.zero,1);
  assert.equal(result.normalized.fields.mileageKm.invalid,1);assert.equal(result.normalized.fields.bodyType.known,2);
  assert.deepEqual(result.queryIndex.keys.bodyType,[{value:'',count:14500},{value:'suv',count:100}]);
  assert.equal(result.preparedProjection.fields.bodyType.known,100);assert.equal(result.queryIndex.mileage.filterKnown,2);
  assert.equal(result.queryIndex.mileage.sortKnown,3);assert.equal(result.queryIndex.mileage.zero,1);
  assert.equal(result.targetRows.length,6);assert.deepEqual(result.missingTargetIds,[]);
  assert.equal(result.selectedFileDescriptors.verified,true);assert.equal(result.selectedFileDescriptors.files,13);
  assert.ok(result.selectedFileDescriptors.selectedDecodedBytes<=f.pins.generation.totalBytes);
  const target=result.targetRows.find(row=>row.sourceOfferId==='900410');assert.equal(target.normalized.mileageKm.status,'missing');
  assert.equal(target.projection.mileageKm.status,'missing');assert.equal(target.index.bodyType,'suv');
  const sample=result.savedListingSample;assert.deepEqual(sample.sequences,[1,2,3,4,5]);assert.equal(sample.sampledRows,10);
  assert.equal(sample.rows.length,10);assert.ok(sample.rows.length<=MAX_SAMPLE_ROWS);assert.equal(sample.pages.every(page=>page.parsed),true);
  assert.ok(sample.rowsWithMileageSignal>0);assert.ok(sample.rowsWithBodySignal>0);assert.equal(sample.fullSourceReplay,false);
  const zero=sample.rows.find(row=>row.sourceOfferId==='900410');assert.equal(zero.signals.parserFacts.mileageKm.value,0);
  assert.equal(zero.normalized.mileageKm.status,'missing');assert.equal(zero.sameObservationAsNormalized,true);
  assert.ok(result.requests.totalGets<MAX_GETS);assert.equal(f.bodyCounts.get(f.pins.generation.root+'/complete.json'),3);
  assert.equal(f.bodyCounts.get(f.pins.provider.root+'collection.json'),2);
  for(const key of f.bodyCounts.keys())assert.equal(/details\.sqlite|PRICING_CONTEXT|PRESENTATION|GALLERY_SOURCE|accepted\.json|intent\.json/.test(key),false,key);
  for(const key of ['sourceRequests','hostRequests','stateReads','controlReads','remoteWrites','listRequests'])assert.equal(result.scope[key],0);
  const text=JSON.stringify(result);for(const forbidden of [CANARY,'https://','catalog/','base64','privateNotes','captureNonce','<article'])assert.equal(text.includes(forbidden),false,forbidden);
});
test('saved structured numeric strings stay diagnostic evidence, never become a normalized number',async()=>{
  const f=await setup(),page=parseAutoPapaSavedPage(Buffer.from(f.htmls[1]),autoPapaSourceUrl(2)),signals=projectGeorgiaRawFieldSignals(page.items[0]);
  assert.equal(signals.structured[0].mileageValue,'12000');assert.equal(signals.structured[0].mileageValueType,'string');
  assert.equal(signals.parserFacts.mileageKm.evidenceStatus,'missing');assert.equal(signals.parserFacts.mileageKm.value,null);
  assert.equal(projectGeorgiaFieldCoverage([{...offer('900410'),mileageKm:0}]).fields.mileageKm.zero,1);
  assert.throws(()=>projectGeorgiaFieldCoverage([offer('900410'),offer('900410')]),/row_identity/);
});
test('an all-unknown prepared mileage index reports integer zero, without inventing zero-mileage offers',async()=>{
  const base=await setup(),temp=await fs.mkdtemp(path.join(os.tmpdir(),'field-unknown-mileage-'));let queryBytes;
  try{const filename=path.join(temp,'query.sqlite');await fs.writeFile(filename,base.buffers.get('query.sqlite'));
    const db=new DatabaseSync(filename);db.exec("UPDATE cards SET mileage_filter=NULL,mileage_sort=NULL; UPDATE card_payloads SET projection_json=json_remove(projection_json,'$.mileageKm');");db.close();
    queryBytes=await fs.readFile(filename);
  }finally{await fs.rm(temp,{recursive:true,force:true});}
  const f=await setup({change:f=>{
    const receipt=structuredClone(f.receipt),manifest=structuredClone(f.manifest);
    const replace=(name,raw)=>{const parts=[];for(let offset=0;offset<raw.length;offset+=PART){const piece=raw.subarray(offset,offset+PART),bytes=gzipSync(piece);
      const part={key:f.pins.generation.root+'/files/'+name+'/'+parts.length+'-'+hash(bytes),bytes:bytes.length,sha256:hash(bytes),encoding:'gzip',rawBytes:piece.length,rawSha256:hash(piece)};
      parts.push(part);f.objects.set(part.key,bytes);}const file={name,bytes:raw.length,sha256:hash(raw),parts};
      receipt.files[receipt.files.findIndex(file=>file.name===name)]=file;return {name,bytes:file.bytes,sha256:file.sha256};};
    manifest.files.query=replace('query.sqlite',queryBytes);const manifestPin=replace('GENERATION.json',json(manifest));
    receipt.binding.generationManifestSha256=manifestPin.sha256;f.pins.generation.manifestSha256=manifestPin.sha256;
    receipt.totalBytes=receipt.files.reduce((n,file)=>n+file.bytes,0);receipt.storedBytes=receipt.files.flatMap(file=>file.parts).reduce((n,part)=>n+part.bytes,0);
    const bytes=json(receipt);f.pins.generation.receiptSha256=hash(bytes);f.objects.set(f.pins.generation.root+'/complete.json',bytes);
    f.pins.generation.totalBytes=receipt.totalBytes;f.pins.generation.storedBytes=receipt.storedBytes;f.pins.generation.parts=receipt.files.reduce((n,file)=>n+file.parts.length,0);
  }});
  const report=await readGeorgiaSavedFieldCensus({reader:f.reader,clock});assert.equal(report.completed,true,JSON.stringify(report.failure));
  assert.deepEqual(report.queryIndex.mileage,{rows:14600,filterKnown:0,sortKnown:0,zero:0,filterUnknown:14600,sortUnknown:14600});
  assert.equal(report.preparedProjection.fields.mileageKm.zero,0);assert.equal(report.preparedProjection.fields.mileageKm.missing,14600);
});
test('fixed sample remains small while covering first, middle and last of the real response inventory',()=>{
  assert.deepEqual(sampledSequences(1581),[1,396,791,1186,1581]);assert.deepEqual(sampledSequences(1),[1]);
  assert.throws(()=>sampledSequences(0),/response_count/);
});
test('unreferenced files, mutable state and raw pages before their receipt cannot be read',async()=>{
  const f=await setup();await f.reader.assertPrivateBucket();const before=f.calls.length;
  for(const key of [f.pins.generation.root+'/files/details.sqlite/0-'+hash('x'),f.pins.provider.root+'raw/autopapa-list/1.bin',
    'catalog/market-rebuild/v1/georgia/accepted.json','catalog/operations/collection-controls-v1.json'])await assert.rejects(f.reader.read(key),/unreferenced_key/);
  assert.equal(f.calls.length,before);assert.equal('write' in f.reader,false);assert.equal('list' in f.reader,false);
});
test('a query descriptor above the old 128MiB limit fits the exact aggregate without allocating or fetching its parts',async()=>{
  const f=await setup({change:f=>repinReceipt(f,r=>{
    const query=r.files.find(file=>file.name==='query.sqlite'),template=query.parts[0];query.bytes=128*1024**2+1;
    query.parts=Array.from({length:Math.ceil(query.bytes/PART)},(_,index)=>({...template,
      key:f.pins.generation.root+'/files/query.sqlite/'+index+'-'+template.sha256,rawBytes:Math.min(PART,query.bytes-index*PART)}));
    r.totalBytes=r.files.reduce((n,file)=>n+file.bytes,0);r.storedBytes=r.files.flatMap(file=>file.parts).reduce((n,part)=>n+part.bytes,0);
    f.pins.generation.totalBytes=r.totalBytes;f.pins.generation.storedBytes=r.storedBytes;f.pins.generation.parts=r.files.reduce((n,file)=>n+file.parts.length,0);
  })});
  await f.reader.assertPrivateBucket();await f.reader.read(f.pins.generation.root+'/complete.json');
  const proof=f.reader.selectedFileDescriptors(),query=proof.selected.find(file=>file.name==='query.sqlite');
  assert.equal(proof.verified,true);assert.ok(query.bytes>128*1024**2);assert.ok(query.bytes<=query.maximumBytes);
  assert.ok(proof.selectedDecodedBytes<=proof.maximumSelectedDecodedBytes);assert.equal(query.partCount,17);
  assert.deepEqual([...f.bodyCounts.keys()],[f.pins.generation.root+'/complete.json']);
});
test('selected decoded sum cannot exceed the pinned aggregate even when each file fits its individual bound',async()=>{
  const f=await setup({change:f=>repinReceipt(f,r=>{
    r.totalBytes=r.files.filter(file=>['GENERATION.json','SOURCE.json','NORMALIZED.json','query.sqlite'].includes(file.name)).reduce((n,file)=>n+file.bytes,0)-1;
    f.pins.generation.totalBytes=r.totalBytes;
  })}),report=await readGeorgiaSavedFieldCensus({reader:f.reader,clock});
  assert.equal(report.completed,false);assert.equal(report.selectedFileDescriptors.verified,false);
  assert.deepEqual(report.selectedFileDescriptors.failure,{name:null,predicate:'selected_decoded_total'});
  assert.deepEqual([...f.bodyCounts.keys()],[f.pins.generation.root+'/complete.json']);
});
test('verified descriptor failures expose a safe exact file, size, count and predicate before any part GET',async()=>{
  const f=await setup({change:f=>repinReceipt(f,r=>{r.files.find(file=>file.name==='query.sqlite').bytes=SAVED_FIELD_PINS.generation.totalBytes+1;})});
  const report=await readGeorgiaSavedFieldCensus({reader:f.reader,clock}),proof=report.selectedFileDescriptors;
  assert.equal(report.completed,false);assert.equal(proof.verified,false);assert.deepEqual(proof.failure,{name:'query.sqlite',predicate:'decoded_bytes_bound'});
  assert.equal(proof.selected.find(file=>file.name==='query.sqlite').bytes,313603350);
  assert.equal(JSON.stringify(proof).includes(CANARY),false);assert.equal(JSON.stringify(proof).includes('catalog/'),false);
  assert.deepEqual([...f.bodyCounts.keys()],[f.pins.generation.root+'/complete.json']);
});
for(const [name,change]of [
  ['wrong owner',r=>r.owner={...r.owner,revision:'e'.repeat(40)}],
  ['wrong manifest',r=>r.binding.generationManifestSha256='f'.repeat(64)],
  ['extra arbitrary file',r=>r.files.push({...r.files[0],name:'secret.json'})],
  ['changed exact raw total',r=>r.totalBytes++],
  ['changed exact stored total',r=>r.storedBytes++],
  ['changed exact part total',r=>r.files.find(file=>file.name==='query.sqlite').parts.pop()],
  ['part path escape',r=>r.files.find(f=>f.name==='NORMALIZED.json').parts[0].key='catalog/market-rebuild/v1/georgia/accepted.json'],
  ['query larger than exact generation total',r=>r.files.find(f=>f.name==='query.sqlite').bytes=SAVED_FIELD_PINS.generation.totalBytes+1],
  ['boolean byte count',r=>r.files.find(f=>f.name==='NORMALIZED.json').parts[0].bytes=true],
  ['decoded hash corruption',r=>r.files.find(f=>f.name==='NORMALIZED.json').parts[0].rawSha256='f'.repeat(64)],
])test('rejects '+name+' before a usable census',async()=>{
  const f=await setup({change:f=>repinReceipt(f,change)}),report=await readGeorgiaSavedFieldCensus({reader:f.reader,clock});
  assert.equal(report.completed,false);assert.equal(report.failure.phase,'current_saved_inputs');
  assert.equal(JSON.stringify(report).includes(CANARY),false);
});
test('changed selected file, source collection and sampled raw bytes fail their immutable hashes',async()=>{
  const base=await setup(),keys=[base.receipt.files.find(f=>f.name==='NORMALIZED.json').parts[0].key,
    base.pins.provider.root+'collection.json',base.pins.provider.root+'raw/autopapa-list/1.bin'];
  for(const key of keys){const f=await setup({change:f=>f.objects.set(key,Buffer.from('tampered'))}),report=await readGeorgiaSavedFieldCensus({reader:f.reader,clock});
    assert.equal(report.completed,false,key);assert.match(report.failure.errorCode,/checksum|unavailable/);}
});
test('foreign object ACL, missing immutable part and terminal mutation fail closed',async()=>{
  const base=await setup();
  for(const options of [{foreignAcl:true},{missing:base.receipt.files.find(f=>f.name==='query.sqlite').parts[0].key},
    {changeOnSecond:base.pins.provider.root+'collection.json'}]){
    const f=await setup(options),report=await readGeorgiaSavedFieldCensus({reader:f.reader,clock});assert.equal(report.completed,false);}
});
test('transport retries cannot leave the fence and diagnostics never print raw errors',async()=>{
  const f=await setup({transportError:true}),report=await readGeorgiaSavedFieldCensus({reader:f.reader,clock});
  assert.equal(report.completed,false);assert.equal(f.calls.length,1);assert.equal(JSON.stringify(report).includes(CANARY),false);
});
test('redirect and response-size overflow are rejected without following another endpoint',async()=>{
  for(const respond of [()=>new Response('redirect',{status:302,headers:{location:'https://invalid.example'}}),
    ({bytes})=>new Response(Buffer.concat([bytes,Buffer.alloc(8*1024**2)]))]){
    const f=await setup({respond}),report=await readGeorgiaSavedFieldCensus({reader:f.reader,clock});assert.equal(report.completed,false);
    assert.equal(f.bodyCounts.size,1);}
});
test('native invocation is exact attempt1 main marker-only push, and invalid CLI cannot reach credentials or GET',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'field-census-marker-'));
  const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  try{git(['init','-b','main']);git(['config','user.email','offline@example.invalid']);git(['config','user.name','Offline']);
    await fs.writeFile(path.join(root,'controller'),'fixed');git(['add','.']);git(['commit','-m','base']);const parent=git(['rev-parse','HEAD']);
    await fs.mkdir(path.dirname(path.join(root,MARKER)),{recursive:true});await fs.writeFile(path.join(root,MARKER),JSON.stringify({version:1,operation:OPERATION,approvedSourceSha:parent}));
    git(['add',MARKER]);git(['commit','-m','marker']);const head=git(['rev-parse','HEAD']),eventPath=path.join(root,'event.json');
    await fs.writeFile(eventPath,JSON.stringify({before:parent,after:head,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
    const env={GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'inspect',
      GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:head,GITHUB_EVENT_PATH:eventPath};
    assert.equal(verifyGeorgiaSavedFieldInvocation({root,environment:env}).approvedSourceSha,parent);
    for(const change of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_JOB:'publish'},{GITHUB_REF:'refs/heads/other'}])
      assert.throws(()=>verifyGeorgiaSavedFieldInvocation({root,environment:{...env,...change}}));
    const outputs=[];let calls=0;
    assert.equal(await georgiaSavedFieldMain({root,environment:env,argv:['--inspect','--owner=other'],fetcher:async()=>{calls++;},output:v=>outputs.push(v)}),1);
    assert.equal(calls,0);assert.equal(outputs[0].completed,false);
    await fs.writeFile(path.join(root,'controller'),'changed');assert.throws(()=>verifyGeorgiaSavedFieldInvocation({root,environment:env}));
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
