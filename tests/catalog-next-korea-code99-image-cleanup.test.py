import base64
import copy
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import types
import unittest
from contextlib import ExitStack
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
HISTORICAL_CONTROLLER = 'fe536c785b4e373cacc6785cb2dcdf8ca16052d3'


def reviewed_host_bytes():
    # The completed mutator keeps its original executable-source pin.
    return subprocess.run(['/usr/bin/git', '--no-optional-locks', '--no-replace-objects', 'show',
                           HISTORICAL_CONTROLLER + ':scripts/catalog-next/release-host.py'],
                          cwd=ROOT, check=True, capture_output=True, timeout=15,
                          env={'PATH': '/usr/bin:/bin', 'GIT_CONFIG_GLOBAL': '/dev/null',
                               'GIT_CONFIG_NOSYSTEM': '1'}).stdout


SOURCE = ROOT / 'scripts/catalog-next/korea-code99-image-cleanup.py'
spec = importlib.util.spec_from_file_location('korea_code99_image_cleanup', SOURCE)
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
BULK = {'details.sqlite', 'query.sqlite', 'DISPOSITIONS.ndjson', 'FILTER_SEMANTICS.json',
        'FX_RECEIPT.json', 'RECONCILIATION.json', 'image.tar'}


def encode(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':')).encode()


def image(target):
    return {'Id': target['id'], 'Created': '2026-12-04T12:58:00Z', 'Size': target['sizeBytes'],
            'Config': {'Labels': {'org.opencontainers.image.revision': target['runtimeSha'],
                'org.opencontainers.image.source': 'https://github.com/jeep-jim/AvtoCena', 'avtocena.application': 'web'}},
            'Os': 'linux', 'Architecture': 'amd64',
            'RepoTags': ['avtocena-china-runtime:' + target['runtimeSha'] + '-858c511214ad'],
            'RepoDigests': ['avtocena-china-runtime@' + target['id']]}


class Fixture:
    """Real cleanup protocol over synthetic host metadata; no Docker or SSH.

    Private bytes unavailable locally are modeled, and their in-memory test
    hashes rebound. Production has no path, target, policy or source override.
    """
    def __init__(self, test):
        self.stack = ExitStack(); test.addCleanup(self.stack.close)
        self.base = Path(self.stack.enter_context(tempfile.TemporaryDirectory()))
        self.calls, self.files, self.rows, self.nonces = [], [], {}, {}
        self.free_bytes = 123456789; self.reclaim = [43]; self.fail_delete = None
        self.targets, self.protected = copy.deepcopy(m.TARGETS), copy.deepcopy(m.PROTECTED_HISTORY)
        def save(path, value):
            path.parent.mkdir(parents=True, exist_ok=True)
            raw = encode(value); path.write_bytes(raw); self.files.append(path); return raw
        self.save = save
        manifest_raw = encode({'kind': 'china-local-generation-v1', 'generationId': m.GENERATION, 'prepared': True})
        manifest_sha = m.sha(manifest_raw)
        self.stack.enter_context(mock.patch.object(m, 'MANIFEST', manifest_sha))
        current = {'runtimeSha': m.CURRENT, 'imageId': self.protected[m.CURRENT]['imageId'],
                   'generationId': m.GENERATION, 'generationManifestSha256': manifest_sha}
        rollback = {'runtimeSha': m.ROLLBACK, 'imageId': self.protected[m.ROLLBACK]['imageId'],
                    'generationId': m.GENERATION, 'generationManifestSha256': manifest_sha}
        for index, target in enumerate(self.targets):
            nonce = f'{index + 1:032x}'; self.nonces[target['id']] = nonce
            directory = self.base / target['runtimeSha'] / 'china-next' / nonce
            raw = save(directory/'generation'/'GENERATION.json', json.loads(manifest_raw))
            prior_current = {**current, 'runtimeSha': target['retainedRuntimeSha'], 'imageId': target['retainedImageId'],
                             'generationId': m.GENERATION, 'generationManifestSha256': m.MANIFEST}
            previous = {'revision': 10, 'pending': None, 'current': prior_current, 'rollback': rollback}
            plan = {'version': 1, 'market': 'china', 'mode': 'code-update', 'files': [{'name':name} for name in sorted(BULK | {'GENERATION.json'})], 'runtimeSha': target['runtimeSha'], 'imageId': target['id'],
                    'generationId': m.GENERATION, 'generationManifestSha256': m.MANIFEST,
                    'nonce': nonce, 'previousAcceptedState': previous, 'previousAcceptedETag': '"previous"',
                    'previousAcceptedStateSha256': m.fingerprint(previous)}
            rolled = {'version': 1, 'kind': 'china-host-rollback-v1', 'nonce': nonce, 'release': target['runtimeSha'],
                      'imageId': target['id'], 'generationId': m.GENERATION, 'generationManifestSha256': m.MANIFEST,
                      'retainedRuntimeSha': target['retainedRuntimeSha'], 'retainedImageId': target['retainedImageId'],
                      'retainedRunning': True, 'candidateRemoved': True, 'ingressRestored': True,
                      'previousAcceptedETag': plan['previousAcceptedETag'], 'previousAcceptedStateSha256': plan['previousAcceptedStateSha256']}
            p_raw = save(directory/'PLAN.json', plan); r_raw = save(directory/'ROLLED_BACK.json', rolled)
            cleanup = {'version': 1, 'kind': 'china-failed-code-bulk-cleanup-v1', 'nonce': nonce,
                       'runtimeSha': target['runtimeSha'], 'completed': True, 'protectedDeploymentsPreserved': True,
                       'imagesDeleted': 0, 'directoriesDeleted': 0, 'planSha256': m.sha(p_raw), 'rollbackSha256': m.sha(r_raw)}
            c_raw = save(directory/'FAILED_CODE_CLEANUP.json', cleanup)
            raws = {'PLAN.json': p_raw, 'ROLLED_BACK.json': r_raw, 'FAILED_CODE_CLEANUP.json': c_raw}
            target.update(attemptHash=m.sha(nonce.encode())[:16], proofSha256={key:m.sha(raw) for key,raw in raws.items()})
            row = image(target)
            target.update(tagsSha256=m.fingerprint(sorted(row['RepoTags'])), digestsSha256=m.fingerprint(sorted(row['RepoDigests'])))
        for index, runtime in enumerate((m.CURRENT, m.ROLLBACK)):
            nonce = f'{index + 100:032x}'; self.nonces[runtime] = nonce
            directory = self.base / runtime / 'china-next' / nonce
            hashes, sizes = {}, {}
            for name in ('PLAN.json', 'ACCEPTED.json'):
                raw = save(directory/name, {'nonce': nonce, 'runtimeSha': runtime, 'imageId': self.protected[runtime]['imageId']})
                hashes[name], sizes[name] = m.sha(raw), len(raw)
            raw = save(directory/'generation'/'GENERATION.json', json.loads(manifest_raw))
            self.protected[runtime].update(attemptHash=m.sha(nonce.encode())[:16], proofSha256=hashes, proofBytes=sizes)
        pins = []
        for pin in m.CONTAINER_PINS:
            runtime = next((rt for rt,p in self.protected.items() if p['imageId']==pin['imageId']), None)
            labels = {'avtocena.china.nonce': self.nonces[runtime]} if runtime else {}
            row = {'Id': pin['id'], 'Name': '/fixture-' + pin['id'][:12], 'Image': pin['imageId'],
                'Config': {'Env': ['PRIVATE_VALUE=never-report-this'], 'Labels': labels},
                'HostConfig': {'RestartPolicy': {'Name': 'no'}}, 'Mounts': [], 'RestartCount': 0,
                'State': {'Status': 'running' if pin['running'] else 'exited', 'Running': pin['running'],
                    'Pid': 123 if pin['running'] else 0, 'StartedAt': '2026-12-04T00:00:00Z',
                    'FinishedAt': '0001-01-01T00:00:00Z', 'Paused': False, 'Restarting': False, 'Dead': False}}
            self.rows[row['Id']] = row
            pins.append({**pin, 'configurationSha256': m.inventory_container_fingerprint(row)})
        self.images = {identifier: {'Id': identifier, 'Config': {}, 'RepoTags': [], 'RepoDigests': []}
                       for identifier in m.OBSERVED_IMAGE_IDS}
        self.images.update({target['id']: image(target) for target in self.targets})
        previous = {'revision': 20, 'pending': None, 'current': current, 'rollback': rollback}
        self.state = {**copy.deepcopy(previous), 'revision': 22}
        latest = {'version': 1, 'kind': 'china-host-rollback-v1', 'release': m.TARGETS[0]['runtimeSha'],
                  'imageId': m.LATEST_CANDIDATE_IMAGE_ID, 'nonce': 'f'*32, 'retainedRuntimeSha': m.CURRENT,
                  'retainedImageId': current['imageId'], 'generationId': m.GENERATION, 'generationManifestSha256': m.MANIFEST,
                  'previousAcceptedETag': '"before101"', 'previousAcceptedStateSha256': m.fingerprint(previous),
                  'retainedRunning': True, 'candidateRemoved': True, 'ingressRestored': True}
        latest_raw = encode(latest); latest_hash = m.sha(latest_raw)
        self.stack.enter_context(mock.patch.object(m, 'LATEST_ROLLBACK_SHA256', latest_hash))
        self.intent = {'status': 'aborted', 'transition': 'code-update', 'nonce': latest['nonce'],
                       'candidate': {'runtimeSha': m.TARGETS[0]['runtimeSha'], 'imageId': m.LATEST_CANDIDATE_IMAGE_ID, 'generationId':m.GENERATION, 'generationManifestSha256':m.MANIFEST},
                       'previous': {'value': previous, 'etag': latest['previousAcceptedETag'], 'sha256': m.fingerprint(previous)},
                       'resolution': {'kind': 'rolled_back', 'rollbackProof': {'hostRollbackSha256': latest_hash,
                           'hostRollbackBase64': base64.b64encode(latest_raw).decode()}}}
        self.authority = {'publicationState': {'accepted': {'value': self.state}, 'intent': {'value': self.intent}},
                          'lease': {'value': {'kind': 'china-market-lease-v1', 'market': 'china', 'status': 'held',
                                             'acquiredAt':m.datetime.datetime.now(m.datetime.timezone.utc).isoformat(), 'expiresAt':(m.datetime.datetime.now(m.datetime.timezone.utc)+m.datetime.timedelta(minutes=15)).isoformat()}}}
        config = self.base/'nginx.conf'; save(config, {'privateIngress':'preserve'})
        for name in ('korea5', 'korea7', 'korea12', 'source4'):
            save(self.base/'protected-data'/name, {'private': name})
        def live(reference, nonce):
            self.calls.append(('health', reference['runtimeSha']))
            return next(row for row in self.rows.values() if row['Image'] == reference['imageId'])
        def mounted(row, reference, nonce):
            assert row['Image'] == reference['imageId'] and row['Config']['Labels']['avtocena.china.nonce'] == nonce
            assert row['State']['Running'] is True
        def regular(path,limit=None):
            if path.is_symlink() or not path.is_file() or limit is not None and path.stat().st_size>limit:
                raise RuntimeError('china_host_regular')
            return path.stat()
        def diagnosis(path):
            regular(path,256*1024); raw=path.read_bytes(); return json.loads(raw),raw
        def private_directory(path):
            if path.is_symlink() or not path.is_dir(): raise RuntimeError('china_host_private_directory')
        self.host = types.SimpleNamespace(regular=regular, diagnosis_json=diagnosis,
            file_sha=lambda path:m.sha(path.read_bytes()), private_directory=private_directory,
            validate_plan=lambda plan: m.need(plan.get('version')==1 and plan.get('mode')=='code-update','fixture_plan'),
            code_update=lambda plan:plan.get('mode')=='code-update',
BASE=self.base, CONFIG=config, HOST_BULK_FILES=BULK, docker=self.docker,
            checked_publication_view=lambda view:(view['accepted']['value'],view['intent']['value']),
            checked_observation=lambda observation:observation['value'], checked_accepted_observation=lambda observation:observation['value'],
            verified_history=lambda reference:{'nonce':self.nonces[reference['runtimeSha']]},
            reference_plan=lambda reference,receipt:(self.base/reference['runtimeSha']/'china-next'/receipt['nonce'], {}),
            generation_reference=lambda reference,nonce:{'preserved':True}, verify_live_reference=live,
            check_mounted_reference=mounted, canonical_mounts=lambda mounts:sorted(mounts,key=lambda row:json.dumps(row,sort_keys=True)))
        self.policy = types.SimpleNamespace(pinned_image=lambda row:False)
        for key,value in [('TARGETS',self.targets),('CONTAINER_PINS',pins),('PROTECTED_HISTORY',self.protected)]:
            self.stack.enter_context(mock.patch.object(m,key,value))
        self.stack.enter_context(mock.patch.object(m,'EXPECTED_PLAN_SHA256',m.plan_sha256()))
        self.stack.enter_context(mock.patch.object(m.Cleanup,'free',lambda _:self.free_bytes))
        real_open, real_fstat = os.open, os.fstat
        def safe_open(path, flags, *args, **kwargs):
            if str(path).startswith('/run/lock/'):
                path=self.base/Path(path).name; path.touch(mode=0o600)
            return real_open(path,flags,*args,**kwargs)
        self.stack.enter_context(mock.patch.object(m.os,'open',side_effect=safe_open))
        def owned_fstat(fd):
            info=real_fstat(fd); values={key:getattr(info,key) for key in dir(info) if key.startswith('st_')}; values['st_uid']=0
            return types.SimpleNamespace(**values)
        self.stack.enter_context(mock.patch.object(m.os,'fstat',side_effect=owned_fstat))

    def docker(self, method, path):
        self.calls.append((method,path))
        if method=='GET' and path=='/containers/json?all=1': return [{'Id':key} for key in self.rows]
        if method=='GET' and path.startswith('/containers/'): return copy.deepcopy(self.rows[path.removeprefix('/containers/').removesuffix('/json')])
        if method=='GET' and path=='/images/json?all=1': return [{'Id':key} for key in self.images]
        if method=='GET' and path.startswith('/images/'): return copy.deepcopy(self.images[path.removeprefix('/images/').removesuffix('/json')])
        if method=='DELETE':
            identifier,flags=path.removeprefix('/images/').split('?',1)
            assert flags=='force=false&noprune=true'
            index=[row['id'] for row in self.targets].index(identifier)
            assert identifier not in {row['Image'] for row in self.rows.values()}
            if self.fail_delete==index: raise RuntimeError('china_host_docker_transport')
            del self.images[identifier]; self.free_bytes+=self.reclaim[index]
            return [{'Deleted':identifier}]
        raise AssertionError((method,path))

    def prepare(self):
        cleanup=m.Cleanup(self.host,self.policy,self.authority); self.stack.callback(cleanup.close); return cleanup

    def remove_calls(self): return [call for call in self.calls if call[0]=='DELETE']


class CleanupTests(unittest.TestCase):
    def test_production_pins_real_code99_image_metadata_and_source_hashes(self):
        m.validate_targets()
        self.assertEqual(m.plan_sha256(),'4bd914db1c1be0113c8294032ba6850c413ebd42b075957b8096f995be088fd1')
        self.assertEqual((len(m.TARGETS),len(m.CONTAINER_PINS),len(m.OBSERVED_IMAGE_IDS)),(1,4,13))
        target=m.TARGETS[0]; row=image(target)
        # The exact tag was recovered from native CODE99 build logs, and its
        # hash independently matches the fresh host observation.
        self.assertEqual(m.fingerprint(row['RepoTags']),target['tagsSha256'])
        self.assertEqual(m.fingerprint(row['RepoDigests']),target['digestsSha256'])
        m.validate_image(row,target,set(),types.SimpleNamespace(pinned_image=lambda _:False))
        for name in ('code99_verified_host','code99_retention_policy'):
            raw='raise AssertionError("arbitrary code must never execute")'
            with self.assertRaisesRegex(RuntimeError,'_source$'): m.module_from_source(name,raw,m.sha(raw.encode()))
        self.assertEqual(m.sha(reviewed_host_bytes()),m.HOST_SOURCE_SHA256)
        self.assertEqual(m.sha((ROOT/'scripts/regcloud-release-retention.py').read_bytes()),m.POLICY_SOURCE_SHA256)
        current_host=(ROOT/'scripts/catalog-next/release-host.py').read_bytes()
        self.assertNotEqual(m.sha(current_host),m.HOST_SOURCE_SHA256)
        with self.assertRaisesRegex(RuntimeError,'_source$'):
            m.module_from_source('code99_verified_host',current_host.decode('utf-8'),m.HOST_SOURCE_SHA256)

    def test_real_prepare_remove_finish_with_list_inventory_preserves_all_other_resources(self):
        f=Fixture(self); files={str(p):p.read_bytes() for p in f.files}; containers=copy.deepcopy(f.rows); authority=copy.deepcopy(f.authority)
        other={key:copy.deepcopy(value) for key,value in f.images.items() if key!=f.targets[0]['id']}
        self.assertIsInstance(m.OBSERVED_IMAGE_IDS,list)
        cleanup=f.prepare(); prepared=cleanup.prepared()
        self.assertEqual((prepared['imagesPlanned'],prepared['containersPreserved'],prepared['otherImagesPreserved']),(1,4,12))
        step=cleanup.step({'action':'remove','index':0,'authority':f.authority})
        result=cleanup.finish({'action':'finish','authority':f.authority})
        self.assertTrue(result['completed']); self.assertEqual(result['imagesRemoved'],[f.targets[0]['id']])
        self.assertEqual(step['measuredFreeBytesChange'],43); self.assertEqual(result['measuredFreeBytesChange'],43)
        self.assertEqual(result['otherImagesPreserved'],12); self.assertEqual(f.images,other)
        self.assertEqual(f.rows,containers); self.assertEqual(f.authority,authority)
        self.assertEqual({str(p):p.read_bytes() for p in f.files},files)
        self.assertEqual(f.remove_calls(),[('DELETE','/images/'+f.targets[0]['id']+'?force=false&noprune=true')])
        for key in ('containersDeleted','filesDeleted','volumesDeleted','acceptedStateWrites','intentStateWrites'):
            self.assertEqual(result[key],0)
        self.assertNotIn('never-report-this',json.dumps([prepared,step,result]))
        self.assertNotIn('avtocena-china-runtime:',json.dumps(prepared))

    def test_lease_expiry_twenty_minute_ceiling_and_authority_changes_refuse_before_delete(self):
        for scenario in ('expired','long','zero','changed'):
            with self.subTest(scenario=scenario):
                f=Fixture(self); now=m.datetime.datetime.now(m.datetime.timezone.utc)
                if scenario=='changed':
                    cleanup=f.prepare(); authority=copy.deepcopy(f.authority)
                    authority['lease']['value']['expiresAt']=(now+m.datetime.timedelta(minutes=14)).isoformat()
                    with self.assertRaisesRegex(RuntimeError,'authority_changed'): cleanup.step({'action':'remove','index':0,'authority':authority})
                else:
                    lease=f.authority['lease']['value']; lease['acquiredAt']=now.isoformat()
                    lease['expiresAt']=(now+m.datetime.timedelta(minutes={'expired':-1,'long':21,'zero':0}[scenario])).isoformat()
                    with self.assertRaisesRegex(RuntimeError,'_lease$'): f.prepare()
                self.assertEqual(f.remove_calls(),[])

    def test_current_rollback_and_latest101_identity_are_exact(self):
        for scenario in ('current','rollback','generation','candidate','latest_proof','transition'):
            with self.subTest(scenario=scenario):
                f=Fixture(self)
                if scenario in ('current','rollback'): f.state[scenario]['runtimeSha']='0'*40
                elif scenario=='generation': f.state['current']['generationId']='gen_china_1_1'
                elif scenario=='candidate': f.intent['candidate']['imageId']=f.targets[0]['id']
                elif scenario=='transition': f.intent['transition']='other'
                else: f.intent['resolution']['rollbackProof']['hostRollbackSha256']='0'*64
                with self.assertRaises(RuntimeError): f.prepare()
                self.assertEqual(f.remove_calls(),[])

    def test_full_recursive_private_reference_and_encoded_proof_hash_are_protected(self):
        for encoded in (False,True):
            f=Fixture(self); value={'imageId':f.targets[0]['id']}
            if encoded:
                raw=encode(value); value={'hostReceiptBase64':base64.b64encode(raw).decode(),'hostReceiptSha256':m.sha(raw)}
            f.intent['extra']={'nested':[value]}
            with self.assertRaisesRegex(RuntimeError,'private_reference'): f.prepare()
            self.assertEqual(f.remove_calls(),[])
        raw=encode({'imageId':m.TARGETS[0]['id']})
        with self.assertRaisesRegex(RuntimeError,'reference_proof_hash'):
            m.referenced_images({'hostReceiptBase64':base64.b64encode(raw).decode(),'hostReceiptSha256':'0'*64})

    def test_latest_rollback_requires_real_bytes_exact_binding_and_reserved_state_revision(self):
        for scenario in ('missing_bytes','changed_bytes','changed_receipt','revision'):
            with self.subTest(scenario=scenario):
                f=Fixture(self); proof=f.intent['resolution']['rollbackProof']
                if scenario=='missing_bytes': proof.pop('hostRollbackBase64')
                elif scenario=='changed_bytes': proof['hostRollbackBase64']=base64.b64encode(b'{}').decode()
                elif scenario=='revision': f.state['revision']+=1
                else:
                    value=json.loads(base64.b64decode(proof['hostRollbackBase64'])); value['candidateRemoved']=False
                    raw=encode(value); proof.update(hostRollbackBase64=base64.b64encode(raw).decode(),hostRollbackSha256=m.sha(raw))
                    f.stack.enter_context(mock.patch.object(m,'LATEST_ROLLBACK_SHA256',m.sha(raw)))
                    f.stack.enter_context(mock.patch.object(m,'EXPECTED_PLAN_SHA256',m.plan_sha256()))
                with self.assertRaises(RuntimeError): f.prepare()
                self.assertEqual(f.remove_calls(),[])

    def test_target_owner_aliases_content_size_and_retention_policy_remain_strict(self):
        target=m.TARGETS[0]
        for scenario in ('owner','tags','digest','size','protected','policy'):
            with self.subTest(scenario=scenario):
                row=image(target); protected=set(); policy=types.SimpleNamespace(pinned_image=lambda _:scenario=='policy')
                if scenario=='owner': row['Config']['Labels']['avtocena.application']='other'
                elif scenario=='tags': row['RepoTags']=['avtocena-china-runtime:'+target['runtimeSha']+'-'+'b'*12]
                elif scenario=='digest': row['RepoDigests']=['other@'+target['id']]
                elif scenario=='size': row['Size']+=1
                elif scenario=='protected': protected.add(target['id'])
                with self.assertRaises(RuntimeError): m.validate_image(row,target,protected,policy)

    def test_container_extra_image_and_other_image_metadata_drift_stop_before_delete(self):
        for scenario in ('container','extra_image','other_image'):
            with self.subTest(scenario=scenario):
                f=Fixture(self); cleanup=f.prepare()
                if scenario=='container': next(iter(f.rows.values()))['Mounts'].append({'Type':'bind','Source':'/private','Destination':'/private'})
                elif scenario=='extra_image': f.images['sha256:'+'f'*64]={'Id':'sha256:'+'f'*64}
                else: f.images[next(key for key in f.images if key!=f.targets[0]['id'])]['Config']={'changed':True}
                with self.assertRaises(RuntimeError): cleanup.step({'action':'remove','index':0,'authority':f.authority})
                self.assertEqual(f.remove_calls(),[])

    def test_proofs_dangling_acceptance_pending_bulk_and_upload_drift_stop_before_delete(self):
        for scenario in ('proof','accepted','pending','bulk','upload'):
            with self.subTest(scenario=scenario):
                f=Fixture(self); cleanup=f.prepare(); target=f.targets[0]
                directory=f.base/target['runtimeSha']/'china-next'/f.nonces[target['id']]
                if scenario=='proof': (directory/'ROLLED_BACK.json').write_bytes(b'{}')
                elif scenario in ('accepted','pending'):
                    (directory/('ACCEPTED.json' if scenario=='accepted' else 'ACCEPTED.pending')).symlink_to(directory/'missing')
                elif scenario=='bulk': (directory/'generation'/'details.sqlite').write_bytes(b'preserve')
                else: (directory/'image.tar.incoming.gz').write_bytes(b'preserve')
                with self.assertRaises(RuntimeError): cleanup.step({'action':'remove','index':0,'authority':f.authority})
                self.assertEqual(f.remove_calls(),[])

    def test_unknown_delete_outcome_stays_uncertain_without_retry_or_success(self):
        f=Fixture(self); f.fail_delete=0
        bootstrap={'hostSource':'host','hostSourceSha256':m.HOST_SOURCE_SHA256,'policySource':'policy','policySourceSha256':m.POLICY_SOURCE_SHA256,'authority':f.authority}
        messages=[bootstrap,{'action':'remove','index':0,'authority':f.authority}]; emitted=[]
        with mock.patch.object(m,'module_from_source',side_effect=[f.host,f.policy]),mock.patch.object(m,'read_message',side_effect=messages) as reads,mock.patch.object(m,'emit',side_effect=emitted.append),mock.patch.object(m.sys,'argv',['cleanup']),mock.patch.object(m.signal,'alarm',wraps=m.signal.alarm) as alarms:
            with self.assertRaises(SystemExit) as stopped: m.main()
        self.assertEqual(stopped.exception.code,1); self.assertEqual(reads.call_count,2); self.assertEqual(len(f.remove_calls()),1)
        self.assertEqual(emitted[-1]['kind'],'korea-code99-image-error-v1'); self.assertTrue(emitted[-1]['uncertain'])
        self.assertEqual(emitted[-1]['errorCode'],'china_host_docker_transport'); self.assertEqual(emitted[-1]['phase'],'remove')
        self.assertFalse(any(row.get('completed') for row in emitted)); self.assertEqual([call.args[0] for call in alarms.call_args_list],[240,0])


if __name__=='__main__': unittest.main()
