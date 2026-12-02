import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='artifacts/staff-selection-entry';fs.mkdirSync(out,{recursive:true});
const git=expression=>execFileSync('git',['rev-parse',expression],{encoding:'utf8'}).trim();
const workingTreeClean=execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim()===''&&execFileSync('git',['ls-files','--others','--exclude-standard','--','.',':(top,exclude)artifacts/**'],{encoding:'utf8'}).trim()==='';
const report={version:1,kind:'staff-selection-entry-browser-v1',passed:false,source:{runtimeSha:git('HEAD'),runtimeTreeSha:git('HEAD^{tree}')},workingTreeClean,startedAt:new Date().toISOString(),finishedAt:null,cases:[],screenshots:[],pageErrors:[],externalRequests:[],routerTransport:'fixture',authTransport:'fixture-owner-admin-manager-permission-denied-and-guest',liveProductionTested:false};
const write=()=>fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2)+'\n');write();
await build({entryPoints:['tests/browser/staff-selection-entry-fixture.tsx'],bundle:true,splitting:true,format:'esm',platform:'browser',jsx:'automatic',outdir:out,entryNames:'fixture',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[{name:'next-fixture',setup(b){b.onResolve({filter:/^next\/(link|navigation|dynamic)$/},args=>({path:args.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:args.path==='next/dynamic'?`export default function dynamic(){return ()=>null}`:args.path==='next/link'?`
 import React from 'react';import {fixtureNavigate} from 'next/navigation';
 export default function Link({href,scroll,prefetch,onClick,children,...props}){return <a {...props} href={href} onClick={event=>{onClick?.(event);if(!event.defaultPrevented&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey&&(!props.target||props.target==='_self')&&!props.download){const url=new URL(href,location.href);if(url.origin!==location.origin)return;if(url.pathname===location.pathname&&url.search===location.search&&url.hash)return;event.preventDefault();fixtureNavigate(href,{scroll});}}}>{children}</a>}
 `:`
 import React from 'react';
 const subscribe=handler=>{window.addEventListener('fixture:navigate',handler);window.addEventListener('popstate',handler);return()=>{window.removeEventListener('fixture:navigate',handler);window.removeEventListener('popstate',handler)}};
 export const usePathname=()=>React.useSyncExternalStore(subscribe,()=>location.pathname,()=>'/');
 export const useSearchParams=()=>{const value=React.useSyncExternalStore(subscribe,()=>location.search,()=> '');return React.useMemo(()=>new URLSearchParams(value),[value])};
 export const fixtureNavigate=(href,options={})=>{const url=new URL(href,location.href);window.navigationCalls.push({path:url.pathname,scroll:options.scroll,fromScroll:scrollY});const commit=()=>{history.pushState({...history.state},'',url);window.dispatchEvent(new Event('fixture:navigate'));if(options.scroll===false&&window.forceFilterReset)window.scrollTo({top:0,behavior:'instant'});};if(window.navigationDelay)setTimeout(commit,window.navigationDelay);else commit();};
 const router={push:fixtureNavigate,replace:fixtureNavigate,prefetch:()=>{},back:()=>history.back()};export const useRouter=()=>router;
 `,loader:'jsx',resolveDir:process.cwd()}));}}]});
const css=await postcss([tailwindcss({content:['apps/web/components/**/*.tsx']})]).process(['globals.css','catalog-ui.css','select-controls.css','public-polish.css','flat-ui.css','public-regression-fixes.css','public-price-sheet-fix.css','catalog-filter-compact.css'].map(file=>fs.readFileSync('apps/web/app/'+file,'utf8')).join('\n')+'\n@tailwind base;@tailwind components;@tailwind utilities;',{from:undefined});
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://fixture.invalid');
 if(url.pathname==='/app.css'){res.setHeader('Content-Type','text/css');res.end(css.css);return;}
 if(/^\/[a-zA-Z0-9_-]+\.(js|css)$/.test(url.pathname)&&fs.existsSync(path.join(out,url.pathname.slice(1)))){res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':'text/javascript');res.end(fs.readFileSync(path.join(out,url.pathname.slice(1))));return;}
 if(url.pathname.startsWith('/api/')){
  const fixtureRole=req.headers['x-fixture-role']||'owner';
  const user=fixtureRole==='guest'?null:{id:'synthetic-staff',role:fixtureRole==='denied'?'manager':fixtureRole,displayName:'Тестовый сотрудник',canCreateSelection:fixtureRole!=='denied'};
  const payload=url.pathname==='/api/auth/me'?{user}:url.pathname==='/api/account/auth'?{account:null}:{items:[],leads:[],notifications:[],reminders:[],count:0,rating:null,colors:[]};
  for await(const ignored of req){}res.setHeader('Content-Type','application/json');res.end(JSON.stringify(payload));return;
 }
 res.setHeader('Content-Type','text/html');res.end('<html data-theme="light"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script type="module" src="/fixture.js"></script></body></html>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox']});
const title='Сохранённое название подборки';
async function newPage(width,role){
 const page=await browser.newPage({viewport:{width,height:1000},isMobile:width===390,hasTouch:width===390,extraHTTPHeaders:{'x-fixture-role':role}});
 page.on('pageerror',e=>report.pageErrors.push(e.message));
 await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===origin||u.protocol==='data:')return route.continue();report.externalRequests.push({origin:u.origin,method:route.request().method()});return route.abort('blockedbyclient');});
 await page.addInitScript(({title})=>{
  localStorage.setItem('avtocena_city','Новокузнецк');window.navigationCalls=[];window.navigationDelay=0;window.forceFilterReset=false;
  sessionStorage.setItem('avtocena:selection-draft:v1:dealer_topavto',JSON.stringify({title,textOpen:true,dismissed:null,opened:false}));
  // Match App Router's external-history contract: passing its private marker
  // bypasses hook notification, while external data receives the current tree.
  const replace=history.replaceState.bind(history);history.replaceState=(state,unused,url)=>{
   if(state?.__NA||state?._N){replace(state,unused,url);return;}
   const next={...state},current=history.state;
   if(current?.__NA)next.__NA=current.__NA;
   if(current?.__PRIVATE_NEXTJS_INTERNALS_TREE)next.__PRIVATE_NEXTJS_INTERNALS_TREE=current.__PRIVATE_NEXTJS_INTERNALS_TREE;
   replace(next,unused,url);if(url)window.dispatchEvent(new Event('fixture:navigate'));
  };
 },{title});return page;
}
async function openMenu(page){const button=page.getByRole('button',{name:'Кабинет сотрудника',exact:true});await button.waitFor();await button.click();}
async function anchor(page){
 // The page uses smooth anchors. Require the real catalog target and a settled
 // reading position before measuring any later filter navigation.
 await page.evaluate(()=>{window.fixtureAnchorStable=null;});
 await page.waitForFunction(()=>{const target=innerWidth>=1024?document.querySelector('#catalog .ac-catalog-heading,#catalog .ac-catalog-results'):document.getElementById('catalog');if(!target||Math.abs(target.getBoundingClientRect().top-90)>=5||scrollY<=300||document.documentElement.scrollHeight-innerHeight-scrollY<=1500){window.fixtureAnchorStable=null;return false;}const previous=window.fixtureAnchorStable;if(previous?.y===scrollY){previous.frames++;return previous.frames>=4;}window.fixtureAnchorStable={y:scrollY,frames:0};return false;});
 assert.equal(await page.getByRole('dialog',{name:'Фильтры каталога',exact:true}).count(),0);
}
async function screenshot(page,name){const file=path.join(out,name);await page.screenshot({path:file});const bytes=fs.readFileSync(file);assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');report.screenshots.push({path:name,bytes:bytes.length,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),sha256:createHash('sha256').update(bytes).digest('hex')});}
try{
 for(const width of [390,1440]){
  for(const role of ['owner','manager']){
   const page=await newPage(width,role);
   try{
    await page.goto(origin+'/dealers/topavto-alias?market=china&make=Audi&model=Q5&city='+encodeURIComponent('Новокузнецк')+'&budget=3500000#catalog');
    await page.getByRole('button',{name:'Кабинет сотрудника',exact:true}).waitFor();
    await page.evaluate(()=>{history.replaceState({...history.state,__NA:true,__PRIVATE_NEXTJS_INTERNALS_TREE:{fixture:'retained-tree'},fixtureRouterState:'retained'},'',location.href);window.scrollTo({top:0,behavior:'instant'});});
    // A foreign dealer's open event must not change this authorised profile.
    const original=page.url();await page.evaluate(()=>window.dispatchEvent(new CustomEvent('avtocena:dealer-selection-open',{detail:{dealerId:'another-dealer'}})));assert.equal(page.url(),original);
    const historyLength=await page.evaluate(()=>history.length);
    await openMenu(page);await page.getByRole('link',{name:'Подборка для клиента',exact:true}).click();
    const url=new URL(page.url());assert.equal(url.searchParams.get('selection'),'1','same-profile staff entry must set selection=1 before anchoring');await anchor(page);assert.equal(url.pathname,'/dealers/topavto-alias');assert.equal(url.hash,'#catalog');
    for(const [key,value]of Object.entries({market:'china',make:'Audi',model:'Q5',city:'Новокузнецк',budget:'3500000',selection:'1'}))assert.equal(url.searchParams.get(key),value,key);
    assert.equal(url.searchParams.has('filters'),false);assert.deepEqual(await page.evaluate(()=>({custom:history.state.fixtureRouterState,marker:history.state.__NA,tree:history.state.__PRIVATE_NEXTJS_INTERNALS_TREE})),{custom:'retained',marker:true,tree:{fixture:'retained-tree'}});assert.equal(await page.evaluate(()=>history.length),historyLength);
    await page.waitForFunction(()=>new URL(document.querySelector('a[href][data-no-route-loader="true"]')?.href||location.origin).searchParams.get('selection')==='1');
    const draft=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('avtocena:selection-draft:v1:dealer_topavto')));assert.equal(draft.title,title);assert.equal(draft.textOpen,true);assert.equal(draft.opened,true);assert.equal(draft.dismissed,null);
    await page.getByRole('button',{name:'Поделиться подборкой',exact:true}).waitFor();
    // Reopening at the same hash must still align the catalog, without a new history entry.
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await openMenu(page);await page.getByRole('link',{name:'Подборка для клиента',exact:true}).click();await anchor(page);assert.equal(await page.evaluate(()=>history.length),historyLength);
    // A real filter edit exercises useSearchParams after native replaceState.
    await page.evaluate(()=>{window.navigationDelay=120;window.forceFilterReset=true;});
    const catalogPosition=await page.evaluate(()=>scrollY);
    if(width===390)await page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();
    const form=width===390?page.getByRole('dialog',{name:'Фильтры каталога',exact:true}):page.locator('.ac-catalog-filter-panel');
    const budget=form.getByRole('textbox',{name:'Цена: до',exact:true});await budget.fill('3600000');
    const before=width===390?catalogPosition:await page.evaluate(()=>scrollY);await budget.press('Tab');
    await page.waitForFunction(()=>new URLSearchParams(location.search).get('budget')==='3600000');if(width===390)await form.getByRole('button',{name:'Свернуть фильтры',exact:true}).click();
    await page.waitForFunction(y=>Math.abs(scrollY-y)<5,before);assert.equal(new URL(page.url()).searchParams.get('selection'),'1');assert.equal(new URL(page.url()).pathname,'/dealers/topavto-alias');
    report.cases.push({id:role+'-same-page-'+width,width,checks:{realStaffMenu:true,ownDealerEventOnly:true,aliasAndFiltersRetained:true,selectionFlagSet:true,catalogHashSet:true,catalogAnchoredWithoutBottomClamp:true,sameHashReentryAnchored:true,nativeHistoryStateRetained:true,searchParamsObservedByDealerLink:true,noEntryAddedToHistory:true,draftTitleAndTextRetained:true,noPrematureFilterLock:true,subsequentFilterRetainsSelectionAndPosition:true}});
    if(role==='owner'){await page.evaluate(()=>{window.navigationDelay=0;window.forceFilterReset=false;});await openMenu(page);await page.getByRole('link',{name:'Подборка для клиента',exact:true}).click();await anchor(page);await screenshot(page,'owner-'+width+'.png');}
   }finally{await page.close();write();}
  }
  const admin=await newPage(width,'admin');
  try{
   await admin.goto(origin+'/cars/china?make=Honda&city='+encodeURIComponent('Казань'));await openMenu(admin);
   const entry=admin.getByRole('link',{name:'Подборка для клиента',exact:true}),href=await entry.getAttribute('href');const target=new URL(href,origin);
   assert.equal(target.pathname,'/dealers/dealer_topavto');assert.equal(target.searchParams.get('selection'),'1');assert.equal(target.searchParams.has('filters'),false);assert.equal(target.hash,'#catalog');
   await entry.click();await admin.waitForURL(url=>url.pathname==='/dealers/dealer_topavto');await anchor(admin);
   assert.equal(new URL(admin.url()).searchParams.has('make'),false);
   const saved=await admin.evaluate(()=>JSON.parse(sessionStorage.getItem('avtocena:selection-draft:v1:dealer_topavto')));assert.equal(saved.title,title);assert.equal(saved.textOpen,true);
   await admin.getByRole('button',{name:'Поделиться подборкой',exact:true}).waitFor();await screenshot(admin,'admin-'+width+'.png');
   report.cases.push({id:'admin-cross-page-'+width,width,checks:{realStaffMenu:true,configuredDealerTarget:true,selectionFlagSet:true,noForcedFilterFlag:true,catalogAnchoredWithoutBottomClamp:true,noPrematureFilterLock:true,otherPageFiltersNotCopied:true,draftTitleAndTextRetained:true}});
  }finally{await admin.close();write();}
  for(const role of ['denied','guest']){
   const page=await newPage(width,role);
   try{
    await page.goto(origin+'/cars/china');
    if(role==='denied'){await openMenu(page);assert.equal(await page.getByRole('link',{name:'Подборка для клиента',exact:true}).count(),0);report.cases.push({id:'permission-denied-'+width,width,checks:{staffMenuAvailable:true,selectionEntryAbsent:true}});}
    else{await page.getByRole('link',{name:'Личный кабинет',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Кабинет сотрудника',exact:true}).count(),0);assert.equal(await page.getByRole('link',{name:'Подборка для клиента',exact:true}).count(),0);report.cases.push({id:'guest-entry-absent-'+width,width,checks:{publicAccountLinkAvailable:true,staffMenuAbsent:true,selectionEntryAbsent:true}});}
   }finally{await page.close();write();}
  }
 }
 assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.externalRequests,[]);assert.equal(report.cases.length,10);assert.equal(report.screenshots.length,4);report.passed=true;
}finally{report.finishedAt=new Date().toISOString();write();await browser.close();await new Promise(resolve=>server.close(resolve));}
console.log(JSON.stringify({passed:report.passed,cases:report.cases.length,screenshots:report.screenshots.length,report:path.join(out,'results.json')}));
