import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {georgiaEntryFixture,hash,git,pair} from './helpers/georgia-entry-fixture.mjs';
import {savePrivateParserGeneration} from '../scripts/catalog-next/parser-market-private-generation.mjs';
import {createPrivateParserGenerationStorage} from '../scripts/catalog-next/parser-market-private-storage.mjs';
import {parserMarketRefreshDecision} from '../scripts/catalog-next/parser-market-cadence.mjs';
import {GEORGIA_PRESENTATION_INSTALL_OPERATION,GEORGIA_PRESENTATION_INSTALL_PLAN,
 validateGeorgiaPresentationInstallPlan} from '../scripts/catalog-next/georgia-presentation-install.mjs';

const never=()=>assert.fail('saved presentation install has no provider, FX, preparation or pricing capability');
const run=(f,overrides={})=>f.cycle.runGeorgiaNativeCycle({root:f.root,environment:f.environment,...f.deps,
 capture:never,prepare:never,request:never,createInputReader:never,...overrides});
async function reviewedMarker(f,replacement){
 await fs.writeFile(path.join(f.root,GEORGIA_PRESENTATION_INSTALL_PLAN),JSON.stringify(replacement));
 await git(f.root,'add','--all');await git(f.root,'commit','-qm','reviewed exact saved replacement');
 const approved=await git(f.root,'rev-parse','HEAD');
 await fs.writeFile(path.join(f.root,f.cycle.GEORGIA_CYCLE_MARKER),JSON.stringify({version:1,
  operation:GEORGIA_PRESENTATION_INSTALL_OPERATION,approvedSourceSha:approved}));
 await git(f.root,'add','--all');await git(f.root,'commit','-qm','saved replacement marker');
 f.environment.GITHUB_SHA=await git(f.root,'rev-parse','HEAD');
 await fs.writeFile(f.environment.GITHUB_EVENT_PATH,JSON.stringify({before:approved,after:f.environment.GITHUB_SHA,
  ref:'refs/heads/main',created:false,deleted:false,forced:false}));
}
async function fixture(t,{parent=true}={}){
 const f=await georgiaEntryFixture(t,{ageHours:1});await f.seed();
 const previous=(await f.state.read('accepted')).value.current,owner={runId:'88',attempt:'1',revision:'f'.repeat(40)};
 const generationId='gen_georgia_88_1',directory=await fs.mkdtemp(path.join(f.temporary,'presentation-')),files={};
 const manifest={...structuredClone(f.prior.manifest),generationId,presentationEnrichment:{version:1,
  kind:'georgia-saved-presentation-derivative-v1',parent:parent?pair(previous):{...pair(previous),manifestSha256:'e'.repeat(64)}}};
 for(const [name,filename]of Object.entries(f.prior.paths)){
  files[name]=path.join(directory,name);await fs.copyFile(filename,files[name]);
 }
 await fs.writeFile(files['GENERATION.json'],JSON.stringify(manifest));
 const binding={...f.prior.receipt.binding,generationId,generationManifestSha256:hash(await fs.readFile(files['GENERATION.json']))};
 const saved=await savePrivateParserGeneration({market:'georgia',owner,files,binding,
  storage:createPrivateParserGenerationStorage({market:'georgia',owner,storage:f.storage})});
 const candidate={...previous,owner,generationId,manifestSha256:binding.generationManifestSha256,receiptSha256:saved.receiptSha256};
 const replacement={version:1,kind:'georgia-saved-presentation-install-v1',market:'georgia',
  servingRuntimeSha:f.plan.runtimeSha,previous,candidate};
 await reviewedMarker(f,replacement);f.events.length=0;
 return {...f,replacement,manifest};
}
function noRefresh(report){
 assert.equal(report.sourceRequests+report.officialFxRequests+report.pricingInputReads+report.preparedGenerations,0);
 assert.equal(report.runtimeChanged,false);assert.equal(report.leaseReleased,true);
}

test('a reviewed saved replacement publishes before due, preserves source cadence, and repeated invocation only verifies',async t=>{
 const f=await fixture(t),before=await f.state.read('accepted');
 const due=parserMarketRefreshDecision({market:'georgia',accepted:before.value,intent:(await f.state.read('intent')).value});
 assert.equal(due.due,false);
 const result=await run(f);assert.equal(result.completed,true,result.errorCode);assert.equal(result.status,'accepted');
 assert.equal(result.published,true);assert.equal(result.restoredGenerations,1);noRefresh(result);
 const accepted=await f.state.read('accepted');assert.deepEqual(accepted.value.current,f.replacement.candidate);
 assert.deepEqual(accepted.value.rollback,f.replacement.previous);
 assert.equal(parserMarketRefreshDecision({market:'georgia',accepted:accepted.value,intent:(await f.state.read('intent')).value}).dueAt,due.dueAt);
 const start=f.events.length,repeat=await run(f);assert.equal(repeat.status,'already_accepted',repeat.errorCode);
 assert.equal(repeat.restoredGenerations,0);noRefresh(repeat);
 assert.deepEqual(f.events.slice(start).filter(row=>row.kind==='host').map(row=>row.method),['observe','verify_reference']);
 assert.deepEqual(await f.state.read('accepted'),accepted);
});

test('ordinary hourly schedule ignores the replacement marker and retains the real 48 hour due gate',async t=>{
 const f=await fixture(t),before=await f.state.read('accepted');
 const result=await run(f,{environment:{...f.environment,GITHUB_EVENT_NAME:'schedule'}});
 assert.equal(result.status,'not_due',result.errorCode);assert.equal(result.restoredGenerations,0);noRefresh(result);
 assert.deepEqual(await f.state.read('accepted'),before);assert.equal(result.hostSessions,0);
});

test('interrupted staging resumes only the exact saved candidate with zero re-preparation',async t=>{
 const f=await fixture(t);let fail=true;
 f.hooks.host=method=>{if(method==='init'&&fail)throw Error('parser_host_fixture_stage_failed');};
 const failed=await run(f);assert.equal(failed.completed,false);noRefresh(failed);
 assert.equal((await f.state.read('intent')).value.status,'prepared');fail=false;
 const resumed=await run(f);assert.equal(resumed.status,'accepted',resumed.errorCode);assert.equal(resumed.restoredGenerations,1);noRefresh(resumed);
 assert.deepEqual((await f.state.read('accepted')).value.current,f.replacement.candidate);
});

test('unknown publish reply reconciles the already visible exact candidate without a second upload or publish',async t=>{
 const f=await fixture(t);let fail=true;
 const openHost=async args=>{const actual=await f.deps.openHost(args);return {...actual,call:async(method,...rest)=>{
  const result=await actual.call(method,...rest);
  if(method==='publish'&&fail){fail=false;throw Error('parser_host_fixture_reply_lost');}return result;
 }};};
 const first=await run(f,{openHost});assert.equal(first.completed,false);assert.equal(first.published,false);noRefresh(first);
 assert.deepEqual(f.pointer().current,pair(f.replacement.candidate));
 const start=f.events.length,resumed=await run(f);assert.equal(resumed.status,'accepted',resumed.errorCode);noRefresh(resumed);
 assert.equal(resumed.restoredGenerations,0);
 assert.deepEqual(f.events.slice(start).filter(row=>row.kind==='host').map(row=>row.method),['observe','observe','verify_reference']);
});

test('wrong accepted predecessor or wrong derivative parent fails closed before any host mutation',async t=>{
 for(const mode of ['accepted','manifest'])await t.test(mode,async t=>{
  const f=await fixture(t,{parent:mode!=='manifest'});
  if(mode==='accepted')await reviewedMarker(f,{...f.replacement,previous:{...f.replacement.previous,manifestSha256:'d'.repeat(64)}});
  const before=await f.state.read('accepted'),result=await run(f);
  assert.equal(result.completed,false);assert.equal(result.published,false);noRefresh(result);
  assert.deepEqual(await f.state.read('accepted'),before);
  assert.equal(f.events.some(row=>row.kind==='host'&&['init','publish','rollback'].includes(row.method)),false);
  assert.match(result.errorCode,mode==='accepted'?/saved_replacement_predecessor/:/presentation_install_saved_parent/);
 });
});

test('source, pricing, runtime and owner reference changes cannot arm a saved presentation install',async t=>{
 const f=await fixture(t),base=f.replacement;
 for(const key of ['sourceObservedAt','pricingAsOf','runtimeSha','sourceRoot','sourceReceiptSha256']){
  const candidate={...base.candidate,[key]:['sourceObservedAt','pricingAsOf'].includes(key)?'2026-01-01T00:00:00.000Z'
   :key==='sourceRoot'?'catalog/market-rebuild/v1/georgia/runs/99/1/source/':key==='runtimeSha'?'d'.repeat(40):'d'.repeat(64)};
  assert.throws(()=>validateGeorgiaPresentationInstallPlan({...base,candidate},{plan:f.plan,preparationPlan:f.preparationPlan}),/reference/);
 }
 assert.throws(()=>validateGeorgiaPresentationInstallPlan({...base,candidate:{...base.candidate,owner:base.previous.owner}},
  {plan:f.plan,preparationPlan:f.preparationPlan}),/generation_owner/);
 assert.throws(()=>validateGeorgiaPresentationInstallPlan({...base,candidate:null},{plan:f.plan,preparationPlan:f.preparationPlan}),/unarmed/);
});

test('controller plan mutation after observe prevents reserve and installation of a restored candidate',async t=>{
 const f=await fixture(t),before=await f.state.read('accepted');let changed=false;
 f.hooks.host=async method=>{if(method==='observe'&&!changed){changed=true;
  await fs.appendFile(path.join(f.root,GEORGIA_PRESENTATION_INSTALL_PLAN),'\n');}};
 const result=await run(f);assert.equal(result.completed,false);noRefresh(result);
 assert.equal(result.errorCode,'georgia_cycle_native_git_unverified');assert.deepEqual(await f.state.read('accepted'),before);
 assert.equal(f.events.some(row=>row.kind==='host'&&['init','publish'].includes(row.method)),false);
});
