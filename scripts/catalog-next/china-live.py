import subprocess as sp,json,re,sqlite3,pathlib,os,stat,sys
from pathlib import Path
def docker(*args):return sp.check_output(['docker',*args],text=True).strip()
import fcntl
CHANGE_LOCK='/run/lock/avtocena-runtime-change.lock'
mode=sys.argv[1]

def observation_lock():
 fd=os.open(CHANGE_LOCK,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
 lock=os.fdopen(fd,'rb')
 try:
  if not stat.S_ISREG(os.fstat(lock.fileno()).st_mode):raise ValueError('china_observation_lock_type')
  fcntl.flock(lock,fcntl.LOCK_SH|fcntl.LOCK_NB)
  return lock
 except BaseException:
  lock.close()
  raise

if mode=='observe':change=observation_lock()
else:
 change=open(CHANGE_LOCK,'a')
 fcntl.flock(change,fcntl.LOCK_EX)
port,=re.findall(r'(?m)^\s*proxy_pass http://127\.0\.0\.1:(\d+);\s*$',Path('/etc/nginx/conf.d/avtocena-prepare.conf').read_text())
apps=json.loads(docker('inspect',*docker('ps','-q').split()))
app,=[c for c in apps if any(x.get('HostPort')==port for binds in c['NetworkSettings']['Ports'].values() for x in binds or [])]
import base64,gzip,shutil,socket,tempfile,time,hashlib
conf=Path('/etc/nginx/conf.d/avtocena-prepare.conf')
old=conf.read_text()
from datetime import datetime,timezone
assert __debug__
root=Path('/var/lib/avtocena-china-verified')
assert root.is_dir() and not root.is_symlink() and root.stat().st_uid==0 and not root.stat().st_mode&0o077
env=dict(e.split('=',1) for e in app['Config']['Env'])
sha=env['AVTOCENA_RELEASE_SHA']
assert re.fullmatch('[0-9a-f]{40}',sha)
h=app['HostConfig']
image=app['Image']
assert 'AVTOCENA_RELEASE_SHA='+sha in app['Config']['Env']
assert all(not m['RW'] and m['Type']=='bind' for m in app['Mounts'])
mount='/run/avtocena-china-generation'
prev,=[Path(m['Source']) for m in app['Mounts'] if m['Destination']==mount]
prior=json.loads((prev/'GENERATION.json').read_bytes())
assert env['CATALOG_CHINA_LOCAL_MANIFEST_SHA256']==hashlib.sha256((prev/'GENERATION.json').read_bytes()).hexdigest()
assert prior['market']=='china' and prior['prepared'] and prior['source']['supplierLatestVerified']
def observed(g):
 dt=datetime.fromisoformat(g['source']['sourceObservedAt'])
 assert dt.tzinfo and dt.timestamp()<=time.time()+60
 return dt.timestamp()
def window(ts):return int((ts-14*3600)//86400)
def due(ts,now):return window(ts)<window(now)
assert due(50399,50400) and not due(50400,86400) and not due(50400,136799) and due(50400,136800)
def get(p,path,page=False):
 args=['curl','--retry','2','--retry-all-errors','--max-time','45','-fsS','-H','Host: avtocena.com']
 if p:url='http://127.0.0.1:'+str(p)
 else:
  url='https://avtocena.com'
  args+=['--resolve','avtocena.com:443:127.0.0.1']
 t=time.monotonic()
 raw=sp.check_output(args+['-L',url+path])
 if page:
  html=raw.decode()
  print('PAGE',p,path[:44],round(time.monotonic()-t,3),len(raw),'data-aleado-auction' in html,'Расчёт временно недоступен' in html,flush=True)
  return html
 return json.loads(raw)
def source_descriptor(folder,m):
 if m['generationId']=='gen_china_51889640742_1':
  ref=json.loads('{"owner":{"runId":"51889640742","attempt":"1","revision":"123a081c53744a4dcb08894949487ecb333ec77e"},"receiptSha256":"5c4f41935f3005dbf814dee9392bc557b9038a3cb596a447dcfb97e55ad8caf7","sourceDescriptorSha256":"30fc347087915cc15ead1ce157b42a9a01ec89c8552d1f7366e320a63ddebf72","generationManifestSha256":"0fc52db0fb06ca95874775893fc5674017db8815ba27c70bb811d8e2fb8640a9","sourceCursor":14157102,"sourceObservedAt":"2026-12-26T05:11:21.420Z","generationId":"gen_china_51889640742_1","pricingRuntimeSha":"6721b3804bb3d0d5d5668678f90fc0f8b518bab3","runtimeSha":"6721b3804bb3d0d5d5668678f90fc0f8b518bab3"}')
 else:
  ref=json.loads((folder/'source-ref.json').read_bytes())
 assert ref['generationId']==m['generationId']=='gen_china_'+ref['owner']['runId']+'_'+ref['owner']['attempt']
 assert ref['generationManifestSha256']==hashlib.sha256((folder/'GENERATION.json').read_bytes()).hexdigest()
 assert ref['runtimeSha']==ref['pricingRuntimeSha']==m['runtimeSha']
 assert ref['sourceCursor']==m['source']['cursor'] and ref['sourceObservedAt']==m['source']['sourceObservedAt']
 return ref

def source_ref(folder,m):
 ref=source_descriptor(folder,m)
 if mode=='due' and sha=='ece80d7832ce36461d229fd60c7016eb18a77031':ref['invoiceWeb']=sha
 return base64.urlsafe_b64encode(json.dumps(ref,separators=(',',':')).encode()).decode()

def assert_observed_mount(conf,old,port,container_id,image,mount,folder,manifest_sha):
 if conf.read_text()!=old:raise ValueError('china_observed_mount_changed')
 actual,=json.loads(docker('inspect',container_id))
 paths=[m for m in actual['Mounts'] if m['Destination']==mount]
 ports=actual['NetworkSettings']['Ports']
 if not (actual['Id']==container_id and actual['Image']==image and actual['State']['Running'] is True
         and any(binding.get('HostPort')==port for group in ports.values() for binding in group or [])
         and len(paths)==1 and paths[0]['Type']=='bind' and paths[0]['RW'] is False
         and paths[0]['Source']==str(folder)
         and hashlib.sha256((folder/'GENERATION.json').read_bytes()).hexdigest()==manifest_sha):
  raise ValueError('china_observed_mount_changed')

if mode=='observe':
 source_ref(prev,prior)
 stamp=observed(prior)
 assert type(prior['rows']) is int and prior['rows']>0
 # Keep the observation atomic, but never hold the publication lock during HTTP.
 assert conf.read_text()==old and app['State']['Running']
 change.close()
 healthy=False
 try:
  result=json.loads(sp.check_output(['curl','--max-time','8','-fsS','-H','Host: avtocena.com','http://127.0.0.1:'+port+'/api/health']))
  healthy=result.get('ok') is True and result.get('releaseSha')==sha
 except (sp.CalledProcessError,ValueError,AttributeError):pass
 # A data publication can keep the same web release while replacing its mount.
 # Recheck identity under the lock before combining the health reply and manifest.
 with observation_lock():
  assert_observed_mount(conf,old,port,app['Id'],image,mount,prev,env['CATALOG_CHINA_LOCAL_MANIFEST_SHA256'])
 print(json.dumps(dict(webHealthy=healthy,generationId=prior['generationId'],sourceObservedAt=prior['source']['sourceObservedAt'],
  runtimeSha=prior['runtimeSha'],manifestSha256=env['CATALOG_CHINA_LOCAL_MANIFEST_SHA256'],rows=prior['rows'],
  dueAtMs=((window(stamp)+1)*86400+14*3600)*1000)))
 sys.exit()
serving=get(int(port),'/api/health')['calculationVersion']
assert re.fullmatch('[a-f0-9]{64}',serving)
def health(p):
 result=get(p,'/api/health')
 assert result['ok'] and result['releaseSha']==sha and result['calculationVersion']==serving
health(int(port))
print('ACTIVE',sha,prior['generationId'],prior['source']['sourceObservedAt'],prior['rows'],flush=True)
if mode=='due':
 print('reference='+source_ref(prev,prior))
 print('due='+str(due(observed(prior),time.time())).lower())
 sys.exit()
assert mode in ('verify','publish')
name,digest=sys.argv[2:]
assert re.fullmatch('gen_china_[0-9]+_[0-9]+',name) and re.fullmatch('[0-9a-f]{64}',digest)
src=root/name
assert not src.is_symlink() and (src/'.verified').is_file()
manifest=(src/'GENERATION.json').read_bytes()
assert hashlib.sha256(manifest).hexdigest()==digest
gen=json.loads(manifest)
current_ref=source_descriptor(src,gen)
assert gen['generationId']==name and gen['rows']>0
# /api/health reports the shared deployment compatibility version.
# The independent China calculator is identified by its own manifest and source tree.
def pricing_allowed(prior,gen,sha,serving,parent):
 if gen['runtimeSha']==prior['runtimeSha']:
  if gen['calculationVersion']==prior['calculationVersion']: return True
  # One-way tariff transition. Retain all the existing generation, source,
  # manifest and rollback checks in the enclosing publication transaction.
  rates={
    'c867fbba0115baa8b4013ad40999cc782713e62e':('4c1fe64cf05a10a3a01c2b81bd5ecfcd6566175aec5b21f7b40661c85952f239','c7d4b53fda1a8d671c905036ea3db40a38ab676f4568a349e2c733b991fb026a'),
    '6721b3804bb3d0d5d5668678f90fc0f8b518bab3':('36abcb9941483637e45dff2502c9cc7e63161b4ac6c5b3051944d01390ec41f1','5c293ac8ed2251ee50f8bc20097455b973965dc464bf5c83ed3b979760b0fcec')}
  if sha=='118dee0fa4c4749231855bc3ee6c1da517914253':
   rates={
    '6721b3804bb3d0d5d5668678f90fc0f8b518bab3':('5c293ac8ed2251ee50f8bc20097455b973965dc464bf5c83ed3b979760b0fcec','989a97d3f132e9ea88f8e856649945b0204aa836d6a5b015e66c1993cb784ec9'),
    'c867fbba0115baa8b4013ad40999cc782713e62e':('c7d4b53fda1a8d671c905036ea3db40a38ab676f4568a349e2c733b991fb026a','33e95e7f549838896e17b284a6f5990ad52f626581077917065683d489be81fe')}
  return (rates.get(gen['runtimeSha'])==(prior['calculationVersion'],gen['calculationVersion'])
    and parent==prior['generationId'] and sha in ('d082325924a10f159f6aae3a3c0c58ef813e5d6c','118dee0fa4c4749231855bc3ee6c1da517914253')
    and serving=='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'
    and gen['queryIndex']['binding']['calculationVersion']==gen['calculationVersion'])
 return (prior['runtimeSha']=='6721b3804bb3d0d5d5668678f90fc0f8b518bab3'
  and gen['runtimeSha']=='c867fbba0115baa8b4013ad40999cc782713e62e'
  and sha=='ece80d7832ce36461d229fd60c7016eb18a77031'
  and parent==prior['generationId'] and gen['calculationVersion']=='4c1fe64cf05a10a3a01c2b81bd5ecfcd6566175aec5b21f7b40661c85952f239' and serving=='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90')
assert pricing_allowed(prior,gen,sha,serving,json.loads((src/'source-ref.json').read_bytes()).get('pricingParent'))
assert gen['kind']==prior['kind'] and gen['market']=='china' and gen['prepared'] and gen['source']['supplierLatestVerified']
assert gen['cityKeys']==prior['cityKeys']
def verify(p):
 health(p)
 china=get(p,'/api/catalog/search?market=china')
 print('CHINA',p,china.get('total'),len(china['items']),flush=True)
 assert china['total']==gen['rows'] and len(china['items'])>=3
 for i in china['items'][:2]:
  assert re.fullmatch('[a-zA-Z0-9_-]+',i['id'])
  page=get(p,'/cars/offer/'+i['id'],True)
  assert 'больше недоступен' not in page and i['id'] in page

if src==prev:
 verify(None)
 print('ALREADY LIVE',name)
 sys.exit()
if mode!='publish':raise ValueError('unexpected generation')
assert observed(gen)>observed(prior) and gen['source']['cursor']>=prior['source']['cursor']
sp.check_call(['sha256sum','-c','checks'],cwd=src)
assert int(next(l.split()[1] for l in Path('/proc/meminfo').read_text().splitlines() if l.startswith('MemAvailable:')))>7*1024*1024
env=dict(e.split('=',1) for e in app['Config']['Env'])
assert all('\n' not in v and '\r' not in v for v in env.values())
assert env['CATALOG_CHINA_LOCAL_MANIFEST_SHA256']==hashlib.sha256((prev/'GENERATION.json').read_bytes()).hexdigest()
assert env['CATALOG_CHINA_LOCAL_RUNTIME_SHA']==prior['runtimeSha']
env['CATALOG_CHINA_LOCAL_MANIFEST_SHA256']=digest
env['CATALOG_CHINA_LOCAL_RUNTIME_SHA']=gen['runtimeSha']
binds=[]
for b in h['Binds']:
 if b.split(':')[1]==mount:b=str(src)+':'+mount+':ro'
 binds+=['-v',b]
for k,v in app['Config']['Labels'].items():
 if k in ('avtocena.role','avtocena.application'):binds+=['--label',k+'='+v]
for p in range(3001,3011):
 with socket.socket() as s:
  try:s.bind(('127.0.0.1',p));break
  except OSError:pass
else:raise RuntimeError('slot')
cid=sp.check_output(['docker','create','--name','avtocena-japan-'+sha[:12]+'-'+os.urandom(4).hex(),'--env-file','/dev/stdin','--log-opt','max-size=10m','--log-opt','max-file=3',*binds,'-p',f'127.0.0.1:{p}:3000',image],input=''.join(k+'='+v+'\n' for k,v in env.items()).encode()).decode().strip()
switched=False
def apply(body):
 tmp=conf.with_suffix('.aleado-tmp')
 tmp.write_text(body)
 shutil.copymode(conf,tmp)
 os.replace(tmp,conf)
 sp.check_call(['nginx','-t'])
 sp.check_call(['systemctl','reload','nginx'])
try:
 files=json.loads(docker('exec',app['Id'],'node','-e',"console.log(JSON.stringify(require('fs').readdirSync('/app/data/knowledge/encyclopedia')))"))
 for file in files:
  match=re.fullmatch(r'shared-chassis-([a-f0-9]{64})[.]json',file)
  if not match:continue
  f='knowledge/encyclopedia/'+file
  with tempfile.TemporaryDirectory(dir=root) as d:
   copied=Path(d)/f
   copied.parent.mkdir(parents=True)
   docker('cp',app['Id']+':/app/data/'+f,str(copied))
   assert hashlib.file_digest(copied.open('rb'),'sha256').hexdigest()==match[1]
   docker('cp',d+'/.' ,cid+':/app/data/')
 docker('start',cid)
 print('START',p,flush=True)
 for i in range(330):
  time.sleep(3)
  assert docker('inspect','--format','{{.State.Running}}',cid)=='true'
  if sp.run(['curl','-fs','--max-time','3',f'http://127.0.0.1:{p}/api/health'],stdout=sp.DEVNULL).returncode==0:break
 verify(p)
 assert docker('inspect','--format','{{.State.Running}}',app['Id'])=='true'
 assert conf.read_text()==old
 new=old.replace('proxy_pass http://127.0.0.1:'+port+';',f'proxy_pass http://127.0.0.1:{p};')
 assert new!=old
 (root/('nginx-before-'+cid[:12])).write_text(old)
 docker('update','--restart','unless-stopped',cid)
 switched=True
 apply(new)
 time.sleep(3)
 verify(None)
 print('PUBLISHED',sha,p,shutil.disk_usage(root),flush=True)
except BaseException:
 if switched:
  assert conf.read_text() in (new,old)
  apply(old)
  time.sleep(3)
 docker('rm','-f',cid)
 raise
# This is an observation of the accepted mount and the retained predecessor.
# It carries no authority to change native state or retire any generation.
def receipt_ref(ref, rows):
 return {**{key:ref[key] for key in (
     'generationId','generationManifestSha256','receiptSha256','sourceDescriptorSha256',
     'runtimeSha','sourceObservedAt','sourceCursor')},
      'owner':{key:ref['owner'][key] for key in ('runId','attempt','revision')},'rows':rows}

try:
 rollback_ref=source_descriptor(prev,prior)
 pair={'version':1,'kind':'china-live-publication-pair-v1','market':'china',
       'webReleaseSha':sha,'webImageId':image,
       'observedAt':datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z'),
       'active':receipt_ref(current_ref,gen['rows']),'rollback':receipt_ref(rollback_ref,prior['rows']),
       'deletionPermitted':False}
 print('CHINA_PUBLICATION_PAIR '+json.dumps(pair,separators=(',',':')),flush=True)
 # Persist pins, never deletion authority. A missing/stale pair blocks collection.
 with tempfile.NamedTemporaryFile(mode='w',dir=root,delete=False) as pins:
  json.dump([[pair[k]['generationId'],pair[k]['generationManifestSha256']] for k in ('active','rollback')],pins)
  pins.flush()
  os.fsync(pins.fileno())
 os.replace(pins.name,root/'.protected-v1.json')
except (OSError,ValueError,TypeError,KeyError,AssertionError):
 print('CHINA_PUBLICATION_PAIR_UNAVAILABLE predecessor_reference',flush=True)
time.sleep(60)
if conf.read_text()==new and not sp.check_output(['ss','-Htn','state','established','sport','=',':'+port],text=True).strip() and (':'+port+';') not in sp.check_output(['nginx','-T'],stderr=sp.STDOUT,text=True):
 docker('stop','-t','30',app['Id'])

# No local retirement on a pricing migration. Keep the old reader and its data
# for rollback even when it is not attached to the current container.
if gen['runtimeSha']!=prior['runtimeSha']:
 print('PRICING_MIGRATION_RETAINED',prior['generationId'],flush=True)
 sys.exit(0)
# Retirement requires a separate accepted-publication witness and a fresh lease.
print('LOCAL_RETIREMENT_DEFERRED',flush=True)
