import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const hostFile = fileURLToPath(new URL('../scripts/catalog-next/release-host.py', import.meta.url));
// Exact public CODE126/run47990010228 artifact16147944149 JSON bytes and the
// approved 4673 serving plan, gzip-compressed to keep this fixture self-contained.
// No Git history, network, native checkout, image archive, or downloaded code is
// needed by early CI. Private state/nonces, Docker, and host filesystem are synthetic.
const fixture = {"image":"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","storage":"H4sIAAAAAAACA7WTTW7cMAyF9zlFMOtmqj+KYpZFUaDbNhegKLIxOmMPbCdoEOTu1YyRJjlAV7L89D5Rj9Lz1fX17lHnZZjG3e21/3Se/x7G1ic7uR9GvhmO/EtvlnWaz+Oj313WXP5+vyxb7jlAvk1EoGAYmiVfqEDpX9l5QQ+pGWpOHNkFa4JQtAJlQI0pGxSHHDauTKMNv35ekGe4AjcXW4rdlU3UiqtEyJQlMRZOVmoy3yDWXKqUzFIzcq6SpBDgRp2naf22vFELdAArBMFCARwah15ozGw15GYSSZCTWA5YuUMtdjFKDZ5cM9iopwOvNs3HM/EwjA9/PvOx5bSJRx4H02X9PxmtOq5fnlZdOjwARRexlIv4MJ5Yfmt7Vb1H6luFtMnrtPLhn5ZiSWdz3lJ6GNfhqD2mS0aBtSARszB5CAyliOPaCqOXYBh9kRheE968d7Pq2cyozqXkIjniagjdo/0IxRthFWrNFzaIH8xfB7O3HnENBETNGkeoroRIRR0FVPMiPZBKhUFrzwyyYDDrJUVD77P3FnlD89xv8aO+zyr4mNJ78W1P4d7vVFurVRo3SZCsFWmi3ecNgvbD9M3QLGFJPvdOlcgCvYjomN69jR8qOpzWNzZgL6oXDC0mwGaKAaMSmauQ2PviwAskH5FqDiDiJAUr0efUghPd2PVhODSdO/C5Tz883l2gvd9vkXahzf1o54W7qY8HfrLlo3T3dLr0apj25xvFw6hz2y8jn5b7aV113vfH3g0vVy9XfwFnWZjxKAQAAA==","serving":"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"};
const harness = String.raw`import base64,copy,gzip,importlib.util,json,os,pathlib,stat,sys,tempfile,types
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
case=sys.argv[2]
code126=True
fixture=json.load(sys.stdin)
image_receipt_raw=gzip.decompress(base64.b64decode(fixture['image']))
storage_raw=gzip.decompress(base64.b64decode(fixture['storage']))
serving_raw=gzip.decompress(base64.b64decode(fixture['serving']))
assert len(image_receipt_raw)==60841 and m.sha(image_receipt_raw)=='57f3aa5e5d3457dfe7273e99f0b54a118051c541379b625cc0c42f83164d20ce'
assert m.sha(storage_raw)=='25b7eab38f50149a3a2eeb976e5868d5cd6708cc509d6caa0e9726785d788c40'
assert m.sha(serving_raw)=='2523253ff3edf53bef6660e5953dc08ec5142233799e2114ce09c32621482bf1'
image_receipt=json.loads(image_receipt_raw);storage_proof=json.loads(storage_raw);serving=json.loads(serving_raw)
assert m.canonical_sha(serving)==m.JAPAN_DRIVE_CODE126_SERVING_PLAN_SHA256
assert m.JAPAN_DRIVE_CODE126_APPROVED_SOURCE_SHA=='4673dd36f4b16c5e4112fbd92cbfba8506b29dd7'
assert m.JAPAN_DRIVE_CODE126_OWNER=={'runId':'47990010228','attempt':'1','revision':'3f6f22cb5db5b74a6eb0df2887b045298d7678f0'}
assert image_receipt['georgiaLocalReviewedSource']==m.JAPAN_DRIVE_CODE126_SOURCE_PROOF
assert image_receipt['runtimeFiles']==serving['runtimeFiles'] and len(image_receipt['runtimeFiles'])==128
assert storage_proof['imageReceiptSha256']==m.sha(image_receipt_raw)
# Model the next active, direct-f0 candidate without changing the historical
# constants. No test grants deployment permission to the failed CODE126 image.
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
 retained_runtime=image_receipt['retainedRuntime'] if code126 else 'b'*40
 m.health=lambda port,runtime:m.need(port==3004 and runtime==retained_runtime,'fixture_health')
 pricing=image_receipt['pricingRuntimeSha'] if code126 else 'c'*40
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
  if failed and code126:
   # Actual old runtime/build bytes; only the private state/nonce/data records are synthetic.
   plan.update(runtimeTree=image_receipt['runtimeTree'],runtimeDiffSha256=image_receipt['runtimeDiffSha256'],
    controllerSha='3f6f22cb5db5b74a6eb0df2887b045298d7678f0',codeScope='catalog-georgia-local-v1',
    acceptancePolicy='georgia-functional-observed-timing-v1',codeImageStorageProof=copy.deepcopy(storage_proof),
    georgiaTarget={'generationId':'gen_georgia_124_1','manifestSha256':'a'*64},
    preservedGreenTarget={'generationId':'gen_green_124_1','manifestSha256':'a'*64},
    preservedKoreaTarget={'generationId':'gen_korea_100_1','manifestSha256':'b'*64},
    preservedUaeTarget={'generationId':'gen_uae_100_1','manifestSha256':'c'*64},
    georgiaBundledKnowledge={'version':1,'kind':'georgia-accepted-bundled-knowledge-v1',
     'runtimeSha':m.GEORGIA_BUNDLED_RUNTIME,'runtimeTree':m.GEORGIA_BUNDLED_RUNTIME_TREE,
     'imageId':m.JAPAN_DRIVE_CODE126_RETAINED_IMAGE,
     'gitInventorySha256':m.GEORGIA_BUNDLED_GIT_INVENTORY_SHA256,'receiptSha256':'a'*64,
     'files':250,'bytes':250,'verifiedArchiveFiles':270,'verifiedArchiveBytes':270,'archivesRead':7,
     'rootFilesystemReadOnly':False,'mountOverridesPresent':False,'filesystemEqualityVerified':True})
  files={}
  for name in m.described_files(plan):
   files[name]=image_receipt_raw if failed and code126 and name=='image-receipt.json' else raw if name=='GENERATION.json' else ('immutable '+str(run)+' '+name).encode()
   write((directory/'generation' if name in m.GENERATION_FILES else directory)/name,files[name])
  plan['files']=[descriptor(name,content) for name,content in files.items()]
  if failed and code126:
   # The large archive is already retired; preserve its genuine descriptor without creating it.
   archive=next(row for row in plan['files'] if row['name']=='image.tar')
   archive.update(bytes=image_receipt['bytes'],sha256=image_receipt['sha256'])
  plan_raw=m.json_bytes(plan);write(directory/'PLAN.json',plan_raw)
  if failed and code126:
   refused(lambda:m.validate_plan(plan),'georgia_code_identity')
   refused(lambda:m.validate_plan({**plan,'terminal_japan_drive':True}),'georgia_code_identity')
   refused(lambda:m.validate_terminal_rollback_plan(plan),'japan_code126_terminal_history_owner')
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
 image_a='sha256:f46f9894861ebc10842cd8713612782c0facbec0782120f39d098841c1ce5c60';image_b=m.JAPAN_DRIVE_CODE126_RETAINED_IMAGE
 image_f=image_receipt['imageId'] if code126 else 'sha256:'+'3'*64
 if case=='shared_image':image_a=image_b
 a=deployment('eaf038b01410a29b6f209473ce8eec7b06fd3130',image_a,101,'1'*32)
 b=deployment(retained_runtime,image_b,102,'2'*32)
 # An already accepted historical B and its rollback A; the new C is the exact
 # successor whose plan/private intent bind this complete observation.
 previous={'version':1,'kind':'china-accepted-state-v1','market':'china','revision':3,'current':b['reference'],
  'rollback':a['reference'],'pending':None,'commit':{'nonce':b['nonce'],'acceptedAt':'2026-11-26T01:00:00Z','intentSha256':'4'*64}}
 previous=obs(previous,'before')
 target=deployment(image_receipt['runtimeSha'] if code126 else 'f'*40,image_f,102,'4'*32,previous,True,b) if rollback else a
 current=b if rollback else deployment(retained_runtime,image_b,103,'3'*32,previous)
 candidate=copy.deepcopy(target['reference'] if rollback else current['reference']);candidate.pop('proof',None)
 pending={'version':1,'kind':'china-publication-intent-v1','market':'china','revision':4,
  'owner':copy.deepcopy(m.JAPAN_DRIVE_CODE126_OWNER),'createdAt':'2026-11-26T01:00:00Z',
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
 if code126:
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
  'cleanup','protected_receipt','protected_generation','owner_run','owner_attempt','owner_revision','approved_parent'}
 if code126 and case in historical_refusals:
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
   plan=copy.deepcopy(target['plan']);plan['controllerSha']='4673dd36f4b16c5e4112fbd92cbfba8506b29dd7'
   rewrite(target['directory']/'PLAN.json',m.json_bytes(plan))
  elif case in ('owner_run','owner_attempt','owner_revision'):
   key={'owner_run':'runId','owner_attempt':'attempt','owner_revision':'revision'}[case]
   intent['owner'][key]='2' if key!='revision' else 'e'*40
   publication['intent']=obs(intent,'intent');original_publication=copy.deepcopy(publication)
  elif case=='protected_receipt':rewrite(b['directory']/'ACCEPTED.json',(b['directory']/'ACCEPTED.json').read_bytes()+b' ')
  elif case=='protected_generation':rewrite(b['directory']/'generation'/'GENERATION.json',(b['directory']/'generation'/'GENERATION.json').read_bytes()+b' ')
 params={'action':'prepare','publication':publication,'currentState':copy.deepcopy(publication),
  'policySource':policy_raw.decode(),'policySourceSha256':m.sha(policy_raw)}
 if case in ('wrong_id','bulk_remains','missing_proof','unresolved') or code126 and case in historical_refusals:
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
    elif code126 and case=='receipt_drift':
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
 if code126:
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
  test('terminal Japan CODE126 history: ' + scenario, {timeout: 30000}, () => {
    const result = spawnSync('python3', ['-I', '-B', '-c', harness, hostFile, scenario],
      {input: JSON.stringify(fixture), encoding: 'utf8', timeout: 25000});
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const report = JSON.parse(result.stdout);
    assert.equal(report.passed, true);
    assert.equal(report.deletes, ['success','delete_lost','delete_unconfirmed'].includes(scenario) ? 1 : 0,
      'only the exact candidate image can receive a non-force DELETE');
  });
}
