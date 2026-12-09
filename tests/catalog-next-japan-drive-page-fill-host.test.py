"""Pure page-fill successor gates; no host, source or publication operations."""
import copy
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('page_fill_host', ROOT / 'scripts/catalog-next/release-host.py')
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)


def forbidden(*args, **kwargs):
    raise AssertionError('Host/network/write operations are forbidden in page-fill tests')


def plan():
    exact = host.JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF
    return {**{key: exact[key] for key in ('retainedRuntime', 'runtimeSha', 'runtimeTree', 'runtimeDiffSha256')},
            'codeScope': host.GEORGIA_LOCAL_CODE_SCOPE,
            'acceptancePolicy': host.GEORGIA_LOCAL_TIMING_POLICY,
            'runtimeFiles': sorted(host.JAPAN_DRIVE_PAGE_FILL_CODE_FILES)}


def receipt():
    value = plan()
    return dict(release=value['runtimeSha'], transition='code-update', codeScope=value['codeScope'],
                acceptancePolicy=value['acceptancePolicy'], retainedRuntimeSha=value['retainedRuntime'],
                retainedImageId=host.JAPAN_DRIVE_PAGE_FILL_RETAINED_IMAGE)


def knowledge(image):
    return dict(version=1, kind='georgia-accepted-bundled-knowledge-v1', runtimeSha=host.GEORGIA_BUNDLED_RUNTIME,
                runtimeTree=host.GEORGIA_BUNDLED_RUNTIME_TREE, imageId=image,
                gitInventorySha256=host.GEORGIA_BUNDLED_GIT_INVENTORY_SHA256, receiptSha256='a' * 64,
                files=250, bytes=1000, verifiedArchiveFiles=270, verifiedArchiveBytes=2000, archivesRead=7,
                rootFilesystemReadOnly=False, mountOverridesPresent=False, filesystemEqualityVerified=True)


def fixture():
    value = plan()
    return dict(version=1, kind='japan-drive-page-fill-fixtures-v1', mode='controlled-runtime-fixture',
                runtimeSha=value['runtimeSha'], runtimeTree=value['runtimeTree'],
                reviewedManifestSha256=host.JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF['manifestSha256'],
                runtimeDirty=False, baselineRef=None, passed=True,
                pagination=dict(reportSha256='a' * 64, metadataSha256='b' * 64, externalRequests=0,
                                unexpectedRequests=0, report=dict(version=2, kind='japan-pagination24-browser-v2',
                                passed=True, caseCount=12, widths=[390, 1440],
                                checks=dict.fromkeys(host.JAPAN_DRIVE_PAGE_FILL_PAGINATION_FLAGS, True))),
                recovery=dict(reportSha256='c' * 64, caseCount=2, widths=[390, 1440],
                              checks=dict.fromkeys(host.JAPAN_DRIVE_PAGE_FILL_RECOVERY_FLAGS, True),
                              externalRequests=0, unexpectedRequests=0,
                              screenshots=[dict(name=name, sha256='d' * 64, bytes=128, width=width,
                                                height=900, pngDecoded=True)
                                           for name, width in zip(host.JAPAN_DRIVE_PAGE_FILL_SCREENSHOTS,
                                                                  (390, 1440))]))


def live_report():
    value = dict(version=1, kind='japan-drive-live-v1', passed=True,
                 release=plan()['runtimeSha'], nonce='a' * 32, generationManifestSha256='b' * 64,
                 oracleSha256='c' * 64, checkedAt='2026-12-09T03:00:00.000Z', city='Новокузнецк',
                 viewports=[390, 1280], ownerScenarioPassed=True, imagesBlocked=True,
                 productionMutations=0, directSupplierApiRequests=0, unexpectedRequests=0,
                 apiRequests=5, siteRequests=10, elapsedMs=1000, driveCountIconPassed=True,
                 driveContinuationPassed=True, **dict.fromkeys(host.JAPAN_DRIVE_LIVE_FLAGS, True))
    value['queries'] = [dict(drive=drive, url=host.japan_drive_page_fill_catalog_url(drive), passed=True,
                             rows=24, idsSha256=digest * 64, sourceState='local_drive_selection',
                             sourceScopeComplete=True, countSummary=None, hasMore=True, total=None,
                             sourcePageSize=48, sourceReads=3, sourceFresh=True)
                        for drive, digest in (('awd', 'd'), ('fwd', 'e'))]
    value['browserObservations'] = [dict(label=label, width=width, drive=drive, rows=24,
                                         idsSha256=('e' if drive == 'fwd' else 'd') * 64,
                                         countStatus='partial', countLabel='', sourceTotal=None,
                                         marketTotal=None, iconRows=24)
                                   for label, drive in (('awd', 'awd'), ('fwd', 'fwd'), ('back', 'awd'))
                                   for width in (390, 1280)]
    value['continuation'] = dict(drive='awd', width=1280, clicked=True, firstRows=24, rows=48, uniqueIds=48,
                                 firstIdsSha256='d' * 64, idsSha256='f' * 64, apiIdsSha256='1' * 64,
                                 retainedPrefix=True, apiPage=2, apiRows=24, nextPage=3,
                                 queryPreserved=True, cursorMatched=True, total=None, sourceScopeComplete=True,
                                 countLabel='', sourceTotal=None, marketTotal=None, iconRows=48)
    cases = [('initial', 'goto-to-linked-cards', 1280,
              'https://avtocena.com/cars/japan?' + host.urlencode([('city', 'Новокузнецк')]), None, 24),
             ('awd', 'filter-click-to-correct-visible-cards', 1280, value['queries'][0]['url'], 'd' * 64, 24),
             ('fwd', 'goto-to-correct-visible-cards', 1280, value['queries'][1]['url'], 'e' * 64, 24),
             ('back', 'history-back-to-correct-visible-cards', 1280, value['queries'][0]['url'], 'd' * 64, 24),
             ('append', 'show-more-click-to-correct-visible-cards', 1280, value['queries'][0]['url'], 'f' * 64, 48)]
    value['interactionTimings'] = [dict(label=label, method=method, width=width, url=url, elapsedMs=500,
                                        rows=rows, **({'idsSha256': digest} if digest else {}))
                                  for label, method, width, url, digest, rows in cases]
    return value


class PageFillHostGates(unittest.TestCase):
    def setUp(self):
        for target, name in ((host, 'docker'), (host, 'health'), (host.subprocess, 'run'),
                             (host.socket, 'create_connection')):
            guard = patch.object(target, name, forbidden)
            guard.start()
            self.addCleanup(guard.stop)

    def test_native_binding_is_frozen_and_predecessors_are_preserved(self):
        self.assertTrue(host.japan_drive_page_fill_binding_ready(), 'Exact native freeze is required')
        self.assertTrue(host.japan_drive_count_binding_ready())
        self.assertTrue(host.japan_drive_binding_ready())
        self.assertEqual(host.JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF['runtimeSha'],
                         'cddbf8b56612f71b4a18f55417adde16704109ad')
        self.assertEqual(host.JAPAN_DRIVE_PAGE_FILL_RETAINED,
                         host.JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF['runtimeSha'])
        self.assertEqual(host.JAPAN_DRIVE_PAGE_FILL_RETAINED_IMAGE,
                         'sha256:97c51cdbbb1543d18f05f8ab7ac36dbc772d653b73c28ef27600b773b6793693')
        self.assertTrue(host.japan_drive_page_fill_plan(plan()))
        self.assertTrue(host.georgia_local_plan(plan()))
        self.assertTrue(host.japan_drive_family_plan(plan()))
        self.assertTrue(host.japan_shared_links_family_plan(plan()))
        self.assertTrue(host.georgia_recommendations_family_plan(plan()))
        self.assertEqual(host.georgia_profile_source(plan()), host.JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF)
        self.assertEqual(host.georgia_profile_retained_image(plan()), host.JAPAN_DRIVE_PAGE_FILL_RETAINED_IMAGE)
        self.assertTrue(host.georgia_local_source_passed(host.JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF, plan()))
        self.assertTrue(host.georgia_receipt_identity(receipt()))

    def test_foreign_identity_and_broader_scope_are_rejected(self):
        for changes in ({'runtimeSha': 'f' * 40}, {'runtimeTree': 'e' * 40},
                        {'retainedRuntime': host.JAPAN_DRIVE_COUNT_RETAINED},
                        {'runtimeDiffSha256': 'd' * 64}, {'countAcceptance': None},
                        {'acceptancePolicy': 'unreviewed'}, {'runtimeFiles': []},
                        {'runtimeFiles': plan()['runtimeFiles'] + ['apps/web/lib/data.ts']},
                        {'runtimeFiles': plan()['runtimeFiles'] * 2}):
            with self.subTest(changes=changes):
                self.assertFalse(host.japan_drive_page_fill_plan({**plan(), **changes}))
                self.assertFalse(host.georgia_local_plan({**plan(), **changes}))
        for changes in ({'release': host.JAPAN_DRIVE_PAGE_FILL_RETAINED},
                        {'retainedImageId': host.JAPAN_DRIVE_COUNT_RETAINED_IMAGE},
                        {'retainedRuntimeSha': host.JAPAN_DRIVE_COUNT_RETAINED},
                        {'countAcceptance': None}):
            with self.subTest(changes=changes):
                self.assertFalse(host.japan_drive_page_fill_receipt({**receipt(), **changes}))

    def test_unbound_successor_closes_without_disabling_historical_count(self):
        exact = copy.deepcopy(host.JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF)
        for field, value in (('runtimeSha', None), ('runtimeTree', 'PENDING_NATIVE_FREEZE'),
                             ('manifestSha256', '0' * 64), ('version', True), ('files', 0)):
            changed = {**exact, field: value}
            with self.subTest(field=field), patch.object(host, 'JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF', changed):
                self.assertFalse(host.japan_drive_page_fill_binding_ready())
                self.assertFalse(host.japan_drive_page_fill_plan(plan()))
                self.assertTrue(host.japan_drive_count_binding_ready())
        for field in ('JAPAN_DRIVE_PAGE_FILL_RETAINED_IMAGE', 'JAPAN_DRIVE_PAGE_FILL_RETAINED_PRICING_DIFF'):
            with self.subTest(field=field), patch.object(host, field, None):
                self.assertFalse(host.japan_drive_page_fill_binding_ready())
                self.assertFalse(host.japan_drive_page_fill_receipt(receipt()))
                self.assertTrue(host.japan_drive_count_binding_ready())

    def test_new_retained_image_requires_the_complete_successor_binding(self):
        value = knowledge(host.JAPAN_DRIVE_PAGE_FILL_RETAINED_IMAGE)
        self.assertEqual(host.checked_georgia_bundled_knowledge(value), value)
        with patch.object(host, 'JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF',
                          {**host.JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF, 'runtimeSha': None}):
            with self.assertRaises(host.ReleaseError):
                host.checked_georgia_bundled_knowledge(value)
            historical = knowledge(host.JAPAN_DRIVE_COUNT_RETAINED_IMAGE)
            self.assertEqual(host.checked_georgia_bundled_knowledge(historical), historical)

    def test_fixture_requires_actual_binding_and_both_complete_browser_reports(self):
        self.assertTrue(host.japan_drive_page_fill_fixture_passed(fixture(), plan()))
        changes = [
            (('runtimeSha',), host.JAPAN_DRIVE_PAGE_FILL_RETAINED),
            (('runtimeTree',), 'e' * 40),
            (('reviewedManifestSha256',), host.JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF['manifestSha256']),
            (('runtimeDirty',), True), (('baselineRef',), 'HEAD~1'),
            (('version',), True), (('extra',), True),
            (('pagination', 'metadataSha256'), None),
            (('pagination', 'externalRequests'), 1),
            (('pagination', 'unexpectedRequests'), False),
            (('pagination', 'report', 'version'), 1),
            (('pagination', 'report', 'caseCount'), 8),
            (('pagination', 'report', 'widths'), [390, 1280]),
            (('pagination', 'report', 'checks', 'knownBeforeUnknown'), False),
            (('pagination', 'report', 'checks', 'extra'), True),
            (('recovery', 'caseCount'), 1),
            (('recovery', 'externalRequests'), 1),
            (('recovery', 'checks', 'unknownTotalPreserved'), False),
            (('recovery', 'checks', 'singleNavigation'), False),
            (('recovery', 'screenshots', 0, 'bytes'), 24),
            (('recovery', 'screenshots', 1, 'pngDecoded'), False),
            (('recovery', 'screenshots', 1, 'height'), 16001),
            (('recovery', 'screenshots', 0, 'extra'), True),
        ]
        for trail, wrong in changes:
            changed = fixture()
            target = changed
            for key in trail[:-1]:
                target = target[key]
            target[trail[-1]] = wrong
            with self.subTest(trail=trail):
                self.assertFalse(host.japan_drive_page_fill_fixture_passed(changed, plan()))
        missing = fixture()
        del missing['recovery']
        self.assertFalse(host.japan_drive_page_fill_fixture_passed(missing, plan()))

    def test_live_requires_the_owner_scenario_and_exact_fresh_source_batch(self):
        bound = {**plan(), 'nonce': 'a' * 32, 'generationManifestSha256': 'b' * 64}
        validate = lambda value: host.japan_drive_live_passed(value, bound, 'c' * 64)
        self.assertTrue(validate(live_report()))
        changes = [
            (('city',), 'Владивосток'), (('ownerScenarioPassed',), False), (('imagesBlocked',), False),
            (('queries', 0, 'url'), host.japan_drive_catalog_url('awd')),
            (('queries', 0, 'sourcePageSize'), 24), (('queries', 1, 'sourceReads'), 9),
            (('queries', 1, 'sourceReads'), 0), (('queries', 0, 'sourceFresh'), False),
            (('queries', 0, 'rows'), 23), (('queries', 1, 'hasMore'), False),
            (('continuation', 'retainedPrefix'), False), (('continuation', 'uniqueIds'), 47),
            (('interactionTimings', 0, 'method'), 'response-headers-only'),
            (('interactionTimings', 1, 'idsSha256'), 'e' * 64),
            (('interactionTimings', 2, 'elapsedMs'), -1),
            (('interactionTimings', 2, 'elapsedMs'), float('nan')),
            (('interactionTimings', 3, 'url'), host.japan_drive_catalog_url('awd')),
            (('interactionTimings', 3, 'elapsedMs'), 1001),
            (('interactionTimings', 4, 'rows'), 24),
            (('interactionTimings', 4, 'extra'), True),
        ]
        for trail, wrong in changes:
            changed = live_report()
            target = changed
            for key in trail[:-1]:
                target = target[key]
            target[trail[-1]] = wrong
            with self.subTest(trail=trail):
                self.assertFalse(validate(changed))
        missing = live_report()
        missing['interactionTimings'].pop()
        self.assertFalse(validate(missing))
        # Functional acceptance observes the timings. Only the existing whole
        # observer deadline is enforced; no new per-action speed gate is added.
        slower = live_report()
        slower['elapsedMs'] = 170000
        slower['interactionTimings'][1]['elapsedMs'] = 140000
        self.assertTrue(validate(slower))


if __name__ == '__main__':
    unittest.main()
