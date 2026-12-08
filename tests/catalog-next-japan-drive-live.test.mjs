import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {japanDriveApiUrl,checkedJapanDriveSearch,japanDriveFilterUrlMatches,japanDriveFailureDiagnostic}
 from '../scripts/catalog-next/japan-drive-live.mjs';
import {JAPAN_DRIVE_CITY as city,JAPAN_DRIVE_LIVE_FLAGS as flags,japanDriveCatalogUrl,japanDriveLiveAcceptancePassed}
 from '../scripts/catalog-next/japan-drive-code-browser.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF as exact,JAPAN_DRIVE_RETAINED_SERVING_PLAN as retained,JAPAN_DRIVE_CODE_PATHS,
 japanDriveBindingReady} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
const runtime=exact.runtimeSha||'f'.repeat(40),binding={runtimeSha:runtime,nonce:'a'.repeat(32),generationManifestSha256:'b'.repeat(64),
 oracleSha256:'c'.repeat(64),startedAt:'2026-12-08T00:00:00.000Z',finishedAt:'2026-12-08T00:03:00.000Z'};
const search=drive=>({ok:true,page:1,pageSize:24,items:[{id:'ajes-stats-1',market:'japan',drive}],
 hasMore:true,nextCursor:'bound-cursor',total:null,sourceScopeComplete:false});
const live=()=>({version:1,kind:'japan-drive-live-v1',release:runtime,nonce:binding.nonce,
 generationManifestSha256:binding.generationManifestSha256,oracleSha256:binding.oracleSha256,city,viewports:[390,1280],passed:true,
 ...Object.fromEntries(flags.map(k=>[k,true])),queries:['awd','fwd'].map((drive,i)=>({drive,url:japanDriveCatalogUrl(drive),passed:true,
  rows:24,idsSha256:['d','e'][i].repeat(64),total:null,hasMore:true,sourceState:'source_incomplete',sourceScopeComplete:false})),
 browserObservations:['awd','fwd','back'].flatMap(label=>[390,1280].map(width=>({label,width,drive:label==='fwd'?'fwd':'awd',
  rows:24,idsSha256:(label==='fwd'?'e':'d').repeat(64),countStatus:'partial'}))),
 productionMutations:0,directSupplierApiRequests:0,unexpectedRequests:0,apiRequests:4,siteRequests:180,elapsedMs:12000,
 checkedAt:'2026-12-08T00:01:00.000Z'});

test('drive live URL stays global, explicitly Japanese and bounded to the requested first page',()=>{
 for(const drive of ['awd','fwd']){
  const url=new URL(japanDriveApiUrl(drive),'https://avtocena.com');assert.equal(url.pathname,'/api/catalog/search');
  assert.deepEqual(Object.fromEntries(url.searchParams),{drive,sort:'totalRub',city,market:'japan',pageSize:'24',page:'1'});
  assert.equal(japanDriveFilterUrlMatches(japanDriveCatalogUrl(drive),drive),true);
  const more=new URL(japanDriveCatalogUrl(drive));more.searchParams.set('page','2');more.searchParams.set('after','bound-cursor');
  assert.equal(japanDriveFilterUrlMatches(more,drive,{page:2}),true);
  for(const [key,value]of [['market','korea'],['make','Honda'],['model','STEP WAGON'],['chassis','RP7'],['drive','rwd'],['city','Москва'],['sort','year'],['page','3']]){
   const bad=new URL(more);bad.searchParams.set(key,value);assert.equal(japanDriveFilterUrlMatches(bad,drive,{page:2}),false,key);
  }
  for(const [key,value]of [['powerTo','160'],['auctionGrade','5'],['fuel','hybrid'],['yearFrom','2020']]){
   const bad=new URL(more);bad.searchParams.set(key,value);assert.equal(japanDriveFilterUrlMatches(bad,drive,{page:2}),false,'narrowing '+key);
  }
  for(const key of ['city','drive','sort','page']){const bad=new URL(more);bad.searchParams.append(key,bad.searchParams.get(key));
   assert.equal(japanDriveFilterUrlMatches(bad,drive,{page:2}),false,'duplicate '+key);}
  const hidden=new URL(more);hidden.searchParams.append('chassis','');hidden.searchParams.append('chassis','RP7');
  assert.equal(japanDriveFilterUrlMatches(hidden,drive,{page:2}),false);
 }
 for(const url of ['https://foreign.example/cars/japan','https://user@avtocena.com/cars/japan','https://avtocena.com/cars/japan#private'])
  assert.equal(japanDriveFilterUrlMatches(url,'awd'),false);
 assert.throws(()=>japanDriveApiUrl('rwd'),/drive/);
});

test('unknown, ambiguous, two-wheel, foreign or duplicate cars cannot pass AWD API acceptance',()=>{
 const good=search('awd');assert.equal(checkedJapanDriveSearch(good,'awd'),good);
 assert.equal(checkedJapanDriveSearch({...search('fwd'),hasMore:false,nextCursor:null},'fwd').total,null);
 for(const drive of [undefined,null,'fwd','rwd','4WD','unknown','awd|fwd'])
  assert.throws(()=>checkedJapanDriveSearch({...good,items:[{...good.items[0],drive}]},'awd'),/classification/);
 for(const change of [{market:'korea'},{id:'kcar-1'},{id:undefined}])
  assert.throws(()=>checkedJapanDriveSearch({...good,items:[{...good.items[0],...change}]},'awd'),/classification/);
 for(const change of [{ok:false},{items:[]},{items:[good.items[0],good.items[0]]},{page:2},{pageSize:100},{hasMore:'true'},
  {nextCursor:null}])assert.throws(()=>checkedJapanDriveSearch({...good,...change},'awd'),/search/);
 for(const change of [{total:-1},{total:'1'},{total:true},{total:1},{total:10000},{sourceScopeComplete:true},{sourceScopeComplete:undefined},
  {countSummary:{total:10000,upperBound:false}}])assert.throws(()=>checkedJapanDriveSearch({...good,...change},'awd'),/count_scope/);
 // A bounded partial source is honest unknown, not an invented zero or market total.
 assert.equal(checkedJapanDriveSearch(good,'awd').total,null);
 assert.equal(checkedJapanDriveSearch({...good,countSummary:{total:10000,upperBound:true}},'awd').total,null);
});

test('live proof binds both drive queries, all six viewport observations, city and unchanged hard budgets',()=>{
 const good=live();assert.equal(japanDriveLiveAcceptancePassed(good,binding),true);
 const bad=[{...good,version:true},{...good,release:retained.runtimeSha},{...good,nonce:'f'.repeat(32)},
  {...good,oracleSha256:'f'.repeat(64)},{...good,city:'Москва'},{...good,viewports:[390]},
  ...flags.map(k=>({...good,[k]:false})),{...good,apiRequests:21},{...good,siteRequests:241},{...good,elapsedMs:180001},
  {...good,apiRequests:3},{...good,siteRequests:3},{...good,productionMutations:1},{...good,directSupplierApiRequests:1},
  {...good,unexpectedRequests:1},{...good,browserObservations:good.browserObservations.slice(1)},
  {...good,browserObservations:good.browserObservations.map((row,i)=>i===5?{...row,width:390}:row)},
  {...good,browserObservations:good.browserObservations.map((row,i)=>i===4?{...row,idsSha256:'f'.repeat(64)}:row)},
  {...good,browserObservations:good.browserObservations.map((row,i)=>i===0?{...row,countStatus:'exact'}:row)},
  {...good,queries:good.queries.map((row,i)=>i===0?{...row,sourceState:'complete'}:row)},
  {...good,queries:good.queries.map((row,i)=>i===0?{...row,total:10000}:row)},
  {...good,queries:good.queries.map((row,i)=>i===0?{...row,sourceScopeComplete:true}:row)},
  {...good,queries:good.queries.map((row,i)=>i===0?{...row,rows:0}:row)},
  {...good,queries:good.queries.map((row,i)=>i===0?{...row,drive:'fwd'}:row)},
  {...good,queries:good.queries.map((row,i)=>i===0?{...row,url:row.url+'&chassis=RP7'}:row)},
  {...good,queries:good.queries.map(row=>({...row,rows:1})),browserObservations:good.browserObservations.map(row=>({...row,rows:true}))}];
 assert.deepEqual(bad.map(value=>japanDriveLiveAcceptancePassed(value,binding)),bad.map(()=>false));
 for(const checkedAt of ['invalid','2026-12-07T23:59:59.000Z','2026-12-08T00:03:00.001Z'])
  assert.equal(japanDriveLiveAcceptancePassed({...good,checkedAt},binding),false);
 if(japanDriveBindingReady()){
  const plan={...retained,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,runtimeDiffSha256:exact.runtimeDiffSha256,
   retainedRuntime:exact.retainedRuntime,runtimeFiles:[...JAPAN_DRIVE_CODE_PATHS],nonce:binding.nonce,generationManifestSha256:binding.generationManifestSha256};
  const python=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin);print(json.dumps([bool(m.japan_drive_live_passed(row,v['plan'],v['oracle'])) for row in v['reports']]))`;
  const result=spawnSync('python3',['-I','-B','-c',python,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
   {encoding:'utf8',timeout:20000,input:JSON.stringify({plan,oracle:binding.oracleSha256,reports:[good,...bad]})});
  assert.equal(result.status,0,result.stderr||result.stdout);assert.deepEqual(JSON.parse(result.stdout),[true,...bad.map(()=>false)]);
 }
});

test('drive failure diagnostics preserve explicit budget cause without reading arbitrary exception fields',()=>{
 const state={phase:'fwd_browser',viewport:1280};
 assert.deepEqual(japanDriveFailureDiagnostic(Error('japan_drive_live_classification'),state),{...state,errorCode:'japan_drive_live_classification'});
 assert.deepEqual(japanDriveFailureDiagnostic(Error('PRIVATE_HTTP_TOKEN'),{...state,budgetExceeded:true}),{...state,errorCode:'japan_drive_live_budget'});
 let reads=0;const object=Object.defineProperty({},'message',{get(){reads++;throw Error('PRIVATE');}});
 const proxy=new Proxy({},{getOwnPropertyDescriptor(){reads++;throw Error('PRIVATE');}});
 for(const error of [object,proxy,'PRIVATE',null])assert.deepEqual(japanDriveFailureDiagnostic(error,state),{...state,errorCode:'japan_drive_live_operation_failed'});
 assert.equal(reads,0);
});
