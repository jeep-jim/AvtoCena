import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createGeorgiaRetainedReader,captureGeorgiaRetainedMyAuto} from './georgia-retained-provider.mjs';
export const MARKER='.github/market-runs/georgia-retained-provider-readonly.json';
export const OPERATION='inspect-georgia-retained-provider-v1';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-retained-provider.yml@refs/heads/main';
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const need=(value,code)=>{if(!value)throw Error('georgia_retained_'+code);};
export function verifyGeorgiaRetainedInspection({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect','workflow');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 need(process.argv.length===3&&['--verify','--inspect'].includes(process.argv[2]),'mode');
 const invocation=verifyGeorgiaRetainedInspection();
 if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({verified:true,invocation})+'\n');
 else {let report;
  try{const storage=createGeorgiaRetainedReader();const result=await captureGeorgiaRetainedMyAuto({storage,
   assertAuthority:()=>need(JSON.stringify(verifyGeorgiaRetainedInspection())===JSON.stringify(invocation),'native_changed')});
   report={...result.summary,invocation,storageGetRequests:storage.getRequestCount()};}
  catch(error){report={version:1,kind:'georgia-retained-myauto-availability-v1',completed:false,invocation,
   errorCode:/^(?:georgia_retained|readonly_invocation|china_private)_[a-z0-9_]+$/.test(error?.message??'')?error.message:'georgia_retained_failed',
   storageWrites:0,sourceRequests:0,officialFxRequests:0,publicationAuthority:false};process.exitCode=1;}
  process.stdout.write(JSON.stringify(report,null,2)+'\n');}
}
