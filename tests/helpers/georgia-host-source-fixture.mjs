import {defaultCollectionControls} from '../../apps/web/lib/catalog/collection-controls-schema.ts';
import {GEORGIA_HOST_SOURCE_IDS as IDS,GEORGIA_HOST_WORKFLOW,GEORGIA_HOST_OPERATION,GEORGIA_HOST_MARKER,
 GEORGIA_HOST_NODE_VERSION,GEORGIA_HOST_CYCLE_PROFILE as CYCLE,GEORGIA_HOST_AUTOPAPA_PROFILE as AUTOPAPA,GEORGIA_HOST_AUTOPAPA_CYCLE_MODE,
 georgiaHostHash as hash} from '../../scripts/catalog-next/georgia-complete-source-host-contract.mjs';
import {parserSourceRoot} from '../../scripts/catalog-next/parser-source-storage.mjs';
import {autoPapaHtml} from './georgia-saved-source-fixtures.mjs';
import {myAutoJson} from './georgia-myauto-source-fixture.mjs';
import assert from 'node:assert/strict';

export function syntheticHostBinding(){
 const identity={runId:'909',attempt:'1',revision:'b'.repeat(40)};
 return {version:1,identity,invocation:{version:1,event:'push',sourceSha:identity.revision,approvedSourceSha:'a'.repeat(40),markerPath:GEORGIA_HOST_MARKER},
  workflow:GEORGIA_HOST_WORKFLOW,job:'collect',operation:GEORGIA_HOST_OPERATION,nodeVersion:GEORGIA_HOST_NODE_VERSION,
  sourceManifestSha256:'c'.repeat(64),files:['node','worker.mjs','autopapa.py','myauto.py'].map((name,index)=>({name,bytes:1,sha256:String(index+1).repeat(64)}))};
}
export const bindingDigest=value=>hash(Buffer.from(JSON.stringify(value)+'\n'));
export function syntheticAutoPapaHostBinding(){const binding=syntheticHostBinding();
 Object.assign(binding,{workflow:AUTOPAPA.workflow,job:AUTOPAPA.job,operation:AUTOPAPA.operation});
 binding.invocation.markerPath=AUTOPAPA.marker;binding.files=binding.files.slice(0,3);return binding;
}
export function syntheticAutoPapaCycleBinding(){const binding=syntheticHostBinding();
 Object.assign(binding,{version:2,captureMode:GEORGIA_HOST_AUTOPAPA_CYCLE_MODE,workflow:CYCLE.workflow,job:CYCLE.job,operation:CYCLE.operation,
  invocation:{version:1,event:'schedule',sourceSha:binding.identity.revision,approvedSourceSha:binding.identity.revision,action:'cycle'}});
 binding.files=binding.files.slice(0,3);return binding;
}
const acl=(owner='offline-owner')=>'<AccessControlPolicy><Owner><ID>'+owner+'</ID></Owner><AccessControlList><Grant>'
 +'<Grantee xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="CanonicalUser"><ID>'+owner+'</ID></Grantee>'
 +'<Permission>FULL_CONTROL</Permission></Grant></AccessControlList></AccessControlPolicy>';

export function hostCaptureFixture({pages=2}={}){
 const binding=syntheticHostBinding(),packageSha256=bindingDigest(binding),objects=new Map(),events=[],progress=[],controls=defaultCollectionControls();
 const physical='/avtocena-staging-8120751/migration-staging/full-20261011/',root=parserSourceRoot('georgia',binding.identity);
 const hooks={before:null,afterPut:null,afterSource:null},sourceCounts=Object.fromEntries(IDS.map(id=>[id,0]));let clock=Date.parse('2026-12-06T03:00:00.000Z');
 let ownerObservation=0,consumedObservation=0;
 const consumeOwner=()=>{assert.ok(ownerObservation>consumedObservation,'each actual GET/PUT needs its own fresh owner observation');
  consumedObservation=ownerObservation;return ownerObservation;};
 const fetcher=async(input,options)=>{
  const url=new URL(input),key=url.pathname.startsWith(physical)?url.pathname.slice(physical.length):null;
  const row={key,method:options.method,part:url.searchParams.has('acl')?'acl':url.searchParams.has('policy')?'policy':'body'};
  const authorityObservation=options.method==='PUT'?consumeOwner():null;
  const injected=await hooks.before?.(row,options);if(injected)return injected;
  if(row.part==='acl'){events.push({kind:'acl',key});return new Response(key===null||objects.has(key)?acl():'',
   {status:key===null||objects.has(key)?200:404});}
  if(row.part==='policy'){events.push({kind:'policy'});return new Response('<Error><Code>NoSuchBucketPolicy</Code></Error>',{status:404});}
  if(key==='catalog/operations/collection-controls-v1.json'){
   assert.equal(options.method,'GET');events.push({kind:'owner',observation:++ownerObservation});return new Response(JSON.stringify(controls),{headers:{etag:'"controls"'}});}
  if(key==='catalog/market-rebuild/v1/georgia/lease.json'){
   assert.equal(options.method,'GET');events.push({kind:'lease'});const value=objects.get(key);
   return new Response(value??'',{status:value?200:404,headers:value?{etag:'"lease-'+hash(value).slice(0,16)+'"'}:{}});
  }
  assert.ok(key?.startsWith(root));
  if(options.method==='PUT'){
   assert.equal(options.headers['if-none-match'],'*');assert.equal(options.headers['x-amz-acl'],'private');
   events.push({kind:'put',key,authorityObservation});if(objects.has(key))return new Response('',{status:412});
   objects.set(key,Buffer.from(options.body));await hooks.afterPut?.(row);return new Response('',{status:200});
  }
  assert.equal(options.method,'GET');events.push({kind:'read',key});const value=objects.get(key);
  return new Response(value??'',{status:value?200:404,headers:value?{etag:'"object"'}:{}});
 };
 const openProvider=async({sourceId})=>{events.push({kind:'provider',sourceId});return {
  async request(url){const authorityObservation=consumeOwner();
   const page=Number(new URL(url).searchParams.get(sourceId===IDS[0]?'page':'Page'));sourceCounts[sourceId]++;events.push({kind:'source',sourceId,page,authorityObservation});
   await hooks.afterSource?.(sourceId,page);return new Response(sourceId===IDS[0]?autoPapaHtml({page,last:pages}):myAutoJson({page,total:pages}),
    {headers:{'content-type':sourceId===IDS[0]?'text/html':'application/json'}});},
  async close(){events.push({kind:'close',sourceId});}};};
 return {binding,packageSha256,objects,events,progress,controls,hooks,sourceCounts,fetcher,openProvider,time:()=>clock,advance:ms=>{clock+=ms;},
  args:{binding,packageSha256,credentials:{accessKeyId:'offline-access',secretAccessKey:'OFFLINE_PRIVATE_KEY'},fetcher,openProvider,
   nativeAuthority:async()=>{events.push({kind:'native'});return true;},now:()=>new Date(clock++).toISOString(),monotonic:()=>clock++,
   pause:async ms=>{clock+=ms;},onProgress:async row=>progress.push(row)}};
}

/** Explicit offline native Git fixture, containing the current reviewed code
 * under a synthetic approval + marker transition. It has no live credential. */
export async function hostNativeFixture(t,{profile='complete-source'}={}){
 const fs=await import('node:fs/promises'),path=await import('node:path'),os=await import('node:os');
 const {execFile}=await import('node:child_process'),{promisify}=await import('node:util'),{build}=await import('esbuild');
 const execute=promisify(execFile),actual=process.cwd(),temp=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-host-native-test-'));
 t.after(()=>fs.rm(temp,{recursive:true,force:true}));const root=path.join(temp,'repo'),directory=path.join(temp,'private');
 await fs.mkdir(root);await fs.mkdir(directory,{mode:0o700});
 const result=await build({entryPoints:[path.join(actual,'scripts/catalog-next/georgia-complete-source-host-worker.mjs')],absWorkingDir:actual,
  bundle:true,platform:'node',format:'esm',target:'node24',write:false,metafile:true,logLevel:'silent'});
 const paths=new Set([...Object.keys(result.metafile.inputs),
  'scripts/catalog-next/georgia-complete-source-host.py','scripts/catalog-next/georgia-autopapa-provider-host.py',
  'scripts/catalog-next/georgia-myauto-source-host.py','scripts/catalog-next/georgia-complete-source-host-controller.mjs',
  'scripts/catalog-next/georgia-complete-source-host-ssh.mjs','scripts/catalog-next/georgia-complete-source-host-package.mjs',
  'scripts/catalog-next/georgia-complete-source-entry.mjs','scripts/lib/readonly-marker-invocation.mjs',
  'docs/operations/regcloud-staging-known-hosts','package.json','package-lock.json',
  '.github/workflows/catalog-next-georgia-complete-source.yml']);
 if(profile==='cycle'||profile==='autopapa-cycle'){paths.add('.github/workflows/catalog-next-georgia-cycle.yml');paths.add('scripts/catalog-next/georgia-cycle-entry.mjs');}
 if(profile==='autopapa-source'){paths.add('.github/workflows/catalog-next-georgia-autopapa-source.yml');paths.add('scripts/catalog-next/georgia-autopapa-source-entry.mjs');}
 for(const name of paths){const target=path.join(root,name);await fs.mkdir(path.dirname(target),{recursive:true});
  await fs.copyFile(path.join(actual,name),target);}
 const git=async(...args)=>(await execute('git',['-c','user.name=Offline fixture','-c','user.email=fixture@example.invalid',...args],{cwd:root})).stdout.trim();
 await git('init','-q','--initial-branch=main');await git('add','--all');await git('commit','-qm','reviewed synthetic source closure');
 const approved=await git('rev-parse','HEAD');
 if(profile==='complete-source'||profile==='autopapa-source'){
  const marker=profile==='autopapa-source'?AUTOPAPA.marker:GEORGIA_HOST_MARKER,operation=profile==='autopapa-source'?AUTOPAPA.operation:GEORGIA_HOST_OPERATION;
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});
  await fs.writeFile(path.join(root,marker),JSON.stringify({version:1,operation,approvedSourceSha:approved})+'\n');
  await git('add','--all');await git('commit','-qm','exact synthetic native marker');
 }
 const revision=await git('rev-parse','HEAD');
 const event=path.join(temp,'event.json');await fs.writeFile(event,JSON.stringify({before:approved,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
 const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
  GITHUB_RUN_ID:'909',GITHUB_SHA:revision,GITHUB_EVENT_NAME:'push',GITHUB_EVENT_PATH:event,GITHUB_JOB:'collect',GITHUB_WORKFLOW_REF:GEORGIA_HOST_WORKFLOW,RUNNER_TEMP:temp};
 let verify;
 if(profile==='cycle'||profile==='autopapa-cycle'){Object.assign(environment,{GITHUB_EVENT_NAME:'schedule',GITHUB_JOB:CYCLE.job,GITHUB_WORKFLOW_REF:CYCLE.workflow});
  verify=(await import('../../scripts/catalog-next/georgia-cycle-entry.mjs')).verifyGeorgiaCycleInvocation;
 }else if(profile==='autopapa-source'){Object.assign(environment,{GITHUB_JOB:AUTOPAPA.job,GITHUB_WORKFLOW_REF:AUTOPAPA.workflow});
  verify=(await import('../../scripts/catalog-next/georgia-autopapa-source-entry.mjs')).verifyAutoPapaSourceInvocation;
 }else verify=(await import('../../scripts/catalog-next/georgia-complete-source-entry.mjs')).verifyGeorgiaCompleteSourceInvocation;
 const invocation=verify({root,environment}),identity={runId:'909',attempt:'1',revision};
 return {temp,root,directory,environment,identity,invocation,git,
  assertNativeAuthority:async()=>verify({root,environment})};
}

/** Real default host-worker -> openGeorgiaLocalProvider -> framed JS session ->
 * OS Python process -> production request_page. Only HTTPS and monotonic clock
 * boundaries are offline fixtures. No openProvider/session/request replacement.
 * A private caller may supply the actual retained body with substituteQueueHash
 * false; neither its body nor its base64 appears in returned diagnostics. */
export async function runGeorgiaRealAutoPapaHostFixture({queueBody,responses,substituteQueueHash=false,callerProfile='autopapa-source',
 stopDuringWait=null,earlyPythonWaitAfterAttempt=null,handshakeOverride=null,cycleLeaseRenewal=true}={}){
 const fs=await import('node:fs/promises'),path=await import('node:path'),os=await import('node:os'),{pathToFileURL}=await import('node:url');
 const {execFile}=await import('node:child_process'),{promisify}=await import('node:util'),{build}=await import('esbuild'),execute=promisify(execFile);
 assert.ok(queueBody instanceof Uint8Array);assert.ok(Array.isArray(responses)&&responses.length>0);
 assert.ok(['autopapa-source','complete-source','cycle','autopapa-cycle'].includes(callerProfile));
 const autopapa=callerProfile==='autopapa-source'||callerProfile==='autopapa-cycle';
 assert.equal(typeof cycleLeaseRenewal,'boolean');
 assert.ok(handshakeOverride===null||['legacy','unknown'].includes(handshakeOverride));
 assert.ok(stopDuringWait===null||[3,4].includes(stopDuringWait.attempt)&&['owner','cancel'].includes(stopDuringWait.kind));
 assert.ok(earlyPythonWaitAfterAttempt===null||[3,4].includes(earlyPythonWaitAfterAttempt));
 const actual=process.cwd(),directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-real-provider-chain-'));
 await fs.chmod(directory,0o700);
 const actualHash='f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4',fixtureHash=hash(queueBody);
 if(substituteQueueHash){assert.equal(queueBody.length,189);assert.ok(Buffer.from(queueBody).toString('utf8').startsWith('EXPLICIT OFFLINE'));
  assert.notEqual(fixtureHash,actualHash);}
 const policyPath=path.join(actual,'scripts/catalog-next/georgia-provider-capture.mjs'),pythonPath=path.join(actual,'scripts/catalog-next/georgia-autopapa-provider-host.py'),
  workerPath=path.join(actual,'scripts/catalog-next/georgia-complete-source-host-worker.mjs');
 const originals=new Map(await Promise.all([policyPath,pythonPath,workerPath,path.join(actual,'scripts/catalog-next/georgia-autopapa-provider-ssh.mjs')]
  .map(async filename=>[filename,await fs.readFile(filename)])));
 try{
  let substitutions=0;
  const built=await build({entryPoints:[workerPath],bundle:true,platform:'node',format:'esm',target:'node24',write:false,logLevel:'silent',
   plugins:substituteQueueHash?[{name:'explicit-offline-policy-hash-only',setup(builder){builder.onLoad({filter:/georgia-provider-capture\.mjs$/},args=>{
    assert.equal(args.path,policyPath);const text=originals.get(policyPath).toString();assert.equal(text.split(actualHash).length,2);substitutions++;
    return {contents:text.replace(actualHash,fixtureHash),loader:'js',resolveDir:path.dirname(policyPath)};
   });}}]:[]});
  assert.equal(substitutions,substituteQueueHash?1:0);
  const pythonText=originals.get(pythonPath).toString();assert.equal(pythonText.split(actualHash).length,2);
  const python=Buffer.from(substituteQueueHash?pythonText.replace(actualHash,fixtureHash):pythonText),worker=Buffer.from(built.outputFiles[0].contents);
  const bodies=[Buffer.from('unused-node-pin'),worker,python];
  if(!autopapa)bodies.push(await fs.readFile(path.join(actual,'scripts/catalog-next/georgia-myauto-source-host.py')));
  const binding=callerProfile==='autopapa-cycle'?syntheticAutoPapaCycleBinding():callerProfile==='autopapa-source'?syntheticAutoPapaHostBinding():syntheticHostBinding();
  if(callerProfile==='cycle')Object.assign(binding,{workflow:CYCLE.workflow,job:CYCLE.job,operation:CYCLE.operation,
   invocation:{version:1,event:'schedule',sourceSha:binding.identity.revision,approvedSourceSha:binding.identity.revision,action:'cycle'}});
  binding.files=binding.files.map((row,index)=>({...row,bytes:bodies[index].length,sha256:hash(bodies[index])}));
  for(let i=1;i<bodies.length;i++)await fs.writeFile(path.join(directory,binding.files[i].name),bodies[i],{mode:0o400});
  const encodeResponse=row=>({status:row.status,contentType:row.contentType??'text/html',bodyBase64:Buffer.from(row.body??queueBody).toString('base64')});
  const config={binding,packageSha256:bindingDigest(binding),callerProfile,stopDuringWait,earlyPythonWaitAfterAttempt,handshakeOverride,cycleLeaseRenewal,
   responses:{[IDS[0]]:responses.map(encodeResponse),[IDS[1]]:[encodeResponse({status:200,contentType:'application/json',body:myAutoJson({page:1,total:1})})]}};
  await fs.writeFile(path.join(directory,'fixture-config.json'),JSON.stringify(config),{mode:0o600});
  await fs.writeFile(path.join(directory,'python-clock.txt'),'0',{mode:0o600});
  const boundary=String.raw`import base64 as _b64, hashlib as _hashlib, http.client as _http, json as _json, pathlib as _pathlib, socket as _socket, time as _time
_base = _pathlib.Path.cwd()
_config = _json.loads((_base / "fixture-config.json").read_text())
_specs = _config["responses"][_offline_source]
_events = _base / ("http-events-" + _offline_source + ".jsonl")
_count = 0
def _clock():
    return float((_base / "python-clock.txt").read_text())
def _blocked(*_args, **_kwargs):
    raise AssertionError("offline_socket_boundary")
_socket.create_connection = _blocked
_socket.socket = _blocked
_time.monotonic = _clock
class _Response:
    def __init__(self, spec):
        self.status = spec["status"]
        self.length = 0
        self.spec = spec
    def getheader(self, name):
        assert name == "content-type"
        return self.spec["contentType"]
    def read(self, maximum):
        return _b64.b64decode(self.spec["bodyBase64"], validate=True)[:maximum]
class _Connection:
    def __init__(self, host, port, timeout):
        expected = "autopapa.ge" if _offline_source == "autopapa_georgia_open" else "api2.myauto.ge"
        assert host == expected and port == 443 and timeout == (75 if expected == "autopapa.ge" else 25)
        self.spec = None
    def request(self, method, target, headers):
        global _count
        assert method == "GET" and headers == HEADERS
        assert target.startswith(QUERY_PREFIX) and target[len(QUERY_PREFIX):].isdigit()
        _count += 1
        assert _count <= len(_specs), "unexpected_outbound_get"
        self.spec = _specs[_count - 1]
        row = {"sequence": _count, "sourceId": _offline_source, "pageNumber": int(target[len(QUERY_PREFIX):]),
            "httpStatus": self.spec["status"], "monotonicSeconds": _clock()}
        with _events.open("a") as output:
            output.write(_json.dumps(row, separators=(",", ":")) + "\n")
    def getresponse(self):
        if self.spec["status"] is None:
            raise OSError("offline_transport_failure")
        return _Response(self.spec)
    def close(self):
        pass
_http.HTTPSConnection = _Connection
`;
  await fs.writeFile(path.join(directory,'offline-http-clock.py'),boundary,{mode:0o400});
  const fixtureUrl=pathToFileURL(path.join(actual,'tests/helpers/georgia-host-source-fixture.mjs')).href;
  const stateUrl=pathToFileURL(path.join(actual,'scripts/catalog-next/parser-market-state.mjs')).href;
  const harness=`import fs from 'node:fs/promises';
import path from 'node:path';
import cp from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {hostCaptureFixture} from ${JSON.stringify(fixtureUrl)};
import {parserMarketStateModel} from ${JSON.stringify(stateUrl)};
import {runGeorgiaHostCapture} from './worker.mjs';
const config=JSON.parse(await fs.readFile('fixture-config.json','utf8')),actualSpawn=cp.spawn,spawned=[],children=[],cleanupFallbacks=[];
cp.spawn=(file,args,options)=>{
 if(file!=='/usr/bin/python3'||args[0]!=='-I'||args[1]!=='-B'||args[2]!=='-c')throw Error('fixture_spawn_scope');
 const index=config.binding.files.findIndex((row,index)=>index>=2&&args[3].includes(row.sha256));
 if(index<2)throw Error('fixture_program_pin');
 const sourceId=index===2?'autopapa_georgia_open':'myauto_georgia_list',next=[...args];
 const originalProfileArgs=args.slice(4);
 if(sourceId==='autopapa_georgia_open'&&config.handshakeOverride==='legacy')next.splice(4);
 if(sourceId==='autopapa_georgia_open'&&config.handshakeOverride==='unknown')next.splice(4,99,'--retry-profile=unknown');
 const prefix='_offline_source='+JSON.stringify(sourceId)+';exec(compile(open("offline-http-clock.py","rb").read(),"<offline-http-clock>","exec"));';
 next[3]=prefix+args[3];
 const child=actualSpawn(file,next,options),row={sourceId,pid:child.pid,originalProfileArgs,executedProfileArgs:next.slice(4),closed:false,exitCode:null,signal:null};
 spawned.push(row);children.push(child);child.once('close',(code,signal)=>{row.closed=true;row.exitCode=code;row.signal=signal;});return child;
};
syncBuiltinESMExports();
const f=hostCaptureFixture({pages:1}),pauses=[],stop=new AbortController();let leaseRenewals=0;
Object.assign(f.args,{binding:config.binding,packageSha256:config.packageSha256,signal:stop.signal});
delete f.args.openProvider;
if(config.callerProfile==='autopapa-source'||config.callerProfile==='autopapa-cycle')f.controls.sources.myauto_georgia_list.enabled=false;
if(config.callerProfile==='cycle'||config.callerProfile==='autopapa-cycle'){
 const model=parserMarketStateModel('georgia'),lease={version:1,kind:'georgia-lease-v1',market:'georgia',epoch:7,status:'held',owner:config.binding.identity,
  nonce:'fa'.repeat(16),expiresAt:new Date(f.time()+900000).toISOString()};
 f.objects.set(model.keys.lease,model.bytes(lease));f.args.cycleLease={owner:lease.owner,epoch:lease.epoch,nonce:lease.nonce};
 f.args.nativeAuthority=async()=>{
  // Fixture for the separate runner heartbeat: preserve the same owner/epoch/
  // nonce and15-minute TTL, renewing below5minutes as its production manager.
  // The real host guard still reads and validates every updated private lease.
  if(config.cycleLeaseRenewal&&Date.parse(lease.expiresAt)-f.time()<5*60000){
   lease.expiresAt=new Date(f.time()+900000).toISOString();f.objects.set(model.keys.lease,model.bytes(lease));leaseRenewals++;
  }
  f.events.push({kind:'native'});return {checkedAt:f.args.now()};
 };
}
const readEvents=async sourceId=>{try{return (await fs.readFile('http-events-'+sourceId+'.jsonl','utf8')).trim().split('\\n').filter(Boolean).map(JSON.parse);}
 catch(error){if(error.code==='ENOENT')return [];throw error;}};
let pythonMilliseconds=0,reduced=false,stoppedAt=null;
f.args.pause=async ms=>{
 const attempts=(await readEvents('autopapa_georgia_open')).length;pauses.push({ms,afterAttempt:attempts});f.advance(ms);
 let part=ms;if(config.earlyPythonWaitAfterAttempt===attempts&&!reduced){part-=1;reduced=true;}
 // Both real Python children can read this fixture clock concurrently. Publish
 // the whole new value atomically so a sibling never observes a truncated file.
 pythonMilliseconds+=part;await fs.writeFile('python-clock.next.txt',String(pythonMilliseconds/1000));
 await fs.rename('python-clock.next.txt','python-clock.txt');
 if(config.stopDuringWait?.attempt===attempts){stoppedAt=f.events.length;
  if(config.stopDuringWait.kind==='owner')f.controls.sources.autopapa_georgia_open.enabled=false;else stop.abort();}
};
let report,fatal=null;
try{report=await runGeorgiaHostCapture(f.args);}catch(error){fatal=/^[a-z0-9_]+$/.test(error.message)?error.message:'fixture_unclassified_failure';}
finally{
 for(let i=0;i<children.length;i++)if(!spawned[i].closed){cleanupFallbacks.push(spawned[i].sourceId);const done=new Promise(resolve=>children[i].once('close',resolve));children[i].kill('SIGKILL');await done;}
 cp.spawn=actualSpawn;syncBuiltinESMExports();
}
const httpEvents=(await Promise.all(['autopapa_georgia_open','myauto_georgia_list'].map(readEvents))).flat();
const objects=[...f.objects].map(([key,bytes])=>({key,bytes:bytes.length}));
const providerInvocations=[...f.objects].filter(([key])=>key.endsWith('/invocation.json')&&key.includes('/providers/')).map(([key,bytes])=>{
 const value=JSON.parse(bytes);return {key,sourceId:value.sourceId,scopeSha256:value.scopeSha256,retryPolicy:value.scope.retryPolicy};});
process.stdout.write(JSON.stringify({report,fatal,progress:f.progress,events:f.events,objects,providerInvocations,httpEvents,pauses,spawned,cleanupFallbacks,stoppedAt,leaseRenewals})+'\\n');
`;
  await fs.writeFile(path.join(directory,'harness.mjs'),harness,{mode:0o600});
  const {stdout}=await execute(process.execPath,['--import',import.meta.resolve('tsx'),'--import',pathToFileURL(path.join(actual,'tests/helpers/offline-fetch.mjs')).href,
   path.join(directory,'harness.mjs')],{cwd:directory,env:{PATH:process.env.PATH,LANG:'C.UTF-8'},maxBuffer:4*1024*1024,timeout:45000});
  const result=JSON.parse(stdout);assert.equal(result.fatal,null);assert.deepEqual(result.cleanupFallbacks,[]);
  assert.ok(result.spawned.length>0&&result.spawned.every(row=>row.closed));
  for(const [filename,bytes]of originals)assert.ok((await fs.readFile(filename)).equals(bytes),'fixture did not change production bytes');
  return {...result,fixture:{substituteQueueHash,policySubstitutions:substitutions,pythonSubstitutions:substituteQueueHash?1:0,
   sourceFiles:[...originals].map(([filename,bytes])=>({path:path.relative(actual,filename),bytes:bytes.length,sha256:hash(bytes)})),
   executedPythonSha256:hash(python),executedBundleSha256:hash(worker)}};
 }finally{await fs.rm(directory,{recursive:true,force:true});}
}
