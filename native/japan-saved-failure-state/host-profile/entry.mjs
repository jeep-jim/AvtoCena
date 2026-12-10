import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
// Installation location: native/japan-saved-failure-state/host-profile/entry.mjs.
export const CONTROLLER_ROOT=fileURLToPath(new URL('../../../',import.meta.url));
export const OPERATION='japan-saved-failure-state';
export const MARKER='.github/market-runs/japan-saved-failure-state.json';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/japan-saved-failure-state.yml@refs/heads/main';
export async function verifySavedFailureInvocation({root=CONTROLLER_ROOT,environment=process.env}={}){
 if(['SSH_PRIVATE_KEY','REGCLOUD_SSH_KEY','REGCLOUD_S3_ACCESS_KEY_ID','REGCLOUD_S3_SECRET_ACCESS_KEY',
  'AJES_API_PASSWORD','AUTH_SECRET','NEXTAUTH_SECRET'].some(key=>Object.hasOwn(process.env,key)))throw Error('saved_failure_invocation_credentials_present');
 if(environment.GITHUB_ACTIONS!=='true'||environment.GITHUB_EVENT_NAME!=='push'||environment.GITHUB_WORKFLOW_REF!==WORKFLOW
  ||environment.GITHUB_JOB!=='count'||environment.GITHUB_RUN_ATTEMPT!=='1')throw Error('saved_failure_invocation_refused');
 const {verifyReadonlyInvocation}=await import(pathToFileURL(path.join(root,'scripts/lib/readonly-marker-invocation.mjs')).href);
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  if(process.argv.length!==3||process.argv[2]!=='--verify')throw Error('saved_failure_invocation_arguments');
  process.stdout.write(JSON.stringify({verified:true,invocation:await verifySavedFailureInvocation()})+'\n');
 }catch{process.stdout.write(JSON.stringify({verified:false,errorCode:'saved_failure_invocation_failed'})+'\n');process.exitCode=1;}
}
