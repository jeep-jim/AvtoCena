import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedSelectionSocialHttpFixture, checkedSelectionClipboardFixture, SELECTION_SOCIAL_HTTP_CASES}
  from '../scripts/catalog-next/selection-social-preview-browser.mjs';
// Synthetic admission fixtures only, not claimed HTTP or browser executions.
const plan={runtimeSha:'1'.repeat(40),runtimeTree:'2'.repeat(40)};
const dates={startedAt:'2026-12-01T00:00:00.000Z',finishedAt:'2026-12-01T00:00:01.000Z'};
const clipboardNames=['customTitleStored','filtersAndCityPreserved','urlOnly','deniedClipboardVisible','manualSelection',
  'responsiveFallback','retryReusesLink','missingClipboardVisible','titleChangeInvalidates','filtersChangeInvalidates',
  'closeReopenPreserves','nativeCancelDoesNotCopy','repeatedNativeDeniedFallsBack','successfulRetry','stalePreparationNotShared',
  'noRawError','noFalseCopied'];
const httpReport=()=>({version:1,kind:'selection-social-preview-http-v1',mode:'local-fixture',...plan,...dates,
  workingTreeClean:true,passed:true,httpVerified:true,browserVerified:false,externalRequests:[],pageErrors:[],
  realMessengerDeliveryTested:false,screenshots:[],cases:SELECTION_SOCIAL_HTTP_CASES.map(({id,checks})=>({id,passed:true,
    checks:Object.fromEntries(checks.map(name=>[name,true]))}))});
const clipboardReport=()=>({version:1,kind:'dealer-selection-clipboard-browser-v1',passed:true,
  source:{runtimeSha:plan.runtimeSha,runtimeTreeSha:plan.runtimeTree},workingTreeClean:true,...dates,
  cases:[390,1440].map(width=>({id:'clipboard-fallback-'+width,width,
    checks:Object.fromEntries(clipboardNames.map(name=>[name,true]))})),
  screenshots:[390,1440].map(width=>({width,height:850,path:width+'-clipboard-denied.png',sha256:'3'.repeat(64)})),
  externalRequests:[],pageErrors:[],realMessengerDeliveryTested:false});

test('social fixture admission distinguishes complete HTTP observation from browser or real-messenger claims',()=>{
  const valid=httpReport();assert.equal(checkedSelectionSocialHttpFixture(valid,plan),valid);
  for(const mutate of [r=>r.cases.pop(),r=>r.cases[1]=structuredClone(r.cases[0]),r=>r.runtimeSha='4'.repeat(40),
    r=>r.runtimeTree='4'.repeat(40),r=>r.workingTreeClean=false,r=>r.httpVerified=false,r=>r.browserVerified=true,
    r=>r.realMessengerDeliveryTested=true,r=>r.externalRequests.push('/external'),r=>r.pageErrors.push('error'),
    r=>r.mode='live',r=>r.passed='true',r=>r.startedAt='bad',r=>r.finishedAt='2020-01-01T00:00:00Z',
    r=>r.screenshots.push('invented.png'),r=>r.error='ignored failure']){
    const bad=httpReport();mutate(bad);assert.throws(()=>checkedSelectionSocialHttpFixture(bad,plan));
  }
});

test('every user-agent, head, custom-title, image, legacy, privacy, HEAD and destination assertion is mandatory',()=>{
  assert.equal(SELECTION_SOCIAL_HTTP_CASES.length,8);
  for(const [index,{checks}] of SELECTION_SOCIAL_HTTP_CASES.entries()) for(const name of checks) for(const value of [false,undefined,'true',1]){
    const bad=httpReport();bad.cases[index].checks[name]=value;
    assert.throws(()=>checkedSelectionSocialHttpFixture(bad,plan),undefined,`${index}:${name}:${value}`);
  }
  const bad=httpReport();bad.cases[0].checks.unreviewed=true;
  assert.throws(()=>checkedSelectionSocialHttpFixture(bad,plan));
});

test('clipboard proof requires both real viewport matrices and all denial/retry/cancel/selection protections',()=>{
  const valid=clipboardReport();assert.equal(checkedSelectionClipboardFixture(valid,plan),valid);
  for(const index of [0,1])for(const name of clipboardNames)for(const value of [false,undefined,'true',1]){
    const bad=clipboardReport();bad.cases[index].checks[name]=value;
    assert.throws(()=>checkedSelectionClipboardFixture(bad,plan),undefined,`${index}:${name}:${value}`);
  }
  for(const mutate of [r=>r.cases.pop(),r=>r.cases[1]=structuredClone(r.cases[0]),r=>r.cases[0].id='arbitrary',
    r=>r.cases[0].width=400,r=>r.source.runtimeSha='4'.repeat(40),r=>r.source.runtimeTreeSha='4'.repeat(40),
    r=>r.workingTreeClean=false,r=>r.realMessengerDeliveryTested=true,r=>r.externalRequests.push('/api'),
    r=>r.pageErrors.push('error'),r=>r.passed=1,r=>r.startedAt='invalid',r=>r.error='ignored failure']){
    const bad=clipboardReport();mutate(bad);assert.throws(()=>checkedSelectionClipboardFixture(bad,plan));
  }
});

test('clipboard screenshots bind both exact dimensions, filenames and hashes without traversal',()=>{
  for(const mutate of [r=>r.screenshots.pop(),r=>r.screenshots[1]=structuredClone(r.screenshots[0]),
    r=>r.screenshots[0].path='../390-clipboard-denied.png',r=>r.screenshots[0].path='/390-clipboard-denied.png',
    r=>r.screenshots[0].path='390-other.png',r=>r.screenshots[0].height=1700,
    r=>r.screenshots[0].sha256='invalid',r=>delete r.screenshots[0].sha256]){
    const bad=clipboardReport();mutate(bad);assert.throws(()=>checkedSelectionClipboardFixture(bad,plan));
  }
});
