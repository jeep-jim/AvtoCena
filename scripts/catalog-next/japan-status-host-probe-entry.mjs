import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const P = Object.freeze({
  repository:'jeep-jim/AvtoCena', repositoryId:'1289722938',
  workflow:'.github/workflows/japan-m4-status-host-readonly.yml',
  marker:'.github/market-runs/japan-m4-status-host-readonly.json',
  operation:'observe-japan-m4-status-host-v1',
  probe:'scripts/diagnostics/japan-status-host-readonly.py', probeSha256:'048bbb9b8172a4dba925db3068106565a223214fe5f510ae724905754d271e97',
  knownHosts:'docs/operations/regcloud-staging-known-hosts',
  knownHostsSha256:'fd37f98aab3eeb16f131fcd4033adbb56f7e9616208c2f1ab5ef7a446caa4e4c',
  verifier:'scripts/lib/readonly-marker-invocation.mjs',
  verifierSha256:'734306ad77a3f17e7dd626e6d4677c74154d4d8292e71cb4957ad832532d2307',
  report:'japan-m4-status-host-readonly.json',
});
const need=(value,code)=>{if(!value)throw Error('japan_m4_host_'+code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const git=args=>execFileSync('/usr/bin/git',['--no-optional-locks','--no-replace-objects','-c','core.fsmonitor=false',...args],
  {cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:256*1024,stdio:['ignore','pipe','pipe'],env:{PATH:'/usr/bin:/bin'}});
function pinned(file,expected){
  const entry=git(['ls-tree','-z','HEAD','--',file]);
  need(entry.startsWith('100644 blob ')&&entry.endsWith('\t'+file+'\0')&&entry.split('\0').length===2,'source');
  const fd=fs.openSync(path.join(ROOT,file),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  try {
    const before=fs.fstatSync(fd);need(before.isFile()&&before.size>0&&before.size<=65536,'source');
    const bytes=fs.readFileSync(fd),after=fs.fstatSync(fd);
    need(bytes.length===before.size&&before.dev===after.dev&&before.ino===after.ino&&before.size===after.size
      &&before.mtimeMs===after.mtimeMs&&hash(bytes)===expected&&Buffer.from(git(['show','HEAD:'+file])).equals(bytes),'source');
    return bytes;
  } finally {fs.closeSync(fd);}
}
function verify(){
  const e=process.env;
  need(e.GITHUB_ACTIONS==='true'&&e.GITHUB_REPOSITORY===P.repository&&e.GITHUB_REPOSITORY_ID===P.repositoryId
    &&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_EVENT_NAME==='push'&&e.GITHUB_RUN_ATTEMPT==='1'
    &&e.GITHUB_JOB==='observe'&&e.GITHUB_WORKFLOW_REF===P.repository+'/'+P.workflow+'@refs/heads/main'
    &&/^[1-9]\d{0,19}$/.test(e.GITHUB_RUN_ID??'')&&/^[a-f0-9]{40}$/.test(e.GITHUB_SHA??''),'invocation');
  need(git(['rev-parse','--verify','HEAD']).trim()===e.GITHUB_SHA&&git(['status','--porcelain','--untracked-files=no']).trim()==='','source');
  pinned(P.verifier,P.verifierSha256);
  const invocation=verifyReadonlyInvocation({root:ROOT,env:e,markerPath:P.marker,operation:P.operation});
  need(invocation.event==='push'&&invocation.sourceSha===e.GITHUB_SHA&&invocation.markerPath===P.marker,'invocation');
  return {invocation,probe:pinned(P.probe,P.probeSha256),hosts:pinned(P.knownHosts,P.knownHostsSha256)};
}
function observe(checked){
  const secret=process.env.SSH_PRIVATE_KEY;
  need(typeof secret==='string'&&secret.length>0&&secret.length<=16384&&!secret.includes('\0'),'credentials');
  const directory=fs.mkdtempSync(path.join(process.env.RUNNER_TEMP||os.tmpdir(),'japan-m4-readonly-'));
  try{
    const key=path.join(directory,'key'),hosts=path.join(directory,'known-hosts');
    fs.writeFileSync(key,secret+'\n',{flag:'wx',mode:0o600});fs.writeFileSync(hosts,checked.hosts,{flag:'wx',mode:0o600});
    const args=['-F','/dev/null','-T','-i',key,'-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','ForwardAgent=no',
      '-o','ClearAllForwardings=yes','-o','StrictHostKeyChecking=yes','-o','GlobalKnownHostsFile=/dev/null',
      '-o','UserKnownHostsFile='+hosts,'-o','UpdateHostKeys=no','-o','ConnectTimeout=12','-o','ServerAliveInterval=15',
      '-o','ServerAliveCountMax=3','root@151.248.113.177','/usr/bin/env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin /usr/bin/python3 -I -B -'];
    const raw=execFileSync('/usr/bin/ssh',args,{input:checked.probe,timeout:110000,killSignal:'SIGKILL',maxBuffer:128*1024,
      stdio:['pipe','pipe','pipe'],env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});
    need(raw.length>0&&raw.length<=65536,'response');
    const observation=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
    need(observation?.kind==='japan-m4-status-host-readonly-v1'&&observation.version===1&&observation.readOnly===true
      &&observation.hostMutations===0&&observation.providerRequests===0,'response');
    const report={version:1,kind:'japan-m4-status-host-observation-v1',invocation:checked.invocation,
      probeSha256:P.probeSha256,observationSha256:hash(raw),observation};
    fs.writeFileSync(path.join(ROOT,P.report),JSON.stringify(report)+'\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify(report)+'\n');
    if(observation.status==='unavailable')process.exitCode=1;
  } finally {fs.rmSync(directory,{recursive:true,force:true});}
}
try{
  need(process.argv.length===3&&['--verify','--observe'].includes(process.argv[2]),'arguments');
  const checked=verify();
  if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({verified:true,invocation:checked.invocation,probeSha256:P.probeSha256})+'\n');
  else observe(checked);
}catch{
  // Do not print exception text, child stderr, command arguments or secrets.
  process.stderr.write('japan_m4_host_observation_failed\n');process.exitCode=1;
}
