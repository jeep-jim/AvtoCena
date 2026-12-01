import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {japanMiniRelatedCountRequest,japanMiniRelatedCountRequestScope,japanMiniRelatedCountReleaseBinding,
 checkedJapanMiniRelatedCountPayload,checkedJapanMiniRelatedCountDom,japanMiniRelatedCountLiveAcceptancePassed,
 installJapanMiniRelatedCountReadFence,runJapanMiniRelatedCountLive,japanMiniRelatedCountDomObservation,
 JAPAN_MINI_RELATED_COUNT_PATH,JAPAN_MINI_RELATED_COUNT_OFFER_ID} from '../scripts/catalog-next/japan-mini-related-count-live.mjs';
import {miniRelatedCountPayload,miniRelatedCountDomObservation,miniRelatedCountLiveReport} from './helpers/japan-mini-related-count-live-fixture.mjs';

const ORIGIN='https://avtocena.com',at='2026-11-28T12:00:00.000Z',now=Date.parse(at);
const hash=value=>createHash('sha256').update(value).digest('hex');
const parsed=(payload=miniRelatedCountPayload())=>checkedJapanMiniRelatedCountPayload(payload,{status:200,bodySha256:hash(JSON.stringify(payload)),now});
const api=ORIGIN+'/api/catalog/recommendations?kind=related&id='+JAPAN_MINI_RELATED_COUNT_OFFER_ID;
const copy=value=>structuredClone(value);

test('exact owner request narrows only its optional market and never expands a different selection',()=>{
 assert.equal(japanMiniRelatedCountRequest(api),api+'&markets=japan');
 assert.equal(japanMiniRelatedCountRequest(api+'&markets=japan'),api+'&markets=japan');
 for(const value of [api+'&markets=china',api+'&markets=japan,china',api+'&countOnly=1',api+'&id=another',api+'#x',
  api.replace('avtocena.com','example.com'),api.replace(JAPAN_MINI_RELATED_COUNT_OFFER_ID,'ajes-stats-another'),
  api.replace('kind=related','kind=alternatives'),api.replace('/recommendations','/search'),'/api/catalog/recommendations']){
  assert.throws(()=>japanMiniRelatedCountRequest(value),/japan_mini_live_recommendation_request/);
 }
});

test('read scope blocks every mutation, private API, supplier API and unrelated catalog journey',()=>{
 assert.equal(japanMiniRelatedCountRequestScope(ORIGIN+JAPAN_MINI_RELATED_COUNT_PATH,'GET','document'),'document');
 assert.equal(japanMiniRelatedCountRequestScope(api,'GET','fetch'),'recommendations');
 assert.equal(japanMiniRelatedCountRequestScope(ORIGIN+'/_next/static/chunks/example.js','GET','script'),'asset');
 assert.equal(japanMiniRelatedCountRequestScope(ORIGIN+'/brand-logos/mini.svg','GET','image'),'asset');
 assert.equal(japanMiniRelatedCountRequestScope('https://7.tru.ru/imgs/12345&w=800','GET','image'),'supplier_image');
 assert.equal(japanMiniRelatedCountRequestScope(ORIGIN+'/api/auth/me','GET','fetch'),'public_bootstrap');
 for(const method of ['POST','PUT','PATCH','DELETE','OPTIONS'])assert.equal(japanMiniRelatedCountRequestScope(api,method,'fetch'),'mutation');
 for(const pathname of ['/api/crm/ajes/settings','/admin','/api/internal/stats','/api/dealers/leads'])
  assert.equal(japanMiniRelatedCountRequestScope(ORIGIN+pathname,'GET','fetch'),'private');
 for(const pathname of ['/brand-logos/%2e%2e%2fapi%2finternal%2fsecret.png','/brand-logos/%2E%2E%2Fapi%2Finternal%2Fsecret.png',
  '/brand-logos/%252e%252e%252fapi%252finternal%252fsecret.png','/brand-logos/%25252e%25252e%25252fapi%25252finternal%25252fsecret.png',
  '/brand-logos/%2e%2e%5capi%5cinternal%5csecret.png','/brand-logos/%2e%2fmini.svg'])
  assert.equal(japanMiniRelatedCountRequestScope(ORIGIN+pathname,'GET','image'),'private');
 for(const value of [ORIGIN+'/cars',ORIGIN+'/cars/japan/Audi/A4',ORIGIN+JAPAN_MINI_RELATED_COUNT_PATH+'?city=x'])
  assert.equal(japanMiniRelatedCountRequestScope(value,'GET','document'),'unrelated');
 for(const pathname of ['/api/catalog/search?market=japan','/api/catalog/source','/api/health','/api/catalog/photo?url=https://7.tru.ru',
  '/cars/offer/another/fake.png','/unreviewed-image.png'])assert.equal(japanMiniRelatedCountRequestScope(ORIGIN+pathname,'GET','image'),'unrelated');
 for(const value of ['https://7.tru.ru/api/list','https://7.tru.ru/imgs/123?key=secret','https://7.tru.ru:444/imgs/123',
  'https://8.ajes.com/imgs/123#x','https://7.tru.ru.evil.test/imgs/123','http://7.tru.ru/imgs/123'])
  assert.ok(['external','private'].includes(japanMiniRelatedCountRequestScope(value,'GET','image')));
 assert.equal(japanMiniRelatedCountRequestScope('https://7.tru.ru/imgs/123','GET','script'),'external');
});

test('fence forwards the one real same-market API response unchanged and refuses repeated API reads',async()=>{
 let handle;const context={route:async(_pattern,handler)=>{handle=handler;}},report=miniRelatedCountLiveReport();
 report.relatedRequests=0;report.readOnlyBrowserFence=false;
 const frame={url:()=>ORIGIN+JAPAN_MINI_RELATED_COUNT_PATH};
 const observation={documents:0,requests:0,parsed:null,failure:null,mainFrame:frame};
 await installJapanMiniRelatedCountReadFence(context,report,observation);
 const payload=miniRelatedCountPayload(new Date().toISOString()),raw=Buffer.from(JSON.stringify(payload));
 const response={status:()=>200,body:async()=>raw,dispose:async()=>{}};
 let fetches=0,forwarded,fetchOptions,aborts=[];
 const route={request:()=>({url:()=>api,method:()=>'GET',resourceType:()=>'fetch',frame:()=>frame}),
  fetch:async options=>{fetches++;fetchOptions=options;return response;},fulfill:async options=>{forwarded=options;},abort:async reason=>aborts.push(reason)};
 await handle(route);
 assert.equal(fetches,1);assert.equal(fetchOptions.url,api+'&markets=japan');assert.equal(fetchOptions.maxRedirects,0);
 assert.deepEqual(forwarded,{response});assert.equal(observation.parsed.api.stockTotal,3);assert.equal(report.relatedRequests,1);
 await handle(route);
 assert.equal(fetches,1);assert.equal(observation.failure,'japan_mini_live_request_scope');assert.deepEqual(aborts,['failed']);
});

test('fence never sends forbidden requests and blocks redirects without following their destination',async()=>{
 let handle;const report=miniRelatedCountLiveReport();report.blockedRequests={mutation:0,external:0,private:0,unrelated:0,redirect:0};
 const frame={url:()=>ORIGIN+JAPAN_MINI_RELATED_COUNT_PATH},observation={documents:0,requests:0,parsed:null,failure:null,mainFrame:frame};
 await installJapanMiniRelatedCountReadFence({route:async(_p,handler)=>{handle=handler;}},report,observation);
 let fetches=0;const aborted=[];
 for(const [url,method,type] of [[api,'POST','fetch'],['https://7.tru.ru/api/list','GET','fetch'],
  [ORIGIN+'/api/crm/settings','GET','fetch'],[ORIGIN+'/cars/japan/Audi/A4','GET','document']]){
  await handle({request:()=>({url:()=>url,method:()=>method,resourceType:()=>type}),fetch:async()=>{fetches++;},abort:async reason=>aborted.push(reason)});
 }
 assert.equal(fetches,0);assert.deepEqual(aborted,Array(4).fill('blockedbyclient'));
 await handle({request:()=>({url:()=>ORIGIN+JAPAN_MINI_RELATED_COUNT_PATH,method:()=>'GET',resourceType:()=>'document',frame:()=>frame,isNavigationRequest:()=>true}),
  fetch:async options=>{fetches++;assert.equal(options.maxRedirects,0);return {status:()=>308,dispose:async()=>{}};},abort:async reason=>aborted.push(reason)});
 assert.equal(fetches,1);assert.deepEqual(report.blockedRequests,{mutation:1,external:1,private:1,unrelated:1,redirect:1});
 assert.equal(observation.failure,'japan_mini_live_target_redirect');
});

test('optional image redirects and outages are blocked without adding a photo-availability gate',async()=>{
 let handle;const report=miniRelatedCountLiveReport(),frame={url:()=>ORIGIN+JAPAN_MINI_RELATED_COUNT_PATH};
 const observation={documents:0,requests:0,parsed:null,failure:null,mainFrame:frame};
 await installJapanMiniRelatedCountReadFence({route:async(_p,handler)=>{handle=handler;}},report,observation);
 const aborted=[];let fetches=0;
 const imageRequest={url:()=>'https://7.tru.ru/imgs/12345',method:()=>'GET',resourceType:()=>'image'};
 await handle({request:()=>imageRequest,fetch:async options=>{fetches++;assert.equal(options.maxRedirects,0);return {status:()=>302,dispose:async()=>{}};},abort:async reason=>aborted.push(reason)});
 await handle({request:()=>imageRequest,fetch:async()=>{fetches++;throw Error('not-exported-private-network-detail');},abort:async reason=>aborted.push(reason)});
 assert.equal(fetches,2);assert.deepEqual(aborted,['blockedbyclient','failed']);assert.equal(observation.failure,null);
 assert.equal(report.blockedRequests.redirect,1);assert.equal(japanMiniRelatedCountLiveAcceptancePassed(report),true);
 await handle({request:()=>({url:()=>api,method:()=>'GET',resourceType:()=>'fetch',frame:()=>frame}),
  fetch:async()=>({status:()=>302,dispose:async()=>{}}),abort:async reason=>aborted.push(reason)});
 assert.equal(observation.failure,'japan_mini_live_target_redirect');assert.equal(observation.parsed,null,'target API redirect never supplies count proof');
});

test('API projection keeps original count proof and stock separate from bounded preview IDs',()=>{
 const payload=miniRelatedCountPayload();payload.marketRows[0].privateSupplierBody='do-not-publish';
 const result=parsed(payload);
 assert.equal(result.api.sourceCountSummary.total,639014);assert.equal(result.api.stockTotal,3);
 assert.equal(result.api.loadedAuctionCount,8);assert.equal(result.api.marketPreviewCount,4);
 assert.equal(result.api.sourceCountSummary.sourceCountProof.requestedQueryHash,payload.japanMarketCount.sourceCountProof.requestedQueryHash);
 assert.equal(result.api.sourceCountSummary.observedAt,payload.japanMarketCount.observedAt);
 assert.doesNotMatch(JSON.stringify(result.api),/do-not-publish|synthetic_[1-8]/);
 const observed=miniRelatedCountDomObservation(payload),dom=checkedJapanMiniRelatedCountDom(observed,result,{now});
 assert.equal(dom.displayTotal,639017);assert.equal(dom.countLabel,'639 017');assert.equal(dom.exactCount,null);
 assert.equal(dom.previewIdsSha256,result.api.previewIdsSha256);
});

test('API proof rejects missing, zero, invented, contradictory, wrong-query and expired counts',()=>{
 const mutations=[
  p=>{p.japanMarketCount=null;},p=>{p.greenMarketTotal=null;},p=>{p.greenMarketTotal=-1;},p=>{p.greenMarketTotal=Number.MAX_SAFE_INTEGER;},
  p=>{p.marketTotal=639017;},p=>{p.japanMarketCount={total:639014,upperBound:true};},
  p=>{p.japanMarketCount.total=0;p.japanMarketCount.sourceCountProof.sourceTotal=0;},
  p=>{p.japanMarketCount.sourceCountProof.requestedQueryHash='a'.repeat(64);},
  p=>{p.japanMarketCount.sourceCountProof.sourceTotal--;},p=>{p.japanMarketCount.sourceCountProof.sourceObservedAt=at;},
  p=>{p.japanMarketCount.sourceCountProof.directoryComplete=false;},p=>{p.japanMarketCount.stale='true';},
  p=>{p.japanMarketCount.observedAt=p.japanMarketCount.sourceCountProof.sourceObservedAt='2026-02-30T12:00:00.000Z';},
  p=>{p.japanMarketCount.observedAt=p.japanMarketCount.sourceCountProof.sourceObservedAt='November 28, 2026 11:55:00 GMT';},
  p=>{p.japanMarketCount.stale=true;p.japanMarketCount.observedAt=p.japanMarketCount.sourceCountProof.sourceObservedAt=new Date(now-7*86400000).toISOString();},
  p=>{p.japanMarketCount.observedAt=p.japanMarketCount.sourceCountProof.sourceObservedAt=new Date(now+1).toISOString();},
  p=>{p.japanMarketCount.sourceCountProof.rawSql='private';},p=>{p.japanMarketCount.total=7;p.japanMarketCount.sourceCountProof.sourceTotal=7;}
 ];
 for(const change of mutations){const payload=miniRelatedCountPayload();change(payload);assert.throws(()=>parsed(payload),/japan_mini_live_/);}
});

test('API rejects another identity, cross-market expansion and duplicate or misleading preview rows',()=>{
 const mutations=[p=>{p.current.id='another';},p=>{p.make='MINI';},p=>{p.familyModel='3 SERIES';},p=>{p.modelTitle='BMW MINI';},
  p=>{p.crossMarketGroups=[{market:'china',items:[]}];},p=>{p.stockModels=[p.marketRows[0]];},p=>{p.marketRows=[];},
  p=>{p.marketRows.push(copy(p.marketRows[0]));},p=>{p.marketRows[0].id=p.sameModel[0].id;},p=>{p.marketRows[0].market='china';},
  p=>{p.marketRows[0].id=JAPAN_MINI_RELATED_COUNT_OFFER_ID;},p=>{p.marketRows[0].id='green-123';}];
 for(const change of mutations){const payload=miniRelatedCountPayload();change(payload);assert.throws(()=>parsed(payload),/japan_mini_live_/);}
});

test('retained count keeps its source date and original stale metadata without converting to exact',()=>{
 const payload=miniRelatedCountPayload();payload.japanMarketCount.stale=true;
 payload.japanMarketCount.observedAt=payload.japanMarketCount.sourceCountProof.sourceObservedAt=new Date(now-2*86400000).toISOString();
 const result=parsed(payload),observed=miniRelatedCountDomObservation(payload),dom=checkedJapanMiniRelatedCountDom(observed,result,{now});
 assert.equal(dom.status,'stale');assert.equal(dom.displayTotal,639017);assert.equal(dom.exactCount,null);
 assert.equal(dom.observedAt,'2026-11-26T12:00:00.000Z');
 payload.japanMarketCount.stale=false;result.api.sourceCountSummary.stale=false;
 assert.equal(checkedJapanMiniRelatedCountDom(observed,result,{now}).status,'stale');
 assert.equal(result.api.sourceCountSummary.stale,false,'UI aging never rewrites the response observation');
});

test('incomplete source scope stays source precision rather than a claimed upper bound of local matches',()=>{
 const payload=miniRelatedCountPayload();payload.japanMarketCount.sourceScopeComplete=false;
 Object.assign(payload.japanMarketCount.sourceCountProof,{sourceScopeComplete:false,directoryComplete:false});
 const result=parsed(payload),dom=checkedJapanMiniRelatedCountDom(miniRelatedCountDomObservation(payload),result,{now});
 assert.equal(dom.status,'source');assert.equal(dom.exactCount,null);
});

test('DOM proof requires exact MINI breadcrumb/source URL and the same numeric aggregate and preview rows',()=>{
 const result=parsed(),base=miniRelatedCountDomObservation();
 for(const change of [d=>{d.title='BMW MINI';},d=>{d.breadcrumb.href='/cars/brand/mini';},d=>{d.path='/cars/offer/changed/mini-2013';},
  d=>{d.countLabel='4';},d=>{d.countLabel='—';},d=>{d.countLabel='Найдено 639 017';},d=>{d.countLabelCount=2;},
  d=>{d.exactCount='639017';d.exactCountMarkers=1;},d=>{d.stockTotal='0';},d=>{d.observedAt=at;},
  d=>{d.stockAllHref='/cars?market=japan&stock=auction';},d=>{d.marketIds.reverse();},d=>{d.heading+='·4';}]){
  const observed=copy(base);change(observed);assert.throws(()=>checkedJapanMiniRelatedCountDom(observed,result,{now}),/japan_mini_live_/);
 }
});

test('DOM admission follows real DealerLink canonicalization while retaining the raw BMW/MINI selection',async()=>{
 const {tsImport}=await import('tsx/esm/api');
 const {dealerBrowsingHref}=await tsImport('../apps/web/lib/dealers/browsing-context.ts',import.meta.url);
 const {canonicalCatalogHref,catalogRouteParams}=await tsImport('../apps/web/lib/catalog/catalog-routes.ts',import.meta.url);
 const observed=miniRelatedCountDomObservation(),rawBrand='/cars?market=japan&make=BMW&model=MINI',rawAll='/cars?market=japan&stock=all';
 // These are the actual helper calls made by DealerLink, without an anchor mock.
 observed.breadcrumb.href=dealerBrowsingHref(rawBrand,null,'');observed.stockAllHref=dealerBrowsingHref(rawAll,null,'');
 assert.equal(observed.breadcrumb.href,canonicalCatalogHref(rawBrand));assert.equal(observed.breadcrumb.href,'/cars/japan/BMW/MINI');
 assert.equal(observed.stockAllHref,canonicalCatalogHref(rawAll));assert.equal(observed.stockAllHref,'/cars/japan?stock=all');
 assert.deepEqual(catalogRouteParams(observed.breadcrumb.href),{market:'japan',make:'BMW',model:'MINI'});
 assert.equal(new URL(observed.stockAllHref,ORIGIN).searchParams.get('stock'),'all');
 assert.equal(checkedJapanMiniRelatedCountDom(observed,parsed(),{now}).displayTotal,639017);
 for(const href of [rawBrand,'/cars/japan/BMW','/cars/japan/MINI/MINI','/cars/japan/BMW/3%20SERIES',
  '/cars/china/BMW/MINI','/cars/japan/BMW/MINI?city=x']){
  assert.throws(()=>checkedJapanMiniRelatedCountDom({...observed,breadcrumb:{...observed.breadcrumb,href}},parsed(),{now}),/mini_dom/);
 }
 for(const stockAllHref of [rawAll,'/cars/japan','/cars/japan?stock=auction','/cars/china?stock=all','/cars/japan?stock=all&city=x'])
  assert.throws(()=>checkedJapanMiniRelatedCountDom({...observed,stockAllHref},parsed(),{now}),/count_dom/);
});

test('identity failures expose only fixed predicate booleans and retain single-main and single-title checks',()=>{
 const fields=['path','offerId','singleOfferMain','title','singleTitle','breadcrumbLabel','breadcrumbHref','breadcrumbText'];
 const changes=[['path',d=>{d.path='/not-exported';}],['offerId',d=>{d.offerId='not-exported';}],
  ['singleOfferMain',d=>{d.offerMainCount=2;}],['title',d=>{d.title='BMW MINI';}],['singleTitle',d=>{d.titleCount=2;}],
  ['breadcrumbLabel',d=>{d.breadcrumb.label='not-exported';}],['breadcrumbHref',d=>{d.breadcrumb.href='/not-exported';}],
  ['breadcrumbText',d=>{d.breadcrumb.text='not-exported';}]];
 for(const [failed,change] of changes){
  const observed=miniRelatedCountDomObservation();change(observed);
  assert.throws(()=>checkedJapanMiniRelatedCountDom(observed,parsed(),{now}),error=>{
   assert.equal(error.message,'japan_mini_live_mini_dom');
   assert.deepEqual(error.identityPredicates,Object.fromEntries(fields.map(name=>[name,name!==failed])));
   assert.deepEqual(Object.keys(error),['identityPredicates']);assert.doesNotMatch(JSON.stringify(error),/not-exported|BMW MINI/);return true;
  });
 }
 const report=miniRelatedCountLiveReport();report.error={stage:'mini_related_390',code:'japan_mini_live_mini_dom',timeout:false,
  identityPredicates:Object.fromEntries(fields.map(name=>[name,true]))};
 assert.equal(japanMiniRelatedCountLiveAcceptancePassed(report),false,'failure diagnostics can never replace successful evidence');
});

test('DOM extraction selects the exact offer main after an earlier streaming fallback',async t=>{
 const previous={document:globalThis.document,location:globalThis.location};
 t.after(()=>{for(const [key,value] of Object.entries(previous)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}});
 const title={textContent:'MINI'},brand={textContent:'MINI',getAttribute:()=>'/cars/japan/BMW/MINI'};
 const breadcrumb={textContent:'Япония/MINI',querySelectorAll:()=>[{},brand]};
 const main={getAttribute:()=>JAPAN_MINI_RELATED_COUNT_OFFER_ID,querySelector:selector=>selector==='header h1'?title:
  selector==='nav[aria-label="Хлебные крошки"]'?breadcrumb:undefined,querySelectorAll:()=>[title]};
 const loading={getAttribute:()=>null,querySelector:()=>undefined,querySelectorAll:()=>[]};
 let duplicates=false;
 globalThis.document={querySelectorAll:selector=>selector==='main.ac-offer-page[data-offer-id="'+JAPAN_MINI_RELATED_COUNT_OFFER_ID+'"]'
  ?duplicates?[main,main]:[main]:[loading,main]};
 globalThis.location={pathname:JAPAN_MINI_RELATED_COUNT_PATH,search:'',hash:''};
 const page={evaluate:async(callback,selector)=>callback(selector)};
 const observed=await japanMiniRelatedCountDomObservation(page);
 assert.equal(observed.offerId,JAPAN_MINI_RELATED_COUNT_OFFER_ID);assert.equal(observed.title,'MINI');
 assert.equal(observed.offerMainCount,1);assert.equal(observed.titleCount,1);
 duplicates=true;assert.equal((await japanMiniRelatedCountDomObservation(page)).offerMainCount,2);
});

test('DOM heading text is taken from real MarketResultCount rendering, whose status dot has no text',async t=>{
 const React=await import('react'),{renderToStaticMarkup}=await import('react-dom/server'),{tsImport}=await import('tsx/esm/api');
 const prior=globalThis.React;globalThis.React=React;t.after(()=>{if(prior===undefined)delete globalThis.React;else globalThis.React=prior;});
 const {MarketResultCount}=await tsImport('../apps/web/components/catalog/MarketResultCount.tsx',import.meta.url);
 const observed=miniRelatedCountDomObservation();
 const html=renderToStaticMarkup(React.createElement('h2',null,React.createElement('span',null,'Япония'),
  React.createElement(MarketResultCount,null,React.createElement('span',{'data-japan-count-label':''},observed.countLabel))));
 assert.match(html,/class="ac-pulse-dot[^" ]*(?:[^\"]*)" aria-hidden="true"><span><\/span>/);
 observed.heading=html.replace(/<[^>]*>/g,'');
 assert.doesNotMatch(observed.heading,/·/);assert.equal(checkedJapanMiniRelatedCountDom(observed,parsed(),{now}).displayTotal,639017);
});

test('live report requires both viewports, independent health/release binding and every bounded evidence field',()=>{
 const report=miniRelatedCountLiveReport();assert.equal(japanMiniRelatedCountLiveAcceptancePassed(report),true);
 const mutations=[r=>{r.checks.cases.pop();},r=>{r.checks.cases[1].viewport.width=390;},r=>{r.checks.cases[0].api.bodySha256='';},
  r=>{r.checks.cases[0].dom.previewIdsSha256='d'.repeat(64);},r=>{r.checks.health[1].releaseSha='c'.repeat(40);},
  r=>{r.checks.health[0].calculationVersion='d'.repeat(64);},r=>{r.relatedRequests=3;},r=>{r.directSupplierApiRequests=1;},
  r=>{r.productionMutations=1;},r=>{r.japanPreviewCalculationRequests=1;},r=>{r.readOnlyBrowserFence=false;},r=>{r.pageErrors=1;},
  r=>{r.blockedRequests.redirect=-1;},r=>{r.checks.responseSubstitution=true;},r=>{r.unrelatedBrowserBenchmarksExecuted=true;},
  r=>{r.japanPriceSortPassed=true;},r=>{r.speedPassed=true;},r=>{r.timings.latencyThresholdApplied=true;},
  r=>{r.timings.samples[0].durationMs++;},r=>{r.checkedAt='November 28, 2026 noon';},r=>{r.nonce='';},
  r=>{r.checks.cases[0].observedAt='2026-11-28T12:00:00.001Z';},r=>{r.checks.cases[0].observedAt='2026-02-30T12:00:00Z';},
  r=>{r.checkedAt='0000-11-28T12:00:00Z';}];
 for(const change of mutations){const candidate=copy(report);change(candidate);assert.equal(japanMiniRelatedCountLiveAcceptancePassed(candidate),false);}
});

test('first viewport status stays bound to its capture time across the 30-minute boundary',()=>{
 const report=miniRelatedCountLiveReport();
 for(const row of report.checks.cases){
  const observed='2026-11-28T11:30:00.000Z';
  row.api.sourceCountSummary.observedAt=row.api.sourceCountSummary.sourceCountProof.sourceObservedAt=row.dom.observedAt=observed;
 }
 report.checks.cases[0].observedAt='2026-11-28T11:59:59.000Z';
 report.checks.cases[1].observedAt='2026-11-28T12:00:01.000Z';report.checks.cases[1].dom.status='stale';
 report.checkedAt='2026-11-28T12:00:02.000Z';
 assert.equal(japanMiniRelatedCountLiveAcceptancePassed(report),true);
 const wrong=copy(report);wrong.checks.cases[0].dom.status='stale';assert.equal(japanMiniRelatedCountLiveAcceptancePassed(wrong),false);
 report.checkedAt='2026-12-05T11:30:00.000Z';assert.equal(japanMiniRelatedCountLiveAcceptancePassed(report),false,'expired evidence cannot be accepted by retaining an old case timestamp');
});

test('release/oracle binding never accepts another runtime, invalid nonce or generation',()=>{
 const release='a'.repeat(40),nonce='b'.repeat(32),oracle={version:1,runtimeSha:release,expectedGeneration:'gen_china_42_1',generationManifestSha256:'c'.repeat(64)};
 assert.deepEqual(japanMiniRelatedCountReleaseBinding(oracle,release,nonce),{generationManifestSha256:'c'.repeat(64)});
 assert.throws(()=>japanMiniRelatedCountReleaseBinding({...oracle,runtimeSha:'d'.repeat(40)},release,nonce),/oracle_binding/);
 assert.throws(()=>japanMiniRelatedCountReleaseBinding({...oracle,expectedGeneration:'unknown'},release,nonce),/oracle_binding/);
 assert.throws(()=>japanMiniRelatedCountReleaseBinding(oracle,release,'bad'),/arguments/);
});

test('invalid observer preconditions create only a bounded failed report and cannot overwrite prior evidence',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'mini-live-failure-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const outputFile=path.join(directory,'report.json');
 const report=await runJapanMiniRelatedCountLive({codeScope:'unrelated',outputFile,releaseSha:'a'.repeat(40),nonce:'b'.repeat(32),oraclePath:'do-not-open-private'});
 assert.equal(report.passed,false);assert.equal(report.error.code,'japan_mini_live_arguments');assert.equal(report.relatedRequests,0);
 const raw=await fs.readFile(outputFile,'utf8');assert.ok(Buffer.byteLength(raw)<64*1024);assert.doesNotMatch(raw,/do-not-open-private/);
 await assert.rejects(()=>runJapanMiniRelatedCountLive({codeScope:'unrelated',outputFile}),error=>error.code==='EEXIST');
 assert.equal(await fs.readFile(outputFile,'utf8'),raw);
});
