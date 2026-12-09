#!/usr/bin/env python3
"""Real inode-backed FD fixtures for the fixed, read-only capacity observer."""
import copy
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

if __name__=='__main__':unittest.main()
