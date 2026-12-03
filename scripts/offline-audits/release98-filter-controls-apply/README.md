# Release 98: exact filter-controls successor

This read-only auditor is prepared for controller `84b41cb08dad0879a845fb5ec928c9180125c8fd`, runtime `e0d734068d3a9f9a4226f37274ad9b559e5f0d64`, sole predecessor `7362d7ce8a813c590944a9dfa8c8aa5f7ceb6622`, and retained image `sha256:214db439c58f4dd7b7ac649c408fad142adbaa23c5f2293c8f05ec0205c31227`. It does not deploy, contact the website, request supplier data, or change Git refs.

## Criteria and evidence stages

1. `CRITERIA.json` pins every immutable core file before the controller is activated. Its external hash is retained by the root reviewer. It includes exact source recovery, 17 policies, native CI54/release48 steps, sealed11reports/82cases/77PNG/90files, persistence4cases/30checks/4PNG/5files, and controls4cases/44checks/4PNG/5files. Persistence has six exact source hashes; controls has eight.
2. `bind_ci_invocation.py` binds a native initial nonterminal required-CI run to those criteria. It creates `ci-binding.json` exclusively. It rejects known outcomes, reruns, other sources, and native timestamps preceding the criteria. Neither core nor criteria changes when the CI ID becomes known.
3. `verify_required_ci.py` requires actual terminal native run/jobs/artifact metadata, decoded full job log, and all three actual ZIPs. ZIP size, SHA256, CRC, complete file matrix, source, report assertions and every PNG decode are checked. CI cannot be substituted with a historical run.
4. `prepare_release_invocation.py` creates `PREPARED.json`, preserving all criteria hashes plus the pinned CI binding and actual CI proof. `finalize_invocation.py` then binds the exact one-marker child of the controller and a nonterminal first release98 run before its outcome, with an approved generation tuple. The final `FREEZE.json` hash must be retained externally before terminal outcome.
5. After terminal success, `offline_release_audit.py` requires actual native run/jobs/artifacts/log and four actual ZIPs: aggregate, sealed, persistence, controls. It retains the previous image/pricing/nonce/oracle/MINI→N BOX→FIT/cleanup/lease checks. Acceptance is created exclusively. A failure is preserved without rerun or predicate changes.

## Recovery and commands

Run from this directory. `$REPO` is a local Git object database containing the exact controller/runtime/predecessor/history objects. `$CRITERIA`, `$CI_BINDING`, `$PREPARED` and `$FREEZE` are externally recorded SHA256 values, never invented IDs.

```bash
python recover_sources.py --repo "$REPO"
python offline_release_audit.py --repo "$REPO" --source-preflight
python bind_ci_invocation.py --repo "$REPO" --criteria-sha256 "$CRITERIA" --run private-ci/initial-run.json
python verify_required_ci.py --repo "$REPO" --criteria-sha256 "$CRITERIA" --ci-binding-sha256 "$CI_BINDING" --run private-ci/run.json --jobs private-ci/jobs.json --artifacts private-ci/artifacts.json --log private-ci/job.log --fixtures-zip private-ci/sealed.zip --filter-fixtures-zip private-ci/persistence.zip --controls-fixtures-zip private-ci/controls.zip --output required-ci-proof.json
python prepare_release_invocation.py --repo "$REPO" --criteria-sha256 "$CRITERIA" --ci-binding-sha256 "$CI_BINDING"
python finalize_invocation.py --repo "$REPO" --prepared-sha256 "$PREPARED" --commit private-release98/marker-commit.json --compare private-release98/marker-compare.json --marker private-release98/marker.json --run private-release98/initial-run.json --generation private-release98/approved-generation.json
python offline_release_audit.py --repo "$REPO" --freeze-sha256 "$FREEZE" --run private-release98/run.json --jobs private-release98/jobs.json --artifacts private-release98/artifacts.json --log private-release98/job.log --aggregate-zip private-release98/aggregate.zip --fixtures-zip private-release98/sealed.zip --filter-fixtures-zip private-release98/persistence.zip --controls-fixtures-zip private-release98/controls.zip --output release98-audit-result.json
```

The source manifest restores 317 public helper files from exact Git bytes. These are not duplicated in the durable package. Keep actual input directories private (0700, files0600); publish only bounded sanitized reports and source/hash manifests. Never publish raw logs, nonce, signed download links, ETags, customer links or commercial payloads.

## Reuse and limitations

The old release97 auditor and all prior FREEZE files remain untouched. Historical regression reports document previously executed predicates; they are not presented as release98 runs. Only new CI binding and controls report/archive risks receive new local probes. Native CI remains the required complete execution. Source preflight, synthetic probes and build-only UI bundling are not browser or release acceptance.

The controls fixture exercises real components/CSS with synthetic navigation and fixture data at public/dealer390/1440. It does not prove a real Next/RSC transition, physical phone/software keyboard, all-model supplier coverage or the original visitor incident. The original sealed and persistence artifacts remain independent requirements. Actual production acceptance is limited to exported native reports, not a new private host/state read.

## Preserved failure history and this preparation

The previous CI196 and CI197 packages remain immutable. CI196 failed before runtime/browser execution on two controller prerequisites; controller5050 corrected those while preserving the gates. CI197 then passed the controller/runtime tests and failed in the standalone model-suggestions journey because it expected header collapse to commit unapplied text. That native failure remains a failure.

This separate preparation binds an eight-path sibling of accepted7362. Four production files and the new TSX fixture are byte-identical to the uninstalled f976 candidate. Two existing browser drivers now verify cancel before explicit Apply; controls evidence hashes all eight paths. The existing supplier-controls step also runs model-search-controls, retaining the native54/48 step sequences. No artifact or functional requirement is removed. The sealed11/82/77/90 and persistence4/30/4/5 contracts remain unchanged; controls remains4/44/4/5 with eight source hashes.

The prior33 broad synthetic probes are historical, reused only for source-equivalent functions. New preparation performs exact Git/source preflight and bounded identity/source-hash probes; it does not claim a new full broad test execution. No prior failed CI artifact can replace the forthcoming actual CI artifact.
