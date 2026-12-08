"""Offline successor gates, provenance and exact serving-chain regression tests.

The image fixture below is synthetic and patched only inside these tests. No
Docker, SSH, production filesystem or network requests are allowed.
"""
import base64
import copy
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

REPO=Path(__file__).resolve().parents[1]

def load_host(name,market=None):
    path=REPO/'scripts/catalog-next'/name
    spec=importlib.util.spec_from_file_location(name.replace('-','_')+'_'+str(market),path)
    value=importlib.util.module_from_spec(spec)
    with patch.object(sys,'argv',[str(path)]+([market] if market else [])):
        spec.loader.exec_module(value)
    return value

host=load_host('release-host.py')
PLAN=json.loads((REPO/'.github/operations/catalog-next/georgia-gallery-code-serving-plan.json').read_text())
SYNTHETIC_IMAGE='sha256:'+'9'*64

def forbidden(*args,**kwargs):
    raise AssertionError('External I/O is forbidden in gallery host tests')

def bound_proof(kind):
    return dict(version=1,kind=kind,runtimeSha=PLAN['runtimeSha'],runtimeTree=PLAN['runtimeTree'],
        reviewedManifestSha256=host.GEORGIA_GALLERY_EXACT_SOURCE_PROOF['manifestSha256'])

def runtime_proof():
    return {**bound_proof('georgia-gallery-runtime-tests-v1'),'tapSha256':'a'*64,'passed':True,
        'tests':2,'pass':2,'fail':0,'cancelled':0,'skipped':0,'todo':0,
        'testNames':host.GEORGIA_GALLERY_RUNTIME_TEST_NAMES.copy()}

def gallery_fixture():
    cases=[]
    for width in (390,1440):
        cases.append(dict(width=width,passed=True,photos=37,updatedPhotos=41,openedPhotos=[31,37,41],
            modalTiles=37,otherMarketPhotos=30,nextAndPreviousWrap=True,cityAndCutPreserved=True,
            backForward=True,warmReload=True,pageErrors=0,externalRequests=0,apiRequests=0,httpFailures=0,
            requestCount=90,imageRequests=78))
    return {**bound_proof('georgia-gallery-fixtures-v1'),'mode':'controlled-runtime-fixture',
        'runtimeDirty':False,'passed':True,'reportSha256':'b'*64,'viewports':[390,1440],
        'sourceHashes':host.GEORGIA_GALLERY_SOURCE_HASHES.copy(),'runtimeProof':runtime_proof(),'cases':cases,
        'screenshots':[dict(name=name,width=(390,390,1440,1440)[i],sha256='c'*64,bytes=128)
            for i,name in enumerate(host.GEORGIA_GALLERY_SCREENSHOTS)]}

def knowledge(image):
    return dict(version=1,kind='georgia-accepted-bundled-knowledge-v1',runtimeSha=host.GEORGIA_BUNDLED_RUNTIME,
        runtimeTree=host.GEORGIA_BUNDLED_RUNTIME_TREE,imageId=image,
        gitInventorySha256=host.GEORGIA_BUNDLED_GIT_INVENTORY_SHA256,receiptSha256='a'*64,
        files=250,bytes=1000,verifiedArchiveFiles=270,verifiedArchiveBytes=2000,archivesRead=7,
        rootFilesystemReadOnly=False,mountOverridesPresent=False,filesystemEqualityVerified=True)


class GalleryHostGates(unittest.TestCase):
    def setUp(self):
        for name in ('docker','health'):
            item=patch.object(host,name,forbidden);item.start();self.addCleanup(item.stop)
        for target,name in ((host.subprocess,'run'),(host.socket,'create_connection')):
            item=patch.object(target,name,forbidden);item.start();self.addCleanup(item.stop)
        item=patch.object(host,'GEORGIA_GALLERY_RETAINED_IMAGE',SYNTHETIC_IMAGE)
        item.start();self.addCleanup(item.stop)

    def test_exact_source_plan_and_closed_unbound_image(self):
        self.assertTrue(host.georgia_gallery_plan(PLAN))
        self.assertTrue(host.georgia_local_plan(PLAN))
        self.assertTrue(host.georgia_local_source_passed(host.GEORGIA_GALLERY_EXACT_SOURCE_PROOF,PLAN))
        self.assertEqual(7,len(host.GEORGIA_GALLERY_CODE_FILES))
        self.assertTrue(host.japan_drive_binding_ready())
        for key,value in [('runtimeSha','f'*40),('runtimeTree','e'*40),('retainedRuntime',host.JAPAN_DRIVE_EXACT_SOURCE_PROOF['runtimeSha']),
                          ('runtimeDiffSha256','d'*64),('countAcceptance',None),
                          ('runtimeFiles',PLAN['runtimeFiles'][:-1]),('runtimeFiles',PLAN['runtimeFiles']+['foreign.ts'])]:
            changed={**PLAN,key:value}
            with self.subTest(key=key,value=value):self.assertFalse(host.georgia_gallery_plan(changed))
        receipt=dict(release=PLAN['runtimeSha'],transition='code-update',codeScope=PLAN['codeScope'],
            acceptancePolicy=PLAN['acceptancePolicy'],retainedRuntimeSha=PLAN['retainedRuntime'],retainedImageId=SYNTHETIC_IMAGE)
        self.assertTrue(host.georgia_gallery_receipt(receipt))
        for image in (None,'unknown','sha256:'+'G'*64):
            with self.subTest(image=image),patch.object(host,'GEORGIA_GALLERY_RETAINED_IMAGE',image):
                self.assertFalse(host.georgia_gallery_binding_ready())
                self.assertFalse(host.georgia_gallery_plan(PLAN))
                self.assertFalse(host.georgia_gallery_receipt(receipt))
                self.assertFalse(host.georgia_local_source_passed(host.GEORGIA_GALLERY_EXACT_SOURCE_PROOF,PLAN))
                self.assertFalse(host.georgia_gallery_fixture_passed(gallery_fixture(),PLAN))
                with self.assertRaises(host.ReleaseError):host.checked_georgia_bundled_knowledge(knowledge(SYNTHETIC_IMAGE))

    def test_standalone_gallery_preserves_shared_links_and_recommendations_without_awd(self):
        self.assertEqual(PLAN['retainedRuntime'],'f0dfda7c45d5e42ee3d3656a00c7f45272753b93')
        self.assertEqual(PLAN['runtimeSha'],'41d6bd6f6dd92645afec4dcdf06d45fbaf47a5f3')
        with patch.object(host,'JAPAN_DRIVE_RETAINED_IMAGE',None):
            self.assertFalse(host.japan_drive_binding_ready())
            self.assertTrue(host.georgia_gallery_binding_ready())
            self.assertTrue(host.georgia_local_plan(PLAN))
            self.assertFalse(host.japan_drive_family_identity(PLAN))
            self.assertFalse(host.japan_drive_family_plan(PLAN))
            self.assertTrue(host.japan_shared_links_family_plan(PLAN))
            self.assertTrue(host.georgia_recommendations_family_plan(PLAN))
            self.assertEqual(host.japan_shared_links_family_source(PLAN),host.GEORGIA_GALLERY_EXACT_SOURCE_PROOF)
            self.assertEqual(host.georgia_recommendations_family_source(PLAN),host.GEORGIA_GALLERY_EXACT_SOURCE_PROOF)

    def test_bound_source_manifest_and_parent_cannot_drift(self):
        for key,value in [('version',True),('files',8),('retainedRuntime','a'*40),('manifestSha256','b'*64)]:
            with self.subTest(key=key),patch.object(host,'GEORGIA_GALLERY_EXACT_SOURCE_PROOF',
                    {**host.GEORGIA_GALLERY_EXACT_SOURCE_PROOF,key:value}):
                self.assertFalse(host.georgia_gallery_binding_ready())
        changed=copy.deepcopy(host.GEORGIA_GALLERY_REVIEWED_FILES);changed[0]['afterMode']='100755'
        with patch.object(host,'GEORGIA_GALLERY_REVIEWED_FILES',changed):self.assertFalse(host.georgia_gallery_binding_ready())
        with patch.object(host,'GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE',None):self.assertFalse(host.georgia_gallery_binding_ready())
        self.assertFalse(host.georgia_gallery_receipt(dict(release=PLAN['runtimeSha'],transition='code-update',
            codeScope=PLAN['codeScope'],acceptancePolicy=PLAN['acceptancePolicy'],
            retainedRuntimeSha=PLAN['retainedRuntime'],retainedImageId=host.JAPAN_DRIVE_RETAINED_IMAGE)))

    def test_pricing_preserves_accepted_f0_calculation_before_drive_bytes(self):
        original=host.GEORGIA_GALLERY_PRICING_ORIGINALS
        calc=next(row for row in host.JAPAN_DRIVE_REVIEWED_FILES if row['path']==host.JAPAN_DRIVE_CALCULATION_PATH)
        self.assertEqual(calc['beforeSha256'],original[host.JAPAN_DRIVE_CALCULATION_PATH])
        self.assertNotEqual(calc['afterSha256'],original[host.JAPAN_DRIVE_CALCULATION_PATH])
        projection={**bound_proof('georgia-gallery-pricing-projection-v1'),'retainedRuntime':PLAN['retainedRuntime'],
            'originalPricingFiles':original.copy(),**{key:True for key in ('acceptedPricingPathsUnchanged','formulasUnchanged',
                'chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved')}}
        proof=dict(georgiaLocalPricingProjection=projection,protectedPricingPathsUnchanged=False,
            otherProtectedPricingPathsUnchanged=True,runtimeSha=PLAN['runtimeSha'],runtimeTree=PLAN['runtimeTree'],
            pricingRuntimeSha=PLAN['pricingRuntimeSha'],pricingRuntimeTree=PLAN['pricingRuntimeTree'],
            retainedPricingToServingDiffSha256=host.GEORGIA_GALLERY_RETAINED_PRICING_DIFF)
        self.assertTrue(host.georgia_gallery_pricing_passed(proof,PLAN))
        self.assertTrue(host.georgia_local_pricing_passed(proof,PLAN))
        bad=copy.deepcopy(proof);bad['georgiaLocalPricingProjection']['originalPricingFiles'][host.JAPAN_DRIVE_CALCULATION_PATH]=calc['afterSha256']
        self.assertFalse(host.georgia_gallery_pricing_passed(bad,PLAN))
        for key,value in [('protectedPricingPathsUnchanged',True),('otherProtectedPricingPathsUnchanged',False),
                ('pricingRuntimeSha',PLAN['runtimeSha']),('retainedPricingToServingDiffSha256',host.GEORGIA_RECOMMENDATIONS_RETAINED_PRICING_DIFF),
                ('sharedPricingExportOnly',None)]:
            with self.subTest(key=key):self.assertFalse(host.georgia_gallery_pricing_passed({**proof,key:value},PLAN))

    def test_gallery_proof_demands_more_than_thirty_and_updated_photo(self):
        fixture=gallery_fixture()
        self.assertTrue(host.georgia_gallery_fixture_passed(fixture,PLAN))
        for field,value in [('photos',30),('updatedPhotos',37),('openedPhotos',[1,2,3]),('modalTiles',30),
                ('otherMarketPhotos',41),('nextAndPreviousWrap',False),('cityAndCutPreserved',False),
                ('backForward',False),('warmReload',False),('apiRequests',1),('externalRequests',1),
                ('pageErrors',False),('requestCount',4097),('imageRequests',0)]:
            for viewport in (0,1):
                changed=copy.deepcopy(fixture);changed['cases'][viewport][field]=value
                with self.subTest(field=field,viewport=viewport):self.assertFalse(host.georgia_gallery_fixture_passed(changed,PLAN))
        for key,value in [('runtimeDirty',True),('runtimeSha',PLAN['retainedRuntime']),('sourceHashes',{}),
                ('runtimeProof',None),('viewports',[1440,390]),('screenshots',fixture['screenshots'][:3])]:
            with self.subTest(key=key):self.assertFalse(host.georgia_gallery_fixture_passed({**fixture,key:value},PLAN))
        for key,value in [('fail',1),('skipped',1),('tests',1),('pass',1),('testNames',[]),('tapSha256','invalid')]:
            changed=copy.deepcopy(fixture);changed['runtimeProof'][key]=value
            with self.subTest(key=key):self.assertFalse(host.georgia_gallery_fixture_passed(changed,PLAN))
        changed=copy.deepcopy(fixture);changed['screenshots'][0]['bytes']=8*1024**2+1
        self.assertFalse(host.georgia_gallery_fixture_passed(changed,PLAN))

    def test_c7_runtime_remains_bound_and_historical_drive_is_not_a_gallery_gate(self):
        proof={**bound_proof('georgia-gallery-georgia-runtime-tests-v1'),'reportSha256':'d'*64,
            'tests':len(host.GEORGIA_FILTER_RUNTIME_TEST_NAMES),'passed':True,'failures':0,'cancelled':0,'skipped':0,'todo':0,
            'testNames':host.GEORGIA_FILTER_RUNTIME_TEST_NAMES.copy(),'budgetAliasPageApiCountsPassed':True,'filterQueryMatrixPassed':True}
        self.assertTrue(host.georgia_gallery_georgia_runtime_passed(proof,PLAN))
        for key,value in [('testNames',proof['testNames'][:-1]),('skipped',1),('kind','japan-drive-georgia-runtime-tests-v1'),
                ('reviewedManifestSha256',host.JAPAN_DRIVE_EXACT_SOURCE_PROOF['manifestSha256']),('filterQueryMatrixPassed',False)]:
            with self.subTest(key=key):self.assertFalse(host.georgia_gallery_georgia_runtime_passed({**proof,key:value},PLAN))
        inherited={**bound_proof('japan-drive-fixtures-v1'),'mode':'controlled-runtime-fixture',
            'runtimeDirty':False,'passed':True,'reportSha256':'e'*64,'cases':6,'externalRequests':0,'viewports':[390,1280],
            'classification':dict(cars=11,awd=4,fwd=3),'caseObservations':copy.deepcopy(host.JAPAN_DRIVE_CASE_PROOFS),
            'checks':{key:True for key in host.JAPAN_DRIVE_FIXTURE_FLAGS},
            'screenshots':[dict(name=name,sha256='a'*64,bytes=128,width=(390,1280)[i],height=800,pngDecoded=True)
                for i,name in enumerate(host.JAPAN_DRIVE_SCREENSHOTS)]}
        self.assertFalse(host.japan_drive_fixture_passed(inherited,PLAN))
        legacy_plan={**host.JAPAN_DRIVE_EXACT_SOURCE_PROOF,'codeScope':host.GEORGIA_LOCAL_CODE_SCOPE,
            'acceptancePolicy':host.GEORGIA_LOCAL_TIMING_POLICY,'runtimeFiles':sorted(host.JAPAN_DRIVE_CODE_FILES)}
        inherited={**inherited,'runtimeSha':legacy_plan['runtimeSha'],'runtimeTree':legacy_plan['runtimeTree'],
            'reviewedManifestSha256':host.JAPAN_DRIVE_EXACT_SOURCE_PROOF['manifestSha256']}
        self.assertTrue(host.japan_drive_fixture_passed(inherited,legacy_plan))
        for key,value in [('reviewedManifestSha256',host.GEORGIA_GALLERY_EXACT_SOURCE_PROOF['manifestSha256']),
                ('runtimeSha',PLAN['retainedRuntime']),('cases',5)]:
            with self.subTest(key=key):self.assertFalse(host.japan_drive_fixture_passed({**inherited,key:value},legacy_plan))

    def test_retained_bundled_knowledge_accepts_only_reviewed_image(self):
        self.assertEqual(knowledge(SYNTHETIC_IMAGE),host.checked_georgia_bundled_knowledge(knowledge(SYNTHETIC_IMAGE)))
        for key,value in [('imageId','sha256:'+'8'*64),('runtimeSha',PLAN['retainedRuntime']),
                ('gitInventorySha256','f'*64),('mountOverridesPresent',True),('filesystemEqualityVerified',False)]:
            with self.subTest(key=key),self.assertRaises(host.ReleaseError):
                host.checked_georgia_bundled_knowledge({**knowledge(SYNTHETIC_IMAGE),key:value})

    def test_retired_predecessor_requires_exact_accepted_image_lineage(self):
        # Historical f0 receipts bind the verified knowledge copied from eaf.
        # Recognizing that exact ancestry does not assert that eaf still exists
        # or turn it into an eligible current/rollback image.
        target=dict(runtimeSha=host.GEORGIA_RECOMMENDATIONS_RETAINED,imageId=host.GEORGIA_RECOMMENDATIONS_RETAINED_IMAGE)
        reference=dict(market='china',runtimeSha=PLAN['retainedRuntime'],
            pricingRuntimeSha=PLAN['pricingRuntimeSha'],imageId=SYNTHETIC_IMAGE,
            generationId='gen_china_123_1',generationManifestSha256='b'*64,receiptSha256='c'*64,
            sourceDescriptorSha256='d'*64,sourceCursor=123,sourceObservedAt='2026-12-08T00:00:00.000Z')
        receipt=dict(version=1,kind='china-host-acceptance-v1',release=reference['runtimeSha'],
            pricingRuntimeSha=reference['pricingRuntimeSha'],imageId=reference['imageId'],
            generationId=reference['generationId'],generationManifestSha256=reference['generationManifestSha256'],
            privateGenerationReceiptSha256=reference['receiptSha256'],sourceDescriptorSha256=reference['sourceDescriptorSha256'],
            sourceCursor=reference['sourceCursor'],sourceObservedAt=reference['sourceObservedAt'],nonce='e'*32,
            transition='code-update',codeScope=host.GEORGIA_LOCAL_CODE_SCOPE,acceptancePolicy=host.GEORGIA_LOCAL_TIMING_POLICY,
            retainedRuntimeSha=target['runtimeSha'],retainedImageId=target['imageId'],
            georgiaBundledKnowledge=knowledge(target['imageId']),georgiaRows=14600,
            georgiaTarget=dict(generationId='gen_georgia_123_1',manifestSha256='a'*64),
            preservedKoreaTarget=dict(generationId='gen_korea_123_1',manifestSha256='b'*64),
            preservedUaeTarget=dict(generationId='gen_uae_123_1',manifestSha256='c'*64),
            preservedGreenTarget=dict(generationId='gen_green_123_1',manifestSha256='d'*64))
        trail=('accepted','value','rollback','proof','hostReceipt','georgiaBundledKnowledge','imageId')

        def check(candidate=receipt,ref=reference,retired=target,mode='retired_predecessor',location=trail):
            raw=host.json_bytes(candidate)
            bound={**ref,'proof':dict(kind='china-accepted-proof-v1',hostReceiptBase64=base64.b64encode(raw).decode(),
                hostReceiptSha256=host.sha(raw))}
            cleanup=object.__new__(host.TerminalAppImageCleanup)
            cleanup.publication={'accepted':{'value':{'rollback':bound}}}
            cleanup.target=retired;cleanup.mode=mode
            return cleanup.retired_bundled_knowledge_reference(location)

        self.assertTrue(check())
        self.assertFalse(check(mode='confirmed_rollback'))
        self.assertFalse(check(location=('accepted','value','current')+trail[3:]))
        self.assertFalse(check(retired={**target,'runtimeSha':'f'*40}))
        self.assertFalse(check(ref={**reference,'generationManifestSha256':'f'*64}))
        for key,value in [('release','f'*40),('imageId','sha256:'+'8'*64),
                ('retainedImageId','sha256:'+'8'*64),('retainedRuntimeSha','f'*40)]:
            with self.subTest(key=key):self.assertFalse(check(candidate={**receipt,key:value}))
        changed=copy.deepcopy(receipt);changed['georgiaBundledKnowledge']['filesystemEqualityVerified']=False
        self.assertFalse(check(candidate=changed))
        with patch.object(host,'GEORGIA_GALLERY_RETAINED_IMAGE',None):self.assertFalse(check())


class GalleryServingChains(unittest.TestCase):
    def test_four_exact_successor_chains_keep_predecessors_and_reject_splices(self):
        for market,length in [('korea',10),('uae',9),('green',8),('georgia',7)]:
            m=load_host(market+'-data-host.py' if market in ('korea','uae') else 'parser-market-data-host.py',
                market if market in ('green','georgia') else None)
            prefix=market.upper()+('_REVIEWED_' if market in ('korea','uae') else '_')
            chain=getattr(m,prefix+'GALLERY_SERVING_CHAIN')
            predecessor=getattr(m,prefix+'RECOMMENDATIONS_SERVING_CHAIN')
            self.assertEqual(length,len(chain));self.assertEqual(predecessor,chain[:-1])
            self.assertEqual(PLAN['runtimeSha'],chain[-1]);self.assertEqual(PLAN['retainedRuntime'],chain[-2])
            drive=m.JAPAN_DRIVE_RUNTIME
            terminal_drive=host.JAPAN_DRIVE_CODE126_TERMINAL_PLAN['runtimeSha']
            self.assertEqual(drive,host.JAPAN_DRIVE_EXACT_SOURCE_PROOF['runtimeSha'])
            self.assertNotEqual(drive,terminal_drive)
            self.assertNotIn(drive,chain);self.assertNotIn(terminal_drive,chain)
            with tempfile.TemporaryDirectory(prefix='gallery-chain-') as directory:
                runtime=dict(release=chain[-1],port=3000,container='a'*64)
                with patch.object(m,'ROOT',Path(directory)/'not-created'),patch.object(m,'running_runtime',lambda:runtime.copy()), \
                        patch.object(m,'docker_get',forbidden),patch.object(m.socket,'create_connection',forbidden):
                    result=m.Session.observe(None,{'runtimeShas':list(chain)})
                    self.assertEqual(chain[-1],result['runtimeSha']);self.assertIsNone(result['pointer'])
                    runtime['release']=predecessor[-1]
                    self.assertEqual(predecessor[-1],m.Session.observe(None,{'runtimeShas':list(predecessor)})['runtimeSha'])
                    self.assertEqual(predecessor[-1],m.Session.observe(None,{'runtimeSha':predecessor[-1]})['runtimeSha'])
                    bad=[list(chain[1:]),list(chain[:-2])+[chain[-1]],list(reversed(chain)),list(chain)+[chain[-1]],
                        list(chain[:-1])+['f'*40],[chain[-1]],[predecessor[-1],chain[-1]],
                        list(predecessor)+[terminal_drive],list(predecessor)+[drive,chain[-1]],list(chain)+[drive]]
                    for values in bad:
                        with self.subTest(market=market,values=values),self.assertRaisesRegex(RuntimeError,'observe_input'):
                            m.Session.observe(None,{'runtimeShas':values})
                    for outside in ('f'*40,drive,terminal_drive):
                        runtime['release']=outside
                        with self.subTest(market=market,outside=outside),self.assertRaisesRegex(RuntimeError,'runtime_changed'):
                            m.Session.observe(None,{'runtimeShas':list(chain)})

if __name__=='__main__':unittest.main()
