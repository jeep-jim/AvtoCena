#!/usr/bin/env python3
"""One fixed ordinary read on the inactive rollback; no restart or cleanup.

The runner injects the hash-verified capacity module as CAPACITY. Its main is
never run. No source files, receipts, payloads or credentials are printed.
"""
import contextlib
import fcntl
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import signal
import stat
import sys
import time

CAPACITY_SHA256 = 'c97859e1861b601f5856c473b1abc8a29aca1b1d5e9b3ac0985013e46a3a4b88'
CURRENT = {'id':'e006b792a62d71dd31cd5d91a682757d38a4e22be9e47919798fc503f881b0e1',
 'name':'/avtocena-china-next-cddbf8b56612-2984ac34',
 'runtime':'cddbf8b56612f71b4a18f55417adde16704109ad',
 'image':'sha256:97c51cdbbb1543d18f05f8ab7ac36dbc772d653b73c28ef27600b773b6793693'}
TARGET = {'id':'9c3296a790e7df2689c8c1f7752ca76950da2edde9517cdb34cd5e0a961b2588',
 'name':'/avtocena-china-next-8f04ee098658-b6057639',
 'runtime':'8f04ee098658b4c0930f3c47e69a23040a8af462',
 'image':'sha256:676ae9a23bbde92b3112bc58510614b7c07d629451b4eed6c46673919ba8b320'}
CALCULATION = '4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'
KOREA_CURRENT = {'generationId':'gen_korea_48208256829_1',
 'manifestSha256':'fd00ee4a314287fc3b1cd498a38a35fc70d5cf3d9338dcd09dae5fd4aa369920'}
KOREA_ROLLBACK = {'generationId':'gen_korea_47646496901_1',
 'manifestSha256':'8122719fcd94e7ef7cc044c406d14f54226a745146935ad8675bc5a3662ceb88'}
POINTER_SHA256 = '984c86892383d25d4d722dd64140932f676923a85b58db5107fb51860095d985'
OLD_GENERATION = 'gen_korea_47367462427_1'
KOREA_ROOT = Path('/opt/avtocena/catalog-korea')
KOREA_MOUNT = '/run/avtocena-korea-catalog'
INGRESS = Path('/etc/nginx/conf.d/avtocena-prepare.conf')
WARM_PATH = '/api/catalog/search?market=korea&page=1&pageSize=1'
LOCKS = ('avtocena-staging-prepare','avtocena-runtime-change','avtocena-korea-generation')
REQUEST_SECONDS, POST_SCAN_SECONDS, TOTAL_SECONDS = 180, 30, 360
REPORT_BYTES = 8192

class Refused(Exception):
 def __init__(self, code):
  super().__init__('europe_rollback_warmup_refused'); self.code = code

def need(value, code):
 if not value: raise Refused(code)

@contextlib.contextmanager
def bounded(seconds):
 need(seconds > 0, 'deadline')
 previous = signal.getsignal(signal.SIGALRM)
 need(signal.getitimer(signal.ITIMER_REAL) == (0.0,0.0), 'timer_scope')
 def expired(*unused): raise Refused('deadline')
 signal.signal(signal.SIGALRM, expired); signal.setitimer(signal.ITIMER_REAL, seconds)
 try: yield
 finally:
  signal.setitimer(signal.ITIMER_REAL, 0); signal.signal(signal.SIGALRM, previous)

@contextlib.contextmanager
def held_locks():
 descriptors = []
 try:
  for name in LOCKS:
   fd = os.open('/run/lock/' + name + '.lock', os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
   descriptors.append(fd); info = os.fstat(fd)
   need(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1, 'lock_identity')
   try: fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
   except BlockingIOError: raise Refused('busy') from None
  yield
 finally:
  for fd in reversed(descriptors): os.close(fd)

def checked_capacity(namespace, source_sha):
 need(isinstance(namespace,dict) and source_sha == CAPACITY_SHA256
      and namespace.get('__name__') == 'europe_capacity_fixed', 'capacity_binding')
 for key in ('snapshot','identity_set','bounded_read','korea_pin_snapshot','korea_pointer'):
  need(callable(namespace.get(key)), 'capacity_binding')
 need(namespace.get('KOREA_PIN_TARGET') == OLD_GENERATION
      and namespace.get('KOREA_ROOT') == KOREA_ROOT, 'capacity_binding')
 return namespace

def checked_container(row, pin):
 need(isinstance(row,dict) and row.get('Id') == pin['id'] and row.get('Name') == pin['name']
      and row.get('Image') == pin['image'], 'container_binding')
 config, host, state = row.get('Config',{}), row.get('HostConfig',{}), row.get('State',{})
 labels, entries = config.get('Labels') or {}, config.get('Env')
 need(labels.get('org.opencontainers.image.revision') == pin['runtime']
      and labels.get('avtocena.role') == 'independent-china'
      and state.get('Status') == 'running' and state.get('Running') is True
      and all(state.get(key) is False for key in ('Paused','Restarting','Dead'))
      and type(state.get('Pid')) is int and state['Pid'] > 0 and host.get('Privileged') is False,
      'container_binding')
 need(isinstance(entries,list) and all(isinstance(item,str) and '=' in item for item in entries), 'container_environment')
 env = dict(item.split('=',1) for item in entries)
 need(len(env) == len(entries) and env.get('AVTOCENA_RELEASE_SHA') == pin['runtime']
      and env.get('CATALOG_KOREA_LOCAL_ROOT') == KOREA_MOUNT, 'container_environment')
 mounts = row.get('Mounts')
 need(isinstance(mounts,list) and len(mounts) == 9
      and all(isinstance(item,dict) and item.get('Type') == 'bind' and item.get('RW') is False
              and isinstance(item.get('Source'),str) and isinstance(item.get('Destination'),str) for item in mounts), 'mounts')
 by_destination = {item['Destination']:item['Source'] for item in mounts}
 nonce = labels.get('avtocena.china.nonce','')
 need(re.fullmatch('[a-f0-9]{32}',nonce) is not None, 'mounts')
 expected = {KOREA_MOUNT:str(KOREA_ROOT), '/run/avtocena-uae-catalog':'/opt/avtocena/catalog-uae',
  '/run/avtocena-green-catalog':'/opt/avtocena/catalog-green', '/run/avtocena-georgia-catalog':'/opt/avtocena/catalog-georgia',
  '/run/avtocena-metrics':'/opt/avtocena/metrics',
  '/run/avtocena-china-switch':'/opt/avtocena/releases/85296f6b8797aaa93227b69da7e9e9e928e8f9b5/china-private',
  '/run/avtocena-node-resources':'/opt/avtocena/releases/56d6b94fea70457e0ce2b0820596da9972846b90/aj-resources',
  '/app/data/knowledge/encyclopedia/calculation-v1.json':'/opt/avtocena/releases/56d6b94fea70457e0ce2b0820596da9972846b90/aj-private/calculation-v1.json',
  '/run/avtocena-china-generation':'/opt/avtocena/releases/' + pin['runtime'] + '/china-next/' + nonce + '/generation'}
 need(by_destination == expected, 'mounts')
 bindings = host.get('PortBindings')
 need(isinstance(bindings,dict) and set(bindings) == {'3000/tcp'} and isinstance(bindings['3000/tcp'],list)
      and len(bindings['3000/tcp']) == 1, 'port_binding')
 binding = bindings['3000/tcp'][0]
 need(isinstance(binding,dict) and set(binding) == {'HostIp','HostPort'} and binding['HostIp'] == '127.0.0.1'
      and isinstance(binding['HostPort'],str) and re.fullmatch('300[0-9]|3010',binding['HostPort']), 'port_binding')
 return int(binding['HostPort'])

def checked_pointer(value):
 need(isinstance(value,dict) and value.get('found') is True and value.get('sha256') == POINTER_SHA256
      and value.get('current') == KOREA_CURRENT and value.get('rollback') == KOREA_ROLLBACK, 'korea_pointer')
 return value

def routing(capacity):
 paths = {INGRESS,Path('/etc/nginx/nginx.conf')}
 for root,pattern in ((Path('/etc/nginx/conf.d'),'*.conf'),(Path('/etc/nginx/sites-enabled'),'*')):
  if root.exists(): paths.update(root.glob(pattern))
 need(len(paths) <= 100, 'routing_bound')
 fingerprints, ports, primary = {}, set(), None
 for filename in sorted(paths):
  resolved = filename.resolve(strict=True)
  need(resolved.is_relative_to('/etc/nginx'), 'routing_path')
  raw = capacity['bounded_read'](resolved,512*1024); decoded = raw.decode('utf-8')
  fingerprints[str(filename)] = [str(resolved),hashlib.sha256(raw).hexdigest()]
  ports.update(int(value) for value in re.findall(r'(?:127\.0\.0\.1|localhost|\[::1\]):([0-9]+)',decoded))
  if filename == INGRESS:
   primary = set(int(value) for value in re.findall(r'proxy_pass\s+http://127\.0\.0\.1:([0-9]+)\s*;',decoded))
 need(primary is not None and len(primary) == 1, 'routing')
 return {'fingerprints':fingerprints,'ports':ports,'backend':next(iter(primary))}

def get_json(endpoint, port, seconds):
 need(endpoint in ('public_health','current_health','rollback_health','warm'), 'request_scope')
 need((endpoint == 'public_health' and port is None)
      or (endpoint != 'public_health' and type(port) is int and 3000 <= port <= 3010), 'request_scope')
 target = WARM_PATH if endpoint == 'warm' else '/api/health'
 limit = 1024 * 1024 if endpoint == 'warm' else 65536
 connection = (http.client.HTTPSConnection('avtocena.com',timeout=seconds) if endpoint == 'public_health'
               else http.client.HTTPConnection('127.0.0.1',port,timeout=seconds))
 try:
  connection.request('GET',target,headers={'Host':'avtocena.com','Accept':'application/json','Cache-Control':'no-cache'})
  response = connection.getresponse(); raw = response.read(limit + 1)
  need(response.status == 200 and len(raw) <= limit and 'application/json' in (response.getheader('Content-Type') or '').lower(), 'http_response')
  value = json.loads(raw)
  need(isinstance(value,dict), 'http_response')
  return value,{key.lower():value for key,value in response.getheaders()}
 finally: connection.close()

def checked_health(value, runtime):
 need(value.get('ok') is True and value.get('releaseSha') == runtime
      and value.get('calculationVersion') == CALCULATION, 'health')
 return {'ok':True,'releaseSha':runtime,'calculationVersion':CALCULATION}

def checked_response(value, headers):
 need(value.get('ok') is True and type(value.get('total')) is int and value['total'] > 0
      and isinstance(value.get('items'),list) and len(value['items']) == 1
      and value.get('preparedKorea',{}).get('generationId') == KOREA_CURRENT['generationId']
      and value.get('preparedKorea',{}).get('manifestSha256') == KOREA_CURRENT['manifestSha256']
      and headers.get('x-avtocena-korea-generation') == KOREA_CURRENT['generationId']
      and headers.get('x-avtocena-korea-manifest') == KOREA_CURRENT['manifestSha256'], 'warm_response')
 return {'total':value['total'],'items':1}

def checked_pins(value, pointer, before=False):
 need(isinstance(value,dict) and value.get('complete') is True and value.get('pointerUnchanged') is True
      and value.get('pointer') == pointer and value.get('generationId') == OLD_GENERATION
      and value.get('targetPresent') is True and value.get('targetReferenced') is False
      and value.get('unreadableProcesses') == 0 and value.get('unstableProcesses') == 0
      and isinstance(value.get('pins'),list), 'pin_inventory')
 if before:
  need(all(row.get('containerId') == TARGET['id'] and row.get('containerRevision') == TARGET['runtime']
           and row.get('containerMatch') in ('cgroup','process_ancestry') for row in value['pins']), 'foreign_reader')
 return len(value['pins'])

def pin_target_identity(value):
 databases = value.get('databases')
 need(isinstance(value.get('manifestSha256'),str) and re.fullmatch('[a-f0-9]{64}',value['manifestSha256'])
      and isinstance(databases,list) and len(databases) == 3
      and sorted(row.get('database','') for row in databases) == ['details.sqlite','query.sqlite','reports.sqlite'], 'pin_target')
 for row in databases:
  need(set(row) == {'database','device','inode','bytes','allocatedBytes'}
       and all(type(row.get(key)) is int and row[key] > 0 for key in ('device','inode','bytes'))
       and type(row.get('allocatedBytes')) is int and row['allocatedBytes'] >= 0, 'pin_target')
 need(len({(row['device'],row['inode']) for row in databases}) == 3,'pin_target')
 return {'manifestSha256':value['manifestSha256'],'databases':sorted(databases,key=lambda row:row['database'])}

def observe(capacity, source_sha, *, transport=get_json, routing_reader=routing, lock_context=held_locks,
            clock=time.monotonic, sleep=time.sleep):
 report = {'version':1,'kind':'europe-rollback-korea-warmup-v1','diagnosticOnly':True,'readOnly':True,
  'completed':False,'status':'failed','phase':'binding','releaseAuthority':False,'cleanupAuthorized':False,
  'warmRequests':0,'healthRequests':0,'warmResponseVerified':False,'requestOutcome':'not_attempted',
  'pinsBefore':None,'pinsAfter':None,'postPinScans':0,'oldPinsClearedObserved':None,
  'containerIdentitiesUnchanged':False,'routingUnchanged':False,'koreaPointerUnchanged':False,'healthUnchanged':False,
  'dockerWrites':0,'filesystemWrites':0,'restarts':0,'deletions':0,'forcedGc':0,'directSupplierRequests':0}
 started = clock(); deadline = started + TOTAL_SECONDS
 def call(seconds, fn):
  remaining = min(seconds,deadline-clock()); need(remaining > 0,'deadline')
  with bounded(remaining): return fn()
 def snapshot():
  rows = call(30,capacity['snapshot'])
  need(isinstance(rows,list) and 2 <= len(rows) <= 512 and all(isinstance(row,dict)
       and isinstance(row.get('Id'),str) and re.fullmatch('[a-f0-9]{64}',row['Id']) for row in rows), 'container_inventory')
  indexed = {row['Id']:row for row in rows}; need(len(indexed) == len(rows),'container_inventory')
  need(CURRENT['id'] in indexed and TARGET['id'] in indexed,'container_binding')
  ports = {'current':checked_container(indexed[CURRENT['id']],CURRENT),'target':checked_container(indexed[TARGET['id']],TARGET)}
  need(ports['current'] != ports['target'], 'target_routed')
  return rows,capacity['identity_set'](rows),ports
 def check_health(ports):
  result = []
  for endpoint,port,runtime in [('current_health',ports['current'],CURRENT['runtime']),
    ('rollback_health',ports['target'],TARGET['runtime']),('public_health',None,CURRENT['runtime'])]:
   report['healthRequests'] += 1
   value,_ = call(10,lambda:transport(endpoint,port,10)); result.append(checked_health(value,runtime))
  return result
 try:
  capacity = checked_capacity(capacity,source_sha)
  with lock_context():
   report['phase'] = 'before'
   containers,identities,ports = snapshot(); route = call(10,lambda:routing_reader(capacity))
   need(route['backend'] == ports['current'] and ports['target'] not in route['ports'],'target_routed')
   pointer = checked_pointer(capacity['korea_pointer'](KOREA_ROOT)); health = check_health(ports)
   pins = call(30,lambda:capacity['korea_pin_snapshot'](containers))
   report['pinsBefore'] = checked_pins(pins,pointer,before=True)
   target_identity = pin_target_identity(pins)
   # Revalidate every boundary immediately before the one request.
   latest,latest_ids,latest_ports = snapshot()
   need(latest_ids == identities and latest_ports == ports and routing_reader(capacity) == route
        and capacity['korea_pointer'](KOREA_ROOT) == pointer,'before_changed')
   if report['pinsBefore']:
    report['phase'] = 'warm'; report['warmRequests'] = 1; report['requestOutcome'] = 'unknown'
    try:
     value,headers = call(REQUEST_SECONDS,lambda:transport('warm',ports['target'],REQUEST_SECONDS))
     report['response'] = checked_response(value,headers)
     report['warmResponseVerified'] = True; report['requestOutcome'] = 'verified'
    except Exception:
     # Timeout does not cancel the application's asynchronous initialization.
     # No retry, and no claim that an unknown request had no in-memory effect.
     report['errorCode'] = 'warm_request_unverified'
   else: report['requestOutcome'] = 'already_unpinned'
   report['phase'] = 'after_pins'
   def scan_after():
    for index in range(4):
     value = capacity['korea_pin_snapshot'](latest); report['postPinScans'] += 1
     report['pinsAfter'] = checked_pins(value,pointer)
     need(pin_target_identity(value) == target_identity,'pin_target_changed')
     if report['pinsAfter'] == 0: return
     if index < 3: sleep(5)
   try: call(POST_SCAN_SECONDS,scan_after)
   except Exception:
    report['pinsAfter'] = None; report['errorCode'] = report.get('errorCode','pin_observation_unverified')
   report['phase'] = 'after'
   after,after_ids,after_ports = snapshot()
   report['containerIdentitiesUnchanged'] = after_ids == identities and after_ports == ports
   report['routingUnchanged'] = call(10,lambda:routing_reader(capacity)) == route
   report['koreaPointerUnchanged'] = capacity['korea_pointer'](KOREA_ROOT) == pointer
   report['healthUnchanged'] = check_health(after_ports) == health
   need(all(report[key] for key in ('containerIdentitiesUnchanged','routingUnchanged','koreaPointerUnchanged','healthUnchanged')),'after_changed')
   report['oldPinsClearedObserved'] = report['pinsAfter'] == 0 if report['pinsAfter'] is not None else None
   if 'errorCode' not in report:
    report['completed'] = True
    report['status'] = 'unpin_observed' if report['oldPinsClearedObserved'] else 'pins_remain'
   report['phase'] = 'complete'
 except Exception as error:
  report['errorCode'] = error.code if isinstance(error,Refused) else 'observation_unavailable'
 report['elapsedSeconds'] = round(max(0,clock()-started),3)
 return report

def main():
 need(len(sys.argv) == 1,'arguments')
 report = observe(globals().get('CAPACITY'),globals().get('CAPACITY_SOURCE_SHA256'))
 raw = json.dumps(report,sort_keys=True,separators=(',',':'))
 need(len(raw.encode()) <= REPORT_BYTES,'report_size')
 print(raw,flush=True)
 return 0 if report['completed'] else 1

if __name__ == '__main__':
 try: sys.exit(main())
 except Exception:
  print('{"kind":"europe-rollback-korea-warmup-v1","completed":false,"errorCode":"observer_failed"}',flush=True)
  sys.exit(1)
