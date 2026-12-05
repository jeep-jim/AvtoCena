import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserSourceStorage,parserSourceRoot} from './parser-source-storage.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {MYAUTO_API_OBSERVATION_SOURCE as SOURCE,MYAUTO_API_BINDING_EVIDENCE,
  collectMyAutoApiObservation,openMyAutoApiObservation} from './georgia-myauto-api-observation.mjs';
import {openMyAutoApiObservationSsh,createMyAutoApiObservationRequest} from './georgia-myauto-api-ssh.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(value,code)=>{if(!value)throw Error('georgia_myauto_api_native_'+code);};
const safe=error=>/^(?:georgia_myauto_api_native|georgia_myauto_api_observation|georgia_myauto_api_host|georgia_myauto_api_ssh|georgia_myauto_api_schema|parser_source_storage|parser_market_reg|readonly_invocation)_[a-z0-9_]{1,110}$/.test(error?.message??'')
  ?error.message:'georgia_myauto_api_native_failed';
export const MYAUTO_API_MARKER='.github/market-runs/catalog-next-georgia-myauto-api.json';
export const MYAUTO_API_OPERATION='observe-myauto-listing-api-diagnostic-once-v1';
export const MYAUTO_API_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-myauto-api.yml@refs/heads/main';
export const MYAUTO_API_REPORT='catalog-next-georgia-myauto-api-report.json';

export function verifyMyAutoApiInvocation({root=ROOT,environment=process.env}={}) {
  need(environment.GITHUB_WORKFLOW_REF===MYAUTO_API_WORKFLOW&&environment.GITHUB_JOB==='observe'
    &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??'')
    &&Number.isSafeInteger(Number(environment.GITHUB_RUN_ID)),'workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MYAUTO_API_MARKER,operation:MYAUTO_API_OPERATION});
}

export function serializeMyAutoApiReport(report) {
  const value=JSON.stringify(report);
  need(typeof value==='string'&&Buffer.byteLength(value)<=512*1024,'report_size');
  return Buffer.from(value+'\n');
}

/** Exactly one fixed public GET. The only remote capability is observe(sourceId)
 * in the pinned Python transport. Raw response bytes are saved and read back
 * before schema diagnostics; no body can choose another request or endpoint. */
export async function runMyAutoApiObservation({root=ROOT,environment=process.env,
  createStorage=createParserSourceStorage,createControls=createParserMarketRegStorage,assertEnabled,
  collect=collectMyAutoApiObservation,open=openMyAutoApiObservation,openSsh=openMyAutoApiObservationSsh,
  clock=()=>new Date().toISOString()}={}) {
  const invocation=verifyMyAutoApiInvocation({root,environment});
  const identity={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
  const report={version:1,kind:'georgia-native-myauto-api-observation-v1',identity,invocation,
    diagnosticOnly:true,sourceCompleteness:false,responseSchemaVerified:false,
    publicationAuthority:false,withdrawalAuthority:false,providerRequests:0,hostSessions:0,
    storageReadCalls:0,storageCreateAttempts:0,marketStateWrites:0,hostCatalogWrites:0,officialFxRequests:0,
    runtimeChanged:false,activated:false,passed:false,completed:false,phase:'owner_controls',
    bindingEvidence:MYAUTO_API_BINDING_EVIDENCE,observation:null,sourceReference:null};
  let session,directory,closed=false,ownerFailure;
  const close=async()=>{if(session&&!closed){closed=true;await session.close();}};
  try {
    const fresh=()=>need(same(invocation,verifyMyAutoApiInvocation({root,environment})),'source_changed');
    if(!assertEnabled) {
      const controls=createControls({market:'georgia',environment});await controls.assertPrivateBucket();
      const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
        import('../../apps/web/lib/catalog/collection-controls.ts'),
        import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
      assertEnabled=async()=>collectionEnabled(validateCollectionControls(await controls.readControls()),SOURCE.sourceId);
    }
    const guard=async(id=SOURCE.sourceId)=>{
      need(id===SOURCE.sourceId,'owner_scope');if(ownerFailure)throw ownerFailure;
      try {need(await assertEnabled(id)!==false,'owner_disabled');fresh();return true;}
      catch(error) {
        ownerFailure=Error(error?.message==='georgia_myauto_api_native_owner_disabled'
          ||error?.message==='collection_disabled_by_owner:'+SOURCE.sourceId
          ?'georgia_myauto_api_native_owner_disabled':'georgia_myauto_api_native_owner_unverified');
        throw ownerFailure;
      }
    };
    await guard();report.startedAt=clock();report.phase='private_source';
    const original=createStorage({market:'georgia',identity,environment});
    need(original.root===parserSourceRoot('georgia',identity),'storage_scope');
    need((await original.assertPrivateBucket())?.verified===true,'private_bucket');
    const allowed=new Set(['invocation.json','collection.json','raw/myauto-list/1.bin',
      'response-receipts/myauto-list/1.json'].map(tail=>original.root+tail));
    const storage={root:original.root,assertPrivateBucket:()=>original.assertPrivateBucket(),
      read:async key=>{need(allowed.has(key),'storage_key');await guard();report.storageReadCalls++;return original.read(key);},
      create:async(key,bytes,options)=>{need(allowed.has(key)&&same(options,{ifNoneMatch:'*'}),'storage_key');
        await guard();report.storageCreateAttempts++;return original.create(key,bytes,options);}};
    let requested=false;
    const request=async(url,options)=>{
      need(url===SOURCE.url&&options?.method==='GET'&&options.redirect==='manual'&&options.credentials==='omit'
        &&options.cache==='no-store'&&options.body===undefined
        &&same([...new Headers(options.headers)],[...new Headers(SOURCE.headers)]),'request_scope');
      need(!requested,'request_repeated');await guard();
      need((await original.assertPrivateBucket())?.verified===true,'private_bucket');await guard();requested=true;
      directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-myauto-api-'));await fs.chmod(directory,0o700);
      fresh();report.hostSessions++;session=await openSsh({root,directory,privateKey:environment.SSH_PRIVATE_KEY});
      const transport=createMyAutoApiObservationRequest(session);
      need((await original.assertPrivateBucket())?.verified===true,'private_bucket');await guard();fresh();
      report.providerRequests++;return transport(url,options);
    };
    report.phase='one_public_api_get';
    const saved=await collect({identity,storage,assertAuthority:guard,request,now:clock});
    report.phase='private_readback';
    const reopened=await open({identity,storage,expectedCollection:saved.collection});
    need(same(saved,reopened)&&reopened.observations.length===1&&reopened.sourceCompleteness===false
      &&reopened.diagnosticOnly===true&&reopened.publicationAuthority===false&&reopened.withdrawalAuthority===false
      &&report.providerRequests===1,'readback');
    report.observation=reopened.observations[0];
    report.sourceReference={identity,sourceRoot:storage.root,collection:reopened.collection,
      observedAt:report.observation.observedAt,sourceCompleteness:false};
    await guard();await close();fresh();Object.assign(report,{passed:true,completed:true,phase:'complete'});
  } catch(error) {report.errorCode=safe(error);report.phase='failed';}
  finally {
    try {await close();}catch(error){report.passed=false;report.completed=false;report.errorCode=safe(error);report.phase='failed';}
    if(directory)await fs.rm(directory,{recursive:true,force:true});
  }
  report.finishedAt=clock();serializeMyAutoApiReport(report);return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  need(process.argv.length===3&&['--verify','--observe'].includes(process.argv[2]),'mode');
  if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({verified:true,...verifyMyAutoApiInvocation()})+'\n');
  else {
    const report=await runMyAutoApiObservation(),bytes=serializeMyAutoApiReport(report);
    await fs.writeFile(MYAUTO_API_REPORT,bytes,{flag:'wx',mode:0o600});
    await fs.writeFile(MYAUTO_API_REPORT+'.sha256',hash(bytes)+'  '+MYAUTO_API_REPORT+'\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify({kind:report.kind,passed:report.passed,errorCode:report.errorCode??null,
      providerRequests:report.providerRequests,httpStatus:report.observation?.httpStatus??null,
      schemaStatus:report.observation?.status??null,reportSha256:hash(bytes)})+'\n');
    if(!report.passed)process.exitCode=1;
  }
}
