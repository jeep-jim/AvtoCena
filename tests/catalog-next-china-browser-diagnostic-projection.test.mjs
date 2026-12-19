import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {projectChinaBrowserDiagnostic as project} from './helpers/japan-lifecycle-release-projection.mjs';

const source=readFileSync(new URL('../scripts/catalog-next/daily-release.mjs',import.meta.url),'utf8');
const old='0f123fcd356234359fcfdc276f5f2418a99f6591110c483b0b4217b143fb794a';
const digest=value=>createHash('sha256').update(value).digest('hex');
test('only the exact failed-browser observation restores the unchanged China installer',()=>{
 const restored=project(source);
 assert.equal(digest(restored),old);
 assert.equal(project(restored),restored);
 for(const part of ['result.nonce !== nonce','result.generationManifestSha256 !== candidate.generationManifestSha256',
  'result.precedingSpeedReportSha256 !== hash(speedRaw)','if (detailsExit !== 0)',"need(detailsExit === 0, 'browser_details_failed')",
  "await progress('release_browser_'"]){
  assert.ok(source.includes(part));
  assert.throws(()=>project(source.replace(part,'modified')),/exact reviewed bytes/);
 }
 assert.throws(()=>project(source+source),/exact reviewed bytes/);
 for(const guard of ['details.passed === true','browser.speedGuard?.passed === true','saved?.saved === true']){
  assert.ok(source.includes(guard));
  assert.notEqual(digest(project(source.replace(guard,'true'))),old);
 }
});
