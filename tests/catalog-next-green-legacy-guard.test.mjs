import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('actual legacy Green entry checks durable native acceptance before source access and each publication write',()=>{
 const filename=fileURLToPath(new URL('../scripts/catalog-refresh-green-corner.mjs',import.meta.url));
 const script=String.raw`import fs from 'node:fs/promises';import vm from 'node:vm';import assert from 'node:assert/strict';
const source=await fs.readFile(process.argv[1],'utf8');
for(const mode of ['retired','unreadable','before_source','during_source','before_write','after_history','allowed']){
 const calls={guard:0,controls:0,storage:0,source:0,rates:0,writes:[],reports:0};let current;
 const boundary={retired:1,before_source:2,during_source:3,before_write:4,after_history:5};
 const guard=async()=>{calls.guard++;if(mode==='unreadable')throw Error('parser_state_read_failed');return calls.guard!==(boundary[mode]??-1);};
 const context=vm.createContext({fetch:async()=>{calls.source++;return {};},console:{log:()=>{} }});
 const storage={readJsonWithMeta:async()=>({found:true,etag:'"baseline"',value:{items:[]}}),
  writeJson:async(key,value)=>{calls.writes.push(key);if(key==='catalog/green-corner/current.json')current=value;},readJson:async()=>current};
 const modules={
  '../apps/web/lib/catalog/collection-controls.ts':{assertCollectionEnabled:async()=>{calls.controls++;}},
  './catalog-next/green-cycle-entry.mjs':{legacyGreenWriterAllowed:guard},
  './lib/akebono-green-source.mjs':{
   collectGreenInvoiceTerms:async request=>{await request('https://akebono.world/auto/calculator');return {cifFreightJpy:74000,paymentQuote:{}};},
   collectGreenCorner:async({request})=>{await request('https://akebono.world/graphql/catalog/open');return {total:0};}},
  './lib/green-refresh-snapshot.mjs':{prepareGreenRefresh:()=>({items:[],missingPhotos:0,reusedPhotos:0,identityConflicts:0,outsideInventoryPolicy:0})},
  '../apps/web/lib/data.ts':{getJsonStorage:()=>{calls.storage++;return storage;}},
  '../apps/web/lib/catalog/rates.ts':{convertToRub:async()=>{calls.rates++;return 1;}},
  'node:fs/promises':{default:{writeFile:async()=>{calls.reports++;}}}
 };
 const entry=new vm.SourceTextModule(source,{context,identifier:'legacy-green-entry'});
 await entry.link(async name=>{assert(Object.hasOwn(modules,name),'unexpected dependency '+name);const exports=modules[name];
  return new vm.SyntheticModule(Object.keys(exports),function(){for(const [key,value] of Object.entries(exports))this.setExport(key,value);},{context,identifier:name});});
 let error;try{await entry.evaluate();}catch(value){error=value.message;}
 if(mode==='allowed'){
  assert.equal(error,undefined);assert.equal(calls.source,2);assert.equal(calls.rates,1);assert.equal(calls.reports,1);
  assert.equal(calls.writes.length,3);assert.equal(calls.writes[1],'catalog/green-corner/current.json');
  assert.equal(calls.writes[2],'catalog/operations/markets/green.json');
 }else{
  assert.equal(error,mode==='unreadable'?'parser_state_read_failed':'green_legacy_writer_retired');assert.equal(calls.reports,0);
  assert.equal(calls.writes.length,mode==='after_history'?1:0);
  assert(!calls.writes.includes('catalog/green-corner/current.json'));assert(!calls.writes.includes('catalog/operations/markets/green.json'));
  if(['retired','unreadable'].includes(mode))assert.deepEqual([calls.controls,calls.storage,calls.source,calls.rates],[0,0,0,0]);
  if(mode==='before_source')assert.deepEqual([calls.source,calls.rates],[0,0]);
  if(mode==='during_source')assert.deepEqual([calls.source,calls.rates],[1,0]);
 }
}
console.log('PASS');`;
 const result=spawnSync(process.execPath,['--no-warnings','--experimental-vm-modules','--input-type=module','-e',script,filename],{encoding:'utf8',timeout:30000});
 assert.equal(result.status,0,result.stdout+'\n'+result.stderr);assert.equal(result.stdout.trim(),'PASS');
});
