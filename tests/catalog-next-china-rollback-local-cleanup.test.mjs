import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('China rollback keeps mounts, accepted files, incomplete and altered uploads',()=>{
 const script=fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url));
 const output=execFileSync('python3',['-I','-B','-',script],{encoding:'utf8',input:String.raw`
import tempfile, importlib.util, os, sys, json
from pathlib import Path
spec=importlib.util.spec_from_file_location('release_host',sys.argv[1])
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
# Stub external authority and root ownership only for local temporary fixtures.
m.validate_plan=lambda p:None
m.verified_history=lambda v:None
m.check_mounted_reference=lambda *a:None
m.accepted_predecessor=lambda p:(dict(imageId='previous',runtimeSha='old'),dict(nonce='prev'),None)
m.deployment_identity=lambda v:('old','prev')
m.private_directory=lambda d:m.need(d.is_dir() and d.resolve()==d,'test_dir')
def regular(p,maximum=None):
 st=p.lstat()
 m.need(p.is_file() and st.st_nlink==1 and p.resolve()==p and st.st_uid==os.getuid(),'test_regular')
 return st
m.regular=regular
for case in ['success','accepted','marker','link','tamper','mounted','parent','partial','badProof','code','lock','foreign']:
 with tempfile.TemporaryDirectory() as root:
  m.BASE=Path(root)
  h=object.__new__(m.Host)
  h.directory=m.BASE/'runtime'/'china-next'/'attempt'
  h.generation=h.directory/'generation'
  h.generation.mkdir(parents=True)
  h.guard=lambda:None
  h.accepted=case=='accepted';h.switched=False;h.candidate=None
  h.lock=None if case=='lock' else 1
  h.retained={'Id':'r'}
  mode={'code':'code-update','foreign':'other'}.get(case,'generation-update')
  p=dict(mode=mode,nonce='attempt',runtimeSha='runtime',pricingRuntimeSha='price',generationId='g',generationManifestSha256='m',privateGenerationReceiptSha256='r',sourceDescriptorSha256='s',imageId='i',previousAcceptedETag='e',previousAcceptedStateSha256='a',previousAcceptedState={'current':{}},files=[])
  h.plan=p
  h.uploaded=set() if case=='partial' else m.expected_files(p)
  proof=dict(p,version=1,kind='china-host-rollback-v1',release='runtime',retainedContainerId='r',retainedImageId='previous',retainedRuntimeSha='old',retainedRunning=True,ingressRestored=True,candidateRemoved=case!='badProof')
  for name in ['details.sqlite','query.sqlite','GENERATION.json']:
   content=name.encode()
   p['files'].append(dict(name=name,bytes=len(content),sha256=m.sha(content)))
   m.new_file(h.file_path(name),content[::-1] if case=='tamper' and name=='query.sqlite' else content)
  for name,value in [('PLAN.json',p),('ROLLED_BACK.json',proof)]:m.new_file(h.directory/name,json.dumps(value).encode())
  if case=='marker':m.new_file(h.directory/'ACCEPTED.json',b'{}')
  if case=='link':os.link(h.file_path('query.sqlite'),h.directory/'other')
  def docker(method,url):
   if '?' in url:return [{'Id':'x'}] if case in ('mounted','parent') else []
   return {'Mounts':[{'Source':str(h.directory.parent if case=='parent' else h.generation)}]}
  m.docker=docker
  try:
   result=h.cleanup_failed_code_files()
   assert case in ('success','code') and result['filesDeleted']==2
   assert h.cleanup_failed_code_files()==result
   assert h.file_path('GENERATION.json').exists()
  except m.ReleaseError as e:
   assert case not in ('success','code'),e
   assert all(h.file_path(name).exists() for name in ('details.sqlite','query.sqlite'))
  print(case,'passed')
`});
 assert.equal(output.trim().split('\n').length,12);
});
