# Release96 offline evidence audit

This is a newly prepared successor to the recovered release95 auditor. It is not
the lost historical auditor. Release95 source, freeze, failed inputs and rejected
result remain unchanged. Its native failure is established; its root cause is
not established. The runtime readiness change addresses the reviewed precondition
gap without claiming to explain the previous failure.

## Fixed scope

| Binding | Exact value |
| --- | --- |
| Controller | `a5b281d3027721ded5a408922f015cb0b322bf67` |
| Required CI192 | `47033824403`, attempt 1, main/push |
| Candidate runtime | `69b4e127f79fd0428259a26bf9f84c42ebe91ce3` |
| Candidate tree | `054f28f3b1675f9d2e5876d428269a0a58b62aa5` |
| Sole runtime parent and retained runtime | `1b7b6e655026b840f0ed9e1947c60bfd8218c9b4` |
| Source scope | Eight files, including the repeated-open readiness assertion |
| Pricing compatibility scope | Same pricing identity and 350 allowed paths |
| Frozen controller helper files | 311, including the exact retained serving plan |
| Release success step sequence | 44 steps; the new failure screenshot step is skipped |
| CI success step sequence | 50 steps: 43 success, 7 expected skips |
| Actual fixture archive | 90 files, 11 reports, 82 cases, 77 fully decoded PNGs |

All 17 policy values, native run/job/log/archive provenance, source and pricing
bindings, image roundtrip/storage proofs, live MINI → N BOX → FIT ordering,
nonce/oracle/generation bindings, zero mutation counters, retained-image protection
and terminal cleanup/lease requirements are carried forward. No other-market or
full generation-cleanup gate is added.

## Recover exact public source

The Git-safe package intentionally omits the 311 reproducible helper copies.
Use a local repository whose object database contains the exact controller,
runtime, retained runtime and pricing runtime. This command only reads Git objects
and creates or verifies files within this audit directory:

```bash
python recover_sources.py --repo /absolute/path/to/AvtoCena
python offline_release_audit.py --repo /absolute/path/to/AvtoCena --source-preflight
```

Source preflight is not release acceptance. Its result explicitly says
`invocationBound:false`. Full preflight and acceptance reject an unbound invocation.

Dependencies are Python 3 with Pillow, Node.js, and Git. No production, supplier,
browser or storage request is made by these audit scripts.

## Verify CI192 from actual downloaded bytes

Keep full native run, attempt jobs, artifact metadata, decoded job log and original
downloaded ZIP privately. Do not replace the downloaded ZIP with a repacked folder.
The jobs input must retain native `head_sha` and `run_attempt` fields.

```bash
python verify_ci192.py \
  --repo /absolute/path/to/AvtoCena \
  --run /private/ci192/run.json \
  --jobs /private/ci192/jobs.json \
  --artifacts /private/ci192/artifacts.json \
  --log /private/ci192/job.log \
  --fixtures-zip /private/ci192/fixtures.zip \
  --output ci192-proof.json
```

The verifier checks exact native identity and step order, the two actual test
summaries, archive size/digest/CRC, all PNG decodes, and exact-controller fixture
validation against the uploaded declared proof. Output is created exclusively.

## Prepare and bind once before the release outcome

`PREPARED.json` records all immutable core and regression hashes before the release
run exists. Its SHA256 is recorded outside the package. Marker/run/generation are
initially absent. Do not treat these placeholders as a freeze or successful result.

After green verified CI192 and creation of the reviewed single-parent marker,
download native Git commit, comparison, raw marker bytes and a still nonterminal
run96/attempt1. The comparison must contain precisely the marker path, and its Git
blob SHA must match the raw marker bytes. Supply the separately reviewed accepted
China generation tuple with exactly `generationId`, `generationManifestSha256`,
`sourceObservedAt`, and `sourceCursor`.

```bash
python finalize_invocation.py \
  --repo /absolute/path/to/AvtoCena \
  --prepared-sha256 EXTERNALLY_RECORDED_PREPARED_SHA256 \
  --commit /private/release96/marker-commit.json \
  --compare /private/release96/marker-compare.json \
  --marker /private/release96/marker.json \
  --run /private/release96/initial-run.json \
  --generation /private/release96/approved-generation.json
```

This replaces only the two explicit placeholder data files and creates
`FREEZE.json` exclusively. Core predicates and the template remain unchanged.
Record the printed FREEZE SHA256 outside the package. Finalization rejects a known
terminal outcome, foreign source, rerun, other invocation or changed prepared core.

## Audit terminal release96

Download full native terminal run/attempt jobs/artifact metadata, decoded job log,
the original `china-photo-code-release-result` ZIP and the original
`selection-social-preview-fixtures` ZIP. Preserve failed native inputs as well;
the strict success auditor must reject failure rather than alter its criteria.

```bash
python offline_release_audit.py \
  --repo /absolute/path/to/AvtoCena \
  --freeze-sha256 EXTERNALLY_RECORDED_FREEZE_SHA256 \
  --run /private/release96/run.json \
  --jobs /private/release96/jobs.json \
  --artifacts /private/release96/artifacts.json \
  --log /private/release96/job.log \
  --aggregate-zip /private/release96/aggregate.zip \
  --fixtures-zip /private/release96/fixtures.zip \
  --output /private/release96/audit-result.json
```

The finalizer and normal audit both verify mandatory prepared core coverage.
The normal audit verifies the externally supplied FREEZE digest, every recorded
file hash, PREPARED preservation, initial nonterminal native binding, and freeze
time before terminal job completion. No Git reference or application is modified.

## Regression evidence and limits

The existing 41 JavaScript and 12 independent Python negative probes replay actual
historical release94 inputs. Their positive result proves regression compatibility
with those inputs only. The separate binding probes use synthetic objects solely
to test rejection of wrong source, marker, invocation, test proof and frozen bytes.
Synthetic objects are never accepted as release evidence.

Only sanitized regression summaries, CI summary and final audit summary belong in
Git. Raw reports, nonces, ETags, customer links, signed URLs, logs, ZIPs and commercial
payload stay private. Helper source is recovered from its exact Git revision.

Exported evidence does not independently disclose raw private accepted/intent/lease
or host receipts, complete oracle bytes, or image.tar. This audit does not claim
all-model live coverage, FIT filtered-list completeness, messenger delivery or
production staff authentication.
