import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const out='artifacts/model-suggestions';fs.mkdirSync(out,{recursive:true});
const meta=JSON.parse(fs.readFileSync('apps/web/lib/catalog/model-search-asset.json'));
// Exercise the real picker with a bounded local dictionary. A clean checkout
// does not include the generated encyclopedia asset.
const fixtureDirectory={version:1,brands:[['Toyota',['Тойота']],['Hyundai',['Хендай']]],models:[
 ['Toyota','Corolla',['Королла'],1],['Toyota','Corolla Cross',['Королла Кросс'],1],['Toyota','Camry',['Камри'],1],
 ['Hyundai','ix35',['ix 35'],1],['Hyundai','Kona',[],1],['Haval','H6',[],1],
 ['Kia','Seltos',[],1],['Kia','Rio',[],1],['BMW','X5',[],1],['Audi','A6',[],1],
]};
const koreaModels=JSON.parse(fs.readFileSync('tests/fixtures/korea-kia-models-20261210.json')).models;
await build({entryPoints:['tests/browser/model-suggestions-fixture.tsx'],bundle:true,format:'iife',platform:'browser',jsx:'automatic',outfile:`${out}/app.js`,tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'brand-logo-fixture',setup(b){b.onResolve({filter:/BrandLogoRail$/},()=>({path:'logo',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const BrandLogoVisual=()=>null;'}));}}]});
const css=await postcss([tailwindcss({content:['apps/web/components/catalog/VehicleModelSearch.tsx','apps/web/components/catalog/CatalogBrandMultiSelect.tsx']})]).process('@tailwind base;@tailwind components;@tailwind utilities;',{from:undefined});fs.writeFileSync(`${out}/app.css`,css.css);
const server=http.createServer((req,res)=>{if(req.url.startsWith('/api/catalog/source-models?')){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({version:1,brands:[],models:[]}));return;}if(req.url.startsWith('/api/catalog/models?')){const params=new URL(req.url,'http://fixture').searchParams;assert.equal(params.get('scope'),'inventory');const rows=params.get('market')==='korea'?koreaModels:[['Haval','M6',[],1],['Haval','F7',[],1],['Great Wall','Poer',[],1],['Isuzu','RE-MAX Ruimai',[],1]];const makes=(params.get('make')||'').split(',').filter(Boolean);res.setHeader('Content-Type','application/json');res.end(JSON.stringify({version:1,brands:[],models:params.get('market')==='green'?[]:rows.filter(row=>!makes.length||makes.includes(row[0]))}));return;}if(req.url===meta.asset){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(fixtureDirectory));return;}if(req.url==='/app.js'||req.url==='/app.css'){res.setHeader('Content-Type',req.url.endsWith('.js')?'application/javascript':'text/css');res.end(fs.readFileSync(out+req.url));return;}res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script src="/app.js"></script></body></html>');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
const modelInput=page=>({fill:async text=>{
 const trigger=page.getByRole('searchbox',{name:'Модель автомобиля',exact:true});
 if(await trigger.getAttribute('readonly')!==null){
  const dialog=page.getByRole('dialog',{name:'Выбор моделей'});
  if(!await dialog.isVisible())await trigger.click();
  await dialog.getByRole('searchbox',{name:'Поиск модели',exact:true}).fill(text);
 }else await trigger.fill(text);
}});
const closeMobile=async page=>{if(await page.getByRole('dialog',{name:'Выбор моделей'}).isVisible())await page.getByRole('button',{name:'Закрыть список моделей',exact:true}).click();};
try{for(const width of [390,1440]){
 const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();let directoryRequests=0;const inventoryRequests=new Map();
 page.on('request',request=>{if(request.url().includes('/model-directory.'))directoryRequests++;if(request.url().includes('/api/catalog/models?scope=inventory')){const url=new URL(request.url());const key=url.pathname+url.search;inventoryRequests.set(key,(inventoryRequests.get(key)||0)+1);}});
 await page.goto(`http://127.0.0.1:${server.address().port}`);const input=modelInput(page);
 await input.fill('Corolla Z');const family=page.getByRole('button').filter({has:page.getByText('Corolla',{exact:true})});await family.waitFor();assert.match(await family.textContent(),/Похожая модель/);const cross=page.getByRole('button').filter({has:page.getByText('Corolla Cross',{exact:true})});
 await input.fill('Королла Z');await family.waitFor();await input.fill('Королла Кросс');await cross.waitFor();await page.screenshot({path:`${out}/${width}.png`});await cross.click();assert.match(await page.getByLabel('Выбрано').textContent(),/Toyota \/ Corolla Cross/);
 await closeMobile(page);await page.getByRole('heading',{name:'Поиск модели'}).click();await page.getByRole('button',{name:'Сбросить',exact:true}).click();await input.fill('Corolla Cross');await page.getByRole('button').filter({has:page.getByText('Corolla Cross',{exact:true})}).waitFor();
 const timings=[];for(const q of ['Cor','Corolla Z','Королла Кросс','Corolla']){const at=performance.now();await input.fill(q);await page.getByRole('button',{name:/Corolla/}).first().waitFor();timings.push(performance.now()-at);}
 assert.equal(directoryRequests,1);assert.equal(inventoryRequests.get('/api/catalog/models?scope=inventory'),1);assert.equal([...inventoryRequests.values()].every(count=>count===1),true,'each make/market directory is downloaded once');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await closeMobile(page);await page.getByRole('heading',{name:'Поиск модели'}).click();await page.getByRole('button',{name:'Сбросить',exact:true}).click();
 for(const q of ['M6','Haval M6','Poer','RE-MAX']){
  await input.fill(q);const model=q.includes('M6')?'M6 Haval':q==='Poer'?'Poer Great Wall':'RE-MAX Ruimai Isuzu';
  await page.getByRole('button',{name:model,exact:true}).waitFor();
 }
 await input.fill('Haval M6');await page.getByRole('button',{name:'M6 Haval',exact:true}).click();
 assert.match(await page.getByLabel('Выбрано').textContent(),/Haval \/ M6/);
 await page.getByText('Ищем модель…',{exact:true}).waitFor({state:'hidden'});
 assert.equal([...inventoryRequests.values()].every(count=>count===1),true,'typing and reopening share each make/market inventory download');
 await page.screenshot({path:`${out}/${width}-inventory.png`});
 console.log(JSON.stringify({width,directoryRequests,inventoryRequests:Object.fromEntries(inventoryRequests),inputToSuggestionMs:timings}));await context.close();
}
 // Empty Korean facets still use the local directory without contacting Japan's supplier.
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();let attempts=0;
  await page.route('**/api/catalog/source-models?**',route=>{attempts++;return route.fulfill({status:503,json:{error:'directory_unavailable'}});});
  await page.goto(`http://127.0.0.1:${server.address().port}/?source=korea`);
  await page.getByRole('button',{name:'Hyundai',exact:true}).click();
  await modelInput(page).fill('ix 35');
  const option=page.getByRole('button').filter({has:page.getByText('ix35',{exact:true})});await option.waitFor();
  assert.equal(attempts,0,'Korea must not query the Japanese supplier directory');
  assert.equal(await page.getByRole('button',{name:'Не удалось загрузить все модели. Повторить'}).count(),0);
  await page.getByRole('button',{name:'Закрыть список моделей',exact:true}).click();
  assert.equal(await page.getByLabel('Выбрано').textContent(),'Hyundai / ','collapse must discard unapplied typed text');
  const trigger=page.getByRole('searchbox',{name:'Модель автомобиля',exact:true});
  assert.equal(await trigger.getAttribute('aria-expanded'),'false');
  await trigger.click();
  const reopened=width<1024?page.getByRole('dialog',{name:'Выбор моделей'}).getByRole('searchbox',{name:'Поиск модели',exact:true}):trigger;
  assert.equal(await reopened.inputValue(),'','reopening must not restore discarded typed text');
  await modelInput(page).fill('ix 35');await option.waitFor();
  await page.getByRole('button',{name:'Применить',exact:true}).click();
  assert.match(await page.getByLabel('Выбрано').textContent(),/Hyundai \/ ix35/);
  await page.getByRole('button',{name:'Сбросить',exact:true}).click();
  await modelInput(page).fill('ix 35');await option.waitFor();
  await page.getByRole('button',{name:'Применить',exact:true}).click();
  assert.match(await page.getByLabel('Выбрано').textContent(),/Hyundai \/ ix35/,'typed exact model also selects its unambiguous make');
  assert.equal(attempts,0,'discard, reopen and Apply must not query the Japanese supplier directory for Korea');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.screenshot({path:`${out}/${width}-korea-local-directory.png`});
  console.log(JSON.stringify({width,koreaIndependentDirectory:true,supplierAttempts:attempts}));await context.close();
 }
 // The captured modern Korea directory contains Pride, while the global
 // dictionary contains Rio. Both exact selection and Russian text stay usable.
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();const inventory=[];let suppliers=0;
  page.on('request',request=>{const url=new URL(request.url());if(url.pathname==='/api/catalog/source-models')suppliers++;if(url.pathname==='/api/catalog/models')inventory.push(url.search);});
  const target=`http://127.0.0.1:${server.address().port}/?market=korea&make=Kia`;
  await page.goto(target);await modelInput(page).fill('Rio');
  const pride=()=>page.getByRole('button').filter({has:page.getByText('Pride',{exact:true})});
  const rio=()=>page.getByRole('button').filter({has:page.getByText('Rio',{exact:true})});
  await pride().waitFor();await rio().waitFor();await rio().click();
  assert.equal(await page.getByLabel('Выбрано').textContent(),'Kia / Rio');
  await page.goto(target);await modelInput(page).fill('Рио');await pride().waitFor();await rio().waitFor();
  await page.getByText('Ищем модель…',{exact:true}).waitFor({state:'hidden'});
  await page.screenshot({path:`${out}/${width}-korea-rio.png`});
  await page.getByRole('button',{name:'Применить',exact:true}).click();
  assert.equal(await page.getByLabel('Выбрано').textContent(),'Kia / Рио');
  assert.equal(suppliers,0);assert.equal(inventory.length,2);
  assert(inventory.every(query=>new URLSearchParams(query).get('market')==='korea'&&new URLSearchParams(query).get('make')==='Kia'));
  console.log(JSON.stringify({width,koreaRioPrideDiscovery:true,exactRioSelected:true,russianTextPreserved:true,inventoryRequests:inventory.length,supplierAttempts:suppliers}));
  await context.close();
 }
 // The common picker must recover on every public market, with several makes,
 // and a make change must not retain the previous brand's model selection.
 for(const width of [390,1440])for(const [market,make,model] of [
  ['china','Haval','H6'],['korea','Kia','Seltos'],
  ['uae','BMW','X5'],['europe','Audi','A6'],['georgia','Toyota','Camry'],
 ]){
  const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();
  await page.route('**/api/catalog/**',route=>route.fulfill({status:503,json:{error:'unavailable'}}));
  const facets=['japan','korea'].includes(market)?'&facets=empty':'';
  await page.goto(`http://127.0.0.1:${server.address().port}/?market=${market}${facets}`);
  await page.getByRole('button',{name:'Выбрать марки автомобилей'}).click();
  await page.getByPlaceholder('Найти марку').fill(make);
  await page.locator(`.ac-brand-options [data-facet-value="${make}"]`).click();
  await modelInput(page).fill(model);
  const choice=page.getByRole('button').filter({has:page.getByText(model,{exact:true})});
  await choice.waitFor();await choice.click();
  await page.getByRole('button',{name:'Закрыть список моделей',exact:true}).click();
  assert.equal(await page.getByLabel('Выбрано').textContent(),`${make} / ${model}`);
  await page.getByRole('button',{name:'Выбрать марки автомобилей'}).click();
  await page.getByRole('button',{name:/^Любая марка/}).click();
  await page.getByRole('button',{name:'Выбрать марки автомобилей'}).click();
  await page.getByPlaceholder('Найти марку').fill('Hyundai');
  await page.locator('.ac-brand-options [data-facet-value="Hyundai"]').click();
  assert.equal(await page.getByLabel('Выбрано').textContent(),'Hyundai / ');
  await modelInput(page).fill('Kona');
  await page.getByRole('button').filter({has:page.getByText('Kona',{exact:true})}).waitFor();
  assert.equal(await page.getByRole('button').filter({has:page.getByText(model,{exact:true})}).count(),0,'another make cannot leak into suggestions');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.screenshot({path:`${out}/${width}-${market}-recovery.png`});
  console.log(JSON.stringify({width,market,make,model,recovery:true,makeChangeClearsModel:true}));await context.close();
 }
 // An unreachable dictionary must not hide live inventory or spin forever;
 // retry must replace the rejected shared request.
 const context=await browser.newContext(),page=await context.newPage();
 await page.route('**/model-directory.*.json',route=>route.abort());
 await page.goto(`http://127.0.0.1:${server.address().port}`);
 const input=modelInput(page);
 await input.fill('M6');await page.getByRole('button',{name:'M6 Haval'}).waitFor();
 await page.getByRole('button',{name:'Не удалось загрузить все модели. Повторить'}).waitFor();
 await page.unroute('**/model-directory.*.json');
 await page.getByRole('button',{name:'Не удалось загрузить все модели. Повторить'}).click();
 await input.fill('Corolla Cross');await page.getByRole('button').filter({has:page.getByText('Corolla Cross',{exact:true})}).waitFor();
 await context.close();
 const stalled=await browser.newContext(),stalledPage=await stalled.newPage();
 await stalledPage.route('**/api/catalog/models?scope=inventory',()=>{});
 await stalledPage.goto(`http://127.0.0.1:${server.address().port}`);
 await modelInput(stalledPage).fill('not-a-model');
 await stalledPage.getByRole('button',{name:'Не удалось загрузить все модели. Повторить'}).waitFor({timeout:16000});
 await stalledPage.getByText('Ищем модель…',{exact:true}).waitFor({state:'hidden'});
 await stalled.close();
 console.log('inventory-only models, pickup models, error retry and request deadline passed');
}finally{await browser.close();server.close();}
