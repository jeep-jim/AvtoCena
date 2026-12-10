import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT=fileURLToPath(new URL('../',import.meta.url));

test('a separately bound model-search source inherits all four Japan fixture suites and both authentic live reports',()=>{
  // Load the actual validator graph with only its dormant binding substituted.
  // These synthetic values exercise admission predicates; they are never saved
  // as release evidence or installed in the real controller module graph.
  const script=String.raw`
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import * as frozen from './scripts/catalog-next/europe-model-search-binding.mjs';
import * as projection from './scripts/catalog-next/europe-model-search-pricing-projection.mjs';
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const before={...projection.EUROPE_MODEL_SEARCH_PRICING_BASELINES,'apps/web/components/catalog/VehicleModelSearch.tsx':'b'.repeat(64)};
const rows=Object.keys(before).sort().map(path=>({path,beforeMode:'100644',beforeSha256:before[path],afterMode:'100644',afterSha256:'c'.repeat(64)}));
const exact={version:1,kind:'europe-model-search-source-v1',retainedRuntime:frozen.EUROPE_MODEL_SEARCH_RETAINED_RUNTIME,
  runtimeSha:'a'.repeat(40),runtimeTree:'d'.repeat(40),runtimeDiffSha256:'e'.repeat(64),manifestSha256:hash(JSON.stringify(rows)),files:rows.length};
const retained=frozen.EUROPE_MODEL_SEARCH_RETAINED_SERVING_PLAN;
const binding={...frozen,EUROPE_MODEL_SEARCH_EXACT_SOURCE_PROOF:exact,EUROPE_MODEL_SEARCH_RUNTIME:exact.runtimeSha,
  EUROPE_MODEL_SEARCH_REVIEWED_FILES:rows,EUROPE_MODEL_SEARCH_ALLOWED_PATHS:rows.map(row=>row.path),
  EUROPE_MODEL_SEARCH_RETAINED_IMAGE:'sha256:'+'9'.repeat(64),
  EUROPE_MODEL_SEARCH_PRICING_FILES:[...new Set([...retained.pricingToServingFiles,...rows.map(row=>row.path)])].sort(),
  EUROPE_MODEL_SEARCH_PRICING_DIFF:'f'.repeat(64)};
const context=vm.createContext({Buffer,URL,URLSearchParams,TextDecoder,TextEncoder,structuredClone,console,process,setTimeout,clearTimeout});
const base=pathToFileURL(process.cwd()+'/');
const substituted=new URL('scripts/catalog-next/europe-model-search-binding.mjs',base).href;
const cache=new Map();
async function moduleFor(identifier){
  if(cache.has(identifier))return cache.get(identifier);
  const pending=(async()=>{
    if(identifier===substituted||identifier.startsWith('node:')){
      const exports=identifier===substituted?binding:await import(identifier);
      return new vm.SyntheticModule(Object.keys(exports),function(){for(const key of Object.keys(exports))this.setExport(key,exports[key]);},{context,identifier});
    }
    assert(identifier.startsWith(base.href),identifier);
    if(identifier===new URL('scripts/catalog-next/catalog-brand-model-retained-plan.json',base).href||
       identifier===new URL('scripts/catalog-next/catalog-rail-retained-plan.json',base).href){
      const value=JSON.parse(fs.readFileSync(fileURLToPath(identifier),'utf8'));
      return new vm.SyntheticModule(['default'],function(){this.setExport('default',value);},{context,identifier});
    }
    return new vm.SourceTextModule(fs.readFileSync(fileURLToPath(identifier),'utf8'),{context,identifier,
      initializeImportMeta(meta){meta.url=identifier;}});
  })();
  cache.set(identifier,pending);return pending;
}
const root=new vm.SourceTextModule(
  "export * as search from './scripts/catalog-next/europe-model-search-code-scope.mjs';\n"+
  "export * as gallery from './scripts/catalog-next/georgia-gallery-code-scope.mjs';\n"+
  "export * as pageFill from './scripts/catalog-next/japan-drive-page-fill-code-family.mjs';\n"+
  "export * as browser from './scripts/catalog-next/japan-drive-page-fill-europe-code-browser.mjs';\n"+
  "export * as fixtures from './tests/helpers/japan-drive-page-fill-europe-fixture.mjs';\n",
  {context,identifier:new URL('synthetic-search-japan.mjs',base).href});
await root.link((specifier,referencing)=>moduleFor(specifier.startsWith('node:')?specifier:new URL(specifier,referencing.identifier).href));
await root.evaluate();
const {search,gallery,pageFill,browser,fixtures}=root.namespace;
const plan={...retained,...Object.fromEntries(['runtimeSha','runtimeTree','runtimeDiffSha256','retainedRuntime'].map(key=>[key,exact[key]])),
  runtimeFiles:rows.map(row=>row.path),pricingToServingFiles:binding.EUROPE_MODEL_SEARCH_PRICING_FILES,
  pricingToServingDiffSha256:binding.EUROPE_MODEL_SEARCH_PRICING_DIFF};
assert.equal(search.isEuropeModelSearchProfile(plan),true);
assert.equal(gallery.isJapanSharedLinksFamilyProfile(plan),true);
assert.equal(gallery.isJapanDriveFamilyProfile(plan),true);
assert.equal(pageFill.isJapanDrivePageFillProfile(plan),true);
function rebound(value){
  if(Array.isArray(value))return value.map(rebound);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,
    key==='runtimeSha'?exact.runtimeSha:key==='runtimeTree'?exact.runtimeTree:key==='reviewedManifestSha256'?exact.manifestSha256:rebound(item)]));
  return value;
}
const proof=rebound(fixtures.nativeMetadata.fixtures.japan);
assert.equal(browser.japanDrivePageFillEuropeFixtureProofPassed(proof,plan),true);
for(const key of ['japanSharedLinksFixtures','japanDriveFixtures','japanDriveCountFixtures','japanDrivePageFillFixtures']){
  const missing=structuredClone(proof);delete missing[key];assert.equal(browser.japanDrivePageFillEuropeFixtureProofPassed(missing,plan),false,key);
  const stale=structuredClone(proof);stale[key].runtimeSha=retained.runtimeSha;
  assert.equal(browser.japanDrivePageFillEuropeFixtureProofPassed(stale,plan),false,key);
}
const corrupted=structuredClone(proof);corrupted.japanDrivePageFillFixtures.pagination.report.checks.knownBeforeUnknown=false;
assert.equal(browser.japanDrivePageFillEuropeFixtureProofPassed(corrupted,plan),false);
const shared=fixtures.sharedLive(),drive=fixtures.driveLive();shared.release=exact.runtimeSha;drive.release=exact.runtimeSha;
const liveBinding={...fixtures.binding,runtimeSha:exact.runtimeSha};
const evidence=(a=shared,b=drive)=>fixtures.evidence(a,b);
assert.equal(browser.japanDrivePageFillEuropeLiveEvidencePassed(evidence(),liveBinding),true);
for(const name of ['japanSharedLinks','japanDrive'])for(const suffix of ['Required','Report','ReportSha256']){
  const missing=evidence();delete missing[name+suffix];
  assert.equal(browser.japanDrivePageFillEuropeLiveEvidencePassed(missing,liveBinding),false,name+suffix);
}
for(const mutate of [value=>value.queries[0].sourcePageSize=47,value=>value.queries[0].total=24,
  value=>value.continuation.retainedPrefix=false,value=>value.ownerScenarioPassed=false]){
  const changed=structuredClone(drive);mutate(changed);
  assert.equal(browser.japanDrivePageFillEuropeLiveEvidencePassed(evidence(shared,changed),liveBinding),false);
}
assert.equal(browser.japanDrivePageFillEuropeLiveEvidencePassed(evidence(),{...liveBinding,oracleSha256:'0'.repeat(64)}),false);
assert.equal(browser.japanDrivePageFillEuropeLiveEvidencePassed(evidence(),{...liveBinding,runtimeSha:retained.runtimeSha}),false);
console.log('PASS');`;
  const result=spawnSync('node',['--experimental-vm-modules','--input-type=module','-e',script],{cwd:ROOT,encoding:'utf8',timeout:20000});
  assert.equal(result.status,0,result.stderr||result.stdout);assert.equal(result.stdout.trim(),'PASS');
});
