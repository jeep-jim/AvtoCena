import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {verifyFixedCountInvocation,MARKER,OPERATION,WORKFLOW} from '../scripts/catalog-next/japan-drive-atomic-count-entry.mjs';
import {PROFILE,countExecutionBindingReady} from '../scripts/catalog-next/japan-drive-atomic-count-package.mjs';
import {executeFixedCount} from '../scripts/catalog-next/japan-drive-atomic-count.mjs';
const ROOT=fileURLToPath(new URL('../',import.meta.url));
const nativeRuntime=process.env.JAPAN_ATOMIC_COUNT_TEST_RUNTIME;
assert(nativeRuntime,'JAPAN_ATOMIC_COUNT_TEST_RUNTIME must name the exact native checkout');
function fixture({extraCode=false,markerChange={},eventChange={}}={}){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'japan-fixed-marker-'));
 const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],
  env:{PATH:process.env.PATH,GIT_AUTHOR_NAME:'Fixture',GIT_AUTHOR_EMAIL:'fixture@example.invalid',GIT_COMMITTER_NAME:'Fixture',GIT_COMMITTER_EMAIL:'fixture@example.invalid'}}).trim();
 git('init','--initial-branch=main');fs.writeFileSync(path.join(root,'approved.txt'),'reviewed source\n');
 git('add','.');git('commit','-m','approved');const approved=git('rev-parse','HEAD');
 fs.mkdirSync(path.dirname(path.join(root,MARKER)),{recursive:true});
 fs.writeFileSync(path.join(root,MARKER),JSON.stringify({version:1,operation:OPERATION,approvedSourceSha:approved,...markerChange}));
 if(extraCode)fs.writeFileSync(path.join(root,'unapproved.mjs'),'throw Error("changed");\n');
 git('add','.');git('commit','-m','marker');const sha=git('rev-parse','HEAD');
 const event=path.join(root,'event.json');fs.writeFileSync(event,JSON.stringify({before:approved,after:sha,ref:'refs/heads/main',created:false,deleted:false,forced:false,...eventChange}));
 const environment={GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:WORKFLOW,GITHUB_JOB:'count',
  GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
  GITHUB_SHA:sha,GITHUB_EVENT_PATH:event};
 return {root,environment,approved,sha,clean:()=>fs.rmSync(root,{recursive:true,force:true})};
}

test('only a new exact marker-only main transition admits the fixed diagnostic source',()=>{
 const f=fixture();try{const value=verifyFixedCountInvocation(f);assert.equal(value.approvedSourceSha,f.approved);assert.equal(value.sourceSha,f.sha);assert.equal(value.markerPath,MARKER);}
 finally{f.clean();}
});
test('manual events, reruns, foreign workflow/job/repository and stale transition refuse',()=>{
 const f=fixture();try{
  for(const change of [{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_WORKFLOW_REF:'other'},
   {GITHUB_JOB:'build'},{GITHUB_REF:'refs/heads/feature'},{GITHUB_REPOSITORY_ID:'1'},{GITHUB_SHA:'0'.repeat(40)}]){
   assert.throws(()=>verifyFixedCountInvocation({root:f.root,environment:{...f.environment,...change}}));
  }
 }finally{f.clean();}
 const bad=fixture({eventChange:{before:'0'.repeat(40)}});try{assert.throws(()=>verifyFixedCountInvocation(bad));}finally{bad.clean();}
});
test('the marker cannot smuggle code, SQL, a caller IP or alternate authority',()=>{
 for(const options of [{extraCode:true},{markerChange:{sql:'select 1'}},{markerChange:{ip:'8.8.8.8'}},
  {markerChange:{operation:'old-diagnostic'}},{markerChange:{approvedSourceSha:'0'.repeat(40)}}]){
  const f=fixture(options);try{assert.throws(()=>verifyFixedCountInvocation(f));}finally{f.clean();}
 }
});
test('pre-secret verification refuses inherited credentials before a Git child',()=>{
 const before=process.env.SSH_PRIVATE_KEY;process.env.SSH_PRIVATE_KEY='SYNTHETIC_PRIVATE_KEY';
 try{assert.throws(()=>verifyFixedCountInvocation({root:'/not-opened',environment:{}}),/credentials_present/);}
 finally{if(before===undefined)delete process.env.SSH_PRIVATE_KEY;else process.env.SSH_PRIVATE_KEY=before;}
});
test('credentialed entry removes the key before repeated source verification and honors the explicit execution policy',async()=>{
 const f=fixture();const environment={...f.environment,SSH_PRIVATE_KEY:'SYNTHETIC_PRIVATE_KEY'};let hostCalls=0;
 try{
  const report=await executeFixedCount({runtimeRoot:nativeRuntime,
   controllerRoot:f.root,environment,openSsh:async()=>{hostCalls++;throw Error('must not execute');}});
  const bindingReady=countExecutionBindingReady();
  const permitted=bindingReady&&(PROFILE.knownRefusedUntilMs===null||Date.now()>=PROFILE.knownRefusedUntilMs);
  assert.equal(report.sourceVerified,true);assert.equal(report.errorCode,!PROFILE.executionEnabled?'execution_disabled':!bindingReady?'permission_pending':permitted?'ssh_failed':'known_refusal');assert.equal(report.providerRequests,0);
  assert.equal(environment.SSH_PRIVATE_KEY,undefined);assert.equal(hostCalls,permitted?1:0);
 }finally{f.clean();}
});
test('workflow pins accepted native575, executes all offline gates before credentials and uploads only metadata',()=>{
 const yaml=fs.readFileSync(path.join(ROOT,'.github/workflows/japan-drive-atomic-count.yml'),'utf8');
 assert(yaml.includes('ref: '+PROFILE.acceptedServingRuntime));assert(yaml.includes("paths: ['"+MARKER+"']"));
 assert(!/workflow_dispatch|schedule:|inputs:/.test(yaml));
 const verify=yaml.indexOf('--verify-native'),secret=yaml.indexOf('SSH_PRIVATE_KEY:');assert(verify>0&&verify<secret);
 for(const name of ['japan-drive-atomic-count-package.test.mjs','japan-drive-atomic-count-runtime.test.mjs',
  'japan-drive-atomic-count-entry.test.mjs','japan-drive-atomic-count-post-transport.test.mjs','japan-drive-atomic-count-error-envelope.test.mjs','japan-drive-atomic-count-ssh.test.mjs','japan-drive-atomic-count-filesystem.test.mjs','readonly-marker-invocation.test.mjs',
  'test_atomic_count_host_contract.py'])assert(yaml.indexOf(name)>0&&yaml.indexOf(name)<secret);
 assert.match(yaml,/path: japan-drive-atomic-count-report\.json/);assert(!/REGCLOUD_S3|AJES_API_PASSWORD|AUTH_SECRET/.test(yaml));
 assert.equal((yaml.match(/secrets\./g)||[]).length,1);assert(yaml.includes('secrets.REGCLOUD_SSH_KEY'));
 const host=fs.readFileSync(path.join(ROOT,'scripts/catalog-next/japan-drive-atomic-count-host-contract.py'),'utf8');
 assert(host.includes("ACCEPTED_RUNTIME = '"+PROFILE.acceptedServingRuntime+"'"));
 assert(host.includes("ACCEPTED_IMAGE = '"+PROFILE.acceptedServingImage+"'"));
 assert(host.includes("SCOPE_SHA256 = '"+PROFILE.scopeSha256+"'"));
 assert(host.includes("EXPECTED_PROGRAM_SHA256 = '"+PROFILE.reviewedProgramSha256+"'"));
 assert.equal(typeof PROFILE.executionEnabled,'boolean');assert(host.includes('EXECUTION_ENABLED = '+(PROFILE.executionEnabled?'True':'False')));
});
