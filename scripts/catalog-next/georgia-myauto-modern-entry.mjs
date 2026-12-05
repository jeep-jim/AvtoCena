import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserSourceStorage,parserSourceRoot} from './parser-source-storage.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {MYAUTO_MODERN_RESOURCES,MYAUTO_MODERN_SOURCE_ID,MYAUTO_MODERN_BROWSER_EVIDENCE,
  MYAUTO_MODERN_SCOPE_SHA256,MYAUTO_MODERN_NO_AUTHORITY,checkedMyAutoModernBrowserEvidence} from './georgia-myauto-modern-scope.mjs';
import {collectMyAutoModernObservation,openMyAutoModernObservation} from './georgia-myauto-modern-observation.mjs';
import {openMyAutoModernSsh,createMyAutoModernRequest} from './georgia-myauto-modern-ssh.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url)),hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),need=(value,code)=>{if(!value)throw Error('georgia_myauto_modern_native_'+code);};
const safe=error=>/^(?:georgia_myauto_modern_(?:native|scope|observation|analysis|host|ssh)|parser_source_storage|parser_market_reg|readonly_invocation)_[a-z0-9_]{1,110}$/.test(error?.message??'')?error.message:'georgia_myauto_modern_native_failed';
export const MYAUTO_MODERN_MARKER='.github/market-runs/catalog-next-georgia-myauto-modern.json';
export const MYAUTO_MODERN_OPERATION='capture-four-browser-observed-myauto-resources-v1';
export const MYAUTO_MODERN_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-myauto-modern.yml@refs/heads/main';
export const MYAUTO_MODERN_REPORT='catalog-next-georgia-myauto-modern-report.json';
export function verifyMyAutoModernInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_WORKFLOW_REF===MYAUTO_MODERN_WORKFLOW&&environment.GITHUB_JOB==='observe'
    &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MYAUTO_MODERN_MARKER,operation:MYAUTO_MODERN_OPERATION});
}
export async function runMyAutoModernObservation({root=ROOT,environment=process.env,createStorage=createParserSourceStorage,
  createControls=createParserMarketRegStorage,assertEnabled,collect=collectMyAutoModernObservation,open=openMyAutoModernObservation,
  openSsh=openMyAutoModernSsh,clock=()=>new Date().toISOString()}={}){
  const invocation=verifyMyAutoModernInvocation({root,environment}),identity={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
  const report={version:1,kind:'georgia-native-myauto-modern-observation-v1',identity,invocation,scopeSha256:MYAUTO_MODERN_SCOPE_SHA256,
    ...MYAUTO_MODERN_NO_AUTHORITY,providerRequests:0,maximumProviderRequests:4,autopapaRequests:0,hostSessions:0,
    storageCreateAttempts:0,marketStateWrites:0,hostCatalogWrites:0,runtimeChanged:false,activated:false,evaluatedScripts:0,
    passed:false,completed:false,phase:'browser_evidence',browserEvidence:null,observations:[],sourceReference:null};
  let session,directory,closed=false,ownerFailure,transport,sessionAttempted=false,transportFailure;
  const close=async()=>{if(session&&!closed){closed=true;await session.close();}};
  try{
    const fresh=()=>need(same(invocation,verifyMyAutoModernInvocation({root,environment})),'source_changed');
    report.browserEvidence=checkedMyAutoModernBrowserEvidence(await fs.readFile(path.join(root,MYAUTO_MODERN_BROWSER_EVIDENCE.path)));
    fresh();report.phase='owner_controls';
    if(!assertEnabled){
      const controls=createControls({market:'georgia',environment});await controls.assertPrivateBucket();
      const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
      assertEnabled=async()=>collectionEnabled(validateCollectionControls(await controls.readControls()),MYAUTO_MODERN_SOURCE_ID);
    }
    const guard=async(id=MYAUTO_MODERN_SOURCE_ID)=>{
      need(id===MYAUTO_MODERN_SOURCE_ID,'owner_scope');if(ownerFailure)throw ownerFailure;if(transportFailure)throw transportFailure;
      try{need(await assertEnabled(id)!==false,'owner_disabled');fresh();return true;}
      catch(error){ownerFailure=Error(error?.message==='georgia_myauto_modern_native_owner_disabled'
        ||error?.message==='collection_disabled_by_owner:'+MYAUTO_MODERN_SOURCE_ID?'georgia_myauto_modern_native_owner_disabled':'georgia_myauto_modern_native_owner_unverified');throw ownerFailure;}
    };
    await guard();report.startedAt=clock();report.phase='private_source';
    const original=createStorage({market:'georgia',identity,environment});
    need(original.root===parserSourceRoot('georgia',identity),'storage_scope');await original.assertPrivateBucket();
    const allowed=new Set(['invocation.json','collection.json',...MYAUTO_MODERN_RESOURCES.flatMap(resource=>[
      'raw/myauto-list/'+resource.sequence+'.bin','response-receipts/myauto-list/'+resource.sequence+'.json'])].map(tail=>original.root+tail));
    const storage={root:original.root,assertPrivateBucket:()=>original.assertPrivateBucket(),
      read:async key=>{need(allowed.has(key),'storage_key');await guard();return original.read(key);},
      create:async(key,...args)=>{need(allowed.has(key),'storage_key');await guard();report.storageCreateAttempts++;return original.create(key,...args);}};
    const request=async(url,options)=>{
      const resource=MYAUTO_MODERN_RESOURCES[report.providerRequests];
      need(resource&&url===resource.url&&options?.method==='GET'&&options.redirect==='manual'&&options.credentials==='omit'
        &&options.cache==='no-store'&&options.body===undefined&&same([...new Headers(options.headers)],[...new Headers(resource.headers)]),'request_scope');
      await guard();await original.assertPrivateBucket();await guard();
      if(!sessionAttempted){
        sessionAttempted=true;directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-myauto-modern-'));await fs.chmod(directory,0o700);
        fresh();report.hostSessions++;
        try{session=await openSsh({root,directory,privateKey:environment.SSH_PRIVATE_KEY});transport=createMyAutoModernRequest(session);}
        catch{transportFailure=Error('georgia_myauto_modern_native_transport_unavailable');throw transportFailure;}
      }
      await original.assertPrivateBucket();await guard();fresh();report.providerRequests++;
      try{return await transport(url,options);}
      catch(error){
        // A bounded ordinary request refusal/failure consumes just that resource.
        // An uncertain session/protocol failure prevents every later request.
        if(!/^georgia_myauto_modern_host_(?:request_failed|response_size|response_incomplete)$/.test(error?.message??''))
          transportFailure=Error('georgia_myauto_modern_native_transport_unverified');
        throw error;
      }
    };
    report.phase='four_public_resource_gets';const saved=await collect({identity,storage,assertAuthority:guard,request,now:clock});
    report.phase='private_readback';const reopened=await open({identity,storage:{root:storage.root,read:storage.read,assertPrivateBucket:storage.assertPrivateBucket},
      expectedCollection:saved.collection,assertAuthority:guard});
    need(same(saved,reopened)&&reopened.observations.length===4&&report.providerRequests===4
      &&reopened.sourceCompleteness===false&&reopened.diagnosticOnly===true,'readback');
    report.observations=reopened.observations;report.sourceReference={identity,sourceRoot:storage.root,collection:reopened.collection,
      scopeSha256:MYAUTO_MODERN_SCOPE_SHA256,sourceCompleteness:false};
    await guard();await close();fresh();Object.assign(report,{passed:true,completed:true,phase:'complete'});
  }catch(error){report.errorCode=safe(error);report.phase='failed';}
  finally{
    try{await close();}catch(error){report.passed=false;report.completed=false;report.errorCode=safe(error);report.phase='failed';}
    if(directory)await fs.rm(directory,{recursive:true,force:true});
  }
  report.finishedAt=clock();return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  need(process.argv.length===3&&['--verify','--observe'].includes(process.argv[2]),'mode');
  if(process.argv[2]==='--verify'){
    const invocation=verifyMyAutoModernInvocation(),browserEvidence=checkedMyAutoModernBrowserEvidence(await fs.readFile(path.join(ROOT,MYAUTO_MODERN_BROWSER_EVIDENCE.path)));
    process.stdout.write(JSON.stringify({verified:true,...invocation,browserEvidence})+'\n');
  }else{
    const report=await runMyAutoModernObservation(),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=8*1024*1024,'report_size');
    await fs.writeFile(MYAUTO_MODERN_REPORT,bytes,{flag:'wx',mode:0o600});
    await fs.writeFile(MYAUTO_MODERN_REPORT+'.sha256',hash(bytes)+'  '+MYAUTO_MODERN_REPORT+'\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify({kind:report.kind,passed:report.passed,errorCode:report.errorCode??null,providerRequests:report.providerRequests,
      resources:report.observations.map(row=>({resourceId:row.resourceId,httpStatus:row.httpStatus,bytes:row.bytes,status:row.discovery.status})),reportSha256:hash(bytes)})+'\n');
    if(!report.passed)process.exitCode=1;
  }
}
