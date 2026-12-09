"""Europe release controller admission, immutable data and preserved-market fences.

The actual Europe generation builder produces the local fixture. Every path is
under a temporary directory; Docker, SSH, suppliers and the live host are absent.
Production pins are patched only in this isolated module for synthetic gates.
"""
import base64
import copy
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
import unittest
from unittest.mock import patch

REPOSITORY=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('europe_release_host',REPOSITORY/'scripts/catalog-next/release-host.py')
host=importlib.util.module_from_spec(spec);spec.loader.exec_module(host)
INSTALL_FILES={'GENERATION.json','query.sqlite','details.sqlite','FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson'}
PRESERVED={'Korea':'korea','Uae':'uae','Green':'green','Georgia':'georgia'}
FLAGS=('formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','georgiaPricingUnchanged','encyclopediaBytesPreserved')


class EuropeReleaseHostTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.builder_temp=tempfile.TemporaryDirectory(prefix='europe-release-builder-')
        code="""import {europeGenerationFixture} from './tests/fixtures/catalog-next-europe-generation-fixture.mjs';
const fixture=await europeGenerationFixture({outputDirectory:process.argv[1]});await fixture.build();console.log('built');"""
        result=subprocess.run(['node','--import','tsx','--input-type=module','-e',code,cls.builder_temp.name+'/generation'],cwd=REPOSITORY,
            text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=60)
        if result.returncode:raise AssertionError(result.stderr)
        assert result.stdout.strip()=='built',result.stdout

    @classmethod
    def tearDownClass(cls):cls.builder_temp.cleanup()

    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='europe-release-host-');self.base=Path(self.temp.name);self.addCleanup(self.temp.cleanup)
        original=Path.lstat
        def root_owned(path,*args,**kwargs):
            info=original(path,*args,**kwargs)
            if path.is_relative_to(self.base) and info.st_uid != 0:
                values=list(info);values[4]=0;return os.stat_result(values)
            return info
        self.start_patch(Path,'lstat',root_owned)
        self.root=self.base/'europe';(self.root/'generations').mkdir(parents=True,mode=0o755)
        self.start_patch(host,'EUROPE_LOCAL_ROOT',self.root)
        source=Path(self.builder_temp.name)/'generation';self.manifest=json.loads((source/'GENERATION.json').read_bytes())
        self.directory=self.root/'generations'/self.manifest['generationId'];self.directory.mkdir(mode=0o755)
        for name in INSTALL_FILES:
            shutil.copyfile(source/name,self.directory/name);(self.directory/name).chmod(0o400)
        self.target={'generationId':self.manifest['generationId'],'manifestSha256':host.file_sha(self.directory/'GENERATION.json')}
        self.write_pointer()
        rows=[{'path':name,'beforeMode':'100644','beforeSha256':'1'*64,'afterMode':'100644','afterSha256':'2'*64}
            for name in sorted(host.EUROPE_LOCAL_REQUIRED_FILES|{'apps/web/lib/catalog/live-business-pricing.ts'})]
        self.exact={'version':1,'kind':'catalog-europe-local-source-v1','retainedRuntime':host.EUROPE_LOCAL_RETAINED,
            'runtimeSha':'a'*40,'runtimeTree':'b'*40,'runtimeDiffSha256':'c'*64,
            'manifestSha256':host.sha(json.dumps(rows,separators=(',',':')).encode()),'files':len(rows)}
        self.start_patch(host,'EUROPE_LOCAL_REVIEWED_FILES',rows);self.start_patch(host,'EUROPE_LOCAL_CODE_FILES',{row['path'] for row in rows})
        self.start_patch(host,'EUROPE_LOCAL_EXACT_SOURCE_PROOF',self.exact);self.start_patch(host,'EUROPE_LOCAL_RETAINED_IMAGE','sha256:'+'d'*64)
        p=patch.dict(host.CODE_SCOPE_FILES,{host.EUROPE_LOCAL_CODE_SCOPE:host.EUROPE_LOCAL_CODE_FILES});p.start();self.addCleanup(p.stop)
        self.preserved={}
        for label,market in PRESERVED.items():
            target={'generationId':'gen_'+market+'_100_1','manifestSha256':str(len(market))*64}
            self.preserved['preserved'+label+'Target']=target
            self.start_patch(host,'read_'+market+'_local_target',lambda target=target:copy.deepcopy(target))
        self.plan={**self.exact,'mode':'code-update','codeScope':host.EUROPE_LOCAL_CODE_SCOPE,
            'runtimeFiles':sorted(host.EUROPE_LOCAL_CODE_FILES),'acceptancePolicy':host.EUROPE_LOCAL_TIMING_POLICY,
            'europeTarget':self.target,**self.preserved,'nonce':'e'*32,'generationManifestSha256':'f'*64}
        self.oracle={'version':1,'runtimeSha':self.plan['runtimeSha'],'generationManifestSha256':self.plan['generationManifestSha256'],
            'cases':[{'name':'retained-'+str(n),'path':'/api/catalog/search?market=china&fixture='+str(n),'total':0,'ids':[],'totalRub':[]} for n in range(8)]}

    def start_patch(self,target,name,value):
        p=patch.object(target,name,value);p.start();self.addCleanup(p.stop);return p

    def write_pointer(self):
        pointer=self.root/'accepted.json';pointer.write_bytes(host.json_bytes({'version':1,'kind':'europe-local-accepted-v1','market':'europe','current':self.target,'rollback':None}));pointer.chmod(0o600)

    def rewrite_manifest(self,change):
        value=copy.deepcopy(self.manifest);change(value)
        file=self.directory/'GENERATION.json';file.chmod(0o600);file.write_bytes(host.json_bytes(value));file.chmod(0o400)
        self.target['manifestSha256']=host.file_sha(file);self.write_pointer()

    def refused(self,operation,reason):
        with self.assertRaisesRegex(host.ReleaseError,'^china_host_'+reason+'$'):operation()

    def instance(self):
        obj=object.__new__(host.Host);obj.plan=copy.deepcopy(self.plan);obj.directory=self.base/'release';obj.directory.mkdir(exist_ok=True)
        obj.port=3010;obj.verify_candidate=lambda:None;obj.switched=True;obj.accepted=False;obj.verdict_deadline=time.monotonic()+60
        (obj.directory/'acceptance.json').write_bytes(host.json_bytes(self.oracle));return obj

    def live(self):
        return {'version':1,'kind':'europe-local-browser-v1','codeScope':host.EUROPE_LOCAL_CODE_SCOPE,'release':self.plan['runtimeSha'],
            'nonce':self.plan['nonce'],'generationManifestSha256':self.plan['generationManifestSha256'],
            'oracleSha256':host.sha(host.json_bytes(self.oracle)),'europeTarget':self.target,**self.preserved,
            'timingPolicy':host.EUROPE_LOCAL_TIMING_POLICY,'speedGateRequired':False,'speedPassed':None,'timingObserved':True,'passed':True,
            **{key:True for key in ('catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed','identityPassed','readOnlyBrowserFence','generationPinnedPassed','allPhotosPassed')},
            'galleryImageCount':40,'galleryViewports':[390,1440],
            'productionMutations':0,'directSupplierApiRequests':0,'unexpectedRequests':0,'apiRequests':6,'siteRequests':9,'elapsedMs':1000}

    def envelope(self,obj):
        live=self.live();raw=host.json_bytes(live)
        timing={'version':1,'kind':'europe-server-timing-observation-v1','release':self.plan['runtimeSha'],'nonce':self.plan['nonce'],
            'timingPolicy':host.EUROPE_LOCAL_TIMING_POLICY,'speedGateRequired':False,'speedPassed':None,'timingObserved':True,'healthSeconds':0.1}
        (obj.directory/'SERVER_TIMING.json').write_bytes(host.json_bytes(timing))
        details={'version':1,'kind':'europe-code-browser-details-v1','release':self.plan['runtimeSha'],'nonce':self.plan['nonce'],
            'generationManifestSha256':self.plan['generationManifestSha256'],'precedingSpeedReportSha256':host.sha(raw),'passed':True,
            'timingPolicy':host.EUROPE_LOCAL_TIMING_POLICY,'speedGateRequired':False,'speedPassed':None,'timingObserved':True,
            'oracleSha256':live['oracleSha256'],'europeReportBase64':base64.b64encode(raw).decode(),'europeReportSha256':host.sha(raw),
            'europeTarget':self.target,**self.preserved,'retainedChinaOraclePassed':True,
            **{'retained'+label+'PointerPassed':True for label in PRESERVED},'unrelatedBrowserBenchmarksExecuted':False,'serverTiming':timing}
        return {'speedBase64':base64.b64encode(raw).decode(),'detailsBase64':base64.b64encode(host.json_bytes(details)).decode()},details

    def pricing_proof(self):
        projection={'version':1,'kind':'europe-local-pricing-projection-v1','runtimeSha':self.plan['runtimeSha'],
            'retainedRuntime':host.EUROPE_LOCAL_RETAINED,'reviewedManifestSha256':self.exact['manifestSha256'],
            'sharedPricingOriginalSha256':'1'*64,**{key:True for key in FLAGS}}
        return {'version':1,'kind':'china-serving-pricing-compatibility-v1',
            'pricingToServingDiffSha256':host.EUROPE_LOCAL_CANDIDATE_PRICING_DIFF,
            'pricingToServingFiles':list(host.EUROPE_LOCAL_CANDIDATE_PRICING_FILES),
            'europeLocalPricingProjection':projection,'runtimeSha':self.plan['runtimeSha'],'runtimeTree':self.plan['runtimeTree'],
            'protectedPricingPathsUnchanged':False,'otherProtectedPricingPathsUnchanged':True,
            'pricingRuntimeSha':host.EUROPE_LOCAL_PRICING_RUNTIME,'pricingRuntimeTree':host.EUROPE_LOCAL_PRICING_TREE,
            'retainedPricingToServingDiffSha256':host.EUROPE_LOCAL_RETAINED_PRICING_DIFF}

    def test_new_profile_is_exact_and_cannot_enter_any_old_admission(self):
        self.assertTrue(host.europe_local_binding_ready());self.assertTrue(host.europe_local_plan(self.plan))
        self.assertTrue(host.europe_local_source_passed(self.exact,self.plan))
        for predicate in (host.uae_local_identity,host.korea_local_identity,host.green_local_identity,host.georgia_local_identity,host.japan_observed_timing):
            self.assertFalse(predicate(self.plan),predicate.__name__)
        for field,value in [('runtimeSha','0'*40),('runtimeTree','0'*40),('runtimeDiffSha256','0'*64),('countAcceptance',host.JAPAN_SOURCE_COUNT_POLICY),('codeScope',host.UAE_LOCAL_CODE_SCOPE)]:
            self.assertFalse(host.europe_local_plan({**self.plan,field:value}),field)
        with patch.object(host,'EUROPE_LOCAL_REVIEWED_FILES',[]):self.assertFalse(host.europe_local_binding_ready())
        with patch.object(host,'EUROPE_LOCAL_RETAINED_IMAGE','sha256:'+'0'*64):self.assertFalse(host.europe_local_binding_ready())

    def test_source_pricing_and_fixture_proofs_require_every_binding(self):
        proof=self.pricing_proof();projection=proof['europeLocalPricingProjection']
        self.assertTrue(host.serving_pricing_compatibility_passed(proof,self.plan))
        for key in FLAGS:
            self.assertFalse(host.europe_local_pricing_passed({**proof,'europeLocalPricingProjection':{**projection,key:False}},self.plan),key)
        self.assertFalse(host.serving_pricing_compatibility_passed(proof,{**self.plan,'codeScope':host.PHOTO_CODE_SCOPE}))
        fixture={'version':1,'kind':'europe-local-fixtures-v1','mode':'controlled-runtime-fixture','runtimeSha':self.plan['runtimeSha'],
            'runtimeTree':self.plan['runtimeTree'],'reviewedManifestSha256':self.exact['manifestSha256'],'passed':True,'cases':6,'allPhotosPassed':True,
            'reportSha256':'1'*64,'screenshots':[{'name':str(width)+'-'+kind+'.png','sha256':'2'*64,'bytes':100}
                for width in (390,1440) for kind in ('catalog','detail')]}
        self.assertTrue(host.europe_local_fixture_passed(fixture,self.plan))
        self.assertFalse(host.europe_local_fixture_passed({**fixture,'runtimeSha':host.EUROPE_LOCAL_RETAINED},self.plan))
        self.assertFalse(host.europe_local_fixture_passed({**fixture,'screenshots':fixture['screenshots'][:-1]},self.plan))
        self.assertFalse(host.europe_local_source_passed({**self.exact,'files':True},self.plan))

    def test_pricing_envelope_rejects_every_missing_or_altered_field(self):
        proof=self.pricing_proof()
        for field in ('version','kind','pricingToServingDiffSha256','pricingToServingFiles'):
            with self.subTest(missing=field):
                altered=copy.deepcopy(proof);del altered[field]
                self.assertFalse(host.serving_pricing_compatibility_passed(altered,self.plan))
        files=proof['pricingToServingFiles']
        for field,value in [('version',2),('version',True),('kind','uae-serving-pricing-compatibility-v1'),
                ('pricingToServingDiffSha256','0'*64),('pricingToServingFiles',[]),
                ('pricingToServingFiles',files[1:]),('pricingToServingFiles',files+['unreviewed.ts']),
                ('pricingToServingFiles',files+[files[-1]]),('pricingToServingFiles',list(reversed(files))),
                ('pricingToServingFiles',tuple(files))]:
            with self.subTest(altered=field,value_type=type(value).__name__):
                self.assertFalse(host.serving_pricing_compatibility_passed({**proof,field:value},self.plan))

    def test_real_complete_generation_verifies_without_installing_private_context(self):
        self.assertEqual(host.read_europe_local_target(verify_files=True),self.target)
        self.assertEqual(self.manifest['rows'],3)
        self.assertEqual({p.name for p in self.directory.iterdir()},INSTALL_FILES)
        self.assertFalse((self.directory/'SOURCE.json').exists());self.assertFalse((self.directory/'RUNTIME_CONTEXT.json').exists())
        self.assertIsNone(self.manifest['minimumYear'])
        self.assertEqual(self.manifest['reconciliation']['unpricedRows'],1)

    def test_minimum_year_and_wrong_provider_scope_are_not_publishable(self):
        cases=[(lambda m:m.update(minimumYear=2022),'europe_manifest'),
               (lambda m:m['source']['identity'].update(provider='auto_api_dubicars'),'europe_source'),
               (lambda m:m['source']['identity']['scope'].update(year_from=2022),'europe_source'),
               (lambda m:m['source'].update(sourceRoot='catalog/market-rebuild/v1/uae/runs/1/1/source/'),'europe_source'),
               (lambda m:m['reconciliation'].update(sourceComplete=False),'europe_reconciliation')]
        for change,reason in cases:
            self.rewrite_manifest(change);self.refused(host.read_europe_local_target,reason)

    def test_full_payload_checksum_and_symlink_hardlink_mode_fences(self):
        name='DISPOSITIONS.ndjson';file=self.directory/name;original=file.read_bytes()
        file.chmod(0o600);file.write_bytes(b'x'+original[1:]);file.chmod(0o400)
        self.refused(lambda:host.read_europe_local_target(verify_files=True),'europe_generation_checksum')
        file.chmod(0o600);file.write_bytes(original);file.chmod(0o400)
        file.chmod(0o666);self.refused(host.read_europe_local_target,'europe_generation_file');file.chmod(0o400)
        external=self.base/'duplicate';os.link(file,external);self.refused(host.read_europe_local_target,'regular_file');external.unlink()
        file.rename(external);file.symlink_to(external);self.refused(host.read_europe_local_target,'regular_file')

    def test_pointer_swap_and_file_descriptor_tampering_are_rejected(self):
        original=Path.read_bytes;pointer=self.root/'accepted.json';count=0
        def changing(path):
            nonlocal count
            data=original(path)
            if path==pointer:
                count+=1
                if count>1:return data+b' '
            return data
        with patch.object(Path,'read_bytes',changing):self.refused(host.read_europe_local_target,'europe_pointer_changed')
        self.rewrite_manifest(lambda m:m['files']['details'].update(name='../foreign.sqlite'))
        self.refused(host.read_europe_local_target,'europe_generation_file')

    def mount_values(self):
        env={};mounts=[];binds=[];candidate=[]
        for label,market in PRESERVED.items():
            root=getattr(host,market.upper()+'_LOCAL_ROOT');mount=getattr(host,market.upper()+'_LOCAL_MOUNT');entry='CATALOG_'+market.upper()+'_LOCAL_ROOT'
            env[entry]=mount;mounts.append({'Type':'bind','Source':str(root),'Destination':mount,'RW':False})
            binds.append(str(root)+':'+mount+':ro');candidate.append(entry+'='+mount)
        return env,mounts,binds,candidate

    def test_new_mount_preserves_four_existing_market_bindings(self):
        env,mounts,binds,candidate=self.mount_values();before=copy.deepcopy((env,mounts,binds,candidate))
        result=host.add_europe_local_mount(self.plan,env,mounts,binds,candidate)
        self.assertEqual(result,(binds+[str(self.root)+':'+host.EUROPE_LOCAL_MOUNT+':ro'],candidate+['CATALOG_EUROPE_LOCAL_ROOT='+host.EUROPE_LOCAL_MOUNT]))
        self.assertEqual((env,mounts,binds,candidate),before)
        for index,market in enumerate(PRESERVED.values()):
            bad=copy.deepcopy(mounts);bad[index]['RW']=True
            self.refused(lambda:host.add_europe_local_mount(self.plan,env,bad,binds,candidate),'europe_'+market+'_mount')
        self.refused(lambda:host.add_europe_local_mount(self.plan,env,mounts,binds,candidate+['CATALOG_EUROPE_LOCAL_ROOT=/tmp']),'europe_mount_collision')
        with patch.object(host,'read_georgia_local_target',return_value={**self.preserved['preservedGeorgiaTarget'],'manifestSha256':'0'*64}):
            self.refused(lambda:host.add_europe_local_mount(self.plan,env,mounts,binds,candidate),'europe_georgia_target_changed')

    def complete_plan(self):
        plan={**self.plan,'version':1,'market':'china','servingCalculationVersion':host.CALCULATION,
            'pricingRuntimeSha':host.EUROPE_LOCAL_PRICING_RUNTIME,'controllerSha':'a'*40,
            'privateGenerationReceiptSha256':'b'*64,'sourceDescriptorSha256':'c'*64,'generationId':'gen_china_100_1',
            'imageId':'sha256:'+'d'*64,'previousAcceptedETag':'"synthetic"','previousAcceptedStateSha256':'e'*64,
            'previousAcceptedState':{'current':{'imageId':host.EUROPE_LOCAL_RETAINED_IMAGE}},
            'codeSourcePlanSha256':'f'*64,'codeSourceOracleSha256':'a'*64}
        plan['files']=[{'name':name,'bytes':1,'sha256':plan['generationManifestSha256'] if name=='GENERATION.json' else
            '32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59' if name=='accepted-speed-baseline.json' else 'b'*64,
            'compressedBytes':1,'compressedSha256':'c'*64} for name in host.described_files(plan)]
        return plan

    def test_real_plan_validator_requires_exact_profile_and_all_five_targets(self):
        plan=self.complete_plan()
        with patch.object(host,'accepted_predecessor',return_value=({}, {}, b'')):
            host.validate_plan(plan)
            self.refused(lambda:host.validate_plan({**plan,'runtimeSha':'0'*40}),'europe_code_identity')
            self.refused(lambda:host.validate_plan({**plan,'preservedGeorgiaTarget':self.preserved['preservedGreenTarget']}),'georgia_target')
            self.refused(lambda:host.validate_plan({**plan,'previousAcceptedState':{'current':{'imageId':'sha256:'+'0'*64}}}),'europe_retained_image')
            self.refused(lambda:host.validate_plan({**plan,'uaeTarget':self.preserved['preservedUaeTarget']}),'uae_target_scope')
            self.refused(lambda:host.validate_plan({**plan,'countAcceptance':host.JAPAN_SOURCE_COUNT_POLICY}),'europe_code_identity')

    def response(self):
        return {'ok':True,'generationId':self.target['generationId'],'preparedEurope':self.target,'total':3,
            'items':[{'id':str(n)*24,'market':'europe','paidMobilede':True,'year':year,'powerHp':None,'totalRub':None,
                'preparedEuropeSelection':{'version':1,'generationId':self.target['generationId'],'city':'Новокузнецк'}}
                for n,year in [(1,2014),(2,None),(3,2020)]]}

    def test_functional_accepts_older_unknown_and_unpriced_rows_and_exact_count(self):
        obj=self.instance();value=self.response();calls=[]
        def response(port,route,**kwargs):
            calls.append((route,kwargs));return copy.deepcopy(value) if 'market=europe' in route else {'ok':True,'total':0,'items':[]}
        with patch.object(host,'response_json',side_effect=response):
            report=obj.functional();self.assertTrue(report['functionalPassed']);self.assertEqual(set(report),{'functionalPassed','cases','europe'})
            self.assertEqual(report['europe']['rows'],3);self.assertEqual(len(calls),9);self.assertEqual(calls[-1][1],{'europe_target':self.target})
            for key in self.preserved:self.assertEqual(report['europe'][key],self.preserved[key])
            value['total']=2;self.refused(obj.functional,'europe_candidate_search');value['total']=3
            value['items'][0]['paidMobilede']=False;self.refused(obj.functional,'europe_candidate_admission')

    def test_functional_rejects_partial_duplicate_and_wrong_city_results(self):
        obj=self.instance();value=self.response()
        def response(port,route,**kwargs):return copy.deepcopy(value) if 'market=europe' in route else {'ok':True,'total':0,'items':[]}
        with patch.object(host,'response_json',side_effect=response):
            value['partial']=True;self.refused(obj.functional,'europe_candidate_search');del value['partial']
            value['items'][1]['id']=value['items'][0]['id'];self.refused(obj.functional,'europe_candidate_admission');value=self.response()
            value['items'][1]['preparedEuropeSelection']['city']='Москва';self.refused(obj.functional,'europe_candidate_admission')

    def test_timing_records_observations_without_invoking_unrelated_speed_benchmarks(self):
        obj=self.instance();obj.functional_passed=True
        with patch.object(host,'health',return_value=None) as health,patch.object(host.subprocess,'run',side_effect=AssertionError('benchmark')):
            report=obj.speed()
        health.assert_called_once_with(3010,self.plan['runtimeSha']);self.assertTrue(host.europe_timing_fields(report));self.assertFalse(report['broadServerBenchmarkExecuted'])
        self.assertEqual(report['kind'],'europe-server-timing-observation-v1');self.assertTrue(obj.timing_observed)

    def test_live_report_fences_photos_requests_and_every_preserved_market(self):
        report=self.live();oracle=report['oracleSha256'];self.assertTrue(host.europe_live_passed(report,self.plan,oracle))
        for key,value in [('allPhotosPassed',False),('galleryImageCount',1),('galleryImageCount',True),('galleryViewports',[390]),
            ('speedPassed',True),('productionMutations',1),('directSupplierApiRequests',1),('unexpectedRequests',1),('apiRequests',33),('elapsedMs',240001)]:
            self.assertFalse(host.europe_live_passed({**report,key:value},self.plan,oracle),key)
        for key in self.preserved:
            self.assertFalse(host.europe_live_passed({**report,key:{**report[key],'manifestSha256':'0'*64}},self.plan,oracle),key)

    def test_browser_evidence_binds_four_retained_markets_and_exact_report_bytes(self):
        obj=self.instance();params,details=self.envelope(obj);result=obj.browser_evidence(params)
        self.assertTrue(result['saved']);self.assertEqual((obj.directory/'BROWSER_SPEED.json').read_bytes(),base64.b64decode(params['speedBase64']))
        for key in ['retained'+label+'PointerPassed' for label in PRESERVED]:
            changed={**params,'detailsBase64':base64.b64encode(host.json_bytes({**details,key:False})).decode()}
            self.refused(lambda:obj.browser_evidence(changed),'europe_browser_binding')
        bad={**details,'europeReportBase64':'different'}
        self.refused(lambda:obj.browser_evidence({**params,'detailsBase64':base64.b64encode(host.json_bytes(bad)).decode()}),'europe_browser_binding')

    def test_saved_receipt_checks_new_scope_and_preserves_all_market_targets(self):
        receipt={'version':1,'kind':'china-host-acceptance-v1','release':self.plan['runtimeSha'],'pricingRuntimeSha':host.EUROPE_LOCAL_PRICING_RUNTIME,
            'imageId':'sha256:'+'1'*64,'generationId':'gen_china_100_1','generationManifestSha256':'2'*64,'privateGenerationReceiptSha256':'3'*64,
            'sourceDescriptorSha256':'4'*64,'sourceCursor':1,'sourceObservedAt':'2026-12-09T00:00:00.000Z','nonce':'5'*32,
            'transition':'code-update','codeScope':host.EUROPE_LOCAL_CODE_SCOPE,'acceptancePolicy':host.EUROPE_LOCAL_TIMING_POLICY,
            'retainedRuntimeSha':host.EUROPE_LOCAL_RETAINED,'retainedImageId':host.EUROPE_LOCAL_RETAINED_IMAGE,'europeTarget':self.target,**self.preserved}
        def reference(value):
            raw=host.json_bytes(value)
            return {'market':'china','runtimeSha':value['release'],'pricingRuntimeSha':value['pricingRuntimeSha'],'imageId':value['imageId'],
                'generationId':value['generationId'],'generationManifestSha256':value['generationManifestSha256'],
                'receiptSha256':value['privateGenerationReceiptSha256'],'sourceDescriptorSha256':value['sourceDescriptorSha256'],
                'sourceCursor':value['sourceCursor'],'sourceObservedAt':value['sourceObservedAt'],
                'proof':{'kind':'china-accepted-proof-v1','hostReceiptBase64':base64.b64encode(raw).decode(),'hostReceiptSha256':host.sha(raw)}}
        self.assertEqual(host.accepted_reference_receipt(reference(receipt))[0],receipt)
        self.refused(lambda:host.accepted_reference_receipt(reference({**receipt,'codeScope':host.UAE_LOCAL_CODE_SCOPE})),'europe_code_receipt')
        self.refused(lambda:host.accepted_reference_receipt(reference({**receipt,'preservedGeorgiaTarget':self.preserved['preservedGreenTarget']})),'georgia_target')


class EuropeProductionProfileParity(unittest.TestCase):
    def test_python_and_js_authorities_are_byte_bound_to_the_same_native_profile(self):
        code="""import * as p from './scripts/catalog-next/europe-local-code-scope.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED_SERVING_PLAN as candidate} from './scripts/catalog-next/japan-drive-page-fill-europe-binding.mjs';
console.log(JSON.stringify({
scope:p.EUROPE_LOCAL_CODE_SCOPE,policy:p.EUROPE_LOCAL_TIMING_POLICY,retained:p.EUROPE_LOCAL_RETAINED_RUNTIME,
image:p.EUROPE_LOCAL_RETAINED_IMAGE,required:p.EUROPE_LOCAL_REQUIRED_PATHS,rows:p.EUROPE_LOCAL_REVIEWED_FILES,
proof:p.EUROPE_LOCAL_EXACT_SOURCE_PROOF,pricing:p.EUROPE_LOCAL_RETAINED_SERVING_PLAN,
candidatePricingDiff:candidate.pricingToServingDiffSha256,candidatePricingFiles:[...candidate.pricingToServingFiles].sort()}));"""
        result=subprocess.run(['node','--input-type=module','-e',code],cwd=REPOSITORY,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=20)
        self.assertEqual(result.returncode,0,result.stderr);value=json.loads(result.stdout)
        self.assertEqual(value['scope'],host.EUROPE_LOCAL_CODE_SCOPE);self.assertEqual(value['policy'],host.EUROPE_LOCAL_TIMING_POLICY)
        self.assertEqual(value['retained'],host.EUROPE_LOCAL_RETAINED);self.assertEqual(value['image'],host.EUROPE_LOCAL_RETAINED_IMAGE)
        self.assertEqual(set(value['required']),host.EUROPE_LOCAL_REQUIRED_FILES);self.assertEqual(value['rows'],host.EUROPE_LOCAL_REVIEWED_FILES)
        self.assertEqual(value['proof'],host.EUROPE_LOCAL_EXACT_SOURCE_PROOF)
        self.assertEqual(value['pricing']['pricingRuntimeSha'],host.EUROPE_LOCAL_PRICING_RUNTIME)
        self.assertEqual(value['pricing']['pricingRuntimeTree'],host.EUROPE_LOCAL_PRICING_TREE)
        self.assertEqual(value['pricing']['pricingToServingDiffSha256'],host.EUROPE_LOCAL_RETAINED_PRICING_DIFF)
        self.assertEqual(value['candidatePricingDiff'],host.EUROPE_LOCAL_CANDIDATE_PRICING_DIFF)
        self.assertEqual(value['candidatePricingFiles'],list(host.EUROPE_LOCAL_CANDIDATE_PRICING_FILES))
        if not value['rows']:self.assertFalse(host.europe_local_binding_ready())


if __name__=='__main__':unittest.main()
