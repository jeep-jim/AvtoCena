// Coverage-only mode uses the same storage reader as the saved chassis check.
// No page loader, site HTTP requests, per-lot output or changes to stored data.
import {readFileSync} from 'node:fs';
const mode=JSON.parse(readFileSync(new URL('../../.github/market-runs/japan-drive-saved-check.json',import.meta.url),'utf8')).mode;
const moduleValue=async path=>{const m=await import(path);return {...m.default,...m};};
const {getJsonStorage}=await moduleValue('../../apps/web/lib/data.ts');
if(mode==='coverage-only'){
 const storage=getJsonStorage();
 const root='catalog/partner-cache/ajes/queries/';
 const scanAt=Date.now();
 const fresh=v=>!v?.partial&&!v?.stale&&scanAt>=Date.parse(v?.observedAt)&&scanAt-Date.parse(v?.observedAt)<1800000;
 const scalar=(await storage.readJson(root+'counts/overall.json',null))?.value;
 const ids=new Set(),current=new Set();
 const audit={asOf:new Date(scanAt).toISOString(),buckets:0,listEntries:0,freshListEntries:0,
  censusEntries:0,freshCensusEntries:0,chassisEntries:0,freshChassisEntries:0,
  overallSlotRawTotal:Number.isSafeInteger(scalar?.total)?scalar.total:null,
  overallSlotObservedAt:Number.isFinite(Date.parse(scalar?.observedAt))?new Date(scalar.observedAt).toISOString():null,
  overallSlotFresh:fresh(scalar)};
 const files=[];
 for(let i=0;i<128;i++){
  files.push(i+'.json','counts/census-'+i+'.json');
  if(i<16)files.push('directories/chassis-'+i+'.json');
 }
 for(let start=0;start<files.length;start+=8){
  const names=files.slice(start,start+8);
  const slots=await Promise.all(names.map(name=>storage.readJson(root+name,null)));
  for(const [index,slot] of slots.entries()){
   const file=names[index];
   if(!file.includes('/'))audit.buckets++;
   if(!slot)continue;
   for(const e of [slot,...(Array.isArray(slot.previous)?slot.previous.slice(0,3):[])]){
    const v=e?.value;
    if(!v||!/^[a-f0-9]{64}$/.test(e.hash))continue;
    if(file.startsWith('counts/')){
     audit.censusEntries++;if(fresh(v))audit.freshCensusEntries++;continue;
    }
    if(file.startsWith('directories/')){
     audit.chassisEntries++;if(fresh(v))audit.freshChassisEntries++;continue;
    }
    if(!Array.isArray(v.items)||!v.items.some(lot=>lot?.table==='stats'))continue;
    audit.listEntries++;
    if(fresh(v))audit.freshListEntries++;
    for(const lot of v.items){
     if(lot?.table!=='stats'||!lot.id)continue;
     ids.add(lot.id);
     if(fresh(v))current.add(lot.id);
    }
   }
  }
 }
 console.log('JAPAN_SITE_CACHE_COVERAGE',JSON.stringify({...audit,distinctSavedListLots:ids.size,
  distinctFreshListLots:current.size,allFiltersCombined:true}));
}else{
const {findSavedAjesSearch}=await moduleValue('../../apps/web/lib/catalog/ajes-saved-search.ts');
const {enrichJapanDrive}=await moduleValue('../../apps/web/lib/catalog/japan-drive.ts');
const storage=getJsonStorage();
const release='5bfcbb97f5c6f44468689e810238a53c48908bb4';
const binding=await storage.readJson('knowledge/encyclopedia/calculation-releases/'+release+'.json',null);
if(!binding||!/^knowledge\/encyclopedia\/calculation-indexes\/[a-f0-9]{64}\.json$/.test(binding.key))throw Error('binding_missing');
const index=await storage.readJson(binding.key,null);
if(index?.digest!==binding.digest)throw Error('index_mismatch');
const snapshots={};
for(let start=0;start<128;start+=8){
 const slots=await Promise.all(Array.from({length:8},(_,i)=>storage.readJson(`catalog/partner-cache/ajes/queries/${start+i}.json`,null)));
 for(const slot of slots)for(const lot of slot?.value?.items||[]){
  if(lot.table!=='stats')continue;
  const key=lot.table+':'+lot.id,at=slot.value.observedAt;
  if(!snapshots[key]||Date.parse(snapshots[key].observedAt)<Date.parse(at))snapshots[key]={items:[lot],observedAt:at};
 }
}
const now=Date.now(),counts={saved:0,known:0,awd:0,fwd:0,rwd:0},porsche=[];
for(const s of Object.values(snapshots)){
 const lot=s.items[0],age=now-Date.parse(s.observedAt);
 if(age<0||age>=7*86400000)continue;
 counts.saved++;
 const resolved=enrichJapanDrive({market:'japan',make:lot.make,model:lot.model,year:lot.year,trim:lot.trim,chassisCode:lot.chassisCode,operational:{raw:{sourceDrive:lot.sourceDrive}}},index).drive;
 if(resolved){counts.known++;counts[resolved]++;}
 if(String(lot.make).toUpperCase()==='PORSCHE')porsche.push({model:lot.model,year:lot.year,chassisCode:lot.chassisCode,drive:resolved||null});
}
console.log('SAVED_JAPAN_DRIVE_COUNTS',JSON.stringify(counts));
console.log('SAVED_PORSCHE_CHASSIS',JSON.stringify([...new Map(porsche.map(r=>[JSON.stringify(r),r])).values()]));
for(const make of [undefined,'Porsche','Honda','Toyota','Subaru'])for(const drive of ['awd','fwd','rwd']){
 const query={table:'stats',drive,pageSize:48,...(make?{make}:{})};
 const result=findSavedAjesSearch(query,snapshots,now,index);
 if(result&&(!result.partial||!result.stale||'total' in result))throw Error('partial_result_contract');
 console.log('SAVED_DRIVE_PAGE',JSON.stringify({make:make||'all',drive,returned:result?.items.length||0,partial:Boolean(result),fullInventoryCount:false}));
}
}
