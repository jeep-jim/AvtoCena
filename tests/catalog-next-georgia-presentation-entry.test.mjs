import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {runGeorgiaPresentationPreparation,GEORGIA_PRESENTATION_PLAN,GEORGIA_PRESENTATION_MARKER,
  GEORGIA_PRESENTATION_OPERATION,GEORGIA_PRICE_COMPARISON_OPERATION,GEORGIA_PRESENTATION_WORKFLOW} from '../scripts/catalog-next/georgia-presentation-entry.mjs';
import {parserMarketStateModel} from '../scripts/catalog-next/parser-market-state.mjs';
import {historicalGeorgiaFxRequest} from '../scripts/catalog-next/georgia-presentation-fx.mjs';
const execute=promisify(execFile),model=parserMarketStateModel('georgia');
const hash=value=>createHash('sha256').update(value).digest('hex');
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
const url='https://autopapa.ge/en/usd/chevrolet/trailblazer/900410';
const offer={id:'e9d3c1484e17b816f8a8be2a',sourceId:'autopapa_georgia_open',sourceOfferId:'900410',operational:{sourceUrl:url}};
const fxReceipt={market:'georgia',rates:{USD:{currency:'USD',cbrRate:83.3782,nominal:1,effectiveRate:83.3782,rateDate:'2026-12-05',rateSource:'cbr_live'}}};
const currentFxBatch={receipt:fxReceipt,receiptSha256:hash(JSON.stringify(fxReceipt))};
async function fixture(t,{extra=false,operation=GEORGIA_PRESENTATION_OPERATION}={}){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'ga-presentation-entry-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const root=path.join(directory,'repo'),event=path.join(directory,'event.json');
  const plan=JSON.parse(await fs.readFile(new URL('../'+GEORGIA_PRESENTATION_PLAN,import.meta.url),'utf8'));
  await fs.mkdir(path.join(root,'.github/market-runs'),{recursive:true});await fs.mkdir(path.dirname(path.join(root,GEORGIA_PRESENTATION_PLAN)),{recursive:true});
  await fs.writeFile(path.join(root,GEORGIA_PRESENTATION_PLAN),JSON.stringify(plan));
  await git(root,'init','-q','--initial-branch=main');await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed');
  await git(root,'add','--all');await git(root,'commit','-qm','reviewed controller');const parent=await git(root,'rev-parse','HEAD');
  await fs.writeFile(path.join(root,GEORGIA_PRESENTATION_MARKER),JSON.stringify({version:1,operation,approvedSourceSha:parent}));
  if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'changed');
  await git(root,'add','--all');await git(root,'commit','-qm','native marker');const revision=await git(root,'rev-parse','HEAD');
  await fs.writeFile(event,JSON.stringify({before:parent,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
  const environment={GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
    GITHUB_EVENT_NAME:'push',GITHUB_SHA:revision,GITHUB_EVENT_PATH:event,GITHUB_RUN_ID:'77',GITHUB_JOB:'prepare',
    GITHUB_WORKFLOW_REF:GEORGIA_PRESENTATION_WORKFLOW,RUNNER_TEMP:directory};
  const owner={runId:'77',attempt:'1',revision};
  const accepted={version:1,kind:'georgia-accepted-v1',market:'georgia',revision:1,acceptedAt:'2026-12-06T15:00:00.000Z',
    publicationNonce:'a'.repeat(32),current:plan.parent,rollback:null};
  const calls=[],parentManifest={market:'georgia',generationId:plan.parent.generationId,sourceObservedAt:plan.parent.sourceObservedAt,
    pricingAsOf:plan.parent.pricingAsOf,rows:1,sourceRows:1};
  const deps={root,environment,plan,calls,owner,accepted,clock:()=> '2026-12-07T01:30:00.000Z',
    assertEnabled:async id=>{calls.push('guard');assert.equal(id,'autopapa_georgia_open');},
    createStorage:()=>{calls.push('storage');return {market:'georgia',assertPrivateBucket:async()=>({verified:true}),
      read:async key=>{calls.push('read:'+key);assert.equal(key,model.keys.accepted);return {found:true,etag:'"accepted"',data:model.bytes(accepted)};},
      write:async key=>{calls.push('write:'+key);}};},
    restore:async args=>{calls.push('restore');assert.equal(args.expectedReceiptSha256,plan.parent.receiptSha256);assert.equal(args.names.length,11);
      assert.equal(args.storage.list,undefined);assert.equal(args.storage.remove,undefined);
      return {paths:{},receipt:{binding:{sourceDescriptorSha256:'1'.repeat(64)}}};},
    readParent:async()=>({manifest:parentManifest,offers:[offer],currentFxBatch}),
    request:async value=>{calls.push('request:'+value);return new Response('synthetic');},
    capture:async args=>{
      calls.push('capture');await args.assertAuthority();
      await args.request(url,{method:'GET',redirect:'error',credentials:'omit'});
      await args.request(historicalGeorgiaFxRequest(currentFxBatch).requestUrl,{method:'GET',redirect:'error',credentials:'omit'});
      return {census:1,sourceRequests:1,historicalFxRequests:1,gallerySourceFile:{},historicalFx:{}};
    },
    build:async args=>{calls.push('build');assert.equal(args.expectedParentReference.generationId,plan.parent.generationId);
      return {manifest:{...parentManifest,generationId:args.generationId,presentationEnrichment:{parent:{generationId:plan.parent.generationId,manifestSha256:plan.parent.manifestSha256}}},
        manifestSha256:'2'.repeat(64),files:{}};
    },
    captureHistorical:async args=>{calls.push('captureHistorical');await args.assertAuthority();
      await args.request(historicalGeorgiaFxRequest(currentFxBatch).requestUrl,{method:'GET',redirect:'error',credentials:'omit'});
      return {sourceRequests:0,historicalFxRequests:1,historicalFx:{}};
    },
    buildComparison:async args=>{calls.push('buildComparison');assert.equal(args.galleryRecords,undefined);assert.equal(args.gallerySourceFile,undefined);
      return {manifest:{...parentManifest,generationId:args.generationId,presentationEnrichment:{scope:'price_comparison_only',
        parent:{generationId:plan.parent.generationId,manifestSha256:plan.parent.manifestSha256}}},manifestSha256:'2'.repeat(64),files:{}};
    },
    save:async args=>{calls.push('save');await args.assertAuthority();
      const receipt={published:false,liveCatalogWrites:0,deletions:0,owner,files:[],totalBytes:1,storedBytes:1};
      return {receipt,receiptSha256:hash(JSON.stringify(receipt))};
    }};
  return deps;
}
test('native preparation preserves the parent dates and pricing runtime and never gains publication or state-write authority',async t=>{
  const args=await fixture(t),report=await runGeorgiaPresentationPreparation(args);
  assert.equal(report.passed,true);assert.equal(report.reference.generationId,'gen_georgia_77_1');
  assert.equal(report.reference.pricingAsOf,args.plan.parent.pricingAsOf);assert.equal(report.reference.sourceObservedAt,args.plan.parent.sourceObservedAt);
  assert.equal(report.reference.runtimeSha,args.plan.parent.runtimeSha);assert.equal(report.reference.sourceReceiptSha256,args.plan.parent.sourceReceiptSha256);
  assert.equal(report.sourceRequests,1);assert.equal(report.historicalFxRequests,1);
  for(const field of ['pricingCalculations','marketStateWrites','hostRequests','deletions'])assert.equal(report[field],0);
  assert.equal(report.published,false);assert.equal(report.runtimeChanged,false);assert.equal(args.calls.some(value=>value.startsWith('write:')),false);
});
test('the explicit price-comparison operation has one historical read and no gallery transport or changes',async t=>{
  const args=await fixture(t,{operation:GEORGIA_PRICE_COMPARISON_OPERATION});
  args.capture=()=>assert.fail('price-only operation must never capture galleries');args.build=()=>assert.fail('full presentation builder must not run');
  const report=await runGeorgiaPresentationPreparation(args);
  assert.equal(report.passed,true);assert.equal(report.presentationScope,'price_comparison_only');
  assert.equal(report.sourceRequests,0);assert.equal(report.historicalFxRequests,1);assert.equal(report.pricingCalculations,0);
  assert.equal(report.reference.pricingAsOf,args.plan.parent.pricingAsOf);assert.equal(report.reference.sourceObservedAt,args.plan.parent.sourceObservedAt);
  assert.ok(args.calls.includes('buildComparison'));assert.equal(args.calls.filter(value=>value.startsWith('request:')).length,1);
  assert.equal(report.published,false);assert.equal(report.hostRequests,0);assert.equal(report.marketStateWrites,0);
});
test('price-only marker cannot acquire even an otherwise valid saved supplier URL or forge a gallery file result',async t=>{
  for(const kind of ['supplier','count','gallery-file'])await t.test(kind,async t=>{
    const args=await fixture(t,{operation:GEORGIA_PRICE_COMPARISON_OPERATION});
    if(kind==='supplier')args.captureHistorical=async({request})=>request(url,{method:'GET',redirect:'error',credentials:'omit'});
    else if(kind==='count'){const capture=args.captureHistorical;args.captureHistorical=async input=>({...await capture(input),sourceRequests:1});}
    else{const build=args.buildComparison;args.buildComparison=async input=>{const result=await build(input);result.files['GALLERY_SOURCE.ndjson']='/fake';return result;};}
    const report=await runGeorgiaPresentationPreparation(args);assert.equal(report.passed,false);assert.equal(report.sourceRequests,0);
    assert.equal(args.calls.includes('save'),false);
    if(kind==='supplier')assert.equal(args.calls.some(value=>value.startsWith('request:')),false);
  });
});
test('an unreviewed third presentation operation fails before capabilities',async t=>{
  const args=await fixture(t,{operation:'prepare-georgia-anything'});
  await assert.rejects(runGeorgiaPresentationPreparation(args),/readonly_invocation_marker_contract/);assert.equal(args.calls.length,0);
});
test('foreign native context and marker-plus-code changes fail before obtaining capabilities',async t=>{
  const args=await fixture(t);
  for(const patch of [{GITHUB_JOB:'publish'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_RUN_ATTEMPT:'2'},
    {GITHUB_REPOSITORY_ID:'1'},{GITHUB_WORKFLOW_REF:GEORGIA_PRESENTATION_WORKFLOW.replace('@refs/heads/main','@refs/heads/other')}])
    await assert.rejects(runGeorgiaPresentationPreparation({...args,environment:{...args.environment,...patch}}),/(?:readonly_invocation|georgia_presentation_native)_/);
  assert.equal(args.calls.length,0);
  const extra=await fixture(t,{extra:true});await assert.rejects(runGeorgiaPresentationPreparation(extra),/marker_only_diff/);assert.equal(extra.calls.length,0);
});
test('changed accepted generation and disabled owner both stop before source restoration or requests',async t=>{
  for(const mode of ['changed','disabled'])await t.test(mode,async t=>{
    const args=await fixture(t);if(mode==='changed')args.accepted.current={...args.plan.parent,manifestSha256:'3'.repeat(64)};
    else args.assertEnabled=async()=>false;
    const report=await runGeorgiaPresentationPreparation(args);assert.equal(report.passed,false);
    assert.equal(args.calls.includes('restore'),false);assert.equal(report.sourceRequests,0);assert.equal(report.storageWriteCalls,0);
  });
});
test('source requests are limited to verified saved URLs and one exact historical publication',async t=>{
  for(const [name,target,options] of [['foreign','https://example.test/stock',{}],['other-listing',url.replace('900410','900411'),{}],
    ['live-fx','https://www.cbr.ru/scripts/XML_daily.asp',{}],['credentials',url,{headers:{cookie:'private'}}]])await t.test(name,async t=>{
    const args=await fixture(t);args.capture=async({request})=>request(target,{method:'GET',redirect:'error',credentials:'omit',...options});
    const report=await runGeorgiaPresentationPreparation(args);assert.equal(report.passed,false);
    assert.equal(args.calls.some(value=>value.startsWith('request:')),false);assert.equal(args.calls.includes('save'),false);
  });
});
test('immutable writes cannot reach the parent, market state, or any other namespace',async t=>{
  for(const key of [model.keys.accepted,model.generationRoot('gen_georgia_47642613918_1')+'complete.json',
    'catalog/market-rebuild/v1/green/accepted.json'])await t.test(key,async t=>{
    const args=await fixture(t);args.restore=async({storage})=>{await storage.putBinary(key,Buffer.from('{}'),'application/json',{ifNoneMatch:'*'});};
    const report=await runGeorgiaPresentationPreparation(args);assert.equal(report.passed,false);assert.equal(report.storageWriteCalls,0);
    assert.equal(args.calls.some(value=>value.startsWith('write:')),false);
  });
});
test('a changed saved price date or missing census cannot be presented as a complete derivative',async t=>{
  for(const mode of ['price','census'])await t.test(mode,async t=>{
    const args=await fixture(t);
    if(mode==='price'){const build=args.build;args.build=async input=>{const result=await build(input);result.manifest.pricingAsOf='2026-12-07T00:00:00.000Z';return result;};}
    else{const capture=args.capture;args.capture=async input=>({...await capture(input),census:0});}
    const report=await runGeorgiaPresentationPreparation(args);assert.equal(report.passed,false);assert.equal(args.calls.includes('save'),false);
  });
});
