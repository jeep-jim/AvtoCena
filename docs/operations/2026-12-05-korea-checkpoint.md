# Korea closure — intermediate durability checkpoint

This is an intermediate evidence checkpoint for branch `checkpoint/korea-closure-20261205-2232`. It is not publication to `main`, an application release, or a declaration that Korea cleanup is complete. The acceptance document remains `draft: true`.

The fixed base is controller `274ed2ce78248d189d001c30e610fa7f26ca96cb`, tree `f1d4b530c18468454b5fc9a6a9b0ca54c3a15108`. Main is held at that controller while the existing automatic cleanup runs. This payload adds evidence documents and the unexecuted public observer script under `docs/operations`; application and collector source, workflows, markers and `current.md` are unchanged.

## Observed state

- The original retention15 was cancelled without a terminal cleanup report. Its partial history remains intact.
- Retention16 run [47425428964](https://github.com/jeep-jim/AvtoCena/actions/runs/47425428964) failed on the previous controller. Native evidence confirms one gen7 completion receipt/checkpoint. Gen5 remains incomplete; its partial deletions are excluded from the report's top aggregate. `leaseReleased: false` means release was not confirmed; the underlying failure cause and current private lease state are not established.
- Scheduled cycle16 run [47433874289](https://github.com/jeep-jim/AvtoCena/actions/runs/47433874289) succeeded on controller274 with `not_due`, `published: false` and `leaseReleased: true`. Its artifact and terminal log agree. No new marker was required.
- Automatic retention17 run [47437906377](https://github.com/jeep-jim/AvtoCena/actions/runs/47437906377) was in progress on controller274 in the saved native observation at `2026-12-04T22:26:05Z`. Its terminal result is pending. The bounded-work source is active there; no throughput improvement or fix for the earlier failure is demonstrated, and its specific transport cause is not established.

## Four remaining completion gates

1. A verified successful resumption completing both rejected generations and all four fixed auxiliary targets, with pending zero, protected references preserved and confirmed lease release.
2. Actual immutable completion evidence for both rejected generations. One gen7 receipt is observed; the gen5 receipt and complete successful result remain pending.
3. A distinct later native repeat proving no re-enqueue, no new deletions, both completion receipts skipped and lease released. Retention17 may still be resumption/bootstrap and is not yet that proof.
4. The frozen observer's separate two public persistence GETs after actual successful cleanup. The observer is unrun; failed or cancelled cleanup and a no-op report are not acceptable substitutes for its successful-cleanup input.

The accompanying manifest binds the twelve other checkpoint files by exact path, byte length, SHA256 and Git blob SHA1. The eight previously prepared closure files, the acceptance draft, the verified cycle evidence and the scoped diagnosis are copied without changing their bytes. The manifest deliberately has no self-hash. Recorded observations are historical evidence, not a guarantee of later run outcomes.
