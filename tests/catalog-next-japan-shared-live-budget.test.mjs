import test from 'node:test';
import assert from 'node:assert/strict';
import {observeJapanSharedLinksNavigations,japanSharedLinksFailureDiagnostic} from '../scripts/catalog-next/japan-shared-links-live.mjs';
import {JAPAN_SHARED_LINKS_LEGACY_URL as LEGACY,JAPAN_SHARED_LINKS_CANONICAL_URL as CANONICAL,
 JAPAN_SHARED_LINKS_MULTI_LEGACY_URL as MULTI_LEGACY,JAPAN_SHARED_LINKS_MULTI_CANONICAL_URL as MULTI_CANONICAL} from '../scripts/catalog-next/japan-shared-links-code-browser.mjs';

function fixture({navigationCost=60,statusAt,wrongBack=false,dropPage=false,invalidMulti=false,failObservation,failContrast,failHydration=false}={}){
 const events=[],history=[];let index=-1,width=390,position={},requests=10;
 const charge=()=>{for(let n=0;n<navigationCost;n++){if(requests>=320)throw Error('japan_shared_links_live_budget');requests++;}};
 const page={
  async setViewportSize(size){width=size.width;assert.equal(size.height,1000);events.push({type:'resize',width});},
  url(){return history[index]||'about:blank';},
  async goto(url,options){
   assert.equal(options.waitUntil,'domcontentloaded');charge();events.push({type:'goto',url,width});
   let destination=url===LEGACY?CANONICAL:url===MULTI_LEGACY?MULTI_CANONICAL:url;
   if(dropPage&&url.endsWith('&page=1'))destination=CANONICAL;
   if(invalidMulti&&url===MULTI_LEGACY)destination=CANONICAL;
   if(destination!==page.url()){history.splice(index+1);history.push(destination);index=history.length-1;}
   return {status:()=>url===statusAt?500:200};
  },
  async goBack(options){assert.equal(options.waitUntil,'domcontentloaded');charge();events.push({type:'back',width});if(!wrongBack)index--;},
  async waitForFunction(){events.push({type:'hydration',width,url:page.url()});if(failHydration)throw Error('desktop hydration failed');}
 };
 async function observe(label){
  assert.equal(position.viewport,width);events.push({type:'observe',label,width,url:page.url(),phase:position.phase});
  if(failObservation===label+':'+width)throw Error('japan_shared_links_live_filter_state');
 }
 const callbacks={page,observe,onPosition:value=>{position=value;},
  async checkLightTheme(currentWidth){
   assert.equal(currentWidth,width);assert.equal(page.url(),CANONICAL);assert.equal(position.phase,'light_theme');
   events.push({type:'contrast',width});if(failContrast===width)throw Error('japan_shared_links_live_contrast');
  },
  async observeMultiChassis(currentWidth){assert.equal(currentWidth,width);assert.equal(page.url(),MULTI_CANONICAL);await observe('multi_chassis');}
 };
 return {events,callbacks,page,position:()=>position,requests:()=>requests};
}

test('all five document states are checked at both widths within the unchanged asset request budget',async()=>{
 const f=fixture();await observeJapanSharedLinksNavigations(f.callbacks);
 const observations=f.events.filter(row=>row.type==='observe');assert.equal(observations.length,10);
 for(const label of ['explicit_first_page','legacy','back','canonical','multi_chassis']){
  assert.deepEqual(observations.filter(row=>row.label===label).map(row=>row.width),[390,1280]);
 }
 assert.deepEqual(f.events.filter(row=>row.type==='goto').map(row=>row.url),[CANONICAL+'&page=1',LEGACY,CANONICAL,MULTI_LEGACY]);
 assert.equal(f.events.filter(row=>row.type==='back').length,1);
 assert.deepEqual(f.events.filter(row=>row.type==='contrast').map(row=>row.width),[390,1280]);
 assert.equal(f.requests(),310);assert.ok(f.requests()+1<=320,'the final health request still fits');
 assert.ok(10+10*60>320,'duplicating the full document sequence for another viewport exhausts this budget');
});

test('canonical document starts and finishes hydration at desktop width before either paired observation',async()=>{
 const f=fixture();await observeJapanSharedLinksNavigations(f.callbacks);
 const goto=f.events.findIndex(row=>row.type==='goto'&&row.url===CANONICAL);
 const hydration=f.events.findIndex(row=>row.type==='hydration');
 const observation=f.events.findIndex(row=>row.type==='observe'&&row.label==='canonical');
 assert.equal(f.events[goto].width,1280);assert.equal(f.events[hydration].width,1280);
 assert.equal(f.events[hydration].url,CANONICAL);assert.ok(goto<hydration&&hydration<observation);
 assert.equal(f.events[observation].width,390);
});

test('Back must restore the exact distinct page=1 URL before either width is accepted',async()=>{
 const f=fixture({wrongBack:true});await assert.rejects(observeJapanSharedLinksNavigations(f.callbacks),/japan_shared_links_live_back$/);
 assert.equal(f.events.filter(row=>row.type==='goto').length,2);
 assert.equal(f.events.some(row=>row.type==='observe'&&row.label==='back'),false);
 assert.deepEqual(f.position(),{phase:'back',viewport:390});
});

test('a middleware redirect that removes explicit page=1 cannot create a false Back proof',async()=>{
 const f=fixture({dropPage:true});await assert.rejects(observeJapanSharedLinksNavigations(f.callbacks),/japan_shared_links_live_pagination_query$/);
 assert.equal(f.events.filter(row=>row.type==='goto').length,1);
 assert.equal(f.events.some(row=>row.type==='back'),false);
});

test('a failed canonical response cannot proceed to contrast or multi chassis assertions',async()=>{
 const f=fixture({statusAt:CANONICAL});await assert.rejects(observeJapanSharedLinksNavigations(f.callbacks),/japan_shared_links_live_catalog_http$/);
 assert.equal(f.events.some(row=>row.type==='contrast'||row.type==='observe'&&row.label==='multi_chassis'),false);
 assert.deepEqual(f.position(),{phase:'canonical_browser',viewport:1280});
});

test('failed desktop startup is not hidden by a subsequent mobile resize',async()=>{
 const f=fixture({failHydration:true});await assert.rejects(observeJapanSharedLinksNavigations(f.callbacks),/desktop hydration failed/);
 assert.equal(f.events.some(row=>row.type==='observe'&&row.label==='canonical'),false);
 assert.deepEqual(f.position(),{phase:'canonical_browser',viewport:1280});
});

test('losing a multi chassis filter on redirect fails before accepting its viewport observations',async()=>{
 const f=fixture({invalidMulti:true});await assert.rejects(observeJapanSharedLinksNavigations(f.callbacks),/japan_shared_links_live_multi_catalog_http$/);
 assert.equal(f.events.some(row=>row.type==='observe'&&row.label==='multi_chassis'),false);
});

test('a desktop filter assertion stops subsequent navigation and preserves its real phase',async()=>{
 const f=fixture({failObservation:'legacy:1280'});await assert.rejects(observeJapanSharedLinksNavigations(f.callbacks),/japan_shared_links_live_filter_state$/);
 assert.deepEqual(f.position(),{phase:'legacy_browser',viewport:1280});
 assert.equal(f.events.some(row=>row.type==='back'||row.type==='contrast'),false);
});

test('both theme observations are mandatory and a desktop contrast failure cannot become a multi success',async()=>{
 const f=fixture({failContrast:1280});await assert.rejects(observeJapanSharedLinksNavigations(f.callbacks),/japan_shared_links_live_contrast$/);
 assert.deepEqual(f.events.filter(row=>row.type==='contrast').map(row=>row.width),[390,1280]);
 assert.deepEqual(f.position(),{phase:'light_theme',viewport:1280});
 assert.equal(f.events.some(row=>row.type==='goto'&&row.url===MULTI_LEGACY),false);
});

test('request exhaustion remains a hard stop with the same limit',async()=>{
 const f=fixture({navigationCost:80});await assert.rejects(observeJapanSharedLinksNavigations(f.callbacks),/japan_shared_links_live_budget$/);
 assert.equal(f.requests(),320);assert.equal(f.events.some(row=>row.type==='contrast'),false);
});

test('a route-abort browser error reports the exhausted budget without losing phase or viewport',()=>{
 const result=japanSharedLinksFailureDiagnostic(Error('page.waitForFunction: Target closed private-url'),
  {phase:'first_page_browser',viewport:1280,budgetExceeded:true});
 assert.deepEqual(result,{phase:'first_page_browser',viewport:1280,errorCode:'japan_shared_links_live_budget'});
});

test('non-budget failures retain specific contract codes and redact arbitrary browser error text',()=>{
 assert.equal(japanSharedLinksFailureDiagnostic(Error('japan_shared_links_live_city_persistence'),{phase:'canonical_browser',viewport:390}).errorCode,
  'japan_shared_links_live_city_persistence');
 assert.equal(japanSharedLinksFailureDiagnostic(Error('private URL or nonce'),{phase:'back',viewport:1280}).errorCode,
  'japan_shared_links_live_operation_failed');
 const error=Object.defineProperty({},'message',{get(){throw Error('must not invoke an error getter');}});
 assert.equal(japanSharedLinksFailureDiagnostic(error,{phase:'back',viewport:1280}).errorCode,'japan_shared_links_live_operation_failed');
});
