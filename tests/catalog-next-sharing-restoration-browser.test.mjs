import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedSelectionSocialHttpFixture, checkedSharingRestorationNextFixture, checkedSharingRestorationOfferFixture,
  checkedSelectionClipboardFixture, selectionSocialPreviewFixtureProofPassed, SHARING_RESTORATION_NEXT_CASES,
  SHARING_RESTORATION_OFFER_CASES, SHARING_RESTORATION_CLIPBOARD_CHECKS, SELECTION_SHARING_COMPATIBILITY_CLIPBOARD_CHECKS}
  from '../scripts/catalog-next/selection-social-preview-browser.mjs';
import {checkedDealerSelectionSharingFixture} from '../scripts/catalog-next/sharing-restoration-browser.mjs';
import {selectionCompatibilityPlan, selectionCompatibilityFixtureProof,
  selectionCompatibilityHttpReport, selectionCompatibilityClipboardReport} from './helpers/selection-sharing-compatibility-fixture.mjs';
import {sharingRestorationPlan, sharingRestorationFixtureProof, sharingRestorationNextReport,
  sharingRestorationOfferReport, sharingRestorationClipboardReport, sharingRestorationSelectionReport}
  from './helpers/sharing-restoration-browser-fixture.mjs';

test('restoration requires actual Next production HTML, hydration, JPEG and all nine response scenarios', () => {
  const plan=sharingRestorationPlan(), valid=sharingRestorationNextReport(plan);
  assert.equal(checkedSelectionSocialHttpFixture(valid,plan),valid);
  assert.equal(checkedSharingRestorationNextFixture(valid,plan),valid);
  assert.equal(SHARING_RESTORATION_NEXT_CASES.length,9);
  for (const [index, row] of SHARING_RESTORATION_NEXT_CASES.entries()) for (const key of row.checks) for (const value of [false,undefined,'true']) {
    const bad=sharingRestorationNextReport(plan);bad.cases[index].checks[key]=value;
    assert.throws(()=>checkedSharingRestorationNextFixture(bad,plan),undefined,`${index}:${key}`);
  }
  for (const mutate of [r=>r.productionNextVerified=false,r=>r.browserVerified=false,r=>r.httpVerified=false,
    r=>r.nextBuildId='',r=>r.nextBuildId='../untrusted',r=>r.kind='selection-social-preview-http-v1',
    r=>r.cases.pop(),r=>r.cases[1]=structuredClone(r.cases[0]),r=>r.cases[0].checks.extra=true,
    r=>r.runtimeSha='5'.repeat(40),r=>r.runtimeTree='6'.repeat(40),r=>r.workingTreeClean=false,
    r=>r.realMessengerDeliveryTested=true,r=>r.pageErrors.push('error'),r=>r.externalRequests.push('/source'),
    r=>r.startedAt='invalid',r=>r.finishedAt='2025-01-01T00:00:00Z',r=>r.error='ignored',
    r=>r.screenshots.pop(),r=>r.screenshots[0].path='../390-next-preview.png',
    r=>r.screenshots[0].sha256='',r=>r.screenshots[1]=structuredClone(r.screenshots[0]),r=>r.screenshots[0].height=900]) {
    const bad=sharingRestorationNextReport(plan);mutate(bad);assert.throws(()=>checkedSharingRestorationNextFixture(bad,plan));
  }
});

test('ordinary offer sharing requires eight actual UI cases, full clipboard message and unfinished-calculation safety', () => {
  const plan=sharingRestorationPlan(), valid=sharingRestorationOfferReport(plan);
  assert.equal(SHARING_RESTORATION_OFFER_CASES.length,4);
  assert.equal(checkedSharingRestorationOfferFixture(valid,plan),valid);
  for (const [index,row] of valid.cases.entries()) for (const key of Object.keys(row.checks)) for (const value of [false,undefined,'true']) {
    const bad=sharingRestorationOfferReport(plan);bad.cases[index].checks[key]=value;
    assert.throws(()=>checkedSharingRestorationOfferFixture(bad,plan),undefined,`${row.width}:${row.scenario}:${key}`);
  }
  for (const mutate of [r=>r.cases.pop(),r=>r.cases[1]=structuredClone(r.cases[0]),r=>r.cases[0].width=400,
    r=>r.cases[0].scenario='other',r=>r.cases[0].checks.extra=true,r=>r.cases[0].passed=false,
    r=>r.source.runtimeSha='5'.repeat(40),r=>r.source.runtimeTreeSha='6'.repeat(40),r=>r.workingTreeClean=false,
    r=>r.realMessengerDeliveryTested=true,r=>r.pageErrors.push('error'),r=>r.externalRequests.push('/calculate'),
    r=>r.screenshots.pop(),r=>r.screenshots[0].path='../390-offer-ready.png',r=>r.screenshots[0].sha256='invalid',
    r=>r.screenshots[1]=structuredClone(r.screenshots[0]),r=>r.screenshots[0].height=900]) {
    const bad=sharingRestorationOfferReport(plan);mutate(bad);assert.throws(()=>checkedSharingRestorationOfferFixture(bad,plan));
  }
});

test('ordinary sharing rejects missing native-gallery accessibility evidence at either viewport', () => {
  const plan=sharingRestorationPlan();
  for (const width of [390,1440]) {
    const bad=sharingRestorationOfferReport(plan);
    const row=bad.cases.find(row=>row.width===width&&row.scenario==='legacy-message');
    assert.equal(row.checks.nativeDialogShareAccessible,true);
    delete row.checks.nativeDialogShareAccessible;
    assert.throws(()=>checkedSharingRestorationOfferFixture(bad,plan),undefined,`${width}:nativeDialogShareAccessible`);
  }
});

test('selection restoration requires original default/custom captions and a visible prepared URL without changing legacy flow checks', () => {
  const plan=sharingRestorationPlan(), valid=sharingRestorationSelectionReport(plan);
  assert.equal(checkedDealerSelectionSharingFixture(valid,plan),valid);
  for (const [index,row] of valid.cases.entries()) for (const key of Object.keys(row.checks)) for (const value of [false,undefined,'true']) {
    const bad=sharingRestorationSelectionReport(plan);bad.cases[index].checks[key]=value;
    assert.throws(()=>checkedDealerSelectionSharingFixture(bad,plan),undefined,`${row.id}:${key}`);
  }
  const wrong=sharingRestorationSelectionReport(plan);wrong.cases[0].checks.captionAbsent=true;
  assert.throws(()=>checkedDealerSelectionSharingFixture(wrong,plan));
  assert.throws(()=>checkedDealerSelectionSharingFixture(valid,selectionCompatibilityPlan()));
});

test('clipboard restoration preserves denial, native retry, real paste and stale response gates while restoring caption text', () => {
  const plan=sharingRestorationPlan(), valid=sharingRestorationClipboardReport(plan);
  assert.equal(SHARING_RESTORATION_CLIPBOARD_CHECKS.length,25);
  assert.equal(SELECTION_SHARING_COMPATIBILITY_CLIPBOARD_CHECKS.length,24);
  assert.equal(checkedSelectionClipboardFixture(valid,plan),valid);
  for (const index of [0,1]) for (const key of SHARING_RESTORATION_CLIPBOARD_CHECKS) for (const value of [false,undefined,'true']) {
    const bad=sharingRestorationClipboardReport(plan);bad.cases[index].checks[key]=value;
    assert.throws(()=>checkedSelectionClipboardFixture(bad,plan),undefined,`${index}:${key}`);
  }
  assert.throws(()=>checkedSelectionClipboardFixture(selectionCompatibilityClipboardReport(plan),plan));
});

test('accepted R4 reports stay unchanged and cannot stand in for restoration evidence', () => {
  const old=selectionCompatibilityPlan(), next=sharingRestorationPlan();
  const oldHttp=selectionCompatibilityHttpReport(old), oldClipboard=selectionCompatibilityClipboardReport(old);
  assert.equal(checkedSelectionSocialHttpFixture(oldHttp,old),oldHttp);
  assert.equal(checkedSelectionClipboardFixture(oldClipboard,old),oldClipboard);
  assert.equal(selectionSocialPreviewFixtureProofPassed(selectionCompatibilityFixtureProof(old),old),true);
  Object.assign(oldHttp,{runtimeSha:next.runtimeSha,runtimeTree:next.runtimeTree});
  oldClipboard.source={runtimeSha:next.runtimeSha,runtimeTreeSha:next.runtimeTree};
  assert.throws(()=>checkedSelectionSocialHttpFixture(oldHttp,next));
  assert.throws(()=>checkedSelectionClipboardFixture(oldClipboard,next));
  assert.throws(()=>checkedSharingRestorationNextFixture(sharingRestorationNextReport(old),old));
  assert.throws(()=>checkedSharingRestorationOfferFixture(sharingRestorationOfferReport(old),old));
});

test('the exact successor requires seven bound reports, forty-one cases and sixty screenshot manifests', () => {
  const plan=sharingRestorationPlan(), valid=sharingRestorationFixtureProof(plan);
  assert.equal(selectionSocialPreviewFixtureProofPassed(valid,plan),true);
  assert.equal(Object.keys(valid.reports).length,7);
  assert.equal(Object.values(valid.reports).reduce((sum,row)=>sum+row.caseCount,0),41);
  assert.equal(Object.values(valid.reports).reduce((sum,row)=>sum+row.screenshotCount,0),60);
  for (const mutate of [p=>delete p.reports.offerSharing,p=>delete p.reports.social,p=>p.reports.extra=p.reports.social,
    p=>p.reports.social.contract='selection-social-preview-http-v1',p=>p.reports.social.screenshotCount=0,
    p=>p.reports.offerSharing.caseCount=7,p=>p.reports.offerSharing.screenshotCount=0,
    p=>p.reports.offerSharing.sha256='',p=>p.reports.offerSharing.screenshotManifestSha256='',
    p=>p.reports.offerSharing.bytes=0,p=>p.runtimeSha='5'.repeat(40),p=>p.runtimeTree='6'.repeat(40),
    p=>p.realMessengerDeliveryTested=true,p=>p.externalRequests=1,p=>p.offlineFixtures=false]) {
    const bad=sharingRestorationFixtureProof(plan);mutate(bad);assert.equal(selectionSocialPreviewFixtureProofPassed(bad,plan),false);
  }
  assert.equal(selectionSocialPreviewFixtureProofPassed(selectionCompatibilityFixtureProof(plan),plan),false);
});
