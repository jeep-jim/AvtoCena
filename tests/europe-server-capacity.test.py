#!/usr/bin/env python3
"""Real inode-backed FD fixtures for the fixed, read-only capacity observer."""
import copy
import ast
import importlib.util
import contextlib
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

SPEC=importlib.util.spec_from_file_location('capacity_observer',Path(__file__).resolve().parents[1]/'scripts/europe-server-capacity.py')
observer=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(observer)

class CapacityPins(unittest.TestCase):
 def setUp(self):
  self.temporary=tempfile.TemporaryDirectory();self.addCleanup(self.temporary.cleanup)
  self.base=Path(self.temporary.name);self.root=self.base/'catalog-korea';self.proc=self.base/'proc';self.proc.mkdir()
  self.target=self.root/'generations'/observer.KOREA_PIN_TARGET;self.target.mkdir(parents=True)
  for name in observer.KOREA_DATABASES:(self.target/name).write_bytes(b'synthetic immutable database '+name.encode())
  (self.target/'GENERATION.json').write_text('{"generationId":"'+observer.KOREA_PIN_TARGET+'"}')
  self.pointer={'version':1,'kind':'korea-local-accepted-v1','market':'korea',
   'current':{'generationId':'gen_korea_48208256829_1','manifestSha256':'a'*64},
   'rollback':{'generationId':'gen_korea_47646496901_1','manifestSha256':'b'*64}}
  (self.root/'accepted.json').write_text(json.dumps(self.pointer))
  self.container={'Id':'c'*64,'Name':'/avtocena-retained','Image':'sha256:'+'d'*64,'Created':'2026-12-08T00:00:00Z',
   'Config':{'Env':['PRIVATE_KEY=fixture-secret-never-output'],'Labels':{'org.opencontainers.image.revision':'e'*40}},
   'HostConfig':{},'Mounts':[],'RestartCount':0,
   'State':{'Status':'running','Running':True,'Pid':100,'StartedAt':'2026-12-08T00:00:00Z','Health':{'Log':[{'Output':'private health data'}]}}}
 def process(self,pid,parent=1,start=123,cgroup=None):
  p=self.proc/str(pid);(p/'fd').mkdir(parents=True)
  fields=['S',str(parent)]+['0']*17+[str(start)]
  (p/'stat').write_text(str(pid)+' (node (worker)) '+' '.join(fields)+'\n')
  (p/'cgroup').write_text(cgroup if cgroup is not None else '0::/system.slice/docker-'+self.container['Id']+'.scope\n')
  return p
 def scan(self):return observer.korea_pin_snapshot([self.container],root=self.root,proc_root=self.proc)
 def test_exact_inode_fd_maps_to_container_without_private_values_or_writes(self):
  p=self.process(101);(p/'fd/7').symlink_to(self.target/'query.sqlite')
  other=self.base/'other.sqlite';other.write_bytes(b'not the target');(p/'fd/8').symlink_to(other)
  before={f.name:f.read_bytes() for f in self.target.iterdir()}
  with (patch.object(observer.subprocess,'run',side_effect=AssertionError('no subprocess during FD scan')),
        patch.object(observer.os,'unlink',side_effect=AssertionError('no unlink'))):
   result=self.scan()
  self.assertTrue(result['complete']);self.assertTrue(result['pointerUnchanged']);self.assertFalse(result['targetReferenced'])
  self.assertEqual(len(result['pins']),1);pin=result['pins'][0]
  self.assertEqual((pin['pid'],pin['startTicks'],pin['fd'],pin['database']),(101,123,7,'query.sqlite'))
  self.assertEqual(pin['containerId'],self.container['Id']);self.assertEqual(pin['containerMatch'],'cgroup')
  self.assertEqual(pin['inode'],(self.target/'query.sqlite').stat().st_ino)
  self.assertNotIn('fixture-secret',json.dumps(result));self.assertNotIn('private health data',json.dumps(result))
  self.assertEqual(before,{f.name:f.read_bytes() for f in self.target.iterdir()})
 def test_process_ancestry_attributes_child_without_printing_cgroup_or_command(self):
  self.process(100,parent=1,cgroup='0::/\n');p=self.process(102,parent=100,cgroup='0::/\n')
  (p/'fd/4').symlink_to(self.target/'details.sqlite')
  result=self.scan();self.assertTrue(result['complete'])
  self.assertEqual(result['pins'][0]['containerId'],self.container['Id']);self.assertEqual(result['pins'][0]['containerMatch'],'process_ancestry')
 def test_pid_reuse_and_permission_gaps_are_incomplete_not_an_empty_eligibility_proof(self):
  p=self.process(101);(p/'fd/7').symlink_to(self.target/'query.sqlite')
  original=observer.process_identity;calls=0
  def changed(path):
   nonlocal calls
   value=original(path);calls+=1
   return {**value,'startTicks':999} if calls>1 else value
  with patch.object(observer,'process_identity',side_effect=changed):result=self.scan()
  self.assertFalse(result['complete']);self.assertEqual(result['unstableProcesses'],1);self.assertEqual(result['pins'],[])
  with patch.object(observer,'process_identity',side_effect=PermissionError()):result=self.scan()
  self.assertFalse(result['complete']);self.assertEqual(result['unreadableProcesses'],1)
 def test_symlinks_and_hardlinks_cannot_substitute_the_target_database_or_pointer(self):
  p=self.target/'query.sqlite';p.unlink();p.symlink_to(self.target/'details.sqlite')
  with self.assertRaisesRegex(RuntimeError,'pin_database_shape'):self.scan()
  p.unlink();os.link(self.target/'details.sqlite',p)
  with self.assertRaisesRegex(RuntimeError,'pin_database_shape'):self.scan()
  p.unlink();p.write_bytes(b'original independent database')
  pointer=self.root/'accepted.json';pointer.unlink();pointer.symlink_to(self.target/'GENERATION.json')
  with self.assertRaises(OSError):self.scan()
 def test_fd_enumeration_is_bounded_and_pointer_changes_are_visible(self):
  p=self.process(101);(p/'fd/7').symlink_to(self.target/'query.sqlite')
  with patch.object(observer,'MAX_DESCRIPTORS',0):
   with self.assertRaisesRegex(RuntimeError,'pin_descriptor_bound'):self.scan()
  original=observer.korea_pointer;calls=0
  def changed(root):
   nonlocal calls
   value=original(root);calls+=1
   return {**value,'sha256':'f'*64} if calls>1 else value
  with patch.object(observer,'korea_pointer',side_effect=changed):result=self.scan()
  self.assertFalse(result['complete']);self.assertFalse(result['pointerUnchanged'])
 def test_container_fingerprint_ignores_health_polling_but_detects_runtime_or_mount_change(self):
  initial=observer.container_identity(self.container);changed=copy.deepcopy(self.container)
  changed['State']['Health']['Log'].append({'Output':'next poll'})
  self.assertEqual(observer.container_identity(changed),initial)
  changed['State']['Pid']=222;self.assertNotEqual(observer.container_identity(changed),initial)
  changed=copy.deepcopy(self.container);changed['Mounts']=[{'Source':'/different','Destination':'/run/catalog'}]
  self.assertNotEqual(observer.container_identity(changed),initial)
 def test_target_absence_is_reported_with_current_and_rollback_references(self):
  for p in self.target.iterdir():p.unlink()
  self.target.rmdir();result=self.scan()
  self.assertFalse(result['targetPresent']);self.assertEqual(result['pointer']['current'],self.pointer['current'])
  self.assertEqual(result['pointer']['rollback'],self.pointer['rollback'])
 def test_emit_hashes_bounded_attempt_tokens_without_changing_runtime_or_image_identity(self):
  nonce='abcdef0123456789'*2;runtime='a'*40;image='b'*64
  value={'path':'/opt/avtocena/releases/'+runtime+'/china-next/'+nonce+'/PLAN.json',
   'name':'attempt-'+nonce,'upper':nonce.upper(),'runtimeSha':runtime,'imageId':'sha256:'+image,
   'nested':[{'manifestSha256':image,'label':nonce+'.json'}]}
  original=copy.deepcopy(value);output=io.StringIO()
  with contextlib.redirect_stdout(output):observer.emit('projection',**value)
  raw=output.getvalue();projected=json.loads(raw)
  self.assertNotIn(nonce,raw);self.assertNotIn(nonce.upper(),raw);self.assertIn('attempt-sha256-',raw)
  self.assertEqual(projected['runtimeSha'],runtime);self.assertEqual(projected['imageId'],'sha256:'+image)
  self.assertEqual(projected['nested'][0]['manifestSha256'],image);self.assertEqual(value,original)

class CapacityGenerationFiles(unittest.TestCase):
 def setUp(self):
  self.temporary=tempfile.TemporaryDirectory();self.addCleanup(self.temporary.cleanup)
  self.base=Path(self.temporary.name)
  self.release_root=self.base/'releases';self.europe_root=self.base/'catalog-europe/generations'
  self.release=self.release_root/('a'*40)/'china-next'/('b'*32)
  self.generation=self.release/'generation';self.populate(self.generation)
  self.europe_root.mkdir(parents=True)
  for field,value in [('RELEASE_ROOT',self.release_root),('EUROPE_GENERATIONS_ROOT',self.europe_root)]:
   fixture=patch.object(observer,field,value);fixture.start();self.addCleanup(fixture.stop)
 def populate(self,folder):
  folder.mkdir(parents=True)
  for index,name in enumerate(observer.GEN_FILES):
   (folder/name).write_bytes(b'private generation body never read '+bytes([index])*index)
  # Empty dispositions are legitimate metadata; completeness is not a content check.
  (folder/'DISPOSITIONS.ndjson').write_bytes(b'')
  return folder
 def scan(self):return observer.generation_file_inventory(self.release,'release')
 def assert_unknown(self,result):
  self.assertFalse(result['complete']);self.assertIsNone(result['logicalBytes']);self.assertIsNone(result['allocatedBytes'])
  self.assertTrue(result['inventoryOnly']);self.assertFalse(result['releaseAuthority']);self.assertFalse(result['contentVerified'])
 def test_exact_names_match_both_existing_host_copy_contracts(self):
  root=Path(__file__).resolve().parents[1]
  for path,variable in [('scripts/catalog-next/release-host.py','GENERATION_FILES'),('scripts/catalog-next/europe-data-host.py','FILES')]:
   tree=ast.parse((root/path).read_text())
   value=next(ast.literal_eval(node.value) for node in tree.body if isinstance(node,ast.Assign)
    and any(isinstance(target,ast.Name) and target.id==variable for target in node.targets))
   self.assertEqual(set(observer.GEN_FILES),value)
  self.assertEqual(len(observer.GEN_FILES),7)
 def test_real_sparse_files_distinguish_logical_and_allocated_bytes(self):
  sparse=self.generation/'query.sqlite'
  with sparse.open('wb') as stream:stream.seek(8*1024*1024);stream.write(b'x')
  expected={p.name:p.stat() for p in self.generation.iterdir()}
  result=self.scan();self.assertTrue(result['complete']);self.assertTrue(result['stable'])
  self.assertEqual(result['logicalBytes'],sum(info.st_size for info in expected.values()))
  self.assertEqual(result['allocatedBytes'],sum(info.st_blocks*512 for info in expected.values()))
  self.assertGreater(result['logicalBytes'],result['allocatedBytes'])
  self.assertEqual([row['name'] for row in result['files']],list(observer.GEN_FILES))
  self.assertEqual(result['directoryBefore'],result['directoryAfter'])
  self.assertEqual(result['generationDirectoryBefore'],result['generationDirectoryAfter'])
  self.assertTrue(result['inventoryOnly']);self.assertFalse(result['releaseAuthority']);self.assertFalse(result['contentVerified'])
 def test_only_seven_generation_names_are_observed_without_payload_or_write_capability(self):
  self.populate(self.europe_root/'gen_europe_1_1')
  (self.generation/'image.tar').write_bytes(b'excluded archive')
  (self.generation/'accepted.json').write_bytes(b'excluded receipt')
  (self.generation/'query.sqlite-wal').write_bytes(b'excluded journal')
  originals={name:(self.generation/name).read_bytes() for name in observer.GEN_FILES}
  real_open=observer.os.open;real_stat=observer.os.stat;files_seen=[]
  def directories_only(path,flags,*args,**kwargs):
   self.assertTrue(flags&os.O_DIRECTORY);self.assertTrue(flags&os.O_NOFOLLOW)
   self.assertFalse(flags&(os.O_CREAT|os.O_TRUNC|os.O_APPEND|os.O_WRONLY|os.O_RDWR))
   self.assertNotIn(str(path),observer.GEN_FILES)
   return real_open(path,flags,*args,**kwargs)
  def counted_stat(path,*args,**kwargs):
   if str(path) in observer.GEN_FILES:files_seen.append(str(path))
   self.assertNotIn(str(path),['image.tar','accepted.json','query.sqlite-wal'])
   self.assertIs(kwargs.get('follow_symlinks'),False)
   return real_stat(path,*args,**kwargs)
  with contextlib.ExitStack() as stack:
   stack.enter_context(patch.object(observer.os,'open',side_effect=directories_only))
   stack.enter_context(patch.object(observer.os,'stat',side_effect=counted_stat))
   for owner,name in [(observer.os,'read'),(observer.os,'write'),(observer.os,'unlink'),(observer.os,'rename'),
     (observer.os,'replace'),(observer.os,'mkdir'),(observer.os,'chmod'),(observer.os,'link'),
     (observer.subprocess,'run'),(observer.urllib.request,'urlopen'),(observer,'bounded_read'),
     (Path,'read_bytes'),(Path,'read_text'),(Path,'open')]:
    stack.enter_context(patch.object(owner,name,side_effect=AssertionError('metadata only')))
   stack.enter_context(patch('builtins.open',side_effect=AssertionError('no file bodies')))
   result=self.scan();europe=observer.europe_generation_inventory()
  self.assertTrue(result['complete']);self.assertTrue(europe['complete'])
  self.assertEqual(sorted(files_seen),sorted(list(observer.GEN_FILES)*4))
  self.assertNotIn('private generation body',json.dumps(result))
  self.assertEqual(originals,{name:(self.generation/name).read_bytes() for name in observer.GEN_FILES})
 def test_missing_one_file_and_empty_directory_never_report_a_zero_budget(self):
  (self.generation/'query.sqlite').unlink();self.assert_unknown(self.scan())
  for path in self.generation.iterdir():path.unlink()
  result=self.scan();self.assert_unknown(result);self.assertEqual(len(result['files']),7)
  self.generation.rmdir();self.assert_unknown(self.scan())
 def test_permission_gap_is_unknown_and_closes_every_opened_directory(self):
  real_stat=observer.os.stat;real_open=observer.os.open;real_close=observer.os.close;opened=[];closed=[]
  def denied(path,*args,**kwargs):
   if str(path)=='query.sqlite':raise PermissionError('private exception text not exported')
   return real_stat(path,*args,**kwargs)
  def tracked_open(*args,**kwargs):
   fd=real_open(*args,**kwargs);opened.append(fd);return fd
  def tracked_close(fd):closed.append(fd);return real_close(fd)
  with (patch.object(observer.os,'stat',side_effect=denied),patch.object(observer.os,'open',side_effect=tracked_open),
        patch.object(observer.os,'close',side_effect=tracked_close)):
   result=self.scan()
  self.assert_unknown(result);self.assertEqual(sorted(opened),sorted(closed));self.assertNotIn('private exception',json.dumps(result))
 def test_symlink_file_is_never_followed(self):
  path=self.generation/'query.sqlite';path.unlink();path.symlink_to(self.base/'unrelated-private-source')
  result=self.scan();self.assert_unknown(result)
  row=next(row for row in result['files'] if row['name']=='query.sqlite')
  self.assertFalse(row['regular']);self.assertIsNone(row['logicalBytes'])
 def test_external_and_internal_hardlinks_are_not_independent_files(self):
  path=self.generation/'query.sqlite';external=self.base/'external-link';os.link(path,external)
  self.assert_unknown(self.scan());external.unlink()
  path.unlink();os.link(self.generation/'details.sqlite',path)
  result=self.scan();self.assert_unknown(result)
  self.assertFalse(next(row for row in result['files'] if row['name']=='query.sqlite')['independent'])
 def test_directory_and_fifo_cannot_replace_a_regular_generation_file(self):
  path=self.generation/'query.sqlite';path.unlink();path.mkdir();self.assert_unknown(self.scan())
  path.rmdir();os.mkfifo(path);self.assert_unknown(self.scan())
 def test_symlink_generation_and_ancestor_directories_are_rejected(self):
  moved=self.release/'saved-generation';self.generation.rename(moved);self.generation.symlink_to(moved,target_is_directory=True)
  self.assert_unknown(self.scan());self.generation.unlink();moved.rename(self.generation)
  saved=self.base/'saved-releases';self.release_root.rename(saved);self.release_root.symlink_to(saved,target_is_directory=True)
  self.assert_unknown(self.scan())
 def test_file_change_between_metadata_passes_is_unknown(self):
  real_stat=observer.os.stat;calls=0
  def change(path,*args,**kwargs):
   nonlocal calls
   if str(path)=='query.sqlite':
    calls+=1
    if calls==2:(self.generation/'query.sqlite').write_bytes(b'replaced contents and size')
   return real_stat(path,*args,**kwargs)
  with patch.object(observer.os,'stat',side_effect=change):result=self.scan()
  self.assert_unknown(result);self.assertFalse(result['stable'])
 def test_same_size_inode_replacement_between_passes_is_unknown(self):
  real_stat=observer.os.stat;calls=0;path=self.generation/'query.sqlite';size=path.stat().st_size
  def replace(pathname,*args,**kwargs):
   nonlocal calls
   if str(pathname)=='query.sqlite':
    calls+=1
    if calls==2:
     other=self.generation/'replacement';other.write_bytes(b'x'*size);other.replace(path)
   return real_stat(pathname,*args,**kwargs)
  with patch.object(observer.os,'stat',side_effect=replace):result=self.scan()
  self.assert_unknown(result);self.assertFalse(result['stable'])
 def test_renamed_directory_does_not_inherit_the_original_open_descriptor_budget(self):
  real_stat=observer.os.stat;changed=False
  def swap(path,*args,**kwargs):
   nonlocal changed
   if str(path)=='query.sqlite' and not changed:
    changed=True;self.generation.rename(self.release/'moved-generation');self.populate(self.generation)
   return real_stat(path,*args,**kwargs)
  with patch.object(observer.os,'stat',side_effect=swap):result=self.scan()
  self.assert_unknown(result);self.assertFalse(result['stable'])
 def test_directory_identity_is_bound_to_the_prior_release_enumeration(self):
  expected=self.release.stat();self.release.rename(self.release.with_name('c'*32));self.populate(self.generation)
  self.assert_unknown(observer.generation_file_inventory(self.release,'release',expected))
 def test_outside_roots_traversal_unknown_scope_and_stage_names_never_open(self):
  paths=[(self.base,'release'),(self.release_root/'..'/'elsewhere','release'),
   (self.release,'arbitrary'),(self.europe_root/'.stage-private','europe'),
   (self.europe_root/'gen_europe_0_1','europe'),(self.europe_root/'gen_europe_1_01','europe')]
  with patch.object(observer.os,'open',side_effect=AssertionError('outside fixed roots')):
   for path,scope in paths:
    with self.subTest(path=path,scope=scope):self.assert_unknown(observer.generation_file_inventory(path,scope))
 def test_europe_uses_only_strict_final_generation_names_and_no_other_market(self):
  expected=self.populate(self.europe_root/'gen_europe_48250285356_1')
  for name in ['.stage-private','gen_korea_123_1','gen_europe_0_1','gen_europe_1_01','gen_europe_1_1-extra']:
   (self.europe_root/name).mkdir()
  result=observer.europe_generation_inventory();self.assertTrue(result['complete']);self.assertTrue(result['stable'])
  self.assertEqual(len(result['generations']),1);row=result['generations'][0]
  self.assertEqual(row['directory'],str(expected));self.assertEqual(row['logicalBytes'],sum(p.stat().st_size for p in expected.iterdir()))
  self.assertFalse(row['releaseAuthority'])
 def test_europe_empty_missing_partial_and_symlink_generations_are_unknown(self):
  result=observer.europe_generation_inventory();self.assertFalse(result['complete']);self.assertEqual(result['generations'],[])
  self.europe_root.rmdir();self.assertFalse(observer.europe_generation_inventory()['complete']);self.europe_root.mkdir()
  target=self.populate(self.europe_root/'gen_europe_1_1');(target/'query.sqlite').unlink()
  result=observer.europe_generation_inventory();self.assertFalse(result['complete']);self.assert_unknown(result['generations'][0])
  (self.europe_root/'gen_europe_2_1').symlink_to(self.generation,target_is_directory=True)
  result=observer.europe_generation_inventory();self.assertFalse(result['complete']);self.assert_unknown(result['generations'][1])
 def test_main_adds_metadata_events_to_existing_release_inventory_without_live_capabilities(self):
  self.populate(self.europe_root/'gen_europe_1_1');events=[];real_exists=Path.exists
  def fixture_exists(path):
   if str(path).startswith('/opt/avtocena/catalog-'):return False
   return real_exists(path)
  def docker_inventory(args,*unused):
   self.assertEqual(args,['docker','image','ls','-aq','--no-trunc']);return ''
  with (patch.object(observer,'snapshot',return_value=[]),patch.object(observer,'du'),
    patch.object(observer,'korea_pin_snapshot',return_value={'complete':True,'pointer':None,'pins':[]}),
    patch.object(observer,'disk_view',return_value={'availableBytes':123}),
    patch.object(observer,'run',side_effect=docker_inventory),patch.object(Path,'exists',fixture_exists),
    patch.object(observer.urllib.request,'urlopen',side_effect=OSError('offline fixture')),
    patch.object(observer,'emit',side_effect=lambda event,**data:events.append({'event':event,**data}))):
   observer.main()
  old=[row for row in events if row['event']=='release_files']
  copied=[row for row in events if row['event']=='generation_files']
  europe=[row for row in events if row['event']=='europe_generation_inventory']
  self.assertEqual(len(old),1);self.assertEqual(len(copied),1);self.assertEqual(len(europe),1)
  self.assertEqual(copied[0]['directory'],old[0]['directory']);self.assertTrue(copied[0]['complete'])
  self.assertEqual(len(copied[0]['files']),7);self.assertTrue(europe[0]['complete'])
  self.assertEqual(events[-1]['event'],'capacity_complete');self.assertTrue(events[-1]['readOnly'])
 def test_europe_root_race_invalidates_all_totals_and_directory_count_is_bounded(self):
  self.populate(self.europe_root/'gen_europe_1_1');original=observer.generation_file_inventory;changed=False
  def changed_root(*args,**kwargs):
   nonlocal changed
   value=original(*args,**kwargs)
   if not changed:
    changed=True;self.europe_root.rename(self.europe_root.with_name('saved'));self.europe_root.mkdir()
   return value
  with patch.object(observer,'generation_file_inventory',side_effect=changed_root):result=observer.europe_generation_inventory()
  self.assertFalse(result['complete']);self.assertFalse(result['stable']);self.assert_unknown(result['generations'][0])
  (self.europe_root/'gen_europe_2_1').mkdir()
  with patch.object(observer,'MAX_GENERATION_DIRECTORIES',0):result=observer.europe_generation_inventory()
  self.assertFalse(result['complete']);self.assertEqual(result['reason'],'generation_directory_bound')

if __name__=='__main__':unittest.main()
