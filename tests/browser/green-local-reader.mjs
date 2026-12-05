import '../helpers/server-only-hook.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {mock} from 'node:test';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import {writeGreenFixtureGeneration,acceptGreenFixture} from '../helpers/green-local-reader-fixture.mjs';
import {searchLocalGreen,readLocalGreenOffer,localGreenCounts,localGreenPublicRates,resetLocalGreenReaderForTests} from '../../apps/web/lib/catalog/green-local-reader.ts';
import {offerCardPath} from '../../apps/web/lib/catalog/offer-url.ts';
const root=process.cwd(),require=createRequire(import.meta.url),out=path.join(root,'artifacts/green-local'),hash=value=>createHash('sha256').update(value).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={version:1,kind:'green-local-reader-browser-v1',mode:'controlled-runtime-fixture',passed:false,viewports:[390,1440],cases:0,screenshots:0,externalRequests:0,providerAndFxRequests:0,
 catalogPassed:false,filterPassed:false,paginationPassed:false,sameCityDetailPassed:false,allYearsPassed:false,unknownPreserved:false,identityPassed:false,generationPinnedPassed:false,backNavigationPassed:false,overflowPassed:false,ssrBuildPassed:false,
 startedAt:new Date().toISOString(),checks:[],blockedRequests:[],fixtureAssetRequests:[],pageErrors:[],serverErrors:[],readerRequests:[],
 scope:'Actual CatalogCard, CatalogFilters, CatalogLoadMore, InlineOfferParameters and PriceTrend with SSR/hydration; real Green SQLite readers and explicit synthetic frozen calculations. Only Next navigation/server-action transport is replaced by loopback. No supplier, live FX, live host or production acceptance claim.'};
const cleanups=[];let browser,server,temporary;
const git=object=>execFileSync('git',['rev-parse',object],{cwd:root,encoding:'utf8'}).trim();
const dataJson=value=>JSON.stringify(value).replace(/</g,'\\u003c'),digit=value=>Number(String(value).replace(/[^0-9]/g,''));
const idFrom=pathname=>pathname.match(/^\/cars\/offer\/(green-\d+)(?:\/[a-z0-9-]{1,160})?$/)?.[1];
const urls=new Set(['/cars','/cars/green','/fixture.js','/fixture.css','/favicon.ico','/api/catalog/green','/api/catalog/brand-counts','/api/catalog/models','/api/catalog/colors','/api/catalog/rates']);
// The synthetic Alice brand uses the real local BrandLogo path. Serve only this
// known inert fixture asset; every other unexpected request remains forbidden.
const fixtureBrandAsset={path:'/brands/alice.svg',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#aeb9c9"/></svg>'};
const ready=async page=>{await page.waitForFunction(()=>window.__greenReady);assert.deepEqual(await page.evaluate(()=>window.__greenHydrationErrors),[]);};
const ids=page=>page.locator('[data-saved-offer]').evaluateAll(nodes=>nodes.map(node=>node.dataset.savedOffer));
const price=async page=>digit(await page.locator('[data-saved-detail-price] .ac-price').first().innerText());
const ledger=page=>page.locator('[data-saved-detail-price] [data-price-line]').evaluateAll(nodes=>nodes.map(node=>({id:node.dataset.priceLine,amountRub:Number(node.dataset.priceAmountRub)})));
const overflow=async page=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal overflow');
const css=`:root{--ac-surface:#1c212b;--ac-surface-2:#272d38;--ac-text:#f5f7fa;--ac-muted:#aeb9c9;--ac-border:#424d5e;--ac-red:#ff3545}*{box-sizing:border-box}body{margin:0;background:#131720;color:var(--ac-text);font:16px Arial,sans-serif}main{max-width:1340px;margin:auto;padding:24px}header{margin-bottom:24px}header>span{font-size:12px;color:#aeb9c9}h1{font-size:32px;font-weight:800;margin:12px 0}h2{font-size:20px;font-weight:700;margin:18px 0}button,input{font:inherit}button{cursor:pointer}input{color:inherit;max-width:100%}a{color:inherit}[data-saved-offer]{min-width:0}.ac-offer-price-panel{padding:20px;border-radius:20px;background:#272d38}.ac-price{font-weight:800}.ac-price-trend-label{margin-bottom:8px}.ac-inline-parameters{max-width:740px}.ac-inline-parameters input{color:#fff;background:#1c212b}.ac-inline-parameters svg{max-width:24px;max-height:24px}@media(max-width:600px){main{padding:14px}h1{font-size:27px}.ac-price{font-size:28px}}`;
try{
 report.runtimeSha=git('HEAD');report.runtimeTree=git('HEAD^{tree}');temporary=fs.mkdtempSync(path.join(os.tmpdir(),'green-browser-'));
 const f=await writeGreenFixtureGeneration({after:fn=>cleanups.push(fn)},{count:40,fractionalRub:0.4,root:path.join(temporary,'green'),generationId:'gen_green_48100000004_1'});
 await acceptGreenFixture(f.root,f);process.env.CATALOG_GREEN_LOCAL_ROOT=f.root;
 mock.method(globalThis,'fetch',async()=>{report.providerAndFxRequests++;throw Error('green_fixture_external_fetch_forbidden');});
 const city='Красноярск',cut=f.manifest.generationId,base={market:'japan',stock:'green',city,preparedCut:cut};
 const first=await searchLocalGreen(base,{navigationFacets:true}),all=await searchLocalGreen({...base,pageSize:48});
 const expectedIds=all.items.map(row=>row.id),sourceFiles=[path.join(f.root,'accepted.json'),...Object.values(f.paths)],sourceHashes=sourceFiles.map(file=>hash(fs.readFileSync(file)));
 const detailId='green-4',detail=(await readLocalGreenOffer(detailId,city,cut)).offer,card=all.items.find(row=>row.id===detailId),detailRub=detail.preparedGreenCalculation.calculation.totalRub;
 assert.equal(card.preparedGreenCityPrices.values[city],detailRub);assert.equal(Number.isInteger(detailRub),false);const href=offerCardPath(card);
 report.fixture={generationId:cut,manifestSha256:f.manifestSha256,sourceRows:40,admittedRows:first.total,oldId:'green-1',unknownUnpricedId:'green-40',detailId,city,totalRub:detailRub};
 const transport={name:'loopback-next-transport',setup(b){
  b.onResolve({filter:/^next\/(navigation|link)$/},args=>({path:args.path,namespace:'next-fixture'}));
  b.onLoad({filter:/.*/,namespace:'next-fixture'},args=>({loader:'jsx',resolveDir:root,contents:args.path.endsWith('navigation')?`const router={push:url=>location.assign(url),replace:url=>location.replace(url),refresh:()=>location.reload(),back:()=>history.back(),prefetch(){}};export const useRouter=()=>router;export const usePathname=()=>typeof location==='undefined'?'/cars/green':location.pathname;export const useSearchParams=()=>new URLSearchParams(typeof location==='undefined'?'':location.search);`:`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`}));
  b.onResolve({filter:/(?:catalog|green-corner)-load-more-action$/},()=>({path:'action',namespace:'reader-action'}));
  b.onLoad({filter:/.*/,namespace:'reader-action'},()=>({loader:'tsx',resolveDir:root,contents:`import React from 'react';import {SavedGreenCard} from './tests/browser/green-local-reader-fixture';export class JapanCatalogRefreshRequired extends Error{};export async function loadMoreGreenCorner(query,page){const response=await fetch('/api/catalog/green?'+new URLSearchParams({...query,page:String(page)}));if(!response.ok)throw Error('green_fixture_reader_failed');const result=await response.json();if(query.preparedCut!==result.preparedGreen.generationId)throw Error('green_cut_changed');return {...result,page,ids:result.items.map(row=>row.id),cards:result.items.map(row=><SavedGreenCard key={row.id} offer={row}/>)};}export const loadMoreCatalog=loadMoreGreenCorner;`}));
 }};
 const common={bundle:true,jsx:'automatic',tsconfig:'apps/web/tsconfig.json',loader:{'.module.css':'local-css'},define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[transport],logLevel:'silent'};
 await build({...common,entryPoints:['tests/browser/green-local-reader-fixture.tsx'],platform:'browser',format:'iife',outfile:path.join(temporary,'fixture.js')});
 await build({...common,stdin:{contents:`import React from 'react';import {renderToString} from 'react-dom/server';import {GreenLocalReaderFixture} from './tests/browser/green-local-reader-fixture';export const render=payload=>renderToString(React.createElement(GreenLocalReaderFixture,{payload}));`,resolveDir:root,loader:'tsx'},platform:'node',format:'cjs',outfile:path.join(temporary,'server.cjs')});
 const {render}=require(path.join(temporary,'server.cjs')),ssr=render({kind:'catalog',query:base,result:first}),ssrDetail=render({kind:'detail',query:base,offer:detail});
 assert.equal((ssr.match(/<article(?:\s|>)/g)||[]).length,24);assert.ok(ssrDetail.includes(`data-total-rub="${detailRub}"`));assert.doesNotMatch(ssr+ssrDetail,/PRIVATE-VIN|PRIVATE-FRAME/);report.ssrBuildPassed=true;
 const styled=await postcss([tailwind({content:['tests/browser/green-local-reader-fixture.tsx','apps/web/components/catalog/**/*.{tsx,ts}','apps/web/components/home/CitySelector.tsx']})]).process('@tailwind utilities;'+fs.readFileSync('apps/web/app/public-polish.css','utf8')+css,{from:undefined});
 const builtCss=fs.existsSync(path.join(temporary,'fixture.css'))?fs.readFileSync(path.join(temporary,'fixture.css'),'utf8'):'';fs.writeFileSync(path.join(temporary,'fixture.css'),builtCss+'\n'+styled.css);
 server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://fixture');if(req.method!=='GET'){res.writeHead(405);res.end();return;}
  if(['/fixture.js','/fixture.css'].includes(url.pathname)){res.setHeader('Content-Type',url.pathname.endsWith('.js')?'application/javascript':'text/css');res.end(fs.readFileSync(path.join(temporary,url.pathname.slice(1))));return;}
  if(url.pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
  if(url.pathname===fixtureBrandAsset.path&&!url.search){report.fixtureAssetRequests.push(url.pathname);res.setHeader('Content-Type','image/svg+xml');res.end(fixtureBrandAsset.body);return;}
  const query={...Object.fromEntries(url.searchParams),market:'japan',stock:'green'};query.city||=city;query.preparedCut||=cut;
  const json=value=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
  if(url.pathname==='/api/catalog/rates'){json(await localGreenPublicRates());return;}
  if(url.pathname==='/api/catalog/green'){const value=await searchLocalGreen(query,{clampPage:false});report.readerRequests.push({kind:'page',page:value.page,generationId:value.preparedGreen.generationId,city:query.city});json({ok:true,...value});return;}
  if(['/api/catalog/models','/api/catalog/brand-counts','/api/catalog/colors'].includes(url.pathname)){
   const value=await localGreenCounts(query);json(url.pathname.endsWith('brand-counts')?{generationId:cut,counts:value.counts,modelCounts:value.modelCounts}:url.pathname.endsWith('colors')?{ok:true,colors:value.colors,partial:false}:url.searchParams.get('scope')==='inventory'?{version:1,models:value.models.map(row=>[row.make,row.model,[],1]),brands:[]}:url.searchParams.get('scope')==='facets'?{facets:value}:{items:value.models});return;
  }
  let payload;if(['/cars','/cars/green'].includes(url.pathname))payload={kind:'catalog',query,result:await searchLocalGreen(query,{navigationFacets:true})};
  else if(idFrom(url.pathname)){const found=await readLocalGreenOffer(idFrom(url.pathname),query.city,query.preparedCut);if(!found?.offer){res.writeHead(404);res.end();return;}payload={kind:'detail',query,offer:found.offer};}else{res.writeHead(404);res.end();return;}
  report.readerRequests.push({kind:payload.kind,city:query.city,generationId:query.preparedCut,total:payload.result?.total,id:payload.offer?.id});
  const markup=render(payload).replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g,(_a,o,b,c)=>o+b.replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&amp;/g,'&')+c);
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root">${markup}</div><script>window.__greenPayload=${dataJson(payload)}</script><script defer src="/fixture.js"></script></body></html>`);
 }catch(error){report.serverErrors.push(String(error.stack||error));res.writeHead(500);res.end('green_fixture_reader_failed');}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin=`http://127.0.0.1:${server.address().port}`;
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 for(const width of [390,1440])for(const scenario of ['catalog','filters','detail']){
  const check={width,scenario,passed:false};report.checks.push(check);
  const context=await browser.newContext({viewport:{width,height:1000},isMobile:width===390,hasTouch:width===390,locale:'ru-RU',serviceWorkers:'block'});
  const storedCity=scenario==='detail'?'Москва':city;await context.addCookies([{name:'avtocena_city',value:encodeURIComponent(storedCity),url:origin}]);
  await context.addInitScript(value=>{localStorage.setItem('avtocena_city',value);Object.defineProperty(navigator,'connection',{value:{saveData:true},configurable:true});},storedCity);
  const page=await context.newPage();page.on('pageerror',error=>report.pageErrors.push(error.message));
  await page.route('**/*',async route=>{const req=route.request(),url=new URL(req.url());if(url.origin===origin&&req.method()==='GET'&&(urls.has(url.pathname)||idFrom(url.pathname)||(url.pathname===fixtureBrandAsset.path&&!url.search))){await route.continue();return;}if(url.origin!==origin)report.externalRequests++;report.blockedRequests.push({method:req.method(),path:url.pathname,external:url.origin!==origin});await route.abort();});
  try{
   if(scenario==='catalog'){
    let release;const scriptReady=new Promise(resolve=>release=resolve);await page.route('**/fixture.js',route=>release(route));
    await page.goto(origin+'/cars/green?'+new URLSearchParams(base),{waitUntil:'commit'});await page.locator('[data-catalog-loaded-count="24"]').waitFor();
    const before=await ids(page);assert.equal(before.length,24);assert.equal(await page.locator('[data-saved-offer] article').count(),24);
    await(await scriptReady).continue();await page.unroute('**/fixture.js');await ready(page);assert.deepEqual(await ids(page),before);
    await page.getByRole('button',{name:'Показать ещё',exact:true}).click();await page.locator(`[data-catalog-loaded-count="${first.total}"]`).waitFor();
    assert.deepEqual((await ids(page)).sort(),[...expectedIds].sort());assert.equal(await page.locator('[data-saved-offer] article').count(),first.total);
    const unknown=page.locator('[data-saved-offer="green-40"]');assert.match(await unknown.innerText(),/Год уточняется/);assert.match(await unknown.innerText(),/Цена по запросу/);assert.equal(await unknown.locator('img').count(),0);
    assert.match(await page.locator('[data-saved-offer="green-1"]').innerText(),/1999/);
    const chosen=page.locator(`[data-saved-offer="${detailId}"]`),actualHref=await chosen.locator('a').first().getAttribute('href');assert.equal(actualHref,href);
    await overflow(page);await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(out,`${width}-catalog.png`)});report.screenshots++;
    await chosen.locator('a').first().click();await ready(page);assert.equal(await page.locator('[data-detail-offer]').getAttribute('data-detail-offer'),detailId);assert.equal(await price(page),Math.round(detailRub));assert.equal(Number(await page.locator('[data-saved-detail-price]').getAttribute('data-total-rub')),detailRub);
    await page.goBack();await ready(page);assert.equal(new URL(page.url()).pathname,'/cars/green');assert.equal(new URL(page.url()).searchParams.get('preparedCut'),cut);
    assert.equal(Number(await page.locator('[data-catalog-total]').getAttribute('data-catalog-total')),first.total);
    Object.assign(check,{ssrHydrationSame:true,paginationCount:first.total,oldAndUnknownRetained:true,identityBound:true,backNavigation:true});
   }else if(scenario==='filters'){
    await page.goto(origin+'/cars/green?'+new URLSearchParams(base));await ready(page);
    if(width===390)await page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();else await page.getByRole('button',{name:'Расширенные фильтры',exact:true}).click();
    const scope=width===390?page.getByRole('dialog',{name:'Фильтры каталога'}):page,input=scope.getByRole('textbox',{name:'Год: до',exact:true}).first();assert.equal(await input.evaluate(node=>node.closest('[data-year-min]').dataset.yearMin),'1886');await input.fill('2007');await input.press('Enter');
    await page.waitForURL(url=>url.pathname==='/cars/green'&&url.searchParams.get('yearTo')==='2007');await ready(page);
    const expected=await searchLocalGreen({...base,yearTo:'2007'});assert.equal(Number(await page.locator('[data-catalog-total]').getAttribute('data-catalog-total')),expected.total);assert.deepEqual(await ids(page),expected.items.map(row=>row.id));assert.ok(!expected.items.some(row=>row.year===null));
    if(width===390)await page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();
    const cityScope=width===390?page.getByRole('dialog',{name:'Фильтры каталога'}):page;await cityScope.getByRole('button',{name:`Выбрать город. Сейчас: ${city}`,exact:true}).first().click();
    const dialog=page.getByRole('dialog',{name:'Выбор города',exact:true});await dialog.getByRole('textbox',{name:'Поиск города',exact:true}).fill('Москва');await dialog.getByRole('button',{name:/^Москва(?:\s|$)/}).first().click();
    await page.waitForURL(url=>url.searchParams.get('city')==='Москва');await ready(page);const moved=await searchLocalGreen({...base,yearTo:'2007',city:'Москва'});assert.deepEqual(await ids(page),moved.items.map(row=>row.id));
    const shown=await page.locator(`[data-saved-offer="${detailId}"] .ac-price`).first().innerText();const movedRub=moved.items.find(row=>row.id===detailId).preparedGreenCityPrices.values['Москва'];assert.equal(digit(shown),Math.round(movedRub));assert.equal(Number(await page.locator(`[data-saved-offer="${detailId}"]`).getAttribute('data-total-rub')),movedRub);
    await overflow(page);Object.assign(check,{actualYearControl:true,actualCityControl:true,cityPriceMatchesSql:true,numericYearExcludesUnknown:true});
   }else{
    let release;const scriptReady=new Promise(resolve=>release=resolve);await page.route('**/fixture.js',route=>release(route));
    await page.goto(origin+href,{waitUntil:'commit'});await page.locator('[data-saved-detail-price]').waitFor();assert.equal(await price(page),Math.round(detailRub));assert.equal(Number(await page.locator('[data-saved-detail-price]').getAttribute('data-total-rub')),detailRub);const before=await ledger(page);assert.equal(before.reduce((sum,row)=>sum+row.amountRub,0),detailRub);
    await(await scriptReady).continue();await page.unroute('**/fixture.js');await ready(page);await page.waitForTimeout(850);assert.equal(await price(page),Math.round(detailRub));assert.equal(Number(await page.locator('[data-saved-detail-price]').getAttribute('data-total-rub')),detailRub);assert.deepEqual(await ledger(page),before);
    await page.getByRole('button',{name:`Выбрать город. Сейчас: ${city}`,exact:true}).click();const dialog=page.getByRole('dialog',{name:'Выбор города',exact:true});await dialog.getByRole('textbox',{name:'Поиск города',exact:true}).fill(city);await dialog.getByRole('button',{name:new RegExp('^'+city+'(?:\\s|$)')}).first().click();await dialog.waitFor({state:'detached'});await page.waitForTimeout(850);
    assert.equal(await price(page),Math.round(detailRub));assert.equal(Number(await page.locator('[data-saved-detail-price]').getAttribute('data-total-rub')),detailRub);assert.deepEqual(await ledger(page),before);assert.equal(await page.evaluate(()=>localStorage.getItem('avtocena_city')),'Москва');await overflow(page);
    await page.screenshot({path:path.join(out,`${width}-detail.png`)});report.screenshots++;Object.assign(check,{ssrHydrationSame:true,sameCityNoCalculation:true,oldCookieIgnored:true,fractionalLedgerPreserved:true,totalRub:detailRub,ledger:before});
   }
   assert.deepEqual(await page.evaluate(()=>window.__greenHydrationErrors),[]);check.passed=true;report.cases++;
  }catch(error){check.error=String(error.stack||error);await page.screenshot({path:path.join(out,`${width}-${scenario}-failure.png`)}).catch(()=>{});throw error;}finally{await context.close();}
 }
 assert.equal(report.cases,6);assert.equal(report.screenshots,4);assert.equal(report.providerAndFxRequests,0);assert.equal(report.externalRequests,0);assert.deepEqual(report.blockedRequests,[]);assert.ok(report.fixtureAssetRequests.every(value=>value===fixtureBrandAsset.path));assert.deepEqual(report.serverErrors,[]);assert.deepEqual(report.pageErrors,[]);
 assert.deepEqual(sourceFiles.map(file=>hash(fs.readFileSync(file))),sourceHashes);
 assert(report.readerRequests.every(row=>row.generationId===cut));
 Object.assign(report,{catalogPassed:true,filterPassed:true,paginationPassed:true,sameCityDetailPassed:true,allYearsPassed:true,unknownPreserved:true,identityPassed:true,generationPinnedPassed:true,backNavigationPassed:true,overflowPassed:true,passed:true});
}catch(error){report.error=String(error.stack||error);process.exitCode=1;}finally{
 await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));await resetLocalGreenReaderForTests();for(const cleanup of cleanups.reverse())await cleanup();mock.restoreAll();if(temporary)await fsp.rm(temporary,{recursive:true,force:true});
 report.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({kind:report.kind,passed:report.passed,cases:report.cases,screenshots:report.screenshots,error:report.error}));
}
