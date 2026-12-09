"""Synthetic guard tests; these reports are not production acceptance evidence."""
import copy
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

REPOSITORY=Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location('model_search_release_host',REPOSITORY/'scripts/catalog-next/release-host.py')
host=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(host)


class ModelSearchReleaseHost(unittest.TestCase):
    def setUp(self):
        self.runtime='a'*40
        before={row['path']:row['beforeSha256'] for row in host.EUROPE_MODEL_SEARCH_PROJECTED_PRICING_FILES}
        before['apps/web/components/catalog/VehicleModelSearch.tsx']='b'*64
        self.rows=[{'path':name,'beforeMode':'100644','beforeSha256':before[name],'afterMode':'100644','afterSha256':'c'*64}
                   for name in sorted(before)]
        self.projected=[{**row,'afterSha256':'c'*64} for row in host.EUROPE_MODEL_SEARCH_PROJECTED_PRICING_FILES]
        self.exact={'version':1,'kind':'europe-model-search-source-v1','retainedRuntime':host.EUROPE_MODEL_SEARCH_RETAINED,
                    'runtimeSha':self.runtime,'runtimeTree':'d'*40,'runtimeDiffSha256':'e'*64,
                    'manifestSha256':host.sha(json.dumps(self.rows,separators=(',',':')).encode()),'files':len(self.rows)}
        paths={row['path'] for row in self.rows}
        self.patch=patch.multiple(host,EUROPE_MODEL_SEARCH_RUNTIME=self.runtime,EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF=self.exact,
            EUROPE_MODEL_SEARCH_REVIEWED_FILES=self.rows,EUROPE_MODEL_SEARCH_CODE_FILES=paths,
            EUROPE_MODEL_SEARCH_PROJECTED_PRICING_FILES=self.projected,EUROPE_MODEL_SEARCH_RETAINED_IMAGE='sha256:'+'9'*64,
            EUROPE_MODEL_SEARCH_ALLOWED_PATHS=tuple(sorted(paths)),EUROPE_MODEL_SEARCH_PRICING_DIFF='f'*64,
            EUROPE_MODEL_SEARCH_PRICING_FILES=sorted(set(host.JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_FILES)|paths))
        self.patch.start();self.addCleanup(self.patch.stop)
        self.plan={key:self.exact[key] for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime')}
        self.plan.update(codeScope=host.EUROPE_LOCAL_CODE_SCOPE,acceptancePolicy=host.EUROPE_LOCAL_TIMING_POLICY,runtimeFiles=sorted(paths))

    def test_exact_candidate_identity_and_source_rows_cannot_borrow_history(self):
        self.assertTrue(host.europe_model_search_binding_ready());self.assertTrue(host.europe_local_plan(self.plan))
        self.assertTrue(host.europe_local_source_passed(self.exact,self.plan))
        for delta in ({'runtimeSha':host.JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF['runtimeSha']},
                      {'retainedRuntime':host.EUROPE_LOCAL_RETAINED},{'runtimeTree':'1'*40},
                      {'runtimeFiles':[]},{'runtimeFiles':self.plan['runtimeFiles']*2},
                      {'acceptancePolicy':'japan-functional-observed-timing-v1'},{'countAcceptance':None}):
            with self.subTest(delta=delta):self.assertFalse(host.europe_local_plan({**self.plan,**delta}))
        for delta in ({'extra':True},{'files':1},{'manifestSha256':'0'*64}):
            self.assertFalse(host.europe_local_source_passed({**self.exact,**delta},self.plan))
        self.assertFalse(host.europe_local_source_passed(host.EUROPE_LOCAL_EXACT_SOURCE_PROOF,self.plan))

    def test_binding_rejects_zero_authority_extra_files_modes_and_pricing_overlap(self):
        for key,value in [('runtimeSha','0'*40),('runtimeTree','0'*40),('runtimeDiffSha256','0'*64),('files',True)]:
            with patch.dict(self.exact,{key:value}):self.assertFalse(host.europe_model_search_binding_ready())
        with patch.object(host,'EUROPE_MODEL_SEARCH_ALLOWED_PATHS',tuple(self.plan['runtimeFiles'])+('arbitrary.ts',)):
            self.assertFalse(host.europe_model_search_binding_ready())
        for delta in ({'afterMode':'100755'},{'beforeSha256':'c'*64},{'path':'../escape'},{'extra':True}):
            with patch.dict(self.rows[0],delta):self.assertFalse(host.europe_model_search_binding_ready())
        with patch.dict(host.EUROPE_MODEL_SEARCH_PRICING_ORIGINALS,{self.rows[0]['path']:'b'*64}):
            self.assertFalse(host.europe_model_search_binding_ready())
        with patch.object(host,'EUROPE_MODEL_SEARCH_PRICING_FILES',host.EUROPE_MODEL_SEARCH_PRICING_FILES[1:]):
            self.assertFalse(host.europe_model_search_binding_ready())

    def test_receipt_requires_the_exact_retained_575_image_and_successor(self):
        value={'release':self.runtime,'transition':'code-update','codeScope':host.EUROPE_LOCAL_CODE_SCOPE,
               'acceptancePolicy':host.EUROPE_LOCAL_TIMING_POLICY,'retainedRuntimeSha':host.EUROPE_MODEL_SEARCH_RETAINED,
               'retainedImageId':host.EUROPE_MODEL_SEARCH_RETAINED_IMAGE}
        self.assertTrue(host.europe_model_search_receipt(value))
        for delta in ({'release':host.EUROPE_LOCAL_EXACT_SOURCE_PROOF['runtimeSha']},{'retainedRuntimeSha':host.EUROPE_LOCAL_RETAINED},
                      {'retainedImageId':host.EUROPE_LOCAL_RETAINED_IMAGE},{'transition':'generation-update'}, {'countAcceptance':None}):
            self.assertFalse(host.europe_model_search_receipt({**value,**delta}))
        with patch.object(host,'EUROPE_MODEL_SEARCH_RETAINED_IMAGE',None):self.assertFalse(host.europe_model_search_receipt(value))

    def pricing(self):
        flags={key:True for key in ('formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged',
            'greenPricingUnchanged','georgiaPricingUnchanged','encyclopediaBytesPreserved')}
        shared=next(row for row in host.EUROPE_LOCAL_REVIEWED_FILES if row['path']=='apps/web/lib/catalog/live-business-pricing.ts')
        previous={'version':1,'kind':'europe-local-pricing-projection-v1','runtimeSha':host.JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED,
            'retainedRuntime':host.EUROPE_LOCAL_RETAINED,'reviewedManifestSha256':host.EUROPE_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'],
            'sharedPricingOriginalSha256':shared['beforeSha256'],**flags}
        inherited={'version':1,'kind':'japan-drive-page-fill-europe-pricing-projection-v1','runtimeSha':host.EUROPE_MODEL_SEARCH_RETAINED,
            'retainedRuntime':host.JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED,'reviewedManifestSha256':host.JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF['manifestSha256'],
            'originalPricingFiles':copy.deepcopy(host.JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_ORIGINALS),'europeProjection':previous,
            'preservedEuropeManifestSha256':host.EUROPE_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'],
            'acceptedPricingPathsUnchanged':True,'europePricingUnchanged':True,**flags}
        return {'version':1,'kind':'china-serving-pricing-compatibility-v1','runtimeSha':self.runtime,'runtimeTree':self.plan['runtimeTree'],
            'pricingToServingDiffSha256':host.EUROPE_MODEL_SEARCH_PRICING_DIFF,'pricingToServingFiles':host.EUROPE_MODEL_SEARCH_PRICING_FILES,
            'pricingRuntimeSha':host.EUROPE_LOCAL_PRICING_RUNTIME,'pricingRuntimeTree':host.EUROPE_LOCAL_PRICING_TREE,
            'retainedPricingToServingDiffSha256':host.JAPAN_DRIVE_PAGE_FILL_EUROPE_PRICING_DIFF,
            'protectedPricingPathsUnchanged':False,'otherProtectedPricingPathsUnchanged':True,
            'europeLocalPricingProjection':{'version':1,'kind':'europe-model-search-pricing-projection-v1','runtimeSha':self.runtime,
                'retainedRuntime':host.EUROPE_MODEL_SEARCH_RETAINED,'reviewedManifestSha256':self.exact['manifestSha256'],
                'retainedSourceManifestSha256':host.JAPAN_DRIVE_PAGE_FILL_EUROPE_EXACT_SOURCE_PROOF['manifestSha256'],
                'originalPricingFiles':copy.deepcopy(host.EUROPE_MODEL_SEARCH_PRICING_ORIGINALS),'retainedPricingProjection':inherited,
                'acceptedPricingProjectionPreserved':True,'projectedPricingFiles':copy.deepcopy(self.projected),'europePricingUnchanged':True,**flags}}

    def test_pricing_requires_candidate_path_digest_and_the_intact_retained_projection(self):
        value=self.pricing();self.assertTrue(host.europe_local_pricing_passed(value,self.plan))
        for delta in ({'version':True},{'kind':'other'},{'pricingToServingDiffSha256':host.EUROPE_LOCAL_CANDIDATE_PRICING_DIFF},
                      {'pricingToServingFiles':[]},{'retainedPricingToServingDiffSha256':'0'*64},{'sharedPricingExportOnly':True}):
            self.assertFalse(host.europe_local_pricing_passed({**value,**delta},self.plan))
        for field in ('acceptedPricingProjectionPreserved','europePricingUnchanged','formulasUnchanged','chinaPricingUnchanged',
                      'koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','georgiaPricingUnchanged','encyclopediaBytesPreserved'):
            changed=copy.deepcopy(value);changed['europeLocalPricingProjection'][field]=False
            self.assertFalse(host.europe_local_pricing_passed(changed,self.plan),field)
        changed=copy.deepcopy(value);changed['europeLocalPricingProjection']['retainedPricingProjection']['runtimeSha']='0'*40
        self.assertFalse(host.europe_local_pricing_passed(changed,self.plan))
        changed=copy.deepcopy(value);changed['europeLocalPricingProjection']['originalPricingFiles'].popitem()
        self.assertFalse(host.europe_local_pricing_passed(changed,self.plan))
        changed=copy.deepcopy(value);changed['europeLocalPricingProjection']['projectedPricingFiles'].pop()
        self.assertFalse(host.europe_local_pricing_passed(changed,self.plan))
        changed=copy.deepcopy(value);projected=changed['europeLocalPricingProjection']['projectedPricingFiles']
        projected[:]=[row for row in projected if row['path']!='apps/web/lib/catalog/editorial.ts']
        self.assertFalse(host.europe_local_pricing_passed(changed,self.plan))
        changed=copy.deepcopy(value)
        editorial=next(row for row in changed['europeLocalPricingProjection']['projectedPricingFiles'] if row['path']=='apps/web/lib/catalog/editorial.ts')
        editorial['beforeSha256']='0'*64
        self.assertFalse(host.europe_local_pricing_passed(changed,self.plan))
        changed=copy.deepcopy(value);changed['europeLocalPricingProjection']['acceptedPricingPathsUnchanged']=True
        self.assertFalse(host.europe_local_pricing_passed(changed,self.plan))

    def test_successor_reuses_the_five_existing_readonly_mounts(self):
        inputs=[{},[],[],[]]
        for market in ('KOREA','UAE','GREEN','GEORGIA','EUROPE'):
            source=str(getattr(host,market+'_LOCAL_ROOT'));destination=getattr(host,market+'_LOCAL_MOUNT');key='CATALOG_'+market+'_LOCAL_ROOT'
            inputs[0][key]=destination;inputs[1].append({'Type':'bind','Source':source,'Destination':destination,'RW':False})
            inputs[2].append(source+':'+destination+':ro');inputs[3].append(key+'='+destination)
        plan={**self.plan,'mode':'code-update'};before=copy.deepcopy(inputs)
        with patch.object(host,'assert_europe_preserved_targets') as check:
            binds,env=host.add_europe_local_mount(plan,*inputs)
            check.assert_called_once_with(plan,verify_files=True)
        self.assertEqual(inputs,before);self.assertEqual(binds,inputs[2]);self.assertEqual(env,inputs[3]);self.assertIsNot(binds,inputs[2])
        for mutate in (lambda a:a[0].pop('CATALOG_EUROPE_LOCAL_ROOT'),lambda a:a[1][-1].update(RW=True),
                       lambda a:a[2].append(a[2][-1]),lambda a:a[3].append(a[3][-1])):
            changed=copy.deepcopy(inputs);mutate(changed)
            with patch.object(host,'assert_europe_preserved_targets'),self.assertRaises(host.ReleaseError):host.add_europe_local_mount(plan,*changed)

    def test_all_four_inherited_japan_suites_remain_mandatory_for_the_new_source(self):
        # Rebound archived fixture metadata is synthetic validator input only.
        fixture=json.loads((REPOSITORY/'tests/fixtures/japan-drive-page-fill-europe-native-ci.json').read_text())['fixtures']['japan']
        def rebound(value):
            if isinstance(value,list):return [rebound(row) for row in value]
            if isinstance(value,dict):return {key:self.runtime if key=='runtimeSha' else self.plan['runtimeTree'] if key=='runtimeTree'
                else self.exact['manifestSha256'] if key=='reviewedManifestSha256' else rebound(item) for key,item in value.items()}
            return value
        value=rebound(fixture);self.assertTrue(host.japan_drive_page_fill_europe_fixture_passed(value,self.plan))
        for key in ('japanSharedLinksFixtures','japanDriveFixtures','japanDriveCountFixtures','japanDrivePageFillFixtures'):
            changed=copy.deepcopy(value);changed.pop(key);self.assertFalse(host.japan_drive_page_fill_europe_fixture_passed(changed,self.plan),key)
            changed=copy.deepcopy(value);changed[key]['runtimeSha']=host.EUROPE_MODEL_SEARCH_RETAINED
            self.assertFalse(host.japan_drive_page_fill_europe_fixture_passed(changed,self.plan),key)
        changed=copy.deepcopy(value);changed['japanDrivePageFillFixtures']['pagination']['report']['checks']['knownBeforeUnknown']=False
        self.assertFalse(host.japan_drive_page_fill_europe_fixture_passed(changed,self.plan))

    def test_both_inherited_japan_live_reports_keep_page_fill_count_and_oracle_guards(self):
        code="""import {sharedLive,driveLive,binding} from './tests/helpers/japan-drive-page-fill-europe-fixture.mjs';
console.log(JSON.stringify({shared:sharedLive(),drive:driveLive(),binding}));"""
        result=subprocess.run(['node','--input-type=module','-e',code],cwd=REPOSITORY,text=True,capture_output=True,timeout=20)
        self.assertEqual(result.returncode,0,result.stderr);reports=json.loads(result.stdout)
        plan={**self.plan,'nonce':reports['binding']['nonce'],'generationManifestSha256':reports['binding']['generationManifestSha256']}
        oracle=reports['binding']['oracleSha256'];reports['shared']['release']=self.runtime;reports['drive']['release']=self.runtime
        def evidence(values):
            import base64
            out={}
            for field,key in [('japanSharedLinks','shared'),('japanDrive','drive')]:
                raw=json.dumps(values[key],ensure_ascii=False,separators=(',',':')).encode()
                out.update({field+'Required':True,field+'Report':base64.b64encode(raw).decode(),field+'ReportSha256':host.sha(raw)})
            return out
        value=evidence(reports);self.assertTrue(host.japan_drive_page_fill_europe_live_evidence_passed(value,plan,oracle))
        for field in ('japanSharedLinks','japanDrive'):
            for suffix in ('Required','Report','ReportSha256'):
                changed=copy.deepcopy(value);changed.pop(field+suffix)
                self.assertFalse(host.japan_drive_page_fill_europe_live_evidence_passed(changed,plan,oracle))
        for change in (lambda v:v['shared'].update(release=host.EUROPE_MODEL_SEARCH_RETAINED),
                       lambda v:v['drive']['queries'][0].update(sourcePageSize=47),
                       lambda v:v['drive']['queries'][0].update(total=24),
                       lambda v:v['drive']['continuation'].update(retainedPrefix=False),
                       lambda v:v['drive'].update(ownerScenarioPassed=False)):
            changed=copy.deepcopy(reports);change(changed)
            self.assertFalse(host.japan_drive_page_fill_europe_live_evidence_passed(evidence(changed),plan,oracle))
        self.assertFalse(host.japan_drive_page_fill_europe_live_evidence_passed(value,plan,'0'*64))


class ModelSearchLiveCases(unittest.TestCase):
    def good(self):
        return {'modelSearchRequired':True,'modelSearchPassed':True,'modelSearchCases':[
            {'query':query,'total':total,'matchedRows':min(24,total),'identitySha256':digest*64}
            for query,total,digest in [('Yaris Cross',12,'a'),('ярис кросс',12,'a'),('Cross',286,'b'),('кросс',286,'b'),('Yaris',48,'c'),('ярис',48,'c')]]}

    def recommendations(self):
        return {'recommendationsRequired':True,'recommendationsPassed':True,
            'recommendationCounts':{'sameModel':4,'marketRows':4,'crossMarketGroups':2,'crossMarketRows':7,'marketTotal':107121,'partial':False}}

    def test_exact_cyrillic_latin_pairs_and_broad_family(self):
        self.assertTrue(host.europe_model_search_live_passed(self.good()))
        for field in ('modelSearchRequired','modelSearchPassed','modelSearchCases'):
            value=self.good();value.pop(field);self.assertFalse(host.europe_model_search_live_passed(value))
        value=self.good();value['modelSearchCases'].reverse();self.assertFalse(host.europe_model_search_live_passed(value))
        for index in range(6):
            for delta in ({'total':0},{'total':True},{'total':1.5},{'total':9007199254740992},
                          {'matchedRows':True},{'matchedRows':25},{'identitySha256':'bad'},{'extra':True},{'query':'other'}):
                value=self.good();value['modelSearchCases'][index].update(delta)
                self.assertFalse(host.europe_model_search_live_passed(value),(index,delta))
        for key,replacement in [('total',13),('identitySha256','f'*64)]:
            for index in (1,3,5):
                value=self.good();value['modelSearchCases'][index][key]=replacement
                self.assertFalse(host.europe_model_search_live_passed(value))
        value=self.good()
        for row in value['modelSearchCases'][2:4]:row.update(total=12,matchedRows=12)
        self.assertFalse(host.europe_model_search_live_passed(value))
        value=self.good()
        for row in value['modelSearchCases'][4:]:row.update(total=11,matchedRows=11)
        self.assertFalse(host.europe_model_search_live_passed(value))

    def test_recommendations_require_own_rows_but_allow_zero_observed_neighbor_groups(self):
        self.assertTrue(host.europe_recommendations_live_passed(self.recommendations()))
        empty=self.recommendations();empty['recommendationCounts'].update(crossMarketGroups=0,crossMarketRows=0,partial=True)
        self.assertTrue(host.europe_recommendations_live_passed(empty))
        for field in ('recommendationsRequired','recommendationsPassed','recommendationCounts'):
            value=self.recommendations();value.pop(field);self.assertFalse(host.europe_recommendations_live_passed(value))
        for delta in ({'sameModel':0},{'sameModel':True},{'marketRows':5},{'marketRows':1.5},{'crossMarketGroups':-1},
            {'crossMarketGroups':5},{'crossMarketGroups':True},{'crossMarketRows':1},{'crossMarketRows':9},
            {'crossMarketRows':True},{'marketTotal':8},{'marketTotal':9007199254740992},{'partial':0},{'extra':True}):
            value=self.recommendations();value['recommendationCounts'].update(delta)
            self.assertFalse(host.europe_recommendations_live_passed(value),delta)

    def test_extra_cases_are_required_only_for_the_exact_successor(self):
        target={'generationId':'gen_europe_123_1','manifestSha256':'1'*64}
        preserved={'preserved'+label+'Target':{'generationId':'gen_'+market+'_456_1','manifestSha256':'2'*64}
                   for label,market in [('Korea','korea'),('Uae','uae'),('Green','green'),('Georgia','georgia')]}
        plan={'runtimeSha':'a'*40,'nonce':'b'*32,'generationManifestSha256':'c'*64,'europeTarget':target,**preserved}
        report={'version':1,'kind':'europe-local-browser-v1','codeScope':host.EUROPE_LOCAL_CODE_SCOPE,
            'timingPolicy':host.EUROPE_LOCAL_TIMING_POLICY,'speedGateRequired':False,'speedPassed':None,'timingObserved':True,
            'passed':True,'release':plan['runtimeSha'],'nonce':plan['nonce'],'generationManifestSha256':plan['generationManifestSha256'],
            'oracleSha256':'d'*64,'europeTarget':target,**preserved,'allPhotosPassed':True,'galleryImageCount':40,'galleryViewports':[390,1440],
            'productionMutations':0,'directSupplierApiRequests':0,'unexpectedRequests':0,'apiRequests':10,'siteRequests':100,'elapsedMs':22000,
            **{k:True for k in ('catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed','identityPassed','readOnlyBrowserFence','generationPinnedPassed')}}
        with patch.object(host,'EUROPE_MODEL_SEARCH_RUNTIME',plan['runtimeSha']):
            self.assertFalse(host.europe_live_passed(report,plan,'d'*64))
            self.assertFalse(host.europe_live_passed({**report,**self.good()},plan,'d'*64))
            self.assertTrue(host.europe_live_passed({**report,**self.good(),**self.recommendations()},plan,'d'*64))
            old={**plan,'runtimeSha':host.EUROPE_MODEL_SEARCH_RETAINED}
            self.assertTrue(host.europe_live_passed({**report,'release':old['runtimeSha']},old,'d'*64))

    def test_js_and_python_live_helpers_agree_on_typed_positive_and_negative_aggregates(self):
        models=[self.good(),None,{},True]
        for index in range(6):
            for delta in ({'total':True},{'total':0},{'total':9007199254740992},{'matchedRows':25},
                          {'query':'other'},{'identitySha256':'0'},{'extra':True}):
                value=self.good();value['modelSearchCases'][index].update(delta);models.append(value)
        for key in ('modelSearchRequired','modelSearchPassed','modelSearchCases'):
            value=self.good();value.pop(key);models.append(value)
        recommendations=[self.recommendations(),None,{},True]
        for delta in ({'sameModel':True},{'sameModel':0},{'marketRows':5},{'crossMarketGroups':True},
                      {'crossMarketGroups':5},{'crossMarketRows':1},{'crossMarketRows':9},{'marketTotal':8},
                      {'marketTotal':9007199254740992},{'partial':0},{'extra':True},
                      {'crossMarketGroups':0,'crossMarketRows':0,'partial':True}):
            value=self.recommendations();value['recommendationCounts'].update(delta);recommendations.append(value)
        code="""import fs from 'node:fs';import {europeModelSearchLiveProofPassed as model,europeRecommendationsLiveProofPassed as recommendations}
from './scripts/catalog-next/europe-local-code-browser.mjs';const v=JSON.parse(fs.readFileSync(0,'utf8'));
console.log(JSON.stringify({models:v.models.map(model),recommendations:v.recommendations.map(recommendations)}));"""
        result=subprocess.run(['node','--input-type=module','-e',code],cwd=REPOSITORY,text=True,
            input=json.dumps({'models':models,'recommendations':recommendations}),capture_output=True,timeout=20)
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertEqual(json.loads(result.stdout),{'models':[bool(host.europe_model_search_live_passed(v)) for v in models],
            'recommendations':[bool(host.europe_recommendations_live_passed(v)) for v in recommendations]})


class ModelSearchHostContinuity(unittest.TestCase):
    def test_five_observers_require_the_exact_full_chain_and_reject_sibling_substitution_before_io(self):
        for market in ('korea','uae','green','georgia','europe'):
            with self.subTest(market=market):
                filename=market+'-data-host.py' if market in ('korea','uae','europe') else 'parser-market-data-host.py'
                spec=importlib.util.spec_from_file_location('search_'+market,REPOSITORY/'scripts/catalog-next'/filename)
                module=importlib.util.module_from_spec(spec)
                with patch.object(sys,'argv',[filename,market] if market in ('green','georgia') else [filename]):spec.loader.exec_module(module)
                if market in ('korea','uae'):
                    prefix=list(getattr(module,market.upper()+'_REVIEWED_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN'));key=market.upper()+'_REVIEWED_MODEL_SEARCH_SERVING_CHAIN'
                elif market in ('green','georgia'):
                    prefix=list(getattr(module,market.upper()+'_JAPAN_DRIVE_PAGE_FILL_EUROPE_SERVING_CHAIN'));key=market.upper()+'_MODEL_SEARCH_SERVING_CHAIN'
                else:prefix=[host.JAPAN_DRIVE_PAGE_FILL_EUROPE_RETAINED,host.EUROPE_MODEL_SEARCH_RETAINED];key=None
                runtime='a'*40;choices=prefix+[runtime]
                updates={'EUROPE_MODEL_SEARCH_RUNTIME':runtime}
                if key:updates[key]=tuple(choices)
                with tempfile.TemporaryDirectory(prefix='search-observer-') as temporary,patch.object(module,'ROOT',Path(temporary)/'absent'),patch.multiple(module,**updates):
                    for release in choices:
                        state={'release':release,'port':3004,'container':'c'*64}
                        with patch.object(module,'running_runtime',return_value=state):
                            self.assertEqual(module.Session().observe({'runtimeShas':choices})['runtimeSha'],release)
                    bad=[choices[::-1],choices+[runtime],prefix+['f'*40],prefix+['5750359b0f5b04584f96d239fce4158cd2a4a863',runtime],
                         *[choices[:i]+choices[i+1:] for i in range(len(prefix))]]
                    with patch.object(module,'running_runtime',side_effect=AssertionError('invalid chain reached host IO')):
                        for value in bad:
                            with self.assertRaisesRegex(RuntimeError,'observe_input'):module.Session().observe({'runtimeShas':value})
                    with patch.object(module,'EUROPE_MODEL_SEARCH_RUNTIME','0'*40),patch.object(module,'running_runtime',side_effect=AssertionError('zero binding reached IO')):
                        with self.assertRaisesRegex(RuntimeError,'observe_input'):module.Session().observe({'runtimeShas':choices})


class ModelSearchFrozenParity(unittest.TestCase):
    def test_js_and_python_exact_constants_remain_equal_even_before_freeze(self):
        code="""import * as s from './scripts/catalog-next/europe-model-search-code-scope.mjs';console.log(JSON.stringify({
exact:s.EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF,retained:s.EUROPE_MODEL_SEARCH_RETAINED_RUNTIME,image:s.EUROPE_MODEL_SEARCH_RETAINED_IMAGE,
allowed:s.EUROPE_MODEL_SEARCH_ALLOWED_PATHS,rows:s.EUROPE_MODEL_SEARCH_REVIEWED_FILES,originals:s.EUROPE_MODEL_SEARCH_PRICING_ORIGINALS,
pricingFiles:s.EUROPE_MODEL_SEARCH_PRICING_FILES,pricingDiff:s.EUROPE_MODEL_SEARCH_PRICING_DIFF,
projected:s.europeModelSearchPricingProjectionRecords(s.EUROPE_MODEL_SEARCH_REVIEWED_FILES),ready:s.europeModelSearchBindingReady()}));"""
        result=subprocess.run(['node','--input-type=module','-e',code],cwd=REPOSITORY,text=True,capture_output=True,timeout=20)
        self.assertEqual(result.returncode,0,result.stderr);value=json.loads(result.stdout)
        self.assertEqual(value,{'exact':host.EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF,'retained':host.EUROPE_MODEL_SEARCH_RETAINED,
            'image':host.EUROPE_MODEL_SEARCH_RETAINED_IMAGE,'allowed':list(host.EUROPE_MODEL_SEARCH_ALLOWED_PATHS),
            'rows':host.EUROPE_MODEL_SEARCH_REVIEWED_FILES,'originals':host.EUROPE_MODEL_SEARCH_PRICING_ORIGINALS,
            'pricingFiles':host.EUROPE_MODEL_SEARCH_PRICING_FILES,'pricingDiff':host.EUROPE_MODEL_SEARCH_PRICING_DIFF,
            'projected':host.EUROPE_MODEL_SEARCH_PROJECTED_PRICING_FILES,
            'ready':host.europe_model_search_binding_ready()})


if __name__=='__main__':unittest.main()
