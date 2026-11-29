import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,mkdirSync,copyFileSync,writeFileSync,rmSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {readPinnedSources,SOURCE_HASHES} from '../scripts/catalog-next/inspect-japan-cleanup51.mjs';

const probe=fileURLToPath(new URL('../scripts/catalog-next/inspect-japan-cleanup51-host.py',import.meta.url));
const host=fileURLToPath(new URL('../scripts/catalog-next/pinned/cleanup51-release-host.py',import.meta.url));
const policy=fileURLToPath(new URL('../scripts/regcloud-release-retention.py',import.meta.url));
const sha=value=>createHash('sha256').update(value).digest('hex');
const safe=value=>assert.doesNotMatch(JSON.stringify(value),/PRIVATE_CANARY|credential=|private\.invalid|secret\/path|"hostSource"|"policySource"|"traceback"/);
function python(args,input=''){
 const result=spawnSync('python3',['-I','-B',...args],{input,encoding:'utf8',timeout:10000,maxBuffer:128*1024});
 assert.equal(result.error,undefined);assert.equal(result.status,0,result.stderr);assert.equal(result.stderr,'');
 return result.stdout;
}
const describe=()=>{
 const directory=mkdtempSync(path.join(os.tmpdir(),'cleanup51-definition-'));
 try{
  // Preserve the exact historical CLI and its adjacent-source lookup without
  // replacing either program's pinned bytes or altering the current host.
  const copiedProbe=path.join(directory,'inspect-japan-cleanup51-host.py');
  copyFileSync(probe,copiedProbe);copyFileSync(host,path.join(directory,'release-host.py'));
  return JSON.parse(python([copiedProbe,'--describe']));
 }finally{rmSync(directory,{recursive:true,force:true});}
};

test('host definition binds the exact historical module, retention policy and prior50 identity',()=>{
 const d=describe();
 assert.equal(d.hostSourceSha256,sha(readFileSync(host)));assert.equal(d.policySourceSha256,sha(readFileSync(policy)));
 assert.equal(d.hostSourceSha256,'f3a5371efe2bd6b99105f0fa67b8aa9496ff533752bed4428b5c3c970eeb61b7');
 assert.equal(d.targetRuntimeSha,'ba3517da5d0597548d130fb8c399dc735b5c2aae');
 assert.equal(d.targetImageId,'sha256:891f08f13caf387e1adfac429fc13238f5aab5cdf39659c7dcd189f68053dff6');
 assert.equal(d.nonce,'053be953501ada18bf92a2aacc26b192');
 assert.deepEqual(d.owner,{runId:'46196707385',attempt:'1',revision:'a4aa19b04055534ddbeda443be127f11f60a941b'});
 assert.equal(d.expectedWitnessSha256,'bb3db083698ede4e298334bec5111f4d94d3ae993e5aca6de894a4ae52b0c4a9');
 assert.equal(d.inputMaxBytes,2097152);assert.equal(d.reportMaxBytes,4096);assert.equal(d.deadlineSeconds,75);
 assert.equal(d.dockerGetLimit,128);assert.equal(d.healthGetLimit,8);assert.equal(d.fileReadLimit,512);assert.equal(d.decodedReadLimit,64*1024*1024);
 assert(d.errorCodes.includes('china_host_app_image_rollback_proof'));assert(d.errorCodes.includes('china_host_docker_http_503'));
 assert(d.errorCodes.includes('cleanup51_readonly_violation'));assert(d.errorCodes.includes(null));assert(d.errorClasses.includes(null));
 assert(d.errorSites.includes(null));assert(d.errorSites.includes('select_target'));assert(d.errorSites.includes('inspect_target'));
 assert.deepEqual(d.resultStatuses,[null,'already_absent','protected','not_applicable']);
});

test('historical source replay ignores a changed live host and still rejects changed pinned bytes',async()=>{
 const directory=mkdtempSync(path.join(os.tmpdir(),'cleanup51-source-'));
 try{
  for(const [source,relative] of [[host,'scripts/catalog-next/pinned/cleanup51-release-host.py'],
   [probe,'scripts/catalog-next/inspect-japan-cleanup51-host.py'],[policy,'scripts/regcloud-release-retention.py']]){
   const target=path.join(directory,relative);mkdirSync(path.dirname(target),{recursive:true});copyFileSync(source,target);
  }
  writeFileSync(path.join(directory,'scripts/catalog-next/release-host.py'),'# Different current release transport\n');
  const sources=await readPinnedSources(directory);
  assert.equal(sha(sources.host),SOURCE_HASHES.host);assert.deepEqual(sources.host,readFileSync(host));
  writeFileSync(path.join(directory,'scripts/catalog-next/pinned/cleanup51-release-host.py'),Buffer.concat([sources.host,Buffer.from('\n')]));
  await assert.rejects(readPinnedSources(directory),/^Error: cleanup51_source_hash$/);
 }finally{rmSync(directory,{recursive:true,force:true});}
});

test('CLI rejects malformed, duplicate, excessive and unpinned inputs before any host work without echoing them',()=>{
 const base={version:1,kind:'japan-cleanup51-host-input-v1',publication:{accepted:{},intent:{}},currentState:{accepted:{},intent:{}},
  hostSource:readFileSync(host,'utf8'),policySource:readFileSync(policy,'utf8')};
 for(const input of ['PRIVATE_CANARY','{"version":1,"version":1}',JSON.stringify({...base,extra:'PRIVATE_CANARY'}),
  JSON.stringify({...base,hostSource:base.hostSource+'\n# PRIVATE_CANARY'}),JSON.stringify({...base,policySource:base.policySource+'\n'}),
  JSON.stringify(base),' '.repeat(2097153)]){
  const output=python([probe],input),r=JSON.parse(output);assert(Buffer.byteLength(output)<=4096);
  assert.equal(r.status,'failed');assert.equal(r.prepared,false);assert.equal(r.witnessSha256,null);
  assert.equal(r.locksReleased,true);assert.equal(r.hostMutations,0);assert.equal(r.sourceRequests,0);
  assert(['cleanup51_input_invalid','cleanup51_source_invalid','cleanup51_target_mismatch'].includes(r.errorCode));safe(r);
 }
});

// Actual pinned module and actual TerminalAppImageCleanup constructor/fence/
// prepare/close run here. Only private authority/history and host I/O are local
// adapters. Synthetic publication checksum is changed only in this Python test
// process; the real CLI test above proves that its production pin is enforced.
const harness=String.raw`
import copy, importlib.util, io, json, os, pathlib, signal, stat, sys, tempfile, types
spec=importlib.util.spec_from_file_location('cleanup51_probe',sys.argv[1])
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
host_source=pathlib.Path(sys.argv[2]).read_text();policy_source=pathlib.Path(sys.argv[3]).read_text()
case=sys.argv[4]
m=p.load_host(host_source)
assert m.__name__ != '__main__'
assert m.APP_IMAGE_RETENTION_POLICY_SHA256==p.POLICY_SOURCE_SHA256
calls={'open':0,'close':0,'docker':0,'health':0,'remove':0}
state={'current':{'runtimeSha':p.RETAINED_RUNTIME,'imageId':'sha256:'+'a'*64},'rollback':None}
intent={'status':'aborted','transition':'code-update','resolution':{'kind':'rolled_back'},
 'nonce':p.TARGET_NONCE,'owner':copy.deepcopy(p.TARGET_OWNER),
 'candidate':{'runtimeSha':p.TARGET_RUNTIME,'imageId':p.TARGET_IMAGE}}
publication={'accepted':{'value':state},'intent':{'value':intent}}
p.EXPECTED_WITNESS_SHA256=p.sha(p.encoded(publication))
value={'version':1,'kind':'japan-cleanup51-host-input-v1','publication':publication,
 'currentState':copy.deepcopy(publication),'hostSource':host_source,'policySource':policy_source}
image={'Id':p.TARGET_IMAGE,'Os':'linux','Architecture':'amd64',
 'Config':{'Labels':{'org.opencontainers.image.revision':p.TARGET_RUNTIME,
 'org.opencontainers.image.source':'https://github.com/jeep-jim/AvtoCena','avtocena.application':'web'}},
 'RepoTags':['avtocena-china-runtime:'+p.TARGET_RUNTIME+'-'+'b'*12],
 'RepoDigests':['avtocena-china-runtime@'+p.TARGET_IMAGE]}
m.checked_publication_view=lambda view:(state,intent)
def select(self):
 self.target={'runtimeSha':p.TARGET_RUNTIME,'imageId':p.TARGET_IMAGE}
 self.target_nonce=p.TARGET_NONCE
 self.mode='confirmed_rollback'
m.TerminalAppImageCleanup.select_target=select
m.TerminalAppImageCleanup.pin_protected=lambda self:None
m.TerminalAppImageCleanup.assert_protected=lambda self:None
m.TerminalAppImageCleanup.check_references=lambda self:None
m.TerminalAppImageCleanup.require_retired_files=lambda self:None
m.TerminalAppImageCleanup.containers=staticmethod(lambda:{})
m.TerminalAppImageCleanup.images=staticmethod(lambda:set() if case=='absent' else {p.TARGET_IMAGE})
m.CONFIG=types.SimpleNamespace(read_bytes=lambda:b'fixed ingress')
def forbidden_remove(*args):
 calls['remove']+=1
 raise AssertionError('remove must never be reached')
m.TerminalAppImageCleanup.remove=forbidden_remove
def docker(method,target,body=None):
 calls['docker']+=1
 assert method=='GET' and body is None and target=='/images/'+p.TARGET_IMAGE+'/json'
 if case=='absent':raise m.ReleaseError('china_host_docker_http_404')
 if case=='host_error':raise m.ReleaseError('china_host_app_image_retirement_incomplete')
 if case=='unknown_error':raise m.ReleaseError('PRIVATE_CANARY credential=secret')
 if case=='timeout':raise TimeoutError('PRIVATE_CANARY https://private.invalid/secret/path')
 if case=='missing':raise FileNotFoundError('PRIVATE_CANARY secret/path')
 return copy.deepcopy(image)
m.docker=docker
def response(port,route,timeout):
 calls['health']+=1
 return {'ok':True}
m.response_json=response
with tempfile.TemporaryDirectory(prefix='cleanup51-test-') as temporary:
 root=pathlib.Path(temporary);existing=root/'existing';existing.write_text('unchanged')
 fd=os.open(existing,os.O_RDONLY)
 class LocalOs:
  def __getattr__(self,key):return getattr(os,key)
  def open(self,filename,flags,*args,**kwargs):
   assert str(filename) in ['/run/lock/avtocena-staging-prepare.lock','/run/lock/avtocena-runtime-change.lock']
   calls['open']+=1
   return os.dup(fd)
  def close(self,value):calls['close']+=1;os.close(value)
  def fstat(self,value):return types.SimpleNamespace(st_mode=stat.S_IFREG|0o600,st_uid=0,st_nlink=1)
  def statvfs(self,_filename):return types.SimpleNamespace(f_bavail=100,f_frsize=4096)
 m.os=LocalOs()
 def flock(fd,operation):
  if case=='lock_failure' and calls['open']==2:raise BlockingIOError('PRIVATE_CANARY')
 m.fcntl=types.SimpleNamespace(flock=flock,LOCK_EX=2,LOCK_NB=4)
 p.load_host=lambda source:m
 if case=='guards':
  g=p.ReadOnlyGuard(m)
  def refused(work,code='cleanup51_readonly_violation'):
   try:work()
   except p.ProbeError as error:assert str(error)==code
   else:raise AssertionError('mutation was not refused')
  with g:
   for work in [lambda:m.docker('DELETE','/images/'+p.TARGET_IMAGE),
    lambda:m.docker('POST','/containers/create'),lambda:m.docker('GET','/unapproved'),
    lambda:m.docker('GET','/images/json?all=1',{}),lambda:m.TerminalAppImageCleanup.remove(None,{}),
    lambda:m.new_file(existing,b'replaced'),lambda:m.command(['/bin/true']),
    lambda:existing.write_text('replaced'),lambda:existing.unlink(),lambda:os.rename(existing,root/'moved'),
    lambda:p._audit('socket.connect',(None,('private.invalid',443))),
    lambda:p._audit('socket.connect',(None,'/run/other.sock')),
    lambda:p._audit('socket.getaddrinfo',('private.invalid',443,0,0,0)),
    lambda:m.response_json(443,'/api/health',5),lambda:m.response_json(3000,'/cars',5),
    lambda:m.response_json(3000,'/api/health',6),lambda:p._audit('subprocess.Popen',('private',))]:refused(work)
   assert calls['docker']==calls['health']==calls['remove']==0
   assert m.response_json(3000,'/api/health',5)=={'ok':True}
   p.HEALTH_GET_LIMIT=1
   refused(lambda:m.response_json(3000,'/api/health',5),'cleanup51_read_limit')
   p.DOCKER_GET_LIMIT=1
   assert m.docker('GET','/images/'+p.TARGET_IMAGE+'/json')==image
   refused(lambda:m.docker('GET','/images/'+p.TARGET_IMAGE+'/json'),'cleanup51_read_limit')
  assert existing.read_text()=='unchanged' and not (root/'moved').exists()
  result={'passed':True,'dockerCalls':calls['docker'],'healthCalls':calls['health'],'mutations':calls['remove']}
 elif case=='binding':
  for mutate in [lambda v:v['publication']['intent']['value'].update(nonce='f'*32),
    lambda v:v['publication']['intent']['value']['owner'].update(runId='1'),
    lambda v:v['publication']['intent']['value']['candidate'].update(imageId='sha256:'+'f'*64),
    lambda v:v['publication']['accepted']['value']['current'].update(runtimeSha='f'*40),
    lambda v:v['currentState'].update(other=True)]:
   wrong=copy.deepcopy(value);mutate(wrong)
   r=p.inspect(wrong);assert r['errorCode']=='cleanup51_target_mismatch' and r['witnessSha256'] is None
  assert calls['open']==calls['docker']==0
  result={'passed':True,'hostCalls':0}
 else:
  result=p.inspect(value)
  assert result['locksReleased'] is True
  assert calls['open']==calls['close']==2
  assert calls['remove']==0
  assert len(p.encoded(result))<=p.REPORT_MAX_BYTES
  assert existing.read_text()=='unchanged'
  result['testCalls']=calls
 os.close(fd)
print(json.dumps(result))
`;
const runCase=name=>JSON.parse(python(['-c',harness,probe,host,policy,name]));

test('actual pinned prepare returns eligible target and releases both locks without invoking remove',()=>{
 const r=runCase('prepared');assert.equal(r.status,'prepared');assert.equal(r.prepared,true);assert.equal(r.resultStatus,null);
 assert.equal(r.errorCode,null);assert.equal(r.errorClass,null);assert.equal(r.errorSite,null);assert.equal(r.testCalls.open,2);assert.equal(r.testCalls.close,2);
 assert.equal(r.testCalls.remove,0);assert.equal(r.locksReleased,true);safe(r);
});

test('actual already-absent prepare returns a terminal read-only observation without deletion',()=>{
 const r=runCase('absent');assert.equal(r.status,'terminal');assert.equal(r.prepared,true);assert.equal(r.resultStatus,'already_absent');
 assert.equal(r.testCalls.remove,0);assert.equal(r.testCalls.docker,1);assert.equal(r.locksReleased,true);safe(r);
});

test('closed host error, unknown host text, timeout and second-lock failure all release acquired descriptors',()=>{
 for(const [name,code,kind] of [['host_error','china_host_app_image_retirement_incomplete','ReleaseError'],
  ['unknown_error','china_host_operation_failed','ReleaseError'],['timeout','china_host_operation_failed','TimeoutError'],
  ['lock_failure','china_host_operation_failed','BlockingIOError']]){
  const r=runCase(name);assert.equal(r.status,'failed');assert.equal(r.prepared,false);assert.equal(r.errorCode,code);assert.equal(r.errorClass,kind);
  assert.equal(r.testCalls.open,2);assert.equal(r.testCalls.close,2);assert.equal(r.testCalls.remove,0);assert.equal(r.locksReleased,true);safe(r);
  assert.equal(r.errorSite,name==='lock_failure'?'prepare':'inspect_target');
 }
});

test('unexpected missing-file failure reports only the fixed pinned-frame site, never the filename or traceback',()=>{
 const r=runCase('missing');assert.equal(r.status,'failed');assert.equal(r.errorCode,'china_host_operation_failed');
 assert.equal(r.errorClass,'FileNotFoundError');assert.equal(r.errorSite,'inspect_target');
 assert.equal(r.locksReleased,true);assert.equal(r.testCalls.remove,0);safe(r);
});

test('write, unlink, process, non-GET Docker and unapproved socket/health capabilities are refused before delegates',()=>{
 assert.deepEqual(runCase('guards'),{passed:true,dockerCalls:1,healthCalls:1,mutations:0});
});

test('wrong owner, nonce, target, retained runtime or changed state fails before lock and Docker access',()=>{
 assert.deepEqual(runCase('binding'),{passed:true,hostCalls:0});
});
