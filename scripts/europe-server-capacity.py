#!/usr/bin/env python3
"""Fixed read-only host disk inventory; no environment values or application rows."""
import datetime,hashlib,json,os,re,shutil,stat,subprocess,time,urllib.request
from pathlib import Path
START=time.monotonic()
def emit(event,**data):print(json.dumps({'event':event,**data},sort_keys=True),flush=True)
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
 keep=['version','kind','market','transition','runtimeSha','retainedRuntime','release','imageId','retainedImageId','retainedRuntimeSha','generationId','generationManifestSha256','manifestSha256','nonce','acceptedAt','completed','published','status']
 result={k:v[k] for k in keep if k in v}
 for field in ['current','rollback','previousAcceptedState']:
  x=v.get(field)
  if isinstance(x,dict):
   if field=='previousAcceptedState':x=x.get('current',{})
   result[field]={k:x[k] for k in keep if k in x}
 emit('reference',path=str(p),bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest(),reference=result)
def main():
 disk=shutil.disk_usage('/');emit('capacity_started',at=datetime.datetime.now(datetime.timezone.utc).isoformat(),readOnly=True,totalBytes=disk.total,usedBytes=disk.used,freeBytes=disk.free)
 cs=snapshot()
 for c in cs:emit('container',**view(c))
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
 after=shutil.disk_usage('/');later=snapshot()
 emit('capacity_complete',at=datetime.datetime.now(datetime.timezone.utc).isoformat(),readOnly=True,freeBytes=after.free,usedBytes=after.used,containerReferencesUnchanged=[view(c) for c in cs]==[view(c) for c in later],containerCount=len(cs),imageCount=len(images),elapsedSeconds=round(time.monotonic()-START,2))
try:main()
except Exception as e:
 emit('capacity_failed',readOnly=True,error=str(e) if isinstance(e,RuntimeError) else type(e).__name__);raise SystemExit(1)
