import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {createRequire,stripTypeScriptTypes} from 'node:module';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'japan-drive-scalar-count-'));
const reportPath=process.env.JAPAN_DRIVE_SCALAR_COUNT_REPORT||'artifacts/japan-drive-scalar-count/report.json';
const fixtureNow=Date.now(),observedAt=new Date(fixtureNow).toISOString();
const city='Новокузнецк',secondCity='Томск',viewports=[390,1280],sourceHashes={};
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const sourceFiles=['apps/web/components/catalog/JapanCatalogCount.tsx','apps/web/components/catalog/CatalogSelectionContext.tsx',
 'apps/web/components/catalog/japan-count-request.ts','apps/web/components/catalog/CatalogFilters.tsx',
 'apps/web/components/catalog/CatalogCard.tsx','apps/web/lib/catalog/ajes-count-display.ts',
 'apps/web/lib/catalog/ajes-client.ts','apps/web/lib/catalog/ajes-catalog.ts','apps/web/lib/catalog/japan-drive-count.ts',
 'apps/web/lib/catalog/brands.ts','apps/web/lib/catalog/japan-drive.ts','apps/web/lib/catalog/ajes-count-unavailable.ts',
 'apps/web/app/(public)/api/catalog/search/route.ts',
 'tests/browser/japan-drive-scalar-count-fixture.tsx','tests/browser/japan-drive-scalar-count.mjs',
 'tests/browser/japan-drive-count-fixture.tsx','tests/browser/japan-drive-count.mjs'];
for(const filename of sourceFiles)sourceHashes[filename]=hash(fs.readFileSync(filename));
const report={version:1,kind:'japan-drive-scalar-count-browser-fixture-v1',mode:'controlled-hydrated-runtime-fixture',
 baseRuntimeSha:'f9ba7c371674a81b25267b7c77f8a2c9e605f532',baseCandidateAccepted:false,newNativeSha:null,
 providerEvidence:false,fixtureTotal:73,passed:false,viewports,cases:[],sourceHashes,
 externalRequests:0,unexpectedRequests:[],supplierRequests:0,listRequests:0,scalarRequests:[],expiryObservations:[],screenshots:[],
 scope:'Synthetic scalar response passes the native scalar parser/summary producer and the actual Japan countOnly GET body. Actual hydrated count, context, filters, cards and scalar request cache; controlled pagination/navigation and local HTTP only. Not inventory or supplier evidence.'};
globalThis.fetch=async()=>{report.externalRequests++;throw Error('unexpected_external_fetch');};
const next={name:'controlled-next-transport',setup(builder){
 builder.onResolve({filter:/^next\/(navigation|link)$/},args=>({path:args.path,namespace:'next-fixture'}));
 builder.onLoad({filter:/.*/,namespace:'next-fixture'},args=>({loader:'js',resolveDir:process.cwd(),contents:args.path.endsWith('navigation')
  ?`const router={prefetch(){},push(href){window.__japanScalarCount.navigate(href)},replace(href){history.replaceState(null,'',href)}};export const useRouter=()=>router;export const usePathname=()=>typeof location==='undefined'?null:location.pathname;export const useSearchParams=()=>new URLSearchParams(typeof location==='undefined'?'':location.search);`
  :`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`}));
}};

const common={bundle:true,jsx:'automatic',tsconfig:'apps/web/tsconfig.json',
 define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[next]};
const readSource=file=>fs.readFileSync(file,'utf8');
const scalarReads=[];
let server,browser;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check,description){for(let i=0;i<250;i++){if(check())return;await delay(20);}assert.fail(description);}
try{
 await build({...common,entryPoints:['tests/browser/japan-drive-scalar-count-fixture.tsx'],platform:'browser',format:'iife',outfile:path.join(temporary,'fixture.js')});
 mock.timers.enable({apis:['Date'],now:fixtureNow});
 await build({...common,stdin:{contents:`import React from 'react';import {renderToString} from 'react-dom/server';
 import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
 import {JapanScalarCountFixture,parameters} from './tests/browser/japan-drive-scalar-count-fixture';
 import {japanCountQueryKey} from './apps/web/components/catalog/japan-count-request';
 import {createAjesClient} from './apps/web/lib/catalog/ajes-client';
 import {compileJapanDriveCount,createJapanDriveCountSummary} from './apps/web/lib/catalog/japan-drive-count';
 import {readAjesScalarCount,unavailableAjesCountResult} from './apps/web/lib/catalog/ajes-count-unavailable';
 import {japanCatalogSearchParams} from './apps/web/lib/catalog/catalog-filter-query';
 import {exactAjesCount} from './apps/web/lib/catalog/ajes-count-display';
 import {ajesErrorResponse,createAjesPipelineFailureDiagnostic} from './apps/web/lib/catalog/ajes-error-response';
 const hash=raw=>createHash('sha256').update(raw).digest('hex'),h=hash('explicit synthetic browser-fixture constants');
 const snapshot={calculationIndex:{version:1,digest:h,models:{}},editorial:{revision:'fixture',entries:{}}};
 export {parameters,japanCountQueryKey,japanCatalogSearchParams,exactAjesCount,unavailableAjesCountResult,ajesErrorResponse,createAjesPipelineFailureDiagnostic};
 export const nativeObservations=[];
 export const render=initial=>renderToString(React.createElement(JapanScalarCountFixture,{initial}));
 export async function makeSummary(params,total,observedAt,status=200){
  const requestedQueryHash=hash(japanCountQueryKey(params));
  const program=compileJapanDriveCount({table:'stats',drive:'awd'},snapshot,{requestedQueryHash,localEpoch:h});
  assert(program);const observation={requestedQueryHash,wireScalar:total,quotaReservations:0,controlledFetches:0,method:null,outcome:null};
  const client=createAjesClient({password:()=> 'fixture-placeholder',assertEnabled:async()=>{},
   reserve:async(table,kind)=>{assert.equal(table,'stats');assert.equal(kind,'count');observation.quotaReservations++;},
   endpoint:()=> 'https://fixture.invalid/api/',fetcher:async(url,init)=>{
    observation.controlledFetches++;observation.method=init.method||'GET';assert.equal(url.searchParams.get('ip'),'198.51.100.23');
    return new Response(JSON.stringify([{TAG0:total}]),{status,headers:{'content-type':'application/json'}});
   }});
  try{
   const native=await readAjesScalarCount(()=>client.readDriveCount(program,'198.51.100.23'),{queryHash:program.driveCount.queryHash,table:'stats'});
   const summary=createJapanDriveCountSummary(program,native);assert.equal(summary.observedAt,observedAt);
   observation.outcome='valid';observation.originalObservedAt=native.observedAt;return summary;
  }catch(error){observation.outcome=error?.reason||'invalid';throw error;}
  finally{assert.equal(observation.controlledFetches,1);assert.equal(observation.quotaReservations,1);nativeObservations.push(observation);}
 }`,resolveDir:process.cwd(),loader:'tsx'},platform:'node',format:'cjs',outfile:path.join(temporary,'server.cjs'),
  plugins:[next,{name:'controlled-server-only',setup(builder){builder.onResolve({filter:/^server-only$/},()=>({path:'server-only',namespace:'fixture-empty'}));
   builder.onLoad({filter:/.*/,namespace:'fixture-empty'},()=>({contents:'export {};',loader:'js'}));}}]});
 const api=require(path.join(temporary,'server.cjs'));
 const {render,parameters,japanCountQueryKey,makeSummary,nativeObservations}=api;
 const routeSource=readSource('apps/web/app/(public)/api/catalog/search/route.ts');
 const routeStart=routeSource.indexOf('export async function GET(');assert.ok(routeStart>=0);
 const routeBody=stripTypeScriptTypes(routeSource.slice(routeStart),{mode:'transform'}).replace(/^export /gm,'');
 const routeCount=(params,read)=>{
  const bindings={...Object.fromEntries(['japanCatalogSearchParams','unavailableAjesCountResult','exactAjesCount','ajesErrorResponse','createAjesPipelineFailureDiagnostic'].map(key=>[key,api[key]])),
   selectedCatalogMarkets:()=>['japan'],usesAjesMarket:async()=>true,readAjesCountSummary:read,
   readAjesCatalogPage:()=>{report.listRequests++;throw Error('countOnly cannot read LIST');},NextResponse:{json:(value,init)=>Response.json(value,init)}};
  const GET=new Function(...Object.keys(bindings),routeBody+'\nreturn GET;')(...Object.values(bindings));
  return GET(new Request('http://fixture/api/catalog/search?'+new URLSearchParams({...params,countOnly:'1'})));
 };
 report.nativeScalarObservations=nativeObservations;
 const sources=['apps/web/app/layout.tsx','apps/web/app/(public)/layout.tsx'].map(file=>({file,text:readSource(path.resolve(file))}));
 const imports=sources.flatMap(({file,text})=>[...text.matchAll(/import\s+["'](\.[^"']+\.css)["']/g)].map(match=>path.resolve(path.dirname(file),match[1])));
 const inlineStyle=text=>[...text.matchAll(/const (?:publicUiCorrections|publicPageFixes|publicVisualFixes) = `([\s\S]*?)`;/g)].map(match=>match[1]);
 const headerStyles=[...readSource(path.resolve('apps/web/components/layout/PublicHeader.tsx')).matchAll(/<style jsx global>\{`([\s\S]*?)`\}<\/style>/g)].map(match=>match[1]);
 assert.equal(headerStyles.length,1);
 const inline=[...inlineStyle(sources[0].text),...headerStyles,...inlineStyle(readSource(path.resolve('apps/web/app/(public)/template.tsx'))),...inlineStyle(sources[1].text)].join('\n');
 const css=await postcss([tailwindcss({content:['apps/web/components/catalog/**/*.{ts,tsx}','apps/web/components/ui/PublicSheet.tsx','apps/web/components/home/CitySelector.tsx','tests/browser/japan-drive-scalar-count-fixture.tsx']}),autoprefixer]).process(imports.map(readSource).join('\n')+'\n'+inline,{from:'apps/web/app/globals.css'});
 fs.writeFileSync(path.join(temporary,'app.css'),css.css);

 server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://fixture'),caseId=String(req.headers['x-fixture-case']||'');
  if(['/fixture.js','/fixture.css','/app.css'].includes(url.pathname)){
   res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':'application/javascript');
   res.end(fs.readFileSync(path.join(temporary,path.basename(url.pathname))));return;
  }
  if(url.pathname==='/api/catalog/search'){
   if(req.method!=='GET'||url.searchParams.get('countOnly')!=='1'){
    report.listRequests++;res.writeHead(400);res.end();return;
   }
   const params=Object.fromEntries(url.searchParams);delete params.countOnly;
   const key=japanCountQueryKey(params),row={caseId,params,key,res,replied:false};
   scalarReads.push(row);report.scalarRequests.push({caseId,key,method:req.method,path:url.pathname,countOnly:true});
   return;
  }
  if(url.pathname.startsWith('/api/')){
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,counts:{},modelCounts:{},items:[],models:[],previews:{},rates:[]}));return;
  }
  if(!url.pathname.startsWith('/cars/japan')){
   report.unexpectedRequests.push(url.pathname);res.statusCode=404;res.end();return;
  }
  const params=parameters(url.href),summary=req.headers['x-fixture-ssr']==='exact'?await makeSummary(params,73,observedAt):null;
  const initial={params,summary,loaded:req.headers['x-fixture-loaded']==='0'?0:24};
  const markup=render(initial).replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g,(_all,open,css,close)=>open+css.replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&amp;/g,'&')+close);
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.end(`<!doctype html><html lang="ru" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"><style>main.ac-catalog-shell{width:min(1200px,calc(100% - 32px));margin:auto;padding-top:24px}</style></head><body><div id="root">${markup}</div><script>window.__japanScalarCountInitial=${JSON.stringify(initial).replace(/</g,'\\u003c')}</script><script defer src="/fixture.js"></script></body></html>`);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin=`http://127.0.0.1:${server.address().port}`;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 let sequence=0;
 const route=(cityValue=city,drive='awd')=>'/cars/japan?'+new URLSearchParams({drive,city:cityValue});
 async function open(width,{ssr=false,loaded=24,name}={}){
  const caseId=String(++sequence),context=await browser.newContext({viewport:{width,height:1000},locale:'ru-RU',serviceWorkers:'block',
   extraHTTPHeaders:{'x-fixture-case':caseId,'x-fixture-ssr':ssr?'exact':'none','x-fixture-loaded':String(loaded)}});
  await context.addInitScript(city=>{localStorage.setItem('avtocena_city',city);localStorage.setItem('avtocena_theme','light');},city);
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.clock.install({time:fixtureNow});
  await page.route('**/*',request=>{
   if(new URL(request.request().url()).origin===origin)return request.continue();
   report.externalRequests++;return request.abort();
  });
  await page.goto(origin+route(),{waitUntil:'load'});
  await page.waitForFunction(()=>window.__japanScalarCount?.ready&&document.querySelector('button[aria-label="Открыть фильтры"]')?.disabled===false,null,{timeout:10000});
  const rows=()=>scalarReads.filter(row=>row.caseId===caseId);
  return {context,page,errors,caseId,width,name,rows};
 }
 async function scalar(current,index){await until(()=>current.rows().length>index,'expected scalar '+current.name+' #'+index);return current.rows()[index];}
 const respond=async(row,total=73,status=200,params=row.params)=>{
  assert.equal(row.replied,false);row.replied=true;
  const response=await routeCount(row.params,()=>makeSummary(params,total,observedAt,status));
  row.res.writeHead(response.status,Object.fromEntries(response.headers));
  const body=await response.text();row.res.end(body);
  const parsed=JSON.parse(body);
  const request=report.scalarRequests.find(value=>value.caseId===row.caseId&&value.key===row.key&&!value.response);
  if(request)request.response={status:response.status,total:parsed.total??null,countIncomplete:parsed.countIncomplete??null,proof:parsed.countSummary?.countProof?.kind??null};
  return parsed;
 };
 const primary=page=>page.locator('[data-fixture-primary] [data-japan-count-status]');
 const ids=page=>page.locator('[data-fixture-card-id]').evaluateAll(rows=>rows.map(row=>row.dataset.fixtureCardId));
 async function panel(current){
  if(current.width>=1024)return null;
  const dialog=current.page.getByRole('dialog',{name:'Фильтры каталога'});
  if(!await dialog.isVisible())await current.page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();
  return dialog;
 }
 async function closePanel(current){if(current.width<1024)await current.page.keyboard.press('Escape');}
 async function countIs(current,text,{status='exact',loaded=24,total=text===''?null:Number(text),expectedObserved=observedAt}={}){
  await current.page.waitForFunction(({text,status,loaded})=>{
   const node=document.querySelector('[data-fixture-primary] [data-japan-count-status]');
   return node?.querySelector('[data-japan-count-label]')?.textContent?.replace(/\s/g,'')===text
    &&node?.getAttribute('data-japan-count-status')===status&&node?.getAttribute('data-japan-loaded-count')===String(loaded);
  },{text,status,loaded},{timeout:5000});
  const metadata=await primary(current.page).evaluate(node=>({status:node.dataset.japanCountStatus,loaded:Number(node.dataset.japanLoadedCount),
   text:node.querySelector('[data-japan-count-label]')?.textContent?.replace(/\s/g,''),
   total:node.querySelector('[data-catalog-market-count]')?.getAttribute('data-catalog-market-count')??null,
   proof:node.dataset.japanCountProof??null,queryHash:node.dataset.japanCountQueryHash??null,observedAt:node.dataset.japanCountObservedAt??null}));
  assert.equal(metadata.total,total===null?null:String(total));
  if(text!=='')assert.equal(metadata.observedAt,expectedObserved);
  assert.equal(await current.page.locator('[data-fixture-secondary] [data-japan-count-label]').textContent(),text);
  await panel(current);
  if(current.width<1024){
   await current.page.waitForFunction(text=>document.querySelector('[data-catalog-filter-count-label]')?.textContent?.replace(/\s/g,'')===text,text);
   assert.equal((await current.page.locator('[data-catalog-filter-count-label]').textContent()).replace(/\s/g,''),text);
  }
  assert.equal((await ids(current.page)).length,loaded);
  return metadata;
 }
 async function settled(current){
  await current.page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.deepEqual(current.errors,[]);assert.deepEqual(await current.page.evaluate(()=>window.__japanScalarCount.errors),[]);
 }
 function record(current,name,details={}){report.cases.push({name,viewport:current.width,passed:true,...details});}
 for(const width of viewports){
  const current=await open(width,{name:'positive-and-expiry'});
  try{
   const row=await scalar(current,0);
   await countIs(current,'',{status:'partial'});
   assert.equal(current.rows().length,1,'two actual count consumers, header and open mobile filter share one scalar');
   assert.deepEqual(row.params,{city,drive:'awd',market:'japan'});
   await respond(row);
   const initial=await countIs(current,'73');
   assert.equal(initial.proof,'japan-admitted-scalar');assert.equal(initial.queryHash,hash(row.key));
   record(current,'hydrated-exact-global-73',{total:73,loaded:24,scalarReads:1,queryHash:initial.queryHash,observedAt:initial.observedAt});
   const firstIds=await ids(current.page);
   await closePanel(current);await current.page.locator('[data-fixture-append]').click();
   await countIs(current,'73',{loaded:48});
   const appended=await ids(current.page);
   assert.equal(new Set(appended).size,48);assert.deepEqual(appended.slice(0,24),firstIds);
   await closePanel(current);
   if(width>=1024){
    await current.page.getByRole('button',{name:'Список',exact:true}).click();
    await current.page.locator('.ac-catalog-list-row').first().waitFor();
    assert.equal(await current.page.locator('.ac-catalog-list-row').count(),48);
    await countIs(current,'73',{loaded:48});
    await current.page.getByRole('button',{name:'Плитка',exact:true}).click();
    await current.page.locator('.ac-catalog-card').first().waitFor();
   }
   assert.equal(current.rows().length,1,'append/view/mobile must reuse the same fresh scalar');
   record(current,'append-24-to-48-and-view-reuse',{total:73,loaded:48,scalarReads:1,prefixPreserved:true});
   await current.page.clock.fastForward(30*60_000+100);
   await settled(current);
   report.expiryObservations.push({viewport:width,scalarReads:current.rows().length,
    ...await primary(current.page).evaluate(node=>({status:node.dataset.japanCountStatus,
     text:node.querySelector('[data-japan-count-label]')?.textContent,loaded:node.dataset.japanLoadedCount,
     observedAt:node.dataset.japanCountObservedAt,clockNow:new Date().toISOString()}))});
   const expired=await scalar(current,1);
   assert.equal(expired.key,row.key);await respond(expired,73,503);
   await countIs(current,'73',{status:'stale',loaded:48,total:null});
   await settled(current);await current.page.clock.fastForward(60_000);await settled(current);
   assert.equal(current.rows().length,2,'expiry makes one coalesced recovery; refusal does not loop');
   assert.deepEqual(await ids(current.page),appended);
   record(current,'expiry-failed-refresh-keeps-cards-and-original-date',{displayedRetainedTotal:73,exactTotal:null,
    loaded:48,scalarReads:2,originalObservedAt:observedAt,noLoadedCountSubstitution:true});
  }finally{await current.context.close();}
  const switched=await open(width,{name:'late-query-and-city'});
  try{
   const old=await scalar(switched,0);
   await switched.page.evaluate(href=>window.__japanScalarCount.navigate(href),route(secondCity));
   const next=await scalar(switched,1);assert.notEqual(next.key,old.key);
   await respond(next,89);const fresh=await countIs(switched,'89');
   await respond(old,73);await settled(switched);await countIs(switched,'89');
   assert.equal(fresh.queryHash,hash(next.key));
   assert.equal(await switched.page.locator('[data-fixture-city]').getAttribute('data-fixture-city'),secondCity);
   record(switched,'late-city-reply-isolated',{currentCity:secondCity,currentTotal:89,lateOtherCityTotal:73,scalarReads:2});
   await closePanel(switched);
   await switched.page.evaluate(href=>window.__japanScalarCount.navigate(href),route(secondCity,'fwd'));
   const unsupported=await scalar(switched,2);await respond(unsupported,73,503);
   await countIs(switched,'',{status:'partial'});await settled(switched);
   assert.equal(await switched.page.locator('[data-fixture-drive]').getAttribute('data-fixture-drive'),'fwd');
   assert.equal(switched.rows().length,3);
   record(switched,'failed-other-drive-keeps24-with-unknown-total',{loaded:24,total:null,scalarReads:3,noLoadedCountSubstitution:true});
   await closePanel(switched);
   await switched.page.goBack();await countIs(switched,'89');
   await closePanel(switched);
   await switched.page.goBack();await countIs(switched,'73');await settled(switched);
   assert.equal(switched.rows().length,3,'Back uses only the correct original query cache');
   record(switched,'back-restores-query-local-counts',{restoredCity:city,restoredTotal:73,scalarReads:3});
  }finally{await switched.context.close();}
  const zero=await open(width,{loaded:0,name:'known-zero'});
  try{
   const row=await scalar(zero,0),body=await respond(row,0);
   assert.equal(body.total,0);assert.equal(body.countIncomplete,false);assert.deepEqual(body.items,[]);
   const shown=await countIs(zero,'0',{loaded:0});assert.equal(shown.proof,'japan-admitted-scalar');
   assert.equal(zero.rows().length,1);await settled(zero);
   record(zero,'numeric-zero-remains-zero-with-empty-list',{total:0,loaded:0,scalarReads:1});
  }finally{await zero.context.close();}
  for(const invalid of [null,'not-a-number']){
   const current=await open(width,{name:invalid===null?'null-scalar':'invalid-scalar'});
   try{
    const row=await scalar(current,0),before=await ids(current.page),body=await respond(row,invalid);
    assert.notEqual(body.total,0,'NULL or invalid scalar cannot become zero');
    await countIs(current,'',{status:'partial'});await settled(current);
    assert.deepEqual(await ids(current.page),before);await current.page.clock.fastForward(60_000);await settled(current);
    assert.equal(current.rows().length,1,'unavailable scalar does not cause a retry loop');
    record(current,invalid===null?'null-scalar-preserves24-with-unknown':'invalid-scalar-preserves24-with-unknown',{total:null,loaded:24,scalarReads:1});
   }finally{await current.context.close();}
  }
  const mismatch=await open(width,{name:'mismatched-request-hash'});
  try{
   const row=await scalar(mismatch,0),before=await ids(mismatch.page);
   await respond(row,73,200,{...row.params,city:secondCity});
   await countIs(mismatch,'',{status:'partial'});await settled(mismatch);
   assert.deepEqual(await ids(mismatch.page),before);assert.equal(mismatch.rows().length,1);
   record(mismatch,'mismatched-request-hash-is-rejected',{loaded:24,total:null,scalarReads:1});
  }finally{await mismatch.context.close();}
  const ssr=await open(width,{ssr:true,name:'ssr-exact'});
  try{
   await countIs(ssr,'73');await closePanel(ssr);
   await ssr.page.locator('[data-fixture-append]').click();await countIs(ssr,'73',{loaded:48});await settled(ssr);
   assert.equal(ssr.rows().length,0,'a valid actual-parser SSR proof needs no client scalar');
   record(ssr,'ssr-proof-hydrates-and-appends-without-duplicate-scalar',{total:73,loaded:48,scalarReads:0});
  }finally{await ssr.context.close();}
 }
 assert.equal(report.externalRequests,0);assert.deepEqual(report.unexpectedRequests,[]);assert.equal(report.listRequests,0);
 assert.equal(report.cases.length,22);assert.equal(report.screenshots.length,0);report.passed=true;
}catch(error){report.error=String(error?.stack||error);process.exitCode=1;}
finally{
 await browser?.close();for(const row of scalarReads)if(!row.replied){row.res.destroy();row.replied=true;}
 if(server)await new Promise(resolve=>server.close(resolve));
 fs.mkdirSync(path.dirname(reportPath),{recursive:true});fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
 mock.timers.reset();fs.rmSync(temporary,{recursive:true,force:true});
 console.log(JSON.stringify({passed:report.passed,report:reportPath,cases:report.cases.length,scalarRequests:report.scalarRequests.length,error:report.error}));
}
