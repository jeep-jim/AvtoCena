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

def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    value = importlib.util.module_from_spec(spec); spec.loader.exec_module(value); return value

m = module('korea_obsolete_images_cleanup', ROOT / 'scripts/catalog-next/korea-obsolete-images-cleanup.py')
real_host = m.module_from_source('obsolete_images_verified_host',reviewed_host_bytes().decode('utf-8'),m.HOST_SOURCE_SHA256)
BULK = real_host.HOST_BULK_FILES

def encode(value): return json.dumps(value, sort_keys=True, separators=(',', ':')).encode()
def observe(value, etag): return {'found': True, 'value': value, 'etag': etag, 'sha256': m.fingerprint(value)}
def image(target):
    return {'Id': target['id'], 'Created': '2026-12-04T12:58:00Z', 'Size': target['sizeBytes'],
            'Config': {'Labels': {'org.opencontainers.image.revision': target['runtimeSha'],
                'org.opencontainers.image.source': 'https://github.com/jeep-jim/AvtoCena', 'avtocena.application': 'web'}},
            'Os': 'linux', 'Architecture': 'amd64',
            'RepoTags': ['avtocena-china-runtime:' + target['runtimeSha'] + '-123456abcdef'],
            'RepoDigests': ['avtocena-china-runtime@' + target['id']]}

class Fixture:
    """Real six-step cleanup with synthetic host metadata, no Docker/SSH.

    Actual shared publication validators are used. Only in-memory test pins
    and current runtime profiles are rebound to synthetic receipts; production
    provides no path, target, policy, source or receipt override.
    """
    def __init__(self, test):
        self.stack = ExitStack(); test.addCleanup(self.stack.close)
        self.base = Path(self.stack.enter_context(tempfile.TemporaryDirectory()))
        self.calls, self.files, self.rows, self.nonces = [], [], {}, {}
        self.free_bytes = 123456789; self.reclaim = [43, 0, 97, -11, 5, 22]; self.fail_delete = None
        self.targets, self.protected = copy.deepcopy(m.TARGETS), copy.deepcopy(m.PROTECTED_HISTORY)
        old_current, old_rollback = m.CURRENT, m.ROLLBACK
        self.protected = {'a'*40:self.protected[old_current], 'b'*40:self.protected[old_rollback]}
        self.stack.enter_context(mock.patch.object(m, 'CURRENT', 'a'*40))
        self.stack.enter_context(mock.patch.object(m, 'ROLLBACK', 'b'*40))
        def save(path, value):
            path.parent.mkdir(parents=True, exist_ok=True)
            raw = encode(value); path.write_bytes(raw); self.files.append(path); return raw
        self.save = save
        manifest_raw = encode({'kind': 'china-local-generation-v1', 'generationId': m.GENERATION, 'prepared': True})
        self.stack.enter_context(mock.patch.object(m, 'MANIFEST', m.sha(manifest_raw)))
        self.common = {'market':'china', 'generationId':m.GENERATION,
            'owner':{'runId':'46910850542','attempt':'1','revision':'1'*40}, 'receiptSha256':'2'*64,
            'sourceDescriptorSha256':'3'*64,'generationManifestSha256':m.MANIFEST,
            'sourceCursor':1,'sourceObservedAt':'2026-12-04T12:00:00.000Z','pricingRuntimeSha':'4'*40}
        def reference(runtime, nonce, previous=None):
            ref={**self.common, 'runtimeSha':runtime, 'imageId':self.protected[runtime]['imageId']}
            receipt={'version':1,'kind':'china-host-acceptance-v1','release':runtime,'nonce':nonce,
                'acceptedAt':'2026-12-04T18:00:00.000Z','retainedContainerId':'5'*64,
                'privateGenerationReceiptSha256':ref['receiptSha256'],
                **{k:ref[k] for k in ('pricingRuntimeSha','generationId','generationManifestSha256','sourceDescriptorSha256','sourceCursor','sourceObservedAt','imageId')}}
            if previous:
                receipt.update(transition='code-update',previousAcceptedETag=previous['etag'],
                    previousAcceptedStateSha256=previous['sha256'],retainedRuntimeSha=previous['value']['current']['runtimeSha'],
                    retainedImageId=previous['value']['current']['imageId'])
            raw=encode(receipt)
            return {**ref,'proof':{'kind':'china-accepted-proof-v1','hostReceiptBase64':base64.b64encode(raw).decode(),'hostReceiptSha256':m.sha(raw)}}
        rollback=reference(m.ROLLBACK, 'b'*32)
        previous=observe({'version':1,'kind':'china-accepted-state-v1','market':'china','revision':10,
            'current':rollback,'rollback':None,'pending':None,
            'commit':{'nonce':'b'*32,'intentSha256':'8'*64,'previousETag':None,'previousStateSha256':None,'acceptedAt':'2026-12-04T18:00:00.000Z'}}, '"previous"')
        current=reference(m.CURRENT,'a'*32,previous)
        candidate={k:v for k,v in current.items() if k!='proof'}
        pending={'version':1,'kind':'china-publication-intent-v1','market':'china','revision':1,
            'nonce':'a'*32,'owner':{'runId':'47396830450','attempt':'1','revision':'1'*40},
            'createdAt':'2026-12-04T17:59:00.000Z','candidate':candidate,'previous':previous,
            'transition':'code-update','status':'pending','resolution':None}
        self.state={'version':1,'kind':'china-accepted-state-v1','market':'china','revision':12,
            'current':current,'rollback':rollback,'pending':None,
            'commit':{'nonce':'a'*32,'intentSha256':m.fingerprint(pending),'previousETag':previous['etag'],
                'previousStateSha256':previous['sha256'],'acceptedAt':'2026-12-04T18:00:00.000Z'}}
        self.intent={**pending,'status':'committed','resolution':{'kind':'accepted','at':'2026-12-04T18:01:00.000Z',
            'acceptedETag':'"accepted"','acceptedSha256':m.fingerprint(self.state),
            'hostReceiptSha256':current['proof']['hostReceiptSha256']}}
        self.authority={'publicationState':{'accepted':observe(self.state,'"accepted"'),'intent':observe(self.intent,'"intent"')},
            'lease':observe({'version':1,'kind':'china-market-lease-v1','market':'china','status':'held',
                'acquiredAt':m.datetime.datetime.now(m.datetime.timezone.utc).isoformat(),
                'expiresAt':(m.datetime.datetime.now(m.datetime.timezone.utc)+m.datetime.timedelta(minutes=15)).isoformat()},'"lease"')}
        for index,target in enumerate(self.targets):
            for hi,history in enumerate(target['history']):
                nonce=f'{10+index*2+hi:032x}'; self.nonces[(target['id'],hi)]=nonce
                directory=self.base/target['runtimeSha']/'china-next'/nonce
                own_manifest={'kind':'china-local-generation-v1','generationId':history['generationId'],'prepared':True}
                history['generationManifestSha256']=m.sha(save(directory/'generation'/'GENERATION.json',own_manifest))
                prior={'revision':10,'pending':None,'current':{'runtimeSha':history['retainedRuntimeSha'],'imageId':history['retainedImageId']},'rollback':None}
                plan={'version':1,'market':'china','mode':'code-update' if history['outcome']=='rolled_back' else 'bootstrap',
                    'files':[{'name':name} for name in sorted(BULK|{'GENERATION.json'})], 'runtimeSha':target['runtimeSha'],'imageId':target['id'],
                    'generationId':history['generationId'],'generationManifestSha256':history['generationManifestSha256'],
                    'nonce':nonce,'previousAcceptedState':prior,'previousAcceptedETag':'"before-old"','previousAcceptedStateSha256':m.fingerprint(prior)}
                p_raw=save(directory/'PLAN.json',plan); raws={'PLAN.json':p_raw}
                receipt={'version':1,'kind':'china-host-acceptance-v1','release':target['runtimeSha'],'imageId':target['id'],'nonce':nonce,
                    'generationId':history['generationId'],'generationManifestSha256':history['generationManifestSha256']}
                if history['outcome']=='accepted': raws['ACCEPTED.json']=save(directory/'ACCEPTED.json',receipt)
                else:
                    receipt.update(kind='china-host-rollback-v1',retainedRuntimeSha=history['retainedRuntimeSha'],retainedImageId=history['retainedImageId'],
                        retainedRunning=True,candidateRemoved=True,ingressRestored=True,previousAcceptedETag=plan['previousAcceptedETag'],previousAcceptedStateSha256=plan['previousAcceptedStateSha256'])
                    raws['ROLLED_BACK.json']=save(directory/'ROLLED_BACK.json',receipt)
                    cleanup={'version':1,'kind':'china-failed-code-bulk-cleanup-v1','nonce':nonce,'runtimeSha':target['runtimeSha'],
                        'completed':True,'protectedDeploymentsPreserved':True,'imagesDeleted':0,'directoriesDeleted':0,
                        'planSha256':m.sha(p_raw),'rollbackSha256':m.sha(raws['ROLLED_BACK.json'])}
                    raws['FAILED_CODE_CLEANUP.json']=save(directory/'FAILED_CODE_CLEANUP.json',cleanup)
                history.update(attemptHash=m.sha(nonce.encode())[:16],proofSha256={k:m.sha(v) for k,v in raws.items()})
            row=image(target); target.update(tagsSha256=m.fingerprint(row['RepoTags']),digestsSha256=m.fingerprint(row['RepoDigests']))
        for ref in (current,rollback):
            runtime=ref['runtimeSha']; receipt=json.loads(base64.b64decode(ref['proof']['hostReceiptBase64']))
            nonce=receipt['nonce']; self.nonces[runtime]=nonce
            directory=self.base/runtime/'china-next'/nonce
            p_raw=save(directory/'PLAN.json',{'nonce':nonce,'runtimeSha':runtime,'imageId':ref['imageId']})
            a_raw=save(directory/'ACCEPTED.json',receipt); save(directory/'generation'/'GENERATION.json',json.loads(manifest_raw))
            self.protected[runtime].update(attemptHash=m.sha(nonce.encode())[:16],proofSha256={'PLAN.json':m.sha(p_raw),'ACCEPTED.json':m.sha(a_raw)})
        pins=[]
        for pin in m.CONTAINER_PINS:
            runtime=next((rt for rt,p in self.protected.items() if p['imageId']==pin['imageId']),None)
            labels={'avtocena.china.nonce':self.nonces[runtime]} if runtime else {}
            row={'Id':pin['id'],'Name':'/fixture-'+pin['id'][:12],'Image':pin['imageId'],
                'Config':{'Env':['PRIVATE_VALUE=never-report-this'],'Labels':labels},'HostConfig':{'RestartPolicy':{'Name':'no'}},
                'Mounts':[],'RestartCount':0,'State':{'Status':'running' if pin['running'] else 'exited','Running':pin['running'],
                    'Pid':123 if pin['running'] else 0,'StartedAt':'2026-12-04T00:00:00Z','FinishedAt':'0001-01-01T00:00:00Z',
                    'Paused':False,'Restarting':False,'Dead':False}}
            self.rows[row['Id']]=row; pins.append({**pin,'runtimeSha':runtime or pin['runtimeSha'],'configurationSha256':m.inventory_container_fingerprint(row)})
        self.images={identifier:{'Id':identifier,'Config':{},'RepoTags':[],'RepoDigests':[]} for identifier in m.OBSERVED_IMAGE_IDS}
        self.images.update({target['id']:image(target) for target in self.targets})
        config=self.base/'nginx.conf'; save(config,{'privateIngress':'preserve'})
        for name in ('korea5','korea7','korea12','source4'): save(self.base/'protected-data'/name,{'private':name})
        def live(reference,nonce):
            self.calls.append(('health',reference['runtimeSha']))
            return next(row for row in self.rows.values() if row['Image']==reference['imageId'])
        def mounted(row,reference,nonce):
            assert row['Image']==reference['imageId'] and row['Config']['Labels']['avtocena.china.nonce']==nonce and row['State']['Running'] is True
        def regular(path,limit=None):
            if path.is_symlink() or not path.is_file() or path.stat().st_nlink!=1 or limit is not None and path.stat().st_size>limit:
                raise RuntimeError('china_host_regular')
            return path.stat()
        def diagnosis(path):
            regular(path,256*1024); raw=path.read_bytes(); return json.loads(raw),raw
        def private_directory(path):
            if path.resolve()!=path or not path.is_dir(): raise RuntimeError('china_host_private_directory')
        self.host=types.SimpleNamespace(regular=regular,diagnosis_json=diagnosis,file_sha=lambda path:m.sha(path.read_bytes()),private_directory=private_directory,
            validate_plan=lambda plan:m.need(plan.get('version')==1 and plan.get('mode')=='code-update','fixture_plan'),
            code_update=lambda plan:plan.get('mode')=='code-update',BASE=self.base,CONFIG=config,HOST_BULK_FILES=BULK,FILE_NAMES=real_host.FILE_NAMES,
            docker=self.docker,checked_publication_view=real_host.checked_publication_view,
            checked_observation=real_host.checked_observation,checked_accepted_observation=real_host.checked_accepted_observation,
            verified_history=lambda ref:json.loads(base64.b64decode(ref['proof']['hostReceiptBase64'])),
            reference_plan=lambda ref,receipt:(self.base/ref['runtimeSha']/'china-next'/receipt['nonce'],{}),
            generation_reference=lambda ref,nonce:{'preserved':True},verify_live_reference=live,check_mounted_reference=mounted,
            canonical_mounts=lambda mounts:sorted(mounts,key=lambda row:json.dumps(row,sort_keys=True)))
        self.policy=types.SimpleNamespace(pinned_image=lambda row:False)
        for key,value in [('TARGETS',self.targets),('CONTAINER_PINS',pins),('PROTECTED_HISTORY',self.protected)]:
            self.stack.enter_context(mock.patch.object(m,key,value))
        self.stack.enter_context(mock.patch.object(m,'EXPECTED_PLAN_SHA256',m.plan_sha256()))
        self.stack.enter_context(mock.patch.object(m.Cleanup,'free',lambda _:self.free_bytes))
        real_open,real_fstat=os.open,os.fstat
        def safe_open(path,flags,*args,**kwargs):
            if str(path).startswith('/run/lock/'):
                path=self.base/Path(path).name; path.touch(mode=0o600)
            return real_open(path,flags,*args,**kwargs)
        self.stack.enter_context(mock.patch.object(m.os,'open',side_effect=safe_open))
        def owned_fstat(fd):
            info=real_fstat(fd); values={key:getattr(info,key) for key in dir(info) if key.startswith('st_')}; values['st_uid']=0
            return types.SimpleNamespace(**values)
        self.stack.enter_context(mock.patch.object(m.os,'fstat',side_effect=owned_fstat))
    def rehash(self):
        view=self.authority['publicationState']; view['accepted']['sha256']=m.fingerprint(self.state)
        self.intent['resolution']['acceptedSha256']=view['accepted']['sha256']; view['intent']['sha256']=m.fingerprint(self.intent)
        self.authority['lease']['sha256']=m.fingerprint(self.authority['lease']['value'])
    def docker(self,method,path):
        self.calls.append((method,path))
        if method=='GET' and path=='/containers/json?all=1': return [{'Id':key} for key in self.rows]
        if method=='GET' and path.startswith('/containers/'): return copy.deepcopy(self.rows[path.removeprefix('/containers/').removesuffix('/json')])
        if method=='GET' and path=='/images/json?all=1': return [{'Id':key} for key in self.images]
        if method=='GET' and path.startswith('/images/'): return copy.deepcopy(self.images[path.removeprefix('/images/').removesuffix('/json')])
        if method=='DELETE':
            identifier,flags=path.removeprefix('/images/').split('?',1); assert flags=='force=false&noprune=true'
            index=[row['id'] for row in self.targets].index(identifier); assert identifier not in {row['Image'] for row in self.rows.values()}
            if self.fail_delete==index: raise RuntimeError('china_host_docker_transport')
            del self.images[identifier]; self.free_bytes+=self.reclaim[index]; return [{'Deleted':identifier}]
        raise AssertionError((method,path))
    def prepare(self):
        cleanup=m.Cleanup(self.host,self.policy,self.authority); self.stack.callback(cleanup.close); return cleanup
    def remove_calls(self): return [call for call in self.calls if call[0]=='DELETE']
    def directory(self,index,history=0):
        return self.base/self.targets[index]['runtimeSha']/'china-next'/self.nonces[(self.targets[index]['id'],history)]
    def step(self,cleanup,index): return cleanup.step({'action':'remove','index':index,'authority':self.authority})

class CleanupTests(unittest.TestCase):
    def test_exact_plan_and_fixed_executable_source_pins(self):
        m.validate_targets(); self.assertEqual(m.plan_sha256(),'7d7b9a162dfb219cacf72a5fbc792ab2da74742dcbb7c7d14b13778aae0a4ca8')
        self.assertEqual((len(m.TARGETS),len(m.CONTAINER_PINS),len(m.OBSERVED_IMAGE_IDS)),(6,4,12))
        self.assertEqual([row['history'][0]['outcome'] for row in m.TARGETS],['rolled_back']*4+['accepted']*2)
        self.assertEqual(sum(len(row['history']) for row in m.TARGETS),7)
        for name in ('obsolete_images_verified_host','obsolete_images_retention_policy','arbitrary'):
            raw='raise AssertionError("arbitrary code must never execute")'
            with self.assertRaisesRegex(RuntimeError,'_source$'): m.module_from_source(name,raw,m.sha(raw.encode()))
        self.assertEqual(m.sha(reviewed_host_bytes()),m.HOST_SOURCE_SHA256)
        self.assertEqual(m.sha((ROOT/'scripts/regcloud-release-retention.py').read_bytes()),m.POLICY_SOURCE_SHA256)
        current_host=(ROOT/'scripts/catalog-next/release-host.py').read_bytes()
        self.assertNotEqual(m.sha(current_host),m.HOST_SOURCE_SHA256)
        with self.assertRaisesRegex(RuntimeError,'_source$'):
            m.module_from_source('obsolete_images_verified_host',current_host.decode('utf-8'),m.HOST_SOURCE_SHA256)
    def test_six_removals_measure_real_delta_and_preserve_all_other_resources(self):
        f=Fixture(self); files={str(p):p.read_bytes() for p in f.files}; rows=copy.deepcopy(f.rows); authority=copy.deepcopy(f.authority)
        other={k:copy.deepcopy(v) for k,v in f.images.items() if k not in {t['id'] for t in f.targets}}
        cleanup=f.prepare(); prepared=cleanup.prepared()
        self.assertEqual((prepared['imagesPlanned'],prepared['containersPreserved'],prepared['otherImagesPreserved']),(6,4,6))
        steps=[f.step(cleanup,i) for i in range(6)]; result=cleanup.finish({'action':'finish','authority':f.authority})
        self.assertTrue(result['completed']); self.assertTrue(result['currentHealthVerified']); self.assertTrue(result['containersUnchanged'])
        self.assertEqual([s['measuredFreeBytesChange'] for s in steps],f.reclaim)
        self.assertEqual(result['measuredFreeBytesChange'],sum(f.reclaim)); self.assertNotEqual(result['measuredFreeBytesChange'],sum(t['sizeBytes'] for t in f.targets))
        self.assertEqual(result['imagesRemoved'],[t['id'] for t in f.targets]); self.assertEqual(f.images,other)
        self.assertEqual(f.rows,rows); self.assertEqual(f.authority,authority); self.assertEqual({str(p):p.read_bytes() for p in f.files},files)
        self.assertEqual(f.remove_calls(),[('DELETE','/images/'+t['id']+'?force=false&noprune=true') for t in f.targets])
        for key in ('containersDeleted','filesDeleted','volumesDeleted','acceptedStateWrites','intentStateWrites'): self.assertEqual(result[key],0)
        self.assertNotIn('never-report-this',json.dumps([prepared,steps,result])); self.assertNotIn('hostReceiptBase64',json.dumps([prepared,steps,result]))
    def test_lease_bounds_and_change_refuse_before_delete(self):
        for scenario in ('expired','long','zero','changed'):
            with self.subTest(scenario=scenario):
                f=Fixture(self); now=m.datetime.datetime.now(m.datetime.timezone.utc)
                if scenario=='changed':
                    cleanup=f.prepare(); authority=copy.deepcopy(f.authority); authority['lease']['etag']='"changed"'
                    with self.assertRaisesRegex(RuntimeError,'authority_changed'): cleanup.step({'action':'remove','index':0,'authority':authority})
                else:
                    lease=f.authority['lease']['value']; lease['acquiredAt']=now.isoformat(); lease['expiresAt']=(now+m.datetime.timedelta(minutes={'expired':-1,'long':21,'zero':0}[scenario])).isoformat(); f.rehash()
                    with self.assertRaisesRegex(RuntimeError,'_lease$'): f.prepare()
                self.assertEqual(f.remove_calls(),[])
    def test_real_shared_committed_validator_rejects_wrong_binding_and_revision(self):
        for scenario in ('current','rollback','candidate','receipt','commit','revision','status'):
            with self.subTest(scenario=scenario):
                f=Fixture(self)
                if scenario in ('current','rollback'): f.state[scenario]['runtimeSha']='0'*40
                elif scenario=='candidate': f.intent['candidate']['imageId']=f.targets[0]['id']
                elif scenario=='receipt': f.state['current']['proof']['hostReceiptBase64']=base64.b64encode(b'{}').decode()
                elif scenario=='commit': f.state['commit']['intentSha256']='0'*64
                elif scenario=='revision': f.state['revision']+=1
                else: f.intent['status']='aborted'
                f.rehash()
                with self.assertRaises((RuntimeError,real_host.ReleaseError)): f.prepare()
                self.assertEqual(f.remove_calls(),[])
    def test_full_recursive_private_reference_and_encoded_proof_hash_are_protected(self):
        for encoded in (False,True):
            f=Fixture(self); value={'imageId':f.targets[4]['id']}
            if encoded:
                raw=encode(value); value={'hostReceiptBase64':base64.b64encode(raw).decode(),'hostReceiptSha256':m.sha(raw)}
            f.authority['publicationState']['extra']={'nested':[value]}
            with self.assertRaisesRegex(RuntimeError,'private_reference'): f.prepare()
            self.assertEqual(f.remove_calls(),[])
        with self.assertRaisesRegex(RuntimeError,'reference_proof_hash'):
            m.referenced_images({'hostReceiptBase64':base64.b64encode(b'{}').decode(),'hostReceiptSha256':'0'*64})
    def test_owner_aliases_size_and_policy_refuse_each_target(self):
        for i in range(6):
            for scenario in ('owner','tags','digest','size','protected','policy'):
                with self.subTest(index=i,scenario=scenario):
                    f=Fixture(self); target=f.targets[i]; row=image(target); protected=set(); policy=types.SimpleNamespace(pinned_image=lambda _:scenario=='policy')
                    if scenario=='owner': row['Config']['Labels']['avtocena.application']='other'
                    elif scenario=='tags': row['RepoTags']=['avtocena-china-runtime:'+target['runtimeSha']+'-'+'b'*12]
                    elif scenario=='digest': row['RepoDigests']=['other@'+target['id']]
                    elif scenario=='size': row['Size']+=1
                    elif scenario=='protected': protected.add(target['id'])
                    with self.assertRaises(RuntimeError): m.validate_image(row,target,protected,policy)
    def test_target_accepted_history_is_pinned_and_never_treated_as_rollback(self):
        for scenario in ('accepted_proof','second_attempt','opposite','pending','manifest'):
            with self.subTest(scenario=scenario):
                f=Fixture(self); cleanup=f.prepare()
                if scenario=='accepted_proof': (f.directory(4)/'ACCEPTED.json').write_bytes(b'{}')
                elif scenario=='second_attempt': (f.directory(5,1)/'PLAN.json').write_bytes(b'{}')
                elif scenario=='opposite': (f.directory(4)/'ROLLED_BACK.json').symlink_to(f.directory(4)/'missing')
                elif scenario=='pending': (f.directory(5)/'ACCEPTED.pending').symlink_to(f.directory(5)/'missing')
                else: (f.directory(0)/'generation'/'GENERATION.json').write_bytes(b'{}')
                with self.assertRaises(RuntimeError): f.step(cleanup,0)
                self.assertEqual(f.remove_calls(),[])
    def test_container_image_and_proof_drift_stop_before_next_delete(self):
        for scenario in ('container','extra_image','other_image','proof','bulk','upload'):
            with self.subTest(scenario=scenario):
                f=Fixture(self); cleanup=f.prepare(); f.step(cleanup,0)
                if scenario=='container': next(iter(f.rows.values()))['Mounts'].append({'Type':'bind','Source':'/private','Destination':'/private'})
                elif scenario=='extra_image': f.images['sha256:'+'f'*64]={'Id':'sha256:'+'f'*64}
                elif scenario=='other_image': f.images[next(k for k in f.images if k not in {t['id'] for t in f.targets})]['Config']={'changed':True}
                elif scenario=='proof': (f.directory(1)/'ROLLED_BACK.json').write_bytes(b'{}')
                elif scenario=='bulk': (f.directory(1)/'generation'/'details.sqlite').write_bytes(b'preserve')
                else: (f.directory(1)/'image.tar.incoming.gz').write_bytes(b'preserve')
                with self.assertRaises(RuntimeError): f.step(cleanup,1)
                self.assertEqual(len(f.remove_calls()),1)
    def test_final_lease_check_blocks_expiry_during_last_health_read(self):
        f=Fixture(self); cleanup=f.prepare(); actual=f.host.verify_live_reference; calls=0
        expired=m.datetime.datetime.fromisoformat(f.authority['lease']['value']['expiresAt'])+m.datetime.timedelta(seconds=1)
        real_datetime=m.datetime.datetime
        class Clock(real_datetime):
            @classmethod
            def now(cls,tz=None): return expired if calls>=2 else real_datetime.now(tz)
        def live(*args):
            nonlocal calls
            calls+=1; return actual(*args)
        with mock.patch.object(f.host,'verify_live_reference',side_effect=live),mock.patch.object(m.datetime,'datetime',Clock):
            with self.assertRaisesRegex(RuntimeError,'_lease$'): f.step(cleanup,0)
        self.assertEqual(f.remove_calls(),[])
    def test_unknown_middle_delete_stops_without_retry_and_keeps_uncertain_outcome(self):
        f=Fixture(self); f.fail_delete=2
        bootstrap={'hostSource':'host','hostSourceSha256':m.HOST_SOURCE_SHA256,'policySource':'policy','policySourceSha256':m.POLICY_SOURCE_SHA256,'authority':f.authority}
        messages=[bootstrap]+[{'action':'remove','index':i,'authority':f.authority} for i in range(6)]+[{'action':'finish','authority':f.authority}]; emitted=[]
        with mock.patch.object(m,'module_from_source',side_effect=[f.host,f.policy]),mock.patch.object(m,'read_message',side_effect=messages) as reads,mock.patch.object(m,'emit',side_effect=emitted.append),mock.patch.object(m.sys,'argv',['cleanup']),mock.patch.object(m.signal,'alarm',wraps=m.signal.alarm) as alarms:
            with self.assertRaises(SystemExit) as stopped: m.main()
        self.assertEqual(stopped.exception.code,1); self.assertEqual(reads.call_count,4); self.assertEqual(len(f.remove_calls()),3)
        failure=emitted[-1]; self.assertEqual(failure['kind'],'korea-obsolete-images-error-v1'); self.assertTrue(failure['uncertain'])
        self.assertEqual(failure['imagesRemoved'],2); self.assertEqual(failure['errorCode'],'china_host_docker_transport')
        self.assertFalse(any(row.get('completed') for row in emitted)); self.assertEqual([call.args[0] for call in alarms.call_args_list],[480,0])
    def test_symlink_history_parent_and_proof_hardlink_refuse(self):
        for scenario in ('parent','proof'):
            f=Fixture(self)
            if scenario=='parent':
                original=f.directory(4).parent; moved=original.with_name('moved'); original.rename(moved); original.symlink_to(moved,target_is_directory=True)
            else: os.link(f.directory(0)/'PLAN.json',f.directory(0)/'PLAN.copy')
            with self.assertRaises((RuntimeError,real_host.ReleaseError)): f.prepare()
            self.assertEqual(f.remove_calls(),[])

if __name__=='__main__': unittest.main()
