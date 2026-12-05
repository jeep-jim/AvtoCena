import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserSourceStorage,parserSourceRoot} from './parser-source-storage.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {MYAUTO_SAVED_SEARCH_DOCUMENT,readSavedMyAutoSearchDiscovery} from './georgia-myauto-discovery.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const MYAUTO_DISCOVERY_MARKER='.github/market-runs/catalog-next-georgia-myauto-discovery.json';
export const MYAUTO_DISCOVERY_OPERATION='analyze-saved-myauto-search-contract-v1';
export const MYAUTO_DISCOVERY_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-myauto-discovery.yml@refs/heads/main';
export const MYAUTO_DISCOVERY_REPORT='catalog-next-georgia-myauto-discovery-report.json';
const need=(value,code)=>{if(!value)throw Error('georgia_myauto_discovery_native_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const safe=error=>/^(?:georgia_myauto_discovery|georgia_myauto_discovery_native|parser_source_storage|parser_market_reg|readonly_invocation)_[a-z0-9_]{1,120}$/.test(error?.message??'')?error.message:'georgia_myauto_discovery_native_failed';
export function verifyMyAutoDiscoveryInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_WORKFLOW_REF===MYAUTO_DISCOVERY_WORKFLOW&&environment.GITHUB_JOB==='discover'
    &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MYAUTO_DISCOVERY_MARKER,operation:MYAUTO_DISCOVERY_OPERATION});
}
/** The CLI has no source/reference argument. The fixed reviewed document is the
 * only native input; injected dependencies/reference exist for offline tests.
 * No supplier transport, SSH module, state operation or writer is called. */
export async function runSavedMyAutoDiscovery({root=ROOT,environment=process.env,createStorage=createParserSourceStorage,
  createControls=createParserMarketRegStorage,assertEnabled,readSaved=readSavedMyAutoSearchDiscovery,
  reference=MYAUTO_SAVED_SEARCH_DOCUMENT,clock=()=>new Date().toISOString()}={}){
  const invocation=verifyMyAutoDiscoveryInvocation({root,environment});
  const report={version:1,kind:'georgia-native-myauto-search-discovery-v1',market:'georgia',invocation,
    identity:{runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha},
    diagnosticOnly:true,sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false,
    providerRequests:0,sshSessions:0,storageWrites:0,marketStateWrites:0,hostCatalogWrites:0,runtimeChanged:false,activated:false,
    passed:false,completed:false,phase:'owner_controls',sourceBinding:null,analysis:null};
  let latched=null,previousTime=-Infinity;
  const now=()=>{const value=clock(),time=Date.parse(value);need(typeof value==='string'&&Number.isFinite(time)
    &&new Date(time).toISOString()===value&&time>=previousTime,'clock');previousTime=time;return value;};
  const fresh=()=>need(same(invocation,verifyMyAutoDiscoveryInvocation({root,environment})),'source_changed');
  try{
    if(!assertEnabled){
      const controls=createControls({market:'georgia',environment});
      const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
        import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
      assertEnabled=async()=>{await controls.assertPrivateBucket();return collectionEnabled(validateCollectionControls(await controls.readControls()),'myauto_georgia_list');};
    }
    const authority=async()=>{
      if(latched)throw latched;fresh();
      try{need(await assertEnabled('myauto_georgia_list')===true,'owner_disabled');fresh();}
      catch(error){latched=Error(error?.message==='georgia_myauto_discovery_native_owner_disabled'?'georgia_myauto_discovery_native_owner_disabled':'georgia_myauto_discovery_native_owner_unverified');throw latched;}
    };
    await authority();report.startedAt=now();report.phase='saved_private_readback';
    const storage=createStorage({market:'georgia',identity:reference.identity,environment});
    need(storage?.root===parserSourceRoot('georgia',reference.identity),'source_scope');
    const readOnly=Object.freeze({root:storage.root,assertPrivateBucket:()=>storage.assertPrivateBucket(),read:key=>storage.read(key)});
    const result=await readSaved({storage:readOnly,reference,assertAuthority:authority});
    need(result?.sourceBinding&&same(result.sourceBinding.identity,reference.identity)
      &&result.sourceBinding.sourceRoot===storage.root&&result.sourceBinding.collectionSha256===reference.collectionSha256
      &&result.sourceBinding.sequence===2&&result.sourceBinding.rawSha256===reference.rawSha256&&result.sourceBinding.bytes===reference.bytes
      &&result.sourceBinding.sourceObservedAt===reference.observedAt&&result.sourceBinding.verifiedObjects===6,'result_binding');
    const analysis=result.analysis;
    need(analysis?.version===1&&analysis.kind==='georgia-saved-myauto-search-discovery-v1'&&analysis.sourceId==='myauto_georgia_list'
      &&analysis.rawSha256===reference.rawSha256&&analysis.bytes===reference.bytes&&analysis.providerRequests===0&&analysis.storageWrites===0
      &&analysis.sshSessions===0&&analysis.diagnosticOnly===true&&analysis.sourceCompleteness===false&&analysis.publicationAuthority===false
      &&analysis.withdrawalAuthority===false,'analysis_binding');
    await authority();report.sourceBinding=result.sourceBinding;report.analysis=analysis;Object.assign(report,{passed:true,completed:true,phase:'complete'});
  }catch(error){report.errorCode=safe(error);report.phase='failed';}
  report.finishedAt=now();return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  need(process.argv.length===3&&['--verify','--discover'].includes(process.argv[2]),'mode');
  if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({kind:'georgia-myauto-discovery-invocation-v1',verified:true,...verifyMyAutoDiscoveryInvocation()})+'\n');
  else{
    const report=await runSavedMyAutoDiscovery(),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=768*1024,'report_size');
    await fs.writeFile(MYAUTO_DISCOVERY_REPORT,bytes,{flag:'wx',mode:0o600});
    await fs.writeFile(MYAUTO_DISCOVERY_REPORT+'.sha256',hash(bytes)+'  '+MYAUTO_DISCOVERY_REPORT+'\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify({kind:report.kind,passed:report.passed,completed:report.completed,errorCode:report.errorCode,
      sourceBinding:report.sourceBinding,forms:report.analysis?.forms.count,controls:report.analysis?.forms.controlCount,
      scripts:report.analysis?.scripts.count,requestShapes:report.analysis?.scripts.requestShapes.length,
      providerRequests:report.providerRequests,sshSessions:report.sshSessions,storageWrites:report.storageWrites,
      reportSha256:hash(bytes)})+'\n');if(!report.passed)process.exitCode=1;
  }
}
