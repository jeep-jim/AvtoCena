import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {japanMiniRelatedCountLiveAcceptancePassed} from '../scripts/catalog-next/japan-mini-related-count-live.mjs';
import {miniRelatedCountLiveReport} from './helpers/japan-mini-related-count-live-fixture.mjs';
import {JAPAN_MINI_RELATED_COUNT_CODE_PATHS,JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF}
  from '../scripts/catalog-next/japan-mini-related-count-code-scope.mjs';

const hostFile=fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url));
const hash=value=>createHash('sha256').update(value).digest('hex');
const plan={...JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF,mode:'code-update',codeScope:'catalog-japan-stability-v1',
  runtimeFiles:[...JAPAN_MINI_RELATED_COUNT_CODE_PATHS],acceptancePolicy:'japan-functional-observed-timing-v1',countAcceptance:'japan-source-count-v1'};
const fixtures={version:1,kind:'japan-mini-related-count-fixture-proof-v1',passed:true,runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  offlineFixtures:true,externalRequests:0,pageErrors:0,realMessengerDeliveryTested:false,
  reports:Object.fromEntries([
    ['city','prepared-china-detail-city-browser-v1',12,24],['sharing','dealer-selection-sharing-browser-v1',4,0],
    ['sanctions','japan-sanctions-guide-successor-browser-v1',4,28],['corrections','japan-mini-related-count-browser-v1',2,2],
  ].map(([name,contract,caseCount,screenshotCount])=>[name,{contract,caseCount,screenshotCount,bytes:100,
    sha256:hash('synthetic report '+name),screenshotManifestSha256:hash('synthetic image '+name)}]))};

function run(source,input){
  const result=spawnSync('python3',['-I','-B','-c',source,hostFile],{input:JSON.stringify(input),encoding:'utf8',timeout:20000});
  assert.equal(result.status,0,result.stderr);return JSON.parse(result.stdout);
}

test('independent Python and JS live admission agree on source proof, stale labels, exact route and bounded timing',()=>{
  const cases=[];
  const add=(name,change,expected=false)=>{const report=miniRelatedCountLiveReport();change(report);cases.push({name,report,expected});};
  add('valid fresh',()=>{},true);
  add('blocked decorative redirect',r=>{r.blockedRequests.redirect=1;},true);
  add('no arbitrary latency barrier',r=>{r.checks.cases.forEach((c,i)=>{c.durationMs=987654321+i;r.timings.samples[i].durationMs=c.durationMs;});},true);
  add('valid retained stale',r=>{for(const c of r.checks.cases){const at='2026-11-27T12:00:00.000Z';c.api.sourceCountSummary.observedAt=at;
    c.api.sourceCountSummary.sourceCountProof.sourceObservedAt=at;c.dom.observedAt=at;c.dom.status='stale';}},true);
  add('valid incomplete source scope',r=>{for(const c of r.checks.cases){c.api.sourceCountSummary.sourceScopeComplete=false;
    c.api.sourceCountSummary.sourceCountProof.sourceScopeComplete=false;c.api.sourceCountSummary.sourceCountProof.directoryComplete=false;
    c.dom.status='source';}},true);
  for(const [name,change] of [
    ['legacy root flag',r=>r.japanA4Power160ContinuationPassed=true],['legacy kind',r=>r.kind='catalog-japan-browser-v1'],
    ['wrong target',r=>r.checks.targetPath='/cars?market=japan&make=Audi&model=A4'],['viewport missing',r=>r.checks.cases.pop()],
    ['duplicate viewport',r=>r.checks.cases[1]=structuredClone(r.checks.cases[0])],
    ['scope changed',r=>r.checks.recommendationScope='all-markets'],['response fabricated',r=>r.checks.responseSubstitution=true],
    ['source count exact',r=>r.checks.cases[0].api.sourceCountSummary.upperBound=false],
    ['source count wrong query',r=>r.checks.cases[0].api.sourceCountSummary.sourceCountProof.requestedQueryHash='0'.repeat(64)],
    ['source count lost proof',r=>delete r.checks.cases[0].api.sourceCountSummary.sourceCountProof],
    ['stale type',r=>r.checks.cases[0].api.sourceCountSummary.stale='false'],
    ['stock unavailable',r=>r.checks.cases[0].api.stockTotal=null],['loaded contradictory',r=>r.checks.cases[0].api.loadedAuctionCount=9],
    ['wrong supplier brand',r=>r.checks.cases[0].api.sourceMake='MINI'],['bad label',r=>r.checks.cases[0].dom.countLabel='—'],
    ['false exact',r=>r.checks.cases[0].dom.exactCount=639017],['wrong preview',r=>r.checks.cases[0].dom.previewIdsSha256='0'.repeat(64)],
    ['different stock link',r=>r.checks.cases[0].dom.stockAllHref='/cars?market=japan'],
    ['heading BMW',r=>r.checks.cases[0].title='BMW MINI'],['source pair removed',r=>r.checks.cases[0].breadcrumb.href='/cars?market=japan&make=MINI'],
    ['pre-canonical brand link',r=>r.checks.cases[0].breadcrumb.href='/cars?market=japan&make=BMW&model=MINI'],
    ['canonical wrong model',r=>r.checks.cases[0].breadcrumb.href='/cars/japan/BMW/3%20SERIES'],
    ['canonical wrong make',r=>r.checks.cases[0].breadcrumb.href='/cars/japan/MINI/MINI'],
    ['canonical wrong market',r=>r.checks.cases[0].breadcrumb.href='/cars/china/BMW/MINI'],
    ['canonical unexpected city',r=>r.checks.cases[0].breadcrumb.href='/cars/japan/BMW/MINI?city=x'],
    ['pre-canonical stock link',r=>r.checks.cases[0].dom.stockAllHref='/cars?market=japan&stock=all'],
    ['canonical auction link',r=>r.checks.cases[0].dom.stockAllHref='/cars/japan?stock=auction'],
    ['canonical other stock market',r=>r.checks.cases[0].dom.stockAllHref='/cars/china?stock=all'],
    ['canonical stock unexpected city',r=>r.checks.cases[0].dom.stockAllHref='/cars/japan?stock=all&city=x'],
    ['failure identity cannot be accepted',r=>r.error={stage:'mini_related_390',code:'japan_mini_live_mini_dom',timeout:false,
      identityPredicates:{path:true,offerId:true,singleOfferMain:true,title:true,singleTitle:true,breadcrumbLabel:true,breadcrumbHref:false,breadcrumbText:true}}],
    ['health old runtime',r=>r.checks.health[1].releaseSha='0'.repeat(40)],
    ['health changed engine',r=>r.checks.health[0].calculationVersion='0'.repeat(64)],
    ['calendar invalid',r=>r.checkedAt='2026-02-30T12:00:00Z'],['nonISO date',r=>r.checkedAt='November 28 2026 12:00:00 GMT'],
    ['supplier API',r=>r.directSupplierApiRequests=1],['recalculation',r=>r.japanPreviewCalculationRequests=1],
    ['mutation flag boolean',r=>r.productionMutations=false],['page errors',r=>r.pageErrors=1],['negative redirect counter',r=>r.blockedRequests.redirect=-1],
    ['retired speed barrier',r=>r.speedGateRequired=true],['timing mismatch',r=>r.timings.samples[1].durationMs++],
    ['unbound observation',r=>r.checks.cases[0].dom.observedAt='2026-11-28T11:50:00Z'],
  ])add(name,change);
  add('expired source',r=>{for(const c of r.checks.cases){const at='2026-11-21T12:00:00.000Z';c.api.sourceCountSummary.observedAt=at;
    c.api.sourceCountSummary.sourceCountProof.sourceObservedAt=at;c.dom.observedAt=at;c.dom.status='stale';}});
  for(const c of cases)assert.equal(japanMiniRelatedCountLiveAcceptancePassed(c.report),c.expected,c.name);
  const result=run(`import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin)
for c in d:
 assert h.japan_mini_related_count_live_acceptance_passed(c['report']) is c['expected'],c['name']
print(json.dumps({'cases':len(d),'allAgreed':True}))`,cases);
  assert.deepEqual(result,{cases:cases.length,allAgreed:true});
});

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
def evidence(report_change=None,image_change=None,photo_change=None):
 with tempfile.TemporaryDirectory(prefix='mini-count-host-') as temporary:
  root=pathlib.Path(temporary);root.chmod(0o700)
  def regular(filename,maximum=None):
   info=filename.lstat()
   h.need(filename.resolve().is_relative_to(root) and stat.S_ISREG(info.st_mode) and info.st_nlink==1 and not filename.is_symlink(),'regular_file')
   if maximum is not None:h.need(info.st_size<=maximum,'file_size')
   return info
  h.regular=regular
  report=copy.deepcopy(d['report']);report['release']=d['plan']['runtimeSha']
  for row in report['checks']['health']:row['releaseSha']=report['release']
  plan={**d['plan'],'nonce':report['nonce'],'generationManifestSha256':report['generationManifestSha256']}
  image={**d['plan'],'japanMiniRelatedCountReviewedSource':copy.deepcopy(h.JAPAN_MINI_RELATED_COUNT_EXACT_SOURCE_PROOF),
   'japanMiniRelatedCountFixtures':copy.deepcopy(d['fixtures'])}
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
  details=h.json_bytes({'kind':'japan-code-browser-details-v1','release':plan['runtimeSha'],'nonce':plan['nonce'],'passed':True,
   'generationManifestSha256':plan['generationManifestSha256'],'precedingSpeedReportSha256':h.sha(speed),
   'countAcceptance':plan['countAcceptance'],'timingPolicy':h.JAPAN_OBSERVED_TIMING_POLICY,'speedGateRequired':False,
   'speedPassed':None,'timingObserved':True,'retainedChinaOraclePassed':True,'unrelatedBrowserBenchmarksExecuted':False,
   'oracleSha256':oracle,'serverTiming':server,'japanPhotoRetryReportBase64':encode(retry),'japanPhotoRetryReportSha256':h.sha(retry),
   'japanReportBase64':encode(speed),'japanReportSha256':h.sha(speed)})
  yield host,lambda:host.browser_evidence({'speedBase64':encode(speed),'detailsBase64':encode(details)})
with evidence() as (host,invoke):
 result=invoke();assert result['saved'] is True
 assert (host.directory/'BROWSER_SPEED.json').exists() and (host.directory/'BROWSER_DETAILS.json').exists()
def missing_image_proof(image):image.pop('japanMiniRelatedCountReviewedSource')
def wrong_image_proof(image):image['japanMiniRelatedCountReviewedSource']['runtimeDiffSha256']='0'*64
def missing_corrections(image):image['japanMiniRelatedCountFixtures']['reports'].pop('corrections')
def missing_city(image):image['japanMiniRelatedCountFixtures']['reports'].pop('city')
def missing_sharing(image):image['japanMiniRelatedCountFixtures']['reports'].pop('sharing')
def missing_sanctions(image):image['japanMiniRelatedCountFixtures']['reports'].pop('sanctions')
for change in (missing_image_proof,wrong_image_proof,missing_corrections,missing_city,missing_sharing,missing_sanctions):
 with evidence(image_change=change) as (host,invoke):
  refused(invoke,'japan_mini_related_count_fixture_binding');assert not (host.directory/'BROWSER_SPEED.json').exists()
def false_count(report):report['checks']['cases'][0]['dom']['displayTotal']+=1
def old_live_claim(report):report['japanA4Power160ContinuationPassed']=True
for change in (false_count,old_live_claim):
 with evidence(report_change=change) as (host,invoke):
  refused(invoke,'japan_mini_related_count_live_binding');assert not (host.directory/'BROWSER_SPEED.json').exists()
with evidence(photo_change=lambda fixture:fixture['recoveryChecks'].update(preHydrationFailure=False)) as (host,invoke):
 refused(invoke,'japan_photo_retry_fixture');assert not (host.directory/'BROWSER_SPEED.json').exists()
print(json.dumps({'savedBoundedLive':True,'inheritedProofsMandatory':True,'negativeCases':9,'externalIO':0}))
`;

test('host persists only exact bounded-live evidence and still requires image, R5, photo and complete fixture proofs',()=>{
  assert.deepEqual(run(hostHarness,{report:miniRelatedCountLiveReport(),plan,fixtures}),
    {savedBoundedLive:true,inheritedProofsMandatory:true,negativeCases:9,externalIO:0});
});
