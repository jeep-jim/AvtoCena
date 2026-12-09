import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';

const playwright=await import(process.env.PLAYWRIGHT_MODULE||createRequire(import.meta.url).resolve('playwright'));
const {chromium}=playwright.chromium?playwright:playwright.default;
const out='artifacts/catalog-model-text-search';
fs.mkdirSync(out,{recursive:true});
const fixture='tests/browser/catalog-model-text-search-fixture.tsx';
const bundle=await build({entryPoints:[fixture],bundle:true,write:false,format:'iife',platform:'browser',jsx:'automatic',tsconfig:'apps/web/tsconfig.json',define:{'process.env.NODE_ENV':'"production"'}});
const css=(await postcss([tailwindcss({content:['apps/web/components/catalog/VehicleModelSearch.tsx',fixture]})]).process(
  '@tailwind base;@tailwind components;@tailwind utilities;:root{--ac-surface:#fff;--ac-surface-2:#eee;--ac-surface-3:#ddd;--ac-text:#111;--ac-muted:#555}body{margin:0;font-family:Arial,sans-serif}input[type=search]{border:1px solid #aaa}button{cursor:pointer}.ac-filter-dropdown{background:white;border:1px solid #aaa}',{from:undefined})).css;
const common=[['Aixam','Cross',[],1],['Toyota','Yaris',[],1],['Toyota','Yaris Cross',[],1],['Toyota','Yaris L',[],1],['Toyota','Corolla Cross',[],1],['Volkswagen','T-Cross',[],1],['Audi','A2',[],1],['Audi','A20',[],1],['BMW','X5',[],1],['BMW','X50',[],1]];
const inventoryOnly=Array.from({length:125},(_,index)=>['Fixture',`Archive Cross ${String(index).padStart(3,'0')}`,[],1]);
inventoryOnly.push(['Fixture','未翻訳モデル',[],1]);
const directory={version:1,brands:[],models:common};
const allInventory=[...common,...inventoryOnly];
const asset=JSON.parse(fs.readFileSync('apps/web/lib/catalog/model-search-asset.json','utf8')).asset;
const inventoryRequests=[],sourceDirectoryRequests=[];
const report={version:1,kind:'catalog-model-text-search-browser-v1',passed:false,viewports:[390,1440],
  fixtureScope:'production picker and URL formatter with synthetic model directory HTTP responses; not a live inventory test',
  externalRequests:0,pageErrors:[],cases:[],inventoryRequests:0,sourceDirectoryRequests:0,providerRequests:0};
let origin,server,browser;
const started=Date.now(),deadline=setTimeout(()=>{console.error('europe_model_search_fixture_deadline');process.exit(1);},180_000);
try{
  server=http.createServer((request,response)=>{
    const url=new URL(request.url,'http://fixture');
    const send=(body,type='application/json')=>{response.setHeader('Content-Type',type);response.end(body);};
    if(url.pathname==='/cars')return send('<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>','text/html; charset=utf-8');
    if(url.pathname==='/fixture.js')return send(bundle.outputFiles[0].text,'text/javascript');
    if(url.pathname==='/fixture.css')return send(css,'text/css');
    if(url.pathname===asset)return send(JSON.stringify(directory));
    if(url.pathname==='/api/catalog/models'&&url.searchParams.get('scope')==='inventory'){
      const market=url.searchParams.get('market'),make=url.searchParams.get('make')||'';
      assert.ok(market===null||['europe','china','korea','uae','georgia','green'].includes(market));
      assert.ok([...url.searchParams.keys()].every(key=>['scope','market','make'].includes(key)));
      inventoryRequests.push({market,make});
      const models=allInventory.filter(row=>!make||row[0].toLowerCase()===make.toLowerCase());
      return send(JSON.stringify({version:1,brands:[],models}));
    }
    if(url.pathname==='/api/catalog/source-models'){
      assert.equal(url.searchParams.get('market'),'japan');
      const make=url.searchParams.get('make')||'';sourceDirectoryRequests.push({market:'japan',make});
      const models=allInventory.filter(row=>!make||row[0].toLowerCase()===make.toLowerCase());
      return send(JSON.stringify({version:1,brands:[],models,stale:false}));
    }
    response.writeHead(404);response.end();
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin=`http://127.0.0.1:${server.address().port}`;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox','--disable-background-networking']});
  for(const width of report.viewports){
    const context=await browser.newContext({viewport:{width,height:844}}),page=await context.newPage();
    page.setDefaultTimeout(10_000);
    page.on('pageerror',error=>report.pageErrors.push(String(error)));
    await context.route('**/*',route=>{
      if(new URL(route.request().url()).origin===origin)return route.continue();
      report.externalRequests++;return route.abort();
    });
    async function enter(query,market='europe',make='',single=false){
      await page.goto(origin+'/cars?'+new URLSearchParams({market,...(make?{make}:{}),...(single?{single:'1'}:{})}));
      const received=page.waitForResponse(response=>{
        const url=new URL(response.url());
        return market==='japan'?url.pathname==='/api/catalog/source-models'&&url.searchParams.get('market')==='japan'
          :url.pathname==='/api/catalog/models'&&url.searchParams.get('scope')==='inventory'&&(url.searchParams.get('market')||'')===market;
      });
      const trigger=page.getByRole('searchbox',{name:'Модель автомобиля',exact:true});
      let scope=page.locator('.ac-catalog-filter-panel');
      if(width<1024&&!single){await trigger.click();scope=page.getByRole('dialog',{name:'Выбор моделей',exact:true});await scope.getByRole('searchbox',{name:'Поиск модели',exact:true}).fill(query);}
      else await trigger.fill(query);
      assert.equal((await received).status(),200);
      return scope;
    }
    async function assertApplied({query,model,make,market='europe',name},single=false){
      await page.waitForFunction(expected=>{
        const output=document.querySelector('output');
        return output?.dataset.selectedModel===expected.model&&output?.dataset.selectedMake===expected.make;
      },{model,make});
      if(!single)await page.getByRole('button',{name:'Показать автомобили',exact:true}).click();
      await page.waitForFunction(()=>Boolean(document.querySelector('output')?.dataset.submittedUrl));
      const href=await page.locator('output').getAttribute('data-submitted-url');
      const pathMarket=market&&market!=='green';
      const expected=pathMarket?(make?`/cars/${market}/${encodeURIComponent(make)}/${encodeURIComponent(model)}`:`/cars/${market}`):'/cars';
      const url=new URL(href,origin);
      assert.equal(url.pathname,expected);
      if(!make||!pathMarket)assert.equal(url.searchParams.get('model'),model);
      assert.equal(url.searchParams.get('city'),'Новокузнецк');
      assert.equal(url.searchParams.get('make'),!pathMarket&&make?make:null);
      report.cases.push({width,name,query,model,make,market,passed:true});
    }
    async function apply(scope,expected){await scope.getByRole('button',{name:'Применить',exact:true}).click();await assertApplied(expected);}
    for(const query of ['Cross','кросс']){
      const scope=await enter(query);
      await scope.locator('[data-model-value="Cross"][data-model-make="Aixam"]').waitFor();
      await scope.locator('[data-model-value="Yaris Cross"][data-model-make="Toyota"]').waitFor();
      await scope.getByRole('button',{name:/Показать ещё/}).waitFor();
      while(await scope.getByRole('button',{name:/Показать ещё/}).count())await scope.getByRole('button',{name:/Показать ещё/}).click();
      assert.equal(await scope.locator('[data-model-value]').count(),129,'all 125 inventory-only Cross models plus the four common Cross models remain available');
      await scope.locator('[data-model-value="Archive Cross 124"]').waitFor();
      assert.equal(await scope.locator('[data-model-value][aria-pressed="true"]').count(),0);
      if(query==='кросс')await page.screenshot({path:`${out}/${width}-cross-options.png`});
      await apply(scope,{name:'broad-text-with-exact-other-brand-option',query,model:query,make:''});
    }
    {
      const scope=await enter('кросс');
      await scope.locator('[data-model-value="Cross"][data-model-make="Aixam"]').click();
      await apply(scope,{name:'explicit-checkbox',query:'кросс',model:'Cross',make:'Aixam'});
    }
    {
      const scope=await enter('ярис кросс');
      await scope.locator('[data-model-value="Yaris Cross"][data-model-make="Toyota"]').waitFor();
      await apply(scope,{name:'unique-full-russian-name',query:'ярис кросс',model:'Yaris Cross',make:'Toyota'});
    }
    {
      const scope=await enter('Несохранённая модель');
      await scope.getByText('Модель не найдена. Попробуйте часть названия',{exact:true}).waitFor();
      await apply(scope,{name:'unresolved-literal',query:'Несохранённая модель',model:'Несохранённая модель',make:''});
    }
    for(const model of ['Archive Cross 124','未翻訳モデル']){
      const scope=await enter(model);
      await scope.locator('[data-model-value]').filter({hasText:model}).waitFor();
      await apply(scope,{name:'inventory-only-exact-name',query:model,model,make:'Fixture'});
    }
    {
      const scope=await enter('A2');
      await scope.locator('[data-model-value="A2"]').waitFor();
      await apply(scope,{name:'numeric-identity-preserved',query:'A2',model:'A2',make:''});
    }
    {
      const scope=await enter('кросс','europe','Toyota');
      await scope.locator('[data-model-value="Yaris Cross"]').waitFor();
      await apply(scope,{name:'explicit-brand-preserved',query:'кросс',model:'кросс',make:'Toyota'});
    }
    {
      const scope=await enter('кросс','china');
      await scope.locator('[data-model-value="Cross"][data-model-make="Aixam"]').waitFor();
      await apply(scope,{name:'shared-ambiguous-text',query:'кросс',model:'кросс',make:'',market:'china'});
    }
    for(const market of ['europe','china','korea','uae','georgia','green','japan']){
      {
        const scope=await enter('кросс',market);
        await scope.locator('[data-model-value]').filter({hasText:/^Yaris Cross/i}).waitFor();
        await scope.locator('[data-model-value]').filter({hasText:/^Cross/i}).first().waitFor();
        await apply(scope,{name:'all-market-broad-cross',query:'кросс',model:'кросс',make:'',market});
      }
      {
        const scope=await enter('ярис',market);
        await scope.locator('[data-model-value]').filter({hasText:/^Yaris Cross/i}).waitFor();
        assert.equal(await scope.locator('[data-model-value="Yaris"],[data-model-value="YARIS"]').count(),1,'base and Cross remain distinct suggestions');
        assert.equal(await scope.locator('[data-model-value="Yaris L"],[data-model-value="YARIS L"]').count(),1);
        await apply(scope,{name:'all-market-yaris-family',query:'ярис',model:'ярис',make:'',market});
      }
      {
        const scope=await enter('ярис',market);
        const option=scope.locator('[data-model-value]').filter({hasText:/^Yaris Cross/i});
        await option.waitFor();const literal=await option.getAttribute('data-model-value');
        await option.click();
        await apply(scope,{name:'all-market-explicit-cross-model',query:'ярис',model:literal,make:'Toyota',market});
      }
    }
    for(const query of ['Cross','кросс','ярис']){
      const scope=await enter(query,'','',true);
      await scope.locator('[data-model-value]').filter({hasText:/^Yaris Cross/i}).waitFor();
      await scope.getByRole('searchbox',{name:'Модель автомобиля',exact:true}).press('Enter');
      await assertApplied({name:'homepage-single-enter',query,model:query,make:'',market:''},true);
    }
    await context.close();
  }
  assert.equal(report.externalRequests,0);assert.deepEqual(report.pageErrors,[]);
  assert.ok(inventoryRequests.some(request=>request.market==='europe'&&!request.make));
  assert.ok(inventoryRequests.some(request=>request.market==='europe'&&request.make==='Aixam'));
  assert.ok(inventoryRequests.some(request=>request.market==='china'));
  assert.ok(sourceDirectoryRequests.length>0);
  assert.ok(!inventoryRequests.some(request=>request.market==='japan'),'Japan options use its source directory, not other-market inventory');
  report.passed=true;
}finally{
  report.inventoryRequests=inventoryRequests.length;report.sourceDirectoryRequests=sourceDirectoryRequests.length;report.elapsedMs=Date.now()-started;
  fs.writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2)+'\n');
  if(browser)await browser.close();
  if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  clearTimeout(deadline);
  console.log(JSON.stringify({kind:report.kind,passed:report.passed,cases:report.cases.length,viewports:report.viewports,inventoryRequests:report.inventoryRequests,externalRequests:report.externalRequests,sourceDirectoryRequests:report.sourceDirectoryRequests,providerRequests:report.providerRequests,pageErrors:report.pageErrors.length,elapsedMs:report.elapsedMs,report:`${out}/report.json`}));
}
