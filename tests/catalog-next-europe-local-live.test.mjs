import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {createEuropeLiveRequestBudget,europeLiveDetailUrlMatches,runEuropeLocalLive}
  from '../scripts/catalog-next/europe-local-live.mjs';
import {europeModelSearchLiveProofPassed,europeRecommendationsLiveProofPassed,EUROPE_MODEL_SEARCH_LIVE_QUERIES}
  from '../scripts/catalog-next/europe-local-code-browser.mjs';
import {EUROPE_MODEL_SEARCH_RUNTIME} from '../scripts/catalog-next/europe-model-search-code-scope.mjs';

const target={generationId:'gen_europe_123_1',manifestSha256:'a'.repeat(64)},id='1'.repeat(24),CITY='Новокузнецк';
const detail='/cars/offer/'+id+'/synthetic-2024?'+new URLSearchParams({market:'europe',city:CITY,preparedCut:target.generationId});
const counts=()=>({apiRequests:0,siteRequests:0});
const sum=value=>Object.values(value).reduce((a,b)=>a+b,0);

test('model search proof requires both scripts, identical identities/prices and broader fragment and family results',()=>{
  const report={modelSearchRequired:true,modelSearchPassed:true,modelSearchCases:EUROPE_MODEL_SEARCH_LIVE_QUERIES.map((query,i)=>
    ({query,total:i<2?286:900,matchedRows:24,identitySha256:(i<2?'a':'b').repeat(64)}))};
  assert.equal(europeModelSearchLiveProofPassed(report),true);
  for(const change of [r=>r.modelSearchRequired=false,r=>r.modelSearchPassed=false,r=>r.modelSearchCases.pop(),
    r=>r.modelSearchCases.reverse(),r=>r.modelSearchCases[1].identitySha256='c'.repeat(64),
    r=>r.modelSearchCases[3].identitySha256='d'.repeat(64),r=>r.modelSearchCases[1].total++,
    r=>r.modelSearchCases[5].identitySha256='e'.repeat(64),r=>r.modelSearchCases[5].total++,
    r=>r.modelSearchCases[3].total++,r=>r.modelSearchCases[0].matchedRows=0,
    r=>r.modelSearchCases.forEach(row=>row.total=286),r=>r.modelSearchCases[0].private='PRIVATE_CANARY',
    r=>r.modelSearchCases[0].query='PRIVATE_CANARY',r=>r.modelSearchCases[0].total=0,
    r=>r.modelSearchCases[0].identitySha256='not-a-digest',r=>r.modelSearchCases.slice(4).forEach(row=>row.total=285)]){
    const changed=structuredClone(report);change(changed);assert.equal(europeModelSearchLiveProofPassed(changed),false);
  }
});

test('recommendation proof requires successful own groups and records actual neighboring availability',()=>{
  const report={recommendationsRequired:true,recommendationsPassed:true,
    recommendationCounts:{sameModel:4,marketRows:4,crossMarketGroups:2,crossMarketRows:7,marketTotal:107121,partial:false}};
  assert.equal(europeRecommendationsLiveProofPassed(report),true);
  assert.equal(europeRecommendationsLiveProofPassed({...report,recommendationCounts:{...report.recommendationCounts,
    crossMarketGroups:0,crossMarketRows:0,partial:true}}),true);
  for(const change of [r=>r.recommendationsRequired=false,r=>r.recommendationsPassed=false,
    r=>r.recommendationCounts.sameModel=0,r=>r.recommendationCounts.marketRows=5,
    r=>r.recommendationCounts.crossMarketGroups=5,r=>r.recommendationCounts.crossMarketRows=9,
    r=>r.recommendationCounts.crossMarketRows=1,r=>r.recommendationCounts.marketTotal=8,
    r=>r.recommendationCounts.partial=null,r=>r.recommendationCounts.private='PRIVATE_CANARY']){
    const changed=structuredClone(report);change(changed);assert.equal(europeRecommendationsLiveProofPassed(changed),false);
  }
});

test('actual observer rejects a Cyrillic mismatch before browser work on the exact search runtime',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'europe-live-model-search-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const oraclePath=path.join(directory,'oracle.json'),output=path.join(directory,'report.json');
  await fs.writeFile(oraclePath,JSON.stringify({runtimeSha:EUROPE_MODEL_SEARCH_RUNTIME,generationManifestSha256:'d'.repeat(64)}));
  const items=Array.from({length:48},(_,index)=>({id:createHash('sha256').update('mobile_de_open:'+index).digest('hex').slice(0,24),
    market:'europe',paidMobilede:true,make:'Synthetic',year:2024,totalRub:1000000+index,galleryImageCount:14,
    preparedEuropeSelection:{generationId:target.generationId,city:CITY}}));
  const requested=[];
  const fetcher=async(input,options)=>{
    const url=new URL(input);assert.equal(url.origin,'https://avtocena.com');assert.equal(options.method,'GET');
    const model=url.searchParams.get('model'),page=Number(url.searchParams.get('page')||1);
    if(model){requested.push(model);assert.equal(url.searchParams.get('preparedCut'),target.generationId);
      assert.equal(url.searchParams.get('city'),CITY);assert.equal(url.searchParams.has('make'),false);}
    const selected=model==='Yaris Cross'||model==='ярис кросс'?items.slice(0,24):items;
    const value=url.pathname==='/api/health'?{ok:true,releaseSha:EUROPE_MODEL_SEARCH_RUNTIME,
      calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'}
      :{ok:true,generationId:target.generationId,preparedEurope:{...target,sourceObservedAt:'2026-12-09T00:00:00.000Z'},
        total:selected.length,page,items:selected.slice((page-1)*24,page*24).map(row=>({...row,totalRub:row.totalRub+(model==='кросс'?1:0)}))};
    return new Response(JSON.stringify(value),{status:200,headers:{'content-type':'application/json',
      'x-avtocena-europe-generation':target.generationId,'x-avtocena-europe-manifest':target.manifestSha256}});
  };
  const environment={EXPECTED_RELEASE_SHA:EUROPE_MODEL_SEARCH_RUNTIME,VERIFICATION_NONCE:'c'.repeat(32),ORACLE_PATH:oraclePath,OUTPUT:output,
    EUROPE_GENERATION_ID:target.generationId,EUROPE_MANIFEST_SHA256:target.manifestSha256,
    PLAYWRIGHT_MODULE:'must-not-load-browser-on-a-failed-search-proof'};
  for(const name of ['KOREA','UAE','GREEN','GEORGIA']){
    environment['PRESERVED_'+name+'_GENERATION_ID']='gen_'+name.toLowerCase()+'_456_1';
    environment['PRESERVED_'+name+'_MANIFEST_SHA256']='e'.repeat(64);
  }
  await assert.rejects(runEuropeLocalLive({environment,fetcher}),/europe_local_live_model_search/);
  const report=JSON.parse(await fs.readFile(output,'utf8'));
  assert.deepEqual(requested,EUROPE_MODEL_SEARCH_LIVE_QUERIES);
  assert.equal(report.passed,false);assert.equal(report.modelSearchPassed,false);
  assert.equal(report.failureDiagnostic.phase,'model_search');assert.equal(report.apiRequests,10);
  assert.equal(report.failureDiagnostic.errorCode,'europe_local_live_model_search');
  assert.equal(JSON.stringify(report).includes(items[0].id),false);
});

test('actual observer rejects recommendation HTTP failure and a wrong saved city before browser work',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'europe-live-recommendations-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const oraclePath=path.join(directory,'oracle.json');
  await fs.writeFile(oraclePath,JSON.stringify({runtimeSha:EUROPE_MODEL_SEARCH_RUNTIME,generationManifestSha256:'d'.repeat(64)}));
  const rows=Array.from({length:48},(_,index)=>({id:createHash('sha256').update('mobile_de_open:'+index).digest('hex').slice(0,24),
    market:'europe',paidMobilede:true,make:'Synthetic',year:2024,totalRub:1000000+index,galleryImageCount:14,
    preparedEuropeSelection:{generationId:target.generationId,city:CITY}}));
  for(const failure of ['http','city']){
    const output=path.join(directory,failure+'.json');let recommendationCalls=0;
    const environment={EXPECTED_RELEASE_SHA:EUROPE_MODEL_SEARCH_RUNTIME,VERIFICATION_NONCE:'c'.repeat(32),ORACLE_PATH:oraclePath,OUTPUT:output,
      EUROPE_GENERATION_ID:target.generationId,EUROPE_MANIFEST_SHA256:target.manifestSha256,
      PLAYWRIGHT_MODULE:'must-not-load-browser-on-failed-recommendations'};
    for(const name of ['KOREA','UAE','GREEN','GEORGIA']){
      environment['PRESERVED_'+name+'_GENERATION_ID']='gen_'+name.toLowerCase()+'_456_1';
      environment['PRESERVED_'+name+'_MANIFEST_SHA256']='e'.repeat(64);
    }
    const fetcher=async(input,options)=>{
      const url=new URL(input);assert.equal(url.origin,'https://avtocena.com');assert.equal(options.method,'GET');
      const headers={'content-type':'application/json','x-avtocena-europe-generation':target.generationId,
        'x-avtocena-europe-manifest':target.manifestSha256};
      if(url.pathname==='/api/health')return Response.json({ok:true,releaseSha:EUROPE_MODEL_SEARCH_RUNTIME,
        calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'});
      if(url.pathname==='/api/catalog/recommendations'){
        recommendationCalls++;assert.equal(url.searchParams.get('id'),rows[0].id);
        assert.equal(url.searchParams.get('markets'),'china,korea,uae,georgia');
        assert.equal(url.searchParams.get('city'),CITY);assert.equal(url.searchParams.get('preparedCut'),target.generationId);
        if(failure==='http')return Response.json({error:'invalid_query'},{status:400});
        const sameModel=structuredClone(rows.slice(1,5));sameModel[0].preparedEuropeSelection.city='Москва';
        return Response.json({kind:'related',current:{id:rows[0].id,market:'europe'},sameModel,marketRows:rows.slice(5,9),
          crossMarketGroups:[],marketTotal:48,partial:false});
      }
      assert.equal(url.pathname,'/api/catalog/search');
      const model=url.searchParams.get('model'),page=Number(url.searchParams.get('page')||1);
      const selected=['Yaris Cross','ярис кросс'].includes(model)?rows.slice(0,24):rows;
      return Response.json({ok:true,generationId:target.generationId,
        preparedEurope:{...target,sourceObservedAt:'2026-12-09T00:00:00.000Z'},total:selected.length,page,
        items:selected.slice((page-1)*24,page*24)},{headers});
    };
    await assert.rejects(runEuropeLocalLive({environment,fetcher}),failure==='http'?/europe_local_live_http/:/europe_local_live_recommendations/);
    const report=JSON.parse(await fs.readFile(output,'utf8'));
    assert.equal(recommendationCalls,1);assert.equal(report.modelSearchPassed,true);assert.equal(report.recommendationsPassed,false);
    assert.equal(report.passed,false);assert.equal(report.failureDiagnostic.phase,'recommendations');assert.equal(report.apiRequests,11);
    assert.equal(JSON.stringify(report).includes(rows[0].id),false);
  }
});

test('live detail link binds the actual stable ID, city and cut before clicking, including its observed RSC response',()=>{
  assert.equal(europeLiveDetailUrlMatches(detail,id,target),true);
  assert.equal(europeLiveDetailUrlMatches(new URL(detail,'https://avtocena.com'),id,target),true);
  assert.equal(europeLiveDetailUrlMatches(detail+'&_rsc=synthetic',id,target),false);
  assert.equal(europeLiveDetailUrlMatches(detail+'&_rsc=synthetic',id,target,{allowRsc:true}),true);
  for(const value of [detail.replace(id,'2'.repeat(24)),detail.replace('synthetic-2024','bad%2fslug'),
    detail.replace('market=europe','market=china'),detail.replace(encodeURIComponent(CITY),'Москва'),
    detail.replace(target.generationId,'gen_europe_124_1'),detail+'&city='+encodeURIComponent(CITY),
    detail+'&preparedCut='+target.generationId,detail+'&private=PRIVATE_CANARY',detail+'#PRIVATE_CANARY',
    'https://foreign.invalid'+detail,'https://user:PRIVATE_CANARY@avtocena.com'+detail,
    'https://avtocena.com:8443'+detail,detail+'&_rsc=',detail+'&_rsc='+'a'.repeat(129),
    detail+'&_rsc=a&_rsc=b']){
    assert.equal(europeLiveDetailUrlMatches(value,id,target,{allowRsc:true}),false);
  }
});

test('mixed API and browser assets share exactly 256 admitted requests and never continue the 257th',()=>{
  const report=counts(),budget=createEuropeLiveRequestBudget(report,{deadline:1000,now:()=>100});
  for(let i=0;i<6;i++)assert.equal(budget.admit({api:true}),true);
  for(let i=0;i<250;i++)assert.equal(budget.admit({type:'script'}),true);
  assert.equal(report.siteRequests,256);assert.equal(report.apiRequests,6);assert.equal(sum(report.requestTypes),256);
  assert.equal(report.budgetExceeded,false);assert.equal(budget.admit({type:'document'}),false);
  assert.equal(report.budgetExceeded,true);assert.equal(report.budgetReason,'site_requests');
  assert.equal(report.requestTypes.document,0);assert.equal(report.siteRequests,256);
  assert.throws(()=>budget.remaining(),/europe_local_live_budget/);
  assert.equal(budget.admit({api:true}),false);assert.equal(report.apiRequests,6);
  budget.expire();assert.equal(report.budgetReason,'site_requests','the first observed limit is retained');
});

test('API cap is 32 independently of static assets; the rejected request changes no counters',()=>{
  const report=counts(),budget=createEuropeLiveRequestBudget(report,{deadline:1000,now:()=>100});
  assert.equal(budget.admit({type:'stylesheet'}),true);
  for(let i=0;i<32;i++)assert.equal(budget.admit({api:true,type:'fetch'}),true);
  assert.equal(budget.admit({type:'font'}),true);
  assert.equal(budget.admit({api:true}),false);
  assert.equal(report.budgetReason,'api_requests');assert.equal(report.apiRequests,32);assert.equal(report.siteRequests,34);
  assert.equal(report.requestTypes.api,32);assert.equal(report.requestTypes.fetch,0);assert.equal(sum(report.requestTypes),34);
});

test('deadline expires independently of HTTP and is sticky, while unknown request types remain private',()=>{
  let now=10;const report=counts(),budget=createEuropeLiveRequestBudget(report,{deadline:240010,now:()=>now});
  assert.equal(budget.remaining(),240000);
  for(const type of ['document','fetch','xhr','PRIVATE_URL https://private.invalid/payload','__proto__','api'])
    assert.equal(budget.admit({type}),true);
  assert.equal(report.requestTypes.other,3);assert.equal(report.requestTypes.api,0);
  assert.equal(JSON.stringify(report).includes('PRIVATE'),false);
  now=240010;assert.throws(()=>budget.remaining(),/europe_local_live_budget/);
  assert.equal(report.budgetReason,'deadline');assert.equal(report.siteRequests,6);
  now=0;assert.equal(budget.admit(),false);assert.throws(()=>budget.remaining(),/europe_local_live_budget/);
});

test('a real observer failure report identifies an exhausted asset budget without leaking a generic browser exception',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'europe-live-budget-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const shim=path.join(directory,'playwright.mjs'),oraclePath=path.join(directory,'oracle.json'),output=path.join(directory,'report.json');
  const release='b'.repeat(40),nonce='c'.repeat(32),events=[];
  const exportedKey='europe-live-budget-'+path.basename(directory);
  globalThis[Symbol.for(exportedKey)]={events};t.after(()=>delete globalThis[Symbol.for(exportedKey)]);
  await fs.writeFile(shim,`const events=globalThis[Symbol.for(${JSON.stringify(exportedKey)})].events;let fence;
    const page={setDefaultTimeout(){},setDefaultNavigationTimeout(){},on(){},async setViewportSize(){},async goto(){
      for(let i=0;i<252;i++)await fence({request:()=>({url:()=> 'https://avtocena.com/_next/static/PRIVATE_CANARY.js',method:()=> 'GET',resourceType:()=> 'script'}),
        async continue(){events.push('continued');},async abort(){events.push('aborted');}});
      throw Error('PRIVATE_EXCEPTION https://private.invalid/secret');}};
    export const chromium={async launch(){return {async newContext(){return {async newPage(){return page;},async route(pattern,handler){fence=handler;}};},async close(){events.push('closed');}};}};`);
  await fs.writeFile(oraclePath,JSON.stringify({runtimeSha:release,generationManifestSha256:'d'.repeat(64)}));
  const items=Array.from({length:48},(_,index)=>({id:createHash('sha256').update('mobile_de_open:'+index).digest('hex').slice(0,24),
    market:'europe',paidMobilede:true,make:'Synthetic',year:2024,totalRub:1000000+index,galleryImageCount:14,
    preparedEuropeSelection:{generationId:target.generationId,city:CITY}}));
  const fetcher=async input=>{
    const url=new URL(input),page=Number(url.searchParams.get('page')||1);
    const value=url.pathname==='/api/health'?{ok:true,releaseSha:release,
      calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'}
      :{ok:true,generationId:target.generationId,preparedEurope:{...target,sourceObservedAt:'2026-12-09T00:00:00.000Z'},
        total:48,page,items:items.slice((page-1)*24,page*24)};
    return new Response(JSON.stringify(value),{status:200,headers:{'content-type':'application/json',
      'x-avtocena-europe-generation':target.generationId,'x-avtocena-europe-manifest':target.manifestSha256}});
  };
  const environment={EXPECTED_RELEASE_SHA:release,VERIFICATION_NONCE:nonce,ORACLE_PATH:oraclePath,OUTPUT:output,
    EUROPE_GENERATION_ID:target.generationId,EUROPE_MANIFEST_SHA256:target.manifestSha256,PLAYWRIGHT_MODULE:pathToFileURL(shim).href};
  for(const name of ['KOREA','UAE','GREEN','GEORGIA']){
    environment['PRESERVED_'+name+'_GENERATION_ID']='gen_'+name.toLowerCase()+'_456_1';
    environment['PRESERVED_'+name+'_MANIFEST_SHA256']='e'.repeat(64);
  }
  await assert.rejects(runEuropeLocalLive({environment,fetcher}),/PRIVATE_EXCEPTION/);
  const report=JSON.parse(await fs.readFile(output,'utf8'));
  assert.equal(report.passed,false);assert.equal(report.apiRequests,5);assert.equal(report.siteRequests,256);
  assert.equal(report.requestTypes.script,251);assert.equal(sum(report.requestTypes),256);
  assert.equal(events.filter(value=>value==='continued').length,251);assert.equal(events.filter(value=>value==='aborted').length,1);
  assert.equal(events.at(-1),'closed');assert.equal(report.budgetExceeded,true);
  assert.deepEqual(report.failureDiagnostic,{version:1,kind:'europe-local-browser-failure-v1',phase:'catalog_navigation',viewport:390,
    errorCode:'europe_local_live_budget',budgetExceeded:true,budgetReason:'site_requests'});
  assert.deepEqual(report.catalogViewports,[]);assert.deepEqual(report.galleryViewports,[]);
  assert.equal(report.productionMutations,0);assert.equal(report.directSupplierApiRequests,0);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE|private\.invalid/);
});
