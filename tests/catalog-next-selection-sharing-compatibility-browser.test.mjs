import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedSelectionSocialHttpFixture,checkedSelectionClipboardFixture,SELECTION_SOCIAL_HTTP_CASES,
  SELECTION_SHARING_COMPATIBILITY_SOCIAL_HTTP_CASES,SELECTION_SHARING_COMPATIBILITY_CLIPBOARD_CHECKS}
  from '../scripts/catalog-next/selection-social-preview-browser.mjs';
import {selectionPreviewPlan} from './helpers/selection-social-preview-fixture.mjs';
import {selectionCompatibilityPlan,selectionCompatibilityHttpReport,selectionCompatibilityClipboardReport}
  from './helpers/selection-sharing-compatibility-fixture.mjs';

test('the successor requires both public photo routes allowed and private APIs blocked by real robots bytes',()=>{
  const plan=selectionCompatibilityPlan(),valid=selectionCompatibilityHttpReport();
  assert.equal(SELECTION_SOCIAL_HTTP_CASES.length,8);
  assert.deepEqual(SELECTION_SHARING_COMPATIBILITY_SOCIAL_HTTP_CASES.slice(0,8),SELECTION_SOCIAL_HTTP_CASES);
  assert.equal(SELECTION_SHARING_COMPATIBILITY_SOCIAL_HTTP_CASES.length,9);
  assert.equal(checkedSelectionSocialHttpFixture(valid,plan),valid);
  const robots=SELECTION_SHARING_COMPATIBILITY_SOCIAL_HTTP_CASES[8];assert.equal(robots.id,'public-preview-robots');
  for(const key of robots.checks)for(const value of [false,undefined,'true',1]){
    const bad=selectionCompatibilityHttpReport();bad.cases[8].checks[key]=value;
    assert.throws(()=>checkedSelectionSocialHttpFixture(bad,plan),undefined,key);
  }
  for(const change of [p=>p.cases.pop(),p=>p.cases.push(structuredClone(p.cases[8])),
    p=>p.cases[8].checks.unreviewed=true,p=>p.realMessengerDeliveryTested=true]){
    const bad=selectionCompatibilityHttpReport();change(bad);assert.throws(()=>checkedSelectionSocialHttpFixture(bad,plan));
  }
});

test('both viewports require actual clipboard text, trusted native retry and all existing denial protections',()=>{
  const plan=selectionCompatibilityPlan(),valid=selectionCompatibilityClipboardReport();
  assert.equal(SELECTION_SHARING_COMPATIBILITY_CLIPBOARD_CHECKS.length,24);
  assert.equal(checkedSelectionClipboardFixture(valid,plan),valid);
  for(const index of [0,1])for(const key of SELECTION_SHARING_COMPATIBILITY_CLIPBOARD_CHECKS)for(const value of [false,undefined,'true',1]){
    const bad=selectionCompatibilityClipboardReport();bad.cases[index].checks[key]=value;
    assert.throws(()=>checkedSelectionClipboardFixture(bad,plan),undefined,`${index}:${key}`);
  }
  for(const change of [p=>p.cases.pop(),p=>p.cases[1]=structuredClone(p.cases[0]),
    p=>p.cases[0].checks.unreviewed=true,p=>p.realMessengerDeliveryTested=true,p=>p.screenshots.pop()]){
    const bad=selectionCompatibilityClipboardReport();change(bad);assert.throws(()=>checkedSelectionClipboardFixture(bad,plan));
  }
});

test('new evidence cannot silently replace or expand the accepted R2 matrix',()=>{
  const old=selectionPreviewPlan(),next=selectionCompatibilityPlan();
  const oldHttp=selectionCompatibilityHttpReport(old),oldClipboard=selectionCompatibilityClipboardReport(old);
  assert.throws(()=>checkedSelectionSocialHttpFixture(oldHttp,old));
  assert.throws(()=>checkedSelectionClipboardFixture(oldClipboard,old));
  oldHttp.cases.pop();
  for(const row of oldClipboard.cases)for(const key of SELECTION_SHARING_COMPATIBILITY_CLIPBOARD_CHECKS.slice(17))delete row.checks[key];
  assert.equal(checkedSelectionSocialHttpFixture(oldHttp,old),oldHttp);
  assert.equal(checkedSelectionClipboardFixture(oldClipboard,old),oldClipboard);
  Object.assign(oldHttp,{runtimeSha:next.runtimeSha,runtimeTree:next.runtimeTree});
  oldClipboard.source={runtimeSha:next.runtimeSha,runtimeTreeSha:next.runtimeTree};
  assert.throws(()=>checkedSelectionSocialHttpFixture(oldHttp,next));
  assert.throws(()=>checkedSelectionClipboardFixture(oldClipboard,next));
});
