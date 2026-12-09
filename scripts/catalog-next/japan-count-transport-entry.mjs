import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const OPERATION='japan-count-transport';
export const MARKER='.github/market-runs/japan-count-transport.json';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/japan-count-transport.yml@refs/heads/main';
export function verifyFixedCountInvocation({root=ROOT,environment=process.env}={}){
 if(['SSH_PRIVATE_KEY','REGCLOUD_SSH_KEY','REGCLOUD_S3_ACCESS_KEY_ID','REGCLOUD_S3_SECRET_ACCESS_KEY',
  'AJES_API_PASSWORD','AUTH_SECRET','NEXTAUTH_SECRET'].some(key=>Object.hasOwn(process.env,key)))throw Error('count_transport_credentials_present');
 if(environment.GITHUB_ACTIONS!=='true'||environment.GITHUB_EVENT_NAME!=='push'||environment.GITHUB_WORKFLOW_REF!==WORKFLOW
  ||environment.GITHUB_JOB!=='count')throw Error('count_transport_invocation');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  if(process.argv.length!==3||process.argv[2]!=='--verify')throw Error('count_transport_arguments');
  process.stdout.write(JSON.stringify({verified:true,invocation:verifyFixedCountInvocation()})+'\n');
 }catch{
  process.stdout.write(JSON.stringify({verified:false,errorCode:'count_transport_invocation_failed'})+'\n');process.exitCode=1;
 }
}
