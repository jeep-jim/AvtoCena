import assert from 'node:assert/strict';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {assertLegacyGeorgiaPublicationAllowed} from '../scripts/lib/legacy-georgia-publication-guard.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const entries=[
 ['catalog-publish-market.mjs','CATALOG_REBUILD_MARKETS'],
 ['catalog-publish-raw-market.mjs','CATALOG_REBUILD_MARKETS'],
 ['catalog-live-recovery-publish.mjs','RECOVERY_PUBLISH_MARKET'],
 ['catalog-live-recovery-publish-batch.mjs','RECOVERY_BATCH_MARKETS'],
 ['catalog-live-recovery-publish-batch-stable.mjs','RECOVERY_BATCH_MARKETS'],
 ['catalog-publish-fresh.mjs','CATALOG_REBUILD_MARKETS'],
 ['catalog-publish-source-scale.mjs','CATALOG_REBUILD_MARKETS'],
 ['catalog-replace-georgia-atomic.mjs',null],
];

test('Georgia legacy retirement rejects explicit targets while preserving neighboring target policy',()=>{
 for(const value of ['georgia','china,georgia',' GEORGIA ',['korea','georgia']])
  assert.throws(()=>assertLegacyGeorgiaPublicationAllowed(value),/^Error: legacy_georgia_publication_retired$/);
 for(const value of [undefined,'','china,korea,japan,uae,europe',['china','korea']])
  assert.doesNotThrow(()=>assertLegacyGeorgiaPublicationAllowed(value));
});

for(const [file,key]of entries)test(file+' rejects actual Georgia invocation before source, storage or rates',()=>{
 const result=spawnSync(process.execPath,['--import','tsx','--import','./tests/helpers/offline-fetch.mjs','scripts/'+file],
  {cwd:root,env:{PATH:process.env.PATH,JSON_STORAGE_DRIVER:'object',YC_OBJECT_STORAGE_ENDPOINT:'https://storage.invalid',
   YC_OBJECT_STORAGE_BUCKET:'fixture',YC_OBJECT_STORAGE_ACCESS_KEY_ID:'fixture',YC_OBJECT_STORAGE_SECRET_ACCESS_KEY:'fixture',
   ...(key?{[key]:'georgia'}:{})},encoding:'utf8',timeout:30000,maxBuffer:1024*1024});
 assert.equal(result.error,undefined);assert.equal(result.signal,null);assert.equal(result.status,1);
 assert.match(result.stderr,/Error: legacy_georgia_publication_retired/);
 assert.doesNotMatch(result.stdout+result.stderr,/test_live_fetch_blocked|fixture_after_guard/);
});

test('actual legacy bodies reject default all-market selections before IO and allow explicit neighboring targets',()=>{
 const script=String.raw`
import fs from 'node:fs/promises';import vm from 'node:vm';import assert from 'node:assert/strict';
import {assertLegacyGeorgiaPublicationAllowed} from './scripts/lib/legacy-georgia-publication-guard.mjs';
import {assertLegacyUaePublicationAllowed} from './scripts/lib/legacy-uae-publication-guard.mjs';
import {assertLegacyEuropePipelineAllowed} from './scripts/lib/legacy-europe-pipeline-guard.mjs';
const entries=JSON.parse(process.argv[1]);
for(const [file,key]of entries)for(const target of ['georgia','china, GEORGIA ',undefined,'',' , ','china']){
 const source=await fs.readFile('scripts/'+file,'utf8'),calls={io:0,dynamic:[]};
 const env=key&&target!==undefined?{[key]:target}:{};
 const fail=()=>{calls.io++;throw Error('unexpected_io');};
 const inert=new Proxy(fail,{get:()=>fail});
 const context=vm.createContext({process:{env},console:{log:fail,error:fail},fetch:fail,URL,Buffer,TextEncoder,setTimeout:fail});
 const declarations=[...source.matchAll(/^import\s+([\s\S]*?)\s+from\s+(['"])([^'"]+)\2\s*;/gm)];
 const actual={assertLegacyGeorgiaPublicationAllowed,assertLegacyUaePublicationAllowed,assertLegacyEuropePipelineAllowed};
 const module=(names,values={})=>new vm.SyntheticModule(names,function(){
  for(const name of names)this.setExport(name,values[name]??actual[name]??inert);
 },{context});
 const entry=new vm.SourceTextModule(source,{context,importModuleDynamically:async name=>{
  calls.dynamic.push(name);
  if(name.endsWith('/runtime-config.ts')){
   const config=module(['PUBLIC_CATALOG_MARKETS','CATALOG_DAILY_TARGET_PER_MARKET'],
    {PUBLIC_CATALOG_MARKETS:['china','japan','korea','uae','europe','georgia'],CATALOG_DAILY_TARGET_PER_MARKET:100000});
   await config.link(()=>assert.fail('config has no imports'));await config.evaluate();return config;
  }
  throw Error('fixture_after_guard');
 }});
 await entry.link(name=>{
  const names=new Set();
  for(const declaration of declarations.filter(row=>row[3]===name)){
   const binding=declaration[1].trim(),named=binding.match(/\{([^}]+)\}/);
   if(named)for(const item of named[1].split(',').map(value=>value.trim()).filter(Boolean))names.add(item.split(/\s+as\s+/)[0]);
   if(!binding.startsWith('{')&&!binding.startsWith('*'))names.add('default');
  }
  assert(names.size,'unmapped static import '+name);return module([...names]);
 });
 let error;try{await entry.evaluate();}catch(value){error=value.message;}
 const fixed=key===null,allDefault=/publish-(?:fresh|source-scale)\.mjs$/.test(file)&&(!target||!target.replace(/[ ,]/g,''));
 const batchDefault=file.includes('publish-batch')&&!target;
 const retired=fixed||String(target??'').toLowerCase().includes('georgia')||allDefault||batchDefault;
 assert.equal(error,retired?(batchDefault&&!fixed?'legacy_uae_publication_retired':'legacy_georgia_publication_retired'):'fixture_after_guard',file+':'+target);
 assert.equal(calls.io,0,file+':'+target);
 if(retired)assert.deepEqual(calls.dynamic,allDefault&&!fixed?['../apps/web/lib/catalog/runtime-config.ts']:[],file+':'+target);
}
console.log('PASS');`;
 const result=spawnSync(process.execPath,['--no-warnings','--experimental-vm-modules','--input-type=module','-e',script,JSON.stringify(entries)],
  {cwd:root,encoding:'utf8',timeout:30000,maxBuffer:1024*1024});
 assert.equal(result.status,0,result.stdout+'\n'+result.stderr);assert.equal(result.stdout.trim(),'PASS');
});
