import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {GEORGIA_GALLERY_REPAIR_PREPARATION_PLAN as PLAN,GEORGIA_GALLERY_REPAIR_PREPARATION_MARKER as MARKER,
  GEORGIA_GALLERY_REPAIR_PREPARATION_OPERATION as OPERATION,GEORGIA_GALLERY_REPAIR_PREPARATION_WORKFLOW as WORKFLOW,
  GEORGIA_GALLERY_REPAIR_PREPARATION_PARENT_FILES as PARENT_FILES,GEORGIA_GALLERY_REPAIR_PREPARATION_FILES as FILES,
  validateGeorgiaGalleryRepairPreparationPlan,readGeorgiaGalleryRepairPreparationPlan,verifyGeorgiaGalleryRepairPreparationInvocation,
  readGeorgiaGalleryRepairPreparationParent,runGeorgiaGalleryRepairPreparation}
  from '../scripts/catalog-next/georgia-gallery-repair-preparation-entry.mjs';
import {GEORGIA_GALLERY_REPAIR_PARENT as PARENT} from '../scripts/catalog-next/georgia-gallery-repair-preparation-entry.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {parserMarketScope} from '../scripts/catalog-next/parser-market-scope.mjs';

const execute=promisify(execFile),model=parserMarketStateModel('georgia'),scope=parserMarketScope('georgia');
const hash=value=>createHash('sha256').update(value).digest('hex'),json=value=>Buffer.from(JSON.stringify(value)),digest=value=>hash(json(value));
const CANARY='PRIVATE_GALLERY_PREPARATION_CANARY';
const git=async(root,...args)=>(await execute('/usr/bin/git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
const templatePlan=JSON.parse(await fs.readFile(new URL('../'+PLAN,import.meta.url),'utf8'));
const planValue=()=>structuredClone(templatePlan);
const FIELD_PARENT=JSON.parse(await fs.readFile(new URL('../.github/operations/catalog-next/georgia-gallery-preparation-plan.json',import.meta.url),'utf8')).parent;

// Native marker transitions and canonical accepted-state reads are real here.
// The parent reader, format selection, derivative builder and saver below are
// controlled capability fixtures. Their 14,600 counts describe the required
// contract only: these tests do not claim a real 14,600-row source or replay.
// Actual photo bytes, SQLite preservation and durable saves have separate tests.
async function fixture(t,{extra=false,operation=OPERATION,changePlan}={}){
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'ga-gallery-preparation-entry-'));
  t.after(()=>fs.rm(temporary,{recursive:true,force:true}));
  const root=path.join(temporary,'repo'),eventPath=path.join(temporary,'event.json'),plan=planValue();changePlan?.(plan);
  await fs.mkdir(path.dirname(path.join(root,PLAN)),{recursive:true});await fs.mkdir(path.dirname(path.join(root,MARKER)),{recursive:true});
  await fs.writeFile(path.join(root,PLAN),json(plan));await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed source');
  await git(root,'init','-q','--initial-branch=main');await git(root,'add','--all');await git(root,'commit','-qm','reviewed gallery preparation');
  const approved=await git(root,'rev-parse','HEAD');
  await fs.writeFile(path.join(root,MARKER),json({version:1,operation,approvedSourceSha:approved}));
  if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'changed');
  await git(root,'add','--all');await git(root,'commit','-qm','gallery preparation marker');const revision=await git(root,'rev-parse','HEAD');
  await fs.writeFile(eventPath,json({before:approved,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const environment={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
    GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push',GITHUB_SHA:revision,GITHUB_EVENT_PATH:eventPath,
    GITHUB_RUN_ID:'77002',GITHUB_JOB:'prepare',GITHUB_WORKFLOW_REF:WORKFLOW,RUNNER_TEMP:temporary};
  const owner={runId:'77002',attempt:'1',revision},ownRoot=scope.generationRoot(owner),calls=[],written=new Map(),progress=[];
  const accepted={version:1,kind:'georgia-accepted-v1',market:'georgia',revision:1,acceptedAt:'2026-12-08T01:00:00.000Z',
    publicationNonce:'7b09'.repeat(8),current:structuredClone(PARENT),rollback:null};
  const source={market:'georgia',sourceCount:14600,sourceRoot:PARENT.sourceRoot,
    sourceCollectionSha:PARENT.sourceReceiptSha256,sourceObservedAt:PARENT.sourceObservedAt};
  const fieldEnrichment={version:1,kind:'georgia-saved-field-derivative-v1',policy:'fill_missing_preserve_existing_v1',
    evidence:{name:'FIELD_ENRICHMENT.json',bytes:2,sha256:'d'.repeat(64)}};
  const presentationEnrichment={version:1,kind:'offline-retained-presentation-fixture',historicalFxRetained:true};
  const oldEvidence={name:'GALLERY_ENRICHMENT.json',bytes:26224751,sha256:'54622d771aa006e25f96596522b639c31166e7eee96e162a3d2ecf342fe8b1fa'};
  const photoSource=structuredClone(plan.selectionPlan.files.photoSource);
  const parentManifest={sourceRows:14600,rows:14600,source,fieldEnrichment,presentationEnrichment,
    galleryEnrichment:{parent:FIELD_PARENT,fieldGenerationId:FIELD_PARENT.generationId},
    files:{fieldEnrichment:fieldEnrichment.evidence,galleryEnrichment:oldEvidence,photoGallerySource:photoSource}};
  let lastGeneration;
  const args={root,environment,plan,owner,ownRoot,calls,written,progress,accepted,source,parentManifest,
    clock:()=> '2026-12-08T04:00:00.000Z',onProgress:async value=>progress.push(value),
    assertEnabled:async sourceId=>{assert.equal(sourceId,'autopapa_georgia_open');calls.push('enabled');return true;},
    createStorage:()=>{calls.push('storage');return {market:'georgia',
      assertPrivateBucket:async()=>{calls.push('privacy');return {verified:true};},
      read:async key=>{calls.push('read:'+key);return key===model.keys.accepted?{found:true,etag:'"accepted"',data:model.bytes(accepted)}
        :{found:true,etag:'"immutable"',data:written.get(key)??Buffer.from('controlled stored routing fixture')};},
      write:async(key,bytes,condition)=>{calls.push('write:'+key);assert.deepEqual(condition,{ifNoneMatch:'*'});
        assert.equal(written.has(key),false);written.set(key,Buffer.from(bytes));},
      remove:async()=>assert.fail('no storage deletion capability'),list:async()=>assert.fail('no storage discovery capability'),
    };},
    restore:async input=>{calls.push('restore');assert.deepEqual(input.owner,PARENT.owner);assert.equal(input.expectedReceiptSha256,PARENT.receiptSha256);
      assert.deepEqual(input.names,PARENT_FILES);assert.equal(input.storage.list,undefined);assert.equal(input.storage.remove,undefined);
      await input.storage.getBinary(input.storage.root+'/complete.json');
      return {paths:{},receipt:{binding:{sourceDescriptorSha256:digest(source)}}};},
    readParent:async input=>{calls.push('read-parent');assert.deepEqual(input.reference,PARENT);return {manifest:parentManifest,source};},
    build:async input=>{calls.push('build');assert.deepEqual(input.expectedParentReference,PARENT);assert.equal(input.generationId,'gen_georgia_77002_1');
      assert.deepEqual(input.selectionPlan,plan.selectionPlan);assert.equal(input.selectionPlanSha256,plan.selectionPlanSha256);
      await input.assertAuthority();
      const evidence={name:'GALLERY_ENRICHMENT.json',bytes:2,sha256:'e'.repeat(64)};
      const enrichment={version:2,kind:'georgia-saved-gallery-repair-v2',parent:structuredClone(PARENT),evidence,photoSource,
        fieldParent:structuredClone(FIELD_PARENT),parentGalleryEvidenceSha256:oldEvidence.sha256,selectionPlanSha256:plan.selectionPlanSha256,
        fieldGenerationId:FIELD_PARENT.generationId,fieldEvidence:structuredClone(fieldEnrichment.evidence),
        inheritedFieldSha256:digest(fieldEnrichment),inheritedPresentationSha256:digest(presentationEnrichment),
        allNonImageFieldsPreserved:true,pricingInputsPreserved:true,sourceAndPricingDatesPreserved:true};
      lastGeneration={manifest:{generationId:input.generationId,rows:14600,sourceRows:14600,sourceObservedAt:PARENT.sourceObservedAt,
        pricingAsOf:PARENT.pricingAsOf,pricingRuntimeSha:PARENT.runtimeSha,source:structuredClone(source),
        fieldEnrichment:structuredClone(fieldEnrichment),presentationEnrichment:structuredClone(presentationEnrichment),galleryEnrichment:enrichment,
        files:{galleryEnrichment:evidence,photoGallerySource:photoSource}},manifestSha256:'1'.repeat(64),
        files:Object.fromEntries(FILES.map(name=>[name,path.join(input.outputDirectory,name)])),
        galleryEvidence:{coverage:{attemptedRows:4,changedRows:1,retainedRows:14599}}};
      return lastGeneration;},
    resultProof:value=>{assert.equal(value,lastGeneration);return {version:2,kind:'georgia-gallery-repair-generation-proof-v2',selectionPlanSha256:plan.selectionPlanSha256,
      generationId:value.manifest.generationId,directory:path.dirname(value.files['GENERATION.json']),
      manifestSha256:value.manifestSha256,galleryEvidenceSha256:value.manifest.files.galleryEnrichment.sha256,
      parent:structuredClone(PARENT),resultSha256:digest(value)};},
    save:async input=>{calls.push('save');assert.deepEqual(input.owner,owner);assert.deepEqual(Object.keys(input.files).sort(),[...FILES].sort());
      assert.equal(input.binding.runtimeSha,PARENT.runtimeSha);assert.equal(input.binding.sourceDescriptorSha256,digest(source));
      await input.assertAuthority();
      await input.storage.putBinary(ownRoot+'/files/GENERATION.json/0-'+'1'.repeat(64),Buffer.from('{}'),'application/octet-stream',{ifNoneMatch:'*'});
      const receipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner,root:ownRoot,binding:input.binding,
        published:false,liveCatalogWrites:0,deletions:0,files:FILES.map(name=>({name,parts:[{}]})),totalBytes:16,storedBytes:16};
      await input.storage.putBinary(ownRoot+'/complete.json',json(receipt),'application/json',{ifNoneMatch:'*'});
      return {receipt,receiptSha256:digest(receipt)};},
  };
  return args;
}

test('a reviewed repair marker restores only the accepted 16-file archive and creates only its own unpublished successor',async t=>{
 const args=await fixture(t),before=model.bytes(args.accepted),report=await runGeorgiaGalleryRepairPreparation(args);
 assert.equal(report.passed,true,JSON.stringify({error:report.errorCode,phase:report.phase}));
 assert.equal(report.completed,true);assert.equal(report.status,'prepared');assert.equal(report.reference.generationId,'gen_georgia_77002_1');
 assert.equal(report.selectionPlanSha256,templatePlan.selectionPlanSha256);assert.equal(report.privateFiles,16);
 assert.deepEqual(model.bytes(args.accepted),before);assert.equal(args.written.size,2);
 assert.ok([...args.written.keys()].every(key=>key.startsWith(args.ownRoot+'/')));
 for(const key of ['sourceObservedAt','pricingAsOf','runtimeSha','sourceReceiptSha256','sourceRoot'])assert.equal(report.reference[key],PARENT[key]);
 for(const key of ['sourceRequests','historicalFxRequests','officialFxRequests','pricingCalculations','marketStateWrites','hostRequests','otherMarketWrites','encyclopediaWrites','deletions'])assert.equal(report[key],0,key);
 for(const key of ['published','activated','runtimeChanged','power160Changed'])assert.equal(report[key],false,key);
 assert.deepEqual((await fs.readdir(args.environment.RUNNER_TEMP)).sort(),['event.json','repo']);
});

test('the exact accepted parent and immutable 79-candidate semantic selection are required before any storage',async t=>{
 for(const change of [p=>{p.version=1;},p=>{p.parent.manifestSha256='9'.repeat(64);},p=>{p.parent.owner.revision='9'.repeat(40);},
   p=>{p.selectionPlan.candidates.reverse();},p=>{p.selectionPlan.candidates.pop();},p=>{p.selectionPlanSha256='9'.repeat(64);},
   p=>{p.selectionPlan.candidates[0].gallerySha256='9'.repeat(64);},p=>{p.extra=true;}]){
  const args=await fixture(t,{changePlan:change});
  await assert.rejects(runGeorgiaGalleryRepairPreparation(args),/(georgia_|parser_)/);assert.equal(args.calls.length,0);
 }
 const plan=await readGeorgiaGalleryRepairPreparationPlan();assert.deepEqual(plan,templatePlan);
});

test('foreign invocations and marker-plus-code commits cannot obtain credentials or storage',async t=>{
 const args=await fixture(t);
 for(const patch of [{GITHUB_JOB:'publish'},{GITHUB_RUN_ID:'0'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},
   {GITHUB_REPOSITORY_ID:'1'},{GITHUB_REF:'refs/heads/other'},{GITHUB_WORKFLOW_REF:WORKFLOW.replace('@refs/heads/main','@refs/heads/other')}])
  await assert.rejects(runGeorgiaGalleryRepairPreparation({...args,environment:{...args.environment,...patch}}),/(readonly_invocation|georgia_)/);
 assert.equal(args.calls.length,0);
 const extra=await fixture(t,{extra:true});await assert.rejects(runGeorgiaGalleryRepairPreparation(extra),/marker_only_diff/);assert.equal(extra.calls.length,0);
});

test('a stale accepted pointer, disabled source or nonprivate bucket prevents any restore and write',async t=>{
 for(const mode of ['stale','disabled','privacy']){
  const args=await fixture(t);
  if(mode==='stale')args.accepted.current.manifestSha256='0'.repeat(64);
  if(mode==='disabled')args.assertEnabled=async()=>false;
  if(mode==='privacy'){const make=args.createStorage;args.createStorage=options=>({...make(options),assertPrivateBucket:async()=>({verified:false})});}
  const report=await runGeorgiaGalleryRepairPreparation(args);assert.equal(report.passed,false);
  assert.equal(args.calls.includes('restore'),false);assert.equal(args.written.size,0);
 }
});

test('restore capability cannot read a historical capture, another generation, state or another market',async t=>{
 for(const key of ['catalog/market-rebuild/v1/georgia/runs/77009/1/generation/complete.json',model.keys.accepted,
    'catalog/market-rebuild/v1/green/accepted.json']){
  const args=await fixture(t);args.restore=async input=>input.storage.getBinary(key);
  const report=await runGeorgiaGalleryRepairPreparation(args);assert.equal(report.passed,false);assert.equal(args.written.size,0);
  assert.equal(args.calls.includes('build'),false);
 }
});

test('a caught stale-state failure stays latched and cannot be revived by restoring the old pointer',async t=>{
 const args=await fixture(t);args.build=async input=>{
  const original=structuredClone(args.accepted.current);args.accepted.current.manifestSha256='0'.repeat(64);
  await assert.rejects(input.assertAuthority(),/accepted_changed/);args.accepted.current=original;await input.assertAuthority();
 };
 const report=await runGeorgiaGalleryRepairPreparation(args);assert.match(report.errorCode,/accepted_changed$/);
 assert.equal(args.calls.includes('save'),false);assert.equal(args.written.size,0);
});

test('each create-only write independently rechecks accepted state even if the saver omits its guard',async t=>{
 const args=await fixture(t);args.save=async input=>{
  args.accepted.current.manifestSha256='0'.repeat(64);
  await input.storage.putBinary(args.ownRoot+'/complete.json',Buffer.from('{}'),'application/json',{ifNoneMatch:'*'});
 };
 const report=await runGeorgiaGalleryRepairPreparation(args);assert.equal(report.passed,false);assert.equal(args.written.size,0);
});

test('wrong proof selection, modified inherited fields and changed photo-source pins stop before saving',async t=>{
 for(const mode of ['proof','fields','photo-source','field-root']){
  const args=await fixture(t),build=args.build,proof=args.resultProof;
  if(mode==='proof')args.resultProof=value=>({...proof(value),selectionPlanSha256:'0'.repeat(64)});
  else args.build=async input=>{const result=await build(input);
   if(mode==='fields')result.manifest.fieldEnrichment.policy='overwrite';
   if(mode==='photo-source')result.manifest.galleryEnrichment.photoSource={...result.manifest.galleryEnrichment.photoSource,sha256:'0'.repeat(64)};
   if(mode==='field-root')result.manifest.galleryEnrichment.fieldParent=structuredClone(PARENT);
   return result;};
  const report=await runGeorgiaGalleryRepairPreparation(args);assert.equal(report.passed,false);assert.equal(args.calls.includes('save'),false);assert.equal(args.written.size,0);
 }
});

test('plan symlinks and hardlinks are rejected before following file contents',async t=>{
 for(const kind of ['symlink','hardlink']){
  const args=await fixture(t),filename=path.join(args.root,PLAN),other=path.join(args.environment.RUNNER_TEMP,'other-plan.json');
  await fs.rename(filename,other);if(kind==='symlink')await fs.symlink(other,filename);else await fs.link(other,filename);
  await assert.rejects(readGeorgiaGalleryRepairPreparationPlan(args.root),/plan_file/);assert.equal(args.calls.length,0);
 }
});
