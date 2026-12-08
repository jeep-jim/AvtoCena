import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const hostFile = fileURLToPath(new URL('../scripts/catalog-next/release-host.py', import.meta.url));
// Exact public CODE125/run47975053662 artifact16130773893 JSON bytes and the
// approved 5259 serving plan, gzip-compressed to keep this fixture self-contained.
// No Git history, network, native checkout, image archive, or downloaded code is
// needed by early CI. Private state/nonces, Docker, and host filesystem are synthetic.
const fixture = {"image":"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","storage":"H4sIAAAAAAACA7WTz27bMAzG732KIucto0j93XEYBuy67QUokWqNJnZgO8WKYe8+OsHW9AF2kumP/En6SP26u7/fPeu8DNO4+3jv3m3x0zCKBbv2OIz8fjjyg75f1mne1me3u+Rc/n69pC2PjCF+zNjUBw61BCkhQMeYXKuIFTsmTZhydyHVHlIquaSKuUTF6qFRUCpXbpvGPjx8vyA3uC8QMjtOTLVVACmRNBRPIDWIqkN1wpQ5oJMWEZx3lZulRtFAfKXO07R+WV6pASW52hRSh6QBoANDoRQ9cS01uqiJQiSSHB1XZpSqQt1XdMagK/V04LVP83EjHobx/PMDHyX6q3jkcei6rP/Ho1XH9dPLqovBMRQCX1K6iOfxxO1J5a/qXCouBxfwIq/Tyod/mqdsBjssV5fO4zoc1WzajhxDidzULpSQQmffWobqc5PiXSdQn1NuGXe3tT9m1a0Yo+TiQc2ynKwg9ugVpQfrkJbocgesxdU3xZ+H3l97ZJaQdleKr8HFmitITmDekYERs27zEIhik9SrHc/XjgyQk7NLxXxF82xT/Ky3XiFSzLfi654oYpuytJBiomjMUpUCkLMRAGuNgAiqIYRqsiim2jCwcuvVq9y8jW/adDitN2wbY7VvdZEgAcTKMWZwdvySIAh78mhmgScbBxUkny0R1ZwKXeOVXc/DQXQ24C8L3zzeHZa9219n0wSZ7Wpb4m6y9cAvfXkr/Xg5XXo1TPttongYdZb9MvJpeZzWVee9PXYr+H33++4P3yhGECgEAAA=","serving":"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"};
const harness = String.raw`import base64,copy,gzip,importlib.util,json,os,pathlib,stat,sys,tempfile,types
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
case=sys.argv[2]
code125=True
fixture=json.load(sys.stdin)
image_receipt_raw=gzip.decompress(base64.b64decode(fixture['image']))
storage_raw=gzip.decompress(base64.b64decode(fixture['storage']))
serving_raw=gzip.decompress(base64.b64decode(fixture['serving']))
assert len(image_receipt_raw)==60492 and m.sha(image_receipt_raw)=='28a1e256e16307006ba66801cd79705da434287d0432b2ed23483072e02b5fe6'
assert m.sha(storage_raw)=='f659f0d1fa848cab8ec8c07a48769d0166cb45e083600716e79a84b9a63db32b'
assert m.sha(serving_raw)=='a3d00fbd7f6b24ea1757e3907df5469fdbb04acbcc720b86d83cbc7b8128a9eb'
image_receipt=json.loads(image_receipt_raw);storage_proof=json.loads(storage_raw);serving=json.loads(serving_raw)
assert m.canonical_sha(serving)==m.JAPAN_DRIVE_CODE125_SERVING_PLAN_SHA256
assert m.JAPAN_DRIVE_CODE125_APPROVED_SOURCE_SHA=='52593aa79e0520e308a5bd55f492e6fa47e92e36'
assert m.JAPAN_DRIVE_CODE125_OWNER=={'runId':'47975053662','attempt':'1','revision':'c81602590c71042707bcc327aba9fa11f6f9951e'}
assert image_receipt['georgiaLocalReviewedSource']==m.JAPAN_DRIVE_CODE125_SOURCE_PROOF
assert image_receipt['runtimeFiles']==serving['runtimeFiles'] and len(image_receipt['runtimeFiles'])==123
assert storage_proof['imageReceiptSha256']==m.sha(image_receipt_raw)
# Model the next active, direct-f0 candidate without changing the historical
# constants. No test grants deployment permission to the failed CODE125 image.
m.JAPAN_DRIVE_EXACT_SOURCE_PROOF={**m.JAPAN_DRIVE_EXACT_SOURCE_PROOF,
 'runtimeSha':'7'*40,'runtimeTree':'8'*40,'runtimeDiffSha256':'9'*64}
assert m.japan_drive_binding_ready()
active_japan_profile=copy.deepcopy(m.JAPAN_DRIVE_EXACT_SOURCE_PROOF)
rollback=True
if case=='strict_deploy':case='already_absent'
def forbidden(*a,**k):raise AssertionError('external I/O forbidden')
def refused(fn,part=None):
 try:fn()
 except m.ReleaseError as error:
  if part is not None:assert part in str(error),str(error)
 else:raise AssertionError('required refusal')
def obs(value,name):
 return {'found':True,'etag':'"'+name+'"','sha256':m.canonical_sha(value),'value':copy.deepcopy(value)}
policy=pathlib.Path(sys.argv[1]).parent.parent/'regcloud-release-retention.py'
policy_raw=policy.read_bytes()
assert m.sha(policy_raw)==m.APP_IMAGE_RETENTION_POLICY_SHA256
with tempfile.TemporaryDirectory() as temp:
 root=pathlib.Path(temp);root.chmod(0o700);m.BASE=root/'releases';m.BASE.mkdir(mode=0o700)
 m.CONFIG=root/'nginx';m.CONFIG.write_bytes(b'location / {\n proxy_pass http://127.0.0.1:3004;\n}\n')
 original_ingress=m.CONFIG.read_bytes()
 locks={}
 for name in ('avtocena-staging-prepare','avtocena-runtime-change'):
  locks['/run/lock/'+name+'.lock']=root/(name+'.lock');locks['/run/lock/'+name+'.lock'].write_bytes(b'')
 real_open=m.os.open
 m.os.open=lambda name,*a,**kw:real_open(locks.get(str(name),name),*a,**kw)
 real_fstat=m.os.fstat;lock_inodes={(p.stat().st_dev,p.stat().st_ino) for p in locks.values()}
 def fstat(fd):
  value=real_fstat(fd)
  if (value.st_dev,value.st_ino) in lock_inodes:
   return types.SimpleNamespace(**{key:0 if key=='st_uid' else getattr(value,key) for key in dir(value) if key.startswith('st_')})
  return value
 m.os.fstat=fstat
 def regular(p,maximum=None):
  value=p.lstat()
  m.need(p.resolve().is_relative_to(root) and stat.S_ISREG(value.st_mode) and value.st_nlink==1 and not p.is_symlink(),'fixture_regular')
  if maximum is not None:m.need(value.st_size<=maximum,'fixture_size')
  return value
 m.regular=regular
 m.private_directory=lambda p:m.need(p.resolve().is_relative_to(root) and p.is_dir() and not p.stat().st_mode&0o022,'fixture_directory')
 m.subprocess.run=forbidden
 retained_runtime=image_receipt['retainedRuntime'] if code125 else 'b'*40
 m.health=lambda port,runtime:m.need(port==3004 and runtime==retained_runtime,'fixture_health')
 pricing=image_receipt['pricingRuntimeSha'] if code125 else 'c'*40
 baseline='32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59'
 def write(p,raw):
  p.write_bytes(raw);p.chmod(0o400)
 def rewrite(p,raw):
  p.chmod(0o600);write(p,raw)
 def descriptor(name,raw):
  return {'name':name,'bytes':len(raw),'sha256':baseline if name=='accepted-speed-baseline.json' else m.sha(raw),
   'compressedBytes':len(raw)+10,'compressedSha256':'d'*64}
 def deployment(runtime,image,run,nonce,previous=None,failed=False,source=None):
  directory=m.BASE/runtime/'china-next'/nonce;directory.mkdir(mode=0o700,parents=True)
  for p in (directory.parent.parent,directory.parent):p.chmod(0o700)
  (directory/'generation').mkdir(mode=0o700)
  generation={'version':1,'kind':'china-local-generation-v1','market':'china','generationId':'gen_china_'+str(run)+'_1',
   'runtimeSha':pricing,'prepared':True,'rows':10,'source':{'cursor':run,'sourceObservedAt':'2026-11-26T00:00:00Z'}}
  if source is not None:generation=copy.deepcopy(source['generation'])
  raw=m.json_bytes(generation);manifest_sha=m.sha(raw)
  mode='code-update' if failed else 'generation-update' if previous else None
  plan={'version':1,'market':'china','retainedRuntime':previous['value']['current']['runtimeSha'] if previous else m.RETAINED,
   'runtimeSha':runtime,'pricingRuntimeSha':pricing,'runtimeTree':'d'*40,'controllerSha':'e'*40,'runtimeDiffSha256':'f'*64,
   'servingCalculationVersion':m.CALCULATION,'generationId':generation['generationId'],'generationManifestSha256':manifest_sha,
   'privateGenerationReceiptSha256':source['reference']['receiptSha256'] if source else m.sha(('receipt'+str(run)).encode()),
   'sourceDescriptorSha256':source['reference']['sourceDescriptorSha256'] if source else m.sha(('source'+str(run)).encode()),
   'imageId':image,'nonce':nonce}
  if mode:
   plan.update(mode=mode,previousAcceptedState=copy.deepcopy(previous['value']),previousAcceptedETag=previous['etag'],
    previousAcceptedStateSha256=previous['sha256'])
  if failed:plan.update(codeScope=m.PHOTO_CODE_SCOPE,codeSourcePlanSha256=m.sha((source['directory']/'PLAN.json').read_bytes()),
    codeSourceOracleSha256=m.sha((source['directory']/'acceptance.json').read_bytes()))
  if failed and code125:
   # Actual old runtime/build bytes; only the private state/nonce/data records are synthetic.
   plan.update(runtimeTree=image_receipt['runtimeTree'],runtimeDiffSha256=image_receipt['runtimeDiffSha256'],
    controllerSha='c81602590c71042707bcc327aba9fa11f6f9951e',codeScope='catalog-georgia-local-v1',
    acceptancePolicy='georgia-functional-observed-timing-v1',codeImageStorageProof=copy.deepcopy(storage_proof),
    georgiaTarget={'generationId':'gen_georgia_124_1','manifestSha256':'a'*64},
    preservedGreenTarget={'generationId':'gen_green_124_1','manifestSha256':'a'*64},
    preservedKoreaTarget={'generationId':'gen_korea_100_1','manifestSha256':'b'*64},
    preservedUaeTarget={'generationId':'gen_uae_100_1','manifestSha256':'c'*64},
    georgiaBundledKnowledge={'version':1,'kind':'georgia-accepted-bundled-knowledge-v1',
     'runtimeSha':m.GEORGIA_BUNDLED_RUNTIME,'runtimeTree':m.GEORGIA_BUNDLED_RUNTIME_TREE,
     'imageId':m.JAPAN_DRIVE_CODE125_RETAINED_IMAGE,
     'gitInventorySha256':m.GEORGIA_BUNDLED_GIT_INVENTORY_SHA256,'receiptSha256':'a'*64,
     'files':250,'bytes':250,'verifiedArchiveFiles':270,'verifiedArchiveBytes':270,'archivesRead':7,
     'rootFilesystemReadOnly':False,'mountOverridesPresent':False,'filesystemEqualityVerified':True})
  files={}
  for name in m.described_files(plan):
   files[name]=image_receipt_raw if failed and code125 and name=='image-receipt.json' else raw if name=='GENERATION.json' else ('immutable '+str(run)+' '+name).encode()
   write((directory/'generation' if name in m.GENERATION_FILES else directory)/name,files[name])
  plan['files']=[descriptor(name,content) for name,content in files.items()]
  if failed and code125:
   # The large archive is already retired; preserve its genuine descriptor without creating it.
   archive=next(row for row in plan['files'] if row['name']=='image.tar')
   archive.update(bytes=image_receipt['bytes'],sha256=image_receipt['sha256'])
  plan_raw=m.json_bytes(plan);write(directory/'PLAN.json',plan_raw)
  if failed and code125:
   refused(lambda:m.validate_plan(plan),'georgia_code_identity')
   refused(lambda:m.validate_plan({**plan,'terminal_japan_drive':True}),'georgia_code_identity')
   refused(lambda:m.validate_terminal_rollback_plan(plan),'japan_code125_terminal_history_owner')
  else:m.validate_plan(plan)
  reference={'market':'china','generationId':generation['generationId'],
   'owner':copy.deepcopy(source['reference']['owner']) if source else {'runId':str(run),'attempt':'1','revision':runtime},
   'receiptSha256':plan['privateGenerationReceiptSha256'],'sourceDescriptorSha256':plan['sourceDescriptorSha256'],
   'generationManifestSha256':manifest_sha,'sourceCursor':generation['source']['cursor'],
   'sourceObservedAt':generation['source']['sourceObservedAt'],'runtimeSha':runtime,'pricingRuntimeSha':pricing,'imageId':image}
  if not failed:
   speed=m.json_bytes({'release':runtime,'passed':True,'browserPassed':True,'speedGuard':{'passed':True}})
   detail=m.json_bytes({'kind':'china-browser-details-v1','release':runtime,'nonce':nonce,'passed':True,
    'generationManifestSha256':manifest_sha,'precedingSpeedReportSha256':m.sha(speed)})
   write(directory/'BROWSER_SPEED.json',speed);write(directory/'BROWSER_DETAILS.json',detail)
   receipt={'version':1,'kind':'china-host-acceptance-v1','release':runtime,'pricingRuntimeSha':pricing,'imageId':image,
    'generationId':reference['generationId'],'generationManifestSha256':manifest_sha,
    'privateGenerationReceiptSha256':reference['receiptSha256'],'sourceDescriptorSha256':reference['sourceDescriptorSha256'],
    'sourceCursor':reference['sourceCursor'],'sourceObservedAt':reference['sourceObservedAt'],'nonce':nonce,
    'acceptedAt':'2026-11-26T01:00:00Z','retainedContainerId':'0'*64,
    'browser':{'release':runtime,'nonce':nonce,'passed':True,'functionalPassed':True,'speedPassed':True,
     'reportSha256':m.sha(speed+detail),'speedReportSha256':m.sha(speed),'detailsReportSha256':m.sha(detail)}}
   if previous:receipt.update(retainedImageId=previous['value']['current']['imageId'])
   receipt_raw=m.json_bytes(receipt);write(directory/'ACCEPTED.json',receipt_raw)
   reference['proof']={'kind':'china-accepted-proof-v1','hostReceiptBase64':base64.b64encode(receipt_raw).decode(),
    'hostReceiptSha256':m.sha(receipt_raw)}
  return {'reference':reference,'directory':directory,'nonce':nonce,'plan':plan,'generation':generation}
 image_a='sha256:f46f9894861ebc10842cd8713612782c0facbec0782120f39d098841c1ce5c60';image_b=m.JAPAN_DRIVE_CODE125_RETAINED_IMAGE
 image_f=image_receipt['imageId'] if code125 else 'sha256:'+'3'*64
 if case=='shared_image':image_a=image_b
 a=deployment('eaf038b01410a29b6f209473ce8eec7b06fd3130',image_a,101,'1'*32)
 b=deployment(retained_runtime,image_b,102,'2'*32)
 # An already accepted historical B and its rollback A; the new C is the exact
 # successor whose plan/private intent bind this complete observation.
 previous={'version':1,'kind':'china-accepted-state-v1','market':'china','revision':3,'current':b['reference'],
  'rollback':a['reference'],'pending':None,'commit':{'nonce':b['nonce'],'acceptedAt':'2026-11-26T01:00:00Z','intentSha256':'4'*64}}
 previous=obs(previous,'before')
 target=deployment(image_receipt['runtimeSha'] if code125 else 'f'*40,image_f,102,'4'*32,previous,True,b) if rollback else a
 current=b if rollback else deployment(retained_runtime,image_b,103,'3'*32,previous)
 candidate=copy.deepcopy(target['reference'] if rollback else current['reference']);candidate.pop('proof',None)
 pending={'version':1,'kind':'china-publication-intent-v1','market':'china','revision':4,
  'owner':copy.deepcopy(m.JAPAN_DRIVE_CODE125_OWNER),'createdAt':'2026-11-26T01:00:00Z',
  'nonce':target['nonce'] if rollback else current['nonce'],'candidate':candidate,'previous':previous,'status':'pending','resolution':None}
 if rollback:
  pending['transition']='code-update'
  receipt={'version':1,'kind':'china-host-rollback-v1','release':candidate['runtimeSha'],'nonce':target['nonce'],
   'pricingRuntimeSha':pricing,'generationId':candidate['generationId'],'generationManifestSha256':candidate['generationManifestSha256'],
   'privateGenerationReceiptSha256':candidate['receiptSha256'],'sourceDescriptorSha256':candidate['sourceDescriptorSha256'],
   'imageId':candidate['imageId'],'previousAcceptedETag':previous['etag'],'previousAcceptedStateSha256':previous['sha256'],
   'retainedRuntimeSha':b['reference']['runtimeSha'],'retainedImageId':b['reference']['imageId'],
   'retainedContainerId':'5'*64,'rolledBackAt':'2026-11-26T01:00:00Z',
   'retainedRunning':True,'candidateRemoved':True,'ingressRestored':True}
  rollback_raw=m.json_bytes(receipt);write(target['directory']/'ROLLED_BACK.json',rollback_raw)
  cleanup={'version':1,'kind':'china-failed-code-bulk-cleanup-v1','runtimeSha':candidate['runtimeSha'],'nonce':target['nonce'],
   'planSha256':m.file_sha(target['directory']/'PLAN.json'),'rollbackSha256':m.sha(rollback_raw),
   'completed':True,'protectedDeploymentsPreserved':True,'imagesDeleted':0,'directoriesDeleted':0}
  write(target['directory']/'FAILED_CODE_CLEANUP.json',m.json_bytes(cleanup))
  state={**previous['value'],'revision':5,'pending':None}
  accepted=obs(state,'accepted')
  intent={**pending,'status':'aborted','resolution':{'kind':'rolled_back','at':'2026-11-26T01:00:00Z',
   'acceptedETag':accepted['etag'],'acceptedSha256':accepted['sha256'],'hostReceiptSha256':None,
   'rollbackProof':{'kind':'china-rollback-proof-v1','hostRollbackBase64':base64.b64encode(rollback_raw).decode(),
    'hostRollbackSha256':m.sha(rollback_raw)}}}
  protected=[b,a]
 else:
  state={'version':1,'kind':'china-accepted-state-v1','market':'china','revision':5,'current':current['reference'],
   'rollback':b['reference'],'pending':None,'commit':{'nonce':current['nonce'],'acceptedAt':'2026-11-26T01:00:00Z',
    'intentSha256':m.canonical_sha(pending),'previousETag':previous['etag'],'previousStateSha256':previous['sha256']}}
  accepted=obs(state,'accepted')
  intent={**pending,'status':'committed','resolution':{'kind':'accepted','at':'2026-11-26T01:00:00Z',
   'acceptedETag':accepted['etag'],'acceptedSha256':accepted['sha256'],
   'hostReceiptSha256':current['reference']['proof']['hostReceiptSha256']}}
  protected=[current,b]
 publication={'accepted':accepted,'intent':obs(intent,'intent')}
 original_publication=copy.deepcopy(publication)
 if code125:
  refused(lambda:m.read_outcome({'runtimeSha':target['reference']['runtimeSha'],'nonce':target['nonce']},verify_current=False),'georgia_code_identity')
 for file in target['plan']['files']:
  if file['name'] in m.HOST_BULK_FILES:
   (target['directory'] if file['name']=='image.tar' else target['directory']/'generation').joinpath(file['name']).unlink()
 def container(ref,nonce,identity,port,running=True):
  return {'Id':identity,'Image':ref['imageId'],'Config':{'Labels':{'avtocena.china.nonce':nonce},
   'Env':['AVTOCENA_RELEASE_SHA='+ref['runtimeSha'],'AVTOCENA_CALCULATION_VERSION='+m.CALCULATION,
    'CATALOG_CHINA_LOCAL_RUNTIME_SHA='+ref['pricingRuntimeSha'],'CATALOG_CHINA_LOCAL_MANIFEST_SHA256='+ref['generationManifestSha256'],
    'CATALOG_CHINA_LOCAL_GENERATION_DIR='+m.GENERATION_MOUNT]},
   'HostConfig':{'PortBindings':{'3000/tcp':[{'HostPort':str(port)}]}},
   'Mounts':[{'Source':str(m.BASE/ref['runtimeSha']/'china-next'/nonce/'generation'),'Destination':m.GENERATION_MOUNT,'Type':'bind','RW':False}],
   'State':{'Running':running,'Pid':100 if running else 0,'StartedAt':'2026-11-26T01:00:00Z'},'RestartCount':0}
 containers={}
 for index,item in enumerate(protected):
  identity=str(index+5)*64
  containers[identity]=container(item['reference'],item['nonce'],identity,3004+index)
 def image(ref):
  return {'Id':ref['imageId'],'Os':'linux','Architecture':'amd64','Size':900000000,
   'Config':{'Labels':{'org.opencontainers.image.revision':ref['runtimeSha'],
    'org.opencontainers.image.source':'https://github.com/jeep-jim/AvtoCena','avtocena.application':'web'}},
   'RepoTags':['avtocena-china-runtime:'+ref['runtimeSha']+'-'+'e'*12],
   'RepoDigests':['avtocena-china-runtime@'+ref['imageId']]}
 images={item['reference']['imageId']:image(item['reference']) for item in [a,b,target]}
 deletes=[];free=[1000]
 def docker(method,url,*args,**kwargs):
  if method=='GET' and url=='/containers/json?all=1':return [{'Id':key} for key in containers]
  if method=='GET' and url.startswith('/containers/'):return copy.deepcopy(containers[url.split('/')[2]])
  if method=='GET' and url=='/images/json?all=1':return [{'Id':key} for key in images]
  if method=='GET' and url.startswith('/images/'):
   key=url.split('/')[2]
   if key not in images:raise m.ReleaseError('china_host_docker_http_404')
   value=copy.deepcopy(images[key])
   if case=='wrong_id' and key==target['reference']['imageId']:value['Id']='sha256:'+'9'*64
   return value
  if method=='DELETE':
   expected='/images/'+target['reference']['imageId']+'?force=false&noprune=true'
   assert url==expected,(method,url);deletes.append(url);assert len(deletes)==1
   if case!='delete_unconfirmed':
    del images[target['reference']['imageId']];free[0]+=37
   if case=='delete_lost':raise m.ReleaseError('china_host_docker_http_500')
   return [{'Deleted':target['reference']['imageId']}]
  raise AssertionError('unapproved Docker request: '+method+' '+url)
 m.docker=docker
 m.os.statvfs=lambda _:types.SimpleNamespace(f_bavail=free[0],f_frsize=1)
 target_id=target['reference']['imageId']
 if case=='already_absent':images.pop(target_id)
 if case=='stopped_container':
  ref=target['reference'];identity='7'*64
  containers[identity]=container(ref,'9'*32,identity,3009,False)
 if case=='legacy_tag':images[target_id]['RepoTags']=['avtocena-regcloud:legacy']
 if case=='missing_labels':images[target_id]['Config']['Labels']={}
 if case=='extra_digest':images[target_id]['RepoDigests'].append('unrelated@sha256:'+'8'*64)
 if case=='pinned_image':images[target_id]['Config']['Labels']['org.opencontainers.image.revision']='a182cd21b21ecf612b63613d263e5bdd817ea4c0'
 if case=='bulk_remains':write(target['directory']/'generation'/'details.sqlite',b'not retired')
 if case=='missing_proof':(target['directory']/('ROLLED_BACK.json' if rollback else 'ACCEPTED.json')).unlink()
 if case=='never_reserved':
  intent['status']='aborted';intent['resolution']={'kind':'never_reserved','acceptedETag':accepted['etag'],
   'acceptedSha256':accepted['sha256'],'hostReceiptSha256':None};publication['intent']=obs(intent,'intent')
 if case=='unresolved':
  intent['status']='pending';intent['resolution']=None;publication['intent']=obs(intent,'intent')
 historical_refusals={'runtime','tree','diff','image','controller','pricing','retained','receipt','receipt_bytes',
  'receipt_files','nonce','rollback','rollback_release','rollback_manifest','rollback_raw','unexpected_accepted',
  'cleanup','protected_receipt','protected_generation','owner_run','owner_attempt','owner_revision','approved_parent','approved_parent'}
 if code125 and case in historical_refusals:
  if case in ('runtime','tree','diff','image','controller','pricing','retained','receipt','nonce'):
   plan=copy.deepcopy(target['plan'])
   fields={'runtime':'runtimeSha','tree':'runtimeTree','diff':'runtimeDiffSha256','image':'imageId',
    'controller':'controllerSha','pricing':'pricingRuntimeSha','retained':'retainedRuntime','nonce':'nonce'}
   if case=='receipt':
    plan['codeImageStorageProof']['imageReceiptSha256']='e'*64
    next(row for row in plan['files'] if row['name']=='image-receipt.json')['sha256']='e'*64
   else:
    key=fields[case];plan[key]='sha256:'+'e'*64 if case=='image' else 'e'*(64 if case=='diff' else 32 if case=='nonce' else 40)
   rewrite(target['directory']/'PLAN.json',m.json_bytes(plan))
  elif case in ('receipt_bytes','receipt_files'):
   changed=image_receipt_raw+b' ' if case=='receipt_bytes' else m.json_bytes({**image_receipt,'runtimeFiles':image_receipt['runtimeFiles'][:-1]})
   rewrite(target['directory']/'image-receipt.json',changed)
  elif case in ('rollback','rollback_release','rollback_manifest'):
   value=json.loads((target['directory']/'ROLLED_BACK.json').read_bytes())
   key={'rollback':'nonce','rollback_release':'release','rollback_manifest':'generationManifestSha256'}[case]
   value[key]='e'*(32 if key=='nonce' else 40 if key=='release' else 64)
   rewrite(target['directory']/'ROLLED_BACK.json',m.json_bytes(value))
  elif case=='rollback_raw':rewrite(target['directory']/'ROLLED_BACK.json',(target['directory']/'ROLLED_BACK.json').read_bytes()+b' ')
  elif case=='unexpected_accepted':write(target['directory']/'ACCEPTED.json',b'{}')
  elif case=='cleanup':
   value=json.loads((target['directory']/'FAILED_CODE_CLEANUP.json').read_bytes());value['planSha256']='e'*64
   rewrite(target['directory']/'FAILED_CODE_CLEANUP.json',m.json_bytes(value))
  elif case=='approved_parent':
   plan=copy.deepcopy(target['plan']);plan['controllerSha']='52593aa79e0520e308a5bd55f492e6fa47e92e36'
   rewrite(target['directory']/'PLAN.json',m.json_bytes(plan))
  elif case in ('owner_run','owner_attempt','owner_revision'):
   key={'owner_run':'runId','owner_attempt':'attempt','owner_revision':'revision'}[case]
   intent['owner'][key]='2' if key!='revision' else 'e'*40
   publication['intent']=obs(intent,'intent');original_publication=copy.deepcopy(publication)
  elif case=='protected_receipt':rewrite(b['directory']/'ACCEPTED.json',(b['directory']/'ACCEPTED.json').read_bytes()+b' ')
  elif case=='protected_generation':rewrite(b['directory']/'generation'/'GENERATION.json',(b['directory']/'generation'/'GENERATION.json').read_bytes()+b' ')
 params={'action':'prepare','publication':publication,'currentState':copy.deepcopy(publication),
  'policySource':policy_raw.decode(),'policySourceSha256':m.sha(policy_raw)}
 if case in ('wrong_id','bulk_remains','missing_proof','unresolved') or code125 and case in historical_refusals:
  refused(lambda:m.TerminalAppImageCleanup(params))
  assert not deletes
 else:
  cleanup=m.TerminalAppImageCleanup(params)
  try:
   prepared=cleanup.prepared()
   skips={'already_absent':('already_absent','already_absent'),'stopped_container':('protected','container_reference'),
    'shared_image':('protected','current_or_rollback'),'pinned_image':('protected','pinned_image'),
    'legacy_tag':('protected','ineligible_image'),'missing_labels':('protected','ineligible_image'),
    'extra_digest':('protected','ineligible_image'),'never_reserved':('not_applicable','no_terminal_image')}
   if case in skips:
    assert (prepared['status'],prepared['reason'])==skips[case],prepared
    assert prepared['completed'] and prepared['imagesRemoved']==0 and not deletes
   else:
    assert prepared['kind']=='china-terminal-app-image-prepared-v1',prepared
    assert prepared['imageId']==target_id and prepared['runtimeSha']==target['reference']['runtimeSha']
    assert prepared['witnessSha256']==m.canonical_sha(publication)
    remove={'action':'remove','publication':publication,'currentState':copy.deepcopy(publication)}
    if case=='authority_changed':
     remove['currentState']['accepted']['etag']='"new"'
     refused(lambda:cleanup.remove(remove),'authority_changed');assert not deletes
    elif case=='tag_drift':
     images[target_id]['RepoTags'].append('foreign:now')
     refused(lambda:cleanup.remove(remove),'app_image_changed');assert not deletes
    elif case=='new_container':
     identity='8'*64;containers[identity]=container(target['reference'],'9'*32,identity,3011,False)
     refused(lambda:cleanup.remove(remove),'container_changed');assert not deletes
    elif case=='proof_drift':
     file=target['directory']/'PLAN.json';file.chmod(0o600);file.write_bytes(file.read_bytes()+b' ')
     refused(lambda:cleanup.remove(remove),'proof_changed');assert not deletes
    elif code125 and case=='receipt_drift':
     file=target['directory']/'image-receipt.json';file.chmod(0o600);file.write_bytes(file.read_bytes()+b' ')
     refused(lambda:cleanup.remove(remove),'proof_changed');assert not deletes
    elif case in ('delete_lost','delete_unconfirmed'):
     refused(lambda:cleanup.remove(remove))
     pending_report=cleanup.pending();assert pending_report['completed'] is False and pending_report['uncertain'] is True
     assert pending_report['errorCode']=='delete_not_confirmed' and len(deletes)==1
     if case=='delete_lost':
      cleanup.close()
      retried=m.TerminalAppImageCleanup(params)
      try:
       result=retried.prepared()
       assert result['status']=='already_absent' and result['imagesRemoved']==0 and result['measuredFreeBytesChange']==0
       assert len(deletes)==1
      finally:retried.close()
    else:
     result=cleanup.remove(remove)
     assert result['completed'] and result['imagesRemoved']==1 and result['status']=='removed'
     assert result['diskFreeBytesBefore']==1000 and result['diskFreeBytesAfter']==1037
     assert result['measuredFreeBytesChange']==37 and len(deletes)==1
     assert target_id not in images
     refused(lambda:cleanup.remove(remove),'sequence')
  finally:cleanup.close()
 assert m.CONFIG.read_bytes()==original_ingress
 assert publication==original_publication or case in ('never_reserved','unresolved')
 for item in protected:
  assert (item['directory']/'PLAN.json').exists() and (item['directory']/'ACCEPTED.json').exists()
  assert (item['directory']/'generation'/'details.sqlite').exists()
 assert (target['directory']/'PLAN.json').exists() and (target['directory']/'generation'/'GENERATION.json').exists()
 if code125:
  assert m.JAPAN_DRIVE_EXACT_SOURCE_PROOF==active_japan_profile
  refused(lambda:m.validate_plan(target['plan']),'georgia_code_identity')
 print(json.dumps({'case':sys.argv[2],'passed':True,'deletes':len(deletes)}))
`;

const scenarios = ['already_absent','strict_deploy','success','runtime','tree','diff','image','controller','pricing','retained',
  'receipt','receipt_bytes','receipt_files','nonce','rollback','rollback_release','rollback_manifest','rollback_raw','unexpected_accepted',
  'cleanup','protected_receipt','protected_generation','owner_run','owner_attempt','owner_revision','approved_parent',
  'stopped_container','authority_changed','proof_drift','receipt_drift','new_container','bulk_remains','missing_proof',
  'delete_lost','delete_unconfirmed'];
for (const scenario of scenarios) {
  test('terminal Japan CODE125 history: ' + scenario, {timeout: 30000}, () => {
    const result = spawnSync('python3', ['-I', '-B', '-c', harness, hostFile, scenario],
      {input: JSON.stringify(fixture), encoding: 'utf8', timeout: 25000});
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const report = JSON.parse(result.stdout);
    assert.equal(report.passed, true);
    assert.equal(report.deletes, ['success','delete_lost','delete_unconfirmed'].includes(scenario) ? 1 : 0,
      'only the exact candidate image can receive a non-force DELETE');
  });
}
