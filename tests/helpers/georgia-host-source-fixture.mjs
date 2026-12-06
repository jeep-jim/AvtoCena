import {defaultCollectionControls} from '../../apps/web/lib/catalog/collection-controls-schema.ts';
import {GEORGIA_HOST_SOURCE_IDS as IDS,GEORGIA_HOST_WORKFLOW,GEORGIA_HOST_OPERATION,GEORGIA_HOST_MARKER,
 GEORGIA_HOST_NODE_VERSION,GEORGIA_HOST_CYCLE_PROFILE as CYCLE,GEORGIA_HOST_AUTOPAPA_PROFILE as AUTOPAPA,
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
 if(profile==='cycle'){paths.add('.github/workflows/catalog-next-georgia-cycle.yml');paths.add('scripts/catalog-next/georgia-cycle-entry.mjs');}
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
 if(profile==='cycle'){Object.assign(environment,{GITHUB_EVENT_NAME:'schedule',GITHUB_JOB:CYCLE.job,GITHUB_WORKFLOW_REF:CYCLE.workflow});
  verify=(await import('../../scripts/catalog-next/georgia-cycle-entry.mjs')).verifyGeorgiaCycleInvocation;
 }else if(profile==='autopapa-source'){Object.assign(environment,{GITHUB_JOB:AUTOPAPA.job,GITHUB_WORKFLOW_REF:AUTOPAPA.workflow});
  verify=(await import('../../scripts/catalog-next/georgia-autopapa-source-entry.mjs')).verifyAutoPapaSourceInvocation;
 }else verify=(await import('../../scripts/catalog-next/georgia-complete-source-entry.mjs')).verifyGeorgiaCompleteSourceInvocation;
 const invocation=verify({root,environment}),identity={runId:'909',attempt:'1',revision};
 return {temp,root,directory,environment,identity,invocation,git,
  assertNativeAuthority:async()=>verify({root,environment})};
}
