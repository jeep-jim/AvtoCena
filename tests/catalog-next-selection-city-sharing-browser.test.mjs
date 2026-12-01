import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedPreparedChinaDetailCityFixture, checkedDealerSelectionSharingFixture,
  checkedSelectionSanctionsFixture} from '../scripts/catalog-next/selection-city-sharing-browser.mjs';

// Synthetic contract fixtures test evidence admission, not the browser itself.
const plan = {runtimeSha:'1'.repeat(40), runtimeTree:'2'.repeat(40)};
const times = {startedAt:'2026-12-01T00:00:00.000Z', finishedAt:'2026-12-01T00:00:01.000Z'};
const copy = value => structuredClone(value);
const city = () => ({contract:'prepared-china-detail-city-browser-v1', mode:'local-fixture', passed:true,
  browserVerified:true, ...plan, ...times, totalCaseCount:12, blockedRequests:[], pageErrors:[],
  cases:[390,1440].flatMap(width => ['guest','staff'].flatMap(audience => ['pinned','preliminary','no-city'].map(scenario => {
    const pinned = scenario !== 'no-city', oldStoredCity = audience === 'guest' ? 'Москва' : 'Омск';
    return {width, audience, scenario, passed:true, oldStoredCity, unexpectedRequests:[], pageErrors:[],
      screenshots:[`${width}-${audience}-${scenario}-initial.png`, `${width}-${audience}-${scenario}-changed.png`],
      ssrCity:pinned ? 'Новокузнецк' : '', hydratedCity:pinned ? 'Новокузнецк' : oldStoredCity,
      initialTotalRub:pinned ? 2500000 : 2380000, initialDeliveryRub:pinned ? 120000 : 0,
      initialBreakdown:[{amountRub:2380000}, ...(pinned ? [{amountRub:120000}] : [])],
      priceLabel:scenario === 'preliminary' ? 'Предварительно под ключ' : pinned ? 'Стоимость под ключ' : 'Ориентир без доставки',
      preliminaryLabelPreserved:true, storagePreserved:true,
      sameCity:{calculateRequests:0, priceUnchanged:true, breakdownUnchanged:true},
      changedCity:{calculateRequests:1, requestedCity:'Казань', existingCalculatePath:true, totalRub:2600000},
      ...(pinned ? {pinnedCityPreserved:true,pinnedPricePreserved:true,pinnedBreakdownPreserved:true,oldCookieIgnored:true,initialCalculateRequests:0}
        : {noCityPreserved:true,storedCityApplied:true,initialCalculateRequests:1})};
  })))});

const sharing = () => {
  const standard = {defaultUrlOnly:true,customUrlOnly:true,captionAbsent:true,customTitleStored:true,customTitleChangesPreparedLink:true,queryPreserved:true};
  return {version:1,kind:'dealer-selection-sharing-browser-v1',passed:true,...times,
    source:{runtimeSha:plan.runtimeSha,runtimeTreeSha:plan.runtimeTree},externalRequests:[],pageErrors:[],realMessengerDeliveryTested:false,
    legacyFlows:[{width:390,passed:true},{width:1440,passed:true}],cases:[
      {id:'mobile-native',width:390,method:'native',miniapp:false,checks:{...standard}},
      {id:'desktop-clipboard',width:1440,method:'clipboard',miniapp:false,checks:{...standard}},
      {id:'mobile-native-error-clipboard',width:390,method:'clipboard',miniapp:false,
        checks:{urlOnly:true,captionAbsent:true,nativeAttemptUrlOnly:true,customTitleStored:true,queryPreserved:true}},
      {id:'mobile-miniapp-clipboard',width:390,method:'clipboard',miniapp:true,
        checks:{urlOnly:true,captionAbsent:true,preparedUrlPreserved:true,noExtraLinkCreation:true,noMessengerApiCalls:true}},
    ]};
};

const sanctions = () => ({passed:true,browserVerified:true,mode:'local-fixture',bundleBuilt:true,status:'passed',...plan,...times,
  cases:[390,1440].flatMap(width => ['light','dark'].map(theme => ({width,theme,passed:true,
    ...Object.fromEntries(['realCatalogCard','soldHiddenWithSanctions','soldPreservedWithoutSanctions','duplicatePowerAbsent',
      'cardLinkPreserved','cardNavigationPrevented','codeSearch','unknownCodeEmptyState','focusTrap','focusRestored','escape',
      'backdrop','closeButton','detailGuide','verticalTableScroll','realRoutePreloader','sanctionsRouteLoaderAbsent',
      'normalCardNavigationLoader','brandLogos','smallBrandLabels'].map(key=>[key,true])),
    realCatalogPriceVariants:['seller','calculated'],rows:36,codes:75,brands:8,
    mobileGripSwipe:width===390?true:'not-applicable',mobileCardGripSwipe:width===390?true:'not-applicable',horizontalOverflow:false,
    interactionApiRequests:0,supplierRequests:0,externalRequests:0,blockedRequests:[],pageErrors:[],
    screenshots:Array.from({length:6},(_,index)=>`${width}-${theme}-${index}.png`),
    normalNavigationScreenshot:`${width}-${theme}-navigation.png`,
    brandLogoProof:Array.from({length:8},(_,index)=>({name:`Brand ${index}`,src:`/brand-logos/local/${theme}/${index}.svg`,
      width:100,nameBelowLogo:true,labelSize:11,imageFitsCell:true})),
  })))});

test('city requires the complete guest/staff desktop/mobile pinned, preliminary and old no-city matrix', () => {
  const valid=city(); assert.equal(checkedPreparedChinaDetailCityFixture(valid,plan),valid);
  for (const mutate of [r=>r.cases.pop(),r=>r.cases.push(copy(r.cases[0])),r=>r.cases[0].audience='other',
    r=>r.cases[1]=copy(r.cases[0]),r=>r.totalCaseCount=11,r=>r.browserVerified=false,
    r=>r.runtimeSha='3'.repeat(40),r=>r.runtimeTree='3'.repeat(40),r=>r.finishedAt='invalid',
    r=>r.finishedAt='2025-01-01T00:00:00Z',r=>r.pageErrors.push('page failed'),r=>r.blockedRequests.push({})]) {
    const bad=city(); mutate(bad); assert.throws(()=>checkedPreparedChinaDetailCityFixture(bad,plan));
  }
});

test('city same-value no-POST/no-price-change, changed-city existing POST and cookie preservation are all mandatory', () => {
  for (const mutate of [r=>r.sameCity.calculateRequests=1,r=>r.sameCity.priceUnchanged=false,
    r=>r.sameCity.breakdownUnchanged=false,r=>r.changedCity.calculateRequests=0,r=>r.changedCity.calculateRequests=2,
    r=>r.changedCity.requestedCity='Москва',r=>r.changedCity.existingCalculatePath=false,r=>r.changedCity.totalRub=2500000,
    r=>r.oldCookieIgnored=false,r=>r.initialCalculateRequests=1,r=>r.pinnedCityPreserved=false,r=>r.pinnedPricePreserved=false,
    r=>r.pinnedBreakdownPreserved=false,r=>r.storagePreserved=false,r=>r.hydratedCity='Москва',
    r=>r.initialTotalRub=2499999,r=>r.initialDeliveryRub=0,r=>r.initialBreakdown.pop(),r=>r.pageErrors.push('error'),
    r=>r.unexpectedRequests.push({method:'POST'}),r=>r.screenshots[1]=r.screenshots[0]]) {
    const bad=city(); mutate(bad.cases[0]); assert.throws(()=>checkedPreparedChinaDetailCityFixture(bad,plan));
  }
  for (const mutate of [r=>r.oldCookieIgnored=true,r=>r.storedCityApplied=false,r=>r.noCityPreserved=false,r=>r.initialCalculateRequests=0]) {
    const bad=city(); mutate(bad.cases.find(row=>row.scenario==='no-city')); assert.throws(()=>checkedPreparedChinaDetailCityFixture(bad,plan));
  }
  const preliminary=city(); preliminary.cases.find(row=>row.scenario==='preliminary').priceLabel='Стоимость под ключ';
  assert.throws(()=>checkedPreparedChinaDetailCityFixture(preliminary,plan));
});

test('sharing requires every native/clipboard/fallback/miniapp path, preserved legacy flows and URL-only payload', () => {
  const valid=sharing(); assert.equal(checkedDealerSelectionSharingFixture(valid,plan),valid);
  for (const mutate of [r=>r.cases.pop(),r=>r.cases[0]=copy(r.cases[1]),r=>r.legacyFlows.pop(),r=>r.legacyFlows[0].passed=false,
    r=>r.legacyFlows[1].width=390,r=>r.source.runtimeSha='4'.repeat(40),r=>r.source.runtimeTreeSha='4'.repeat(40),
    r=>r.realMessengerDeliveryTested=true,r=>r.externalRequests.push({}),r=>r.pageErrors.push('failure'),r=>r.passed=false,
    r=>r.finishedAt='invalid']) {
    const bad=sharing(); mutate(bad); assert.throws(()=>checkedDealerSelectionSharingFixture(bad,plan));
  }
  for (let index=0;index<4;index++) for (const key of Object.keys(valid.cases[index].checks)) {
    const bad=sharing(); bad.cases[index].checks[key]=false; assert.throws(()=>checkedDealerSelectionSharingFixture(bad,plan),key);
    const missing=sharing(); delete missing.cases[index].checks[key]; assert.throws(()=>checkedDealerSelectionSharingFixture(missing,plan),key);
  }
});

test('successor sanctions evidence adds real navigation control, eight measured logos and separate navigation screenshots', () => {
  const valid=sanctions(); assert.equal(checkedSelectionSanctionsFixture(valid,plan),valid);
  for (const mutate of [r=>r.runtimeSha='4'.repeat(40),r=>r.runtimeTree='4'.repeat(40),r=>r.cases.pop(),
    r=>r.browserVerified=false,r=>r.mode='build-only']) {
    const bad=sanctions(); mutate(bad); assert.throws(()=>checkedSelectionSanctionsFixture(bad,plan));
  }
  for (const mutate of [r=>r.realRoutePreloader=false,r=>r.sanctionsRouteLoaderAbsent=false,r=>r.normalCardNavigationLoader=false,
    r=>r.brandLogos=false,r=>r.smallBrandLabels=false,r=>r.normalNavigationScreenshot=undefined,
    r=>r.normalNavigationScreenshot=r.screenshots[0],r=>r.brandLogoProof.pop(),r=>r.brandLogoProof[0].width=0,
    r=>r.brandLogoProof[0].labelSize=12,r=>r.brandLogoProof[0].nameBelowLogo=false,
    r=>r.brandLogoProof[0].imageFitsCell=false,r=>r.brandLogoProof[0].src='https://external.invalid/logo.svg',
    r=>r.soldHiddenWithSanctions=false,r=>r.soldPreservedWithoutSanctions=false,r=>r.supplierRequests=1]) {
    const bad=sanctions(); mutate(bad.cases[0]); assert.throws(()=>checkedSelectionSanctionsFixture(bad,plan));
  }
});
