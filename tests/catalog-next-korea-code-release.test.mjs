import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {KOREA_LOCAL_CODE_SCOPE,KOREA_LOCAL_TIMING_POLICY,KOREA_LOCAL_RETAINED_RUNTIME,
  KOREA_LOCAL_EXACT_SOURCE_PROOF,KOREA_LOCAL_CODE_PATHS,koreaLocalBindingReady,isKoreaLocalProfile,
  checkedKoreaLocalTarget,checkedKoreaServerTimingObservation,verifyKoreaLocalPricingBytes} from '../scripts/catalog-next/korea-local-code-scope.mjs';
import {checkedCatalogCodeScope} from '../scripts/catalog-next/photo-code-scope.mjs';
import {koreaLocalLiveAcceptancePassed} from '../scripts/catalog-next/korea-local-code-browser.mjs';
import {checkedKoreaLiveSearch,checkedKoreaLiveReport} from '../scripts/catalog-next/korea-local-live.mjs';
import {UAE_LOCAL_RETAINED_SERVING_PLAN} from '../scripts/catalog-next/uae-local-code-scope.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const target={generationId:'gen_korea_123_1',manifestSha256:'a'.repeat(64)};
const binding={runtimeSha:'b'.repeat(40),nonce:'c'.repeat(32),generationManifestSha256:'d'.repeat(64),oracleSha256:'e'.repeat(64),koreaTarget:target};
function report(){return {version:1,kind:'korea-local-browser-v1',codeScope:KOREA_LOCAL_CODE_SCOPE,release:binding.runtimeSha,
  nonce:binding.nonce,generationManifestSha256:binding.generationManifestSha256,oracleSha256:binding.oracleSha256,koreaTarget:target,
  timingPolicy:KOREA_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:true,passed:true,
  catalogPassed:true,filterPassed:true,paginationPassed:true,sameCityDetailPassed:true,historyPassed:true,inspectionPassed:true,
  identityPassed:true,readOnlyBrowserFence:true,generationPinnedPassed:true,productionMutations:0,directSupplierApiRequests:0,
  unexpectedRequests:0,apiRequests:10,siteRequests:50,elapsedMs:1500,checkedAt:'2026-12-03T21:00:00.000Z'};}

test('the retained Korea release still runs one image producer after its exact fixture and before receipt consumption',()=>{
  const workflow=readFileSync(new URL('../.github/workflows/catalog-next-china-photo-release.yml',import.meta.url),'utf8');
  const plan=UAE_LOCAL_RETAINED_SERVING_PLAN;
  const scope=checkedCatalogCodeScope(plan);
  assert.equal(scope,KOREA_LOCAL_CODE_SCOPE);
  const steps=workflow.split(/\n      - /).slice(1);
  const locate=command=>{
    const selected=steps.map((text,index)=>({text,index})).filter(row=>row.text.includes(command));
    assert.equal(selected.length,1,command);return selected[0];
  };
  const runsForScope=step=>{
    const condition=step.text.match(/^        if: (.+)$/m)?.[1];
    assert(condition,'image producer must have an explicit scope');
    return condition.split(/\s+\|\|\s+/).map(clause=>{
      const match=clause.match(/^steps\.photo_scope\.outputs\.scope == '([a-z0-9-]+)'$/);
      assert(match,'unexpected scope predicate');return match[1];
    }).includes(scope);
  };
  const verify=locate('scripts/catalog-next/code-entry.mjs --verify');
  const fixture=locate('node --import tsx tests/browser/paid-korea-report.mjs');
  const build=locate('scripts/catalog-next/code-entry.mjs --build');
  const restore=locate('scripts/catalog-next/restore-photo-image.mjs --run');
  const publish=locate('scripts/catalog-next/code-entry.mjs --run');
  const producers=[build,restore].filter(runsForScope);
  assert.equal(producers.length,1,'publication requires exactly one image-receipt producer for its scope');
  assert.equal(producers[0].index,build.index,'Korea requires its freshly verified runtime image');
  assert(runsForScope(fixture));
  assert(verify.index<fixture.index&&fixture.index<build.index&&build.index<publish.index);
  assert.match(build.text,/CHINA_BUILD_DOCKER_HOST: \$\{\{ steps\.photo_docker\.outputs\.sock \}\}/);
  assert.doesNotMatch(build.text,/continue-on-error|\|\|\s*(?:true|:)/);
});

test('Korea scope cannot borrow a Japan policy, partial file set or an unbound reviewed runtime',()=>{
  const plan={...KOREA_LOCAL_EXACT_SOURCE_PROOF,codeScope:KOREA_LOCAL_CODE_SCOPE,runtimeFiles:[...KOREA_LOCAL_CODE_PATHS],
    acceptancePolicy:KOREA_LOCAL_TIMING_POLICY};
  assert.equal(isKoreaLocalProfile(plan),koreaLocalBindingReady());
  for(const changed of [{acceptancePolicy:'japan-functional-observed-timing-v1'},{countAcceptance:'japan-source-count-v1'},
    {runtimeSha:'0'.repeat(40)},{retainedRuntime:'f'.repeat(40)},{runtimeFiles:[]},{runtimeFiles:[...KOREA_LOCAL_CODE_PATHS,'apps/web/lib/data.ts']}]){
    assert.equal(isKoreaLocalProfile({...plan,...changed}),false);
    assert.throws(()=>checkedCatalogCodeScope({...plan,...changed}));
  }
  assert.equal(KOREA_LOCAL_RETAINED_RUNTIME,'e0d734068d3a9f9a4226f37274ad9b559e5f0d64');
});

test('Korea target is exact generation and manifest, never a legacy pointer or path',()=>{
  assert.deepEqual(checkedKoreaLocalTarget({manifestSha256:target.manifestSha256,generationId:target.generationId}),target);
  for(const value of [{...target,generationId:'gen_china_123_1'},{...target,generationId:'../gen_korea_123_1'},
    {...target,manifestSha256:'0'},{...target,root:'/tmp/other'},null])assert.throws(()=>checkedKoreaLocalTarget(value));
});

test('pricing projection permits the Korea guard and market adapter while rejecting formula changes',()=>{
  const original="import {chinaLocalOfferGuard} from './china-local-reader';\nconst quote = price * 1.15;\nchinaLocalOfferGuard(offer);\n";
  const additions="import {koreaLocalOfferGuard} from './korea-local-reader';\nconst preparedMarketOfferGuard = (offer: object) => chinaLocalOfferGuard(offer) || koreaLocalOfferGuard(offer);\n";
  const after=additions+original.replace('chinaLocalOfferGuard(offer)','preparedMarketOfferGuard(offer)');
  const beforeWorker="export function enrichAndAdmitChinaOffer(input) { return input.market === 'china' && input.sourceId === 'autohome_used_china_open' && enriched.year < 2014 ? price * 1.15 : price; }\n";
  const afterWorker=beforeWorker.replaceAll('China','Korea').replaceAll('china','korea').replace('autohome_used_korea_open','encar_direct').replace('enriched.year < 2014','enriched.year < 2015');
  assert.equal(verifyKoreaLocalPricingBytes({original,after,beforeWorker,afterWorker}),true);
  for(const change of [{after:after.replace('1.15','1.20')},{after:after+additions},{afterWorker:afterWorker.replace('1.15','1.20')},
    {afterWorker:afterWorker.replace('2015','2014')}])assert.throws(()=>verifyKoreaLocalPricingBytes({original,after,beforeWorker,afterWorker,...change}));
});

test('observed Korea timing binds its own policy, runtime and nonce without an invented speed pass',()=>{
  const value={version:1,kind:'korea-server-timing-observation-v1',release:binding.runtimeSha,nonce:binding.nonce,
    timingPolicy:KOREA_LOCAL_TIMING_POLICY,speedGateRequired:false,speedPassed:null,timingObserved:true,
    broadServerBenchmarkExecuted:false,healthSeconds:1.2,baselineSha256:'32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59'};
  assert.deepEqual(checkedKoreaServerTimingObservation(value,binding),value);
  for(const change of [{nonce:'1'.repeat(32)},{speedPassed:true},{healthSeconds:-1},{kind:'japan-server-timing-observation-v1'},
    {broadServerBenchmarkExecuted:true},{timingPolicy:'japan-functional-observed-timing-v1'}])assert.throws(()=>checkedKoreaServerTimingObservation({...value,...change},binding));
});

test('real target acceptance requires pinned city/catalog/history/inspection and zero mutating or supplier requests',()=>{
  assert.equal(koreaLocalLiveAcceptancePassed(report(),binding),true);
  for(const key of ['catalogPassed','filterPassed','paginationPassed','sameCityDetailPassed','historyPassed','inspectionPassed',
    'identityPassed','readOnlyBrowserFence','generationPinnedPassed','passed','timingObserved'])
    assert.equal(koreaLocalLiveAcceptancePassed({...report(),[key]:false},binding),false,key);
  for(const change of [{productionMutations:1},{directSupplierApiRequests:1},{unexpectedRequests:1},{apiRequests:33},{siteRequests:257},{siteRequests:9},{elapsedMs:240001},
    {koreaTarget:{...target,manifestSha256:'f'.repeat(64)}},{release:'0'.repeat(40)},{nonce:'1'.repeat(32)},
    {oracleSha256:'0'.repeat(64)},{generationManifestSha256:'0'.repeat(64)},{speedPassed:true},
    {timingPolicy:'japan-functional-observed-timing-v1'}])assert.equal(koreaLocalLiveAcceptancePassed({...report(),...change},binding),false);
});

test('search proof accepts the list DTO without a supplier lot and applies the saved source admission year contract',()=>{
  const item={id:hash('encar_direct:42196907').slice(0,24),market:'korea',paidEncar:true,year:2015,
    preparedKoreaSelection:{version:1,generationId:target.generationId,city:'Новокузнецк'}};
  const good={ok:true,generationId:target.generationId,preparedKorea:{...target,sourceObservedAt:'2026-12-03T06:00:00.000Z'},total:1,items:[item]};
  assert.equal(checkedKoreaLiveSearch(good,target),good);
  for(const changes of [{sourceOfferId:'42196907'},{year:2027}]){
    const value={...good,items:[{...item,...changes}]};
    assert.equal(checkedKoreaLiveSearch(value,target),value);
  }
  for(const value of [{...good,stale:true},{...good,items:[item,item]}, {...good,items:[{...item,year:2014}]},
    {...good,items:[{...item,year:2028}]}, {...good,items:[{...item,year:2099}]},
    {...good,items:[{...item,year:Number.MAX_SAFE_INTEGER+1}]}, {...good,items:[{...item,year:2015.5}]},
    {...good,items:[{...item,sourceOfferId:'99999999'}]}, {...good,items:[{...item,preparedKoreaSelection:{...item.preparedKoreaSelection,city:'Москва'}}]}])
    assert.throws(()=>checkedKoreaLiveSearch(value,target));
  for(const sourceObservedAt of [undefined,null,'not-a-date',2026])
    assert.throws(()=>checkedKoreaLiveSearch({...good,preparedKorea:{...good.preparedKorea,sourceObservedAt}},target));
});

test('report proof derives the saved lot and binds every viewport and section to its exact request, target and selected ID',()=>{
  const lot='42196907',offerId=hash('encar_direct:'+lot).slice(0,24);
  const make=(kind='history')=>({value:{version:3,provider:'auto_api_encar',offerId,lot,kind},binding:{offerId,kind,target,
    requestUrl:'https://avtocena.com/api/catalog/korea-report?'+new URLSearchParams({id:offerId,lot,kind,preparedCut:target.generationId}),
    headers:new Headers({'x-avtocena-korea-generation':target.generationId,'x-avtocena-korea-manifest':target.manifestSha256})}});
  let verifiedLot=null;
  for(const kind of ['history','inspection','history','inspection']){
    const {value,binding}=make(kind);
    verifiedLot=checkedKoreaLiveReport(value,{...binding,expectedLot:verifiedLot});
    assert.equal(verifiedLot,lot);
  }
  const {value,binding}=make();
  for(const change of [{version:2},{provider:'encar_direct'},{offerId:'f'.repeat(24)},{lot:'99999999'},
    {lot:42196907},{lot:'42196'},{kind:'inspection'}])
    assert.throws(()=>checkedKoreaLiveReport({...value,...change},binding));
  assert.throws(()=>checkedKoreaLiveReport(value,{...binding,expectedLot:'99999999'}));
  for(const key of ['x-avtocena-korea-generation','x-avtocena-korea-manifest']){
    const headers=new Headers(binding.headers);headers.delete(key);
    assert.throws(()=>checkedKoreaLiveReport(value,{...binding,headers}));
    headers.set(key,'wrong');assert.throws(()=>checkedKoreaLiveReport(value,{...binding,headers}));
  }
  for(const [key,wrong] of [['id','f'.repeat(24)],['lot','99999999'],['kind','inspection'],['preparedCut','gen_korea_999_1']]){
    const request=new URL(binding.requestUrl);request.searchParams.set(key,wrong);
    assert.throws(()=>checkedKoreaLiveReport(value,{...binding,requestUrl:request.href}));
    request.searchParams.delete(key);assert.throws(()=>checkedKoreaLiveReport(value,{...binding,requestUrl:request.href}));
  }
  for(const requestUrl of [binding.requestUrl+'&kind=history',binding.requestUrl+'&refresh=1',
    binding.requestUrl.replace('https://avtocena.com','https://foreign.example')])
    assert.throws(()=>checkedKoreaLiveReport(value,{...binding,requestUrl}));
});

test('independent Python host validator rejects the same live tampering and remains unbound until exact source',()=>{
  const file=fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url));
  const input={report:report(),plan:{runtimeSha:binding.runtimeSha,nonce:binding.nonce,generationManifestSha256:binding.generationManifestSha256,koreaTarget:target},oracle:binding.oracleSha256};
  const script=String.raw`import importlib.util,json,sys
s=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
v=json.load(sys.stdin);r,p,o=v['report'],v['plan'],v['oracle']
assert m.korea_live_passed(r,p,o)
for key in ('historyPassed','inspectionPassed','sameCityDetailPassed','generationPinnedPassed','readOnlyBrowserFence'):
 assert not m.korea_live_passed(dict(r,**{key:False}),p,o),key
for key in ('productionMutations','directSupplierApiRequests','unexpectedRequests'):
 assert not m.korea_live_passed(dict(r,**{key:1}),p,o),key
assert not m.korea_live_passed(dict(r,koreaTarget=dict(r['koreaTarget'],manifestSha256='f'*64)),p,o)
assert not m.korea_local_identity(dict(p,codeScope=m.KOREA_LOCAL_CODE_SCOPE,retainedRuntime=m.KOREA_LOCAL_RETAINED,acceptancePolicy=m.KOREA_LOCAL_TIMING_POLICY))
print('PASS')`;
  const result=spawnSync('python3',['-B','-c',script,file],{input:JSON.stringify(input),encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});

test('host mount requires the private prepared pointer and adds exactly one read-only binding without changing retained configuration',()=>{
  const file=fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url));
  const script=String.raw`import importlib.util,json,sys,tempfile,pathlib,os
s=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
rows=[dict(path=name,beforeMode=None,beforeSha256=None,afterMode='100644',afterSha256='a'*64) for name in sorted(m.KOREA_LOCAL_REQUIRED_FILES)]
m.KOREA_LOCAL_REVIEWED_FILES=rows;m.KOREA_LOCAL_CODE_FILES={r['path'] for r in rows}
m.KOREA_LOCAL_EXACT_SOURCE_PROOF=dict(version=1,kind='catalog-korea-local-source-v1',retainedRuntime=m.KOREA_LOCAL_RETAINED,
 runtimeSha='1'*40,runtimeTree='2'*40,runtimeDiffSha256='3'*64,manifestSha256=m.sha(json.dumps(rows,separators=(',',':')).encode()),files=len(rows))
assert m.korea_local_binding_ready()
def rejected(fn,reason):
 try: fn()
 except m.ReleaseError as e: assert str(e)=='china_host_'+reason,str(e)
 else: raise AssertionError('accepted '+reason)
with tempfile.TemporaryDirectory(prefix='korea-mount-fixture-') as tmp:
 root=pathlib.Path(tmp);root.chmod(0o755);m.KOREA_LOCAL_ROOT=root
 gens=root/'generations';gens.mkdir(mode=0o755);gen=gens/'gen_korea_123_1';gen.mkdir(mode=0o755)
 manifest=dict(version=1,kind='korea-local-generation-v1',market='korea',generationId=gen.name,minimumYear=2015,
  source=dict(identity=dict(provider='auto_api_encar',scope=dict(year_from=2015))))
 raw=json.dumps(manifest).encode();mf=gen/'GENERATION.json';mf.write_bytes(raw);mf.chmod(0o400)
 target=dict(generationId=gen.name,manifestSha256=m.sha(raw))
 pointer=root/'accepted.json';pointer.write_text(json.dumps(dict(version=1,kind='korea-local-accepted-v1',market='korea',current=target,rollback=None)));pointer.chmod(0o600)
 original_lstat=pathlib.Path.lstat
 def fixture_lstat(self,*a,**kw):
  info=original_lstat(self,*a,**kw)
  if self==root or root in self.parents:
   fields=list(info);fields[4]=0;return os.stat_result(fields)
  return info
 pathlib.Path.lstat=fixture_lstat
 try:
  assert m.read_korea_local_target()==target
  plan=dict(m.KOREA_LOCAL_EXACT_SOURCE_PROOF,mode='code-update',codeScope=m.KOREA_LOCAL_CODE_SCOPE,
   acceptancePolicy=m.KOREA_LOCAL_TIMING_POLICY,koreaTarget=target)
  assert m.korea_local_identity(plan)
  binds=['/private/enc:/app/private/enc:ro'];env=['RETAINED=unchanged'];mounts=[dict(Destination='/app/private/enc')]
  actual_binds,actual_env=m.add_korea_local_mount(plan,dict(RETAINED='unchanged'),mounts,binds,env)
  assert binds==['/private/enc:/app/private/enc:ro'] and env==['RETAINED=unchanged']
  assert actual_binds==binds+[str(root)+':'+m.KOREA_LOCAL_MOUNT+':ro']
  assert actual_env==env+['CATALOG_KOREA_LOCAL_ROOT='+m.KOREA_LOCAL_MOUNT]
  rejected(lambda:m.add_korea_local_mount(plan,dict(CATALOG_KOREA_LOCAL_ROOT='old'),mounts,binds,env),'korea_mount_collision')
  rejected(lambda:m.add_korea_local_mount(dict(plan,koreaTarget=dict(target,manifestSha256='f'*64)),{},mounts,binds,env),'korea_target_changed')
  rejected(lambda:m.add_korea_local_mount(dict(plan,acceptancePolicy='japan-functional-observed-timing-v1'),{},mounts,binds,env),'korea_mount_scope')
  mf.chmod(0o644);rejected(m.read_korea_local_target,'korea_manifest_file');mf.chmod(0o400)
  mf.unlink();mf.symlink_to(pointer);rejected(m.read_korea_local_target,'korea_manifest_file')
 finally:pathlib.Path.lstat=original_lstat
print('PASS')`;
  const result=spawnSync('python3',['-B','-c',script,file],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'PASS');
});
