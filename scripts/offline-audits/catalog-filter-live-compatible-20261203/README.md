# Compatibility observer: saved-receipt audit

This package makes no site, provider, workflow or deployment request. It verifies saved native metadata, the exact UTF-8 job log, actual artifact ZIP bytes and fully decoded PNGs.

The source is observer commit `39021778983ac358ec33ac6e306903ac41cb2466`, with sole parent/runtime `7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622`, on the separately created branch `work/catalog-filter-live-compatible-20261203`. Only push/run-number 1/attempt 1 is accepted. The source preflight verifies the exact three additions, all 12 report source hashes, native source identity and reviewed source/peer manifests.

The unchanged frozen receipt auditor and diagnostic descriptor helper are copied under `dependencies/` with mandatory SHA-256 checks. Only the expected source identity and report kind change in the core module's memory. Every functional, visibility, close/Back, scroll, PNG, archive and native predicate remains unchanged. The adapter validates the truthful compatibility diagnostic schema and sampled auxiliary descriptors; rates, Autobot and saved-preview GETs remain blocked. It assumes no first-failure path or successful outcome.

The external SHA-256 of `FREEZE.json` must be retained before branch activation. The CLI verifies every frozen file and requires the freeze timestamp to precede native run creation. No result, source binding or criterion may be edited after observing the outcome. The caller supplies the actual native run ID; the exact source/branch/workflow and first-invocation predicates bind that ID.

After terminal status, put full native run metadata in `private/run.json`, attempt-1 jobs in `private/jobs.json`, artifact metadata in `private/artifacts.json`, the exact decoded job log in `private/job.log` and the actual downloaded ZIP in `private/artifact.zip`. Use directory mode 0700 and file mode 0600. Do not substitute earlier CI/observer archives or rerun a failed workflow.

Run from this package directory, replacing the two uppercase placeholders with the actual run ID and independently retained freeze hash:

```sh
python audit_compatible_receipt.py \
  --repo /workspace/scratch/483fe3e751c3/maintenance-controller \
  --freeze-sha256 FROZEN_SHA256 \
  --run-id ACTUAL_RUN_ID \
  --run private/run.json --jobs private/jobs.json --artifacts private/artifacts.json \
  --archive private/artifact.zip --job-log private/job.log \
  --extract-images private/decoded-images --output private/audit-result.json
```

If native metadata reports no artifact, omit `--archive` and `--extract-images`. A missing artifact remains incomplete evidence, with no UI conclusion. Do not fabricate an archive or a final log receipt.

Exit 0 means evidence integrity passed. It does not mean functional pass. Preserve `functionalPassed`, every observed panel gap, sampling truncation, close-window completeness and actual late-RSC coverage as separate claims. A functional pass with a visibility gap remains a UX finding; no duration threshold removes it. A completed close without an in-flight RSC does not establish close-during-pending-RSC coverage. Screenshot decoding does not replace visual review.

The fixed frozen-core test suite passed 13/13. The adapter has 16 synthetic checks, including valid auxiliary blocking, redacted saved-preview keys, privacy/latch negatives, false late-RSC claims and preservation of gap/truncation outcomes. These tests are not actual site observations. An initial synthetic pathname-length assertion was corrected to use the encoded byte length before the successful run and this freeze; no source or acceptance rule changed for that fixture correction.

The package does not verify live FX, chat, saved-preview response behavior, photo delivery, physical iOS/Android or every visitor/network. Only bounded denied-request descriptors are retained; ids values are not exported. Original earlier observer/auditor files remain unchanged.
