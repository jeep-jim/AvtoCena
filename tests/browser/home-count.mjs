import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out='artifacts/home-count';fs.mkdirSync(out,{recursive:true});
await build({entryPoints:['tests/browser/home-count-fixture.tsx'],bundle:true,splitting:true,format:'esm',platform:'browser',jsx:'automatic',outdir:out,entryNames:'fixture',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[{name:'next',setup(b){b.onResolve({filter:/^next\/(link|navigation)$/},args=>({path:args.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:args.path==='next/link'?`import React from 'react';export default function Link(props){return React.createElement('a',props)}`:`export const usePathname=()=>window.location.pathname;export const useSearchParams=()=>new URLSearchParams(window.location.search);export const useRouter=()=>({push:()=>{},replace:()=>{},prefetch:()=>{},back:()=>{}});`,loader:'jsx',resolveDir:process.cwd()}));}}]});
const publicCss=['select-controls.css','globals.css','catalog-ui.css','public-polish.css','flat-ui.css','public-regression-fixes.css'].map(f=>fs.readFileSync('apps/web/app/'+f,'utf8')).join('\n')+'\n'+fs.readFileSync('apps/web/app/(crm)/crm-responsive.css','utf8');
const css=await postcss([tailwindcss({content:['tests/browser/home-count-fixture.tsx','apps/web/components/{catalog,sharing,layout,home,autocalc}/**/*.tsx']})]).process(publicCss+'\n@tailwind base;@tailwind components;@tailwind utilities;html{--ac-surface:#fff;--ac-surface-2:#e7eaf0;--ac-text:#171c24;--ac-muted:#68758a;--ac-border:#ccd0d8;background:var(--ac-surface);color:var(--ac-text)}html[data-theme=dark]{--ac-surface:#1b222c;--ac-surface-2:#303b4c;--ac-text:#fff;--ac-muted:#b8c0cd;--ac-border:#465368}',{from:undefined});fs.writeFileSync(`${out}/app.css`,css.css);
const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script type="module" src="/fixture.js"></script></body></html>';
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(['/','/autocalc'].includes(u.pathname)){res.setHeader('Content-Type','text/html');res.end(html);return;}const base=/^\/(buyers|pdf-flags|brands|avatars|logo)\//.test(u.pathname)?path.resolve('apps/web/public'):path.resolve(out);const file=path.resolve(base,'.'+u.pathname);if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',/\.m?js$/.test(file)?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.webp')?'image/webp':file.endsWith('.svg')?'image/svg+xml':'application/octet-stream');res.end(fs.readFileSync(file));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--no-sandbox']});const results=[];
const queryIdentity=value=>[...new URLSearchParams(value)].sort(([a,av],[b,bv])=>a.localeCompare(b)||av.localeCompare(bv));
const retainedSourceCount=(requestedQueryHash='a'.repeat(64))=>{
 const observedAt=new Date(Date.now()-60*60_000).toISOString();
 return {total:639014,stale:true,observedAt,upperBound:true,precision:'source-upper-bound',selectionScope:'source-candidates',sourceScopeComplete:true,
  sourceCountProof:{version:1,kind:'japan-source-count',predicateVersion:'japan-source-candidates-v1',requestedQueryHash,sourceQueryHash:'b'.repeat(64),evidenceEpoch:'c'.repeat(64),sourceTotal:639014,sourceObservedAt:observedAt,sourceScopeComplete:true,directoryComplete:true}};
};
try {
 for(const width of [390,1440])for(const theme of ['dark','light']) {
  const context=await browser.newContext({viewport:{width,height:950}}), page=await context.newPage();
  const calls=[], japanCountCalls=[], japanPreviewCalls=[], errors=[]; let mode='normal';
  page.on('pageerror',e=>{errors.push(e.message);console.error('BROWSER',e.message);});
  await page.addInitScript(()=>{localStorage.setItem('avtocena_cookie_notice_acknowledged_v1','1');});
  await page.route('**/api/**',async route=>{
   const url=new URL(route.request().url());
   // Committing the city refreshes the independent Japan rail. Its COUNT is
   // separate from the budget form, which must stay idle without a price filter.
   if(url.pathname==='/api/catalog/search'&&url.searchParams.get('market')==='japan') {
    if(url.searchParams.get('countOnly')==='1') {
     japanCountCalls.push(url.searchParams.toString());
     return route.fulfill({status:503,json:{ok:false}});
    }
    japanPreviewCalls.push(url.searchParams.toString());
    return route.fulfill({json:{ok:true,items:[],countSummary:null,partial:false,stale:false,hasMore:false}});
   }
   if(url.pathname==='/api/catalog/search'&&url.searchParams.get('countOnly')==='1') {
    calls.push(url.searchParams.toString());
    if(mode==='error')return route.fulfill({status:503,json:{error:'unavailable'}});
    if(mode==='invalid')return route.fulfill({json:{ok:true}});
    if(mode==='stale')return route.fulfill({json:{ok:true,countSummary:retainedSourceCount()}});
    if(mode==='invalid-proof')return route.fulfill({json:{ok:true,countSummary:{total:639014,stale:false,observedAt:new Date().toISOString(),upperBound:true}}});
    const budget=Number(url.searchParams.get('budgetTo'));
    if(budget===1500000)await new Promise(r=>setTimeout(r,900));
    return route.fulfill({json:{ok:true,total:mode==='zero'?0:budget===1500000?150:200}});
   }
   return route.fulfill({json:{ok:true,items:[],total:100000,marketCounts:{},rates:[],user:null}});
  });
  await page.goto(origin);await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
  await page.locator('#form').waitFor().catch(async error=>{console.error(await page.locator('body').innerText());await page.screenshot({path:`${out}/failure.png`});throw error;});
  const badge=page.locator('#form [data-home-result-count]');
  const waitCount=count=>page.waitForFunction(n=>{
   const badge=document.querySelector('#form [data-home-result-count]');
   return badge?.textContent.replace(/\s/g,'')===String(n)&&badge.getAttribute('aria-busy')==='false';
  },count);
  const waitUnknown=()=>page.waitForFunction(()=>{
   const badge=document.querySelector('#form [data-home-result-count]');
   return badge?.textContent.trim()===''&&badge.getAttribute('aria-busy')==='false';
  });
  await waitCount(100000);
  assert.equal(await badge.getAttribute('role'),'status');assert.equal(await badge.getAttribute('aria-live'),'polite');
  assert.equal(await badge.evaluate(el=>getComputedStyle(el).fontWeight),'400','the numeric home count uses normal weight');
  const city=page.locator('h1').getByRole('button',{name:/Выбрать город/});
  await city.click();let dialog=page.getByRole('dialog',{name:'Выбор города',exact:true});
  await dialog.getByRole('textbox',{name:'Поиск города'}).pressSequentially('Новокуз',{delay:220});
  assert.equal(calls.length,0,'typing a city must not search the budget form');
  assert.equal(japanCountCalls.length,0);assert.equal(japanPreviewCalls.length,0,'typing does not commit the Japan rail city');
  const japanResponse=countOnly=>page.waitForResponse(response=>{const url=new URL(response.url());return url.pathname==='/api/catalog/search'&&url.searchParams.get('market')==='japan'&&(url.searchParams.get('countOnly')==='1')===countOnly;});
  const railResponses=Promise.all([japanResponse(true),japanResponse(false)]);
  await dialog.getByRole('button',{name:/Новокузнецк/}).click();await dialog.waitFor({state:'hidden'});
  await railResponses;
  assert.equal(await city.evaluate(e=>getComputedStyle(e).outlineStyle),'none');
  await page.waitForTimeout(300);assert.equal(calls.length,0,'committed city without budget must not search the budget form');
  assert.deepEqual(japanCountCalls.map(queryIdentity),[queryIdentity({city:'Новокузнецк',market:'japan',countOnly:'1'})]);
  assert.deepEqual(japanPreviewCalls.map(queryIdentity),[queryIdentity({city:'Новокузнецк',market:'japan',page:'1',pageSize:'24'})]);
  const rail=page.locator('[data-japan-auction-rail]');
  assert.equal((await rail.locator('[data-japan-count-label]').innerText()).trim(),'','an unavailable rail COUNT stays empty, without zero or the budget count');
  assert.equal(new URL(await rail.getByRole('link',{name:'Все →',exact:true}).getAttribute('href'),origin).searchParams.get('city'),'Новокузнецк');
  assert.equal((await badge.textContent()).replace(/\s/g,''),'100000','the independent rail response does not replace the form count');
  async function chooseBudget(label) {
   const trigger=page.locator('#form button.ac-filter-control:visible').first();
   await trigger.click();await page.locator('#form').getByRole('button',{name:label,exact:true}).last().click();
  }
  await chooseBudget('до 1 500 000 ₽');
  assert.equal(await badge.getAttribute('aria-busy'),'true');assert.equal((await badge.textContent()).trim(),'','a pending filtered count has no prose or unfiltered-total fallback');
  await page.waitForTimeout(250);assert.equal(calls.length,1);
  await chooseBudget('до 2 000 000 ₽');await waitCount(200);
  await page.waitForTimeout(1000);assert.equal((await badge.textContent()).trim(),'200','late response cannot overwrite latest budget');assert.equal(calls.length,2);
  await city.click();await page.getByRole('button',{name:'Не выбирать город',exact:true}).click();
  await page.waitForTimeout(350);assert.equal(calls.length,3);assert.ok(!new URLSearchParams(calls.at(-1)).has('city'));
  mode='error';await chooseBudget('до 3 000 000 ₽');await waitUnknown();assert.notEqual((await badge.textContent()).trim(),'0','an error is not an empty inventory');assert.notEqual((await badge.textContent()).trim(),'100000','a failed filtered count cannot borrow the unfiltered catalog total');
  mode='invalid';await chooseBudget('до 4 000 000 ₽');await waitUnknown();
  mode='zero';await chooseBudget('до 5 000 000 ₽');await waitCount(0);
  mode='stale';await chooseBudget('до 3 000 000 ₽');await waitCount(639014);
  assert.equal((await badge.innerText()).trim(),'639\u00a0014','the retained source count has no prefix, observation date or second line');
  await page.screenshot({path:`${out}/${width}-${theme}-stale-639014.png`,fullPage:true});
  mode='error';await chooseBudget('до 4 000 000 ₽');await waitUnknown();
  assert.equal((await badge.innerText()).trim(),'','a failed different query cannot inherit either 639014 or the unfiltered total');
  mode='invalid-proof';
  const invalidProofResponse=page.waitForResponse(response=>{const url=new URL(response.url());return url.pathname==='/api/catalog/search'&&url.searchParams.get('countOnly')==='1'&&url.searchParams.get('budgetTo')==='5000000';});
  await chooseBudget('до 5 000 000 ₽');await invalidProofResponse;await waitUnknown();
  assert.equal((await badge.innerText()).trim(),'','an HTTP-success count with missing source proof resolves empty, never to 639014 or zero');
  assert.equal(await badge.getAttribute('aria-busy'),'false','a resolved empty summary is distinct from a pending request');
  await chooseBudget('Любой бюджет');await waitCount(100000);
  assert.deepEqual(calls.map(queryIdentity),[
   {countOnly:'1',city:'Новокузнецк',budgetTo:'1500000'},
   {countOnly:'1',city:'Новокузнецк',budgetTo:'2000000'},
   {countOnly:'1',budgetTo:'2000000'},
   {countOnly:'1',budgetTo:'3000000'},
   {countOnly:'1',budgetTo:'4000000'},
   {countOnly:'1',budgetTo:'5000000'},
   {countOnly:'1',budgetTo:'3000000'},
   {countOnly:'1',budgetTo:'4000000'},
   {countOnly:'1',budgetTo:'5000000'},
  ].map(queryIdentity),'only committed price queries own the budget-form count');
  assert.equal(japanCountCalls.length,1);assert.equal(japanPreviewCalls.length,1,'budget changes must not refetch the unchanged Japan rail');
  const footer=page.locator('footer.ac-public-legal-footer');
  assert.equal(await footer.getByRole('link',{name:'Автокаталог',exact:true}).getAttribute('href'),'/cars/autocatalog');
  const login=footer.locator('a[href="/login"]');assert.equal(await login.count(),1);assert.equal(await login.textContent(),'Дилер');
  assert.equal(await login.evaluate(e=>getComputedStyle(e).textDecorationLine),'none');
  await city.focus();await page.keyboard.press('Enter');await page.keyboard.press('Escape');assert.ok(await city.evaluate(e=>document.activeElement===e));assert.equal(await city.evaluate(e=>getComputedStyle(e).outlineWidth),'2px');
  await page.screenshot({path:`${out}/${width}-${theme}.png`,fullPage:true});assert.deepEqual(errors,[]);
  results.push({width,theme,calls:calls.length,japanCountCalls:japanCountCalls.length,japanPreviewCalls:japanPreviewCalls.length,cityTypingIdle:true,independentRail:true,staleResponse:true,stale639014NumericOnly:true,unknownEmpty:true,resolvedEmptyNotPending:true,errorNotZero:true,noUnfilteredFallback:true,footer:true});await context.close();
 }
 for(const width of [390,1440]) {
  const context=await browser.newContext({viewport:{width,height:950}}),page=await context.newPage();
  const countCalls=[],listCalls=[],budgetCalls=[],errors=[];
  const queryKey=JSON.stringify({city:'Новокузнецк',market:'japan'});
  const summary=retainedSourceCount(createHash('sha256').update(queryKey).digest('hex'));
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{localStorage.setItem('avtocena_cookie_notice_acknowledged_v1','1');});
  await page.route('**/api/**',route=>{
   const url=new URL(route.request().url());
   if(url.pathname==='/api/catalog/search'&&url.searchParams.get('market')==='japan') {
    if(url.searchParams.get('countOnly')==='1'){
     countCalls.push(url.searchParams.toString());return route.fulfill({json:{ok:true,countSummary:summary}});
    }
    listCalls.push(url.searchParams.toString());return route.fulfill({json:{ok:true,items:[],countSummary:null,partial:false,stale:false,hasMore:false}});
   }
   if(url.pathname==='/api/catalog/search'&&url.searchParams.get('countOnly')==='1')budgetCalls.push(url.searchParams.toString());
   return route.fulfill({json:{ok:true,items:[],total:100000,marketCounts:{},rates:[],user:null}});
  });
  try{
   await page.goto(origin);await page.evaluate(()=>document.documentElement.dataset.theme='light');
   const city=page.locator('h1').getByRole('button',{name:/Выбрать город/});
   await city.click();const dialog=page.getByRole('dialog',{name:'Выбор города',exact:true});
   await dialog.getByRole('textbox',{name:'Поиск города'}).fill('Новокуз');
   await dialog.getByRole('button',{name:/Новокузнецк/}).click();await dialog.waitFor({state:'hidden'});
   const rail=page.locator('[data-japan-auction-rail]');
   await page.waitForFunction(()=>document.querySelector('[data-japan-auction-rail] [data-japan-count-label]')?.textContent.replace(/\s/g,'')==='639014');
   const state=rail.locator('[data-japan-count-status]'),badge=state.locator('.ac-market-result-count');
   assert.equal((await badge.innerText()).trim(),'639\u00a0014','the actual Japan market heading has only the retained number');
   assert.equal(await state.getAttribute('data-japan-count-status'),'stale');
   assert.equal(await state.getAttribute('data-japan-count-observed-at'),summary.observedAt);
   assert.equal(await state.getAttribute('data-japan-count-proof'),'japan-source-count');
   assert.equal(await state.getAttribute('data-japan-count-query-hash'),summary.sourceCountProof.requestedQueryHash);
   assert.equal(await badge.getAttribute('data-catalog-market-count'),null,'retained source evidence is not promoted to exact inventory');
   assert.deepEqual(countCalls.map(queryIdentity),[queryIdentity({city:'Новокузнецк',market:'japan',countOnly:'1'})]);
   assert.deepEqual(listCalls.map(queryIdentity),[queryIdentity({city:'Новокузнецк',market:'japan',page:'1',pageSize:'24'})]);
   assert.equal(budgetCalls.length,0,'changing the rail city without budget does not query the budget form');
   await rail.screenshot({path:`${out}/${width}-japan-rail-stale-639014.png`});assert.deepEqual(errors,[]);
   results.push({width,japanRailStale639014:true,wholeHeadingNumericOnly:true,sourceDateRetained:true,exactTotalAbsent:true,countCalls:countCalls.length,listCalls:listCalls.length});
  }finally{await context.close();}
 }
 console.log(JSON.stringify(results));
}finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(`${out}/results.json`,JSON.stringify(results,null,2));}
