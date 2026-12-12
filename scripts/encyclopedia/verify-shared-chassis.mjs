// Replay private site data on an isolated runner. Only anonymous totals
// leave this process. Never start a live market reader or write site data.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {restoreReleaseEncyclopedia} from './restore-calculation-index.mjs';
const dep=async p=>{const m=await import(p);return {...m.default,...m};};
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
} catch(error){
 console.error(/^(?:chassis|live_encyclopedia|shared_chassis)_[a-z_]+$/.test(error?.message)?error.message:'chassis_restore_or_input_error');
 process.exitCode=1;
}finally{
 process.chdir(cwd);await fs.rm(dir,{recursive:true,force:true});
}
