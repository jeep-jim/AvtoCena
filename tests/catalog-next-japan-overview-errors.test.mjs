import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {JAPAN_OBSERVED_TIMING_POLICY, navigateJapanOverview, observeJapanOverviewErrors}
 from '../scripts/catalog-next/japan-browser-acceptance.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
function observer(){
 const view=new EventEmitter(),observation={path:'/cars'};
 return {view,observation,gate:observeJapanOverviewErrors(view,observation)};
}

test('overview errors expose only fixed categories, a strict React code and message digest',()=>{
 const cases=[
  [new TypeError('private value from https://private.example/?token=secret'),'type_error'],
  [{name:'ChunkLoadError',message:'Loading chunk private-customer failed'},'chunk_load'],
  [new Error('ResizeObserver loop completed with undelivered notifications.'),'error'],
  [{name:'PrivateCustomerException',message:'customer@example.test'},'unknown'],
 ];
 for(const [error,category] of cases){
  const f=observer();f.view.emit('pageerror',error);
  assert.deepEqual(f.observation.pageErrorEvidence.errors,[{category,messageSha256:hash(error.message),messageTruncated:false}]);
  assert.equal(f.observation.pageErrors,1);
  assert.throws(()=>f.gate.assertNoErrors(),/japan_browser_overview_javascript/);
 }
 const f=observer(),message='Minified React error #418; visit https://react.dev/errors/418?args[]=private-city';
 f.view.emit('pageerror',new Error(message));
 assert.deepEqual(f.observation.pageErrorEvidence.errors,[{category:'react_minified',messageSha256:hash(message),messageTruncated:false,reactCode:418}]);
 const serialized=JSON.stringify(f.observation);
 for(const privateValue of ['https:','private-city','Minified React','stack','message"'])assert(!serialized.includes(privateValue));
 assert.throws(()=>f.gate.assertNoErrors(),/overview_javascript/);
});

test('partial, prefixed and malformed React messages never emit a guessed code',()=>{
 for(const message of ['prefix Minified React error #418; text','Minified React error #0418; text',
  'Minified React error #418x; text','Minified React error #123456; text','Minified React error #418',
  'Minified React error #418;private-data','minified React error #418; text']){
  const f=observer();f.view.emit('pageerror',new Error(message));
  assert.equal(f.observation.pageErrorEvidence.errors[0].category,'error');
  assert.equal(Object.hasOwn(f.observation.pageErrorEvidence.errors[0],'reactCode'),false);
  assert.throws(()=>f.gate.assertNoErrors(),/overview_javascript/);
 }
});

test('unsafe error objects cannot invoke getters, proxies, string conversion or stack access',()=>{
 let invoked=0;
 const accessors={};for(const key of ['name','message','stack','toJSON','toString'])
  Object.defineProperty(accessors,key,{get(){invoked++;throw Error('private getter');}});
 const inherited=Object.create(accessors);
 const proxy=new Proxy({}, {get(){invoked++;throw Error('private proxy');},
  getOwnPropertyDescriptor(){invoked++;throw Error('private descriptor');},getPrototypeOf(){invoked++;throw Error('private prototype');}});
 for(const error of [accessors,inherited,proxy,null,undefined,'private thrown text',42]){
  const f=observer();assert.doesNotThrow(()=>f.view.emit('pageerror',error));
  assert.deepEqual(f.observation.pageErrorEvidence.errors,[{category:'unknown',messageSha256:null,messageTruncated:false}]);
  assert.equal(f.observation.pageErrors,1);assert.throws(()=>f.gate.assertNoErrors(),/overview_javascript/);
 }
 const f=observer(),error={name:'Error',message:'safe to hash'};
 Object.defineProperty(error,'stack',{get(){invoked++;throw Error('private stack URL');}});
 f.view.emit('pageerror',error);
 assert.equal(f.observation.pageErrorEvidence.errors[0].messageSha256,hash(error.message));
 assert.equal(invoked,0);
});

test('large messages are bounded before hashing and errors beyond eight remain fatal',()=>{
 const f=observer(),message='x'.repeat(4096)+'https://private.example/secret'.repeat(5000);
 for(let index=0;index<12;index++)f.view.emit('pageerror',{name:'Error',message});
 assert.equal(f.observation.pageErrors,12);assert.equal(f.observation.pageErrorEvidence.errors.length,8);
 assert.equal(f.observation.pageErrorEvidence.omitted,4);
 assert(f.observation.pageErrorEvidence.errors.every(row=>row.messageTruncated&&row.messageSha256===hash('x'.repeat(4096))));
 assert(Buffer.byteLength(JSON.stringify(f.observation))<2048);
 assert.equal(JSON.stringify(f.observation).includes('private.example'),false);
 // The strict gate owns its event count; changing a report field cannot grant acceptance.
 f.observation.pageErrors=0;
 assert.throws(()=>f.gate.assertNoErrors(),/overview_javascript/);
});

// Execute the real overview journey from the controller with an in-memory
// event-emitting page. Locators/navigation/captures are controlled boundaries;
// observation ordering and the acceptance veto are the actual release code.
const source=readFileSync(new URL('../scripts/catalog-next/japan-browser-acceptance.mjs',import.meta.url),'utf8');
const start=source.indexOf('  report.checks.visibility=[];');
const end=source.indexOf('  report.japanVisibilityPassed=true;',start)+'  report.japanVisibilityPassed=true;'.length;
assert(start>=0&&end>start);
const runOverview=new Function('bindings',`return (async()=>{
 const {context,report,timingPolicy,navigateJapanOverview,observeJapanOverviewErrors,capture,CARD,CITY,ORIGIN}=bindings;
 const need=(value,code)=>{if(!value)throw Error('japan_browser_'+code);};let stage,currentPage;
 ${source.slice(start,end)}
})()`);
function overviewFixture({errors=[],httpStatus=200}={}){
 const report={checks:{},japanVisibilityPassed:false},captures=[],pages=[],city='Новокузнецк';
 const context={newPage:async()=>{
  const view=new EventEmitter();pages.push(view);view.closed=false;
  view.goto=async url=>{view.pathname=new URL(url).pathname;return {status:()=>httpStatus};};
  view.close=async()=>{view.closed=true;};
  view.setViewportSize=async viewport=>assert.deepEqual(viewport,{width:390,height:900});
  const leaf={filter:()=>leaf,first:()=>leaf,waitFor:async()=>{},count:async()=>1,
   getAttribute:async name=>{assert.equal(name,'href');return '/cars/japan?'+new URLSearchParams({city});}};
  const cards={first:()=>cards,waitFor:async()=>{},count:async()=>6};
  const rail={scrollIntoViewIfNeeded:async()=>{},locator:selector=>selector===CARD?cards:leaf};
  view.locator=selector=>{assert.equal(selector,'[data-japan-auction-rail="true"][data-status="ready"]');return rail;};
  return view;
 }};
 const CARD='article.ac-catalog-card,article.ac-catalog-list-row';
 const capture=async(view,name)=>{
  captures.push(name);
  if(name==='japan-catalog-mobile')for(const error of errors)view.emit('pageerror',error);
 };
 return {report,captures,pages,run:()=>runOverview({context,report,timingPolicy:JAPAN_OBSERVED_TIMING_POLICY,
  navigateJapanOverview,observeJapanOverviewErrors,capture,CARD,CITY:city,ORIGIN:'https://avtocena.com'})};
}

test('real overview journey records the failed catalog row and bounded count before its strict veto',async()=>{
 const errors=Array.from({length:11},()=>new Error('Minified React error #418; visit https://react.dev/errors/418?args[]=private'));
 const f=overviewFixture({errors});
 await assert.rejects(f.run(),/japan_browser_overview_javascript/);
 assert.equal(f.report.japanVisibilityPassed,false);
 assert.deepEqual(f.report.checks.visibility.map(row=>[row.path,row.pageErrors]),[['/',0],['/cars',11]]);
 const failed=f.report.checks.visibility[1];
 assert.equal(failed.headingVisible,true);assert.equal(failed.cards,6);assert.equal(failed.linkCityMatched,true);
 assert.equal(failed.pageErrorEvidence.errors.length,8);assert.equal(failed.pageErrorEvidence.omitted,3);
 assert(failed.pageErrorEvidence.errors.every(row=>row.category==='react_minified'&&row.reactCode===418));
 assert.deepEqual(f.captures,['japan-home-desktop','japan-home-mobile','japan-catalog-desktop','japan-catalog-mobile']);
 assert.equal(f.pages[0].closed,true);assert.equal(f.pages[1].closed,false);
 assert.equal(JSON.stringify(f.report).includes('private'),false);
});

test('real overview journey does not whitelist unknown or ResizeObserver page errors',async()=>{
 for(const error of [new Error('ResizeObserver loop limit exceeded'),{name:'UnknownError',message:'private'}]){
  const f=overviewFixture({errors:[error]});
  await assert.rejects(f.run(),/japan_browser_overview_javascript/);
  assert.equal(f.report.checks.visibility[1].pageErrors,1);assert.equal(f.report.japanVisibilityPassed,false);
 }
});

test('real overview journey retains the error-free result and earlier HTTP guard',async()=>{
 const f=overviewFixture();await f.run();assert.equal(f.report.japanVisibilityPassed,true);
 assert.equal(f.report.checks.visibility.length,2);assert(f.pages.every(page=>page.closed));
 assert(f.report.checks.visibility.every(row=>row.pageErrors===0&&row.headingVisible&&row.cards===6&&row.linkCityMatched
  &&row.pageErrorEvidence.errors.length===0&&row.pageErrorEvidence.omitted===0));
 const failed=overviewFixture({httpStatus:503});await assert.rejects(failed.run(),/japan_browser_overview_http/);
 assert.equal(failed.report.japanVisibilityPassed,false);assert.equal(failed.captures.length,0);
 assert.deepEqual(failed.report.checks.visibility.map(row=>[row.path,row.pageErrors]),[['/',0]]);
});
