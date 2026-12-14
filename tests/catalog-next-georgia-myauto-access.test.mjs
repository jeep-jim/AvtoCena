import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import syncFs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {PROFILE,verifyMyAutoAccessInvocation,checkedMyAutoAccessObservation,myAutoAccessRemoteCommand,
 executeMyAutoAccess,runMyAutoAccessObservation} from '../scripts/catalog-next/georgia-myauto-access-entry.mjs';
import {defaultCollectionControls} from '../apps/web/lib/catalog/collection-controls-schema.ts';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const stamp='2026-12-14T17:00:00.000Z';
const git=(root,...args)=>execFileSync('git',['-c','user.name=Offline','-c','user.email=offline@example.invalid',...args],
 {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
function observation(page,status=200){
 return {version:1,kind:'georgia-myauto-access-http-v1',page,startedAt:stamp,observedAt:stamp,requestAttempted:true,
  httpStatus:status,contentType:'application/json',contentEncoding:'identity',bodyComplete:true,bodyBytes:123,bodySha256:'c'.repeat(64),
  listing:status===200?{rows:2,total:12,perPage:2,currentPage:page,lastPage:6}:null,
  outcome:status===200?'listing_response':({401:'unauthorized',403:'forbidden',429:'rate_limited'})[status]
   ||(status>=300&&status<400?'redirect_not_followed':'http_not_successful')};
}
async function fixture(run,{extra=false}={}){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'myauto-access-test-')),root=path.join(directory,'repo'),event=path.join(directory,'event.json');
 try{
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});git(root,'init','-q','--initial-branch=main');
  for(const file of [PROFILE.host,PROFILE.knownHosts]){
   await fs.mkdir(path.dirname(path.join(root,file)),{recursive:true});await fs.copyFile(path.join(ROOT,file),path.join(root,file));
  }
  await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed\n');git(root,'add','--all');git(root,'commit','-qm','reviewed');
  const parent=git(root,'rev-parse','HEAD');
  await fs.writeFile(path.join(root,PROFILE.marker),JSON.stringify({version:1,operation:PROFILE.operation,approvedSourceSha:parent}));
  if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'unreviewed\n');
  git(root,'add','--all');git(root,'commit','-qm','marker');const revision=git(root,'rev-parse','HEAD');
  await fs.writeFile(event,JSON.stringify({before:parent,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const environment={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
   GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'970',GITHUB_SHA:revision,GITHUB_EVENT_PATH:event,
   GITHUB_WORKFLOW_REF:'jeep-jim/AvtoCena/'+PROFILE.workflow+'@refs/heads/main',GITHUB_JOB:'observe',SSH_PRIVATE_KEY:'PRIVATE_KEY'};
  await run({root,environment});
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}
function dependencies(options={}){
 const calls=[],owner=[];
 return {calls,owner,clock:()=>stamp,assertEnabled:async source=>{owner.push(source);return true;},
  execute:async({page,privateKey})=>{assert.equal(privateKey,'PRIVATE_KEY');calls.push(page);return observation(page,options[page]??200);}};
}

test('the actual entry observes only page 1 then page 6 and grants no source or publication authority',async()=>fixture(async args=>{
 const deps=dependencies(),report=await runMyAutoAccessObservation({...args,...deps});
 assert.equal(report.completed,true,report.errorCode);assert.equal(report.pageSixListingObserved,true);
 assert.deepEqual(deps.calls,[1,6]);assert.deepEqual(deps.owner,Array(4).fill(PROFILE.sourceId));
 assert.equal(report.providerRequests,2);assert.equal(report.hostSessions,2);assert.equal(report.ownerControlReads,4);
 assert.equal(report.stopReason,'page_6_listing_observed');assert.equal(report.errorCode,null);
 for(const key of ['sourceCompleteness','publicationAuthority','withdrawalAuthority','runtimeChanged'])assert.equal(report[key],false);
 for(const key of ['storageWrites','hostCatalogWrites'])assert.equal(report[key],0);
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|cookie|authorization/i);
}));

test('401, 403, 429, redirect and 503 are current observations and stop without retry or another page',async()=>fixture(async args=>{
 for(const failedPage of [1,6])for(const status of [401,403,429,302,503]){
  const deps=dependencies({[failedPage]:status}),report=await runMyAutoAccessObservation({...args,...deps});
  assert.equal(report.completed,true);assert.equal(report.pageSixListingObserved,false);
  assert.deepEqual(deps.calls,failedPage===1?[1]:[1,6]);assert.equal(report.providerRequests,deps.calls.length);
  assert.equal(report.pages.at(-1).httpStatus,status);assert.match(report.stopReason,new RegExp('^page_'+failedPage+'_'));
 }
}));

test('HTTP 200 with an unverified body or a listing ending before page 6 does not trigger page 6',async()=>fixture(async args=>{
 for(const kind of ['unknown','short']){
  const deps=dependencies();deps.execute=async({page})=>{deps.calls.push(page);const row=observation(page);
   if(kind==='unknown'){row.outcome='unexpected_response';row.listing=null;}
   else row.listing={rows:1,total:1,perPage:2,currentPage:1,lastPage:1};return row;};
  const report=await runMyAutoAccessObservation({...args,...deps});
  assert.deepEqual(deps.calls,[1]);assert.equal(report.completed,true);assert.equal(report.pageSixListingObserved,false);
  assert.equal(report.stopReason,kind==='short'?'listing_has_fewer_than_6_pages':'page_1_unexpected_response');
 }
}));

test('owner disabled initially, after page 1, or immediately before page 6 prevents any further GET',async()=>fixture(async args=>{
 for(const failAt of [1,2,3]){
  const deps=dependencies();let reads=0;deps.assertEnabled=async()=>++reads!==failAt;
  const report=await runMyAutoAccessObservation({...args,...deps});
  assert.equal(report.completed,false);assert.equal(report.errorCode,'myauto_access_owner_disabled');
  assert.deepEqual(deps.calls,failAt===1?[]:[1]);assert.equal(report.providerRequests,deps.calls.length);
 }
 const deps=dependencies();deps.assertEnabled=async()=>{throw Error('PRIVATE_CONTROL_ERROR');};
 const report=await runMyAutoAccessObservation({...args,...deps});
 assert.equal(report.errorCode,'myauto_access_owner_unverified');assert.deepEqual(deps.calls,[]);
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE_CONTROL_ERROR/);
}));

test('the default owner path only reads verified private controls before and after each GET',async()=>fixture(async args=>{
 const deps=dependencies();delete deps.assertEnabled;const events=[];
 deps.createControls=({market})=>{
  assert.equal(market,'georgia');return {assertPrivateBucket:async()=>{events.push('private');return {verified:true};},
   readControls:async()=>{events.push('controls');return defaultCollectionControls();},write:()=>assert.fail('no storage writes')};
 };
 const report=await runMyAutoAccessObservation({...args,...deps});
 assert.equal(report.completed,true);assert.deepEqual(events,['private','controls','controls','controls','controls']);
 const closed=dependencies();delete closed.assertEnabled;
 closed.createControls=()=>({assertPrivateBucket:async()=>undefined,readControls:()=>assert.fail('unverified controls')});
 const rejected=await runMyAutoAccessObservation({...args,...closed});assert.equal(rejected.completed,false);assert.deepEqual(closed.calls,[]);
}));

test('a changed checkout after the first response cannot authorize page 6',async()=>fixture(async args=>{
 const deps=dependencies();deps.execute=async({page})=>{
  deps.calls.push(page);await fs.appendFile(path.join(args.root,'reviewed.txt'),'changed\n');return observation(page);
 };
 const report=await runMyAutoAccessObservation({...args,...deps});
 assert.equal(report.completed,false);assert.deepEqual(deps.calls,[1]);assert.equal(report.providerRequests,1);
 assert.equal(report.pages.length,1);assert.equal(report.errorCode,'myauto_access_source_changed');
}));

test('uncertain SSH loss never becomes zero supplier attempts or a retry, and excludes stderr text',async()=>fixture(async args=>{
 const deps=dependencies();deps.execute=async({page})=>{deps.calls.push(page);throw Error('PRIVATE_SSH_STDERR');};
 const report=await runMyAutoAccessObservation({...args,...deps});
 assert.equal(report.completed,false);assert.equal(report.hostSessions,1);assert.equal(report.providerRequests,null);
 assert.deepEqual(deps.calls,[1]);assert.deepEqual(report.pages,[]);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_SSH_STDERR/);
 let reads=0;const getter=()=>{reads++;throw Error('PRIVATE_GETTER');};
 const accessor=Object.defineProperty({},'message',{get:getter}),proxy=new Proxy({},{getOwnPropertyDescriptor:getter,getPrototypeOf:getter});
 for(const error of [accessor,proxy]){
  const failed=await runMyAutoAccessObservation({...args,...dependencies(),execute:async()=>{throw error;}});
  assert.equal(failed.errorCode,'myauto_access_failed');assert.equal(failed.providerRequests,null);
 }
 assert.equal(reads,0);
}));

test('aggregate validation rejects arbitrary fields, wrong page, incomplete proofs and invented success',()=>{
 const good=observation(6);assert.equal(checkedMyAutoAccessObservation(good,6),good);
 for(const patch of [{body:'PRIVATE_BODY'},{url:'https://private.invalid'},{page:1},{bodySha256:'invalid'},
  {bodyComplete:false},{listing:{...good.listing,currentPage:1}},{listing:{...good.listing,rows:1}},
  {httpStatus:401},{requestAttempted:false},{outcome:'PRIVATE_ERROR'},{startedAt:'invalid'}])
  assert.throws(()=>checkedMyAutoAccessObservation({...good,...patch},6),/host_report/);
 for(const page of [0,2,7,'6',true])assert.throws(()=>checkedMyAutoAccessObservation(good,page),/host_report/);
});

test('the pinned transport accepts only the two fixed pages and emits no private stderr or key',async()=>{
 const host=await fs.readFile(path.join(ROOT,PROFILE.host)),knownHosts=await fs.readFile(path.join(ROOT,PROFILE.knownHosts));
 for(const page of [1,6]){
  const command=myAutoAccessRemoteCommand(host,page);assert.match(command,/python3 -I -B -c/);
  assert.ok(command.includes('scope["host_main"]('+page+')'));assert.doesNotMatch(command,/curl|wget|docker|sudo|\.url/);
  let calls=0,keyPath;
  const result=executeMyAutoAccess({host,knownHosts,page,privateKey:'PRIVATE_KEY',spawnImpl:(binary,args,options)=>{
   calls++;assert.equal(binary,'/usr/bin/ssh');assert.equal(args.at(-2),'root@151.248.113.177');assert.equal(args.at(-1),command);
   for(const flag of ['StrictHostKeyChecking=yes','ForwardAgent=no','ClearAllForwardings=yes','ProxyCommand=none','ProxyJump=none','ControlMaster=no','PermitLocalCommand=no'])assert.ok(args.includes(flag),flag);
   keyPath=args[args.indexOf('-i')+1];assert.equal(syncFs.statSync(keyPath).mode&0o777,0o600);
   assert.equal(syncFs.readFileSync(keyPath,'utf8'),'PRIVATE_KEY\n');assert.deepEqual(options.input,host);
   assert.deepEqual(options.env,{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'});assert.equal(options.timeout,45000);assert.equal(options.maxBuffer,8192);
   return {status:0,stdout:Buffer.from(JSON.stringify(observation(page))),stderr:Buffer.from('PRIVATE_WARNINGS')};
  }});
  assert.equal(calls,1);assert.equal(result.page,page);await assert.rejects(fs.stat(keyPath),{code:'ENOENT'});
 }
 for(const page of [0,2,7,'6',true])assert.throws(()=>myAutoAccessRemoteCommand(host,page),/source/);
 assert.throws(()=>myAutoAccessRemoteCommand(Buffer.concat([host,Buffer.from('\n')]),1),/source/);
 assert.throws(()=>executeMyAutoAccess({host,knownHosts,page:1,privateKey:'PRIVATE_KEY',spawnImpl:()=>({status:255,stdout:Buffer.alloc(0),stderr:Buffer.from('PRIVATE_FAILURE')})}),{message:'myauto_access_transport'});
});

test('exact repository, marker-only parent, first attempt, fixed job and workflow are mandatory before capabilities',async()=>{
 await fixture(async args=>{
  const deps=dependencies();
  for(const delta of [{GITHUB_ACTIONS:'false'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},
   {GITHUB_REPOSITORY_ID:'1'},{GITHUB_JOB:'publish'},{GITHUB_RUN_ID:'9007199254740993'},{GITHUB_WORKFLOW_REF:'foreign/workflow'}])
   await assert.rejects(runMyAutoAccessObservation({...args,...deps,environment:{...args.environment,...delta}}),/myauto_access|readonly_invocation/);
  assert.deepEqual(deps.calls,[]);assert.deepEqual(deps.owner,[]);
  assert.ok(verifyMyAutoAccessInvocation(args).host.length>0);
 });
 await fixture(async args=>{
  const deps=dependencies();await assert.rejects(runMyAutoAccessObservation({...args,...deps}),/marker_only_diff/);assert.deepEqual(deps.calls,[]);
 },{extra:true});
});

test('the new manual marker keeps historical probes separate and uploads only aggregate evidence',async()=>{
 const workflow=await fs.readFile(path.join(ROOT,PROFILE.workflow),'utf8');
 assert.ok(workflow.includes('paths: ['+PROFILE.marker+']'));assert.match(workflow,/group: catalog-next-georgia-source\n  cancel-in-progress: false/);
 assert.ok(workflow.indexOf('--verify')<workflow.indexOf('secrets.REGCLOUD_SSH_KEY'));
 assert.doesNotMatch(workflow,/workflow_dispatch:|schedule:|ssh-keyscan|--collect|--cycle|--publish/);
 const artifacts=workflow.slice(workflow.indexOf('uses: actions/upload-artifact'));
 assert.doesNotMatch(artifacts,/\.bin|\/source\/|ssh-key|\/tmp\//);
 assert.ok(workflow.includes('catalog-next-georgia-myauto-access-host.test.py'));
 assert.equal(PROFILE.operation,'observe-myauto-pages-1-and-6-access-v1');
 assert.notEqual(PROFILE.marker,'.github/market-runs/catalog-next-georgia-myauto-api.json');
});
