import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const MARKER='.github/market-runs/japan-audi69-admission-readonly.json';
export const OPERATION='replay-japan-audi69-admission';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/japan-audi69-admission-readonly.yml@refs/heads/main';
export function verifyJapanAudi69Replay({root=ROOT,environment=process.env}={}){
 if(environment.GITHUB_ACTIONS!=='true'||environment.GITHUB_EVENT_NAME!=='push'
  ||environment.GITHUB_WORKFLOW_REF!==WORKFLOW||environment.GITHUB_JOB!=='replay')throw Error('replay_invocation');
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  if(process.argv.length!==3||process.argv[2]!=='--verify')throw Error('replay_arguments');
  process.stdout.write(JSON.stringify({verified:true,invocation:verifyJapanAudi69Replay()})+'\n');
 }catch{process.stdout.write(JSON.stringify({verified:false,errorCode:'replay_invocation_failed'})+'\n');process.exitCode=1;}
}
