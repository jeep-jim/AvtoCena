import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {GEORGIA_CYCLE_MARKER,GEORGIA_CYCLE_OPERATION,GEORGIA_CYCLE_WORKFLOW,GEORGIA_CYCLE_REPORT,
 verifyGeorgiaCycleInvocation} from '../scripts/catalog-next/georgia-cycle-entry.mjs';
import {GEORGIA_FIELD_INSTALL_PLAN,GEORGIA_FIELD_INSTALL_OPERATION,GEORGIA_FIELD_INSTALL_PREVIOUS} from '../scripts/catalog-next/georgia-field-install.mjs';
import {GEORGIA_FILTER_EXACT_SOURCE_PROOF} from '../scripts/catalog-next/georgia-filter-code-scope.mjs';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF,japanSharedLinksBindingReady} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {JAPAN_NATIONAL_RUNTIME as CATALOG_RECOVERY_RUNTIME,
 japanNationalReleaseBindingReady as catalogRecoveryReleaseBindingReady} from '../scripts/catalog-next/catalog-recovery-scope.mjs';
import {GEORGIA_FIELD_LIVE_CITY,GEORGIA_FIELD_LIVE_LIMITS,GEORGIA_FIELD_LIVE_REPORT,readGeorgiaFieldLiveBinding,checkedGeorgiaFieldLiveCycle,
 georgiaFieldLiveRequestAllowed,georgiaFieldLiveCatalogUrlMatches,checkedGeorgiaFieldLiveSearch,
 checkedGeorgiaFieldLiveCard,georgiaFieldLiveCatalogSettled,createGeorgiaFieldLiveReader,loadGeorgiaFieldLiveChromium,runGeorgiaFieldLive} from '../scripts/catalog-next/georgia-field-live.mjs';

const execute=promisify(execFile),CITY=GEORGIA_FIELD_LIVE_CITY,ORIGIN='https://avtocena.com';
const hash=value=>createHash('sha256').update(value).digest('hex'),clone=structuredClone;
const target={generationId:'gen_georgia_987654321_1',manifestSha256:'b'.repeat(64),
 sourceObservedAt:GEORGIA_FIELD_INSTALL_PREVIOUS.sourceObservedAt,pricingAsOf:GEORGIA_FIELD_INSTALL_PREVIOUS.pricingAsOf};
const query=extra=>'/api/catalog/georgia?'+new URLSearchParams({city:CITY,preparedCut:target.generationId,page:'1',pageSize:'24',...extra});
const catalog=extra=>'/cars/georgia?'+new URLSearchParams({city:CITY,preparedCut:target.generationId,...extra});
function row(sourceOfferId,mileageKm=20000,bodyType='sedan'){
 return {id:hash('autopapa_georgia_open:'+sourceOfferId).slice(0,24),sourceOfferId,market:'georgia',offerType:'fixed',year:2020,
  mileageKm,bodyType,transmission:'automatic',drive:'fwd',preparedGeorgiaSelection:{version:1,generationId:target.generationId,city:CITY},
  preparedGeorgiaCityPrices:{version:1,generationId:target.generationId,values:{[CITY]:null}}};
}
function result({items=[row('900410')],total=items.length,facets=['sedan'],countOnly=false}={}){
 return {ok:true,generationId:target.generationId,preparedGeorgia:{...target},page:1,pageSize:24,total,
  items:countOnly?[]:items,facets:{bodyTypes:facets,transmissions:total?['automatic']:[],drives:total?['fwd']:[]}};
}
function card(offer){
 const known=typeof offer.mileageKm==='number'&&Number.isFinite(offer.mileageKm)&&offer.mileageKm>=0;
 const text=known?new Intl.NumberFormat('ru-RU').format(offer.mileageKm)+' км':'—';
 return {href:'/cars/offer/'+offer.id+'/test?'+new URLSearchParams({market:'georgia',city:CITY,preparedCut:target.generationId}),
  bodyType:offer.bodyType??null,mileageText:text,mileageAria:known?'Пробег: '+text:'Пробег не указан',mileageTitle:known?'Пробег':'Пробег не указан'};
}
function replacement(servingRuntimeSha=GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha){
 const previous=clone(GEORGIA_FIELD_INSTALL_PREVIOUS),candidate={...previous,...target,receiptSha256:'c'.repeat(64),
  owner:{runId:'987654321',attempt:'1',revision:'a'.repeat(40)}};
 return {version:1,kind:'georgia-saved-field-install-v1',market:'georgia',previous,candidate,servingRuntimeSha};
}
const git=async(root,...args)=>(await execute('git',['-c','user.name=Offline test','-c','user.email=offline@example.invalid',...args],{cwd:root})).stdout.trim();
async function fixture(t,{operation=GEORGIA_FIELD_INSTALL_OPERATION,extra=false,omitPlan=false,
 servingRuntimeSha=GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha}={}){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-field-live-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const root=path.join(directory,'repo'),eventPath=path.join(directory,'event.json'),plan=replacement(servingRuntimeSha);
 await fs.mkdir(path.join(root,'.github/operations/catalog-next'),{recursive:true});
 await fs.mkdir(path.dirname(path.join(root,GEORGIA_CYCLE_MARKER)),{recursive:true});
 for(const name of ['georgia-cycle-plan.json','georgia-preparation-plan.json','china-code-serving-plan.json']){
  const bytes=await fs.readFile(new URL('../.github/operations/catalog-next/'+name,import.meta.url));
  await fs.writeFile(path.join(root,'.github/operations/catalog-next',name),bytes);
 }
 if(!omitPlan)await fs.writeFile(path.join(root,GEORGIA_FIELD_INSTALL_PLAN),JSON.stringify(plan)+'\n');
 await fs.writeFile(path.join(root,'reviewed.txt'),'reviewed\n');
 await git(root,'init','-q','--initial-branch=main');await git(root,'add','--all');await git(root,'commit','-qm','reviewed');
 const approved=await git(root,'rev-parse','HEAD');
 await fs.writeFile(path.join(root,GEORGIA_CYCLE_MARKER),JSON.stringify({version:1,operation,approvedSourceSha:approved})+'\n');
 if(extra)await fs.appendFile(path.join(root,'reviewed.txt'),'unreviewed');
 await git(root,'add','--all');await git(root,'commit','-qm','marker');const revision=await git(root,'rev-parse','HEAD');
 await fs.writeFile(eventPath,JSON.stringify({before:approved,after:revision,ref:'refs/heads/main',created:false,deleted:false,forced:false}));
 const environment={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'jeep-jim/AvtoCena',GITHUB_REPOSITORY_ID:'1289722938',
  GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push',GITHUB_SHA:revision,GITHUB_EVENT_PATH:eventPath,
  GITHUB_RUN_ID:'77002',GITHUB_JOB:'cycle',GITHUB_WORKFLOW_REF:GEORGIA_CYCLE_WORKFLOW,RUNNER_TEMP:directory};
 const invocation=extra?null:verifyGeorgiaCycleInvocation({root,environment}),owner={runId:'77002',attempt:'1',revision};
 const report={version:1,kind:'georgia-native-cycle-report-v1',market:'georgia',invocation,owner,completed:true,published:true,
  leaseReleased:true,status:'accepted',runtimeChanged:false,preparedGenerations:0,sourceRequests:0,officialFxRequests:0,galleryRequests:0,
  historicalFxRequests:0,...target,servingRuntimeSha:plan.servingRuntimeSha,finishedAt:'2026-12-07T08:00:00.000Z'};
 const saveReport=async value=>{
  const bytes=Buffer.from(JSON.stringify(value)+'\n');await fs.writeFile(path.join(root,GEORGIA_CYCLE_REPORT),bytes);
  await fs.writeFile(path.join(root,GEORGIA_CYCLE_REPORT+'.sha256'),hash(bytes)+'  '+GEORGIA_CYCLE_REPORT+'\n');
 };
 return {root,environment,invocation,owner,replacement:plan,report,saveReport};
}

test('eligibility checks the real marker-only native invocation and strict plan before any cycle report exists',async t=>{
 const f=await fixture(t),binding=await readGeorgiaFieldLiveBinding({...f,requireAccepted:false});
 assert.equal(binding.eligible,true);assert.equal(binding.action,'install-fields');assert.equal(binding.expectedRows,14526);
 assert.deepEqual(binding.target,target);assert.equal(binding.cycleReportSha256,undefined);assert.ok(Object.isFrozen(binding.target));
 await assert.rejects(fs.stat(path.join(f.root,GEORGIA_CYCLE_REPORT)),{code:'ENOENT'});
 await f.saveReport(f.report);const accepted=await readGeorgiaFieldLiveBinding(f);
 assert.equal(accepted.runtimeSha,GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha);assert.match(accepted.cycleReportSha256,/^[a-f0-9]{64}$/);
 assert.equal(accepted.owner.runId,'77002');
});

test('the exact reviewed Japan successor binds its real field plan and both accepted outcomes without replacing C7 history',async t=>{
 const successor=JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF;
 assert.equal(japanSharedLinksBindingReady(),true);
 assert.equal(successor.retainedRuntime,GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha);
 const f=await fixture(t,{servingRuntimeSha:successor.runtimeSha});
 const eligible=await readGeorgiaFieldLiveBinding({...f,requireAccepted:false});
 assert.equal(eligible.eligible,true);assert.equal(eligible.runtimeSha,successor.runtimeSha);
 assert.equal(eligible.expectedRows,14526);assert.deepEqual(eligible.target,target);
 assert.equal(eligible.installPlanSha256,hash(await fs.readFile(path.join(f.root,GEORGIA_FIELD_INSTALL_PLAN))));
 for(const outcome of [{status:'accepted',published:true},{status:'already_accepted',published:false}]){
  const report={...f.report,...outcome};await f.saveReport(report);
  const binding=await readGeorgiaFieldLiveBinding(f);
  assert.equal(binding.runtimeSha,successor.runtimeSha);assert.deepEqual(binding.target,target);
  assert.deepEqual(binding.invocation,f.invocation);assert.deepEqual(binding.owner,f.owner);
  assert.equal(binding.cycleReportSha256,hash(await fs.readFile(path.join(f.root,GEORGIA_CYCLE_REPORT))));
 }
});

test('the exact current catalog recovery runtime is accepted by the native field cycle and live binding',async t=>{
 assert.equal(catalogRecoveryReleaseBindingReady(),true);
 assert.equal(CATALOG_RECOVERY_RUNTIME,'6721b3804bb3d0d5d5668678f90fc0f8b518bab3');
 const f=await fixture(t,{servingRuntimeSha:CATALOG_RECOVERY_RUNTIME});
 const eligible=await readGeorgiaFieldLiveBinding({...f,requireAccepted:false});
 assert.equal(eligible.runtimeSha,CATALOG_RECOVERY_RUNTIME);assert.equal(eligible.expectedRows,14526);
 await f.saveReport(f.report);const accepted=await readGeorgiaFieldLiveBinding(f);
 assert.equal(accepted.runtimeSha,CATALOG_RECOVERY_RUNTIME);assert.deepEqual(accepted.target,target);
});

test('a C7 plan cannot borrow a Japan cycle and a Japan plan cannot borrow C7 or an unknown cycle before any public read',async t=>{
 const c7=GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha,japan=JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha;
 for(const [planned,reported] of [[c7,japan],[japan,c7],[japan,'f'.repeat(40)]]){
  const f=await fixture(t,{servingRuntimeSha:planned});await f.saveReport({...f.report,servingRuntimeSha:reported});
  let reads=0;await assert.rejects(runGeorgiaFieldLive({...f,fetcher:async()=>{reads++;throw Error('must_not_dispatch');}}),
   /georgia_field_live_cycle_report/);
  assert.equal(reads,0);await assert.rejects(fs.stat(path.join(f.root,GEORGIA_FIELD_LIVE_REPORT)),{code:'ENOENT'});
 }
});

test('controlled health responses must match the one runtime selected by the C7 or Japan field plan',async t=>{
 // Controlled local responses end before catalog/browser work. This proves the
 // actual health guard, without claiming a live site or Chromium observation.
 const c7=GEORGIA_FILTER_EXACT_SOURCE_PROOF.runtimeSha,japan=JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF.runtimeSha;
 for(const [planned,healthRuntime] of [[c7,c7],[japan,japan],[c7,japan],[japan,c7]]){
  const f=await fixture(t,{servingRuntimeSha:planned});await f.saveReport(f.report);const reads=[];
  const report=await runGeorgiaFieldLive({...f,fetcher:async(url,options)=>{
   reads.push(url.pathname);assert.equal(url.origin,ORIGIN);assert.equal(options.method,'GET');
   assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
   if(reads.length===1)return response({ok:true,releaseSha:healthRuntime,
    calculationVersion:'4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'});
   throw Error('controlled_stop_before_catalog');
  }});
  assert.equal(report.runtimeSha,planned);assert.equal(report.passed,false);assert.equal(report.acceptedCycleBound,true);
  if(planned===healthRuntime){
   assert.deepEqual(reads,['/api/health','/api/catalog/georgia']);assert.equal(report.failure.phase,'cold_count');
   assert.equal(report.failure.errorCode,'georgia_field_live_operation_failed');
   assert.deepEqual(report.checks.map(check=>check.name),['health_before']);
  }else{
   assert.deepEqual(reads,['/api/health']);assert.equal(report.failure.phase,'health_before');
   assert.equal(report.failure.errorCode,'georgia_field_live_health');assert.deepEqual(report.checks,[]);
  }
  assert.equal(report.power160Changed,false);assert.equal(report.productionMutations,0);
  assert.equal(report.directSupplierRequests,0);assert.equal(report.officialFxRequests,0);assert.equal(report.privateStorageRequests,0);
 }
});

test('an ordinary cycle is ineligible without reading a nonexistent field plan or report',async t=>{
 const f=await fixture(t,{operation:GEORGIA_CYCLE_OPERATION,omitPlan:true});
 assert.deepEqual(await readGeorgiaFieldLiveBinding({...f,requireAccepted:false}),{eligible:false,action:'cycle'});
 await assert.rejects(readGeorgiaFieldLiveBinding(f),/georgia_field_live_invocation/);
});

test('marker-plus-source and replayed or foreign native identities stop before public requests',async t=>{
 const mixed=await fixture(t,{extra:true});
 await assert.rejects(readGeorgiaFieldLiveBinding({...mixed,requireAccepted:false}));
 const f=await fixture(t);await f.saveReport(f.report);
 for(const patch of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/other'},{GITHUB_REPOSITORY_ID:'1'},
  {GITHUB_WORKFLOW_REF:'foreign'},{GITHUB_JOB:'other'},{GITHUB_SHA:'f'.repeat(40)}]){
  let calls=0;await assert.rejects(runGeorgiaFieldLive({...f,environment:{...f.environment,...patch},fetcher:async()=>{calls++;}}));
  assert.equal(calls,0);
 }
});

test('only this completed accepted cycle, exact candidate and retained C7 runtime bind the observer',async t=>{
 const f=await fixture(t);assert.equal(checkedGeorgiaFieldLiveCycle(f.report,f),f.report);
 const already={...f.report,status:'already_accepted',published:false};assert.equal(checkedGeorgiaFieldLiveCycle(already,f),already);
 const mutations={
  oldRun:x=>{x.owner.runId='77001';},oldInvocation:x=>{x.invocation.sourceSha='f'.repeat(40);},
  notComplete:x=>{x.completed=false;},pending:x=>{x.status='accepted_needs_reconciliation';},
  unpublished:x=>{x.published=false;},lease:x=>{x.leaseReleased=false;},rollback:x=>{x.rolledBack=true;},
  reconciliation:x=>{x.reconciliationRequired=true;},hostOpen:x=>{x.hostSessionClosed=false;},
  runtime:x=>{x.servingRuntimeSha='f'.repeat(40);},runtimeChanged:x=>{x.runtimeChanged=true;},
  prepared:x=>{x.preparedGenerations=1;},generation:x=>{x.generationId='gen_georgia_1_1';},
  manifest:x=>{x.manifestSha256='f'.repeat(64);},observed:x=>{x.sourceObservedAt='2026-12-07T08:00:00.000Z';},
  pricing:x=>{x.pricingAsOf='2026-12-07T08:00:00.000Z';},time:x=>{x.finishedAt='yesterday';},
 };
 for(const key of ['sourceRequests','officialFxRequests','galleryRequests','historicalFxRequests'])mutations[key]=x=>{x[key]=1;};
 for(const [name,change] of Object.entries(mutations))await t.test(name,()=>{const altered=clone(f.report);change(altered);
  assert.throws(()=>checkedGeorgiaFieldLiveCycle(altered,f),/georgia_field_live_cycle_report/);});
});

test('accepted report bytes require their exact sidecar and regular immutable local files',async t=>{
 const f=await fixture(t);await f.saveReport(f.report);
 await fs.writeFile(path.join(f.root,GEORGIA_CYCLE_REPORT+'.sha256'),'f'.repeat(64)+'  '+GEORGIA_CYCLE_REPORT+'\n');
 await assert.rejects(readGeorgiaFieldLiveBinding(f),/sidecar/);
 await f.saveReport(f.report);const filename=path.join(f.root,GEORGIA_CYCLE_REPORT),other=path.join(f.root,'other.json');
 await fs.rename(filename,other);await fs.symlink(other,filename);await assert.rejects(readGeorgiaFieldLiveBinding(f),/file/);
 await fs.unlink(filename);await fs.link(other,filename);await assert.rejects(readGeorgiaFieldLiveBinding(f),/file/);
});

test('a failed public read emits only a typed bounded report and cannot turn acceptance into a live-observer pass',async t=>{
 const f=await fixture(t);await f.saveReport(f.report);let calls=0;
 const report=await runGeorgiaFieldLive({...f,fetcher:async()=>{calls++;throw Error('PRIVATE-CANARY-URL-AND-CREDENTIAL');}});
 assert.equal(calls,1);assert.equal(report.passed,false);assert.equal(report.acceptedCycleBound,true);
 assert.equal(report.failure.errorCode,'georgia_field_live_operation_failed');assert.equal(report.failure.phase,'health_before');
 assert.equal(report.productionMutations,0);assert.equal(report.directSupplierRequests,0);assert.equal(report.privateStorageRequests,0);
 const bytes=await fs.readFile(path.join(f.root,GEORGIA_FIELD_LIVE_REPORT));
 assert.equal(bytes.includes(Buffer.from('PRIVATE-CANARY')),false);assert.ok(bytes.length<=32768);
 assert.equal((await fs.readFile(path.join(f.root,GEORGIA_FIELD_LIVE_REPORT+'.sha256'))).toString(),hash(bytes)+'  '+GEORGIA_FIELD_LIVE_REPORT+'\n');
});

test('the request fence permits only exact Georgia reads, same cut/city and bounded Next assets',()=>{
 for(const value of ['/api/health',query(),query({bodyType:'sedan',includeFacets:'1',countOnly:'1'}),
  query({sort:'mileage',mileageFrom:'1',mileageTo:'20000'}),query({page:'2'}),query({transmission:'automatic'}),query({drive:'fwd'})]){
  assert.equal(georgiaFieldLiveRequestAllowed(value,{target}),true,value);
  assert.equal(georgiaFieldLiveRequestAllowed(value,{target,method:'HEAD'}),true,value);
 }
 for(const value of [catalog(),catalog({bodyType:'sedan',_rsc:'a1_2'})])
  assert.equal(georgiaFieldLiveRequestAllowed(value,{target,browser:true,resourceType:'document'}),true,value);
 for(const value of ['/_next/static/chunks/app/(public)/cars/%5Bcountry%5D/page-a.js','/_next/static/css/a.css?dpl=dpl_123','/_next/static/media/font.woff2'])
  assert.equal(georgiaFieldLiveRequestAllowed(value,{target,browser:true,resourceType:'script'}),true,value);
 const denied=[
  'https://www.autopapa.ge/en/search',ORIGIN+'.evil.invalid/api/health','http://avtocena.com/api/health',
  'https://user:secret@avtocena.com/api/health','/api/health?refresh=1','/api/health#secret',
  '/api/catalog','/api/catalog/green','/api/catalog/georgia?market=china','/api/admin/anything',
  query({preparedCut:'gen_georgia_1_1'}),query({city:'Новокузнецк'}),query({powerTo:'160'}),
  query({page:'3'}),query({pageSize:'49'}),query({mileageFrom:'-1'}),query({sort:'totalRub'}),
  query({bodyType:'sedan|suv'}),query({bodyType:'crossover'}),query({countOnly:'true'}),query({transmission:'AT'}),query({drive:'4x4'}),
  query()+'&city='+encodeURIComponent(CITY),query()+'&preparedCut='+target.generationId,
  '/_next/image?url=https://supplier.invalid/photo','/other','/cars/offer/'+'a'.repeat(24),
  '/_next/static/%2e%2e%2fapi/admin','/_next/static/a.js?token=secret','/cars/georgia?city='+encodeURIComponent(CITY),
 ];
 for(const value of denied)for(const browser of [false,true])assert.equal(georgiaFieldLiveRequestAllowed(value,{target,browser,resourceType:'script'}),false,value);
 for(const method of ['POST','PUT','PATCH','DELETE','OPTIONS','CONNECT'])assert.equal(georgiaFieldLiveRequestAllowed(query(),{target,method}),false,method);
 assert.equal(georgiaFieldLiveRequestAllowed(query(),{target,browser:true,resourceType:'image'}),false);
 assert.equal(georgiaFieldLiveRequestAllowed('/api/health',{target,browser:true}),false);
});

test('body commit and Back require exact canonical catalog URL without changing city, cut or another filter',()=>{
 assert.equal(georgiaFieldLiveCatalogUrlMatches(catalog(),target),true);
 assert.equal(georgiaFieldLiveCatalogUrlMatches(catalog({page:'1'}),target),true);
 assert.equal(georgiaFieldLiveCatalogUrlMatches(catalog({bodyType:'sedan'}),target,{bodyType:'sedan'}),true);
 for(const value of [catalog({bodyType:'sedan'}),catalog({city:'Москва'}),catalog({preparedCut:'gen_georgia_1_1'}),
  catalog({page:'2'}),catalog({sort:'mileage'}),catalog({mileageTo:'20000'}),catalog({market:'georgia'}),catalog()+'&city='+encodeURIComponent(CITY)])
  assert.equal(georgiaFieldLiveCatalogUrlMatches(value,target),false,value);
});

test('count-only explicitly permits zero payload rows without treating a positive full count as an empty catalog',()=>{
 const count=result({total:14526,countOnly:true,facets:['sedan','suv']});
 assert.equal(checkedGeorgiaFieldLiveSearch(count,target,{countOnly:true,facets:true,expectedTotal:14526}),count);
 assert.throws(()=>checkedGeorgiaFieldLiveSearch(count,target,{expectedTotal:14526}),/search|count/);
 assert.throws(()=>checkedGeorgiaFieldLiveSearch(result({items:[],total:0}),target,{expectedTotal:14526}),/count/);
 const empty=result({items:[],total:0,facets:[]});
 assert.equal(checkedGeorgiaFieldLiveSearch(empty,target,{countOnly:true,bodyType:'sedan',facets:true}),empty);
});

test('API generation, exact dates, per-page completeness and body facets are independently checked',()=>{
 const good=result();assert.equal(checkedGeorgiaFieldLiveSearch(good,target,{bodyType:'sedan',facets:true}),good);
 const changes=[x=>{x.preparedGeorgia.manifestSha256='f'.repeat(64);},x=>{x.preparedGeorgia.pricingAsOf='2026-12-07T08:00:00.000Z';},
  x=>{x.total=2;},x=>{x.page=2;},x=>{x.pageSize=48;},x=>{x.partial=true;},x=>{x.countIncomplete=true;},
  x=>{x.items[0].bodyType='suv';},x=>{x.facets.bodyTypes=['suv'];},x=>{x.facets.bodyTypes=['sedan','sedan'];},
  x=>{x.items[0].preparedGeorgiaSelection.city='Москва';},x=>{x.items[0].sourceOfferId='999';}];
 for(const change of changes){const bad=clone(good);change(bad);
  assert.throws(()=>checkedGeorgiaFieldLiveSearch(bad,target,{bodyType:'sedan',facets:true}));}
});

test('mileage ranges reject missing and zero filter values; ascending and descending ordering include true zero and keep unknown last',()=>{
 const rows=[row('900410',0),row('900411',20),row('900412',20000),row('900413',null)];
 const asc=result({items:rows});assert.equal(checkedGeorgiaFieldLiveSearch(asc,target,{sort:'mileage'}),asc);
 const desc=result({items:[rows[2],rows[1],rows[0],rows[3]]});
 assert.equal(checkedGeorgiaFieldLiveSearch(desc,target,{sort:'mileageDesc'}),desc);
 for(const items of [[rows[1],rows[0]],[rows[3],rows[1]]])assert.throws(()=>checkedGeorgiaFieldLiveSearch(result({items}),target,{sort:'mileage'}),/sort/);
 const inRange=result({items:[rows[2]]});assert.equal(checkedGeorgiaFieldLiveSearch(inRange,target,{mileageFrom:20000,mileageTo:20000}),inRange);
 for(const items of [[rows[0]],[rows[1]],[rows[3]]])assert.throws(()=>checkedGeorgiaFieldLiveSearch(result({items}),target,{mileageFrom:20000,mileageTo:20000}),/mileage/);
 const ties=[row('900420',100),row('900421',100)].sort((a,b)=>a.id.localeCompare(b.id));
 assert.doesNotThrow(()=>checkedGeorgiaFieldLiveSearch(result({items:ties}),target,{sort:'mileage'}));
 assert.throws(()=>checkedGeorgiaFieldLiveSearch(result({items:ties.toReversed()}),target,{sort:'mileage'}),/sort/);
});

test('gearbox and drive are checked only against canonical known facets and every returned matching item',()=>{
 const good=result();assert.doesNotThrow(()=>checkedGeorgiaFieldLiveSearch(good,target,{transmission:'automatic',drive:'fwd',facets:true}));
 for(const change of [x=>{x.items[0].transmission='manual';},x=>{x.items[0].drive=undefined;},
  x=>{x.facets.transmissions=['automatic','manual'];},x=>{x.facets.drives=['4x4'];}]){
  const bad=clone(good);change(bad);assert.throws(()=>checkedGeorgiaFieldLiveSearch(bad,target,{transmission:'automatic',drive:'fwd',facets:true}),/facets/);
 }
 const unknown=result();unknown.facets.transmissions=[];unknown.facets.drives=[];
 assert.doesNotThrow(()=>checkedGeorgiaFieldLiveSearch(unknown,target,{facets:true}));
});

test('actual card mileage text, accessible label and title bind to its own offer href; zero is never an unknown dash',()=>{
 for(const mileage of [0,20,20000,144000,null,undefined]){
  const offer=row('900410',mileage);if(mileage===undefined)delete offer.mileageKm;
  assert.equal(checkedGeorgiaFieldLiveCard(card(offer),offer,target).mileageKnown,typeof mileage==='number');
 }
 const offer=row('900410',20800),good=card(offer);
 assert.doesNotThrow(()=>checkedGeorgiaFieldLiveCard({...good,mileageText:'20 800 км',mileageAria:'Пробег: 20\u00a0800 км'},offer,target,{bodyType:'sedan'}));
 for(const change of [x=>{x.href=card(row('900411')).href;},x=>{x.href=x.href.replace(target.generationId,'gen_georgia_1_1');},
  x=>{x.mileageText='—';},x=>{x.mileageAria='Пробег: 20 км';},x=>{x.mileageTitle='Пробег не указан';},x=>{x.bodyType='suv';}]){
  const bad=clone(good);change(bad);assert.throws(()=>checkedGeorgiaFieldLiveCard(bad,offer,target,{bodyType:'sedan'}));
 }
 const zero=row('900410',0);assert.throws(()=>checkedGeorgiaFieldLiveCard({...card(zero),mileageText:'—'},zero,target),/card_mileage/);
 // The unfiltered attribute can contain the existing independent pickup
 // classification. Its explicit body-filter case still requires equality.
 assert.equal(checkedGeorgiaFieldLiveCard({...good,bodyType:'pickup'},offer,target).bodyChecked,false);
 assert.throws(()=>checkedGeorgiaFieldLiveCard({...good,bodyType:'pickup'},offer,target,{bodyType:'sedan'}),/card_body/);
});

test('the actual browser settlement predicate waits through cold zero and stale old cards rather than recording an immediate failure',()=>{
 // Explicit offline DOM witnesses for the predicate only, not a browser or
 // production acceptance claim. Native Chromium exercises the real component.
 const oldDocument=globalThis.document,items=[row('900410')],args={...target,total:1,ids:items.map(x=>x.id),bodyType:'sedan'};
 const observed={count:'0',busy:'false',body:'sedan',manifest:target.manifestSha256,id:items[0].id};
 const main={getAttribute:()=>observed.manifest,querySelector:()=>({getAttribute:()=>observed.count}),
  querySelectorAll:()=>[{querySelector:()=>({getAttribute:()=>'/cars/offer/'+observed.id+'/car'})}]};
 const form={getAttribute:()=>observed.busy,querySelector:()=>({value:observed.body})};
 globalThis.document={querySelector:selector=>selector.startsWith('main')?main:form};
 try{
  assert.equal(georgiaFieldLiveCatalogSettled(args),false);observed.count='1';assert.equal(georgiaFieldLiveCatalogSettled(args),true);
  for(const [key,value] of [['busy','true'],['body',''],['manifest','f'.repeat(64)],['id',row('900411').id],['count',null]]){
   const old=observed[key];observed[key]=value;assert.equal(georgiaFieldLiveCatalogSettled(args),false,key);observed[key]=old;
  }
 }finally{if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;}
});

function response(value,{status=200,headers={},raw}={}){
 return new Response(raw??JSON.stringify(value),{status,headers:{'content-type':'application/json',
  'x-avtocena-georgia-generation':target.generationId,'x-avtocena-georgia-manifest':target.manifestSha256,...headers}});
}
test('transport dispatches only guarded no-credential GETs and hashes the complete bounded response',async()=>{
 const events=[],bytes=JSON.stringify(result()),reader=createGeorgiaFieldLiveReader({target,assertAuthority:async()=>events.push('guard'),
  fetcher:async(url,options)=>{events.push('fetch');assert.equal(url.origin,ORIGIN);
   assert.deepEqual({method:options.method,cache:options.cache,credentials:options.credentials,redirect:options.redirect},
    {method:'GET',cache:'no-store',credentials:'omit',redirect:'error'});assert.ok(options.signal instanceof AbortSignal);
   return response(null,{raw:bytes});}});
 const observed=await reader.json(query());assert.deepEqual(events,['guard','fetch']);assert.equal(observed.sha256,hash(bytes));
 assert.equal(observed.bytes,Buffer.byteLength(bytes));assert.deepEqual(reader.counts,{siteRequests:1,apiRequests:1,apiResponseBytes:Buffer.byteLength(bytes)});
 await assert.rejects(reader.json('https://supplier.invalid/list'),/request_scope/);assert.deepEqual(events,['guard','fetch']);
});

test('a stopped authority, HTTP failure, wrong media type and cross-generation response fail closed',async()=>{
 let calls=0;const stopped=createGeorgiaFieldLiveReader({target,assertAuthority:async()=>{throw Error('stopped');},
  fetcher:async()=>{calls++;return response(result());}});
 await assert.rejects(stopped.json(query()),/stopped/);assert.equal(calls,0);
 for(const options of [{status:503},{headers:{'content-type':'text/html'}},
  {headers:{'x-avtocena-georgia-generation':'gen_georgia_1_1'}},{headers:{'x-avtocena-georgia-manifest':'f'.repeat(64)}},{raw:'malformed'}]){
  const reader=createGeorgiaFieldLiveReader({target,fetcher:async()=>response(result(),options)});
  await assert.rejects(reader.json(query()),/georgia_field_live_(http|generation_headers|json)/);
 }
});

test('response, aggregate bytes, request count and elapsed limits are enforced independently',async()=>{
 const oversized=createGeorgiaFieldLiveReader({target,fetcher:async()=>response(null,{raw:' '.repeat(GEORGIA_FIELD_LIVE_LIMITS.responseBytes+1)})});
 await assert.rejects(oversized.json(query()),/response_size/);
 const payload=JSON.stringify({padding:' '.repeat(GEORGIA_FIELD_LIVE_LIMITS.responseBytes-32)});
 const aggregate=createGeorgiaFieldLiveReader({target,fetcher:async()=>response(null,{raw:payload})});
 for(let i=0;i<8;i++)await aggregate.json(query());
 await assert.rejects(aggregate.json(query()),/response_size/);
 let calls=0;const bounded=createGeorgiaFieldLiveReader({target,fetcher:async()=>{calls++;return response({ok:true});}});
 for(let i=0;i<GEORGIA_FIELD_LIVE_LIMITS.apiRequests;i++)await bounded.json('/api/health');
 await assert.rejects(bounded.json('/api/health'),/budget/);assert.equal(calls,GEORGIA_FIELD_LIVE_LIMITS.apiRequests);
 let now=0;const timed=createGeorgiaFieldLiveReader({target,started:0,clock:()=>now,fetcher:async()=>{throw Error('must not dispatch');}});
 now=GEORGIA_FIELD_LIVE_LIMITS.elapsedMs;await assert.rejects(timed.json('/api/health'),/budget/);
});

test('the native temporary Playwright module supports both named and default export shapes without assuming a repo dependency',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-field-live-loader-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 for(const [name,source] of [['named','export const chromium={launch:()=>null};'],['default','export default {chromium:{launch:()=>null}};']]){
  const filename=path.join(directory,name+'.mjs');await fs.writeFile(filename,source);
  const chromium=await loadGeorgiaFieldLiveChromium({PLAYWRIGHT_MODULE:pathToFileURL(filename).href});
  assert.equal(typeof chromium.launch,'function');
 }
 const filename=path.join(directory,'invalid.mjs');await fs.writeFile(filename,'export default {};');
 await assert.rejects(loadGeorgiaFieldLiveChromium({PLAYWRIGHT_MODULE:pathToFileURL(filename).href}),/georgia_field_live_browser/);
});
