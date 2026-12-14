import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {PROFILE as P,consumeFrameStream,createFrameCollector} from '../scripts/catalog-next/japan-active-status-window-probe-entry.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url));
const entry='scripts/catalog-next/japan-active-status-window-probe-entry.mjs';
const common=frame=>({kind:'japan-active-status-window-v1',version:1,frame,runtimeSha:P.runtimeSha,
 timestamp:'2026-12-14T06:00:00.000Z',elapsedMs:0});
const start=()=>({...common('start'),targetState:'bound',windowMs:300000,sampleIntervalMs:10000,maxSamples:30,
 maxHealthRequests:3,loadedNginxConfig:'not_observed',hostMutations:0,providerRequests:0,catalogRequests:0});
const unavailable=()=>({state:'unavailable'});
const sample=(slot,ordinal=slot+1)=>({...common('sample'),elapsedMs:slot*10000,slot,ordinal,
 resources:{cpu:unavailable(),memory:unavailable(),pressure:{cpu:unavailable(),memory:unavailable(),io:unavailable()},processes:unavailable()},
 health:[0,10,20].includes(slot)?{state:'healthy',httpStatus:200,elapsedMs:1,releaseSha:P.runtimeSha}:{state:'not_scheduled'}});
const end=(samples,reason='identity_changed')=>({...common('end'),elapsedMs:samples*10000,reason,samples,
 healthAttempts:1,skippedSlots:0,discardedAttempts:1});
const line=value=>Buffer.from(JSON.stringify(value)+'\n');
async function* chunks(values){for(const value of values)yield value;}
async function consume(values,exitCode=0){
 const accepted=[];
 const summary=await consumeFrameStream({stream:chunks(values),exitPromise:Promise.resolve(exitCode),writeFrame:raw=>accepted.push(raw)});
 return {summary,accepted,raw:Buffer.concat(accepted).toString()};
}

test('real producer fixture streams thirty bounded records through the strict runner parser',async()=>{
 // Importing this fixture does not call the host entry point: every read, clock,
 // socket and cgroup descriptor is injected. No network or credentials are used.
 const script="import importlib.util, pathlib; f=pathlib.Path('tests/japan-active-status-window-readonly.test.py'); s=importlib.util.spec_from_file_location('fixture', f); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); x=m.Fixture(); x.run(); print(x.output.getvalue(), end='')";
 const produced=execFileSync('/usr/bin/python3',['-I','-B','-c',script],{cwd:ROOT,timeout:10000,maxBuffer:128*1024,stdio:['ignore','pipe','pipe']});
 const fragmented=[];
 for(let at=0;at<produced.length;at+=37)fragmented.push(produced.subarray(at,at+37));
 const {summary,raw}=await consume(fragmented);
 assert.equal(summary.streamState,'complete');assert.equal(summary.samples,30);assert.equal(summary.healthAttempts,3);
 assert.equal(summary.frames,32);assert.equal(summary.endReason,'slots_complete');
 assert.deepEqual(raw.trim().split('\n').map(JSON.parse),produced.toString().trim().split('\n').map(JSON.parse));
 assert.ok(summary.acceptedBytes<=128*1024);assert.ok(raw.split('\n').every(item=>Buffer.byteLength(item)<=4095));
});

test('flushed runner file survives a later SSH stream exception without exporting its details',async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'active-window-stream-'));
 const file=path.join(directory,'prefix.jsonl'),fd=fs.openSync(file,'wx',0o600);
 const prefix=Buffer.concat([line(start()),line(sample(0)),line(sample(1))]);
 try{
  async function* interrupted(){
   yield prefix;
   assert.equal(fs.readFileSync(file).toString(),prefix.toString());
   throw Error('PRIVATE_PATH /proc/987654321 PRIVATE_IP 127.0.0.1');
  }
  const summary=await consumeFrameStream({stream:interrupted(),exitPromise:Promise.resolve(255),
   writeFrame:raw=>{fs.writeSync(fd,raw);fs.fsyncSync(fd);}});
  assert.equal(summary.streamState,'incomplete');assert.equal(summary.transportState,'failed');assert.equal(summary.samples,2);
  assert.equal(summary.endReason,'missing');assert.equal(fs.readFileSync(file).toString(),prefix.toString());
  assert.doesNotMatch(JSON.stringify(summary),/PRIVATE|127\.0\.0\.1|987654321|\/proc\//);
 }finally{fs.closeSync(fd);fs.rmSync(directory,{recursive:true,force:true});}
});

test('verified identity change preserves the prior samples and is not an acceptance claim',async()=>{
 const input=[start(),sample(0),sample(1),end(2)].map(line);
 const {summary,raw}=await consume(input);
 assert.equal(summary.streamState,'complete');assert.equal(summary.endReason,'identity_changed');assert.equal(summary.samples,2);
 assert.equal(raw,Buffer.concat(input).toString());assert.equal(Object.hasOwn(summary,'passed'),false);
});

test('later private, unknown, nonfinite, wrong-identity and out-of-slot health frames do not reach the artifact',async()=>{
 const mutations=[
  row=>{row.private='/proc/987654321 PRIVATE';},
  row=>{row.runtimeSha='f'.repeat(40);},
  row=>{row.health={state:'healthy',httpStatus:200,elapsedMs:1,releaseSha:P.runtimeSha};},
  row=>{row.resources.cpu={state:'read',values:{usage_usec:NaN}};},
  row=>{row.resources.cpu={state:'read',values:{usage_usec:Number.MAX_SAFE_INTEGER+1}};},
  row=>{row.resources.cpu={state:'read',values:{usage_usec:1,private:2}};},
  row=>{row.slot=0;row.elapsedMs=0;},
 ];
 for(const mutate of mutations){
  const invalid=sample(1);mutate(invalid);
  const prefix=Buffer.concat([line(start()),line(sample(0))]);
  const result=await consume([Buffer.concat([prefix,line(invalid)])]);
  assert.equal(result.summary.streamState,'incomplete');assert.equal(result.summary.samples,1);
  assert.equal(result.raw,prefix.toString());assert.doesNotMatch(result.raw,/PRIVATE|987654321|\/proc\//);
 }
});

test('oversized or unterminated frames retain the valid prefix and never enlarge the parser buffer',async()=>{
 const prefix=Buffer.concat([line(start()),line(sample(0))]);
 for(const malformed of [Buffer.alloc(4096,65),Buffer.from('PRIVATE_NO_NEWLINE'),Buffer.from([255,10]),Buffer.alloc(129*1024,80)]){
  const result=await consume([prefix,malformed]);
  assert.equal(result.summary.streamState,'incomplete');assert.equal(result.raw,prefix.toString());
  assert.ok(result.summary.acceptedBytes<=128*1024);
 }
});

test('terminal budgets and claimed counts must agree with the actual streamed prefix',async()=>{
 for(const change of [row=>{row.healthAttempts=4;},row=>{row.healthAttempts=3;},row=>{row.samples=2;},
                     row=>{row.reason='slots_complete';row.discardedAttempts=0;}]){
  const last=end(1);change(last);
  const result=await consume([line(start()),line(sample(0)),line(last)]);
  assert.equal(result.summary.streamState,'incomplete');assert.equal(result.summary.frames,2);
 }
 const checked=createFrameCollector(()=>{});
 checked.push(line(start()));checked.push(line(sample(0)));checked.push(line(end(1)));
 assert.throws(()=>checked.push(line(sample(1))));
});

function gitFixture(options,work){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'active-window-entry-'));
 const git=args=>execFileSync('/usr/bin/git',['--no-optional-locks','-c','core.hooksPath=/dev/null','-c','commit.gpgsign=false',
  '-c','user.name=Readonly fixture','-c','user.email=fixture@example.invalid',...args],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 try{
  git(['init','--initial-branch=main']);
  for(const name of [entry,P.probe,P.workflow,P.verifier,P.knownHosts]){
   fs.mkdirSync(path.dirname(path.join(root,name)),{recursive:true});fs.copyFileSync(path.join(ROOT,name),path.join(root,name));
  }
  if(options.badProbe)fs.appendFileSync(path.join(root,P.probe),'\n# PRIVATE_UNREVIEWED_BYTES\n');
  git(['add','--','.']);git(['commit','-m','Reviewed source fixture']);
  const source=git(['rev-parse','HEAD']);
  assert.equal(fs.existsSync(path.join(root,P.marker)),false);
  fs.mkdirSync(path.dirname(path.join(root,P.marker)),{recursive:true});
  fs.writeFileSync(path.join(root,P.marker),JSON.stringify({version:1,operation:P.operation,approvedSourceSha:source})+'\n');
  if(options.extraFile)fs.writeFileSync(path.join(root,'extra.txt'),'PRIVATE_EXTRA_CHANGE\n');
  git(['add','--','.']);git(['commit','-m','Marker fixture']);
  const launch=git(['rev-parse','HEAD']),event=path.join(root,'event.json');
  fs.writeFileSync(event,JSON.stringify({before:source,after:launch,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const env={...process.env,GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:P.repository,GITHUB_REPOSITORY_ID:P.repositoryId,
   GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_RUN_ID:'123',GITHUB_JOB:'observe',
   GITHUB_WORKFLOW_REF:P.repository+'/'+P.workflow+'@refs/heads/main',GITHUB_SHA:launch,GITHUB_EVENT_PATH:event};
  delete env.SSH_PRIVATE_KEY;
  const verify=(changes={})=>spawnSync(process.execPath,[path.join(root,entry),'--verify'],{
   cwd:root,env:{...env,...changes},encoding:'utf8',timeout:10000,maxBuffer:16384});
  work({source,launch,verify});
 }finally{fs.rmSync(root,{recursive:true,force:true});}
}

test('new fixed source uses the unchanged marker-only guard and rejects a changed probe or mixed marker',()=>{
 gitFixture({},({source,launch,verify})=>{
  const result=verify();assert.equal(result.status,0,result.stderr);
  assert.deepEqual(JSON.parse(result.stdout),{state:'verified',sourceSha:launch,approvedSourceSha:source,probeSha256:P.probeSha256});
  assert.equal(verify({GITHUB_EVENT_NAME:'workflow_dispatch'}).status,1);
 });
 for(const options of [{badProbe:true},{extraFile:true}])gitFixture(options,({verify})=>{
  const result=verify();assert.equal(result.status,1);assert.equal(result.stdout,'');
  assert.equal(result.stderr,'japan_active_window_observation_failed\n');
 });
});
