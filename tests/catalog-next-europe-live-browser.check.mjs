import {isCatalogBrandModelProfile} from '../scripts/catalog-next/catalog-brand-model-code-scope.mjs';
/** Regression of the production observer against an isolated, synthetic Next
 * app and the exact native Link/gallery components. All HTTP is loopback. No
 * route fulfillment, response replacement, production request or native edit.
 * This is observer regression evidence, never production acceptance evidence. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync,spawn} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {runEuropeLocalLive} from '../scripts/catalog-next/europe-local-live.mjs';
import {europeLocalLiveAcceptancePassed,europeModelSearchLiveProofPassed,europeRecommendationsLiveProofPassed} from '../scripts/catalog-next/europe-local-code-browser.mjs';
import {CATALOG_RECOVERY_RUNTIME} from '../scripts/catalog-next/catalog-recovery-code-scope.mjs';
import {europeSavedDetailWitnessesPassed} from '../scripts/catalog-next/europe-saved-detail-live-proof.mjs';
import {EUROPE_MODEL_SEARCH_RUNTIME} from '../scripts/catalog-next/europe-model-search-code-scope.mjs';

const controller=fileURLToPath(new URL('..',import.meta.url)),runtime=path.resolve(process.argv[2]||'');
const require=createRequire(import.meta.url),nativeRequire=createRequire(path.join(runtime,'package.json'));
const plan=JSON.parse(await fs.readFile(path.join(controller,'.github/operations/catalog-next/china-code-serving-plan.json'),'utf8'));
const nativeIdentity=execFileSync('git',['rev-parse','HEAD','HEAD^{tree}'],{cwd:runtime,encoding:'utf8'}).trim().split('\n');
assert.deepEqual(nativeIdentity,[plan.runtimeSha,plan.runtimeTree]);
execFileSync('git',['diff','--quiet','HEAD','--'],{cwd:runtime});
const origin='https://avtocena.com',CITY='Новокузнецк',assetCount=48,hash=raw=>createHash('sha256').update(raw).digest('hex');
const target={generationId:'gen_europe_123_1',manifestSha256:'a'.repeat(64)};
const preserved=Object.fromEntries(['Korea','Uae','Green','Georgia'].map(name=>['preserved'+name+'Target',
  {generationId:'gen_'+name.toLowerCase()+'_456_1',manifestSha256:'e'.repeat(64)}]));
const components=['apps/web/components/catalog/IntentPrefetchLink.tsx','apps/web/components/catalog/VehicleGallery.tsx',
  'apps/web/components/catalog/InlineOfferParameters.tsx','apps/web/components/catalog/SyncedInlineOfferParameters.tsx'];
const before=await Promise.all(components.map(async name=>({name,sha256:hash(await fs.readFile(path.join(runtime,name)))})));
const directory=await fs.mkdtemp(path.join(process.env.RUNNER_TEMP||os.tmpdir(),'europe-live-next-'));
await fs.chmod(directory,0o700);
const report={version:1,kind:'europe-live-observer-regression-v1',mode:'loopback-next-fixture',passed:false,
  runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,nativeComponents:before,assetRequestsPerDocument:assetCount,
  realNextNavigation:true,realNativeGallery:true,realNativeParameters:true,realNativeParameterWrapper:true,responseSubstitutions:0,productionRequests:0,externalRequests:0,cases:[]};
let child,proxy,fixturePort,activeBrowser,resolveChild;const sockets=new Set();let childLog='',childExited=false;
const childDone=new Promise(resolve=>{resolveChild=resolve;});
const fixtureFile=path.join(directory,'fixture-case.json');
const write=async(name,value)=>{const file=path.join(directory,name);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,value,{mode:0o600});};
const serverRead=async relative=>new Promise((resolve,reject)=>{
  const request=https.request({hostname:'127.0.0.1',port:fixturePort,path:relative,method:'GET',rejectUnauthorized:false,
    headers:{host:'avtocena.com'},timeout:30000},response=>{
    let bytes=0;const chunks=[];response.on('data',chunk=>{bytes+=chunk.length;if(bytes>8*1024**2){response.destroy(Error('fixture_response_size'));return;}chunks.push(chunk);});
    response.on('error',reject);response.on('end',()=>resolve(new Response(Buffer.concat(chunks),{status:response.statusCode,
      headers:Object.fromEntries(Object.entries(response.headers).filter(([,value])=>value!==undefined).map(([key,value])=>[key,Array.isArray(value)?value.join(','):String(value)]))})));
  });request.on('timeout',()=>request.destroy(Error('fixture_http_timeout')));request.on('error',reject);request.end();
});
try {
  await write('package.json',JSON.stringify({name:'europe-observer-local-fixture',private:true}));
  await fs.symlink(path.dirname(path.dirname(nativeRequire.resolve('next/package.json'))),path.join(directory,'node_modules'),'dir');
  await write('next.config.mjs',`export default {devIndicators:false,experimental:{externalDir:true},allowedDevOrigins:['avtocena.com'],
    webpack(config){config.cache=false;config.resolve.alias['@']=${JSON.stringify(path.join(runtime,'apps/web'))};return config;}};\n`);
  const rows=Array.from({length:48},(_,index)=>({id:hash('mobile_de_open:'+String(41000000+index)).slice(0,24),sourceOfferId:String(41000000+index),
    market:'europe',paidMobilede:true,make:'Fixture',model:index<24?'Yaris Cross':index<36?'Yaris':'T-Cross',year:2024,totalRub:index===24?1000024:index===25?2000025:null,
    galleryImageCount:index===24?14:index===25?19:0,preparedEuropeSelection:{version:1,generationId:target.generationId,city:CITY}}));
  await write('fixture-data.mjs',`import fs from 'node:fs';
    export const target=${JSON.stringify(target)},rows=${JSON.stringify(rows)},city=${JSON.stringify(CITY)};
    export const scenario=()=>JSON.parse(fs.readFileSync(${JSON.stringify(fixtureFile)},'utf8'));
    export function inventory(){const value=rows.map(row=>({...row}));if(scenario().name==='source_page2')value[25].totalRub=null;
      if(scenario().name==='restored_saved_states'){value[26].totalRub=3000026;value[26].galleryImageCount=12;}return value;}
    export function draft(month=''){return {...Object.fromEntries(['year','productionMonth','productionDay','customsCalculationDate','fuel','engineCc','powerHp','powerKw',
      'hybridKind','power30MinKw','icePowerKw','vehicleCategory','grossVehicleWeightKg','n1IceFuel','transportToBorderRub','deliveryCity'].map(key=>[key,''])),
      year:'2024',productionMonth:month,fuel:'diesel',engineCc:'1248',powerHp:'95',deliveryCity:city};}
    export function savedState(row){if(scenario().name!=='restored_saved_states'||![rows[25].id,rows[26].id].includes(row.id))return null;
      return {version:row.id===rows[25].id?'c1d8b333-6c71-4c97-912d-c1f46c647998':'854e665a-6da9-456d-bc89-eacfd2285c7e',draft:draft('1'),
        calculation:row.id===rows[25].id?null:{totalRub:1800000,deliveryQuote:{city,status:'estimated'},
          breakdown:[{id:'car',amountRub:1705000},{id:'rf-delivery',amountRub:95000}]}};}
    export function search(query){const all=inventory(),filtered=Boolean(query.make);let ordered=all;
      if(filtered&&scenario().name==='filtered_witness')ordered=[all[25],...all.slice(0,25),...all.slice(26)];
      if(filtered&&scenario().name==='restored_saved_states')ordered=[all[25],all[26],all[24],...all.slice(0,24),...all.slice(27)];
      if(['Yaris Cross','ярис кросс'].includes(query.model))ordered=ordered.filter(row=>row.model==='Yaris Cross');
      if(['Cross','кросс'].includes(query.model))ordered=ordered.filter(row=>row.model.includes('Cross'));
      if(['Yaris','ярис'].includes(query.model))ordered=ordered.filter(row=>row.model.includes('Yaris'));
      const page=Number(query.page||1);return {ok:true,generationId:target.generationId,preparedEurope:{...target,sourceObservedAt:'2026-12-09T00:00:00.000Z'},
        total:ordered.length,page,pageSize:24,items:ordered.slice((page-1)*24,page*24)};}
    export function href(row){return '/cars/offer/'+row.id+'/synthetic-2024?'+new URLSearchParams({market:'europe',city,preparedCut:target.generationId});}
    export function checkedQuery(query){if(query.city!==city||query.preparedCut!==target.generationId)throw Error('fixture_wrong_city_or_cut');}
  `);
  await write('app/layout.jsx',`import './fixture.css';
    export default function Layout({children}){return <html lang="ru"><head>${Array.from({length:assetCount},(_,i)=>`<script defer src="/fixture-assets/${i}.js"/>`).join('')}</head><body>{children}</body></html>;}
  `);
  const postcss=nativeRequire('postcss'),tailwind=nativeRequire('tailwindcss');
  const css=await postcss([tailwind({content:[path.join(runtime,'apps/web/components/catalog/VehicleGallery.tsx'),
    path.join(runtime,'apps/web/components/catalog/PhotoBrowser.tsx'),path.join(runtime,'apps/web/components/catalog/RecoverablePhoto.tsx'),
    path.join(runtime,components[2]),path.join(runtime,'apps/web/components/catalog/PriceTrend.tsx'),path.join(runtime,'apps/web/components/home/CitySelector.tsx')]})])
    .process('@tailwind utilities;*{box-sizing:border-box}body{margin:0;font:16px Arial;background:#222;color:#fff}main,section[data-catalog-loaded-count]{max-width:1200px;margin:auto;padding:12px;min-width:0}article{min-width:0;padding:8px}a{color:inherit;display:block}h1{font-size:24px}button{cursor:pointer}img{max-width:100%}',{from:undefined});
  await write('app/fixture.css',css.css);
  await write('app/cars/europe/page.jsx',`import {search,href,checkedQuery} from '../../../fixture-data.mjs';
    import {IntentPrefetchLink} from ${JSON.stringify(path.join(runtime,components[0]))};
    export const dynamic='force-dynamic';
    export default async function Catalog({searchParams}){const query=await searchParams;checkedQuery(query);const result=search(query);
      return <section data-catalog-loaded-count={result.items.length} data-catalog-total={result.total}><h1>Local fixture catalog</h1>
        {result.items.map(row=><article key={row.id}><IntentPrefetchLink href={href(row)}>Fixture {row.id}</IntentPrefetchLink></article>)}</section>;}
  `);
  await write('app/cars/offer/[id]/[slug]/page.jsx',`import {inventory,target,checkedQuery,savedState,draft} from '../../../../../fixture-data.mjs';
    import {VehicleGallery} from ${JSON.stringify(path.join(runtime,components[1]))};
    import {SyncedInlineOfferParameters as InlineOfferParameters} from ${JSON.stringify(path.join(runtime,components[3]))};
    export const dynamic='force-dynamic';
    export default async function Detail({params,searchParams}){const query=await searchParams;checkedQuery(query);const id=(await params).id;const row=inventory().find(row=>row.id===id);
      if(!row)throw Error('fixture_missing_offer');const saved=savedState(row),displayed=saved?saved.calculation?.totalRub:row.totalRub;return <main data-offer-id={row.id} data-prepared-europe-generation={target.generationId}
        data-offer-price-rub={displayed||undefined} data-offer-gallery-count={row.galleryImageCount}><h1>Actual native gallery fixture</h1>
        <VehicleGallery title="Fixture" preserveAllImages images={Array.from({length:row.galleryImageCount},(_,i)=>'/fixture-image-'+i+'.svg')}/>
        <InlineOfferParameters calculationUnavailable={false} preparedEuropeCityContext initialScenario={null} canSave={false} autoCalculate={false}
          offerId={row.id} deliveryMarket="europe" priceIdentity={{id:row.id,market:'europe',sourceId:'mobile_de_open',offerType:'fixed'}}
          savedCalculation={saved} initial={draft()} price={<p className="ac-offer-price-panel">{row.totalRub} ₽</p>}><div/></InlineOfferParameters></main>;}
  `);
  await write('app/api/catalog/search/route.js',`import {search,target} from '../../../../fixture-data.mjs';
    export const dynamic='force-dynamic';export async function GET(request){return Response.json(search(Object.fromEntries(new URL(request.url).searchParams)),
      {headers:{'x-avtocena-europe-generation':target.generationId,'x-avtocena-europe-manifest':target.manifestSha256}});}
  `);
  await write('app/api/catalog/recommendations/route.js',`import {inventory,target,checkedQuery} from '../../../../fixture-data.mjs';
    export const dynamic='force-dynamic';export async function GET(request){const query=Object.fromEntries(new URL(request.url).searchParams);
      checkedQuery(query);if(query.kind!=='related'||query.markets!=='china,korea,uae,georgia')throw Error('fixture_recommendation_query');
      const rows=inventory();if(!rows.some(row=>row.id===query.id))throw Error('fixture_recommendation_identity');
      const others=rows.filter(row=>row.id!==query.id);return Response.json({kind:'related',current:{id:query.id,market:'europe'},
        sameModel:others.slice(0,4),marketRows:others.slice(4,8),crossMarketGroups:[],marketTotal:rows.length,partial:false});}
  `);
  await write('app/api/health/route.js',`export const dynamic='force-dynamic';export async function GET(){return Response.json({ok:true,
    releaseSha:${JSON.stringify(plan.runtimeSha)},calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'});}
  `);
  for(let i=0;i<assetCount;i++)await write('public/fixture-assets/'+i+'.js','window.__fixtureAssets=(window.__fixtureAssets||0)+1;\n');
  await write('fixture-case.json',JSON.stringify({name:'filtered_witness'}));
  execFileSync('/usr/bin/openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=avtocena.com',
    '-addext','subjectAltName=DNS:avtocena.com','-keyout',path.join(directory,'key.pem'),'-out',path.join(directory,'cert.pem')],
    {stdio:'ignore',timeout:15000});
  await fs.chmod(path.join(directory,'key.pem'),0o600);
  await write('server.cjs',`const fs=require('fs'),https=require('https'),next=require(${JSON.stringify(nativeRequire.resolve('next'))});
    const app=next({dev:true,dir:__dirname,hostname:'avtocena.com'});
    app.prepare().then(()=>{const handle=app.getRequestHandler();const server=https.createServer({key:fs.readFileSync(__dirname+'/key.pem'),cert:fs.readFileSync(__dirname+'/cert.pem')},
      (req,res)=>{res.setHeader('cache-control','no-store');return handle(req,res);});
      server.listen(0,'127.0.0.1',()=>process.stdout.write('EUROPE_FIXTURE_READY '+server.address().port+'\\n'));
      process.on('SIGTERM',async()=>{server.closeAllConnections();server.close();await app.close();process.exit(0);});
    }).catch(()=>{process.stderr.write('fixture_start_failed\\n');process.exitCode=1;});
  `);
  child=spawn(process.execPath,[path.join(directory,'server.cjs')],{cwd:directory,env:{PATH:process.env.PATH,
    NODE_ENV:'development',NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});
  const startDeadline=Date.now()+60000;
  const ready=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('fixture_start_timeout')),60000);timer.unref();
    const collect=chunk=>{childLog=(childLog+chunk).slice(-128*1024);const match=childLog.match(/EUROPE_FIXTURE_READY (\d+)\n/);
      if(match){fixturePort=Number(match[1]);clearTimeout(timer);resolve();}};
    child.stdout.on('data',collect);child.stderr.on('data',chunk=>{childLog=(childLog+chunk).slice(-128*1024);});
    child.once('exit',()=>{childExited=true;resolveChild();clearTimeout(timer);if(!fixturePort)reject(Error('fixture_start_failed'));});
  });await ready;assert(Date.now()<=startDeadline);
  // Compile the actual native components and wrapper before the bounded observer.
  // These are synthetic loopback GETs, not a cached browser or replaced response.
  const initialQuery=new URLSearchParams({market:'europe',city:CITY,page:'1',pageSize:'24',preparedCut:target.generationId});
  for(const request of ['/cars/europe?'+initialQuery,'/cars/offer/'+rows[24].id+'/synthetic-2024?'
    +new URLSearchParams({market:'europe',city:CITY,preparedCut:target.generationId}),'/api/health','/api/catalog/search?'+initialQuery]){
    const response=await serverRead(request);assert.equal(response.status,200,'fixture precompile');
  }
  // The proxy can tunnel only the one immutable origin into this local TLS
  // listener. Browser DNS is separately denied, so bad mapping cannot fall
  // through to the real website. No HTTP response is intercepted or fulfilled.
  let proxyDenied=0;
  proxy=http.createServer((req,res)=>{proxyDenied++;req.resume();res.writeHead(403);res.end();});
  proxy.on('connect',(req,socket,head)=>{
    sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.on('error',()=>{});
    if(req.url!=='avtocena.com:443'){proxyDenied++;socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');return;}
    const upstream=net.connect({host:'127.0.0.1',port:fixturePort});sockets.add(upstream);
    upstream.on('close',()=>sockets.delete(upstream));upstream.on('error',()=>socket.destroy());
    upstream.once('connect',()=>{socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');if(head.length)upstream.write(head);socket.pipe(upstream);upstream.pipe(socket);});
    socket.on('close',()=>upstream.destroy());
  });
  await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
  const playwright=require(process.env.PLAYWRIGHT_MODULE||'playwright');
  const modulePath=path.join(directory,'playwright.mjs'),key='europe-real-next-observer-regression';
  await write('playwright.mjs','export const chromium={launch:options=>globalThis[Symbol.for('+JSON.stringify(key)+')].launch(options)};\n');
  const oraclePath=path.join(directory,'oracle.json'),oracleRaw=JSON.stringify({runtimeSha:plan.runtimeSha,generationManifestSha256:'d'.repeat(64)});
  await write('oracle.json',oracleRaw);
  for(const name of ['filtered_witness','source_page2',...((plan.runtimeSha===CATALOG_RECOVERY_RUNTIME||isCatalogBrandModelProfile(plan))?['restored_saved_states']:[])]){
    await fs.writeFile(fixtureFile,JSON.stringify({name}));
    const trace={contexts:0,pages:0,gotos:[],backs:0,documents:0,assets:0,rsc:0,resizes:[],clicks:[],lastDocumentAssets:0,forbiddenBrowserRequests:0};
    globalThis[Symbol.for(key)]={launch:async options=>{
      const browser=await playwright.chromium.launch({...options,proxy:{server:'http://127.0.0.1:'+proxy.address().port},
        args:[...options.args,'--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--disable-background-networking']});
      activeBrowser=browser;const newContext=browser.newContext.bind(browser),closeBrowser=browser.close.bind(browser),contexts=[];
      const capture=async context=>{for(const page of context.pages()){
        const final=await page.evaluate(()=>({clicks:window.__fixtureClicks,assets:window.__fixtureAssets,width:innerWidth,
          rails:[...document.querySelectorAll('[data-gallery-thumbnail-rail]')].map(rail=>({visible:rail.clientWidth>0&&rail.clientHeight>0,
            count:rail.querySelectorAll('button[aria-label^="Открыть фото "]').length,
            selected:[...rail.querySelectorAll('button[aria-pressed="true"]')].map(button=>Number(button.getAttribute('aria-label').match(/\d+$/)?.[0]))}))})).catch(()=>null);
        if(final){trace.clicks=final.clicks;trace.lastDocumentAssets=final.assets;trace.finalGallery={width:final.width,rails:final.rails};}
      }};
      browser.close=async options=>{for(const context of contexts)await capture(context);return closeBrowser(options);};
      browser.newContext=async options=>{
        trace.contexts++;const context=await newContext({...options,ignoreHTTPSErrors:true});
        contexts.push(context);
        await context.routeWebSocket('**/*',socket=>socket.close());
        await context.addInitScript(()=>{window.__fixtureClicks=[];document.addEventListener('click',event=>{
          const link=event.target.closest('a[data-intent-prefetch]'),button=event.target.closest('button[aria-label^="Открыть фото "]');
          if(link)window.__fixtureClicks.push({kind:'detail',id:new URL(link.href).pathname.split('/')[3],width:innerWidth});
          if(button)window.__fixtureClicks.push({kind:'photo',index:Number(button.getAttribute('aria-label').match(/\d+$/)[0]),width:innerWidth,
            retryControl:Boolean(event.target.closest('[aria-label="Повторить фото"]'))});
        },true);});
        const newPage=context.newPage.bind(context),close=context.close.bind(context);
        context.newPage=async()=>{
          trace.pages++;const page=await newPage(),go=page.goto.bind(page),back=page.goBack.bind(page),resize=page.setViewportSize.bind(page);
          page.on('request',request=>{const url=new URL(request.url());if(url.origin!==origin){trace.forbiddenBrowserRequests++;return;}
            if(request.resourceType()==='document')trace.documents++;if(url.pathname.startsWith('/fixture-assets/'))trace.assets++;
            if(url.searchParams.has('_rsc'))trace.rsc++;});
          page.goto=async(url,options)=>{const parsed=new URL(url);trace.gotos.push({path:parsed.pathname,page:parsed.searchParams.get('page'),filtered:parsed.searchParams.has('make')});return go(url,options);};
          page.goBack=async options=>{trace.backs++;return back(options);};
          page.setViewportSize=async value=>{trace.resizes.push(value.width);return resize(value);};return page;
        };
        context.close=async()=>{await capture(context);return close();};return context;
      };return browser;
    }};
    const environment={EXPECTED_RELEASE_SHA:plan.runtimeSha,VERIFICATION_NONCE:'c'.repeat(32),ORACLE_PATH:oraclePath,
      EUROPE_GENERATION_ID:target.generationId,EUROPE_MANIFEST_SHA256:target.manifestSha256,
      PLAYWRIGHT_MODULE:pathToFileURL(modulePath).href,CHROME_BIN:process.env.CHROME_BIN||'/usr/bin/chromium',
      OUTPUT:path.join(directory,name+'-observer.json')};
    for(const [field,value]of Object.entries(preserved)){
      const name=field.slice(9,-6).toUpperCase();environment['PRESERVED_'+name+'_GENERATION_ID']=value.generationId;
      environment['PRESERVED_'+name+'_MANIFEST_SHA256']=value.manifestSha256;
    }
    let result;try{result=await runEuropeLocalLive({environment,fetcher:async(url,options)=>{
      assert.equal(url.origin,origin);assert.equal(options.method,'GET');assert(['/api/health','/api/catalog/search','/api/catalog/recommendations'].includes(url.pathname));
      return serverRead(url.pathname+url.search);
    }});}catch(error){
      const failed=JSON.parse(await fs.readFile(environment.OUTPUT,'utf8'));
      report.failureObservation={case:name,diagnostic:failed.failureDiagnostic,apiRequests:failed.apiRequests,siteRequests:failed.siteRequests,
        requestTypes:failed.requestTypes,catalogViewports:failed.catalogViewports,filteredCatalogViewports:failed.filteredCatalogViewports,
        galleryViewports:failed.galleryViewports,detailHttpResponses:failed.detailHttpResponses,trace};throw error;
    }
    const binding={runtimeSha:plan.runtimeSha,nonce:environment.VERIFICATION_NONCE,generationManifestSha256:'d'.repeat(64),
      oracleSha256:hash(oracleRaw),europeTarget:target,...preserved};
    assert.equal(europeLocalLiveAcceptancePassed(result,binding),true);
    if(plan.runtimeSha===EUROPE_MODEL_SEARCH_RUNTIME){
      assert.equal(europeModelSearchLiveProofPassed(result),true);
      assert.deepEqual(result.modelSearchCases.map(row=>row.total),[24,24,36,36,36,36]);
      assert.equal(europeRecommendationsLiveProofPassed(result),true);
      assert.deepEqual(result.recommendationCounts,{sameModel:4,marketRows:4,crossMarketGroups:0,crossMarketRows:0,marketTotal:48,partial:false});
    }
    const restored=name==='restored_saved_states',witnesses=restored?[rows[25],{...rows[26],galleryImageCount:12},rows[24]]:[name==='filtered_witness'?rows[25]:rows[24]];
    assert.equal(trace.contexts,1);assert.equal(trace.pages,1);assert.equal(trace.backs,witnesses.length);
    const documents=name==='source_page2'?3:2,witness=witnesses.at(-1);
    assert.equal(trace.gotos.length,documents);assert.equal(trace.documents,documents,'hydrated Next Link and Back keep the document');
    assert.deepEqual(trace.gotos.map(row=>[row.page,row.filtered]),name==='source_page2'?[['1',false],['1',true],['2',false]]:[['1',false],['1',true]]);
    assert.equal(trace.lastDocumentAssets,assetCount);assert.equal(trace.assets,documents*assetCount);
    assert(trace.rsc>=1,'the real Next App Router reads an actual RSC detail response');
    assert.equal(result.detailClickAttempts,witnesses.length);assert.equal(result.backNavigationPassed,true);assert(result.detailHttpResponses>=1);
    assert.equal(result.detailHttpFailures,0);assert.equal(result.budgetExceeded,false);assert.equal(result.budgetReason,null);
    assert.deepEqual(result.catalogViewports,[390,1440]);assert.deepEqual(result.filteredCatalogViewports,[390,1440]);
    assert.deepEqual(result.galleryViewports,[390,1440]);assert.equal(result.galleryImageCount,witness.galleryImageCount);
    assert.deepEqual(trace.clicks,witnesses.flatMap(row=>[{kind:'detail',id:row.id,width:390},
      ...[390,1440].flatMap(width=>[{kind:'photo',index:1,width,retryControl:false},{kind:'photo',index:row.galleryImageCount,width,retryControl:false}])]));
    if((plan.runtimeSha===CATALOG_RECOVERY_RUNTIME||isCatalogBrandModelProfile(plan))){
      assert.equal(europeSavedDetailWitnessesPassed(result),true);
      assert.deepEqual(result.detailWitnesses.cases.map(row=>row.state),restored
        ?['restored_saved_edit_requires_quote','restored_saved_quote','pristine']:['pristine']);
      if(restored){assert.equal(result.detailWitnesses.cases[0].displayedTotalRub,null);
        assert.equal(result.detailWitnesses.cases[1].displayedTotalRub,1800000);
        assert.notEqual(result.detailWitnesses.cases[1].displayedTotalRub,result.detailWitnesses.cases[1].listTotalRub);}
    }
    assert(result.apiRequests>=6&&result.apiRequests<=32&&result.siteRequests<=256&&result.elapsedMs<=240000);
    assert.equal(Object.values(result.requestTypes).reduce((a,b)=>a+b,0),result.siteRequests);
    assert.equal(trace.forbiddenBrowserRequests,0);
    assert(6*assetCount+6+6>256,'the old six-document journey exhausts this same fixed asset budget');
    report.cases.push({name,passed:true,contexts:trace.contexts,pages:trace.pages,documents,assets:trace.assets,rsc:trace.rsc,
      backTraversals:trace.backs,detailClicks:result.detailClickAttempts,catalogViewports:result.catalogViewports,
      filteredCatalogViewports:result.filteredCatalogViewports,galleryViewports:result.galleryViewports,
      galleryImageCount:result.galleryImageCount,detailWitnesses:result.detailWitnesses,firstThenLastSelectionsPerWidth:true,backExactUrlAndDom:true,
      apiRequests:result.apiRequests,siteRequests:result.siteRequests,requestTypes:result.requestTypes,
      modelSearchRequired:result.modelSearchRequired,modelSearchPassed:result.modelSearchPassed,modelSearchCases:result.modelSearchCases,
      recommendationsRequired:result.recommendationsRequired,recommendationsPassed:result.recommendationsPassed,recommendationCounts:result.recommendationCounts,
      budgetExceeded:result.budgetExceeded,deniedProxyTunnels:proxyDenied,elapsedMs:result.elapsedMs});
    activeBrowser=null;
  }
  assert.deepEqual(await Promise.all(components.map(async name=>({name,sha256:hash(await fs.readFile(path.join(runtime,name)))}))),before);
  execFileSync('git',['diff','--quiet','HEAD','--'],{cwd:runtime});report.passed=true;
}catch(error){
  report.failure={name:error.name,code:String(error.message).slice(0,180)};
  if(process.env.EUROPE_LIVE_BROWSER_DEBUG==='1')process.stderr.write(childLog+String(error.stack).slice(0,6000)+'\n');
  process.exitCode=1;
}finally{
  delete globalThis[Symbol.for('europe-real-next-observer-regression')];
  await activeBrowser?.close().catch(()=>{});
  for(const socket of sockets)socket.destroy();if(proxy)await new Promise(resolve=>proxy.close(resolve));
  if(child&&!childExited){child.kill('SIGTERM');await Promise.race([childDone,new Promise(resolve=>setTimeout(resolve,5000))]);if(!childExited)child.kill('SIGKILL');}
  await fs.rm(directory,{recursive:true,force:true});
  if(process.env.EUROPE_LIVE_BROWSER_REPORT)await fs.writeFile(process.env.EUROPE_LIVE_BROWSER_REPORT,JSON.stringify(report)+'\n',{mode:0o600,flag:'wx'});
  process.stdout.write(JSON.stringify(report)+'\n');
}
