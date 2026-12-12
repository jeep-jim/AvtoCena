// Site-only collection for the shared chassis directory. Keep editorial data,
// raw listings and active snapshots untouched. Log only anonymous totals.
import {createHash} from 'node:crypto';
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const dep=async p=>{const m=await import(p);return {...m.default,...m};};
const {getJsonStorage}=await dep('../../apps/web/lib/data.ts');
const {sharedChassisDecision,sharedOfferChassis,sharedDriveValue,sharedChassisGroups}=await dep('../../apps/web/lib/encyclopedia/shared-chassis-drive.ts');
const {japanChassisDriveRows,lookupJapanChassisDrive,japanChassisDriveMakeKey}=await dep('../../apps/web/lib/encyclopedia/japan-chassis-drive.ts');
const {compileModelFacts}=await dep('../../apps/web/lib/encyclopedia/calculation-index.ts');
const root='knowledge/encyclopedia/v1/',manifestKey=root+'manifest.json';
const pool=async(rows,fn)=>{
 let i=0;
 await Promise.all(Array.from({length:8},async()=>{for(;;){const n=i++;if(n>=rows.length)return;await fn(rows[n],n);}}));
};
const check=(v,code)=>{if(!v)throw new Error('chassis_'+code);};
const name=v=>typeof v==='string'?v.normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase():'';
const order=(a,b)=>a<b?-1:a>b?1:0;
const modelDigest=m=>digest(m.models.map(s=>[s.id,s.revision,s.key]));
export async function collect(storage,save){
 const report={models:0,variants:0,modelsWithCodes:0,savedLots:0,savedWithCodes:0,greenWithCodes:0,
  managementWithCodes:0,registered:0,officialResolved:0,officialAwd:0,officialFwd:0,officialRwd:0};
 const official=japanChassisDriveRows().map(r=>{
  const drive=lookupJapanChassisDrive(r.make,r.chassisCode);
  report.registered++;
  if(drive){report.officialResolved++;report['official'+drive[0].toUpperCase()+drive.slice(1)]++;}
  return [r.make,r.chassisCode,drive??null,r.drives.length>1?'mixed':drive?'reviewed':'incomplete'];
 });
 const manifest=await storage.readJson(manifestKey,null);
 check(Array.isArray(manifest?.models)&&manifest.models.length,'manifest');
 const manifestDigest=modelDigest(manifest);
 const groups=new Map(),models={},sources=new Set(),observedMarkets=new Set();
 function add(row,source,rawDrive){
  const chassisCode=sharedOfferChassis(row),make=name(row.make),model=name(row.model),year=Number(row.year);
  if(!make||!model||!chassisCode||!Number.isInteger(year)||year<1900||year>2100)return false;
  if(!japanChassisDriveMakeKey(make)||['UNKNOWN','OTHER','OTHERS','ДРУГАЯ','ПРОЧИЕ','—','-'].some(t=>t===make||t===model))return false;
  const key=JSON.stringify([make,model,year,chassisCode]);
  const g=groups.get(key)||{make,model,year,chassisCode,drives:new Set(),sources:new Set(),markets:new Set()};
  for(const m of row.markets||[])if(['china','korea','japan','europe','uae','georgia','green'].includes(m)){
   observedMarkets.add(m);g.markets.add(m);
  }
  sources.add(source);g.sources.add(source);
  const d=sharedDriveValue(rawDrive);
  if(d)g.drives.add(d);
  if(/^(?:2WD|4X2)$/.test(name(rawDrive)))g.drives.add('2wd');
  groups.set(key,g);return true;
 }
 console.log('SHARED_CHASSIS_INPUT',JSON.stringify({models:manifest.models.length,registered:report.registered}));
 await pool(manifest.models,async(s,i)=>{
  check(typeof s.key==='string'&&s.key.startsWith(root)&&!s.key.includes('..'),'record_key');
  const r=await storage.readJson(s.key,null);
  check(r&&r.id===s.id&&s.revision===r.revision&&Array.isArray(r.variants),'revision');
  report.models++;
  let has=false;
  for(const v of r.variants){
   report.variants++;
   if(add({make:r.make,model:r.model,year:v.year,chassisCode:v.chassisCode,markets:v.markets},'encyclopedia',v.drive))has=true;
  }
  if(has){
   report.modelsWithCodes++;
   models[String(i)]=compileModelFacts(r);
  }
  if(report.models%1000===0)console.log('MODELS_CHECKED',report.models);
 });
 const ids=new Map();
 const directory=new Set();
 await pool(Array.from({length:128},(_,i)=>i),async n=>{
  const base='catalog/partner-cache/ajes/queries/';
  const slot=await storage.readJson(base+n+'.json',null);
  for(const entry of [slot,...(Array.isArray(slot?.previous)?slot.previous.slice(0,3):[])]){
   const v=entry?.value;
   for(const lot of v?.items||[]){
    if(lot?.table!=='stats'||!lot.id||v.stale||v.partial)continue;
    const old=ids.get(lot.id);
    if(!old||v.observedAt>old.at)ids.set(lot.id,{at:v.observedAt,make:lot.make,model:lot.model,year:lot.year,
     chassisCode:lot.chassisCode,drive:lot.sourceDrive,markets:['japan']});
   }
  }
  if(n<16){
   const d=await storage.readJson(base+'directories/chassis-'+n+'.json',null);
   for(const c of d?.value?.chassis||[]){
    const code=sharedOfferChassis({chassisCode:c.code});
    if(code)directory.add(code);
   }
  }
 });
 for(const row of ids.values()){
  report.savedLots++;
  if(add(row,'saved_list',row.drive))report.savedWithCodes++;
 }
 ids.clear();
 const green=await storage.readJson('catalog/green-corner/current.json',null);
 for(const row of green?.items||[]){
  if(add({...row,markets:['green']},'green_corner',row.operational?.driveEvidence?undefined:row.drive))report.greenWithCodes++;
 }
 const management=await storage.readJson('knowledge/management-vehicle-parameters/v1/current.json',null);
 for(const [key,facts] of Object.entries(management?.models||{})){
  const [make,model]=key.split(':'),rows=Object.values(facts);
  for(const row of rows){
   if(!row.values?.chassisCode||row.targetOfferId||rows.some(r=>r.savedAt>row.savedAt&&r.supersedes?.[row.offerId]===row.version))continue;
   if(add({make,model,year:row.year,chassisCode:row.values.chassisCode},'management',row.values.drive))report.managementWithCodes++;
  }
 }
 const index={version:1,models,manifestDigest,digest:digest(models)};
 const verified=sharedChassisGroups(index);
 report.annualGroups=verified.size;
 report.annualResolved=[...verified.values()].filter(g=>g.drive).length;
 const rows=[...groups.entries()].sort(([a],[b])=>order(a,b)).map(([,g])=>{
  const {make,model,year,chassisCode}=g;
  const candidate=sharedChassisDecision(g,index,chassisCode);
  const different=[...g.drives].some(v=>v==='2wd'?candidate.drive==='awd':v!==candidate.drive);
  const conflict=candidate.blocked||Boolean(candidate.drive&&different)||[...g.drives].filter(v=>v!=='2wd').length>1||
    g.drives.has('2wd')&&g.drives.has('awd');
  // Market observations are retained as evidence, never promoted to an
  // official classification or counted as vehicles in a current market.
  return {make,model,year,chassisCode,markets:[...g.markets].sort(),sources:[...g.sources].sort(),
   observations:[...g.drives].sort(),drive:conflict?null:candidate.drive??null,
   status:conflict?'review':candidate.source??'unknown'};
 });
 const unbound=[...directory].filter(code=>!rows.some(row=>row.chassisCode===code)).sort();
 const verifiedRows=rows.filter(x=>x.drive);
 const counts={...report,groups:rows.length,identified:verifiedRows.length,awd:verifiedRows.filter(x=>x.drive==='awd').length,
  fwd:verifiedRows.filter(x=>x.drive==='fwd').length,rwd:verifiedRows.filter(x=>x.drive==='rwd').length,
  review:rows.filter(x=>x.status==='review').length,unknown:rows.filter(x=>x.status==='unknown').length,
  unboundDirectoryCodes:unbound.length,markets:[...observedMarkets].sort(),sources:[...sources].sort()};
 check(counts.groups===counts.identified+counts.review+counts.unknown&&counts.models===manifest.models.length,'coverage');
 check(modelDigest(await storage.readJson(manifestKey,null))===manifestDigest,'revision_changed');
 const snapshot={kind:'shared-chassis-drive',version:1,manifestDigest,official,rows,unbound};
 const sha=digest(snapshot),key=root+'shared-chassis-drive/revisions/'+sha+'.json';
 if(save){
  check(storage.driver==='object','storage');
  const old=await storage.readJson(key,null);
  if(old==null)await storage.writeJson(key,snapshot,{ifNoneMatch:'*'});
  else check(digest(old)===sha,'collision');
  check(digest(await storage.readJson(key,null))===sha,'readback');
 }
 return {counts,sha,readback:save};
}
if(process.argv[1]?.endsWith('/collect-shared-chassis.mjs')){
 try{
  const storage=getJsonStorage();
  check(storage.driver==='object','object_required');
  const result=await collect(storage,process.argv.includes('--save-revision'));
  console.log('SHARED_CHASSIS_SNAPSHOT',JSON.stringify(result));
 }catch(error){
  console.error(/^chassis_[a-z_]+$/.test(error?.message)?error.message:'chassis_storage_or_input_error');
  process.exitCode=1;
 }
}
