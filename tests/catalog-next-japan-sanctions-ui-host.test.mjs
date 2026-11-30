import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {JAPAN_SANCTIONS_UI_CODE_PATHS, JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF,
  JAPAN_SANCTIONS_UI_RETAINED_RUNTIME, JAPAN_SANCTIONS_UI_RETAINED_IMAGE}
  from '../scripts/catalog-next/japan-sanctions-ui-code-scope.mjs';
import {STRICT_NUMERIC_COUNT_UI_CODE_PATHS, STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF}
  from '../scripts/catalog-next/strict-numeric-count-ui-code-scope.mjs';
import {sourcePriceOrderReport} from './helpers/japan-source-price-order-report-fixture.mjs';
import {verifyJapanCrossoverAppend} from '../scripts/catalog-next/japan-crossover-browser.mjs';

const hostFile = fileURLToPath(new URL('../scripts/catalog-next/release-host.py', import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const sanctionsUi = {contract: 'japan-sanctions-ui-browser-v1', detail: {
  standalonePowerDuplicateAbsent: true, powerEditorPreserved: true, powerEditorEditable: true,
  powerKind: 'supplier-preview', expectedEditorHp: 150, editorHp: 150, supplierHp: 150,
  supplierPreviewEligible: true,
}};

// Synthetic offline evidence only. These tests never create a browser, request a
// supplier, or claim that fixture timestamps/counts came from a live release.
function numericReport() {
  const report = sourcePriceOrderReport();
  const countUis = [report.checks.sourceCount.ui, ...report.checks.priceSort.counts.map(row => row.ui),
    ...report.checks.priceSort.checks.flatMap(row => [row.initialCount, row.finalCount])];
  for (const ui of countUis) ui.label = ui.label.replace(/^В базе аукционов: /, '');
  const rows = Array.from({length: 48}, (_, i) => ({id: 'ajes-stats-strict-offline-' + i,
    bodyType: 'suv', powerHp: i < 30 ? 150 : null}));
  const items = rows.slice(24).map(row => ({id: row.id, market: 'japan', bodyType: 'suv',
    ...(row.powerHp === null ? {japanPowerUnknown: true}
      : {japanSupplierPower: {offerId: row.id, hp: row.powerHp, unit: 'hp', source: 'ajes_pw'}})}));
  const cursor = 'j2.k.2.0.2.' + hash('crossover') + '.' + hash('epoch') + '.-';
  const page = {observedAt: '2026-11-28T11:59:00.000Z', sourcePages: 1,
    receiptsSha256: hash('receipts'), sourceReceiptsFresh: true, shown: 24};
  const crossover = {contract: 'japan-crossover-power160-browser-v1', city: 'Новокузнецк',
    bodyType: 'suv', powerTo: 160, documentStatus: 200, ...verifyJapanCrossoverAppend({before: rows.slice(0, 24), items, after: rows}),
    firstPage: {...page, kind: 'rendered-ssr', page: 1, afterSha256: hash(''), ssrBindingMatched: true},
    nextPage: {...page, kind: 'append-api', status: 200, stale: false, partial: false, interrupted: false, total: null},
    cursor, continuationCursor: cursor, sameFilter: true, cityPreserved: true, bodyControlPreserved: true,
    powerControlPreserved: true, followedEmittedCursor: true, explicitApiReads: 0, ordinaryAppendRequests: 1,
    liveExhaustiveScan: false, pageErrors: 0, alerts: 0};
  report.checks.crossoverPower160 = crossover;
  const catalog = {...structuredClone(crossover), contract: 'japan-catalog-ui-browser-v1', make: 'Audi',
    brandSelectedThroughLogo: true, japanSelectedThroughUi: true, powerSelectedThroughUi: true,
    canonicalSelection: true, uniqueBrandChips: true, allMakesAudi: true, failedSearchResponses: 0, nextCursor: null};
  Object.assign(catalog.nextPage, {scanLimited: false, selectionIncomplete: false});
  catalog.layout = {contract: 'rendered-catalog-grid-v1', cards: 48, batches: 2, nonzeroCards: 48,
    blankChildren: 0, holes: 0, photoRegions: 48, blankPhotoRegions: 0, boundedScrolls: 16,
    photoAvailabilityDiagnosticOnly: true, photos: {decoded: 48, placeholder: 0, pending: 0, failed: 0}};
  catalog.directory = [{brand: 'Audi', slug: 'audi', status: 'checked', occurrences: 1,
    labelCanonical: true, hrefCanonical: true, logoCanonical: true, decoded: true},
  {brand: 'Mercedes-Benz', slug: 'mercedes-benz', status: 'absent'}, {brand: 'Alfa Romeo', slug: 'alfa-romeo', status: 'absent'}];
  catalog.aggregate = {total: 1020, sectionSum: 1020, precision: 'source-upper-bound', numericLabel: true,
    sourcePrecisionPreserved: true, exactAdmittedTotalClaimed: false, sections: [
      {market: 'japan', total: 1000, precision: 'source-upper-bound', numericLabel: true, sourceCount: {
        status: 'bounded', sourceTotal: 1000, requestedQueryHash: hash(JSON.stringify({city: 'Новокузнецк', make: 'Audi', market: 'japan'})),
        observedAt: page.observedAt, loadedCount: 6, proofKind: 'japan-source-count'}},
      {market: 'china', total: 20, precision: 'exact', numericLabel: true}]};
  report.checks.catalogUi = catalog;
  report.checks.priceSort.priceDisplay = 'japan-rub-primary-price-v1';
  for (const row of report.checks.priceSort.checks) row.rubPriceDisplay = Object.fromEntries(
    [['initial', 24], ['final', 48]].map(([key, shown]) => [key, {shown, sourceAttributeOnly: true,
      oneVisibleRubPricePerCard: true, visibleYenPrices: 0, minimumFontPx: 22, minimumFontWeight: 600,
      rubPricesSha256: hash('rub:' + row.sort + ':' + key)}]));
  for (const key of ['passed', 'japanFreshnessPassed', 'japanPowerApiPassed', 'japanUiPassed',
    'japanVisibilityPassed', 'readOnlyBrowserFence', 'japanPetrolPowerUiPassed', 'japanDetailPowerInputPassed',
    'japanDeliveredCalculationPassed', 'japanFullPagesPassed', 'japanPagination24Passed', 'japanCatalogWarningRemovedPassed',
    'japanModelSelectionPassed', 'japanCombinedFiltersPassed', 'japanRelatedCardsPassed', 'japanVehiclePolicyPassed',
    'japanPowerOrderPassed', 'japanBrandDirectoryPassed', 'japanNumericCountRequired', 'japanCatalogUiRequired',
    'japanCatalogUiPassed', 'japanCrossoverPower160Required', 'japanCrossoverPower160Passed',
    'japanRubPriceDisplayRequired', 'japanRubPriceDisplayPassed']) report[key] = true;
  Object.assign(report, {productionMutations: 0, directSupplierApiRequests: 0, japanPreviewCalculationRequests: 1});
  return report;
}

const harness = String.raw`
import base64,contextlib,copy,importlib.util,json,pathlib,stat,sys,tempfile
s=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
data=json.load(sys.stdin);case=sys.argv[2]
def forbidden(*a,**k):raise AssertionError('external I/O forbidden')
m.socket.socket=forbidden;m.subprocess.run=forbidden;m.health=forbidden;m.command=forbidden;m.docker=forbidden
def refused(fn,code):
 try:fn()
 except m.ReleaseError as error:assert str(error)=='china_host_'+code,str(error)
 else:raise AssertionError('required rejection: '+code)
def encode(raw):return base64.b64encode(raw).decode()
def profile_plan(sanctions):
 proof=m.JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF if sanctions else m.STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF
 files=m.JAPAN_SANCTIONS_UI_CODE_FILES if sanctions else m.STRICT_NUMERIC_COUNT_UI_CODE_FILES
 return {**proof,'mode':'code-update','codeScope':m.JAPAN_STABILITY_CODE_SCOPE,'runtimeFiles':sorted(files),
  'acceptancePolicy':m.JAPAN_OBSERVED_TIMING_POLICY,'countAcceptance':m.JAPAN_SOURCE_COUNT_POLICY}
original=(copy.deepcopy(m.STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF),set(m.STRICT_NUMERIC_COUNT_UI_CODE_FILES),m.STRICT_NUMERIC_COUNT_UI_RETAINED,m.STRICT_NUMERIC_COUNT_UI_RETAINED_IMAGE)
assert original[0]==data['historicalProof'] and sorted(original[1])==data['historicalFiles']
assert m.strict_numeric_count_ui_source_proof_passed(original[0],profile_plan(False))
def bind_simulated_sanctions():
 # In-memory test identity only; the repository's release constants are untouched.
 m.JAPAN_SANCTIONS_UI_CODE_FILES.clear();m.JAPAN_SANCTIONS_UI_CODE_FILES.add('tests/offline-sanctions-ui-display.test.ts')
 m.JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF.clear()
 m.JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF.update(version=1,kind='japan-sanctions-ui-source-v1',
  retainedRuntime=m.JAPAN_SANCTIONS_UI_RETAINED,runtimeSha='1'*40,runtimeTree='2'*40,
  runtimeDiffSha256='3'*64,manifestSha256='4'*64,files=1)
 assert m.japan_sanctions_ui_binding_ready()
 assert m.japan_sanctions_ui_source_proof_passed(m.JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF,profile_plan(True))

@contextlib.contextmanager
def evidence(sanctions=True, change=None, photo_change=None):
 with tempfile.TemporaryDirectory(prefix='sanctions-ui-host-') as temporary:
  root=pathlib.Path(temporary);root.chmod(0o700)
  def regular(filename,maximum=None):
   info=filename.lstat()
   m.need(filename.resolve().is_relative_to(root) and stat.S_ISREG(info.st_mode) and info.st_nlink==1 and not filename.is_symlink(),'regular_file')
   if maximum is not None:m.need(info.st_size<=maximum,'file_size')
   return info
  m.regular=regular
  plan={**profile_plan(sanctions),'nonce':'c'*32,'generationManifestSha256':'d'*64}
  image=m.json_bytes({'runtimeFiles':plan['runtimeFiles'],'countAcceptance':plan['countAcceptance']})
  oracle=m.sha(b'offline oracle')
  plan['files']=[{'name':'image-receipt.json','bytes':len(image),'sha256':m.sha(image)},
   {'name':'acceptance.json','sha256':oracle}]
  m.new_file(root/'image-receipt.json',image);server={'observed':True};m.new_file(root/'SERVER_TIMING.json',m.json_bytes(server))
  host=m.Host.__new__(m.Host);host.plan=plan;host.directory=root;host.switched=True;host.accepted=False
  host.verdict_deadline=m.time.monotonic()+60;host.verify_candidate=lambda:None
  timing={'timingPolicy':m.JAPAN_OBSERVED_TIMING_POLICY,'speedGateRequired':False,'speedPassed':None,'timingObserved':True}
  report=copy.deepcopy(data['report']);report.update(version=1,kind='catalog-japan-browser-v1',codeScope=plan['codeScope'],
   release=plan['runtimeSha'],nonce=plan['nonce'],generationManifestSha256=plan['generationManifestSha256'],oracleSha256=oracle,**timing)
  report['japanNumericLabelOnlyRequired']=True
  if sanctions:
   report['japanSanctionsUiRequired']=True
   report['japanSanctionsUiPassed']=True
   report['checks']['sanctionsUi']=copy.deepcopy(data['sanctionsUi'])
  if change:change(report)
  retry_value={'version':1,'kind':'japan-photo-retry-browser-v1','passed':True,'widths':[1440,390],'caseCount':12,
   'checks':{key:True for key in ('transientRecovery','persistentFailureBound','sourceChangeCancellation','unmountCancellation',
    'exactUrl','noExternalRequests','protectedPhotoPreserved','lazyLoadRecovery')},'recoveryCaseCount':8,
   'recoveryChecks':{key:True for key in ('preHydrationFailure','manualRetry','decodedPreview','onlineBound')}}
  if photo_change:photo_change(retry_value)
  fixture=m.json_bytes(retry_value)
  retry=m.json_bytes({'version':1,'kind':'japan-photo-retry-proof-v1','codeScope':plan['codeScope'],'release':plan['runtimeSha'],
   'nonce':plan['nonce'],'checkedAt':'2026-11-28T12:00:00.000Z','oracleSha256':oracle,'fixtureBase64':encode(fixture),
   'fixtureSha256':m.sha(fixture),'passed':True,'directSupplierRequests':0,'productionMutations':0})
  speed=m.json_bytes(report)
  details=m.json_bytes({'kind':'japan-code-browser-details-v1','release':plan['runtimeSha'],'nonce':plan['nonce'],'passed':True,
   'generationManifestSha256':plan['generationManifestSha256'],'precedingSpeedReportSha256':m.sha(speed),
   'countAcceptance':plan['countAcceptance'],**timing,'retainedChinaOraclePassed':True,'unrelatedBrowserBenchmarksExecuted':False,
   'serverTiming':server,'japanPhotoRetryReportBase64':encode(retry),'japanPhotoRetryReportSha256':m.sha(retry),
   'japanReportBase64':encode(speed),'japanReportSha256':m.sha(speed)})
  yield host,lambda:host.browser_evidence({'speedBase64':encode(speed),'detailsBase64':encode(details)})

if case=='parity_pending':
 assert m.JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF==data['sanctionsProof']
 assert sorted(m.JAPAN_SANCTIONS_UI_CODE_FILES)==data['sanctionsFiles']
 assert m.JAPAN_SANCTIONS_UI_RETAINED==data['retained']==original[0]['runtimeSha']
 assert m.JAPAN_SANCTIONS_UI_RETAINED_IMAGE==data['retainedImage']
 assert m.japan_sanctions_ui_binding_ready()
 assert m.japan_sanctions_ui_source_proof_passed(m.JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF,profile_plan(True))
 assert len(m.JAPAN_SANCTIONS_UI_CODE_FILES)==11
 # Exercise pending admission even after the real profile is frozen.
 m.JAPAN_SANCTIONS_UI_CODE_FILES.clear()
 for key in ('runtimeSha','runtimeTree','runtimeDiffSha256','manifestSha256'):m.JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF[key]=None
 m.JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF['files']=0
 assert not m.japan_sanctions_ui_binding_ready()
 assert not m.japan_sanctions_ui_source_proof_passed(m.JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF,profile_plan(True))
 refused(lambda:m.checked_japan_stability_image_files([],True,m.JAPAN_SANCTIONS_UI_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY),'code_image_receipt')
 m.JAPAN_SANCTIONS_UI_CODE_FILES.add('tests/offline-sanctions-ui-display.test.ts')
 m.JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF['files']=1
 refused(lambda:m.checked_japan_stability_image_files(sorted(m.JAPAN_SANCTIONS_UI_CODE_FILES),True,
  m.JAPAN_SANCTIONS_UI_RETAINED,m.JAPAN_SOURCE_COUNT_POLICY),'code_japan_sanctions_ui_unbound')
 refused(lambda:m.validate_plan(profile_plan(True)),'count_acceptance_scope')
elif case=='exact_source':
 assert m.japan_sanctions_ui_binding_ready()
 proof=copy.deepcopy(m.JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF);plan=profile_plan(True)
 assert m.japan_sanctions_ui_source_proof_passed(proof,plan)
 for key,value in (('runtimeSha','a'*40),('runtimeTree','b'*40),('runtimeDiffSha256','c'*64),
                  ('retainedRuntime',m.STRICT_NUMERIC_COUNT_UI_RETAINED)):
  assert not m.japan_sanctions_ui_source_proof_passed(proof,{**plan,key:value}),key
 for key,value in (('version',True),('kind','strict-numeric-count-ui-source-v1'),('files',True),('manifestSha256','a'*64)):
  assert not m.japan_sanctions_ui_source_proof_passed({**proof,key:value},plan),key
 assert not m.japan_sanctions_ui_source_proof_passed({**proof,'unreviewed':True},plan)
 for change in ({'runtimeFiles':[]},{'runtimeFiles':plan['runtimeFiles']*2},
                {'runtimeFiles':plan['runtimeFiles']+['apps/web/lib/catalog/live-business-pricing.ts']},
                {'acceptancePolicy':None},{'countAcceptance':None},{'codeScope':'catalog-japan-other'}):
  assert not m.japan_sanctions_ui_source_proof_passed(proof,{**plan,**change}),change
 assert not m.strict_numeric_count_ui_source_proof_passed(proof,plan)
 assert not m.japan_sanctions_ui_source_proof_passed(original[0],profile_plan(False))
elif case=='capability':
 bind_simulated_sanctions()
 for sanctions in (True,False):
  values=(True,) if sanctions else (None,)
  for value in values:
   def change(report):
    if value is None:report.pop('japanSanctionsUiRequired',None)
    else:report['japanSanctionsUiRequired']=value
   with evidence(sanctions,change) as (host,submit):
    assert submit()['saved'] is True
    assert (host.directory/'BROWSER_SPEED.json').is_file() and (host.directory/'BROWSER_DETAILS.json').is_file()
  values=(None,False,'true',1) if sanctions else (True,False,'false',0)
  for value in values:
   def change(report):
    if value is None:report.pop('japanSanctionsUiRequired',None)
    else:report['japanSanctionsUiRequired']=value
   with evidence(sanctions,change) as (host,submit):
    refused(submit,'japan_sanctions_ui_binding')
    assert not (host.directory/'BROWSER_SPEED.json').exists() and not (host.directory/'BROWSER_DETAILS.json').exists()
 for change in (lambda report:report.update(japanSanctionsUiPassed=False),
                lambda report:report.update(japanSanctionsUiPassed=True),
                lambda report:report['checks'].update(sanctionsUi=copy.deepcopy(data['sanctionsUi']))):
  with evidence(False,change) as (host,submit):
   refused(submit,'japan_sanctions_ui_binding')
   assert not (host.directory/'BROWSER_SPEED.json').exists()
elif case=='detail_contract':
 bind_simulated_sanctions()
 accepted=[{},
  {'powerKind':'local','expectedEditorHp':145,'editorHp':145,'supplierPreviewEligible':False},
  {'powerKind':'local','expectedEditorHp':145,'editorHp':145,'supplierPreviewEligible':True},
  {'powerKind':'unseeded','expectedEditorHp':None,'editorHp':None,'supplierPreviewEligible':False},
  {'powerKind':'unseeded','expectedEditorHp':None,'editorHp':170,'supplierPreviewEligible':False},
  {'powerKind':'unseeded','expectedEditorHp':None,'editorHp':None,'supplierHp':None,'supplierPreviewEligible':False}]
 for detail in accepted:
  with evidence(change=lambda report:report['checks']['sanctionsUi']['detail'].update(detail)) as (host,submit):
   assert submit()['saved'] is True
 invalid=[{'standalonePowerDuplicateAbsent':False},{'powerEditorPreserved':False},{'powerEditorEditable':False},
  {'powerKind':'invented'},{'powerKind':'unseeded'},{'supplierPreviewEligible':False},
  {'supplierPreviewEligible':1},{'supplierHp':None},{'supplierHp':True},{'supplierHp':0},
  {'supplierHp':150.5},{'supplierHp':9007199254740992},
  {'expectedEditorHp':149},{'expectedEditorHp':None},{'expectedEditorHp':'150'},{'expectedEditorHp':True},
  {'editorHp':None},{'editorHp':149},{'editorHp':0},{'editorHp':'150'},{'editorHp':False},
  {'powerKind':'local','expectedEditorHp':None},{'powerKind':'unseeded','expectedEditorHp':None},
  {'powerKind':'unseeded','supplierPreviewEligible':False},{'unreviewed':True}]
 for detail in invalid:
  with evidence(change=lambda report:report['checks']['sanctionsUi']['detail'].update(detail)) as (host,submit):
   refused(submit,'japan_sanctions_ui_binding')
   assert not (host.directory/'BROWSER_SPEED.json').exists()
 for change in (lambda report:report.update(japanSanctionsUiPassed=False),
                lambda report:report['checks']['sanctionsUi'].update(contract='old-detail-contract'),
                lambda report:report['checks']['sanctionsUi'].update(unreviewed=True),
                lambda report:report['checks']['sanctionsUi']['detail'].pop('powerEditorEditable')):
  with evidence(change=change) as (host,submit):
   refused(submit,'japan_sanctions_ui_binding')
 report=copy.deepcopy(data['report']);report.update(japanSanctionsUiRequired=True,japanSanctionsUiPassed=True,japanNumericLabelOnlyRequired=True)
 report['checks']['sanctionsUi']=copy.deepcopy(data['sanctionsUi'])
 for value in (float('nan'),float('inf'),10**400):
  invalid_report=copy.deepcopy(report);invalid_report['checks']['sanctionsUi']['detail']['editorHp']=value
  assert not m.japan_sanctions_ui_acceptance_passed(invalid_report)
elif case=='inherited_gates':
 bind_simulated_sanctions()
 changes=[(lambda report:report.update(japanNumericLabelOnlyRequired=False),'japan_numeric_label_only_binding'),
  (lambda report:report.update(japanNumericCountRequired=False),'japan_numeric_count_binding'),
  (lambda report:report['checks']['sourceCount']['ui'].update(label='По последним данным: 1 234'),'japan_browser_binding'),
  (lambda report:report['checks']['sourceCount']['summary'].update(stale=True),'japan_browser_binding'),
  (lambda report:report['checks']['sourceCount']['ui'].update(observedAt='2026-11-28T11:58:00.000Z'),'japan_browser_binding'),
  (lambda report:report.update(japanA4Power160ContinuationPassed=False),'japan_browser_binding'),
  (lambda report:report['checks']['priceSort'].update(sourcePriceOrderAcrossPages=False),'japan_browser_binding'),
  (lambda report:report['checks']['priceSort']['checks'][0]['rubPriceDisplay']['initial'].update(visibleYenPrices=1),'japan_rub_price_binding'),
  (lambda report:report['checks']['crossoverPower160'].update(ordinaryAppendRequests=0),'japan_browser_binding'),
  (lambda report:report['checks']['catalogUi']['layout'].update(holes=1),'japan_catalog_ui_binding')]
 for change,code in changes:
  with evidence(change=change) as (host,submit):
   refused(submit,code)
   assert not (host.directory/'BROWSER_SPEED.json').exists() and not (host.directory/'BROWSER_DETAILS.json').exists()
 with evidence(photo_change=lambda fixture:fixture['recoveryChecks'].update(manualRetry=False)) as (host,submit):
  refused(submit,'japan_photo_retry_fixture')
  assert not (host.directory/'BROWSER_SPEED.json').exists() and not (host.directory/'BROWSER_DETAILS.json').exists()
else:raise AssertionError('unknown scenario')
assert original==(m.STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF,m.STRICT_NUMERIC_COUNT_UI_CODE_FILES,m.STRICT_NUMERIC_COUNT_UI_RETAINED,m.STRICT_NUMERIC_COUNT_UI_RETAINED_IMAGE)
assert m.strict_numeric_count_ui_source_proof_passed(original[0],profile_plan(False))
print('ok')
`;

for (const [name, scenario] of [
  ['bound sanctions host constants match JS and incomplete identities fail closed without changing release79 proof', 'parity_pending'],
  ['exact sanctions source admission rejects wrong identities, manifests, policies and historical proof borrowing', 'exact_source'],
  ['real host report ingestion requires sanctions capability only for the exact sanctions profile', 'capability'],
  ['sanctions detail proof preserves editable power without requiring ineligible hybrid or EV supplier PW', 'detail_contract'],
  ['sanctions capability retains strict numeric, source freshness, continuation, price, crossover, layout and photo gates', 'inherited_gates'],
]) test(name, () => {
  const result = spawnSync('python3', ['-I', '-B', '-c', harness, hostFile, scenario], {
    input: JSON.stringify({report: numericReport(), sanctionsUi, sanctionsProof: JAPAN_SANCTIONS_UI_EXACT_SOURCE_PROOF,
      sanctionsFiles: JAPAN_SANCTIONS_UI_CODE_PATHS, retained: JAPAN_SANCTIONS_UI_RETAINED_RUNTIME,
      retainedImage: JAPAN_SANCTIONS_UI_RETAINED_IMAGE, historicalProof: STRICT_NUMERIC_COUNT_UI_EXACT_SOURCE_PROOF,
      historicalFiles: STRICT_NUMERIC_COUNT_UI_CODE_PATHS}),
    encoding: 'utf8', timeout: 15000, maxBuffer: 1024 * 1024,
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.stdout.trim(), 'ok');
});
