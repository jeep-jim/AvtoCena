# Japan chassis and drive reference: reviewed corpus expansion

This directory records an offline, reproducible expansion of the existing drive
reference. It changes the reference data, not the supplier inventory, model list,
vehicle prices, administrator specifications or publication rules. Prepared data
does not establish that a production release has been installed.

## Source scope and denominator

The new official registry cohort contains **268 distinct MLIT workbooks**:
171 annual passenger-car fuel-economy workbooks from the 2013–2026 editions, plus
97 workbooks linked by the monthly page dated **2026-12-01**. The saved originals
total 39,959,516 bytes. All 268 were parsed, with zero download failures and zero
unsupported worksheet layouts. They contain **44,444 literal source rows** and
2,663 raw maker/code groups. These counts describe this finite document cohort;
they are not counts of advertised vehicles or all chassis ever sold in Japan.

Official entry points:

- [Annual MLIT fuel-economy list](https://www.mlit.go.jp/jidosha/jidosha_mn10_000002.html).
- [2026 annual edition](https://www.mlit.go.jp/jidosha/jidosha_tk10_000050.html).
- [Monthly passenger-car tables](https://www.mlit.go.jp/jidosha/jidosha_fr10_000013.html), captured with the 2026-12-01 publication label.
- [MLIT table glossary](https://www.mlit.go.jp/jidosha/content/001986917.pdf), PDF page 5, section (8): the drive-column enums F, R and A mean front-wheel, rear-wheel and all-wheel drive.

The structured annual cohort starts in 2013. Earlier editions, battery-electric
vehicles and commercial/light vans are not represented exhaustively by these
selected passenger tables. Existing reviewed references outside this cohort are
retained. The source edition year and monthly snapshot date are publication
metadata, **never manufacture-year or model-year intervals**.

## Resulting runtime reference

The canonical union contains **2,786 distinct make/code groups across 37 makes**.
It retains every one of the 370 previous runtime groups, including 83 absent from
the new MLIT cohort. Thirteen individually reviewed maker aliases consolidate the
MLIT cohort to 2,659 canonical groups. Another 44 exact, source-backed brand/code
links make retained legal-manufacturer facts available under the corresponding
MINI or Jeep catalog brand. There are 2,416 new groups relative to the previous
runtime. Legal-manufacturer and catalog-brand keys can coexist; these are lookup
keys, not counts of distinct physical vehicles.

| Classification | Groups |
| --- | ---: |
| Complete, sole observed drive: AWD | 1,131 |
| Complete, sole observed drive: FWD | 869 |
| Complete, sole observed drive: RWD | 510 |
| Conflicting or shared drive values | 214 |
| Unresolved, including incomplete evidence | 62 |
| Total | 2,786 |

The 2,510 complete single-drive groups are eligible for the existing exact,
brand-qualified chassis lookup. Thirty-seven groups carry `complete:false` because
the source includes unclassified rows; their observed drive values are retained,
but even a single value cannot become an automatic drive assertion. This flag can
also coexist with an ambiguous group. Consequently the incomplete count is not
an additional category to add to the table.

All 49 previously ambiguous runtime groups remain ambiguous. An empty historical
row with no evidence does not veto a later verified fact. Previously observed
drive values, manufacturer conflicts and incomplete new source rows are never
discarded in favour of a newer edition.

Runtime data occupies **164,083 bytes of JSON**, in 44 parts of at most 64 rows.
The unchanged capacity is at most 64 parts. The builder fails if this capacity
would be exceeded; it does not truncate verified references. The generated
`manifest.json` records the exact input and output hashes and counts.

## Honda STEP WGN and shared Suzuki code

| Honda code | Drive | Independently reviewed factory type |
| --- | --- | --- |
| RP1 | FWD | DBA-RP1; 6BA-RP1 |
| RP2 | AWD | DBA-RP2; 6BA-RP2 |
| RP3 | FWD | DBA-RP3; 6BA-RP3 |
| RP4 | AWD | DBA-RP4; 6BA-RP4 |
| RP5 | FWD | 6AA-RP5 |
| RP6 | FWD | 5BA-RP6 |
| RP7 | AWD | 5BA-RP7 |
| RP8 | FWD | 6AA-RP8 |

The factory PDFs were checked visually across the matching type and drive
columns, independently of the MLIT extraction:

- [Honda environment sheet, internal edition 2015-10](https://www.honda.co.jp/auto-archive/stepwgn/normal/2017/common/pdf/stepwgn_environment_list.pdf), PDF page 1. The archive directory says 2017; the document itself says 2015-10.
- [Honda environment sheet, edition 2022-04](https://www.honda.co.jp/auto-archive/stepwgn/normal/2022/common/pdf/stepwgn_environment_list.pdf), PDF page 1.
- [Honda STEP WGN factbook, edition 2022-05](https://www.honda.co.jp/factbook/auto/STEPWGN/220526/P34.pdf), PDF page 1, printed page 34.

[Suzuki Every J Limited factory specifications](https://www.suzuki.co.jp/car/every_j_limited/assets/pdf/detail/detail.pdf),
edition 2025-08, PDF page 1, give both rear-wheel drive and part-time four-wheel
drive under the **same full type 3BD-DA17V**. The type cell spans both drive
columns. Two separately addressed evidence records preserve both values. DA17V
therefore remains ambiguous in chassis-only lookup; a particular listing needs
its own drive evidence. The same document's heated-mirror equipment condition
mentions four-wheel-drive versions, which is not evidence that every vehicle
described by that document has four-wheel drive.

## Reviewed maker aliases

`reviewed-make-aliases.json` is restricted to 13 exact observed raw maker/code
pairs. It does not introduce a general model-name or suffix-based inference.

| Source maker | Exact codes | Canonical make | Identity evidence |
| --- | --- | --- | --- |
| TMT | TRJ240W | Toyota | Toyota Land Cruiser FJ specification, exact full type and named Thai manufacturer |
| TMUK | ZRT272W | Toyota | Toyota Avensis history, exact type and named UK factory |
| ホンダオブアメリカ | NC1 | Honda | Honda NSX specification, exact type and manufacturer/importer |
| ホンダオブザユーケー | FK2, FK7, FK8 | Honda | Honda archived Civic specifications and exact manufacturer/model/type identity table |
| メルセデス・ | 169032, 177012, 177084, 206214C, 246242 | Mercedes Benz | Literal source cells A9 and A10 form the split maker label; each reviewed workbook and sheet is retained |
| 国瑞 | ZWR91W, ZWR96W | Toyota | MLIT rows and Toyota Noah manual's exact type table |

Every mapping retains the original registry maker, type and drive cells, source
SHA256 and an independently addressed identity locator. The mapping changes only
the maker identity used for union; it never substitutes or deletes a drive value.
The original extractions are preserved as inputs rather than silently rewritten.

## Qualified MINI and Jeep brand/code links

A bounded comparison with the already retained V2 model-identity reports dated
2026-08-17 identified legal-manufacturer versus catalog-brand mismatches. The
raw-brand MLIT report has 2,161 distinct literal make/code pairs; all 2,161 were
already present in the expanded reference. Three separately reviewed model-alias
reports have 1,777 canonical-brand/code pairs; before this additional review,
1,732 were present and 45 were absent under the proposed catalog brand.

`qualified-brand-code-evidence.json` records the finite decision for those 45
pairs. **Forty-one MINI codes** have a retained original MLIT type-row witness
whose model identity explicitly contains MINI, although the legal maker field
is BMW. Three Jeep codes, **MK74, JK38S and JK38L**, have literal Jeep model names
in [the retained MLIT workbook](https://www.mlit.go.jp/jidosha/content/001741613.xls),
worksheet `ジープ`, type cells D9/D10/D11 and drive cells O9/O10/O11. The source
maker is Chrysler. These 44 exact relationships are added under their catalog
brands while every original BMW/Chrysler group remains present.

The generator requires each relationship to match an actual retained type-row
witness and the explicit model identity. It copies the entire source group's
drive union and incomplete flag, never a preferred drive. The MINI additions
therefore include 26 complete FWD, 12 complete AWD, two ambiguous groups and one
incomplete group; the three Jeep additions are AWD. In particular MINI XN20
retains `complete:false`. No global MINI-to-BMW or Jeep-to-Chrysler alias exists.

The forty-fifth proposal is **rejected**. The old V2 alias report assigns LX36 to
Jeep Cherokee, but the retained original
[MLIT workbook](https://www.mlit.go.jp/common/001178235.xls), worksheet `Chrysler`,
has model `300` at B9:C9, `ABA-LX36` at D9 and `R` at O9. LX36 remains Chrysler
with RWD; no Jeep LX36 group is created. The old report is retained unchanged as
historical evidence of the rejected proposal. Its content is not treated as a
mechanical specification overriding the primary table.

These historical V2 reports explicitly have `productionConnected:false`. The
current complete supplier chassis directory and the production editable
encyclopedia are not materialized locally. Thus this comparison verifies a
bounded saved-code denominator, not the completeness of today's filter options
or live inventory. No supplier or website requests were made for this comparison.

## Source conflicts remain explicit

- **Porsche G2ML1 and G2NL1:** retained historical manufacturer evidence includes
  rear-wheel drive while the selected MLIT evidence includes AWD. Both remain in
  the union. A narrower new MLIT cohort cannot erase the historical conflict.
- **Suzuki HE33S:** most inspected source rows contain F or A, but the original
  [2023 MLIT Suzuki workbook](https://www.mlit.go.jp/jidosha/content/001741609.xls)
  has type cell D14 `5BA-HE33S` and drive cell R14 `R`. Its SHA256 is
  `f816135e25455ebaa606a05aa2fb39c2b8b1585aa6e2c961ef19f92b3f935b79`.
  That literal disagreement is retained; the builder does not guess a correction.
- The monthly cohort also adds conflicts for BMW 12DM30/22EH30, Fiat
  K9FYH01/K9FYH01L and Suzuki JC74W relative to the selected annual rows. These
  codes remain ambiguous. Publication recency is not a conflict-resolution rule.

## Evidence retention and extraction rules

`source-manifest.json` binds each workbook to its exact URL, original SHA256,
byte count, capture time, annual/monthly publication metadata, worksheet names
and the specific type/maker/drive column headers. Manufacturer sources have
their own URL/hash/page or section metadata. Raw workbook/PDF bytes are not
committed to the repository.

`mlit-groups-*.json` retain compact witnesses for every distinct full type and
observed drive set, with exact source ID, worksheet, row, cell, original merged
anchor and range, source maker and model context. `extraction-issues.json`
retains all 403 unclassified layout rows with their source IDs and affected
previous group where identified. Representatives reduce repeated source rows,
not distinct drive values or uncertainty. The manifest separately records the
full 44,444-row extraction denominator.

The offline extractor follows actual merged ranges. It never forward-fills drive
or vehicle type through an ordinary unmerged empty cell. A repeated header or a
new worksheet resets context; a new maker resets model context. Missing or
modified types are not converted into invented exact chassis codes. A literal
`2WD` alone is not interpreted as FWD or RWD, and `4WS` is not a drive enum.

Make identity follows the official vehicle-name field or an explicitly reviewed
identity relationship. The source corpus is not a complete normalization of every
commercial model/brand spelling used by every feed. Unknown or conflicting
listing evidence must therefore continue to be handled conservatively by the
catalog resolver.

The independent original-cell verification checked **181,214 source-cell
values/anchors** across all 268 original workbooks: 167,107 annual and 14,107
monthly checks, with zero failures. Its retained report is
`source-cell-verification.json`. This verifies extraction fidelity; it does not
assert that every official table is free of mechanical or editorial errors.

## Offline reproduction

The normal build needs Python's standard library and the retained, hashed JSON
inputs. It has no network, credentials, supplier API or storage-write path.

```sh
python scripts/encyclopedia/build-japan-drive-reference-20261208.py
python scripts/encyclopedia/build-japan-drive-reference-20261208.py --check
python scripts/encyclopedia/test-japan-drive-reference-20261208.py
```

`inputs.json` binds the new compact inputs, the 370-row prior-runtime snapshot
and the unchanged historical reviewed group/manufacturer evidence. All paths are
relative to the repository. `--repo-root` and `--output-dir` support an isolated
checkout/output directory. The builder's `--check` mode makes no writes.

Optional original-file verification uses already saved originals and separately
installed `openpyxl`/`xlrd`; it does not install dependencies or fetch anything:

```sh
python scripts/encyclopedia/build-japan-drive-reference-20261208.py \
  --check --verify-workbooks /path/to/original-workbooks
```

The focused Python suite passed **25 tests**, including 12 synthetic source-layout
regressions and 13 union/integrity cases. It covers two drive values under a
merged type, separate merged drive blocks, unmerged blank type taints, maker/model
context reset, split labels, unsupported headers, modified types, source conflicts,
canonical identity union, historical empty rows, integrity failure and the part
capacity guard. Actual RP1–RP8, DA17V and retained Porsche conflict boundaries are
also checked. The qualified-link cases retain all 44 source groups, propagate
conflicts and incomplete flags, reject unproven cross-make identities and reject
the historical LX36-to-Jeep proposal. Production behavior and live inventory
acceptance remain separate release checks.
