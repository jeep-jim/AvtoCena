import assert from 'node:assert/strict';
import {build} from 'esbuild';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin='http://127.0.0.1';
const last=11624, tailSize=7, total=(last-1)*24+tailSize;
const query={market:'japan',drive:'awd',pageSize:'24',city:'Новокузнецк',yearFrom:'2020'};
const cursor=n=>'j1.'+(2*n-1)+'.3.'+n+'.'+'a'.repeat(64)+'.'+'b'.repeat(64);
const cursors=Object.fromEntries([2,last].map(n=>[n,cursor(n)]));
const navigation={total,pageCount:last,cursors};
const first={
 query,initialPage:1,initialCount:24,initialTotal:total,initialHasMore:true,
 initialNextCursor:cursor(2),initialJapanNavigation:navigation,
};
const tail={
 ...first,query:{...query,page:String(last),after:cursor(last)},initialPage:last,
 initialCount:tailSize,initialHasMore:false,initialNextCursor:null,
  initialJapanNavigation:{...navigation,cursors:{[last-1]:cursor(last-1),[last]:cursor(last)}},
};

// Keep the actual pagination, count context and canonical catalogue URLs.
// No Next server, external resources, catalogue reads or on-disk bundle.
const bundle=await build({
 write:false,bundle:true,platform:'browser',format:'iife',jsx:'automatic',
 tsconfig:'apps/web/tsconfig.json',define:{'process.env':'{}','process.env.NODE_ENV':'"development"'},
 stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
   import {createRoot} from 'react-dom/client';
   import {CatalogLoadMore} from './apps/web/components/catalog/CatalogLoadMore';
   import {JapanCatalogCount} from './apps/web/components/catalog/JapanCatalogCount';
   import {CatalogSelectionProvider} from './apps/web/components/catalog/CatalogSelectionContext';
   const p=window.fixture;
   if(p.driveTicket)p.pendingDrive=Promise.resolve(null);else if(p.late)p.pendingDrive=new Promise(resolve=>{window.finishCount=()=>{
    if(p.nearExpiry)p.late.summary.observedAt=new Date(Date.now()-30*60000+2000).toISOString();
    resolve(p.late);
   };});
   const root=createRoot(document.getElementById('root'));
   function render(selection){
    const queryKey=JSON.stringify(selection.query);
    root.render(<CatalogSelectionProvider>
      {selection.withHeading&&<h2 data-drive={selection.query.drive}>Япония
       <JapanCatalogCount queryKey={queryKey} initialCount={selection.initialCount} summary={selection.summary}/>
      </h2>}
      <CatalogLoadMore {...selection} key={queryKey} resultQueryKey={queryKey}
       initialCards={Array.from({length:selection.initialCount},(_,i)=><article key={i}>{i+1}</article>)}/>
    </CatalogSelectionProvider>);
   }
   window.changeSelection=render;
   render(p);
 `},
 plugins:[{name:'offline-boundaries',setup(b){
  b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'local'}));
  b.onResolve({filter:/\/DealerBrowsingContext$/},()=>({path:'dealer',namespace:'local'}));
  b.onResolve({filter:/(?:catalog|green-corner)-load-more-action$/},()=>({path:'load',namespace:'local'}));
  b.onLoad({filter:/.*/,namespace:'local'},({path})=>({
   resolveDir:process.cwd(),contents:{
    link:"import React from 'react'; export default function Link({prefetch,...props}){return React.createElement('a',props);}",
    dealer:"export const useDealerBrowsing=()=>null;",
    load:"export class JapanCatalogRefreshRequired extends Error{}; export const loadMoreCatalog=async(q,p,c)=>{const a=window.fixture.append;if(!a||c!==a.cursor||p!==a.page||q.drive!=='awd')throw Error('unexpected append');return a};export const loadMoreGreenCorner=loadMoreCatalog;",
   }[path],
  }));
 }}],
});

const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
  page.setDefaultTimeout(5000);
  const unexpected=[],errors=[],ticketResponses=[];
  let finishTicket;
  const ticketReady=new Promise(resolve=>{finishTicket=resolve;});
  let fixture={...first,append:{page:2,ids:Array.from({length:24},(_,i)=>String(i+24)),cards:'second page',
   total,cursor:cursor(2),nextCursor:cursor(3),hasMore:true,
   japanNavigation:{...navigation,cursors:{...cursors,3:cursor(3)}}}};
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===origin&&req.method()==='GET'){
    if(url.pathname==='/api/catalog/japan-drive-status'&&fixture.driveTicket&&url.search==='?ticket='+fixture.driveTicket){
     if(!ticketResponses.length){
      ticketResponses.push(202);
      return route.fulfill({status:202,headers:{'Cache-Control':'private, no-store'}});
     }
     if(ticketResponses.length===1){
      ticketResponses.push(200);
      const body=JSON.stringify({ticket:fixture.driveTicket,update:fixture.late});
      return ticketReady.then(()=>route.fulfill({status:200,contentType:'application/json',body}));
     }
    }
    if(url.pathname==='/bundle.js')return route.fulfill({contentType:'application/javascript',body:bundle.outputFiles[0].text});
    if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
    if(req.isNavigationRequest()&&['/cars','/cars/japan'].includes(url.pathname)){
     return route.fulfill({contentType:'text/html; charset=utf-8',body:
      '<!doctype html><meta charset="utf-8"><div id="root"></div><script>window.fixture='+JSON.stringify(fixture)+'</script><script src="/bundle.js"></script>'});
    }
   }
   unexpected.push(req.url());
   return route.abort();
  });
  const url=origin+'/cars?'+new URLSearchParams(query);
  const link=name=>page.getByRole('link',{name,exact:true});
  const number=n=>link('Страница '+n);
  const checkLink=async(locator,n)=>{
   await locator.waitFor({state:'visible'});
   const href=new URL(await locator.getAttribute('href'),origin);
   assert.equal(href.origin,origin);
   assert.equal(href.pathname,'/cars/japan');
   assert.deepEqual(href.searchParams.getAll('page'),[String(n)]);
   assert.deepEqual(href.searchParams.getAll('after'),n===1?[]:[cursor(n)]);
   for(const key of ['city','yearFrom','drive','pageSize'])assert.equal(href.searchParams.get(key),query[key],key);
  };
  await page.goto(url);
  await checkLink(number(1),1);
  assert.equal(await number(1).getAttribute('aria-current'),'page');
  await checkLink(number(2),2);
  await checkLink(number(last),last);
  const labels=await page.locator('nav.ac-pagination a[aria-label^="Страница "]').allTextContents();
  assert.deepEqual(labels.slice(0,2),['1','2']);
  assert.equal(labels.at(-1),String(last));
  assert.ok(labels.length<=5,'only known cursor destinations may be linked');
  assert.ok(await page.locator('nav.ac-pagination').getByText('…',{exact:true}).count()>0);
  assert.equal(await link('Предыдущая страница').count(),0);

  await page.getByRole('button',{name:'Показать ещё',exact:true}).click();
  await page.locator('[data-catalog-loaded-count="48"]').waitFor();
  assert.equal(await number(2).getAttribute('aria-current'),'page');
  assert.equal(await page.locator('[data-catalog-total]').getAttribute('data-catalog-total'),String(total));
  await checkLink(number(3),3);
  await checkLink(number(last),last);
  await checkLink(link('Предыдущая страница'),1);

  // Follow the real anchor into a fresh render, without prior batches.
  fixture=tail;
  await Promise.all([page.waitForURL(u=>u.searchParams.get('page')===String(last)),number(last).click()]);
  assert.equal(new URL(page.url()).searchParams.get('after'),cursor(last));
  await page.locator('[data-catalog-loaded-count="'+tailSize+'"]').waitFor();
  await checkLink(link('Предыдущая страница'),last-1);
  await checkLink(number(1),1);
  assert.equal(await number(last).getAttribute('aria-current'),'page');
  assert.equal(await link('Следующая страница').count(),0);
  assert.equal(await number(last+1).count(),0);
  assert.equal(await page.getByRole('button',{name:'Показать ещё',exact:true}).count(),0);

  fixture={...tail,query:{...tail.query,after:cursor(last).replace('.3.','.4.')}};
  await page.goto(origin+'/cars?'+new URLSearchParams(fixture.query));
  await page.locator('[data-catalog-loaded-count="'+tailSize+'"]').waitFor();
  assert.equal(await link('Предыдущая страница').count(),0,'mismatched incoming cursor cannot unlock the previous page');
  assert.equal(await number(last-1).count(),0);

  for(const [name,patch] of [
   ['unknown',{initialTotal:null}],
   ['mismatched',{initialJapanNavigation:{...navigation,total:total+1}}],
   ['page count',{initialJapanNavigation:{...navigation,pageCount:last+1}}],
   ['different query',{initialJapanNavigation:{...navigation,cursors:{...cursors,[last]:cursor(last).replace('a'.repeat(64),'f'.repeat(64))}}}],
   ['wrong target',{initialJapanNavigation:{...navigation,cursors:{...cursors,[last]:cursor(last-1)}}}],
   ['partial',{initialIncomplete:true}],
  ]){
   fixture={...first,...patch};
   await page.goto(url);
   await checkLink(number(2),2);
   assert.equal(await number(last).count(),0,name+' must not expose the last page');
  }
  // Hold the aggregate until after the first grid paint. Verify the
  // bound link appears in the same document even if the visitor appends.
  const delayedQuery={market:'japan',city:query.city,pageSize:'24',drive:'awd'};
  const tailCursor='j5.17998.0.'+last+'.'+'a'.repeat(64)+'.-' +'.'+'d'.repeat(64);
  for(const append of [false,true]){
   fixture={...first,query:delayedQuery,initialTotal:null,initialJapanNavigation:undefined,
    late:{summary:{total,observedAt:new Date().toISOString(),upperBound:false,stale:false},
     navigation:{...navigation,cursors:{2:cursor(2),[last]:tailCursor}}},
    append:{page:2,ids:Array.from({length:24},(_,i)=>String(i+24)),cards:'second page',
      total:null,cursor:cursor(2),nextCursor:cursor(3),hasMore:true}};
   await page.goto(origin+'/cars?'+new URLSearchParams(delayedQuery));
   await page.locator('[data-catalog-loaded-count="24"]').waitFor();
   assert.equal(await number(last).count(),0);
   if(append){
    await page.getByRole('button',{name:'Показать ещё',exact:true}).click();
    await page.locator('[data-catalog-loaded-count="48"]').waitFor();
   }
   await page.evaluate(()=>window.finishCount());
   await number(last).waitFor({state:'visible'});
   const lateTarget=new URL(await number(last).getAttribute('href'),origin);
   assert.equal(lateTarget.searchParams.get('city'),query.city);
   assert.equal(lateTarget.searchParams.get('after'),tailCursor);
   assert.equal(lateTarget.searchParams.get('page'),String(last));
   assert.equal(await page.locator('[data-catalog-total]').getAttribute('data-catalog-total'),String(total));
   assert.equal(await page.locator('[data-catalog-loaded-count]').getAttribute('data-catalog-loaded-count'),append?'48':'24');
  }
  // The stream can close before the aggregate completes. Keep the cards
  // usable through a 202, then reconcile the heading and link in this tab.
  const delayedUrl=origin+'/cars?'+new URLSearchParams(delayedQuery);
  const pending={...fixture,withHeading:true};
  const heading=page.locator('h2 [data-japan-count-status]');
  const label=heading.locator('[data-japan-count-label]');
  const checkUnknown=async rows=>{
   await page.locator('h2 [data-japan-count-status="partial"][data-japan-loaded-count="'+rows+'"]').waitFor({state:'attached'});
   assert.equal(await label.textContent(),'');
   assert.equal(await heading.locator('[data-catalog-market-count]').count(),0);
   assert.equal(await page.locator('[data-catalog-total]').count(),0);
   assert.equal(await number(last).count(),0);
  };
  fixture={...pending,driveTicket:'a'.repeat(32)};
  const ticketUrl=origin+'/api/catalog/japan-drive-status?ticket='+fixture.driveTicket;
  const waiting=page.waitForResponse(ticketUrl);
  await page.goto(delayedUrl);
  assert.equal((await waiting).status(),202);
  await checkUnknown(24);
  await page.getByRole('button',{name:'Показать ещё',exact:true}).click();
  await page.locator('[data-catalog-loaded-count="48"]').waitFor();
  await checkUnknown(48);
  const ready=page.waitForResponse(ticketUrl);
  finishTicket();
  assert.equal((await ready).status(),200);
  await page.locator('h2 [data-japan-count-status="exact"][data-japan-loaded-count="48"]').waitFor({state:'attached'});
  await label.waitFor({state:'visible'});
  const text=String(total).replace(/\B(?=(\d{3})+(?!\d))/g,'\u00a0');
  assert.equal(await label.textContent(),text);
  assert.equal(await heading.textContent(),text);
  assert.equal(await heading.getAttribute('data-japan-count-observed-at'),pending.late.summary.observedAt);
  assert.equal(await heading.locator('[data-catalog-market-count]').getAttribute('data-catalog-market-count'),String(total));
  assert.equal(await page.locator('[data-catalog-total]').getAttribute('data-catalog-total'),String(total));
  await number(last).waitFor({state:'visible'});
  assert.equal(new URL(await number(last).getAttribute('href'),origin).searchParams.get('after'),tailCursor);
  assert.equal(await number(2).getAttribute('aria-current'),'page');
  assert.equal(page.url(),delayedUrl);
  assert.deepEqual(ticketResponses,[202,200]);

  // Keep the same result-count provider, including its previous AWD summary.
  // A different selection must neither inherit it nor accept a delayed reply.
  const other={...first,withHeading:true,query:{...delayedQuery,drive:'fwd'},
   initialTotal:null,initialJapanNavigation:undefined,initialNextCursor:cursor(2).replace('a'.repeat(64),'c'.repeat(64))};
  const switchDrive=async()=>{
   await page.evaluate(next=>window.changeSelection(next),other);
   await page.locator('h2[data-drive="fwd"]').waitFor();
   await checkUnknown(24);
   assert.equal(new URL(await number(2).getAttribute('href'),origin).searchParams.get('drive'),'fwd');
  };
  await switchDrive();
  fixture=pending;
  await page.goto(delayedUrl);
  await checkUnknown(24);
  await switchDrive();
  await page.evaluate(async()=>{
   window.finishCount();
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  });
  await checkUnknown(24);
  // Let the server observation expire in an idle open document. Header
  // and j5 must retire together without another LIST or user gesture.
  fixture={...pending,nearExpiry:true};
  await page.goto(delayedUrl);
  await checkUnknown(24);
  await page.evaluate(()=>window.finishCount());
  await number(last).waitFor({state:'visible'});
  assert.equal(await label.textContent(),text);
  await number(last).waitFor({state:'detached'});
  await checkUnknown(24);
  // Power + export restrictions can yield just ten cards at the LIST scan
  // limit. The exact aggregate has no j5 cursor and may arrive after append.
  const filtered={market:'japan',drive:'awd',powerTo:'160',hideSanctioned:'1',city:'Новокузнецк'};
  const filteredUrl=origin+'/cars?'+new URLSearchParams(filtered);
  for(const appendFirst of [false,true]){
   fixture={...pending,query:filtered,initialCount:10,initialScanLimited:true,sourceScopeComplete:true,
    summary:{total:998,observedAt:new Date(Date.now()-31*60000).toISOString(),upperBound:false,stale:false},
    late:{summary:{total:127,observedAt:new Date().toISOString(),upperBound:false,stale:false}},
    append:{...pending.append,total:null,japanNavigation:undefined}};
   await page.goto(filteredUrl);
   await checkUnknown(10);
   const append=async()=>{
    await page.getByRole('button',{name:'Показать ещё',exact:true}).click();
    await page.locator('[data-catalog-loaded-count="34"]').waitFor();
   };
   if(appendFirst){await append();await checkUnknown(34);}
   await page.evaluate(()=>window.finishCount());
   await page.locator('h2 [data-japan-count-status="exact"] [data-catalog-market-count="127"]').waitFor();
   if(!appendFirst)await append();
   assert.equal(await label.textContent(),'127');
   assert.equal(await page.locator('[data-catalog-total]').getAttribute('data-catalog-total'),'127');
   assert.equal(await number(6).count(),0,'a filtered exact count cannot manufacture a last-page link');
   await page.evaluate(next=>window.changeSelection(next),{...first,withHeading:true,
    query:{...filtered,hideSanctioned:'0'},initialTotal:null,initialJapanNavigation:undefined});
   await checkUnknown(24);
  }
  for(const filters of [{drive:'rwd'},{powerTo:'160'},{hideSanctioned:'1'}]){
   fixture={...pending,query:{market:'japan',city:query.city,...filters},initialCount:10,
    initialScanLimited:true,sourceScopeComplete:false,
    late:{summary:{total:127,observedAt:new Date().toISOString(),upperBound:false,stale:false}}};
   await page.goto(origin+'/cars?'+new URLSearchParams(fixture.query));
   await checkUnknown(10);
   await page.evaluate(()=>window.finishCount());
   await page.locator('h2 [data-japan-count-status="exact"] [data-catalog-market-count="127"]').waitFor();
   assert.equal(await label.textContent(),'127');
   assert.equal(await number(6).count(),0);
  }
  const general={market:'japan',city:query.city,pageSize:'24'};
  const shared=n=>cursor(n).replace(/^j1\./,'j4.');
  fixture={...first,query:general,initialNextCursor:shared(2),
   initialJapanNavigation:{...navigation,cursors:{2:shared(2),[last]:shared(last)}}};
  await page.goto(origin+'/cars?'+new URLSearchParams(general));
  await number(last).waitFor({state:'visible'});
  const target=new URL(await number(last).getAttribute('href'),origin);
  assert.equal(target.searchParams.get('after'),shared(last));
  assert.equal(target.searchParams.get('page'),String(last));
  assert.equal(target.searchParams.has('drive'),false);
  assert.deepEqual(errors,[]);
  assert.deepEqual(unexpected,[]);
  await page.close();
  console.log('Japan AWD offline pagination passed at '+width+'px');
 }
}finally{await browser.close();}
