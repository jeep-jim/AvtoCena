import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedJapanMiniRelatedCountFixture} from '../scripts/catalog-next/japan-mini-related-count-browser.mjs';

// Synthetic evidence-admission fixtures, never a claim of a browser run.
const plan={runtimeSha:'1'.repeat(40),runtimeTree:'2'.repeat(40)};
const names=['miniLabel','sourceIdentityAndUrlPreserved','ordinaryBmwAndChinaPreserved','sourceCountPlusStock',
  'precisionMetadata','stale','unknown','unproven','stockUnavailable','zero','duplicateCountAbsent','stockAllLink'];
const report=()=>({version:1,kind:'japan-mini-related-count-browser-v1',mode:'local-fixture',...plan,
  workingTreeClean:true,startedAt:'2026-12-01T00:00:00.000Z',finishedAt:'2026-12-01T00:00:01.000Z',
  passed:true,browserVerified:true,externalRequests:[],pageErrors:[],
  cases:[390,1440].map(width=>({viewport:{width,height:850},passed:true,
    checks:Object.fromEntries(names.map(name=>[name,true]))})),
  screenshots:[390,1440].map(width=>({width,height:850,path:width+'-source.png',sha256:'3'.repeat(64)}))});

test('MINI/count offline proof requires both real viewport matrices and exact runtime metadata', () => {
  const valid=report();assert.equal(checkedJapanMiniRelatedCountFixture(valid,plan),valid);
  for (const mutate of [r=>r.cases.pop(),r=>r.cases.push(structuredClone(r.cases[0])),r=>r.cases[1]=structuredClone(r.cases[0]),
    r=>r.cases[0].viewport.width=400,r=>r.cases[0].viewport.height=900,r=>r.cases[0].passed=false,
    r=>r.runtimeSha='4'.repeat(40),r=>r.runtimeTree='4'.repeat(40),r=>r.workingTreeClean=false,
    r=>r.mode='live',r=>r.browserVerified=false,r=>r.passed='true',r=>r.startedAt='invalid',
    r=>r.finishedAt='2025-01-01T00:00:00Z',r=>r.externalRequests.push('/api/catalog'),r=>r.pageErrors.push('error'),
    r=>r.extra='unreviewed']) {
    const bad=report();mutate(bad);assert.throws(()=>checkedJapanMiniRelatedCountFixture(bad,plan));
  }
});

test('every MINI identity, count precision and unavailable-state check is mandatory on both widths', () => {
  for (const index of [0,1]) for (const name of names) for (const replacement of [false,undefined,'true',1]) {
    const bad=report();bad.cases[index].checks[name]=replacement;
    assert.throws(()=>checkedJapanMiniRelatedCountFixture(bad,plan),undefined,`${index}:${name}:${replacement}`);
  }
  const extra=report();extra.cases[0].checks.additional=true;
  assert.throws(()=>checkedJapanMiniRelatedCountFixture(extra,plan));
});

test('screenshots must bind both exact viewport files and SHA256 evidence without path traversal', () => {
  for (const mutate of [r=>r.screenshots.pop(),r=>r.screenshots[1]=structuredClone(r.screenshots[0]),
    r=>r.screenshots[0].path='../390-source.png',r=>r.screenshots[0].path='/390-source.png',
    r=>r.screenshots[0].path='390-other.png',r=>r.screenshots[0].height=1700,
    r=>r.screenshots[0].sha256='invalid',r=>delete r.screenshots[0].sha256]) {
    const bad=report();mutate(bad);assert.throws(()=>checkedJapanMiniRelatedCountFixture(bad,plan));
  }
});
