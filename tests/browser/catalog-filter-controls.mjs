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

assert.equal(Boolean(process.env.LIVE_ORIGIN),false,'catalog filter controls are an offline-only fixture');
assert.equal(process.argv.length,2,'no fixture command-line switches');
assert.ok([undefined,'','1'].includes(process.env.FILTER_CONTROLS_BUILD_ONLY),'unknown build-only value');
const out=process.env.FILTER_CONTROLS_OUT||'artifacts/catalog-filter-controls';
fs.mkdirSync(out,{recursive:true});
const files=['apps/web/components/catalog/CatalogFilters.tsx','apps/web/components/catalog/VehicleModelSearch.tsx','apps/web/components/catalog/CatalogFilterUiEnhancer.tsx','apps/web/components/catalog/catalog-sidebar.css','tests/browser/catalog-filter-controls-fixture.tsx','tests/browser/catalog-filter-controls.mjs','tests/browser/model-suggestions.mjs','tests/browser/model-search-controls.mjs'];
const checks=['market-before-make','power-below-engine','picker-geometry','model-options-scroll-and-apply-visible','collapse-discards-typed-query','collapse-reopens-with-accepted-models','apply-commits-typed-selection','checkbox-selection-remains-immediate','power-filter-preserves-other-values','panel-values-results-and-context','explicit-close-and-scroll'];
const digest=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const report={schemaVersion:1,kind:'catalog-filter-controls-v1',mode:'offline-fixture',sourceSha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sourceHashes:Object.fromEntries(files.map(file=>[file,digest(file)])),buildOnly:process.env.FILTER_CONTROLS_BUILD_ONLY==='1',passed:false,cases:[],pageErrors:[],externalRequests:[],limitations:['Synthetic navigation and saved fixture data; not Next/RSC or supplier evidence.','Chromium viewports; no physical phone or software keyboard claim.','The collapse action discards unsubmitted typed text; checkbox selections already applied remain selected.']};
const save=()=>fs.writeFileSync(`${out}/results.json`,JSON.stringify(report,null,2)+'\n');
save();
const next={name:'isolated-next-navigation',setup(b){
 b.onResolve({filter:/^next\/(navigation|link)$/},args=>({path:args.path,namespace:'next-fixture'}));
 b.onLoad({filter:/.*/,namespace:'next-fixture'},args=>({loader:'js',resolveDir:process.cwd(),contents:args.path.endsWith('navigation')?`
  const navigate=url=>{history.pushState({},'',url);window.fixtureNavigationCount=(window.fixtureNavigationCount||0)+1;window.dispatchEvent(new Event('fixture:commit'));};
  const router={push:navigate,replace:navigate,prefetch:()=>{}};
  export const useRouter=()=>router;export const usePathname=()=>location.pathname;export const useSearchParams=()=>new URLSearchParams(location.search);
 `:`import React from 'react';export default function Link({children,...props}){delete props.prefetch;return React.createElement('a',props,children);}`}));
}};
await build({entryPoints:['tests/browser/catalog-filter-controls-fixture.tsx'],bundle:true,format:'iife',platform:'browser',jsx:'automatic',outfile:`${out}/fixture.js`,tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"'},plugins:[next]});
const layouts=['apps/web/app/layout.tsx','apps/web/app/(public)/layout.tsx'].map(file=>({file,text:fs.readFileSync(file,'utf8')}));
const imports=layouts.flatMap(({file,text})=>[...text.matchAll(/import\s+["'](\.[^"']+\.css)["']/g)].map(match=>path.resolve(path.dirname(file),match[1])));
const inline=layouts.flatMap(({text})=>[...text.matchAll(/const (?:publicUiCorrections|publicPageFixes) = `([\s\S]*?)`;/g)].map(match=>match[1])).join('\n');
const css=await postcss([tailwindcss({content:['apps/web/components/home/**/*.tsx','apps/web/components/dealers/**/*.tsx','apps/web/components/ui/**/*.tsx','apps/web/components/catalog/**/*.{ts,tsx}','tests/browser/catalog-filter-controls-fixture.tsx']}),autoprefixer]).process(imports.map(file=>fs.readFileSync(file,'utf8')).join('\n')+'\n'+inline,{from:'apps/web/app/globals.css'});
fs.writeFileSync(`${out}/app.css`,css.css);
if(report.buildOnly){console.log('Offline controls fixture bundled; browser journey not run.');process.exit(0);}

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const modelData={version:1,brands:[],models:Array.from({length:120},(_,index)=>['BMW',`X${index+1}`,[],1])};
// Public navigation uses the application's canonical path; dealer navigation
// keeps the same dealer route and query. Read both without inventing a redirect.
function locationParams(href){const url=new URL(href),query=new URLSearchParams(url.search),parts=url.pathname.split('/');if(parts[1]==='cars')for(const [index,key] of ['market','make','model'].entries())if(parts[index+2])query.set(key,decodeURIComponent(parts[index+2]));return query;}
let browser,server;
const deadline=setTimeout(()=>{report.deadlineExceeded=true;save();void browser?.close();server?.close();},240_000);
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
 server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://fixture').pathname;
  if(req.method!=='GET'){res.writeHead(405);res.end();return;}
  if(['/fixture.js','/fixture.css','/app.css'].includes(pathname)){
   const file=path.join(out,pathname.slice(1));
   if(!fs.existsSync(file)){res.writeHead(404);res.end();return;}
   res.setHeader('Content-Type',pathname.endsWith('.js')?'text/javascript':'text/css');res.end(fs.readFileSync(file));return;
  }
  if(!['/cars','/dealers/fixture'].includes(pathname)){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html lang="ru" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin=`http://127.0.0.1:${server.address().port}`;
 for(const width of [390,1440])for(const dealer of [false,true]){
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<1024,serviceWorkers:'block'});
  const errors=[],external=[],api=[];let requests=0;
  await context.route('**/*',route=>{
   const request=route.request(),url=new URL(request.url());
   if(++requests>200){errors.push('fixture_request_budget');return route.abort();}
   if(url.origin!==origin||request.method()!=='GET'){external.push(`${request.method()} ${url.origin}${url.pathname}`);return route.abort();}
   if(url.pathname.startsWith('/api/')){
    api.push(url.pathname);
    if(url.pathname==='/api/catalog/source-models'||url.pathname==='/api/catalog/models')return route.fulfill({json:modelData});
    if(url.pathname==='/api/catalog/brand-counts')return route.fulfill({json:{counts:{BMW:120,Toyota:10,Honda:10},modelCounts:{BMW:120,Toyota:1,Honda:1}}});
    return route.fulfill({json:{items:[],total:0}});
   }
   if(/^\/model-directory\.[a-f0-9]+\.json$/.test(url.pathname))return route.fulfill({json:modelData});
   if(/\.(svg|png|jpg|webp|woff2?)$/.test(url.pathname))return route.fulfill({body:'',contentType:'image/svg+xml'});
   return route.continue();
  });
  const page=await context.newPage();page.setDefaultTimeout(12_000);page.setDefaultNavigationTimeout(15_000);
  page.on('pageerror',error=>errors.push(String(error)));
  const mobile=width<1024,label=`${width}-${dealer?'dealer':'public'}`;
  const item={width,height:900,dealer,passed:false,checks:[],screenshot:`${label}.png`,screenshotPhase:'model-picker',facts:{}};report.cases.push(item);save();
  const panel=page.locator(mobile?'.ac-mobile-filter-sheet':'.ac-catalog-filter-panel');
  const modelRoot=panel.locator('input[name="model"]').locator('..');
  const picker=mobile?page.getByRole('dialog',{name:'Выбор моделей',exact:true}):modelRoot.locator(':scope > .ac-filter-dropdown');
  const modelInput=panel.getByRole('searchbox',{name:'Модель автомобиля',exact:true});
  const search=()=>mobile?picker.getByRole('searchbox',{name:'Поиск модели',exact:true}):modelInput;
  const close=()=>picker.getByRole('button',{name:'Закрыть список моделей',exact:true});
  const apply=()=>picker.getByRole('button',{name:'Применить',exact:true});
  const openModel=async()=>{await modelInput.click();await picker.waitFor({state:'visible'});};
  const values=()=>panel.evaluate(element=>Object.fromEntries(['market','make','model','engineTo','powerTo'].map(name=>{const input=element.querySelector(`input[name="${name}"]`);return [name,input?.type==='checkbox'?(input.checked?input.value:''):input?.value??null];})));
  const navCount=()=>page.evaluate(()=>window.fixtureNavigationCount||0);
  const waitResult=async expected=>{
   await page.waitForFunction(({selector,expected})=>{
    const form=document.querySelector(selector),result=document.querySelector('[data-result-query]');if(!form||!result||form.getAttribute('aria-busy')==='true')return false;
    const query=new URLSearchParams(location.search),rendered=new URLSearchParams(result.getAttribute('data-result-query')),parts=location.pathname.split('/');
    if(parts[1]==='cars')for(const [index,key] of ['market','make','model'].entries())if(parts[index+2])query.set(key,decodeURIComponent(parts[index+2]));
    return Object.entries(expected).every(([key,value])=>query.get(key)===value&&rendered.get(key)===value&&(key==='city'||form.querySelector(`input[name="${key}"]`)?.value===value));
   },{selector:mobile?'.ac-mobile-filter-sheet':'.ac-catalog-filter-panel',expected});
  };
  const caseDeadline=setTimeout(()=>{errors.push('fixture_case_deadline');void context.close();},55_000);
  try{
   const query=new URLSearchParams({market:'japan',make:'BMW',model:'X3',engineTo:'1498',city:'Новокузнецк'});
   await page.goto(`${origin}${dealer?'/dealers/fixture':'/cars'}?${query}`,{waitUntil:'load'});
   await page.waitForFunction(()=>{const button=document.querySelector('button[aria-label="Открыть фильтры"]');return button&&!button.disabled;});
   await page.evaluate(()=>window.scrollTo({top:900,behavior:'instant'}));await page.waitForFunction(()=>Math.abs(scrollY-900)<3);
   item.facts.scroll={before:await page.evaluate(()=>scrollY)};
   if(mobile)await page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();
   await panel.waitFor({state:'visible'});
   await page.waitForFunction(selector=>[...document.querySelectorAll(`${selector} .ac-range-input-box`)].every(box=>box.querySelector('.ac-range-value-toggle')) ,mobile?'.ac-mobile-filter-sheet':'.ac-catalog-filter-panel');
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
   item.facts.layout=await panel.evaluate(element=>{
    const market=element.querySelector('input[name="market"]').parentElement,make=element.querySelector('input[name="make"]').parentElement,model=element.querySelector('input[name="model"]').parentElement;
    const engine=element.querySelector('input[name="engineTo"]').closest('.ac-range-card'),power=element.querySelector('input[name="powerTo"]').closest('.ac-power-limit');
    const m=market.getBoundingClientRect(),b=make.getBoundingClientRect(),n=model.getBoundingClientRect(),e=engine.getBoundingClientRect(),p=power.getBoundingClientRect();
    return {marketBeforeMake:Boolean(market.compareDocumentPosition(make)&Node.DOCUMENT_POSITION_FOLLOWING),makeBeforeModel:Boolean(make.compareDocumentPosition(model)&Node.DOCUMENT_POSITION_FOLLOWING),marketBottom:m.bottom,makeTop:b.top,makeBottom:b.bottom,modelTop:n.top,primaryColumnCount:getComputedStyle(market.parentElement).gridTemplateColumns.split(' ').length,powerAfterEngine:Boolean(engine.nextElementSibling?.contains(power)),engineBottom:e.bottom,powerTop:p.top,sameEngineColumn:Math.abs(e.x-p.x)<2&&Math.abs(e.width-p.width)<2};
   });
   const layout=item.facts.layout;
   assert.equal(layout.marketBeforeMake,true);assert.equal(layout.makeBeforeModel,true);assert.equal(layout.primaryColumnCount,1);assert.ok(layout.marketBottom<=layout.makeTop&&layout.makeBottom<=layout.modelTop);item.checks.push(checks[0]);
   assert.equal(layout.powerAfterEngine,true);assert.equal(layout.sameEngineColumn,true);assert.ok(layout.powerTop>=layout.engineBottom&&layout.powerTop-layout.engineBottom<=16);item.checks.push(checks[1]);
   // The brand menu is the existing reference for available desktop height.
   if(!mobile){
    const brand=panel.locator('input[name="make"]').locator('..');await brand.locator(':scope > button').click();
    await page.waitForFunction(()=>{const menu=document.querySelector('.ac-catalog-sidebar .ac-filter-dropdown');return menu&&menu.style.maxHeight;});
    item.facts.brand=await brand.locator('.ac-filter-dropdown').evaluate(menu=>{const anchor=menu.parentElement.getBoundingClientRect(),side=menu.closest('.ac-catalog-sidebar').getBoundingClientRect(),form=menu.closest('.ac-catalog-filter-panel').getBoundingClientRect();return {maxHeight:parseFloat(getComputedStyle(menu).maxHeight),availableBelow:Math.max(0,Math.min(side.bottom,innerHeight,form.bottom)-anchor.bottom-8),up:menu.classList.contains('is-up')};});
    assert.equal(item.facts.brand.up,false);assert.ok(Math.abs(item.facts.brand.maxHeight-item.facts.brand.availableBelow)<2);await brand.locator(':scope > button').click();
   }
   await openModel();await search().fill('');await picker.locator('[data-model-value="X7"]').waitFor({state:'visible'});
   if(!mobile)await page.waitForFunction(()=>{const menu=document.querySelector('.ac-catalog-sidebar .ac-filter-dropdown');return menu&&menu.style.maxHeight;});
   assert.equal((await close().textContent()).trim(),'');assert.equal(await close().locator('svg').count(),1);assert.equal(await apply().count(),1);
   item.facts.picker=await picker.evaluate(menu=>{
    const rect=menu.getBoundingClientRect(),options=menu.querySelector('.ac-model-options'),list=options.getBoundingClientRect(),button=[...menu.querySelectorAll('button')].find(node=>node.textContent.trim()==='Применить'),footer=button.getBoundingClientRect();
    const side=menu.closest('.ac-catalog-sidebar'),anchor=menu.parentElement.getBoundingClientRect(),form=menu.closest('.ac-catalog-filter-panel');
    return {top:rect.top,bottom:rect.bottom,height:rect.height,viewportHeight:innerHeight,maxHeight:parseFloat(getComputedStyle(menu).maxHeight)||null,availableBelow:side?Math.max(0,Math.min(side.getBoundingClientRect().bottom,innerHeight,form.getBoundingClientRect().bottom)-anchor.bottom-8):null,up:menu.classList.contains('is-up'),optionsMaxHeight:getComputedStyle(options).maxHeight,optionsClientHeight:options.clientHeight,optionsScrollHeight:options.scrollHeight,optionsTop:list.top,optionsBottom:list.bottom,applyTop:footer.top,applyBottom:footer.bottom,applyVisible:footer.top>=rect.top&&footer.bottom<=rect.bottom+1&&footer.bottom<=innerHeight+1};
   });
   const geometry=item.facts.picker;
   assert.ok(geometry.top>=0&&geometry.bottom<=900+1);assert.equal(geometry.applyVisible,true);
   if(!mobile){assert.equal(geometry.up,false);assert.ok(geometry.availableBelow>400,'fixture exposes the former desktop cap');assert.ok(Math.abs(geometry.maxHeight-geometry.availableBelow)<2);assert.ok(Math.abs(geometry.height-geometry.availableBelow)<3);assert.equal(geometry.optionsMaxHeight,'none');}
   item.checks.push(checks[2]);
   assert.ok(geometry.optionsScrollHeight>geometry.optionsClientHeight+50);assert.ok(geometry.optionsClientHeight>0);
   const list=picker.locator('.ac-model-options');await list.evaluate(element=>element.scrollTop=120);
   item.facts.optionScroll={after:await list.evaluate(element=>element.scrollTop),applyVisible:await apply().isVisible()};
   assert.ok(item.facts.optionScroll.after>0);assert.equal(item.facts.optionScroll.applyVisible,true);await list.evaluate(element=>element.scrollTop=0);item.checks.push(checks[3]);
   await page.screenshot({path:`${out}/${item.screenshot}`,fullPage:false});
   const beforeCancel={model:(await values()).model,navigations:await navCount(),url:page.url(),result:await page.locator('[data-result-query]').getAttribute('data-result-query')};
   await search().fill('X5');await close().click();await picker.waitFor({state:'hidden'});
   // Observe beyond the component's 180ms apply debounce. This is an offline
   // rejection probe for stale blur application, not a production speed gate.
   await page.waitForTimeout(300);
   const afterCancel=await values();
   item.facts.cancel={beforeModel:beforeCancel.model,afterModel:afterCancel.model,navigationsBefore:beforeCancel.navigations,navigationsAfter:await navCount(),urlUnchanged:page.url()===beforeCancel.url,resultUnchanged:(await page.locator('[data-result-query]').getAttribute('data-result-query'))===beforeCancel.result,pickerClosed:!(await picker.isVisible()),inputBlurred:await modelInput.evaluate(input=>document.activeElement!==input),typedDraftApplied:afterCancel.model.split('|').includes('X5')};
   assert.equal(item.facts.cancel.afterModel,'X3');assert.equal(item.facts.cancel.navigationsAfter,beforeCancel.navigations);assert.equal(item.facts.cancel.urlUnchanged,true);assert.equal(item.facts.cancel.resultUnchanged,true);assert.equal(item.facts.cancel.inputBlurred,true);assert.equal(item.facts.cancel.typedDraftApplied,false);item.checks.push(checks[4]);
   await openModel();const reopenedQuery=await search().inputValue();
   item.facts.reopened={model:(await values()).model,query:reopenedQuery,acceptedSelected:await picker.locator('[data-model-value="X3"]').getAttribute('aria-pressed'),draftAbsent:!reopenedQuery.includes('X5')};
   assert.equal(item.facts.reopened.model,'X3');assert.equal(item.facts.reopened.acceptedSelected,'true');assert.equal(item.facts.reopened.draftAbsent,true);item.checks.push(checks[5]);
   await search().fill('X5');await apply().click();await picker.waitFor({state:'hidden'});
   const appliedModel=mobile?'X3|X5':'X5';await waitResult({model:appliedModel,make:'BMW',market:'japan',engineTo:'1498',city:'Новокузнецк'});
   item.facts.applied={typed:'X5',expectedModel:appliedModel,model:(await values()).model,urlModel:locationParams(page.url()).get('model'),panelVisible:await panel.isVisible()};
   assert.equal(item.facts.applied.model,appliedModel);assert.equal(item.facts.applied.panelVisible,true);item.checks.push(checks[6]);
   await openModel();await search().fill('');const option=picker.locator('[data-model-value="X7"]');await option.click();
   const selectedModel=`${appliedModel}|X7`;await waitResult({model:selectedModel,make:'BMW',market:'japan',engineTo:'1498',city:'Новокузнецк'});
   item.facts.immediateSelection={modelBeforeCollapse:(await values()).model,urlModelBeforeCollapse:locationParams(page.url()).get('model'),pickerStillOpen:await picker.isVisible(),selectedPressed:await option.getAttribute('aria-pressed')};
   assert.equal(item.facts.immediateSelection.pickerStillOpen,true);assert.equal(item.facts.immediateSelection.selectedPressed,'true');await close().click();await picker.waitFor({state:'hidden'});await page.waitForTimeout(300);
   item.facts.immediateSelection.modelAfterCollapse=(await values()).model;assert.equal(item.facts.immediateSelection.modelBeforeCollapse,selectedModel);assert.equal(item.facts.immediateSelection.modelAfterCollapse,selectedModel);item.checks.push(checks[7]);
   await panel.locator('input[name="powerTo"]').check();await waitResult({model:selectedModel,powerTo:'160',make:'BMW',market:'japan',engineTo:'1498',city:'Новокузнецк'});
   const finalValues=await values();item.facts.finalValues={...finalValues,city:new URL(page.url()).searchParams.get('city'),pathname:new URL(page.url()).pathname,dealerContext:await page.evaluate(()=>document.querySelector('[data-dealer-context]')?.getAttribute('data-dealer-context')??null),resultModel:new URLSearchParams(await page.locator('[data-result-query]').getAttribute('data-result-query')).get('model'),cardTitles:await page.locator('[data-test-title]').allTextContents(),panelVisible:await panel.isVisible()};
   assert.deepEqual(finalValues,{market:'japan',make:'BMW',model:selectedModel,engineTo:'1498',powerTo:'160'});item.checks.push(checks[8]);
   assert.equal(item.facts.finalValues.pathname,dealer?'/dealers/fixture':'/cars/japan/BMW');assert.equal(item.facts.finalValues.city,'Новокузнецк');assert.equal(item.facts.finalValues.dealerContext,dealer?'fixture':null);assert.equal(item.facts.finalValues.resultModel,selectedModel);assert.deepEqual(item.facts.finalValues.cardTitles,selectedModel.split('|').map(model=>`BMW ${model}`));assert.equal(item.facts.finalValues.panelVisible,true);item.checks.push(checks[9]);
   if(mobile){
    const before=await page.evaluate(()=>Math.max(0,-parseFloat(document.body.style.top)||0));assert.equal(before,900);
    await panel.getByRole('button',{name:'Свернуть фильтры',exact:true}).click();await panel.waitFor({state:'hidden'});await page.waitForFunction(expected=>Math.abs(scrollY-expected)<3,before);
    const after=await page.evaluate(()=>scrollY),bodyUnlocked=await page.evaluate(()=>document.body.style.position===''&&document.body.style.overflow==='');assert.equal(bodyUnlocked,true);
    await page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();await panel.waitFor({state:'visible'});assert.equal((await values()).model,selectedModel);assert.equal((await values()).powerTo,'160');
    item.facts.explicitClose={kind:'outer-mobile-sheet',closed:true,before,after,delta:Math.abs(after-before),reopenedValuesPreserved:true,bodyUnlockedAfterClose:bodyUnlocked};
    await panel.getByRole('button',{name:'Свернуть фильтры',exact:true}).click();await panel.waitFor({state:'hidden'});await page.waitForFunction(expected=>Math.abs(scrollY-expected)<3,before);
    assert.equal(await page.evaluate(()=>document.body.style.position),'');assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
   }else{
    await openModel();assert.equal((await values()).model,selectedModel);assert.equal((await values()).powerTo,'160');await close().click();await picker.waitFor({state:'hidden'});
    assert.equal(await panel.isVisible(),true);const after=await page.evaluate(()=>scrollY);assert.ok(Math.abs(after-item.facts.scroll.before)<3);
    assert.equal(await page.evaluate(()=>document.body.style.position),'');item.facts.explicitClose={kind:'model-picker-desktop',closed:true,before:item.facts.scroll.before,after,delta:Math.abs(after-item.facts.scroll.before),reopenedValuesPreserved:true,bodyUnlockedAfterClose:true};
   }
   item.checks.push(checks[10]);assert.deepEqual(item.checks,checks);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);item.apiRequestCount=api.length;item.passed=true;save();
  }catch(error){item.error=String(error);try{await page.screenshot({path:`${out}/${label}-failure.png`,fullPage:false,timeout:3000});}catch{}throw error;}
  finally{clearTimeout(caseDeadline);report.pageErrors.push(...errors);report.externalRequests.push(...external);save();await context.close();}
 }
 assert.equal(report.deadlineExceeded,undefined);report.passed=true;save();console.log(JSON.stringify({passed:true,kind:report.kind,mode:report.mode,cases:report.cases.length}));
}finally{clearTimeout(deadline);save();if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
