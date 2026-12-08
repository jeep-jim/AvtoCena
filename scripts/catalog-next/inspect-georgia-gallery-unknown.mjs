import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {parseAutoPapaSavedGallery,isVerifiedAutoPapaGallery} from './georgia-autopapa-gallery.mjs';
import {georgiaGalleryUnknownScopedFacts} from './georgia-gallery-unknown-scoped-facts.mjs';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url)),MiB=1024**2,PART=8*MiB;
const SHA=/^[a-f0-9]{64}$/,ID=/^[a-f0-9]{24}$/,SOURCE='autopapa_georgia_open';
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_unknown_'+code);};
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const same=isDeepStrictEqual;
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);for(const item of Object.values(value))freeze(item);}return value;};
export const MARKER='.github/market-runs/georgia-gallery-unknown-readonly.json';
export const PLAN='.github/operations/catalog-next/georgia-gallery-unknown-plan.json';
export const OPERATION='inspect-georgia-gallery-unknown';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-gallery-unknown.yml@refs/heads/main';
export const SELECTED_FILES=Object.freeze(['GENERATION.json','GALLERY_ENRICHMENT.json','PHOTO_GALLERY_SOURCE.ndjson']);
export const MAX_GETS=264,MAX_RESPONSE_BYTES=384*MiB,MAX_ELAPSED_MS=25*60*1000,MAX_LINE_BYTES=6*MiB;
const FILE_NAMES=['DISPOSITIONS.ndjson','FIELD_ENRICHMENT.json','FILTER_SEMANTICS.json','FX_RECEIPT.json','GALLERY_ENRICHMENT.json',
  'GALLERY_SOURCE.ndjson','GENERATION.json','NORMALIZED.json','PHOTO_GALLERY_SOURCE.ndjson','PRESENTATION.json',
  'PRICING_CONTEXT.tar.gz','RECONCILIATION.json','RUNTIME_CONTEXT.json','SOURCE.json','details.sqlite','query.sqlite'];
export const PINS=freeze({
  owner:{runId:'48010990342',attempt:'1',revision:'57ccc2d505d9423cff6b5e3b68da866279ff119b'},
  root:'catalog/market-rebuild/v1/georgia/runs/48010990342/1/generation',generationId:'gen_georgia_48010990342_1',
  receiptSha256:'16c812470afed747041867124f55195afee38a792228b710f4c8cc2a0eceee32',
  manifestSha256:'88666e2e2bbeaa37a0468e907d291f0fc6e34e17d93136809459d60c61d67171',
  pricingRuntimeSha:'1d5bb7455c162a65bf06e1b20f392122badfad66',
  parentGenerationId:'gen_georgia_47780624586_1',parentManifestSha256:'017f9130f93045f906c19f486704bf27b7d8332f34c31102a817c93873a07910',
  sourceObservedAt:'2026-12-06T10:42:25.698Z',pricingAsOf:'2026-12-06T11:22:14.100Z',
  rows:14600,totalBytes:1483780590,storedBytes:388471007,parts:189,
  evidence:{name:'GALLERY_ENRICHMENT.json',bytes:26224751,sha256:'54622d771aa006e25f96596522b639c31166e7eee96e162a3d2ecf342fe8b1fa'},
  photoSource:{name:'PHOTO_GALLERY_SOURCE.ndjson',bytes:1011436886,sha256:'d4d0fa8af957256c12d7103f71551769f40fad4b54d6cc43fa29876d25c0f26a'},
  coverage:{eligibleRows:14600,attemptedRows:14600,completeRows:14498,unavailableRows:0,transportFailureRows:0,challengeRows:0,
    httpFailureRows:10,parseFailureRows:92,unattemptedRows:0,changedRows:14497,retainedRows:102,images:209252,fullCensus:true,galleryCoverageComplete:false},
  legacyReportSha256:'fcd1e0c92163309df19a6bc0f6b55266ac8182f494ee708c6f7fba779faac57c',
  legacyCandidateIdsSha256:'bc0c80a24b8e6a65d6fb9440235c1e875e5a44ba300d69786a351d61cea7065d',legacyCandidateRows:578,
  parserSources:{'scripts/catalog-next/georgia-autopapa-gallery.mjs':'40ff0d42814c4664df3854fff97e7dcba39051de42797a6e4f61cebaa0298519',
    'scripts/catalog-next/georgia-normalized-source.mjs':'6562815fb19b6f3c3e575cd55b0dc69506ba9a157adcbebed661776bf9a9514a'},
});
export function galleryUnknownPlan(candidateOfferIds){return {version:1,kind:'georgia-gallery-unknown-readonly-plan-v1',market:'georgia',
  operation:OPERATION,pins:PINS,selectedGenerationFiles:SELECTED_FILES,legacyCandidateOfferIds:candidateOfferIds,
  constraints:{ownImmutableGetsOnly:true,sourceRequests:0,officialFxRequests:0,pricingCalculations:0,hostRequests:0,stateReads:0,
    remoteWrites:0,listRequests:0,transportRetries:0,publicationAuthority:false,inventoryRemovalAuthority:false}};}
export function checkedGalleryUnknownPlan(value){
  const ids=value?.legacyCandidateOfferIds;
  need(Array.isArray(ids)&&ids.length===PINS.legacyCandidateRows&&ids.every(id=>typeof id==='string'&&ID.test(id))
    &&new Set(ids).size===ids.length&&same(ids,[...ids].sort())&&hash(JSON.stringify(ids))===PINS.legacyCandidateIdsSha256,'legacy_candidates');
  need(same(value,galleryUnknownPlan(ids)),'plan');return freeze(structuredClone(value));
}
export async function verifyGalleryUnknownSources(root=ROOT){
  for(const [name,sha256]of Object.entries(PINS.parserSources))need(hash(await fs.readFile(path.join(root,name)))===sha256,'parser_source');
}
export function verifyGalleryUnknownInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'&&environment.GITHUB_JOB==='inspect'
    &&environment.GITHUB_WORKFLOW_REF===WORKFLOW,'invocation');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}

/** A sealed receipt opens exactly three files of this one owner. All other
 * object paths, listing, controls, host traffic, writes and retries fail before
 * transport. The existing restorer verifies both compressed and decoded bytes. */
export function createGalleryUnknownReader({environment=process.env,fetcher=fetch,clock=Date.now,pins=PINS}={}){
  need(same(pins.owner,PINS.owner)&&pins.root===PINS.root&&pins.generationId===PINS.generationId,'owner_scope');
  const allowed=new Map([[pins.root+'/complete.json',{bytes:null,sha256:pins.receiptSha256}]]),active=new Map(),reads=new Map();
  const started=clock(),physical='/avtocena-staging-8120751/migration-staging/full-20261011/',bucket='/avtocena-staging-8120751';
  let totalGets=0,responseBytes=0,bucketMetadataGets=0,objectGets=0;const statuses={};
  const checkedFetch=async(url,init)=>{
    const u=new URL(url),query=[...u.searchParams],key=u.pathname===bucket?null:u.pathname.startsWith(physical)?u.pathname.slice(physical.length):undefined;
    need(init?.method==='GET'&&init.body===undefined&&init.redirect==='error'&&u.origin==='https://s3.regru.cloud'
      &&!u.username&&!u.password&&!u.hash&&key!==undefined,'readonly_request');
    const seen=active.get(key),operation=key===null?query.length===1&&['acl','policy'].includes(query[0][0])&&query[0][1]===''?query[0][0]:null
      :query.length===0?'body':query.length===1&&query[0][0]==='acl'&&query[0][1]===''?'acl':null;
    need(seen&&operation!==null&&!seen.has(operation)&&(key===null||allowed.has(key)),'unrequested_key');seen.add(operation);
    need(clock()-started<MAX_ELAPSED_MS&&totalGets<MAX_GETS,'request_budget');totalGets++;
    if(key===null)bucketMetadataGets++;else objectGets++;
    const limit=key===null||operation==='acl'?64*1024:allowed.get(key).bytes??PART;
    const signal=AbortSignal.any([...(init.signal?[init.signal]:[]),AbortSignal.timeout(Math.max(1,MAX_ELAPSED_MS-(clock()-started)))]);
    const result=await fetcher(url,{...init,credentials:'omit',signal});
    need(Number.isInteger(result?.status)&&!result.redirected&&(!result.url||result.url===String(url))
      &&!(result.status>=300&&result.status<400),'response');statuses[result.status]=(statuses[result.status]??0)+1;
    const chunks=[];let bytes=0;
    for await(const chunk of result.body??[]){bytes+=chunk.byteLength;responseBytes+=chunk.byteLength;
      need(bytes<=limit&&responseBytes<=MAX_RESPONSE_BYTES&&clock()-started<MAX_ELAPSED_MS&&!signal.aborted,'response_bound');chunks.push(Buffer.from(chunk));}
    return new Response(Buffer.concat(chunks,bytes),{status:result.status,headers:result.headers});
  };
  const reg=createParserMarketRegStorage({market:'georgia',environment,fetcher:checkedFetch,clock});
  const unlock=raw=>{
    const r=JSON.parse(raw);
    need(r?.version===1&&r.kind==='georgia-private-generation-v1'&&r.market==='georgia'&&r.root===pins.root&&same(r.owner,pins.owner)
      &&r.binding?.generationId===pins.generationId&&r.binding.generationManifestSha256===pins.manifestSha256
      &&r.binding.runtimeSha===pins.pricingRuntimeSha&&r.totalBytes===pins.totalBytes&&r.storedBytes===pins.storedBytes
      &&Array.isArray(r.files)&&same(r.files.map(f=>f.name).sort(),FILE_NAMES)
      &&r.files.reduce((sum,f)=>sum+(Array.isArray(f.parts)?f.parts.length:NaN),0)===pins.parts,'receipt_binding');
    for(const name of SELECTED_FILES){
      const f=r.files.find(row=>row.name===name),pin=name==='GENERATION.json'?{sha256:pins.manifestSha256}:name==='GALLERY_ENRICHMENT.json'?pins.evidence:pins.photoSource;
      need(f&&natural(f.bytes)&&f.bytes>0&&f.sha256===pin.sha256&&(pin.bytes===undefined?f.bytes<=PART:f.bytes===pin.bytes)
        &&Array.isArray(f.parts)&&f.parts.length===Math.ceil(f.bytes/PART),'selected_file');
      for(const [index,part]of f.parts.entries()){
        need(part.key===pins.root+'/files/'+name+'/'+index+'-'+part.sha256&&SHA.test(part.sha256??'')&&SHA.test(part.rawSha256??'')
          &&natural(part.bytes)&&part.bytes>0&&part.bytes<=PART&&part.rawBytes===Math.min(PART,f.bytes-index*PART)
          &&['identity','gzip'].includes(part.encoding),'part_scope');
        const spec={bytes:part.bytes,sha256:part.sha256};need(!allowed.has(part.key)||same(allowed.get(part.key),spec),'part_changed');allowed.set(part.key,spec);
      }
    }
  };
  return Object.freeze({
    async assertPrivateBucket(){need(!active.has(null),'privacy_concurrency');active.set(null,new Set());try{return await reg.assertPrivateBucket();}finally{active.delete(null);}},
    async getBinary(key){
      const pin=allowed.get(key),n=reads.get(key)??0;need(pin&&!active.has(key)&&n<(key===pins.root+'/complete.json'?2:1),'unreferenced_key');
      reads.set(key,n+1);active.set(key,new Set());
      try{const found=await reg.read(key);need(found.found&&Buffer.isBuffer(found.data)&&(pin.bytes===null||found.data.length===pin.bytes)
        &&hash(found.data)===pin.sha256,'object_checksum');if(key===pins.root+'/complete.json')unlock(found.data);return {data:found.data};}
      finally{active.delete(key);}
    },
    counts:()=>({totalGets,bucketMetadataGets,objectGetsIncludingAcl:objectGets,responseBytes,httpStatuses:{...statuses}}),
  });
}

async function* lines(filename){
  let pending=Buffer.alloc(0);const stream=createReadStream(filename);
  try{for await(const chunk of stream){pending=Buffer.concat([pending,chunk]);let at;
    while((at=pending.indexOf(10))!==-1){need(at>0&&at<=MAX_LINE_BYTES,'line_size');const raw=pending.subarray(0,at);pending=pending.subarray(at+1);
      yield new TextDecoder('utf-8',{fatal:true}).decode(raw);}
    need(pending.length<=MAX_LINE_BYTES,'line_size');}need(pending.length===0,'journal_truncated');}
  finally{stream.destroy();}
}
function diagnostics(bytes){
  // Counts describe saved markup only. They never authorize photos or infer
  // that an advertisement is sold, removed or currently available.
  const s=bytes.toString('utf8'),families=new Set([...s.matchAll(/\/system\/car\/photos\/(\d{3}\/\d{3}\/\d{3})\//g)].map(m=>m[1]));
  return {documentPhotoFamilies:families.size,galleryContainers:[...s.matchAll(/\bdata-gallery(?=\s|=|\/?>)/g)].length,
    originalJpgReferences:[...s.matchAll(/\/original\.jpg(?:[?"'\s<]|$)/gi)].length,
    otherOriginalFormatReferences:[...s.matchAll(/\/original\.(?:jpeg|png|webp|avif)(?:[?"'\s<]|$)/gi)].length,
    galleryCountAttributes:[...s.matchAll(/\bdata-gallery-count(?=\s|=|\/?>)/g)].length,
    galleryMainAttributes:[...s.matchAll(/\bdata-gallery-main(?=\s|=|\/?>)/g)].length,
    galleryThumbAttributes:[...s.matchAll(/\bdata-gallery-thumbs(?=\s|=|\/?>)/g)].length};
}
export function inspectGalleryUnknownRecord(line,summary,{legacyCandidateIds=new Set()}={}){
  need(typeof line==='string'&&Buffer.byteLength(line)<=MAX_LINE_BYTES&&object(summary)&&hash(line)===summary.journalLineSha256,'journal_line');
  const row=JSON.parse(line);
  need(row?.version===1&&row.offerId===summary.offerId&&ID.test(row.offerId??'')&&row.sourceOfferId===summary.sourceOfferId
    &&/^[1-9]\d{4,31}$/.test(row.sourceOfferId??'')&&row.offerId===hash(SOURCE+':'+row.sourceOfferId).slice(0,24)
    &&row.sourceUrl===summary.sourceUrl&&row.responseUrl===row.sourceUrl&&row.observedAt===summary.observedAt&&iso(row.observedAt)
    &&row.httpStatus===summary.httpStatus&&[200,302].includes(row.httpStatus)&&summary.galleryComplete===false
    &&summary.accessChallenge===false&&summary.errorCode===null&&summary.transportErrorCode===null
    &&row.errorCode===undefined&&typeof row.contentType==='string'&&object(row.body)&&same({bytes:row.body.bytes,sha256:row.body.sha256},summary.body)
    &&natural(row.body.bytes)&&row.body.bytes<=4*MiB&&SHA.test(row.body.sha256??'')&&typeof row.body.base64==='string','record_binding');
  const bytes=Buffer.from(row.body.base64,'base64');need(bytes.length===row.body.bytes&&hash(bytes)===row.body.sha256
    &&bytes.toString('base64')===row.body.base64,'body_checksum');
  let parserErrorCode=null,parserAccepted=false,parsedImages=null;
  if(row.httpStatus===200){
    try{const gallery=parseAutoPapaSavedGallery({...row,bytes,expectedBytes:row.body.bytes,expectedSha256:row.body.sha256});
      need(isVerifiedAutoPapaGallery(gallery),'parser_authority');parserAccepted=true;parsedImages=gallery.images.length;
    }catch(error){need(/^georgia_autopapa_gallery_[a-z_]{2,80}$/.test(error?.message??''),'unexpected_parser_error');parserErrorCode=error.message;}
  }
  const scopedFacts=['georgia_autopapa_gallery_gallery_count','georgia_autopapa_gallery_gallery_slides'].includes(parserErrorCode)
    ?georgiaGalleryUnknownScopedFacts({bytes,sourceUrl:row.sourceUrl,sourceOfferId:row.sourceOfferId,expectedFailure:parserErrorCode}):null;
  return {offerId:row.offerId,sourceOfferId:row.sourceOfferId,observedAt:row.observedAt,httpStatus:row.httpStatus,
    bodyBytes:row.body.bytes,bodySha256:row.body.sha256,journalLineSha256:summary.journalLineSha256,
    classification:row.httpStatus===302?'unfollowed_redirect_unknown':parserAccepted?'saved_parser_now_accepts':'saved_parser_rejected',
    parserErrorCode,parserAccepted,parsedImages,markup:diagnostics(bytes),scopedFacts,legacyStrictCandidate:legacyCandidateIds.has(row.offerId),
    availabilityEstablished:false,inventoryRemovalAuthority:false};
}
export async function projectGalleryUnknownArchive({paths,legacyCandidateIds,pins=PINS}={}){
  const manifestBytes=await fs.readFile(paths['GENERATION.json']),evidenceBytes=await fs.readFile(paths['GALLERY_ENRICHMENT.json']);
  need(hash(manifestBytes)===pins.manifestSha256&&evidenceBytes.length===pins.evidence.bytes&&hash(evidenceBytes)===pins.evidence.sha256,'evidence_checksum');
  const manifest=JSON.parse(manifestBytes),evidence=JSON.parse(evidenceBytes),enrichment=manifest.galleryEnrichment;
  need(manifest.kind==='georgia-local-generation-v1'&&manifest.generationId===pins.generationId&&manifest.rows===pins.rows&&manifest.sourceRows===pins.rows
    &&manifest.sourceObservedAt===pins.sourceObservedAt&&manifest.pricingAsOf===pins.pricingAsOf&&manifest.pricingRuntimeSha===pins.pricingRuntimeSha
    &&enrichment?.kind==='georgia-saved-gallery-derivative-v1'&&same(enrichment.evidence,pins.evidence)&&same(enrichment.photoSource,pins.photoSource)
    &&same(enrichment.coverage,pins.coverage)&&same(manifest.files?.galleryEnrichment,pins.evidence)&&same(manifest.files.photoGallerySource,pins.photoSource)
    &&enrichment.parent?.generationId===pins.parentGenerationId&&enrichment.parent.manifestSha256===pins.parentManifestSha256
    &&enrichment.allNonImageFieldsPreserved===true&&enrichment.pricingInputsPreserved===true&&enrichment.sourceAndPricingDatesPreserved===true,'manifest_binding');
  need(evidence.version===1&&evidence.kind==='georgia-saved-gallery-evidence-v1'&&evidence.market==='georgia'&&evidence.generationId===pins.generationId
    &&evidence.parent?.generationId===pins.parentGenerationId&&evidence.parent.manifestSha256===pins.parentManifestSha256
    &&evidence.policy==='replace_verified_gallery_preserve_all_other_fields_v1'&&same(evidence.photoSource,pins.photoSource)
    &&same(evidence.coverage,pins.coverage)&&evidence.published===false&&evidence.publicationAuthority===false
    &&Array.isArray(evidence.records)&&evidence.records.length===pins.rows,'evidence_binding');
  const unknown=[],seen=new Set(),reasonCounts={},scopedFailureCounts={},httpStatuses={},sum=createHash('sha256');let index=0,totalBytes=0,complete=0,images=0;
  for await(const line of lines(paths['PHOTO_GALLERY_SOURCE.ndjson'])){
    const summary=evidence.records[index++],raw=Buffer.from(line+'\n');sum.update(raw);totalBytes+=raw.length;
    need(summary&&hash(line)===summary.journalLineSha256&&ID.test(summary.offerId??'')&&!seen.has(summary.offerId),'record_census');seen.add(summary.offerId);
    if(summary.galleryComplete===true){need(summary.httpStatus===200&&natural(summary.imageCount)&&summary.imageCount>0,'complete_summary');complete++;images+=summary.imageCount;}
    else{const row=inspectGalleryUnknownRecord(line,summary,{legacyCandidateIds});unknown.push(row);
      if(row.scopedFacts){const predicate=row.scopedFacts.firstFailingPredicate;scopedFailureCounts[predicate]=(scopedFailureCounts[predicate]??0)+1;}
      const reason=row.parserErrorCode??row.classification;reasonCounts[reason]=(reasonCounts[reason]??0)+1;httpStatuses[row.httpStatus]=(httpStatuses[row.httpStatus]??0)+1;}
  }
  need(index===pins.rows&&totalBytes===pins.photoSource.bytes&&sum.digest('hex')===pins.photoSource.sha256
    &&complete===pins.coverage.completeRows&&images===pins.coverage.images&&unknown.length===pins.coverage.retainedRows
    &&(httpStatuses[200]??0)===pins.coverage.parseFailureRows&&(httpStatuses[302]??0)===pins.coverage.httpFailureRows,'journal_census');
  unknown.sort((a,b)=>a.offerId.localeCompare(b.offerId));
  return {rows:pins.rows,verifiedCompleteRows:complete,unknownRows:unknown.length,httpStatuses,reasonCounts,scopedFailureCounts,
    legacyStrictIntersection:{rows:unknown.filter(row=>row.legacyStrictCandidate).length,
      offerIds:unknown.filter(row=>row.legacyStrictCandidate).map(row=>row.offerId),legacyCandidateRows:pins.legacyCandidateRows,
      legacyReportSha256:pins.legacyReportSha256,legacyCandidateIdsSha256:pins.legacyCandidateIdsSha256},records:unknown,
    limits:{savedBytesOnly:true,parserRejectionDoesNotProveUnavailable:true,redirectDestinationNotRetained:true,
      redirectsNotFollowed:true,legacyPhotosNotImported:true,currentAvailabilityProven:false,publicationAuthority:false,inventoryRemovalAuthority:false}};
}

export async function inspectGalleryUnknown({plan,environment=process.env,fetcher=fetch,clock=Date.now,scratch=os.tmpdir()}={}){
  checkedGalleryUnknownPlan(plan);const started=clock();let directory,reader,phase='configuration';
  const report={version:3,kind:'georgia-gallery-unknown-readonly-v3',completed:false,generationId:PINS.generationId,
    manifestSha256:PINS.manifestSha256,receiptSha256:PINS.receiptSha256,selectedFiles:[{name:'GENERATION.json',sha256:PINS.manifestSha256},PINS.evidence,PINS.photoSource],
    parserSources:PINS.parserSources,scope:{...plan.constraints,maximumGets:MAX_GETS,maximumResponseBytes:MAX_RESPONSE_BYTES,maximumElapsedMs:MAX_ELAPSED_MS}};
  try{
    const disk=await fs.statfs(scratch);need(disk.bavail*disk.bsize>=PINS.photoSource.bytes+PINS.evidence.bytes+128*MiB,'local_disk');
    directory=await fs.mkdtemp(path.join(scratch,'georgia-gallery-unknown-'));
    reader=createGalleryUnknownReader({environment,fetcher,clock});phase='restore_selected_immutable';
    const saved=await restorePrivateParserGeneration({market:'georgia',storage:reader,owner:PINS.owner,expectedReceiptSha256:PINS.receiptSha256,
      outputDirectory:path.join(directory,'generation'),names:SELECTED_FILES});
    phase='classify_saved_unknown';report.analysis=await projectGalleryUnknownArchive({paths:saved.paths,legacyCandidateIds:new Set(plan.legacyCandidateOfferIds)});
    need(clock()-started<MAX_ELAPSED_MS,'deadline');report.completed=true;
  }catch(error){const message=String(error?.message??'');report.failure={phase,errorCode:/^(?:georgia_gallery_unknown|parser_generation|parser_storage|parser_market_scope)_[a-z_]{2,100}$/.test(message)?message:'georgia_gallery_unknown_unavailable'};}
  finally{if(directory)await fs.rm(directory,{recursive:true,force:true});}
  report.observedAt=new Date(clock()).toISOString();report.elapsedMs=clock()-started;report.requests=reader?.counts()??null;return report;
}
export async function galleryUnknownMain({argv=process.argv.slice(2),root=ROOT,environment=process.env,fetcher=fetch,
  output=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
  try{
    need(argv.length===1&&['--verify','--inspect'].includes(argv[0]),'arguments');const invocation=verifyGalleryUnknownInvocation({root,environment});
    await verifyGalleryUnknownSources(root);const plan=checkedGalleryUnknownPlan(JSON.parse(await fs.readFile(path.join(root,PLAN),'utf8')));
    if(argv[0]==='--verify'){output({version:3,kind:'georgia-gallery-unknown-readonly-v3',verified:true,generationId:PINS.generationId,selectedGenerationFiles:SELECTED_FILES});return 0;}
    const report=await inspectGalleryUnknown({plan,environment,fetcher});report.invocation=invocation;output(report);return report.completed?0:1;
  }catch{output({version:3,kind:'georgia-gallery-unknown-readonly-v3',completed:false,errorCode:'georgia_gallery_unknown_unavailable'});return 1;}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])process.exitCode=await galleryUnknownMain();
