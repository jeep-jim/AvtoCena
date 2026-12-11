// Synthetic source/proof guard examples; actual Chrome remains a native gate.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as speed from '../scripts/catalog-next/japan-drive-speed-code-scope.mjs';
import {brandModelFixtureSourceHashes} from '../scripts/catalog-next/catalog-brand-model-code-scope.mjs';
import {CATALOG_BRAND_MODEL_FIXTURE_SOURCE_HASHES as previousHashes} from '../scripts/catalog-next/catalog-brand-model-binding.mjs';
import {catalogBrandModelFixtureProofPassed,catalogBrandModelRailReportPassed} from '../scripts/catalog-next/catalog-brand-model-code-browser.mjs';
import {plan as priorPlan,fixtureProof,railReport} from './helpers/catalog-brand-model-fixture.mjs';

const exact=speed.JAPAN_DRIVE_SPEED_EXACT_SOURCE_PROOF;
const plan={...speed.JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN,
 ...Object.fromEntries(['retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256'].map(key=>[key,exact[key]])),
 runtimeFiles:speed.JAPAN_DRIVE_SPEED_CODE_PATHS,pricingToServingDiffSha256:speed.JAPAN_DRIVE_SPEED_PRICING_DIFF,
 pricingToServingFiles:speed.JAPAN_DRIVE_SPEED_PRICING_FILES};
const filter='apps/web/components/catalog/CatalogFilters.tsx';
const proof=()=>({...fixtureProof(),runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
 reviewedManifestSha256:exact.manifestSha256,sourceHashes:{...speed.JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES}});
const rail=()=>({...railReport(),sourceSha:plan.runtimeSha,sourceHashes:{...speed.JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES}});
function host(payload){
 const code=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin)
proofs=[bool(m.japan_drive_speed_fixture_passed(x,v['plan'])) for x in v.get('proofs',[])]
bindings=[]
for hashes in v.get('maps',[]):
 m.JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES=hashes
 bindings.append(bool(m.japan_drive_speed_binding_ready()))
print(json.dumps({'proofs':proofs,'bindings':bindings}))`;
 const value=spawnSync('python3',['-I','-B','-c',code,fileURLToPath(new URL('../scripts/catalog-next/release-host.py',import.meta.url))],
  {encoding:'utf8',timeout:20000,input:JSON.stringify({plan,...payload})});
 assert.equal(value.status,0,value.stderr||value.stdout);return JSON.parse(value.stdout);
}

test('speed rail source map selects reviewed new filters while historical source/proof remains unchanged',()=>{
 assert.ok(speed.isJapanDriveSpeedProfile(plan));
 assert.equal(brandModelFixtureSourceHashes(plan),speed.JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES);
 assert.equal(brandModelFixtureSourceHashes(priorPlan),previousHashes);
 assert.equal(brandModelFixtureSourceHashes(speed.JAPAN_DRIVE_SPEED_RETAINED_SERVING_PLAN),previousHashes);
 const changed=speed.JAPAN_DRIVE_SPEED_REVIEWED_FILES.find(row=>row.path===filter);
 assert.equal(previousHashes[filter],changed.beforeSha256);
 assert.equal(speed.JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES[filter],changed.afterSha256);
 assert.notEqual(changed.beforeSha256,changed.afterSha256);
 assert.deepEqual(Object.keys(speed.JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES).sort(),Object.keys(previousHashes).sort());
 for(const [file,digest] of Object.entries(previousHashes))if(file!==filter)assert.equal(speed.JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES[file],digest);
 assert.ok(catalogBrandModelFixtureProofPassed(proof(),plan));
 assert.ok(catalogBrandModelRailReportPassed(rail(),plan));
 assert.ok(catalogBrandModelFixtureProofPassed(fixtureProof(),priorPlan));
 assert.ok(catalogBrandModelRailReportPassed(railReport(),priorPlan));
});

test('old filters cannot be relabelled as the speed runtime in either raw rail report or JS/Python fixture proof',()=>{
 const good=proof(),cases=[good],rawCases=[rail()],change=fn=>{
  const value=structuredClone(good),raw=rail();fn(value);fn(raw);cases.push(value);rawCases.push(raw);
 };
 change(value=>{value.sourceHashes[filter]=previousHashes[filter];});
 change(value=>{value.sourceHashes[filter]='0'.repeat(64);});
 change(value=>{delete value.sourceHashes[filter];});
 change(value=>{value.sourceHashes['unreviewed.ts']='a'.repeat(64);});
 change(value=>{value.sourceHashes['apps/web/components/catalog/BrandLogoRail.tsx']='f'.repeat(64);});
 const expected=cases.map((_,index)=>index===0);
 assert.deepEqual(cases.map(value=>catalogBrandModelFixtureProofPassed(value,plan)),expected);
 assert.deepEqual(rawCases.map(value=>catalogBrandModelRailReportPassed(value,plan)),expected);
 assert.deepEqual(host({proofs:cases}).proofs,expected);
 assert.equal(catalogBrandModelFixtureProofPassed(good,priorPlan),false);
 assert.equal(catalogBrandModelFixtureProofPassed(fixtureProof(),plan),false);
 assert.equal(catalogBrandModelRailReportPassed({...rail(),buildOnly:true},plan),false);
 assert.equal(catalogBrandModelRailReportPassed({...rail(),cases:rail().cases.slice(1)},plan),false);
});

test('fixture source pins are closed over the immutable source manifest in JS and Python binding guards',async()=>{
 const good=speed.JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES,maps=[good,previousHashes,
  {...good,[filter]:'0'.repeat(64)},Object.fromEntries(Object.entries(good).filter(([file])=>file!==filter)),
  {...good,'unreviewed.ts':'a'.repeat(64)},null];
 const bindingUrl=new URL('../scripts/catalog-next/japan-drive-speed-binding.mjs',import.meta.url);
 const scopeUrl=new URL('../scripts/catalog-next/japan-drive-speed-code-scope.mjs',import.meta.url);
 const bindingRaw=await fs.readFile(bindingUrl,'utf8'),scopeRaw=await fs.readFile(scopeUrl,'utf8');
 const line=/^export const JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES=.*;$/m;
 assert.equal((bindingRaw.match(new RegExp(line.source,'gm'))||[]).length,1);
 const observed=[];
 for(const value of maps){
  const altered=bindingRaw.replace(line,'export const JAPAN_DRIVE_SPEED_FIXTURE_SOURCE_HASHES='+JSON.stringify(value)+';');
  const replacement='data:text/javascript;base64,'+Buffer.from(altered).toString('base64');
  const scope=scopeRaw.replace(/(from\s+['"])(\.\.?\/[^'"]+)(['"])/g,(_all,left,name,right)=>
   left+(name==='./japan-drive-speed-binding.mjs'?replacement:new URL(name,scopeUrl).href)+right);
  const module=await import('data:text/javascript;base64,'+Buffer.from(scope).toString('base64'));
  observed.push(module.japanDriveSpeedBindingReady());
 }
 const expected=maps.map((_,index)=>index===0);
 assert.deepEqual(observed,expected);
 assert.deepEqual(host({maps}).bindings,expected);
});
