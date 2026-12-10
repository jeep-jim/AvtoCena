import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import * as proof from '../scripts/catalog-next/japan-grouped-count-live-proof.mjs';
import * as browser from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {checkedJapanDriveGroupedCount,readJapanDriveLiveJson} from '../scripts/catalog-next/japan-drive-live.mjs';
import {JAPAN_GROUPED_COUNT_ALLOWED_PATHS} from '../scripts/catalog-next/japan-grouped-count-code-scope.mjs';
import {plan as retained} from './helpers/catalog-recovery-fixture.mjs';

// Synthetic observations only. This module neither changes the committed
// dormant binding nor creates a source, supplier, browser or release receipt.
const hash=value=>createHash('sha256').update(value).digest('hex');
const runtime='a'.repeat(40),tree='b'.repeat(40);
const rows=JAPAN_GROUPED_COUNT_ALLOWED_PATHS.map(path=>({path,beforeMode:'100644',beforeSha256:hash('before:'+path),
 afterMode:'100644',afterSha256:hash('after:'+path)}));
const sourceBinding={version:1,enabled:true,sourceProof:{version:1,kind:'japan-grouped-count-source-v1',
 retainedRuntime:retained.runtimeSha,runtimeSha:runtime,runtimeTree:tree,runtimeDiffSha256:'c'.repeat(64),
 manifestSha256:hash(JSON.stringify(rows)),files:rows.length},reviewedFiles:rows,retainedImage:'sha256:'+'d'.repeat(64),
 retainedAcceptanceReceiptSha256:'e'.repeat(64),countObservationReceiptSha256:'f'.repeat(64),
 pricingFiles:[...new Set([...retained.pricingToServingFiles,...rows.map(row=>row.path)])].sort(),pricingDiffSha256:'1'.repeat(64)};
const binding={runtimeSha:runtime,nonce:'a'.repeat(32),generationManifestSha256:'b'.repeat(64),oracleSha256:'c'.repeat(64),
 startedAt:'2026-12-10T00:00:00.000Z',finishedAt:'2026-12-10T00:00:10.000Z'};
const plan={...retained,...sourceBinding.sourceProof,...binding,runtimeFiles:rows.map(row=>row.path),
 pricingToServingFiles:sourceBinding.pricingFiles,pricingToServingDiffSha256:sourceBinding.pricingDiffSha256};
const asModule=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
async function moduleCopy(file,replacements=[]){
 const url=new URL('../scripts/catalog-next/'+file,import.meta.url);let source=await fs.readFile(url,'utf8');
 for(const [before,after] of replacements){assert.equal(source.includes(before),true);source=source.replaceAll(before,after);}
 source=source.replaceAll('import.meta.url',JSON.stringify(url.href));
 return asModule(source.replace(/(from\s+['"])(\.\.?\/[^'"]+)(['"])/g,(_all,left,name,right)=>left+new URL(name,url).href+right));
}
const bindingModule=asModule(`export const JAPAN_GROUPED_COUNT_BINDING=${JSON.stringify(sourceBinding)};
 export const JAPAN_GROUPED_COUNT_RETAINED_RUNTIME=${JSON.stringify(retained.runtimeSha)};
 export const JAPAN_GROUPED_COUNT_RETAINED_SERVING_PLAN=${JSON.stringify(retained)};`);
const scopeModule=await moduleCopy('japan-grouped-count-code-scope.mjs',[["'./japan-grouped-count-binding.mjs'",JSON.stringify(bindingModule)]]);
const browserModule=await moduleCopy('japan-drive-code-browser.mjs',[["'./japan-grouped-count-code-scope.mjs'",JSON.stringify(scopeModule)]]);
const bound=await import(browserModule);
const liveModule=await moduleCopy('japan-drive-live.mjs',[["'./japan-drive-code-browser.mjs'",JSON.stringify(browserModule)]]);
const boundLive=await import(liveModule);

function count(){return {url:proof.japanDriveGroupedCountApiUrl(),httpStatus:200,mimeCategory:'json',bodySha256:'d'.repeat(64),
 checkedAt:'2026-12-10T00:00:02.000Z',total:73,countIncomplete:false,itemRows:0,countSummary:{total:73,stale:false,
 observedAt:'2026-12-10T00:00:01.000Z',upperBound:false,countProof:{version:1,kind:'japan-admitted-grouped',complete:true,
 predicateVersion:proof.JAPAN_GROUPED_COUNT_PREDICATE,requestedQueryHash:proof.JAPAN_GROUPED_COUNT_QUERY_HASH,
 selectionKey:proof.JAPAN_GROUPED_COUNT_SELECTION_KEY,queryHash:'e'.repeat(64),evidenceEpoch:'f'.repeat(64),
 schemaContractSha256:proof.JAPAN_GROUPED_COUNT_SCHEMA_SHA256,identityMode:'same-statement-global-distinct',
 optionalFieldsMode:'same-statement-ambiguity-default',sourceObservedAt:'2026-12-10T00:00:01.000Z',responseSha256:'1'.repeat(64),
 sourceTotal:100,sourceDistinctTotal:100,groupedTotal:100,groupCount:3,unknownGroups:2,knownWeight:80,unknownWeight:20,
 knownAdmittedTotal:60,unknownAdmittedTotal:13,admittedTotal:73}}};}
function dom(rows){return {countStatus:'exact',countLabel:'73',sourceTotal:null,marketTotal:'73',countProof:'japan-admitted-grouped',
 countQueryHash:proof.JAPAN_GROUPED_COUNT_QUERY_HASH,countObservedAt:'2026-12-10T00:00:01.000Z',countLoadedRows:rows};}
function report(exact=true){
 const value={version:1,kind:'japan-drive-live-v1',release:runtime,nonce:binding.nonce,generationManifestSha256:binding.generationManifestSha256,
  oracleSha256:binding.oracleSha256,city:'Новокузнецк',viewports:[390,1280],passed:true,
  ...Object.fromEntries(browser.JAPAN_DRIVE_LIVE_FLAGS.map(key=>[key,true])),
  driveCountIconPassed:true,driveContinuationPassed:true,ownerScenarioPassed:true,imagesBlocked:true,
  queries:['awd','fwd'].map((drive,i)=>({drive,url:bound.japanDriveCatalogUrl(drive,runtime),passed:true,rows:24,
   idsSha256:['d','e'][i].repeat(64),total:null,countSummary:null,hasMore:true,sourceState:'local_drive_selection',
   sourceScopeComplete:true,sourcePageSize:48,sourceReads:2,sourceFresh:true})),
  browserObservations:['awd','fwd','back'].flatMap(label=>[390,1280].map(width=>({label,width,drive:label==='fwd'?'fwd':'awd',rows:24,
   idsSha256:(label==='fwd'?'e':'d').repeat(64),countStatus:'partial',countLabel:'',sourceTotal:null,marketTotal:null,iconRows:24,
   ...(exact&&label!=='fwd'?dom(24):{})}))),
  continuation:{drive:'awd',width:1280,clicked:true,firstRows:24,rows:48,uniqueIds:48,firstIdsSha256:'d'.repeat(64),idsSha256:'f'.repeat(64),
   apiIdsSha256:'1'.repeat(64),retainedPrefix:true,apiPage:2,apiRows:24,nextPage:3,queryPreserved:true,cursorMatched:true,total:null,
   sourceScopeComplete:true,countLabel:'',sourceTotal:null,marketTotal:null,iconRows:48,...(exact?dom(48):{})},
  productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:9,siteRequests:205,elapsedMs:10000,checkedAt:binding.finishedAt};
 value.interactionTimings=[
  {label:'initial',method:'goto-to-linked-cards',width:1280,url:bound.japanDriveUnfilteredCatalogUrl(runtime),elapsedMs:800,rows:24},
  ...[['awd','filter-click-to-correct-visible-cards','awd','d'],['fwd','goto-to-correct-visible-cards','fwd','e'],
   ['back','history-back-to-correct-visible-cards','awd','d'],['append','show-more-click-to-correct-visible-cards','awd','f']]
   .map(([label,method,drive,id])=>({label,method,width:1280,url:bound.japanDriveCatalogUrl(drive,runtime),elapsedMs:600,
    rows:label==='append'?48:24,idsSha256:id.repeat(64)}))];
 if(exact){value.groupedCount=count();value.driveGroupedCountPassed=true;}
 return value;
}
function python(payload={}){
 const code=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin)
if v.get('bound'):m.JAPAN_GROUPED_COUNT_BINDING=v['binding']
print(json.dumps({'api':[bool(m.japan_drive_grouped_count_api_passed(x)) for x in v.get('api',[])],
 'reports':[bool(m.japan_drive_live_passed(x,v['plan'],v['oracle'])) for x in v.get('reports',[])]}))`;
 const result=spawnSync('python3',['-I','-B','-c',code,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
  {encoding:'utf8',timeout:20000,input:JSON.stringify({binding:sourceBinding,plan,oracle:binding.oracleSha256,...payload}),maxBuffer:16384});
 assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);
}

test('grouped public proof rejects incomplete global identity, changed selection, weights, schema and stale source in both validators',()=>{
 const good=count(),cases=[good],change=fn=>{const value=structuredClone(good);fn(value);cases.push(value);};
 for(const total of [0,24,47,null,-1,9007199254740992])change(v=>{v.total=v.countSummary.total=v.countSummary.countProof.admittedTotal=total;});
 for(const key of ['sourceTotal','sourceDistinctTotal','groupedTotal','knownWeight','unknownWeight','unknownGroups','knownAdmittedTotal','unknownAdmittedTotal'])
  change(v=>{v.countSummary.countProof[key]++;});
 change(v=>{v.countSummary.countProof.groupCount=500;});change(v=>{v.countSummary.countProof.kind='japan-admitted-scalar';});
 change(v=>{v.countSummary.countProof.predicateVersion='japan-drive-unknown-groups-v1';});
 change(v=>{v.countSummary.countProof.predicateVersion='japan-drive-unknown-groups-v2';});
 change(v=>{v.countSummary.countProof.schemaContractSha256='0'.repeat(64);});
 change(v=>{v.countSummary.countProof.selectionKey=JSON.stringify({city:'Новокузнецк',drive:'awd',hideSanctioned:'1',market:'japan'});});
 change(v=>{v.countSummary.countProof.requestedQueryHash='0'.repeat(64);});
 change(v=>{v.countSummary.countProof.identityMode='inferred-primary-key';});change(v=>{v.countSummary.countProof.complete=false;});
 change(v=>{v.countSummary.countProof.optionalFieldsMode='guessed-schema';});change(v=>{v.countSummary.countProof.evidenceEpoch=null;});
 change(v=>{v.countSummary.countProof.responseSha256=null;});change(v=>{v.countSummary.countProof.private='unknown';});
 change(v=>{v.countSummary.stale=true;});change(v=>{v.countSummary.upperBound=true;});change(v=>{v.countIncomplete=true;});
 change(v=>{v.itemRows=24;});change(v=>{v.httpStatus=503;});change(v=>{v.mimeCategory='non_json';});
 change(v=>{v.countSummary.observedAt=v.countSummary.countProof.sourceObservedAt='2026-12-09T23:30:02.000Z';});
 change(v=>{v.countSummary.observedAt=v.countSummary.countProof.sourceObservedAt='2026-12-10T00:00:03.000Z';});
 change(v=>{v.checkedAt='2026-02-30T00:00:02.000Z';});
 const expected=cases.map((_,i)=>i===0);
 assert.deepEqual(cases.map(proof.japanDriveGroupedCountApiPassed),expected);
 assert.deepEqual(python({api:cases}).api,expected);
 const noMillis=structuredClone(good);noMillis.checkedAt=noMillis.checkedAt.replace('.000','');
 noMillis.countSummary.observedAt=noMillis.countSummary.countProof.sourceObservedAt=noMillis.countSummary.observedAt.replace('.000','');
 assert.equal(proof.japanDriveGroupedCountApiPassed(noMillis),true);assert.deepEqual(python({api:[noMillis]}).api,[true]);
});

test('only exact successor accepts grouped number at24, Back and48 while LIST and FWD remain uncounted',()=>{
 assert.equal(browser.japanDriveGroupedCountLiveRuntime(runtime),false);
 for(const old of [retained.runtimeSha,retained.retainedRuntime,'bd4dd6dd48fa4fc7525f5f2c8952320eb67394a6'])
  assert.equal(bound.japanDriveGroupedCountLiveRuntime(old),false);
 assert.equal(bound.japanDriveGroupedCountLiveRuntime(runtime),true);
 const good=report(),cases=[good,report(false)],change=fn=>{const value=structuredClone(good);fn(value);cases.push(value);};
 change(v=>{v.groupedCount.countSummary=null;});change(v=>{v.driveGroupedCountPassed=false;});
 for(const i of [0,1,4,5]){
  change(v=>{v.browserObservations[i].countLabel='';});change(v=>{v.browserObservations[i].countQueryHash='0'.repeat(64);});
  change(v=>{v.browserObservations[i].countObservedAt='2026-12-10T00:00:02.000Z';});
 }
 change(v=>{v.continuation.countLabel='48';v.continuation.marketTotal='48';});change(v=>{v.continuation.countLoadedRows=24;});
 change(v=>{v.continuation.countStatus='stale';});change(v=>{v.continuation.retainedPrefix=false;});
 change(v=>{v.continuation.uniqueIds=47;});change(v=>{v.continuation.cursorMatched=false;});
 change(v=>{v.continuation.total=73;});change(v=>{v.queries[0].countSummary=count().countSummary;});
 change(v=>{v.queries[0].sourceFresh=false;});change(v=>{v.queries[0].sourceReads=9;});
 change(v=>{v.browserObservations[2]={...v.browserObservations[2],...dom(24)};});
 change(v=>{v.browserObservations[0].iconRows=23;});change(v=>{v.city='Владивосток';});
 change(v=>{v.interactionTimings.pop();});change(v=>{v.apiRequests=21;});change(v=>{v.directSupplierApiRequests=1;});
 const expected=cases.map((_,i)=>i===0);
 assert.deepEqual(cases.map(value=>bound.japanDriveLiveAcceptancePassed(value,binding)),expected);
 assert.deepEqual(python({bound:true,reports:cases}).reports,expected);
 assert.deepEqual(python({reports:[good]}).reports,[false]);
 assert.equal(browser.japanDriveLiveAcceptancePassed(good,binding),false);
});

test('grouped producer admits one exact public count URL, passes real transport hash, and refuses unbound/changed requests before I/O',async()=>{
 const fresh=count();fresh.countSummary.observedAt=fresh.countSummary.countProof.sourceObservedAt=new Date().toISOString();
 const body={ok:true,items:[],total:73,countIncomplete:false,countSummary:fresh.countSummary};
 const raw=JSON.stringify(body),transport={httpStatus:200,mimeCategory:'json',bodySha256:hash(raw)};
 assert.equal(checkedJapanDriveGroupedCount(body,transport).total,73);
 for(const value of [{...body,total:null},{...body,countSummary:null},{...body,ok:false},{...body,items:[{}]}])
  assert.throws(()=>checkedJapanDriveGroupedCount(value,transport),/grouped_count/);
 let calls=0;const fetcher=async(url,options)=>{calls++;assert.equal(String(url),'https://avtocena.com'+proof.japanDriveGroupedCountApiUrl());
  assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');
  return new Response(raw,{status:200,headers:{'content-type':'application/json'}});};
 const options={runtimeSha:runtime,deadline:Date.now()+1000,requestOrdinal:1,fetcher,check:boundLive.checkedJapanDriveGroupedCount};
 const observed=await boundLive.readJapanDriveLiveJson(proof.japanDriveGroupedCountApiUrl(),options);
 assert.equal(observed.bodySha256,hash(raw));assert.equal(observed.total,73);assert.equal(calls,1);
 for(const url of [proof.japanDriveGroupedCountApiUrl()+'&hideSanctioned=1',proof.japanDriveGroupedCountApiUrl().replace('drive=awd','drive=fwd')])
  await assert.rejects(boundLive.readJapanDriveLiveJson(url,options),/request_kind/);
 await assert.rejects(readJapanDriveLiveJson(proof.japanDriveGroupedCountApiUrl(),options),/request_kind/);
 assert.equal(calls,1);
});
