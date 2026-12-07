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
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'japan-shared-links-'));
const reportPath=process.env.JAPAN_SHARED_REPORT||'artifacts/japan-shared-links/report.json';
const screenshotDirectory=process.env.JAPAN_SHARED_SCREENSHOTS||path.dirname(reportPath);
const baselineRef=process.env.JAPAN_SHARED_BASELINE_REF||null;
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const viewports=[390,1280];
const screenshotFields={market:'japan',make:'Honda',model:'STEP WAGON',chassis:'RP7',auctionGrade:'3.5|4|5|4.5',mileageTo:'60000',engineTo:'1500',sort:'totalRub',city:'Владивосток'};
const legacyPath='/cars/japan/Honda/STEP%20WAGON?chassis=RP7&auctionGrade=3.5%257C4%257C5%257C4.5&mileageTo=60000&engineTo=1500&sort=totalRub&city='+encodeURIComponent('Владивосток');
const multipleFields={...screenshotFields,chassis:'RP6|RP7',model:'STEP WAGON|FREED',fuel:'petrol|diesel',transmission:'automatic|cvt',drive:'awd|fwd',bodyType:'minivan|van',sort:'year,totalRub',yearFrom:'2020',yearTo:'2026'};
const multipleQuery=new URLSearchParams(multipleFields);
for(const key of ['chassis','model','fuel','transmission','drive','bodyType','auctionGrade'])multipleQuery.set(key,multipleFields[key].replaceAll('|','%7C'));
multipleQuery.set('sort','year%2CtotalRub');
const cases=[
 {name:'legacy-screenshot-link',route:legacyPath,fields:screenshotFields},
 {name:'canonical-query-link',route:'/cars?'+new URLSearchParams(screenshotFields),fields:screenshotFields},
 {name:'legacy-multiple-filters',route:'/cars?'+multipleQuery,fields:multipleFields},
];
const report={version:1,kind:'japan-shared-links-browser-v1',mode:'controlled-runtime-fixture',runtimeSha:git('rev-parse','HEAD'),runtimeTree:git('rev-parse','HEAD^{tree}'),runtimeDirty:Boolean(git('status','--porcelain','--','apps/web','tests/browser/japan-shared-links-fixture.tsx','tests/browser/japan-shared-links.mjs')),baselineRef,passed:false,viewports,themes:['light','dark'],cases:[],checks:{legacyUrl:false,canonicalUrl:false,filterRoundTrip:false,grades:false,city:false,selectionTarget:false,multiValueFilters:false,filterTextContrast:false,multiChassis:false},externalRequests:0,screenshots:[],scope:'Actual CatalogFilters/CatalogSidebar SSR, hydration, grade and multiple chassis interactions, anonymous URL reload, selectionQuery/selectionTarget, and computed control contrast with production CSS; controlled transport; no supplier reads, catalog result acceptance, or production verification.'};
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
  ?`const router={push(href){window.__japanSharedLinks.navigate(href)},replace(href){history.replaceState(null,'',href)}};export const useRouter=()=>router;export const usePathname=()=>typeof location==='undefined'?null:location.pathname;export const useSearchParams=()=>new URLSearchParams(typeof location==='undefined'?'':location.search);`
  :`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`}));
}};
const common={bundle:true,jsx:'automatic',tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"'},plugins:[historical,next]};
const readSource=file=>baselineRef?execFileSync('git',['show',`${baselineRef}:${path.relative(process.cwd(),file)}`],{encoding:'utf8'}):fs.readFileSync(file,'utf8');
// Layout width alone is synthetic. All field, text and theme paints are loaded
// in the application's root/public import order, including its inline fixes.
const style='main.ac-catalog-shell{width:min(1200px,calc(100% - 32px));margin:auto}h1{font-size:24px}';
let server,browser;
try{
 await build({...common,entryPoints:['tests/browser/japan-shared-links-fixture.tsx'],platform:'browser',format:'iife',outfile:path.join(temporary,'fixture.js')});
 await build({...common,stdin:{contents:`import React from 'react';import {renderToString} from 'react-dom/server';import {JapanSharedLinksFixture} from './tests/browser/japan-shared-links-fixture';import {catalogRouteParams} from './apps/web/lib/catalog/catalog-routes';export const render=initial=>renderToString(React.createElement(JapanSharedLinksFixture,{initial}));export const parameters=url=>({...Object.fromEntries(new URL(url,'http://fixture').searchParams),...catalogRouteParams(new URL(url,'http://fixture').pathname)});`,resolveDir:process.cwd(),loader:'tsx'},platform:'node',format:'cjs',outfile:path.join(temporary,'server.cjs')});
 const {render,parameters}=require(path.join(temporary,'server.cjs'));
 // This real SSR check also establishes the pre-fix failure without a browser
 // executable. It is never reported as a successful browser run on its own.
 const legacyMarkup=render(parameters(legacyPath));
 const ssrGrades=legacyMarkup.match(/<input\b[^>]*name="auctionGrade"[^>]*value="([^"]*)"/)?.[1];
 assert.equal(ssrGrades,'3.5|4|5|4.5','legacy screenshot URL must restore all four grades in actual server-rendered CatalogFilters');
 report.ssrLegacyGrades=true;
 const sources=['apps/web/app/layout.tsx','apps/web/app/(public)/layout.tsx'].map(file=>({file,text:readSource(path.resolve(file))}));
 const imports=sources.flatMap(({file,text})=>[...text.matchAll(/import\s+["'](\.[^"']+\.css)["']/g)].map(match=>path.resolve(path.dirname(file),match[1])));
 const inlineStyle=text=>[...text.matchAll(/const (?:publicUiCorrections|publicPageFixes|publicVisualFixes) = `([\s\S]*?)`;/g)].map(match=>match[1]);
 const headerStyles=[...readSource(path.resolve('apps/web/components/layout/PublicHeader.tsx')).matchAll(/<style jsx global>\{`([\s\S]*?)`\}<\/style>/g)].map(match=>match[1]);
 assert.equal(headerStyles.length,1,'actual PublicHeader global filter paints must be included');
 const inline=[...inlineStyle(sources[0].text),...headerStyles,...inlineStyle(readSource(path.resolve('apps/web/app/(public)/template.tsx'))),...inlineStyle(sources[1].text)].join('\n');
 const css=await postcss([tailwindcss({content:['apps/web/components/catalog/**/*.{ts,tsx}','apps/web/components/ui/PublicSheet.tsx','apps/web/components/home/CitySelector.tsx','tests/browser/japan-shared-links-fixture.tsx']}),autoprefixer]).process(imports.map(readSource).join('\n')+'\n'+inline,{from:'apps/web/app/globals.css'});
 fs.writeFileSync(path.join(temporary,'app.css'),css.css);
 server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://fixture');
  if(url.pathname==='/fixture.js'){res.setHeader('Content-Type','application/javascript');res.end(fs.readFileSync(path.join(temporary,'fixture.js')));return;}
  if(url.pathname==='/app.css'||url.pathname==='/fixture.css'){res.setHeader('Content-Type','text/css');res.end(fs.readFileSync(path.join(temporary,path.basename(url.pathname))));return;}
  if(url.pathname==='/api/catalog/source-chassis'){
   const models=(url.searchParams.get('model')||'').split('|');
   const codes=url.searchParams.get('market')==='japan'&&url.searchParams.get('make')==='Honda'
    ?[...(models.includes('STEP WAGON')?Array.from({length:8},(_,index)=>(index===6?'rp':'RP')+(index+1)):[]),...(models.includes('FREED')?['GB5','GB6']:[])]:[];
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify({version:1,codes,observedAt:new Date().toISOString(),stale:false,complete:true}));return;
  }
  if(url.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({counts:{},modelCounts:{},items:[],models:[]}));return;}
  const initial=parameters(url.href);
  const markup=render(initial).replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g,(_all,open,css,close)=>open+css.replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&amp;/g,'&')+close);
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.end(`<!doctype html><html lang="ru" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script>document.documentElement.dataset.theme=localStorage.getItem('avtocena_theme')==='dark'?'dark':'light'</script><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"><style>${style}</style></head><body><div id="root">${markup}</div><script>window.__japanSharedInitial=${JSON.stringify(initial).replace(/</g,'\\u003c')}</script><script defer src="/fixture.js"></script></body></html>`);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin=`http://127.0.0.1:${server.address().port}`;
 const systemChrome='/usr/lib/chromium/chromium';
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||(fs.existsSync(systemChrome)?systemChrome:undefined),args:['--no-sandbox']});
 async function open(width,route,theme='light'){
  const context=await browser.newContext({viewport:{width,height:1000},locale:'ru-RU',serviceWorkers:'block'});
  await context.addCookies([{name:'avtocena_city',value:encodeURIComponent('Москва'),url:origin}]);
  await context.addInitScript(theme=>{localStorage.setItem('avtocena_city','Москва');localStorage.setItem('avtocena_theme',theme);},theme);
  const page=await context.newPage(),errors=[],chassisRequests=[];
  page.on('request',request=>{const url=new URL(request.url());if(url.pathname==='/api/catalog/source-chassis')chassisRequests.push(Object.fromEntries(url.searchParams));});
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',r=>{
   if(new URL(r.request().url()).origin===origin)return r.continue();
   report.externalRequests++;return r.abort();
  });
  await page.goto(origin+route,{waitUntil:'load'});
  await page.waitForFunction(()=>window.__japanSharedLinks?.ready&&!document.querySelector('button[aria-label="Открыть фильтры"]').disabled);
  let panel=page.locator('.ac-catalog-filter-panel');
  if(width<1024){await page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();panel=page.getByRole('dialog',{name:'Фильтры каталога'});}
  return {context,page,panel,errors,chassisRequests};
 }
 async function assertForm(panel,fields){
  for(const [key,value] of Object.entries(fields)){
   if(key==='city'){assert.equal(await panel.locator('.ac-catalog-city-filter button').getAttribute('aria-label'),'Выбрать город. Сейчас: '+value);continue;}
   if(key==='sort')continue; // The real URL and selection helper assert sort below.
   assert.equal(await panel.locator(`[name="${key}"]`).first().inputValue(),value,`restored ${key}`);
  }
 }
 async function assertHealthy(test){assert.deepEqual(test.errors,[]);assert.deepEqual(await test.page.evaluate(()=>window.__japanSharedLinks.errors),[]);}
 async function screenshot(test,name){
  fs.mkdirSync(screenshotDirectory,{recursive:true});
  const filename=path.join(screenshotDirectory,name+'.png');
  await test.page.screenshot({path:filename,fullPage:true});
  report.screenshots.push({path:filename,sha256:createHash('sha256').update(fs.readFileSync(filename)).digest('hex'),bytes:fs.statSync(filename).size});
 }
 async function contrast(control){
  return control.evaluate(node=>{
   const rgba=value=>{const srgb=value.match(/^color\(srgb\s+([^)]+)\)$/),match=srgb||value.match(/^rgba?\(([^)]+)\)$/);if(!match)throw Error('Unsupported computed color: '+value);const parts=match[1].trim().split(/[\s,/]+/).map(Number),scale=srgb?255:1;return [parts[0]*scale,parts[1]*scale,parts[2]*scale,parts[3]??1];};
   const over=(foreground,background)=>foreground.slice(0,3).map((value,index)=>value*foreground[3]+background[index]*(1-foreground[3]));
   const parents=[];for(let element=node;element;element=element.parentElement)parents.push(rgba(getComputedStyle(element).backgroundColor));
   let background=[255,255,255];for(const color of parents.reverse())background=over(color,background);
   const computed=getComputedStyle(node),paint=computed.webkitTextFillColor||computed.color;
   const foreground=over(rgba(paint),background);
   const luminance=color=>color.map(value=>value/255).map(value=>value<=.04045?value/12.92:Math.pow((value+.055)/1.055,2.4)).reduce((value,part,index)=>value+part*[.2126,.7152,.0722][index],0);
   const front=luminance(foreground),back=luminance(background),rect=node.getBoundingClientRect();
   return {color:computed.color,textFill:paint,background,ratio:(Math.max(front,back)+.05)/(Math.min(front,back)+.05),width:rect.width,height:rect.height,value:node instanceof HTMLInputElement?node.value:node.textContent?.trim()};
  });
 }
 async function waitChassis(test,value){
  await test.page.waitForFunction(value=>new URLSearchParams(location.search).get('chassis')===value&&document.querySelector('.ac-catalog-filter-panel').getAttribute('aria-busy')==='false',value);
 }
 async function exerciseMultiChassis(test,width,theme){
  const trigger=test.panel.getByRole('button',{name:'Выбрать код кузова',exact:true});
  await trigger.click();
  const rp6=test.panel.getByRole('checkbox',{name:'RP6',exact:true}),rp7=test.panel.getByRole('checkbox',{name:'RP7',exact:true});
  await rp6.waitFor();assert.equal(await rp6.isChecked(),false);assert.equal(await rp7.isChecked(),true);
  const search=test.panel.getByRole('textbox',{name:'Найти код кузова',exact:true});
  await search.fill('RP6');await rp6.check();
  assert.equal(await trigger.getAttribute('aria-expanded'),'true');assert.equal(await search.inputValue(),'RP6');
  await search.fill('');await waitChassis(test,'RP6|RP7');
  assert.equal(await rp6.isChecked(),true);assert.equal(await rp7.isChecked(),true);
  const displayValue=await test.panel.getByRole('textbox',{name:'Код кузова',exact:true}).inputValue();
  assert.equal(displayValue,'RP6, RP7');
  assert.deepEqual(test.chassisRequests,[{market:'japan',make:'Honda',model:'STEP WAGON'}]);
  const labelMeasurements=[];
  for(const code of ['RP6','RP7']){
   const checkbox=test.panel.getByRole('checkbox',{name:code,exact:true}),label=checkbox.locator('..');
   await checkbox.scrollIntoViewIfNeeded();
   assert.match(await label.getAttribute('class'),/\bis-active\b/);
   const measurement=await contrast(label.locator('span'));
   assert.ok(measurement.width>0&&measurement.height>0&&measurement.ratio>=4.5,`${theme}/${width}/${code} selected label must be readable: ${JSON.stringify(measurement)}`);
   labelMeasurements.push({code,...measurement});
  }
  const selection=await test.page.evaluate(()=>window.__japanSharedLinks.selection());
  assert.equal(selection.query.chassis,'RP6|RP7');assert.equal(new URL(selection.target,origin).searchParams.get('chassis'),'RP6|RP7');
  assert.doesNotMatch(selection.target,/%257c/i);assert.doesNotMatch(test.page.url(),/%257c/i);
  let recipient;
  try{
   recipient=await open(width,test.page.url().slice(origin.length),theme);
   await assertForm(recipient.panel,{...readableFields,chassis:'RP6|RP7'});
   assert.deepEqual(await recipient.page.evaluate(()=>window.__japanSharedLinks.selection()),selection);
   await recipient.panel.getByRole('button',{name:'Выбрать код кузова',exact:true}).click();
   const one=recipient.panel.getByRole('checkbox',{name:'RP6',exact:true}),two=recipient.panel.getByRole('checkbox',{name:'RP7',exact:true});
   await one.waitFor();assert.equal(await one.isChecked(),true);assert.equal(await two.isChecked(),true);
   await one.uncheck();await waitChassis(recipient,'RP7');assert.equal(await two.isChecked(),true);
   assert.equal(await recipient.panel.getByRole('button',{name:'Выбрать код кузова',exact:true}).getAttribute('aria-expanded'),'true');
   await recipient.panel.getByRole('button',{name:'Любой код кузова',exact:true}).click();await waitChassis(recipient,null);
   assert.equal(await one.isChecked(),false);assert.equal(await two.isChecked(),false);
   const beforePartial=recipient.page.url();
   await recipient.panel.getByRole('textbox',{name:'Код кузова',exact:true}).fill('rp6, ');
   await recipient.page.waitForTimeout(900);
   assert.equal(recipient.page.url(),beforePartial,'unfinished manual list must not submit an invalid source request');
   assert.equal(await recipient.panel.locator('input[name="chassis"]').inputValue(),'');
   await recipient.panel.getByRole('textbox',{name:'Код кузова',exact:true}).fill('rp6, rp7');await waitChassis(recipient,'RP6|RP7');
   assert.equal(await recipient.panel.getByRole('textbox',{name:'Код кузова',exact:true}).inputValue(),'RP6, RP7');
   assert.equal(await recipient.panel.locator('input[name="chassis"]').inputValue(),'RP6|RP7');
   assert.equal(await one.isChecked(),true);assert.equal(await two.isChecked(),true);
   await recipient.page.locator('button[aria-label="Убрать Кузов RP6"]:visible').first().click();await waitChassis(recipient,'RP7');
   assert.equal(await recipient.panel.getByRole('textbox',{name:'Код кузова',exact:true}).inputValue(),'RP7');
   await recipient.page.locator('button[aria-label="Убрать STEP WAGON"]:visible').first().click();await waitChassis(recipient,null);
   assert.equal(new URL(recipient.page.url()).searchParams.get('model'),null);
   assert.equal(await recipient.panel.getByRole('button',{name:'Выбрать код кузова',exact:true}).count(),0);
   assert.deepEqual(recipient.chassisRequests,[{market:'japan',make:'Honda',model:'STEP WAGON'}]);
   await assertHealthy(recipient);
  }finally{await recipient?.context.close();}
  return {selectedCodes:['RP6','RP7'],canonicalValue:'RP6|RP7',displayValue,dropdownStayedOpen:true,searchPreserved:true,individuallyRemoved:true,clearRestoresAny:true,manualEntryPreserved:true,unfinishedManualEditNotSubmitted:true,sourceCaseNormalized:true,chipRemovesOnlyOne:true,anonymousRecipient:true,sharedSelection:true,scopePreserved:true,labelMeasurements,passed:true};
 }
 const readableFields={...screenshotFields,lotNumber:'12345',bodyType:'minivan',transmission:'cvt',fuel:'petrol',drive:'awd'};
 const controls=[['chassis','input[aria-label="Код кузова"]'],['lotNumber','input[name="lotNumber"]'],['model','input[aria-label="Модель автомобиля"]'],['mileageTo','input[aria-label="Пробег: до"]'],['engineTo','input[aria-label="Объём двигателя: до"]'],['bodyType','input[name="bodyType"] + button'],['transmission','input[name="transmission"] + button'],['drive','input[name="drive"] + button'],['auctionGrade','button[aria-label="Аукционные оценки"]']];
 for(const width of viewports)for(const theme of report.themes){
  let test;
  try{
   test=await open(width,'/cars?'+new URLSearchParams(readableFields),theme);
   await assertForm(test.panel,readableFields);
   const multiChassis=await exerciseMultiChassis(test,width,theme);
   const measurements=[];
   for(const [field,selector] of controls){
    const control=test.panel.locator(selector).first();
    await control.scrollIntoViewIfNeeded();
    const measurement=await contrast(control);
    assert.ok(measurement.width>0&&measurement.height>0,`${theme}/${width}/${field} is displayed`);
    assert.ok(measurement.value,`${theme}/${width}/${field} is populated`);
    assert.ok(measurement.ratio>=4.5,`${theme}/${width}/${field} contrast ${measurement.ratio.toFixed(2)} must be >=4.5`);
    measurements.push({field,...measurement});
   }
   await test.panel.locator('input[aria-label="Код кузова"]').scrollIntoViewIfNeeded();
   await screenshot(test,`filters-${theme}-${width}`);
   await assertHealthy(test);
   report.cases.push({name:'filter-text-contrast',width,theme,measurements,multiChassis,passed:true});
  }catch(error){report.failure={name:'filter-text-contrast',width,theme};throw error;}
  finally{await test?.context.close();}
 }
 for(const width of viewports)for(const scenario of cases){
  let original,fresh;
  try{
   original=await open(width,scenario.route);
   await assertForm(original.panel,scenario.fields);
   const grades=original.panel.getByRole('button',{name:'Аукционные оценки',exact:true});
   await grades.click();
   for(const grade of ['3.5','4','5','4.5'])assert.equal(await original.panel.getByRole('checkbox',{name:'Оценка '+grade,exact:true}).isChecked(),true);
   if(scenario.name==='legacy-screenshot-link')await screenshot(original,`legacy-restored-${width}`);
   await original.panel.getByRole('checkbox',{name:'Оценка R',exact:true}).check();
   await original.page.waitForFunction(()=>window.__japanSharedLinks.calls.length===1&&document.querySelector('.ac-catalog-filter-panel').getAttribute('aria-busy')==='false');
   const expected={...scenario.fields,auctionGrade:scenario.fields.auctionGrade+'|R'};
   const restored=await original.page.evaluate(()=>window.__japanSharedLinks.parameters());
   for(const [key,value] of Object.entries(expected))assert.equal(restored[key],value,`filter round trip ${key}`);
   assert.doesNotMatch(original.page.url(),/%257C|%252C/i,'navigation must encode list separators only once');
   const selection=await original.page.evaluate(()=>window.__japanSharedLinks.selection());
   for(const [key,value] of Object.entries(expected))assert.equal(selection.query[key],value,`shared selection ${key}`);
   assert.doesNotMatch(selection.target,/%257C|%252C/i,'selection target must encode list separators only once');
   assert.equal(new URL(selection.target,origin).hash,'#catalog');
   const copied=original.page.url().slice(origin.length);
   await assertHealthy(original);
   await original.context.close();original=null;
   // Fresh cookies, localStorage and anonymous context ensure no previous draft
   // repairs the copied URL for the next recipient.
   fresh=await open(width,copied);
   await assertForm(fresh.panel,expected);
   const newSelection=await fresh.page.evaluate(()=>window.__japanSharedLinks.selection());
   assert.deepEqual(newSelection,selection);
   await fresh.panel.getByRole('button',{name:'Аукционные оценки',exact:true}).click();
   assert.equal(await fresh.panel.getByRole('checkbox',{name:'Оценка R',exact:true}).isChecked(),true);
   await fresh.panel.getByRole('checkbox',{name:'Оценка 5',exact:true}).uncheck();
   await fresh.page.waitForFunction(()=>window.__japanSharedLinks.calls.length===1&&document.querySelector('.ac-catalog-filter-panel').getAttribute('aria-busy')==='false');
   assert.equal(new URL(fresh.page.url()).searchParams.get('auctionGrade'),'3.5|4|4.5|R');
   assert.doesNotMatch(fresh.page.url(),/%257C|%252C/i);
   await assertHealthy(fresh);
   if(scenario.name==='legacy-screenshot-link')await screenshot(fresh,`canonical-recipient-${width}`);
   report.cases.push({name:scenario.name,width,ssrAndHydration:true,restoredFields:Object.keys(scenario.fields),addedGrade:'R',removedGrade:'5',anonymousRecipient:true,navigationCount:2,passed:true});
  }catch(error){report.failure={name:scenario.name,width};throw error;}
  finally{await original?.context.close();await fresh?.context.close();}
 }
 assert.equal(report.externalRequests,0);
 for(const key of Object.keys(report.checks))report.checks[key]=true;
 report.passed=true;
}catch(error){report.error=String(error.stack||error);process.exitCode=1;}
finally{
 await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));
 fs.mkdirSync(path.dirname(reportPath),{recursive:true});
 fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));
 fs.rmSync(temporary,{recursive:true,force:true});
}
