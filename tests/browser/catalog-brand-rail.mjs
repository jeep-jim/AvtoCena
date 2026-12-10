import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

assert.equal(Boolean(process.env.LIVE_ORIGIN),false,'offline rail fixture only');
assert.ok([undefined,'','1'].includes(process.env.BRAND_RAIL_BUILD_ONLY));
const out=process.env.BRAND_RAIL_OUT||'artifacts/catalog-brand-rail';fs.mkdirSync(out,{recursive:true});
const files=['apps/web/components/catalog/BrandLogoRail.tsx','apps/web/components/catalog/CatalogFilters.tsx',
 'apps/web/components/catalog/CatalogBrandSelectionContext.tsx','apps/web/components/catalog/CatalogSelectionContext.tsx',
 'apps/web/lib/catalog/brand-navigation.ts','apps/web/lib/catalog/brand-rail-scroll.ts',
 'tests/browser/catalog-brand-rail-fixture.tsx','tests/browser/catalog-brand-rail.mjs'];
const digest=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const report={version:1,kind:'catalog-brand-rail-browser-v1',mode:'offline-fixture',passed:false,
 buildOnly:process.env.BRAND_RAIL_BUILD_ONLY==='1',sourceSha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 sourceHashes:Object.fromEntries(files.map(file=>[file,digest(file)])),cases:[],pageErrors:[],externalRequests:[],
 limitations:['Synthetic delayed router and local fixture data; not Next/RSC or supplier acceptance.',
  'Chromium input emulation is not a physical phone or physical trackpad observation.']};
const save=()=>fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2)+'\n');save();
const next={name:'rail-navigation-fixture',setup(b){
 b.onResolve({filter:/^next\/(navigation|link)$/},args=>({path:args.path,namespace:'rail-next'}));
 b.onLoad({filter:/.*/,namespace:'rail-next'},args=>({loader:'jsx',resolveDir:process.cwd(),contents:args.path==='next/link'?`
  import React from 'react';import {useRouter} from 'next/navigation';
  export default function Link({children,onClick,prefetch,...props}){const router=useRouter();return <a {...props} onClick={event=>{
   onClick?.(event);if(!event.defaultPrevented&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.altKey&&!event.shiftKey){
    event.preventDefault();router.push(props.href,{scroll:false});}
  }}>{children}</a>;}
 `:`
  const stats=window.__railStats={navigations:[],prefetches:[],refreshes:0};let serial=0;
  const navigate=(kind,url,options)=>{const token=++serial;stats.navigations.push({kind,url,options});setTimeout(()=>{
   if(token!==serial)return;history[kind==='replace'?'replaceState':'pushState']({},'',url);window.dispatchEvent(new Event('fixture:commit'));
  },400);};
  const router={push:(url,options)=>navigate('push',url,options),replace:(url,options)=>navigate('replace',url,options),
   prefetch:url=>stats.prefetches.push(url),refresh:()=>{stats.refreshes++;}};
  export const useRouter=()=>router;export const usePathname=()=>location.pathname;export const useSearchParams=()=>new URLSearchParams(location.search);
 `}));
}};
await build({entryPoints:['tests/browser/catalog-brand-rail-fixture.tsx'],bundle:true,format:'iife',platform:'browser',jsx:'automatic',
 outfile:path.join(out,'fixture.js'),tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"'},plugins:[next]});
const layouts=['apps/web/app/layout.tsx','apps/web/app/(public)/layout.tsx'].map(file=>({file,text:fs.readFileSync(file,'utf8')}));
const imports=layouts.flatMap(({file,text})=>[...text.matchAll(/import\s+["'](\.[^"']+\.css)["']/g)].map(match=>path.resolve(path.dirname(file),match[1])));
const inline=layouts.flatMap(({text})=>[...text.matchAll(/const (?:publicUiCorrections|publicPageFixes) = `([\s\S]*?)`;/g)].map(match=>match[1])).join('\n');
const css=await postcss([tailwindcss({content:['apps/web/components/{home,dealers,layout,ui,catalog}/**/*.{ts,tsx}','tests/browser/catalog-brand-rail-fixture.tsx']}),autoprefixer])
 .process(imports.map(file=>fs.readFileSync(file,'utf8')).join('\n')+'\n'+inline,{from:'apps/web/app/globals.css'});
fs.writeFileSync(path.join(out,'app.css'),css.css);
if(report.buildOnly){save();console.log('Brand rail fixture bundled; Chromium input journeys were not run.');process.exit(0);}

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');let browser,server;
const deadline=setTimeout(()=>{report.deadlineExceeded=true;save();void browser?.close();server?.close();},240000);
const variants=[['all','/cars',''],...['china','japan','korea','uae','europe','georgia'].map(market=>[market,'/cars/'+market,market]),['green','/cars/green','japan']];
const locationParams=href=>{
 const url=new URL(href),params=new URLSearchParams(url.search),parts=url.pathname.split('/');
 if(parts[1]==='cars'&&['china','japan','korea','uae','europe','georgia'].includes(parts[2]))
  for(const [index,key] of ['market','make','model'].entries())if(parts[index+2])params.set(key,decodeURIComponent(parts[index+2]));
 if(url.pathname==='/cars/green'){params.set('market','japan');params.set('stock','green');}
 return params;
};
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
 server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://fixture');if(req.method!=='GET'){res.writeHead(405);res.end();return;}
  if(['/fixture.js','/fixture.css','/app.css'].includes(url.pathname)){
   const file=path.join(out,url.pathname.slice(1));res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'text/css');res.end(fs.readFileSync(file));return;
  }
  if(url.pathname.startsWith('/brand-logos/')){res.setHeader('Content-Type','image/svg+xml');res.end('<svg xmlns="http://www.w3.org/2000/svg" width="76" height="40"><rect width="76" height="40" fill="gray"/></svg>');return;}
  if(url.pathname.startsWith('/api/')||url.pathname.includes('model-directory')||url.pathname.endsWith('.json')){
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify({version:1,brands:[],models:[],counts:{Toyota:24,BMW:24},modelCounts:{Toyota:2,BMW:2}}));return;
  }
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html lang="ru" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const touch=async(page,element,dx,dy)=>{
  const box=await element.boundingBox(),x=box.x+Math.min(box.width-25,220),y=box.y+box.height/2,cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=6;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/6,y:y+dy*i/6}]});await page.waitForTimeout(16);}
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
 };
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:true,serviceWorkers:'block'});
  await context.route('**/*',route=>{if(new URL(route.request().url()).origin!==origin){report.externalRequests.push(route.request().url());return route.abort();}return route.continue();});
  const page=await context.newPage();page.setDefaultTimeout(12000);page.setDefaultNavigationTimeout(15000);
  page.on('pageerror',error=>report.pageErrors.push(error.message));
  const baseQuery='city='+encodeURIComponent('Новокузнецк')+'&selection=1&fuel=petrol&yearFrom=2020&model=Old&chassis=OLD&utm_source=rail';
  await page.goto(origin+'/cars?'+baseQuery);const rail=page.locator('section.ac-brand-rail > div').first();await rail.waitFor({state:'visible'});
  await rail.hover();await page.mouse.wheel(180,0);await page.waitForFunction(()=>document.querySelector('section.ac-brand-rail > div').scrollLeft>=170);
  let before=await rail.evaluate(el=>el.scrollLeft);
  for(let i=0;i<6;i++)await page.mouse.wheel(20,0);
  await page.waitForFunction(start=>document.querySelector('section.ac-brand-rail > div').scrollLeft>=start+110,before);
  assert((await rail.evaluate(el=>el.scrollLeft))>=before+110,'trackpad bursts retain input distance');
  before=await rail.evaluate(el=>el.scrollLeft);await page.keyboard.down('Shift');await page.mouse.wheel(0,100);await page.keyboard.up('Shift');
  await page.waitForFunction(previous=>document.querySelector('section.ac-brand-rail > div').scrollLeft>=previous+90,before);
  const pageY=await page.evaluate(()=>scrollY),horizontal=await rail.evaluate(el=>el.scrollLeft);await page.mouse.wheel(0,160);
  await page.waitForFunction(previous=>scrollY>previous+60,pageY);assert.equal(await rail.evaluate(el=>el.scrollLeft),horizontal);
  await rail.scrollIntoViewIfNeeded();await rail.evaluate(el=>el.scrollTo({left:0,behavior:'instant'}));
  await touch(page,rail,-150,0);await page.waitForFunction(()=>document.querySelector('section.ac-brand-rail > div').scrollLeft>60);
  await rail.scrollIntoViewIfNeeded();const touchY=await page.evaluate(()=>scrollY);await touch(page,rail,0,-150);
  await page.waitForFunction(previous=>scrollY>previous+40,touchY);
  // A touch fling continues after touchEnd. Start the independent mouse
  // gesture on the same controls in a fresh document, at a verified hit point.
  await page.goto(origin+'/cars?'+baseQuery);await rail.waitFor({state:'visible'});
  await rail.scrollIntoViewIfNeeded();await rail.evaluate(el=>el.scrollTo({left:0,behavior:'instant'}));
  await page.waitForFunction(()=>{
   const el=document.querySelector('section.ac-brand-rail > div'),b=el.getBoundingClientRect();
   return el.scrollLeft===0&&[70,220].every(x=>el.contains(document.elementFromPoint(b.x+x,b.y+b.height/2)));
  });
  const box=await rail.boundingBox();await page.mouse.move(box.x+220,box.y+box.height/2);await page.mouse.down();
  await page.mouse.move(box.x+70,box.y+box.height/2,{steps:8});await page.mouse.up();
  assert((await rail.evaluate(el=>el.scrollLeft))>100);assert.equal(await page.evaluate(()=>window.__railStats.navigations.length),0,'drag never selects a brand');
  const edge=await rail.evaluate(el=>{el.scrollTo({left:el.scrollWidth,behavior:'instant'});const before=el.scrollLeft;
   const event=new WheelEvent('wheel',{deltaX:100,shiftKey:true,bubbles:true,cancelable:true});el.dispatchEvent(event);return {before,after:el.scrollLeft,prevented:event.defaultPrevented};});
  assert.equal(edge.before,edge.after);assert.equal(edge.prevented,false);
  report.cases.push({width,kind:'input',horizontalWheel:true,trackpadBurst:true,shiftWheel:true,verticalPageWheel:true,nativeTouchBothAxes:true,mouseDragNoClick:true,edgeRelease:true});save();
  for(const [name,pathname,market] of variants){
   const query=baseQuery+(name==='green'?'&stock=green':'')+(name==='georgia'?'&preparedCut=gen_georgia_123_1':'');
   await page.goto(origin+pathname+'?'+query);const brand=name=>page.locator('section.ac-brand-rail').getByRole('link',{name:'Логотип '+name+' '+name,exact:true});
   await brand('Toyota').waitFor({state:'visible'});
   await page.evaluate(()=>scrollTo({top:120,behavior:'instant'}));
   const scrollBefore=await page.evaluate(()=>scrollY);
   await brand('Toyota').click({force:true});
   await page.waitForFunction(()=>document.querySelector('.ac-catalog-filter-panel input[name="make"]')?.value==='Toyota');
   await brand('BMW').click({force:true});
   await page.waitForFunction(()=>document.querySelector('.ac-catalog-filter-panel input[name="make"]')?.value.split(',').length===2);
   assert.equal(await page.locator('[data-catalog-filter-pending="true"]').count(),1);
   assert.equal(await page.locator('.ac-route-loader').getAttribute('aria-hidden'),'true');
   await page.waitForFunction(()=>new URLSearchParams(location.search).get('make')?.split(',').length===2);
   const stats=await page.evaluate(()=>window.__railStats);assert.equal(stats.navigations.length,1);assert.equal(stats.navigations[0].kind,'push');
   assert.deepEqual(stats.navigations[0].options,{scroll:false});assert.deepEqual(stats.prefetches,[]);
   const selected=locationParams(page.url());assert.deepEqual(selected.get('make').split(',').sort(),['BMW','Toyota']);
   assert.equal(selected.get('city'),'Новокузнецк');assert.equal(selected.get('market')||'',market);
   assert.equal(selected.get('fuel'),'petrol');assert.equal(selected.get('yearFrom'),'2020');assert.equal(selected.get('utm_source'),'rail');
   for(const key of ['model','chassis','page','after'])assert.equal(selected.has(key),false);
   await page.waitForFunction(()=>document.querySelector('[data-catalog-filter-pending="false"]'));
   assert(Math.abs((await page.evaluate(()=>scrollY))-scrollBefore)<3,'brand apply preserves page position');
   await page.goBack();await brand('Toyota').waitFor({state:'visible'});
   assert.equal(new URL(page.url()).pathname,pathname);assert.equal(new URL(page.url()).searchParams.get('model'),'Old');
   await brand('Toyota').focus();await page.keyboard.press('Enter');
   await page.waitForFunction(()=>new URLSearchParams(document.querySelector('[data-result-query]').getAttribute('data-result-query')).get('make')==='Toyota');
   assert.equal(await page.evaluate(()=>window.__railStats.navigations.length),2,'keyboard selection has one navigation');
   assert.equal(locationParams(page.url()).get('city'),'Новокузнецк');
   assert.equal(locationParams(page.url()).get('market')||'',market);
   report.cases.push({width,market:name,sharedDraft:true,rapidChoicesOneNavigation:true,modelReset:true,contextPreserved:true,back:true,keyboard:true,scroll:true,noPrefetch:true});save();
  }
  // The mobile portal and hidden desktop form share this same mounted draft.
  // A change through either form must agree with the rail and apply only once.
  await page.goto(origin+'/cars/europe?'+baseQuery);
  const mobile=width<1024,panel=page.locator(mobile?'.ac-mobile-filter-sheet':'.ac-catalog-filter-panel');
  if(mobile)await page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();
  await panel.getByRole('button',{name:'Выбрать марки автомобилей',exact:true}).click();
  await panel.locator('[data-facet-value="Toyota"]').click();
  await page.waitForFunction(()=>new URLSearchParams(document.querySelector('[data-result-query]').getAttribute('data-result-query')).get('make')==='Toyota');
  assert.equal(await page.evaluate(()=>window.__railStats.navigations.length),1);
  const makeValues=await page.locator('input[name="make"]').evaluateAll(inputs=>inputs.map(input=>input.value));
  assert.equal(makeValues.length,mobile?2:1);assert(makeValues.every(value=>value==='Toyota'));
  const fromSidebar=locationParams(page.url());assert.equal(fromSidebar.get('market'),'europe');assert.equal(fromSidebar.get('city'),'Новокузнецк');
  assert.equal(fromSidebar.get('fuel'),'petrol');assert.equal(fromSidebar.has('model'),false);assert.equal(fromSidebar.has('chassis'),false);
  if(mobile){await panel.getByRole('button',{name:'Свернуть фильтры',exact:true}).click();await panel.waitFor({state:'hidden'});}
  await page.goBack();const railToyota=page.locator('section.ac-brand-rail').getByRole('link',{name:'Логотип Toyota Toyota',exact:true});
  await railToyota.waitFor({state:'visible'});await railToyota.click();
  await page.waitForFunction(()=>new URLSearchParams(document.querySelector('[data-result-query]').getAttribute('data-result-query')).get('make')==='Toyota');
  assert.deepEqual([...locationParams(page.url())].sort(),[...fromSidebar].sort(),'sidebar and rail apply identical full parameters');
  assert.equal(await page.evaluate(()=>window.__railStats.navigations.length),2);assert.deepEqual(await page.evaluate(()=>window.__railStats.prefetches),[]);
  report.cases.push({width,kind:'sidebar-parity',sameQuery:true,singleOwner:true,mobileAndDesktopViews:mobile,oneNavigationEach:true});save();
  await context.close();
 }
 assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.externalRequests,[]);report.passed=true;
}catch(error){
 console.error('Last completed case',report.cases.at(-1),'page errors',report.pageErrors);
 for(const ctx of browser?.contexts()??[])for(const p of ctx.pages())console.error('Local fixture state',await p.evaluate(()=>({
  path:location.pathname,query:location.search,scrollY,rail:document.querySelector('section.ac-brand-rail > div')?.scrollLeft,
  fields:[...document.querySelectorAll('input[name="make"]')].map(el=>el.value),
  pending:document.querySelector('[data-catalog-filter-pending]')?.dataset.catalogFilterPending,
  results:document.querySelector('[data-result-query]')?.dataset.resultQuery,stats:window.__railStats
 })).catch(()=>null));
 report.failure=String(error);throw error;}
finally{clearTimeout(deadline);await browser?.close();await new Promise(resolve=>server?server.close(resolve):resolve());save();}
console.log('CATALOG_BRAND_RAIL_BROWSER_PASS',report.cases.length);
