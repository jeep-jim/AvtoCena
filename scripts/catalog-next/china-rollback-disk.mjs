import {createChinaState,createChinaStateStorage,inspectChinaPublicationState} from './china-state.mjs';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {readFileSync,writeFileSync,unlinkSync,mkdtempSync,rmdirSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {randomBytes,createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {once} from 'node:events';
const env=process.env;
assert.equal(env.GITHUB_REPOSITORY_ID,'1289722938');
assert.equal(env.GITHUB_REF,'refs/heads/main');
assert.equal(env.GITHUB_RUN_ATTEMPT,'1');
assert.equal(env.GITHUB_EVENT_NAME,'push');
assert.equal(env.GITHUB_WORKFLOW_REF,'jeep-jim/AvtoCena/.github/workflows/china-rollback-disk.yml@refs/heads/main');
const apply=env.DISK_MODE==='apply';
assert.ok(apply||env.DISK_MODE==='verify');
const dir=mkdtempSync(env.RUNNER_TEMP+'/china-local-'), key=dir+'/key';
const storage=createChinaStateStorage({environment:env,retryTransientReads:true});
const state=createChinaState({storage:{read:n=>storage.read(n),assertPrivateBucket:()=>storage.assertPrivateBucket(),compareAndSwap:(n,...args)=>{assert.equal(n,'lease');return storage.compareAndSwap(n,...args)}}});
const owner={runId:env.GITHUB_RUN_ID,attempt:'1',revision:env.GITHUB_SHA};
let lease,child,baseline;
const view=async()=>{
 const [accepted,intent]=await Promise.all(['accepted','intent'].map(k=>state.read(k)));
 assert.equal(inspectChinaPublicationState({accepted,intent}).status,'resolved');
 assert.equal(intent.value.status,'committed');
 assert.ok(accepted.value.current&&accepted.value.rollback&&!accepted.value.pending);
 const id=[accepted.sha256,intent.sha256,accepted.etag,intent.etag].join('/');
 if(baseline)assert.ok(baseline===id);else baseline=id;
 return {accepted,intent};
};
async function authority(){
 const observed=await state.read('lease');
 assert.ok(observed.sha256===lease.sha256&&observed.etag===lease.etag&&observed.value.status==='held');
 assert.ok(Date.parse(lease.value.expiresAt)>Date.now()+120000);
 if(Date.parse(lease.value.expiresAt)<Date.now()+600000)lease=await state.renewLease({lease,expiresAt:new Date(Date.now()+900000).toISOString()});
 return {view:await view(),lease};
}
async function run(){
 try{
  assert.ok((await storage.assertPrivateBucket()).verified);
  await view();
  const previous=await state.read('lease');
  assert.equal(previous.value?.status,'released');
  lease=await state.acquireLease({previous,owner,nonce:randomBytes(16).toString('hex'),expiresAt:new Date(Date.now()+900000).toISOString()});
  await authority();
  console.log('verified_current_and_rollback');
  writeFileSync(key,env.SSH_PRIVATE_KEY+'\n',{mode:0o600,flag:'wx'});
  const source=['release-host.py','china-rollback-disk.py'].map(p=>readFileSync(new URL(p,import.meta.url),'utf8')).join('\n')+'\nrun_retirement('+(apply?'True':'False')+')\n';
  const pack=gzipSync(source),digest=createHash('sha256').update(pack).digest('hex');
  const cmd=`/usr/bin/env -i PATH=/usr/bin:/bin /usr/bin/python3 -I -B -u -c 'import gzip,hashlib,sys;data=sys.stdin.buffer.read(${pack.length});assert hashlib.sha256(data).hexdigest()=="${digest}";__name__="maintenance";exec(compile(gzip.decompress(data),"<reviewed>","exec"))'`;
  child=spawn('ssh',['-T','-i',key,'-o','IdentitiesOnly=yes','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile=docs/operations/regcloud-staging-known-hosts','-o','ConnectTimeout=15','-o','ServerAliveInterval=15','-o','ServerAliveCountMax=3','root@151.248.113.177',cmd],{env:{PATH:env.PATH},stdio:['pipe','pipe','ignore']});
  const closed=once(child,'close');
  child.stdin.on('error',()=>child.kill());
  const lines=createInterface({input:child.stdout});
  child.stdin.write(pack);
  let count=0,removed=0;
  for await(const line of lines){
   if(line==='authority'){child.stdin.write(JSON.stringify(await authority())+'\n');continue;}
   const row=JSON.parse(line);
   assert.equal(row.index,count++);
   if(row.blocked){console.log('blocked',row.index,/^[a-zA-Z0-9_]+$/.test(row.blocked)?row.blocked:'unknown',Number(row.line));throw Error('blocked');}
   assert.ok([row.verified,row.removed,row.free,row.before].every(Number.isSafeInteger));
   assert.equal(row.removed,apply?row.verified:0);
   removed+=row.removed;
   console.log(JSON.stringify({index:row.index,verified:row.verified,removed:row.removed,free:row.free,before:row.before}));
  }
  assert.equal((await closed)[0],0);assert.equal(count,5);
  await authority();console.log('verified_complete',count,'bytes_removed',removed);
 }finally{
  child?.stdin.destroy();if(child&&child.exitCode===null)child.kill();
  try{unlinkSync(key)}catch{}rmdirSync(dir);
  if(lease){await state.releaseLease({lease});console.log('lease_released');}
 }
}
run().catch(e=>{console.error('retention_stopped',/^(china_state_|china_host_)[a-z_]+$/.test(e.message)?e.message:e.name,e.stack?.match(/china-rollback-disk\.mjs:(\d+)/)?.[1]);process.exitCode=1;});
