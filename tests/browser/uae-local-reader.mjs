import '../helpers/server-only-hook.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {mock} from 'node:test';
import {build} from 'esbuild';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import {uaeRow,writeUaeFixtureGeneration,acceptUaeFixture} from '../helpers/uae-local-reader-fixture.mjs';
import {koreaRow,writeKoreaFixtureGeneration,acceptKoreaFixture} from '../helpers/korea-local-reader-fixture.mjs';
import {fixture as chinaFixture,row as chinaRow} from '../helpers/china-pricing-worker-fixture.mjs';
import {buildChinaPricingGeneration} from '../../scripts/catalog-next/pricing-generation.mjs';
import {searchLocalUae,readLocalUaeOffer,localUaeCounts,localUaePublicRates,resetLocalUaeReaderForTests} from '../../apps/web/lib/catalog/uae-local-reader.ts';
import {searchLocalKorea,resetLocalKoreaReaderForTests} from '../../apps/web/lib/catalog/korea-local-reader.ts';
import {searchLocalChina,resetLocalChinaReaderForTests} from '../../apps/web/lib/catalog/china-local-reader.ts';
import {offerCardPath} from '../../apps/web/lib/catalog/offer-url.ts';
import {parseEngineCc} from '../../apps/web/lib/catalog/engine-input.ts';
import {applyEncyclopediaCalculation,compileModelFacts,checksum,modelKey,hasEncyclopediaCalculationEvidence} from '../../apps/web/lib/encyclopedia/calculation-index.ts';

const root=process.cwd(),require=createRequire(import.meta.url),out=path.join(root,'artifacts/uae-local');
const hash=value=>createHash('sha256').update(value).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={version:1,kind:'uae-local-reader-browser-v1',mode:'controlled-runtime-fixture',passed:false,
  viewports:[390,1440],cases:0,screenshots:0,externalRequests:0,catalogPassed:false,filterPassed:false,
  paginationPassed:false,sameCityDetailPassed:false,allYearsPassed:false,retainedMarketsPassed:false,
  identityPassed:false,overflowPassed:false,startedAt:new Date().toISOString(),
  scope:'Actual CatalogCard, CatalogLoadMore, CatalogFilters, InlineOfferParameters and PriceTrend, with SSR and hydration. Next navigation/server-action transport is a loopback fixture; inventory, filters, totals, city ledgers, detail and neighbor cards come from actual immutable SQLite readers. Prepared UAE/Korea scalar fixtures and an actual China worker fixture; no supplier, live FX, live server or production acceptance claim.',
  checks:[],blockedRequests:[],pageErrors:[],serverErrors:[],readerRequests:[],transportRequests:[]};
let browser,server,temporary;const cleanups=[];
const css=`:root{--ac-surface:#1c212b;--ac-surface-2:#272d38;--ac-text:#f5f7fa;--ac-muted:#aeb9c9;--ac-border:#424d5e;--ac-red:#ff3545}*{box-sizing:border-box}body{margin:0;background:#131720;color:var(--ac-text);font:16px Arial,sans-serif}main{max-width:1340px;margin:auto;padding:24px}main>header{margin-bottom:24px}header>span{font-size:12px;color:#aeb9c9}h1{font-size:32px;font-weight:800;margin:12px 0}h2{font-size:20px;font-weight:700;margin:18px 0}button,input{font:inherit}button{cursor:pointer}input{color:inherit;max-width:100%}a{color:inherit}aside{margin-top:40px;padding-top:18px;border-top:1px solid var(--ac-border)}.retained-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;max-width:700px}[data-saved-offer]{min-width:0}.ac-offer-price-panel{padding:20px;border-radius:20px;background:#272d38}.ac-price{font-weight:800}.ac-price-trend-label{margin-bottom:8px}.ac-inline-parameters{max-width:740px}[data-saved-breakdown]{margin:20px 0;padding:20px;background:#232a35;border-radius:18px}[data-saved-breakdown] p{display:flex;justify-content:space-between;gap:16px;margin:12px 0}.ac-inline-parameters input{color:#fff;background:#1c212b}.ac-inline-parameters svg{max-width:24px;max-height:24px}@media(max-width:600px){main{padding:14px}h1{font-size:27px}.retained-grid{grid-template-columns:1fr}.ac-price{font-size:28px}}`;
const git=object=>execFileSync('git',['rev-parse',object],{cwd:root,encoding:'utf8'}).trim();
const dataJson=value=>JSON.stringify(value).replace(/</g,'\\u003c');
const digit=value=>Number(String(value).replace(/[^0-9]/g,''));
const catalogPaths=new Set(['/cars','/cars/uae']);
const urls=new Set([...catalogPaths,'/fixture.js','/fixture.css','/favicon.ico','/__uae/search','/api/catalog/brand-counts','/api/catalog/models',
  '/api/catalog/rates','/api/catalog/saved-previews']);
function fixtureOfferId(pathname){
  const match=pathname.match(/^\/cars\/offer\/([a-f0-9]{24})(?:\/([a-z0-9]+(?:-[a-z0-9]+)*))?$/);
  return match&&(!match[2]||match[2].length<=160)?match[1]:null;
}
// The real search API converts URL numbers before calling the typed reader.
// Keep the original URL query separately for the actual filter controls.
function fixtureReaderQuery(query){
  const n=value=>{const x=Number(value);return Number.isFinite(x)&&x>0?x:undefined;};
  const page=Object.hasOwn(query,'page')?Number(query.page):1;
  assert.ok(Number.isSafeInteger(page)&&page>=1&&Number.isSafeInteger(page*48),'valid UAE page at the URL boundary');
  return {...query,budgetFrom:n(query.budgetFrom),budgetTo:n(query.budgetTo||query.budget),
    yearFrom:n(query.yearFrom),yearTo:n(query.yearTo),mileageFrom:n(query.mileageFrom),mileageTo:n(query.mileageTo),
    engineFrom:parseEngineCc(query.engineFrom),engineTo:parseEngineCc(query.engineTo),
    powerFrom:n(query.powerFrom),powerTo:n(query.powerTo),page:n(query.page),pageSize:n(query.pageSize)};
}
async function overflow(page){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal overflow');}
async function ready(page){await page.waitForFunction(()=>window.__uaeReady);assert.deepEqual(await page.evaluate(()=>window.__uaeHydrationErrors),[]);}
async function retained(page){return page.locator('[data-retained-market]').evaluateAll(nodes=>nodes.map(node=>({market:node.dataset.retainedMarket,id:node.dataset.retainedId,rub:node.dataset.retainedRub,text:node.innerText})));}
async function cardIds(page){return page.locator('[data-saved-offer]').evaluateAll(nodes=>nodes.map(node=>node.dataset.savedOffer));}
async function visiblePrice(page){return digit(await page.locator('[data-saved-detail-price] .ac-price').first().innerText());}
async function ledger(page){return page.locator('[data-saved-breakdown] [data-price-line]').evaluateAll(nodes=>nodes.map(node=>({id:node.dataset.priceLine,amountRub:Number(node.dataset.priceAmountRub)})));}

try{
  report.runtimeSha=git('HEAD');report.runtimeTree=git('HEAD^{tree}');
  temporary=fs.mkdtempSync(path.join(os.tmpdir(),'uae-browser-'));
  const privateFields={cardImageUrl:'',images:[],vin:undefined,frameNumber:undefined};
  const scalarOffers=Array.from({length:40},(_,i)=>uaeRow(String(48100000+i),{...privateFields,year:2000+i%25,
    make:i%2?'Hyundai':'Kia',model:i%2?'Avante':'K5',powerHp:i%2?150:180,powerKw:(i%2?150:180)/1.35962,
    icePowerKw:(i%2?150:180)/1.35962,utilizationPowerKw:(i%2?150:180)/1.35962,...(i===0?{year:1900}:{}),
    ...(i===1?{year:0,sourcePrice:null,totalRub:null,publicVisibleRub:null,sellerPriceRub:null,calculationStatus:'needs_data',calculationSnapshot:null,powerHp:null,powerKw:null,engineCc:null}:{}),
  }));
  // Explicit synthetic canonical facts certify only these prepared scalar
  // fixtures. Run the production compiler/matcher instead of hand-writing an
  // attestation or bypassing the UAE manual-specification display policy.
  const canonicalModels=[{make:'Hyundai',model:'Avante',powerHp:150},{make:'Kia',model:'K5',powerHp:180}];
  const models=Object.fromEntries(canonicalModels.map(({make,model,powerHp})=>{
    const years=[...new Set(scalarOffers.filter(row=>row.make===make&&row.model===model&&Number(row.totalRub)>0).map(row=>row.year))];
    return [modelKey(make,model),compileModelFacts({id:'browser-fixture-'+modelKey(make,model),make,model,revision:'synthetic-fixture',
      variants:years.map(year=>({id:`synthetic-${year}`,year,trim:'1.6 Fixture',status:'observed',markets:['europe'],
        fuel:'petrol',powertrainKind:'combustion',engineCc:1591,powerHp,powerKw:powerHp/1.35962,icePowerKw:powerHp/1.35962,
        transmission:'automatic',drive:'fwd',bodyType:'sedan'}))})];
  }));
  const encyclopedia={version:1,models,digest:checksum(models),manifestDigest:checksum({kind:'synthetic-browser-canonical-facts',models}),createdAt:'2026-12-03T07:00:00.000Z'};
  const offers=scalarOffers.map(row=>{
    if(!(Number(row.totalRub)>0))return row;
    const prepared=applyEncyclopediaCalculation(row,encyclopedia);
    assert.ok(hasEncyclopediaCalculationEvidence(prepared),'priced fixture has canonical identity/value-bound evidence');
    assert.equal(prepared.totalRub,row.totalRub);assert.equal(prepared.publicVisibleRub,row.publicVisibleRub);
    assert.deepEqual(prepared.calculationSnapshot,row.calculationSnapshot);
    return prepared;
  });
  assert.equal(offers[0].year,1900);assert.equal(offers[1],scalarOffers[1]);assert.equal(hasEncyclopediaCalculationEvidence(offers[1]),false);
  const uae=await writeUaeFixtureGeneration(path.join(temporary,'uae'),{run:'48100000001',offers});
  await acceptUaeFixture(uae.root,uae);process.env.CATALOG_UAE_LOCAL_ROOT=uae.root;
  const korea=await writeKoreaFixtureGeneration(path.join(temporary,'korea'),{run:'48100000002',offers:[koreaRow('48120001',privateFields)]});
  await acceptKoreaFixture(korea.root,korea);process.env.CATALOG_KOREA_LOCAL_ROOT=korea.root;
  const cf=await chinaFixture({mock,after:fn=>cleanups.push(fn)},{offers:[chinaRow('48130001',privateFields)]});
  cf.options.generationId='gen_china_48100000003_1';const china=await buildChinaPricingGeneration(cf.options);
  mock.timers.reset();process.chdir(root);
  process.env.CATALOG_CHINA_LOCAL_GENERATION_DIR=cf.options.outputDirectory;
  process.env.CATALOG_CHINA_LOCAL_MANIFEST_SHA256=china.manifestSha256;
  process.env.CATALOG_CHINA_LOCAL_RUNTIME_SHA=china.manifest.runtimeSha;
  let forbiddenNetwork=0;
  mock.method(globalThis,'fetch',async()=>{forbiddenNetwork++;throw Error('fixture_external_fetch_forbidden');});
  const city='Новокузнецк',cut=uae.manifest.generationId;
  const uaebase={market:'uae',city,preparedCut:cut};
  const readRetained=async()=>[...(await searchLocalChina({market:'china',city})).items,...(await searchLocalKorea({market:'korea',city})).items];
  const retainedBefore=await readRetained(),retainedDigest=hash(JSON.stringify(retainedBefore));
  assert.deepEqual(retainedBefore.map(row=>row.market),['china','korea']);
  assert.ok(retainedBefore.every(row=>Number(row.totalRub)>0));
  const fixtureIds=new Set([...offers,...retainedBefore].map(row=>row.id));
  const sourceFiles=[path.join(uae.root,'accepted.json'),path.join(korea.root,'accepted.json'),
    path.join(cf.options.outputDirectory,'GENERATION.json')];
  const sourceBefore=sourceFiles.map(file=>hash(fs.readFileSync(file)));
  const first=await searchLocalUae(uaebase,{includeFacets:true});assert.equal(first.total,40);
  const detailId=offers[3].id,detail=(await readLocalUaeOffer(detailId,city,cut)).offer;
  const card=(await searchLocalUae({...uaebase,pageSize:48})).items.find(row=>row.id===detailId);
  assert.equal(detail.totalRub,card.totalRub);
  const canonicalDetailHref=offerCardPath(card),canonicalDetailUrl=new URL(canonicalDetailHref,'http://fixture');
  assert.equal(fixtureOfferId(canonicalDetailUrl.pathname),detailId);
  assert.equal(canonicalDetailUrl.searchParams.get('market'),'uae');
  assert.equal(canonicalDetailUrl.searchParams.get('preparedCut'),cut);
  assert.equal(canonicalDetailUrl.searchParams.get('city'),city);
  report.fixture={generationId:cut,manifestSha256:uae.manifestSha256,rows:40,oldId:offers[0].id,unknownUnpricedId:offers[1].id,
    detailId,city,totalRub:detail.totalRub,retained:retainedBefore.map(({market,id,totalRub})=>({market,id,totalRub})),
    encyclopedia:{kind:'synthetic-canonical-fixture',digest:encyclopedia.digest,boundPricedRows:offers.filter(row=>Number(row.totalRub)>0).length,unpricedRowsUntouched:1}};

  const next={name:'loopback-next-transport',setup(builder){
    builder.onResolve({filter:/^next\/(navigation|link)$/},args=>({path:args.path,namespace:'next-fixture'}));
    builder.onLoad({filter:/.*/,namespace:'next-fixture'},args=>({loader:'jsx',resolveDir:root,contents:args.path.endsWith('navigation')
      ?`const router={push:url=>location.assign(url),replace:url=>location.replace(url),refresh:()=>location.reload(),back:()=>history.back(),prefetch(){}};export const useRouter=()=>router;export const usePathname=()=>typeof location==='undefined'?'/cars':location.pathname;export const useSearchParams=()=>new URLSearchParams(typeof location==='undefined'?'':location.search);`
      :`import React from 'react';export default function Link({children,prefetch,...props}){return React.createElement('a',props,children)}`}));
    builder.onResolve({filter:/(?:catalog|green-corner)-load-more-action$/},()=>({path:'action',namespace:'reader-action'}));
    builder.onLoad({filter:/.*/,namespace:'reader-action'},()=>({loader:'tsx',resolveDir:root,contents:
      `import React from 'react';import {SavedUaeCard} from './tests/browser/uae-local-reader-fixture';export class JapanCatalogRefreshRequired extends Error{};export async function loadMoreCatalog(query,page){const response=await fetch('/__uae/search?'+new URLSearchParams({...query,page:String(page)}));if(!response.ok)throw Error('fixture_reader_request_failed');const result=await response.json();return {...result,page,ids:result.items.map(row=>row.id),cards:result.items.map(row=><SavedUaeCard key={row.id} offer={row}/>)};}export const loadMoreGreenCorner=loadMoreCatalog;`}));
  }};
  const common={bundle:true,jsx:'automatic',tsconfig:'apps/web/tsconfig.json',loader:{'.module.css':'local-css'},
    define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},plugins:[next],logLevel:'silent'};
  await build({...common,entryPoints:['tests/browser/uae-local-reader-fixture.tsx'],platform:'browser',format:'iife',outfile:path.join(temporary,'fixture.js')});
  await build({...common,stdin:{contents:`import React from 'react';import {renderToString} from 'react-dom/server';import {UaeLocalReaderFixture} from './tests/browser/uae-local-reader-fixture';export const render=payload=>renderToString(React.createElement(UaeLocalReaderFixture,{payload}));`,resolveDir:root,loader:'tsx'},
    platform:'node',format:'cjs',outfile:path.join(temporary,'server.cjs')});
  const {render}=require(path.join(temporary,'server.cjs'));
  const ssrCatalog=render({kind:'catalog',query:uaebase,result:first,retained:retainedBefore});
  const ssrDetail=render({kind:'detail',query:uaebase,offer:detail,retained:retainedBefore});
  assert.equal((ssrCatalog.match(/data-saved-offer=/g)||[]).length,24);
  const retainedBoundary='<aside data-retained-markets';
  assert.ok(ssrCatalog.includes(retainedBoundary));assert.ok(ssrDetail.includes(retainedBoundary));
  const [catalogMarkup,retainedMarkup]=ssrCatalog.split(retainedBoundary);
  const catalogArticles=(catalogMarkup.match(/<article(?:\s|>)/g)||[]).length;
  const retainedArticles=(retainedMarkup.match(/<article(?:\s|>)/g)||[]).length;
  assert.equal(catalogArticles,24,'all saved catalog rows render actual production cards during SSR');
  assert.equal(retainedArticles,retainedBefore.length);
  assert.ok(ssrCatalog.includes('data-catalog-total="40"'));
  assert.ok(ssrDetail.includes(`data-detail-offer="${detailId}"`));
  assert.ok(ssrDetail.includes(`data-total-rub="${detail.totalRub}"`));
  assert.ok(ssrDetail.includes('Сохранённая структура цены'));
  const detailPrice=ssrDetail.split(retainedBoundary)[0].match(/class="ac-price [^"]*"[^>]*><span>([^<]+)<\/span>/);
  assert.equal(digit(detailPrice?.[1]),detail.totalRub,'actual SSR price text equals the saved same-city total');
  assert.doesNotMatch(ssrCatalog+ssrDetail,/PRIVATE-VIN|PRIVATE-FRAME|raw-private-fixture/);
  const second=await searchLocalUae(fixtureReaderQuery({...uaebase,page:'2'}));
  assert.equal(second.page,2);assert.equal(second.total,40);assert.equal(second.items.length,16);
  assert.equal(second.preparedUae.generationId,cut);
  assert.deepEqual([...first.items,...second.items].map(row=>row.id).sort(),offers.map(row=>row.id).sort());
  const yearFiltered=await searchLocalUae(fixtureReaderQuery({...uaebase,yearTo:'2014',pageSize:'48'}));
  const expectedYears=offers.filter(row=>row.year>0&&row.year<=2014).map(row=>row.id).sort();
  assert.equal(yearFiltered.total,expectedYears.length);assert.deepEqual(yearFiltered.items.map(row=>row.id).sort(),expectedYears);
  assert.ok(yearFiltered.items.some(row=>row.id===offers[0].id));assert.ok(!yearFiltered.items.some(row=>row.id===offers[1].id));
  report.ssrBuildPassed=true;
  report.ssr={catalogRows:24,catalogArticles,retainedArticles,total:40,detailId,totalRub:detail.totalRub,
    detailVisibleRub:digit(detailPrice[1]),retainedMarkets:retainedBefore.map(row=>row.market),
    readerBoundary:{page2Rows:second.items.length,yearTo:2014,filteredRows:yearFiltered.total,oldRetained:true,unknownExcluded:true}};
  const styled=await postcss([tailwind({content:['tests/browser/uae-local-reader-fixture.tsx','apps/web/components/catalog/**/*.{tsx,ts}','apps/web/components/home/CitySelector.tsx']})])
    .process('@tailwind utilities;'+fs.readFileSync('apps/web/app/public-polish.css','utf8')+css,{from:undefined});
  const bundleCss=fs.existsSync(path.join(temporary,'fixture.css'))?fs.readFileSync(path.join(temporary,'fixture.css'),'utf8'):'';
  fs.writeFileSync(path.join(temporary,'fixture.css'),bundleCss+'\n'+styled.css);
  server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://fixture');
      if(req.method!=='GET'){res.writeHead(405);res.end();return;}
      if(['/fixture.js','/fixture.css'].includes(url.pathname)){res.setHeader('Content-Type',url.pathname.endsWith('.js')?'application/javascript':'text/css');res.end(fs.readFileSync(path.join(temporary,url.pathname.slice(1))));return;}
      if(url.pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
      // These are ordinary reads made by the actual price/card components.
      // Serve the saved FX receipt and the fixture's explicit absence of saved
      // calculations without allowing a live rate, supplier or private lookup.
      if(url.pathname==='/api/catalog/rates'){
        assert.equal(url.search,'');
        const result=await localUaePublicRates();assert.ok(result&&Array.isArray(result.rates));
        report.transportRequests.push({kind:'saved_rates',generationId:cut,currencies:result.rates.map(row=>row.currency)});
        res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));return;
      }
      if(url.pathname==='/api/catalog/saved-previews'){
        assert.deepEqual([...url.searchParams.keys()],['ids']);
        const ids=String(url.searchParams.get('ids')||'').split(',');
        assert.ok(ids.length>0&&ids.length<=50&&new Set(ids).size===ids.length&&ids.every(id=>fixtureIds.has(id)));
        report.transportRequests.push({kind:'saved_previews',ids:ids.length,present:0});
        res.setHeader('Content-Type','application/json');res.end(JSON.stringify({previews:Object.fromEntries(ids.map(id=>[id,null]))}));return;
      }
      const query=Object.fromEntries(url.searchParams);query.market='uae';query.city||=city;query.preparedCut||=cut;
      const readerQuery=fixtureReaderQuery(query);
      if(url.pathname==='/__uae/search'){
        const result=await searchLocalUae(readerQuery,{includeFacets:true});report.readerRequests.push({kind:'page',page:Number(query.page)||1,city:query.city,generationId:result.preparedUae.generationId,total:result.total});
        res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));return;
      }
      if(url.pathname==='/api/catalog/brand-counts'||url.pathname==='/api/catalog/models'){
        const result=await localUaeCounts(readerQuery),payload=url.pathname.endsWith('brand-counts')
          ?{generationId:cut,counts:result.counts,modelCounts:result.modelCounts}
          :{items:result.models};res.setHeader('Content-Type','application/json');res.end(JSON.stringify(payload));return;
      }
      let payload;
      if(catalogPaths.has(url.pathname))payload={kind:'catalog',query,result:await searchLocalUae(readerQuery,{includeFacets:true}),retained:await readRetained()};
      else if(fixtureOfferId(url.pathname)){
        const found=await readLocalUaeOffer(fixtureOfferId(url.pathname),query.city,query.preparedCut);
        if(!found?.offer){res.writeHead(404);res.end();return;}
        payload={kind:'detail',query,offer:found.offer,retained:await readRetained()};
      }else{res.writeHead(404);res.end();return;}
      report.readerRequests.push({kind:payload.kind,city:query.city,generationId:query.preparedCut,total:payload.result?.total,id:payload.offer?.id});
      const markup=render(payload).replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g,(_all,open,body,close)=>open+body.replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&amp;/g,'&')+close);
      res.setHeader('Content-Type','text/html; charset=utf-8');res.end(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root">${markup}</div><script>window.__uaePayload=${dataJson(payload)}</script><script defer src="/fixture.js"></script></body></html>`);
    }catch(error){report.serverErrors.push(error.message);res.writeHead(500);res.end('fixture_reader_failed');}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin=`http://127.0.0.1:${server.address().port}`;
  const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  for(const width of [390,1440])for(const scenario of ['catalog','filters','detail']){
    const check={width,scenario,passed:false};report.checks.push(check);
    const context=await browser.newContext({viewport:{width,height:1000},isMobile:width===390,hasTouch:width===390,locale:'ru-RU',serviceWorkers:'block'});
    const storedCity=scenario==='detail'?'Москва':city;
    await context.addCookies([{name:'avtocena_city',value:encodeURIComponent(storedCity),url:origin}]);
    await context.addInitScript(value=>{localStorage.setItem('avtocena_city',value);Object.defineProperty(navigator,'connection',{value:{saveData:true},configurable:true});},storedCity);
    const page=await context.newPage();page.on('pageerror',error=>report.pageErrors.push(error.message));
    await page.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin===origin&&request.method()==='GET'&&(urls.has(url.pathname)||fixtureOfferId(url.pathname))){await route.continue();return;}
      if(url.origin!==origin)report.externalRequests++;
      report.blockedRequests.push({method:request.method(),path:url.pathname,external:url.origin!==origin});await route.abort();
    });
    try{
      if(scenario==='catalog'){
        let release;const scriptReady=new Promise(resolve=>{release=resolve;});await page.route('**/fixture.js',route=>release(route));
        await page.goto(origin+'/cars?'+new URLSearchParams(uaebase),{waitUntil:'commit'});
        await page.locator('[data-catalog-loaded-count="24"]').waitFor();
        const ssr=await cardIds(page);assert.equal(ssr.length,24);assert.equal(await page.locator('[data-saved-offer] article').count(),24);
        await (await scriptReady).continue();await ready(page);assert.deepEqual(await cardIds(page),ssr);
        const neighbors=await retained(page);assert.equal(neighbors.length,2);
        await page.getByRole('button',{name:'Показать ещё',exact:true}).click();await page.locator('[data-catalog-loaded-count="40"]').waitFor();
        const all=await cardIds(page);assert.equal(new Set(all).size,40);assert.deepEqual([...all].sort(),offers.map(row=>row.id).sort());
        assert.equal(await page.locator('[data-saved-offer] article').count(),40);
        const old=page.locator(`[data-saved-offer="${offers[0].id}"]`),unknown=page.locator(`[data-saved-offer="${offers[1].id}"]`);
        assert.match(await old.innerText(),/1900/);assert.match(await unknown.innerText(),/Год уточняется/);assert.match(await unknown.innerText(),/Цена по запросу/);
        assert.equal(await unknown.locator('img').count(),0);assert.match(await unknown.innerText(),/Фото загружается/);
        const links=await page.locator('[data-saved-offer] article a').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href')));
        for(const link of links){const url=new URL(link,origin);assert.equal(url.searchParams.get('market'),'uae');assert.equal(url.searchParams.get('preparedCut'),cut);assert.equal(url.searchParams.get('city'),city);}
        const chosen=page.locator(`[data-saved-offer="${detailId}"]`);assert.equal(Number(await chosen.getAttribute('data-total-rub')),detail.totalRub);
        check.detailHref=await chosen.locator('a').first().getAttribute('href');assert.equal(check.detailHref,canonicalDetailHref);
        assert.deepEqual(await retained(page),neighbors);
        await overflow(page);await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(out,`${width}-catalog.png`)});report.screenshots++;
        Object.assign(check,{ssrHydrationSame:true,paginationCount:40,oldAndUnknownRetained:true,unpricedAndNoPhotoRetained:true,identityBound:true,retainedUnchanged:true,overflow:false});
      }else if(scenario==='filters'){
        await page.goto(origin+'/cars?'+new URLSearchParams(uaebase));await ready(page);
        if(width===390)await page.getByRole('button',{name:'Открыть фильтры',exact:true}).click();
        else await page.getByRole('button',{name:'Расширенные фильтры',exact:true}).click();
        const scope=width===390?page.getByRole('dialog',{name:'Фильтры каталога'}):page;
        const input=scope.getByRole('textbox',{name:'Год: до',exact:true}).first();
        await input.fill('2014');await input.press('Enter');
        await page.waitForURL(url=>url.pathname==='/cars/uae'&&url.searchParams.get('yearTo')==='2014');await ready(page);
        assert.equal(new URL(page.url()).pathname,'/cars/uae','filters use the real canonical market route');
        const expected=await searchLocalUae(fixtureReaderQuery({...uaebase,yearTo:'2014'}));
        assert.equal(Number(await page.locator('[data-catalog-total]').getAttribute('data-catalog-total')),expected.total);
        const actual=await cardIds(page);assert.deepEqual(actual,expected.items.map(row=>row.id));
        assert.ok(actual.includes(offers[0].id));assert.ok(!actual.includes(offers[1].id));
        assert.ok((await page.locator('[data-saved-offer]').evaluateAll(nodes=>nodes.map(node=>Number(node.dataset.year)))).every(year=>year>0&&year<=2014));
        await overflow(page);Object.assign(check,{actualFilterControl:true,numericYearExcludesUnknown:true,expectedTotal:expected.total,ids:actual,overflow:false});
      }else{
        const href=report.checks.find(row=>row.width===width&&row.scenario==='catalog')?.detailHref;
        assert.equal(href,canonicalDetailHref,'detail navigation follows the actual rendered card href');
        const expectedUrl=new URL(href,origin);assert.equal(fixtureOfferId(expectedUrl.pathname),detailId);
        assert.equal(expectedUrl.searchParams.get('preparedCut'),cut);assert.equal(expectedUrl.searchParams.get('city'),city);
        let release;const scriptReady=new Promise(resolve=>{release=resolve;});await page.route('**/fixture.js',route=>release(route));
        await page.goto(expectedUrl.href,{waitUntil:'commit'});await page.locator('[data-saved-detail-price]').waitFor();
        assert.equal(page.url(),expectedUrl.href);assert.equal(await page.locator('[data-detail-offer]').getAttribute('data-detail-offer'),detailId);
        assert.equal(await visiblePrice(page),detail.totalRub);const ssrLedger=await ledger(page);
        assert.equal(ssrLedger.reduce((sum,row)=>sum+row.amountRub,0),detail.totalRub);
        await (await scriptReady).continue();await ready(page);await page.waitForTimeout(850);
        assert.equal(await visiblePrice(page),card.totalRub);assert.deepEqual(await ledger(page),ssrLedger);
        const trigger=page.getByRole('button',{name:`Выбрать город. Сейчас: ${city}`,exact:true});await trigger.click();
        const dialog=page.getByRole('dialog',{name:'Выбор города',exact:true});await dialog.getByRole('textbox',{name:'Поиск города',exact:true}).fill(city);
        await dialog.getByRole('button',{name:new RegExp('^'+city+'(?:\\s|$)')}).first().click();await dialog.waitFor({state:'detached'});await page.waitForTimeout(850);
        assert.equal(await visiblePrice(page),card.totalRub);assert.deepEqual(await ledger(page),ssrLedger);
        const stored=await page.evaluate(()=>({local:localStorage.getItem('avtocena_city'),cookie:decodeURIComponent(document.cookie.split(';').map(x=>x.trim()).find(x=>x.startsWith('avtocena_city='))?.slice(14)||'')}));
        assert.deepEqual(stored,{local:'Москва',cookie:'Москва'});await overflow(page);
        await page.screenshot({path:path.join(out,`${width}-detail.png`)});report.screenshots++;
        Object.assign(check,{totalRub:card.totalRub,ledger: ssrLedger,ssrHydrationSame:true,sameCityNoCalculation:true,oldCookieIgnored:true,identityBound:true,overflow:false});
      }
      assert.deepEqual(await page.evaluate(()=>window.__uaeHydrationErrors),[]);check.passed=true;report.cases++;
    }catch(error){check.error=String(error.stack||error);await page.screenshot({path:path.join(out,`${width}-${scenario}-failure.png`)}).catch(()=>{});throw error;}
    finally{await context.close();}
  }
  assert.equal(report.cases,6);assert.equal(report.screenshots,4);assert.equal(forbiddenNetwork,0);assert.equal(report.externalRequests,0);
  assert.deepEqual(report.blockedRequests,[]);assert.deepEqual(report.serverErrors,[]);assert.deepEqual(report.pageErrors,[]);
  assert.equal(hash(JSON.stringify(await readRetained())),retainedDigest);assert.deepEqual(sourceFiles.map(file=>hash(fs.readFileSync(file))),sourceBefore);
  Object.assign(report,{catalogPassed:true,filterPassed:true,paginationPassed:true,sameCityDetailPassed:true,allYearsPassed:true,
    retainedMarketsPassed:true,identityPassed:true,overflowPassed:true,passed:true,providerAndFxRequests:forbiddenNetwork});
}catch(error){report.error=String(error.stack||error);process.exitCode=1;}
finally{
  await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));
  await resetLocalUaeReaderForTests();await resetLocalKoreaReaderForTests();await resetLocalChinaReaderForTests();
  for(const cleanup of cleanups.reverse())await cleanup();mock.restoreAll();mock.timers.reset();process.chdir(root);
  if(temporary)await fsp.rm(temporary,{recursive:true,force:true});
  report.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({kind:report.kind,mode:report.mode,passed:report.passed,cases:report.cases,screenshots:report.screenshots,externalRequests:report.externalRequests,error:report.error}));
}
