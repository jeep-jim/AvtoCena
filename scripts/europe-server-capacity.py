#!/usr/bin/env python3
"""Fixed read-only host disk inventory; no environment values or application rows."""
import datetime,hashlib,json,os,re,shutil,stat,subprocess,time,urllib.request
from pathlib import Path
START=time.monotonic()
KOREA_ROOT=Path('/opt/avtocena/catalog-korea')
KOREA_PIN_TARGET='gen_korea_47367462427_1'
KOREA_DATABASES=('query.sqlite','details.sqlite','reports.sqlite')
PROC_ROOT=Path('/proc')
MAX_PROCESSES=32768
MAX_DESCRIPTORS=262144
MAX_PIN_ROWS=4096
def public_value(value):
 if isinstance(value,str):
  return re.sub(r'(?<![a-fA-F0-9])([a-fA-F0-9]{32})(?![a-fA-F0-9])',
   lambda match:'attempt-sha256-'+hashlib.sha256(match.group(1).encode()).hexdigest()[:16],value)
 if isinstance(value,dict):return {public_value(k):public_value(v) for k,v in value.items()}
 if isinstance(value,(tuple,list)):return [public_value(v) for v in value]
 return value
def emit(event,**data):print(json.dumps(public_value({'event':event,**data}),sort_keys=True),flush=True)
def run(args,timeout=35):
 if time.monotonic()-START>300:raise RuntimeError('inventory_deadline')
 p=subprocess.run(args,capture_output=True,text=True,timeout=timeout)
 if p.returncode or len(p.stdout)>32*1024*1024:raise RuntimeError('inventory_command')
 return p.stdout
def snapshot():
 ids=run(['docker','ps','-aq','--no-trunc']).split()
 if len(ids)>512 or any(not re.fullmatch('[a-f0-9]{64}',i) for i in ids):raise RuntimeError('container_inventory')
 cs=json.loads(run(['docker','container','inspect',*ids])) if ids else []
 return cs
def view(c):
 cfg=c.get('Config',{});labels=cfg.get('Labels') or {};state=c.get('State',{})
 return {'id':c['Id'],'name':c.get('Name'),'image':c.get('Image'),'created':c.get('Created'),
 'revision':labels.get('org.opencontainers.image.revision'),'role':labels.get('avtocena.role'),
 'state':{k:state.get(k) for k in ['Status','Running','Pid','StartedAt','FinishedAt']},
 'mounts':[{k:m.get(k) for k in ['Type','Source','Destination','RW']} for m in c.get('Mounts',[])],
 'fingerprint':hashlib.sha256(json.dumps(c,sort_keys=True,separators=(',',':')).encode()).hexdigest()}
def container_identity(c):
 # Healthcheck logs change without a runtime transition. Hash only identity,
 # configuration and process lifetime fields; never print environment values.
 value={k:c.get(k) for k in ['Id','Name','Image','Created','Config','HostConfig','RestartCount']}
 value['Mounts']=sorted(c.get('Mounts') or [],key=lambda x:json.dumps(x,sort_keys=True))
 value['State']={k:c.get('State',{}).get(k) for k in ['Status','Running','Pid','StartedAt','FinishedAt','Paused','Restarting','Dead']}
 return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def identity_set(containers):return {c['Id']:container_identity(c) for c in containers}
def bounded_read(p,limit):
 fd=os.open(p,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
 try:
  before=os.fstat(fd)
  if not stat.S_ISREG(before.st_mode) or before.st_size>limit:raise RuntimeError('pin_file_shape')
  raw=b''
  while len(raw)<=limit:
   chunk=os.read(fd,min(65536,limit+1-len(raw)))
   if not chunk:break
   raw+=chunk
  after=os.fstat(fd)
  if len(raw)>limit or (before.st_dev,before.st_ino,before.st_size,before.st_mtime_ns)!=(after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns):raise RuntimeError('pin_file_changed')
  return raw
 finally:os.close(fd)
def korea_pointer(root):
 p=root/'accepted.json'
 try:raw=bounded_read(p,4096)
 except FileNotFoundError:return {'found':False,'sha256':None,'current':None,'rollback':None}
 value=json.loads(raw)
 if value.get('version')!=1 or value.get('kind')!='korea-local-accepted-v1' or value.get('market')!='korea':raise RuntimeError('pin_pointer_shape')
 result={'found':True,'sha256':hashlib.sha256(raw).hexdigest()}
 for field in ['current','rollback']:
  ref=value.get(field)
  if ref is None and field=='rollback':result[field]=None;continue
  if not isinstance(ref,dict) or set(ref)!={'generationId','manifestSha256'} or not re.fullmatch(r'gen_korea_[1-9]\d*_[1-9]\d*',str(ref.get('generationId',''))) or not re.fullmatch(r'[a-f0-9]{64}',str(ref.get('manifestSha256',''))):raise RuntimeError('pin_pointer_reference')
  result[field]=ref
 return result
def process_identity(p):
 raw=bounded_read(p/'stat',16384).decode('utf-8')
 end=raw.rfind(')');head=raw[:raw.find(' ')];fields=raw[end+2:].split()
 if end<0 or head!=p.name or len(fields)<20 or not fields[1].isdigit() or not fields[19].isdigit():raise RuntimeError('pin_process_identity')
 return {'pid':int(p.name),'parentPid':int(fields[1]),'startTicks':int(fields[19])}
def container_for_process(p,identity,containers,proc_root):
 known={c['Id']:c for c in containers}
 cgroup=bounded_read(p/'cgroup',65536).decode('utf-8')
 ids=set(re.findall(r'(?<![a-f0-9])([a-f0-9]{64})(?![a-f0-9])',cgroup))&set(known)
 if len(ids)==1:return known[next(iter(ids))],'cgroup'
 if len(ids)>1:raise RuntimeError('pin_container_ambiguous')
 by_pid={c.get('State',{}).get('Pid'):c for c in containers if c.get('State',{}).get('Running') and c.get('State',{}).get('Pid',0)>0}
 current=identity;seen=set()
 for _ in range(128):
  if current['pid'] in by_pid:return by_pid[current['pid']],'process_ancestry'
  if current['parentPid']<=0 or current['parentPid'] in seen:return None,'unmatched'
  seen.add(current['pid']);current=process_identity(proc_root/str(current['parentPid']))
 raise RuntimeError('pin_ancestry_bound')
def korea_pin_snapshot(containers,root=KOREA_ROOT,proc_root=PROC_ROOT):
 result={'generationId':KOREA_PIN_TARGET,'readOnly':True,'complete':True,'pins':[],
  'processesScanned':0,'descriptorsScanned':0,'unreadableProcesses':0,'unstableProcesses':0}
 for p in (root,root/'generations',root/'generations'/KOREA_PIN_TARGET):
  try:info=p.lstat()
  except FileNotFoundError:
   result.update(targetPresent=False,pointer=korea_pointer(root) if root.exists() else {'found':False,'sha256':None,'current':None,'rollback':None})
   return result
  if not stat.S_ISDIR(info.st_mode) or stat.S_ISLNK(info.st_mode):raise RuntimeError('pin_directory_shape')
 result['pointer']=korea_pointer(root);folder=root/'generations'/KOREA_PIN_TARGET
 result['targetPresent']=True
 result['targetReferenced']=any(ref and ref['generationId']==KOREA_PIN_TARGET for ref in [result['pointer']['current'],result['pointer']['rollback']])
 files={}
 for name in KOREA_DATABASES:
  p=folder/name;info=p.lstat()
  if not stat.S_ISREG(info.st_mode) or info.st_nlink!=1:raise RuntimeError('pin_database_shape')
  files[(info.st_dev,info.st_ino)]={'database':name,'device':info.st_dev,'inode':info.st_ino,'bytes':info.st_size,'allocatedBytes':info.st_blocks*512}
 result['databases']=list(files.values())
 result['manifestSha256']=hashlib.sha256(bounded_read(folder/'GENERATION.json',2*1024*1024)).hexdigest()
 processes=[]
 for p in proc_root.iterdir():
  if p.name.isdigit():
   processes.append(p)
   if len(processes)>MAX_PROCESSES:raise RuntimeError('pin_process_bound')
 for p in sorted(processes,key=lambda p:int(p.name)):
  if time.monotonic()-START>300:raise RuntimeError('inventory_deadline')
  result['processesScanned']+=1;matches=[]
  try:
   before=process_identity(p)
   for fd in (p/'fd').iterdir():
    if not fd.name.isdigit():continue
    result['descriptorsScanned']+=1
    if result['descriptorsScanned']>MAX_DESCRIPTORS:raise RuntimeError('pin_descriptor_bound')
    try:info=fd.stat()
    except FileNotFoundError:continue
    key=(info.st_dev,info.st_ino)
    if key in files:matches.append({'fd':int(fd.name),**files[key]})
   if not matches:continue
   container,method=container_for_process(p,before,containers,proc_root)
   after=process_identity(p)
   if before!=after:
    result['unstableProcesses']+=1;result['complete']=False;continue
   for match in matches:
    result['pins'].append({**match,**before,'containerId':container['Id'] if container else None,
     'containerRevision':(container.get('Config',{}).get('Labels') or {}).get('org.opencontainers.image.revision') if container else None,
     'containerIdentitySha256':container_identity(container) if container else None,'containerMatch':method})
    if len(result['pins'])>MAX_PIN_ROWS:raise RuntimeError('pin_result_bound')
  except (FileNotFoundError,ProcessLookupError):
   if matches:result['unstableProcesses']+=1;result['complete']=False
  except PermissionError:result['unreadableProcesses']+=1;result['complete']=False
 result['pointerUnchanged']=korea_pointer(root)==result['pointer']
 if not result['pointerUnchanged']:result['complete']=False
 return result
def disk_view():
 disk=shutil.disk_usage('/');available=os.statvfs('/')
 return {'totalBytes':disk.total,'usedBytes':disk.used,'freeBytes':disk.free,
  'availableBytes':available.f_bavail*available.f_frsize,'freeInodes':available.f_favail}
def du(path,depth=1):
 if not Path(path).is_dir():return
 try:
  rows=[]
  for line in run(['du','-x','-B1','-d'+str(depth),path],60).splitlines():
   size,name=line.split('\t',1);rows.append({'path':name,'bytes':int(size)})
  emit('directory_sizes',root=path,rows=sorted(rows,key=lambda r:-r['bytes'])[:300])
 except Exception as e:emit('directory_size_unavailable',root=path,error=type(e).__name__)
def selected_json(p):
 st=p.lstat()
 if not stat.S_ISREG(st.st_mode) or st.st_size>2*1024*1024:return
 raw=p.read_bytes();v=json.loads(raw)
 if not isinstance(v,dict):return
 keep=['version','kind','market','transition','runtimeSha','retainedRuntime','release','imageId','retainedImageId','retainedRuntimeSha','generationId','generationManifestSha256','manifestSha256','acceptedAt','completed','published','status']
 result={k:v[k] for k in keep if k in v}
 for field in ['current','rollback','previousAcceptedState']:
  x=v.get(field)
  if isinstance(x,dict):
   if field=='previousAcceptedState':x=x.get('current',{})
   result[field]={k:x[k] for k in keep if k in x}
 emit('reference',path=str(p),bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest(),reference=result)
def main():
 emit('capacity_started',at=datetime.datetime.now(datetime.timezone.utc).isoformat(),readOnly=True,**disk_view())
 cs=snapshot()
 for c in cs:emit('container',**view(c))
 pins_before=korea_pin_snapshot(cs);emit('korea_reader_pins',phase='before',**pins_before)
 ids=sorted(set(run(['docker','image','ls','-aq','--no-trunc']).split()))
 if len(ids)>512 or any(not re.fullmatch('sha256:[a-f0-9]{64}',i) for i in ids):raise RuntimeError('image_inventory')
 images=json.loads(run(['docker','image','inspect',*ids])) if ids else []
 for im in images:
  labels=im.get('Config',{}).get('Labels') or {}
  emit('image',id=im['Id'],created=im.get('Created'),sizeBytes=im.get('Size'),repoTags=im.get('RepoTags') or [],revision=labels.get('org.opencontainers.image.revision'),source=labels.get('org.opencontainers.image.source'),application=labels.get('avtocena.application'),references=[c['Id'] for c in cs if c['Image']==im['Id']])
 for p in ['/opt/avtocena','/opt/avtocena/releases','/opt/avtocena/staging/incoming','/var/lib/docker','/var/lib/containerd','/tmp','/var/log'] :du(p)
 for market in ['korea','uae','green','georgia','europe']:
  base=Path('/opt/avtocena/catalog-'+market)
  if base.exists():
   du(str(base/'generations'))
   if (base/'accepted.json').exists():selected_json(base/'accepted.json')
 base=Path('/opt/avtocena/releases');dirs=list(base.glob('*/china-next/*')) if base.exists() else []
 if len(dirs)>1000:raise RuntimeError('release_directory_bound')
 for d in sorted(dirs):
  if not d.is_dir() or d.is_symlink():continue
  files=[]
  for p in sorted(d.glob('*')):
   st=p.lstat()
   if stat.S_ISREG(st.st_mode):files.append({'name':p.name,'bytes':st.st_size,'mtimeNs':st.st_mtime_ns,'inode':st.st_ino})
  emit('release_files',directory=str(d),files=files)
  for name in ['PLAN.json','ACCEPTED.json','ROLLED_BACK.json','PREPARED.json','RETIRED.json','image-receipt.json']:
   p=d/name
   if p.exists():
    try:selected_json(p)
    except Exception as e:emit('reference_unreadable',path=str(p),error=type(e).__name__)
 try:
  with urllib.request.urlopen('https://avtocena.com/api/health',timeout=20) as response:h=json.load(response)
  emit('public_health',**{k:h[k] for k in ['ok','status','release','releaseSha','calculationVersion'] if k in h})
 except Exception as e:emit('public_health_unavailable',error=type(e).__name__)
 later=snapshot();pins_after=korea_pin_snapshot(later);emit('korea_reader_pins',phase='after',**pins_after)
 emit('capacity_complete',at=datetime.datetime.now(datetime.timezone.utc).isoformat(),readOnly=True,**disk_view(),containerReferencesUnchanged=identity_set(cs)==identity_set(later),koreaPointerUnchanged=pins_before.get('pointer')==pins_after.get('pointer'),koreaPinsUnchanged=pins_before.get('pins')==pins_after.get('pins'),koreaPinInventoryComplete=pins_before['complete'] and pins_after['complete'],containerCount=len(cs),imageCount=len(images),elapsedSeconds=round(time.monotonic()-START,2))
if __name__=='__main__':
 try:main()
 except Exception as e:
  emit('capacity_failed',readOnly=True,error=str(e) if isinstance(e,RuntimeError) else type(e).__name__);raise SystemExit(1)
