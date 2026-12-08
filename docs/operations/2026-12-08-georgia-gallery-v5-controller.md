# Georgia full-gallery controller: V5 draft and release procedure

## Recorded state on 2026-12-08

The 42-file controller draft is preserved at [`c4619b95cfa470cfd7c4eb8c9b3530c8912f5532`](https://github.com/jeep-jim/AvtoCena/commit/c4619b95cfa470cfd7c4eb8c9b3530c8912f5532), branch `work/georgia-gallery-v5-controller-20261208`. Its parent is main [`30be63af712e3a5d13ef59e3eaa8904868a0f7e2`](https://github.com/jeep-jim/AvtoCena/commit/30be63af712e3a5d13ef59e3eaa8904868a0f7e2), which includes installer stage A. Stage B in this draft includes A and adds only the selected, bound, exact gallery successor.

**V5 is pending. Both gallery retained-image constants are null. This draft is not ready for runtime release.** The observed serving runtime remains `f0dfda7c45d5e42ee3d3656a00c7f45272753b93`, with accepted image `sha256:59e4013924174bd91dc06fc2e47ff05391a894fab90ce6aecf58aa8e1d2f8624`. The gallery preparation/install candidate pins remain unarmed.

| Source pin | Exact value |
| --- | --- |
| Gallery native commit | `d4da1e2b7cbbd2b88b32f94865f613c94e8c64ef` |
| Sole parent: Japan V5 | `82ae8799aaca9152a588c0abd8a71c2f7318c327` |
| Gallery tree | `f3c2ca0c3de8e3a29eb124ef7c09d0dba98da9c2` |
| Seven-file binary diff SHA-256 | `8e0073dbd02c297f42c122483051fcb065d59b49576e7c4fe8e463b34cefa082` |
| Seven-file reviewed manifest SHA-256 | `c17f9ae9c3c076420c2f08a49de699ae00d4b625d9f59a8a06ab4a8cb4f23f95` |
| Pricing-to-gallery diff SHA-256; 595 paths | `e884f41ac5232df16563cfc4d2753695814806944ea5552cdc03509339ad9604` |

The native gallery commit preserves all 128 reviewed V5 paths. The source profile, plans and Python host definitions bind these exact values. Existing CODE125 failure/rollback history and the saved-gallery data metadata/restore gates remain present.

## Prepare photo data independently

Completion of source capture, verification of its immutable receipt, preparation of a photo-only derivative and installation against the **actually observed f0 runtime** can proceed without waiting for V5. Each step still requires its exact parent, real capture/preparation receipt, raw-evidence verification and existing CAS/recovery gates. Keep the 16 private proof files and eight serving files distinct. Arm a data candidate only from its real verified native preparation result.

The reviewed saved-photo reader has the same 37 module blobs in f0, V5 and the d4 gallery child; the offline reader probes covered saved photos and unchanged non-image/price fields. The f0 UI still displays at most 30 photos. Removing that UI cap is the separate runtime release below. The existing guard must stop work after an actual accepted-parent change. No supported procedure currently transplants an unaccepted old capture onto a new parent. Merely changing JSON pins is invalid. A later transplant would require a separately reviewed proof-preserving implementation against the actual new manifest; ordinary refresh retention applies only to already accepted gallery generations.

At the recorded queue inspection, China daily run [`47978517328`](https://github.com/jeep-jim/AvtoCena/actions/runs/47978517328) was running, daily [`47986106006`](https://github.com/jeep-jim/AvtoCena/actions/runs/47986106006) was pending, and V5 CODE126 release [`47990010228`](https://github.com/jeep-jim/AvtoCena/actions/runs/47990010228) was pending in the same occupied `catalog-next-china` group. Photo continuation [`47988378886`](https://github.com/jeep-jim/AvtoCena/actions/runs/47988378886) uses the different concurrency group `catalog-next-georgia-gallery-host-continuation`; its entry reads the Georgia accepted state and does not acquire the application/China lease. Recheck live queue status before acting.

## Bind the image only after actual V5 acceptance

1. Read the completed CODE126 native result and its accepted-state/host-receipt evidence. Require the accepted current runtime and `china-host-acceptance-v1` receipt `release` to be exactly `82ae8799aaca9152a588c0abd8a71c2f7318c327`; verify the receipt hash, owner and exact source/build bindings, accepted readback and released lease. Corroborate the active runtime with health/readback. A pending run, successful build or CI alone supplies no acceptance.
2. Take the V5 acceptance receipt's **`imageId`**, matching the accepted current reference's `imageId`. Its `retainedImageId` describes the older f0 image. Set this same real V5 `sha256:…` value in `GEORGIA_GALLERY_RETAINED_IMAGE` in `scripts/catalog-next/georgia-gallery-code-scope.mjs` and `scripts/catalog-next/release-host.py`. All source, tree, diff and manifest pins above remain unchanged.
3. Apply the selected draft over fresh main with per-file before-blob verification, preserving later changes. The two installer paths may already contain the exact stage-A intermediate blobs from main30be. Preserve the V5 and CODE125 definitions; preserve the current source-capture and unarmed data plans. Regenerate the payload/inventory after binding.

## Verification after binding

Use the repository's pinned Node 24.22.3 and lockfile. These are local/offline contract checks, not a deployment:

```bash
npm ci --include=dev --no-audit --no-fund
node --import tsx --import ./tests/helpers/offline-fetch.mjs --test \
  tests/catalog-next-georgia-gallery-{code,checkout,continuity,workflow,install,cycle}.test.mjs \
  tests/catalog-next-japan-drive-{code,checkout,continuity,workflow,live,code125-terminal-history}.test.mjs \
  tests/catalog-next-japan-shared-continuity.test.mjs \
  tests/catalog-next-georgia-recommendations-followers.test.mjs \
  tests/catalog-next-georgia-cycle-entry.test.mjs \
  tests/catalog-next-georgia-field-cycle.test.mjs \
  tests/catalog-next-georgia-retention-entry.test.mjs \
  tests/catalog-next-code-post-browser-diagnostics.test.mjs
python3 -I -B tests/catalog-next-georgia-gallery-host.test.py
```

Verify the exact immutable source and pricing projection through the production verifier. Four native commits are needed so the inherited f0 direct-parent check is not truncated by a shallow boundary:

```bash
/usr/bin/git fetch --depth=4 --filter=blob:none --no-tags origin d4da1e2b7cbbd2b88b32f94865f613c94e8c64ef
node --input-type=module <<'NODE'
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {georgiaGalleryBindingReady,verifyGeorgiaGalleryReviewedSource,verifyGeorgiaGalleryPricingProjection}
  from './scripts/catalog-next/georgia-gallery-code-scope.mjs';
if (!georgiaGalleryBindingReady()) throw Error('gallery_parent_image_not_bound');
const plan=JSON.parse(fs.readFileSync('.github/operations/catalog-next/georgia-gallery-code-serving-plan.json','utf8'));
const git=async args=>execFileSync('/usr/bin/git',args,{maxBuffer:32*1024*1024});
console.log(await verifyGeorgiaGalleryReviewedSource({git,plan}));
console.log(await verifyGeorgiaGalleryPricingProjection({git,plan}));
NODE
```

Then require the existing `verify-china-photo-code.yml` CI on the exact bound controller and native d4 source. It must run the two real-page gallery tests, controlled gallery browser, inherited Georgia C7/query, recommendations, Japan drive/shared-link fixtures and source/pricing checks. In the verified native checkout, the gallery commands are:

```bash
node --import tsx --import ./tests/helpers/offline-fetch.mjs --test --test-reporter=tap tests/georgia-full-gallery.test.ts
node --import tsx tests/browser/georgia-full-gallery.mjs
```

The gallery TAP must have two passing tests and no failures/skips. Browser admission requires exact d4/tree/source hashes, `runtimeDirty:false`, both 390/1440 cases, 37→41 photos including 31/37/41, modal/navigation/context checks, unchanged other-market 30-photo behavior, zero external/API/page errors, and all four required PNGs. Preserve and validate the reports through `readGeorgiaGalleryFixtures`; a built browser bundle alone is insufficient.

Only after the bound exact CI succeeds should the normal reviewed release marker be prepared. The release workflow must still pass image roundtrip, inherited live-browser gates, host acceptance/readback and lease finalization. Gallery data installation retains its separate exact-parent/preparation/observed-runtime gates.

## Completed checks and remaining limits

Before image binding, the gallery controller suite recorded **8 passes / 9 deliberate unbound skips** out of 17. The inherited suite recorded **217 passes / 15 skips / one expected `china_daily_entry_georgia_plan_profile` refusal** out of 233 because the active gallery plan is unbound. Those gallery-specific skips and this refusal must disappear after a real image is bound; they are not a passing release gate.

The combined stage-B installer/cycle suite passed **33/33**. Independent Python suites passed **123/123**, and terminal CODE125 regression passed **35/35**. Exact Git inspection matched seven gallery files, 128 inherited V5 files and five pricing files; the production V5 source/pricing verifiers also passed after fetching the required ancestry. The immutable d4 real-page suite passed **2/2**, including full 37→41 photos, catalog cover, city, prepared cut, price and zero source/mutable-storage reads. These check groups overlap and should not be summed as a unique test count.

**Controlled browser execution remains unverified locally.** The `/usr/bin/chromium` launcher could not find its executable. One normal Playwright installation of Chromium Headless Shell into a separate temporary cache was attempted; the standard download endpoint returned HTTP 403 (`Site Unavailable`). No repeated installation, alternative mirror, system package change or credentials were used. The browser report completed zero cases and is not acceptance evidence. Native CI must provide the actual browser result.

The standalone native alternative `41d6bd6f6dd92645afec4dcdf06d45fbaf47a5f3` is an exact f0 child with the same seven-file diff. Its full alternative controller adaptation was deferred when V5 entered the release queue. The finite installer table recognizes only the single profile selected by the compiled source proof and readiness gate; this draft selects d4 and remains unbound.
