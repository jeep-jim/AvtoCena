import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {GREEN_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/green-local-code-scope.mjs';
import {UAE_LOCAL_CODE_SCOPE,UAE_LOCAL_TIMING_POLICY,UAE_LOCAL_RETAINED_RUNTIME,UAE_LOCAL_RETAINED_SERVING_PLAN,
  UAE_LOCAL_EXACT_SOURCE_PROOF,UAE_LOCAL_CODE_PATHS,uaeLocalBindingReady,isUaeLocalProfile,
  checkedUaeLocalTarget,checkedUaeServerTimingObservation,verifyUaeLocalPricingBytes} from '../scripts/catalog-next/uae-local-code-scope.mjs';
import {checkedCatalogCodeScope} from '../scripts/catalog-next/photo-code-scope.mjs';
import {uaeLocalLiveAcceptancePassed,uaeLocalFixtureProofPassed,readUaeLocalFixtures,UAE_FIXTURE_SCREENSHOTS} from '../scripts/catalog-next/uae-local-code-browser.mjs';
import {checkedUaeLiveSearch,uaeLiveDetailPathMatches,selectUaeLivePricedDetail} from '../scripts/catalog-next/uae-local-live.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const target={generationId:'gen_uae_123_1',manifestSha256:'a'.repeat(64)};
const binding={runtimeSha:'b'.repeat(40),nonce:'c'.repeat(32),generationManifestSha256:'d'.repeat(64),oracleSha256:'e'.repeat(64),uaeTarget:target};
const plan=()=>({...UAE_LOCAL_RETAINED_SERVING_PLAN,...UAE_LOCAL_EXACT_SOURCE_PROOF,codeScope:UAE_LOCAL_CODE_SCOPE,
  runtimeFiles:[...UAE_LOCAL_CODE_PATHS],acceptancePolicy:UAE_LOCAL_TIMING_POLICY});
function report(){return {version:1,kind:'uae-local-browser-v1',codeScope:UAE_LOCAL_CODE_SCOPE,release:binding.runtimeSha,
  nonce:binding.nonce,generationManifestSha256:binding.generationManifestSha256,oracleSha256:binding.oracleSha256,uaeTarget:target,
  timingPolicy:UAE_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:true,passed:true,
  catalogPassed:true,filterPassed:true,paginationPassed:true,sameCityDetailPassed:true,
  identityPassed:true,readOnlyBrowserFence:true,generationPinnedPassed:true,productionMutations:0,directSupplierApiRequests:0,
  unexpectedRequests:0,apiRequests:6,siteRequests:50,elapsedMs:1500,checkedAt:'2026-12-05T02:00:00.000Z'};}

test('UAE scope binds its exact source and predecessor; another runtime or market policy fails closed',()=>{
  assert.equal(uaeLocalBindingReady(),true);
  assert.equal(isUaeLocalProfile(plan()),true);
  const active=GREEN_LOCAL_RETAINED_SERVING_PLAN;
  assert.equal(isUaeLocalProfile(active),true);assert.equal(active.runtimeSha,UAE_LOCAL_EXACT_SOURCE_PROOF.runtimeSha);
  for(const change of [{acceptancePolicy:'korea-functional-observed-timing-v1'},{countAcceptance:'japan-source-count-v1'},
    {runtimeSha:'0'.repeat(40)},{retainedRuntime:'f'.repeat(40)},{runtimeFiles:[]},{runtimeFiles:[...UAE_LOCAL_CODE_PATHS,'apps/web/lib/data.ts']}]){
    assert.equal(isUaeLocalProfile({...plan(),...change}),false);
    assert.throws(()=>checkedCatalogCodeScope({...plan(),...change}));
  }
  assert.equal(UAE_LOCAL_RETAINED_RUNTIME,'a2305966a5144be2aa3410a3826520bc63b785d4');
});

test('UAE target and canonical detail path cannot refer to a different market, card or directory',()=>{
  assert.deepEqual(checkedUaeLocalTarget({manifestSha256:target.manifestSha256,generationId:target.generationId}),target);
  for(const value of [{...target,generationId:'gen_korea_123_1'},{...target,generationId:'../gen_uae_123_1'},
    {...target,manifestSha256:'0'},{...target,root:'/tmp/other'},null])assert.throws(()=>checkedUaeLocalTarget(value));
  const id='a'.repeat(24);
  for(const pathname of ['/cars/offer/'+id,'/cars/offer/'+id+'/toyota-camry-2010'])assert(uaeLiveDetailPathMatches(pathname,id));
  for(const pathname of ['/cars/offer/'+id+'/../other','/cars/offer/'+id+'0','/cars/offer/'+id+'//other',
    '/cars/offer/'+id+'/bad%2fpath','/cars/offer/'+id+'/slug/other'])assert.equal(uaeLiveDetailPathMatches(pathname,id),false);
});

test('UAE pricing projection admits only the guard, market identity, manual inputs and explicit all-years admission',()=>{
  const original="import {koreaLocalOfferGuard} from './korea-local-reader';\nconst preparedMarketOfferGuard = (offer: object) => chinaLocalOfferGuard(offer) || koreaLocalOfferGuard(offer);\nconst quote = price * 1.15;\n";
  const after=original.replace('const preparedMarketOfferGuard',"import {uaeLocalOfferGuard} from './uae-local-reader';\nconst preparedMarketOfferGuard")
    .replace('|| koreaLocalOfferGuard(offer);','|| koreaLocalOfferGuard(offer) || uaeLocalOfferGuard(offer);');
  const beforeWorker="import {catalogInventoryAgeDecision, catalogInventoryDate, catalogVehicleExcluded} from '../../apps/web/lib/catalog/inventory-admission.ts';\n"
    +"export function enrichAndAdmitChinaOffer(input) {\n  const edited = applyCatalogEditorial(input, editorial), enriched = applyEncyclopediaCalculation(edited, encyclopedia);\n"
    +"  if (withdrawn) reason = 'withdrawn';\n  else if (!Number.isInteger(enriched.year) || enriched.year < 1886) reason = 'year_unknown';\n"
    +"  else if (enriched.year < 2014) reason = 'year_before_minimum';\n  else if (!catalogInventoryAgeDecision(enriched, new Date(pricingAsOf)).eligible)\n"
    +"    reason = enriched.year > new Date(pricingAsOf).getUTCFullYear() ? 'year_future' : 'source_date_future';\n  else if (catalogVehicleExcluded(enriched)) reason = 'vehicle_excluded';\n"
    +"  return input.market === 'china' && input.sourceId === 'autohome_used_china_open' ? price * 1.15 : price;\n}\n";
  const afterWorker="import {applyUaeManualSpecifications} from '../../apps/web/lib/catalog/uae-manual-specifications.ts';\n"
    +"import {catalogInventoryDate} from '../../apps/web/lib/catalog/inventory-admission.ts';\n"
    +"export function enrichAndAdmitUaeOffer(input) {\n  const manual = applyUaeManualSpecifications(input), edited = applyCatalogEditorial(manual, editorial), enriched = applyEncyclopediaCalculation(edited, encyclopedia);\n"
    +"  if (withdrawn) reason = 'withdrawn';\n  // Owner: all available UAE cars, with no year/age, price, power or photo intake cutoff.\n"
    +"  return input.market === 'uae' && input.sourceId === 'dubicars_uae_exact' ? price * 1.15 : price;\n}\n";
  assert.equal(verifyUaeLocalPricingBytes({original,after,beforeWorker,afterWorker}),true);
  for(const change of [{after:after.replace('1.15','1.20')},{after:after.replace('koreaLocalOfferGuard(offer)','true')},
    {afterWorker:afterWorker.replace('1.15','1.20')},{afterWorker:afterWorker.replace('applyUaeManualSpecifications(input)','input')},
    {afterWorker:afterWorker.replace("if (withdrawn)","if (input.year < 2015 || withdrawn)")}])
    assert.throws(()=>verifyUaeLocalPricingBytes({original,after,beforeWorker,afterWorker,...change}));
});

test('UAE observed timing and target acceptance bind identity, price checks and zero actual mutations without a speed pass',()=>{
  const value={version:1,kind:'uae-server-timing-observation-v1',release:binding.runtimeSha,nonce:binding.nonce,
    timingPolicy:UAE_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:true,
    broadServerBenchmarkExecuted:false,healthSeconds:1.2,baselineSha256:'32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59'};
  assert.deepEqual(checkedUaeServerTimingObservation(value,binding),value);
  for(const change of [{nonce:'1'.repeat(32)},{speedPassed:true},{healthSeconds:-1},{kind:'korea-server-timing-observation-v1'},
    {broadServerBenchmarkExecuted:true}])assert.throws(()=>checkedUaeServerTimingObservation({...value,...change},binding));
  assert.equal(uaeLocalLiveAcceptancePassed(report(),binding),true);
  for(const key of ['catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed',
    'identityPassed','readOnlyBrowserFence','generationPinnedPassed','passed','timingObserved'])
    assert.equal(uaeLocalLiveAcceptancePassed({...report(),[key]:false},binding),false,key);
  for(const change of [{productionMutations:1},{directSupplierApiRequests:1},{unexpectedRequests:1},{apiRequests:5},
    {apiRequests:33},{siteRequests:257},{siteRequests:5},{elapsedMs:240001},{uaeTarget:{...target,manifestSha256:'f'.repeat(64)}},
    {release:'0'.repeat(40)},{nonce:'1'.repeat(32)},{oracleSha256:'0'.repeat(64)},{generationManifestSha256:'0'.repeat(64)},
    {speedPassed:true},{timingPolicy:'korea-functional-observed-timing-v1'}])
    assert.equal(uaeLocalLiveAcceptancePassed({...report(),...change},binding),false);
});

test('saved UAE search admits old and unknown years while requiring paid identity and one exact city/cut',()=>{
  const item={id:hash('dubicars_uae_exact:12345').slice(0,24),market:'uae',paidDubicars:true,year:2010,
    preparedUaeSelection:{version:1,generationId:target.generationId,city:'Новокузнецк'}};
  const good={ok:true,generationId:target.generationId,preparedUae:{...target,sourceObservedAt:'2026-12-05T01:00:00.000Z'},total:1,items:[item]};
  for(const changes of [{},{sourceOfferId:'12345'},{year:1990},{year:2027},{year:0},{year:null},{year:undefined}]){
    const value={...good,items:[{...item,...changes}]};assert.equal(checkedUaeLiveSearch(value,target),value);
  }
  for(const value of [{...good,stale:true},{...good,items:[item,item]}, {...good,items:[{...item,paidDubicars:false}]},
    {...good,items:[{...item,market:'korea'}]}, {...good,items:[{...item,year:2010.5}]},
    {...good,items:[{...item,sourceOfferId:'99999'}]}, {...good,items:[{...item,preparedUaeSelection:{...item.preparedUaeSelection,city:'Москва'}}]}])
    assert.throws(()=>checkedUaeLiveSearch(value,target));
  assert.equal(checkedUaeLiveSearch({...good,items:[]},target,{allowEmpty:true}).items.length,0);
  assert.throws(()=>checkedUaeLiveSearch({...good,items:[]},target));
  const retro={...item,make:'Toyota',year:1970,totalRub:1000000},modern={...retro,year:2010,id:'e'.repeat(24)};
  assert.equal(selectUaeLivePricedDetail([retro,modern]),modern);
  assert.equal(selectUaeLivePricedDetail([retro]),undefined);
  assert.equal(selectUaeLivePricedDetail([{...modern,totalRub:null}]),undefined);
});

test('fixture receipts explicitly remain controlled runtime evidence and cannot be relabeled production acceptance',()=>{
  const fixture={version:1,kind:'uae-local-fixtures-v1',mode:'controlled-runtime-fixture',runtimeSha:plan().runtimeSha,runtimeTree:plan().runtimeTree,
    reviewedManifestSha256:UAE_LOCAL_EXACT_SOURCE_PROOF.manifestSha256,passed:true,reportSha256:'f'.repeat(64),cases:6,
    screenshots:UAE_FIXTURE_SCREENSHOTS.map(name=>({name,sha256:'e'.repeat(64),bytes:100}))};
  assert.equal(uaeLocalFixtureProofPassed(fixture,plan()),uaeLocalBindingReady());
  assert.equal(uaeLocalFixtureProofPassed({...fixture,mode:'production'},plan()),false);
  assert.equal(uaeLocalFixtureProofPassed({...fixture,cases:5},plan()),false);
  assert.equal(uaeLocalFixtureProofPassed({...fixture,runtimeSha:'0'.repeat(40)},plan()),false);
  assert.equal(uaeLocalFixtureProofPassed({...fixture,runtimeTree:'0'.repeat(40)},plan()),false);
  assert.equal(uaeLocalLiveAcceptancePassed(fixture,binding),false);
});

test('the actual fixture reader rejects a previous runtime report before accepting its screenshots',async t=>{
  const runtimeRoot=await fs.mkdtemp(path.join(os.tmpdir(),'uae-fixture-binding-'));
  t.after(()=>fs.rm(runtimeRoot,{recursive:true,force:true}));
  const directory=path.join(runtimeRoot,'artifacts/uae-local');await fs.mkdir(directory,{recursive:true});
  const report={version:1,kind:'uae-local-reader-browser-v1',mode:'controlled-runtime-fixture',passed:true,
    runtimeSha:plan().runtimeSha,runtimeTree:plan().runtimeTree,viewports:[390,1440],cases:6,screenshots:4,externalRequests:0,
    catalogPassed:true,filterPassed:true,paginationPassed:true,sameCityDetailPassed:true,allYearsPassed:true,
    retainedMarketsPassed:true,identityPassed:true,overflowPassed:true};
  for(const changed of [{runtimeSha:UAE_LOCAL_RETAINED_RUNTIME},{runtimeTree:'0'.repeat(40)}]){
    await fs.writeFile(path.join(directory,'report.json'),JSON.stringify({...report,...changed}));
    await assert.rejects(readUaeLocalFixtures({runtimeRoot,plan:plan()}),/^Error: uae_code_browser_report$/);
  }
});

test('UAE workflow has one image producer after controlled fixture and before host publication',()=>{
  const workflow=readFileSync(new URL('../.github/workflows/catalog-next-china-photo-release.yml',import.meta.url),'utf8');
  const steps=workflow.split(/\n      - /).slice(1);
  const locate=command=>{const selected=steps.map((text,index)=>({text,index})).filter(row=>row.text.includes(command));
    assert.equal(selected.length,1,command);return selected[0];};
  const runs=step=>step.text.match(/^        if: (.+)$/m)?.[1].split(/\s+\|\|\s+/)
    .some(clause=>clause===`steps.photo_scope.outputs.scope == '${UAE_LOCAL_CODE_SCOPE}'`);
  const fixture=locate('node --import tsx tests/browser/uae-local-reader.mjs'),build=locate('scripts/catalog-next/code-entry.mjs --build'),
    restore=locate('scripts/catalog-next/restore-photo-image.mjs --run'),publish=locate('scripts/catalog-next/code-entry.mjs --run');
  assert(runs(fixture));assert.deepEqual([build,restore].filter(runs),[build]);
  assert(fixture.index<build.index&&build.index<publish.index);
  assert.doesNotMatch(fixture.text,/continue-on-error|\|\|\s*(?:true|:)/);
});

test('Python independently rejects wrong live target, borrowed timing and missing city detail checks',()=>{
  const file=fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url));
  const script=String.raw`import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
v=json.load(sys.stdin);r,p,o=v['report'],v['plan'],v['oracle'];assert m.uae_live_passed(r,p,o)
for key in ('sameCityDetailPassed','generationPinnedPassed','readOnlyBrowserFence'):
 assert not m.uae_live_passed(dict(r,**{key:False}),p,o),key
for key in ('productionMutations','directSupplierApiRequests','unexpectedRequests'):
 assert not m.uae_live_passed(dict(r,**{key:1}),p,o),key
assert not m.uae_live_passed(dict(r,uaeTarget=dict(r['uaeTarget'],manifestSha256='f'*64)),p,o)
assert not m.uae_live_passed(dict(r,timingPolicy=m.KOREA_LOCAL_TIMING_POLICY),p,o)
print('PASS')`;
  const result=spawnSync('python3',['-I','-B','-c',script,file],{input:JSON.stringify({report:report(),
    plan:{runtimeSha:binding.runtimeSha,nonce:binding.nonce,generationManifestSha256:binding.generationManifestSha256,uaeTarget:target},
    oracle:binding.oracleSha256}),encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});

test('UAE host mount preserves exact Korea binding and refuses stale pointers, writable mounts or a year-scoped UAE source',()=>{
  const file=fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url));
  const script=String.raw`import importlib.util,json,sys,tempfile,pathlib,os,copy
s=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
rows=[dict(path=name,beforeMode=None,beforeSha256=None,afterMode='100644',afterSha256='a'*64) for name in sorted(m.UAE_LOCAL_REQUIRED_FILES)]
m.UAE_LOCAL_REVIEWED_FILES=rows;m.UAE_LOCAL_CODE_FILES={r['path'] for r in rows}
m.UAE_LOCAL_EXACT_SOURCE_PROOF=dict(version=1,kind='catalog-uae-local-source-v1',retainedRuntime=m.UAE_LOCAL_RETAINED,
 runtimeSha='1'*40,runtimeTree='2'*40,runtimeDiffSha256='3'*64,manifestSha256=m.sha(json.dumps(rows,separators=(',',':')).encode()),files=len(rows))
assert m.uae_local_binding_ready()
def rejected(fn,reason):
 try:fn()
 except m.ReleaseError as e:assert str(e)=='china_host_'+reason,str(e)
 else:raise AssertionError('accepted '+reason)
with tempfile.TemporaryDirectory(prefix='uae-mount-fixture-') as tmp:
 base=pathlib.Path(tmp)
 def populate(market):
  root=base/market;root.mkdir(mode=0o755);gens=root/'generations';gens.mkdir(mode=0o755)
  gen=gens/('gen_'+market+'_123_1');gen.mkdir(mode=0o755)
  identity=dict(provider='auto_api_dubicars',version=2,market='uae',scope=dict(platform='dubicars',endpoint='offers'),scopeSha256='cfdbcfa88dbccd164163281601e4f63668f005043af8614a20c8789401ce63b9') if market=='uae' else dict(provider='auto_api_encar',scope=dict(year_from=2015))
  manifest=dict(version=1,schemaVersion=1,kind=market+'-local-generation-v1',market=market,generationId=gen.name,minimumYear=None if market=='uae' else 2015,source=dict(identity=identity))
  raw=json.dumps(manifest).encode();mf=gen/'GENERATION.json';mf.write_bytes(raw);mf.chmod(0o400)
  target=dict(generationId=gen.name,manifestSha256=m.sha(raw))
  pointer=root/'accepted.json';pointer.write_text(json.dumps(dict(version=1,kind=market+'-local-accepted-v1',market=market,current=target,rollback=None)));pointer.chmod(0o600)
  return root,target,pointer,mf,manifest
 ur,ut,up,um,manifest=populate('uae');kr,kt,kp,km,_=populate('korea');m.UAE_LOCAL_ROOT=ur;m.KOREA_LOCAL_ROOT=kr
 original_lstat=pathlib.Path.lstat
 def fixture_lstat(self,*a,**kw):
  info=original_lstat(self,*a,**kw)
  if self==base or base in self.parents:
   fields=list(info);fields[4]=0;return os.stat_result(fields)
  return info
 pathlib.Path.lstat=fixture_lstat
 try:
  assert m.read_uae_local_target()==ut and m.read_korea_local_target()==kt
  plan=dict(m.UAE_LOCAL_EXACT_SOURCE_PROOF,mode='code-update',codeScope=m.UAE_LOCAL_CODE_SCOPE,
   acceptancePolicy=m.UAE_LOCAL_TIMING_POLICY,uaeTarget=ut,preservedKoreaTarget=kt)
  binds=['/private/enc:/app/private/enc:ro',str(kr)+':'+m.KOREA_LOCAL_MOUNT+':ro']
  env=dict(RETAINED='unchanged',CATALOG_KOREA_LOCAL_ROOT=m.KOREA_LOCAL_MOUNT)
  entries=['RETAINED=unchanged','CATALOG_KOREA_LOCAL_ROOT='+m.KOREA_LOCAL_MOUNT]
  mounts=[dict(Destination='/app/private/enc'),dict(Type='bind',Source=str(kr),Destination=m.KOREA_LOCAL_MOUNT,RW=False)]
  saved=kp.read_bytes();before=copy.deepcopy((binds,env,entries,mounts))
  actual_binds,actual_env=m.add_uae_local_mount(plan,env,mounts,binds,entries)
  assert actual_binds==binds+[str(ur)+':'+m.UAE_LOCAL_MOUNT+':ro'] and actual_env==entries+['CATALOG_UAE_LOCAL_ROOT='+m.UAE_LOCAL_MOUNT]
  assert before==(binds,env,entries,mounts) and kp.read_bytes()==saved
  rejected(lambda:m.add_uae_local_mount(dict(plan,preservedKoreaTarget=dict(kt,manifestSha256='f'*64)),env,mounts,binds,entries),'uae_korea_target_changed')
  wrong=copy.deepcopy(mounts);wrong[1]['RW']=True
  rejected(lambda:m.add_uae_local_mount(plan,env,wrong,binds,entries),'uae_korea_mount')
  rejected(lambda:m.add_uae_local_mount(plan,dict(env,CATALOG_UAE_LOCAL_ROOT='other'),mounts,binds,entries),'uae_mount_collision')
  for mutate in [lambda v:v.update(minimumYear=2015),lambda v:v['source']['identity']['scope'].update(year_from=2015),lambda v:v['source']['identity'].update(provider='auto_api_encar')]:
   bad=copy.deepcopy(manifest);mutate(bad);raw=json.dumps(bad).encode();um.chmod(0o600);um.write_bytes(raw);um.chmod(0o400)
   badtarget=dict(ut,manifestSha256=m.sha(raw));up.write_text(json.dumps(dict(version=1,kind='uae-local-accepted-v1',market='uae',current=badtarget,rollback=None)))
   rejected(m.read_uae_local_target,'uae_manifest')
  assert kp.read_bytes()==saved
 finally:pathlib.Path.lstat=original_lstat
print('PASS')`;
  const result=spawnSync('python3',['-I','-B','-c',script,file],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});
