import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import {createPreparedSavedFixture,savedFixtureOffer,savedFixtureKey} from '../helpers/prepared-saved-calculation-fixture.ts';
import {validateCustomerParameters} from '../../apps/web/lib/catalog/customer-parameters.ts';

const root=process.cwd(),out=path.join(root,'artifacts/prepared-saved-calculation');await fs.mkdir(out,{recursive:true});
const require=createRequire(import.meta.url),playwright=await import(process.env.PLAYWRIGHT_MODULE||require.resolve('playwright'));
const {chromium}=playwright.chromium?playwright:playwright.default;
const fixture=path.join(root,'tests/browser/prepared-saved-calculation-fixture.tsx');
const report={version:1,kind:'prepared-saved-calculation-browser-v1',passed:false,viewports:[390,1440],cases:[],
 fixtureScope:'actual editor, save route, storage CAS and leaf/metadata snapshot reader; synthetic auth/current source/customs, isolated local files; no live account or inventory',
 ordinaryServerPricingCalls:0,ordinaryCalculateRequests:0,rateIndicatorRequests:0,saveRequests:0,editorialRequests:0,explicitCalculateRequests:0,externalRequests:0,pageErrors:[],hydrationErrors:[],serverErrors:[]};
let browser,server,runtime,origin;const started=Date.now(),deadline=setTimeout(()=>{console.error('prepared_saved_fixture_deadline');process.exit(1);},180000);
const requests=[];
const nextFixture={name:'prepared-editorial-navigation',setup(b){b.onResolve({filter:/^next\/(navigation|link)$/},args=>({path:args.path,namespace:'fixture-next'}));b.onLoad({filter:/.*/,namespace:'fixture-next'},args=>({loader:'js',resolveDir:root,contents:args.path.endsWith('navigation')?'export const usePathname=()=>"/cars/europe",useSearchParams=()=>new URLSearchParams();export const useRouter=()=>({prefetch(){},refresh(){if(typeof window!=="undefined")window.location.reload();},push(url){if(typeof window!=="undefined")window.location.assign(url);}});':`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children);}`}));}};
try{
 const bundle=await build({entryPoints:[fixture],bundle:true,write:false,outfile:path.join(out,'fixture.js'),format:'iife',platform:'browser',jsx:'automatic',tsconfig:path.join(root,'apps/web/tsconfig.json'),define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[nextFixture],logLevel:'silent'});
 const client=bundle.outputFiles.find(file=>file.path.endsWith('.js')).text,modules=bundle.outputFiles.find(file=>file.path.endsWith('.css'))?.text||'';
 const css=modules+(await postcss([tailwindcss({content:[fixture,path.join(root,'apps/web/components/catalog/InlineOfferParameters.tsx'),path.join(root,'apps/web/components/catalog/PriceTrend.tsx'),path.join(root,'apps/web/components/catalog/CatalogEditorialEditor.tsx'),path.join(root,'apps/web/components/dealers/DealerColorField.tsx'),path.join(root,'apps/web/components/ui/PublicSheet.tsx')]})]).process(
  '@tailwind base;@tailwind components;@tailwind utilities;:root{--ac-surface:#fff;--ac-surface-2:#edf2f7;--ac-text:#18202b;--ac-muted:#506074;--ac-border:#d4dce6}body{margin:0;font-family:Arial,sans-serif;background:#f3f5f8;color:var(--ac-text)}main{max-width:560px;margin:20px auto;padding:18px;background:#fff}h1{font-size:24px;font-weight:bold;margin-bottom:20px}button{cursor:pointer}summary{cursor:pointer}dialog{color:var(--ac-text)}.ac-price{font-weight:800}.ac-offer-price-panel{padding:16px;border-radius:20px;background:#edf2f7}@media(max-width:600px){main{margin:10px 6px;padding:12px}}',{from:undefined})).css;
 const renderer=await build({stdin:{contents:`import React from 'react';import {renderToString} from 'react-dom/server';import {PreparedSavedCalculationFixture} from ${JSON.stringify(fixture)};export const render=options=>renderToString(React.createElement(PreparedSavedCalculationFixture,{options}));`,resolveDir:root,loader:'tsx'},bundle:true,write:false,outfile:path.join(out,'renderer.cjs'),platform:'node',format:'cjs',packages:'external',jsx:'automatic',tsconfig:path.join(root,'apps/web/tsconfig.json'),plugins:[nextFixture],loader:{'.css':'empty'},logLevel:'silent'});
 const rendererModule={exports:{}};new Function('require','module','exports',renderer.outputFiles.find(file=>file.path.endsWith('.cjs')).text)(require,rendererModule,rendererModule.exports);
 runtime=await createPreparedSavedFixture();
 server=http.createServer(async(request,response)=>{
  try{
   const url=new URL(request.url,'http://fixture'),send=(body,type='application/json',status=200)=>{response.writeHead(status,{'content-type':type,'cache-control':'no-store'});response.end(body);};
   if(url.pathname==='/fixture.js')return send(client,'text/javascript');
   if(url.pathname==='/fixture.css')return send(css,'text/css');
   if(url.pathname==='/favicon.ico'||url.pathname==='/brands/alice.svg'){response.writeHead(204);response.end();return;}
   if(url.pathname==='/api/catalog/rates'){report.rateIndicatorRequests++;return send(JSON.stringify({rates:[]}));}
   if(url.pathname==='/api/catalog/saved-previews')return send(JSON.stringify({previews:{[runtime.state.offer.id]:null}}));
   if(url.pathname===`/api/catalog/offer/${runtime.state.offer.id}/save`&&request.method==='POST'){
    const chunks=[];for await(const chunk of request)chunks.push(chunk);const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const result=await runtime.post(input.draft,input.version),body=await result.text();requests.push({kind:'save',version:input.version,status:result.status,draft:input.draft});report.saveRequests++;
    return send(body,'application/json',result.status);
   }
   if(url.pathname===`/api/catalog/offer/${runtime.state.offer.id}/editorial`&&request.method==='POST'){
    const chunks=[];for await(const chunk of request)chunks.push(chunk);const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const result=await runtime.editorialPost(input);requests.push({kind:'editorial',version:input.version,status:result.status});report.editorialRequests++;return send(await result.text(),'application/json',result.status);
   }
   if(url.pathname===`/api/catalog/offer/${runtime.state.offer.id}/calculate`&&request.method==='POST'){
    const chunks=[];for await(const chunk of request)chunks.push(chunk);const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const result=await runtime.calculatePost(input);
    requests.push({kind:'calculate',draft:input});report.explicitCalculateRequests++;return send(await result.text(),'application/json',result.status);
   }
   if(url.pathname!==`/cars/offer/${runtime.state.offer.id}`)return send('{}','application/json',404);
   const before=runtime.state.pricingCalls,{editor,editorialEditor}=await runtime.render(url.searchParams.get('city')??'Новокузнецк');
   report.ordinaryServerPricingCalls+=runtime.state.pricingCalls-before;
   if(!editor)throw Error('fixture_editor_missing');
   const keys=['calculationUnavailable','estimatedPowerHp','offerId','deliveryMarket','initial','initialCurrencyRate','savedCalculation','canSave','initialScenario','autoCalculate','preparedEuropeCityContext','priceIdentity'];
   const options=Object.fromEntries(keys.map(key=>[key,editor[key]]));options.sourceOffer=(await runtime.api.readPreparedEditorialDetail(runtime.state.current()))?.offer||runtime.state.offer;options.editorialEditor=editorialEditor;if(runtime.state.estimatedPowerHp)options.estimatedPowerHp=runtime.state.estimatedPowerHp;
   const markup=rendererModule.exports.render(options).replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g,(_all,open,body,close)=>open+body.replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&amp;/g,'&')+close);
   return send(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root">${markup}</div><script>window.__preparedSavedOptions=${JSON.stringify(options).replace(/</g,'\\u003c')}</script><script defer src="/fixture.js"></script></body></html>`,'text/html; charset=utf-8');
  }catch(error){report.serverErrors.push(String(error));response.writeHead(500,{'content-type':'application/json'});response.end(JSON.stringify({error:String(error)}));}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin=`http://127.0.0.1:${server.address().port}`;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox','--disable-background-networking']});
 for(const width of report.viewports){
  await fs.rm(path.join(runtime.directory,'data'),{recursive:true,force:true});await fs.mkdir(path.join(runtime.directory,'data'));
  runtime.state.offer=savedFixtureOffer();
  const context=await browser.newContext({viewport:{width,height:1000},locale:'ru-RU',serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',error=>report.pageErrors.push(String(error)));
  await context.route('**/*',route=>{if(new URL(route.request().url()).origin===origin)return route.continue();report.externalRequests++;return route.abort();});
  const url=city=>origin+`/cars/offer/${runtime.state.offer.id}?`+new URLSearchParams({city});
  async function load(city='Новокузнецк'){
   const before=requests.filter(row=>row.kind==='calculate').length;const loaded=await page.goto(url(city));assert.equal(loaded.status(),200,JSON.stringify(report.serverErrors));await page.waitForFunction(()=>window.__preparedSavedReady===true);
   // Observe beyond the editor's actual 600ms calculation debounce before
   // attributing later requests to explicit user actions.
   await page.locator('.ac-inline-parameters').first().waitFor();await page.waitForTimeout(750);
   report.ordinaryCalculateRequests+=requests.filter(row=>row.kind==='calculate').length-before;
   report.hydrationErrors.push(...await page.evaluate(()=>window.__preparedSavedHydrationErrors));
  }
  async function open(label){const summary=page.locator(`summary[aria-label^="${label}:"]`).first();const expanded=await summary.evaluate(element=>element.parentElement.open);if(!expanded)await summary.click();}
  async function power(value){await open('Мощность');await page.getByRole('spinbutton',{name:'Мощность, л.с.',exact:true}).fill(value);await page.getByRole('spinbutton',{name:'Мощность, л.с.',exact:true}).press('Enter');}
  async function save(){await page.getByRole('button',{name:'Сохранить характеристики',exact:true}).click();const response=page.waitForResponse(value=>new URL(value.url()).pathname.endsWith('/save')&&value.request().method()==='POST');await page.getByRole('dialog').getByRole('button',{name:'Да',exact:true}).click();const result=await response;assert.equal(result.status(),200);return result.json();}
  async function values(){return {year:await page.getByRole('combobox',{name:'Год выпуска',exact:true,includeHidden:true}).inputValue(),month:await page.getByRole('combobox',{name:'Месяц выпуска',exact:true,includeHidden:true}).inputValue(),day:await page.getByRole('spinbutton',{name:'День выпуска (если известен)',exact:true,includeHidden:true}).inputValue(),power:await page.getByRole('spinbutton',{name:'Мощность, л.с.',exact:true,includeHidden:true}).inputValue(),city:await page.locator('[data-share-city]').first().getAttribute('data-share-city')};}
  await load();
  await open('Дата выпуска');await page.getByRole('combobox',{name:'Год выпуска',exact:true}).selectOption('2023');
  await open('Дата выпуска');await page.getByRole('combobox',{name:'Месяц выпуска',exact:true}).selectOption('3');
  await open('Дата выпуска');await page.getByRole('spinbutton',{name:'День выпуска (если известен)',exact:true}).fill('12');await page.getByRole('spinbutton',{name:'День выпуска (если известен)',exact:true}).press('Enter');
  await power('150');const first=await save();
  assert.equal(requests.filter(row=>row.kind==='save').at(-1).version,null);
  await load();assert.deepEqual(await values(),{year:'2023',month:'3',day:'12',power:'150',city:'Новокузнецк'});
  assert.equal(await page.locator('[data-fixture-saved-version]').getAttribute('data-fixture-saved-version'),first.version);
  await page.screenshot({path:path.join(out,`${width}-saved-reload.png`),fullPage:true});
  report.cases.push({width,name:'save-reload-restores-inputs-and-city',passed:true});
  await power('155');const second=await save();assert.equal(requests.filter(row=>row.kind==='save').at(-1).version,first.version);assert.notEqual(second.version,first.version);
  await load('Москва');assert.equal((await values()).power,'155');assert.equal((await values()).city,'Москва');
  const options=await page.evaluate(()=>window.__preparedSavedOptions);assert.equal(options.savedCalculation.version,second.version);
  const total=Number((await page.locator('.ac-offer-price-panel .ac-price').first().innerText()).replace(/[^\d]/g,''));assert.equal(total,options.savedCalculation.calculation.totalRub);
  const estimate=await page.locator('[data-share-estimate]').first().getAttribute('data-share-estimate');assert.ok(estimate,'restored quote shares current draft/city rather than another archived city');
  report.cases.push({width,name:'second-save-cas-and-selected-city-reload',passed:true});
  const key=savedFixtureKey(runtime.state.offer.id),legacy=await runtime.storage.readJson(key,null);delete legacy.quoteContext;await runtime.storage.writeJson(key,legacy);
  await load('Москва');assert.equal((await values()).power,'155');assert.equal(await page.locator('.ac-offer-price-panel .ac-price').count(),0);
  const calculate=page.waitForResponse(value=>new URL(value.url()).pathname.endsWith('/calculate'));
  await page.getByRole('button',{name:'Рассчитать стоимость',exact:true}).click();assert.equal((await calculate).status(),200);
  const third=await save();assert.equal(requests.filter(row=>row.kind==='save').at(-1).version,second.version);assert.notEqual(third.version,second.version);
  await load('Москва');assert.ok((await page.evaluate(()=>window.__preparedSavedOptions)).savedCalculation.calculation);
  report.cases.push({width,name:'old-save-keeps-version-and-explicit-recalculation-can-be-saved',passed:true});
  runtime.state.offer={...runtime.state.offer,sourcePrice:23000};await load('Москва');
  assert.equal((await values()).power,'155');assert.equal(await page.locator('.ac-offer-price-panel .ac-price').count(),0);await page.getByRole('button',{name:'Рассчитать стоимость',exact:true}).waitFor();
  report.cases.push({width,name:'changed-seller-price-never-reuses-old-quote',passed:true});
  const incomplete=await runtime.storage.readJson(key,null);incomplete.draft={...incomplete.draft,fuel:'hybrid',hybridKind:'other_hybrid',icePowerKw:'67',power30MinKw:''};await runtime.storage.writeJson(key,incomplete);
  await load('Москва');await open('Мощность гибрида');assert.equal(await page.getByRole('spinbutton',{name:'30-минутная мощность, кВт',exact:true}).inputValue(),'');assert.equal(await page.getByRole('spinbutton',{name:'Мощность ДВС, кВт',exact:true}).inputValue(),'67');
  assert.equal(await page.locator('.ac-offer-price-panel .ac-price').count(),0);const beforeUnknown=runtime.state.pricingCalls;await page.getByRole('button',{name:'Рассчитать стоимость',exact:true}).click();await page.waitForFunction(()=>{const error=document.querySelector('[data-share-error]')?.getAttribute('data-share-error');return error&&error!=='saved_quote_requires_calculation';});assert.equal(runtime.state.pricingCalls,beforeUnknown);await page.screenshot({path:path.join(out,`${width}-unknown-hybrid-power.png`),fullPage:true});
  report.cases.push({width,name:'unknown-hybrid-measurement-remains-empty-without-price',passed:true});

  // The second real editor writes through the actual editorial route, then
  // performs an ordinary navigation using the same leaf/metadata projection.
  await fs.rm(path.join(runtime.directory,'data'),{recursive:true,force:true});await fs.mkdir(path.join(runtime.directory,'data'));
  runtime.state.offer=savedFixtureOffer();runtime.state.estimatedPowerHp=undefined;await load();
  const modalBefore=runtime.state.pricingCalls;
  await page.getByRole('button',{name:'Редактировать объявление',exact:true}).click();
  const form=page.getByRole('form',{name:'Редактирование объявления',exact:true});
  await form.getByLabel('Название',{exact:true}).fill('Yaris Cross после редактирования');
  await form.getByLabel('Кузов',{exact:true}).selectOption('sedan');await form.getByLabel('Привод',{exact:true}).selectOption('awd');await form.getByLabel('Коробка передач',{exact:true}).selectOption('cvt');
  await form.getByRole('button',{name:'Цвет',exact:true}).click();await page.getByRole('dialog',{name:'Цвет автомобиля',exact:true}).getByRole('button',{name:'Синий',exact:true}).click();
  await form.getByLabel('Цена продавца',{exact:true}).fill('27000');
  const modalResponse=page.waitForResponse(value=>new URL(value.url()).pathname.endsWith('/editorial')&&value.request().method()==='POST');
  const refreshed=page.waitForNavigation();await page.getByRole('button',{name:'Сохранить изменения',exact:true}).click();assert.equal((await modalResponse).status(),200);await refreshed;
  await page.waitForFunction(()=>window.__preparedSavedReady===true);await page.waitForTimeout(750);
  assert.equal(await page.getByRole('heading',{level:1}).innerText(),'Yaris Cross после редактирования');
  const displayed=await page.locator('[data-editorial-presentation]').innerText();assert.match(displayed,/Седан/);assert.match(displayed,/полный/i);assert.match(displayed,/вариатор/i);assert.match(displayed,/Синий/);
  assert.equal(await page.locator('.ac-offer-price-panel .ac-price').count(),0);assert.equal(runtime.state.pricingCalls,modalBefore);
  await page.getByRole('button',{name:'Редактировать объявление',exact:true}).click();assert.equal(await form.getByLabel('Кузов',{exact:true}).inputValue(),'sedan');assert.equal(await form.getByLabel('Цена продавца',{exact:true}).inputValue(),'27000');
  await page.getByRole('button',{name:'Закрыть редактирование объявления',exact:true}).click();await form.waitFor({state:'hidden'});
  await page.screenshot({path:path.join(out,`${width}-editorial-reload.png`),fullPage:true});
  report.cases.push({width,name:'modal-title-specifications-and-seller-save-reload-without-stale-price',passed:true});
  const recalculated=page.waitForResponse(value=>new URL(value.url()).pathname.endsWith('/calculate'));
  await page.getByRole('button',{name:'Рассчитать стоимость',exact:true}).click();assert.equal((await recalculated).status(),200);
  assert.deepEqual(runtime.state.pricingInputs.at(-1),{sourcePrice:27000,sourceCurrency:'EUR',bodyType:'sedan'});
  const modalSaved=await save();await load();const modalReload=await page.evaluate(()=>window.__preparedSavedOptions);
  assert.equal(modalReload.savedCalculation.version,modalSaved.version);assert.ok(modalReload.savedCalculation.calculation);assert.equal(modalReload.calculationUnavailable,false);
  report.cases.push({width,name:'modal-inputs-feed-explicit-calculation-save-and-compatible-quote-reload',passed:true});

  await fs.rm(path.join(runtime.directory,'data'),{recursive:true,force:true});await fs.mkdir(path.join(runtime.directory,'data'));
  runtime.state.offer={...savedFixtureOffer(),fuel:'hybrid',powertrainKind:undefined,powerHp:92,powerKw:67.67,icePowerKw:undefined,power30MinKw:undefined,totalRub:null,calculationStatus:'needs_data',calculationSnapshot:undefined};runtime.state.estimatedPowerHp=92;
  await load();const partialBefore={pricing:runtime.state.pricingCalls,knowledge:runtime.state.knowledgeSaves};
  await open('Дата выпуска');await page.getByRole('combobox',{name:'Год выпуска',exact:true}).selectOption('2023');
  const incompleteFirst=await save();assert.equal(incompleteFirst.calculation,null);assert.equal(incompleteFirst.knowledgeSaved,false);await load();
  let partialOptions=await page.evaluate(()=>window.__preparedSavedOptions);assert.equal(partialOptions.savedCalculation.draft.year,'2023');assert.equal(partialOptions.savedCalculation.draft.power30MinKw,'');assert.equal(partialOptions.savedCalculation.draft.icePowerKw,'');assert.equal(partialOptions.savedCalculation.draft.hybridKind,'');
  assert.equal(await page.locator('.ac-offer-price-panel .ac-price').count(),0);await page.locator('[data-power-estimate-note]').waitFor();
  assert.match(await page.locator('[data-power-estimate-note]').innerText(),/92/);
  assert.equal(runtime.state.pricingCalls,partialBefore.pricing);assert.equal(runtime.state.knowledgeSaves,partialBefore.knowledge);
  report.cases.push({width,name:'incomplete-hybrid-year-save-reload-keeps-unknown-power-and-estimate-warning',passed:true});
  await open('Объём двигателя');await page.getByRole('textbox',{name:'Объём, см³',exact:true}).fill('1498');await page.getByRole('textbox',{name:'Объём, см³',exact:true}).press('Enter');
  const incompleteSecond=await save();assert.equal(incompleteSecond.calculation,null);assert.equal(requests.filter(row=>row.kind==='save').at(-1).version,incompleteFirst.version);await load();
  partialOptions=await page.evaluate(()=>window.__preparedSavedOptions);assert.equal(partialOptions.savedCalculation.draft.engineCc,'1498');assert.equal(partialOptions.savedCalculation.draft.power30MinKw,'');assert.equal(runtime.state.pricingCalls,partialBefore.pricing);assert.equal(runtime.state.knowledgeSaves,partialBefore.knowledge);
  await page.screenshot({path:path.join(out,`${width}-partial-hybrid-reload.png`),fullPage:true});
  report.cases.push({width,name:'second-incomplete-save-keeps-cas-and-known-facts-without-pricing-or-knowledge-donors',passed:true});
  await open('Мощность гибрида');await page.getByRole('combobox',{name:'Тип гибрида для расчёта',exact:true}).selectOption('other_hybrid');
  await page.getByRole('spinbutton',{name:'Мощность ДВС, кВт',exact:true}).fill('67');
  const completedCalculation=page.waitForResponse(value=>new URL(value.url()).pathname.endsWith('/calculate'));
  await page.getByRole('spinbutton',{name:'30-минутная мощность, кВт',exact:true}).fill('25');await page.getByRole('spinbutton',{name:'30-минутная мощность, кВт',exact:true}).press('Enter');assert.equal((await completedCalculation).status(),200);
  const completeHybrid=await save();assert.ok(completeHybrid.calculation);assert.equal(requests.filter(row=>row.kind==='save').at(-1).version,incompleteSecond.version);await load();
  const completeOptions=await page.evaluate(()=>window.__preparedSavedOptions);assert.equal(completeOptions.savedCalculation.version,completeHybrid.version);assert.equal(completeOptions.savedCalculation.draft.power30MinKw,'25');assert.ok(completeOptions.savedCalculation.calculation);
  report.cases.push({width,name:'explicitly-completed-hybrid-calculation-saves-with-the-partial-version',passed:true});
  await context.close();
 }
 assert.equal(report.ordinaryServerPricingCalls,0);assert.equal(report.ordinaryCalculateRequests,0);assert.equal(report.externalRequests,0);assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.hydrationErrors,[]);
 report.passed=true;
}catch(error){report.error=String(error);process.exitCode=1;}finally{
 clearTimeout(deadline);await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));await runtime?.cleanup();report.elapsedMs=Date.now()-started;report.totalCaseCount=report.cases.length;
 await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}
