// Read-only invocation boundary. The source compiler, inputs and target query
// are fixed in the reconstruction module; the marker selects no capabilities.
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const MARKER='.github/market-runs/japan-power56-reconstruction-readonly.json';
export const OPERATION='reconstruct-japan-power56';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/japan-power56-reconstruction-readonly.yml@refs/heads/main';

export function verifyJapanPower56Reconstruction({root=ROOT,environment=process.env}={}){
 if(environment.GITHUB_ACTIONS!=='true'||environment.GITHUB_EVENT_NAME!=='push'
  ||environment.GITHUB_WORKFLOW_REF!==WORKFLOW||environment.GITHUB_JOB!=='reconstruct')throw Error('reconstruction_invocation');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  if(process.argv.length!==3||process.argv[2]!=='--verify')throw Error('reconstruction_arguments');
  process.stdout.write(JSON.stringify({verified:true,invocation:verifyJapanPower56Reconstruction()})+'\n');
 }catch{
  process.stdout.write(JSON.stringify({verified:false,errorCode:'reconstruction_invocation_failed'})+'\n');
  process.exitCode=1;
 }
}
