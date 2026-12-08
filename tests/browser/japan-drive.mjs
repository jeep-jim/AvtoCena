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
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'japan-drive-'));
const reportPath=process.env.JAPAN_DRIVE_REPORT||'artifacts/japan-drive/report.json';
const screenshotDirectory=process.env.JAPAN_DRIVE_SCREENSHOTS||path.dirname(reportPath);
const baselineRef=process.env.JAPAN_DRIVE_BASELINE_REF||null;
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const viewports=[390,1280];
const CITY='Владивосток';
const AWD_IDS=['rp7','named','description','explicit'];
const FWD_IDS=['rp6','rp8','manual'];
const report={version:1,kind:'japan-drive-browser-v1',mode:'controlled-runtime-fixture',runtimeSha:git('rev-parse','HEAD'),runtimeTree:git('rev-parse','HEAD^{tree}'),runtimeDirty:Boolean(git('status','--porcelain','--','apps/web','tests/browser/japan-drive-fixture.tsx','tests/browser/japan-drive.mjs')),baselineRef,passed:false,viewports,cases:[],checks:{candidateClassification:false,sourcePriority:false,ambiguousUnknown:false,twoWheelExclusion:false,manualPriority:false,noChassis:false,filterRoundTrip:false,sharedUrl:false,city:false,back:false},externalRequests:0,screenshots:[],scope:'Actual CatalogFilters/CatalogSidebar SSR and hydration, anonymous sharing and Back with the actual Japan drive classifier. Synthetic listing identities and rendered fixture cards; no supplier reads, production result acceptance or inventory claims.'};
const historical={name:'exact-baseline-source',setup(builder){
 if(!baselineRef)return;
 builder.onLoad({filter:/\.[cm]?[jt]sx?$/},args=>{
  const relative=path.relative(process.cwd(),args.path);
  if(!relative.startsWith('apps/web/'))return;
  const contents=execFileSync('git',['show',`${baselineRef}:${relative}`],{encoding:'utf8'});
  return {contents,loader:args.path.endsWith('tsx')?'tsx':args.path.endsWith('ts')?'ts':'js',resolveDir:path.dirname(args.path)};
 });
}};
const next={name:'controlled-next-transport',setup(builder){
 builder.onResolve({filter:/^next\/(navigation|link)$/},args=>({path:args.path,namespace:'next-fixture'}));
 builder.onLoad({filter:/.*/,namespace:'next-fixture'},args=>({loader:'js',resolveDir:process.cwd(),contents:args.path.endsWith('navigation')
  ?`const router={push(href){window.__japanDrive.navigate(href)},replace(href){history.replaceState(null,'',href)}};export const useRouter=()=>router;export const usePathname=()=>typeof location==='undefined'?null:location.pathname;export const useSearchParams=()=>new URLSearchParams(typeof location==='undefined'?'':location.search);`
  :`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`}));
}};
const common={bundle:true,jsx:'automatic',tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"'},plugins:[historical,next]};
const readSource=file=>baselineRef?execFileSync('git',['show',`${baselineRef}:${path.relative(process.cwd(),file)}`],{encoding:'utf8'}):fs.readFileSync(file,'utf8');
// Layout width alone is synthetic. All field, text and theme paints are loaded
// in the application's root/public import order, including its inline fixes.
const style='main.ac-catalog-shell{width:min(1200px,calc(100% - 32px));margin:auto}h1{font-size:24px}';
let server,browser;
try{
 await build({...common,entryPoints:['tests/browser/japan-drive-fixture.tsx'],platform:'browser',format:'iife',outfile:path.join(temporary,'fixture.js')});
 await build({...common,stdin:{contents:`import React from 'react';import {renderToString} from 'react-dom/server';import {JapanDriveFixture} from './tests/browser/japan-drive-fixture';import {catalogRouteParams} from './apps/web/lib/catalog/catalog-routes';export const render=initial=>renderToString(React.createElement(JapanDriveFixture,{initial}));export const parameters=url=>({...Object.fromEntries(new URL(url,'http://fixture').searchParams),...catalogRouteParams(new URL(url,'http://fixture').pathname)});`,resolveDir:process.cwd(),loader:'tsx'},platform:'node',format:'cjs',outfile:path.join(temporary,'server.cjs')});
 const {render,parameters}=require(path.join(temporary,'server.cjs'));
 const sources=['apps/web/app/layout.tsx','apps/web/app/(public)/layout.tsx'].map(file=>({file,text:readSource(path.resolve(file))}));
 const imports=sources.flatMap(({file,text})=>[...text.matchAll(/import\s+["'](\.[^"']+\.css)["']/g)].map(match=>path.resolve(path.dirname(file),match[1])));
 const inlineStyle=text=>[...text.matchAll(/const (?:publicUiCorrections|publicPageFixes|publicVisualFixes) = `([\s\S]*?)`;/g)].map(match=>match[1]);
 const headerStyles=[...readSource(path.resolve('apps/web/components/layout/PublicHeader.tsx')).matchAll(/<style jsx global>\{`([\s\S]*?)`\}<\/style>/g)].map(match=>match[1]);
 assert.equal(headerStyles.length,1,'actual PublicHeader global filter paints must be included');
 const inline=[...inlineStyle(sources[0].text),...headerStyles,...inlineStyle(readSource(path.resolve('apps/web/app/(public)/template.tsx'))),...inlineStyle(sources[1].text)].join('\n');
 const css=await postcss([tailwindcss({content:['apps/web/components/catalog/**/*.{ts,tsx}','apps/web/components/ui/PublicSheet.tsx','apps/web/components/home/CitySelector.tsx','tests/browser/japan-drive-fixture.tsx']}),autoprefixer]).process(imports.map(readSource).join('\n')+'\n'+inline,{from:'apps/web/app/globals.css'});
 fs.writeFileSync(path.join(temporary,'app.css'),css.css);
 server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://fixture');
  if(url.pathname==='/fixture.js'){res.setHeader('Content-Type','application/javascript');res.end(fs.readFileSync(path.join(temporary,'fixture.js')));return;}
  if(url.pathname==='/app.css'||url.pathname==='/fixture.css'){res.setHeader('Content-Type','text/css');res.end(fs.readFileSync(path.join(temporary,path.basename(url.pathname))));return;}
  if(url.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({counts:{},modelCounts:{},items:[],models:[]}));return;}
  const initial=parameters(url.href);
  const markup=render(initial).replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g,(_all,open,css,close)=>open+css.replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&amp;/g,'&')+close);
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.end(`<!doctype html><html lang="ru" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script>document.documentElement.dataset.theme=localStorage.getItem('avtocena_theme')==='dark'?'dark':'light'</script><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"><style>${style}</style></head><body><div id="root">${markup}</div><script>window.__japanDriveInitial=${JSON.stringify(initial).replace(/</g,'\\u003c')}</script><script defer src="/fixture.js"></script></body></html>`);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin=`http://127.0.0.1:${server.address().port}`;
 const systemChrome='/usr/lib/chromium/chromium';
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||(fs.existsSync(systemChrome)?systemChrome:undefined),args:['--no-sandbox']});
 async function open(width,route){
  const context=await browser.newContext({viewport:{width,height:1000},locale:'ru-RU',serviceWorkers:'block'});
  await context.addInitScript(city=>{localStorage.setItem('avtocena_city',city);localStorage.setItem('avtocena_theme','light');},CITY);
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',request=>{
   if(new URL(request.request().url()).origin===origin)return request.continue();
   report.externalRequests++;return request.abort();
  });
  await page.goto(origin+route,{waitUntil:'load'});
  await page.waitForFunction(()=>window.__japanDrive?.ready&&!document.querySelector('button[aria-label="Открыть фильтры"]').disabled);
  return {context,page,errors};
 }
 async function panelFor(page,width){
  if(width>=1024)return page.locator('.ac-catalog-filter-panel');
  const dialog=page.getByRole('dialog',{name:'Фильтры каталога'});
  if(!await dialog.isVisible())await page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();
  return dialog;
 }
 async function waitSelection(page,value){
  await page.waitForFunction(value=>new URLSearchParams(location.search).get('drive')===value
   &&document.querySelector('[data-drive-selection]')?.getAttribute('data-drive-selection')===value,value);
 }
 async function ids(page){return page.locator('[data-drive-id]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-drive-id')));}
 async function healthy(test){assert.deepEqual(test.errors,[]);assert.deepEqual(await test.page.evaluate(()=>window.__japanDrive.errors),[]);}
 const initialPath='/cars/japan?city='+encodeURIComponent(CITY);
 for(const width of viewports){
  const current=await open(width,initialPath);
  let recipient;
  try{
   const classification=await current.page.evaluate(()=>window.__japanDrive.classification);
   assert.equal(classification.length,11);
   assert.deepEqual(classification.filter(row=>row.drive==='awd').map(row=>row.id),AWD_IDS);
   assert.deepEqual(classification.filter(row=>row.drive==='fwd').map(row=>row.id),FWD_IDS);
   for(const id of ['unknown','two-wheel','ambiguous','conflict'])assert.equal(classification.find(row=>row.id===id)?.drive,null,id);
   report.classification={cars:11,awd:4,fwd:3};
   for(const key of ['candidateClassification','sourcePriority','ambiguousUnknown','twoWheelExclusion','manualPriority'])report.checks[key]=true;
   let panel=await panelFor(current.page,width);
   await panel.locator('input[name="drive"] + button').click();
   await panel.locator('.ac-filter-dropdown').getByRole('button',{name:'Полный',exact:true}).click();
   await waitSelection(current.page,'awd');
   assert.deepEqual(await ids(current.page),AWD_IDS);
   assert.equal(await panel.locator('input[name="drive"]').inputValue(),'awd');
   for(const key of ['chassis','make','model'])assert.equal(new URL(current.page.url()).searchParams.get(key),null,key+' must not be required');
   assert.equal(new URL(current.page.url()).searchParams.get('city'),CITY);
   report.checks.noChassis=true;report.checks.filterRoundTrip=true;report.checks.city=true;
   await healthy(current);
   report.cases.push({name:'global-drive-control',viewport:width,passed:true,drive:'awd',ids:AWD_IDS,noChassis:true});
   const shared=await current.page.evaluate(()=>window.__japanDrive.selection());
   const target=new URL(shared.target,origin);
   assert.equal(shared.query.drive,'awd');assert.equal(target.searchParams.get('drive'),'awd');
   assert.equal(target.searchParams.get('city'),CITY);assert.equal(target.searchParams.has('chassis'),false);
   assert.doesNotMatch(target.href,/%257c/i);
   recipient=await open(width,target.pathname+target.search);
   await waitSelection(recipient.page,'awd');
   assert.deepEqual(await ids(recipient.page),AWD_IDS);
   const recipientPanel=await panelFor(recipient.page,width);
   assert.equal(await recipientPanel.locator('input[name="drive"]').inputValue(),'awd');
   await healthy(recipient);
   report.checks.sharedUrl=true;
   report.cases.push({name:'shared-link-reload',viewport:width,passed:true,drive:'awd',ids:AWD_IDS,city:CITY});
   await recipient.context.close();recipient=null;
   const previous=current.page.url();
   panel=await panelFor(current.page,width);
   const trigger=panel.locator('input[name="drive"] + button');
   if(await trigger.getAttribute('aria-expanded')!=='true')await trigger.click();
   await panel.locator('.ac-filter-dropdown').getByRole('button',{name:'Передний',exact:true}).click();
   await waitSelection(current.page,'awd|fwd');
   const combined=classification.filter(row=>['awd','fwd'].includes(row.drive)).map(row=>row.id);
   assert.deepEqual(await ids(current.page),combined);
   await current.page.goBack({waitUntil:'domcontentloaded'});
   await waitSelection(current.page,'awd');
   assert.equal(current.page.url(),previous);
   assert.deepEqual(await ids(current.page),AWD_IDS);
   report.checks.back=true;
   await healthy(current);
   report.cases.push({name:'drive-switch-and-back',viewport:width,passed:true,combinedIds:combined,restoredIds:AWD_IDS});
   if(width<1024)await current.page.keyboard.press('Escape');
   fs.mkdirSync(screenshotDirectory,{recursive:true});
   const filename=path.join(screenshotDirectory,'japan-drive-'+width+'.png');
   await current.page.screenshot({path:filename,fullPage:true});
   report.screenshots.push({path:filename,sha256:createHash('sha256').update(fs.readFileSync(filename)).digest('hex'),bytes:fs.statSync(filename).size});
  }finally{await recipient?.context.close();await current.context.close();}
 }
 assert.equal(report.externalRequests,0);assert.equal(report.cases.length,6);assert.equal(report.screenshots.length,2);
 assert.ok(Object.values(report.checks).every(Boolean));report.passed=true;
}catch(error){report.error=String(error?.message||error);process.exitCode=1;}
finally{
 await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));
 fs.mkdirSync(path.dirname(reportPath),{recursive:true});fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
 fs.rmSync(temporary,{recursive:true,force:true});
 console.log(JSON.stringify({passed:report.passed,report:reportPath,cases:report.cases.length,screenshots:report.screenshots.length,error:report.error}));
}
