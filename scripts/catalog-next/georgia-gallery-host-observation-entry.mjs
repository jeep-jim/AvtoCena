import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {createPrivateParserGenerationStorage} from './parser-market-private-storage.mjs';
import {restorePrivateParserGeneration} from './parser-market-private-generation.mjs';
import {createAndVerifyParserImmutable} from './parser-market-immutable-write.mjs';
import {readGeorgiaPresentationParent} from './georgia-presentation-entry.mjs';
import {GEORGIA_GALLERY_CAPTURE_PARENT,GEORGIA_GALLERY_CAPTURE_PARENT_FILES,GEORGIA_GALLERY_CAPTURE_PRIORITY_IDS}
 from './georgia-gallery-capture-entry.mjs';
import {checkedGeorgiaGalleryTarget} from './georgia-presentation-capture.mjs';
import {AUTOPAPA_HEADERS} from './georgia-autopapa-html.mjs';
import {parseAutoPapaSavedGallery,isVerifiedAutoPapaGallery} from './georgia-autopapa-gallery.mjs';
import {GEORGIA_GALLERY_HOST_CAPTURE_SHA,galleryHostObservationBinding,openGalleryHostObservationSsh,
 createGalleryHostObservationRequest} from './georgia-gallery-host-observation-ssh.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url)),PART=8*1024**2;
export const GEORGIA_GALLERY_HOST_OBSERVATION_MARKER='.github/market-runs/catalog-next-georgia-gallery-host-observation.json';
export const GEORGIA_GALLERY_HOST_OBSERVATION_OPERATION='observe-four-saved-georgia-galleries-from-host-v1';
export const GEORGIA_GALLERY_HOST_OBSERVATION_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-gallery-host-observation.yml@refs/heads/main';
export const GEORGIA_GALLERY_HOST_OBSERVATION_REPORT='catalog-next-georgia-gallery-host-observation-report.json';
// Reuse the existing permitted raw-gallery part name under this operation's
// own immutable root. The distinct receipt kind grants no generation authority.
export const GEORGIA_GALLERY_HOST_OBSERVATION_FILE='GALLERY_SOURCE.ndjson';
export const GEORGIA_GALLERY_HOST_OBSERVATION_INPUT=Object.freeze({
 owner:Object.freeze({runId:'47975275844',attempt:'1',revision:'c0c7ed2e59c0491e1bb023cdb3aa6f1a0e712c2d'}),
 manifestSha256:GEORGIA_GALLERY_HOST_CAPTURE_SHA,rawJournalSha256:'8bd71163f2342f87e22a341ddf1b3cb6bc552876ed292119bbee7c791bb8d9da',
 rawBytes:30484,storedBytes:11262,parts:1,
});
const need=(value,code)=>{if(!value)throw Error('georgia_gallery_host_observation_'+code);};
const model=parserMarketStateModel('georgia'),scope=parserMarketScope('georgia');
const hash=value=>createHash('sha256').update(value).digest('hex'),same=(a,b)=>model.digest(a)===model.digest(b);
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)
 &&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
const safe=error=>/^(?:georgia_|parser_|readonly_invocation_)[a-z0-9_:-]{1,150}$/.test(error?.message??'')?error.message:'georgia_gallery_host_observation_failed';

export function verifyGeorgiaGalleryHostObservationInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_WORKFLOW_REF===GEORGIA_GALLERY_HOST_OBSERVATION_WORKFLOW&&environment.GITHUB_JOB==='observe'
  &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
 return verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_GALLERY_HOST_OBSERVATION_MARKER,
  operation:GEORGIA_GALLERY_HOST_OBSERVATION_OPERATION});
}

/** Restore the exact failed journal, then derive its four requests from the
 * accepted inventory. No URL is accepted from workflow inputs or a marker. */
export async function readGeorgiaGalleryHostObservationTargets({storage,parent,
 expected=GEORGIA_GALLERY_HOST_OBSERVATION_INPUT,assertAuthority=async()=>{}}){
 const root=scope.generationRoot(expected.owner),guard=async()=>need(await assertAuthority()!==false,'authority');
 await guard();need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');
 const read=await storage.read(root+'/complete.json');
 need(read?.found===true&&Buffer.isBuffer(read.data)&&read.data.length<=PART&&hash(read.data)===expected.manifestSha256,'input_manifest');
 const manifest=JSON.parse(read.data),offers=parent?.offers;
 need(manifest.version===1&&manifest.kind==='georgia-private-gallery-capture-v1'&&manifest.market==='georgia'
  &&manifest.scope==='saved_autopapa_full_census_photos_only'&&same(manifest.owner,expected.owner)
  &&same(manifest.parent,GEORGIA_GALLERY_CAPTURE_PARENT)&&manifest.completed===false&&manifest.captureComplete===false
  &&manifest.galleryCoverageComplete===false&&manifest.published===false&&manifest.publicationAuthority===false
  &&['historicalFxRequests','officialFxRequests','liveCatalogWrites','pricingCalculations','generationWrites',
   'marketStateWrites','hostRequests','otherMarketWrites','encyclopediaWrites','deletions'].every(key=>manifest[key]===0)
  &&Array.isArray(offers)&&offers.length===parent.manifest?.sourceRows&&manifest.parentRows===offers.length,'input_binding');
 const byId=new Map(offers.map(row=>[row.id,row])),priorities=manifest.priorityOfferIds;
 need(same(priorities,GEORGIA_GALLERY_CAPTURE_PRIORITY_IDS)&&priorities.every(id=>byId.has(id)),'input_priorities');
 const prioritySet=new Set(priorities),ordered=[...priorities.map(id=>byId.get(id)),...offers.filter(row=>!prioritySet.has(row.id))]
  .filter(row=>row.sourceId==='autopapa_georgia_open').map(checkedGeorgiaGalleryTarget);
 need(ordered.length===manifest.census&&new Set(ordered.map(row=>row.offerId)).size===ordered.length
  &&new Set(ordered.map(row=>row.sourceUrl)).size===ordered.length
  &&hash(JSON.stringify(ordered))===manifest.targetBindingsSha256&&manifest.nonTargetRows===offers.length-ordered.length,'input_census');
 const coverage=manifest.coverage;
 need(manifest.sourceRequests===4&&coverage?.attemptedRows===4&&coverage.unattemptedRows===ordered.length-4
  &&coverage.refusedRows===4&&same(coverage.httpStatuses,{'403':4})&&coverage.http200Rows===0&&coverage.unavailableRows===0
  &&coverage.verifiedGalleryRows===null&&coverage.verifiedImages===null&&coverage.unverifiedGalleryRows===null,'input_failure');
 need(Array.isArray(manifest.files)&&manifest.files.length===1,'input_files');
 const file=manifest.files[0];
 need(exact(file,['name','bytes','sha256','parts'])&&file.name==='GALLERY_SOURCE.ndjson'
  &&file.bytes===expected.rawBytes&&file.sha256===expected.rawJournalSha256
  &&Array.isArray(file.parts)&&file.parts.length===expected.parts&&file.parts.length===Math.ceil(file.bytes/PART),'input_file');
 const chunks=[];let stored=0;
 for(const [index,part]of file.parts.entries()){
  need(exact(part,['key','bytes','sha256','encoding','rawBytes','rawSha256'])&&['gzip','identity'].includes(part.encoding)
   &&/^[a-f0-9]{64}$/.test(part.sha256??'')&&/^[a-f0-9]{64}$/.test(part.rawSha256??'')
   &&part.key===root+'/files/GALLERY_SOURCE.ndjson/'+index+'-'+part.sha256
   &&part.rawBytes===Math.min(PART,file.bytes-index*PART),'input_part');
  await guard();const found=await storage.read(part.key);
  need(found?.found===true&&Buffer.isBuffer(found.data)&&found.data.length===part.bytes&&hash(found.data)===part.sha256,'input_part_hash');
  const raw=part.encoding==='gzip'?gunzipSync(found.data,{maxOutputLength:PART}):found.data;
  need(raw.length===part.rawBytes&&hash(raw)===part.rawSha256,'input_raw_part');chunks.push(raw);stored+=found.data.length;
 }
 const raw=Buffer.concat(chunks);need(stored===expected.storedBytes&&raw.length===file.bytes&&hash(raw)===file.sha256,'input_raw');
 need(raw.at(-1)===10,'input_lines');const lines=raw.toString('utf8').split('\n');lines.pop();need(lines.length===4,'input_lines');
 const targets=[];
 for(const [index,line]of lines.entries()){
  const row=JSON.parse(line),target=ordered[index];
  need(exact(row,['version','sourceOfferId','offerId','sourceUrl','observedAt','responseUrl','httpStatus','contentType','body'])
   &&row.version===1&&row.sourceOfferId===target.sourceOfferId&&row.offerId===target.offerId&&row.sourceUrl===target.sourceUrl
   &&row.responseUrl===target.sourceUrl&&row.httpStatus===403&&iso(row.observedAt)&&typeof row.contentType==='string'
   &&exact(row.body,['bytes','sha256','base64'])&&typeof row.body.base64==='string','input_record');
  const body=Buffer.from(row.body.base64,'base64');
  need(body.length<=4*1024**2&&body.length===row.body.bytes&&body.toString('base64')===row.body.base64
   &&hash(body)===row.body.sha256,'input_body');targets.push(target);
 }
 galleryHostObservationBinding(targets);await guard();
 return freeze({capture:structuredClone(expected),targets,census:ordered.length,parentRows:offers.length,
  targetBindingsSha256:manifest.targetBindingsSha256,selection:'exact_failed_first_batch',fullCensus:false});
}

async function saveObservationJournal({records,storage,assertAuthority}){
 const bytes=Buffer.from(records.map(row=>JSON.stringify(row)+'\n').join(''));need(bytes.length>0,'empty_observation');
 const parts=[];
 for(let offset=0;offset<bytes.length;offset+=PART){
  const raw=bytes.subarray(offset,offset+PART),packed=gzipSync(raw,{level:6}),encoding=packed.length<raw.length?'gzip':'identity';
  const data=encoding==='gzip'?packed:raw,sha256=hash(data),index=parts.length;
  const key=storage.root+'/files/'+GEORGIA_GALLERY_HOST_OBSERVATION_FILE+'/'+index+'-'+sha256;
  const result=await createAndVerifyParserImmutable({market:'georgia',key,bytes:data,assertAuthority,
   storage:{read:async(name,options)=>{try{return(await storage.getBinary(name,options)).data;}catch(error){if(error.message==='parser_private_read_missing')return null;throw error;}},
    create:(name,body,condition,options)=>storage.putBinary(name,body,'application/octet-stream',condition,options)}});
  const decoded=encoding==='gzip'?gunzipSync(result.data,{maxOutputLength:PART}):result.data;
  need(Buffer.isBuffer(result.data)&&result.data.equals(data)&&decoded.equals(raw),'observation_readback');
  parts.push({key,bytes:data.length,sha256,encoding,rawBytes:raw.length,rawSha256:hash(raw)});
 }
 return {name:GEORGIA_GALLERY_HOST_OBSERVATION_FILE,bytes:bytes.length,sha256:hash(bytes),parts};
}

/** Finite transport diagnosis, never a full census, generation or publication.
 * The host receives only committed Python and four hash-bound public targets;
 * private source data and REG credentials remain on the controller. */
export async function runGeorgiaGalleryHostObservation({root=ROOT,environment=process.env,clock=()=>new Date().toISOString(),
 createStorage=createParserMarketRegStorage,assertEnabled,restore=restorePrivateParserGeneration,
 readParent=readGeorgiaPresentationParent,readTargets=readGeorgiaGalleryHostObservationTargets,
 openSsh=openGalleryHostObservationSsh}={}){
 const invocation=verifyGeorgiaGalleryHostObservationInvocation({root,environment});
 const owner={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
 const ownRoot=scope.generationRoot(owner),inputRoot=scope.generationRoot(GEORGIA_GALLERY_HOST_OBSERVATION_INPUT.owner);
 const parentRoot=scope.generationRoot(GEORGIA_GALLERY_CAPTURE_PARENT.owner);
 need(ownRoot!==inputRoot&&ownRoot!==parentRoot,'owner_scope');
 const report={version:1,kind:'georgia-native-gallery-host-observation-v1',market:'georgia',invocation,owner,
  diagnosticOnly:true,selection:'exact_failed_first_batch',selectedRows:4,fullCensus:false,galleryCoverageComplete:false,
  passed:false,completed:false,status:'starting',phase:'owner_controls',sourceRequests:0,hostSessions:0,
  storageReadCalls:0,storageWriteCalls:0,privacyChecks:0,historicalFxRequests:0,officialFxRequests:0,
  pricingCalculations:0,generationWrites:0,marketStateWrites:0,hostCatalogWrites:0,otherMarketWrites:0,
  encyclopediaWrites:0,deletions:0,published:false,activated:false,runtimeChanged:false,publicationAuthority:false,observations:[]};
 let directory,session,closed=false;
 const close=async()=>{if(session&&!closed){closed=true;await session.close();}};
 try{
  need(path.isAbsolute(environment.RUNNER_TEMP)&&await fs.realpath(environment.RUNNER_TEMP)===environment.RUNNER_TEMP,'workspace');
  const original=createStorage({market:'georgia',environment});
  const privacy=async()=>{report.privacyChecks++;return original.assertPrivateBucket();};
  need((await privacy())?.verified===true,'private_bucket');
  let enabled=assertEnabled;
  if(!enabled){
   const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
    import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
   enabled=async id=>collectionEnabled(validateCollectionControls(await original.readControls()),id);
  }
  const state=model.createState({storage:{read:async key=>{
   need(key===model.keys.accepted,'state_read_scope');report.storageReadCalls++;return original.read(key);
  },write:async()=>{throw Error('georgia_gallery_host_observation_state_write_forbidden');}},now:clock});
  let ownerFailure;
  const guard=async()=>{
   if(ownerFailure)throw ownerFailure;
   try{
    need(same(invocation,verifyGeorgiaGalleryHostObservationInvocation({root,environment})),'source_changed');
    need(await enabled('autopapa_georgia_open')===true,'owner_disabled');
    const accepted=await state.read('accepted');need(accepted.found&&same(accepted.value.current,GEORGIA_GALLERY_CAPTURE_PARENT),'accepted_changed');
   }catch(error){ownerFailure=error;throw error;}
  };
  await guard();
  const storage={market:'georgia',assertPrivateBucket:async()=>{await guard();return privacy();},
   read:async(key,options)=>{
    scope.key(key);need(key.startsWith(parentRoot+'/')||key.startsWith(inputRoot+'/')||key.startsWith(ownRoot+'/'),'read_scope');
    await guard();report.storageReadCalls++;return original.read(key,options);
   },
   write:async(key,bytes,condition,options)=>{
    scope.immutable(key);need((key===ownRoot+'/complete.json'||key.startsWith(ownRoot+'/files/'+GEORGIA_GALLERY_HOST_OBSERVATION_FILE+'/'))
     &&exact(condition,['ifNoneMatch'])&&condition.ifNoneMatch==='*','write_scope');
    await guard();report.storageWriteCalls++;return original.write(key,bytes,condition,options);
   }};
  const privateStorage=createPrivateParserGenerationStorage({market:'georgia',owner,storage});
  directory=await fs.mkdtemp(path.join(environment.RUNNER_TEMP,'georgia-gallery-host-observation-'));
  report.phase='restore_accepted_parent';
  const restored=await restore({market:'georgia',owner:GEORGIA_GALLERY_CAPTURE_PARENT.owner,
   storage:createPrivateParserGenerationStorage({market:'georgia',owner:GEORGIA_GALLERY_CAPTURE_PARENT.owner,storage}),
   expectedReceiptSha256:GEORGIA_GALLERY_CAPTURE_PARENT.receiptSha256,outputDirectory:path.join(directory,'parent'),
   names:GEORGIA_GALLERY_CAPTURE_PARENT_FILES});
  await guard();const parent=await readParent({paths:restored.paths,reference:GEORGIA_GALLERY_CAPTURE_PARENT,receipt:restored.receipt});
  report.phase='verify_failed_journal';const input=await readTargets({storage,parent,assertAuthority:guard});
  need(same(input.capture,GEORGIA_GALLERY_HOST_OBSERVATION_INPUT)&&input.fullCensus===false
   &&input.selection==='exact_failed_first_batch'&&input.parentRows===parent.offers.length
   &&input.census===parent.offers.filter(row=>row.sourceId==='autopapa_georgia_open').length,'input_result');
  const binding=galleryHostObservationBinding(input.targets);
  report.census=input.census;report.parentRows=input.parentRows;report.inputCapture=GEORGIA_GALLERY_HOST_OBSERVATION_INPUT;
  report.phase='open_pinned_transport';await guard();need((await privacy())?.verified===true,'private_bucket');
  report.hostSessions++;session=await openSsh({root,directory,targets:binding.targets,privateKey:environment.SSH_PRIVATE_KEY});
  await guard();const request=createGalleryHostObservationRequest(session,binding.targets),records=[];
  report.phase='observe_four_details';
  for(const target of binding.targets){
   await guard();const observedAt=clock();report.sourceRequests++;
   try{
    const response=await request(target.sourceUrl,{method:'GET',headers:AUTOPAPA_HEADERS,redirect:'error',credentials:'omit',signal:AbortSignal.timeout(30000)});
    need(!response.redirected&&response.url===target.sourceUrl,'response_target');const bytes=Buffer.from(await response.arrayBuffer());
    need(bytes.length<=4*1024**2,'response_size');
    records.push({version:1,...target,observedAt,responseUrl:response.url,httpStatus:response.status,
     contentType:response.headers.get('content-type')??'',body:{bytes:bytes.length,sha256:hash(bytes),base64:bytes.toString('base64')}});
   }catch(error){
    if(!/^georgia_gallery_observation_host_(?:request_failed|response_size|response_incomplete|status)$/.test(error?.message??''))throw error;
    records.push({version:1,...target,observedAt,errorCode:safe(error)});
   }
  }
  report.phase='close_transport';await close();await guard();
  report.phase='retain_observations';const file=await saveObservationJournal({records,storage:privateStorage,assertAuthority:guard});
  const statuses={};let verifiedGalleryRows=0,verifiedImages=0,transportFailures=0;
  for(const row of records){
   let imageCount=null,errorCode=row.errorCode??null;
   if(row.body){
    statuses[row.httpStatus]=(statuses[row.httpStatus]??0)+1;
    if(row.httpStatus===200){
     try{const gallery=parseAutoPapaSavedGallery({...row,bytes:Buffer.from(row.body.base64,'base64'),
      expectedBytes:row.body.bytes,expectedSha256:row.body.sha256});need(isVerifiedAutoPapaGallery(gallery),'gallery_authority');
      imageCount=gallery.images.length;verifiedGalleryRows++;verifiedImages+=imageCount;}
     catch(error){errorCode=/^georgia_autopapa_gallery_[a-z_]+$/.test(error?.message??'')?error.message:'gallery_unverified';}
    }
   }else transportFailures++;
   report.observations.push({offerId:row.offerId,httpStatus:row.httpStatus??null,imageCount,errorCode});
  }
  const completed=records.length===4&&transportFailures===0;
  const manifest={version:1,kind:'georgia-private-gallery-host-observation-v1',market:'georgia',owner,
   parent:GEORGIA_GALLERY_CAPTURE_PARENT,inputCapture:GEORGIA_GALLERY_HOST_OBSERVATION_INPUT,
   selection:'exact_failed_first_batch',targetBindingsSha256:hash(JSON.stringify(binding.targets)),selectedRows:4,census:input.census,
   observedRows:records.length,completed,fullCensus:false,galleryCoverageComplete:false,files:[file],observedAt:clock(),
   coverage:{httpStatuses:statuses,verifiedGalleryRows,verifiedImages,transportFailures},
   sourceRequests:report.sourceRequests,historicalFxRequests:0,officialFxRequests:0,pricingCalculations:0,generationWrites:0,
   marketStateWrites:0,hostCatalogWrites:0,otherMarketWrites:0,encyclopediaWrites:0,deletions:0,published:false,publicationAuthority:false};
  const bytes=Buffer.from(JSON.stringify(manifest));await guard();need((await privacy())?.verified===true,'final_privacy');
  const key=ownRoot+'/complete.json',saved=await createAndVerifyParserImmutable({market:'georgia',key,bytes,assertAuthority:guard,
   storage:{read:async(name,options)=>{try{return(await privateStorage.getBinary(name,options)).data;}catch(error){if(error.message==='parser_private_read_missing')return null;throw error;}},
    create:(name,body,condition,options)=>privateStorage.putBinary(name,body,'application/json',condition,options)}});
  need(Buffer.isBuffer(saved.data)&&saved.data.equals(bytes),'manifest_readback');await guard();
  report.privateObservation={owner,manifestSha256:hash(bytes),rawJournalSha256:file.sha256,rawBytes:file.bytes,
   storedBytes:file.parts.reduce((sum,part)=>sum+part.bytes,0),parts:file.parts.length,durableReadbackVerified:true};
  report.coverage=manifest.coverage;report.observationComplete=completed;
  Object.assign(report,{passed:completed,completed,status:completed?'observed':'failed',phase:'complete',
   ...(completed?{}:{errorCode:'georgia_gallery_host_observation_transport_incomplete'})});
 }catch(error){report.status='failed';report.errorCode=safe(error);}
 finally{
  try{await close();}catch(error){report.passed=false;report.completed=false;report.status='failed';report.errorCode=safe(error);}
  if(directory)await fs.rm(directory,{recursive:true,force:true});
 }
 report.finishedAt=clock();return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 need(process.argv.length===3&&['--verify','--observe'].includes(process.argv[2]),'mode');
 if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({verified:true,invocation:verifyGeorgiaGalleryHostObservationInvocation(),
  captureManifestSha256:GEORGIA_GALLERY_HOST_CAPTURE_SHA,selectedRows:4,fullCensus:false})+'\n');
 else{
  const report=await runGeorgiaGalleryHostObservation(),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=65536,'report_size');
  await fs.writeFile(GEORGIA_GALLERY_HOST_OBSERVATION_REPORT,bytes,{flag:'wx',mode:0o600});
  await fs.writeFile(GEORGIA_GALLERY_HOST_OBSERVATION_REPORT+'.sha256',hash(bytes)+'  '+GEORGIA_GALLERY_HOST_OBSERVATION_REPORT+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;
 }
}
