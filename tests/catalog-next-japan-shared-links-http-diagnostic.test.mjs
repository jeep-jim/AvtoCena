import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import './helpers/offline-fetch.mjs';
import {runJapanSharedLinksLive,japanSharedLinksFailureDiagnostic} from '../scripts/catalog-next/japan-shared-links-live.mjs';

const runtime='1'.repeat(40),nonce='2'.repeat(32),generation='3'.repeat(64);
const privateBody='PRIVATE_RESPONSE_BODY https://private.invalid/source?token=PRIVATE_TOKEN';
const privateMimeParameter='; private="https://private.invalid/PRIVATE_MIME"';
const calculationVersion='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90';
const item={id:'ajes-stats-DIAGNOSTIC',market:'japan',make:'HONDA',model:'STEP WAGON',chassisCode:'RP7',
 auctionGrade:'4.5',mileageKm:26000,engineCc:1500};
const json=value=>new Response(JSON.stringify(value),{status:200,headers:{'content-type':'application/json; charset=utf-8'}});

async function fixture(t,{status=503,contentType='application/json',at=4,payload,denyBody=true}={}){
 const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'japan-shared-http-'));
 t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
 const oracle=path.join(temporary,'oracle.json'),output=path.join(temporary,'report.json');
 await fs.writeFile(oracle,JSON.stringify({runtimeSha:runtime,generationManifestSha256:generation}));
 const requests=[];let bodyReads=0;
 const rejected=new Response(Buffer.from(payload===undefined?privateBody:JSON.stringify(payload)),
  {status,headers:contentType===null?{}:{'content-type':contentType}});
 if(denyBody)Object.defineProperty(rejected,'body',{get(){bodyReads++;throw Error('HTTP rejection must not read PRIVATE_RESPONSE_BODY');}});
 let thrown;
 try{
  await runJapanSharedLinksLive({environment:{EXPECTED_RELEASE_SHA:runtime,VERIFICATION_NONCE:nonce,ORACLE_PATH:oracle,OUTPUT:output,
   PLAYWRIGHT_MODULE:path.join(temporary,'browser-must-not-start.mjs')},fetcher:async(input,options)=>{
    const url=new URL(input);assert.equal(url.origin,'https://avtocena.com');
    assert.equal(options.method,'GET');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');
    assert.equal(options.credentials,'omit');assert.ok(options.signal instanceof AbortSignal);assert.equal(options.signal.aborted,false);
    requests.push({path:url.pathname,countOnly:url.searchParams.get('countOnly'),chassis:url.searchParams.get('chassis'),
     grades:url.searchParams.get('auctionGrade')});
    if(requests.length===at)return rejected;
    if(url.pathname==='/api/health')return json({ok:true,releaseSha:runtime,calculationVersion});
    assert.equal(url.pathname,'/api/catalog/search');
    return json(url.searchParams.get('countOnly')==='1'?{ok:true,total:null,countIncomplete:true,countSummary:null}
     :{ok:true,page:1,pageSize:24,total:null,items:[item],hasMore:false,nextCursor:null,sourceScopeComplete:false});
   }});
 }catch(error){thrown=error;}
 assert.ok(thrown,'the unsuccessful response must reject the actual live runner');
 const report=JSON.parse(await fs.readFile(output,'utf8'));
 assert.equal(report.passed,false);assert.deepEqual(report.browserObservations,[]);
 assert.equal(report.productionMutations,0);assert.equal(report.directSupplierApiRequests,0);assert.equal(report.unexpectedRequests,0);
 return {thrown,report,requests,bodyReads};
}

for(const scenario of [
 {name:'503 JSON at the legacy count',status:503,contentType:'Application/JSON'+privateMimeParameter,at:4,phase:'count',mimeCategory:'json'},
 {name:'200 HTML at the legacy count',status:200,contentType:'text/html'+privateMimeParameter,at:4,phase:'count',mimeCategory:'html'},
 {name:'200 unsupported JSON media type',status:200,contentType:'application/problem+json'+privateMimeParameter,at:4,phase:'count',mimeCategory:'other'},
 {name:'503 without a media type at health',status:503,contentType:null,at:1,phase:'health',mimeCategory:'missing'},
 {name:'502 text after successful single-chassis counts',status:502,contentType:'text/plain'+privateMimeParameter,at:8,phase:'multi_count',mimeCategory:'text'},
 {name:'503 JSON after the successful legacy count',status:503,contentType:'application/json',at:5,phase:'count',mimeCategory:'json'},
])test('actual live HTTP rejection records bounded facts for '+scenario.name,async t=>{
 const f=await fixture(t,scenario);
 assert.equal(f.thrown.message,'japan_shared_links_live_http');
 assert.deepEqual(f.report.failureDiagnostic,{phase:scenario.phase,viewport:null,errorCode:'japan_shared_links_live_http',
  httpStatus:scenario.status,mimeCategory:scenario.mimeCategory,requestOrdinal:scenario.at});
 assert.equal(f.requests.length,scenario.at,'no retry or later request follows the rejected response');
 assert.equal(f.report.apiRequests,scenario.at);assert.equal(f.report.siteRequests,scenario.at);assert.equal(f.bodyReads,0);
 if(scenario.at>3){
  assert.equal(f.report.legacyApiPassed,true);assert.equal(f.report.canonicalApiPassed,true);assert.equal(f.report.equalResultsPassed,true);
  assert.equal(f.report.firstPageRows,1);assert.equal(f.requests.at(-1).countOnly,'1');
 }
 if(scenario.at===5){assert.equal(f.requests[3].grades,'3.5%7C4%7C5%7C4.5');assert.equal(f.requests[4].grades,'3.5|4|5|4.5');}
 if(scenario.at===8){assert.equal(f.report.countSemanticsPassed,true);assert.equal(f.report.multiChassis.legacyApiPassed,true);
  assert.equal(f.report.multiChassis.canonicalApiPassed,true);assert.equal(f.report.multiChassis.equalResultsPassed,true);}
 const safe=JSON.stringify(f.report.failureDiagnostic);
 for(const forbidden of ['PRIVATE_','https:',nonce,runtime,generation])assert.ok(!safe.includes(forbidden),forbidden);
 assert.deepEqual(japanSharedLinksFailureDiagnostic(f.thrown,{phase:scenario.phase,viewport:null,budgetExceeded:true}),
  {phase:scenario.phase,viewport:null,errorCode:'japan_shared_links_live_budget'},'the existing budget failure keeps priority');
});

test('200 JSON still reaches strict count validation without borrowed HTTP failure metadata',async t=>{
 const f=await fixture(t,{status:200,contentType:'application/json',payload:{ok:false,total:0},denyBody:false});
 assert.equal(f.thrown.message,'japan_shared_links_live_count');
 assert.deepEqual(f.report.failureDiagnostic,{phase:'count',viewport:null,errorCode:'japan_shared_links_live_count'});
 assert.equal(f.requests.length,5);assert.equal(f.report.countSemanticsPassed,false);
});

test('arbitrary error fields cannot forge trusted HTTP observations or disclose private values',()=>{
 const error=Error('japan_shared_links_live_http');
 for(const key of ['httpStatus','mimeCategory','requestOrdinal','response','url','body'])
  Object.defineProperty(error,key,{get(){throw Error('PRIVATE_ERROR_GETTER');}});
 assert.deepEqual(japanSharedLinksFailureDiagnostic(error,{phase:'count',viewport:null}),
  {phase:'count',viewport:null,errorCode:'japan_shared_links_live_http'});
});
