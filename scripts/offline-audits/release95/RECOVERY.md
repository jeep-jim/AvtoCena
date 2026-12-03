# Release 95: recovered independent offline audit

This is a new auditor frozen before evaluating release95 output. It is not the missing historical auditor and does not recreate that auditor's hash. It makes no production, supplier, SSH, object-store, or GitHub requests. It consumes separately captured native GitHub evidence and exact Git objects.

## Fixed identities

| Item | Identity |
| --- | --- |
| Repository | `jeep-jim/AvtoCena`, repository ID `1289722938` |
| Reviewed controller and CI190 head | `0ed5fa0f807aa1771dcc11b4950768dcd724a0fc` |
| CI190 | `46924228124`, attempt 1, job `143614234820` |
| Release95 | `47027276596`, attempt 1 |
| Release marker | `6170870d5fe27c80b60416a4bfbc149fe0248811` |
| Marker tree | `3bdbddfb18845d486716bcfea636db0a7d17d463` |
| New runtime | `9171d1b33d5ba543c2ee81b9bd83761a0ef9649a` |
| Runtime tree | `2ff28e4af54110e2ade95b939e9ca18db2ffedd0` |
| Sole runtime parent and retained runtime | `1b7b6e655026b840f0ed9e1947c60bfd8218c9b4` |
| Preserved China generation | `gen_china_46910850542_1` |
| Preserved source observation | `2026-12-02T16:25:40.464Z` |

Native run links: [CI190](https://github.com/jeep-jim/AvtoCena/actions/runs/46924228124), [release95](https://github.com/jeep-jim/AvtoCena/actions/runs/47027276596), [historical release94](https://github.com/jeep-jim/AvtoCena/actions/runs/46910338217).

## Restore public source without duplicating it in Git

Requires Node 24.22.3, Python 3 with Pillow, and a local Git repository containing the exact controller, runtime, retained runtime and pricing runtime (`64c6338e0db23c8999096bceefbf113c0136fe15`) objects. Do not substitute the current main tip. Obtain missing objects through the repository's normal authenticated read-only mechanism.

From this directory:

```sh
python recover_sources.py --repo /absolute/path/to/AvtoCena
python offline_release_audit.py --repo /absolute/path/to/AvtoCena --preflight
```

Recovery restores 309 public files from `git show 0ed5fa0f807aa1771dcc11b4950768dcd724a0fc:path`. Every restored byte sequence must match `frozen-source-manifest.json`; mismatching files and symlinks are rejected. The manifest's SHA256 is pinned in both recovery and audit code. No fetch, checkout, branch movement, build, or production action occurs.

`frozen-native-baseline.json` contains only a reduced marker parent/tree/diff/JSON proof, CI completion time, and the historical step sequence. Native original-capture hashes are included. These are captured facts, not live API verification by the offline program. The marker is the sole child of the reviewed controller and changes only `.github/market-runs/catalog-next-china-photo-release.json`.

## Acquire actual evidence separately

Wait for the exact release95 attempt to become terminal. Capture full native API responses, not connector summaries that may omit `head_sha` or `run_attempt`:

- `GET /repos/jeep-jim/AvtoCena/actions/runs/47027276596`
- `GET /repos/jeep-jim/AvtoCena/actions/runs/47027276596/attempts/1/jobs?per_page=100`
- `GET /repos/jeep-jim/AvtoCena/actions/runs/47027276596/artifacts?per_page=100`
- Native log bytes for the single `release` job.
- Actual native artifact ZIP bytes for `china-photo-code-release-result` and `selection-social-preview-fixtures`.

Use GitHub's artifact download endpoint or the connector's artifact-download operation. Do not repack an extracted archive: the auditor verifies the actual native ZIP digest and byte count. Keep raw evidence outside the tracked tree. Native log/report payloads, raw nonce, private state, ETags, signed download URLs and customer links must not be committed. If the artifacts expire, report evidence unavailable; do not fabricate replacement files.

```sh
python offline_release_audit.py \
  --repo /absolute/path/to/AvtoCena \
  --run /private/evidence/run.json \
  --jobs /private/evidence/jobs-native.json \
  --artifacts /private/evidence/artifacts-native.json \
  --log /private/evidence/release-job.log \
  --aggregate-zip /private/evidence/aggregate.zip \
  --fixtures-zip /private/evidence/fixtures.zip \
  --output /private/evidence/new-release95-audit.json
```

The output must be new. A rejection is not acceptance and must not be changed to success by editing the evidence or silently changing the frozen predicates. Diagnose an auditor implementation defect against exact source or native evidence, preserve the old version and failed result, and identify any corrected version separately.

## Checks and historical validation

The auditor binds native run/job/step/log provenance, actual archive digests, seven exact runtime changes, pricing source compatibility, all 17 frozen policy values, image/storage receipts, 11 fixture reports, 82 cases, and 77 fully decoded PNGs. It verifies the original live sequence MINI → N BOX → FIT, nonce/oracle/generation/runtime/time bindings, four bounded directory reads per model, warm consistency, fresh complete directories and FIT GS6 presence. Independent Python checks also recompute MINI count arithmetic and directory schemas. Exported zero-mutation counters, lease release, retention preservation and terminal cleanup are required. It does not require a full generation GC drain or add other-market business/source checks.

Before release95 output was evaluated, actual release94 evidence passed the historical baseline under its own exact expectations. The JavaScript checks rejected 41 altered reports and independent Python checks rejected 12 directory mutations. The included summaries contain no raw evidence. To replay using separately obtained historical94 evidence:

```sh
node test-audit-evidence.mjs /private/release94/aggregate historical94-test-expectation.json /private/release94/new-js-probes.json
python test_offline_release_audit.py --aggregate /private/release94/aggregate --jobs /private/release94/jobs-native.json --artifacts /private/release94/artifacts-native.json --fixtures-zip /private/release94/fixtures.zip --output /private/release94/new-python-probes.json
```

CI190's actual fixture artifact was independently verified before activation: artifact `15631318644`, 5,047,414 bytes, SHA256 `db6db0ca9a50b99cd5040f839f34b7fe8072c675e8f292c99a00ad60399ace57`. The frozen native fixture reader reproduced the declared proof; all 77 PNGs fully decoded. Controller tests were 3,024 total, 2,993 passed, 31 historical skips, zero failed; runtime tests were 1,187/1,187. The included CI summaries identify their native log and fixture-proof hashes.

## Meaning and limits

The audit checks exported receipts and independent consistency; it does not independently read raw private accepted/intent/lease/host objects, full oracle bytes, or `image.tar`. A successful audit does not prove all-model live coverage, FIT filtered-list completeness, messenger delivery, or production staff authentication. Those remain separate work. Output contains only hashes, aggregate counts, source identities and acceptance flags; review it before committing as the sanitized release95 result.

The in-progress release uses the immutable event SHA and checkout. Its release path does not read the current remote main tip. Controller-only descendants that do not alter runtime plans or publication/maintenance markers do not change this run's source. Actual maintenance invocations remain serialized after the publication is terminal.
