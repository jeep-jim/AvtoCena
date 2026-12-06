"""Green release-host contract tests against real builder output and temp files.

No Docker, SSH, provider, REG, public HTTP or real host paths are used. The
synthetic unpriced rows deliberately have no computed monetary values.
"""
import base64
import copy
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import tarfile
import time
import types
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs,urlsplit

REPOSITORY=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('green_release_host',REPOSITORY/'scripts/catalog-next/release-host.py')
host=importlib.util.module_from_spec(spec);spec.loader.exec_module(host)


BUILDER=r"""
import fs from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';
import {buildGreenGeneration} from './scripts/catalog-next/green-generation.mjs';
const input=JSON.parse(await new Promise(resolve=>{let value='';process.stdin.on('data',part=>value+=part);process.stdin.on('end',()=>resolve(value));}));
const hash=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
const at='2026-12-05T00:00:00.000Z',runtime='1d5bb7455c162a65bf06e1b20f392122badfad66',collection='a'.repeat(64);
for(const count of [0,2]){
 const items=Array.from({length:count},(_,index)=>({id:'green-'+(index+1),sourceOfferId:String(index+1),sourceId:'akebono_green_japan_open',
  market:'japan',offerType:'fixed',status:'active',make:'Synthetic',model:'Unpriced',year:index?1929:null,sourcePrice:null,
  sourceCurrency:null,totalRub:null,catalogPricingMode:'seller',images:[],updatedAt:at,firstSeenAt:at}));
 const snapshot={version:1,updatedAt:at,sourceCount:count,items},fx={version:1,market:'japan',pricingAsOf:at,observedAt:at,rates:{}};
 const receipt={version:1,kind:'green-pricing-context-v1',market:'green',pricingMarket:'japan',runtimeSha:runtime,
  greenBundledKnowledgeReceiptSha256:'a'.repeat(64),
  sourceObservedAt:at,pricingAsOf:at,sourceBinding:{sourceCollectionSha:collection},sourceSnapshotSha256:hash(snapshot),
  counts:{sourceOffers:count},fxBatch:{receipt:fx,receiptSha256:hash(fx)}};
 const context={receipt,receiptSha256:hash(receipt)},cityPrices=Object.fromEntries(items.map(row=>[row.id,{baseRub:null,
  values:{'Красноярск':null,__unquoted__:null},quoteStatuses:{'Красноярск':'estimated',__unquoted__:'needs_quote'},patches:{}}]));
 const batch={completed:true,kind:'green-pricing-batch-v1',market:'green',pricingMarket:'japan',contextReceiptSha256:context.receiptSha256,
  sourceCollectionSha:collection,runtimeSha:runtime,sourceObservedAt:at,pricingAsOf:at,networkAttempts:0,storageWrites:0,unsealedReads:0,
  deliveryCities:['Красноярск'],deliveryTariffVersion:'synthetic-schema-fixture',offers:items,
  dispositions:items.map((row,index)=>({id:row.id,sourceOfferId:row.sourceOfferId,state:'unpriced',admitted:index===0,
   reason:index===0?'needs_data':'editorial_hidden',missing:['source_price']})),cityPrices,calculations:{}};
 const sourceIdentity={runId:'17',attempt:'1',revision:'b'.repeat(40)},paginationProof={version:1,kind:'green-declared-stock-pagination-proof-v1',
  scopeSha256:input.scope,pageSize:50,pageCount:1,providerReportedCount:count,rawRows:count,uniqueSourceIds:count,
  fixedRequestScope:true,stableTotalCount:true,exactPageCardinality:true,uniqueIds:true,terminalOffset:0,terminalRows:count,upstreamAtomicSnapshot:false};
 await buildGreenGeneration({context,normalizedSnapshot:snapshot,sourceRoot:'catalog/market-rebuild/v1/green/runs/17/1/source/',sourceIdentity,
  captureComplete:true,paginationProof,generationId:'gen_green_'+(count+10)+'_1',outputDirectory:path.join(input.directory,String(count)),preparedBatch:batch});
}
console.log('built');
"""


class GreenReleaseHostTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.builder_temp=tempfile.TemporaryDirectory(prefix='green-release-builder-')
        result=subprocess.run(['node','--import','tsx','--input-type=module','-e',BUILDER],cwd=REPOSITORY,
            input=json.dumps({'directory':cls.builder_temp.name,'scope':host.GREEN_SOURCE_SCOPE_SHA256}),text=True,
            stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=60)
        if result.returncode: raise AssertionError(result.stderr)
        assert result.stdout.strip()=='built',result.stdout

    @classmethod
    def tearDownClass(cls): cls.builder_temp.cleanup()

    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='green-release-host-');self.base=Path(self.temp.name)
        self.addCleanup(self.temp.cleanup)
        original=Path.lstat
        def root_owned(path,*args,**kwargs):
            info=original(path,*args,**kwargs)
            if path.is_relative_to(self.base):
                values=list(info);values[4]=0;return os.stat_result(values)
            return info
        self.patch=patch.object(Path,'lstat',root_owned);self.patch.start();self.addCleanup(self.patch.stop)
        self.green_root=self.base/'green';self.green_root.mkdir(mode=0o755);(self.green_root/'generations').mkdir(mode=0o755)
        self.green_patch=patch.object(host,'GREEN_LOCAL_ROOT',self.green_root);self.green_patch.start();self.addCleanup(self.green_patch.stop)
        self.target,self.manifest=self.install(2)
        self.korea={'generationId':'gen_korea_100_1','manifestSha256':'c'*64}
        self.uae={'generationId':'gen_uae_100_1','manifestSha256':'d'*64}
        self.knowledge={'version':1,'kind':'green-accepted-bundled-knowledge-v1','runtimeSha':host.GREEN_LOCAL_RETAINED,
            'runtimeTree':host.GREEN_BUNDLED_RUNTIME_TREE,'imageId':host.GREEN_LOCAL_RETAINED_IMAGE,
            'gitInventorySha256':host.GREEN_BUNDLED_GIT_INVENTORY_SHA256,'receiptSha256':'a'*64,
            'files':143,'bytes':143,'verifiedArchiveFiles':157,'verifiedArchiveBytes':157,'archivesRead':6,
            'rootFilesystemReadOnly':False,'mountOverridesPresent':False,'filesystemEqualityVerified':True}
        self.plan={**host.GREEN_LOCAL_EXACT_SOURCE_PROOF,'mode':'code-update','codeScope':host.GREEN_LOCAL_CODE_SCOPE,
            'runtimeFiles':sorted(host.GREEN_LOCAL_CODE_FILES),'acceptancePolicy':host.GREEN_LOCAL_TIMING_POLICY,
            'greenTarget':self.target,'preservedKoreaTarget':self.korea,'preservedUaeTarget':self.uae,
            'greenBundledKnowledge':self.knowledge,
            'nonce':'e'*32,'generationManifestSha256':'f'*64}
        self.oracle={'version':1,'runtimeSha':self.plan['runtimeSha'],'generationManifestSha256':self.plan['generationManifestSha256'],
            'cases':[{'name':'retained-'+str(n),'path':'/api/catalog/search?market=china&fixture='+str(n),'total':0,'ids':[],'totalRub':[]} for n in range(8)]}
        for name,target in [('read_korea_local_target',self.korea),('read_uae_local_target',self.uae)]:
            p=patch.object(host,name,side_effect=lambda target=target:copy.deepcopy(target));p.start();self.addCleanup(p.stop)

    def install(self,count):
        source=Path(self.builder_temp.name)/str(count);manifest=json.loads((source/'GENERATION.json').read_bytes())
        directory=self.green_root/'generations'/manifest['generationId'];directory.mkdir(mode=0o755)
        for name in host.GENERATION_FILES:
            shutil.copyfile(source/name,directory/name);(directory/name).chmod(0o400)
        target={'generationId':manifest['generationId'],'manifestSha256':host.file_sha(directory/'GENERATION.json')}
        self.accept(target);return target,manifest

    def accept(self,target):
        pointer=self.green_root/'accepted.json'
        if pointer.exists():pointer.chmod(0o600)
        pointer.write_bytes(host.json_bytes({'version':1,'kind':'green-local-accepted-v1','market':'green','current':target,'rollback':None}));pointer.chmod(0o600)

    def assert_refused(self,call,reason):
        with self.assertRaisesRegex(host.ReleaseError,'^china_host_'+reason+'$'):call()

    def container(self):
        return {'Id':'c'*64,'Image':host.GREEN_LOCAL_RETAINED_IMAGE,
            'Config':{'Env':['AVTOCENA_RELEASE_SHA='+host.GREEN_LOCAL_RETAINED],'Volumes':{}},
            'HostConfig':{'ReadonlyRootfs':False,'Binds':[],'Mounts':[],'Tmpfs':{},'VolumesFrom':[]},'Mounts':[]}

    def archives(self,mutation=None):
        """Real tar parsing with all exact 157 paths and synthetic JSON bodies.
        Only expected Git blob OIDs are replaced; no host or Docker I/O occurs."""
        selected=copy.deepcopy(host.GREEN_BUNDLED_GIT_FILES);ancillary=copy.deepcopy(host.GREEN_BUNDLED_ANCILLARY_GIT_FILES)
        bodies={row['path']:host.json_bytes({'syntheticPath':row['path']}) for row in selected+ancillary}
        for row in selected+ancillary:
            raw=bodies[row['path']];row['gitBlobSha1']=hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()
        inventory=sorted(selected+ancillary,key=lambda row:row['path']);calls=[];archives={}
        for filename in host.GREEN_BUNDLED_ARCHIVES:
            relative=filename.removeprefix('/app/');directory=filename.endswith('/chunks');root=Path(filename).name
            rows=[(name,body) for name,body in bodies.items() if name.startswith(relative+'/')] if directory else [(relative,bodies[relative])]
            stream=io.BytesIO()
            with tarfile.open(fileobj=stream,mode='w',format=tarfile.PAX_FORMAT) as archive:
                if directory:
                    member=tarfile.TarInfo(root);member.type=tarfile.DIRTYPE;member.mode=0o755;archive.addfile(member)
                for name,body in rows:
                    member=tarfile.TarInfo(root+'/'+name[len(relative)+1:] if directory else root);member.size=len(body);member.mode=0o644
                    member.mtime=1.25
                    if mutation and filename==host.GREEN_BUNDLED_ARCHIVES[0] and name==rows[0][0]:
                        value=mutation(archive,member,body)
                        if value is None:continue
                        member,body=value
                    archive.addfile(member,io.BytesIO(body))
            archives[filename]=stream.getvalue()
        class Response:
            status=200
            def __init__(self,method,filename):
                self.stream=io.BytesIO(b'' if method=='HEAD' else archives[filename]);self.filename=filename
            def read(self,size):return self.stream.read(size)
            def getheader(self,name):
                if name!='X-Docker-Container-Path-Stat':return None
                file=self.filename.removeprefix('/app/');directory=file not in bodies
                value={'name':Path(self.filename).name,'size':0 if directory else len(bodies[file]),
                       'mode':(1<<31)|0o755 if directory else 0o644,'linkTarget':'','mtime':'fixed-fixture'}
                return base64.b64encode(host.json_bytes(value)).decode()
        class Docker:
            def request(self,method,target):
                filename=parse_qs(urlsplit(target).query)['path'][0];calls.append((method,filename));self.response=Response(method,filename)
            def getresponse(self):return self.response
            def close(self):pass
        return selected,ancillary,inventory,bodies,calls,archives,Docker

    def verify_archives(self,fixture):
        selected,ancillary,inventory,bodies,calls,archives,docker=fixture
        with patch.object(host,'GREEN_BUNDLED_GIT_FILES',selected),patch.object(host,'GREEN_BUNDLED_ANCILLARY_GIT_FILES',ancillary),\
             patch.object(host,'GREEN_BUNDLED_GIT_INVENTORY_SHA256',host.canonical_sha(inventory)),patch.object(host,'Docker',docker):
            return host.verify_green_bundled_knowledge(self.container())

    def live(self,empty=False):
        return {'version':1,'kind':'green-local-browser-v1','codeScope':host.GREEN_LOCAL_CODE_SCOPE,'release':self.plan['runtimeSha'],
            'nonce':self.plan['nonce'],'generationManifestSha256':self.plan['generationManifestSha256'],
            'oracleSha256':host.sha(host.json_bytes(self.oracle)),'greenTarget':self.target,
            'timingPolicy':host.GREEN_LOCAL_TIMING_POLICY,'speedGateRequired':False,'speedPassed':None,'timingObserved':True,'passed':True,
            **{key:True for key in ('catalogPassed','filterPassed','paginationPassed','identityPassed','readOnlyBrowserFence','generationPinnedPassed','backNavigationPassed')},
            'emptyComplete':empty,'detailCase':'not_applicable_complete_empty' if empty else 'unpriced','sameCityDetailPassed':None if empty else True,
            'productionMutations':0,'directSupplierApiRequests':0,'unexpectedRequests':0,'apiRequests':6,'siteRequests':9,'elapsedMs':1000,
            'checkedAt':'2026-12-05T01:00:00.000Z'}

    def instance(self):
        obj=object.__new__(host.Host);obj.plan=copy.deepcopy(self.plan);obj.directory=self.base/'release';obj.directory.mkdir(exist_ok=True)
        obj.port=3010;obj.verify_candidate=lambda:None;obj.switched=True;obj.accepted=False;obj.verdict_deadline=time.monotonic()+60
        (obj.directory/'acceptance.json').write_bytes(host.json_bytes(self.oracle))
        return obj

    def envelope(self,obj,live=None):
        live=live or self.live();raw=host.json_bytes(live)
        timing={'version':1,'kind':'green-server-timing-observation-v1','release':self.plan['runtimeSha'],'nonce':self.plan['nonce'],
            'timingPolicy':host.GREEN_LOCAL_TIMING_POLICY,'speedGateRequired':False,'speedPassed':None,'timingObserved':True,'healthSeconds':0.1}
        (obj.directory/'SERVER_TIMING.json').write_bytes(host.json_bytes(timing))
        details={'version':1,'kind':'green-code-browser-details-v1','release':self.plan['runtimeSha'],'nonce':self.plan['nonce'],
            'generationManifestSha256':self.plan['generationManifestSha256'],'precedingSpeedReportSha256':host.sha(raw),'passed':True,
            'timingPolicy':host.GREEN_LOCAL_TIMING_POLICY,'speedGateRequired':False,'speedPassed':None,'timingObserved':True,
            'oracleSha256':live['oracleSha256'],'greenReport':base64.b64encode(raw).decode(),'greenReportSha256':host.sha(raw),
            'greenTarget':self.target,'preservedKoreaTarget':self.korea,'preservedUaeTarget':self.uae,
            'retainedChinaOraclePassed':True,'retainedKoreaPointerPassed':True,'retainedUaePointerPassed':True,
            'unrelatedBrowserBenchmarksExecuted':False,'serverTiming':timing}
        return {'speedBase64':base64.b64encode(raw).decode(),'detailsBase64':base64.b64encode(host.json_bytes(details)).decode()},details

    def synthetic_current_image_proofs(self):
        # Unit-only proof shape for the current compiled source. No historical
        # image identity, receipt or build evidence is relabelled as a new build.
        projection={'version':1,'kind':'green-local-pricing-projection-v1','retainedRuntime':host.GREEN_LOCAL_RETAINED,
            'runtimeSha':self.plan['runtimeSha'],'reviewedManifestSha256':host.GREEN_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'],
            'originalPricingFiles':host.GREEN_LOCAL_PRICING_ORIGINALS,
            **{key:True for key in ('formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged','encyclopediaBytesPreserved')}}
        proof={'greenLocalPricingProjection':projection,'protectedPricingPathsUnchanged':False,'otherProtectedPricingPathsUnchanged':True,
            'runtimeSha':self.plan['runtimeSha'],'runtimeTree':self.plan['runtimeTree'],'pricingRuntimeSha':'64c6338e0db23c8999096bceefbf113c0136fe15',
            'pricingRuntimeTree':'d2fc1f171316bfb0dc76f09e90409d4d7336f6b3','retainedPricingToServingDiffSha256':'6d9c5e4c9b78f3afb0297d0ddf84fe89f2b9dacf409fbce706b61214c7624060'}
        fixture={'version':1,'kind':'green-local-fixtures-v1','mode':'controlled-runtime-fixture','runtimeSha':self.plan['runtimeSha'],
            'runtimeTree':self.plan['runtimeTree'],'reviewedManifestSha256':host.GREEN_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'],
            'passed':True,'reportSha256':'f'*64,'cases':6,'screenshots':[{'name':str(width)+'-'+kind+'.png','sha256':'d'*64,'bytes':100}
             for width in (390,1440) for kind in ('catalog','detail')]}
        return {**self.plan,'protectedPathExceptions':copy.deepcopy(host.GREEN_LOCAL_PROTECTED_EXCEPTIONS),
            'greenLocalReviewedSource':host.GREEN_LOCAL_EXACT_SOURCE_PROOF,'greenLocalFixtures':fixture,'servingCompatibility':proof}

    def test_bound_source_pricing_and_fixture_proofs_reject_changed_bytes_or_missing_market_preservation(self):
        self.assertTrue(host.green_local_binding_ready());self.assertEqual(len(host.GREEN_LOCAL_CODE_FILES),73)
        self.assertTrue(host.green_local_plan(self.plan));self.assertTrue(host.green_local_source_passed(host.GREEN_LOCAL_EXACT_SOURCE_PROOF,self.plan))
        for fields in ({'runtimeSha':'0'*40},{'retainedRuntime':'f'*40},{'runtimeFiles':[]},{'countAcceptance':'invented'}):
            self.assertFalse(host.green_local_plan({**self.plan,**fields}))
        image=self.synthetic_current_image_proofs();proof=image['servingCompatibility'];fixture=image['greenLocalFixtures']
        self.assertTrue(host.serving_pricing_compatibility_passed(proof,self.plan))
        for key in ('formulasUnchanged','koreaPricingUnchanged','uaePricingUnchanged','encyclopediaBytesPreserved'):
            changed=copy.deepcopy(proof);changed['greenLocalPricingProjection'][key]=False
            self.assertFalse(host.serving_pricing_compatibility_passed(changed,self.plan))
        self.assertTrue(host.green_local_fixture_passed(fixture,self.plan))
        self.assertFalse(host.green_local_fixture_passed({**fixture,'cases':5},self.plan))
        self.assertFalse(host.green_local_fixture_passed({**fixture,'passed':False},self.plan))
        self.assertTrue(host.green_local_image_passed(image,self.plan))
        self.assertEqual(host.GREEN_LOCAL_PROTECTED_EXCEPTIONS,['apps/web/lib/encyclopedia/calculation-index.ts'])
        for exceptions in (None,[],host.GREEN_LOCAL_PROTECTED_EXCEPTIONS*2,
                           host.GREEN_LOCAL_PROTECTED_EXCEPTIONS+['packages/engine/src/index.ts'],
                           ['apps/web/lib/catalog/live-business-pricing.ts']):
            self.assertFalse(host.green_local_image_passed({**image,'protectedPathExceptions':exceptions},self.plan))
        changed=copy.deepcopy(image);changed['servingCompatibility']['greenLocalPricingProjection']['encyclopediaBytesPreserved']=False
        self.assertFalse(host.green_local_image_passed(changed,self.plan))
        self.assertFalse(host.green_local_image_passed(image,{**self.plan,'codeScope':host.UAE_LOCAL_CODE_SCOPE}))

    def test_actual_code106_receipt_cannot_authorize_the_new_compiled_runtime(self):
        image=json.loads((REPOSITORY/'tests/fixtures/catalog-next-green-code106-image-receipt.json').read_bytes())
        identity_keys=('codeScope','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','acceptancePolicy')
        transport={key:image[key] for key in identity_keys}
        self.assertNotEqual(image['runtimeSha'],host.GREEN_LOCAL_EXACT_SOURCE_PROOF['runtimeSha'])
        self.assertFalse(host.green_local_image_passed(image,transport))
        self.assertFalse(host.green_local_image_passed(image,self.plan))

    def test_current_image_proofs_bind_transport_identity_without_duplicating_reviewed_files(self):
        # The native transport plan intentionally has no runtimeFiles. Exercise
        # this contract with current synthetic proofs, not a rewritten CODE106 receipt.
        image=self.synthetic_current_image_proofs()
        identity_keys=('codeScope','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','acceptancePolicy')
        transport={key:image[key] for key in identity_keys}
        self.assertNotIn('runtimeFiles',transport)
        self.assertFalse(host.green_local_plan(transport))
        self.assertTrue(host.green_local_image_passed(image,transport))
        for key in identity_keys:
            changed=copy.deepcopy(transport);changed[key]='different'
            self.assertFalse(host.green_local_image_passed(image,changed),key)
        for files in (None,[],image['runtimeFiles'][:-1],image['runtimeFiles']+[image['runtimeFiles'][0]]):
            changed=copy.deepcopy(image)
            if files is None:changed.pop('runtimeFiles')
            else:changed['runtimeFiles']=files
            self.assertFalse(host.green_local_image_passed(changed,transport))
        self.assertFalse(host.green_local_image_passed(image,{**transport,'runtimeFiles':[]}))
        changed=copy.deepcopy(image);changed['greenLocalReviewedSource']['files']-=1
        self.assertFalse(host.green_local_image_passed(changed,transport))
        changed=copy.deepcopy(image);changed['greenLocalFixtures']['runtimeTree']='f'*40
        self.assertFalse(host.green_local_image_passed(changed,transport))
        changed=copy.deepcopy(image);changed['servingCompatibility']['greenLocalPricingProjection']['formulasUnchanged']=False
        self.assertFalse(host.green_local_image_passed(changed,transport))

    def test_actual_code106_image_binds_to_transport_identity_without_duplicating_reviewed_files(self):
        # The CODE106 image passed the controller and full image-receipt gate,
        # but the native transport plan intentionally has no runtimeFiles.
        # Keep its actual B4 bytes and historical profile separate from B5.
        raw=(REPOSITORY/'tests/fixtures/catalog-next-green-code106-image-receipt.json').read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(),'b02711a33febcf167270d4d0424325f493553ebad558d9c271ada81962abd32a')
        image=json.loads(raw)
        identity_keys=('codeScope','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','acceptancePolicy')
        transport={key:image[key] for key in identity_keys}
        self.assertNotIn('runtimeFiles',transport)
        self.assertFalse(host.green_local_plan(transport))
        self.assertFalse(host.green_local_image_passed(image,transport))
        historical_rows=json.loads((REPOSITORY/'tests/fixtures/catalog-next-green-code106-reviewed-files.json').read_bytes())
        self.assertEqual([row['path'] for row in historical_rows],sorted(image['runtimeFiles']))
        self.assertEqual(hashlib.sha256(json.dumps(historical_rows,separators=(',',':')).encode()).hexdigest(),
                         image['greenLocalReviewedSource']['manifestSha256'])
        with patch.multiple(host,GREEN_LOCAL_REVIEWED_FILES=historical_rows,
                            GREEN_LOCAL_CODE_FILES=set(image['runtimeFiles']),
                            GREEN_LOCAL_EXACT_SOURCE_PROOF=copy.deepcopy(image['greenLocalReviewedSource'])):
            self.assertTrue(host.green_local_binding_ready())
            self.assertFalse(host.green_local_plan(transport))
            self.assertTrue(host.green_local_image_passed(image,transport))
            for key in identity_keys:
                changed=copy.deepcopy(transport);changed[key]='different'
                self.assertFalse(host.green_local_image_passed(image,changed),key)
            for files in (None,[],image['runtimeFiles'][:-1],image['runtimeFiles']+[image['runtimeFiles'][0]]):
                changed=copy.deepcopy(image)
                if files is None:changed.pop('runtimeFiles')
                else:changed['runtimeFiles']=files
                self.assertFalse(host.green_local_image_passed(changed,transport))
            self.assertFalse(host.green_local_image_passed(image,{**transport,'runtimeFiles':[]}))
            changed=copy.deepcopy(image);changed['greenLocalReviewedSource']['files']-=1
            self.assertFalse(host.green_local_image_passed(changed,transport))
            changed=copy.deepcopy(image);changed['greenLocalFixtures']['runtimeTree']='f'*40
            self.assertFalse(host.green_local_image_passed(changed,transport))
            changed=copy.deepcopy(image);changed['servingCompatibility']['greenLocalPricingProjection']['formulasUnchanged']=False
            self.assertFalse(host.green_local_image_passed(changed,transport))
        self.assertTrue(host.green_local_binding_ready())
        self.assertFalse(host.green_local_image_passed(image,transport))


    def test_actual_builder_nonempty_and_empty_manifests_source_descriptor_and_zero_dispositions(self):
        self.assertEqual(host.read_green_local_target(),self.target)
        manifest=host.read_green_generation_manifest(self.target);self.assertEqual((manifest['rows'],manifest['sourceRows']),(1,2))
        self.assertEqual(host.checked_green_knowledge_binding(self.target,self.knowledge),manifest)
        self.assert_refused(lambda:host.checked_green_knowledge_binding(self.target,{**self.knowledge,'receiptSha256':'f'*64}),
                            'green_knowledge_generation_binding')
        empty,manifest=self.install(0);self.assertEqual(host.read_green_local_target(),empty)
        self.assertEqual((manifest['rows'],manifest['sourceRows']),(0,0))
        self.assertEqual((self.green_root/'generations'/empty['generationId']/'DISPOSITIONS.ndjson').read_bytes(),b'')
        self.assertEqual(manifest['files']['dispositions']['sha256'],host.sha(b''))

    def test_real_plan_validator_requires_the_bound_green_profile_and_all_three_targets(self):
        plan={**self.plan,'version':1,'market':'china','servingCalculationVersion':host.CALCULATION,
            'pricingRuntimeSha':'64c6338e0db23c8999096bceefbf113c0136fe15','controllerSha':'a'*40,
            'privateGenerationReceiptSha256':'b'*64,'sourceDescriptorSha256':'c'*64,'generationId':'gen_china_100_1',
            'imageId':'sha256:'+'d'*64,'previousAcceptedETag':'"synthetic"','previousAcceptedStateSha256':'e'*64,
            'previousAcceptedState':{'current':{'imageId':host.GREEN_LOCAL_RETAINED_IMAGE}},
            'codeSourcePlanSha256':'f'*64,'codeSourceOracleSha256':'a'*64}
        plan['files']=[{'name':name,'bytes':1,'sha256':plan['generationManifestSha256'] if name=='GENERATION.json' else
                       '32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59' if name=='accepted-speed-baseline.json' else 'b'*64,
                       'compressedBytes':1,'compressedSha256':'c'*64} for name in host.described_files(plan)]
        with patch.object(host,'accepted_predecessor',return_value=({}, {}, b'')):
            host.validate_plan(plan)
            self.assert_refused(lambda:host.validate_plan({**plan,'runtimeSha':'0'*40}),'green_code_identity')
            self.assert_refused(lambda:host.validate_plan({**plan,'preservedUaeTarget':self.korea}),'uae_target')
            self.assert_refused(lambda:host.validate_plan({**plan,'previousAcceptedState':{'current':{'imageId':'sha256:'+'0'*64}}}),'green_retained_image')
            self.assert_refused(lambda:host.validate_plan({**plan,'uaeTarget':self.uae}),'uae_target_scope')

    def test_invalid_scopes_counts_incomplete_sources_and_stale_pointer_fail_closed(self):
        changes=[({'minimumYear':2008},'green_manifest'),({'vehicleMarket':'uae'},'green_manifest'),({'rows':3},'green_manifest'),
                 ({'rows':False},'green_manifest'),({'sourceRows':-1},'green_manifest'),({'pricingRuntimeSha':'0'*40},'green_manifest')]
        for fields,reason in changes:self.assert_refused(lambda fields=fields:host.checked_green_manifest({**self.manifest,**fields},self.target),reason)
        for key,value in [('captureComplete',False),('sourceRoot','catalog/market-rebuild/v1/green/runs/17/1/source')]:
            bad=copy.deepcopy(self.manifest);bad['source'][key]=value;self.assert_refused(lambda:host.checked_green_manifest(bad,self.target),'green_source')
        bad=copy.deepcopy(self.manifest);bad['source']['paginationProof']['scopeSha256']='f'*64
        self.assert_refused(lambda:host.checked_green_manifest(bad,self.target),'green_source_pagination')
        bad=copy.deepcopy(self.manifest);bad['files']['source']['sha256']='f'*64
        self.assert_refused(lambda:host.checked_green_manifest(bad,self.target),'green_source_descriptor')
        self.accept({**self.target,'manifestSha256':'f'*64});self.assert_refused(host.read_green_local_target,'green_manifest_hash')
        self.accept(self.target);pointer=self.green_root/'accepted.json';pointer.unlink();pointer.symlink_to(self.base/'unrelated.json')
        self.assert_refused(host.read_green_local_target,'green_pointer')

    def test_knowledge_mount_guard_checks_effective_and_requested_ancestor_descendant_overrides(self):
        container=self.container()
        private='/app/data/knowledge/encyclopedia/calculation-v1.json'
        container['Mounts']=[{'Type':'bind','Destination':private,'Source':'/private/index.json','RW':False}]
        container['HostConfig']['Binds']=['/private/index.json:'+private+':ro']
        self.assertIs(host.green_knowledge_mount_guard(container),False)
        for target in [*host.GREEN_BUNDLED_SCOPES,'/','/app','/app/data','/app/data/catalog',
                       host.GREEN_BUNDLED_SCOPES[0]+'/chunks/variants-9999.json']:
            for representation in ['effective','bind','mount','tmpfs','volume']:
                broken=copy.deepcopy(container)
                if representation=='effective':broken['Mounts'].append({'Type':'volume','Destination':target,'RW':False})
                elif representation=='bind':broken['HostConfig']['Binds'].append('/private/override:'+target+':ro')
                elif representation=='mount':broken['HostConfig']['Mounts']=[{'Type':'bind','Target':target,'ReadOnly':True}]
                elif representation=='tmpfs':broken['HostConfig']['Tmpfs']={target:'ro'}
                else:broken['Config']['Volumes']={target:{}}
                self.assert_refused(lambda:host.green_knowledge_mount_guard(broken),'green_knowledge_mount_override')
        container['Mounts'].append({'Destination':'/app/data/catalog/knowledge-core-other','Type':'bind','RW':False})
        self.assertIs(host.green_knowledge_mount_guard(container),False)
        container['HostConfig']['VolumesFrom']=['unbound-container:ro']
        self.assert_refused(lambda:host.green_knowledge_mount_guard(container),'green_knowledge_mounts')
        for field,value in [('Binds',{}),('Mounts',{}),('Tmpfs',[])]:
            broken=self.container();broken['HostConfig'][field]=value
            self.assert_refused(lambda:host.green_knowledge_mount_guard(broken),'green_knowledge_mounts')
        broken=self.container();broken['Mounts']=[{'Destination':'//app/data/catalog/knowledge-core','Type':'bind','RW':False}]
        self.assert_refused(lambda:host.green_knowledge_mount_guard(broken),'green_knowledge_path')

    def test_real_tar_gate_hashes_full_chunk_sets_and_matches_selected_canonical_receipt_with_writable_rootfs(self):
        fixture=self.archives();selected,_,inventory,bodies,calls,_,_=fixture
        proof=self.verify_archives(fixture)
        files=[{**row,'bytes':len(bodies[row['path']]),'sha256':host.sha(bodies[row['path']])} for row in selected]
        receipt={'version':1,'kind':'green-bundled-knowledge-v1','runtimeSha':host.GREEN_LOCAL_RETAINED,
                 'runtimeTree':host.GREEN_BUNDLED_RUNTIME_TREE,'files':files}
        self.assertEqual(proof['receiptSha256'],host.canonical_sha(receipt))
        self.assertEqual(proof['gitInventorySha256'],host.canonical_sha(inventory))
        self.assertEqual((proof['files'],proof['verifiedArchiveFiles'],proof['archivesRead']),(143,157,6))
        self.assertEqual(proof['bytes'],sum(len(bodies[row['path']]) for row in selected))
        self.assertEqual(proof['verifiedArchiveBytes'],sum(map(len,bodies.values())))
        self.assertIs(proof['rootFilesystemReadOnly'],False);self.assertIs(proof['filesystemEqualityVerified'],True)
        self.assertEqual([filename for method,filename in calls if method=='GET'],list(host.GREEN_BUNDLED_ARCHIVES))
        self.assertTrue(all(method in ('GET','HEAD') for method,_ in calls))

    def test_knowledge_archives_reject_changed_missing_extra_duplicate_and_link_members(self):
        def changed(archive,member,body):return member,b'x'*len(body)
        def missing(archive,member,body):return None
        def extra(archive,member,body):
            row=tarfile.TarInfo('chunks/variants-9999.json');row.size=2;archive.addfile(row,io.BytesIO(b'{}'));return member,body
        def duplicate(archive,member,body):archive.addfile(member,io.BytesIO(body));return member,body
        def symlink(archive,member,body):member.type=tarfile.SYMTYPE;member.linkname='outside.json';member.size=0;return member,b''
        def hardlink(archive,member,body):member.type=tarfile.LNKTYPE;member.linkname='outside.json';member.size=0;return member,b''
        def traversal(archive,member,body):member.name='chunks/../outside.json';return member,body
        for mutation,reason in [(changed,'green_knowledge_file_hash'),(missing,'green_knowledge_file_set'),
             (extra,'green_knowledge_archive_member'),(duplicate,'green_knowledge_archive_member'),
             (symlink,'green_knowledge_archive_member'),(hardlink,'green_knowledge_archive_member'),(traversal,'green_knowledge_archive_member')]:
            with self.subTest(mutation=mutation.__name__):self.assert_refused(lambda:self.verify_archives(self.archives(mutation)),reason)
        fixture=self.archives();fixture[5][host.GREEN_BUNDLED_ARCHIVES[0]]+=b'nonzero concatenated payload'
        self.assert_refused(lambda:self.verify_archives(fixture),'green_knowledge_archive_trailer')
        fixture=self.archives()
        with patch.object(host,'GREEN_BUNDLED_MAX_BYTES',1024):
            self.assert_refused(lambda:self.verify_archives(fixture),'green_knowledge_archive_bound')

    def test_knowledge_proof_and_docker_path_stat_refuse_unknown_rootfs_or_symlink_ancestors(self):
        self.assertEqual(host.checked_green_bundled_knowledge(self.knowledge),self.knowledge)
        for change in ({'rootFilesystemReadOnly':None},{'files':141},{'verifiedArchiveFiles':143},{'bytes':0},
             {'filesystemEqualityVerified':False},{'gitInventorySha256':'f'*64},{'runtimeSha':'f'*40}):
            self.assert_refused(lambda:host.checked_green_bundled_knowledge({**self.knowledge,**change}),'green_knowledge_proof')
        filename='/app/data/catalog';base={'name':'catalog','size':0,'mode':(1<<31)|0o755,'linkTarget':''}
        for change in ({'mode':1<<27,'linkTarget':'/other'},{'mode':0o755},{'name':'other'},{'mode':True}):
            response=types.SimpleNamespace(getheader=lambda key:base64.b64encode(host.json_bytes({**base,**change})).decode())
            self.assert_refused(lambda:host.green_archive_stat(response,filename,True),'green_knowledge_stat')

    def test_new_mount_keeps_both_existing_market_bindings_and_refuses_stale_or_writable_paths(self):
        mounts=[{'Type':'bind','Source':str(root),'Destination':mount,'RW':False} for root,mount in
            [(host.KOREA_LOCAL_ROOT,host.KOREA_LOCAL_MOUNT),(host.UAE_LOCAL_ROOT,host.UAE_LOCAL_MOUNT)]]
        binds=['/private/encyclopedia:/app/private/encyclopedia:ro']+[row['Source']+':'+row['Destination']+':ro' for row in mounts]
        env={'RETAINED':'unchanged','CATALOG_KOREA_LOCAL_ROOT':host.KOREA_LOCAL_MOUNT,'CATALOG_UAE_LOCAL_ROOT':host.UAE_LOCAL_MOUNT}
        entries=[key+'='+value for key,value in env.items()];before=copy.deepcopy((mounts,binds,env,entries));pointer=(self.green_root/'accepted.json').read_bytes()
        actual_binds,actual_env=host.add_green_local_mount(self.plan,env,mounts,binds,entries)
        self.assertEqual(actual_binds,binds+[str(self.green_root)+':'+host.GREEN_LOCAL_MOUNT+':ro'])
        self.assertEqual(actual_env,entries+['CATALOG_GREEN_LOCAL_ROOT='+host.GREEN_LOCAL_MOUNT]);self.assertEqual(before,(mounts,binds,env,entries))
        for index,market in [(0,'korea'),(1,'uae')]:
            broken=copy.deepcopy(mounts);broken[index]['RW']=True
            self.assert_refused(lambda:host.add_green_local_mount(self.plan,env,broken,binds,entries),'green_'+market+'_mount')
            key='preserved'+('Korea' if market=='korea' else 'Uae')+'Target';bad={**self.plan,key:{**self.plan[key],'manifestSha256':'f'*64}}
            self.assert_refused(lambda:host.add_green_local_mount(bad,env,mounts,binds,entries),'green_'+market+'_target_changed')
        self.assert_refused(lambda:host.add_green_local_mount(self.plan,{**env,'CATALOG_GREEN_LOCAL_ROOT':'other'},mounts,binds,entries),'green_mount_collision')
        self.assertEqual((self.green_root/'accepted.json').read_bytes(),pointer)

    def test_response_headers_must_match_the_green_target(self):
        headers={'x-avtocena-green-generation':self.target['generationId'],'x-avtocena-green-manifest':self.target['manifestSha256']}
        response=types.SimpleNamespace(status=200,read=lambda maximum:b'{"ok":true}',getheader=lambda key:headers.get(key))
        connection=types.SimpleNamespace(request=lambda *a,**k:None,getresponse=lambda:response,close=lambda:None)
        with patch.object(host.http.client,'HTTPConnection',return_value=connection):
            self.assertEqual(host.response_json(3010,'/api/catalog/green',green_target=self.target),{'ok':True})
            headers['x-avtocena-green-generation']='gen_green_999_1'
            self.assert_refused(lambda:host.response_json(3010,'/api/catalog/green',green_target=self.target),'green_response_generation')

    def test_candidate_functional_check_accepts_unknown_values_and_genuine_empty_but_no_total_mismatch(self):
        for count in [2,0]:
            if count==0:self.target,self.manifest=self.install(0);self.plan['greenTarget']=self.target
            obj=self.instance();calls=[]
            value={'ok':True,'generationId':self.target['generationId'],'preparedGreen':self.target,'total':self.manifest['rows'],
                'items':[] if count==0 else [{'id':'green-1','sourceOfferId':'1','sourceId':'akebono_green_japan_open','market':'japan',
                    'offerType':'fixed','year':None,'preparedGreenSelection':{'version':1,'generationId':self.target['generationId'],'city':'Красноярск'}}]}
            def reply(port,route,**kwargs):
                calls.append((route,kwargs));return copy.deepcopy(value) if route.startswith('/api/catalog/green?') else {'ok':True,'total':0,'items':[]}
            with patch.object(host,'response_json',side_effect=reply):
                report=obj.functional();self.assertTrue(report['functionalPassed']);self.assertEqual(report['green']['emptyComplete'],count==0)
                self.assertEqual(calls[-1][1],{'green_target':self.target});self.assertEqual(len(calls),9)
                value['total']+=1;self.assert_refused(obj.functional,'green_candidate_search')

    def test_live_report_empty_detail_semantics_request_fence_and_manifest_count_are_enforced(self):
        report=self.live();oracle=report['oracleSha256'];self.assertTrue(host.green_live_passed(report,self.plan,oracle,rows=1))
        for key in ('readOnlyBrowserFence','backNavigationPassed','identityPassed','sameCityDetailPassed'):
            self.assertFalse(host.green_live_passed({**report,key:False},self.plan,oracle,rows=1),key)
        for key in ('productionMutations','directSupplierApiRequests','unexpectedRequests'):
            self.assertFalse(host.green_live_passed({**report,key:1},self.plan,oracle,rows=1),key)
        for changed in ({'apiRequests':33},{'elapsedMs':240001},{'checkedAt':'invalid'},{'speedPassed':True},{'timingPolicy':host.UAE_LOCAL_TIMING_POLICY}):
            self.assertFalse(host.green_live_passed({**report,**changed},self.plan,oracle,rows=1))
        empty=self.live(True);self.assertTrue(host.green_live_passed(empty,self.plan,oracle,rows=0))
        self.assertFalse(host.green_live_passed(empty,self.plan,oracle,rows=1))
        self.assertFalse(host.green_live_passed({**empty,'sameCityDetailPassed':True},self.plan,oracle,rows=0))
        self.assertFalse(host.green_live_passed({**empty,'detailCase':'priced'},self.plan,oracle,rows=0))

    def test_browser_evidence_binds_both_retained_markets_and_exact_report_bytes(self):
        obj=self.instance();params,details=self.envelope(obj);result=obj.browser_evidence(params)
        self.assertTrue(result['saved']);self.assertEqual(result['speedReportSha256'],host.sha(base64.b64decode(params['speedBase64'])))
        self.assertEqual((obj.directory/'BROWSER_SPEED.json').read_bytes(),base64.b64decode(params['speedBase64']))
        for key in ('retainedKoreaPointerPassed','retainedUaePointerPassed'):
            bad={**details,key:False};changed={**params,'detailsBase64':base64.b64encode(host.json_bytes(bad)).decode()}
            self.assert_refused(lambda:obj.browser_evidence(changed),'green_browser_binding')
        bad={**details,'greenReport':'not the verified report'};changed={**params,'detailsBase64':base64.b64encode(host.json_bytes(bad)).decode()}
        self.assert_refused(lambda:obj.browser_evidence(changed),'green_browser_binding')
        params,_=self.envelope(obj,self.live(True));self.assert_refused(lambda:obj.browser_evidence(params),'browser_evidence_binding')

    def test_genuine_empty_browser_evidence_records_no_fictitious_detail_success(self):
        self.target,self.manifest=self.install(0);self.plan['greenTarget']=self.target
        obj=self.instance();params,_=self.envelope(obj,self.live(True));self.assertTrue(obj.browser_evidence(params)['saved'])
        saved=json.loads((obj.directory/'BROWSER_SPEED.json').read_bytes())
        self.assertTrue(saved['emptyComplete']);self.assertIsNone(saved['sameCityDetailPassed'])
        self.assertEqual(saved['detailCase'],'not_applicable_complete_empty')


if __name__=='__main__': unittest.main()
