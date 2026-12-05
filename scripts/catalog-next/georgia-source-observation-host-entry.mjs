import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserSourceStorage} from './parser-source-storage.mjs';
import {GEORGIA_OBSERVATION_SOURCES,georgiaObservationRoot,
  collectGeorgiaSourceObservations,openGeorgiaSourceObservations} from './georgia-source-observation.mjs';
import {openGeorgiaObservationSsh,createGeorgiaSshObservationRequest} from './georgia-source-observation-ssh.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const GEORGIA_HOST_OBSERVATION_MARKER='.github/market-runs/catalog-next-georgia-source-host-observation.json';
export const GEORGIA_HOST_OBSERVATION_OPERATION='observe-georgia-public-listings-from-host-v1';
export const GEORGIA_HOST_OBSERVATION_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-source-host-observation.yml@refs/heads/main';
export const GEORGIA_HOST_OBSERVATION_REPORT='catalog-next-georgia-source-host-observation-report.json';
const need=(value,code)=>{if(!value)throw Error('georgia_host_observation_native_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const safe=error=>/^(?:georgia_source_observation|georgia_host_observation_native|georgia_observation_ssh|georgia_observation_host|parser_source_storage|readonly_invocation)_[a-z0-9_]{1,120}$/.test(error?.message??'')
  ?error.message:'georgia_host_observation_native_failed';

export function verifyGeorgiaHostObservationInvocation({root=ROOT,environment=process.env}={}) {
  need(environment.GITHUB_WORKFLOW_REF===GEORGIA_HOST_OBSERVATION_WORKFLOW&&environment.GITHUB_JOB==='observe'
    &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_HOST_OBSERVATION_MARKER,
    operation:GEORGIA_HOST_OBSERVATION_OPERATION});
}

/** Two fixed public GETs from the accepted production host. SSH transports raw
 * bytes only; the existing collector owns private REG retention and analysis.
 * CLI callers cannot supply a source, URL, host, old pin or publication action. */
export async function runGeorgiaHostObservation({root=ROOT,environment=process.env,createStorage=createParserSourceStorage,
  assertEnabled,collect=collectGeorgiaSourceObservations,open=openGeorgiaSourceObservations,
  openSsh=openGeorgiaObservationSsh,clock=()=>new Date().toISOString()}={}) {
  const invocation=verifyGeorgiaHostObservationInvocation({root,environment});
  const identity={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
  const report={version:1,kind:'georgia-native-host-source-observation-v1',market:'georgia',transport:'pinned_ssh',invocation,identity,
    diagnosticOnly:true,requestsPerSource:1,targetMinimumModelYear:2015,passed:false,completed:false,status:'starting',phase:'owner_controls',
    providerRequests:0,hostSourceRequestAttempts:0,hostSessions:0,storageCreateAttempts:0,observationComplete:false,sourceCompleteness:false,
    publicationAuthority:false,withdrawalAuthority:false,publicationStarted:false,marketStateWrites:0,
    hostCatalogWrites:0,runtimeChanged:false,activated:false,observations:[]};
  let session,transport,transportFailure,directory,closed=false;
  const close=async()=>{if(session&&!closed){closed=true;await session.close();}};
  try {
    const assertOwner=assertEnabled??(await import('../../apps/web/lib/catalog/collection-controls.ts')).assertCollectionEnabled;
    const disabled=new Set();let ownerFailure;
    const guard=async sourceId=>{
      need(GEORGIA_OBSERVATION_SOURCES.some(source=>source.sourceId===sourceId),'owner_scope');
      if(ownerFailure)throw ownerFailure;if(disabled.has(sourceId))return false;
      try{if(await assertOwner(sourceId)===false){disabled.add(sourceId);return false;}return true;}
      catch(error){
        if(error?.message==='collection_disabled_by_owner:'+sourceId){disabled.add(sourceId);return false;}
        ownerFailure=Error('georgia_host_observation_native_owner_unverified');throw ownerFailure;
      }
    };
    const anyOwner=async()=>{let permitted=false;
      for(const source of GEORGIA_OBSERVATION_SOURCES)permitted=await guard(source.sourceId)||permitted;
      need(permitted,'all_sources_disabled');};
    await anyOwner();report.phase='private_storage';
    const original=createStorage({market:'georgia',identity,environment});
    need(original?.root===georgiaObservationRoot(identity),'storage_scope');await original.assertPrivateBucket();
    const ownerForKey=key=>{
      need(typeof key==='string'&&key.startsWith(original.root),'storage_key');const tail=key.slice(original.root.length);
      if(['invocation.json','collection.json'].includes(tail))return null;
      const match=/^(raw|response-receipts)\/(myauto-list|autopapa-list)\/1\.(bin|json)$/.exec(tail);
      need(match&&(match[1]==='raw'?match[3]==='bin':match[3]==='json'),'storage_key');
      return GEORGIA_OBSERVATION_SOURCES.find(source=>source.route===match[2]).sourceId;
    };
    const storage={root:original.root,assertPrivateBucket:(...args)=>original.assertPrivateBucket(...args),
      read:(key,...args)=>{ownerForKey(key);return original.read(key,...args);},
      create:async(key,...args)=>{
        const sourceId=ownerForKey(key);if(sourceId)need(await guard(sourceId),'owner_disabled');else await anyOwner();
        report.storageCreateAttempts++;return original.create(key,...args);
      }};
    const requested=new Set();
    const sourceRequest=async(url,options)=>{
      const source=GEORGIA_OBSERVATION_SOURCES.find(value=>value.url===url);
      need(source&&options?.method==='GET'&&options.body===undefined&&options.redirect==='manual'
        &&options.credentials==='omit'&&options.cache===source.cache,'request_scope');
      need(same([...new Headers(options.headers)],[...new Headers(source.headers)]),'request_headers');
      need(!requested.has(source.sourceId),'request_already_attempted');
      need(await guard(source.sourceId),'owner_disabled');await original.assertPrivateBucket();
      need(await guard(source.sourceId),'owner_disabled');requested.add(source.sourceId);report.providerRequests++;
      if(transportFailure)throw transportFailure;
      if(!transport) {
        try {
          directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-host-observation-'));await fs.chmod(directory,0o700);
          need(same(invocation,verifyGeorgiaHostObservationInvocation({root,environment})),'source_changed');
          report.hostSessions++;session=await openSsh({root,directory,privateKey:environment.SSH_PRIVATE_KEY});
          transport=createGeorgiaSshObservationRequest(session);
        } catch(error) {transportFailure=error;throw error;}
      }
      // Opening SSH can take time. A fresh storage/owner observation is required
      // after that wait and before sending the only source command.
      need(await guard(source.sourceId),'owner_disabled');await original.assertPrivateBucket();
      need(await guard(source.sourceId),'owner_disabled');
      report.hostSourceRequestAttempts++;return transport(url,options);
    };
    report.phase='source_observation';
    const saved=await collect({identity,storage,assertAuthority:guard,request:sourceRequest,now:clock});
    need(saved?.observationComplete===true&&saved.diagnosticOnly===true&&saved.sourceCompleteness===false
      &&saved.publicationAuthority===false&&saved.withdrawalAuthority===false,'capture_result');
    report.phase='saved_response_readback';const verified=await open({identity,storage,expectedCollection:saved.collection});
    need(same(saved,verified),'saved_response_result');
    need(verified.observations.length===2&&verified.observations.filter(row=>row.requestAttempted).length===report.providerRequests,'request_count');
    Object.assign(report,{observationComplete:true,startedAt:verified.startedAt,observedUntil:verified.finishedAt,
      collectionReceiptSha256:verified.collection.sha256,observations:verified.observations});
    if(transportFailure)throw transportFailure;
    await anyOwner();report.phase='transport_close';await close();
    need(same(invocation,verifyGeorgiaHostObservationInvocation({root,environment})),'source_changed');
    Object.assign(report,{passed:true,completed:true,status:'observed',phase:'complete'});
  } catch(error) {report.status='failed';report.errorCode=safe(error);}
  finally {
    try{await close();}catch(error){if(report.passed){report.passed=false;report.completed=false;report.status='failed';report.errorCode=safe(error);}}
    if(directory)await fs.rm(directory,{recursive:true,force:true});
  }
  report.finishedAt=clock();return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  need(process.argv.length===3&&['--verify','--observe'].includes(process.argv[2]),'mode');
  if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({kind:'georgia-native-host-observation-invocation-v1',
    verified:true,...verifyGeorgiaHostObservationInvocation()})+'\n');
  else {
    const report=await runGeorgiaHostObservation(),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=32768,'report_size');
    await fs.writeFile(GEORGIA_HOST_OBSERVATION_REPORT,bytes,{flag:'wx',mode:0o600});
    await fs.writeFile(GEORGIA_HOST_OBSERVATION_REPORT+'.sha256',createHash('sha256').update(bytes).digest('hex')
      +'  '+GEORGIA_HOST_OBSERVATION_REPORT+'\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;
  }
}
