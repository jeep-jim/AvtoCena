import '../helpers/server-only-hook.mjs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import {createRecommendationsHandler} from '../../apps/web/app/api/catalog/recommendations/handler.ts';
import {selectSavedGeorgiaRecommendations} from '../../apps/web/lib/catalog/georgia-saved-recommendations.ts';
import {offerIdFromPath,offerCardPath} from '../../apps/web/lib/catalog/offer-url.ts';
import {catalogRouteParams} from '../../apps/web/lib/catalog/catalog-routes.ts';

const root=process.cwd(),require=createRequire(import.meta.url);
const out=path.resolve(process.env.GEORGIA_RELATED_OUTPUT||'artifacts/georgia-related-offers');
const hash=value=>createHash('sha256').update(value).digest('hex');
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const city='Владивосток',staleCity='Москва',cut='gen_georgia_48100000004_1',foreignCut='gen_china_48100000005_1';
const markets=['georgia','china','europe'];
const id=(group,n)=>String(group).repeat(20)+String(n).padStart(4,'0');
const fields=['requestContextPassed','sameModelPassed','sameMarketPassed','crossMarketPassed','neighborIsolationPassed',
  'cardIdentityPassed','savedPricesPassed','mileagePassed','cityPassed','generationLinksPassed','currentExcludedPassed',
  'duplicatesExcludedPassed','navigationPassed','backNavigationPassed','noUnexpectedRequestsPassed','ssrBuildPassed'];
const report={version:1,kind:'georgia-related-offers-browser-v1',mode:'controlled-runtime-fixture',passed:false,
  baselineRef:null,runtimeSha:git('rev-parse','HEAD'),runtimeTree:git('rev-parse','HEAD^{tree}'),runtimeDirty:Boolean(git('status','--porcelain','--untracked-files=no')),
  viewports:[390,1440],cases:[],screenshots:[],caseCount:0,screenshotCount:0,
  ...Object.fromEntries(fields.map(field=>[field,false])),externalRequests:0,providerAndFxRequests:0,
  blockedRequests:[],pageErrors:[],serverErrors:[],recommendationRequests:[],savedReads:[],imageRequests:[],
  startedAt:new Date().toISOString(),
  scope:'Actual recommendations HTTP handler, saved-Georgia selector/public serializer, DeferredOfferRecommendations, RelatedOffersView and CatalogCard. Explicit synthetic saved projections and images; only Next navigation transport and upstream saved readers are supplied by loopback. No provider, FX, production host, real source inventory or actual production acceptance claim.'};
fs.mkdirSync(out,{recursive:true});
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'georgia-related-browser-'));
const originalFetch=globalThis.fetch;let browser,server;
const jsonForHtml=value=>JSON.stringify(value).replace(/</g,'\\u003c');
const digits=value=>Number(String(value).replace(/[^0-9]/g,''));
const collectRows=data=>[...data.stockModels,...data.sameModel,...data.crossMarketGroups.flatMap(group=>group.items),...data.marketRows];
const colorFor=value=>['#d9dee5','#adc9d6','#b8c7aa','#d6bdb5'][Number(value.slice(-2))%4];

function row(group,n,market='georgia',model='Trail Blazer') {
  const key=id(group,n),rub=2100000+group*100000+n*1234;
  const generationId=market==='georgia'?cut:market==='china'?foreignCut:undefined;
  return {id:key,market,make:'Chevrolet',model,year:2021,powerHp:155,powerKw:114,engineCc:1300,
    powertrainKind:'combustion',fuel:'petrol',bodyType:'crossover',transmission:'automatic',drive:'fwd',
    mileageKm:n===12?0:n===24?null:70000+group*1000+n*123,status:'active',offerType:'fixed',
    cardProjectionVersion:3,publicSpecificationVerified:true,publicVisibleRub:rub,totalRub:rub,
    calculationStatus:'estimated',sourceCurrency:'RUB',sourcePrice:1000000,
    updatedAt:'2026-12-06T10:42:25.698Z',firstSeenAt:'2026-12-05T10:00:00.000Z',
    images:[{id:key+'-cover',url:'/fixture-images/'+key+'.svg',role:'exterior',width:640,height:400}],
    cardImageUrl:'/fixture-images/'+key+'.svg',
    sourceId:market==='georgia'?'autopapa_georgia_open':market==='china'?'auto_che168':'mobile_de',
    vin:'PRIVATE-VIN-'+key,frameNumber:'PRIVATE-FRAME-'+key,operational:{raw:{private:'PRIVATE-RAW-'+key}},
    ...(generationId?{[market==='georgia'?'preparedGeorgiaSelection':'preparedChinaSelection']:{version:1,generationId,city},
      [market==='georgia'?'preparedGeorgiaCityPrices':'preparedChinaCityPrices']:{version:1,generationId,baseRub:rub-220000,
        values:{[city]:rub,[staleCity]:rub+88888,__unquoted__:null},quoteStatuses:{[city]:'estimated',[staleCity]:'estimated',__unquoted__:'needs_quote'}}}:{}),
  };
}

const same=Array.from({length:4},(_,i)=>row(1,11+i));
const overview=['Cruze','Malibu','Spark','Captiva'].map((model,i)=>row(1,21+i,'georgia',model));
const china=Array.from({length:4},(_,i)=>row(2,31+i,'china'));
const europe=Array.from({length:4},(_,i)=>row(3,41+i,'europe'));
const scenarios=new Map(['full','neighbor-failed'].map((name,index)=>{
  const current=row(1,index+1);return [current.id,{name,current,expectedRows:undefined,payload:undefined}];
}));
const sourceHash=hash(JSON.stringify({same,overview,china,europe,currents:[...scenarios.values()].map(value=>value.current)}));

async function recommendations({id:requestedId,markets:requestedMarkets,city:requestedCity,preparedCut}) {
  const scenario=scenarios.get(requestedId);assert.ok(scenario,'only the two declared synthetic current offers');
  assert.equal(requestedCity,city);assert.equal(preparedCut,cut);assert.deepEqual(requestedMarkets,markets);
  const current=scenario.current;
  const value=await selectSavedGeorgiaRecommendations(current,requestedMarkets,{
    own:async query=>{
      report.savedReads.push({kind:'own',scenario:scenario.name,...query});assert.equal(query.city,city);
      return {items:query.model?[current,...same,same[0]]:[current,...same,...overview,overview[0]],total:22};
    },
    neighbor:async query=>{
      report.savedReads.push({kind:'neighbor',scenario:scenario.name,...query});assert.equal(query.city,city);
      assert.equal(query.make,'Chevrolet');assert.equal(query.model,'Trail Blazer');
      if(query.market==='china')return {items:[...china,china[0]],total:4};
      assert.equal(query.market,'europe');
      if(scenario.name==='neighbor-failed')throw Error('synthetic_saved_neighbor_unavailable');
      return {items:europe,total:4};
    },
  });
  const rows=collectRows(value),keys=rows.map(item=>item.id);
  assert.equal(value.current.id,current.id);assert.equal(value.current.market,'georgia');assert.equal(value.marketTotal,22);
  assert.deepEqual(value.sameModel.map(item=>item.id),same.map(item=>item.id));
  assert.deepEqual(value.marketRows.map(item=>item.id),overview.map(item=>item.id));
  assert.deepEqual(value.crossMarketGroups.map(group=>group.market),scenario.name==='full'?['china','europe']:['china']);
  assert.equal(value.partial,scenario.name==='neighbor-failed');assert.equal(keys.includes(current.id),false);
  assert.equal(new Set(keys).size,keys.length);assert.equal(rows.length,scenario.name==='full'?16:12);
  for(const item of rows)for(const privateKey of ['vin','frameNumber','operational','sourceId'])assert.equal(Object.hasOwn(item,privateKey),false,'public DTO omits '+privateKey);
  assert.doesNotMatch(JSON.stringify(value),/PRIVATE-(?:VIN|FRAME|RAW)/);
  scenario.expectedRows=rows;scenario.payload=value;return value;
}

const handler=createRecommendationsHandler({related:recommendations,alternatives:async()=>{throw Error('unexpected_alternatives');}});
const transport={name:'georgia-related-loopback-next',setup(b){
  b.onResolve({filter:/^next\/(navigation|link)$/},args=>({path:args.path,namespace:'next-fixture'}));
  b.onLoad({filter:/.*/,namespace:'next-fixture'},args=>({loader:'jsx',resolveDir:root,contents:args.path.endsWith('navigation')
    ?`const router={push:url=>location.assign(url),replace:url=>location.replace(url),back:()=>history.back(),refresh:()=>location.reload(),prefetch(){}};export const useRouter=()=>router;export const usePathname=()=>typeof location==='undefined'?'/cars/offer/fixture':location.pathname;export const useSearchParams=()=>new URLSearchParams(typeof location==='undefined'?'':location.search);`
    :`import React from 'react';export default function Link({children,prefetch,scroll,...props}){return React.createElement('a',props,children)}`}));
}};
const flagsCss=`:root{--ac-surface:#1c212b;--ac-surface-2:#272d38;--ac-text:#f5f7fa;--ac-muted:#aeb9c9;--ac-border:#424d5e;--ac-red:#ff353d}*{box-sizing:border-box}body{margin:0;background:#1c212b;color:var(--ac-text);font:16px Arial,sans-serif}a{color:inherit}button{font:inherit;cursor:pointer}.ac-price{font-weight:800}.ac-result-rail{min-width:0}h1,h2,h3{margin:0}`;

try {
  globalThis.fetch=async()=>{report.providerAndFxRequests++;throw Error('georgia_related_external_fetch_forbidden');};
  // The real request validator must pass the same explicit cut sent by the page.
  // These responses retain the selector's independently verified public DTO.
  for(const scenario of scenarios.values()){
    const query=new URLSearchParams({kind:'related',id:scenario.current.id,markets:markets.join(','),city,preparedCut:cut});
    const response=await handler(new Request('http://fixture/api/catalog/recommendations?'+query));
    assert.equal(response.status,200,'prepared Georgia context is accepted by the real HTTP handler');
    assert.deepEqual(await response.json(),JSON.parse(JSON.stringify(scenario.payload)));
  }
  const common={bundle:true,jsx:'automatic',tsconfig:'apps/web/tsconfig.json',loader:{'.module.css':'local-css'},
    define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[transport],logLevel:'silent'};
  await build({...common,entryPoints:['tests/browser/georgia-related-offers-fixture.tsx'],platform:'browser',format:'iife',outfile:path.join(temporary,'fixture.js')});
  await build({...common,stdin:{contents:`import React from 'react';import {renderToString} from 'react-dom/server';import {GeorgiaRelatedOffersFixture} from './tests/browser/georgia-related-offers-fixture';export const render=initial=>renderToString(React.createElement(GeorgiaRelatedOffersFixture,{initial}));`,resolveDir:root,loader:'tsx'},platform:'node',format:'cjs',outfile:path.join(temporary,'server.cjs')});
  const {render}=require(path.join(temporary,'server.cjs'));
  const first=[...scenarios.values()][0],ssr=render({id:first.current.id,city,preparedCut:cut,markets});
  assert.match(ssr,/data-deferred-recommendations="related"/);assert.doesNotMatch(ssr,/data-related-offers|PRIVATE-/);
  const targetSsr=render({target:first.expectedRows[0],city});assert.match(targetSsr,/class="ac-catalog-card/);assert.doesNotMatch(targetSsr,/PRIVATE-/);
  report.ssrBuildPassed=true;
  const styled=await postcss([tailwindcss({content:['tests/browser/georgia-related-offers-fixture.tsx','apps/web/components/catalog/**/*.{tsx,ts}','apps/web/components/ui/PublicSheet.tsx']})])
    .process('@tailwind utilities;'+fs.readFileSync('apps/web/app/catalog-ui.css','utf8')+fs.readFileSync('apps/web/app/public-polish.css','utf8')+flagsCss,{from:undefined});
  const builtCss=fs.existsSync(path.join(temporary,'fixture.css'))?fs.readFileSync(path.join(temporary,'fixture.css'),'utf8'):'';
  fs.writeFileSync(path.join(temporary,'fixture.css'),builtCss+'\n'+styled.css);
  server=http.createServer(async(req,res)=>{try{
    const url=new URL(req.url,'http://fixture');if(req.method!=='GET'){res.writeHead(405);res.end();return;}
    if(['/fixture.js','/fixture.css'].includes(url.pathname)){res.setHeader('Content-Type',url.pathname.endsWith('.js')?'application/javascript':'text/css');res.end(fs.readFileSync(path.join(temporary,url.pathname.slice(1))));return;}
    if(url.pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
    if(/^\/fixture-images\/[a-f0-9]{24}\.svg$/.test(url.pathname)){
      const key=path.basename(url.pathname,'.svg');assert.ok([...same,...overview,...china,...europe].some(item=>item.id===key));
      report.imageRequests.push(key);res.setHeader('Content-Type','image/svg+xml');
      res.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" fill="${colorFor(key)}"/><path d="M90 260h460l-45-80H180z" fill="#445363"/><path d="M205 180l55-72h160l55 72" fill="#687f91"/><circle cx="205" cy="275" r="42" fill="#263344"/><circle cx="455" cy="275" r="42" fill="#263344"/><text x="35" y="45" font-size="22" fill="#263344">Контрольное фото ${key.slice(-4)}</text></svg>`);return;
    }
    if(url.pathname==='/api/catalog/recommendations'){
      const value=await handler(new Request(url));report.recommendationRequests.push({query:Object.fromEntries(url.searchParams),status:value.status});
      res.writeHead(value.status,Object.fromEntries(value.headers));res.end(await value.text());return;
    }
    if(url.pathname==='/api/catalog/saved-previews'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({previews:{}}));return;}
    const key=offerIdFromPath(url.href),scenario=scenarios.get(key),target=[...scenarios.values()].flatMap(value=>value.expectedRows).find(item=>item.id===key);
    if(!scenario&&!target){res.writeHead(404);res.end('fixture_not_found');return;}
    const initial=scenario?{id:key,city:url.searchParams.get('city'),preparedCut:url.searchParams.get('preparedCut'),markets}:{target,city:url.searchParams.get('city')};
    const markup=render(initial).replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g,(_all,open,css,close)=>open+css.replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&amp;/g,'&')+close);
    res.setHeader('Content-Type','text/html; charset=utf-8');res.end(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root">${markup}</div><script>window.__georgiaRelatedInitial=${jsonForHtml(initial)}</script><script defer src="/fixture.js"></script></body></html>`);
  }catch(error){report.serverErrors.push(String(error.stack||error));res.writeHead(500);res.end('georgia_related_fixture_failed');}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin=`http://127.0.0.1:${server.address().port}`;
  const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||(fs.existsSync('/usr/lib/chromium/chromium')?'/usr/lib/chromium/chromium':undefined),headless:true,args:['--no-sandbox']});
  const ready=async page=>{await page.waitForFunction(()=>window.__georgiaRelatedReady);assert.deepEqual(await page.evaluate(()=>window.__georgiaRelatedHydrationErrors),[]);};
  const observedCards=page=>page.locator('[data-related-offers] article.ac-catalog-card').evaluateAll(nodes=>nodes.map(node=>({
    href:node.querySelector('a[data-intent-prefetch]')?.getAttribute('href'),text:node.innerText,
    price:node.querySelector('.ac-price')?.textContent,mileage:node.querySelector('[data-catalog-mileage]')?.getAttribute('aria-label'),
    image:node.querySelector('img')?.getAttribute('src'),imageAlt:node.querySelector('img')?.getAttribute('alt'),
  })));
  for(const width of report.viewports)for(const scenario of scenarios.values()){
    const check={width,scenario:scenario.name,passed:false};report.cases.push(check);
    const context=await browser.newContext({viewport:{width,height:1000},isMobile:width===390,hasTouch:width===390,locale:'ru-RU',serviceWorkers:'block'});
    await context.addCookies([{name:'avtocena_city',value:encodeURIComponent(staleCity),url:origin}]);
    await context.addInitScript(value=>{localStorage.setItem('avtocena_city',value);Object.defineProperty(navigator,'connection',{value:{saveData:true},configurable:true});},staleCity);
    const page=await context.newPage();page.on('pageerror',error=>report.pageErrors.push(error.message));
    await page.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      const known=['/fixture.js','/fixture.css','/favicon.ico','/api/catalog/recommendations','/api/catalog/saved-previews'].includes(url.pathname)
        ||/^\/fixture-images\/[a-f0-9]{24}\.svg$/.test(url.pathname)||Boolean(offerIdFromPath(url.href));
      if(url.origin===origin&&request.method()==='GET'&&known){await route.continue();return;}
      if(url.origin!==origin)report.externalRequests++;
      report.blockedRequests.push({path:url.pathname,method:request.method(),external:url.origin!==origin});await route.abort();
    });
    try{
      const start=report.recommendationRequests.length,entry=offerCardPath(scenario.current);
      await page.goto(origin+entry,{waitUntil:'load'});await ready(page);await page.waitForTimeout(350);
      assert.equal(report.recommendationRequests.length,start,'recommendations wait for viewport visibility');
      await page.locator('[data-deferred-recommendations]').scrollIntoViewIfNeeded();
      await page.locator('[data-related-offers]').waitFor();await page.waitForFunction(()=>document.querySelector('[data-deferred-recommendations]')?.getAttribute('aria-busy')==='false');
      assert.equal(report.recommendationRequests.length,start+1);
      assert.deepEqual(report.recommendationRequests.at(-1),{query:{kind:'related',id:scenario.current.id,markets:markets.join(','),city,preparedCut:cut},status:200});
      const expected=scenario.expectedRows,observed=await observedCards(page),keys=observed.map(item=>offerIdFromPath(item.href));
      assert.deepEqual(keys,expected.map(item=>item.id));assert.equal(new Set(keys).size,keys.length);assert.equal(keys.includes(scenario.current.id),false);
      for(let index=0;index<expected.length;index++){
        const item=expected[index],actual=observed[index],href=new URL(actual.href,origin);
        assert.equal(href.searchParams.get('city'),city);assert.equal(digits(actual.price),Math.round(item.totalRub));
        assert.equal(actual.mileage,item.mileageKm===null?'Пробег не указан':`Пробег: ${new Intl.NumberFormat('ru-RU').format(item.mileageKm)} км`);
        assert.ok(actual.text.includes(item.make));assert.ok(actual.text.includes(item.model));
        assert.equal(actual.image,'/fixture-images/'+item.id+'.svg');assert.ok(actual.imageAlt.includes(item.make));
        assert.equal(href.searchParams.get('preparedCut'),item.market==='georgia'?cut:item.market==='china'?foreignCut:null);
        assert.equal(href.searchParams.get('market'),item.market==='europe'?null:item.market);
      }
      assert.deepEqual(await page.locator('[data-related-market]').evaluateAll(nodes=>nodes.map(node=>node.dataset.relatedMarket)),scenario.name==='full'?['china','europe']:['china']);
      assert.equal(digits(await page.locator('[data-related-section="market"] h2').innerText()),22);
      for(const section of ['market-model','market']){
        const href=new URL(await page.locator(`[data-related-section="${section}"]`).getByRole('link',{name:'Все →',exact:true}).getAttribute('href'),origin);
        assert.equal(catalogRouteParams(href.pathname)?.market,'georgia');assert.equal(href.searchParams.get('city'),city);assert.equal(href.searchParams.get('preparedCut'),cut);
      }
      for(const name of scenario.name==='full'?['china','europe']:['china']){
        const href=new URL(await page.locator(`[data-related-market="${name}"]`).getByRole('link',{name:'Все →',exact:true}).getAttribute('href'),origin);
        assert.equal(catalogRouteParams(href.pathname)?.market,name);assert.equal(href.searchParams.get('city'),city);assert.equal(href.searchParams.has('preparedCut'),false);
      }
      assert.equal(await page.getByText('Не удалось загрузить похожие предложения.',{exact:false}).count(),0);
      assert.equal(await page.getByText('Часть похожих предложений пока не загрузилась.',{exact:false}).count(),scenario.name==='neighbor-failed'?1:0);
      assert.equal(await page.evaluate(()=>localStorage.getItem('avtocena_city')),staleCity,'bound recommendation context does not rewrite visitor preferences');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no page-level horizontal overflow');
      const ownBefore=JSON.stringify(observed.filter((_,index)=>expected[index].market==='georgia'));
      for(const target of [expected.find(item=>item.market==='georgia'),expected.find(item=>item.market==='china')]){
        const card=page.locator('[data-related-offers] article.ac-catalog-card').filter({has:page.locator(`a[href*="/cars/offer/${target.id}/"]`)});
        await card.locator('a[data-intent-prefetch]').click();await page.waitForURL(url=>offerIdFromPath(url.href)===target.id);await ready(page);
        assert.equal(await page.locator('[data-opened-offer]').getAttribute('data-opened-offer'),target.id);
        assert.equal(new URL(page.url()).searchParams.get('city'),city);assert.equal(new URL(page.url()).searchParams.get('preparedCut'),target.market==='georgia'?cut:foreignCut);
        assert.equal(digits(await page.locator('[data-opened-offer] .ac-price').innerText()),Math.round(target.totalRub));
        await page.goBack({waitUntil:'load'});await ready(page);await page.locator('[data-deferred-recommendations]').scrollIntoViewIfNeeded();await page.locator('[data-related-offers]').waitFor();
        const returned=await observedCards(page);assert.deepEqual(returned.map(item=>offerIdFromPath(item.href)),keys);
        assert.equal(JSON.stringify(returned.filter((_,index)=>expected[index].market==='georgia')),ownBefore);
      }
      await page.locator('[data-related-offers] img').evaluateAll(async images=>{for(const image of images){image.loading='eager';try{await image.decode();}catch{}}});
      assert.ok(await page.locator('[data-related-offers] img').evaluateAll(images=>images.length>0&&images.every(image=>image.complete&&image.naturalWidth>0)));
      await page.locator('[data-related-offers]').evaluate(node=>scrollTo(0,node.getBoundingClientRect().top+scrollY-12));
      const filename=width+'-'+scenario.name+'.png';await page.screenshot({path:path.join(out,filename),fullPage:false});
      const bytes=fs.readFileSync(path.join(out,filename));report.screenshots.push({path:filename,bytes:bytes.length,sha256:hash(bytes)});
      assert.deepEqual(await page.evaluate(()=>window.__georgiaRelatedHydrationErrors),[]);
      Object.assign(check,{passed:true,renderedIds:keys,cardCount:keys.length,ownCardCount:8,crossMarkets:scenario.name==='full'?['china','europe']:['china'],
        requestStatus:200,city,preparedCut:cut,foreignPreparedCut:foreignCut,staleStoredCity:staleCity,ownCardAndPricePreservedOnBack:true,
        partial:scenario.name==='neighbor-failed',imagesDecoded:true,ownAndForeignNavigation:true});
    }catch(error){check.error=String(error.stack||error);throw error;}finally{await context.close();}
  }
  assert.equal(report.cases.length,4);assert.ok(report.cases.every(value=>value.passed));assert.equal(report.screenshots.length,4);
  assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.serverErrors,[]);assert.deepEqual(report.blockedRequests,[]);
  assert.equal(report.externalRequests,0);assert.equal(report.providerAndFxRequests,0);
  assert.equal(hash(JSON.stringify({same,overview,china,europe,currents:[...scenarios.values()].map(value=>value.current)})),sourceHash);
  Object.assign(report,Object.fromEntries(fields.map(field=>[field,true])),{passed:true});
}catch(error){report.error=String(error.stack||error);process.exitCode=1;}
finally {
  await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));globalThis.fetch=originalFetch;
  fs.rmSync(temporary,{recursive:true,force:true});
  report.caseCount=report.cases.length;report.screenshotCount=report.screenshots.length;report.finishedAt=new Date().toISOString();
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({kind:report.kind,passed:report.passed,cases:report.caseCount,screenshots:report.screenshotCount,error:report.error}));
}
