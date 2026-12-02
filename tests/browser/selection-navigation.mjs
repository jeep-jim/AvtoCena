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
const out='artifacts/selection-navigation';fs.mkdirSync(out,{recursive:true});
const git=expression=>execFileSync('git',['rev-parse',expression],{encoding:'utf8'}).trim();
const workingTreeClean=execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim()===''&&execFileSync('git',['ls-files','--others','--exclude-standard','--','.',':(top,exclude)artifacts/**'],{encoding:'utf8'}).trim()==='';
const report={version:1,kind:'selection-navigation-browser-v1',passed:false,source:{runtimeSha:git('HEAD'),runtimeTreeSha:git('HEAD^{tree}')},workingTreeClean,startedAt:new Date().toISOString(),finishedAt:null,cases:[],screenshots:[],pageErrors:[],externalRequests:[],routerTransport:'fixture',clipboardTransport:'fixture-success-and-denial',realMessengerDeliveryTested:false};
const write=()=>fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2)+'\n');write();
await build({entryPoints:['tests/browser/selection-navigation-fixture.tsx'],bundle:true,splitting:true,format:'esm',platform:'browser',jsx:'automatic',outdir:out,entryNames:'fixture',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[{name:'next-fixture',setup(b){b.onResolve({filter:/^next\/(link|navigation|dynamic)$/},args=>({path:args.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:args.path==='next/dynamic'?`export default function dynamic(){return ()=>null}`:args.path==='next/link'?`
 import React from 'react';import {fixtureNavigate} from 'next/navigation';
 export default function Link({href,scroll,prefetch,onClick,children,...props}){return <a {...props} href={href} onClick={event=>{onClick?.(event);if(!event.defaultPrevented&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey&&(!props.target||props.target==='_self')&&!props.download){const u=new URL(href,location.href);if(u.origin!==location.origin)return;if(u.pathname===location.pathname&&u.search===location.search&&u.hash)return;event.preventDefault();fixtureNavigate(href,{scroll});}}}>{children}</a>}
 `:`
 import React from 'react';
 const subscribe=handler=>{window.addEventListener('fixture:navigate',handler);window.addEventListener('popstate',handler);return()=>{window.removeEventListener('fixture:navigate',handler);window.removeEventListener('popstate',handler)}};
 export const usePathname=()=>React.useSyncExternalStore(subscribe,()=>location.pathname,()=>'/');
 export const useSearchParams=()=>{const value=React.useSyncExternalStore(subscribe,()=>location.search,()=> '');return React.useMemo(()=>new URLSearchParams(value),[value])};
 export const fixtureNavigate=(href,options={})=>{const url=new URL(href,location.href);window.navigationCalls.push({path:url.pathname,scroll:options.scroll,fromScroll:scrollY});const commit=()=>{history.pushState({},'',url);window.dispatchEvent(new Event('fixture:navigate'));if(options.scroll===false&&window.forceFilterReset)window.scrollTo({top:0,behavior:'instant'});};if(window.navigationDelay)setTimeout(commit,window.navigationDelay);else commit();};
 const router={push:fixtureNavigate,replace:fixtureNavigate,prefetch:()=>{},back:()=>history.back()};export const useRouter=()=>router;
 `,loader:'jsx',resolveDir:process.cwd()}));}}]});
const css=await postcss([tailwindcss({content:['apps/web/components/**/*.tsx']})]).process(['globals.css','catalog-ui.css','select-controls.css','public-polish.css','flat-ui.css','public-regression-fixes.css','public-price-sheet-fix.css','catalog-filter-compact.css'].map(file=>fs.readFileSync('apps/web/app/'+file,'utf8')).join('\n')+'\n@tailwind base;@tailwind components;@tailwind utilities;',{from:undefined});
let shares=0;
const server=http.createServer(async(req,res)=>{
 if(req.url==='/app.css'){res.setHeader('Content-Type','text/css');res.end(css.css);return;}
 if(/^\/[a-zA-Z0-9_-]+\.(js|css)$/.test(req.url)&&fs.existsSync(path.join(out,req.url.slice(1)))){res.setHeader('Content-Type',req.url.endsWith('.css')?'text/css':'text/javascript');res.end(fs.readFileSync(path.join(out,req.url.slice(1))));return;}
 if(req.url==='/api/share'){for await(const ignored of req){};shares++;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({path:'/s/'+String(shares).padStart(16,'0')}));return;}
 if(req.url.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({count:0,rating:null,items:[],colors:[]}));return;}
 res.setHeader('Content-Type','text/html');res.end('<html data-theme="light"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script type="module" src="/fixture.js"></script></body></html>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox']});
async function screenshot(page,name){const file=path.join(out,name);await page.screenshot({path:file});const bytes=fs.readFileSync(file);assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');report.screenshots.push({path:name,bytes:bytes.length,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),sha256:createHash('sha256').update(bytes).digest('hex')});}
try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390});
  page.on('pageerror',e=>report.pageErrors.push(e.message));
  await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===origin||u.protocol==='data:')return route.continue();report.externalRequests.push({origin:u.origin,method:route.request().method()});return route.abort('blockedbyclient');});
  await page.addInitScript(()=>{
   localStorage.setItem('dealer-selection-help:v1','1');window.navigationCalls=[];window.navigationDelay=0;window.forceFilterReset=false;window.clipboardDenied=false;window.copied=[];
   Object.defineProperty(navigator,'share',{configurable:true,value:undefined});
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{if(window.clipboardDenied)throw new DOMException('denied','NotAllowedError');window.copied.push(value);}}});
   const original=document.execCommand.bind(document);document.execCommand=(command,...args)=>{if(command!=='copy')return original(command,...args);if(window.clipboardDenied)return false;const field=document.activeElement;if(field instanceof HTMLTextAreaElement)window.copied.push(field.value);return true;};
  });
  try{
   await page.goto(origin+'/entry');await page.getByRole('button',{name:'Подборка для клиента',exact:true}).click();
   await page.waitForURL(url=>url.pathname==='/dealers/external'&&url.hash==='#catalog');
   await page.waitForFunction(()=>{const target=innerWidth>=1024?document.querySelector('#catalog .ac-catalog-heading,#catalog .ac-catalog-results'):document.getElementById('catalog');return target&&Math.abs(target.getBoundingClientRect().top-90)<5;});
   const entered=new URL(page.url());assert.equal(entered.searchParams.get('city'),'Новокузнецк');assert.equal(entered.searchParams.get('make'),'Audi');assert.equal(entered.searchParams.get('selection'),'1');assert.equal(entered.searchParams.has('filters'),false);
   assert.equal(await page.getByRole('dialog',{name:'Фильтры каталога'}).count(),0);
   report.cases.push({id:'selection-entry-'+width,width,checks:{buttonNavigation:true,catalogAnchor:true,existingCityAndMakePreserved:true,noPrematureFilterLock:true}});

   await page.evaluate(()=>{window.forceFilterReset=true;window.navigationDelay=120;window.scrollTo({top:900,behavior:'instant'});});
   const before=await page.evaluate(()=>scrollY);assert.ok(before>500);
   if(width===390)await page.evaluate(()=>window.dispatchEvent(new CustomEvent('avtocena:dealer-selection-filters',{detail:{dealerId:'external'}})));
   const form=width===390?page.getByRole('dialog',{name:'Фильтры каталога'}):page.locator('.ac-catalog-filter-panel');
   const budget=form.getByRole('textbox',{name:'Цена: до',exact:true});await budget.fill('2700000');await budget.press('Tab');
   await page.waitForFunction(()=>new URLSearchParams(location.search).get('budget')==='2700000');
   if(width===390)await form.locator('button[data-ac-mobile-close="1"]').click();
   await page.waitForFunction(y=>Math.abs(scrollY-y)<5,before);
   if(width===1440)assert.equal(await page.locator('#catalog').evaluate(el=>getComputedStyle(el).display),'contents');
   await page.evaluate(()=>{window.navigationDelay=0;window.forceFilterReset=false;});
   report.cases.push({id:'filter-position-'+width,width,layout:width===1440?'desktop-display-contents':'mobile-fixed-body',checks:{delayedFilterResponse:true,positionRetained:true}});

   const send=page.getByRole('button',{name:'Поделиться подборкой',exact:true});await send.click();
   const copied=page.getByRole('status').filter({hasText:/^Ссылка скопирована$/});await copied.waitFor();
   const link=page.getByRole('textbox',{name:'Ссылка на подборку',exact:true});const ready=await link.inputValue();
   await page.waitForTimeout(1100);await page.getByRole('button',{name:'Копировать',exact:true}).click();await page.waitForTimeout(1600);assert.equal(await copied.isVisible(),true,'second successful copy restarts the notice timer');
   await copied.waitFor({state:'detached',timeout:2000});assert.equal(await link.inputValue(),ready);assert.equal(await link.isVisible(),true);
   await page.evaluate(()=>window.clipboardDenied=true);await page.getByRole('button',{name:'Копировать',exact:true}).click();
   const error=page.getByRole('status').filter({hasText:'Не удалось скопировать автоматически'});await error.waitFor();await page.waitForTimeout(2700);assert.equal(await error.isVisible(),true,'manual-copy guidance is not dismissed as success');assert.equal(await link.inputValue(),ready);
   await page.evaluate(()=>window.clipboardDenied=false);await page.getByRole('button',{name:'Копировать',exact:true}).click();await copied.waitFor({state:'detached',timeout:3500});
   await screenshot(page,'selection-'+width+'.png');
   report.cases.push({id:'selection-copy-notice-'+width,width,checks:{successExpires:true,repeatResetsTimer:true,readyLinkRemains:true,errorGuidanceRemains:true}});

   await page.getByRole('link',{name:'Открыть автомобиль',exact:true}).click();await page.locator('[data-offer-id="fixture-car"]').waitFor();await page.waitForFunction(()=>scrollY===0);
   await page.getByRole('link',{name:'Открыть каталог Китая',exact:true}).click();await page.waitForURL(url=>url.pathname==='/cars/china');await page.waitForFunction(()=>scrollY===0);
   const japan=page.getByRole('link',{name:'Открыть каталог Японии',exact:true});await japan.scrollIntoViewIfNeeded();const beforeBack=await page.evaluate(()=>scrollY);assert.ok(beforeBack>500);
   await japan.click();await page.waitForURL(url=>url.pathname==='/cars/japan');await page.waitForFunction(()=>scrollY===0);
   const backPosition=await page.evaluate(()=>window.navigationCalls.at(-1).fromScroll);await page.goBack();await page.waitForURL(url=>url.pathname==='/cars/china');await page.waitForFunction(y=>Math.abs(scrollY-y)<5,backPosition,{timeout:3000});
   await page.getByRole('link',{name:'Открыть каталог Японии',exact:true}).click();await page.waitForURL(url=>url.pathname==='/cars/japan');await page.waitForFunction(()=>scrollY===0);
   await page.getByRole('link',{name:'Открыть раздел',exact:true}).click();await page.waitForFunction(()=>location.hash==='#details'&&scrollY>900);
   await page.getByRole('link',{name:'Вернуться к подборке',exact:true}).click();await page.waitForFunction(()=>location.pathname==='/dealers/external');await page.waitForFunction(()=>{const target=innerWidth>=1024?document.querySelector('#catalog .ac-catalog-heading,#catalog .ac-catalog-results'):document.getElementById('catalog');return target&&Math.abs(target.getBoundingClientRect().top-90)<5;});
   report.cases.push({id:'ordinary-page-navigation-'+width,width,checks:{vehicleStartsAtTop:true,catalogStartsAtTop:true,catalogToCatalogStartsAtTop:true,nativeBackPositionPreserved:true,explicitHashPreserved:true,selectionReentryAnchored:true}});

   await page.getByRole('link',{name:'Открыть автомобиль',exact:true}).click();await page.getByRole('button',{name:'Поделиться ссылкой',exact:true}).click();
   const offerLink=page.getByRole('textbox',{name:'Ссылка на автомобиль',exact:true});await offerLink.waitFor();const offerReady=await offerLink.inputValue();
   await page.getByRole('status').filter({hasText:/^Ссылка скопирована$/}).waitFor({state:'detached',timeout:3500});
   assert.equal(await offerLink.inputValue(),offerReady);assert.equal(await offerLink.isVisible(),true);
   await screenshot(page,'offer-'+width+'.png');
   report.cases.push({id:'offer-copy-notice-'+width,width,checks:{successExpires:true,readyLinkRemains:true,missingCalculationDoesNotBlock:true}});
  }catch(error){console.error(JSON.stringify(await page.evaluate(()=>({pathname:location.pathname,scrollY,restoration:history.scrollRestoration,body:document.body.style.cssText,navigation:window.navigationCalls.slice(-4)}))));await page.screenshot({path:path.join(out,'failure-'+width+'.png'),fullPage:true});throw error;}
  finally{await page.close();write();}
 }
 assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.externalRequests,[]);assert.equal(report.cases.length,10);assert.equal(report.screenshots.length,4);report.passed=true;
}finally{report.finishedAt=new Date().toISOString();write();await browser.close();await new Promise(resolve=>server.close(resolve));}
console.log(JSON.stringify({passed:report.passed,cases:report.cases.length,screenshots:report.screenshots.length,report:path.join(out,'results.json')}));
