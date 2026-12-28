"""Offline host safety tests: real temp files/SQLite/CAS and current-process FDs.

No SSH, Docker, HTTP, real host root or private environment is available here.
"""
import copy
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import sqlite3
import tempfile
import time
import types
import sys
import unittest
from unittest.mock import patch

MARKET=sys.argv[1] if len(sys.argv)==2 else 'green'
assert MARKET in ('green','georgia')
spec = importlib.util.spec_from_file_location('parser_data_host', Path(__file__).resolve().parents[1] / 'scripts/catalog-next/parser-market-data-host.py')
host = importlib.util.module_from_spec(spec)
with patch.object(sys,'argv',['parser-market-data-host.py',MARKET]):
    spec.loader.exec_module(host)

def digest(raw):
    return hashlib.sha256(raw).hexdigest()

class ParserDataHostTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix='parser-host-test-')
        self.base = Path(self.temporary.name)
        self.root = self.base / MARKET
        self.runtime = {'release':'a'*40,'port':3000,'container':'b'*64}
        self.runtime_lock = self.base / 'runtime.lock';self.runtime_lock.touch(mode=0o600)
        self.container = {'Config':{'Env':['AVTOCENA_RELEASE_SHA=' + self.runtime['release']]},'Mounts':[]}
        self.sessions = []
        self.patchers = [patch.object(host,'ROOT',self.root),patch.object(host,'LOCK',self.base / (MARKET+'.lock')),
                         patch.object(host,'RUNTIME_LOCK',self.runtime_lock),
                         patch.object(host,'RESERVE',0),patch.object(host,'running_runtime',lambda:copy.deepcopy(self.runtime)),
                         patch.object(host,'docker_get',lambda _:copy.deepcopy(self.container))]
        # GitHub runners may be unprivileged. Only synthetic temp-file owner
        # metadata is presented as root; mode/type/link checks still run.
        original_lstat = Path.lstat
        def fixture_lstat(path, *args, **kwargs):
            info = original_lstat(path,*args,**kwargs)
            if path.is_relative_to(self.base) and info.st_uid != 0:
                values=list(info);values[4]=0
                return os.stat_result(values)
            return info
        self.patchers.append(patch.object(Path,'lstat',fixture_lstat))
        original_fstat = os.fstat
        def fixture_fstat(fd):
            info=original_fstat(fd)
            if info.st_uid != 0 and Path(os.readlink('/proc/self/fd/'+str(fd))).is_relative_to(self.base):
                values=list(info);values[4]=0
                return os.stat_result(values)
            return info
        self.patchers.append(patch.object(host.os,'fstat',fixture_fstat))
        # The production scanner sees all processes. Test against the real
        # current process's descriptors so the check is independent of sudo.
        actual_path = Path
        class CurrentProc:
            def iterdir(self):
                return iter([actual_path('/proc') / str(os.getpid())])
        self.patchers.append(patch.object(host,'Path',lambda value:CurrentProc() if value=='/proc' else actual_path(value)))
        for item in self.patchers:item.start()
        self.addCleanup(self.cleanup)

    def cleanup(self):
        for session in self.sessions:session.close()
        for item in reversed(self.patchers):item.stop()
        self.temporary.cleanup()

    def session(self):
        value=host.Session();self.sessions.append(value);return value

    def plan(self,run=101,previous=None,bootstrap=True,rows=1):
        source=self.base / ('fixture-'+str(run));source.mkdir()
        manifest={'version':1,'kind':MARKET+'-local-generation-v1','market':MARKET,'minimumYear':host.MINIMUM_YEAR,
                  'generationId':f'gen_{MARKET}_{run}_1','rows':rows,'sourceRows':rows}
        payloads={'FILTER_SEMANTICS.json':b'{"fixture":true}', 'FX_RECEIPT.json':b'{"fixture":true}',
                  'RECONCILIATION.json':b'{"rows":1}', 'DISPOSITIONS.ndjson':b'{"id":"synthetic"}\n' if rows else b''}
        if MARKET == 'georgia':
            manifest['source']={'version':2,'kind':'georgia-provider-preserving-source-v2','market':'georgia',
                                'synthetic':'Грузия — preserved source','sourceCount':rows}
            payloads['SOURCE.json']=json.dumps(manifest['source'],separators=(',',':'),ensure_ascii=False).encode()
        for name in ['query.sqlite','details.sqlite']:
            filename=source / name
            database=sqlite3.connect(filename)
            table='cards' if name=='query.sqlite' else 'offers'
            database.execute('CREATE TABLE '+table+'(value TEXT)')
            for _ in range(rows):database.execute("INSERT INTO "+table+" VALUES('synthetic')")
            database.commit();database.close();payloads[name]=filename.read_bytes()
        manifest['files']={('source' if name=='SOURCE.json' else name):{'name':name,'bytes':len(raw),'sha256':digest(raw)} for name,raw in payloads.items()}
        payloads['GENERATION.json']=json.dumps(manifest).encode()
        reference={'generationId':manifest['generationId'],'manifestSha256':digest(payloads['GENERATION.json'])}
        plan={'version':1,'kind':MARKET+'-data-install-v1','market':MARKET,'runtimeSha':self.runtime['release'],
              'nonce':str(run%10)*32,'generation':reference,'previousPointerSha256':previous,'bootstrap':bootstrap,
              'files':[{'name':name,'bytes':len(raw),'sha256':digest(raw)} for name,raw in sorted(payloads.items())]}
        return plan,payloads

    def upload(self,session,name,raw,offset=0):
        with patch.object(host.sys,'stdin',types.SimpleNamespace(buffer=io.BytesIO(raw))):
            return session.upload({'name':name,'offset':offset,'bytes':len(raw),'sha256':digest(raw)})

    def prepare(self,plan,payloads):
        session=self.session();session.init(plan)
        for name,raw in payloads.items():
            if raw:self.upload(session,name,raw)
        session.finish();return session

    def accepted(self,current,rollback=None):
        self.root.mkdir(exist_ok=True);(self.root/'generations').mkdir(exist_ok=True)
        value={'version':1,'kind':MARKET+'-local-accepted-v1','market':MARKET,'current':current,'rollback':rollback}
        return host.atomic_json(self.root/'accepted.json',value,'f'*32)

    def old_generation(self,run):
        plan,payloads=self.plan(run)
        self.root.mkdir(exist_ok=True);(self.root/'generations').mkdir(exist_ok=True)
        folder=self.root/'generations'/plan['generation']['generationId'];folder.mkdir()
        for name,raw in payloads.items():(folder/name).write_bytes(raw)
        os.utime(folder,(time.time()-7200,time.time()-7200))
        return plan['generation'],folder







    def test_confirmed_web_readers_require_the_exact_serving_chain(self):
        identity_chain = (host.GEORGIA_CATALOG_IDENTITY_SERVING_CHAIN if MARKET == 'georgia'
                          else host.GREEN_CATALOG_IDENTITY_SERVING_CHAIN)
        history = list(identity_chain) + [
            host.JAPAN_NATIONAL_INITIAL_RUNTIME, host.JAPAN_NATIONAL_RUNTIME,
            host.JAPAN_NATIONAL_SUCCESSOR_RUNTIME, host.JAPAN_LIFECYCLE_RUNTIME,
            host.JAPAN_FIRST_RESULTS_RUNTIME, host.JAPAN_ACCEPTED_RUNTIME,
            host.JAPAN_RECOVERY_RUNTIME, host.CATALOG_SEARCH_RUNTIME]
        runtimes = ('f9b2af5f42fe98c222592dcd06eec601e203e534',
                    'eef58928b89550c8a9e935441e91538d3191971f',
                    '583fe72e081b42f4358b4c6a2e95bac7f0b5ac11',
                    '1cf2a3d8b9c5a7c3c285d18ed8a03a71000274b1',
                    'b074442b85a9a7efcd00d7d21daf8617d810e58d',
                    '318a46d56d2589db8210427aa581473da73370a5',
                    'd082325924a10f159f6aae3a3c0c58ef813e5d6c')
        for runtime in runtimes:
            with self.subTest(runtime=runtime):
                self.runtime['release'] = runtime
                with self.assertRaisesRegex(RuntimeError, 'runtime_changed'):
                    self.session().observe({'runtimeSha': history[0]})
                with self.assertRaisesRegex(RuntimeError, 'observe_input'):
                    self.session().observe({'runtimeShas': list(reversed(history))})
                observed = self.session().observe({'runtimeShas': history})
                self.assertEqual(observed['runtimeSha'], runtime)
                self.assertIsNone(observed['pointer'])
        self.runtime['release'] = 'f' * 40
        with self.assertRaisesRegex(RuntimeError, 'runtime_changed'):
            self.session().observe({'runtimeShas': history})
        self.assertFalse(self.root.exists())

    def test_atomic_publication_preserves_rollback_and_rejects_late_pointer_change(self):
        old={'generationId':f'gen_{MARKET}_100_1','manifestSha256':'c'*64}
        previous=self.accepted(old)
        plan,payloads=self.plan(previous=previous,bootstrap=False);session=self.prepare(plan,payloads)
        result=session.publish();value,sha=host.read_pointer()
        self.assertEqual(value['current'],plan['generation']);self.assertEqual(value['rollback'],old)
        self.assertEqual(result['pointerSha256'],sha)
        session.rollback();self.assertEqual(host.read_pointer()[0]['current'],old)
        session.close()
        next_plan,next_payloads=self.plan(102,previous=host.read_pointer()[1],bootstrap=False)
        next_session=self.prepare(next_plan,next_payloads)
        replacement={'generationId':f'gen_{MARKET}_103_1','manifestSha256':'d'*64}
        self.accepted(replacement,old);before=(self.root/'accepted.json').read_bytes()
        with self.assertRaisesRegex(RuntimeError,'publication_changed'):next_session.publish()
        self.assertEqual((self.root/'accepted.json').read_bytes(),before)

    def test_pointer_cas_mismatch_and_foreign_generation_never_replace_accepted(self):
        old={'generationId':f'gen_{MARKET}_100_1','manifestSha256':'c'*64};self.accepted(old)
        before=(self.root/'accepted.json').read_bytes();plan,_=self.plan(previous='f'*64,bootstrap=False)
        with self.assertRaisesRegex(RuntimeError,'pointer_changed'):self.session().init(plan)
        self.assertEqual((self.root/'accepted.json').read_bytes(),before)
        malformed=copy.deepcopy(plan);malformed['generation']['generationId']='gen_china_101_1'
        with self.assertRaisesRegex(RuntimeError,'reference'):host.validate_plan(malformed)

    def test_interrupted_stage_can_follow_only_the_reviewed_identity_to_national_transition(self):
        self.runtime['release']=host.CATALOG_IDENTITY_RUNTIME
        previous,_=self.old_generation(100)
        plan,payloads=self.plan(101,previous=self.accepted(previous),bootstrap=False)
        session=self.session();session.init(plan)
        self.upload(session,'FX_RECEIPT.json',payloads['FX_RECEIPT.json'])
        self.upload(session,'details.sqlite',payloads['details.sqlite'][:64])
        stage=session.staging;journal=session.journal;session.close()
        before=journal.read_bytes();pointer=(self.root/'accepted.json').read_bytes()
        next_plan=dict(plan,runtimeSha=host.JAPAN_NATIONAL_INITIAL_RUNTIME)
        def refuse(value,reason='journal_changed'):
            check=self.session()
            try:
                with self.assertRaisesRegex(RuntimeError,reason):check.init(value)
            finally:check.close()
            self.assertEqual(journal.read_bytes(),before)
            self.assertEqual((self.root/'accepted.json').read_bytes(),pointer)
            self.assertEqual((stage/'details.sqlite').read_bytes(),payloads['details.sqlite'][:64])
        refuse(next_plan,'runtime_changed')
        self.runtime['release']='c'*40
        refuse(dict(next_plan,runtimeSha=self.runtime['release']))
        self.runtime['release']=host.JAPAN_NATIONAL_INITIAL_RUNTIME
        altered=copy.deepcopy(next_plan)
        next(file for file in altered['files'] if file['name']=='details.sqlite')['sha256']='a'*64
        refuse(altered)
        refuse(dict(next_plan,previousPointerSha256='b'*64),'pointer_changed')
        original=json.loads(before)
        for changed in [dict(original,status='rolled_back'),dict(original,kind='foreign'),
                        dict(original,plan=dict(plan,runtimeSha='d'*40)),dict(original,plan=dict(plan,nonce='a'*32)),
                        dict(original,previous=None)]:
            before=host.encoded(changed);journal.write_bytes(before)
            refuse(next_plan)
        journal.write_bytes(host.encoded(original))
        resumed=self.session();ready=resumed.init(next_plan)
        self.assertEqual(ready['received'],{'FX_RECEIPT.json':len(payloads['FX_RECEIPT.json'])})
        self.assertEqual(json.loads(journal.read_bytes())['plan'],next_plan)
        self.assertFalse((stage/'details.sqlite').exists())
        for name,raw in payloads.items():
            if name!='FX_RECEIPT.json' and raw:self.upload(resumed,name,raw)
        resumed.finish();resumed.publish()
        self.assertEqual(host.read_pointer()[0]['current'],plan['generation'])
        self.assertEqual(host.read_pointer()[0]['rollback'],previous)

    def test_prepared_generation_follows_reviewed_release_but_bootstrap_and_reverse_are_refused(self):
        self.runtime['release']=host.CATALOG_IDENTITY_RUNTIME
        bootstrap,raw=self.plan(99);initial=self.prepare(bootstrap,raw);initial.close()
        self.runtime['release']=host.JAPAN_NATIONAL_INITIAL_RUNTIME
        check=self.session()
        with self.assertRaisesRegex(RuntimeError,'journal_changed'):
            check.init(dict(bootstrap,runtimeSha=self.runtime['release']))
        check.close()
        self.runtime['release']=host.CATALOG_IDENTITY_RUNTIME
        previous,_=self.old_generation(100)
        plan,payloads=self.plan(101,previous=self.accepted(previous),bootstrap=False)
        session=self.prepare(plan,payloads);session.close()
        self.runtime['release']=host.JAPAN_NATIONAL_INITIAL_RUNTIME
        ready=self.session();self.assertTrue(ready.init(dict(plan,runtimeSha=self.runtime['release']))['ready'])
        ready.close()
        self.runtime['release']=host.CATALOG_IDENTITY_RUNTIME
        with self.assertRaisesRegex(RuntimeError,'journal_changed'):self.session().init(plan)
        self.assertEqual(host.read_pointer()[0]['current'],previous)

    def test_unpublished_stage_only_follows_the_next_reviewed_image(self):
        self.runtime['release']=host.CATALOG_IDENTITY_RUNTIME
        previous,_=self.old_generation(100)
        plan,payloads=self.plan(101,previous=self.accepted(previous),bootstrap=False)
        first=self.session();first.init(plan)
        self.upload(first,'FX_RECEIPT.json',payloads['FX_RECEIPT.json'])
        first.close()
        def resume(release,**changes):
            self.runtime['release']=release
            session=self.session()
            try:
                return session.init(dict(plan,runtimeSha=release,**changes))
            finally:session.close()
        with self.assertRaisesRegex(RuntimeError,'journal_changed'):resume(host.JAPAN_NATIONAL_RUNTIME)
        retained={'FX_RECEIPT.json':len(payloads['FX_RECEIPT.json'])}
        self.assertEqual(resume(host.JAPAN_NATIONAL_INITIAL_RUNTIME)['received'],retained)
        altered=copy.deepcopy(plan['files']);altered[0]['sha256']='e'*64
        with self.assertRaisesRegex(RuntimeError,'journal_changed'):resume(host.JAPAN_NATIONAL_RUNTIME,files=altered)
        self.assertEqual(resume(host.JAPAN_NATIONAL_RUNTIME)['received'],retained)
        with self.assertRaisesRegex(RuntimeError,'journal_changed'):resume(host.JAPAN_NATIONAL_INITIAL_RUNTIME)
        self.assertEqual(host.read_pointer()[0]['current'],previous)

    def test_interrupted_partial_upload_and_prepared_generation_resume_exact_saved_bytes(self):
        plan,payloads=self.plan();first=self.session();first.init(plan)
        full_name='FX_RECEIPT.json';partial_name='details.sqlite'
        self.upload(first,full_name,payloads[full_name]);self.upload(first,partial_name,payloads[partial_name][:64]);first.close()
        second=self.session();ready=second.init(plan)
        self.assertEqual(ready['received'],{full_name:len(payloads[full_name])});self.assertFalse(ready['ready'])
        self.assertFalse((second.staging/partial_name).exists())
        for name,raw in payloads.items():
            if name!=full_name:self.upload(second,name,raw)
        second.finish();destination=second.destination;second.close()
        third=self.session();resumed=third.init(plan)
        self.assertTrue(resumed['ready']);self.assertEqual(set(resumed['received']),set(payloads));self.assertEqual(third.destination,destination)
        third.publish();self.assertEqual(host.read_pointer()[0]['current'],plan['generation'])
        self.assertTrue(all((destination/name).read_bytes()==raw for name,raw in payloads.items()))

    def test_changed_complete_staging_file_is_not_treated_as_resumable(self):
        plan,payloads=self.plan();session=self.session();session.init(plan)
        name='FX_RECEIPT.json';self.upload(session,name,payloads[name]);staging=session.staging;session.close()
        (staging/name).chmod(0o600);(staging/name).write_bytes(b'x'*len(payloads[name]))
        with self.assertRaisesRegex(RuntimeError,'stage_checksum'):self.session().init(plan)
        self.assertEqual(host.read_pointer(),(None,None))

    def test_resume_requires_only_missing_upload_bytes_and_keeps_the_two_gib_floor(self):
        reserve=2*1024**3
        plan,payloads=self.plan();prepared=self.prepare(plan,payloads);prepared.close()
        with patch.object(host,'RESERVE',reserve),patch.object(host.os,'statvfs',return_value=types.SimpleNamespace(f_bavail=reserve,f_frsize=1)):
            resumed=self.session();result=resumed.init(plan)
            self.assertTrue(result['ready']);self.assertEqual(result['remainingUploadBytes'],0);resumed.close()
        with patch.object(host,'RESERVE',reserve),patch.object(host.os,'statvfs',return_value=types.SimpleNamespace(f_bavail=reserve-1,f_frsize=1)):
            refused=self.session()
            with self.assertRaisesRegex(RuntimeError,'disk_space'):refused.init(plan)
            refused.close()
        second_plan,second_payloads=self.plan(102);staged=self.session();staged.init(second_plan)
        for name in ['details.sqlite','FX_RECEIPT.json']:self.upload(staged,name,second_payloads[name])
        staged.close()
        remaining=sum(len(raw) for name,raw in second_payloads.items() if name not in ['details.sqlite','FX_RECEIPT.json'])
        with patch.object(host,'RESERVE',reserve),patch.object(host.os,'statvfs',return_value=types.SimpleNamespace(f_bavail=reserve+remaining,f_frsize=1)):
            result=self.session().init(second_plan)
            self.assertFalse(result['ready']);self.assertEqual(result['remainingUploadBytes'],remaining)
            self.assertEqual(set(result['received']),{'details.sqlite','FX_RECEIPT.json'})

    def test_two_retirements_share_one_held_lock_and_recheck_the_pointer_for_each_target(self):
        first,first_folder=self.old_generation(100);second,second_folder=self.old_generation(101)
        current,_=self.old_generation(103);rollback,_=self.old_generation(102)
        pointer_sha=self.accepted(current,rollback);before=(self.root/'accepted.json').read_bytes()
        session=self.session();first_result=session.retire({'generation':first,'pointerSha256':pointer_sha});held=session.lock
        second_result=session.retire({'generation':second,'pointerSha256':pointer_sha})
        self.assertTrue(first_result['removed'] and second_result['removed']);self.assertEqual(session.lock,held)
        self.assertFalse(first_folder.exists());self.assertFalse(second_folder.exists())
        with self.assertRaisesRegex(RuntimeError,'retire_protected'):session.retire({'generation':current,'pointerSha256':pointer_sha})
        self.assertEqual((self.root/'accepted.json').read_bytes(),before)
        self.accepted(current,None)
        with self.assertRaisesRegex(RuntimeError,'retire_pointer_changed'):session.retire({'generation':first,'pointerSha256':pointer_sha})

    def test_rollback_pointer_before_journal_failure_resumes_only_that_exact_plan_and_previous_pointer(self):
        previous={'generationId':f'gen_{MARKET}_100_1','manifestSha256':'c'*64}
        old_sha=self.accepted(previous);plan,payloads=self.plan(previous=old_sha,bootstrap=False)
        session=self.prepare(plan,payloads);session.publish();journal=session.journal
        self.assertEqual(json.loads(journal.read_bytes())['status'],'published_unconfirmed')
        with patch.object(session,'save',side_effect=RuntimeError('synthetic_journal_ack_lost')):
            with self.assertRaisesRegex(RuntimeError,'synthetic_journal_ack_lost'):session.rollback()
        self.assertEqual(host.read_pointer()[1],old_sha)
        self.assertEqual(json.loads(journal.read_bytes())['status'],'published_unconfirmed');session.close()
        resumed=self.session();result=resumed.init(plan)
        self.assertTrue(result['ready']);self.assertEqual(result['remainingUploadBytes'],0)
        self.assertEqual(host.read_pointer()[1],old_sha);resumed.close()
        third={'generationId':f'gen_{MARKET}_999_1','manifestSha256':'d'*64};self.accepted(third)
        before=(self.root/'accepted.json').read_bytes()
        with self.assertRaisesRegex(RuntimeError,'pointer_changed'):self.session().init(plan)
        self.assertEqual((self.root/'accepted.json').read_bytes(),before)

    def test_retention_protects_current_rollback_and_actual_open_sqlite_descriptor(self):
        old,folder=self.old_generation(101);current,_=self.old_generation(103);rollback,_=self.old_generation(102)
        pointer_sha=self.accepted(current,rollback);before=(self.root/'accepted.json').read_bytes()
        for target in (current,rollback):
            session=self.session()
            with self.assertRaisesRegex(RuntimeError,'retire_protected'):session.retire({'generation':target,'pointerSha256':pointer_sha})
            session.close()
        with (folder/'details.sqlite').open('rb') as descriptor:
            self.assertFalse(descriptor.closed);self.assertIn(old['generationId'],host.pinned_generations())
            session=self.session()
            with self.assertRaisesRegex(RuntimeError,'retire_reader_pinned'):session.retire({'generation':old,'pointerSha256':pointer_sha})
            session.close()
        self.assertNotIn(old['generationId'],host.pinned_generations())
        session=self.session();result=session.retire({'generation':old,'pointerSha256':pointer_sha})
        self.assertTrue(result['removed']);self.assertFalse(folder.exists());self.assertGreater(result['removedBytes'],0)
        self.assertEqual((self.root/'accepted.json').read_bytes(),before);session.close()
        absent=self.session().retire({'generation':old,'pointerSha256':pointer_sha});self.assertTrue(absent['alreadyAbsent'])

    def test_retention_refuses_changed_manifest_and_pointer_before_deleting_files(self):
        old,folder=self.old_generation(101);current,_=self.old_generation(102);pointer_sha=self.accepted(current)
        before={file.name:file.read_bytes() for file in folder.iterdir()}
        wrong={**old,'manifestSha256':'f'*64};session=self.session()
        with self.assertRaisesRegex(RuntimeError,'retire_manifest'):session.retire({'generation':wrong,'pointerSha256':pointer_sha})
        session.close();session=self.session()
        with self.assertRaisesRegex(RuntimeError,'retire_pointer_changed'):session.retire({'generation':old,'pointerSha256':'a'*64})
        self.assertEqual({file.name:file.read_bytes() for file in folder.iterdir()},before)

    def test_interrupted_final_unlink_recovers_only_an_empty_unprotected_generation_directory(self):
        target,folder=self.old_generation(101);current,_=self.old_generation(103);rollback,_=self.old_generation(102)
        pointer_sha=self.accepted(current,rollback);before=(self.root/'accepted.json').read_bytes()
        session=self.session();actual_rmdir=Path.rmdir
        def interrupted_rmdir(path,*args,**kwargs):
            if path==folder:raise OSError('synthetic_interruption_after_final_unlink')
            return actual_rmdir(path,*args,**kwargs)
        with patch.object(Path,'rmdir',interrupted_rmdir):
            with self.assertRaisesRegex(OSError,'synthetic_interruption_after_final_unlink'):
                session.retire({'generation':target,'pointerSha256':pointer_sha})
        session.close();self.assertEqual(list(folder.iterdir()),[])
        self.assertLess(time.time()-folder.stat().st_mtime,3600)
        # Empty does not bypass the existing retained-reference fences.
        protected_sha=self.accepted(current,target);protected=self.session()
        with self.assertRaisesRegex(RuntimeError,'retire_protected'):
            protected.retire({'generation':target,'pointerSha256':protected_sha})
        protected.close();self.assertTrue(folder.exists())
        self.accepted(current,rollback);resumed=self.session()
        result=resumed.retire({'generation':target,'pointerSha256':pointer_sha})
        self.assertTrue(result['removed']);self.assertEqual(result['removedBytes'],0);self.assertFalse(folder.exists())
        self.assertEqual((self.root/'accepted.json').read_bytes(),before);resumed.close()
        self.assertTrue(self.session().retire({'generation':target,'pointerSha256':pointer_sha})['alreadyAbsent'])

    def test_verification_requires_runtime_and_response_generation_headers_and_never_writes_pointer(self):
        target,_=self.old_generation(100);pointer_sha=self.accepted(target)
        body={'ok':True,'total':1,host.PREPARED_KEY:target}
        headers={'x-avtocena-'+MARKET+'-generation':target['generationId'],'x-avtocena-'+MARKET+'-manifest':target['manifestSha256']}
        params={'runtimeSha':self.runtime['release'],'generation':target,'nonce':'a'*32}
        with patch.object(host,'http_json',return_value=(body,headers)) as served_catalog:
            self.assertTrue(self.session().verify_reference(params)['verified'])
            served_catalog.assert_called_once_with(self.runtime['port'],'/api/catalog/'+MARKET+'?page=1&pageSize=1')
        with patch.object(host,'http_json',return_value=(body,{**headers,'x-avtocena-'+MARKET+'-manifest':'d'*64})):
            with self.assertRaisesRegex(RuntimeError,'served_generation'):self.session().verify_reference(params)
        self.assertEqual(host.read_pointer()[1],pointer_sha)

    def test_symlink_generation_and_out_of_scope_staging_files_are_rejected(self):
        plan,_=self.plan();self.root.mkdir();(self.root/'generations').mkdir()
        (self.root/'generations'/plan['generation']['generationId']).symlink_to(self.base,target_is_directory=True)
        first=self.session()
        with self.assertRaisesRegex(RuntimeError,'generation_symlink|directory'):first.init(plan)
        first.close()
        (self.root/'generations'/plan['generation']['generationId']).unlink()
        second_plan,_=self.plan(102);second=self.session();second.init(second_plan)
        foreign=second.staging/'unexpected-private-file';foreign.write_bytes(b'protected-synthetic');second.close()
        with self.assertRaisesRegex(RuntimeError,'stage_file_set'):self.session().init(second_plan)
        self.assertEqual(foreign.read_bytes(),b'protected-synthetic');self.assertEqual(host.read_pointer(),(None,None))

    def test_complete_empty_generation_uses_real_empty_dispositions_and_verifies_zero_total(self):
        plan,payloads=self.plan(rows=0)
        session=self.prepare(plan,payloads)
        self.assertEqual((session.destination/'DISPOSITIONS.ndjson').stat().st_size,0)
        session.publish();session.close()
        with patch.object(host,'http_json',return_value=({'ok':True,'total':0,host.PREPARED_KEY:plan['generation']},
              {'x-avtocena-'+MARKET+'-generation':plan['generation']['generationId'],
               'x-avtocena-'+MARKET+'-manifest':plan['generation']['manifestSha256']})):
            self.assertTrue(self.session().verify_reference({'runtimeSha':self.runtime['release'],
                'generation':plan['generation'],'nonce':'e'*32})['verified'])

    def test_bootstrap_holds_runtime_lock_and_refuses_active_market_mount(self):
        plan,payloads=self.plan();session=self.prepare(plan,payloads)
        with self.runtime_lock.open('rb') as competing:
            with self.assertRaises(BlockingIOError):host.fcntl.flock(competing,host.fcntl.LOCK_EX|host.fcntl.LOCK_NB)
        session.close()
        self.container['Config']['Env'].append('CATALOG_'+MARKET.upper()+'_LOCAL_ROOT=/run/avtocena-'+MARKET+'-catalog')
        with self.assertRaisesRegex(RuntimeError,'bootstrap_live_runtime'):self.session().init(plan)
        self.assertEqual(host.read_pointer(),(None,None))

    def test_closed_market_scope_and_exact_manifest_inventory_are_required(self):
        plan,payloads=self.plan();foreign=copy.deepcopy(plan);foreign['market']='uae'
        with self.assertRaisesRegex(RuntimeError,'plan'):host.validate_plan(foreign)
        extra=copy.deepcopy(plan);extra['supersededBootstrap']=plan['generation']
        with self.assertRaisesRegex(RuntimeError,'plan_fields'):host.validate_plan(extra)
        bad=copy.deepcopy(plan);bad['files'].append({'name':'private-context.json','bytes':1,'sha256':'f'*64})
        with self.assertRaisesRegex(RuntimeError,'files'):host.validate_plan(bad)
        zero=copy.deepcopy(plan);next(row for row in zero['files'] if row['name']=='query.sqlite')['bytes']=0
        with self.assertRaisesRegex(RuntimeError,'file_descriptor'):host.validate_plan(zero)
        manifest=json.loads(payloads['GENERATION.json']);manifest['files']['FX_RECEIPT.json']['sha256']='f'*64
        payloads['GENERATION.json']=json.dumps(manifest).encode()
        descriptor=next(row for row in plan['files'] if row['name']=='GENERATION.json')
        descriptor.update(bytes=len(payloads['GENERATION.json']),sha256=digest(payloads['GENERATION.json']))
        plan['generation']['manifestSha256']=descriptor['sha256']
        with self.assertRaisesRegex(RuntimeError,'manifest_file_binding'):self.prepare(plan,payloads)
        self.assertEqual(host.read_pointer(),(None,None))

if MARKET == 'georgia':
    class GeorgiaSourceCompletionTests(unittest.TestCase):
        setUp=ParserDataHostTests.setUp
        cleanup=ParserDataHostTests.cleanup
        session=ParserDataHostTests.session
        plan=ParserDataHostTests.plan
        upload=ParserDataHostTests.upload
        prepare=ParserDataHostTests.prepare
        accepted=ParserDataHostTests.accepted

        def dormant(self,legacy=True,change_manifest=None):
            plan,payloads=self.plan()
            if change_manifest:
                manifest=json.loads(payloads['GENERATION.json']);change_manifest(manifest)
                payloads['GENERATION.json']=json.dumps(manifest).encode()
                descriptor=next(row for row in plan['files'] if row['name']=='GENERATION.json')
                descriptor.update(bytes=len(payloads['GENERATION.json']),sha256=digest(payloads['GENERATION.json']))
                plan['generation']['manifestSha256']=descriptor['sha256']
            session=self.prepare(plan,payloads);session.publish();folder=session.destination;session.close()
            journal=self.root/'operations'/(plan['nonce']+'.json')
            if legacy:
                (folder/'SOURCE.json').unlink()
                saved=json.loads(journal.read_bytes())
                saved['plan']['files']=[row for row in saved['plan']['files'] if row['name']!='SOURCE.json']
                journal.write_bytes(host.encoded(saved))
            params={'runtimeSha':self.runtime['release'],'generation':plan['generation'],
                    'pointerSha256':host.read_pointer()[1],'nonce':plan['nonce']}
            temporary=self.root/'operations'/('.source-'+plan['generation']['generationId']+'-'+plan['nonce'])
            return types.SimpleNamespace(plan=plan,payloads=payloads,params=params,folder=folder,journal=journal,
                temporary=temporary,pointer=(self.root/'accepted.json').read_bytes(),journal_bytes=journal.read_bytes(),
                original={name:(folder/name).read_bytes() for name in host.COMMON_FILES})

        def complete(self,f,params=None):
            session=self.session()
            try:return session.complete_bootstrap_source(params or f.params)
            finally:session.close()

        def preserved(self,f):
            self.assertEqual((self.root/'accepted.json').read_bytes(),f.pointer)
            self.assertEqual(f.journal.read_bytes(),f.journal_bytes)
            self.assertEqual({name:(f.folder/name).read_bytes() for name in host.COMMON_FILES},f.original)

        def test_source_completion_preserves_seven_files_pointer_journal_and_is_idempotent(self):
            f=self.dormant();first=self.complete(f)
            self.assertTrue(first['verified'] and first['added']);self.assertFalse(first['alreadyPresent'])
            self.assertEqual(first['sha256'],digest(f.payloads['SOURCE.json']))
            self.assertEqual((f.folder/'SOURCE.json').read_bytes(),f.payloads['SOURCE.json'])
            self.assertEqual((f.folder/'SOURCE.json').stat().st_nlink,1)
            self.assertEqual((f.folder/'SOURCE.json').stat().st_mode & 0o777,0o400)
            self.assertFalse(f.temporary.exists());self.preserved(f)
            second=self.complete(f);self.assertTrue(second['verified'] and second['alreadyPresent']);self.assertFalse(second['added'])
            self.preserved(f)

        def test_new_eight_file_bootstrap_is_only_verified_and_missing_new_source_is_rejected(self):
            f=self.dormant(legacy=False);result=self.complete(f)
            self.assertTrue(result['alreadyPresent']);self.assertFalse(result['added']);self.preserved(f)
            (f.folder/'SOURCE.json').unlink()
            with self.assertRaisesRegex(RuntimeError,'source_completion_missing_new_source'):self.complete(f)
            self.assertFalse((f.folder/'SOURCE.json').exists());self.preserved(f)

        def test_source_completion_requires_exact_embedded_byte_descriptor_before_any_write(self):
            f=self.dormant(change_manifest=lambda value:value['source'].update(synthetic='changed embedded source'))
            with self.assertRaisesRegex(RuntimeError,'source_completion_descriptor'):self.complete(f)
            self.assertFalse((f.folder/'SOURCE.json').exists());self.assertFalse(f.temporary.exists());self.preserved(f)

        def test_source_completion_parses_only_the_manifest_buffer_whose_hash_was_verified(self):
            f=self.dormant();actual_read=Path.read_bytes;path=f.folder/'GENERATION.json'
            forged=json.loads(f.payloads['GENERATION.json']);forged['source']['synthetic']='different parsed bytes'
            raw=json.dumps(forged['source'],separators=(',',':'),ensure_ascii=False).encode()
            forged['files']['source'].update(bytes=len(raw),sha256=digest(raw))
            forged_raw=json.dumps(forged).encode();used=False
            def replaced_read(filename):
                nonlocal used
                if filename==path and not used:
                    used=True;return forged_raw
                return actual_read(filename)
            with patch.object(Path,'read_bytes',replaced_read):
                with self.assertRaisesRegex(RuntimeError,'source_completion_manifest'):self.complete(f)
            self.assertTrue(used);self.assertFalse((f.folder/'SOURCE.json').exists());self.assertFalse(f.temporary.exists());self.preserved(f)

        def test_source_completion_refuses_changed_existing_source_and_symlink_without_overwrite(self):
            f=self.dormant();target=f.folder/'SOURCE.json';target.write_bytes(b'changed');target.chmod(0o400)
            with self.assertRaisesRegex(RuntimeError,'source_completion_existing_source'):self.complete(f)
            self.assertEqual(target.read_bytes(),b'changed');self.preserved(f)
            target.unlink();foreign=self.base/'foreign';foreign.write_bytes(b'foreign');target.symlink_to(foreign)
            with self.assertRaisesRegex(RuntimeError,'regular_file'):self.complete(f)
            self.assertTrue(target.is_symlink());self.assertEqual(foreign.read_bytes(),b'foreign');self.preserved(f)

        def test_source_completion_rechecks_all_seven_immutable_files(self):
            f=self.dormant();target=f.folder/'FX_RECEIPT.json';target.chmod(0o600);target.write_bytes(b'changed')
            with self.assertRaisesRegex(RuntimeError,'source_completion_existing_file'):self.complete(f)
            self.assertFalse((f.folder/'SOURCE.json').exists());self.assertEqual(target.read_bytes(),b'changed')
            self.assertEqual((self.root/'accepted.json').read_bytes(),f.pointer);self.assertEqual(f.journal.read_bytes(),f.journal_bytes)

        def test_source_completion_rejects_foreign_nonce_journal_and_changed_pointer(self):
            f=self.dormant();bad=copy.deepcopy(f.params);bad['pointerSha256']='e'*64
            with self.assertRaisesRegex(RuntimeError,'source_completion_pointer'):self.complete(f,bad)
            changed=json.loads(f.journal_bytes);changed['plan']['nonce']='e'*32;f.journal.write_bytes(host.encoded(changed))
            with self.assertRaisesRegex(RuntimeError,'source_completion_journal'):self.complete(f)
            self.assertEqual(json.loads(f.journal.read_bytes()),changed)
            f.journal.write_bytes(f.journal_bytes)
            self.assertFalse((f.folder/'SOURCE.json').exists());self.preserved(f)

        def test_source_completion_holds_both_locks_and_requires_dormant_runtime_and_no_readers(self):
            f=self.dormant();session=self.session();result=session.complete_bootstrap_source(f.params)
            self.assertTrue(result['verified'])
            for path in [self.runtime_lock,self.base/(MARKET+'.lock')]:
                with path.open('rb') as other:
                    with self.assertRaises(BlockingIOError):host.fcntl.flock(other,host.fcntl.LOCK_EX|host.fcntl.LOCK_NB)
            session.close();self.preserved(f)
            self.container['Config']['Env'].append('CATALOG_GEORGIA_LOCAL_ROOT=/run/avtocena-georgia-catalog')
            with self.assertRaisesRegex(RuntimeError,'bootstrap_live_runtime'):self.complete(f)
            self.container['Config']['Env'].pop()
            self.container['Mounts']=[{'Source':str(self.root),'Destination':'/run/avtocena-georgia-catalog'}]
            with self.assertRaisesRegex(RuntimeError,'bootstrap_live_runtime'):self.complete(f)
            self.container['Mounts']=[]
            with patch.object(host,'pinned_generations',return_value=[f.plan['generation']['generationId']]):
                with self.assertRaisesRegex(RuntimeError,'bootstrap_reader_pinned'):self.complete(f)
            self.runtime['release']='d'*40
            with self.assertRaisesRegex(RuntimeError,'source_completion_runtime'):self.complete(f)
            self.preserved(f)

        def test_source_completion_recovers_only_its_verified_partial_temporary(self):
            f=self.dormant();f.temporary.write_bytes(f.payloads['SOURCE.json'][:31]);f.temporary.chmod(0o600)
            result=self.complete(f);self.assertTrue(result['added']);self.assertFalse(f.temporary.exists())
            self.assertEqual((f.folder/'SOURCE.json').read_bytes(),f.payloads['SOURCE.json']);self.preserved(f)

        def test_source_completion_recovers_crash_after_no_replace_link_before_unlink(self):
            f=self.dormant();f.temporary.write_bytes(f.payloads['SOURCE.json']);f.temporary.chmod(0o400)
            os.link(f.temporary,f.folder/'SOURCE.json')
            self.assertEqual(f.temporary.stat().st_nlink,2)
            result=self.complete(f);self.assertTrue(result['alreadyPresent']);self.assertFalse(result['added'])
            self.assertFalse(f.temporary.exists());self.assertEqual((f.folder/'SOURCE.json').stat().st_nlink,1);self.preserved(f)

        def test_source_completion_never_removes_foreign_temporary_or_link(self):
            f=self.dormant();f.temporary.write_bytes(b'foreign temporary');f.temporary.chmod(0o600)
            with self.assertRaisesRegex(RuntimeError,'source_completion_temporary'):self.complete(f)
            self.assertEqual(f.temporary.read_bytes(),b'foreign temporary');self.assertFalse((f.folder/'SOURCE.json').exists());self.preserved(f)
            f.temporary.unlink();foreign=self.base/'foreign';foreign.write_bytes(f.payloads['SOURCE.json']);foreign.chmod(0o400)
            os.link(foreign,f.temporary)
            with self.assertRaises(FileNotFoundError):self.complete(f)
            self.assertTrue(f.temporary.exists());self.assertEqual(foreign.read_bytes(),f.payloads['SOURCE.json']);self.preserved(f)

        def test_source_completion_no_replace_link_preserves_concurrently_appearing_destination(self):
            f=self.dormant();actual_link=host.os.link
            def raced_link(source,destination,**kwargs):
                Path(destination).write_bytes(b'foreign destination')
                return actual_link(source,destination,**kwargs)
            with patch.object(host.os,'link',side_effect=raced_link):
                with self.assertRaises(FileExistsError):self.complete(f)
            self.assertEqual((f.folder/'SOURCE.json').read_bytes(),b'foreign destination');self.assertTrue(f.temporary.exists());self.preserved(f)

        def test_source_completion_rechecks_pointer_and_journal_before_final_link(self):
            f=self.dormant();original=host.Session.assert_dormant;calls=0
            def changed_journal(session):
                nonlocal calls
                original(session);calls+=1
                if calls==2:
                    value=json.loads(f.journal_bytes);value['status']='changed';f.journal.write_bytes(host.encoded(value))
            with patch.object(host.Session,'assert_dormant',changed_journal):
                with self.assertRaisesRegex(RuntimeError,'source_completion_journal_changed'):self.complete(f)
            self.assertFalse((f.folder/'SOURCE.json').exists());self.assertEqual((self.root/'accepted.json').read_bytes(),f.pointer)

if __name__=='__main__':
    unittest.main(argv=[sys.argv[0]])
