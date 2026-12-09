import {GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,georgiaRecommendationsBindingReady} from '../scripts/catalog-next/georgia-recommendations-code-scope.mjs';
// Explicit source-level regression for the exact reviewed B5/C4 runtime.
// Run with node (not the broad controller test glob):
// node tests/catalog-next-prepared-layout-runtime.check.mjs --runtime-root <checkout> --market green|georgia
// The wrapper reads the old layout from retained1d and creates only a small
// temporary layout/config plus per-case synthetic fixtures. The exact runtime
// leaf suite then proves selected city/cut/ledger output. No build/browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF,japanSharedLinksBindingReady} from '../scripts/catalog-next/japan-shared-links-code-scope.mjs';
import {JAPAN_DRIVE_EXACT_SOURCE_PROOF,japanDriveBindingReady} from '../scripts/catalog-next/japan-drive-code-scope.mjs';
import {JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF,japanDriveCountBindingReady} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF,japanDrivePageFillBindingReady} from '../scripts/catalog-next/japan-drive-page-fill-code-scope.mjs';

const FILE=fileURLToPath(import.meta.url);
const RELATIVE='apps/web/app/(public)/cars/offer/[id]/layout.tsx';
const RETAINED='1d5bb7455c162a65bf06e1b20f392122badfad66';
const OLD_SHA256='6e1a274650353aec8fc24782daa0a7135148a6ee8bc899defc460712e335a327';
const PINNED=Object.freeze({
  green:Object.freeze({revision:'b638952e1c32255b2aa44999894c4712532cdafb',tree:'04d2966ef769c9e959c46692ce09cc8836714e3d',parent:RETAINED,layoutSha256:'759fed0c364a895d275803cb84c0e97951502dd8c07c4ce4a7bb9ca181b11c63',leafSuiteSha256:'5319f45ae87a7f6a132cdf4ade2698d3078e60726c968f998f113140cc0c145e'}),
  georgia:Object.freeze({revision:'21abbc5081cfda6175d237fd3a3b11c0d6b7194b',tree:'6a5af28bd375e828c31255a207c0d2c5fd4419b2',parent:'b638952e1c32255b2aa44999894c4712532cdafb',layoutSha256:'550d52a6820d119b384d68bc0029fce7271085eae16b918dea8e444109162d92',leafSuiteSha256:'d7a08a3d6a9485666a2a3d7a6f7d2733f93b59047178c2e55440a1aca8ccc6f6'}),
  georgiaPresentation:Object.freeze({revision:'c57909c8456dfd81ce7175f9e7bf59d4190bf2f3',tree:'e0e9b5b8bfe91c698cf834fe818948ba98651007',parent:'21abbc5081cfda6175d237fd3a3b11c0d6b7194b',layoutSha256:'550d52a6820d119b384d68bc0029fce7271085eae16b918dea8e444109162d92',leafSuiteSha256:'d7a08a3d6a9485666a2a3d7a6f7d2733f93b59047178c2e55440a1aca8ccc6f6'}),
  georgiaUi:Object.freeze({revision:'6e493dd3c8ddf86dc44904391ca69cd9454d39c5',tree:'58589ee12b4b2428706658c8b5e0f509577c2570',parent:'c57909c8456dfd81ce7175f9e7bf59d4190bf2f3',layoutSha256:'550d52a6820d119b384d68bc0029fce7271085eae16b918dea8e444109162d92',leafSuiteSha256:'d7a08a3d6a9485666a2a3d7a6f7d2733f93b59047178c2e55440a1aca8ccc6f6'}),
  georgiaFilter:Object.freeze({revision:'4acf5fe2613fc5ed7142a066c4041e8e80c7cc1e',tree:'3c558ea3159ca98b44065974b231da5823186573',parent:'6e493dd3c8ddf86dc44904391ca69cd9454d39c5',layoutSha256:'550d52a6820d119b384d68bc0029fce7271085eae16b918dea8e444109162d92',leafSuiteSha256:'d7a08a3d6a9485666a2a3d7a6f7d2733f93b59047178c2e55440a1aca8ccc6f6'}),
});
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
async function checkedRuntime(runtime,market){
  assert.ok(runtime&&path.isAbsolute(runtime),'exact absolute runtime root is required');
  assert.ok(Object.hasOwn(PINNED,market),'market must be green or georgia');
  const canonical=await fs.realpath(runtime);
  const git=(...args)=>execFileSync('git',args,{cwd:canonical,encoding:'utf8'}).trim();
  const head=git('rev-parse','HEAD');
  const japan=JAPAN_SHARED_LINKS_EXACT_SOURCE_PROOF;
  const drive=JAPAN_DRIVE_EXACT_SOURCE_PROOF,recommendations=GEORGIA_RECOMMENDATIONS_EXACT_SOURCE_PROOF,count=JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF;
  const pageFill=JAPAN_DRIVE_PAGE_FILL_EXACT_SOURCE_PROOF;
  const pin=market==='georgia'&&japanDrivePageFillBindingReady()&&head===pageFill.runtimeSha
    ?{...PINNED.georgiaFilter,revision:pageFill.runtimeSha,tree:pageFill.runtimeTree,parent:pageFill.retainedRuntime}
    :market==='georgia'&&japanDriveCountBindingReady()&&head===count.runtimeSha
    ?{...PINNED.georgiaFilter,revision:count.runtimeSha,tree:count.runtimeTree,parent:count.retainedRuntime}
    :market==='georgia'&&japanDriveBindingReady()&&head===drive.runtimeSha
    ?{...PINNED.georgiaFilter,revision:drive.runtimeSha,tree:drive.runtimeTree,parent:drive.retainedRuntime}
    :market==='georgia'&&georgiaRecommendationsBindingReady()&&head===recommendations.runtimeSha
    ?{...PINNED.georgiaFilter,revision:recommendations.runtimeSha,tree:recommendations.runtimeTree,parent:recommendations.retainedRuntime}
    :market==='georgia'&&japanSharedLinksBindingReady()&&head===japan.runtimeSha
    ?{...PINNED.georgiaFilter,revision:japan.runtimeSha,tree:japan.runtimeTree,parent:japan.retainedRuntime}
    :market==='georgia'&&head===PINNED.georgiaFilter.revision?PINNED.georgiaFilter
    :market==='georgia'&&head===PINNED.georgiaUi.revision?PINNED.georgiaUi
    :market==='georgia'&&head===PINNED.georgiaPresentation.revision?PINNED.georgiaPresentation:PINNED[market];
  assert.deepEqual(git('rev-parse','HEAD','HEAD^{tree}').split('\n'),[pin.revision,pin.tree],'unexpected runtime revision/tree');
  assert.equal(git('show','-s','--format=%P','HEAD'),pin.parent,'unexpected runtime parent');
  execFileSync('git',['diff','--quiet','HEAD','--'],{cwd:canonical});
  assert.equal(sha256(await fs.readFile(path.join(canonical,RELATIVE))),pin.layoutSha256,'changed reviewed layout');
  const leafSuite=path.join(canonical,'tests',market+'-offer-structured-data.test.ts');
  assert.equal(sha256(await fs.readFile(leafSuite)),pin.leafSuiteSha256,'changed reviewed leaf regression');
  const old=execFileSync('git',['show',RETAINED+':'+RELATIVE],{cwd:canonical});
  assert.equal(sha256(old),OLD_SHA256,'changed retained layout');
  return {runtime:canonical,market,pin,old,leafSuite};
}
async function wrapper(){
  const args=process.argv.slice(2);
  assert.equal(args.length,4,'expected --runtime-root <path> --market green|georgia');
  assert.equal(args[0],'--runtime-root');assert.equal(args[2],'--market');
  const context=await checkedRuntime(args[1],args[3]);
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'prepared-layout-runtime-'));
  const oldFile=path.join(temporary,'old-layout.tsx'),config=path.join(temporary,'tsconfig.json');
  try{
    await fs.writeFile(oldFile,context.old);
    await fs.writeFile(config,JSON.stringify({compilerOptions:{target:'ES2022',module:'ESNext',moduleResolution:'Bundler',jsx:'react',esModuleInterop:true,baseUrl:path.join(context.runtime,'apps/web'),paths:{'@/*':['./*']}}})+'\n');
    const loader=createRequire(path.join(context.runtime,'package.json')).resolve('tsx');
    const inherited=Object.fromEntries(['PATH','TMPDIR','TMP','TEMP','LANG','LC_ALL','TZ'].filter(key=>typeof process.env[key]==='string').map(key=>[key,process.env[key]]));
    process.stdout.write(JSON.stringify({kind:'prepared-layout-runtime',market:context.market,runtimeSha:context.pin.revision,runtimeTree:context.pin.tree,oldLayoutSha256:OLD_SHA256,newLayoutSha256:context.pin.layoutSha256,leafSuiteSha256:context.pin.leafSuiteSha256,sourceLevel:true})+'\n');
    const child=spawnSync(process.execPath,['--import',loader,'--test',FILE],{cwd:context.runtime,env:{...inherited,PREPARED_LAYOUT_FIXTURE_CHILD:'1',LAYOUT_RUNTIME_ROOT:context.runtime,LAYOUT_PREPARED_MARKET:context.market,LAYOUT_TEST_TEMP:temporary,TSX_TSCONFIG_PATH:config,JSON_STORAGE_DRIVER:'local',NODE_ENV:'test',CATALOG_LIVE_RATE_DISABLED:'1'},stdio:'inherit',timeout:60000});
    if(child.error)throw child.error;
    assert.equal(child.signal,null,'layout regression child did not exit normally');
    assert.equal(child.status,0,'layout regression child failed');
    // Keep the direct old-layout/poisoned-storage boundary checks above. The
    // leaf owns JSON-LD now, and its reviewed suite executes the actual page,
    // reader and shared storage fence for city, rollback cut and explicit edits.
    const leaf=spawnSync(process.execPath,['--import',loader,'--test','--test-concurrency=1',context.leafSuite],{
      cwd:context.runtime,env:{...inherited,JSON_STORAGE_DRIVER:'local',NODE_ENV:'test',CATALOG_LIVE_RATE_DISABLED:'1'},stdio:'inherit',timeout:60000});
    if(leaf.error)throw leaf.error;
    assert.equal(leaf.signal,null,'leaf regression child did not exit normally');
    assert.equal(leaf.status,0,'leaf regression child failed');
    await checkedRuntime(context.runtime,context.market);
  }finally{await fs.rm(temporary,{recursive:true,force:true});}
}
async function runLayoutRegression({runtime,market},ROOT,oldFile){
const relative=RELATIVE;
const runtimeImport=name=>import(pathToFileURL(path.join(runtime,name)).href);
const require=createRequire(path.join(runtime,'package.json'));
require('react').cache=fn=>fn;require('next/cache').unstable_cache=fn=>fn;
// The unchanged B4 tsconfig preserves JSX; plain tsx uses React's classic
// transform for that file. Supply the real React namespace, not a UI substitute.
globalThis.React=require('react');
await runtimeImport('tests/helpers/server-only-hook.mjs');
const oldLayout=(await import(pathToFileURL(oldFile).href)).default;
const newLayout=(await runtimeImport(relative)).default;
const {getJsonStorage}=await runtimeImport('apps/web/lib/data.ts');
const {readOfferDetailForPage}=await runtimeImport('apps/web/lib/catalog/offer-page-data.ts');
const {savedOfferIdentity,matchingSavedCalculation,getSavedOfferCalculation}=await runtimeImport('apps/web/lib/catalog/saved-offer-calculation.ts');
const {resetCatalogReadCachesForTests,currentOfferShardName}=await runtimeImport('apps/web/lib/catalog/storage.ts');
const fixture=await runtimeImport('tests/helpers/'+market+'-local-reader-fixture.mjs');
const reader=await runtimeImport('apps/web/lib/catalog/'+market+'-local-reader.ts');
const readOffer=reader[market==='green'?'readLocalGreenOffer':'readLocalGeorgiaOffer'];
const resetReader=reader[market==='green'?'resetLocalGreenReaderForTests':'resetLocalGeorgiaReaderForTests'];
const guard=reader[market==='green'?'greenLocalOfferGuard':'georgiaLocalOfferGuard'];
const writeFixture=fixture[market==='green'?'writeGreenFixtureGeneration':'writeGeorgiaFixtureGeneration'];
const acceptFixture=fixture[market==='green'?'acceptGreenFixture':'acceptGeorgiaFixture'];
const envKey='CATALOG_'+market.toUpperCase()+'_LOCAL_ROOT';
const idAt=n=>market==='green'?'green-'+n:fixture.georgiaFixtureId(n);
const digest=value=>createHash('sha256').update(value).digest('hex');
const savedKey=id=>'offer-calculations/'+digest(id)+'.json';
const call=(layout,id)=>layout({params:Promise.resolve({id}),children:'synthetic_child'});
const jsonLdRows=element=>{
  const walk=node=>!node?[]:Array.isArray(node)?node.flatMap(walk):typeof node==='object'&&node.props
    ?[...(node.type==='script'&&node.props.type==='application/ld+json'?[JSON.parse(node.props.dangerouslySetInnerHTML.__html)]:[]),...walk(node.props.children)]:[];
  return walk(element);
};
const jsonLd=element=>{const rows=jsonLdRows(element);assert.equal(rows.length,1);return rows[0];};
const assertDelegated=element=>{
  assert.deepEqual(jsonLdRows(element),[],'layout cannot publish an unqualified city/cut quote');
  const contains=node=>node==='synthetic_child'||(Array.isArray(node)?node.some(contains):Boolean(node&&typeof node==='object'&&node.props&&contains(node.props.children)));
  assert.ok(contains(element),'layout preserves the actual leaf child');
};
function recordFor(offer){
  return {version:'11111111-1111-4111-8111-111111111111',offerId:offer.id,identity:savedOfferIdentity(offer),
    savedAt:'2026-12-05T00:00:00.000Z',savedBy:'synthetic',draft:{year:'2024',engineCc:'1600',powerHp:'123',fuel:'petrol',deliveryCity:'Красноярск'},
    calculation:{totalRub:9999999,breakdown:[],customs:{status:'ready'}}};
}
async function prepared(t,count=40){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'b5-'+market+'-layout-'));
  const previous=process.env[envKey],previousCwd=process.cwd(),f=await writeFixture({after(){}},{root,count,fractionalRub:.4});
  await acceptFixture(root,f);process.env[envKey]=root;
  await fs.mkdir(path.join(root,'data'));process.chdir(root);
  t.after(async()=>{await resetReader();resetCatalogReadCachesForTests();if(previous===undefined)delete process.env[envKey];else process.env[envKey]=previous;process.chdir(previousCwd);await fs.rm(root,{recursive:true,force:true});});
  return {...f,root};
}
function forbidMutable(t,allowSavedReads=new Set()){
  const reads=[],writes=[],storage=getJsonStorage();let network=0;
  const actualRead=storage.readJsonWithMeta.bind(storage);
  t.mock.method(storage,'readJsonWithMeta',async(key,fallback)=>{reads.push(key);if(allowSavedReads.has(key))return actualRead(key,fallback);throw Error('layout_mutable_read_forbidden');});
  t.mock.method(storage,'writeJson',async key=>{writes.push(key);throw Error('layout_storage_write_forbidden');});
  t.mock.method(storage,'deleteJson',async key=>{writes.push(key);throw Error('layout_storage_write_forbidden');});
  t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('layout_network_forbidden');});
  return {reads,writes,network:()=>network};
}

test('old actual '+market+' layout reaches mutable saved lookup on the real prepared reader',async t=>{
  await prepared(t);const probe=await readOfferDetailForPage(idAt(27));assert.equal(probe.prepared,true);assert.ok(guard(probe.offer));
  const io=forbidMutable(t);await assert.rejects(call(oldLayout,idAt(27)),/layout_mutable_read_forbidden/);
  assert.deepEqual(io.reads,[savedKey(idAt(27))]);assert.deepEqual(io.writes,[]);assert.equal(io.network(),0);
});

test('new actual '+market+' layout never reads a matching saved record or reprices a prepared row',async t=>{
  const f=await prepared(t),id=idAt(27),before=await readOffer(id,'Красноярск'),record=recordFor(before.offer);
  assert.equal(matchingSavedCalculation(record,before.offer),record);
  const poison=path.join(f.root,'data',savedKey(id));await fs.mkdir(path.dirname(poison),{recursive:true});
  const raw=Buffer.from(JSON.stringify(record));await fs.writeFile(poison,raw);
  assert.deepEqual((await getJsonStorage().readJsonWithMeta(savedKey(id),null)).value,record);
  const io=forbidMutable(t,new Set([savedKey(id)]));
  await assert.rejects(call(oldLayout,id),/layout_mutable_read_forbidden/);
  assert.deepEqual(io.reads,[savedKey(id),'knowledge/management-vehicle-parameters/v1/current.json']);io.reads.length=0;
  for(const n of [4,5,27,40]){
    const detail=await readOfferDetailForPage(idAt(n));assert.equal(detail.prepared,true);assert.ok(guard(detail.offer));
    const priceProof=JSON.stringify(detail.offer);assertDelegated(await call(newLayout,idAt(n)));
    assert.equal(JSON.stringify(detail.offer),priceProof);
  }
  const after=await readOffer(id,'Красноярск');assert.deepEqual(after.offer,before.offer);
  assert.equal((await fs.readFile(poison)).equals(raw),true);
  assert.deepEqual(io.reads,[]);assert.deepEqual(io.writes,[]);assert.equal(io.network(),0);
});

test('new actual '+market+' layout delegates the quote to the leaf without the old missing-record lookup',async t=>{
  await prepared(t);const reads=[],storage=getJsonStorage();
  t.mock.method(storage,'readJsonWithMeta',async(key,fallback)=>{reads.push(key);assert.equal(key,savedKey(idAt(27)));return {found:false,value:fallback};});
  t.mock.method(globalThis,'fetch',async()=>{throw Error('layout_network_forbidden');});
  const prior=jsonLd(await call(oldLayout,idAt(27)));assert.deepEqual(reads,[savedKey(idAt(27))]);reads.length=0;
  assert.equal(prior['@type'],'Car');assertDelegated(await call(newLayout,idAt(27)));assert.deepEqual(reads,[]);
});

test('explicit edited '+market+' page reader still detaches preparation and keeps its saved-calculation entry',async t=>{
  await prepared(t);const edited=await readOfferDetailForPage(idAt(27),false,{market:market==='green'?'green':'georgia',city:'Красноярск'});
  assert.equal(edited.prepared,undefined);assert.equal(guard(edited.offer),undefined);
  const io=forbidMutable(t);await assert.rejects(getSavedOfferCalculation(edited.offer),/layout_mutable_read_forbidden/);
  assert.deepEqual(io.reads,[savedKey(idAt(27))]);assert.equal(io.network(),0);
});

for(const legacyMarket of ['europe'])test('actual legacy '+legacyMarket+' reader still reaches the same saved-calculation boundary in both layouts',async t=>{
  const id='111111111111111111111111',generationId='gen_layout_legacy_fixture';
  const offer={id,market:legacyMarket,sourceId:legacyMarket==='europe'?'mobile_de_open':'jpauc_japan_open',sourceOfferId:'123',offerType:'fixed',status:'active',make:'Toyota',model:'Corolla',
    year:2024,engineCc:1600,powerHp:123,fuel:'petrol',bodyType:'sedan',transmission:'automatic',drive:'fwd',totalRub:1234000,
    firstSeenAt:new Date().toISOString(),updatedAt:new Date().toISOString(),images:[],operational:{}};
  const values=new Map([
    ['catalog/manifest.json',{version:2,generationId,updatedAt:offer.updatedAt,markets:{[legacyMarket]:{count:1}}}],
    ['catalog/public/offers/'+currentOfferShardName(id)+'.json',{generationId,items:[offer]}],
    ['catalog-editorial/current.json',{revision:'0',entries:{}}],
    ['knowledge/management-vehicle-parameters/v1/current.json',{version:1,revision:'empty',models:{}}],
  ]),reads=[];
  resetCatalogReadCachesForTests();t.after(()=>resetCatalogReadCachesForTests());
  t.mock.method(getJsonStorage(),'readJsonWithMeta',async(key,fallback)=>{
    reads.push(key);if(key===savedKey(id))throw Error('legacy_saved_lookup_observed');
    assert.ok(values.has(key),'unexpected legacy read '+key);return {found:true,value:values.get(key)};
  });
  t.mock.method(globalThis,'fetch',async()=>{throw Error('layout_network_forbidden');});
  const detail=await readOfferDetailForPage(id);assert.equal(detail.prepared,undefined);assert.equal(detail.offer.id,id);
  for(const layout of [oldLayout,newLayout]){
    reads.length=0;await assert.rejects(call(layout,id),/legacy_saved_lookup_observed/);
    assert.ok(reads.includes(savedKey(id)));
  }
});

if(market==='green')test('AJ Japan keeps the saved lookup at a controlled reader boundary of both actual layout bodies',async t=>{
  // AJ's provider/request-context boundary is not exercised here. B4 deliberately
  // excludes old Japanese public shards, so inventing one would be a false test.
  // Only this reader dependency is supplied; both unchanged layout bodies and
  // the real saved-calculation/storage implementation execute normally.
  const directory=await fs.mkdtemp(path.join(ROOT,'japan-layout-boundary-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const offer={id:'ajes-stats-layout_fixture',market:'japan',sourceId:'ajes_japan_feed',sourceOfferId:'layout_fixture',offerType:'auction',
    make:'Toyota',model:'Corolla',year:2024,engineCc:1600,powerHp:123,fuel:'petrol',images:[],operational:{}};
  const boundary=path.join(directory,'reader.mjs');await fs.writeFile(boundary,'export const readOfferDetailForPage=async()=>('+JSON.stringify({offer,unavailable:false})+');\n');
  const originalImport='from "@/lib/catalog/offer-page-data";',io=forbidMutable(t);
  for(const [name,file]of [['old',oldFile],['new',path.join(runtime,relative)]]){
    const bytes=await fs.readFile(file,'utf8');assert.equal(bytes.split(originalImport).length,2);
    const target=path.join(directory,name+'.tsx');await fs.writeFile(target,bytes.replace(originalImport,'from '+JSON.stringify(pathToFileURL(boundary).href)+';'));
    const layout=(await import(pathToFileURL(target).href)).default;
    io.reads.length=0;await assert.rejects(call(layout,offer.id),/layout_mutable_read_forbidden/);assert.deepEqual(io.reads,[savedKey(offer.id)]);
  }
});

if(market==='green')test('accepted prepared China retains its existing saved-calculation behavior',async t=>{
  const helper=await runtimeImport('tests/helpers/china-pricing-worker-fixture.mjs');
  const {buildChinaPricingGeneration}=await runtimeImport('scripts/catalog-next/pricing-generation.mjs');
  const api=await runtimeImport('apps/web/lib/catalog/china-local-reader.ts');
  const f=await helper.fixture(t);f.options.generationId='gen_china_45349439965_1';
  const built=await buildChinaPricingGeneration(f.options);
  const values={CATALOG_CHINA_LOCAL_GENERATION_DIR:f.options.outputDirectory,CATALOG_CHINA_LOCAL_MANIFEST_SHA256:built.manifestSha256,CATALOG_CHINA_LOCAL_RUNTIME_SHA:built.manifest.runtimeSha};
  const previous=Object.fromEntries(Object.keys(values).map(key=>[key,process.env[key]]));Object.assign(process.env,values);
  t.after(async()=>{await api.resetLocalChinaReaderForTests();for(const key of Object.keys(values))if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];});
  const id=f.offers[0].id,detail=await readOfferDetailForPage(id);assert.equal(detail.prepared,true);assert.equal(detail.offer.market,'china');
  const io=forbidMutable(t);
  for(const layout of [oldLayout,newLayout]){io.reads.length=0;await assert.rejects(call(layout,id),/layout_mutable_read_forbidden/);assert.deepEqual(io.reads,[savedKey(id)]);}
});

if(market==='green')for(const neighbor of ['korea','uae'])test('accepted prepared '+neighbor+' retains its existing saved-calculation behavior',async t=>{
  const helper=await runtimeImport('tests/helpers/'+neighbor+'-local-reader-fixture.mjs');
  const api=await runtimeImport('apps/web/lib/catalog/'+neighbor+'-local-reader.ts');
  const capital=neighbor==='korea'?'Korea':'Uae',f=await helper[neighbor+'Fixture']({after(){}},{});
  const key='CATALOG_'+neighbor.toUpperCase()+'_LOCAL_ROOT',previous=process.env[key];process.env[key]=f.root;
  t.after(async()=>{await api['resetLocal'+capital+'ReaderForTests']();if(previous===undefined)delete process.env[key];else process.env[key]=previous;await fs.rm(f.root,{recursive:true,force:true});});
  const id=f.offers[0].id,detail=await readOfferDetailForPage(id);assert.equal(detail.prepared,true);assert.equal(detail.offer.market,neighbor);
  const io=forbidMutable(t);
  for(const layout of [oldLayout,newLayout]){io.reads.length=0;await assert.rejects(call(layout,id),/layout_mutable_read_forbidden/);assert.deepEqual(io.reads,[savedKey(id)]);}
});

}
if(process.env.PREPARED_LAYOUT_FIXTURE_CHILD==='1'){
  const context=await checkedRuntime(process.env.LAYOUT_RUNTIME_ROOT,process.env.LAYOUT_PREPARED_MARKET);
  const ROOT=process.env.LAYOUT_TEST_TEMP;
  assert.ok(ROOT&&path.isAbsolute(ROOT));
  assert.equal(await fs.realpath(ROOT),ROOT);
  const oldFile=path.join(ROOT,'old-layout.tsx');
  assert.deepEqual(await fs.readFile(oldFile),context.old,'temporary old layout differs from retained Git blob');
  await runLayoutRegression(context,ROOT,oldFile);
}else await wrapper();
