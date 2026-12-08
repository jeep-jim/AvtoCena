import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {AUTOPAPA_HEADERS} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
import {checkedGeorgiaGalleryTarget} from '../scripts/catalog-next/georgia-presentation-capture.mjs';
import * as actual from '../scripts/catalog-next/georgia-gallery-host-continuation-entry.mjs';
const execute=promisify(execFile),model=parserMarketStateModel('georgia'),repo=fileURLToPath(new URL('../',import.meta.url));
const hash=value=>createHash('sha256').update(value).digest('hex');
const raw=await fs.readFile(new URL('./fixtures/catalog-next/autopapa-gallery-900410.html',import.meta.url),'utf8');
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
const response=(body,url,status=200)=>{const result=new Response(body,{status,headers:{'content-type':'text/html'}});Object.defineProperty(result,'url',{value:url});return result;};
const requestOptions=()=>({method:'GET',redirect:'error',credentials:'omit',headers:AUTOPAPA_HEADERS,signal:AbortSignal.timeout(25000)});

/** Only the immutable origin reference and its record count are substituted
 * in an isolated module. Every native authority, actual prefix restore/hash,
 * target binding, capture, private write/readback and receipt check stays real.
 * Parent restoration and SSH are explicit protocol doubles, with no network. */
async function fixture(t,{rows=9,originStatus=302,unflaggedChallenge=false,queueFixture=false,extra=false,operation=actual.GEORGIA_GALLERY_HOST_CONTINUATION_OPERATION}={}){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'ga-gallery-continuation-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const root=path.join(directory,'repo'),event=path.join(directory,'event.json'),plan=structuredClone(await actual.readGeorgiaGalleryHostContinuationPlan());
  const offers=Array.from({length:rows},(_,index)=>{const id=String(index===1?944000:900410+(index>1?index-1:index));return {
    id:hash('autopapa_georgia_open:'+id).slice(0,24),sourceId:'autopapa_georgia_open',sourceOfferId:id,
    operational:{sourceUrl:'https://autopapa.ge/en/usd/chevrolet/trailblazer/'+id},};});
  const byId=new Map(offers.map(row=>[row.id,row])),priority=new Set(plan.priorityOfferIds),orderedOffers=[...plan.priorityOfferIds.map(id=>byId.get(id)),...offers.filter(row=>!priority.has(row.id))],
    targets=orderedOffers.map(checkedGeorgiaGalleryTarget),originOwner=actual.GEORGIA_GALLERY_HOST_CONTINUATION_CAPTURE.owner,
    originRoot='catalog/market-rebuild/v1/georgia/runs/'+originOwner.runId+'/1/generation',objects=new Map(),calls=[],requests=[];
  const records=targets.slice(0,4).map((target,index)=>{
    const status=index===3?originStatus:200,body=Buffer.from(index===3?(unflaggedChallenge?'<title>Just a moment</title>':'observed source response'):raw.replaceAll('900410',target.sourceOfferId));
    return {version:1,...target,observedAt:'2026-12-08T03:00:00.000Z',responseUrl:target.sourceUrl,httpStatus:status,contentType:'text/html',
      body:{bytes:body.length,sha256:hash(body),base64:body.toString('base64')}};
  });
  const prefixBytes=Buffer.from(records.map(row=>JSON.stringify(row)+'\n').join('')),packed=gzipSync(prefixBytes,{level:6}),part={key:originRoot+'/files/GALLERY_SOURCE.ndjson/0-'+hash(packed),
    bytes:packed.length,sha256:hash(packed),encoding:'gzip',rawBytes:prefixBytes.length,rawSha256:hash(prefixBytes)};
  const prefixReceipt={version:1,kind:'georgia-private-gallery-capture-v1',market:'georgia',scope:plan.scope,owner:originOwner,parent:plan.parent,
    targetBindingsSha256:hash(JSON.stringify(targets)),priorityOfferIds:[...plan.priorityOfferIds],parentRows:rows,census:rows,nonTargetRows:0,
    sourceTransport:'pinned_reg_host',hostSessions:4,hostSourceRequests:4,transportCloseVerified:true,completed:false,captureComplete:false,
    fullCensus:false,galleryCoverageComplete:false,sourceRequests:4,historicalFxRequests:0,officialFxRequests:0,
    coverage:{attemptedRows:4,unattemptedRows:rows-4,refusedRows:[401,403].includes(originStatus)?1:0,challengeRows:0,
      httpStatuses:originStatus===200?{200:4}:{200:3,[originStatus]:1},http200Rows:originStatus===200?4:3,unavailableRows:0,
      verifiedGalleryRows:null,verifiedImages:null,unverifiedGalleryRows:null},
    files:[{name:'GALLERY_SOURCE.ndjson',bytes:prefixBytes.length,sha256:hash(prefixBytes),parts:[part]}],observedAt:'2026-12-08T03:00:01.000Z',
    published:false,publicationAuthority:false,liveCatalogWrites:0,pricingCalculations:0,generationWrites:0,marketStateWrites:0,
    hostCatalogRequests:0,otherMarketWrites:0,encyclopediaWrites:0,deletions:0,errorCode:'georgia_presentation_capture_http_status'};
  const receiptBytes=Buffer.from(JSON.stringify(prefixReceipt)),capture={owner:originOwner,manifestSha256:hash(receiptBytes),rawJournalSha256:hash(prefixBytes),
    rawBytes:prefixBytes.length,storedBytes:packed.length,parts:1};
  objects.set(originRoot+'/complete.json',receiptBytes);objects.set(part.key,packed);plan.capture=capture;
  const filename=path.join(repo,'scripts/catalog-next/georgia-gallery-host-continuation-entry.mjs'),original=await fs.readFile(filename,'utf8');
  let coreFile,coreModule;const queue=Buffer.from('EXPLICIT OFFLINE QUEUE BODY'.padEnd(189,'.'));
  if(queueFixture){
    const source=path.join(repo,'scripts/catalog-next/georgia-presentation-capture.mjs'),code=await fs.readFile(source,'utf8'),
      actualQueue='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4';
    assert.equal(code.split(actualQueue).length,2);coreFile=path.join(directory,'isolated-capture.mjs');
    await fs.writeFile(coreFile,code.replace(actualQueue,hash(queue)).replace(/(\bfrom\s*|\bimport\s*\()(['"])(\.{1,2}\/[^'"\n]+)\2/g,
      (_,prefix,quote,specifier)=>prefix+quote+pathToFileURL(path.resolve(path.dirname(source),specifier)).href+quote));
    coreModule=await import(pathToFileURL(coreFile));
  }
  const declaration=/export const GEORGIA_GALLERY_HOST_CONTINUATION_CAPTURE=freeze\(\{[\s\S]*?\n\}\);/;
  assert.equal((original.match(declaration)??[]).length,1);assert.equal(original.split('GEORGIA_GALLERY_HOST_CONTINUATION_PREFIX_RECORDS=828;').length,2);
  const code=original.replace(declaration,'export const GEORGIA_GALLERY_HOST_CONTINUATION_CAPTURE=freeze('+JSON.stringify(capture)+');')
    .replace('GEORGIA_GALLERY_HOST_CONTINUATION_PREFIX_RECORDS=828;','GEORGIA_GALLERY_HOST_CONTINUATION_PREFIX_RECORDS=4;')
    .replace(/(\bfrom\s*|\bimport\s*\()(['"])(\.{1,2}\/[^'"\n]+)\2/g,(_,prefix,quote,specifier)=>prefix+quote+pathToFileURL(coreFile&&specifier==='./georgia-presentation-capture.mjs'?coreFile:path.resolve(path.dirname(filename),specifier)).href+quote);
  const moduleFile=path.join(directory,'isolated-entry.mjs');await fs.writeFile(moduleFile,code);const module=await import(pathToFileURL(moduleFile));
  await fs.mkdir(path.dirname(path.join(root,module.GEORGIA_GALLERY_HOST_CONTINUATION_PLAN)),{recursive:true});
  await fs.mkdir(path.dirname(path.join(root,module.GEORGIA_GALLERY_HOST_CONTINUATION_MARKER)),{recursive:true});
  await fs.writeFile(path.join(root,module.GEORGIA_GALLERY_HOST_CONTINUATION_PLAN),JSON.stringify(plan));
  await git(root,'init','-q','--initial-branch=main');await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed');
  await git(root,'add','--all');await git(root,'commit','-qm','reviewed continuation');const parent=await git(root,'rev-parse','HEAD');
  await fs.writeFile(path.join(root,module.GEORGIA_GALLERY_HOST_CONTINUATION_MARKER),JSON.stringify({version:1,operation,approvedSourceSha:parent}));
  if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'changed');
  await git(root,'add','--all');await git(root,'commit','-qm','continuation marker');const revision=await git(root,'rev-parse','HEAD');
  await fs.writeFile(event,JSON.stringify({before:parent,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
    GITHUB_EVENT_NAME:'push',GITHUB_SHA:revision,GITHUB_EVENT_PATH:event,GITHUB_RUN_ID:'77',GITHUB_JOB:'capture',
    GITHUB_WORKFLOW_REF:module.GEORGIA_GALLERY_HOST_CONTINUATION_WORKFLOW,RUNNER_TEMP:directory};
  const accepted={version:1,kind:'georgia-accepted-v1',market:'georgia',revision:1,acceptedAt:'2026-12-08T02:00:00.000Z',
    publicationNonce:'a'.repeat(32),current:structuredClone(plan.parent),rollback:null};
  const args={module,root,environment,plan,accepted,offers,orderedOffers,targets,calls,objects,requests,prefixBytes,prefixReceipt,originRoot,part,queue,
    operational:true,clock:()=> '2026-12-08T04:30:00.000Z',hooks:{enabled:null},
    assertEnabled:async id=>{calls.push('enabled');assert.equal(id,'autopapa_georgia_open');await args.hooks.enabled?.();return true;},
    restore:async value=>{calls.push('restore_parent');assert.equal(value.expectedReceiptSha256,plan.parent.receiptSha256);return {paths:{},receipt:{}};},
    readParent:async()=>({manifest:{sourceRows:rows},offers}),
    request:async url=>response(raw.replaceAll('900410',url.split('/').at(-1)),url),
  };
  const transport={market:'georgia',assertPrivateBucket:async()=>{calls.push('privacy');return {verified:true};},
    read:async key=>{calls.push('read:'+key);return key===model.keys.accepted?{found:true,etag:'"accepted"',data:model.bytes(accepted)}
      :objects.has(key)?{found:true,etag:'"immutable"',data:Buffer.from(objects.get(key))}:{found:false,etag:null,data:null};},
    write:async(key,bytes,condition)=>{calls.push('write:'+key);assert.deepEqual(condition,{ifNoneMatch:'*'});assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}};
  args.transport=transport;args.createStorage=()=>{calls.push('storage');return transport;};
  args.openSsh=async({targets,onSessionStarted,onSourceRequest,...ssh})=>{
    calls.push('ssh');assert.deepEqual(targets,args.targets.slice(4));assert.equal(ssh.environment,undefined);
    for(let i=0;i<4;i++)onSessionStarted();return {get operational(){return args.operational;},
      request:(url,options)=>{assert.ok(targets.some(row=>row.sourceUrl===url));onSourceRequest();requests.push(url);return args.request(url,options);},
      close:async()=>{calls.push('ssh-close');return args.closeResult??{workersSettled:true,transportCloseVerified:args.operational,
        ...(args.operational?{}:{transportCloseErrorCode:'georgia_gallery_capture_ssh_closed'})};}};
  };
  if(coreModule)args.capture=value=>coreModule.captureGeorgiaGallerySources({...value,sleep:async()=>{}});
  return args;
}
const run=args=>args.module.runGeorgiaGalleryHostContinuation(args);
const ownManifest=args=>{const key=[...args.objects.keys()].find(key=>key.includes('/runs/77/1/')&&key.endsWith('/complete.json'));assert.ok(key);return JSON.parse(args.objects.get(key));};
const ownRaw=(args,receipt)=>Buffer.concat(receipt.files[0].parts.map(part=>part.encoding==='gzip'?gunzipSync(args.objects.get(part.key)):args.objects.get(part.key)));

test('production continuation is fixed to the exact failed828 capture and cannot take a new parent, capture or quota from input',async()=>{
  const plan=await actual.readGeorgiaGalleryHostContinuationPlan();assert.equal(actual.GEORGIA_GALLERY_HOST_CONTINUATION_PREFIX_RECORDS,828);
  assert.equal(plan.capture.owner.runId,'47981168741');assert.equal(plan.capture.manifestSha256,'696b91859fc7f3a93a47cedb9020c90b042e5ebe8a6282e62e796439d1ad5438');
  assert.deepEqual(actual.validateGeorgiaGalleryHostContinuationPlan(plan),plan);
  for(const change of [v=>{v.capture.manifestSha256='a'.repeat(64);},v=>{v.capture.rawBytes++;},v=>{v.parent.manifestSha256='a'.repeat(64);},
    v=>{v.quota=828;},v=>{v.priorityOfferIds.reverse();}]){const value=structuredClone(plan);change(value);assert.throws(()=>actual.validateGeorgiaGalleryHostContinuationPlan(value));}
});

test('native continuation restores and copies the real sealed prefix, fetches only the suffix and saves truthful private counts',async t=>{
  const args=await fixture(t),before=new Map([...args.objects].map(([key,bytes])=>[key,hash(bytes)])),report=await run(args);
  assert.equal(report.passed,true,JSON.stringify(report));assert.equal(report.fullCensus,true);assert.equal(report.galleryCoverageComplete,false);
  assert.equal(report.census,9);assert.equal(report.sourceRequests,5);assert.equal(report.currentSourceRequests,5);
  assert.equal(report.hostSourceRequests,5);assert.equal(report.inheritedSourceRequests,4);assert.equal(report.totalSourceRequests,9);
  assert.deepEqual(args.requests,args.targets.slice(4).map(row=>row.sourceUrl));assert.equal(report.coverage.httpFailureRows,1);
  assert.equal(report.coverage.verifiedGalleryRows,8);assert.equal(report.coverage.verifiedImages,144);assert.equal(report.coverage.unavailableRows,0);
  const saved=ownManifest(args),raw=ownRaw(args,saved);assert.ok(raw.subarray(0,args.prefixBytes.length).equals(args.prefixBytes));
  assert.deepEqual(saved.originCapture.receipt,args.prefixReceipt);assert.equal(saved.originCapture.receiptSha256,args.plan.capture.manifestSha256);
  assert.equal(saved.outcomePolicy,'photo-only-best-effort-http-v1');assert.equal(saved.remainingTargetBindingsSha256,hash(JSON.stringify(args.targets.slice(4))));
  assert.equal(hash(raw),saved.files[0].sha256);assert.equal(raw.toString().trim().split('\n').length,9);
  for(const [key,sha]of before)assert.equal(hash(args.objects.get(key)),sha,'origin archive is immutable');
  for(const name of ['historicalFxRequests','officialFxRequests','pricingCalculations','generationWrites','marketStateWrites','hostCatalogRequests','otherMarketWrites','encyclopediaWrites','deletions'])assert.equal(report[name],0,name);
  const publicText=JSON.stringify(report);for(const value of ['autopapa.ge','base64','<html','system/car/photos'])assert.equal(publicText.includes(value),false);
});

test('unknown500 and operational remote errors are retained while access refusals still stop after one suffix batch',async t=>{
  for(const mode of ['500','remote','403'])await t.test(mode,async t=>{
    const args=await fixture(t),original=args.request;args.request=async(url,options)=>{
      if(url===args.targets[4].sourceUrl){if(mode==='remote')throw Error('georgia_gallery_capture_host_request_failed');return response('unknown source result',url,Number(mode));}
      return original(url,options);
    };
    const report=await run(args),saved=ownManifest(args);assert.equal(report.sourceRequests,mode==='403'?4:5);
    assert.equal(report.totalSourceRequests,report.sourceRequests+4);assert.equal(report.fullCensus,mode!=='403');
    assert.equal(saved.published,false);assert.equal(saved.publicationAuthority,false);assert.equal(report.galleryCoverageComplete,false);
    if(mode==='403'){assert.equal(report.coverage.refusedRows,1);assert.equal(saved.coverage.attemptedRows,8);assert.equal(saved.coverage.unattemptedRows,1);}
    else assert.equal(report.coverage[mode==='remote'?'transportFailureRows':'httpFailureRows'],mode==='remote'?1:2);
  });
});

test('a pool death during the next native guard persists the owned prefix and real suffix with no synthetic failed rows',async t=>{
  const args=await fixture(t);let guardsAfterFirst=0;
  args.hooks.enabled=async()=>{if(args.requests.length===4&&++guardsAfterFirst===2)args.operational=false;};
  const report=await run(args),saved=ownManifest(args),raw=ownRaw(args,saved);
  assert.equal(report.passed,false);assert.equal(report.sourceRequests,4);assert.equal(report.hostSourceRequests,4);
  assert.equal(report.inheritedSourceRequests,4);assert.equal(report.totalSourceRequests,8);assert.equal(saved.sourceRequests,4);
  assert.equal(saved.coverage.attemptedRows,8);assert.equal(saved.coverage.unattemptedRows,1);assert.equal(saved.completed,false);
  assert.ok(raw.subarray(0,args.prefixBytes.length).equals(args.prefixBytes));assert.equal(raw.toString().trim().split('\n').length,8);
  assert.equal(raw.toString().includes('gallery_transport_failed'),false);assert.equal(report.privateCapture.durableReadbackVerified,true);
  assert.match(report.errorCode,/transport_unavailable/);assert.equal(report.transportCloseVerified,false);
});

test('a pool dead before its first suffix dispatch still saves the complete inherited prefix with zero current requests',async t=>{
  const args=await fixture(t);args.operational=false;const report=await run(args),saved=ownManifest(args),raw=ownRaw(args,saved);
  assert.equal(report.sourceRequests,0);assert.equal(report.hostSourceRequests,0);assert.equal(saved.currentSourceRequests,0);
  assert.equal(saved.totalSourceRequests,4);assert.equal(saved.coverage.attemptedRows,4);assert.ok(raw.equals(args.prefixBytes));
  assert.equal(report.fullCensus,false);assert.equal(report.privateCapture.durableReadbackVerified,true);
});

test('refused and unflagged challenge origins are rejected before opening SSH or issuing any source request',async t=>{
  for(const status of [401,403,429,200])await t.test(String(status),async t=>{
    const args=await fixture(t,{originStatus:status,unflaggedChallenge:status===200}),report=await run(args);
    assert.equal(report.passed,false);assert.equal(report.sourceRequests,0);assert.equal(args.calls.includes('ssh'),false);
    assert.equal(report.privateCapture,undefined);assert.match(report.errorCode,/prefix_(?:source_refused|refused|challenge)/);
  });
});

test('a corrupt prefix part or forged prefix object cannot reach SSH',async t=>{
  for(const mode of ['part','forged'])await t.test(mode,async t=>{
    const args=await fixture(t);
    if(mode==='part')args.objects.set(args.part.key,Buffer.from('bad compressed part'));
    else args.restorePrefix=async()=>({prefixRecords:4,inheritedSourceRequests:4});
    const report=await run(args);assert.equal(report.passed,false);assert.equal(report.sourceRequests,0);
    assert.equal(args.calls.includes('ssh'),false);assert.equal(report.privateCapture,undefined);
  });
});

test('native invocation and controls reject reruns, foreign operations, changed source, disabled owner and stale accepted parent',async t=>{
  const args=await fixture(t);
  for(const patch of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_JOB:'prepare'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_REPOSITORY_ID:'1'}])
    await assert.rejects(run({...args,environment:{...args.environment,...patch}}),/(readonly_invocation|georgia_gallery_host_continuation_native)_/);
  assert.equal(args.calls.length,0);
  const extra=await fixture(t,{extra:true});await assert.rejects(run(extra),/marker_only_diff/);
  const operation=await fixture(t,{operation:'capture-georgia-saved-gallery-census-from-host-v1'});await assert.rejects(run(operation),/marker_contract/);
  for(const mode of ['disabled','parent'])await t.test(mode,async t=>{
    const args=await fixture(t);if(mode==='disabled')args.assertEnabled=async()=>false;else args.accepted.current.manifestSha256='a'.repeat(64);
    const report=await run(args);assert.equal(report.passed,false);assert.equal(args.calls.includes('restore_parent'),false);assert.equal(args.calls.includes('ssh'),false);
  });
});

test('the continuation workflow is a separate marker with the old pinned transport and a330-minute soft budget inside360 minutes',async()=>{
  const workflow=await fs.readFile(new URL('../.github/workflows/catalog-next-georgia-gallery-host-continuation.yml',import.meta.url),'utf8');
  assert.match(workflow,/paths: \[\.github\/market-runs\/catalog-next-georgia-gallery-host-continuation\.json\]/);
  assert.match(workflow,/timeout-minutes: 360/);assert.equal(actual.GEORGIA_GALLERY_HOST_CONTINUATION_SOURCE_BUDGET_MS,330*60*1000);
  for(const name of ['catalog-next-georgia-gallery-continuation-capture.test.mjs','catalog-next-georgia-gallery-capture-prefix.test.mjs',
    'catalog-next-georgia-gallery-host-continuation-entry.test.mjs','catalog-next-georgia-gallery-host-capture-ssh.test.mjs'])
    assert.ok(workflow.indexOf(name)>0&&workflow.indexOf(name)<workflow.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
  assert.equal(workflow.includes('workflow_dispatch'),false);assert.equal(workflow.includes('schedule:'),false);
  const env=workflow.split('        env:\n')[1].split('        run:')[0],keys=env.trim().split('\n').map(line=>line.trim().split(':')[0]);
  assert.deepEqual(keys,['JSON_STORAGE_DRIVER','YC_OBJECT_STORAGE_ENDPOINT','YC_OBJECT_STORAGE_REGION','YC_OBJECT_STORAGE_BUCKET','YC_OBJECT_STORAGE_PREFIX',
    'YC_OBJECT_STORAGE_ACCESS_KEY_ID','YC_OBJECT_STORAGE_SECRET_ACCESS_KEY','SSH_PRIVATE_KEY']);assert.ok(keys.every(key=>/^[A-Z_]+$/.test(key)));
});


test('native retry-guard shutdown saves the last real503 with matching current/host/raw counts and no unissued retry',async t=>{
  const args=await fixture(t,{queueFixture:true}),original=args.request;let guardsAfterFirst=0;
  args.request=(url,options)=>url===args.targets[4].sourceUrl?response(args.queue,url,503):original(url,options);
  args.hooks.enabled=async()=>{if(args.requests.length===4&&++guardsAfterFirst===2)args.operational=false;};
  const report=await run(args),saved=ownManifest(args),rows=ownRaw(args,saved).toString().trim().split('\n').map(JSON.parse);
  assert.equal(report.passed,false);assert.equal(report.sourceRequests,4);assert.equal(report.hostSourceRequests,4);
  assert.equal(report.totalSourceRequests,8);assert.equal(saved.coverage.attemptedRows,8);assert.equal(rows.length,8);
  assert.equal(rows[4].httpStatus,503);assert.equal(rows[4].attempts,undefined);assert.equal(rows.some(row=>row.errorCode==='gallery_transport_failed'),false);
  assert.equal(report.privateCapture.durableReadbackVerified,true);assert.match(report.errorCode,/transport_unavailable/);
});

test('native soft deadline seals the real observations with a verified close and leaves time for immutable receipt publication',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-08T04:30:00.000Z')});
  const args=await fixture(t),original=args.request;
  args.request=async(url,options)=>{const value=await original(url,options);if(args.requests.length===4)t.mock.timers.tick(actual.GEORGIA_GALLERY_HOST_CONTINUATION_SOURCE_BUDGET_MS+1);return value;};
  const report=await run(args),saved=ownManifest(args);
  assert.equal(report.passed,false);assert.equal(report.sourceRequests,4);assert.equal(report.totalSourceRequests,8);
  assert.equal(saved.coverage.attemptedRows,8);assert.equal(saved.completed,false);assert.equal(saved.transportCloseVerified,true);
  assert.match(report.errorCode,/source_deadline/);assert.equal(report.privateCapture.durableReadbackVerified,true);
});
