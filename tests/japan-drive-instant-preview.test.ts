import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source = (file:string) => readFileSync('apps/web/components/catalog/'+file,'utf8');
const filters = source('CatalogFilters.tsx');
const styles = source('catalog-sidebar.css');

test('the Japan 4WD shortcut preserves other filters, typing delays, city and Back', () => {
  assert.match(filters,/auctionResults && !dealer && initial\.market === "japan" && !initial\.stock/);
  assert.match(filters,/!initial\.drive && draft\.drive === "awd" && draft\.market === "japan" && !draft\.stock/);
  assert.match(filters,/selectingAwd && catalogQuery\(\{\.\.\.draft, drive:""\}, sortKey, sortDirection\) === appliedQuery/);
  assert.match(filters,/\? 650 : committedRangeOnly \|\| onlyAwdChanged \? 0 : 180/);
  assert.match(filters,/waitingForAwd && onlyAwdChanged && !initial\.after && \(!initial\.page \|\| initial\.page === "1"\)/);
  assert.match(filters,/drivePreview\?\.formKey === formKey\s+&& drivePreview\.city === selectedCity/);
  assert.match(filters,/setDrivePreview\(null\);\s+persistCity\(city\)/);
  assert.match(filters,/addEventListener\("popstate", cancel\)/);
  assert.match(filters,/removeEventListener\("popstate", cancel\)/);
});

test('the pending subset uses existing card drive evidence and does not own totals or pagination', () => {
  assert.match(filters,/waitingForAwd = pending && selectingAwd/);
  assert.match(filters,/data-japan-drive-preview=\{waitingForAwd \? previewAwd \? "awd" : "pending" : undefined\}/);
  assert.match(filters,/countLabel=waitingForAwd\?"":auctionResults\?ajesCountLabel/);
  assert.match(styles,/main\.ac-ajes-catalog:has\(\[data-japan-drive-preview\]\) \[data-japan-count-label\]\{visibility:hidden\}/);
  assert.match(styles,/\[data-catalog-japan-grid\] \+ div\{display:none!important\}/);
  // Suppress non-matches only when the grid has at least one confirmed AWD.
  assert.match(styles,/\[data-japan-drive-preview="awd"\]\)\s+\[data-catalog-japan-grid\]:has\(\[data-japan-drive="awd"\]\) article:not\(:has\(\[data-japan-drive="awd"\]\)\)\{display:none!important\}/);
  assert.equal(source('CatalogCard.tsx').match(/data-japan-drive=\{o\.drive\}/g)?.length,2,'tile and list');
  assert.match(source('CatalogLoadMore.tsx'),/data-catalog-japan-grid/);
});
