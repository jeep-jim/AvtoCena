// Fixed saved-current mechanism replay prompted by release 69. No supplier/host calls,
// application startup, source writes, listing or caller-selected object keys.
import {createHash,createHmac} from 'node:crypto';
import * as crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import {gunzipSync} from 'node:zlib';
import {build} from 'esbuild';

export const PROFILE=Object.freeze({
 runtimeSha:'fac85e9fd4ffc9b8cff7aa82484061596a8abb0a',
 runtimeTree:'64e8dc23ac6d41b0b2c57390fe19dd91c1bb1f31',
 failedRunId:'46333855873',incidentAt:'2026-11-30T01:36:08.808Z',
 bindingReleaseSha:'83ff17075e9188dcf227c8752dc064248d5f42e0',
 indexDigest:'bf2c72cb7a260ef093c0a43c2b0dad9c4c9094a4d6dc3811dd0d7f7626b0d72b',
 indexContentSha256:'66cc4ce64e0469daad2991251f88887dcd3a07cc26510ca1b58696bcea348a3c',
 quarantineSha256:'a98f7d2da19079c34afec93c889b110673c96108e08d93e7e5d5c91678dc91d3',
 makeQuerySha256:'de490d380455625c0a655a554432724ca1c968236b73b938f96372266caae271',
 makeCacheSha256:'24d314a1297d2b4868f9fb3769112b883ac4f55f79392afa5cf9c58f623547f3'
});
export const LIMIT=Object.freeze({objects:7,totalMs:180000,requestMs:30000,
 bindingBytes:256*1024,indexBytes:256*1024*1024,editorialBytes:8*1024*1024,cacheBytes:256*1024,
 modules:192,moduleBytes:2*1024*1024,sourceBytes:8*1024*1024,bundleBytes:2*1024*1024,
 compileMs:5000,outputBytes:32*1024,bodyReads:65536});
export const OBJECTS=Object.freeze([
 {role:'binding',key:`knowledge/encyclopedia/calculation-releases/${PROFILE.bindingReleaseSha}.json`,maxBytes:LIMIT.bindingBytes},
 {role:'index',key:`knowledge/encyclopedia/calculation-indexes/${PROFILE.indexDigest}.json`,maxBytes:LIMIT.indexBytes},
 {role:'editorial',key:'catalog-editorial/current.json',maxBytes:LIMIT.editorialBytes},
 {role:'makes',maxBytes:LIMIT.cacheBytes},{role:'models',maxBytes:LIMIT.cacheBytes},
 {role:'powerList',maxBytes:LIMIT.cacheBytes},{role:'powerList2',maxBytes:LIMIT.cacheBytes}
].map(Object.freeze));
export const QUARANTINE='data/catalog/research/public-quote-quarantine-20260916.json';
export const EXTRA_SOURCE_PATHS=Object.freeze([QUARANTINE,
 'packages/engine/src/calculation/calculateAvtocena.ts','packages/engine/src/calculation/market-cost-policy.ts',
 'packages/engine/src/calculation/russiaCustoms.ts']);
const errors=new Set(['arguments','runtime_pin_mismatch','runtime_source_changed','module_scope','module_limit','quarantine_binding',
 'query_binding_mismatch','saved_page_invalid','configuration_unavailable','deadline','transport_unavailable','input_missing',
 'object_limit','encoding_invalid','body_invalid','index_binding','editorial_invalid','directory_invalid',
 'metadata_unavailable','snapshot_after_incident','bundle_unavailable','compile_unavailable','admission_pipeline_mismatch','output_limit']);
class ReplayError extends Error{constructor(code,cause){super(code,{cause});this.code=code;}}
const need=(v,code)=>{if(!v)throw new ReplayError(code);};
const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const hash=v=>createHash('sha256').update(v).digest('hex');
const safeCode=e=>errors.has(e?.code)?e.code:'compile_unavailable';
const checkTime=(deadline,now)=>need(Number.isFinite(now())&&now()<deadline,'deadline');
const exec=promisify(execFile);
const timestamp=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v)?Date.parse(v):NaN;

const ENTRY=String.raw`
import {createHash} from 'node:crypto';
import {ajesCatalogQuery,ajesQuery,ajesSourceCacheSql} from './apps/web/lib/catalog/ajes-query.ts';
import {ajesQueryCacheLocation} from './apps/web/lib/catalog/ajes-query-cache.ts';
import {resolveAjesMakeSelection} from './apps/web/lib/catalog/ajes-make-resolution.ts';
import {canonicalCatalogBrand} from './apps/web/lib/catalog/brands.ts';
import {buildJapanPowerCandidatePlan,resolveJapanSourceSelection} from './apps/web/lib/catalog/japan-source-selection.ts';
const hash=v=>createHash('sha256').update(v).digest('hex');
const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>record(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const at=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v)?Date.parse(v):NaN;
const validTime=(value,now)=>Number.isFinite(at(value))&&at(value)<=now&&now-at(value)<7*86400000;
const safeBinding=(role,sql)=>{const cached=ajesSourceCacheSql(sql),v=ajesQueryCacheLocation(cached);
 return {role,querySha256:hash(sql),cacheSha256:v.hash,slot:parseInt(v.hash.slice(0,8),16)%128,
  key:v.key};};
function validMakes(value,now){
 return record(value)&&value.page===1&&value.pageSize===500&&value.stale===false&&value.partial!==true
  &&validTime(value.observedAt,now)&&Array.isArray(value.makes)&&value.makes.length>0&&value.makes.length<500
  &&value.received===value.makes.length&&value.makes.every(row=>exact(row,['make','total'])
   &&typeof row.make==='string'&&row.make.trim()&&row.make.length<=160&&Number.isSafeInteger(row.total)&&row.total>=0)
  &&new Set(value.makes.map(row=>row.make.toUpperCase())).size===value.makes.length;
}
function validModels(value,sql,now){
 if(!exact(value,['version','kind','policy','queryHash','observedAt','models','pages'])||value.version!==1
  ||value.kind!=='ajes-completed-model-directory-v1'||value.policy!=='japan-completed-model-directory-v1'
  ||value.queryHash!==hash(JSON.stringify(['japan-completed-model-directory-v1',sql]))
  ||Buffer.byteLength(JSON.stringify(value))>256*1024||!validTime(value.observedAt,now)
  ||!Array.isArray(value.models)||!value.models.length||!Array.isArray(value.pages)
  ||value.pages.length!==Math.floor(value.models.length/500)+1
  ||value.models.some(row=>!exact(row,['make','model','total'])||typeof row.make!=='string'||!row.make.trim()
   ||typeof row.model!=='string'||!row.model.trim()||!Number.isSafeInteger(row.total)||row.total<0
   ||canonicalCatalogBrand(row.make)!=='Audi')
  ||new Set(value.models.map(row=>JSON.stringify([row.make,row.model]))).size!==value.models.length)return false;
 let oldest=Infinity,observedAt='';
 for(let i=0;i<value.pages.length;i++){
  const p=value.pages[i],rows=value.models.slice(i*500,(i+1)*500);
  if(!exact(p,['page','received','observedAt','modelsSha256','queryHash'])||p.page!==i+1||p.received!==rows.length
   ||p.received!==(i===value.pages.length-1?value.models.length%500:500)||!validTime(p.observedAt,now)
   ||p.modelsSha256!==hash(JSON.stringify(rows))||p.queryHash!==hash(sql.replace(/ limit 0,500$/,' limit '+i*500+',500')))return false;
  if(at(p.observedAt)<oldest){oldest=at(p.observedAt);observedAt=p.observedAt;}
 }
 return value.observedAt===observedAt;
}
export function reconstruct(input){
 const now=input.now;
 if(!Number.isSafeInteger(now)||Date.now()!==now)throw Error('compile_unavailable');
 const query=ajesCatalogQuery({market:'japan',make:'Audi',city:'Новокузнецк',powerTo:'160',page:'1',pageSize:'24'});
 const makesSql=ajesQuery({table:query.table,aggregate:'makes'},input.index).sql;
 const makesBinding=safeBinding('makes',makesSql);
 const result={status:'needs_makes',purpose:'saved_current_mechanism_replay',replayClock:new Date().toISOString(),
  bindings:[makesBinding],queryScope:'Audi_Novokuznetsk_powerTo160_page1_K_noafter',
  queryDescriptorSha256:hash(JSON.stringify({market:'japan',make:'Audi',city:'Новокузнецк',powerTo:160,page:1,pageSize:24,phase:'k',after:null})),
  computedEvidenceEpoch:hash(JSON.stringify(['japan-known-before-unknown-v1','fac85e9fd4ffc9b8cff7aa82484061596a8abb0a',input.editorial.revision,input.index.digest])),
  originalRequestInputsAttested:false,historicalInputSnapshotVerified:false,liveEpochMatched:null};
 if(!input.makes)return result;
 if(!validMakes(input.makes,now))return {...result,status:'makes_unavailable'};
 const audi=input.makes.makes.filter(row=>canonicalCatalogBrand(row.make)==='Audi');
 if(!audi.length)return {...result,status:'makes_unavailable'};
 const resolved={...query,...resolveAjesMakeSelection(query.make,input.makes.makes)};
 const names={...resolved};delete names.page;delete names.pageSize;delete names.sort;delete names.powerFrom;delete names.powerTo;
 names.sourceModelCandidates=true;
 const sql=ajesQuery({...names,aggregate:'models'},input.index).sql;
 const directoryHash=hash(JSON.stringify(['japan-completed-model-directory-v1',sql]));
 const modelsBinding={role:'models',querySha256:hash(sql),cacheSha256:directoryHash,
  slot:parseInt(directoryHash.slice(0,8),16)%16,key:'catalog/partner-cache/ajes/queries/directories/completed-models-'+(parseInt(directoryHash.slice(0,8),16)%16)+'.json'};
 const next={...result,status:'needs_models',bindings:[makesBinding,modelsBinding],makeAliasCount:audi.length,
  makeDirectoryRows:input.makes.makes.length,makeDirectoryObservedAt:input.makes.observedAt};
 if(!input.models)return next;
 if(!validModels(input.models,sql,now))return {...next,status:'models_unavailable'};
 const power=buildJapanPowerCandidatePlan({powerTo:query.powerTo,index:input.index,editorial:input.editorial});
 const selected=resolveJapanSourceSelection({power,sourceModels:input.models.models,directoryComplete:true});
 if(!selected.selection)return {...next,status:'plan_unresolved'};
 const compiled=ajesQuery({...resolved,sourceSelection:selected.selection,sourceSelectionMode:'literal',sourcePhase:'k'},input.index);
 if(compiled.kind!=='list'||compiled.page!==1||compiled.pageSize!==24||compiled.sql.includes('(1=1)'))return {...next,status:'plan_unresolved'};
 const binding=safeBinding('powerList',compiled.sql);
 const final={...next,status:'compiled',bindings:[makesBinding,modelsBinding,binding],modelDirectoryRows:input.models.models.length,
  modelDirectoryPages:input.models.pages.length,modelDirectoryObservedAt:input.models.observedAt,
  sqlBytes:Buffer.byteLength(compiled.sql),encodedBytes:new URLSearchParams({sql:compiled.sql}).toString().length};
 if(input.items||input.sourcePages){try{
  const pages=input.sourcePages??[{sourcePage:1,items:input.items,observedAt:input.observedAt,received:input.items.length}];
  const replay=replayAudiSourcePages(pages,input.index,input.editorial,new Date().toISOString());
  final.admissionReplay=replay.sourcePageReplays[0].replay;final.sourcePageReplays=replay.sourcePageReplays;final.refill=replay.refill;
  if(replay.refill.sourcePage2Required){
   const second=ajesQuery({...resolved,sourceSelection:selected.selection,sourceSelectionMode:'literal',sourcePhase:'k',page:2},input.index);
   if(second.kind!=='list'||second.page!==2||second.pageSize!==24
    ||second.sql!==compiled.sql.replace(/ limit 0,24$/,' limit 24,24'))throw Error('admission_pipeline_mismatch');
   final.bindings.push(safeBinding('powerList2',second.sql));
  }
 }catch(error){
  const failure=error?.replayFailure??{stage:'aggregate',errorClass:['Error','TypeError','RangeError'].includes(error?.name)?error.name:'other',rowsProcessed:null,failedRows:null};
  final.admissionReplay={kind:'audi-power-admission-prefix-replay-v1',completed:false,status:'stage_failed',failure,
   pricingPerformed:false,actualCurrencyRateReplayed:false,displayIdentityReplayed:false,finalPostPricingGuardReplayed:false};
 }}
 return final;
}
import {applyAjesLotAdmission as audiAdmit} from './apps/web/lib/catalog/ajes-admission.ts';
import {applyCatalogEditorial as audiEditorial} from './apps/web/lib/catalog/editorial.ts';
import {applyUaeManualSpecifications as audiUae} from './apps/web/lib/catalog/uae-manual-specifications.ts';
import {applyEncyclopediaCalculation as audiAnnual,hasEncyclopediaCalculationEvidence as audiHasAnnual} from './apps/web/lib/encyclopedia/calculation-index.ts';
import {safePublicPricing as audiSafe} from './apps/web/lib/catalog/safe-public-pricing.ts';
import {japanLocalPowerHp as audiLocal,japanSupplierPower as audiSupplier,japanUnknownPower as audiUnknown} from './apps/web/lib/catalog/japan-source-power.ts';
import {japanPreviewParameters as audiPreviewParameters} from './apps/web/lib/catalog/japan-preview-parameters.ts';
import {ajesResultFilter as audiResultFilter} from './apps/web/lib/catalog/ajes-result-filter.ts';

// The supplied items are the existing cached AjesLot values, not invented rows.
// FX is a unit classification fixture. Display identity, previews, monetary
// calculation and final public projection are deliberately outside this replay.
export function replayAudiPowerStages({items,index,editorial,observedAt,replayAt}:any){
 const beforeInput=JSON.stringify({items,index,editorial});
 const run=(stage:string,rows:any[],fn:(row:any)=>any)=>rows.map((row:any,i:number)=>{try{return fn(row);}catch(error:any){
  throw Object.assign(new Error('admission_replay_failed'),{replayFailure:{stage,
   errorClass:['Error','TypeError','RangeError'].includes(error?.name)?error.name:'other',rowsProcessed:i,failedRows:1}});
 }});
 if(!Array.isArray(items)||items.length>24||!Number.isFinite(Date.parse(observedAt))||!Number.isFinite(Date.parse(replayAt)))throw Error('admission_pipeline_mismatch');
 const tuple=(v:any)=>[audiLocal(v)??null,audiSupplier(v)?.hp??null,audiUnknown(v)];
 const encoded=(v:any)=>JSON.stringify(tuple(v));
 const kind=(v:any)=>audiLocal(v)!==undefined?'local':audiSupplier(v)?'supplier':audiUnknown(v)?'unknown':'other';
 const effective=(v:any)=>audiLocal(v)??audiSupplier(v)?.hp??null;
 const filter=audiResultFilter({market:'japan',make:'Audi',powerTo:'160',city:'Новокузнецк'});
 const summarize=(rows:any[])=>({rows:rows.length,uniqueIds:new Set(rows.map(row=>row.id)).size,
  powerKinds:Object.fromEntries(['local','supplier','unknown','other'].map(k=>[k,rows.filter(row=>kind(row)===k).length])),
  powerFilterMatches:rows.filter(filter.matchesPower).length,knownPowerFilterMatches:rows.filter(row=>!audiUnknown(row)&&filter.matchesPower(row)).length,
  annualEvidenceValid:rows.filter(audiHasAnnual).length});
 const compare=(before:any[],after:any[])=>{
  if(before.length!==after.length)throw Error('admission_pipeline_mismatch');
  const pairs=Object.fromEntries(['local','supplier','unknown','other'].flatMap(a=>['local','supplier','unknown','other'].map(b=>[a+'__'+b,0])));
  let changed=0,effectiveChanged=0,originOnlyChanged=0,identityChanged=0;
  for(let i=0;i<before.length;i++){
   pairs[kind(before[i])+'__'+kind(after[i])]++;
   const diff=encoded(before[i])!==encoded(after[i]);
   changed+=Number(diff);effectiveChanged+=Number(effective(before[i])!==effective(after[i]));
   originOnlyChanged+=Number(diff&&effective(before[i])===effective(after[i]));identityChanged+=Number(before[i].id!==after[i].id);
  }
  return {rows:before.length,changed,effectiveChanged,originOnlyChanged,identityChanged,pairs};
 };
 const admitted=run('admission',items,(lot:any)=>audiAdmit(lot,{currency:'JPY',cbrRate:100,nominal:100,effectiveRate:1,
  rateSource:'cbr',rateDate:replayAt.slice(0,10),sourcePrice:lot.finalPriceJpy,sourcePriceRub:lot.finalPriceJpy},observedAt,
  {editorial,calculationIndex:index})).filter(Boolean);
 const firstSafe=run('initialSafety',admitted,audiSafe);
 const selected=firstSafe.filter((row:any)=>filter.matchesPower(row)&&!audiUnknown(row));
 const eligible=selected.filter((row:any)=>{
  if(row.powerHp!=null&&audiHasAnnual(row))return true;
  try{const p=audiPreviewParameters(row);return p.powerHp!=null||p.vehicleCategory==='N1';}catch{return false;}
 });
 // This is the exact specification-changing prefix of
 // applyActiveBusinessPriceBatch/repriceEncyclopediaOffer for AJ seller rows.
 // withChinaCnyPrices is ineligible for Japan; repriceEditorialOffer returns
 // seller rows unchanged; Japan returns immediately after the annual lookup.
 if(eligible.some((row:any)=>row.market!=='japan'||row.catalogPricingMode!=='seller'))throw Error('admission_pipeline_mismatch');
 const repeatEditorial=run('repeatEditorial',eligible,(row:any)=>audiEditorial(row,editorial));
 const repeatAnnual=run('repeatAnnual',repeatEditorial,(row:any)=>audiAnnual(audiUae(row),index));
 const innerSafe=run('innerSafety',repeatAnnual,audiSafe);
 // Model the actual catalog's ID-keyed merge using this bounded prefix only.
 // This cannot establish the final post-pricing guard result because display
 // identity/preview attachers are intentionally not executed here.
 const powerBefore=new Map(selected.map((row:any)=>[row.id,encoded(row)]));
 const membershipBefore=new Map(selected.map((row:any)=>[row.id,filter.matches(row)]));
 const updated=new Map(innerSafe.map((row:any)=>[row.id,row]));
 const merged=selected.map((row:any)=>updated.get(row.id)||row);
 const safeReentry=run('safetyReentryPrefix',merged,audiSafe);
 const groups=new Map<string,any[]>();
 for(const row of selected){const group=groups.get(row.id)||[];group.push(row);groups.set(row.id,group);}
 const duplicateGroups=[...groups.values()].filter(group=>group.length>1);
 const duplicateSummary={groups:duplicateGroups.length,rows:duplicateGroups.reduce((n,g)=>n+g.length,0),
  extraRows:duplicateGroups.reduce((n,g)=>n+g.length-1,0),
  heterogeneousPowerGroups:duplicateGroups.filter(g=>new Set(g.map(encoded)).size>1).length,
  heterogeneousMembershipGroups:duplicateGroups.filter(g=>new Set(g.map(filter.matches)).size>1).length,
  baselineGuardMismatchRows:selected.filter((row:any)=>powerBefore.get(row.id)!==encoded(row)).length};
 const filtered=run('localFilterPrefix',safeReentry,(row:any)=>row&&filter.matches(row)?row:null).filter(Boolean);
 const report={version:1,kind:'audi-power-admission-prefix-replay-v1',completed:true,sourcePhase:'k',replayAt,sourceObservedAt:observedAt,
  currencyMode:'synthetic_unit_rate_for_classification_only',actualCurrencyRateReplayed:false,
  actualAdmissionReplayed:true,actualSpecificationChangingPricingPrefixReplayed:true,
  pricingPerformed:false,displayIdentityReplayed:false,previewAttachersReplayed:false,publicProjectionReplayed:false,
  finalPostPricingGuardReplayed:false,
  boundary:'after_repeated_annual_and_safety_before_display_previews_and_final_public_projection',
  stages:{admitted:summarize(admitted),firstSafe:summarize(firstSafe),selectedKnown:summarize(selected),
   pricingEligible:summarize(eligible),repeatEditorial:summarize(repeatEditorial),repeatAnnual:summarize(repeatAnnual),innerSafe:summarize(innerSafe),
   idMergedPrefix:summarize(merged),safetyReentryPrefix:summarize(safeReentry),localFilterPrefix:summarize(filtered)},
  transitions:{initialSafety:compare(admitted,firstSafe),repeatEditorial:compare(eligible,repeatEditorial),repeatAnnual:compare(repeatEditorial,repeatAnnual),
   innerSafety:compare(repeatAnnual,innerSafe),idMergePrefix:compare(selected,merged),safetyReentryPrefix:compare(merged,safeReentry)},
  duplicateSummary,prefixGuardSimulation:{powerMismatchRows:safeReentry.filter((row:any)=>powerBefore.get(row.id)!==encoded(row)).length,
   membershipMismatchRows:safeReentry.filter((row:any)=>membershipBefore.get(row.id)!==filter.matches(row)).length},
  sourceInputsUnchanged:beforeInput===JSON.stringify({items,index,editorial})};
 if(!report.sourceInputsUnchanged)throw Error('admission_pipeline_mismatch');
 // These items stay inside this VM call. reconstruct emits only report/counts.
 return {report,items:filtered};
}

function replayAudiSourcePages(pages:any[],index:any,editorial:any,replayAt:string){
 if(!Array.isArray(pages)||pages.length<1||pages.length>2)throw Error('admission_pipeline_mismatch');
 const sourcePageReplays:any[]=[],batches:any[]=[];
 const guardPassed=(report:any)=>report.completed===true&&report.prefixGuardSimulation.powerMismatchRows===0
  &&report.prefixGuardSimulation.membershipMismatchRows===0;
 let sourcePage2Required=false;
 for(let i=0;i<pages.length;i++){
  const page=pages[i];
  if(!record(page)||page.sourcePage!==i+1||!Array.isArray(page.items)||page.items.length>24
   ||!Number.isSafeInteger(page.received)||page.received<page.items.length||page.received>24
   ||i===1&&!sourcePage2Required)throw Error('admission_pipeline_mismatch');
  try{
   const batch=replayAudiPowerStages({items:page.items,index,editorial,observedAt:page.observedAt,replayAt});
   sourcePageReplays.push({sourcePage:i+1,sourcePhase:'k',received:page.received,observedAt:page.observedAt,replay:batch.report});
   batches.push(batch);
   if(i===0)sourcePage2Required=guardPassed(batch.report)&&page.received===24&&batch.items.length<24;
  }catch(error){
   const failure=error?.replayFailure??{stage:'aggregate',errorClass:['Error','TypeError','RangeError'].includes(error?.name)?error.name:'other',rowsProcessed:null,failedRows:null};
   sourcePageReplays.push({sourcePage:i+1,sourcePhase:'k',received:page.received,observedAt:page.observedAt,
    replay:{kind:'audi-power-admission-prefix-replay-v1',completed:false,status:'stage_failed',failure,
     pricingPerformed:false,actualCurrencyRateReplayed:false,displayIdentityReplayed:false,finalPostPricingGuardReplayed:false}});
   break;
  }
 }
 const allPassed=sourcePageReplays.every(page=>guardPassed(page.replay));
 const allItems=batches.flatMap(batch=>batch.items),filled=allPassed?allItems.slice(0,24):[];
 const groups=new Map<string,{pages:Set<number>,values:string[]}>();
 for(let i=0;i<batches.length;i++)for(const row of batches[i].items){
  const group=groups.get(row.id)??{pages:new Set<number>(),values:[]};group.pages.add(i+1);
  group.values.push(JSON.stringify([audiLocal(row)??null,audiSupplier(row)?.hp??null,audiUnknown(row)]));groups.set(row.id,group);
 }
 const cross=[...groups.values()].filter(group=>group.pages.size>1);
 const duplicateIds=filled.length-new Set(filled.map(row=>row.id)).size;
 const last=sourcePageReplays.at(-1),needsSecond=sourcePage2Required&&sourcePageReplays.length===1&&allPassed;
 const nextUnreplayedPosition=!allPassed||filled.length===24?null:needsSecond?{sourcePhase:'k',sourcePage:2}
  :last.received<24?{sourcePhase:'u',sourcePage:1}:{sourcePhase:'k',sourcePage:last.sourcePage+1};
 const refill={kind:'audi-page1-prefix-refill-simulation-v1',sourcePage2Required,sourcePage2Replayed:sourcePageReplays.length===2,
  sourcePagesReplayed:sourcePageReplays.length,requestedPage:1,requestedPageSize:24,sourcePhase:'k',
  sourceOrderPreserved:true,deduplicationApplied:false,guardsCheckedSeparatelyPerSourcePage:true,
  entireSelectedSourceBatchCheckedBeforeTake:true,publicProjectionReplayed:false,fullPricingReplayed:false,
  prefixGuardPassed:allPassed,refillRowsBeforePublicProjection:allPassed?filled.length:null,
  page1RowsTaken:allPassed?Math.min(24,batches[0]?.items.length??0):null,
  page2RowsTaken:allPassed?Math.max(0,filled.length-Math.min(24,batches[0]?.items.length??0)):null,
  unusedPrefixRows:allPassed?allItems.length-filled.length:null,duplicateIdsInRefill:allPassed?duplicateIds:null,
  crossPageDuplicateGroups:cross.length,crossPageHeterogeneousPowerGroups:cross.filter(group=>new Set(group.values).size>1).length,
  nextUnreplayedPosition,status:!allPassed?'source_batch_guard_or_stage_failed':filled.length===24?'prefix_page_filled'
   :needsSecond?'needs_source_page2':'bounded_prefix_page_incomplete'};
 return {sourcePageReplays,refill};
}

`;
const ioStub='const denied=()=>{throw Error("readonly_io_denied")}; export const getJsonStorage=denied,getDataRoot=denied,readDataJson=denied,mutateDataJson=denied; export default new Proxy({}, {get:()=>denied});';
const asyncStub='const denied=()=>{throw Error("readonly_io_denied")}; export class AsyncLocalStorage {getStore(){return denied()} run(){return denied()} enterWith(){return denied()} disable(){return denied()}}';
export async function bundleAudi69Compiler({readSource,files,deadline=Date.now()+LIMIT.totalMs,now=Date.now,diagnosticNow=now()}){
 need(typeof readSource==='function'&&files instanceof Set,'module_scope');
 need(Number.isSafeInteger(diagnosticNow)&&diagnosticNow<=now(),'arguments');
 let modules=0,bytes=0;const cache=new Map();
 try{
  const compiled=await build({stdin:{contents:ENTRY,sourcefile:'audi69-entry.ts',loader:'ts'},bundle:true,platform:'node',
   format:'cjs',write:false,logLevel:'silent',treeShaking:true,tsconfigRaw:{},plugins:[{name:'fixed-audi69-no-io',setup(b){
    b.onResolve({filter:/.*/},args=>{
     checkTime(deadline,now);
     if(args.path==='node:crypto')return {path:args.path,external:true};
     if(['node:fs','node:path','node:async_hooks','server-only'].includes(args.path))return {path:args.path,namespace:'denied'};
     need(args.path.startsWith('./')||args.path.startsWith('../'),'module_scope');
     const relative=path.posix.normalize(path.posix.join(args.importer?path.posix.dirname(args.importer):'.',args.path));
     const found=[relative,...['.ts','.tsx','.mjs','.js','/index.ts','/index.mjs','/index.js'].map(s=>relative+s)].find(file=>files.has(file));
     need(found&&!found.includes('\\')&&(found.startsWith('apps/web/lib/')||EXTRA_SOURCE_PATHS.includes(found)),'module_scope');
     return {path:found,namespace:found==='apps/web/lib/data.ts'?'denied':'pinned'};
    });
    b.onLoad({filter:/.*/,namespace:'denied'},args=>({contents:args.path==='server-only'?'':args.path==='node:async_hooks'?asyncStub:ioStub,loader:'js'}));
    b.onLoad({filter:/.*/,namespace:'pinned'},async args=>{
     checkTime(deadline,now);
     if(!cache.has(args.path)){
      need(++modules<=LIMIT.modules,'module_limit');const source=await readSource(args.path);
      need(typeof source==='string'&&Buffer.byteLength(source)<=LIMIT.moduleBytes,'module_limit');
      if(args.path===QUARANTINE)need(hash(source)===PROFILE.quarantineSha256,'quarantine_binding');
      bytes+=Buffer.byteLength(source);need(bytes<=LIMIT.sourceBytes,'module_limit');cache.set(args.path,source);
     }
     return {contents:cache.get(args.path),loader:args.path.endsWith('.json')?'json':args.path.endsWith('.tsx')?'tsx':args.path.endsWith('.ts')?'ts':'js'};
    });
   }}]});
  const source=compiled.outputFiles?.[0]?.text;
  need(typeof source==='string'&&Buffer.byteLength(source)<=LIMIT.bundleBytes,'module_limit');
  need(cache.has(QUARANTINE),'quarantine_binding');
  const sourceAudit={modules,sourceBytes:bytes,bundleBytes:Buffer.byteLength(source),bundleSha256:hash(source),evaluationClock:new Date(diagnosticNow).toISOString(),
   quarantineSha256:hash(cache.get(QUARANTINE)),extraSourcePaths:EXTRA_SOURCE_PATHS.filter(file=>cache.has(file))};
  const module={exports:{}};
  const context=vm.createContext({module,exports:module.exports,Buffer,URL,URLSearchParams,TextEncoder,TextDecoder,
   replayNow:diagnosticNow,require:name=>{need(name==='node:crypto','module_scope');return crypto;}},{codeGeneration:{strings:false,wasm:false}});
  new vm.Script('{const NativeDate=Date;globalThis.Date=class Date extends NativeDate {constructor(...args){super(...(args.length?args:[globalThis.replayNow]))} static now(){return globalThis.replayNow}}}')
   .runInContext(context,{timeout:LIMIT.compileMs});
  new vm.Script(source,{filename:'pinned-audi69-replay'}).runInContext(context,{timeout:LIMIT.compileMs});
  need(typeof module.exports.reconstruct==='function','bundle_unavailable');
  return {sourceAudit,compile(input){
   checkTime(deadline,now);need(input?.now===diagnosticNow,'compile_unavailable');
   context.replayInput=input;context.replayNow=input.now;
   try{return new vm.Script('module.exports.reconstruct(replayInput)').runInContext(context,{timeout:Math.max(1,Math.min(LIMIT.compileMs,deadline-now()))});}
   catch(error){throw new ReplayError(error?.message==='admission_pipeline_mismatch'?'admission_pipeline_mismatch':'compile_unavailable');}
   finally{delete context.replayInput;}
  }};
 }catch(error){if(error instanceof ReplayError)throw error;throw new ReplayError('bundle_unavailable',error);}
}
export async function prepareAudi69Runtime(runtimeRoot,{deadline=Date.now()+LIMIT.totalMs,now=Date.now,diagnosticNow=now()}={}){
 need(typeof runtimeRoot==='string'&&path.isAbsolute(runtimeRoot),'arguments');
 const git=async args=>{
  checkTime(deadline,now);
  try{return (await exec('git',['-c','core.fsmonitor=false','-C',runtimeRoot,...args],{encoding:'utf8',
   timeout:Math.max(1,Math.min(5000,deadline-now())),maxBuffer:LIMIT.moduleBytes,
   env:{PATH:process.env.PATH,LANG:'C.UTF-8',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_OPTIONAL_LOCKS:'0',GIT_NO_REPLACE_OBJECTS:'1'}})).stdout;}
  catch{throw new ReplayError('runtime_pin_mismatch');}
 };
 const verify=async()=>{
  const identity=(await git(['rev-parse','HEAD','HEAD^{tree}'])).trim().split('\n');
  need(identity[0]===PROFILE.runtimeSha&&identity[1]===PROFILE.runtimeTree,'runtime_pin_mismatch');
  need((await git(['status','--porcelain','--untracked-files=no'])).trim()==='','runtime_source_changed');
 };
 await verify();
 const files=new Set((await git(['ls-tree','-r','--name-only',PROFILE.runtimeSha,'--','apps/web/lib',...EXTRA_SOURCE_PATHS])).trim().split('\n'));
 const compiler=await bundleAudi69Compiler({files,deadline,now,diagnosticNow,readSource:file=>git(['show',PROFILE.runtimeSha+':'+file])});
 await verify();return compiler;
}

const encode=v=>encodeURIComponent(v).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const hmac=(key,value)=>createHmac('sha256',key).update(value).digest();
const cancel=body=>{try{void body?.cancel().catch(()=>{});}catch{}};
const parse=bytes=>{try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw new ReplayError('body_invalid');}};
export function checkedAudi69Binding(value,role){
 need(record(value)&&Object.keys(value).sort().join(',')==='cacheSha256,key,querySha256,role,slot'
  &&value.role===role&&['makes','models','powerList','powerList2'].includes(role)
  &&/^[a-f0-9]{64}$/.test(value.querySha256??'')&&/^[a-f0-9]{64}$/.test(value.cacheSha256??''),'query_binding_mismatch');
 const slots=role==='models'?16:128,slot=parseInt(value.cacheSha256.slice(0,8),16)%slots;
 const expected=role==='models'?`catalog/partner-cache/ajes/queries/directories/completed-models-${slot}.json`
  :role.startsWith('powerList')?`catalog/partner-cache/ajes/queries/${slot}.json`
  :'catalog/partner-cache/ajes/queries/directories/makes-overall.json';
 need(value.slot===slot&&value.key===expected&&(role!=='makes'||value.querySha256===PROFILE.makeQuerySha256&&value.cacheSha256===PROFILE.makeCacheSha256),'query_binding_mismatch');
 return Object.freeze({...value});
}
export function takeAudi69Credentials(environment){
 const captured={REGCLOUD_S3_ACCESS_KEY_ID:environment?.REGCLOUD_S3_ACCESS_KEY_ID,
  REGCLOUD_S3_SECRET_ACCESS_KEY:environment?.REGCLOUD_S3_SECRET_ACCESS_KEY};
 delete process.env.REGCLOUD_S3_ACCESS_KEY_ID;delete process.env.REGCLOUD_S3_SECRET_ACCESS_KEY;
 return captured;
}
/** At most seven GET-only capabilities, in order. The compiler derives exact
 * saved keys; the second K slot is allowed only for an unfilled first page.
 * Previous LIST entries stay inside each slot, never extra requests. */
export function createAudi69Reader({environment,fetcher=globalThis.fetch,now=Date.now,deadline,counters}){
 const access=environment?.REGCLOUD_S3_ACCESS_KEY_ID,secret=environment?.REGCLOUD_S3_SECRET_ACCESS_KEY;
 need(typeof access==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(access)
  &&typeof secret==='string'&&secret.length>=16&&secret.length<=256,'configuration_unavailable');
 let position=0;const derived=new Map();
 const read=async role=>{
  const definition=OBJECTS[position],binding=derived.get(role),key=definition?.key??binding?.key;
  need(definition&&role===definition.role&&typeof key==='string','object_limit');position++;
  checkTime(deadline,now);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),Math.max(1,Math.min(LIMIT.requestMs,deadline-now())));
  let response,reader,onAbort,received=0,pulls=0;
  const interrupted=new Promise((_,reject)=>{onAbort=()=>reject(new ReplayError('deadline'));controller.signal.addEventListener('abort',onAbort,{once:true});});interrupted.catch(()=>{});
  const live=()=>{checkTime(deadline,now);need(!controller.signal.aborted,'deadline');};
  try{
   const url=new URL('https://s3.regru.cloud/avtocena-staging-8120751/'+('migration-staging/full-20261011/'+key).split('/').map(encode).join('/'));
   const stamp=new Date(now()).toISOString().replace(/[:-]|\.\d{3}/g,''),day=stamp.slice(0,8),scope=day+'/us-east-1/s3/aws4_request',payload=hash('');
   const headers={host:url.host,'x-amz-content-sha256':payload,'x-amz-date':stamp};
   const names=Object.keys(headers).sort(),canonicalHeaders=names.map(n=>n+':'+headers[n]+'\n').join('');
   const canonical=['GET',url.pathname,'',canonicalHeaders,names.join(';'),payload].join('\n');
   const signing=hmac(hmac(hmac(hmac('AWS4'+secret,day),'us-east-1'),'s3'),'aws4_request');
   headers.authorization=`AWS4-HMAC-SHA256 Credential=${access}/${scope}, SignedHeaders=${names.join(';')}, Signature=${createHmac('sha256',signing).update(['AWS4-HMAC-SHA256',stamp,scope,hash(canonical)].join('\n')).digest('hex')}`;
   headers['accept-encoding']='identity';live();counters.objectGets++;
   response=await Promise.race([Promise.resolve(fetcher(url,{method:'GET',headers,redirect:'error',signal:controller.signal})).then(value=>{
    if(controller.signal.aborted){cancel(value.body);throw new ReplayError('deadline');}return value;
   }),interrupted]);live();
   if(response.status===404&&position>3)return null;
   need(response.status!==404,'input_missing');need(response.status===200,'transport_unavailable');
   const encoding=response.headers.get('content-encoding')||'identity',declared=response.headers.get('content-length');
   need(['identity','gzip'].includes(encoding),'encoding_invalid');
   need(declared===null||/^\d{1,10}$/.test(declared)&&Number(declared)>0&&Number(declared)<=definition.maxBytes,'object_limit');
   const lastModified=response.headers.get('last-modified'),modifiedAt=Date.parse(lastModified??'');
   need(Number.isFinite(modifiedAt)&&modifiedAt<=now(),'metadata_unavailable');
   reader=response.body?.getReader();need(reader,'body_invalid');const chunks=[];
   while(true){live();need(++pulls<=LIMIT.bodyReads,'object_limit');const item=await Promise.race([reader.read(),interrupted]);live();if(item.done)break;
    need(item.value instanceof Uint8Array&&received+item.value.byteLength<=definition.maxBytes,'object_limit');received+=item.value.byteLength;chunks.push(item.value);}
   let body=Buffer.concat(chunks,received);
   if(encoding==='gzip'&&body[0]===0x1f&&body[1]===0x8b){need(declared===null||received===Number(declared),'body_invalid');
    try{body=gunzipSync(body,{maxOutputLength:definition.maxBytes});}catch{throw new ReplayError('body_invalid');}}
   else if(encoding==='identity')need(declared===null||received===Number(declared),'body_invalid');
   live();need(body.length>0&&body.length<=definition.maxBytes,'object_limit');
   counters.acceptedResponseBytes+=received;counters.decodedBytes+=body.length;
   const metadata={role,contentSha256:hash(body),lastModified:new Date(modifiedAt).toISOString(),receivedBytes:received,decodedBytes:body.length};
   (counters.objectEvidence??=[]).push(metadata);
   return {value:parse(body),metadata};
  }catch(error){if(error instanceof ReplayError)throw error;throw new ReplayError(controller.signal.aborted?'deadline':'transport_unavailable');}
  finally{clearTimeout(timer);controller.signal.removeEventListener('abort',onAbort);controller.abort();if(reader)cancel(reader);else cancel(response?.body);}
 };
 read.bind=(role,binding)=>{
  need(position>=3&&OBJECTS[position]?.role===role&&!derived.has(role),'object_limit');
  derived.set(role,checkedAudi69Binding(binding,role));
 };
 return read;
}
function beforeIncident(envelope,profile=PROFILE){
 need(record(envelope)&&record(envelope.metadata)&&record(envelope.value),'input_missing');
 const at=timestamp(envelope.metadata.lastModified);
 need(Number.isFinite(at),'metadata_unavailable');need(at<=Date.parse(profile.incidentAt),'snapshot_after_incident');
 return envelope.value;
}
function atDiagnostic(envelope,now){
 need(record(envelope)&&record(envelope.metadata)&&record(envelope.value),'input_missing');
 const modified=timestamp(envelope.metadata.lastModified);
 need(Number.isFinite(modified)&&modified<=now,'metadata_unavailable');return envelope.value;
}
function observationTiming(observedAt,now,profile){
 const observed=timestamp(observedAt);if(!Number.isFinite(observed))return {};
 const incidentAge=Date.parse(profile.incidentAt)-observed,readAge=now-observed;
 return {observedAt,observationBeforeIncident:incidentAge>=0,observationAfterIncident:incidentAge<0,
  freshAtIncident:incidentAge>=0&&incidentAge<30*60000,freshAtRead:readAge>=0&&readAge<30*60000,
  retainedAtRead:readAge>=0&&readAge<7*86400000,ageAtIncidentMs:incidentAge,ageAtReadMs:readAge};
}
function directorySnapshot(role,envelope,value,now,profile){
 const incident=Date.parse(profile.incidentAt),pages=Array.isArray(value?.pages)?value.pages:[];
 const pageObservationsAfterIncident=pages.filter(page=>timestamp(page?.observedAt)>incident).length;
 return {role,contentSha256:envelope.metadata.contentSha256,lastModified:envelope.metadata.lastModified,
  modifiedAfterIncident:timestamp(envelope.metadata.lastModified)>incident,
  ...observationTiming(value?.observedAt,now,profile),pageObservationsAfterIncident,
  anyObservationAfterIncident:timestamp(value?.observedAt)>incident||pageObservationsAfterIncident>0};
}
export function validateAudi69Facts(inputs,profile=PROFILE){
 const binding=beforeIncident(inputs.binding,profile),index=beforeIncident(inputs.index,profile),editorial=beforeIncident(inputs.editorial,profile);
 need(binding.version===1&&binding.release===profile.bindingReleaseSha&&binding.digest===profile.indexDigest
  &&binding.key===`knowledge/encyclopedia/calculation-indexes/${profile.indexDigest}.json`,'index_binding');
 need(inputs.index.metadata.contentSha256===profile.indexContentSha256&&index.version===1&&record(index.models)&&index.digest===profile.indexDigest&&hash(JSON.stringify(index.models))===profile.indexDigest
  &&Number.isFinite(timestamp(index.createdAt))&&timestamp(index.createdAt)<=Date.parse(profile.incidentAt),'index_binding');
 need(typeof editorial.revision==='string'&&editorial.revision.length>0&&editorial.revision.length<=128&&record(editorial.entries),'editorial_invalid');
 return {index,editorial};
}
export function inspectAudi69SavedPage(envelope,binding,{now=Date.now(),profile=PROFILE}={}){
 const report={role:binding.role,querySha256:binding.querySha256,cacheSha256:binding.cacheSha256,slot:binding.slot,
  sourcePage:binding.role==='powerList2'?2:1,sourcePhase:'k',
  fullQueryHashMatched:false,found:false,status:'missing',originalRequestInputsAttested:false,historicalInputSnapshotVerified:false};
 if(!envelope)return {report};
 const saved=atDiagnostic(envelope,now);need(record(saved),'saved_page_invalid');
 need(saved.previous===undefined||Array.isArray(saved.previous)&&saved.previous.length<=3,'saved_page_invalid');
 const entries=[saved,...(saved.previous??[])];report.retainedEntriesExamined=entries.length;
 const matches=entries.map((entry,position)=>({entry,position})).filter(r=>r.entry?.hash===binding.cacheSha256);
 need(matches.length<=1,'saved_page_invalid');if(!matches.length)return {report:{...report,status:'hash_not_retained'}};
 const {entry,position}=matches[0],v=entry.value;
 Object.assign(report,{found:true,position,fullQueryHashMatched:true,
  cacheEnvelopeLastModified:envelope.metadata.lastModified,
  cacheEnvelopeModifiedAfterIncident:Date.parse(envelope.metadata.lastModified)>Date.parse(profile.incidentAt)});
 if(!record(v)||v.schemaVersion!==2||v.page!==report.sourcePage||v.pageSize!==24||v.stale!==false||v.partial===true
  ||!Number.isFinite(timestamp(v.observedAt))
  ||!Array.isArray(v.items)||v.items.length>24||!v.items.every(record)
  ||![v.received,v.rejected].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=24)||v.items.length+v.rejected!==v.received
  ||!Array.isArray(v.sourceFields)||v.sourceFields.length>128||v.sourceFields.some(s=>typeof s!=='string'||!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(s)))return {report:{...report,status:'invalid'}};
 const readAge=now-timestamp(v.observedAt);
 Object.assign(report,{...observationTiming(v.observedAt,now,profile),received:v.received,rejected:v.rejected,itemCount:v.items.length,
  contentSha256:hash(JSON.stringify(v)),sourceSchemaFieldCount:new Set(v.sourceFields).size});
 const status=readAge<0?'observation_after_read':readAge>=7*86400000?'expired_at_read':!v.items.length?'no_admission_rows':'saved_mechanism_match';
 report.status=status;
 return status==='saved_mechanism_match'?{report,items:v.items,observedAt:v.observedAt}:{report};
}
function findMakes(envelope,binding,now){
 const saved=atDiagnostic(envelope,now);
 need(saved.previous===undefined||Array.isArray(saved.previous)&&saved.previous.length<=3,'directory_invalid');
 const matches=[saved,...(saved.previous??[])].filter(v=>v?.hash===binding.cacheSha256);
 need(matches.length===1&&record(matches[0].value),'directory_invalid');return matches[0].value;
}
function publicCompiled(value){
 const output={...value};
 if(Array.isArray(output.bindings))output.bindings=output.bindings.map(({role,querySha256,cacheSha256,slot})=>({role,querySha256,cacheSha256,slot}));
 return output;
}
export async function collectAudi69Replay({readObject,compiler,deadline,now=Date.now,diagnosticNow=now()},profile=PROFILE){
 need(Number.isSafeInteger(diagnosticNow)&&diagnosticNow<=now(),'arguments');
 const capturedAt=new Date(diagnosticNow).toISOString(),directorySnapshots=[];
 const context=()=>({purpose:'saved_current_mechanism_replay',capturedAt,replayClock:capturedAt,
  originalRequestInputsAttested:false,historicalInputSnapshotVerified:false,directorySnapshots,
  directoriesAfterIncident:directorySnapshots.some(row=>row.modifiedAfterIncident||row.anyObservationAfterIncident)});
 const raw={};for(const {role}of OBJECTS.slice(0,3)){checkTime(deadline,now);raw[role]=await readObject(role);}
 const input=validateAudi69Facts(raw,profile),at=()=>({...input,now:diagnosticNow});
 const facts={bindingReleaseSha:profile.bindingReleaseSha,indexDigest:input.index.digest,
  indexContentSha256:raw.index.metadata.contentSha256,configuredIndexBindingVerified:true,editorialContentSha256:hash(JSON.stringify(input.editorial)),
  originalRequestInputsAttested:false,historicalInputSnapshotVerified:false,incidentIndexBindingAttested:false,liveEpochMatched:null};
 let compiled=compiler.compile(at());need(compiled?.status==='needs_makes'&&compiled.bindings?.length===1,'compile_unavailable');
 const makesBinding=checkedAudi69Binding(compiled.bindings[0],'makes');readObject.bind('makes',makesBinding);
 const makes=await readObject('makes');input.makes=findMakes(makes,makesBinding,diagnosticNow);
 directorySnapshots.push(directorySnapshot('makes',makes,input.makes,diagnosticNow,profile));
 compiled=compiler.compile(at());if(compiled.status!=='needs_models')return {...context(),completed:false,status:compiled.status,facts,compiled:publicCompiled(compiled)};
 const modelsBinding=checkedAudi69Binding(compiled.bindings[1],'models');readObject.bind('models',modelsBinding);
 const models=await readObject('models');input.models=atDiagnostic(models,diagnosticNow);
 directorySnapshots.push(directorySnapshot('models',models,input.models,diagnosticNow,profile));
 compiled=compiler.compile(at());if(compiled.status!=='compiled')return {...context(),completed:false,status:compiled.status,facts,compiled:publicCompiled(compiled)};
 const binding=checkedAudi69Binding(compiled.bindings[2],'powerList');readObject.bind('powerList',binding);
 const saved=inspectAudi69SavedPage(await readObject('powerList'),binding,{now:diagnosticNow,profile});
 if(!saved.items)return {...context(),completed:false,status:'saved_power_page_unavailable',facts,compiled:publicCompiled(compiled),savedPage:saved.report};
 const sourcePages=[{sourcePage:1,items:saved.items,observedAt:saved.observedAt,received:saved.report.received}],savedPages=[saved.report];
 let replay=compiler.compile({...at(),sourcePages});
 need(replay?.status==='compiled'&&JSON.stringify(replay.bindings.slice(0,3))===JSON.stringify(compiled.bindings)
  &&record(replay.admissionReplay),'compile_unavailable');
 if(replay.refill?.status==='needs_source_page2'){
  need(replay.refill.sourcePage2Required===true&&replay.refill.sourcePage2Replayed===false&&replay.bindings.length===4,'compile_unavailable');
  const secondBinding=checkedAudi69Binding(replay.bindings[3],'powerList2');readObject.bind('powerList2',secondBinding);
  const second=inspectAudi69SavedPage(await readObject('powerList2'),secondBinding,{now:diagnosticNow,profile});savedPages.push(second.report);
  if(!second.items)return {...context(),completed:false,status:'saved_power_page2_unavailable',facts,compiled:publicCompiled(replay),savedPage:saved.report,savedPages};
  sourcePages.push({sourcePage:2,items:second.items,observedAt:second.observedAt,received:second.report.received});
  const next=compiler.compile({...at(),sourcePages});
  need(next?.status==='compiled'&&JSON.stringify(next.bindings)===JSON.stringify(replay.bindings)
   &&Array.isArray(next.sourcePageReplays)&&next.sourcePageReplays.length===2,'compile_unavailable');replay=next;
 }
 const completed=replay.admissionReplay.completed===true&&replay.sourcePageReplays?.every(page=>page.replay.completed===true);
 return {...context(),completed,status:completed?'saved_mechanism_match':'admission_stage_failed',completionScope:'saved_current_two_K_source_pages_prefix_mechanism_only',facts,
  compiled:publicCompiled(replay),savedPage:saved.report,savedPages,sourceAudit:compiler.sourceAudit};
}
export function boundAudi69Report(report){
 if(Buffer.byteLength(JSON.stringify(report)+'\n')<=LIMIT.outputBytes)return report;
 return {version:1,kind:'japan-audi69-saved-admission-v1',runtimeSha:PROFILE.runtimeSha,completed:false,status:'output_limit',
  sourceVerified:report.sourceVerified===true,objectGets:Number.isSafeInteger(report.objectGets)?report.objectGets:0,
  purpose:'saved_current_mechanism_replay',originalRequestInputsAttested:false,historicalInputSnapshotVerified:false,
  supplierRequests:0,hostRequests:0,storageWrites:0,bucketListings:0,historyReads:0};
}
export async function replayJapanAudi69(runtimeRoot,{environment=process.env,fetcher=globalThis.fetch,now=Date.now}={}){
 const diagnosticNow=now(),capturedAt=new Date(diagnosticNow).toISOString();
 const report={version:1,kind:'japan-audi69-saved-admission-v1',runtimeSha:PROFILE.runtimeSha,runtimeTree:PROFILE.runtimeTree,
  failedRunId:PROFILE.failedRunId,incidentAt:PROFILE.incidentAt,completed:false,status:'unavailable',sourceVerified:false,
  observedAt:capturedAt,capturedAt,replayClock:capturedAt,purpose:'saved_current_mechanism_replay',
  attribution:'saved_current_inputs_with_fixed_baseline_facts_not_incident_request_reconstruction',
  originalRequestInputsAttested:false,historicalInputSnapshotVerified:false,liveEpochMatched:null,
  sourceScope:'saved_directories_and_Audi_K_source_page1_plus_page2_if_prefix_refill_needs_it_each_slot_max4_retained_under_7d',
  objectGets:0,acceptedResponseBytes:0,decodedBytes:0,objectEvidence:[],supplierRequests:0,hostRequests:0,
  storageWrites:0,bucketListings:0,historyReads:0};
 const deadline=now()+LIMIT.totalMs;
 try{
  const credentials=takeAudi69Credentials(environment),compiler=await prepareAudi69Runtime(runtimeRoot,{deadline,now,diagnosticNow});report.sourceVerified=true;
  const readObject=createAudi69Reader({environment:credentials,fetcher,now,deadline,counters:report});
  Object.assign(report,await collectAudi69Replay({readObject,compiler,deadline,now,diagnosticNow}));
 }catch(error){report.status=safeCode(error);}
 return boundAudi69Report(report);
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 try{need(process.argv.length===3,'arguments');const report=await replayJapanAudi69(path.resolve(process.argv[2]));
  process.stdout.write(JSON.stringify(report)+'\n');if(!report.completed)process.exitCode=1;
 }catch(error){process.stdout.write(JSON.stringify({version:1,kind:'japan-audi69-saved-admission-v1',completed:false,
  status:safeCode(error),originalRequestInputsAttested:false,supplierRequests:0,hostRequests:0,storageWrites:0})+'\n');process.exitCode=1;}
}
