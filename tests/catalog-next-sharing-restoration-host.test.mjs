import {japanDetailFilterStabilityPlan,japanDetailFilterStabilityFixtureProof} from './helpers/japan-detail-filter-stability-fixture.mjs';
import {japanDetailFilterStabilityStateFixture,japanDetailFilterStabilityEvidence} from './helpers/japan-detail-filter-stability-state-fixture.mjs';
import {JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/japan-detail-filter-stability-code-scope.mjs';
import {catalogFilterControlsUiPlan,catalogFilterControlsUiFixtureProof} from './helpers/catalog-filter-controls-ui-fixture.mjs';
import {catalogFilterControlsUiStateFixture,catalogFilterControlsUiEvidence} from './helpers/catalog-filter-controls-ui-state-fixture.mjs';
import {CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/catalog-filter-controls-ui-code-scope.mjs';
import {japanChassisPublicDtoStateFixture} from './helpers/japan-chassis-public-dto-state-fixture.mjs';
import {JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/japan-chassis-public-dto-code-scope.mjs';
import {japanChassisPublicDtoPlan,japanChassisPublicDtoFixtureProof} from './helpers/japan-chassis-public-dto-fixture.mjs';
import {JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/japan-chassis-fixture-compatibility-code-scope.mjs';
import {japanChassisFixtureCompatibilityPlan,japanChassisFixtureCompatibilityFixtureProof}
  from './helpers/japan-chassis-fixture-compatibility-fixture.mjs';
import {JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/japan-chassis-source-recovery-code-scope.mjs';
import {japanChassisSourceRecoveryPlan,japanChassisSourceRecoveryFixtureProof}
  from './helpers/japan-chassis-source-recovery-fixture.mjs';
import * as successorNational from '../scripts/catalog-next/japan-national-successor-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {sharingRestorationStateFixture} from './helpers/sharing-restoration-state-fixture.mjs';
import {miniRelatedCountLiveReport} from './helpers/japan-mini-related-count-live-fixture.mjs';
import {sharingRestorationPlan, sharingRestorationFixtureProof} from './helpers/sharing-restoration-browser-fixture.mjs';
import {japanCountAcceptance, JAPAN_OBSERVED_TIMING_POLICY} from '../scripts/catalog-next/japan-stability-code-scope.mjs';
import {SELECTION_ENTRY_EXACT_SOURCE_PROOF, SELECTION_USABILITY_EXACT_SOURCE_PROOF}
  from '../scripts/catalog-next/selection-usability-code-scope.mjs';
import {selectionEntryPlan, selectionEntryFixtureProof, selectionUsabilityPlan, selectionUsabilityFixtureProof,
  selectionUsabilityLiveReport} from './helpers/selection-entry-fixture.mjs';
import {JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/japan-chassis-reliability-code-scope.mjs';
import {japanChassisReliabilityPlan,japanChassisReliabilityFixtureProof,japanChassisReliabilityLiveReport}
  from './helpers/japan-chassis-reliability-fixture.mjs';
const hostFile=fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url));
function run(source,input){
  const result=spawnSync('python3',['-I','-B','-c',source,hostFile],{input:JSON.stringify(input),encoding:'utf8',timeout:20000});
  assert.equal(result.status,0,result.stderr);return JSON.parse(result.stdout);
}

// Evaluate only the real init-plan construction, then its actual JSON boundary.
// No host, preparation or publication capability is invoked. Copying a serving
// plan here masked release87's missing-runtimeFiles transport mismatch.
function serializedInitPlan(servingPlan,report){
  const source=readFileSync(new URL('../scripts/catalog-next/daily-release.mjs',import.meta.url),'utf8');
  const start=source.indexOf("const plan = {version: 1, market: 'china', mode,");
  const end=source.indexOf('\n      await guard(); session ??=',start);
  assert(start>=0&&end>start,'actual init-plan constructor must be located');
  const candidate={runtimeSha:servingPlan.runtimeSha,pricingRuntimeSha:'64c6338e0db23c8999096bceefbf113c0136fe15',
    generationId:'gen_china_101_1',generationManifestSha256:report.generationManifestSha256,
    receiptSha256:'1'.repeat(64),sourceDescriptorSha256:'2'.repeat(64),imageId:'sha256:'+'3'.repeat(64)};
  const context={mode:'code-update',prior:{current:{runtimeSha:servingPlan.retainedRuntime}},candidate,servingPlan,
    controllerSha:'4'.repeat(40),CALCULATION:'5'.repeat(64),nonce:report.nonce,
    previous:{etag:'"synthetic-previous"',sha256:'6'.repeat(64)},
    codePreflight:{generationFiles:[],previousPlanSha256:'7'.repeat(64),previousOracleSha256:report.oracleSha256},
    packed:[],codeUpdate:true,codeImageStorageProof:{},japanCountAcceptance,
    successor:servingPlan.runtimeSha===successorNational.JAPAN_NATIONAL_RUNTIME,
    observedJapanTiming:true,JAPAN_OBSERVED_TIMING_POLICY,korea:false,uae:false,europe:false,green:false,georgia:false,
    observedTiming:true,timingPolicy:JAPAN_OBSERVED_TIMING_POLICY};
  const plan=JSON.parse(runInNewContext(source.slice(start,end)+'\nJSON.stringify(plan);',context,{timeout:1000}));
  assert.equal(Object.hasOwn(plan,'runtimeFiles'),false,'init transports identity; file admission uses the separate image receipt');
  assert.equal(Object.hasOwn(servingPlan,'runtimeFiles'),true);
  return plan;
}

const hostHarness=String.raw`
import base64,contextlib,copy,importlib.util,json,pathlib,stat,sys,tempfile
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin)
def forbidden(*a,**k):raise AssertionError('external I/O forbidden')
h.socket.socket=forbidden;h.subprocess.run=forbidden;h.health=forbidden;h.command=forbidden;h.docker=forbidden
def encode(raw):return base64.b64encode(raw).decode()
def refused(fn,code):
 try:fn()
 except h.ReleaseError as error:assert str(error)=='china_host_'+code,str(error)
 else:raise AssertionError('required rejection: '+code)
@contextlib.contextmanager
def evidence(report_change=None,image_change=None,photo_change=None,details_change=None,plan_change=None):
 with tempfile.TemporaryDirectory(prefix='sharing-restoration-host-') as temporary:
  root=pathlib.Path(temporary);root.chmod(0o700)
  def regular(filename,maximum=None):
   info=filename.lstat()
   h.need(filename.resolve().is_relative_to(root) and stat.S_ISREG(info.st_mode) and info.st_nlink==1 and not filename.is_symlink(),'regular_file')
   if maximum is not None:h.need(info.st_size<=maximum,'file_size')
   return info
  h.regular=regular
  report=copy.deepcopy(d['report']);report['release']=d['plan']['runtimeSha']
  for row in report['checks']['health']:row['releaseSha']=report['release']
  plan=copy.deepcopy(d['hostPlan'])
  assert 'runtimeFiles' not in plan and plan['mode']=='code-update'
  if plan_change:plan_change(plan)
  image={**copy.deepcopy(d['plan']),'selectionSocialPreviewReviewedSource':copy.deepcopy(d.get('source',h.SHARING_RESTORATION_EXACT_SOURCE_PROOF)),
   'selectionSocialPreviewFixtures':copy.deepcopy(d['fixtures'])}
  if image_change:image_change(image)
  image_raw=h.json_bytes(image);oracle=report['oracleSha256']
  plan['files']=[{'name':'image-receipt.json','bytes':len(image_raw),'sha256':h.sha(image_raw)},
   {'name':'acceptance.json','sha256':oracle}]
  h.new_file(root/'image-receipt.json',image_raw);server={'observed':True};h.new_file(root/'SERVER_TIMING.json',h.json_bytes(server))
  host=h.Host.__new__(h.Host);host.plan=plan;host.directory=root;host.switched=True;host.accepted=False
  host.verdict_deadline=h.time.monotonic()+60;host.verify_candidate=lambda:None
  if report_change:report_change(report)
  retry_value={'version':1,'kind':'japan-photo-retry-browser-v1','passed':True,'widths':[1440,390],'caseCount':12,
   'checks':{key:True for key in ('transientRecovery','persistentFailureBound','sourceChangeCancellation','unmountCancellation',
    'exactUrl','noExternalRequests','protectedPhotoPreserved','lazyLoadRecovery')},'recoveryCaseCount':8,
   'recoveryChecks':{key:True for key in ('preHydrationFailure','manualRetry','decodedPreview','onlineBound')}}
  if photo_change:photo_change(retry_value)
  fixture=h.json_bytes(retry_value)
  retry=h.json_bytes({'version':1,'kind':'japan-photo-retry-proof-v1','codeScope':plan['codeScope'],'release':plan['runtimeSha'],
   'nonce':plan['nonce'],'checkedAt':report['checkedAt'],'oracleSha256':oracle,'fixtureBase64':encode(fixture),
   'fixtureSha256':h.sha(fixture),'passed':True,'directSupplierRequests':0,'productionMutations':0})
  speed=h.json_bytes(report)
  details_value={'kind':'japan-code-browser-details-v1','release':plan['runtimeSha'],'nonce':plan['nonce'],'passed':True,
   'generationManifestSha256':plan['generationManifestSha256'],'precedingSpeedReportSha256':h.sha(speed),
   'countAcceptance':plan['countAcceptance'],'timingPolicy':h.JAPAN_OBSERVED_TIMING_POLICY,'speedGateRequired':False,
   'speedPassed':None,'timingObserved':True,'retainedChinaOraclePassed':True,'unrelatedBrowserBenchmarksExecuted':False,
   'oracleSha256':oracle,'serverTiming':server,'japanPhotoRetryReportBase64':encode(retry),'japanPhotoRetryReportSha256':h.sha(retry),
   'japanReportBase64':encode(speed),'japanReportSha256':h.sha(speed)}
  if d.get('usability'):
   usability_raw=h.json_bytes(d['usability'])
   details_value.update(selectionUsabilityReportBase64=encode(usability_raw),selectionUsabilityReportSha256=h.sha(usability_raw))
  if d.get('chassis'):
   chassis_raw=h.json_bytes(d['chassis'])
   details_value.update(japanChassisReliabilityReportBase64=encode(chassis_raw),japanChassisReliabilityReportSha256=h.sha(chassis_raw))
  if details_change:details_change(details_value)
  details=h.json_bytes(details_value)
  yield host,lambda:host.browser_evidence({'speedBase64':encode(speed),'detailsBase64':encode(details)})
with evidence() as (host,invoke):
 result=invoke();assert result['saved'] is True
 assert (host.directory/'BROWSER_SPEED.json').exists() and (host.directory/'BROWSER_DETAILS.json').exists()
def missing_image_proof(image):image.pop('selectionSocialPreviewReviewedSource')
def wrong_image_proof(image):image['selectionSocialPreviewReviewedSource']['runtimeDiffSha256']='0'*64
def missing_corrections(image):image['selectionSocialPreviewFixtures']['reports'].pop('corrections')
def missing_city(image):image['selectionSocialPreviewFixtures']['reports'].pop('city')
def missing_sharing(image):image['selectionSocialPreviewFixtures']['reports'].pop('sharing')
def missing_sanctions(image):image['selectionSocialPreviewFixtures']['reports'].pop('sanctions')
def missing_social(image):image['selectionSocialPreviewFixtures']['reports'].pop('social')
def missing_clipboard(image):image['selectionSocialPreviewFixtures']['reports'].pop('clipboard')
def old_social_matrix(image):image['selectionSocialPreviewFixtures']['reports']['social']['caseCount']=8
def old_http_contract(image):image['selectionSocialPreviewFixtures']['reports']['social']['contract']='selection-social-preview-http-v1'
def missing_next_screenshots(image):image['selectionSocialPreviewFixtures']['reports']['social']['screenshotCount']=0
def missing_offer_sharing(image):image['selectionSocialPreviewFixtures']['reports'].pop('offerSharing')
def missing_offer_case(image):image['selectionSocialPreviewFixtures']['reports']['offerSharing']['caseCount']=7
def missing_offer_screenshots(image):image['selectionSocialPreviewFixtures']['reports']['offerSharing']['screenshotCount']=0
def old_r4_source_proof(image):image['selectionSocialPreviewReviewedSource']=copy.deepcopy(h.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF)
def old_source_proof(image):image['selectionSocialPreviewReviewedSource']=copy.deepcopy(h.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF)
def missing_files(image):image.pop('runtimeFiles')
def wrong_files(image):image['runtimeFiles'].append('packages/engine/unreviewed.ts')
def duplicate_files(image):image['runtimeFiles'].append(image['runtimeFiles'][0])
def partial_files(image):image['runtimeFiles'].pop()
for change in (missing_image_proof,wrong_image_proof,missing_corrections,missing_city,missing_sharing,missing_sanctions,missing_social,missing_clipboard,old_social_matrix,old_http_contract,missing_next_screenshots,missing_offer_sharing,missing_offer_case,missing_offer_screenshots,old_r4_source_proof,old_source_proof,missing_files,wrong_files,duplicate_files,partial_files):
 with evidence(image_change=change) as (host,invoke):
  refused(invoke,'selection_social_preview_fixture_binding');assert not (host.directory/'BROWSER_SPEED.json').exists()
def false_count(report):report['checks']['cases'][0]['dom']['displayTotal']+=1
def old_live_claim(report):report['japanA4Power160ContinuationPassed']=True
for change in (false_count,old_live_claim):
 with evidence(report_change=change) as (host,invoke):
  refused(invoke,'selection_social_preview_live_binding');assert not (host.directory/'BROWSER_SPEED.json').exists()
with evidence(photo_change=lambda fixture:fixture['recoveryChecks'].update(preHydrationFailure=False)) as (host,invoke):
 refused(invoke,'japan_photo_retry_fixture');assert not (host.directory/'BROWSER_SPEED.json').exists()
for field,value in (('nonce','0'*32),('generationManifestSha256','0'*64),('precedingSpeedReportSha256','0'*64),('countAcceptance','unreviewed-count')):
 with evidence(details_change=lambda details:details.update({field:value})) as (host,invoke):
  refused(invoke,'browser_evidence_binding');assert not (host.directory/'BROWSER_SPEED.json').exists()
with evidence(report_change=lambda report:report.update(nonce='0'*32)) as (host,invoke):
 refused(invoke,'browser_evidence_binding');assert not (host.directory/'BROWSER_SPEED.json').exists()
with evidence(report_change=lambda report:report.update(generationManifestSha256='0'*64)) as (host,invoke):
 refused(invoke,'selection_social_preview_live_binding');assert not (host.directory/'BROWSER_SPEED.json').exists()
additional=0
if d.get('usability'):
 for name in ('navigation','filters',*(['staffEntry'] if d.get('entry') else []),*(['chassisReliability'] if d.get('chassis') else [])):
  with evidence(image_change=lambda image:image['selectionSocialPreviewFixtures']['reports'].pop(name)) as (host,invoke):
   refused(invoke,'selection_social_preview_fixture_binding');assert not (host.directory/'BROWSER_SPEED.json').exists()
  additional+=1
 with evidence(details_change=lambda details:details.pop('selectionUsabilityReportBase64')) as (host,invoke):
  refused(invoke,'browser_evidence_size');assert not (host.directory/'BROWSER_SPEED.json').exists()
 additional+=1
 with evidence(details_change=lambda details:details.pop('selectionUsabilityReportSha256')) as (host,invoke):
  refused(invoke,'selection_usability_live_binding');assert not (host.directory/'BROWSER_SPEED.json').exists()
 additional+=1
 def changed_chassis(details,key,value):
  report=copy.deepcopy(d['usability']);report[key]=value;raw=h.json_bytes(report)
  details.update(selectionUsabilityReportBase64=encode(raw),selectionUsabilityReportSha256=h.sha(raw))
 for key,value in [('runtimeSha','0'*40),('nonceSha256','0'*64),('oracleSha256','0'*64),('generationManifestSha256','0'*64),
                   ('passed',False),('publicRequests',5),('productionMutations',1),('directSupplierApiRequests',1),('readOnly',False)]:
  with evidence(details_change=lambda details:changed_chassis(details,key,value)) as (host,invoke):
   refused(invoke,'selection_usability_live_binding');assert not (host.directory/'BROWSER_SPEED.json').exists()
  additional+=1
chassis_additional=0
if d.get('chassis'):
 for field,code in [('japanChassisReliabilityReportBase64','browser_evidence_size'),('japanChassisReliabilityReportSha256','japan_chassis_reliability_live_binding')]:
  with evidence(details_change=lambda details:details.pop(field)) as (host,invoke):
   refused(invoke,code);assert not (host.directory/'BROWSER_SPEED.json').exists()
  chassis_additional+=1
 def changed_fit(details,change):
  report=copy.deepcopy(d['chassis']);change(report);raw=h.json_bytes(report)
  details.update(japanChassisReliabilityReportBase64=encode(raw),japanChassisReliabilityReportSha256=h.sha(raw))
 changes=[lambda report,key=key,value=value:report.update({key:value}) for key,value in
  [('runtimeSha','0'*40),('nonceSha256','0'*64),('oracleSha256','0'*64),('generationManifestSha256','0'*64),
   ('passed',False),('publicRequests',5),('productionMutations',1),('directSupplierApiRequests',1),('readOnly',False)]]
 changes += [lambda report:report['checks'].update(scope='japan-honda-n-box-chassis'),
  lambda report:report['checks']['directory'][0].update(requiredCodePresent=False),
  lambda report:report['checks']['directory'][1].pop('requiredCodePresent'),
  lambda report:report['checks']['directory'][0].update(complete=False),
  lambda report:report['checks']['directory'][1].update(stale=True),
  lambda report:report['checks']['directory'][1].update(codesCount=report['checks']['directory'][0]['codesCount']+1)]
 for change in changes:
  with evidence(details_change=lambda details:changed_fit(details,change)) as (host,invoke):
   refused(invoke,'japan_chassis_reliability_live_binding');assert not (host.directory/'BROWSER_SPEED.json').exists()
  chassis_additional+=1
result={'actualSerializedInitShape':True,'savedBoundedLive':True,'inheritedProofsMandatory':True,'negativeCases':29,'externalIO':0}
if d.get('usability'):result.update(additionalCases=additional,entry=d.get('entry',False))
if d.get('chassis'):result.update(chassisAdditionalCases=chassis_additional)
print(json.dumps(result))
`;

test('restoration uses the actual serialized Host init and requires all seven sealed reports without weakening nonce, source or generation bindings',()=>{
  const report=miniRelatedCountLiveReport(),plan=sharingRestorationPlan();
  assert.deepEqual(run(hostHarness,{report,plan,hostPlan:serializedInitPlan(plan,report),fixtures:sharingRestorationFixtureProof()}),
    {actualSerializedInitShape:true,savedBoundedLive:true,inheritedProofsMandatory:true,negativeCases:29,externalIO:0});
});

test('restoration Host identity cannot replace strict image files or accept a changed pinned profile',()=>{
  const plan=sharingRestorationPlan(),hostPlan=serializedInitPlan(plan,miniRelatedCountLiveReport());
  assert.deepEqual(run(String.raw`
import copy,importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);plan=d['hostPlan'];image=d['plan']
assert h.selection_social_preview_family_host_plan(plan) is True
assert h.sharing_restoration_plan(plan) is False
assert h.selection_social_preview_family_source_proof_passed(h.SHARING_RESTORATION_EXACT_SOURCE_PROOF,plan) is False
assert h.selection_social_preview_fixture_proof_passed(d['fixtures'],plan) is False
assert h.sharing_restoration_plan(image) is True
assert h.selection_social_preview_family_source_proof_passed(h.SHARING_RESTORATION_EXACT_SOURCE_PROOF,image) is True
assert h.selection_social_preview_fixture_proof_passed(d['fixtures'],image) is True
assert h.selection_social_preview_family_host_plan({**plan,'runtimeFiles':image['runtimeFiles']}) is True
identity_rejections=0
for key in ('codeScope','acceptancePolicy','countAcceptance','runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'):
 for remove in (False,True):
  changed=copy.deepcopy(plan)
  if remove:changed.pop(key)
  else:changed[key]='unreviewed'
  assert h.selection_social_preview_family_host_plan(changed) is False,key
  identity_rejections+=1
for mode in (None,'generation-update'):
 changed={**plan,'mode':mode}
 assert h.selection_social_preview_family_host_plan(changed) is False
 identity_rejections+=1
file_rejections=0
for files in (None,[],[0],image['runtimeFiles'][:-1],image['runtimeFiles']+[image['runtimeFiles'][0]],image['runtimeFiles']+['unreviewed.ts']):
 assert h.selection_social_preview_family_host_plan({**plan,'runtimeFiles':files}) is False
 assert h.sharing_restoration_plan({**image,'runtimeFiles':files}) is False
 assert h.selection_social_preview_family_source_proof_passed(h.SHARING_RESTORATION_EXACT_SOURCE_PROOF,{**image,'runtimeFiles':files}) is False
 file_rejections+=1
for value in (None,[],False):assert h.selection_social_preview_family_host_plan(value) is False
print(json.dumps({'identityRejections':identity_rejections,'fileRejections':file_rejections,'strictImageAdmissionPreserved':True}))
`,{plan,hostPlan,fixtures:sharingRestorationFixtureProof()}),
  {identityRejections:16,fileRejections:6,strictImageAdmissionPreserved:true});
});


test('Python predecessor validation retains exact accepted R4 image and forbids code-only generation changes',async()=>{
 const state=await sharingRestorationStateFixture();
 const plan=sharingRestorationPlan(),hostPlan=serializedInitPlan(plan,miniRelatedCountLiveReport());
 assert.deepEqual(run(String.raw`
import base64,copy,importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);current=d['accepted']['value']['current'];plan=d['hostPlan']
plan.update(servingCalculationVersion=h.CALCULATION,pricingRuntimeSha=current['pricingRuntimeSha'],generationId=current['generationId'],
 generationManifestSha256=current['generationManifestSha256'],privateGenerationReceiptSha256=current['receiptSha256'],
 sourceDescriptorSha256=current['sourceDescriptorSha256'],previousAcceptedState=d['accepted']['value'],
 previousAcceptedETag=d['accepted']['etag'],previousAcceptedStateSha256=d['accepted']['sha256'])
# This exercises pure PLAN identity validation; Host init separately requires the storage receipt.
plan.pop('codeImageStorageProof',None)
plan['files']=[{'name':name,'bytes':1,'compressedBytes':2,'compressedSha256':'1'*64,
 'sha256':plan['generationManifestSha256'] if name=='GENERATION.json' else
 '32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59' if name=='accepted-speed-baseline.json' else '2'*64}
 for name in sorted(h.described_files(plan))]
h.validate_plan(plan)
assert current['runtimeSha']==h.SHARING_RESTORATION_RETAINED
assert current['imageId']==h.SHARING_RESTORATION_RETAINED_IMAGE
wrong=copy.deepcopy(plan);reference=wrong['previousAcceptedState']['current']
reference['imageId']='sha256:'+'0'*64
receipt=json.loads(base64.b64decode(reference['proof']['hostReceiptBase64']));receipt['imageId']=reference['imageId']
raw=h.json_bytes(receipt);reference['proof'].update(hostReceiptBase64=base64.b64encode(raw).decode(),hostReceiptSha256=h.sha(raw))
wrong['previousAcceptedStateSha256']=h.canonical_sha(wrong['previousAcceptedState'])
def refused(value,code):
 try:h.validate_plan(value)
 except h.ReleaseError as error:assert str(error)=='china_host_'+code,str(error)
 else:raise AssertionError('required rejection: '+code)
refused(wrong,'source_count_retained_image')
for key in ('pricingRuntimeSha','generationId','privateGenerationReceiptSha256','sourceDescriptorSha256'):
 bad=copy.deepcopy(plan);bad[key]='f'*40 if key=='pricingRuntimeSha' else 'gen_china_999_1' if key=='generationId' else 'f'*64
 refused(bad,'code_only_identity')
print(json.dumps({'exactR4Predecessor':True,'retainedImageMismatchRejected':True,'sourceGenerationUnchanged':True}))
`,{hostPlan,accepted:state.first.accepted}),{exactR4Predecessor:true,retainedImageMismatchRejected:true,sourceGenerationUnchanged:true});
});

for(const [entry,makePlan,makeProof,source]of [
  [false,selectionUsabilityPlan,selectionUsabilityFixtureProof,SELECTION_USABILITY_EXACT_SOURCE_PROOF],
  [true,selectionEntryPlan,selectionEntryFixtureProof,SELECTION_ENTRY_EXACT_SOURCE_PROOF],
])test((entry?'staff entry':'historical usability')+' Host binds its actual init shape, complete image fixtures, original MINI and four-GET chassis evidence',()=>{
  const report=miniRelatedCountLiveReport(),plan=makePlan();
  const usability=selectionUsabilityLiveReport({runtimeSha:plan.runtimeSha,nonce:report.nonce,
    oracleSha256:report.oracleSha256,generationManifestSha256:report.generationManifestSha256,checkedAt:report.checkedAt});
  assert.deepEqual(run(hostHarness,{report,plan,hostPlan:serializedInitPlan(plan,report),fixtures:makeProof(),source,usability,entry}),
    {actualSerializedInitShape:true,savedBoundedLive:true,inheritedProofsMandatory:true,negativeCases:29,externalIO:0,
      additionalCases:entry?14:13,entry});
});


test('new chassis Host requires exact eleven image reports, inherited MINI/N BOX and separate FIT proof in the actual init transport',()=>{
  const report=miniRelatedCountLiveReport(),plan=japanChassisReliabilityPlan();
  const binding={runtimeSha:plan.runtimeSha,nonce:report.nonce,oracleSha256:report.oracleSha256,
    generationManifestSha256:report.generationManifestSha256,checkedAt:report.checkedAt};
  assert.deepEqual(run(hostHarness,{report,plan,hostPlan:serializedInitPlan(plan,report),
    fixtures:japanChassisReliabilityFixtureProof(),source:JAPAN_CHASSIS_RELIABILITY_EXACT_SOURCE_PROOF,
    usability:selectionUsabilityLiveReport(binding),entry:true,chassis:japanChassisReliabilityLiveReport(binding)}),
    {actualSerializedInitShape:true,savedBoundedLive:true,inheritedProofsMandatory:true,negativeCases:29,externalIO:0,
      additionalCases:15,entry:true,chassisAdditionalCases:17});
});

test('source-recovery Host requires exact eleven image reports, inherited MINI/N BOX and separate FIT proof in the actual init transport',()=>{
  const report=miniRelatedCountLiveReport(),plan=japanChassisSourceRecoveryPlan();
  const binding={runtimeSha:plan.runtimeSha,nonce:report.nonce,oracleSha256:report.oracleSha256,
    generationManifestSha256:report.generationManifestSha256,checkedAt:report.checkedAt};
  assert.deepEqual(run(hostHarness,{report,plan,hostPlan:serializedInitPlan(plan,report),
    fixtures:japanChassisSourceRecoveryFixtureProof(),source:JAPAN_CHASSIS_SOURCE_RECOVERY_EXACT_SOURCE_PROOF,
    usability:selectionUsabilityLiveReport(binding),entry:true,chassis:japanChassisReliabilityLiveReport(binding)}),
    {actualSerializedInitShape:true,savedBoundedLive:true,inheritedProofsMandatory:true,negativeCases:29,externalIO:0,
      additionalCases:15,entry:true,chassisAdditionalCases:17});
});

test('fixture-compatibility Host requires exact eleven image reports, inherited MINI/N BOX and separate FIT proof in the actual init transport',()=>{
  const report=miniRelatedCountLiveReport(),plan=japanChassisFixtureCompatibilityPlan();
  const binding={runtimeSha:plan.runtimeSha,nonce:report.nonce,oracleSha256:report.oracleSha256,
    generationManifestSha256:report.generationManifestSha256,checkedAt:report.checkedAt};
  assert.deepEqual(run(hostHarness,{report,plan,hostPlan:serializedInitPlan(plan,report),
    fixtures:japanChassisFixtureCompatibilityFixtureProof(),source:JAPAN_CHASSIS_FIXTURE_COMPATIBILITY_EXACT_SOURCE_PROOF,
    usability:selectionUsabilityLiveReport(binding),entry:true,chassis:japanChassisReliabilityLiveReport(binding)}),
    {actualSerializedInitShape:true,savedBoundedLive:true,inheritedProofsMandatory:true,negativeCases:29,externalIO:0,
      additionalCases:15,entry:true,chassisAdditionalCases:17});
});

test('public-dto Host requires exact eleven image reports, inherited MINI/N BOX and separate FIT proof in the actual init transport',()=>{
  const report=miniRelatedCountLiveReport(),plan=japanChassisPublicDtoPlan();
  const binding={runtimeSha:plan.runtimeSha,nonce:report.nonce,oracleSha256:report.oracleSha256,
    generationManifestSha256:report.generationManifestSha256,checkedAt:report.checkedAt};
  assert.deepEqual(run(hostHarness,{report,plan,hostPlan:serializedInitPlan(plan,report),
    fixtures:japanChassisPublicDtoFixtureProof(),source:JAPAN_CHASSIS_PUBLIC_DTO_EXACT_SOURCE_PROOF,
    usability:selectionUsabilityLiveReport(binding),entry:true,chassis:japanChassisReliabilityLiveReport(binding)}),
    {actualSerializedInitShape:true,savedBoundedLive:true,inheritedProofsMandatory:true,negativeCases:29,externalIO:0,
      additionalCases:15,entry:true,chassisAdditionalCases:17});
});

test('Python predecessor validation retains exact accepted 1b7 image and forbids code-only generation changes',async()=>{
 const state=await japanChassisPublicDtoStateFixture();
 const plan=japanChassisPublicDtoPlan(),hostPlan=serializedInitPlan(plan,miniRelatedCountLiveReport());
 assert.deepEqual(run(String.raw`
import base64,copy,importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);current=d['accepted']['value']['current'];plan=d['hostPlan']
plan.update(servingCalculationVersion=h.CALCULATION,pricingRuntimeSha=current['pricingRuntimeSha'],generationId=current['generationId'],
 generationManifestSha256=current['generationManifestSha256'],privateGenerationReceiptSha256=current['receiptSha256'],
 sourceDescriptorSha256=current['sourceDescriptorSha256'],previousAcceptedState=d['accepted']['value'],
 previousAcceptedETag=d['accepted']['etag'],previousAcceptedStateSha256=d['accepted']['sha256'])
# This exercises pure PLAN identity validation; Host init separately requires the storage receipt.
plan.pop('codeImageStorageProof',None)
plan['files']=[{'name':name,'bytes':1,'compressedBytes':2,'compressedSha256':'1'*64,
 'sha256':plan['generationManifestSha256'] if name=='GENERATION.json' else
 '32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59' if name=='accepted-speed-baseline.json' else '2'*64}
 for name in sorted(h.described_files(plan))]
h.validate_plan(plan)
assert current['runtimeSha']==h.JAPAN_CHASSIS_PUBLIC_DTO_RETAINED
assert current['imageId']==h.JAPAN_CHASSIS_PUBLIC_DTO_RETAINED_IMAGE
wrong=copy.deepcopy(plan);reference=wrong['previousAcceptedState']['current']
reference['imageId']='sha256:'+'0'*64
receipt=json.loads(base64.b64decode(reference['proof']['hostReceiptBase64']));receipt['imageId']=reference['imageId']
raw=h.json_bytes(receipt);reference['proof'].update(hostReceiptBase64=base64.b64encode(raw).decode(),hostReceiptSha256=h.sha(raw))
wrong['previousAcceptedStateSha256']=h.canonical_sha(wrong['previousAcceptedState'])
def refused(value,code):
 try:h.validate_plan(value)
 except h.ReleaseError as error:assert str(error)=='china_host_'+code,str(error)
 else:raise AssertionError('required rejection: '+code)
refused(wrong,'source_count_retained_image')
for key in ('pricingRuntimeSha','generationId','privateGenerationReceiptSha256','sourceDescriptorSha256'):
 bad=copy.deepcopy(plan);bad[key]='f'*40 if key=='pricingRuntimeSha' else 'gen_china_999_1' if key=='generationId' else 'f'*64
 refused(bad,'code_only_identity')
print(json.dumps({'exactRelease94Predecessor':True,'retainedImageMismatchRejected':True,'sourceGenerationUnchanged':True}))
`,{hostPlan,accepted:state.previous.accepted}),{exactRelease94Predecessor:true,retainedImageMismatchRejected:true,sourceGenerationUnchanged:true});
});

test('detail/filter Host requires exact eleven image reports, inherited MINI/N BOX and separate FIT proof in the actual init transport',()=>{
  const report=miniRelatedCountLiveReport(),plan=japanDetailFilterStabilityPlan();
  const binding={runtimeSha:plan.runtimeSha,nonce:report.nonce,oracleSha256:report.oracleSha256,
    generationManifestSha256:report.generationManifestSha256,checkedAt:report.checkedAt};
  assert.deepEqual(run(hostHarness,{report,plan,hostPlan:serializedInitPlan(plan,report),
    fixtures:japanDetailFilterStabilityFixtureProof(),source:JAPAN_DETAIL_FILTER_STABILITY_EXACT_SOURCE_PROOF,
    usability:selectionUsabilityLiveReport(binding),entry:true,chassis:japanChassisReliabilityLiveReport(binding)}),
    {actualSerializedInitShape:true,savedBoundedLive:true,inheritedProofsMandatory:true,negativeCases:29,externalIO:0,
      additionalCases:15,entry:true,chassisAdditionalCases:17});
});

test('Python successor validation retains exact accepted69 image and forbids code-only generation changes',async()=>{
 const state=await japanDetailFilterStabilityStateFixture();
 const plan=japanDetailFilterStabilityPlan(),hostPlan={...serializedInitPlan(plan,miniRelatedCountLiveReport()),nonce:state.nonce};
 assert.deepEqual(run(String.raw`
import base64,copy,importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);current=d['accepted']['value']['current'];plan=d['hostPlan']
plan.update(servingCalculationVersion=h.CALCULATION,pricingRuntimeSha=current['pricingRuntimeSha'],generationId=current['generationId'],
 generationManifestSha256=current['generationManifestSha256'],privateGenerationReceiptSha256=current['receiptSha256'],
 sourceDescriptorSha256=current['sourceDescriptorSha256'],previousAcceptedState=d['accepted']['value'],
 previousAcceptedETag=d['accepted']['etag'],previousAcceptedStateSha256=d['accepted']['sha256'])
# This exercises pure PLAN identity validation; Host init separately requires the storage receipt.
plan.pop('codeImageStorageProof',None)
plan['files']=[{'name':name,'bytes':1,'compressedBytes':2,'compressedSha256':'1'*64,
 'sha256':plan['generationManifestSha256'] if name=='GENERATION.json' else
 '32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59' if name=='accepted-speed-baseline.json' else '2'*64}
 for name in sorted(h.described_files(plan))]
h.validate_plan(plan)
assert current['runtimeSha']==h.JAPAN_DETAIL_FILTER_STABILITY_RETAINED
assert current['imageId']==h.JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE
wrong=copy.deepcopy(plan);reference=wrong['previousAcceptedState']['current']
reference['imageId']='sha256:'+'0'*64
receipt=json.loads(base64.b64decode(reference['proof']['hostReceiptBase64']));receipt['imageId']=reference['imageId']
raw=h.json_bytes(receipt);reference['proof'].update(hostReceiptBase64=base64.b64encode(raw).decode(),hostReceiptSha256=h.sha(raw))
wrong['previousAcceptedStateSha256']=h.canonical_sha(wrong['previousAcceptedState'])
def refused(value,code):
 try:h.validate_plan(value)
 except h.ReleaseError as error:assert str(error)=='china_host_'+code,str(error)
 else:raise AssertionError('required rejection: '+code)
refused(wrong,'source_count_retained_image')
for key in ('pricingRuntimeSha','generationId','privateGenerationReceiptSha256','sourceDescriptorSha256'):
 bad=copy.deepcopy(plan);bad[key]='f'*40 if key=='pricingRuntimeSha' else 'gen_china_999_1' if key=='generationId' else 'f'*64
 refused(bad,'code_only_identity')
print(json.dumps({'exactRelease96Predecessor':True,'retainedImageMismatchRejected':True,'sourceGenerationUnchanged':True}))
`,{hostPlan,accepted:state.previous.accepted}),{exactRelease96Predecessor:true,retainedImageMismatchRejected:true,sourceGenerationUnchanged:true});
});

test('Python successor rejects legacy init and receipt fallbacks but permits a bound ordinary daily generation',async()=>{
 const state=await japanDetailFilterStabilityStateFixture();
 const done=await state.state.commit({lease:state.lease,...state.staged,
  evidence:japanDetailFilterStabilityEvidence(state.candidate,state.nonce,state.previous.accepted)});
 const hostPlan={...serializedInitPlan(japanDetailFilterStabilityPlan(),miniRelatedCountLiveReport()),nonce:state.nonce};
 assert.deepEqual(run(String.raw`
import base64,copy,importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);current=d['previous']['value']['current'];plan=d['hostPlan']
plan.update(servingCalculationVersion=h.CALCULATION,pricingRuntimeSha=current['pricingRuntimeSha'],generationId=current['generationId'],
 generationManifestSha256=current['generationManifestSha256'],privateGenerationReceiptSha256=current['receiptSha256'],
 sourceDescriptorSha256=current['sourceDescriptorSha256'],previousAcceptedState=d['previous']['value'],
 previousAcceptedETag=d['previous']['etag'],previousAcceptedStateSha256=d['previous']['sha256'])
plan.pop('codeImageStorageProof',None)
def files(value):
 value['files']=[{'name':name,'bytes':1,'compressedBytes':2,'compressedSha256':'1'*64,
  'sha256':value['generationManifestSha256'] if name=='GENERATION.json' else
  '32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59' if name=='accepted-speed-baseline.json' else '2'*64}
  for name in sorted(h.described_files(value))]
def refused(call,code):
 try:call()
 except h.ReleaseError as error:assert str(error)=='china_host_'+code,str(error)
 else:raise AssertionError('required rejection: '+code)
def replace_receipt(reference,receipt):
 raw=h.json_bytes(receipt);reference['proof'].update(hostReceiptBase64=base64.b64encode(raw).decode(),hostReceiptSha256=h.sha(raw))
files(plan);h.validate_plan(plan)
prefixes=('JAPAN_STABILITY_SOURCE_COUNT','JAPAN_STABILITY_MODEL_CURSOR','JAPAN_STABILITY_SOURCE_PRICE_ORDER',
 'JAPAN_STABILITY_CATALOG_UI','PRIVACY_UI','JAPAN_UI_PHOTO')
tuples=[(getattr(h,prefix+'_RETAINED'),getattr(h,prefix+'_RETAINED_IMAGE')) for prefix in prefixes]
accepted=d['accepted']['value']['current'];receipt=json.loads(base64.b64decode(accepted['proof']['hostReceiptBase64']))
h.accepted_reference_receipt(accepted)
for runtime,image in tuples:
 bad=copy.deepcopy(plan);reference=bad['previousAcceptedState']['current'];old=json.loads(base64.b64decode(reference['proof']['hostReceiptBase64']))
 bad['retainedRuntime']=reference['runtimeSha']=old['release']=old['browser']['release']=runtime
 reference['imageId']=old['imageId']=image;replace_receipt(reference,old)
 bad['previousAcceptedStateSha256']=h.canonical_sha(bad['previousAcceptedState'])
 refused(lambda:h.validate_plan(bad),'code_japan_detail_filter_stability_identity')
 wrong=copy.deepcopy(accepted);changed=copy.deepcopy(receipt);changed.update(retainedRuntimeSha=runtime,retainedImageId=image)
 replace_receipt(wrong,changed);refused(lambda:h.accepted_reference_receipt(wrong),'detail_filter_code_receipt')
for key in ('codeScope','acceptancePolicy','countAcceptance','retainedRuntime'):
 bad=copy.deepcopy(plan);bad.pop(key,None)
 refused(lambda:h.validate_plan(bad),'code_japan_detail_filter_stability_identity')
for key in ('transition','codeScope','acceptancePolicy','countAcceptance','retainedRuntimeSha','retainedImageId',
 'previousAcceptedETag','previousAcceptedStateSha256'):
 wrong=copy.deepcopy(accepted);changed=copy.deepcopy(receipt);changed.pop(key,None);replace_receipt(wrong,changed)
 refused(lambda:h.accepted_reference_receipt(wrong),'detail_filter_code_receipt')
bad=copy.deepcopy(plan);bad.pop('mode',None)
refused(lambda:h.validate_plan(bad),'code_japan_detail_filter_stability_mode')
generation=copy.deepcopy(plan);generation.update(mode='generation-update',retainedRuntime=accepted['runtimeSha'],
 imageId=accepted['imageId'],nonce='9'*32,generationId='gen_china_105_1',generationManifestSha256='a'*64,
 privateGenerationReceiptSha256='b'*64,sourceDescriptorSha256='c'*64,previousAcceptedState=d['accepted']['value'],
 previousAcceptedETag=d['accepted']['etag'],previousAcceptedStateSha256=d['accepted']['sha256'])
for key in ('codeScope','acceptancePolicy','countAcceptance','codeSourcePlanSha256','codeSourceOracleSha256','codeImageStorageProof'):
 generation.pop(key,None)
files(generation);h.validate_plan(generation)
bad=copy.deepcopy(generation);bad['codeScope']=h.JAPAN_STABILITY_CODE_SCOPE
refused(lambda:h.validate_plan(bad),'code_japan_detail_filter_stability_identity')
ordinary=copy.deepcopy(accepted);plain=copy.deepcopy(receipt)
for key in ('transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag',
 'previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId'):plain.pop(key,None)
for key in ('countAcceptance','timingPolicy','speedGateRequired','timingObserved'):plain['browser'].pop(key,None)
plain['browser']['speedPassed']=True;replace_receipt(ordinary,plain);h.accepted_reference_receipt(ordinary)
retained_image=h.JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE
h.JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE='__ACCEPTED_RELEASE96_IMAGE_REQUIRED__'
for value in (plan,generation):refused(lambda:h.validate_plan(value),'code_japan_detail_filter_stability_unbound')
for value in (accepted,ordinary):refused(lambda:h.accepted_reference_receipt(value),'detail_filter_unbound')
h.JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE=retained_image
h.validate_plan(generation)
print(json.dumps({'genericLegacyTuples':len(tuples),'missingPolicyAndReceiptFieldsRejected':True,
 'unboundCodeAndGenerationRejected':True,'boundOrdinaryGenerationAccepted':True,'externalIO':0}))
`,{hostPlan,previous:state.previous.accepted,accepted:done.accepted}),{genericLegacyTuples:6,missingPolicyAndReceiptFieldsRejected:true,
  unboundCodeAndGenerationRejected:true,boundOrdinaryGenerationAccepted:true,externalIO:0});
});

test('UI controls preserve eleven sealed reports and all existing MINI/N BOX/FIT requirements in actual serialized init',()=>{
  const report=miniRelatedCountLiveReport(),plan=catalogFilterControlsUiPlan();
  const binding={runtimeSha:plan.runtimeSha,nonce:report.nonce,oracleSha256:report.oracleSha256,
    generationManifestSha256:report.generationManifestSha256,checkedAt:report.checkedAt};
  assert.deepEqual(run(hostHarness,{report,plan,hostPlan:serializedInitPlan(plan,report),
    fixtures:catalogFilterControlsUiFixtureProof(),source:CATALOG_FILTER_CONTROLS_UI_EXACT_SOURCE_PROOF,
    usability:selectionUsabilityLiveReport(binding),entry:true,chassis:japanChassisReliabilityLiveReport(binding)}),
    {actualSerializedInitShape:true,savedBoundedLive:true,inheritedProofsMandatory:true,negativeCases:29,externalIO:0,
      additionalCases:15,entry:true,chassisAdditionalCases:17});
});

test('Python UI plan and receipt reject legacy fallbacks, wrong retained image and unbound code or daily identity',async()=>{
 const state=await catalogFilterControlsUiStateFixture();
 const done=await state.state.commit({lease:state.lease,...state.staged,
  evidence:catalogFilterControlsUiEvidence(state.candidate,state.nonce,state.previous.accepted)});
 const hostPlan={...serializedInitPlan(catalogFilterControlsUiPlan(),miniRelatedCountLiveReport()),nonce:state.nonce};
 assert.deepEqual(run(String.raw`
import base64,copy,importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);current=d['previous']['value']['current'];plan=d['hostPlan'];accepted=d['accepted']['value']['current']
assert current['runtimeSha']==h.CATALOG_FILTER_CONTROLS_UI_RETAINED and current['imageId']==h.CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE
plan.update(servingCalculationVersion=h.CALCULATION,pricingRuntimeSha=current['pricingRuntimeSha'],generationId=current['generationId'],
 generationManifestSha256=current['generationManifestSha256'],privateGenerationReceiptSha256=current['receiptSha256'],
 sourceDescriptorSha256=current['sourceDescriptorSha256'],previousAcceptedState=d['previous']['value'],
 previousAcceptedETag=d['previous']['etag'],previousAcceptedStateSha256=d['previous']['sha256'])
plan.pop('codeImageStorageProof',None)
def files(value):
 value['files']=[{'name':name,'bytes':1,'compressedBytes':2,'compressedSha256':'1'*64,
  'sha256':value['generationManifestSha256'] if name=='GENERATION.json' else
  '32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59' if name=='accepted-speed-baseline.json' else '2'*64}
  for name in sorted(h.described_files(value))]
def refused(call,code):
 try:call()
 except h.ReleaseError as error:assert str(error)=='china_host_'+code,str(error)
 else:raise AssertionError('required rejection: '+code)
def update(reference,receipt):
 raw=h.json_bytes(receipt);reference['proof'].update(hostReceiptBase64=base64.b64encode(raw).decode(),hostReceiptSha256=h.sha(raw))
files(plan);h.validate_plan(plan);h.accepted_reference_receipt(accepted)
wrong=copy.deepcopy(plan);reference=wrong['previousAcceptedState']['current'];reference['imageId']='sha256:'+'0'*64
receipt=json.loads(base64.b64decode(reference['proof']['hostReceiptBase64']));receipt['imageId']=reference['imageId'];update(reference,receipt)
wrong['previousAcceptedStateSha256']=h.canonical_sha(wrong['previousAcceptedState'])
refused(lambda:h.validate_plan(wrong),'source_count_retained_image')
for key in ('codeScope','acceptancePolicy','countAcceptance','retainedRuntime'):
 bad=copy.deepcopy(plan);bad.pop(key,None);refused(lambda:h.validate_plan(bad),'code_catalog_filter_controls_ui_identity')
for key in ('pricingRuntimeSha','generationId','privateGenerationReceiptSha256','sourceDescriptorSha256'):
 bad=copy.deepcopy(plan);bad[key]='f'*40 if key=='pricingRuntimeSha' else 'gen_china_999_1' if key=='generationId' else 'f'*64
 refused(lambda:h.validate_plan(bad),'code_only_identity')
for runtime,image in ((h.JAPAN_DETAIL_FILTER_STABILITY_RETAINED,h.JAPAN_DETAIL_FILTER_STABILITY_RETAINED_IMAGE),
 (h.JAPAN_STABILITY_SOURCE_COUNT_RETAINED,h.JAPAN_STABILITY_SOURCE_COUNT_RETAINED_IMAGE)):
 bad=copy.deepcopy(plan);bad['retainedRuntime']=runtime;refused(lambda:h.validate_plan(bad),'code_catalog_filter_controls_ui_identity')
 wrong=copy.deepcopy(accepted);receipt=json.loads(base64.b64decode(wrong['proof']['hostReceiptBase64']))
 receipt.update(retainedRuntimeSha=runtime,retainedImageId=image);update(wrong,receipt)
 refused(lambda:h.accepted_reference_receipt(wrong),'filter_controls_ui_code_receipt')
for key in ('transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag',
 'previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId'):
 wrong=copy.deepcopy(accepted);receipt=json.loads(base64.b64decode(wrong['proof']['hostReceiptBase64']));receipt.pop(key,None);update(wrong,receipt)
 refused(lambda:h.accepted_reference_receipt(wrong),'filter_controls_ui_code_receipt')
generation=copy.deepcopy(plan);generation.update(mode='generation-update',retainedRuntime=accepted['runtimeSha'],
 imageId=accepted['imageId'],nonce='9'*32,generationId='gen_china_105_1',generationManifestSha256='a'*64,
 privateGenerationReceiptSha256='b'*64,sourceDescriptorSha256='c'*64,previousAcceptedState=d['accepted']['value'],
 previousAcceptedETag=d['accepted']['etag'],previousAcceptedStateSha256=d['accepted']['sha256'])
for key in ('codeScope','acceptancePolicy','countAcceptance','codeSourcePlanSha256','codeSourceOracleSha256','codeImageStorageProof'):
 generation.pop(key,None)
files(generation);h.validate_plan(generation)
ordinary=copy.deepcopy(accepted);receipt=json.loads(base64.b64decode(ordinary['proof']['hostReceiptBase64']))
for key in ('transition','codeScope','acceptancePolicy','countAcceptance','previousAcceptedETag',
 'previousAcceptedStateSha256','retainedRuntimeSha','retainedImageId'):receipt.pop(key,None)
for key in ('countAcceptance','timingPolicy','speedGateRequired','timingObserved'):receipt['browser'].pop(key,None)
receipt['browser']['speedPassed']=True;update(ordinary,receipt);h.accepted_reference_receipt(ordinary)
h.CATALOG_FILTER_CONTROLS_UI_RETAINED_IMAGE='__ACCEPTED_RELEASE97_IMAGE_REQUIRED__'
for value in (plan,generation):refused(lambda:h.validate_plan(value),'code_catalog_filter_controls_ui_unbound')
for value in (accepted,ordinary):refused(lambda:h.accepted_reference_receipt(value),'filter_controls_ui_unbound')
print(json.dumps({'exactAccepted97':True,'legacyFallbackRejected':True,'wrongImageRejected':True,
 'codeSourcePreserved':True,'ordinaryGenerationAllowed':True,'unboundCodeAndGenerationRejected':True,'externalIO':0}))
`,{hostPlan,previous:state.previous.accepted,accepted:done.accepted}),{exactAccepted97:true,legacyFallbackRejected:true,
  wrongImageRejected:true,codeSourcePreserved:true,ordinaryGenerationAllowed:true,unboundCodeAndGenerationRejected:true,externalIO:0});
});
