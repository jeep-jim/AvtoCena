import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {runGeorgiaGalleryHostCapture,readGeorgiaGalleryHostCapturePlan,validateGeorgiaGalleryHostCapturePlan,
  GEORGIA_GALLERY_HOST_CAPTURE_PARENT,GEORGIA_GALLERY_HOST_CAPTURE_PARENT_FILES,GEORGIA_GALLERY_HOST_CAPTURE_PRIORITY_IDS,GEORGIA_GALLERY_HOST_CAPTURE_PLAN,
  GEORGIA_GALLERY_HOST_CAPTURE_MARKER,GEORGIA_GALLERY_HOST_CAPTURE_OPERATION,GEORGIA_GALLERY_HOST_CAPTURE_WORKFLOW,
} from '../scripts/catalog-next/georgia-gallery-host-capture-entry.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {AUTOPAPA_HEADERS} from '../scripts/catalog-next/georgia-autopapa-html.mjs';
const execute=promisify(execFile),model=parserMarketStateModel('georgia');
const hash=value=>createHash('sha256').update(value).digest('hex');
const raw=await fs.readFile(new URL('./fixtures/catalog-next/autopapa-gallery-900410.html',import.meta.url),'utf8');
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
const options=()=>({method:'GET',redirect:'error',credentials:'omit',headers:AUTOPAPA_HEADERS});
const response=(body,url,status=200)=>{const result=new Response(body,{status,headers:{'content-type':'text/html'}});
  Object.defineProperty(result,'url',{value:url});return result;};
async function fixture(t,{rows=2,extra=false,operation=GEORGIA_GALLERY_HOST_CAPTURE_OPERATION,changePlan}={}){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'ga-gallery-entry-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const root=path.join(directory,'repo'),event=path.join(directory,'event.json');
  const plan=structuredClone(await readGeorgiaGalleryHostCapturePlan());if(changePlan)changePlan(plan);
  await fs.mkdir(path.dirname(path.join(root,GEORGIA_GALLERY_HOST_CAPTURE_MARKER)),{recursive:true});
  await fs.mkdir(path.dirname(path.join(root,GEORGIA_GALLERY_HOST_CAPTURE_PLAN)),{recursive:true});
  await fs.writeFile(path.join(root,GEORGIA_GALLERY_HOST_CAPTURE_PLAN),JSON.stringify(plan));
  await git(root,'init','-q','--initial-branch=main');await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed');
  await git(root,'add','--all');await git(root,'commit','-qm','reviewed controller');const parent=await git(root,'rev-parse','HEAD');
  await fs.writeFile(path.join(root,GEORGIA_GALLERY_HOST_CAPTURE_MARKER),JSON.stringify({version:1,operation,approvedSourceSha:parent}));
  if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'changed');
  await git(root,'add','--all');await git(root,'commit','-qm','capture marker');const revision=await git(root,'rev-parse','HEAD');
  await fs.writeFile(event,JSON.stringify({before:parent,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
    GITHUB_EVENT_NAME:'push',GITHUB_SHA:revision,GITHUB_EVENT_PATH:event,GITHUB_RUN_ID:'77',GITHUB_JOB:'capture',
    GITHUB_WORKFLOW_REF:GEORGIA_GALLERY_HOST_CAPTURE_WORKFLOW,RUNNER_TEMP:directory};
  const accepted={version:1,kind:'georgia-accepted-v1',market:'georgia',revision:1,acceptedAt:'2026-12-08T02:00:00.000Z',
    publicationNonce:'a'.repeat(32),current:structuredClone(plan.parent),rollback:null};
  const offers=Array.from({length:rows},(_,index)=>{const id=String(index===1?944000:900410+(index>1?index-1:index));return {
    id:hash('autopapa_georgia_open:'+id).slice(0,24),sourceId:'autopapa_georgia_open',sourceOfferId:id,
    operational:{sourceUrl:'https://autopapa.ge/en/usd/chevrolet/trailblazer/'+id},
  };});
  const calls=[],objects=new Map(),owner={runId:'77',attempt:'1',revision};
  const transport={market:'georgia',assertPrivateBucket:async()=>{calls.push('privacy');return {verified:true};},
    read:async key=>{calls.push('read:'+key);return key===model.keys.accepted
      ?{found:true,etag:'"accepted"',data:model.bytes(accepted)}
      :objects.has(key)?{found:true,etag:'"immutable"',data:Buffer.from(objects.get(key))}:{found:false,etag:null,data:null};},
    write:async(key,bytes,condition)=>{calls.push('write:'+key);assert.deepEqual(condition,{ifNoneMatch:'*'});
      assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}};
  const args={root,environment,plan,accepted,offers,calls,objects,owner,transport,clock:()=> '2026-12-08T03:00:00.000Z',
    createStorage:()=>{calls.push('storage');return transport;},
    assertEnabled:async id=>{calls.push('enabled');assert.equal(id,'autopapa_georgia_open');return true;},
    restore:async args=>{calls.push('restore');assert.equal(args.expectedReceiptSha256,plan.parent.receiptSha256);
      assert.deepEqual(args.names,GEORGIA_GALLERY_HOST_CAPTURE_PARENT_FILES);assert.equal(args.storage.list,undefined);assert.equal(args.storage.remove,undefined);
      return {paths:{},receipt:{binding:{sourceDescriptorSha256:'1'.repeat(64)}}};},
    readParent:async()=>({manifest:{sourceRows:offers.length},offers}),
    request:async url=>{calls.push('request:'+url);const id=url.split('/').at(-1);return response(raw.replaceAll('900410',id),url);},
  };
  args.openSsh=async({targets,onSessionStarted,onSourceRequest,...ssh})=>{
    calls.push('ssh');assert.equal(targets.length,offers.length);assert.equal(ssh.environment,undefined);
    for(let worker=0;worker<4;worker++)onSessionStarted();
    return {request:async(...values)=>{onSourceRequest();return args.request(...values);},close:async()=>{
      calls.push('ssh-close');return args.closeResult??{workersSettled:true,transportCloseVerified:true};}};
  };
  return args;
}
const privateManifest=args=>{
  const key=[...args.objects.keys()].find(key=>key.endsWith('/complete.json'));
  assert.ok(key);return JSON.parse(args.objects.get(key));
};
test('complete saved-ID census captures every row without quota and preserves all 18 photos per fixture',async t=>{
  const args=await fixture(t,{rows:9}),before=JSON.stringify(args.offers),report=await runGeorgiaGalleryHostCapture(args);
  assert.equal(report.passed,true);assert.equal(report.completed,true);assert.equal(report.captureComplete,true);
  assert.equal(report.galleryCoverageComplete,true);assert.equal(report.census,9);assert.equal(report.sourceRequests,9);
  assert.deepEqual(report.coverage,{attemptedRows:9,unattemptedRows:0,refusedRows:0,challengeRows:0,httpStatuses:{200:9},
    http200Rows:9,unavailableRows:0,verifiedGalleryRows:9,verifiedImages:162,unverifiedGalleryRows:0});
  assert.equal(JSON.stringify(args.offers),before);
  const requested=args.calls.filter(value=>value.startsWith('request:')).map(value=>value.slice(8));
  assert.deepEqual(requested,[args.offers[1],args.offers[0],...args.offers.slice(2)].map(row=>row.operational.sourceUrl));
  assert.deepEqual(report.priorityOfferIds,GEORGIA_GALLERY_HOST_CAPTURE_PRIORITY_IDS);
  for(const key of ['historicalFxRequests','officialFxRequests','pricingCalculations','generationWrites','marketStateWrites','hostCatalogRequests',
    'otherMarketWrites','encyclopediaWrites','deletions'])assert.equal(report[key],0,key);
  for(const key of ['published','activated','runtimeChanged','publicationAuthority'])assert.equal(report[key],false,key);
  const manifest=privateManifest(args);assert.equal(manifest.kind,'georgia-private-gallery-capture-v1');
  assert.equal(manifest.published,false);assert.equal(manifest.publicationAuthority,false);assert.deepEqual(manifest.parent,args.plan.parent);
  const bytes=[...args.objects].find(([key])=>key.endsWith('/complete.json'))[1];
  assert.equal(report.privateCapture.manifestSha256,hash(bytes));assert.equal(report.privateCapture.durableReadbackVerified,true);
  const parts=manifest.files[0].parts.map(part=>part.encoding==='gzip'?gunzipSync(args.objects.get(part.key)):args.objects.get(part.key));
  const rawJournal=Buffer.concat(parts);assert.equal(hash(rawJournal),manifest.files[0].sha256);
  assert.equal(rawJournal.toString().trim().split('\n').length,9);
  const publicText=JSON.stringify(report);assert.equal(publicText.includes('autopapa.ge'),false);
  for(const text of ['<html','base64','system/car/photos',args.accepted.publicationNonce])assert.equal(publicText.includes(text),false);
});
test('full capture reports unavailable and unverified pages honestly without calling them complete galleries',async t=>{
  const args=await fixture(t,{rows:3});args.request=async url=>{
    args.calls.push('request:'+url);const id=url.split('/').at(-1);
    return id==='900410'?response(raw,url):id==='900411'?response('gone',url,404):response('<html>ordinary unverified content</html>',url);
  };
  const report=await runGeorgiaGalleryHostCapture(args);assert.equal(report.passed,true);assert.equal(report.captureComplete,true);
  assert.equal(report.galleryCoverageComplete,false);assert.equal(report.coverage.unavailableRows,1);
  assert.equal(report.coverage.unverifiedGalleryRows,1);assert.equal(report.coverage.verifiedGalleryRows,1);
  assert.equal(report.coverage.verifiedImages,18);assert.equal(privateManifest(args).publicationAuthority,false);
});
test('401, 403, 429 and a 200 challenge stop the batch and retain a truthful private incomplete manifest',async t=>{
  for(const status of [401,403,429,200])await t.test(String(status),async t=>{
    const args=await fixture(t,{rows:9});args.request=async url=>{args.calls.push('request:'+url);
      return response(status===200?'<title>Just a moment</title>':'refused',url,status);};
    const report=await runGeorgiaGalleryHostCapture(args);assert.equal(report.passed,false);assert.equal(report.completed,false);
    assert.equal(report.captureComplete,false);assert.equal(report.galleryCoverageComplete,false);assert.equal(report.sourceRequests,4);
    assert.equal(report.coverage.attemptedRows,4);assert.equal(report.coverage.unattemptedRows,5);
    assert.equal(report.coverage.httpStatuses[status],4);assert.equal(report.coverage.challengeRows,status===200?4:0);
    assert.equal(report.coverage.verifiedGalleryRows,null);assert.equal(report.coverage.verifiedImages,null);
    const manifest=privateManifest(args);assert.equal(manifest.completed,false);assert.equal(manifest.captureComplete,false);
    assert.equal(manifest.publicationAuthority,false);assert.equal(report.privateCapture.durableReadbackVerified,true);
    assert.equal(report.historicalFxRequests,0);assert.equal(report.pricingCalculations,0);
  });
});
test('foreign workflow, attempts, operations, source-plus-marker and a substituted parent fail before capabilities',async t=>{
  const args=await fixture(t);
  for(const patch of [{GITHUB_JOB:'prepare'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_RUN_ATTEMPT:'2'},
    {GITHUB_REPOSITORY_ID:'1'},{GITHUB_WORKFLOW_REF:GEORGIA_GALLERY_HOST_CAPTURE_WORKFLOW.replace('@refs/heads/main','@refs/heads/other')}])
    await assert.rejects(runGeorgiaGalleryHostCapture({...args,environment:{...args.environment,...patch}}),/(?:readonly_invocation|georgia_gallery_host_capture_native)_/);
  assert.equal(args.calls.length,0);
  const extra=await fixture(t,{extra:true});await assert.rejects(runGeorgiaGalleryHostCapture(extra),/marker_only_diff/);assert.equal(extra.calls.length,0);
  const operation=await fixture(t,{operation:'prepare-georgia-saved-presentation-v1'});
  await assert.rejects(runGeorgiaGalleryHostCapture(operation),/marker_contract/);assert.equal(operation.calls.length,0);
  const parent=await fixture(t,{changePlan:plan=>{plan.parent.manifestSha256='3'.repeat(64);}});
  await assert.rejects(runGeorgiaGalleryHostCapture(parent),/parent_reference/);assert.equal(parent.calls.length,0);
});
test('plan has no quota, source override or alternate parent and binds the actual FIELD install8 reference',async()=>{
  const plan=await readGeorgiaGalleryHostCapturePlan();assert.deepEqual(plan.parent,GEORGIA_GALLERY_HOST_CAPTURE_PARENT);
  const install=JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/georgia-field-install-plan.json',import.meta.url),'utf8'));
  assert.deepEqual(plan.parent,install.candidate);
  for(const patch of [{maxOffers:1},{url:'https://example.invalid'},{scope:'all_sources'},{market:'green'},
    {priorityOfferIds:[...plan.priorityOfferIds].reverse()},{priorityOfferIds:[plan.priorityOfferIds[0],plan.priorityOfferIds[0]]}])
    assert.throws(()=>validateGeorgiaGalleryHostCapturePlan({...plan,...patch}),/plan/);
});
test('missing priority identity stops without synthesizing a URL or shrinking the census',async t=>{
  const args=await fixture(t,{rows:1}),report=await runGeorgiaGalleryHostCapture(args);
  assert.equal(report.passed,false);assert.match(report.errorCode,/priority_targets/);
  assert.equal(report.sourceRequests,0);assert.equal(report.storageWriteCalls,0);
});
test('changed accepted generation and disabled owner stop before parent restoration or provider access',async t=>{
  for(const mode of ['changed','disabled'])await t.test(mode,async t=>{
    const args=await fixture(t);if(mode==='changed')args.accepted.current.manifestSha256='3'.repeat(64);else args.assertEnabled=async()=>false;
    const report=await runGeorgiaGalleryHostCapture(args);assert.equal(report.passed,false);assert.equal(args.calls.includes('restore'),false);
    assert.equal(report.sourceRequests,0);assert.equal(report.storageWriteCalls,0);
  });
});
test('a new provider boundary rechecks current acceptance and cannot send after owner or source changed',async t=>{
  for(const mode of ['accepted','source','disabled'])await t.test(mode,async t=>{
    const args=await fixture(t);let disabled=false;if(mode==='disabled')args.assertEnabled=async()=>!disabled;
    args.capture=async({request})=>{
      await request(args.offers[0].operational.sourceUrl,options());
      if(mode==='accepted')args.accepted.current.manifestSha256='3'.repeat(64);
      if(mode==='source')await fs.appendFile(path.join(args.root,'reviewed.txt'),'changed');
      disabled=true;await request(args.offers[0].operational.sourceUrl,options());assert.fail('second request must be refused');
    };
    const report=await runGeorgiaGalleryHostCapture(args);assert.equal(report.passed,false);assert.equal(report.sourceRequests,1);
    assert.equal(report.storageWriteCalls,0);assert.equal(report.privateCapture,undefined);
  });
});
test('provider capability rejects unbound URLs, FX, methods, cookies, redirects and a sixth attempt',async t=>{
  for(const mode of ['foreign','unbound','fx','method','cookie','redirect','sixth'])await t.test(mode,async t=>{
    const args=await fixture(t),url=args.offers[0].operational.sourceUrl;
    args.capture=async({request})=>{
      let target=url,opt=options();
      if(mode==='foreign')target='https://example.invalid/gallery';if(mode==='unbound')target=url.replace('900410','900411');
      if(mode==='fx')target='https://www.cbr.ru/scripts/XML_daily.asp';if(mode==='method')opt.method='POST';
      if(mode==='cookie')opt.headers={...AUTOPAPA_HEADERS,cookie:'private'};if(mode==='redirect')opt.redirect='follow';
      for(let i=0;i<(mode==='sixth'?6:1);i++)await request(target,opt);
    };
    const report=await runGeorgiaGalleryHostCapture(args);assert.equal(report.passed,false);
    assert.equal(report.sourceRequests,mode==='sixth'?5:0);assert.equal(report.historicalFxRequests,0);assert.equal(report.storageWriteCalls,0);
  });
});
test('concurrent requests to one URL reserve their budget after the shared authority read',async t=>{
  const args=await fixture(t);
  args.capture=async({request})=>{
    const results=await Promise.allSettled(Array.from({length:8},()=>request(args.offers[0].operational.sourceUrl,options())));
    assert.equal(results.filter(row=>row.status==='fulfilled').length,5);
    assert.equal(results.filter(row=>row.status==='rejected').length,3);
    for(const row of results.filter(row=>row.status==='rejected'))assert.match(row.reason.message,/request_count/);
    throw Error('georgia_gallery_host_capture_native_test_stop');
  };
  const report=await runGeorgiaGalleryHostCapture(args);
  assert.equal(report.passed,false);assert.equal(report.sourceRequests,5);
  assert.equal(args.calls.filter(value=>value.startsWith('request:')).length,5);
  assert.equal(report.storageWriteCalls,0);assert.equal(report.privateCapture,undefined);
});
test('private write capability permits only new owner raw journal parts and its capture manifest',async t=>{
  for(const mode of ['parent','accepted','other-market','details','replace'])await t.test(mode,async t=>{
    const args=await fixture(t);
    args.capture=async({storage})=>{
      let key=storage.root+'/files/GALLERY_SOURCE.ndjson/0-'+'a'.repeat(64),condition={ifNoneMatch:'*'};
      if(mode==='parent')key=key.replace('/77/1/','/47780624586/1/');if(mode==='accepted')key=model.keys.accepted;
      if(mode==='other-market')key=key.replace('/georgia/','/green/');if(mode==='details')key=key.replace('GALLERY_SOURCE.ndjson','details.sqlite');
      if(mode==='replace')condition={ifMatch:'"replace"'};
      await storage.putBinary(key,Buffer.from('{}'),'application/json',condition);
    };
    const report=await runGeorgiaGalleryHostCapture(args);assert.equal(report.passed,false);assert.equal(report.storageWriteCalls,0);
    assert.equal(args.objects.size,0);
  });
});
test('failed raw readback and a changed parent before immutable create cannot produce a capture receipt',async t=>{
  for(const mode of ['corrupt','accepted'])await t.test(mode,async t=>{
    const args=await fixture(t),write=args.transport.write;
    if(mode==='corrupt')args.transport.write=async(key,bytes,condition)=>write(key,key.endsWith('/complete.json')?bytes:Buffer.from('corrupt'),condition);
    else {const request=args.request;args.request=async url=>{const result=await request(url);args.accepted.current.manifestSha256='3'.repeat(64);return result;};}
    const report=await runGeorgiaGalleryHostCapture(args);assert.equal(report.passed,false);assert.equal(report.privateCapture,undefined);
    assert.equal([...args.objects.keys()].some(key=>key.endsWith('/complete.json')),false);
  });
});
test('forged captured journal or failure object cannot acquire a complete or partial manifest',async t=>{
  for(const mode of ['success','failure'])await t.test(mode,async t=>{
    const args=await fixture(t);args.capture=async({request})=>{
      await request(args.offers[0].operational.sourceUrl,options());
      if(mode==='failure'){const error=Error('georgia_presentation_capture_http_status');error.proof={completed:false,gallerySourceFile:{}};throw error;}
      await request(args.offers[1].operational.sourceUrl,options());
      return {census:2,sourceRequests:2,historicalFxRequests:0,historicalFx:null,progress:{completed:2},gallerySourceFile:{durableReadbackVerified:true}};
    };
    const report=await runGeorgiaGalleryHostCapture(args);assert.equal(report.passed,false);assert.equal(report.privateCapture,undefined);
    assert.equal(args.objects.size,0);
  });
});
test('native workflow checks source and offline tests before its only credential-bearing capture step',async()=>{
  const workflow=await fs.readFile(new URL('../.github/workflows/catalog-next-georgia-gallery-host-capture.yml',import.meta.url),'utf8');
  assert.match(workflow,/paths: \[\.github\/market-runs\/catalog-next-georgia-gallery-host-capture\.json\]/);
  assert.match(workflow,/github\.run_attempt == '1'/);assert.match(workflow,/cancel-in-progress: false/);
  assert.ok(workflow.indexOf(' --verify')<workflow.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
  assert.ok(workflow.indexOf('tests/catalog-next-georgia-gallery-host-capture-entry.test.mjs')<workflow.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
  assert.equal((workflow.match(/secrets\./g)??[]).length,3);
  assert.ok(workflow.includes("timeout-minutes: 360"));
  const secretLines=workflow.split('\n').filter(line=>line.includes('secrets.')).map(line=>line.trim());
  assert.deepEqual(secretLines,[
    'YC_OBJECT_STORAGE_ACCESS_KEY_ID: '+String.fromCharCode(36)+'{{ secrets.REGCLOUD_S3_ACCESS_KEY_ID }}',
    'YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: '+String.fromCharCode(36)+'{{ secrets.REGCLOUD_S3_SECRET_ACCESS_KEY }}',
    'SSH_PRIVATE_KEY: '+String.fromCharCode(36)+'{{ secrets.REGCLOUD_SSH_KEY }}',
  ]);
  assert.ok(workflow.indexOf('tests/catalog-next-georgia-gallery-host-capture-ssh.test.mjs')<workflow.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
  assert.ok(workflow.indexOf('tests/catalog-next-georgia-gallery-host-capture-host.test.py')<workflow.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID'));
  for(const word of ['RELEASE_SHA','docker ',' --prepare',' --install','workflow_dispatch'])assert.equal(workflow.includes(word),false);
});

test('REG full intended census keeps unavailable and unverified responses honest without losing saved IDs',async t=>{
  const args=await fixture(t,{rows:9}),original=args.request,counts=new Map();
  args.request=async url=>{
    const id=url.split('/').at(-1);counts.set(id,(counts.get(id)??0)+1);
    if(id==='900411')return response('missing',url,404);
    if(id==='900412')return response('removed',url,410);
    if(id==='900413')return response('<html>No source-verified gallery here</html>',url,200);
    return original(url);
  };
  const report=await runGeorgiaGalleryHostCapture(args);
  assert.equal(report.passed,true,JSON.stringify(report));assert.equal(report.captureComplete,true);assert.equal(report.fullCensus,true);
  assert.equal(report.galleryCoverageComplete,false);assert.equal(report.census,9);assert.equal(report.sourceRequests,9);
  assert.equal(report.sourceTransport,'pinned_reg_host');assert.equal(report.hostSessions,4);assert.equal(report.hostSourceRequests,9);
  assert.equal(report.hostCatalogRequests,0);assert.equal(report.hostRequests,undefined);
  assert.deepEqual(report.coverage.httpStatuses,{'200':7,'404':1,'410':1});assert.equal(report.coverage.unavailableRows,2);
  assert.equal(report.coverage.unverifiedGalleryRows,1);assert.equal(report.coverage.verifiedGalleryRows,6);
  assert.equal(counts.size,9);assert.ok([...counts.values()].every(value=>value===1));
  const saved=privateManifest(args);assert.equal(saved.kind,'georgia-private-gallery-capture-v1');
  assert.equal(saved.fullCensus,true);assert.equal(saved.galleryCoverageComplete,false);assert.equal(saved.publicationAuthority,false);
});
test('first refusal stops after its four-request batch and durably saves only that incomplete capture',async t=>{
  const args=await fixture(t,{rows:17});
  args.request=async url=>response('PRIVATE_403_SOURCE',url,403);
  const report=await runGeorgiaGalleryHostCapture(args);
  assert.equal(report.passed,false);assert.equal(report.fullCensus,false);assert.equal(report.captureComplete,false);
  assert.equal(report.galleryCoverageComplete,false);assert.equal(report.sourceRequests,4);assert.equal(report.hostSourceRequests,4);
  assert.equal(report.hostSessions,4);assert.equal(report.coverage.unattemptedRows,13);
  assert.deepEqual(report.coverage.httpStatuses,{'403':4});assert.equal(report.coverage.verifiedGalleryRows,null);
  const saved=privateManifest(args);assert.equal(saved.completed,false);assert.equal(saved.published,false);
  assert.equal(report.privateCapture.durableReadbackVerified,true);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_403_SOURCE/);
});
test('streamed capture crosses a raw part boundary and includes every accepted target without an artificial cap',async t=>{
  const args=await fixture(t,{rows:129}),progress=[];args.onProgress=async row=>progress.push(row);
  args.request=async url=>response(raw.replaceAll('900410',url.split('/').at(-1))+'<!--'+'x'.repeat(70000)+'-->',url);
  const report=await runGeorgiaGalleryHostCapture(args);
  assert.equal(report.passed,true,JSON.stringify(report));assert.equal(report.sourceRequests,129);assert.equal(report.census,129);
  assert.equal(report.hostSourceRequests,129);assert.equal(report.galleryCoverageComplete,true);
  assert.equal(report.coverage.verifiedImages,129*18);
  const saved=privateManifest(args),file=saved.files[0];assert.ok(file.parts.length>1);
  const all=Buffer.concat(file.parts.map(part=>{
    const stored=args.objects.get(part.key);assert.equal(hash(stored),part.sha256);
    const decoded=part.encoding==='gzip'?gunzipSync(stored):stored;assert.equal(hash(decoded),part.rawSha256);
    assert.equal(decoded.length,part.rawBytes);return decoded;
  }));
  assert.equal(hash(all),file.sha256);assert.equal(all.length,file.bytes);assert.equal(all.toString().trimEnd().split('\n').length,129);
  assert.ok(progress.some(row=>row.processed===100||row.completed>=100));
  assert.equal(args.calls.filter(row=>row==='ssh-close').length,1);
});

test('a timed-out worker retains the durable incomplete journal after every worker has settled',async t=>{
  const args=await fixture(t,{rows:17}),request=args.request;let first=true;
  args.request=async(...values)=>{
    if(first){first=false;throw Error('georgia_gallery_capture_ssh_cancelled');}
    return request(...values);
  };
  args.closeResult={workersSettled:true,transportCloseVerified:false,transportCloseErrorCode:'georgia_gallery_capture_ssh_cancelled'};
  const report=await runGeorgiaGalleryHostCapture(args);
  assert.equal(report.passed,false);assert.equal(report.completed,false);assert.equal(report.captureComplete,false);assert.equal(report.fullCensus,false);
  assert.equal(report.errorCode,'georgia_presentation_capture_transport');
  assert.equal(report.transportCloseVerified,false);assert.equal(report.transportCloseErrorCode,'georgia_gallery_capture_ssh_cancelled');
  assert.equal(report.sourceRequests,4);assert.equal(report.hostSourceRequests,4);assert.equal(report.coverage.attemptedRows,4);
  assert.equal(report.coverage.unattemptedRows,13);assert.equal(report.privateCapture.durableReadbackVerified,true);
  const saved=privateManifest(args);assert.equal(saved.completed,false);assert.equal(saved.captureComplete,false);
  assert.equal(saved.transportCloseVerified,false);assert.equal(saved.transportCloseErrorCode,'georgia_gallery_capture_ssh_cancelled');
  assert.equal(saved.errorCode,'georgia_presentation_capture_transport');assert.equal(saved.publicationAuthority,false);
  assert.equal(args.calls.filter(row=>row==='ssh-close').length,1);
});

test('a missing terminal close never turns a fully durable raw census into complete capture authority',async t=>{
  const args=await fixture(t,{rows:9});
  args.closeResult={workersSettled:true,transportCloseVerified:false,transportCloseErrorCode:'georgia_gallery_capture_ssh_closed'};
  const report=await runGeorgiaGalleryHostCapture(args),saved=privateManifest(args);
  assert.equal(report.passed,false);assert.equal(report.captureComplete,false);assert.equal(report.galleryCoverageComplete,false);
  assert.equal(report.coverage.attemptedRows,9);assert.equal(report.coverage.unattemptedRows,0);assert.equal(report.coverage.verifiedGalleryRows,9);
  assert.equal(report.errorCode,'georgia_gallery_capture_ssh_closed');assert.equal(saved.transportCloseVerified,false);
  assert.equal(saved.completed,false);assert.equal(saved.fullCensus,false);assert.equal(saved.publicationAuthority,false);
  assert.equal(report.privateCapture.durableReadbackVerified,true);
});

test('unverified worker shutdown or lost owner authority cannot write a completion receipt after a timeout',async t=>{
  for(const mode of ['unsettled','authority'])await t.test(mode,async t=>{
    const args=await fixture(t,{rows:9});
    args.request=async()=>{throw Error('georgia_gallery_capture_ssh_cancelled');};
    args.closeResult={workersSettled:mode!=='unsettled',transportCloseVerified:false,transportCloseErrorCode:'georgia_gallery_capture_ssh_cancelled'};
    if(mode==='authority'){
      const open=args.openSsh;args.openSsh=async params=>{
        const pool=await open(params),close=pool.close;pool.close=async()=>{
          const result=await close();args.accepted.current.manifestSha256='3'.repeat(64);return result;
        };return pool;
      };
    }
    const report=await runGeorgiaGalleryHostCapture(args);
    assert.equal(report.passed,false);assert.equal(report.privateCapture,undefined);
    assert.equal([...args.objects.keys()].some(key=>key.endsWith('/complete.json')),false);
  });
});
