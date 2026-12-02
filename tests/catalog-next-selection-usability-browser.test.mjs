import test from 'node:test';
import assert from 'node:assert/strict';
import {SELECTION_USABILITY_EXACT_SOURCE_PROOF,SELECTION_USABILITY_RETAINED_RUNTIME,SELECTION_USABILITY_CODE_PATHS,isSelectionUsabilityProfile}
 from '../scripts/catalog-next/selection-usability-code-scope.mjs';
import {SELECTION_USABILITY_FIXTURES,SELECTION_NAVIGATION_CASES,SELECTION_FILTER_CASES,SELECTION_BRAND_HEIGHT_CHECKS,
 checkedSelectionNavigationFixture,checkedSelectionFilterUsabilityFixture} from '../scripts/catalog-next/selection-usability-browser.mjs';
import {sharingRestorationPlan} from './helpers/sharing-restoration-browser-fixture.mjs';

const copy=value=>structuredClone(value);
function plan(){return {codeScope:'catalog-japan-stability-v1',retainedRuntime:SELECTION_USABILITY_RETAINED_RUNTIME,
 runtimeSha:SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeSha,runtimeTree:SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeTree,
 runtimeDiffSha256:SELECTION_USABILITY_EXACT_SOURCE_PROOF.runtimeDiffSha256,runtimeFiles:[...SELECTION_USABILITY_CODE_PATHS],
 acceptancePolicy:'japan-functional-observed-timing-v1',countAcceptance:'japan-source-count-v1'};}
function common(p,kind){return {version:1,kind,passed:true,source:{runtimeSha:p.runtimeSha,runtimeTreeSha:p.runtimeTree},workingTreeClean:true,
 startedAt:'2026-12-02T07:00:00.000Z',finishedAt:'2026-12-02T07:00:20.000Z',cases:[],screenshots:[],pageErrors:[],externalRequests:[],routerTransport:'fixture'};}
const checks=names=>Object.fromEntries(names.map(name=>[name,true]));
const picture=(name,width,height)=>({path:name,width,height,sha256:'a'.repeat(64),bytes:10000});
function navigation(p=plan()){
 const report={...common(p,'selection-navigation-browser-v1'),clipboardTransport:'fixture-success-and-denial',realMessengerDeliveryTested:false};
 report.cases=[390,1440].flatMap(width=>Object.entries(SELECTION_NAVIGATION_CASES).map(([name,list])=>({id:name+'-'+width,width,checks:checks(list),
  ...(name==='filter-position'?{layout:width===1440?'desktop-display-contents':'mobile-fixed-body'}:{})})));
 report.screenshots=[390,1440].flatMap(width=>[picture('selection-'+width+'.png',width,900),picture('offer-'+width+'.png',width,900)]);
 return report;
}
function filters(p=plan()){
 const report={...common(p,'selection-filter-usability-browser-v1'),chassisRequests:[390,1440].map(width=>({width,market:'japan',make:'Honda',model:'N BOX'})),
  chassisTransport:'fixture-source-codes',liveSupplierTested:false};
 report.cases=[390,1440].flatMap(width=>Object.entries(SELECTION_FILTER_CASES).map(([name,list])=>({id:name+'-'+width,width,checks:checks(list)})));
 report.cases.push({id:'desktop-brand-height',width:1440,checks:checks(SELECTION_BRAND_HEIGHT_CHECKS),
  geometry:{menuHeight:802,listHeight:708,menuBottom:983,boundary:984,scrollable:true,visibleChoices:12}});
 report.screenshots=[picture('desktop-brand-height.png',1440,1000),...[390,1440].flatMap(width=>[
  picture('japan-codes-'+width+'.png',width,1000),picture('manual-fallback-'+width+'.png',width,1000)])];
 return report;
}

test('only the exact new source plan admits both additional browser reports with their complete matrices',()=>{
 const p=plan(),nav=navigation(p),filter=filters(p);assert.equal(isSelectionUsabilityProfile(p),true);
 assert.equal(checkedSelectionNavigationFixture(nav,p),nav);assert.equal(checkedSelectionFilterUsabilityFixture(filter,p),filter);
 assert.deepEqual([nav.cases.length,nav.screenshots.length,filter.cases.length,filter.screenshots.length],[10,4,9,5]);
 assert.deepEqual(Object.fromEntries(Object.entries(SELECTION_USABILITY_FIXTURES).map(([name,value])=>[name,[value.caseCount,value.screenshotCount]])),{navigation:[10,4],filters:[9,5]});
 const old=sharingRestorationPlan();assert.equal(isSelectionUsabilityProfile(old),false);
 assert.throws(()=>checkedSelectionNavigationFixture(navigation(old),old));assert.throws(()=>checkedSelectionFilterUsabilityFixture(filters(old),old));
 for(const change of [p=>{p.runtimeSha='e'.repeat(40);},p=>{p.runtimeTree='e'.repeat(40);},p=>{p.runtimeDiffSha256='e'.repeat(64);},
  p=>{p.retainedRuntime='e'.repeat(40);},p=>{p.runtimeFiles.pop();},p=>{p.runtimeFiles.push(p.runtimeFiles[0]);},
  p=>{p.codeScope='other';},p=>{p.countAcceptance='exact';},p=>{p.acceptancePolicy='speed';}]){
  const changed=copy(p);change(changed);assert.throws(()=>checkedSelectionNavigationFixture(navigation(changed),changed));assert.throws(()=>checkedSelectionFilterUsabilityFixture(filters(changed),changed));
 }
});

test('source, clean-tree, transport, timestamps and strict report keys are required independently',()=>{
 const p=plan();
 for(const [make,check]of [[navigation,checkedSelectionNavigationFixture],[filters,checkedSelectionFilterUsabilityFixture]]){
  for(const change of [r=>{r.source.runtimeSha='e'.repeat(40);},r=>{r.source.runtimeTreeSha='e'.repeat(40);},r=>{r.source.extra=true;},
   r=>{r.workingTreeClean=false;},r=>{r.passed=false;},r=>{r.passed='true';},r=>{r.routerTransport='live';},r=>{r.pageErrors=['exception'];},
   r=>{r.externalRequests=['https://source.invalid'];},r=>{r.startedAt='invalid';},r=>{r.finishedAt='2026-12-02T06:59:00.000Z';},
   r=>{r.error='ignored';},r=>{delete r.source;},r=>{r.cases=[];},r=>{r.screenshots=[];}]){
   const report=make(p);change(report);assert.throws(()=>check(report,p),undefined,change.toString());
  }
 }
 for(const change of [r=>{r.clipboardTransport='fixture-success-only';},r=>{r.realMessengerDeliveryTested=true;}]){const report=navigation(p);change(report);assert.throws(()=>checkedSelectionNavigationFixture(report,p));}
 for(const change of [r=>{r.chassisTransport='live';},r=>{r.liveSupplierTested=true;}]){const report=filters(p);change(report);assert.throws(()=>checkedSelectionFilterUsabilityFixture(report,p));}
});

test('navigation requires Back preservation, expiring copied notices, repeat reset, and every check at both widths',()=>{
 const p=plan();
 assert.ok(SELECTION_NAVIGATION_CASES['ordinary-page-navigation'].includes('nativeBackPositionPreserved'));
 assert.ok(SELECTION_NAVIGATION_CASES['selection-copy-notice'].includes('successExpires'));
 assert.ok(SELECTION_NAVIGATION_CASES['selection-copy-notice'].includes('repeatResetsTimer'));
 for(const [index,row]of navigation(p).cases.entries())for(const key of Object.keys(row.checks))for(const value of [false,undefined,'true']){
  const report=navigation(p);if(value===undefined)delete report.cases[index].checks[key];else report.cases[index].checks[key]=value;
  assert.throws(()=>checkedSelectionNavigationFixture(report,p),undefined,row.id+':'+key+':'+value);
 }
 for(const change of [r=>{r.cases.pop();},r=>{r.cases[5]=copy(r.cases[0]);},r=>{r.cases[0].width=1440;},
  r=>{r.cases[0].checks.unknown=true;},r=>{r.cases.find(row=>row.id==='filter-position-1440').layout='mobile-fixed-body';},
  r=>{r.cases.find(row=>row.id==='filter-position-390').layout='desktop-display-contents';}]){
  const report=navigation(p);change(report);assert.throws(()=>checkedSelectionNavigationFixture(report,p));
 }
});

test('Japan filter reports require all bounded-source, stale-response and manual-fallback checks at both widths',()=>{
 const p=plan();
 for(const [index,row]of filters(p).cases.entries())for(const key of Object.keys(row.checks))for(const value of [false,undefined,'true']){
  const report=filters(p);if(value===undefined)delete report.cases[index].checks[key];else report.cases[index].checks[key]=value;
  assert.throws(()=>checkedSelectionFilterUsabilityFixture(report,p),undefined,row.id+':'+key+':'+value);
 }
 for(const change of [r=>{r.cases.pop();},r=>{r.cases[4]=copy(r.cases[0]);},r=>{r.cases[0].width=1440;},r=>{r.cases[0].checks.unknown=true;},
  r=>{r.cases.push(copy(r.cases[0]));},r=>{r.cases[0].id='unrelated-390';}]){
  const report=filters(p);change(report);assert.throws(()=>checkedSelectionFilterUsabilityFixture(report,p));
 }
});

test('brand height requires measured usable growth, visible choices and a bounded bottom',()=>{
 const p=plan();
 for(const change of [g=>{g.menuHeight=400;},g=>{g.listHeight=288;},g=>{g.listHeight=g.menuHeight;},g=>{g.listHeight=Infinity;},
  g=>{g.menuBottom=g.boundary+1;},g=>{g.menuBottom=g.boundary-3;},g=>{g.visibleChoices=6;},g=>{g.visibleChoices=7.5;},
  g=>{g.menuBottom=-1;g.boundary=0;},g=>{g.menuBottom=999;g.boundary=1001;},g=>{g.menuHeight=g.menuBottom+1;},
  g=>{g.scrollable=false;},g=>{g.boundary=NaN;},g=>{g.extra=true;}]){
  const report=filters(p);change(report.cases.find(row=>row.id==='desktop-brand-height').geometry);
  assert.throws(()=>checkedSelectionFilterUsabilityFixture(report,p),undefined,change.toString());
 }
});

test('sealed screenshot references bind exact names, widths, heights, hash format and finite file sizes',()=>{
 const p=plan();
 for(const [make,check]of [[navigation,checkedSelectionNavigationFixture],[filters,checkedSelectionFilterUsabilityFixture]]){
  for(const change of [r=>{r.screenshots.pop();},r=>{r.screenshots[1]=copy(r.screenshots[0]);},r=>{r.screenshots[0].path='../outside.png';},
   r=>{r.screenshots[0].path='/absolute.png';},r=>{r.screenshots[0].width=1200;},r=>{r.screenshots[0].height=850;},
   r=>{r.screenshots[0].sha256='';},r=>{r.screenshots[0].sha256='A'.repeat(64);},r=>{r.screenshots[0].bytes=23;},
   r=>{r.screenshots[0].bytes=32*1024**2+1;},r=>{r.screenshots[0].bytes=100.5;},r=>{r.screenshots[0].extra='data';}]){
   const report=make(p);change(report);assert.throws(()=>check(report,p),undefined,change.toString());
  }
 }
});

test('chassis request evidence rejects blank, other-market, unbounded or missing viewport scope',()=>{
 const p=plan();
 for(const change of [r=>{r.chassisRequests=[];},r=>{r.chassisRequests=Array(33).fill(copy(r.chassisRequests[0]));},
  r=>{r.chassisRequests=r.chassisRequests.filter(row=>row.width===390);},r=>{r.chassisRequests[0].width=320;},
  r=>{r.chassisRequests[0].market='china';},r=>{r.chassisRequests[0].market='green';},r=>{r.chassisRequests[0].make='';},
  r=>{r.chassisRequests[0].model=' ';},r=>{r.chassisRequests[0].model='x'.repeat(121);},r=>{r.chassisRequests[0].make=1;},
  r=>{delete r.chassisRequests[0].model;},r=>{r.chassisRequests[0].sourceUrl='private';}]){
  const report=filters(p);change(report);assert.throws(()=>checkedSelectionFilterUsabilityFixture(report,p),undefined,change.toString());
 }
});
