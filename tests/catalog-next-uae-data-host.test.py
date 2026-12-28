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
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('uae_data_host', Path(__file__).resolve().parents[1] / 'scripts/catalog-next/uae-data-host.py')
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)

def digest(raw):
    return hashlib.sha256(raw).hexdigest()

class UaeDataHostTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix='uae-host-test-')
        self.base = Path(self.temporary.name)
        self.root = self.base / 'uae'
        self.runtime = {'release':'a'*40,'port':3000,'container':'b'*64}
        self.runtime_lock = self.base / 'runtime.lock';self.runtime_lock.touch(mode=0o600)
        self.container = {'Config':{'Env':['AVTOCENA_RELEASE_SHA=' + self.runtime['release']]},'Mounts':[]}
        self.sessions = []
        self.patchers = [patch.object(host,'ROOT',self.root),patch.object(host,'LOCK',self.base / 'uae.lock'),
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

    def plan(self,run=101,previous=None,bootstrap=True):
        source=self.base / ('fixture-'+str(run));source.mkdir()
        manifest={'version':1,'kind':'uae-local-generation-v1','market':'uae','minimumYear':None,
                  'generationId':f'gen_uae_{run}_1'}
        payloads={'GENERATION.json':json.dumps(manifest).encode(),
                  'FILTER_SEMANTICS.json':b'{"fixture":true}', 'FX_RECEIPT.json':b'{"fixture":true}',
                  'RECONCILIATION.json':b'{"rows":1}', 'DISPOSITIONS.ndjson':b'{"id":"synthetic"}\n'}
        for name in ['query.sqlite','details.sqlite']:
            filename=source / name
            database=sqlite3.connect(filename)
            database.execute('CREATE TABLE fixture(value TEXT)');database.execute("INSERT INTO fixture VALUES('synthetic')")
            database.commit();database.close();payloads[name]=filename.read_bytes()
        reference={'generationId':manifest['generationId'],'manifestSha256':digest(payloads['GENERATION.json'])}
        plan={'version':1,'kind':'uae-data-install-v1','market':'uae','runtimeSha':self.runtime['release'],
              'nonce':str(run%10)*32,'generation':reference,'previousPointerSha256':previous,'bootstrap':bootstrap,
              'files':[{'name':name,'bytes':len(raw),'sha256':digest(raw)} for name,raw in sorted(payloads.items())]}
        return plan,payloads

    def upload(self,session,name,raw,offset=0):
        with patch.object(host.sys,'stdin',types.SimpleNamespace(buffer=io.BytesIO(raw))):
            return session.upload({'name':name,'offset':offset,'bytes':len(raw),'sha256':digest(raw)})

    def prepare(self,plan,payloads):
        session=self.session();session.init(plan)
        for name,raw in payloads.items():self.upload(session,name,raw)
        session.finish();return session

    def accepted(self,current,rollback=None):
        self.root.mkdir(exist_ok=True);(self.root/'generations').mkdir(exist_ok=True)
        value={'version':1,'kind':'uae-local-accepted-v1','market':'uae','current':current,'rollback':rollback}
        return host.atomic_json(self.root/'accepted.json',value,'f'*32)

    def old_generation(self,run):
        plan,payloads=self.plan(run)
        self.root.mkdir(exist_ok=True);(self.root/'generations').mkdir(exist_ok=True)
        folder=self.root/'generations'/plan['generation']['generationId'];folder.mkdir()
        for name,raw in payloads.items():(folder/name).write_bytes(raw)
        os.utime(folder,(time.time()-7200,time.time()-7200))
        return plan['generation'],folder

    def supersession(self):
        old,old_payloads=self.plan(100);first=self.prepare(old,old_payloads);first.publish();first.close()
        previous,previous_sha=host.read_pointer()
        replacement,payloads=self.plan(101,previous=previous_sha)
        replacement['supersededBootstrap']=copy.deepcopy(old['generation'])
        return old,old_payloads,previous,replacement,payloads

    def test_confirmed_web_readers_require_the_exact_serving_chain(self):
        history = list(host.UAE_REVIEWED_JAPAN_FIRST_RESULTS_SERVING_CHAIN) + [
            host.JAPAN_ACCEPTED_RUNTIME, host.JAPAN_RECOVERY_RUNTIME, host.CATALOG_SEARCH_RUNTIME]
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

    def test_dormant_replacement_preserves_source_files_and_never_advertises_rejected_rollback(self):
        old,old_payloads,previous,plan,payloads=self.supersession()
        session=self.prepare(plan,payloads)
        with self.runtime_lock.open('rb') as competing:
            with self.assertRaises(BlockingIOError):
                host.fcntl.flock(competing,host.fcntl.LOCK_EX | host.fcntl.LOCK_NB)
        result=session.publish();current,_=host.read_pointer()
        self.assertTrue(result['bootstrap']);self.assertEqual(current['current'],plan['generation'])
        self.assertIsNone(current['rollback'])
        old_folder=self.root/'generations'/old['generation']['generationId']
        self.assertTrue(all((old_folder/name).read_bytes()==raw for name,raw in old_payloads.items()))
        session.rollback();self.assertEqual(host.read_pointer()[0],previous)
        session.close()
        with self.runtime_lock.open('rb') as released:
            host.fcntl.flock(released,host.fcntl.LOCK_EX | host.fcntl.LOCK_NB)

    def test_dormant_replacement_refuses_nonbootstrap_same_generation_and_wrong_previous_pointer(self):
        old,_,_,plan,_=self.supersession()
        for mutate in [lambda p:p.update(bootstrap=False),lambda p:p.update(previousPointerSha256=None),
                       lambda p:p.update(supersededBootstrap=copy.deepcopy(p['generation']))]:
            candidate=copy.deepcopy(plan);mutate(candidate)
            with self.assertRaisesRegex(RuntimeError,'superseded_bootstrap'):host.validate_plan(candidate)
        before=(self.root/'accepted.json').read_bytes()
        wrong=copy.deepcopy(plan);wrong['supersededBootstrap']['manifestSha256']='f'*64
        session=self.session()
        with self.assertRaisesRegex(RuntimeError,'superseded_pointer'):session.init(wrong)
        session.close();self.assertEqual((self.root/'accepted.json').read_bytes(),before)
        first_bootstrap=copy.deepcopy(plan);first_bootstrap.pop('supersededBootstrap')
        session=self.session()
        with self.assertRaisesRegex(RuntimeError,'bootstrap_existing'):session.init(first_bootstrap)
        session.close()
        rollback={'generationId':'gen_uae_99_1','manifestSha256':'f'*64}
        plan['previousPointerSha256']=self.accepted(old['generation'],rollback)
        session=self.session()
        with self.assertRaisesRegex(RuntimeError,'superseded_pointer'):session.init(plan)
        session.close();self.assertEqual(host.read_pointer()[0]['rollback'],rollback)

    def test_dormant_replacement_resumes_partial_bytes_and_rollback_with_lost_journal_ack(self):
        _,_,previous,plan,payloads=self.supersession()
        first=self.session();first.init(plan)
        self.upload(first,'FX_RECEIPT.json',payloads['FX_RECEIPT.json'])
        self.upload(first,'details.sqlite',payloads['details.sqlite'][:64]);first.close()
        second=self.session();ready=second.init(plan)
        self.assertEqual(ready['received'],{'FX_RECEIPT.json':len(payloads['FX_RECEIPT.json'])})
        for name,raw in payloads.items():
            if name!='FX_RECEIPT.json':self.upload(second,name,raw)
        second.finish();second.publish()
        with patch.object(second,'save',side_effect=RuntimeError('synthetic_journal_ack_lost')):
            with self.assertRaisesRegex(RuntimeError,'synthetic_journal_ack_lost'):second.rollback()
        self.assertEqual(host.read_pointer()[0],previous);second.close()
        third=self.session();ready=third.init(plan)
        self.assertTrue(ready['ready']);self.assertEqual(ready['remainingUploadBytes'],0)
        third.publish();self.assertEqual(host.read_pointer()[0]['current'],plan['generation'])
        self.assertIsNone(host.read_pointer()[0]['rollback'])

    def test_dormant_replacement_rejects_live_mount_or_reader_and_late_runtime_or_pointer_change(self):
        old,_,_,plan,payloads=self.supersession()
        before=(self.root/'accepted.json').read_bytes()
        for container in [
            {'Config':{'Env':['CATALOG_UAE_LOCAL_ROOT=/run/avtocena-uae-catalog']},'Mounts':[]},
            {'Config':{'Env':[]},'Mounts':[{'Source':str(self.root),'Destination':'/elsewhere'}]},
            {'Config':{'Env':[]},'Mounts':[{'Source':'/elsewhere','Destination':'/run/avtocena-uae-catalog'}]},
        ]:
            session=self.session()
            with patch.object(host,'docker_get',return_value=container):
                with self.assertRaisesRegex(RuntimeError,'supersede_live_runtime'):session.init(plan)
            session.close();self.assertEqual((self.root/'accepted.json').read_bytes(),before)
        old_folder=self.root/'generations'/old['generation']['generationId']
        with (old_folder/'details.sqlite').open('rb'):
            session=self.session()
            with self.assertRaisesRegex(RuntimeError,'supersede_reader_pinned'):session.init(plan)
            session.close()
        session=self.prepare(plan,payloads)
        with (session.destination/'details.sqlite').open('rb'):
            with self.assertRaisesRegex(RuntimeError,'supersede_reader_pinned'):session.publish()
        self.container['Config']['Env'].append('CATALOG_UAE_LOCAL_ROOT=/run/avtocena-uae-catalog')
        with self.assertRaisesRegex(RuntimeError,'supersede_live_runtime'):session.publish()
        self.container['Config']['Env'].pop()
        self.runtime['release']='c'*40
        with self.assertRaisesRegex(RuntimeError,'publication_changed'):session.publish()
        self.assertEqual((self.root/'accepted.json').read_bytes(),before)
        self.runtime['release']=plan['runtimeSha']
        self.accepted({'generationId':'gen_uae_999_1','manifestSha256':'f'*64})
        changed=(self.root/'accepted.json').read_bytes()
        with self.assertRaisesRegex(RuntimeError,'publication_changed'):session.publish()
        self.assertEqual((self.root/'accepted.json').read_bytes(),changed)

    def test_dormant_replacement_refuses_runtime_lock_contention_before_staging(self):
        _,_,_,plan,_=self.supersession()
        before=(self.root/'accepted.json').read_bytes()
        with self.runtime_lock.open('rb') as competing:
            host.fcntl.flock(competing,host.fcntl.LOCK_EX | host.fcntl.LOCK_NB)
            session=self.session()
            with self.assertRaises(BlockingIOError):session.init(plan)
            session.close()
        self.assertEqual((self.root/'accepted.json').read_bytes(),before)
        self.assertFalse((self.root/'generations'/plan['generation']['generationId']).exists())

    def test_cold_search_deadline_and_redacted_failures_never_repeat_reads(self):
        self.assertEqual(host.GENERATION_SEARCH,'/api/catalog/search?market=uae&page=1&pageSize=1')
        for endpoint,phase,limit in [(host.GENERATION_SEARCH,'generation',90),('/api/health','health',60)]:
            for failure,reason in [(TimeoutError('private'),'timeout'),(ConnectionError('private'),'transport'),
                                   (host.http.client.IncompleteRead(b'private'),'transport'),(None,'json')]:
                with patch.object(host.http.client,'HTTPConnection') as make:
                    connection = make.return_value
                    connection.getresponse.side_effect = failure
                    response = connection.getresponse.return_value
                    response.status = 200
                    response.read.return_value = b'private'
                    with self.assertRaisesRegex(RuntimeError,'^uae_host_'+phase+'_'+reason+'$'):
                        host.http_json(3000,endpoint)
                    make.assert_called_once_with('127.0.0.1',3000,timeout=limit)
                    connection.request.assert_called_once()
                    self.assertEqual(connection.request.call_args.args,('GET',endpoint))
                    connection.close.assert_called_once()

    def test_rolled_back_generation_reopens_only_the_exact_plan_and_runtime(self):
        self.runtime['release']=host.CATALOG_IDENTITY_RUNTIME
        old={'generationId':'gen_uae_100_1','manifestSha256':'c'*64}
        plan,payloads=self.plan(previous=self.accepted(old),bootstrap=False)
        first=self.prepare(plan,payloads)
        first.publish();first.rollback();first.close()
        self.runtime['release']=host.JAPAN_NATIONAL_INITIAL_RUNTIME
        changed=self.session()
        with self.assertRaisesRegex(RuntimeError,'journal_changed'):
            changed.init(dict(plan,runtimeSha=self.runtime['release']))
        changed.close()
        self.assertEqual(host.read_pointer()[0]['current'],old)
        self.runtime['release']=host.CATALOG_IDENTITY_RUNTIME
        resumed=self.session()
        result=resumed.init(plan)
        self.assertTrue(result['ready'])
        self.assertEqual(result['remainingUploadBytes'],0)
        resumed.publish()
        target=plan['generation']
        body={'ok':True,'total':1,'preparedUae':target}
        headers={'x-avtocena-uae-generation':target['generationId'],'x-avtocena-uae-manifest':target['manifestSha256']}
        with patch.object(host,'http_json',return_value=(body,headers)) as read:
            params={'runtimeSha':plan['runtimeSha'],'generation':target,'nonce':plan['nonce']}
            self.assertTrue(resumed.verify_reference(params)['verified'])
            read.assert_called_once_with(self.runtime['port'],host.GENERATION_SEARCH)

    def test_atomic_publication_preserves_rollback_and_rejects_late_pointer_change(self):
        old={'generationId':'gen_uae_100_1','manifestSha256':'c'*64}
        previous=self.accepted(old)
        plan,payloads=self.plan(previous=previous,bootstrap=False);session=self.prepare(plan,payloads)
        result=session.publish();value,sha=host.read_pointer()
        self.assertEqual(value['current'],plan['generation']);self.assertEqual(value['rollback'],old)
        self.assertEqual(result['pointerSha256'],sha)
        session.rollback();self.assertEqual(host.read_pointer()[0]['current'],old)
        session.close()
        next_plan,next_payloads=self.plan(102,previous=host.read_pointer()[1],bootstrap=False)
        next_session=self.prepare(next_plan,next_payloads)
        replacement={'generationId':'gen_uae_103_1','manifestSha256':'d'*64}
        self.accepted(replacement,old);before=(self.root/'accepted.json').read_bytes()
        with self.assertRaisesRegex(RuntimeError,'publication_changed'):next_session.publish()
        self.assertEqual((self.root/'accepted.json').read_bytes(),before)

    def test_pointer_cas_mismatch_and_foreign_generation_never_replace_accepted(self):
        old={'generationId':'gen_uae_100_1','manifestSha256':'c'*64};self.accepted(old)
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
        previous={'generationId':'gen_uae_100_1','manifestSha256':'c'*64}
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
        third={'generationId':'gen_uae_999_1','manifestSha256':'d'*64};self.accepted(third)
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

    def test_verification_requires_runtime_and_response_generation_headers_and_never_writes_pointer(self):
        target={'generationId':'gen_uae_100_1','manifestSha256':'c'*64};pointer_sha=self.accepted(target)
        body={'ok':True,'total':1,'preparedUae':target}
        headers={'x-avtocena-uae-generation':target['generationId'],'x-avtocena-uae-manifest':target['manifestSha256']}
        params={'runtimeSha':self.runtime['release'],'generation':target,'nonce':'a'*32}
        with patch.object(host,'http_json',return_value=(body,headers)):
            self.assertTrue(self.session().verify_reference(params)['verified'])
        with patch.object(host,'http_json',return_value=(body,{**headers,'x-avtocena-uae-manifest':'d'*64})):
            with self.assertRaisesRegex(RuntimeError,'served_generation'):self.session().verify_reference(params)
        self.assertEqual(host.read_pointer()[1],pointer_sha)

    def test_symlink_generation_and_out_of_scope_staging_files_are_rejected(self):
        plan,_=self.plan();self.root.mkdir();(self.root/'generations').mkdir()
        (self.root/'generations'/plan['generation']['generationId']).symlink_to(self.base,target_is_directory=True)
        first=self.session()
        with self.assertRaisesRegex(RuntimeError,'generation_symlink'):first.init(plan)
        first.close()
        second_plan,_=self.plan(102);second=self.session();second.init(second_plan)
        foreign=second.staging/'unexpected-private-file';foreign.write_bytes(b'protected-synthetic');second.close()
        with self.assertRaisesRegex(RuntimeError,'stage_file_set'):self.session().init(second_plan)
        self.assertEqual(foreign.read_bytes(),b'protected-synthetic');self.assertEqual(host.read_pointer(),(None,None))

if __name__=='__main__':
    unittest.main()
