import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'japan-drive-count-'));
const reportPath=process.env.JAPAN_DRIVE_COUNT_REPORT||'artifacts/japan-drive-count/report.json';
const screenshotDirectory=process.env.JAPAN_DRIVE_COUNT_SCREENSHOTS||path.dirname(reportPath);
const baselineRef=process.env.JAPAN_DRIVE_COUNT_BASELINE_REF||null;
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const viewports=[390,1280],city='Новокузнецк';
const report={version:1,kind:'japan-drive-count-browser-v1',mode:'controlled-runtime-fixture',
 runtimeSha:git('rev-parse','HEAD'),runtimeTree:git('rev-parse','HEAD^{tree}'),
 runtimeDirty:Boolean(git('status','--porcelain','--','apps/web','tests/browser/japan-drive-count-fixture.tsx','tests/browser/japan-drive-count.mjs')),
 baselineRef,passed:false,viewports,cases:[],checks:{sourceTotal:false,unknownTotal:false,exactTotal:false,queryRoundTrip:false,mobileCount:false,gridIcons:false,listIcons:false,accessibleDrive:false},
 externalRequests:0,unexpectedRequests:0,screenshots:[],
 scope:'Actual count, filter, context and CatalogCard components with synthetic source summaries and listing identities. No supplier reads, production observations or inventory claims.'};
const historical={name:'exact-baseline-source',setup(builder){
 if(!baselineRef)return;
 builder.onLoad({filter:/\.[cm]?[jt]sx?$/},args=>{
  const relative=path.relative(process.cwd(),args.path);
  if(!relative.startsWith('apps/web/'))return;
  return {contents:execFileSync('git',['show',`${baselineRef}:${relative}`],{encoding:'utf8'}),loader:args.path.endsWith('tsx')?'tsx':args.path.endsWith('ts')?'ts':'js',resolveDir:path.dirname(args.path)};
 });
}};
const next={name:'controlled-next-transport',setup(builder){
 builder.onResolve({filter:/^next\/(navigation|link)$/},args=>({path:args.path,namespace:'next-fixture'}));
 builder.onLoad({filter:/.*/,namespace:'next-fixture'},args=>({loader:'js',resolveDir:process.cwd(),contents:args.path.endsWith('navigation')
  ?`const router={prefetch(){},push(href){window.__japanDriveCount.navigate(href)},replace(href){history.replaceState(null,'',href)}};export const useRouter=()=>router;export const usePathname=()=>typeof location==='undefined'?null:location.pathname;export const useSearchParams=()=>new URLSearchParams(typeof location==='undefined'?'':location.search);`
  :`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`}));
}};
const common={bundle:true,jsx:'automatic',tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"','process.env':'{}',JAPAN_DRIVE_COUNT_OBSERVED_AT:JSON.stringify(new Date(Date.now()-1_000).toISOString())},plugins:[historical,next]};
const readSource=file=>baselineRef?execFileSync('git',['show',`${baselineRef}:${path.relative(process.cwd(),file)}`],{encoding:'utf8'}):fs.readFileSync(file,'utf8');
let server,browser;
try{
 await build({...common,entryPoints:['tests/browser/japan-drive-count-fixture.tsx'],platform:'browser',format:'iife',outfile:path.join(temporary,'fixture.js')});
 await build({...common,stdin:{contents:`import React from 'react';import {renderToString} from 'react-dom/server';import {JapanDriveCountFixture,parameters} from './tests/browser/japan-drive-count-fixture';export {parameters};export const render=initial=>renderToString(React.createElement(JapanDriveCountFixture,{initial}));`,resolveDir:process.cwd(),loader:'tsx'},platform:'node',format:'cjs',outfile:path.join(temporary,'server.cjs')});
 const {render,parameters}=require(path.join(temporary,'server.cjs'));
 const sources=['apps/web/app/layout.tsx','apps/web/app/(public)/layout.tsx'].map(file=>({file,text:readSource(path.resolve(file))}));
 const imports=sources.flatMap(({file,text})=>[...text.matchAll(/import\s+["'](\.[^"']+\.css)["']/g)].map(match=>path.resolve(path.dirname(file),match[1])));
 const inlineStyle=text=>[...text.matchAll(/const (?:publicUiCorrections|publicPageFixes|publicVisualFixes) = `([\s\S]*?)`;/g)].map(match=>match[1]);
 const headerStyles=[...readSource(path.resolve('apps/web/components/layout/PublicHeader.tsx')).matchAll(/<style jsx global>\{`([\s\S]*?)`\}<\/style>/g)].map(match=>match[1]);
 assert.equal(headerStyles.length,1);
 const inline=[...inlineStyle(sources[0].text),...headerStyles,...inlineStyle(readSource(path.resolve('apps/web/app/(public)/template.tsx'))),...inlineStyle(sources[1].text)].join('\n');
 const css=await postcss([tailwindcss({content:['apps/web/components/catalog/**/*.{ts,tsx}','apps/web/components/ui/PublicSheet.tsx','apps/web/components/home/CitySelector.tsx','tests/browser/japan-drive-count-fixture.tsx']}),autoprefixer]).process(imports.map(readSource).join('\n')+'\n'+inline,{from:'apps/web/app/globals.css'});
 fs.writeFileSync(path.join(temporary,'app.css'),css.css);
 server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://fixture');
  if(['/fixture.js','/fixture.css','/app.css'].includes(url.pathname)){
   res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':'application/javascript');res.end(fs.readFileSync(path.join(temporary,path.basename(url.pathname))));return;
  }
  if(url.pathname.startsWith('/api/')){
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,counts:{},modelCounts:{},items:[],models:[],previews:{},rates:[]}));return;
  }
  if(!url.pathname.startsWith('/cars')){report.unexpectedRequests++;res.statusCode=404;res.end();return;}
  const initial=parameters(url.href);
  const markup=render(initial).replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g,(_all,open,css,close)=>open+css.replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&amp;/g,'&')+close);
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.end(`<!doctype html><html lang="ru" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"><style>main.ac-catalog-shell{width:min(1200px,calc(100% - 32px));margin:auto;padding-top:24px}</style></head><body><div id="root">${markup}</div><script>window.__japanDriveCountInitial=${JSON.stringify(initial).replace(/</g,'\\u003c')}</script><script defer src="/fixture.js"></script></body></html>`);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin=`http://127.0.0.1:${server.address().port}`;
 const systemChrome='/usr/bin/chromium';
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||(fs.existsSync(systemChrome)?systemChrome:undefined),args:['--no-sandbox']});
 async function open(width,route){
  const context=await browser.newContext({viewport:{width,height:1000},locale:'ru-RU',serviceWorkers:'block'});
  await context.addInitScript(city=>{localStorage.setItem('avtocena_city',city);localStorage.setItem('avtocena_theme','light');},city);
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',request=>{
   if(new URL(request.request().url()).origin===origin)return request.continue();
   report.externalRequests++;return request.abort();
  });
  await page.goto(origin+route,{waitUntil:'load'});
  try{await page.waitForFunction(()=>window.__japanDriveCount?.ready&&!document.querySelector('button[aria-label="Открыть фильтры"]').disabled,{},{timeout:10_000});}
  catch(error){throw Error(`${error.message}; fixture=${JSON.stringify(await page.evaluate(()=>({ready:window.__japanDriveCount?.ready,errors:window.__japanDriveCount?.errors,button:document.querySelector('button[aria-label="Открыть фильтры"]')?.outerHTML,text:document.body.innerText.slice(0,1500)})))}; pageErrors=${JSON.stringify(errors)}`);}
  return {context,page,errors};
 }
 async function panelFor(page,width){
  if(width>=1024)return page.locator('.ac-catalog-filter-panel');
  const dialog=page.getByRole('dialog',{name:'Фильтры каталога'});
  if(!await dialog.isVisible())await page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();
  return dialog;
 }
 async function countIs(page,expected){
  await page.waitForFunction(expected=>document.querySelector('[data-japan-count-label]')?.textContent?.replace(/\s/g,'')===expected,expected,{timeout:5_000});
  assert.equal((await page.locator('[data-japan-count-label]').textContent()).replace(/\s/g,''),expected);
 }
 async function mobileCountIs(page,width,expected){
  if(width>=1024)return;
  const panel=await panelFor(page,width);
  await panel.locator('[data-catalog-filter-count-label]').waitFor({state:'attached'});
  await page.waitForFunction(expected=>document.querySelector('[data-catalog-filter-count-label]')?.textContent?.replace(/\s/g,'')===expected,expected);
  assert.equal((await panel.locator('[data-catalog-filter-count-label]').textContent()).replace(/\s/g,''),expected);
 }
 async function select(page,width,label,drive){
  const panel=await panelFor(page,width),trigger=panel.locator('input[name="drive"] + button');
  if(await trigger.getAttribute('aria-expanded')!=='true')await trigger.click();
  await panel.locator('.ac-filter-dropdown').getByRole('button',{name:label,exact:true}).click();
  await page.waitForFunction(drive=>new URLSearchParams(location.search).get('drive')===drive&&document.querySelector('[data-fixture-drive]')?.getAttribute('data-fixture-drive')===drive,drive);
 }
 async function icons(page,view){
  const cards=page.locator(view==='list'?'.ac-catalog-list-row':'.ac-catalog-card');
  assert.equal(await cards.count(),24);
  const chip=cards.first().locator('[data-japan-drive="awd"]');
  assert.equal(await chip.getAttribute('aria-label'),'Привод: полный');
  const drawn=await chip.evaluate(node=>{
   const svg=node.querySelector('svg'),label=[...node.querySelectorAll('span')].find(item=>item.textContent==='полный'&&!item.querySelector('svg'));
   if(!svg||!label)return null;
   const image=svg.getBoundingClientRect(),text=label.getBoundingClientRect(),style=getComputedStyle(svg);
   return {width:image.width,height:image.height,labelLeft:text.left,iconRight:image.right,aligned:Math.abs((image.top+image.height/2)-(text.top+text.height/2))<2,
    rects:svg.querySelectorAll('rect').length,path:svg.querySelector('path')?.getAttribute('d'),hidden:svg.getAttribute('aria-hidden'),stroke:style.stroke,ariaLabel:node.getAttribute('aria-label')};
  });
  assert.ok(drawn,`${view} drivetrain drawing exists`);
  assert.ok(drawn.width>=12&&drawn.height>=12&&drawn.aligned&&drawn.labelLeft>drawn.iconRight,`${view} icon precedes label on one line`);
  assert.equal(drawn.rects,4);assert.equal(drawn.path,'M8.2 6.5h7.6M12 6.5v11M8.2 17.5h7.6');
  assert.equal(drawn.hidden,'true');assert.notEqual(drawn.stroke,'none');
  return drawn;
 }
 const initialPath='/cars/japan?city='+encodeURIComponent(city);
 for(const width of viewports){
  const current=await open(width,initialPath);
  try{
   await countIs(current.page,'600000');await mobileCountIs(current.page,width,'600000');
   report.checks.sourceTotal=true;
   report.cases.push({name:'unfiltered-source-count',viewport:width,passed:true,text:'600000'});
   await select(current.page,width,'Полный','awd');
   await countIs(current.page,'');await mobileCountIs(current.page,width,'');
   const metadata=await current.page.locator('[data-japan-count-status]').evaluate(node=>({status:node.dataset.japanCountStatus,loaded:node.dataset.japanLoadedCount,source:node.dataset.japanSourceTotal,total:node.querySelector('[data-catalog-market-count]')?.getAttribute('data-catalog-market-count')}));
   assert.equal(metadata.status,'partial');assert.equal(metadata.loaded,'24');assert.equal(metadata.source,undefined);assert.equal(metadata.total,undefined);
   report.checks.unknownTotal=true;
   report.cases.push({name:'awd-unknown-count',viewport:width,passed:true,loaded:24,text:'',sourceCandidateCount:600000,status:metadata.status,visibleSourceTotal:metadata.source??null,visibleMarketTotal:metadata.total??null});
   if(width<1024)await current.page.keyboard.press('Escape');
   const grid=await icons(current.page,'grid');
   report.checks.gridIcons=true;report.checks.accessibleDrive=true;
   report.cases.push({name:'grid-drive-icon',viewport:width,passed:true,drawing:grid});
   if(width>=1024){
    await current.page.getByRole('button',{name:'Список',exact:true}).click();
    await current.page.locator('.ac-catalog-list-row').first().waitFor();
    const list=await icons(current.page,'list');report.checks.listIcons=true;
    report.cases.push({name:'list-drive-icon',viewport:width,passed:true,drawing:list});
    await current.page.getByRole('button',{name:'Плитка',exact:true}).click();
   }
   const awdUrl=current.page.url();
   await select(current.page,width,'Передний','awd|fwd');await countIs(current.page,'');
   await current.page.goBack({waitUntil:'domcontentloaded'});
   await current.page.waitForFunction(()=>document.querySelector('[data-fixture-drive]')?.getAttribute('data-fixture-drive')==='awd');
   assert.equal(current.page.url(),awdUrl);await countIs(current.page,'');await mobileCountIs(current.page,width,'');
   await current.page.goBack({waitUntil:'domcontentloaded'});
   await current.page.waitForFunction(()=>document.querySelector('[data-fixture-drive]')?.getAttribute('data-fixture-drive')==='');
   await countIs(current.page,'600000');await mobileCountIs(current.page,width,'600000');
   report.checks.queryRoundTrip=true;
   report.cases.push({name:'filter-switch-and-back',viewport:width,passed:true,restoredSourceCount:600000});
   await current.page.goto(origin+initialPath+'&drive=awd&lotNumber=424242',{waitUntil:'load'});
   await current.page.waitForFunction(()=>window.__japanDriveCount?.ready);
   await countIs(current.page,'3');await mobileCountIs(current.page,width,'3');
   assert.equal(await current.page.locator('.ac-catalog-card').count(),3);
   const exactStatus=await current.page.locator('[data-japan-count-status]').getAttribute('data-japan-count-status');
   const exactMarketTotal=await current.page.locator('[data-catalog-market-count]').getAttribute('data-catalog-market-count');
   assert.equal(exactStatus,'exact');assert.equal(exactMarketTotal,'3');
   assert.equal(new URL(current.page.url()).searchParams.get('city'),city);
   report.checks.exactTotal=true;if(width<1024)report.checks.mobileCount=true;
   report.cases.push({name:'exact-complete-awd-count',viewport:width,passed:true,total:3,loaded:3,status:exactStatus,visibleMarketTotal:exactMarketTotal});
   assert.deepEqual(current.errors,[]);assert.deepEqual(await current.page.evaluate(()=>window.__japanDriveCount.errors),[]);
   if(width<1024)await current.page.keyboard.press('Escape');
   fs.mkdirSync(screenshotDirectory,{recursive:true});
   const filename=path.join(screenshotDirectory,'japan-drive-count-'+width+'.png');
   await current.page.screenshot({path:filename,fullPage:true});
   report.screenshots.push({path:filename,sha256:createHash('sha256').update(fs.readFileSync(filename)).digest('hex'),bytes:fs.statSync(filename).size});
  }finally{await current.context.close();}
 }
 assert.equal(report.externalRequests,0);assert.equal(report.unexpectedRequests,0);
 assert.equal(report.cases.length,11);assert.equal(report.screenshots.length,2);
 assert.ok(Object.values(report.checks).every(Boolean));report.passed=true;
}catch(error){report.error=String(error?.stack||error);process.exitCode=1;}
finally{
 await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));
 fs.mkdirSync(path.dirname(reportPath),{recursive:true});fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
 fs.rmSync(temporary,{recursive:true,force:true});
 console.log(JSON.stringify({passed:report.passed,report:reportPath,cases:report.cases.length,screenshots:report.screenshots.length,error:report.error}));
}
