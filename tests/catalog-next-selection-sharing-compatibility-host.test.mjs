import * as successorNational from '../scripts/catalog-next/japan-national-successor-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {miniRelatedCountLiveReport} from './helpers/japan-mini-related-count-live-fixture.mjs';
import {selectionCompatibilityPlan, selectionCompatibilityFixtureProof} from './helpers/selection-sharing-compatibility-fixture.mjs';
import {japanCountAcceptance, JAPAN_OBSERVED_TIMING_POLICY} from '../scripts/catalog-next/japan-stability-code-scope.mjs';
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
 with tempfile.TemporaryDirectory(prefix='selection-compatibility-host-') as temporary:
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
  image={**d['plan'],'selectionSocialPreviewReviewedSource':copy.deepcopy(h.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF),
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
def old_source_proof(image):image['selectionSocialPreviewReviewedSource']=copy.deepcopy(h.SELECTION_SOCIAL_PREVIEW_EXACT_SOURCE_PROOF)
def missing_files(image):image.pop('runtimeFiles')
def wrong_files(image):image['runtimeFiles'].append('packages/engine/unreviewed.ts')
def duplicate_files(image):image['runtimeFiles'].append(image['runtimeFiles'][0])
def partial_files(image):image['runtimeFiles'].pop()
for change in (missing_image_proof,wrong_image_proof,missing_corrections,missing_city,missing_sharing,missing_sanctions,missing_social,missing_clipboard,old_social_matrix,old_source_proof,missing_files,wrong_files,duplicate_files,partial_files):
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
print(json.dumps({'actualSerializedInitShape':True,'savedBoundedLive':True,'inheritedProofsMandatory':True,'negativeCases':23,'externalIO':0}))
`;

test('actual serialized init plan admits bounded MINI evidence while file, source, fixture, nonce and generation gates stay mandatory',()=>{
  const report=miniRelatedCountLiveReport(),plan=selectionCompatibilityPlan();
  assert.deepEqual(run(hostHarness,{report,plan,hostPlan:serializedInitPlan(plan,report),fixtures:selectionCompatibilityFixtureProof()}),
    {actualSerializedInitShape:true,savedBoundedLive:true,inheritedProofsMandatory:true,negativeCases:23,externalIO:0});
});

test('host identity matching cannot replace strict image files or accept a changed pinned profile',()=>{
  const plan=selectionCompatibilityPlan(),hostPlan=serializedInitPlan(plan,miniRelatedCountLiveReport());
  assert.deepEqual(run(String.raw`
import copy,importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin);plan=d['hostPlan'];image=d['plan']
assert h.selection_social_preview_family_host_plan(plan) is True
assert h.selection_sharing_compatibility_plan(plan) is False
assert h.selection_social_preview_family_source_proof_passed(h.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF,plan) is False
assert h.selection_social_preview_fixture_proof_passed(d['fixtures'],plan) is False
assert h.selection_sharing_compatibility_plan(image) is True
assert h.selection_social_preview_family_source_proof_passed(h.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF,image) is True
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
 assert h.selection_sharing_compatibility_plan({**image,'runtimeFiles':files}) is False
 assert h.selection_social_preview_family_source_proof_passed(h.SELECTION_SHARING_COMPATIBILITY_EXACT_SOURCE_PROOF,{**image,'runtimeFiles':files}) is False
 file_rejections+=1
for value in (None,[],False):assert h.selection_social_preview_family_host_plan(value) is False
print(json.dumps({'identityRejections':identity_rejections,'fileRejections':file_rejections,'strictImageAdmissionPreserved':True}))
`,{plan,hostPlan,fixtures:selectionCompatibilityFixtureProof()}),
  {identityRejections:16,fileRejections:6,strictImageAdmissionPreserved:true});
});
