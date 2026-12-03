import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

assert.equal(Boolean(process.env.LIVE_ORIGIN),false,'this journey is offline-only');
const out=process.env.FILTER_PERSISTENCE_OUT||'artifacts/catalog-filter-persistence';
fs.mkdirSync(out,{recursive:true});
const baseline=process.env.FILTER_PERSISTENCE_BASELINE_SOURCE;
const next={name:'isolated-next-navigation',setup(b){
 b.onResolve({filter:/^next\/(navigation|link)$/},args=>({path:args.path,namespace:'next-fixture'}));
 b.onLoad({filter:/.*/,namespace:'next-fixture'},args=>({loader:'js',resolveDir:process.cwd(),contents:args.path.endsWith('navigation')?`
  const navigate=url=>{window.fixturePending=true;const commit=()=>{history.pushState({},'',url);window.fixturePending=false;window.dispatchEvent(new Event('fixture:commit'));};setTimeout(commit,window.fixtureDelay||0);};
  const router={push:navigate,replace:navigate,prefetch:()=>{}};
  export const useRouter=()=>router;export const usePathname=()=>location.pathname;export const useSearchParams=()=>new URLSearchParams(location.search);
 `:`import React from 'react';export default function Link({children,...props}){delete props.prefetch;return React.createElement('a',props,children);}`}));
 if(baseline)b.onLoad({filter:/[/\\]CatalogFilters\.tsx$/},()=>({loader:'tsx',contents:fs.readFileSync(baseline,'utf8'),resolveDir:path.resolve('apps/web/components/catalog')}));
}};
await build({entryPoints:['tests/browser/catalog-filter-persistence-fixture.tsx'],bundle:true,format:'iife',platform:'browser',jsx:'automatic',outfile:`${out}/fixture.js`,tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"'},plugins:[next]});
const sources=['apps/web/app/layout.tsx','apps/web/app/(public)/layout.tsx'].map(file=>({file,text:fs.readFileSync(file,'utf8')}));
const imports=sources.flatMap(({file,text})=>[...text.matchAll(/import\s+["'](\.[^"']+\.css)["']/g)].map(m=>path.resolve(path.dirname(file),m[1])));
const inline=sources.flatMap(({text})=>[...text.matchAll(/const (?:publicUiCorrections|publicPageFixes) = `([\s\S]*?)`;/g)].map(m=>m[1])).join('\n');
const css=await postcss([tailwindcss({content:['apps/web/components/home/**/*.tsx','apps/web/components/dealers/**/*.tsx','apps/web/components/ui/**/*.tsx','apps/web/components/catalog/**/*.{ts,tsx}','tests/browser/catalog-filter-persistence-fixture.tsx']}),autoprefixer]).process(imports.map(p=>fs.readFileSync(p,'utf8')).join('\n')+'\n'+inline,{from:'apps/web/app/globals.css'});
fs.writeFileSync(`${out}/app.css`,css.css);
const files=['apps/web/app/(public)/layout.tsx','apps/web/components/catalog/CatalogFilterDisclosure.tsx','apps/web/components/catalog/CatalogFilters.tsx','apps/web/components/layout/OverlayBackHistory.tsx','tests/browser/catalog-filter-persistence-fixture.tsx','tests/browser/catalog-filter-persistence.mjs'];
const digest=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const report={mode:'offline-fixture',sourceSha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sourceHashes:Object.fromEntries(files.map(file=>[file,digest(file)])),baselineCatalogFiltersSha256:baseline?digest(baseline):null,passed:false,cases:[],pageErrors:[],externalRequests:[]};
const save=()=>fs.writeFileSync(`${out}/results.json`,JSON.stringify(report,null,2)+'\n');
save();
if(process.env.FILTER_PERSISTENCE_BUILD_ONLY==='1'){console.log('Offline fixture bundled; browser journey not run.');process.exit(0);}
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
let browser,server;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
 server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://fixture');
  const asset=path.join(out,path.basename(url.pathname));
  if(['fixture.js','fixture.css','app.css'].includes(path.basename(url.pathname))&&fs.existsSync(asset)){
   res.setHeader('Content-Type',asset.endsWith('.js')?'text/javascript':'text/css');res.end(fs.readFileSync(asset));return;
  }
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end(`<!doctype html><html lang="ru" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>`);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin=`http://127.0.0.1:${server.address().port}`;
 for(const width of [390,1440])for(const dealer of [false,true]){
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<1024,serviceWorkers:'block'});
  const errors=[],external=[],api=[];
  await context.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin){external.push(url.origin+url.pathname);return route.abort();}
   if(url.pathname.startsWith('/api/')){api.push(url.pathname);return route.fulfill({json:url.pathname.includes('brand-counts')?{counts:{Toyota:10,Honda:10},modelCounts:{Toyota:1,Honda:1}}:{items:[],total:0}});}
   if(/\.(svg|png|jpg|webp|woff2?)$/.test(url.pathname))return route.fulfill({body:'',contentType:'image/svg+xml'});
   return route.continue();
  });
  const page=await context.newPage();page.on('pageerror',error=>errors.push(String(error)));
  const item={width,dealer,checks:[]};report.cases.push(item);save();
  const panel=page.locator(width===390?'.ac-mobile-filter-sheet':'.ac-catalog-filter-panel');
  const mount=()=>page.locator('[data-fixture-mount]').getAttribute('data-fixture-mount');
  const waitCommit=async previous=>{await page.waitForFunction(previous=>document.querySelector('[data-fixture-mount]')?.getAttribute('data-fixture-mount')!==previous&&Boolean(document.querySelector('[data-fixture-mount]')),previous);};
  const assertPanel=async()=>{assert.equal(await panel.isVisible(),true,'the catalog filter panel must remain open after a replaced results tree');assert.equal(await page.locator('[data-test-card]').count(),2);};
  const open=async()=>{if(width===390)await page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();await assertPanel();};
  const select=async(name,label)=>{const control=panel.locator(`input[name="${name}"]`).locator('..');await control.locator(':scope > button').click();await control.getByRole('button',{name:label,exact:true}).click();};
  try{
   await page.goto(`${origin}${dealer?'/dealers/fixture?market=china&':'/cars/china?'}city=${encodeURIComponent('Новокузнецк')}`);
   await page.waitForFunction(()=>{const button=document.querySelector('button[aria-label="Открыть фильтры"]');return button&&!button.disabled;});
   await page.evaluate(()=>window.scrollTo({top:900,behavior:'instant'}));
   await page.waitForFunction(()=>Math.abs(scrollY-900)<3);
   await open();
   let previous=await mount();await select('market','Корея');await waitCommit(previous);await assertPanel();
   assert.equal(await panel.locator('input[name="market"]').inputValue(),'china|korea');
   assert.equal(new URL(page.url()).searchParams.get('market'),'china|korea');
   item.checks.push('market-change-keeps-panel');
   previous=await mount();const fuel=panel.locator('input[name="fuel"]').locator('..');await fuel.locator(':scope > button').click();await fuel.getByRole('checkbox',{name:'Дизель',exact:true}).check();await waitCommit(previous);await assertPanel();
   assert.equal(await panel.locator('input[name="fuel"]').inputValue(),'diesel');
   assert.equal(await panel.locator('input[name="market"]').inputValue(),'china|korea');
   const query=new URL(page.url()).searchParams;assert.equal(query.get('fuel'),'diesel');assert.equal(query.get('city'),'Новокузнецк');
   const resultQuery=new URLSearchParams(await page.locator('[data-result-query]').getAttribute('data-result-query'));assert.equal(resultQuery.get('fuel'),'diesel');assert.equal(resultQuery.get('market'),'china|korea');
   item.checks.push('second-parameter-keeps-values-results-city');
   previous=await mount();await page.evaluate(()=>window.dispatchEvent(new Event('fixture:commit')));await waitCommit(previous);await assertPanel();
   item.checks.push('same-query-results-refresh-keeps-panel');
   const beforeGap=await page.evaluate(()=>{window.fixturePopCount=0;window.addEventListener('popstate',()=>window.fixturePopCount++);return {length:history.length,position:history.state?.acBackPosition};});
   previous=await mount();await page.evaluate(()=>window.dispatchEvent(new Event('fixture:gap')));await page.locator('[data-fixture-gap]').waitFor();await waitCommit(previous);await assertPanel();
   assert.deepEqual(await page.evaluate(()=>({length:history.length,position:history.state?.acBackPosition})),beforeGap,'a temporary missing filter tree must not add or rewind history');
   assert.equal(await page.evaluate(()=>window.fixturePopCount),0,'results refresh must not synthesize Back');
   item.checks.push('streamed-replacement-gap-preserves-disclosure-history');
   if(width===390){
    const expected=await page.evaluate(()=>Math.max(0,-parseFloat(document.body.style.top)||0));
    assert.equal(expected,900,'the sheet retains the original document position');
    // The real model picker is a nested dialog. Its removal must not discard
    // the logically open outer sheet while both DOM layers are being replaced.
    for(const backDuringGap of [false,true]){
     const appliedQuery=page.url();
     await panel.getByRole('searchbox',{name:'Модель автомобиля',exact:true}).click();
     const picker=page.getByRole('dialog',{name:'Выбор моделей',exact:true});await picker.waitFor();
     await page.waitForFunction(()=>document.querySelectorAll('[role="dialog"][aria-modal="true"]').length===2);
     const nested=await page.evaluate(()=>({token:history.state?.acOverlayStep,length:history.length,position:history.state?.acBackPosition,pops:window.fixturePopCount}));
     assert.ok(nested.token);previous=await mount();
     await page.evaluate(()=>window.dispatchEvent(new CustomEvent('fixture:gap',{detail:{hold:true}})));await page.locator('[data-fixture-gap]').waitFor();
     assert.equal(await panel.count(),0);assert.equal(await picker.count(),0);
     await page.waitForFunction(token=>Boolean(history.state?.acOverlayStep)&&history.state.acOverlayStep!==token,nested.token);
     assert.deepEqual(await page.evaluate(()=>({length:history.length,position:history.state?.acBackPosition,pops:window.fixturePopCount})),{length:nested.length,position:nested.position,pops:nested.pops},'nested removal retains the outer history step without synthetic Back or an extra entry');
     if(backDuringGap){await page.evaluate(()=>history.back());await page.waitForFunction(pops=>window.fixturePopCount===pops+1,nested.pops);}
     await page.evaluate(()=>window.dispatchEvent(new Event('fixture:commit')));await waitCommit(previous);
     assert.equal(page.url(),appliedQuery);assert.equal(new URL(page.url()).searchParams.get('fuel'),'diesel');
     if(backDuringGap){assert.equal(await panel.count(),0,'one Back during a nested picker replacement must keep the outer sheet closed');await page.waitForFunction(expected=>Math.abs(scrollY-expected)<3,expected);await open();}
     else{await assertPanel();assert.equal(await page.evaluate(()=>history.length),nested.length,'remount must reuse the retained outer step');}
    }
    item.checks.push('nested-model-gap-retains-outer-step-and-explicit-back');
    await panel.getByRole('button',{name:'Свернуть фильтры',exact:true}).click();await panel.waitFor({state:'hidden'});
    await page.waitForFunction(expected=>Math.abs(scrollY-expected)<3,expected);
    await open();assert.equal(await panel.locator('input[name="fuel"]').inputValue(),'diesel');
    await page.waitForFunction(()=>Boolean(history.state?.acOverlayStep));
    const applied=page.url();await page.evaluate(()=>history.back());await panel.waitFor({state:'hidden'});
    await page.waitForFunction(expected=>Math.abs(scrollY-expected)<3,expected);assert.equal(page.url(),applied,'Back closes the panel without restoring an old query');
    item.checks.push('explicit-close-reopen-back-and-scroll');
    await open();previous=await mount();await page.evaluate(()=>window.dispatchEvent(new Event('fixture:gap')));await page.locator('[data-fixture-gap]').waitFor();await page.evaluate(()=>history.back());await waitCommit(previous);
    assert.equal(await panel.count(),0,'Back during a streamed replacement must remain an explicit close');assert.equal(page.url(),applied);await page.waitForFunction(expected=>Math.abs(scrollY-expected)<3,expected);
    item.checks.push('back-during-streamed-gap-remains-closed');
    await open();await page.evaluate(()=>window.fixtureDelay=700);previous=await mount();await select('drive','Передний');await page.waitForFunction(()=>window.fixturePending===true);
    await panel.getByRole('button',{name:'Свернуть фильтры',exact:true}).click();await panel.waitFor({state:'hidden'});await waitCommit(previous);assert.equal(await panel.count(),0,'a late results response cannot undo explicit close');
    await page.evaluate(()=>window.fixtureDelay=0);await open();assert.equal(await panel.locator('input[name="drive"]').inputValue(),'fwd');
    item.checks.push('explicit-close-wins-late-response');
   }else{
    assert.equal(await panel.evaluate(element=>Boolean(element.closest('.ac-catalog-sidebar'))),true);
    assert.ok(Math.abs(await page.evaluate(()=>scrollY)-900)<3,'desktop result replacement retains document scroll');
    item.checks.push('desktop-sidebar-and-scroll-preserved');
   }
   await page.screenshot({path:`${out}/${width}-${dealer?'dealer':'public'}-open.png`,fullPage:false});
   // Leaving the catalog and entering another dealer must not inherit a sheet.
   await page.evaluate(()=>{history.pushState({},'','/request');window.dispatchEvent(new Event('fixture:commit'));});await page.locator('[data-fixture-outside]').waitFor();
   await page.evaluate(()=>{history.pushState({},'','/cars/china');window.dispatchEvent(new Event('fixture:commit'));});await page.locator('[data-fixture-mount]').waitFor();
   assert.equal(await page.locator('.ac-mobile-filter-sheet').count(),0);
   if(width===390){await open();await page.evaluate(()=>{history.pushState({},'','/dealers/another?market=china');window.dispatchEvent(new Event('fixture:commit'));});await page.waitForFunction(()=>Boolean(document.querySelector('[data-dealer-context="another"]')));assert.equal(await panel.count(),0);}
   item.checks.push('fresh-page-and-dealer-context-start-closed');
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);item.apiRequestCount=api.length;item.passed=true;save();
  }catch(error){item.error=String(error);await page.screenshot({path:`${out}/${width}-${dealer?'dealer':'public'}-failure.png`,fullPage:true});throw error;}
  finally{report.pageErrors.push(...errors);report.externalRequests.push(...external);save();await context.close();}
 }
 report.passed=true;save();console.log(JSON.stringify({passed:true,mode:report.mode,cases:report.cases.length}));
}finally{save();if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
