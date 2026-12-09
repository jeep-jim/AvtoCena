#!/usr/bin/env python3
"""Offline boundary tests; no Docker, network, production file or mutation."""
import contextlib
import copy
import hashlib
import http.client
import importlib.util
import io
import json
import os
from pathlib import Path
import signal
import tempfile
import types
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('warmup',ROOT/'scripts/europe-rollback-korea-warmup.py')
warmup = importlib.util.module_from_spec(SPEC); SPEC.loader.exec_module(warmup)
CAPACITY_RAW = (ROOT/'scripts/europe-server-capacity.py').read_bytes()
CAPACITY = {'__name__':'europe_capacity_fixed'}
exec(compile(CAPACITY_RAW,'<fixed-capacity>','exec'),CAPACITY)
CANARY = 'PRIVATE_PAYLOAD_ENV_NONCE_DO_NOT_PRINT'

def container(pin,port):
 nonce = 'e' * 32
 fixed = {warmup.KOREA_MOUNT:str(warmup.KOREA_ROOT),
  '/run/avtocena-uae-catalog':'/opt/avtocena/catalog-uae',
  '/run/avtocena-green-catalog':'/opt/avtocena/catalog-green',
  '/run/avtocena-georgia-catalog':'/opt/avtocena/catalog-georgia',
  '/run/avtocena-metrics':'/opt/avtocena/metrics',
  '/run/avtocena-china-switch':'/opt/avtocena/releases/85296f6b8797aaa93227b69da7e9e9e928e8f9b5/china-private',
  '/run/avtocena-node-resources':'/opt/avtocena/releases/56d6b94fea70457e0ce2b0820596da9972846b90/aj-resources',
  '/app/data/knowledge/encyclopedia/calculation-v1.json':'/opt/avtocena/releases/56d6b94fea70457e0ce2b0820596da9972846b90/aj-private/calculation-v1.json',
  '/run/avtocena-china-generation':'/opt/avtocena/releases/'+pin['runtime']+'/china-next/'+nonce+'/generation'}
 return {'Id':pin['id'],'Name':pin['name'],'Image':pin['image'],'Created':'2026-12-08T00:00:00Z',
  'Config':{'Env':['AVTOCENA_RELEASE_SHA='+pin['runtime'],'CATALOG_KOREA_LOCAL_ROOT='+warmup.KOREA_MOUNT,'PRIVATE='+CANARY],
   'Labels':{'org.opencontainers.image.revision':pin['runtime'],'avtocena.role':'independent-china','avtocena.china.nonce':nonce}},
  'HostConfig':{'Privileged':False,'PortBindings':{'3000/tcp':[{'HostIp':'127.0.0.1','HostPort':str(port)}]}},
  'Mounts':[{'Type':'bind','Source':source,'Destination':destination,'RW':False} for destination,source in fixed.items()],
  'RestartCount':0,'State':{'Status':'running','Running':True,'Paused':False,'Restarting':False,'Dead':False,
   'Pid':port,'StartedAt':'2026-12-08T00:00:00Z','FinishedAt':'0001-01-01T00:00:00Z','Health':{'Log':[CANARY]}}}

class Fixture:
 def __init__(self):
  self.rows = [container(warmup.CURRENT,3001),container(warmup.TARGET,3002)]
  self.pointer = {'found':True,'sha256':warmup.POINTER_SHA256,'current':copy.deepcopy(warmup.KOREA_CURRENT),
   'rollback':copy.deepcopy(warmup.KOREA_ROLLBACK)}
  self.route = {'fingerprints':{'private-config':['fixed-path','a'*64]},'ports':{3001},'backend':3001}
  self.pins = {'generationId':warmup.OLD_GENERATION,'complete':True,'pointerUnchanged':True,
   'pointer':copy.deepcopy(self.pointer),'targetPresent':True,'targetReferenced':False,'unreadableProcesses':0,
   'unstableProcesses':0,'manifestSha256':'b'*64,
   'databases':[{'database':name,'device':1,'inode':index+1,'bytes':100,'allocatedBytes':4096}
                for index,name in enumerate(['details.sqlite','query.sqlite','reports.sqlite'])],
   'pins':[{'containerId':warmup.TARGET['id'],'containerRevision':warmup.TARGET['runtime'],
            'containerMatch':'cgroup','fd':fd} for fd in (39,41,42,43)]}
  self.cap = {**CAPACITY,'snapshot':self.snapshot,'korea_pointer':lambda root:copy.deepcopy(self.pointer),
              'korea_pin_snapshot':self.scan}
  self.calls = []; self.scans = 0; self.snapshots = 0; self.route_calls = 0
  self.time = 0; self.clear = True; self.warm = None; self.after_scan = None
 def snapshot(self):
  self.snapshots += 1; return copy.deepcopy(self.rows)
 def scan(self,rows):
  self.scans += 1; value = copy.deepcopy(self.pins)
  if self.scans > 1:
   if self.clear: value['pins'] = []
   if self.after_scan: self.after_scan(value)
  return value
 def routing(self,capacity):
  self.route_calls += 1; return copy.deepcopy(self.route)
 def sleep(self,seconds): self.time += seconds
 def transport(self,endpoint,port,seconds):
  self.calls.append((endpoint,port,seconds))
  if endpoint != 'warm':
   runtime = warmup.TARGET['runtime'] if endpoint == 'rollback_health' else warmup.CURRENT['runtime']
   return {'ok':True,'releaseSha':runtime,'calculationVersion':warmup.CALCULATION,'private':CANARY},{}
  if self.warm: return self.warm()
  return {'ok':True,'total':123,'items':[{'private':CANARY,'url':'https://private.invalid/'+CANARY}],
          'preparedKorea':copy.deepcopy(warmup.KOREA_CURRENT)}, {
   'x-avtocena-korea-generation':warmup.KOREA_CURRENT['generationId'],
   'x-avtocena-korea-manifest':warmup.KOREA_CURRENT['manifestSha256']}
 def run(self):
  return warmup.observe(self.cap,warmup.CAPACITY_SHA256,transport=self.transport,routing_reader=self.routing,
   lock_context=contextlib.nullcontext,clock=lambda:self.time,sleep=self.sleep)

class WarmupTests(unittest.TestCase):
 def safe(self,report):
  text = json.dumps(report)
  self.assertLess(len(text.encode()),warmup.REPORT_BYTES)
  for secret in [CANARY,'https://','private-config','fixed-path','eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee']:
   self.assertNotIn(secret,text)
  self.assertFalse(report['releaseAuthority']); self.assertFalse(report['cleanupAuthorized'])
  for field in ('dockerWrites','filesystemWrites','restarts','deletions','forcedGc','directSupplierRequests'):
   self.assertEqual(report[field],0)
 def test_exact_capacity_source_and_pin_are_frozen(self):
  self.assertEqual(hashlib.sha256(CAPACITY_RAW).hexdigest(),warmup.CAPACITY_SHA256)
  self.assertEqual(warmup.REQUEST_SECONDS,180); self.assertEqual(warmup.POST_SCAN_SECONDS,30)
  self.assertIs(warmup.checked_capacity(CAPACITY,warmup.CAPACITY_SHA256),CAPACITY)
  for namespace,checksum in [(CAPACITY,'a'*64),({**CAPACITY,'KOREA_PIN_TARGET':'other'},warmup.CAPACITY_SHA256),
                             ({**CAPACITY,'__name__':'__main__'},warmup.CAPACITY_SHA256)]:
   with self.assertRaises(warmup.Refused): warmup.checked_capacity(namespace,checksum)
 def test_one_verified_local_get_observes_clear_pins_and_preserves_every_boundary(self):
  f = Fixture(); report = f.run(); self.safe(report)
  self.assertTrue(report['completed']); self.assertEqual(report['status'],'unpin_observed')
  self.assertEqual(report['pinsBefore'],4); self.assertEqual(report['pinsAfter'],0)
  self.assertTrue(report['oldPinsClearedObserved']); self.assertEqual(report['response'],{'total':123,'items':1})
  self.assertEqual(f.calls.count(('warm',3002,180)),1); self.assertEqual(len(f.calls),7)
  self.assertEqual(report['healthRequests'],6); self.assertEqual(report['postPinScans'],1)
  for key in ('containerIdentitiesUnchanged','routingUnchanged','koreaPointerUnchanged','healthUnchanged'):
   self.assertTrue(report[key])
 def test_remaining_pins_are_observed_and_never_force_closed(self):
  f = Fixture(); f.clear = False; report = f.run(); self.safe(report)
  self.assertTrue(report['completed']); self.assertEqual(report['status'],'pins_remain')
  self.assertFalse(report['oldPinsClearedObserved']); self.assertEqual(report['pinsAfter'],4)
  self.assertEqual(report['postPinScans'],4); self.assertEqual(f.time,15)
  self.assertEqual(report['warmRequests'],1)
 def test_already_unpinned_skips_warm_request_and_still_checks_after(self):
  f = Fixture(); f.pins['pins'] = []; report = f.run(); self.safe(report)
  self.assertTrue(report['completed']); self.assertEqual(report['warmRequests'],0)
  self.assertEqual(report['requestOutcome'],'already_unpinned'); self.assertEqual(len(f.calls),6)
 def test_timeout_is_unknown_even_when_later_inventory_has_no_old_handles(self):
  f = Fixture()
  def timeout(): raise TimeoutError(CANARY)
  f.warm = timeout; report = f.run(); self.safe(report)
  self.assertFalse(report['completed']); self.assertEqual(report['requestOutcome'],'unknown')
  self.assertTrue(report['oldPinsClearedObserved']); self.assertTrue(report['containerIdentitiesUnchanged'])
  self.assertEqual(report['warmRequests'],1); self.assertEqual(len(f.calls),7)
 def test_response_requires_new_generation_headers_items_and_positive_total(self):
  mutations = [lambda value,headers:value.update(ok=False),lambda value,headers:value.update(total=True),
   lambda value,headers:value.update(total=0),lambda value,headers:value.update(items=[]),
   lambda value,headers:value['preparedKorea'].update(generationId=warmup.OLD_GENERATION),
   lambda value,headers:headers.update({'x-avtocena-korea-manifest':'0'*64})]
  for mutate in mutations:
   with self.subTest(mutation=mutate):
    f = Fixture(); value,headers = f.transport('warm',3002,180); f.calls.clear(); mutate(value,headers)
    f.warm = lambda:(value,headers); report = f.run(); self.safe(report)
    self.assertFalse(report['completed']); self.assertEqual(report['warmRequests'],1)
    self.assertFalse(report['warmResponseVerified'])
 def test_missing_or_wrong_local_env_and_duplicate_environment_never_reach_catalog(self):
  for change in ('missing','wrong','duplicate'):
   with self.subTest(change=change):
    f = Fixture(); entries = f.rows[1]['Config']['Env']
    if change == 'missing': entries[:] = [row for row in entries if not row.startswith('CATALOG_KOREA_LOCAL_ROOT=')]
    if change == 'wrong': entries[1] = 'CATALOG_KOREA_LOCAL_ROOT=/other'
    if change == 'duplicate': entries.append(entries[1])
    report = f.run(); self.safe(report); self.assertFalse(report['completed']); self.assertEqual(report['warmRequests'],0)
 def test_wrong_container_identity_image_revision_pid_or_writable_mount_refuses_before_get(self):
  mutations = [lambda row:row.update(Id='f'*64),lambda row:row.update(Name='/other'),
   lambda row:row.update(Image='sha256:'+'f'*64),
   lambda row:row['Config']['Labels'].update({'org.opencontainers.image.revision':'f'*40}),
   lambda row:row['State'].update(Pid=0),lambda row:row['State'].update(Restarting=True),
   lambda row:row['Mounts'][0].update(RW=True),lambda row:row['Mounts'][0].update(Source='/other'),
   lambda row:row['HostConfig']['PortBindings']['3000/tcp'][0].update(HostIp='0.0.0.0')]
  for mutate in mutations:
   with self.subTest(mutation=mutate):
    f = Fixture(); mutate(f.rows[1]); report = f.run(); self.safe(report)
    self.assertFalse(report['completed']); self.assertEqual(report['warmRequests'],0)
 def test_routed_rollback_or_wrong_live_ingress_never_reaches_catalog(self):
  for route in ({'ports':{3001,3002},'backend':3001},{'ports':{3002},'backend':3002}):
   f = Fixture(); f.route.update(route); report = f.run(); self.safe(report)
   self.assertFalse(report['completed']); self.assertEqual(report['warmRequests'],0)
 def test_pointer_identity_and_complete_pin_inventory_are_required_before_get(self):
  changes = [lambda f:f.pointer.update(sha256='a'*64),lambda f:f.pointer.update(current=warmup.KOREA_ROLLBACK),
   lambda f:f.pins.update(complete=False),lambda f:f.pins.update(pointerUnchanged=False),
   lambda f:f.pins.update(targetPresent=False),lambda f:f.pins.update(targetReferenced=True),
   lambda f:f.pins.update(unreadableProcesses=1),
   lambda f:f.pins['pins'][0].update(containerId=warmup.CURRENT['id'])]
  for change in changes:
   f = Fixture(); change(f); report = f.run(); self.safe(report)
   self.assertFalse(report['completed']); self.assertEqual(report['warmRequests'],0)
 def test_absent_changed_or_unreadable_target_cannot_report_released_handles(self):
  mutations = [lambda value:value.update(targetPresent=False),lambda value:value.update(complete=False),
   lambda value:value.update(unstableProcesses=1),lambda value:value.update(pointerUnchanged=False),
   lambda value:value.update(manifestSha256='a'*64),lambda value:value['databases'][0].update(inode=999),
   lambda value:value['databases'][0].update(bytes=101)]
  for mutate in mutations:
   f = Fixture(); f.after_scan = mutate; report = f.run(); self.safe(report)
   self.assertFalse(report['completed']); self.assertIsNone(report['oldPinsClearedObserved'])
   self.assertIsNone(report['pinsAfter']); self.assertTrue(report['containerIdentitiesUnchanged'])
 def test_after_container_pointer_routing_and_health_changes_fail(self):
  for change in ('container','pointer','routing','health'):
   f = Fixture(); original = f.transport
   def altered(endpoint,port,seconds):
    result = original(endpoint,port,seconds)
    if endpoint == 'warm':
     if change == 'container': f.rows[0]['State']['Pid'] += 1
     if change == 'pointer': f.pointer['sha256'] = 'c'*64
     if change == 'routing': f.route['fingerprints']['changed'] = True
    if change == 'health' and endpoint == 'public_health' and any(row[0] == 'warm' for row in f.calls):
     result[0]['releaseSha'] = warmup.TARGET['runtime']
    return result
   f.transport = altered; report = f.run(); self.safe(report)
   self.assertFalse(report['completed']); self.assertEqual(report['warmRequests'],1)
 def test_health_log_ticks_do_not_change_container_identity(self):
  f = Fixture(); original = f.transport
  def altered(endpoint,port,seconds):
   result = original(endpoint,port,seconds)
   if endpoint == 'warm': f.rows[1]['State']['Health']['Log'].append(CANARY)
   return result
  f.transport = altered; self.assertTrue(f.run()['completed'])
 def test_same_identity_is_checked_again_immediately_before_get(self):
  f = Fixture(); original = f.cap['snapshot']
  def changed():
   rows = original()
   if f.snapshots == 2: rows[0]['Config']['Env'].append('OTHER=changed')
   return rows
  f.cap['snapshot'] = changed; report = f.run(); self.safe(report)
  self.assertFalse(report['completed']); self.assertEqual(report['warmRequests'],0)
 def test_host_locks_are_existing_readonly_nonblocking_and_close_on_busy(self):
  opened,closed,locked = [],[],[]
  def fake_open(name,flags):
   self.assertNotEqual(flags & os.O_NOFOLLOW,0); self.assertEqual(flags & os.O_CREAT,0)
   self.assertEqual(flags & os.O_ACCMODE,os.O_RDONLY); opened.append(name); return len(opened)+10
  def lock(fd,flags):
   locked.append((fd,flags))
   if len(locked) == 2: raise BlockingIOError(CANARY)
  info = types.SimpleNamespace(st_mode=0o100600,st_uid=0,st_nlink=1)
  with patch.object(warmup.os,'open',side_effect=fake_open),patch.object(warmup.os,'fstat',return_value=info),\
       patch.object(warmup.os,'close',side_effect=closed.append),patch.object(warmup.fcntl,'flock',side_effect=lock):
   with self.assertRaises(warmup.Refused):
    with warmup.held_locks(): self.fail('busy lock must not enter')
  self.assertEqual(closed,[12,11]); self.assertEqual(len(opened),2)
  self.assertTrue(all(flags == warmup.fcntl.LOCK_EX|warmup.fcntl.LOCK_NB for _,flags in locked))
 def test_deadline_interrupts_a_hanging_operation_and_restores_signal_handler(self):
  previous = signal.getsignal(signal.SIGALRM)
  with self.assertRaises(warmup.Refused):
   with warmup.bounded(0.01): signal.pause()
  self.assertEqual(signal.getitimer(signal.ITIMER_REAL),(0.0,0.0))
  self.assertEqual(signal.getsignal(signal.SIGALRM),previous)
 def test_http_transport_has_one_get_fixed_path_no_redirect_retry_or_body(self):
  calls = []
  class Connection:
   def __init__(self,*args,**kwargs): calls.append(('connect',args,kwargs))
   def request(self,*args,**kwargs): calls.append(('request',args,kwargs))
   def getresponse(self): return self
   status = 200
   def read(self,limit): self.limit = limit; return b'{"ok":true}'
   def getheader(self,name): return 'application/json'
   def getheaders(self): return []
   def close(self): calls.append(('close',))
  with patch.object(warmup.http.client,'HTTPConnection',Connection):
   value,headers = warmup.get_json('warm',3002,180)
  request = [row for row in calls if row[0]=='request']
  self.assertEqual(len(request),1); self.assertEqual(request[0][1],('GET',warmup.WARM_PATH))
  self.assertNotIn('body',request[0][2]); self.assertNotIn('Cookie',request[0][2]['headers'])
  self.assertEqual(calls[0][1],('127.0.0.1',3002)); self.assertEqual(calls[-1],('close',))
  for endpoint,port in [('foreign',3002),('warm',80),('public_health',3002)]:
   with self.assertRaises(warmup.Refused): warmup.get_json(endpoint,port,180)
 def test_cli_without_exact_injected_binding_has_safe_failure_and_no_host_calls(self):
  with patch.object(warmup.sys,'argv',['-']),contextlib.redirect_stdout(io.StringIO()) as output:
   self.assertEqual(warmup.main(),1)
  report = json.loads(output.getvalue()); self.safe(report)
  self.assertEqual(report['errorCode'],'capacity_binding'); self.assertEqual(report['warmRequests'],0)
 def test_runner_source_bundle_injects_exact_namespace_and_sha_without_running_capacity_main(self):
  capacity = {'__name__':'europe_capacity_fixed'}
  with contextlib.redirect_stdout(io.StringIO()) as source_output:
   exec(compile(CAPACITY_RAW,'<fixed-capacity>','exec'),capacity)
  self.assertEqual(source_output.getvalue(),'')
  namespace = {'__name__':'warmup_bundle','CAPACITY':capacity,'CAPACITY_SOURCE_SHA256':hashlib.sha256(CAPACITY_RAW).hexdigest()}
  exec(compile((ROOT/'scripts/europe-rollback-korea-warmup.py').read_bytes(),'<fixed-warmup>','exec'),namespace)
  self.assertIs(namespace['checked_capacity'](namespace['CAPACITY'],namespace['CAPACITY_SOURCE_SHA256']),capacity)
  # Exercise the CLI's actual globals binding; host behavior is covered through
  # real observe() above. This seam must never initialize the inventory main.
  calls = []
  def observed(module,source_sha):
   calls.append((module,source_sha)); return {'kind':'europe-rollback-korea-warmup-v1','completed':True}
  namespace['observe'] = observed
  with patch.object(warmup.sys,'argv',['-']),contextlib.redirect_stdout(io.StringIO()) as output:
   self.assertEqual(namespace['main'](),0)
  self.assertEqual(len(calls),1); self.assertIs(calls[0][0],capacity); self.assertEqual(calls[0][1],warmup.CAPACITY_SHA256)
  self.assertTrue(json.loads(output.getvalue())['completed'])
 def test_incomplete_post_scan_after_verified_response_cannot_claim_success(self):
  f = Fixture()
  def timeout(value): raise warmup.Refused('deadline')
  f.after_scan = timeout; report = f.run(); self.safe(report)
  self.assertTrue(report['warmResponseVerified']); self.assertFalse(report['completed'])
  self.assertIsNone(report['pinsAfter']); self.assertIsNone(report['oldPinsClearedObserved'])
  self.assertTrue(report['healthUnchanged']); self.assertEqual(report['warmRequests'],1)

class RealDescriptorObservation(unittest.TestCase):
 def test_actual_inode_scanner_observes_only_descriptor_release_without_file_deletion(self):
  with tempfile.TemporaryDirectory() as temporary:
   base = Path(temporary); root = base/'korea'; proc = base/'proc'; proc.mkdir()
   target = root/'generations'/warmup.OLD_GENERATION; target.mkdir(parents=True)
   for name in CAPACITY['KOREA_DATABASES']: (target/name).write_bytes(b'local synthetic immutable '+name.encode())
   (target/'GENERATION.json').write_bytes(b'{"synthetic":true}')
   pointer = {'version':1,'kind':'korea-local-accepted-v1','market':'korea',
              'current':warmup.KOREA_CURRENT,'rollback':warmup.KOREA_ROLLBACK}
   raw = json.dumps(pointer).encode(); (root/'accepted.json').write_bytes(raw)
   pid = proc/'700'; (pid/'fd').mkdir(parents=True)
   (pid/'stat').write_text('700 (node) '+' '.join(['S','3002']+['0']*17+['123'])+'\n')
   (pid/'cgroup').write_text('0::/docker/'+warmup.TARGET['id']+'\n')
   for number,name in zip((39,41,42,43),('query.sqlite','details.sqlite','reports.sqlite','query.sqlite')):
    (pid/'fd'/str(number)).symlink_to(target/name)
   files_before = {row.name:row.read_bytes() for row in target.iterdir()}
   f = Fixture(); f.cap['korea_pointer'] = lambda unused:CAPACITY['korea_pointer'](root)
   f.cap['korea_pin_snapshot'] = lambda rows:CAPACITY['korea_pin_snapshot'](rows,root=root,proc_root=proc)
   original = f.transport
   def release(endpoint,port,seconds):
    result = original(endpoint,port,seconds)
    if endpoint == 'warm':
     for row in (pid/'fd').iterdir(): row.unlink()
    return result
   f.transport = release
   with patch.object(warmup,'POINTER_SHA256',hashlib.sha256(raw).hexdigest()): report = f.run()
   self.assertTrue(report['completed']); self.assertEqual(report['pinsBefore'],4); self.assertEqual(report['pinsAfter'],0)
   self.assertEqual({row.name:row.read_bytes() for row in target.iterdir()},files_before)
   self.assertEqual((root/'accepted.json').read_bytes(),raw)

if __name__ == '__main__': unittest.main()
