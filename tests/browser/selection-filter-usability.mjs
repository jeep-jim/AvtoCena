import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='artifacts/selection-filter-usability';fs.mkdirSync(out,{recursive:true});
const git=ref=>execFileSync('git',['rev-parse',ref],{encoding:'utf8'}).trim();
const workingTreeClean=execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim()===''&&execFileSync('git',['ls-files','--others','--exclude-standard','--','.',':(top,exclude)artifacts/**'],{encoding:'utf8'}).trim()==='';
const report={version:1,kind:'selection-filter-usability-browser-v1',passed:false,source:{runtimeSha:git('HEAD'),runtimeTreeSha:git('HEAD^{tree}')},workingTreeClean,startedAt:new Date().toISOString(),finishedAt:null,cases:[],screenshots:[],pageErrors:[],externalRequests:[],chassisRequests:[],routerTransport:'fixture',chassisTransport:'fixture-source-codes',liveSupplierTested:false};
const write=()=>fs.writeFileSync(out+'/results.json',JSON.stringify(report,null,2));
const makes=['Alfa Romeo','Audi','BMW','Chevrolet','Daihatsu','Fiat','Ford','Honda','Hyundai','Jaguar','Jeep','Kia','Lexus','Mazda','Mercedes-Benz','MINI','Mitsubishi','Nissan','Peugeot','Porsche','Renault','Skoda','Subaru','Suzuki','Toyota','Volkswagen','Volvo'];
const models={version:1,brands:[['Honda',[]],['Toyota',[]]],models:[['Honda','N BOX',[],1],['Honda','FIT',[],1],['Toyota','AQUA',[],1]],stale:false};
await build({entryPoints:['tests/browser/selection-filter-usability-fixture.tsx'],bundle:true,format:'iife',platform:'browser',jsx:'automatic',outfile:out+'/fixture.js',tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[{name:'fixture-next',setup(b){
 b.onResolve({filter:/^next\/(navigation|link)$/},args=>({path:args.path,namespace:'fixture-next'}));
 b.onLoad({filter:/.*/,namespace:'fixture-next'},args=>({loader:'jsx',resolveDir:process.cwd(),contents:args.path==='next/link'?`import React from 'react';export default function Link({children,...props}){delete props.prefetch;return <a {...props}>{children}</a>}`:`import React from 'react';const subscribe=f=>{addEventListener('fixture:navigate',f);return()=>removeEventListener('fixture:navigate',f)};export const usePathname=()=>React.useSyncExternalStore(subscribe,()=>location.pathname,()=>'/');export const useSearchParams=()=>{const search=React.useSyncExternalStore(subscribe,()=>location.search,()=> '');return React.useMemo(()=>new URLSearchParams(search),[search])};const navigate=url=>{history.pushState({},'',url);dispatchEvent(new Event('fixture:navigate'))};const router={push:navigate,replace:navigate,prefetch(){}};export const useRouter=()=>router;`}));
}}]});
const sources=['apps/web/app/layout.tsx','apps/web/app/(public)/layout.tsx','apps/web/components/layout/RoutePreloader.tsx'].map(file=>({file,text:fs.readFileSync(file,'utf8')}));
const imports=[...new Set(sources.flatMap(({file,text})=>[...text.matchAll(/import\s+["'](\.[^"']+\.css)["']/g)].map(m=>path.resolve(path.dirname(file),m[1]))))];
const inline=sources.flatMap(({text})=>[...text.matchAll(/const (?:publicUiCorrections|publicPageFixes|publicLayoutFixes) = `([\s\S]*?)`;/g)].map(m=>m[1])).join('\n');
// The public header owns the shared dropdown colors in production. Include its
// actual static style block so screenshot evidence has the complete UI skin.
const headerCss=[...fs.readFileSync('apps/web/components/layout/PublicHeader.tsx','utf8').matchAll(/<style jsx global>\{`([\s\S]*?)`\}<\/style>/g)].map(match=>match[1]).join('\n');
assert.ok(headerCss.includes('.ac-filter-dropdown { background:'));
const css=await postcss([tailwindcss({content:['apps/web/components/**/*.tsx','tests/browser/selection-filter-usability-fixture.tsx']}),autoprefixer]).process(imports.map(file=>fs.readFileSync(file,'utf8')).join('\n')+'\n'+headerCss+'\n'+inline,{from:'apps/web/app/globals.css'});fs.writeFileSync(out+'/app.css',css.css);
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{}');return;}
 if(u.pathname.endsWith('.svg')){res.setHeader('Content-Type','image/svg+xml');res.end('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="40"><rect width="64" height="40" rx="4" fill="#657080"/></svg>');return;}
 const file=path.join(out,path.basename(u.pathname));
 if(fs.existsSync(file)&&fs.statSync(file).isFile()){res.setHeader('Content-Type',file.endsWith('.css')?'text/css':file.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(fs.readFileSync(file));return;}
 if(/\.(?:png|webp|jpg|woff2)$/.test(u.pathname)){res.statusCode=404;res.end();return;}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html lang="ru" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
async function shot(page,name){const file=path.join(out,name);await page.screenshot({path:file});const bytes=fs.readFileSync(file);assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');report.screenshots.push({path:name,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length});}
async function formFor(page,width){
 if(width===390){await page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();const form=page.getByRole('dialog',{name:'Фильтры каталога',exact:true});await form.waitFor();return form;}
 const form=page.locator('.ac-catalog-filter-panel');await form.waitFor();return form;
}
async function ready(page){await page.waitForFunction(()=>{const b=document.querySelector('button[aria-label="Открыть фильтры"]');return b&&!b.disabled;});}
async function changeModel(page,form,width,model){
 const input=form.getByRole('searchbox',{name:'Модель автомобиля',exact:true});await input.click();
 if(width===390){const picker=page.getByRole('dialog',{name:'Выбор моделей'});await picker.waitFor();const clear=picker.getByRole('button',{name:'Очистить',exact:true});if(await clear.count())await clear.click();await picker.getByRole('searchbox',{name:'Поиск модели'}).fill(model);await picker.getByRole('button',{name:'Применить',exact:true}).click();}
 else{await input.fill(model);await input.press('Enter');}
 await page.waitForFunction(model=>new URLSearchParams(location.search).get('model')===model,model);
}
try{
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:1000},hasTouch:width===390,isMobile:width===390,serviceWorkers:'block'}),page=await context.newPage();
  let failNext=false,holdNBox=false;const held=[];
  page.on('pageerror',error=>report.pageErrors.push(error.message));
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin&&u.protocol!=='data:'){report.externalRequests.push({origin:u.origin,method:route.request().method()});return route.abort('blockedbyclient');}
   if(u.pathname==='/api/catalog/source-chassis'){
    const model=u.searchParams.get('model');report.chassisRequests.push({width,market:u.searchParams.get('market'),make:u.searchParams.get('make'),model});
    const payload={version:1,codes:model==='FIT'?['GD1','GK5']:['JF1','JF2','JF3'],observedAt:new Date().toISOString(),stale:false,complete:true};
    if(failNext){failNext=false;return route.fulfill({status:503,json:{error:'unavailable'}});}
    if(holdNBox&&model==='N BOX'){await new Promise(resolve=>held.push(async()=>{await route.fulfill({json:payload});resolve();}));return;}
    return route.fulfill({json:payload});
   }
   if(u.pathname==='/api/catalog/brand-counts')return route.fulfill({json:{counts:Object.fromEntries(makes.map(make=>[make,10])),modelCounts:Object.fromEntries(makes.map(make=>[make,2]))}});
   if(u.pathname==='/api/catalog/source-models'||u.pathname==='/api/catalog/models'||u.pathname.includes('model-search'))return route.fulfill({json:models});
   if(u.pathname.startsWith('/api/'))return route.fulfill({json:{count:0,rating:null,items:[],colors:[]}});
   return route.continue();
  });
  const start=()=>origin+'/dealers/fixture?market=japan&make=Honda&model=N+BOX&city='+encodeURIComponent('Новокузнецк');
  try{
   await page.goto(start());await ready(page);let form=await formFor(page,width);
   assert.equal(report.chassisRequests.filter(item=>item.width===width).length,0,'selected model alone must not spend a chassis request');
   if(width===1440){
    await form.getByRole('button',{name:'Выбрать марки автомобилей'}).click();
    await form.locator('.ac-brand-options').waitFor();
    await page.waitForFunction(()=>Number.parseFloat(document.querySelector('.ac-brand-options').parentElement.style.maxHeight)>450);
    const geometry=await form.locator('.ac-brand-options').evaluate(list=>{const menu=list.parentElement,b=menu.getBoundingClientRect(),r=list.getBoundingClientRect(),sidebar=list.closest('.ac-catalog-sidebar').getBoundingClientRect(),panel=list.closest('.ac-catalog-filter-panel').getBoundingClientRect();return {menuHeight:b.height,listHeight:r.height,menuBottom:b.bottom,boundary:Math.min(sidebar.bottom,panel.bottom,innerHeight),scrollable:list.scrollHeight>list.clientHeight,visibleChoices:[...list.querySelectorAll('[data-facet-value]')].filter(item=>{const a=item.getBoundingClientRect();return a.top>=r.top-1&&a.bottom<=r.bottom+1}).length};});
    assert.ok(geometry.menuHeight>450,JSON.stringify(geometry));assert.ok(geometry.listHeight>350,JSON.stringify(geometry));assert.ok(Math.abs(geometry.menuBottom-geometry.boundary)<4,JSON.stringify(geometry));assert.ok(geometry.scrollable);assert.ok(geometry.visibleChoices>=8,JSON.stringify(geometry));
    await shot(page,'desktop-brand-height.png');await page.keyboard.press('Escape');
    report.cases.push({id:'desktop-brand-height',width,geometry,checks:{fillsVisibleFilterColumn:true,moreThanSixChoices:true,scrollable:true,insideViewport:true}});
   }
   const before=await form.locator('.ac-japan-search-fields').boundingBox();
   await form.getByRole('button',{name:'Выбрать код кузова'}).click();await form.getByRole('button',{name:'JF1',exact:true}).waitFor();
   const menu=form.locator('[data-japan-chassis-state]');
   const bounds=await menu.boundingBox(),row=await form.locator('.ac-japan-search-fields').boundingBox();
   assert.ok(Math.abs(bounds.width-row.width)<3,JSON.stringify({bounds,row}));assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width+1);assert.equal(Math.round(row.height),Math.round(before.height),'dropdown must not expand the filter row');
   await shot(page,'japan-codes-'+width+'.png');
   await form.getByRole('button',{name:'JF1',exact:true}).click();await page.waitForFunction(()=>new URLSearchParams(location.search).get('chassis')==='JF1');
   assert.equal(new URL(page.url()).searchParams.get('city'),'Новокузнецк');assert.equal(await form.getByRole('textbox',{name:'Код кузова',exact:true}).inputValue(),'JF1');
   const budget=form.getByRole('textbox',{name:'Цена: до',exact:true});await budget.fill('2500000');await budget.press('Tab');await page.waitForFunction(()=>new URLSearchParams(location.search).get('budget')==='2500000');assert.equal(new URL(page.url()).searchParams.get('chassis'),'JF1');
   await changeModel(page,form,width,'FIT');assert.equal(new URL(page.url()).searchParams.has('chassis'),false);assert.equal(await form.getByRole('textbox',{name:'Код кузова',exact:true}).inputValue(),'');
   await form.getByRole('button',{name:'Выбрать код кузова'}).click();await form.getByRole('button',{name:'GK5',exact:true}).click();await page.waitForFunction(()=>new URLSearchParams(location.search).get('chassis')==='GK5');
   await form.getByRole('button',{name:'Выбрать марки автомобилей'}).click();await form.locator('[data-facet-value="Toyota"]').click();await page.waitForFunction(()=>new URLSearchParams(location.search).get('make')?.includes('Toyota'));
   assert.equal(new URL(page.url()).searchParams.has('chassis'),false);assert.equal(new URL(page.url()).searchParams.has('model'),false);
   report.cases.push({id:'chassis-selection-'+width,width,checks:{modelScopedLazyRequest:true,exactCodeInChassisQuery:true,cityPreserved:true,unrelatedFilterKeepsCode:true,modelChangeClearsCode:true,makeChangeClearsCode:true,fullRowDropdown:true,noLayoutExpansion:true}});

   await page.goto(start());await ready(page);form=await formFor(page,width);holdNBox=true;
   await form.getByRole('button',{name:'Выбрать код кузова'}).click();await page.waitForFunction(()=>document.querySelector('[data-japan-chassis-state="loading"]'));
   await changeModel(page,form,width,'FIT');await form.getByRole('button',{name:'Выбрать код кузова'}).click();await form.getByRole('button',{name:'GK5',exact:true}).waitFor();
   assert.equal(held.length,1);await held.shift()();holdNBox=false;await page.waitForTimeout(60);
   assert.equal(await form.getByRole('button',{name:'JF1',exact:true}).count(),0);assert.equal(await form.getByRole('button',{name:'GK5',exact:true}).count(),1);
   report.cases.push({id:'chassis-stale-response-'+width,width,checks:{oldModelResponseIgnored:true,currentModelChoicesRetained:true}});

   await page.goto(start().replace('N+BOX','FIT'));await ready(page);form=await formFor(page,width);failNext=true;
   await form.getByRole('button',{name:'Выбрать код кузова'}).click();await form.getByRole('button',{name:'Не удалось загрузить. Повторить',exact:true}).waitFor();
   await form.getByRole('textbox',{name:'Код кузова',exact:true}).fill('gk5');await page.waitForFunction(()=>new URLSearchParams(location.search).get('chassis')==='GK5');
   await form.getByRole('button',{name:'Не удалось загрузить. Повторить',exact:true}).click();await form.getByRole('button',{name:'GK5',exact:true}).waitFor();
   await shot(page,'manual-fallback-'+width+'.png');
   await form.getByRole('button',{name:'GK5',exact:true}).click();
   const market=form.locator('input[name="market"]').locator('..');await market.locator(':scope > button').click();await market.getByRole('button',{name:'Япония · Аукционы',exact:true}).last().click();await market.getByRole('button',{name:'Китай',exact:true}).click();await page.waitForFunction(()=>location.pathname==='/cars/china'||new URLSearchParams(location.search).get('market')==='china');
   assert.equal(new URL(page.url()).searchParams.has('chassis'),false);assert.equal(await form.getByRole('textbox',{name:'Код кузова',exact:true}).count(),0);
   report.cases.push({id:'manual-and-source-'+width,width,checks:{failureOffersManualEntry:true,manualCodeStillApplies:true,retryFetchesAgain:true,sourceChangeClearsCode:true,nonJapanFieldAbsent:true}});

   for(const url of ['/cars/japan?make=Honda','/cars/china?make=Honda&model=N+BOX','/cars/green?make=Honda&model=N+BOX']){
    const count=report.chassisRequests.length;await page.goto(origin+url);await ready(page);form=await formFor(page,width);
    assert.equal(await form.getByRole('button',{name:'Выбрать код кузова'}).count(),0);
    if(url.includes('/cars/japan'))assert.equal(await form.getByRole('textbox',{name:'Код кузова',exact:true}).count(),1);else assert.equal(await form.getByRole('textbox',{name:'Код кузова',exact:true}).count(),0);
    assert.equal(report.chassisRequests.length,count,'missing model and other sources must not request chassis metadata');
   }
   report.cases.push({id:'chassis-scope-guards-'+width,width,checks:{missingModelNoDirectory:true,chinaNoDirectory:true,greenNoDirectory:true,noBlankScopeRequests:true}});
  }catch(error){report.failure={width,error:String(error)};await shot(page,'failure-'+width+'.png');throw error;}
  finally{for(const release of held)await release();await context.close();write();}
 }
 assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.externalRequests,[]);assert.ok(report.chassisRequests.every(item=>item.market==='japan'&&item.make&&item.model));report.passed=true;
}finally{report.finishedAt=new Date().toISOString();write();await browser.close();await new Promise(resolve=>server.close(resolve));}
console.log(JSON.stringify({passed:report.passed,cases:report.cases.length,screenshots:report.screenshots.length,report:out+'/results.json'}));
