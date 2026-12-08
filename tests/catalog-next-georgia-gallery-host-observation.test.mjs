import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {GEORGIA_GALLERY_HOST_OBSERVATION_INPUT as INPUT,GEORGIA_GALLERY_HOST_OBSERVATION_MARKER as MARKER,
  GEORGIA_GALLERY_HOST_OBSERVATION_OPERATION as OPERATION,GEORGIA_GALLERY_HOST_OBSERVATION_WORKFLOW as WORKFLOW,
  GEORGIA_GALLERY_HOST_OBSERVATION_FILE as FILE,readGeorgiaGalleryHostObservationTargets,runGeorgiaGalleryHostObservation}
  from '../scripts/catalog-next/georgia-gallery-host-observation-entry.mjs';
import {GEORGIA_GALLERY_CAPTURE_PARENT as PARENT,GEORGIA_GALLERY_CAPTURE_PARENT_FILES as PARENT_FILES,
  GEORGIA_GALLERY_CAPTURE_PRIORITY_IDS as PRIORITIES} from '../scripts/catalog-next/georgia-gallery-capture-entry.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';
import {checkedGeorgiaGalleryTarget} from '../scripts/catalog-next/georgia-presentation-capture.mjs';

const execute=promisify(execFile),model=parserMarketStateModel('georgia'),scope=parserMarketScope('georgia');
const hash=value=>createHash('sha256').update(value).digest('hex');
const raw=await fs.readFile(new URL('./fixtures/catalog-next/autopapa-gallery-900410.html',import.meta.url),'utf8');
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
function offersFixture(){
  return ['944000','900410','900411','900412','900413','900414','900415','900416','900417'].map(sourceOfferId=>({
    id:hash('autopapa_georgia_open:'+sourceOfferId).slice(0,24),sourceId:'autopapa_georgia_open',sourceOfferId,
    operational:{sourceUrl:'https://autopapa.ge/en/usd/chevrolet/trailblazer/'+sourceOfferId},
  })).sort((a,b)=>a.id.localeCompare(b.id));
}
function orderedTargets(offers){
  const byId=new Map(offers.map(row=>[row.id,row])),priorities=new Set(PRIORITIES);
  return [...PRIORITIES.map(id=>byId.get(id)),...offers.filter(row=>!priorities.has(row.id))].map(checkedGeorgiaGalleryTarget);
}
function sourceFixture({mutateRecord,mutateManifest,mutatePart}={}){
  const offers=offersFixture(),ordered=orderedTargets(offers),root=scope.generationRoot(INPUT.owner),objects=new Map(),reads=[];
  const records=ordered.slice(0,4).map(target=>{
    const body=Buffer.from('<html>PRIVATE_403_'+target.sourceOfferId+'</html>');
    return {version:1,...target,observedAt:'2026-12-08T03:00:00.000Z',responseUrl:target.sourceUrl,httpStatus:403,
      contentType:'text/html',body:{bytes:body.length,sha256:hash(body),base64:body.toString('base64')}};
  });
  if(mutateRecord)mutateRecord(records);
  const bytes=Buffer.from(records.map(row=>JSON.stringify(row)+'\n').join('')),packed=gzipSync(bytes,{level:6});
  const part={key:root+'/files/GALLERY_SOURCE.ndjson/0-'+hash(packed),bytes:packed.length,sha256:hash(packed),
    encoding:'gzip',rawBytes:bytes.length,rawSha256:hash(bytes)};
  if(mutatePart)mutatePart(part);
  objects.set(part.key,packed);
  const manifest={version:1,kind:'georgia-private-gallery-capture-v1',market:'georgia',scope:'saved_autopapa_full_census_photos_only',
    owner:structuredClone(INPUT.owner),parent:structuredClone(PARENT),completed:false,captureComplete:false,galleryCoverageComplete:false,
    published:false,publicationAuthority:false,historicalFxRequests:0,officialFxRequests:0,liveCatalogWrites:0,pricingCalculations:0,
    generationWrites:0,marketStateWrites:0,hostRequests:0,otherMarketWrites:0,encyclopediaWrites:0,deletions:0,
    priorityOfferIds:[...PRIORITIES],targetBindingsSha256:hash(JSON.stringify(ordered)),parentRows:offers.length,
    census:offers.length,nonTargetRows:0,sourceRequests:4,
    coverage:{attemptedRows:4,unattemptedRows:offers.length-4,refusedRows:4,challengeRows:0,httpStatuses:{'403':4},
      http200Rows:0,unavailableRows:0,verifiedGalleryRows:null,verifiedImages:null,unverifiedGalleryRows:null},
    files:[{name:'GALLERY_SOURCE.ndjson',bytes:bytes.length,sha256:hash(bytes),parts:[part]}],
  };
  if(mutateManifest)mutateManifest(manifest);
  const manifestBytes=Buffer.from(JSON.stringify(manifest));objects.set(root+'/complete.json',manifestBytes);
  const expected={...structuredClone(INPUT),manifestSha256:hash(manifestBytes),rawJournalSha256:hash(bytes),
    rawBytes:bytes.length,storedBytes:packed.length};
  const storage={assertPrivateBucket:async()=>({verified:true}),read:async key=>{
    reads.push(key);return objects.has(key)?{found:true,data:Buffer.from(objects.get(key))}:{found:false};
  }};
  return {storage,expected,parent:{manifest:{sourceRows:offers.length},offers},objects,ordered,reads,manifest,records,root};
}

test('failed private capture verifies its archive before deriving the exact first four accepted IDs in capture order',async()=>{
  const args=sourceFixture(),input=await readGeorgiaGalleryHostObservationTargets(args);
  assert.deepEqual(input.targets,args.ordered.slice(0,4));assert.deepEqual(input.targets.slice(0,2).map(row=>row.offerId),PRIORITIES);
  assert.equal(input.census,9);assert.equal(input.parentRows,9);assert.equal(input.selection,'exact_failed_first_batch');
  assert.equal(input.fullCensus,false);assert.equal(input.targetBindingsSha256,hash(JSON.stringify(args.ordered)));
  assert.ok(Object.isFrozen(input)&&Object.isFrozen(input.targets)&&input.targets.every(Object.isFrozen));
  assert.deepEqual(args.reads,[args.root+'/complete.json',args.manifest.files[0].parts[0].key]);
});

test('production source anchor is the exact failed capture, not an overridable URL or catalog cap',()=>{
  assert.deepEqual(INPUT,{owner:{runId:'47975275844',attempt:'1',revision:'c0c7ed2e59c0491e1bb023cdb3aa6f1a0e712c2d'},
    manifestSha256:'9b6e1df4d8cfb57c98cde382aa6d18ccd348d5888b58c8adc00b7e5a1d775c98',
    rawJournalSha256:'8bd71163f2342f87e22a341ddf1b3cb6bc552876ed292119bbee7c791bb8d9da',
    rawBytes:30484,storedBytes:11262,parts:1});
});

test('changed, missing, misbound or corrupt journal cannot become a host target table',async t=>{
  const cases=[
    ['manifest digest',args=>{args.expected.manifestSha256='0'.repeat(64);}],
    ['raw digest',args=>{args.expected.rawJournalSha256='0'.repeat(64);}],
    ['missing part',args=>args.objects.delete(args.manifest.files[0].parts[0].key)],
    ['changed bytes',args=>args.objects.set(args.manifest.files[0].parts[0].key,Buffer.from('PRIVATE_CORRUPTION'))],
    ['stored size',args=>{args.expected.storedBytes++;}],
    ['private bucket',args=>{args.storage.assertPrivateBucket=async()=>({verified:false});}],
    ['authority',args=>{args.assertAuthority=async()=>false;}],
  ];
  for(const [name,change]of cases)await t.test(name,async()=>{
    const args=sourceFixture();change(args);await assert.rejects(readGeorgiaGalleryHostObservationTargets(args),/georgia_gallery_host_observation_/);
  });
});

test('even rehashed synthetic receipts cannot substitute owner, parent, census, order, URL or failure evidence',async t=>{
  for(const [name,patch]of [
    ['owner',{mutateManifest:row=>{row.owner.runId='8';}}],
    ['parent',{mutateManifest:row=>{row.parent.manifestSha256='0'.repeat(64);}}],
    ['complete',{mutateManifest:row=>{row.completed=true;}}],
    ['foreign market',{mutateManifest:row=>{row.market='green';}}],
    ['census',{mutateManifest:row=>{row.census=4;}}],
    ['priority',{mutateManifest:row=>row.priorityOfferIds.reverse()}],
    ['full table hash',{mutateManifest:row=>{row.targetBindingsSha256='0'.repeat(64);}}],
    ['source requests',{mutateManifest:row=>{row.sourceRequests=5;}}],
    ['mixed original status',{mutateManifest:row=>{row.coverage.httpStatuses={'403':3,'200':1};}}],
    ['foreign raw key',{mutatePart:row=>{row.key=row.key.replace('/georgia/','/green/');}}],
    ['order',{mutateRecord:rows=>rows.reverse()}],
    ['foreign URL',{mutateRecord:rows=>{rows[0].sourceUrl='https://example.invalid/detail';}}],
    ['response URL',{mutateRecord:rows=>{rows[0].responseUrl+='?redirect';}}],
    ['status',{mutateRecord:rows=>{rows[0].httpStatus=200;}}],
    ['cookie field',{mutateRecord:rows=>{rows[0].cookie='PRIVATE';}}],
    ['body hash',{mutateRecord:rows=>{rows[0].body.sha256='0'.repeat(64);}}],
    ['invalid date',{mutateRecord:rows=>{rows[0].observedAt='yesterday';}}],
    ['fifth row',{mutateRecord:rows=>rows.push(structuredClone(rows[0]))}],
  ])await t.test(name,async()=>await assert.rejects(readGeorgiaGalleryHostObservationTargets(sourceFixture(patch)),
    /georgia_gallery_host_observation_/));
});

async function fixture(t,{extra=false,operation=OPERATION,status=403}={}){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'ga-gallery-host-entry-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const root=path.join(directory,'repo'),event=path.join(directory,'event.json');
  await fs.mkdir(path.dirname(path.join(root,MARKER)),{recursive:true});
  await git(root,'init','-q','--initial-branch=main');await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed');
  await git(root,'add','--all');await git(root,'commit','-qm','reviewed controller');const parent=await git(root,'rev-parse','HEAD');
  await fs.writeFile(path.join(root,MARKER),JSON.stringify({version:1,operation,approvedSourceSha:parent}));
  if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'changed');
  await git(root,'add','--all');await git(root,'commit','-qm','observation marker');const revision=await git(root,'rev-parse','HEAD');
  await fs.writeFile(event,JSON.stringify({before:parent,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',
    GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push',GITHUB_SHA:revision,GITHUB_EVENT_PATH:event,GITHUB_RUN_ID:'77',GITHUB_JOB:'observe',
    GITHUB_WORKFLOW_REF:WORKFLOW,RUNNER_TEMP:directory,SSH_PRIVATE_KEY:'PRIVATE_SSH_KEY',
    YC_OBJECT_STORAGE_ACCESS_KEY_ID:'PRIVATE_STORAGE_ID',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'PRIVATE_STORAGE_KEY'};
  const accepted={version:1,kind:'georgia-accepted-v1',market:'georgia',revision:1,acceptedAt:'2026-12-08T02:00:00.000Z',
    publicationNonce:'a'.repeat(32),current:structuredClone(PARENT),rollback:null};
  const offers=offersFixture(),ordered=orderedTargets(offers),targets=ordered.slice(0,4);
  const calls=[],deadlineCalls=[],objects=new Map(),owner={runId:'77',attempt:'1',revision};
  const transport={market:'georgia',assertPrivateBucket:async()=>{calls.push('privacy');return {verified:true};},
    read:async(key,options)=>{calls.push('read:'+key);if(key!==model.keys.accepted)deadlineCalls.push({method:'GET',key,options});return key===model.keys.accepted
      ?{found:true,etag:'"accepted"',data:model.bytes(accepted)}
      :objects.has(key)?{found:true,etag:'"immutable"',data:Buffer.from(objects.get(key))}:{found:false,etag:null,data:null};},
    write:async(key,bytes,condition,options)=>{calls.push('write:'+key);deadlineCalls.push({method:'PUT',key,options});assert.deepEqual(condition,{ifNoneMatch:'*'});
      assert.equal(objects.has(key),false);objects.set(key,Buffer.from(bytes));}};
  const observed=[];
  const session={call:async(method,params)=>{
    assert.equal(method,'observe');assert.deepEqual(Object.keys(params),['offerId']);
    const target=targets.find(row=>row.offerId===params.offerId);assert.ok(target);assert.ok(!observed.includes(target.offerId));observed.push(target.offerId);
    calls.push('request:'+target.offerId);
    const body=Buffer.from(status===200?raw.replaceAll('900410',target.sourceOfferId):'PRIVATE_403_'+target.sourceOfferId);
    return {offerId:target.offerId,sourceOfferId:target.sourceOfferId,requestUrl:target.sourceUrl,httpStatus:status,
      contentType:'text/html',bodyBytes:body.length,bodySha256:hash(body),body};
  },close:async()=>{calls.push('close');}};
  return {root,environment,accepted,offers,targets,calls,deadlineCalls,objects,owner,transport,session,observed,clock:()=> '2026-12-08T03:10:00.000Z',
    createStorage:()=>{calls.push('storage');return transport;},
    assertEnabled:async id=>{calls.push('enabled');assert.equal(id,'autopapa_georgia_open');return true;},
    restore:async args=>{
      calls.push('restore');assert.equal(args.expectedReceiptSha256,PARENT.receiptSha256);assert.deepEqual(args.names,PARENT_FILES);
      assert.equal(args.storage.list,undefined);assert.equal(args.storage.remove,undefined);return {paths:{},receipt:{}};
    },readParent:async()=>({manifest:{sourceRows:offers.length},offers}),
    readTargets:async()=>({capture:structuredClone(INPUT),targets,census:offers.length,parentRows:offers.length,
      targetBindingsSha256:hash(JSON.stringify(ordered)),selection:'exact_failed_first_batch',fullCensus:false}),
    openSsh:async args=>{
      calls.push('ssh');assert.deepEqual(Object.keys(args).sort(),['directory','privateKey','root','targets']);
      assert.deepEqual(args.targets,targets);assert.equal(args.privateKey,environment.SSH_PRIVATE_KEY);
      assert.doesNotMatch(JSON.stringify(args),/PRIVATE_STORAGE/);return session;
    }};
}
function receipt(args){
  const key=[...args.objects.keys()].find(key=>key.endsWith('/complete.json'));assert.ok(key);
  const manifest=JSON.parse(args.objects.get(key)),file=manifest.files[0];
  const bytes=Buffer.concat(file.parts.map(part=>{
    const packed=args.objects.get(part.key);assert.equal(hash(packed),part.sha256);assert.equal(packed.length,part.bytes);
    const raw=part.encoding==='gzip'?gunzipSync(packed):packed;assert.equal(hash(raw),part.rawSha256);return raw;
  }));
  assert.equal(hash(bytes),file.sha256);assert.equal(bytes.length,file.bytes);
  return {manifest,records:bytes.toString('utf8').trimEnd().split('\n').map(line=>JSON.parse(line))};
}
const zeroFields=['historicalFxRequests','officialFxRequests','pricingCalculations','generationWrites','marketStateWrites',
  'hostCatalogWrites','otherMarketWrites','encyclopediaWrites','deletions'];

test('four HTTP403 responses are durably retained as completed observations, never complete galleries or publication',async t=>{
  const args=await fixture(t),before=JSON.stringify(args.offers),report=await runGeorgiaGalleryHostObservation(args);
  assert.equal(report.passed,true,JSON.stringify(report));assert.equal(report.completed,true);assert.equal(report.observationComplete,true);
  assert.equal(report.diagnosticOnly,true);assert.equal(report.fullCensus,false);assert.equal(report.galleryCoverageComplete,false);
  assert.equal(report.census,9);assert.equal(report.sourceRequests,4);assert.equal(report.hostSessions,1);
  assert.equal(report.published,false);assert.equal(report.publicationAuthority,false);assert.equal(report.runtimeChanged,false);
  for(const field of zeroFields)assert.equal(report[field],0,field);
  assert.deepEqual(report.coverage,{httpStatuses:{'403':4},verifiedGalleryRows:0,verifiedImages:0,transportFailures:0});
  assert.ok(report.observations.every(row=>row.httpStatus===403&&row.imageCount===null));
  assert.doesNotMatch(JSON.stringify(report),/https:\/\/autopapa|PRIVATE_|base64|cookie|GALLERY_HOST_OBSERVATIONS/);
  const {manifest,records}=receipt(args);
  assert.equal(manifest.kind,'georgia-private-gallery-host-observation-v1');assert.equal(manifest.fullCensus,false);
  assert.equal(manifest.galleryCoverageComplete,false);assert.equal(manifest.selectedRows,4);assert.equal(manifest.census,9);
  assert.deepEqual(manifest.inputCapture,INPUT);assert.deepEqual(manifest.parent,PARENT);
  assert.deepEqual(records.map(row=>row.offerId),args.targets.map(row=>row.offerId));
  for(const row of records){const body=Buffer.from(row.body.base64,'base64');assert.equal(body.length,row.body.bytes);assert.equal(hash(body),row.body.sha256);}
  assert.ok([...args.objects.keys()].every(key=>key.startsWith(scope.generationRoot(args.owner)+'/')));
  assert.equal(JSON.stringify(args.offers),before);assert.equal(args.calls.filter(row=>row==='close').length,1);
});

test('even four complete 18-image galleries remain a finite diagnostic subset of the saved census',async t=>{
  const args=await fixture(t,{status:200}),report=await runGeorgiaGalleryHostObservation(args);
  assert.equal(report.passed,true,JSON.stringify(report));assert.equal(report.galleryCoverageComplete,false);assert.equal(report.fullCensus,false);
  assert.deepEqual(report.coverage,{httpStatuses:{'200':4},verifiedGalleryRows:4,verifiedImages:72,transportFailures:0});
  assert.deepEqual(report.observations.map(row=>row.imageCount),[18,18,18,18]);
  const saved=receipt(args);assert.equal(saved.manifest.publicationAuthority,false);
  assert.equal(saved.manifest.files[0].name,FILE);assert.equal(saved.manifest.generationWrites,0);
});

test('raw journal and receipt forward each immutable deadline to both create and readback',async t=>{
  const args=await fixture(t),started=Date.now(),report=await runGeorgiaGalleryHostObservation(args),finished=Date.now();
  assert.equal(report.passed,true,JSON.stringify(report));
  assert.equal(args.deadlineCalls.length,4);
  for(let index=0;index<args.deadlineCalls.length;index+=2){
    const write=args.deadlineCalls[index],read=args.deadlineCalls[index+1];
    assert.equal(write.method,'PUT');assert.equal(read.method,'GET');assert.equal(read.key,write.key);
    assert.deepEqual(Object.keys(write.options),['deadlineAt']);assert.deepEqual(read.options,write.options);
    assert.ok(Number.isFinite(write.options.deadlineAt)&&write.options.deadlineAt>=started+180000
      &&write.options.deadlineAt<=finished+180000);
  }
});

test('transport failure gets one durable typed observation and no retry or claim of completion',async t=>{
  const args=await fixture(t),call=args.session.call;let first=true;
  args.session.call=async(...values)=>{if(first){first=false;throw Error('georgia_gallery_observation_host_request_failed');}return call(...values);};
  const report=await runGeorgiaGalleryHostObservation(args);
  assert.equal(report.passed,false);assert.equal(report.completed,false);assert.equal(report.sourceRequests,4);
  assert.ok(report.coverage,JSON.stringify(report));assert.equal(report.coverage.transportFailures,1);assert.deepEqual(report.coverage.httpStatuses,{'403':3});
  const saved=receipt(args);assert.equal(saved.manifest.completed,false);assert.equal(saved.records.length,4);
  assert.equal(saved.records[0].errorCode,'georgia_gallery_observation_host_request_failed');
  assert.equal(saved.records[0].body,undefined);assert.equal(report.privateObservation.durableReadbackVerified,true);
});

test('incorrect marker, source diff or workflow identity is denied before storage and SSH',async t=>{
  for(const [name,patch]of [
    ['attempt',{GITHUB_RUN_ATTEMPT:'2'}],['workflow',{GITHUB_WORKFLOW_REF:'foreign'}],['event',{GITHUB_EVENT_NAME:'workflow_dispatch'}],
    ['repository',{GITHUB_REPOSITORY_ID:'1'}],['branch',{GITHUB_REF:'refs/heads/foreign'}],['job',{GITHUB_JOB:'capture'}],
  ])await t.test(name,async t=>{
    const args=await fixture(t);Object.assign(args.environment,patch);await assert.rejects(runGeorgiaGalleryHostObservation(args),/invocation|workflow/);
    assert.deepEqual(args.calls,[]);
  });
  for(const change of [{extra:true},{operation:'different-operation'}]){
    const args=await fixture(t,change);await assert.rejects(runGeorgiaGalleryHostObservation(args),/marker/);assert.deepEqual(args.calls,[]);
  }
});

test('accepted reference, owner enablement and source are checked at every next source boundary',async t=>{
  for(const mode of ['accepted before','disabled before','unknown enabled','accepted after','disabled after','source after'])await t.test(mode,async t=>{
    const args=await fixture(t);let enabled=true;
    if(mode==='accepted before')args.accepted.current.manifestSha256='3'.repeat(64);
    if(mode==='disabled before')enabled=false;
    if(mode==='unknown enabled')enabled=undefined;
    args.assertEnabled=async()=>enabled;
    if(mode.endsWith('after')){
      const call=args.session.call;args.session.call=async(...values)=>{
        const result=await call(...values);
        if(mode==='accepted after')args.accepted.current.manifestSha256='3'.repeat(64);
        if(mode==='disabled after')enabled=false;
        if(mode==='source after')await fs.appendFile(path.join(args.root,'reviewed.txt'),'changed');
        return result;
      };
    }
    const report=await runGeorgiaGalleryHostObservation(args);
    assert.equal(report.passed,false);assert.equal(report.sourceRequests,mode.endsWith('after')?1:0);
    assert.equal(report.storageWriteCalls,0);assert.equal(args.objects.size,0);assert.equal(report.privateObservation,undefined);
  });
});

test('changed capture binding, private corruption or session protocol cannot yield a saved completion receipt',async t=>{
  for(const mode of ['capture binding','write corrupt','private error','final accepted'])await t.test(mode,async t=>{
    const args=await fixture(t);
    if(mode==='capture binding'){const read=args.readTargets;args.readTargets=async()=>({...await read(),capture:{...INPUT,manifestSha256:'0'.repeat(64)}});}
    if(mode==='write corrupt'){const write=args.transport.write;args.transport.write=async(key,bytes,condition)=>write(key,Buffer.from('corrupt'),condition);}
    if(mode==='private error')args.session.call=async()=>{throw Error('PRIVATE_TRANSPORT_SECRET');};
    if(mode==='final accepted'){const close=args.session.close;args.session.close=async()=>{await close();args.accepted.current.manifestSha256='3'.repeat(64);};}
    const report=await runGeorgiaGalleryHostObservation(args);
    assert.equal(report.passed,false);assert.equal(report.privateObservation,undefined);
    assert.equal([...args.objects.keys()].some(key=>key.endsWith('/complete.json')),false);
    assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
    if(mode==='capture binding')assert.equal(report.hostSessions,0);
  });
});

test('private capability permits only own immutable observation journal and does not read other markets',async t=>{
  for(const mode of ['other read','accepted write','parent write','own detail write','replace'])await t.test(mode,async t=>{
    const args=await fixture(t);
    args.readTargets=async({storage})=>{
      const own=scope.generationRoot(args.owner);let key=own+'/files/'+FILE+'/0-'+'0'.repeat(64),condition={ifNoneMatch:'*'};
      if(mode==='other read')return storage.read('catalog/market-rebuild/v1/green/runs/1/1/source/complete.json');
      if(mode==='accepted write')key=model.keys.accepted;
      if(mode==='parent write')key=scope.generationRoot(PARENT.owner)+'/complete.json';
      if(mode==='own detail write')key=own+'/files/details.sqlite/0-'+'0'.repeat(64);
      if(mode==='replace')condition={ifMatch:'private'};
      return storage.write(key,Buffer.from('{}'),condition);
    };
    const report=await runGeorgiaGalleryHostObservation(args);
    assert.equal(report.passed,false);assert.equal(report.sourceRequests,0);assert.equal(report.storageWriteCalls,0);assert.equal(args.objects.size,0);
  });
});

test('native workflow verifies source and finite protocol tests before its one credential-bearing observation',async()=>{
  const workflow=await fs.readFile(new URL('../.github/workflows/catalog-next-georgia-gallery-host-observation.yml',import.meta.url),'utf8');
  assert.match(workflow,/paths: \[\.github\/market-runs\/catalog-next-georgia-gallery-host-observation\.json\]/);
  assert.match(workflow,/github\.run_attempt == '1'/);assert.match(workflow,/cancel-in-progress: false/);
  const credential=workflow.indexOf('secrets.REGCLOUD_S3_ACCESS_KEY_ID');assert.ok(credential>0);
  for(const marker of [' --verify','tests/catalog-next-georgia-gallery-host-observation.test.mjs',
    'tests/catalog-next-georgia-gallery-host-observation-ssh.test.mjs','tests/catalog-next-georgia-gallery-host-observation-host.test.py'])
    assert.ok(workflow.indexOf(marker)>=0&&workflow.indexOf(marker)<credential);
  assert.equal((workflow.match(/secrets\./g)??[]).length,3);
  const secretLines=workflow.split('\n').filter(line=>line.includes('secrets.'));
  assert.deepEqual(secretLines.map(line=>line.trim()),[
    'YC_OBJECT_STORAGE_ACCESS_KEY_ID: ${{ secrets.REGCLOUD_S3_ACCESS_KEY_ID }}',
    'YC_OBJECT_STORAGE_SECRET_ACCESS_KEY: ${{ secrets.REGCLOUD_S3_SECRET_ACCESS_KEY }}',
    'SSH_PRIVATE_KEY: ${{ secrets.REGCLOUD_SSH_KEY }}',
  ]);
  assert.ok(secretLines.every(line=>/^\s+[A-Z_]+: \$\{\{ secrets\.[A-Z0-9_]+ \}\}$/.test(line)));
  for(const denied of ['workflow_dispatch','schedule:',' --capture',' --prepare',' --install','RELEASE_SHA','docker ','scp '])
    assert.equal(workflow.includes(denied),false);
});
