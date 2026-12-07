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
const out='artifacts/japan-chassis-reliability';fs.mkdirSync(out,{recursive:true});
const git=ref=>execFileSync('git',['rev-parse',ref],{encoding:'utf8'}).trim();
const workingTreeClean=execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim()===''&&execFileSync('git',['ls-files','--others','--exclude-standard','--','.',':(top,exclude)artifacts/**'],{encoding:'utf8'}).trim()==='';
const report={version:1,kind:'japan-chassis-reliability-browser-v1',passed:false,source:{runtimeSha:git('HEAD'),runtimeTreeSha:git('HEAD^{tree}')},workingTreeClean,startedAt:new Date().toISOString(),finishedAt:null,cases:[],screenshots:[],pageErrors:[],externalRequests:[],chassisRequests:[],routerTransport:'fixture',chassisTransport:'fixture-source-codes',cardTransport:'actual-catalog-card-with-fixture-offers',liveSupplierTested:false};
const write=()=>fs.writeFileSync(out+'/results.json',JSON.stringify(report,null,2));
const publicOffers=JSON.parse(execFileSync(process.execPath,['--import','tsx','--import','./tests/helpers/offline-fetch.mjs','--input-type=module','-e',
 'import {japanChassisPublicFixtureOffers} from "./tests/helpers/japan-chassis-public-offers.ts";process.stdout.write(JSON.stringify(japanChassisPublicFixtureOffers()));'],{encoding:'utf8'}));
const serializedPublicOffers=JSON.stringify(publicOffers).replace(/</g,'\\u003c');
const makes=['Alfa Romeo','Audi','BMW','Chevrolet','Daihatsu','Fiat','Ford','Honda','Hyundai','Jaguar','Jeep','Kia','Lexus','Mazda','Mercedes-Benz','MINI','Mitsubishi','Nissan','Peugeot','Porsche','Renault','Skoda','Subaru','Suzuki','Toyota','Volkswagen','Volvo'];
const models={version:1,brands:[['Honda',[]],['Toyota',[]]],models:[['Honda','N BOX',[],1],['Honda','FIT',[],1],['Toyota','AQUA',[],1]],stale:false};
await build({entryPoints:['tests/browser/japan-chassis-reliability-fixture.tsx'],bundle:true,format:'iife',platform:'browser',jsx:'automatic',outfile:out+'/fixture.js',tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[{name:'fixture-next',setup(b){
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
const css=await postcss([tailwindcss({content:['apps/web/components/**/*.tsx','tests/browser/japan-chassis-reliability-fixture.tsx']}),autoprefixer]).process(imports.map(file=>fs.readFileSync(file,'utf8')).join('\n')+'\n'+headerCss+'\n'+inline,{from:'apps/web/app/globals.css'});fs.writeFileSync(out+'/app.css',css.css);
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://fixture');
 if(u.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');res.end('{}');return;}
 if(u.pathname.endsWith('.svg')){res.setHeader('Content-Type','image/svg+xml');res.end('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="40"><rect width="64" height="40" rx="4" fill="#657080"/></svg>');return;}
 const file=path.join(out,path.basename(u.pathname));
 if(fs.existsSync(file)&&fs.statSync(file).isFile()){res.setHeader('Content-Type',file.endsWith('.css')?'text/css':file.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(fs.readFileSync(file));return;}
 if(/\.(?:png|webp|jpg|woff2)$/.test(u.pathname)){res.statusCode=404;res.end();return;}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html lang="ru" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script>window.__japanChassisPublicOffers='+serializedPublicOffers+';</script><script src="/fixture.js"></script></body></html>');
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
  let mode='fail',retryCount=0;const held=[];
  page.on('pageerror',error=>report.pageErrors.push(error.message));
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin&&u.protocol!=='data:'){report.externalRequests.push({origin:u.origin,method:route.request().method()});return route.abort('blockedbyclient');}
   if(u.pathname==='/api/catalog/source-chassis'){
    const model=u.searchParams.get('model');report.chassisRequests.push({width,market:u.searchParams.get('market'),make:u.searchParams.get('make'),model,mode});
    const payload={version:1,codes:model==='FIT'?['GD1','GK5','GS6']:['JF1','JF2','JF3'],observedAt:new Date().toISOString(),stale:false,complete:true};
    if(mode==='fail'||mode==='retry'&&retryCount++===0)return route.fulfill({status:503,json:{error:'directory_unavailable',reason:'visitor_restricted'}});
    if(mode==='partial')return route.fulfill({json:{...payload,codes:[],stale:true,complete:false}});
    if(mode==='hold'){await new Promise(resolve=>held.push(async()=>{await route.fulfill({json:payload});resolve();}));return;}
    return route.fulfill({json:payload});
   }
   if(u.pathname==='/api/catalog/brand-counts')return route.fulfill({json:{counts:Object.fromEntries(makes.map(make=>[make,10])),modelCounts:Object.fromEntries(makes.map(make=>[make,2]))}});
   if(u.pathname==='/api/catalog/source-models'||u.pathname==='/api/catalog/models'||u.pathname.includes('model-search'))return route.fulfill({json:models});
   if(u.pathname.startsWith('/api/'))return route.fulfill({json:{count:0,rating:null,items:[],colors:[]}});
   return route.continue();
  });
  const start=(extra='')=>origin+'/dealers/fixture?market=japan&make=Honda&model=FIT&city='+encodeURIComponent('Новокузнецк')+extra;
  const open=async()=>{await page.goto(start());await ready(page);const form=await formFor(page,width);await form.getByRole('button',{name:'Выбрать код кузова'}).click();return form;};
  const add=(id,checks)=>report.cases.push({id:id+'-'+width,width,checks});
  try{
   mode='fail';const before=report.chassisRequests.length;
   await page.goto(start());await ready(page);let form=await formFor(page,width);
   assert.equal(report.chassisRequests.length,before,'cards must not trigger an extra source request');
   await form.getByRole('button',{name:'Выбрать код кузова'}).click();
   await form.locator('[data-japan-chassis-state="partial"]').waitFor();
   await form.getByRole('checkbox',{name:'GS6',exact:true}).waitFor();
   await form.getByText('Доступны коды из загруженных автомобилей. Полный список может быть шире.',{exact:true}).waitFor();
   await shot(page,'fallback-'+width+'.png');
   await form.getByRole('checkbox',{name:'GS6',exact:true}).click();
   await page.waitForFunction(()=>new URLSearchParams(location.search).get('chassis')==='GS6');
   assert.equal(new URL(page.url()).searchParams.get('city'),'Новокузнецк');
   assert.equal(report.chassisRequests.length,before+1);
   add('visible-card-fallback',{actualCardCodeSelectable:true,noSourceReadOnCardMount:true,refusalKeepsKnownCode:true,partialLabel:true,cityPreserved:true});

   mode='hold';await page.clock.install();const delayedBefore=report.chassisRequests.length;form=await open();
   await form.getByRole('checkbox',{name:'GS6',exact:true}).waitFor();
   assert.equal(held.length,1);await page.clock.fastForward(13000);
   assert.equal(await form.locator('[data-japan-chassis-state="loading"]').count(),1);
   assert.equal(await form.getByRole('button',{name:'Не удалось загрузить. Повторить',exact:true}).count(),0);
   await page.clock.fastForward(20000);
   await form.getByRole('button',{name:'Выбрать код кузова'}).click();
   await form.getByRole('button',{name:'Выбрать код кузова'}).click();
   await form.locator('[data-japan-chassis-state="loading"]').waitFor();
   assert.equal(held.length,1);
   assert.equal(report.chassisRequests.length,delayedBefore+1);
   await held.shift()();
   await form.getByRole('checkbox',{name:'GK5',exact:true}).waitFor();
   assert.equal(await form.locator('[data-japan-chassis-state="ready"]').count(),1);
   add('delayed-directory',{validReplyBeyondTwelveSecondsAccepted:true,knownCodeAvailableWhileLoading:true,oneDirectoryRead:true,pendingReopenReusesRequest:true});

   mode='fail';form=await open();await form.locator('[data-japan-chassis-state="partial"]').waitFor();
   await changeModel(page,form,width,'N BOX');await form.getByRole('button',{name:'Выбрать код кузова'}).click();
   await form.getByRole('checkbox',{name:'JF1',exact:true}).waitFor();await form.locator('[data-japan-chassis-state="partial"]').waitFor();
   assert.equal(await form.getByRole('checkbox',{name:'GS6',exact:true}).count(),0);
   await page.evaluate(()=>window.__chassisHideCards());
   await page.waitForFunction(()=>document.querySelector('[data-japan-chassis-state="unavailable"]'));
   assert.equal(await form.getByRole('checkbox',{name:'JF1',exact:true}).count(),0);
   add('scope-and-unmount',{oldModelCodeAbsent:true,currentModelCodePresent:true,unmountedCardsRemoved:true,noCrossModelFallback:true});

   mode='fail';form=await open();await form.locator('[data-japan-chassis-state="partial"]').waitFor();
   assert.equal(await page.evaluate(()=>window.__japanChassisPublicOffers.every(offer=>['sourceId','operational','vin','frameNumber'].every(field=>!Object.hasOwn(offer,field)))),true);
   for(const code of ['JF1','NHP10','FOREIGN','EXPIRED','FUTURE','CHINA','GREEN','UNATTESTED','UNADMITTED','WITHDRAWN','TAMPERED'])assert.equal(await form.getByRole('checkbox',{name:code,exact:true}).count(),0,code);
   const cardCount=id=>page.locator('article').filter({has:page.locator('a[href*="/cars/offer/'+id+'/"]')}).count();
   for(const id of ['ajes-stats-unadmitted','jptrade-fixture'])assert.equal(await cardCount(id),0,id+' card must not render');
   for(const id of ['ajes-stats-green','ajes-stats-unattested','ajes-stats-tampered'])assert.equal(await cardCount(id),1,id+' must be rejected by the observation rule, not hidden by the card');
   assert.equal(await form.getByRole('checkbox',{name:'GS6',exact:true}).count(),1);
   add('source-and-age',{japanAuctionOnly:true,otherMakeExcluded:true,otherModelExcluded:true,expiredExcluded:true,futureExcluded:true});

   mode='retry';retryCount=0;const retryBefore=report.chassisRequests.length;form=await open();
   await form.getByRole('button',{name:'Загрузить полный список',exact:true}).click();
   await form.getByRole('checkbox',{name:'GK5',exact:true}).waitFor();
   assert.equal(await form.getByText('Доступны коды из загруженных автомобилей. Полный список может быть шире.',{exact:true}).count(),0);
   assert.equal(report.chassisRequests.length,retryBefore+2);
   await shot(page,'ready-'+width+'.png');
   await form.getByRole('checkbox',{name:'GK5',exact:true}).click();await page.waitForFunction(()=>new URLSearchParams(location.search).get('chassis')==='GK5');
   assert.equal(new URL(page.url()).searchParams.get('model'),'FIT');
   add('retry-and-full-metadata',{explicitRetryReadsAgain:true,completeDirectoryAddsCodes:true,partialNoticeClears:true,exactCodeApplied:true});

   mode='partial';await page.goto(start('&case=no-cards'));await ready(page);form=await formFor(page,width);
   await form.getByRole('button',{name:'Выбрать код кузова'}).click();
   await form.getByText('Полный список пока недоступен. Можно ввести код вручную.',{exact:true}).waitFor();
   assert.equal(await form.getByText('Коды не найдены. Можно ввести код вручную.',{exact:true}).count(),0);
   await form.getByRole('textbox',{name:'Код кузова',exact:true}).fill('gs6');
   await page.waitForFunction(()=>new URLSearchParams(location.search).get('chassis')==='GS6');
   add('partial-no-false-empty',{partialNotDeclaredEmpty:true,manualEntryRetained:true,noInventedCode:true});
  }catch(error){report.failure={width,error:String(error)};await shot(page,'failure-'+width+'.png');throw error;}
  finally{for(const release of held)await release().catch(()=>{});await context.close();write();}
 }
 assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.externalRequests,[]);
 assert.ok(report.chassisRequests.every(item=>item.market==='japan'&&item.make==='Honda'&&['FIT','N BOX'].includes(item.model)));
 assert.equal(report.cases.length,12);assert.equal(report.screenshots.length,4);report.passed=true;
}finally{report.finishedAt=new Date().toISOString();write();await browser.close();await new Promise(resolve=>server.close(resolve));}
console.log(JSON.stringify({passed:report.passed,cases:report.cases.length,screenshots:report.screenshots.length,report:out+'/results.json'}));
