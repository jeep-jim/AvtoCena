// Replay private site data on an isolated runner. Only anonymous totals
// leave this process. Never start a live market reader or write site data.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {restoreReleaseEncyclopedia} from './restore-calculation-index.mjs';
const dep=async p=>{const m=await import(p);return {...m.default,...m};};
const {ensureSharedChassis}=await dep('../../apps/web/lib/encyclopedia/shared-chassis-startup.ts');
const {ajesQuery,ajesSourceCacheSql}=await dep('../../apps/web/lib/catalog/ajes-query.ts');
const {ajesQueryCacheLocation,retainedAjesQueryEntries}=await dep('../../apps/web/lib/catalog/ajes-query-cache.ts');
const {getJsonStorage}=await dep('../../apps/web/lib/data.ts');
const {readCalculationIndex,resetCalculationIndexForTests,applyEncyclopediaCalculation}=await dep('../../apps/web/lib/encyclopedia/calculation-index.ts');
const {enrichJapanDrive}=await dep('../../apps/web/lib/catalog/japan-drive.ts');
const {GREEN_CORNER_SOURCE}=await dep('../../apps/web/lib/catalog/green-corner-contract.ts');
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'chassis-check-')),cwd=process.cwd();
const check=(v,code)=>{if(!v)throw Error('chassis_'+code);};
try{
 const store=getJsonStorage();
 check(store.driver==='object','object_required');
 const expected='bf2c72cb7a260ef093c0a43c2b0dad9c4c9094a4d6dc3811dd0d7f7626b0d72b';
 const release='83ff17075e9188dcf227c8752dc064248d5f42e0';
 const root='apps/web/lib/encyclopedia/',name='shared-chassis-revision.json';
 const pin=JSON.parse(await fs.readFile(root+name,'utf8'));
 const sourceKey='knowledge/encyclopedia/v1/shared-chassis-drive/revisions/'+pin.sha256+'.json';
 const allowed=new Set([sourceKey,'knowledge/encyclopedia/calculation-indexes/'+expected+'.json',
  'knowledge/encyclopedia/calculation-releases/'+release+'.json']);
 const readOnly={readJson:(key,other)=>{check(allowed.has(key),'scope');return store.readJson(key,other);}};
 await fs.mkdir(path.join(dir,root),{recursive:true});
 for(const file of [name,'calculation-index.ts'])await fs.copyFile(root+file,path.join(dir,root,file));
 const restored=await restoreReleaseEncyclopedia(readOnly,dir,release);
 check(restored===expected,'index_binding');
 // Model the host's existing bind. A cold container has only the calculation
 // index. Both the preparation and cold-start paths must produce identical bytes.
 const rootData=path.join(dir,'data'),file=path.join(rootData,'knowledge/encyclopedia/shared-chassis-'+pin.sha256+'.json');
 const prior=await fs.readFile(file);
 await fs.unlink(file);
 let loads=0;
 const cold={driver:'object',readJson(key,fallback){
  check(key===sourceKey&&++loads===1,'unexpected_read');
  return readOnly.readJson(key,fallback);
 }};
 await ensureSharedChassis(rootData,pin,cold);
 await ensureSharedChassis(rootData,pin,cold);
 check(loads===1&&prior.equals(await fs.readFile(file))&&((await fs.stat(file)).mode&0o777)===0o600,'cold_restore');
 process.chdir(dir);resetCalculationIndexForTests();
 const index=readCalculationIndex();
 check(index?.digest===expected,'live_index');
 const snapshot=JSON.parse(await fs.readFile('data/knowledge/encyclopedia/shared-chassis-'+pin.sha256+'.json','utf8'));
 const markets=[...['china','korea','uae','europe','georgia'].map(market=>({market,sourceId:'prepared_fixture'})),
  {market:'japan',sourceId:'ajes_japan_feed'},{market:'japan',sourceId:GREEN_CORNER_SOURCE}];
 const results=[];
 for(const target of markets){
  let matched=0,blocked=0,unknown=0,extra=0,mismatches=0,awd=0;
  for(const {make,model,year,chassisCode,drive,status} of snapshot.rows){
   const offer={...target,make,model,year,operational:{chassisCode},totalRub:1000000};
   const original=target.sourceId==='ajes_japan_feed'?enrichJapanDrive(offer,index):offer;
   const out=applyEncyclopediaCalculation(original,index);
   check(!offer.drive&&offer.totalRub===1000000,'mutation');
   if(drive){
    if(drive!==out.drive)mismatches++;else {matched++;if(drive==='awd')awd++;}
   }else if(status==='review'){
    if(out.drive)mismatches++;else blocked++;
   }else if(out.drive)extra++;
   else unknown++;
  }
  results.push({market:target.sourceId===GREEN_CORNER_SOURCE?'green':target.market,matched,awd,blocked,unknown,extra,mismatches});
 }
 console.log('SHARED_CHASSIS_REPLAY',JSON.stringify({sha:pin.sha256,groups:snapshot.rows.length,results}));
 check(results.every(v=>!v.mismatches&&!v.extra),'inconsistent_results');
 console.log('SHARED_CHASSIS_STARTUP',JSON.stringify({loads,warmReads:0,verified:true}));
 // Measure existing site coverage separately from the chassis dictionary.
 // Only the hash of a query built by the catalog can bind a saved response.
 // No source client or vehicle request is constructed. Entries of other
 // filters are excluded even when they refer to the same model or chassis.
 const stats='catalog/partner-cache/ajes/queries/',entries=new Map(),lots=new Map();
 const hashFor=q=>ajesQueryCacheLocation(ajesSourceCacheSql(ajesQuery(q,index).sql)).hash;
 for(let i=0;i<128;i+=8){
  const slots=await Promise.all(Array.from({length:8},(_,j)=>store.readJson(stats+(i+j)+'.json',null)));
  for(const slot of slots)for(const {hash,value:v} of retainedAjesQueryEntries(slot)){
   if(!Array.isArray(v.items)||!Number.isSafeInteger(v.page)||v.page<1||v.page>1000000
      ||v.stale||v.partial||!Number.isFinite(Date.parse(v.observedAt)))continue;
   if(v.pageSize===48&&v.schemaVersion===2&&Number.isSafeInteger(v.received)&&v.received>=0&&v.received<=48
      &&v.items.length===v.received&&v.items.every(lot=>lot.table==='stats'&&/^[A-Za-z0-9_-]{1,64}$/.test(lot.id||''))
      &&hash===hashFor({table:'stats',drive:'awd',page:v.page,pageSize:48}))entries.set(v.page,v);
   for(const lot of v.items){
    if(lot.table!=='stats'||!lot.id)continue;
    const latest=lots.get(lot.id);
    if(!latest||latest.at<Date.parse(v.observedAt))lots.set(lot.id,{lot,at:Date.parse(v.observedAt)});
   }
  }
 }
 const count=retainedAjesQueryEntries(await store.readJson(stats+'counts/overall.json',null))
   .find(x=>x.hash===hashFor({table:'stats',drive:'awd',aggregate:'count'}))?.value;
 const now=Date.now();
 const fresh=at=>now>=at&&now-at<1800000;
 const rawTotal=Number.isSafeInteger(count?.total)&&!count.partial&&!count.stale?count.total:null;
 const current=new Set();
 let withCode=0,known=0,fromChassis=0;
 for(const {lot,at} of lots.values()){
  if(!fresh(at))continue;
  current.add(lot.id);
  if(lot.chassisCode)withCode++;
  const sample={market:'japan',sourceId:'ajes_japan_feed',make:lot.make,model:lot.model,year:lot.year,trim:lot.trim,
    chassisCode:lot.chassisCode,operational:{raw:{sourceDrive:lot.sourceDrive}}};
  const resolved=enrichJapanDrive(sample,index,lot.info);
  if(resolved.drive)known++;
  if(resolved.operational.driveEvidence?.source?.startsWith('encyclopedia_'))fromChassis++;
 }
 let prefixRows=0,prefixPages=0;
 for(let n=1;n<=entries.size;n++){
  const batch=entries.get(n);
  if(!batch||!fresh(Date.parse(batch.observedAt)))break;
  prefixRows+=batch.received;prefixPages++;
  if(batch.received<48)break;
 }
 console.log('JAPAN_SITE_ONLY_COVERAGE',JSON.stringify({asOf:new Date(now).toISOString(),
  currentUniqueAllSelections:current.size,withCode,known,fromChassis,
  rawTotal,rawTotalFresh:rawTotal!==null&&fresh(Date.parse(count.observedAt)),
  prefixPages,prefixRows,visiblePageSize:24,providerRequests:0}));
} catch(error){
 console.error(/^(?:chassis|live_encyclopedia|shared_chassis)_[a-z_]+$/.test(error?.message)?error.message:'chassis_restore_or_input_error');
 process.exitCode=1;
}finally{
 process.chdir(cwd);await fs.rm(dir,{recursive:true,force:true});
}
