import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {parserMarketScope} from '../../scripts/catalog-next/parser-market-scope.mjs';
import {parserMarketStateModel} from '../../scripts/catalog-next/parser-market-state.mjs';
import {createParserMarketLeaseManager} from '../../scripts/catalog-next/parser-market-cycle.mjs';
import {createPrivateParserGenerationStorage} from '../../scripts/catalog-next/parser-market-private-storage.mjs';
import {savePrivateParserGeneration} from '../../scripts/catalog-next/parser-market-private-generation.mjs';
import {parserSourceRoot,parserProviderSourceRoot} from '../../scripts/catalog-next/parser-source-storage.mjs';
import {assembleCompleteGeorgiaSavedSource,enumerateCompleteGeorgiaSourceObjects} from '../../scripts/catalog-next/georgia-complete-source.mjs';
import {georgiaSourceDescriptor} from '../../scripts/catalog-next/georgia-generation.mjs';

export const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),json=value=>Buffer.from(JSON.stringify(value)+'\n');
export const pair=value=>value?{generationId:value.generationId,manifestSha256:value.manifestSha256}:null;
export const sourceIds=['autopapa_georgia_open','myauto_georgia_list'];
const execute=promisify(execFile),repo=fileURLToPath(new URL('../../',import.meta.url));
export const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
const owns=(identity,sourceId)=>parserProviderSourceRoot('georgia',identity,sourceId);

/** Explicitly synthetic immutable provider leaves. This checks aggregate and
 * retention wiring independently of unfinished live MyAuto HTML decoding. */
export async function openSyntheticGeorgiaProvider({sourceId,identity,storage,expectedCollectionSha256}){
 const read=async(key,pin)=>{
  const bytes=await storage.read(key);assert(bytes instanceof Uint8Array);if(pin){assert.equal(bytes.length,pin.bytes);assert.equal(hash(bytes),pin.sha256);}
  return {bytes,value:JSON.parse(bytes)};
 };
 const c=await read(storage.root+'collection.json');assert.equal(hash(c.bytes),expectedCollectionSha256);
 assert.equal(c.value.sourceId,sourceId);await read(storage.root+'invocation.json',c.value.invocation);
 await read(c.value.response.key,c.value.response);const raw=await read(c.value.raw.key,c.value.raw);
 assert.equal(raw.value.synthetic,true);assert.deepEqual(raw.value.items,[]);
 const proof={version:1,kind:'synthetic-offline-empty-provider-proof-v1',scopeSha256:'c'.repeat(64),pageCount:1,rawRows:0,
  uniqueSourceIds:0,duplicateRows:0,allCanonicalRowsAccountedFor:true,upstreamAtomicSnapshot:false};
 const providers=sourceIds.map(id=>id===sourceId?{sourceId:id,status:'captured_complete',sourceCount:0,pageCount:1,rawRows:0,paginationProof:proof}:
  {sourceId:id,status:'not_collected',sourceCount:null,pageCount:null,rawRows:null,paginationProof:null});
 return {identity,market:'georgia',sourceRoot:storage.root,collection:{key:storage.root+'collection.json',bytes:c.bytes.length,sha256:expectedCollectionSha256},
  sourceStartedAt:c.value.at,sourceObservedAt:c.value.at,sourceFinishedAt:c.value.at,sourceCount:0,captureComplete:true,marketCoverageComplete:false,
  requiredSourceIds:sourceIds,providers,pages:(async function*(){await read(c.value.raw.key,c.value.raw);yield {sourceId,pageNumber:1,receivedAt:c.value.at,
   receiptSha256:c.value.response.sha256,rawPin:c.value.raw,items:[]};})()};
}
export async function seedSyntheticGeorgiaSource({identity,storage,at,createProviderStorage,assertAuthority=async()=>true}){
 const base=parserSourceRoot('georgia',identity),sources=new Map(),references=[];
 const scoped=root=>({root,assertPrivateBucket:()=>storage.assertPrivateBucket(),read:async key=>(await storage.read(key)).data,
  create:(...args)=>storage.write(...args)});
 const aggregate=typeof storage.write==='function'?scoped(base):storage;
 for(const sourceId of sourceIds){
  await assertAuthority(sourceId);const root=owns(identity,sourceId),child=createProviderStorage
   ?await createProviderStorage({identity,sourceId,sourceRoot:root}):scoped(root);sources.set(sourceId,child);
  const put=async(tail,value)=>{const bytes=json(value),key=root+tail;await child.create(key,bytes,{ifNoneMatch:'*'});return {key,bytes:bytes.length,sha256:hash(bytes)};};
  const invocation=await put('invocation.json',{synthetic:true,sourceId,identity}),route=sourceId===sourceIds[0]?'autopapa-list':'myauto-list';
  const raw=await put('raw/'+route+'/1.bin',{synthetic:true,items:[]});
  const response=await put('response-receipts/'+route+'/1.json',{synthetic:true,at,raw});
  const collection=await put('collection.json',{synthetic:true,sourceId,at,invocation,raw,response});
  references.push({sourceId,identity,sourceRoot:root,collectionSha256:collection.sha256});
 }
 const args={identity,storage:aggregate,references,assertAuthority,now:()=>at,
  openProviderStorage:async reference=>sources.get(reference.sourceId),openProviderSource:openSyntheticGeorgiaProvider};
 const source=await assembleCompleteGeorgiaSavedSource(args),inventory=await enumerateCompleteGeorgiaSourceObjects({...args,expectedCollectionSha256:source.collection.sha256});
 return {source,inventory,sourceRoots:[base,...references.map(row=>row.sourceRoot)],providerRequests:2,hostSessions:2};
}

/** Production C pins deliberately remain null until frozen. An isolated copy
 * binds ONLY those two constants to explicit fixture pins; actual production
 * null rejection is tested separately. No production source file is edited. */
async function modules(temporary){
 const directory=path.join(temporary,'modules');await fs.mkdir(directory);
 const cycleFile=path.join(repo,'scripts/catalog-next/georgia-cycle-entry.mjs');
 const original=await fs.readFile(cycleFile,'utf8');
 const sourceSha=original.match(/export const GEORGIA_SERVING_RUNTIME_SHA=(null|'([a-f0-9]{40})');/);
 const sourceTree=original.match(/export const GEORGIA_SERVING_RUNTIME_TREE=(null|'([a-f0-9]{40})');/);assert(sourceSha&&sourceTree);
 const runtimeSha=sourceSha[2]??'c'.repeat(40),runtimeTree=sourceTree[2]??'d'.repeat(40),syntheticPins=!sourceSha[2];
 const rewrite=(code,filename,overrides={})=>code.replace(/(\bfrom\s*|\bimport\s*\()(['"])(\.{1,2}\/[^'"\n]+)\2/g,
  (_,prefix,quote,specifier)=>prefix+quote+(overrides[specifier]??pathToFileURL(path.resolve(path.dirname(filename),specifier)).href)+quote);
 const cyclePath=path.join(directory,'cycle.mjs');
 const bound=original.replace(sourceSha[0],"export const GEORGIA_SERVING_RUNTIME_SHA='"+runtimeSha+"';")
  .replace(sourceTree[0],"export const GEORGIA_SERVING_RUNTIME_TREE='"+runtimeTree+"';");
 await fs.writeFile(cyclePath,rewrite(bound,cycleFile));
 const retentionFile=path.join(repo,'scripts/catalog-next/georgia-retention-entry.mjs'),retentionPath=path.join(directory,'retention.mjs');
 await fs.writeFile(retentionPath,rewrite(await fs.readFile(retentionFile,'utf8'),retentionFile,{'./georgia-cycle-entry.mjs':pathToFileURL(cyclePath).href}));
 const shim=path.join(directory,'complete-shim.mjs');
 await fs.writeFile(shim,'import {enumerateCompleteGeorgiaSourceObjects as actual} from '+JSON.stringify(pathToFileURL(path.join(repo,'scripts/catalog-next/georgia-complete-source.mjs')).href)+';\n'
  +'import {openSyntheticGeorgiaProvider} from '+JSON.stringify(import.meta.url)+';\n'
  +'export const enumerateCompleteGeorgiaSourceObjects=args=>actual({...args,openProviderSource:openSyntheticGeorgiaProvider});\n');
 const inventoryFile=path.join(repo,'scripts/catalog-next/georgia-source-inventory.mjs'),inventoryPath=path.join(directory,'inventory.mjs');
 await fs.writeFile(inventoryPath,rewrite(await fs.readFile(inventoryFile,'utf8'),inventoryFile,{'./georgia-complete-source.mjs':pathToFileURL(shim).href}));
 return {cycle:await import(pathToFileURL(cyclePath).href),retention:await import(pathToFileURL(retentionPath).href),
  inventory:await import(pathToFileURL(inventoryPath).href),runtimeSha,runtimeTree,syntheticPins};
}

export async function georgiaEntryFixture(t,{bootstrap=true,ageHours=0,operation,extra=false,generations=0,retention=false,servingCodePlan}={}){
 const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-native-entry-'));t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
 const loaded=await modules(temporary),{cycle}=loaded,root=path.join(temporary,'repo'),eventPath=path.join(temporary,'event.json');
 const scope=parserMarketScope('georgia'),model=parserMarketStateModel('georgia'),objects=new Map(),events=[],deleted=[],retired=new Set();
 let etag=0,enabled=true,privacy=true,pointer=null,runtime,staged,sourceClock=Date.now()-ageHours*3600000-1000;
 const hooks={host:null,capture:null,remove:null,pins:null,observe:null,prepare:null};
 const storage={market:'georgia',root:scope.root,async assertPrivateBucket(){events.push({kind:'privacy'});return {verified:privacy};},
  async read(key){scope.key(key);const value=objects.get(key);return value?{found:true,etag:value.etag,data:Buffer.from(value.data)}:{found:false,etag:null,data:null};},
  async write(key,bytes,condition){scope.key(key);const old=objects.get(key);assert.ok(condition.ifNoneMatch==='*'&&!old||condition.ifMatch===old?.etag);
   objects.set(key,{data:Buffer.from(bytes),etag:'"e'+(++etag)+'"'});events.push({kind:'write',key});},
  async list(prefix){scope.prefix(prefix);return [...objects].filter(([key])=>key.startsWith(prefix)).map(([key,row])=>({key,etag:row.etag,size:row.data.length}));},
  async remove(key,condition){scope.immutable(key);await hooks.remove?.(key);const row=objects.get(key);assert.equal(row?.etag,condition.ifMatch);
   objects.delete(key);deleted.push(key);events.push({kind:'delete',key});return {removed:true,absent:true};}};
 const preparationPlan=JSON.parse(await fs.readFile(path.join(repo,'.github/operations/catalog-next/georgia-preparation-plan.json')));
 // The base fixture below creates both complete v1 providers; preserving cases opt in explicitly.
 delete preparationPlan.sourceMode;
 const plan={version:1,market:'georgia',minimumYear:2015,intervalHours:48,runtimeSha:loaded.runtimeSha,runtimeTree:loaded.runtimeTree,
  retainedRuntime:'b638952e1c32255b2aa44999894c4712532cdafb',bootstrapReference:null};runtime=plan.retainedRuntime;
 const state=model.createState({storage});
 async function archive({owner,source,selectedStorage=storage}){
  const directory=await fs.mkdtemp(path.join(temporary,'archive-')),descriptor=georgiaSourceDescriptor(source),sourceBytes=Buffer.from(JSON.stringify(descriptor));
  const generationId='gen_georgia_'+owner.runId+'_'+owner.attempt,manifest={version:1,kind:'georgia-local-generation-v1',market:'georgia',vehicleMarket:'georgia',
   minimumYear:2015,generationId,source:descriptor,sourceRows:source.sourceCount,rows:0,sourceObservedAt:source.sourceObservedAt,pricingAsOf:new Date().toISOString(),
   pricingRuntimeSha:preparationPlan.runtimeSha,files:{source:{name:'SOURCE.json',bytes:sourceBytes.length,sha256:hash(sourceBytes)}}},files={};
  for(const name of ['GENERATION.json','details.sqlite','query.sqlite','FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json','DISPOSITIONS.ndjson',
   'RUNTIME_CONTEXT.json','SOURCE.json','PRICING_CONTEXT.tar.gz']){
   files[name]=path.join(directory,name);await fs.writeFile(files[name],name==='GENERATION.json'?JSON.stringify(manifest):name==='SOURCE.json'?sourceBytes:
    name==='DISPOSITIONS.ndjson'?'':'synthetic native archive '+name);
  }
  const binding={market:'georgia',generationId,runtimeSha:preparationPlan.runtimeSha,sourceDescriptorSha256:hash(sourceBytes),
   generationManifestSha256:hash(await fs.readFile(files['GENERATION.json']))};
  const saved=await savePrivateParserGeneration({market:'georgia',owner,files,binding,
   storage:createPrivateParserGenerationStorage({market:'georgia',owner,storage:selectedStorage}),assertAuthority:async()=>true});
  return {reference:{generationId,manifestSha256:binding.generationManifestSha256,runtimeSha:preparationPlan.runtimeSha,owner,
   sourceRoot:source.sourceRoot,sourceReceiptSha256:source.collection.sha256,sourceObservedAt:source.sourceObservedAt,
   pricingAsOf:manifest.pricingAsOf,receiptSha256:saved.receiptSha256},paths:files,sourceRows:source.sourceCount,rows:0,
   manifest,receipt:saved.receipt,receiptSha256:saved.receiptSha256};
 }
 const bootstrapOwner={runId:'71',attempt:'1',revision:'a'.repeat(40)},bootstrapSourceOwner={runId:'31',attempt:'1',revision:'b'.repeat(40)};
 const initialSource=await seedSyntheticGeorgiaSource({identity:bootstrapSourceOwner,storage,at:new Date(sourceClock++).toISOString()});
 const prior=await archive({owner:bootstrapOwner,source:initialSource.source});
 preparationPlan.bootstrapSource={identity:bootstrapSourceOwner,collectionSha256:initialSource.source.collection.sha256,
  sourceObservedAt:initialSource.source.sourceObservedAt,sourceCount:0,providerReferences:initialSource.source.providerReferences};
 plan.bootstrapReference=bootstrap?prior.reference:null;
 await fs.mkdir(path.dirname(path.join(root,cycle.GEORGIA_CYCLE_PLAN)),{recursive:true});await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});
 await fs.writeFile(path.join(root,cycle.GEORGIA_CYCLE_PLAN),JSON.stringify(plan));
 await fs.writeFile(path.join(root,'.github/operations/catalog-next/georgia-preparation-plan.json'),JSON.stringify(preparationPlan));
 const servingPath='.github/operations/catalog-next/china-code-serving-plan.json';
 await fs.writeFile(path.join(root,servingPath),servingCodePlan===undefined?await fs.readFile(path.join(repo,servingPath)):JSON.stringify(servingCodePlan));
 await fs.writeFile(path.join(root,'reviewed.txt'),'synthetic reviewed controller\n');await git(root,'init','-q','--initial-branch=main');
 await git(root,'add','--all');await git(root,'commit','-qm','synthetic reviewed controller');const approved=await git(root,'rev-parse','HEAD');
 await fs.writeFile(path.join(root,cycle.GEORGIA_CYCLE_MARKER),JSON.stringify({version:1,operation:operation??cycle.GEORGIA_CYCLE_OPERATION,approvedSourceSha:approved}));
 if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'unexpected marker edit\n');
 await git(root,'add','--all');await git(root,'commit','-qm','synthetic marker');const revision=await git(root,'rev-parse','HEAD');
 await fs.writeFile(eventPath,JSON.stringify({before:approved,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
 const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
  GITHUB_RUN_ID:'77',GITHUB_SHA:revision,GITHUB_EVENT_NAME:retention?'schedule':'push',GITHUB_EVENT_PATH:eventPath,GITHUB_JOB:retention?'cleanup':'cycle',
  GITHUB_WORKFLOW_REF:retention?loaded.retention.GEORGIA_RETENTION_WORKFLOW:cycle.GEORGIA_CYCLE_WORKFLOW,
  RUNNER_TEMP:temporary,SSH_PRIVATE_KEY:'synthetic-key-never-print',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'synthetic-secret-never-print'};
 const references=[];
 const accept=async reference=>{
  const manager=await createParserMarketLeaseManager({market:'georgia',storage,owner:reference.owner});
  const intent=await manager.state.reserve({lease:manager.lease,previousAccepted:await state.read('accepted'),candidate:reference,nonce:'a'.repeat(32)});
  await manager.state.commit({lease:manager.lease,intent,verification:{verified:true,...pair(reference)}});await manager.close();
  const current=(await state.read('accepted')).value;pointer={current:pair(current.current),rollback:pair(current.rollback)};runtime=plan.runtimeSha;
 };
 for(let index=1;index<=generations;index++){
  const owner={runId:String(100+index),attempt:'1',revision:'a'.repeat(40)},identity={...owner,runId:String(200+index)},at=new Date(Date.now()-(generations-index+1)*49*3600000).toISOString();
  const saved=await seedSyntheticGeorgiaSource({identity,storage,at}),built=await archive({owner,source:saved.source});
  await accept(built.reference);references.push(built.reference);
 }
 const captured=new Map();
 const deps={createStorage:()=>storage,assertEnabled:async()=>{events.push({kind:'owner'});if(!enabled)throw Error('georgia_cycle_native_collection_disabled');},
  openHost:async input=>{assert.equal(input.market,'georgia');events.push({kind:'host_open'});return {failure:null,
   async close(){events.push({kind:'host_close'});},async upload(){assert.fail('fixture already staged');},
   async call(method,params){events.push({kind:'host',method});await hooks.host?.(method,params);
    if(method==='observe'){if(hooks.observe)return hooks.observe();assert.ok((params.runtimeShas??[params.runtimeSha]).includes(runtime));
     return {version:1,kind:'georgia-host-observation-v1',runtimeSha:runtime,pointer:structuredClone(pointer),pointerSha256:pointer?hash(JSON.stringify(pointer)):null};}
    if(method==='pins')return hooks.pins?hooks.pins():{version:1,kind:'georgia-reader-pins-v1',generations:[]};
    if(method==='retire'){const absent=retired.has(params.generation.generationId);retired.add(params.generation.generationId);return {generation:params.generation,removed:!absent,alreadyAbsent:absent};}
    if(method==='init'){staged=params;return {kind:'georgia-data-stage-ready-v1',generation:params.generation,ready:true};}
    if(method==='publish'){pointer={current:staged.generation,rollback:pointer?.current??null};return {generation:pointer.current};}
    if(method==='complete_bootstrap_source'){
     assert.equal(params.runtimeSha,plan.retainedRuntime);assert.deepEqual(params.generation,pointer.current);
     assert.equal(params.pointerSha256,hash(JSON.stringify(pointer)));
     return {version:1,kind:'georgia-bootstrap-source-completion-v1',generation:pointer.current,pointerSha256:params.pointerSha256,
      verified:true,added:false,alreadyPresent:true,bytes:100,sha256:'d'.repeat(64)};}
    if(method==='verify'||method==='verify_reference'){const generation=method==='verify'?staged.generation:params.generation;assert.deepEqual(pointer.current,generation);return {verified:true,...generation};}
    if(method==='rollback'){pointer={current:pointer.rollback,rollback:null};return {rolledBack:true};}
    assert.fail('unexpected host method '+method);
   }};},
  capture:async args=>{events.push({kind:'capture'});if(hooks.capture)return hooks.capture(args);
   const value=await seedSyntheticGeorgiaSource({identity:args.identity,storage:args.storage,createProviderStorage:args.createProviderStorage,
    assertAuthority:args.assertAuthority,at:new Date().toISOString()});captured.set(value.source.collection.sha256,value.source);return value;},
  request:async(url,options)=>{events.push({kind:'network',url});assert.equal(url,'https://www.cbr.ru/scripts/XML_daily.asp');
   assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');return new Response('<ValCurs/>');},
  createInputReader:()=>async()=>({bytes:Buffer.from('synthetic input'),etag:'"input"'}),
  prepare:async args=>{assert.equal(args.plan.runtimeSha,preparationPlan.runtimeSha);assert.notEqual(args.plan.runtimeSha,plan.runtimeSha);
   assert.equal(typeof args.requestPresentation,'function');
   assert.equal(args.storage.list,undefined);assert.equal(args.storage.remove,undefined);assert.equal(args.storage.readControls,undefined);
   await args.assertAuthority();await args.readObject({method:'HEAD',key:'markets/markets.json',maxBytes:1024});
   await args.requestFx('https://www.cbr.ru/scripts/XML_daily.asp',{method:'GET'});
   const saved=await archive({owner:args.owner,source:captured.get(args.sourceReference.collectionSha256),selectedStorage:args.storage});
   await hooks.prepare?.(args,saved);await args.onProgress({phase:'georgia_fixture_prepared',rows:0,sourceRows:0,private:'never-report-private'});
   return {...saved,prepared:true,published:false,sourceRequests:0,officialFxRequests:1,galleryRequests:0,historicalFxRequests:0,
    presentationPrepared:false,presentationStatus:'not_applicable_empty_source'};},
  readSourceInventory:loaded.inventory.georgiaSavedSourceInventory};
 events.length=0;
 return {...loaded,temporary,root,environment,plan,preparationPlan,prior,initialSource,storage,objects,events,deleted,retired,state,model,scope,references,deps,hooks,
  archive,seed:()=>accept(prior.reference),seedReference:accept,setEnabled:value=>{enabled=value;},setPrivacy:value=>{privacy=value;},setRuntime:value=>{runtime=value;},
  pointer:()=>structuredClone(pointer)};
}
