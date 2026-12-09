import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const MARKER='.github/market-runs/japan-drive-rules-snapshot-readonly.json';
export const OPERATION='japan-drive-rules-snapshot-readonly';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/japan-drive-rules-snapshot-readonly.yml@refs/heads/main';

export function verifyJapanDriveRulesInvocation({root=ROOT,environment=process.env}={}){
 // The credentialed worker removes these before calling the marker/Git guard.
 // The standalone workflow verifier is deliberately a pre-secret step.
 if(['REGCLOUD_S3_ACCESS_KEY_ID','REGCLOUD_S3_SECRET_ACCESS_KEY'].some(key=>Object.hasOwn(process.env,key))){
  throw Error('drive_rules_credentials_present');
 }
 if(environment.GITHUB_ACTIONS!=='true'||environment.GITHUB_EVENT_NAME!=='push'
  ||environment.GITHUB_WORKFLOW_REF!==WORKFLOW||environment.GITHUB_JOB!=='snapshot'){
  throw Error('drive_rules_invocation');
 }
 return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  if(process.argv.length!==3||process.argv[2]!=='--verify')throw Error('drive_rules_arguments');
  process.stdout.write(JSON.stringify({verified:true,invocation:verifyJapanDriveRulesInvocation()})+'\n');
 }catch{
  process.stdout.write(JSON.stringify({verified:false,errorCode:'drive_rules_invocation_failed'})+'\n');
  process.exitCode=1;
 }
}
