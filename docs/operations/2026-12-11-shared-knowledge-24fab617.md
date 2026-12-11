> Superseded; not installed. The `24fab617` candidate was withheld after a reproduced retraction regression and required CI failures. The corrected source and current status are in [Shared vehicle knowledge restoration](2026-12-11-shared-vehicle-knowledge.md).

# Shared vehicle knowledge restoration — 11 December 2026

## Owner request

Restore the established Apply → shared encyclopedia/model memory → compatible
recipient calculation flow in every market, including fresh offers after feed
refresh. Keep the separate Japan AWD exact-count task active. Never copy a
donor's seller price or total to another offer.

## Confirmed failure

The save route retained staff specifications in
`knowledge/management-vehicle-parameters/v1/current.json`, but prepared catalog
readers bypassed management knowledge. The saved-preview resolver also stopped
before looking up a recipient with no own saved record. This left compatible
siblings showing their seller prices even while the edited donor showed a full
calculation. The public Europe Yaris Cross example was reproduced on runtime
`058fe09b85a9e2ea60f078796d40e5a74e929731`.

The China, Europe, Korea and UAE preparation workers needed explicit sealed
management snapshots. Green and Georgia preparation already applied management
memory; their immediate-view regression was in the prepared native readers.

## Reviewed native repair

- Native commit: `24fab6172b0e9e691989db20ca3aad2d4ac2a7c5`.
- Tree: `4349ae87090012acb2667ca9e7ead6e520dedb50`.
- Direct parent: `058fe09b85a9e2ea60f078796d40e5a74e929731`.
- Exact manifest: 31 files; SHA256
  `cc84b3499b650c0adcd67f3397cc9cb47056fc8e444c57feb6361df2a12f83e7`.

Catalog previews, offer pages and metadata now use the same compatible staff
scenario. Each recipient uses its own source price and an independently verified
accepted-generation FX context. Explicit saved offer edits, including incomplete
drafts, remain authoritative. Archived shared scenarios retain their recorded
inputs. Knowledge changes refresh visible catalogs across markets and tabs.

The offline workers also include the new calculation helper. Derived values
retain a scalar source baseline, so a later staff correction can replace an
earlier learned value without treating it as original supplier evidence.

Source-generation data, formula/configuration packages and encyclopedia
reference datasets are unchanged. The existing Japan AWD classifier and release
143 speed changes are retained; this native commit contains no exact-count
implementation.

## Verification before publication

The actual native run passed 55 tests and a TypeScript check. Cases include the
real authorized Apply route, untouched compatible 131 hp recipients, rejection
of incompatible 116 hp/year/model identities, different seller prices producing
different totals, catalog/detail/metadata agreement, partial-edit priority,
fresh-ID offline preparation, and a second correction reaching an already
prepared recipient. The integration cases made no supplier or FX network calls.

The separate four-market controller context/archive patch passed 117 tests.
It must be installed together with exact preparation-runtime bindings: the old
China worker accepts only five context files and must not receive a new six-file
context. Historical accepted-generation pricing lineage must remain unchanged.

## Publication state

Native source is published on `codex-shared-vehicle-knowledge-20261211`.
Production installation and live recipient verification are pending. The
four-market preparation controller changes are also pending; source publication
alone is not evidence that a worker or production application has changed.

## Separate Japan count status

Release 143 speed runtime `058fe09b85a9e2ea60f078796d40e5a74e929731` was accepted
and independently observed through `/api/health`. Exact AWD total remains
unestablished. Read-only grouped-count experiments, including full no-alias run
`48729721809`, returned source error objects rather than an aggregate result.
They must not activate a counter, export a partial count as complete, or replace
the existing classifier. A complete membership predicate and a successful real
source observation remain required.
