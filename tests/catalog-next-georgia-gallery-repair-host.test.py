"""Offline metadata tests for the one reviewed gallery repair.

The small field/presentation objects are explicit synthetic metadata fixtures.
These tests do not claim to replay the real source journal or its SQLite files.
The repair builder/verifier tests own that separate proof.
"""
import copy
import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('gallery_repair_host', ROOT / 'scripts/catalog-next/release-host.py')
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)
PLAN = json.loads((ROOT / '.github/operations/catalog-next/georgia-gallery-repair-preparation-plan.json').read_text())
FIELD = json.loads((ROOT / '.github/operations/catalog-next/georgia-gallery-preparation-plan.json').read_text())['parent']


def fixture():
    parent = copy.deepcopy(PLAN['parent'])
    field_pin = dict(name='FIELD_ENRICHMENT.json', bytes=20, sha256='a' * 64)
    field = dict(version=1, kind='georgia-saved-field-derivative-v1', evidence=field_pin)
    presentation = dict(version=1, kind='synthetic-presentation-for-metadata-test')
    evidence = dict(name='GALLERY_ENRICHMENT.json', bytes=30, sha256='b' * 64)
    photo = dict(name='PHOTO_GALLERY_SOURCE.ndjson', bytes=1011436886,
                 sha256='d4d0fa8af957256c12d7103f71551769f40fad4b54d6cc43fa29876d25c0f26a')
    coverage = dict(eligibleRows=14600, attemptedRows=14600, completeRows=14577,
                    unavailableRows=0, transportFailureRows=0, challengeRows=0,
                    httpFailureRows=10, parseFailureRows=13, unattemptedRows=0,
                    changedRows=60, retainedRows=23, images=210279,
                    fullCensus=True, galleryCoverageComplete=False)
    enrichment = dict(version=2, kind='georgia-saved-gallery-repair-v2', parent=parent,
                      fieldParent=copy.deepcopy(FIELD), fieldGenerationId=FIELD['generationId'],
                      evidence=evidence, photoSource=photo, coverage=coverage, fieldEvidence=field_pin,
                      inheritedFieldSha256=host.sha(host.json_bytes(field)),
                      inheritedPresentationSha256=host.sha(host.json_bytes(presentation)),
                      parentGalleryEvidenceSha256='54622d771aa006e25f96596522b639c31166e7eee96e162a3d2ecf342fe8b1fa',
                      selectionPlanSha256=PLAN['selectionPlanSha256'], allNonImageFieldsPreserved=True,
                      pricingInputsPreserved=True, sourceAndPricingDatesPreserved=True)
    manifest = dict(sourceRows=14600, rows=14600, sourceObservedAt=parent['sourceObservedAt'],
                    pricingAsOf=parent['pricingAsOf'], pricingRuntimeSha=parent['runtimeSha'],
                    source=dict(sourceRoot=parent['sourceRoot'], sourceCollectionSha=parent['sourceReceiptSha256']),
                    fieldEnrichment=field, presentationEnrichment=presentation, galleryEnrichment=enrichment,
                    files=dict(galleryEnrichment=evidence, photoGallerySource=photo, fieldEnrichment=field_pin))
    target = dict(generationId='gen_georgia_77002_1', manifestSha256='c' * 64)
    return manifest, target


class GalleryRepairMetadata(unittest.TestCase):
    def refused(self, manifest, target):
        with self.assertRaises(host.ReleaseError):
            host.checked_georgia_gallery_enrichment(manifest, target)

    def test_exact_two_level_metadata_passes_without_io(self):
        manifest, target = fixture()
        self.assertEqual(host.checked_georgia_gallery_enrichment(manifest, target), manifest['galleryEnrichment'])

    def test_version_kind_and_additional_flags_cannot_select_another_schema(self):
        for key, value in [('version', 1), ('version', True), ('kind', 'georgia-saved-gallery-derivative-v1'),
                           ('extra', True), ('allNonImageFieldsPreserved', False)]:
            with self.subTest(key=key, value=value):
                manifest, target = fixture()
                manifest['galleryEnrichment'][key] = value
                self.refused(manifest, target)

    def test_immediate_parent_and_field_root_are_distinct_exact_references(self):
        for key in ('parent', 'fieldParent'):
            for field, value in [('manifestSha256', 'd' * 64), ('receiptSha256', 'e' * 64),
                                 ('runtimeSha', 'f' * 40), ('sourceObservedAt', '2026-12-08T00:00:00.000Z')]:
                with self.subTest(key=key, field=field):
                    manifest, target = fixture()
                    manifest['galleryEnrichment'][key][field] = value
                    self.refused(manifest, target)
        manifest, target = fixture()
        manifest['galleryEnrichment']['fieldParent'] = copy.deepcopy(PLAN['parent'])
        self.refused(manifest, target)

    def test_a_repair_cannot_reuse_either_parent_generation_or_manifest(self):
        for parent in (PLAN['parent'], FIELD):
            for key in ('generationId', 'manifestSha256'):
                manifest, target = fixture()
                target[key] = parent[key]
                self.refused(manifest, target)

    def test_source_dates_pricing_and_source_identity_must_match_the_saved_parent(self):
        for key in ('sourceObservedAt', 'pricingAsOf', 'pricingRuntimeSha'):
            manifest, target = fixture()
            manifest[key] = 'changed'
            self.refused(manifest, target)
        for key in ('sourceRoot', 'sourceCollectionSha'):
            manifest, target = fixture()
            manifest['source'][key] = 'changed'
            self.refused(manifest, target)

    def test_parent_evidence_selection_photo_and_inherited_metadata_are_pinned(self):
        for key in ('parentGalleryEvidenceSha256', 'selectionPlanSha256', 'inheritedFieldSha256', 'inheritedPresentationSha256'):
            manifest, target = fixture()
            manifest['galleryEnrichment'][key] = 'd' * 64
            self.refused(manifest, target)
        for key, value in [('bytes', 1011436885), ('sha256', 'd' * 64), ('name', 'GALLERY_SOURCE.ndjson')]:
            manifest, target = fixture()
            manifest['galleryEnrichment']['photoSource'][key] = value
            self.refused(manifest, target)

    def test_coverage_must_reconcile_and_cannot_claim_the_23_unknown_rows(self):
        for key, value in [('completeRows', 14600), ('images', 211000), ('retainedRows', 0),
                           ('parseFailureRows', 0), ('httpFailureRows', 0), ('fullCensus', False),
                           ('galleryCoverageComplete', True), ('changedRows', -1), ('images', True)]:
            manifest, target = fixture()
            manifest['galleryEnrichment']['coverage'][key] = value
            self.refused(manifest, target)


if __name__ == '__main__':
    unittest.main()
