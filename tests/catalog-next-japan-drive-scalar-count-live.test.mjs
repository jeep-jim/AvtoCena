import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as browser from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {checkedJapanDriveScalarCount,readJapanDriveLiveJson} from '../scripts/catalog-next/japan-drive-live.mjs';
import {plan as profile} from './helpers/europe-model-search-fixture.mjs';

// Synthetic validator examples only; no supplier/host/browser traffic or live
// acceptance evidence. Rebind only the pending observer pin in an isolated copy.
const scriptUrl=new URL('../scripts/catalog-next/japan-drive-code-browser.mjs',import.meta.url);
const raw=await fs.readFile(scriptUrl,'utf8');
const pin=/^export const JAPAN_DRIVE_SCALAR_COUNT_RUNTIME=.*;$/m;
assert.equal((raw.match(/^export const JAPAN_DRIVE_SCALAR_COUNT_RUNTIME=.*;$/gm)||[]).length,1);
const rebound=raw.replace(pin,`export const JAPAN_DRIVE_SCALAR_COUNT_RUNTIME=${JSON.stringify(profile.runtimeSha)};`)
 .replace(/(from\s+['"])(\.\.?\/[^'"]+)(['"])/g,(_all,left,name,right)=>left+new URL(name,scriptUrl).href+right);
const bound=await import('data:text/javascript;base64,'+Buffer.from(rebound).toString('base64'));
const binding={runtimeSha:profile.runtimeSha,nonce:'a'.repeat(32),generationManifestSha256:'b'.repeat(64),oracleSha256:'c'.repeat(64),
 startedAt:'2026-12-09T00:00:00.000Z',finishedAt:'2026-12-09T00:00:10.000Z'};
const plan={...profile,...binding};
function scalar(){return {url:browser.japanDriveScalarCountApiUrl(),httpStatus:200,mimeCategory:'json',bodySha256:'d'.repeat(64),
 checkedAt:'2026-12-09T00:00:02.000Z',total:73,countIncomplete:false,itemRows:0,countSummary:{total:73,stale:false,
 observedAt:'2026-12-09T00:00:01.000Z',upperBound:false,countProof:{version:1,kind:'japan-admitted-scalar',complete:true,
 predicateVersion:'japan-drive-flat-v1',requestedQueryHash:browser.JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH,queryHash:'e'.repeat(64),localEpoch:'f'.repeat(64),admittedTotal:73}}};}
function dom(rows){return {countStatus:'exact',countLabel:'73',sourceTotal:null,marketTotal:'73',countProof:'japan-admitted-scalar',
 countQueryHash:browser.JAPAN_DRIVE_SCALAR_COUNT_QUERY_HASH,countObservedAt:'2026-12-09T00:00:01.000Z',countLoadedRows:rows};}
function live(exact=false){
 const runtimeSha=profile.runtimeSha;
 const report={version:1,kind:'japan-drive-live-v1',release:runtimeSha,nonce:binding.nonce,generationManifestSha256:binding.generationManifestSha256,
  oracleSha256:binding.oracleSha256,city:'Новокузнецк',viewports:[390,1280],passed:true,...Object.fromEntries(browser.JAPAN_DRIVE_LIVE_FLAGS.map(key=>[key,true])),
  driveCountIconPassed:true,driveContinuationPassed:true,ownerScenarioPassed:true,imagesBlocked:true,
  queries:['awd','fwd'].map((drive,i)=>({drive,url:browser.japanDriveCatalogUrl(drive,runtimeSha),passed:true,rows:24,idsSha256:['d','e'][i].repeat(64),
   total:null,countSummary:null,hasMore:true,sourceState:'local_drive_selection',sourceScopeComplete:true,sourcePageSize:48,sourceReads:2,sourceFresh:true})),
  browserObservations:['awd','fwd','back'].flatMap(label=>[390,1280].map(width=>({label,width,drive:label==='fwd'?'fwd':'awd',rows:24,
   idsSha256:(label==='fwd'?'e':'d').repeat(64),countStatus:'partial',countLabel:'',sourceTotal:null,marketTotal:null,iconRows:24,
   ...(exact&&label!=='fwd'?dom(24):{})}))),
  continuation:{drive:'awd',width:1280,clicked:true,firstRows:24,rows:48,uniqueIds:48,firstIdsSha256:'d'.repeat(64),idsSha256:'f'.repeat(64),
   apiIdsSha256:'1'.repeat(64),retainedPrefix:true,apiPage:2,apiRows:24,nextPage:3,queryPreserved:true,cursorMatched:true,total:null,
   sourceScopeComplete:true,countLabel:'',sourceTotal:null,marketTotal:null,iconRows:48,...(exact?dom(48):{})},
  productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:exact?9:8,siteRequests:205,elapsedMs:10000,checkedAt:binding.finishedAt};
 report.interactionTimings=[
  {label:'initial',method:'goto-to-linked-cards',width:1280,url:browser.japanDriveUnfilteredCatalogUrl(runtimeSha),elapsedMs:800,rows:24},
  ...[['awd','filter-click-to-correct-visible-cards','awd','d'],['fwd','goto-to-correct-visible-cards','fwd','e'],
   ['back','history-back-to-correct-visible-cards','awd','d'],['append','show-more-click-to-correct-visible-cards','awd','f']]
   .map(([label,method,drive,id])=>({label,method,width:1280,url:browser.japanDriveCatalogUrl(drive,runtimeSha),elapsedMs:600,
    rows:label==='append'?48:24,idsSha256:id.repeat(64)}))];
 if(exact){report.scalarCount=scalar();report.driveScalarCountPassed=true;}
 return report;
}
function python(payload){
 const source=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin)
if v.get('bound'):m.JAPAN_DRIVE_SCALAR_COUNT_RUNTIME=v['plan']['runtimeSha']
print(json.dumps({'api':[bool(m.japan_drive_scalar_count_api_passed(x)) for x in v.get('api',[])],
 'reports':[bool(m.japan_drive_live_passed(x,v['plan'],v['oracle'])) for x in v.get('reports',[])]}))`;
 const result=spawnSync('python3',['-I','-B','-c',source,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
  {encoding:'utf8',timeout:20000,input:JSON.stringify({plan,oracle:binding.oracleSha256,...payload}),maxBuffer:16384});
 assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);
}

test('scalar response is positive, closed and fresh; NULL/zero/source counts never acquire the numeric acceptance',()=>{
 const good=scalar(),cases=[good],change=fn=>{const value=structuredClone(good);fn(value);cases.push(value);};
 for(const total of [0,24,47,null,-1,9007199254740992])change(v=>{v.total=v.countSummary.total=v.countSummary.countProof.admittedTotal=total;});
 change(v=>{v.httpStatus=503;});change(v=>{v.mimeCategory='non_json';});change(v=>{v.countIncomplete=true;});change(v=>{v.itemRows=24;});
 change(v=>{v.countSummary=null;});change(v=>{v.countSummary.stale=true;});change(v=>{v.countSummary.upperBound=true;});
 change(v=>{v.countSummary.countProof.kind='japan-source-count';});change(v=>{v.countSummary.countProof.complete=false;});
 change(v=>{v.countSummary.countProof.requestedQueryHash='0'.repeat(64);});change(v=>{v.countSummary.countProof.queryHash=null;});
 change(v=>{v.countSummary.countProof.admittedTotal++;});change(v=>{v.countSummary.private='unpermitted';});change(v=>{v.private='unpermitted';});
 change(v=>{v.countSummary.countProof.private='unpermitted';});change(v=>{v.countSummary.observedAt='2026-12-08T23:30:02.000Z';});
 change(v=>{v.countSummary.observedAt='2026-12-09T00:00:03.000Z';});change(v=>{v.checkedAt='2026-02-30T00:00:02.000Z';});
 const expected=cases.map((_,i)=>i===0);
 assert.deepEqual(cases.map(browser.japanDriveScalarCountApiPassed),expected);
 assert.deepEqual(python({api:cases}).api,expected);
 const summary={...good.countSummary,observedAt:new Date().toISOString()};
 const body={ok:true,items:[],total:73,countIncomplete:false,countSummary:summary};
 const transport={httpStatus:200,mimeCategory:'json',bodySha256:'d'.repeat(64)};
 assert.equal(checkedJapanDriveScalarCount(body,transport).total,73);
 for(const value of [{...body,total:0},{...body,total:null,countSummary:null},{...body,ok:false},{...body,items:[{}]}])
  assert.throws(()=>checkedJapanDriveScalarCount(value,transport),/scalar_count/);
});

test('only the separately bound successor requires the same API number/query/date at24, Back and48; all grid guards remain',async()=>{
 for(const historical of ['5750359b0f5b04584f96d239fce4158cd2a4a863','f9ba7c371674a81b25267b7c77f8a2c9e605f532','34a543698df47a25dfbf9ea614c26b15b7d6814a'])
  assert.equal(browser.japanDriveScalarCountLiveRuntime(historical),false);
 const active=browser.japanDriveScalarCountLiveRuntime(profile.runtimeSha);
 assert.equal(browser.japanDriveLiveAcceptancePassed(live(false),binding),!active);
 assert.equal(browser.japanDriveLiveAcceptancePassed(live(true),binding),active);
 assert.deepEqual(python({reports:[live(false),live(true)]}).reports,[!active,active]);
 const good=live(true),cases=[good,live(false)],change=fn=>{const value=structuredClone(good);fn(value);cases.push(value);};
 change(v=>{v.scalarCount.countSummary=null;});change(v=>{v.scalarCount.total=0;});change(v=>{v.driveScalarCountPassed=false;});
 for(const index of [0,1,4,5]){
  change(v=>{v.browserObservations[index].countLabel='';});
  change(v=>{v.browserObservations[index].countQueryHash='0'.repeat(64);});
  change(v=>{v.browserObservations[index].countObservedAt='2026-12-09T00:00:02.000Z';});
 }
 change(v=>{v.continuation.countLabel='48';v.continuation.marketTotal='48';});
 change(v=>{v.continuation.countStatus='stale';});change(v=>{v.continuation.countLoadedRows=24;});
 change(v=>{v.continuation.retainedPrefix=false;});change(v=>{v.continuation.uniqueIds=47;});change(v=>{v.continuation.cursorMatched=false;});
 change(v=>{v.continuation.total=73;});change(v=>{v.queries[0].countSummary=scalar().countSummary;});
 change(v=>{v.queries[0].rows=23;});change(v=>{v.queries[0].sourceReads=9;});change(v=>{v.queries[0].sourceFresh=false;});
 change(v=>{v.browserObservations[2]={...v.browserObservations[2],...dom(24)};});
 change(v=>{v.browserObservations[0].iconRows=23;});change(v=>{v.city='Владивосток';});
 change(v=>{v.interactionTimings.pop();});change(v=>{v.apiRequests=21;});change(v=>{v.directSupplierApiRequests=1;});
 const expected=cases.map((_,i)=>i===0);
 assert.deepEqual(cases.map(value=>bound.japanDriveLiveAcceptancePassed(value,binding)),expected);
 assert.deepEqual(python({bound:true,reports:cases}).reports,expected);
 if(!active){let calls=0;
  await assert.rejects(readJapanDriveLiveJson(browser.japanDriveScalarCountApiUrl(),{runtimeSha:profile.runtimeSha,
   deadline:Date.now()+1000,requestOrdinal:1,fetcher:async()=>{calls++;throw Error('unexpected IO');}}),/request_kind/);
  assert.equal(calls,0,'an unbound COUNT observer cannot invoke a request');
 }
});
